/// <reference types="bun-types" />
import { beforeEach, describe, expect, test } from "bun:test";

import "../../test/setup";

import {
  migratePersistedAppState,
  selectPersistedAppState,
  useAppStore,
} from "../stores/use-app-store";

const WHALE = "0x0000000000000000000000000000000000000002";
const THEME_STORAGE_KEY = "vite-ui-theme";

describe("persisted app store", () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState({ theme: "system", systemTheme: "light" });
  });

  test("addresses stored by earlier versions are dropped from the blob and from the live store", () => {
    const migrated = migratePersistedAppState({
      theme: "light",
      activeAddress: WHALE,
      viewedAddress: WHALE,
    });

    expect(migrated).toEqual({ theme: "light" });
    expect("activeAddress" in migrated).toBe(false);

    const state = useAppStore.getState();
    expect(Object.hasOwn(state, "activeAddress")).toBe(false);
    expect(Object.hasOwn(state, "setActiveAddress")).toBe(false);
    expect(Object.hasOwn(state, "clearActiveAddress")).toBe(false);
  });

  test("the theme defaults to system and only an explicit dark survives migration", () => {
    expect(useAppStore.getState().theme).toBe("system");

    useAppStore.getState().setSystemTheme("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    useAppStore.getState().setSystemTheme("light");
    expect(document.documentElement.classList.contains("light")).toBe(true);

    expect(migratePersistedAppState({ theme: "dark" })).toEqual({ theme: "system" });
    expect(migratePersistedAppState({ theme: "neon" })).toEqual({ theme: "system" });
    expect(migratePersistedAppState(null)).toEqual({ theme: "system" });

    localStorage.setItem(THEME_STORAGE_KEY, "dark");
    expect(migratePersistedAppState({ theme: "dark" })).toEqual({ theme: "dark" });
    expect(migratePersistedAppState({ theme: "light" })).toEqual({ theme: "light" });
  });

  test("partialize keeps only the theme", () => {
    const persisted = selectPersistedAppState({ theme: "system" });
    expect(persisted).toEqual({ theme: "system" });
    expect(Object.keys(persisted)).toEqual(["theme"]);
  });
});
