import * as React from "react";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { useLightRef } from "@/lib/light/use-light-ref";
import { puckBox } from "@/lib/motion/puck";
import { observeResize } from "@/lib/resize-observer";

/** On the chrome bar: pill shape and light, no second glass. */
const PILL_CONTENT = surfaceAttrs({ role: "pill", nested: true });

/** The one active paint: this rule and the mobile slot read the same tint and rim tokens. */
const NAV_ACTIVE_PILL_CLASS = "nav-active-pill";

interface NavActivePillProps {
  readonly track: HTMLElement | null;
}

export function NavActivePill({ track }: NavActivePillProps) {
  const pillRef = React.useRef<HTMLSpanElement>(null);
  const lightRef = useLightRef();

  const attachPill = React.useCallback(
    (node: HTMLSpanElement | null) => {
      pillRef.current = node;
      return lightRef(node);
    },
    [lightRef],
  );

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
      {...PILL_CONTENT}
      ref={attachPill}
      data-slot="nav-active-pill"
      aria-hidden="true"
      className={NAV_ACTIVE_PILL_CLASS}
    />
  );
}
