/// <reference types="bun-types" />
import { describe, expect, mock, test } from "bun:test";

import type { SeriesMarker, Time } from "lightweight-charts";

import type { EntrySeriesMarker } from "../lib/series-markers";
import {
  createSeriesMarkersController,
  type SeriesMarkersAttach,
  type SeriesMarkersPlugin,
} from "./use-series-markers";

const marker = (time: number): EntrySeriesMarker => ({
  time: time as EntrySeriesMarker["time"],
  position: "belowBar",
  shape: "arrowDown",
  color: "#16a34a",
  size: 1,
});

const makePlugin = (): {
  plugin: SeriesMarkersPlugin;
  setMarkers: ReturnType<typeof mock>;
  detach: ReturnType<typeof mock>;
} => {
  const setMarkers = mock((_markers: SeriesMarker<Time>[]) => {});
  const detach = mock(() => {});
  return { plugin: { setMarkers, detach }, setMarkers, detach };
};

describe("series markers controller", () => {
  test("attaches once with the initial payload and does not re-apply it", () => {
    const initial = [marker(60)];
    const { plugin, setMarkers } = makePlugin();
    const attach = mock<SeriesMarkersAttach>(() => plugin);

    const controller = createSeriesMarkersController(attach, initial);
    controller.setMarkers(initial);

    expect(attach).toHaveBeenCalledTimes(1);
    expect(attach.mock.calls[0]?.[0]).toBe(initial);
    expect(setMarkers).toHaveBeenCalledTimes(0);
  });

  test("applies a changed payload on rerender, by copy", () => {
    const initial = [marker(60)];
    const next = [marker(60), marker(120)];
    const { plugin, setMarkers } = makePlugin();

    const controller = createSeriesMarkersController(() => plugin, initial);
    controller.setMarkers(next);

    expect(setMarkers).toHaveBeenCalledTimes(1);
    expect(setMarkers.mock.calls[0]?.[0]).toEqual(next);
    expect(setMarkers.mock.calls[0]?.[0]).not.toBe(next);
  });

  test("a series swap detaches the old plugin and attaches the new series", () => {
    const first = makePlugin();
    const second = makePlugin();
    const initial = [marker(60)];
    const next = [marker(120)];
    const plugins = [first.plugin, second.plugin];
    const attach = mock<SeriesMarkersAttach>(() => plugins.shift() ?? second.plugin);

    const oldController = createSeriesMarkersController(attach, initial);
    oldController.detach();
    const newController = createSeriesMarkersController(attach, next);

    expect(first.detach).toHaveBeenCalledTimes(1);
    expect(second.detach).toHaveBeenCalledTimes(0);
    expect(attach).toHaveBeenCalledTimes(2);
    expect(attach.mock.calls[1]?.[0]).toBe(next);
    expect(newController).not.toBe(oldController);
  });

  test("unmount detaches the plugin exactly once", () => {
    const { plugin, detach } = makePlugin();
    const controller = createSeriesMarkersController(() => plugin, [marker(60)]);

    controller.detach();

    expect(detach).toHaveBeenCalledTimes(1);
  });
});
