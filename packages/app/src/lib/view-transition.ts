/** Local subset of the View Transitions API; avoids depending on the TS lib. */
export type ViewTransitionLike = { finished: Promise<unknown> };

/** Root flag CSS reads to suppress a component's own enter animation. */
const VIEW_TRANSITION_ATTR = "data-view-transition";

export function isViewTransition(value: unknown): value is ViewTransitionLike {
  return (
    typeof value === "object" &&
    value !== null &&
    "finished" in value &&
    value.finished instanceof Promise
  );
}

function viewTransitionStarter(): ((update: () => void) => ViewTransitionLike) | undefined {
  if (typeof document === "undefined") return undefined;
  const start: unknown = Reflect.get(document, "startViewTransition");
  if (typeof start !== "function") return undefined;
  return (update: () => void) => {
    const transition: unknown = Reflect.apply(start, document, [update]);
    return isViewTransition(transition) ? transition : { finished: Promise.resolve() };
  };
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export type ViewTransitionScope = "page" | "surface";

export type ViewTransitionOptions = {
  /** `false` applies the update with no snapshot at all. */
  animate?: boolean | undefined;
  /**
   * `page` cross-fades the whole document, which is what a palette swap wants.
   * `surface` leaves the page's pixels untouched, so a named surface morphs on
   * its own instead of under a second, full-page cross-fade.
   */
  scope?: ViewTransitionScope;
};

/**
 * The one owner of every view transition: it decides whether a snapshot runs,
 * flags the root while it does, and clears that flag once it settles.
 */
export function withViewTransition(update: () => void, options: ViewTransitionOptions = {}): void {
  const start = options.animate === false ? undefined : viewTransitionStarter();
  if (start === undefined || typeof document === "undefined" || prefersReducedMotion()) {
    update();
    return;
  }

  const root = document.documentElement;
  // The root element is captured by default; dropping its name holds the page
  // still so the surface is the only layer that moves.
  const holdPage = options.scope === "surface" && root.style.viewTransitionName !== "none";
  const pageName = holdPage ? root.style.viewTransitionName : undefined;
  if (holdPage) root.style.viewTransitionName = "none";
  root.dataset.viewTransition = "active";

  const transition = start(update);
  void transition.finished
    .catch(() => {})
    .finally(() => {
      root.removeAttribute(VIEW_TRANSITION_ATTR);
      if (pageName !== undefined) root.style.viewTransitionName = pageName;
    });
}
