// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const BOOTSTRAP = resolve(import.meta.dir, "../src/bootstrap.ts");

// config.ts reads its folders when first loaded, so each launch is a process of its own.
function launch(root: string, home: string): void {
  const run = Bun.spawnSync(
    ["bun", "-e", `import { seedUserSpace } from "${BOOTSTRAP}"; seedUserSpace();`],
    {
      env: {
        ...process.env,
        TAMPON_ROOT: root,
        TAMPON_USER_SPACE: "1",
        TAMPON_OUTPUT_DIR: home,
        TAMPON_LOG_DIR: join(home, "log"),
      },
    },
  );
  if (run.exitCode !== 0) throw new Error(run.stderr.toString());
}

function bundle(): { root: string; home: string } {
  const dir = mkdtempSync(join(tmpdir(), "tampon-bootstrap-"));
  const root = join(dir, "bundle");
  mkdirSync(join(root, "templates", "report"), { recursive: true });
  mkdirSync(join(root, "examples"), { recursive: true });
  writeFileSync(join(root, "templates", "report", "report.css"), "bundled");
  writeFileSync(join(root, "examples", "memo.md"), "# Bundled");
  return { root, home: join(dir, "Tampon") };
}

describe("seedUserSpace", () => {
  test("copies the template folders and the examples on first launch", () => {
    const { root, home } = bundle();
    launch(root, home);
    expect(readFileSync(join(home, "templates", "report", "report.css"), "utf8")).toBe("bundled");
    expect(readFileSync(join(home, "examples", "memo.md"), "utf8")).toBe("# Bundled");
  });

  test("keeps a file the user edited and adds a folder an upgrade brings", () => {
    const { root, home } = bundle();
    launch(root, home);
    writeFileSync(join(home, "templates", "report", "report.css"), "edited");
    mkdirSync(join(root, "templates", "poster"));
    writeFileSync(join(root, "templates", "poster", "poster.css"), "new");
    launch(root, home);
    expect(readFileSync(join(home, "templates", "report", "report.css"), "utf8")).toBe("edited");
    expect(readFileSync(join(home, "templates", "poster", "poster.css"), "utf8")).toBe("new");
  });
});
