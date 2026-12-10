/// <reference types="bun-types" />
import { beforeEach, describe, expect, test } from "bun:test";

import "../../test/setup";

import {
  THEME_STORAGE_KEY,
  readThemePreference,
  resolveThemeMode,
  writeThemePreference,
} from "./apply-theme";

describe("theme persistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("reads system when the key is missing", () => {
    expect(readThemePreference()).toBe("system");
  });

  test("reads system when the stored payload is corrupt JSON", () => {
    localStorage.setItem(THEME_STORAGE_KEY, '{"theme":');
    expect(readThemePreference()).toBe("system");
  });

  test("writes and reads back an explicit preference", () => {
    writeThemePreference("light");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(readThemePreference()).toBe("light");

    writeThemePreference("dark");
    expect(readThemePreference()).toBe("dark");
  });

  test("an OS change resolves only the system preference", () => {
    expect(resolveThemeMode({ theme: "system", systemTheme: "dark" })).toBe("dark");
    expect(resolveThemeMode({ theme: "system", systemTheme: "light" })).toBe("light");
    expect(resolveThemeMode({ theme: "light", systemTheme: "dark" })).toBe("light");
    expect(resolveThemeMode({ theme: "dark", systemTheme: "light" })).toBe("dark");
  });
});
