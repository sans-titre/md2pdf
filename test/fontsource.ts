// SPDX-License-Identifier: GPL-3.0-or-later

// What the tests of `font add` hand over in place of the network and fontTools:
// Fontsource's answer for Inter, cut from the real one (two subsets, two weights,
// both styles), and a fetch and a merge that are fakes.

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Ask, FontTools } from "../src/font-add";

export const API = "https://api.fontsource.org/v1/fonts/";
export const LICENCE_TEXT = "Invented licence text of the font.\n";

export const INTER: Record<string, any> = JSON.parse(
  readFileSync(join(import.meta.dir, "fixtures", "fontsource-inter.json"), "utf8"),
);

// The same answer, as another version of the font is.
export const inVersion = (answer: unknown, version: string): any =>
  JSON.parse(JSON.stringify(answer).replaceAll(INTER.npmVersion, version));

// The fetch of a Fontsource that knows the fonts it is given by their ids, and
// each file as its own address (so a test reads which file went where). `failing`
// names the addresses that answer an error, or throw when it is `null`.
export type Fakes = FontTools & { asked: string[]; merges: string[][] };

export function fakeFontsource(
  answers: Record<string, unknown> = { inter: INTER },
  failing: Record<string, number | null> = {},
): Fakes {
  const asked: string[] = [];
  const merges: string[][] = [];
  const fetch = async (address: string): Promise<Response> => {
    asked.push(address);
    if (address in failing) {
      const status = failing[address];
      if (status === null)
        throw new TypeError("Unable to connect. Is the computer able to access the url?");
      return new Response("An error", { status });
    }
    if (address.startsWith(API)) {
      const answer = answers[address.slice(API.length)];
      return answer === undefined
        ? new Response("Not found", { status: 404 })
        : Response.json(answer);
    }
    if (address.endsWith("/LICENSE")) return new Response(LICENCE_TEXT);
    return new Response(address);
  };
  // The merged file is the files it is made of, in the order given.
  const merge = async (inputs: string[], output: string): Promise<void> => {
    const contents = inputs.map((input) => readFileSync(input, "utf8"));
    merges.push(contents);
    writeFileSync(output, contents.join("\n"));
  };
  return { fetch, merge, asked, merges };
}

// A person at the terminal who gives these answers in turn, the end of the input
// (an empty answer) after the last; `questions` is what they were asked.
export function fakeAsk(...answers: string[]): Ask & { questions: string[] } {
  const questions: string[] = [];
  const ask = async (question: string): Promise<string> => {
    questions.push(question);
    return answers.shift() ?? "";
  };
  return Object.assign(ask, { questions });
}

// A folder of templates holding one, `poster`, with what makes it one and a
// file of its own.
export function templatesFolder(names = ["poster"]): string {
  const dir = mkdtempSync(join(tmpdir(), "md2pdf-templates-"));
  for (const name of names) {
    mkdirSync(join(dir, name));
    writeFileSync(join(dir, name, "brick.json"), '{ "title": "text" }\n');
    writeFileSync(join(dir, name, `${name}.css`), "body { color: black; }\n");
    writeFileSync(join(dir, name, `${name}.md`), "A starter.\n");
  }
  return dir;
}
