import { REST_GRACE_MS } from "@/lib/timing";

export interface RestFallbackGate {
  /** Mark the stream live (`true`) or unconfirmed (`false`). */
  setLive(live: boolean): void;
  dispose(): void;
}

export function createRestFallbackGate(
  onOpen: () => void,
  graceMs: number = REST_GRACE_MS,
): RestFallbackGate {
  let opened = false;
  let hasBeenLive = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clear = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const open = (): void => {
    if (opened) return;
    opened = true;
    clear();
    onOpen();
  };

  const schedule = (): void => {
    if (opened || timer !== null) return;
    timer = setTimeout(open, graceMs);
  };

  return {
    setLive: (live) => {
      if (live) {
        hasBeenLive = true;
        clear();
        return;
      }
      // Once a stream had been confirmed, a disconnect is a real outage: fall
      // back immediately instead of leaving the consumer on stale data.
      if (hasBeenLive) open();
      else schedule();
    },
    dispose: clear,
  };
}
