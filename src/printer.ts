// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

// Minimal Chrome DevTools Protocol client: starts a headless Chromium, loads the
// print page, waits for Paged.js to finish paginating, then calls Page.printToPDF.
//
// Each job gets a fresh Chromium (~1-2 s startup) for isolation; the whole job
// runs under a global deadline and the process is always killed afterwards.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { log } from "./log";

const CHROMIUM = process.env.CHROMIUM_PATH ?? "/usr/bin/chromium";
const STARTUP_TIMEOUT = 15_000;
const RENDER_TIMEOUT = (() => {
  const value = Number(process.env.TAMPON_RENDER_TIMEOUT ?? 60_000);
  return Number.isFinite(value) && value > 0 ? value : 60_000;
})();
const PRINT_TIMEOUT = 15_000;
const JOB_TIMEOUT = STARTUP_TIMEOUT + RENDER_TIMEOUT + PRINT_TIMEOUT;

const RENDERED_BINDING = "__tamponRendered";

type EventHandler = (params: Record<string, unknown>) => void;

class CdpSession {
  private ws: WebSocket;
  private nextId = 0;
  private pending = new Map<
    number,
    { resolve: (result: Record<string, unknown>) => void; reject: (error: Error) => void }
  >();
  private handlers = new Map<string, EventHandler>();

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (message.method) {
        this.handlers.get(message.method)?.(message.params ?? {});
        return;
      }
      const request = this.pending.get(message.id);
      if (!request) return;
      this.pending.delete(message.id);
      if (message.error) {
        request.reject(new Error(`CDP ${message.error.message ?? JSON.stringify(message.error)}`));
      } else {
        request.resolve(message.result);
      }
    });
    const rejectAll = () => {
      for (const { reject } of this.pending.values()) {
        reject(new Error("CDP connection lost: Chromium exited mid-job"));
      }
      this.pending.clear();
    };
    ws.addEventListener("close", rejectAll);
    ws.addEventListener("error", rejectAll);
  }

  static connect(url: string): Promise<CdpSession> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.addEventListener("open", () => resolve(new CdpSession(ws)));
      ws.addEventListener("error", () => reject(new Error(`Cannot connect to CDP at ${url}`)));
    });
  }

  send(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
  ): Promise<Record<string, any>> {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  on(method: string, handler: EventHandler) {
    this.handlers.set(method, handler);
  }

  close() {
    this.ws.close();
  }
}

// No local timeout: the job deadline kills Chromium, which closes the stream.
async function waitForDevToolsEndpoint(
  stderr: ReadableStream<Uint8Array>,
): Promise<{ endpoint: string; recentStderr: () => string }> {
  const decoder = new TextDecoder();
  const reader = stderr.getReader();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const match = buffer.match(/DevTools listening on (ws:\/\/\S+)/);
    if (match) {
      // Chromium blocks if its stderr pipe fills up, so keep draining it.
      (async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer = (buffer + decoder.decode(value, { stream: true })).slice(-500);
          }
        } catch {}
      })();
      return { endpoint: match[1], recentStderr: () => buffer };
    }
  }
  throw new Error(`Chromium did not announce a DevTools endpoint: ${buffer.trim().slice(-500)}`);
}

function deadline(ms: number): { promise: Promise<never>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout>;
  const promise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Print job timed out after ${ms} ms`)), ms);
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

export async function printToPdf(url: string, pdfPath: string): Promise<void> {
  // A throwaway profile lets concurrent jobs run without fighting over SingletonLock.
  const profile = mkdtempSync(join(tmpdir(), "tampon-chromium-"));
  const chromium = Bun.spawn(
    [
      CHROMIUM,
      "--headless",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--hide-scrollbars",
      `--user-data-dir=${profile}`,
      "--remote-debugging-port=0",
      "about:blank",
    ],
    { stdout: "ignore", stderr: "pipe" },
  );

  let session = null as CdpSession | null;
  let recentStderr = () => "";

  const job = async () => {
    const devtools = await waitForDevToolsEndpoint(chromium.stderr);
    recentStderr = devtools.recentStderr;
    const cdp = await CdpSession.connect(devtools.endpoint);
    session = cdp;

    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Runtime.addBinding", { name: RENDERED_BINDING }, sessionId);

    const rendered = new Promise<void>((resolve, reject) => {
      cdp.on("Runtime.bindingCalled", (params) => {
        if (params.name === RENDERED_BINDING) resolve();
      });
      cdp.on("Runtime.exceptionThrown", (params) => {
        const details = params.exceptionDetails as {
          exception?: { description?: string };
          text?: string;
        };
        const description = details?.exception?.description ?? details?.text ?? "unknown error";
        log.error("print page:", description);
        reject(new Error(`Print page error: ${String(description).split("\n")[0]}`));
      });
      cdp.on("Runtime.consoleAPICalled", (params) => {
        if (params.type !== "error") return;
        const args = (params.args as { value?: unknown; description?: string }[]) ?? [];
        log.error(
          "print page console:",
          args.map((a) => a?.value ?? a?.description ?? "").join(" "),
        );
      });
    });

    await cdp.send("Page.navigate", { url }, sessionId);
    await rendered;

    const { data } = await cdp.send(
      "Page.printToPDF",
      {
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: false,
        generateDocumentOutline: true,
        marginTop: 0,
        marginRight: 0,
        marginBottom: 0,
        marginLeft: 0,
      },
      sessionId,
    );
    writeFileSync(pdfPath, Buffer.from(data as string, "base64"));
  };

  const timeout = deadline(JOB_TIMEOUT);
  try {
    await Promise.race([job(), timeout.promise]);
  } catch (err) {
    const stderr = recentStderr().trim().slice(-500);
    if (stderr) log.error("chromium:", stderr);
    throw err;
  } finally {
    timeout.cancel();
    session?.close();
    chromium.kill();
    await chromium.exited;
    rmSync(profile, { recursive: true, force: true });
  }
}
