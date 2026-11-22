// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

// The language a person's system speaks, for the sentences that tell them what
// is wrong in their text: the first of these variables that is set, as the
// locale rules have it (LC_ALL over LC_MESSAGES over LANG).
const LOCALE_VARIABLES = ["LC_ALL", "LC_MESSAGES", "LANG"];

// A locale, fr_FR.UTF-8 or fr@euro, is its language, then what narrows it:
// a territory, a codeset, a modifier.
const LANGUAGE_END = /[_.@-]/;

// An ISO 639 code. It names a catalog file, so nothing else may through it;
// the C and POSIX locales, which name no language, are not one.
const LANGUAGE_CODE = /^[a-z]{2,3}$/;

// English when nothing is set or the locale names no language. A language no
// catalog has is the reader's to answer in English.
export function systemLanguage(env: Record<string, string | undefined> = process.env): string {
  const locale = LOCALE_VARIABLES.map((name) => env[name]).find((value) => value);
  const language = locale?.split(LANGUAGE_END)[0].toLowerCase() ?? "";
  return LANGUAGE_CODE.test(language) ? language : "en";
}
