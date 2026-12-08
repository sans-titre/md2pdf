// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, expect, test } from "bun:test";
import { PassThrough } from "node:stream";
import { terminalAsk } from "../src/ask";

// A terminal that is two streams: what is typed, and what is shown.
function terminal() {
  const input = new PassThrough();
  const output = new PassThrough();
  let shown = "";
  output.on("data", (chunk) => {
    shown += chunk;
  });
  return { input, output, shown: () => shown };
}

describe("a question put at the terminal", () => {
  test("is shown, and the line typed is the answer", async () => {
    const { input, output, shown } = terminal();
    const asked = terminalAsk("Numbers? ", { input, output });
    setImmediate(() => input.write("1 3\n"));
    expect(await asked).toBe("1 3");
    expect(shown()).toContain("Numbers? ");
  });

  test("nothing typed is an empty answer", async () => {
    const { input, output } = terminal();
    const asked = terminalAsk("Numbers? ", { input, output });
    setImmediate(() => input.write("\n"));
    expect(await asked).toBe("");
  });

  test("the end of the input is an empty answer, not a question left waiting", async () => {
    const { input, output } = terminal();
    const asked = terminalAsk("Numbers? ", { input, output });
    setImmediate(() => input.end());
    expect(await asked).toBe("");
  });
});
