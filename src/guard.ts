// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

// Tampon only talks to its own UI. Any web page the user visits can send requests
// to localhost, so refuse what a browser would send on behalf of another site.

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

export type RequestInfo = {
  method: string;
  host: string | null;
  origin: string | null;
  contentType: string | null;
};

export type Rejection = { status: number; message: string };

function isLocalAuthority(authority: string): boolean {
  return LOCAL_HOSTNAMES.has(authority.replace(/:\d+$/, "").toLowerCase());
}

export function checkRequest({ method, host, origin, contentType }: RequestInfo): Rejection | null {
  // A foreign Host header means DNS rebinding: a remote name pointing at 127.0.0.1.
  if (!host || !isLocalAuthority(host)) return { status: 403, message: "Forbidden host" };

  if (origin !== null) {
    let originAuthority: string;
    try {
      originAuthority = new URL(origin).host;
    } catch {
      return { status: 403, message: "Forbidden origin" };
    }
    if (!isLocalAuthority(originAuthority)) return { status: 403, message: "Forbidden origin" };
  }

  // Requiring JSON forces browsers to preflight cross-site requests, which we never answer.
  if (method === "POST" && !contentType?.toLowerCase().startsWith("application/json")) {
    return { status: 415, message: "Content-Type must be application/json" };
  }

  return null;
}
