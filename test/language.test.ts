// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

import { describe, expect, test } from "bun:test";
import { systemLanguage } from "../src/language";

describe("systemLanguage", () => {
  test("cuts a locale to its language", () => {
    expect(systemLanguage({ LANG: "fr_FR.UTF-8" })).toBe("fr");
    expect(systemLanguage({ LANG: "de_AT@euro" })).toBe("de");
    expect(systemLanguage({ LANG: "pt-BR" })).toBe("pt");
    expect(systemLanguage({ LANG: "en" })).toBe("en");
  });

  test("takes LC_ALL over LC_MESSAGES over LANG", () => {
    expect(systemLanguage({ LC_ALL: "fr_FR.UTF-8", LC_MESSAGES: "de_DE", LANG: "en_US" })).toBe(
      "fr",
    );
    expect(systemLanguage({ LC_MESSAGES: "de_DE", LANG: "en_US" })).toBe("de");
    expect(systemLanguage({ LANG: "en_US" })).toBe("en");
  });

  test("passes over a variable that is empty", () => {
    expect(systemLanguage({ LC_ALL: "", LANG: "fr_FR.UTF-8" })).toBe("fr");
  });

  test("is English when nothing is set", () => {
    expect(systemLanguage({})).toBe("en");
  });

  test("is English for a locale that names no language", () => {
    expect(systemLanguage({ LANG: "C" })).toBe("en");
    expect(systemLanguage({ LANG: "C.UTF-8" })).toBe("en");
    expect(systemLanguage({ LANG: "POSIX" })).toBe("en");
    expect(systemLanguage({ LANG: "../../etc/passwd" })).toBe("en");
  });

  test("lets the first variable that is set decide, even if it is the C locale", () => {
    expect(systemLanguage({ LC_ALL: "C", LANG: "fr_FR.UTF-8" })).toBe("en");
  });
});
