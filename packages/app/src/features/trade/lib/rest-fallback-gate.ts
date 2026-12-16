export interface RestFallbackGate {
  /** Mark the stream live (`true`) or unconfirmed (`false`). */
  setLive(live: boolean): void;
  dispose(): void;
}

export function createRestFallbackGate(onOpen: () => void): RestFallbackGate {
  let opened = false;

  const open = (): void => {
    if (opened) return;
    opened = true;
    onOpen();
  };

  return {
    setLive: (live) => {
      if (!live) open();
    },
    dispose: () => {},
  };
}
