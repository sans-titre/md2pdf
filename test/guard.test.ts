// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { checkRequest, type RequestInfo } from "../src/guard";

const request = (overrides: Partial<RequestInfo> = {}): RequestInfo => ({
  method: "GET",
  host: "localhost:3000",
  origin: null,
  contentType: null,
  ...overrides,
});

describe("checkRequest", () => {
  test("accepts local hosts", () => {
    for (const host of ["localhost:3000", "127.0.0.1:3001", "[::1]:3000", "LOCALHOST"]) {
      expect(checkRequest(request({ host }))).toBeNull();
    }
  });

  test("rejects a foreign or missing Host header", () => {
    expect(checkRequest(request({ host: "evil.example:3000" }))?.status).toBe(403);
    expect(checkRequest(request({ host: "localhost.evil.example" }))?.status).toBe(403);
    expect(checkRequest(request({ host: null }))?.status).toBe(403);
  });

  test("accepts a local origin and rejects any other", () => {
    expect(checkRequest(request({ origin: "http://localhost:3000" }))).toBeNull();
    expect(checkRequest(request({ origin: "https://evil.example" }))?.status).toBe(403);
    expect(checkRequest(request({ origin: "null" }))?.status).toBe(403);
  });

  test("requires JSON for POST requests", () => {
    const post = { method: "POST" };
    expect(checkRequest(request({ ...post, contentType: "application/json" }))).toBeNull();
    expect(
      checkRequest(request({ ...post, contentType: "application/json; charset=utf-8" })),
    ).toBeNull();
    expect(checkRequest(request({ ...post, contentType: "text/plain" }))?.status).toBe(415);
    expect(checkRequest(request(post))?.status).toBe(415);
  });
});
