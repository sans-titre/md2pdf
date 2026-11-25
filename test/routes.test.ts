// SPDX-License-Identifier: GPL-3.0-or-later

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "bun";
import { BASE } from "../src/config";
import { answerFetch, hold, imagesRoute, release, routeOf } from "../src/routes";

const TOKEN = "0a1b2c3d";
let dir: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "tampon-routes-"));
  mkdirSync(join(dir, "images"));
  writeFileSync(join(dir, "images", "map.svg"), "<svg/>");
  writeFileSync(join(dir, "night.svg"), '<svg fill="none"><path stroke="#000"/></svg>');
  writeFileSync(join(dir, "my photo.png"), "png bytes");
  writeFileSync(join(dir, "secret.txt"), "not an image of the page");
  hold(TOKEN, {
    html: "<p>the page</p>",
    images: new Map([
      [
        "images/map.svg",
        { path: join(dir, "images", "map.svg"), relative: "", type: "image/svg+xml" },
      ],
      ["my photo.png", { path: join(dir, "my photo.png"), relative: "", type: "image/png" }],
    ]),
    inverted: new Map([
      ["night.svg", { path: join(dir, "night.svg"), relative: "", type: "image/svg+xml" }],
    ]),
  });
});

afterAll(() => release(TOKEN));

const answer = (route: string) => answerFetch(route) as Response;

describe("routeOf", () => {
  test("cuts the application's own path, and answers null for another", () => {
    expect(routeOf(`${BASE}/files/x`)).toBe("/files/x");
    expect(routeOf(BASE)).toBe("");
    expect(routeOf("/elsewhere")).toBeNull();
  });
});

describe("imagesRoute", () => {
  test("is where the server answers an image of a composition, and a drawing a box inverts", () => {
    expect(imagesRoute(TOKEN)).toBe(`${BASE}/files/${TOKEN}/`);
    expect(imagesRoute(TOKEN, true)).toBe(`${BASE}/inverted/${TOKEN}/`);
    expect(answer(`${routeOf(imagesRoute(TOKEN))}my%20photo.png`).status).toBe(200);
    expect(answer(`${routeOf(imagesRoute(TOKEN, true))}night.svg`).status).toBe(200);
  });
});

describe("answerFetch, the page", () => {
  test("answers a held page as HTML, and says it expired once released", async () => {
    const page = answer(`/print/${TOKEN}`);
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(await page.text()).toBe("<p>the page</p>");

    hold("gone", { html: "x", images: new Map(), inverted: new Map() });
    release("gone");
    expect(answer("/print/gone").status).toBe(404);
  });
});

describe("answerFetch, the images", () => {
  test("answers a checked image with its format's type", async () => {
    const svg = answer(`/files/${TOKEN}/images/map.svg`);
    expect(svg.status).toBe(200);
    expect(svg.headers.get("content-type")).toBe("image/svg+xml");
    expect(await svg.text()).toBe("<svg/>");
    expect(answer(`/files/${TOKEN}/my%20photo.png`).headers.get("content-type")).toBe("image/png");
  });

  test("answers nothing that was not checked, whatever path it is asked for", () => {
    for (const path of [
      "secret.txt",
      "images",
      "../secret.txt",
      "..%2Fsecret.txt",
      "%2Fetc%2Fhostname",
      "images/map.svg/",
      "%E0%A4%A",
    ]) {
      expect(answer(`/files/${TOKEN}/${path}`).status).toBe(404);
    }
  });

  test("answers a drawing a box inverts with its colours turned, and only under that route", async () => {
    const night = answer(`/inverted/${TOKEN}/night.svg`);
    expect(night.headers.get("content-type")).toBe("image/svg+xml");
    expect(await night.text()).toBe(
      '<svg color="#ffffff" fill="none"><path stroke="#ffffff"/></svg>',
    );
    expect(answer(`/files/${TOKEN}/night.svg`).status).toBe(404);
    expect(answer(`/inverted/${TOKEN}/images/map.svg`).status).toBe(404);
    expect(answer(`/inverted/${TOKEN}/../secret.txt`).status).toBe(404);
  });

  test("answers nothing for another token, a released one, or no path", () => {
    expect(answer("/files/other/images/map.svg").status).toBe(404);
    expect(answer(`/files/${TOKEN}`).status).toBe(404);
    expect(answer(`/files/${TOKEN}/`).status).toBe(404);
  });

  test("stops answering once the composition is released", () => {
    hold("short", {
      html: "x",
      images: new Map([
        ["a.png", { path: join(dir, "my photo.png"), relative: "", type: "image/png" }],
      ]),
      inverted: new Map(),
    });
    expect(answer("/files/short/a.png").status).toBe(200);
    release("short");
    expect(answer("/files/short/a.png").status).toBe(404);
  });
});

describe("answerFetch, the template's and the printer's files", () => {
  test("answers a file of a template folder with its type", async () => {
    const css = answer("/templates/report/report.css");
    expect(css.status).toBe(200);
    expect(css.headers.get("content-type")).toBe("text/css; charset=utf-8");
    expect(
      answer("/templates/report/fonts/AtkinsonHyperlegible-Regular.ttf").headers.get(
        "content-type",
      ),
    ).toBe("font/ttf");
  });

  test("answers a profile, and not a path that leaves the folder or a folder", () => {
    expect(answer("/profiles/FOGRA39.icc").status).toBe(200);
    expect(answer("/templates/..%2FREADME.md").status).toBe(400);
    expect(answer("/templates/../README.md").status).toBe(400);
    expect(answer("/templates/report").status).toBe(404);
    expect(answer("/templates/nope/nope.css").status).toBe(404);
  });

  test("leaves every other route to the caller", () => {
    expect(answerFetch("/templates")).toBeUndefined();
    expect(answerFetch("/health")).toBeUndefined();
    expect(answerFetch("")).toBeUndefined();
    expect(answerFetch(null)).toBeUndefined();
  });
});

describe("answerFetch, over HTTP", () => {
  test("serves what a printer fetches from a server on a port the system picks", async () => {
    const server = serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: (req) =>
        answerFetch(routeOf(new URL(req.url).pathname)) ??
        new Response("Not found", { status: 404 }),
    });
    try {
      const url = `http://127.0.0.1:${server.port}${BASE}`;
      const image = await fetch(`${url}/files/${TOKEN}/images/map.svg`);
      expect(image.headers.get("content-type")).toBe("image/svg+xml");
      expect(await image.text()).toBe("<svg/>");
      expect((await fetch(`${url}/print/${TOKEN}`)).status).toBe(200);
      expect((await fetch(`${url}/files/${TOKEN}/secret.txt`)).status).toBe(404);
    } finally {
      server.stop(true);
    }
  });
});
