// SPDX-License-Identifier: GPL-3.0-or-later

// md2pdf --watch: what a save in a watched folder asks of the command. The
// text's folder holds the text and its images, the templates' folder the
// template; a save in either makes the PDF again, the PDF reader reloading it
// by itself, as md2web's `make site watch` builds a site again.

import { type FSWatcher, watch } from "node:fs";
import { sep } from "node:path";

// An editor saves a file in a burst of events (a temporary file, a rename, a
// change): the PDF is made once they are quiet.
export const QUIET_MS = 200;

// A save that changes the PDF: of a file the folder's `takes` names (in the
// text's folder, the text and its images; anything in the templates'), never
// an editor's own files (hidden, or a backup ending in ~), nor the hidden
// folder the command writes its PDF through (.md2pdf-…). Anything else in the
// text's folder (the PDF itself, a log, another text) brings no round, which
// would otherwise bring the next.
export function concerns(name: string, takes: (name: string) => boolean = () => true): boolean {
  if (name.split(sep).some((part) => part.startsWith(".") || part.endsWith("~"))) return false;
  return takes(name);
}

export type Watched = { folder: string; takes?: (name: string) => boolean };

// then() at each save that concerns a watched folder, once the saves are
// quiet; a save during a round brings one more round after it, never two at
// once. → a function that stops watching.
export function onSaves(
  watched: Watched[],
  then: () => Promise<void>,
  quiet = QUIET_MS,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let again = false;

  const schedule = (): void => {
    clearTimeout(timer);
    timer = setTimeout(round, quiet);
  };
  const round = async (): Promise<void> => {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      await then();
    } finally {
      running = false;
      if (again) {
        again = false;
        schedule();
      }
    }
  };

  const watchers: FSWatcher[] = watched.map(({ folder, takes }) =>
    // A system that does not name the file is taken as a save that concerns.
    watch(folder, { recursive: true }, (_event, name) => {
      if (name === null || concerns(String(name), takes)) schedule();
    }),
  );
  return () => {
    clearTimeout(timer);
    for (const watcher of watchers) watcher.close();
  };
}
