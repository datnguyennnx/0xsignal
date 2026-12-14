---
name: flatten-render-path
description: Shorten the path from user intent to painted UI in a React 19 + Vite 8 app. Measures first, then removes request waterfalls, effect chains, needless re-renders under data ticks, heavy code on first paint, and pointless wrapper elements. Use whenever a screen waits on chained requests or effects, realtime updates re-render too much, a bundle drags heavy libraries into first paint, or markup is div soup, even if the user only says "make it faster", "clean up the layout" or "too many wrappers".
disable-model-invocation: true
argument-hint: "[route, flow, or concern to focus on]"
---

Improve the render path of this app, scoped to `$ARGUMENTS`. If it is empty, scope to the worst route found by measuring (step 1), and say which one you picked. Finish the scoped job completely, and do not leave the scope.

"Render path" = everything between the user's intent (a URL, a click, a data tick) and the pixels: the DOM that gets built, and every hop that must finish before the next can start (request, chunk load, effect, state update, layout read).

## Principles

These decide every call. The steps below only apply them.

**1. Impact order: hops, then commits, then nodes.** A request waterfall costs hundreds of ms. A tick that re-renders 500 rows costs frames. A wrapper `div` costs almost nothing, except when it sits inside a row or cell that repeats hundreds of times. So measure first and spend effort where the numbers are. Removing nodes with no job is still worth doing, but call it what it is: clean-up that improves clarity and removes hidden coupling, not a speed-up.

**2. Does this layer have a job of its own?** A layer is a DOM node, a component boundary, or a hop.

- A node has a job only if deleting it changes something visible, semantic, interactive or measurable.
- A hop has a job only if the next step truly needs its output.
- Anything else is surplus. Decide by what the layer buys, not by how it got there.

Legitimate jobs of a node (check before deleting): scroll container · positioning context (`relative`, `sticky`) · stacking context (`z-index`, `transform`, `filter`, `opacity < 1`, `isolation`) · containing block for fixed descendants (`transform`, `filter`, `backdrop-filter`, `contain`) · `container-type` · clipping (`overflow: hidden` for radius) · flex/grid context · `min-width: 0` truncation boundary · ref or measurement target · `key` boundary · portal mount · animation target · semantic element, landmark, focus or `aria-*` owner · target of a structural CSS rule (see step 3).

Legitimate jobs of a hop: needs the previous output (dependent request, measured size, user choice) · crosses a real boundary (network, worker) · keeps heavy, non-critical code off the first paint.

**3. Reduction ladder.** For each problem, take the first rung that works: delete → move the job to its true owner (the class goes to the parent or child that really needs it) → merge → start earlier or in parallel → defer → add something new. Adding is the last resort. A fix that adds net code needs one line in the log saying why nothing higher on the ladder worked.

**4. Ownership.** This is what keeps the work from turning into a rewrite.

- **Shared primitives** (Surface, Button, Tooltip, Panel, Dialog) own presentation contracts: material, spacing, slots, focus, a11y.
- **Feature components** (order book, liquidation panel, whale table, chart, wallet flow) own domain logic: what data they read, how it is shaped, when it updates, what they measure.
- Render-path work moves things _within_ an owner's boundary. It never moves logic across: no `isOrderbook` prop on a Panel, and no copy of a shared styling decision pasted into three features.
- **Before touching a component, read it and its direct callers, and write its job in one sentence in the log** ("renders the ladder; owns row measurement and the aggregation window; parent supplies the symbol"). If you cannot write that sentence, leave the component alone and put it in the report.
- **Share only real sameness:** three or more sites, the same reason to change, and the shared version is smaller than the copies combined. Things that look alike but change for different reasons stay separate. A little duplication is cheaper than one component forked by boolean props.
- **Don't cure wrappers with a new abstraction.** No new `Layout`, `Stack` or `Section`. A new shared component is allowed only if it replaces three or more existing ones, adds no behavior-forking props, and makes total code smaller.
- **Specialized components need the most care:** virtualized lists, canvas/WebGL charts, tick tables with measured rows, editors, terminals, wallet connect. Their wrappers, refs, effects and timers are often load-bearing (measurement target, imperative handle, subscription). An effect is legitimate when it syncs React with something outside React (socket, canvas, `ResizeObserver`, store). It is waste when it only copies React state into React state. Learn the invariants first; if the fix would change behavior you can't explain, leave it and report it.

**5. Special cases are symptoms.** A `setTimeout` waiting for the DOM, `min-h-0` on four levels, an effect that copies a prop into state, a `-z-10` backdrop sibling: each means styling or data was decided at the wrong level. Don't patch them one by one. Collect them, find the shared cause, and fix the cause.

**6. No new machinery.** Do not add files, scripts, dependencies, or config to the repo, except the code you change (and a guard only if the user asks at the end). Throwaway scripts and the working log live in `/tmp` or inline in the conversation. One-off tools run via `npx` and are never added to `package.json`.

## 1. Measure (before any edit)

Get numbers for the scoped routes and flows, with a headless browser (Playwright or CDP) if you have one. Keep scripts inline or in `/tmp`.

- **DOM:** node count and max depth per route (`document.querySelectorAll('#root *').length`). For lists and tables, also nodes per row.
- **Pass-through candidates:** run in the page, per route. A hit is a _candidate_, not a verdict (step 3 says how to confirm).

  ```js
  [...document.querySelectorAll("#root *")].filter((el) => {
    if (el.children.length !== 1 || el.childNodes.length !== 1) return false;
    const s = getComputedStyle(el);
    const a = el.getBoundingClientRect();
    const b = el.firstElementChild.getBoundingClientRect();
    const plain =
      s.display === "block" &&
      s.position === "static" &&
      s.overflow === "visible" &&
      s.zIndex === "auto" &&
      s.isolation === "auto" &&
      s.contain === "none" &&
      s.willChange === "auto" &&
      s.opacity === "1" &&
      s.containerType === "normal" &&
      [
        "transform",
        "filter",
        "backdropFilter",
        "boxShadow",
        "backgroundImage",
      ].every((k) => s[k] === "none") &&
      s.backgroundColor === "rgba(0, 0, 0, 0)" &&
      s.borderTopWidth === "0px";
    return (
      plain &&
      Math.abs(a.width - b.width) < 1 &&
      Math.abs(a.height - b.height) < 1
    );
  });
  ```

- **Request chain:** per route, the longest sequential chain from URL to content (HTML → entry → route chunk → component chunks → data → fonts/images). Use CDP `Network.requestWillBeSent` (it carries the initiator) or the Network panel, plus the build manifest (`build.manifest: true`: `imports` load in parallel, `dynamicImports` start only when `import()` runs). Record hop count and bytes.
- **Commits per flow** (route entry, a data tick, a filter/tab change): install a stub before the app loads, with `page.addInitScript`, and read `window.__commits` after the flow. It needs no app changes. If the count stays 0, React did not use the hook: mark the number _unverified_ and do not invent one.

  ```js
  window.__commits = 0;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject(r) {
      const id = this.renderers.size + 1;
      this.renderers.set(id, r);
      return id;
    },
    onCommitFiberRoot() {
      window.__commits++;
    },
    onPostCommitFiberRoot() {},
    onCommitFiberUnmount() {},
  };
  ```

  To find _which_ components commit, temporarily wrap a suspect in `<Profiler>` and remove it afterwards.

- **Main-thread cost of the flow:** long tasks (`PerformanceObserver` with `longtask`) or CDP `Performance.getMetrics` (`ScriptDuration`, `TaskDuration`).
- **Bundle:** gzip size of the entry and each scoped route's chunks, from the production build.
- **Geometry baseline:** bounding rects of key elements (landmarks, headings, buttons, anything with `data-testid`) on the scoped routes at 390 and 1440 px. Save to `/tmp`. Wrapper removal can shift layout silently.
- **Gates baseline:** typecheck, lint, tests, build. Run them now so later failures are attributable.

**Realtime screens must be measured under load.** Replay or fake the real tick rate; idle numbers hide fan-out entirely.

**No browser available?** Do static analysis only, label every runtime number _unverified_, and ask the user for the one measurement that matters (a Performance trace of the slow flow) before fixing commit or hop problems.

Then choose where to start: the longest chain, the flow with the most commits or longest tasks, the heaviest rows. If nothing measured is slow, say so and limit the work to clean-up (C below).

## 2. Find problems (no edits yet)

Walk the scoped routes in impact order. Log each as `path:line | kind | what it costs or hides`. The "Look for" lists are signals, not an exhaustive checklist: keep going until a sweep finds nothing new.

### A. Hops that wait for something they don't need

**Request waterfalls and late discovery**

- Look for: fetch in `useEffect` after mount; dependent queries chained through `enabled: !!x` when the input was already in the URL; sequential `await`s of independent requests; a request started by the deepest component; route chunks not preloaded on link hover, focus or touch; a lazy component inside a lazy route; late-discovered fonts or LCP images; no `preconnect` to the API origin.
- Judge: does the request's input exist at route match (URL params, persisted state, auth)? Then start it there. A real dependency (an id from the previous response) stays sequential in the client; if the server could return both in one call, put that in the report rather than changing the API.

**Heavy code on the first-paint path**

- Look for: charts, KaTeX, wallet/chain libraries, markdown, date libraries imported statically from the entry or through a barrel file; `import * as`; the same module duplicated across chunks.
- Judge by bytes, not habit: split a library out only if it is roughly 20 to 30 KB gzip or more _and_ the first paint doesn't use it. Below that, the extra request costs more than it saves. Check composition with an analyzer run ad hoc (`npx`).

**Boundaries in the wrong place**

- Look for: one `Suspense` high enough that the whole screen waits for one widget; nested boundaries that reveal sequentially; boundaries around things that resolve instantly; lazy chunks too small to pay for their own request.
- Judge: one boundary per _independent_ widget, with a skeleton that matches the final geometry so nothing shifts when content arrives.

**Vite 8 / Rolldown:** check the installed version's docs and types before using any option name (`build.rolldownOptions`, `output.advancedChunks` or `codeSplitting`, `build.modulePreload`). Vite preloads the static dependencies of a dynamically imported chunk, but the chunk itself is requested only when `import()` runs, so it needs an explicit preload on intent.

### B. Renders and commits

**Effect chains and derived state**

- Look for: `useEffect(() => setX(f(props)))`; an effect whose state feeds another effect; state reset through an effect; reacting to state in an effect when the handler already knows; `useEffect` + `fetch` + `setState`.
- Judge with the principle-4 test: does the effect sync with something outside React? If not, derive during render, reset with `key`, move the logic into the event handler, or use the query library / `use()`.

**Measure-then-render**

- Look for: mount → measure → `setState` → re-render for something CSS can size (container queries, `min()`, grid); one `ResizeObserver` per component.
- Judge: if the measurement is real, share one observer, and use `useLayoutEffect` only to prevent a visible flash.

**Fan-out under data ticks** (usually the most valuable item on realtime screens; trace the _source_ of the update, not the component that complains)

- Look for: a context value rebuilt every render; whole-store subscriptions; every row re-rendering on one tick; derived aggregates recomputed in render; heavy updates with no `useTransition` / `useDeferredValue`; long lists that are not virtualized.
- Fixes, from the source outward: coalesce ticks into at most one commit per frame in the data layer; subscribe by selector (per row or per field); split contexts by update frequency and keep values stable; virtualize past a few hundred rows; use `memo` only on measured hot rows whose props are already stable. If the React Compiler is enabled, don't hand-memoize.
- The data layer belongs to the feature that owns the data. Fix fan-out there, not by wrapping every consumer in `memo`.

**Waiting by guessing and layout thrash**

- Look for: `setTimeout`, double `requestAnimationFrame` or polling used to wait for the DOM or another module; reads (`getBoundingClientRect`, `offsetHeight`) interleaved with writes; animation through layout properties.
- Fix: wait on the real signal (`ref` callback, `ResizeObserver`, `transitionend`, a promise from the module), and batch reads before writes.

### C. Nodes with no job (clean-up tier)

Prioritize repeated structures (rows, cells, list items, menu items), where each wrapper is multiplied by N. Ignore a one-off page shell unless it carries a hack.

- **Pass-through wrappers:** `div > div` with the same box; an outer element carrying only `w-full`, `flex-1`, `h-full` or `min-h-0`; a wrapper that only holds padding, margin or gap; a single child inside a flex or grid parent.
- **Decoration siblings:** a `relative` wrapper plus an `absolute inset-0 -z-10` sibling that paints the background (two nodes paint one panel); a backdrop inside every popup. Fix: apply the material to the element itself, or use `::before`.
- **Spacers:** empty `div`s with a height or width → `gap`, margin or padding on the parent.
- **Key and conditional hosts:** a wrapper only to carry `key` (use `<Fragment key>`) or to host `{cond && …}`.
- **Component wrappers:** `Row`, `Stack`, `PanelBody` that render a `div` plus a class; providers placed inside render for a static value; components that only forward props; `forwardRef` (React 19 passes `ref` as a prop).
- **Slot-produced nodes:** a Base UI or Radix trigger wrapped in an extra element instead of the `render` / `asChild` slot; `span > svg` icon wrappers that only set size.
- **Nesting ladders:** `ul > li > div > div`; `section > div > div` where the section could be the layout container; semantic elements wrapped in `div`s.

Out of scope for this skill (note them in the report if you see them): dead code and unused dependencies, removing error boundaries, adopting the React Compiler. Each is a separate decision with its own risk.

### Special cases (collect, don't fix yet)

Grep and log every hit: `setTimeout|requestAnimationFrame` waiting for the DOM; effects whose only job is `setState`; index or random `key` on changing lists; `display: contents`; `isolate`, `-z-10`, `z-index` wars from wrapper stacking; `min-h-0`, `overflow-hidden` or `h-full` repeated on several levels of one chain (the flex chain is wrong, not missing a class); `relative` or `will-change` sprinkled around; refs forwarded through three layers; `@ts-ignore` near layout code.

## 3. Decide (think before editing)

Cluster the problems by shared cause. For each cluster, write in the log:

1. **The missing concept**, in one line (a Panel that is its own layout container; one scroller per region; "start at route match"; "coalesce ticks at the source").
2. **The owner:** which component or layer should hold the fix, shared primitive or one specific feature. A cluster that spans both gets the primitive changed once, then callers adjusted mechanically.
3. **The smallest change**, chosen from the ladder (principle 3), and why higher rungs did not work.
4. **The old job and the new owner.** For every layer you remove or move: what job did it do, and who does it now?
5. **What else depended on it.** Check: structural CSS (`>`, `:first-child`, Tailwind `space-y-*`, `divide-*`, `first:`/`last:`, `group-*`, `peer`, `:has()`), refs and measurement targets, keys, focus order, tests and selectors, StrictMode double effects.
6. **How you will see it worked:** a measured number or a geometry match.

For every touched route, also write the **target tree** (at most 12 lines) and the **target waterfall** (at most 5 hops, e.g. HTML → entry + route chunk + data in parallel → skeleton → content). If the plan needs more than that, the design is probably wrong.

Reject any fix that looks tidier but adds a layer with no job, adds a hop, or moves domain logic into a shared component.

## 4. Fix

- Go cluster by cluster. After each: typecheck, lint, build, plus a geometry diff and the relevant measurement on the touched routes. Revert a cluster that changes geometry or behavior unintentionally. Commit per cluster only if the user allows commits; otherwise leave changes uncommitted and say so.
- **Removing a wrapper means moving its job, not dropping its classes.** Padding goes to the parent or the child, `gap` to the parent, sizing and `min-h-0` to the element that actually owns the track, materials onto the element itself.
- Use mechanical, scripted changes (`ast-grep`, codemods run from `/tmp`) for patterns that repeat, so every site changes the same way. Read the diff and run the formatter.
- **React 19:** `ref` as a prop instead of `forwardRef`; `<Context>` as the provider; derive during render or reset with `key`; `use()`, `useOptimistic`, `useActionState` and async transitions where they remove effects; `Activity` for hidden tabs and `useEffectEvent` only if the installed version has them; `preload`, `preinit`, `preconnect` from `react-dom`; document metadata elements instead of `document.title` effects.
- **Data:** start each request at the earliest point that knows its inputs (route match, link intent, the route module's top level). Run independent requests in parallel (`Promise.all`, `useSuspenseQueries`). Use the query cache so a prefetch and the component share one request.
- **Chunks:** heavy non-critical libraries stay off the entry and off other routes' chains; preload route chunks on intent; drop barrel files on hot paths; remove lazy boundaries that cost a hop and save nothing. Re-run the manifest chain after each change.
- Remove special cases the redesign makes unnecessary. Keep the ones the system really needs, explicit and in one place, with a one-line comment saying what job they do.
- **Don't micro-optimize.** Re-measure after each hop or commit fix, and revert any that shows no gain, unless it also deleted code.

## 5. Verify, then stop

Run one fresh-eyes pass, not a loop:

1. Re-run the scans and measurements from step 1 on the touched routes, plus typecheck, lint, tests, build.
2. If the app has many routes, spawn one subagent per route or module that has not seen your reasoning. It returns only `file:line | kind | why`. Ask it to flag three things: logic moved across an ownership boundary, behavior that changed, and any new abstraction. Merge and judge the results yourself; machines find, you decide.
3. Fix what the pass found, re-check once, and stop. New findings that are low-value go in the report, not into another round.

**Done** means:

- Measured hotspots improved, or the measurement showed they were not the bottleneck.
- Every remaining wrapper in the scoped area has a named job from the list in principle 2; the runtime scan shows nothing unexplained there.
- No effect-driven derived state, timing guesses, or repeated `min-h-0`/`overflow` fixes remain in touched files.
- Geometry matches the baseline apart from changes you intended and logged.
- Gates pass, and commits per flow are no higher than the baseline.

## 6. Report

Keep it short:

- **Before/after table** from the baseline: nodes and depth, pass-through nodes, sequential hops and bytes, commits per flow, long-task time, gzip of entry and touched routes. Mark anything not measured _unverified_ with the snippet that would measure it.
- **Net lines** added and removed, and any new shared component (with the three sites it replaced).
- **Left alone, with a reason:** specialized components you couldn't fully explain, risky changes, items needing a product or API decision, out-of-scope findings.
- **Optional follow-up (offer, don't build):** guard rails that stop regressions, kept to what is cheap and low-noise, such as one lint or AST rule against `forwardRef`, `setTimeout` used to wait for the DOM, and single-child pass-through `div`s without a job comment, and a build-graph check on sequential `dynamicImports` depth. Only add them if the user says yes.

## Decision log example

Keep the log in `/tmp` or in the conversation, never in the repo.

```md
Problems

- features/trade/OrderbookWidget.tsx:154 | dead layer | `div.relative` only hosts an absolute Surface sibling; two nodes paint one panel.
- components/ui/Tooltip.tsx:52 | dead layer | `-z-10` backdrop Surface inside every popup; each tooltip is two layers.
- features/whales/WhaleTable.tsx:108 | dead layer ×N | `div.overflow-auto` between the flex track and `table` only forwards the scroll chain; once per region.
- pages/Portfolio.tsx:12 | hop | summary request starts in useEffect after mount: HTML, entry, chunk, render, then request. Measured chain: 5 hops.
- features/orderbook/Ladder.tsx:60 | commit | one store subscription re-renders all 200 rows per tick. Measured: 60 commits/s idle-to-load.
- features/calendar/Grid.tsx:44 | special case | `setTimeout(measure, 50)` waits for grid layout.

Clusters (owner → fix)

1. Surface paints its own material (owner: shared Surface; no backdrop sibling) → fixes Orderbook:154, Tooltip:52.
   Old job: stacking context for the -z-10 child. New owner: Surface itself via ::before. Depends on: `isolate` in two callers.
2. One scroller per region, sized by the track that owns it (owner: WhaleTable) → fixes WhaleTable:108.
3. Start data at route match, sharing the query cache (owner: Portfolio route) → fixes Portfolio:12. Target: HTML → entry + chunk + data → skeleton → content (4 hops).
4. Coalesce ticks to one commit per frame and subscribe per row (owner: orderbook data layer, not the rows) → fixes Ladder:60. No `memo` sprinkled on consumers.
5. Size by CSS, no measurement effect (owner: calendar Grid) → fixes Grid:44.

Left alone

- features/chart/CanvasLayer.tsx: wrappers are measurement targets for the canvas resize logic; I can't state its invariants in one sentence yet.
```

Notice the pattern: each fix names a missing concept and an owner, uses the lowest rung of the ladder that works, and never moves domain logic into a shared component.
