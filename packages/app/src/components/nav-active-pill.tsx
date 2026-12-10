import * as React from "react";
import { puckBox } from "@/lib/motion/puck";
import { observeResize } from "@/lib/resize-observer";

interface NavActivePillProps {
  readonly track: HTMLElement | null;
}

export function NavActivePill({ track }: NavActivePillProps) {
  const pillRef = React.useRef<HTMLSpanElement>(null);

  const measure = React.useCallback(() => {
    const pill = pillRef.current;
    if (track === null || pill === null) return;

    const active = track.querySelector<HTMLElement>('[aria-current="page"]');
    const trackBox = track.getBoundingClientRect();
    const activeBox = active?.getBoundingClientRect();
    const box =
      activeBox === undefined
        ? { x: 0, width: 0 }
        : puckBox(activeBox.left, activeBox.width, trackBox.left, trackBox.width);

    pill.style.setProperty("--puck-x", String(box.x));
    pill.style.setProperty("--puck-w", String(box.width));
  }, [track]);

  React.useEffect(() => {
    measure();
  });

  React.useEffect(() => {
    if (track === null) return () => {};
    return observeResize(track, measure);
  }, [track, measure]);

  return (
    <span
      ref={pillRef}
      data-slot="nav-active-pill"
      aria-hidden="true"
      className="nav-active-pill"
    />
  );
}
