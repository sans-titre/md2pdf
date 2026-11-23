// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { serve } from "bun";
import { speak } from "../reader/index.js";
import { seedUserSpace } from "./bootstrap";
import { DoorError } from "./checks";
import { compose, preview } from "./compose";
import { BASE, OUTPUT_DIR, UI_DIR } from "./config";
import { checkRequest } from "./guard";
import { systemLanguage } from "./language";
import { log } from "./log";
import { listPrinters, type Printer, PrinterError, readPrinter } from "./printers";
import { Refusal } from "./refusals";
import type { Metadata } from "./renderer";
import { answerFetch, routeOf, serveFile } from "./routes";
import { listTemplates, TemplateError } from "./template";

const HOST = process.env.TAMPON_HOST ?? "127.0.0.1";
const OPEN_BROWSER = !process.env.TAMPON_NO_BROWSER;
const PORT_RANGE = Array.from({ length: 20 }, (_, i) => 3000 + i);

function openInBrowser(url: string) {
  try {
    Bun.spawn(["xdg-open", url], { stdout: "ignore", stderr: "ignore" });
  } catch {}
}

async function handle(req: Request, port: number): Promise<Response> {
  const rejection = checkRequest({
    method: req.method,
    host: req.headers.get("host"),
    origin: req.headers.get("origin"),
    contentType: req.headers.get("content-type"),
  });
  if (rejection) return new Response(rejection.message, { status: rejection.status });

  const route = routeOf(new URL(req.url).pathname);

  if (req.method === "GET") {
    // What the printer fetches: the page, the template's files, the profiles
    // and the images, which the command answers in the same way.
    const fetched = answerFetch(route);
    if (fetched) return fetched;
    if (route === "" || route === "/") return serveFile(UI_DIR, "index.html");
    if (route === "/templates") return Response.json(listTemplates());
    if (route === "/printers") return Response.json(listPrinters());
    if (route === "/health") return Response.json({ application: "tampon" });
    if (route?.startsWith("/ui/")) return serveFile(UI_DIR, route.slice("/ui/".length));
    if (route?.startsWith("/output/")) return serveFile(OUTPUT_DIR, route.slice("/output/".length));
    if (route?.startsWith("/preview/")) {
      const template = route.slice("/preview/".length);
      if (!listTemplates().includes(template)) {
        return new Response("Unknown template", { status: 404 });
      }
      const pdf = await preview(template, port);
      if (!pdf) return new Response("This template has no starter", { status: 404 });
      return new Response(pdf, { headers: { "Content-Type": "application/pdf" } });
    }
  }

  if (req.method === "POST" && route === "/compose") {
    let body: {
      markdown?: unknown;
      template?: unknown;
      meta?: Metadata;
      filename?: string | null;
      printer?: unknown;
    };
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { markdown, template, meta = {}, filename, printer: printerName } = body;
    if (typeof markdown !== "string" || !markdown.trim()) {
      return Response.json({ error: "Empty content" }, { status: 400 });
    }
    if (typeof template !== "string" || !listTemplates().includes(template)) {
      return Response.json({ error: "Unknown template" }, { status: 400 });
    }
    // An accessible PDF (PDF/UA) names its document.
    if (typeof meta.title !== "string" || !meta.title.trim()) {
      return Response.json({ error: "Missing title" }, { status: 400 });
    }

    // No printer: a PDF for the screen. A printer: a PDF for it, PDF/X-4.
    let printer: Printer | null = null;
    if (printerName !== undefined && printerName !== null) {
      if (typeof printerName !== "string" || !listPrinters().includes(printerName)) {
        return Response.json({ error: "Unknown printer" }, { status: 400 });
      }
      try {
        printer = readPrinter(printerName);
      } catch (err) {
        if (!(err instanceof PrinterError)) throw err;
        return Response.json({ error: err.message }, { status: 400 });
      }
    }

    log.info(
      `Compose request: template=${template} printer=${printerName ?? "none"} title="${meta.title ?? ""}"`,
    );
    try {
      const output = await compose(markdown, template, meta, filename ?? null, port, printer);
      log.info(`Ready: ${output}`);
      return Response.json({ file: output });
    } catch (err) {
      // What the client wrote and the reader does not take: all of it, told
      // once, for them to fix; not a failure of Tampon, so not in the log.
      if (err instanceof Refusal) {
        return Response.json({ error: err.message, told: err.told }, { status: 400 });
      }
      // What the door refuses: a template's fault, or a character a printer's
      // PDF cannot have.
      if (err instanceof TemplateError || err instanceof DoorError) {
        return Response.json({ error: err.message }, { status: 400 });
      }
      log.error("Compose failed:", err);
      return Response.json({ error: String(err) }, { status: 500 });
    }
  }

  return new Response("Not found", { status: 404 });
}

function start() {
  const ports = process.env.PORT ? [Number(process.env.PORT)] : PORT_RANGE;

  let lastError: unknown;
  for (const port of ports) {
    try {
      return serve({
        port,
        hostname: HOST,
        fetch: async (req) => {
          try {
            return await handle(req, port);
          } catch (err) {
            log.error("Request failed:", err);
            return Response.json({ error: String(err) }, { status: 500 });
          }
        },
      });
    } catch (err) {
      if ((err as { code?: string })?.code !== "EADDRINUSE") throw err;
      lastError = err;
    }
  }
  throw lastError ?? new Error("No port available");
}

async function findRunningInstance(): Promise<string | null> {
  const probes = PORT_RANGE.map(async (port) => {
    try {
      const response = await fetch(`http://127.0.0.1:${port}${BASE}/health`, {
        signal: AbortSignal.timeout(300),
      });
      const body = (await response.json()) as { application?: string };
      return body.application === "tampon" ? `http://localhost:${port}${BASE}` : null;
    } catch {
      return null;
    }
  });
  return (await Promise.all(probes)).find((url) => url) ?? null;
}

// Launching Tampon again from the desktop menu reopens the running instance.
if (!process.env.PORT && OPEN_BROWSER) {
  const running = await findRunningInstance();
  if (running) {
    log.info(`Tampon is already running at ${running}, reopening it`);
    openInBrowser(running);
    process.exit(0);
  }
}

// The reader tells what is wrong in a text in the language of the system.
speak(systemLanguage());
seedUserSpace();

const server = start();
const url = `http://localhost:${server.port}${BASE}`;
log.info(`Tampon running at ${url}`);
if (OPEN_BROWSER) openInBrowser(url);
