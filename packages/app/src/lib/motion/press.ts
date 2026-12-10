const CONTROL = '[data-role="control"]';

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value));
}

function place(node: HTMLElement, event: PointerEvent): void {
  const rect = node.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const x = clampPercent(((event.clientX - rect.left) / rect.width) * 100);
  const y = clampPercent(((event.clientY - rect.top) / rect.height) * 100);
  node.style.setProperty("--px", `${x.toFixed(2)}%`);
  node.style.setProperty("--py", `${y.toFixed(2)}%`);
}

function down(event: PointerEvent): void {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const node = target.closest<HTMLElement>(CONTROL);
  if (node === null) return;

  place(node, event);
}

export function installPress(): () => void {
  if (typeof document === "undefined") return () => {};

  document.addEventListener("pointerdown", down, { passive: true });

  return () => {
    document.removeEventListener("pointerdown", down);
  };
}
