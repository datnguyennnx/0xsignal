/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";

import "../../../../test/setup";

import { act, cleanup, renderHook } from "@testing-library/react";

import {
  setCalendarDayCategory,
  setCalendarDayImpact,
  useCalendarDayFilters,
} from "./use-calendar-day";

afterEach(() => {
  cleanup();
  setCalendarDayCategory(undefined);
  setCalendarDayImpact(undefined);
});

describe("calendar day filters store", () => {
  test("starts with no filters", () => {
    const { result } = renderHook(() => useCalendarDayFilters());

    expect(result.current.category).toBeUndefined();
    expect(result.current.impact).toBeUndefined();
  });

  test("holds a category and an impact together", () => {
    const { result } = renderHook(() => useCalendarDayFilters());

    act(() => {
      setCalendarDayCategory("macro");
      setCalendarDayImpact("high");
    });

    expect(result.current.category).toBe("macro");
    expect(result.current.impact).toBe("high");
  });

  test("setters merge and keep the other filter", () => {
    const { result } = renderHook(() => useCalendarDayFilters());

    act(() => setCalendarDayImpact("medium"));
    act(() => setCalendarDayCategory("fx"));

    expect(result.current.category).toBe("fx");
    expect(result.current.impact).toBe("medium");

    act(() => setCalendarDayCategory("crypto"));
    expect(result.current.category).toBe("crypto");
    expect(result.current.impact).toBe("medium");
  });

  test("clearing the impact keeps the category", () => {
    const { result } = renderHook(() => useCalendarDayFilters());

    act(() => {
      setCalendarDayCategory("macro");
      setCalendarDayImpact("low");
    });
    act(() => setCalendarDayImpact(undefined));

    expect(result.current.category).toBe("macro");
    expect(result.current.impact).toBeUndefined();
  });

  test("clearing the category keeps the impact", () => {
    const { result } = renderHook(() => useCalendarDayFilters());

    act(() => {
      setCalendarDayCategory("macro");
      setCalendarDayImpact("low");
    });
    act(() => setCalendarDayCategory(undefined));

    expect(result.current.category).toBeUndefined();
    expect(result.current.impact).toBe("low");
  });

  test("re-setting the same values keeps the snapshot reference", () => {
    const { result } = renderHook(() => useCalendarDayFilters());

    act(() => {
      setCalendarDayCategory("crypto");
      setCalendarDayImpact("high");
    });
    const snapshot = result.current;

    act(() => {
      setCalendarDayCategory("crypto");
      setCalendarDayImpact("high");
    });

    expect(result.current).toBe(snapshot);
  });
});
