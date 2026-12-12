import type { OverlayEntry } from "./overlay-types";

export interface OverlayStack {
  open(entry: OverlayEntry): string;
  close(id: string): void;
  closeTop(): void;
  getSnapshot(): readonly OverlayEntry[];
  subscribe(listener: () => void): () => void;
}

const EMPTY: readonly OverlayEntry[] = [];

export function createOverlayStack(): OverlayStack {
  let entries: readonly OverlayEntry[] = EMPTY;
  const listeners = new Set<() => void>();

  function commit(next: readonly OverlayEntry[]): void {
    entries = next;
    for (const listener of listeners) listener();
  }

  function close(id: string): void {
    if (!entries.some((entry) => entry.id === id)) return;

    // Parent closure: an id removes itself plus every descendant, however deep.
    const removed = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const entry of entries) {
        if (removed.has(entry.id)) continue;
        if (entry.parentId !== undefined && removed.has(entry.parentId)) {
          removed.add(entry.id);
          grew = true;
        }
      }
    }

    commit(entries.filter((entry) => !removed.has(entry.id)));
  }

  return {
    open(entry) {
      const index = entries.findIndex((current) => current.id === entry.id);
      if (index === -1) {
        commit([...entries, entry]);
      } else {
        const next = [...entries];
        next[index] = entry;
        commit(next);
      }
      return entry.id;
    },
    close,
    closeTop() {
      const top = entries.at(-1);
      if (top !== undefined) close(top.id);
    },
    getSnapshot: () => entries,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
