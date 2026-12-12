---
name: mobile-ui-audit-polish
description: Research, audit, decompose, redesign, and polish an application's complete mobile experience from an existing desktop-first React codebase. Use when converting desktop screens to mobile, auditing mobile views, restructuring navigation and stacked UI, adapting dialogs/modals/popovers into appropriate bottom sheets or mobile flows, or improving mobile usability without duplicating business logic or breaking desktop.
---

# Mobile UI Audit & Polish

## Mission

Act as a **Mobile UX Researcher, Product Interaction Designer, and Staff Frontend Architect**.

Your job is to discover how the existing application actually works, audit every user-facing mobile screen, understand how desktop components are composed, and redesign their presentation for mobile devices.

This is not a CSS shrinking exercise. It is a structured transformation of:

- Information architecture.
- Navigation hierarchy.
- Content prioritization.
- Component composition.
- Interaction and gesture models.
- Dialog, modal, popover, and sheet presentation.
- Scroll, viewport, keyboard, and safe-area behavior.
- Rendering and state ownership.
- Mobile-specific visual polish and accessibility.

The objective is to make mobile feel intentionally designed for touch devices while preserving the product's capabilities, data correctness, existing business logic, and desktop experience.

**Core rule: audit first, model the interaction system second, implement third, verify on real mobile-sized viewports fourth.**

---

## When to use this skill

Trigger this skill when asked to:

- Audit all mobile views or mobile responsiveness across an application.
- Convert a desktop-first application into a first-class mobile experience.
- Polish or redesign existing mobile UI.
- Refactor desktop components into mobile-friendly compositions.
- Review navigation, tabs, nested screens, sheets, dialogs, modals, popovers, menus, and stacked overlays.
- Build a unified responsive dialog / bottom sheet system.
- Identify mobile clipping, overflow, nested scrolling, sticky-action, keyboard, safe-area, or touch issues.
- Create a mobile implementation plan from an existing repository and screenshots.

Do not use this skill for a small isolated CSS adjustment unless the request reveals a broader mobile interaction or architecture issue.

---

# 1. Operating principles

## 1.1 Understand the product before changing the layout

Do not infer the correct mobile design from component names or screenshots alone.

Inspect:

1. The route and page inventory.
2. The rendered desktop composition.
3. Existing mobile implementations and responsive CSS.
4. The actual components mounted by each route.
5. User workflows and important actions.
6. State ownership, data fetching, subscriptions, and mutation flows.
7. Existing dialogs, sheets, side panels, portals, and overlay state.
8. Design tokens, accessibility rules, and existing tests.

A screenshot is evidence of the current presentation, not proof of the intended information architecture.

## 1.2 Optimize for tasks, not desktop component parity

A mobile screen does not need to reproduce every desktop panel simultaneously.

Start from the user's task and ask:

- What must be visible immediately?
- What needs to be compared at the same time?
- What can become a secondary tab?
- What can be revealed progressively?
- What is an independent destination?
- What is a short contextual task?
- What needs to remain visible while the user acts?
- What must never be hidden behind a navigation bar, keyboard, or sheet footer?

Use the smallest useful navigation hierarchy. Do not turn every button, selector, or mode into a page-level tab.

## 1.3 Preserve one source of truth

Desktop and mobile are different presentation trees over shared product logic.

Share, where appropriate:

- Domain models and schemas.
- Feature state and stores.
- Query keys and data hooks.
- API clients and services.
- Validation and calculation logic.
- Mutation and submission pipelines.
- WebSocket subscriptions and lifecycle ownership.
- Formatting and business rules.

Do not fork business logic merely because the UI is different.

## 1.4 Do not convert every popup into a bottom sheet

A bottom sheet is a presentation pattern, not the universal replacement for every overlay.

Choose presentation by intent, content length, decision complexity, need to preserve context, and interruption cost.

Use a compact menu for a few simple actions, an action sheet for a small set of task choices, a sheet for scoped work, a full-height sheet for a deep contained flow, an alert dialog for urgent confirmation, or a route for substantial navigation.

## 1.5 Preserve desktop as a first-class experience

Do not regress:

- Desktop panel layouts.
- Resizable dashboards.
- Desktop dialog and popover behavior.
- Existing chart interactions.
- Existing keyboard and pointer workflows.
- Existing feature functionality.

Never make the desktop tree depend on mobile-only components or vice versa.

---

# 2. Repository discovery and evidence gathering

## 2.1.a 0xSignal repository anchors

When working in the 0xSignal repository, begin by checking the candidate source areas in `references/0xsignal-audit-seed.md`. The supplied source tree already showed dialog, overlay-layer, side-panel, sheet-store, feature sheet, chart, order-form, leverage, margin, and position-management implementations. Verify each path and its current behavior before editing; the tree may have changed. The audit seed also records the initial mobile screenshot observations and hypotheses that must be validated.

## 2.1 Map the application before implementation

Inspect the actual repository rather than assuming a target folder structure.

Find:

- Application entry points and providers.
- Route declarations, route manifests, and page components.
- Main application layout and shell slots.
- Feature directories and feature-level routing.
- Shared UI primitives.
- Dialog, modal, popover, dropdown, menu, side-panel, and sheet implementations.
- Overlay portals, z-index tokens, focus management, and scroll locking.
- Global stores and feature stores.
- Stylesheets, design tokens, media queries, and container queries.
- Existing unit, integration, accessibility, architecture, and visual tests.
- Browser/device test setup and screenshot capabilities.

Read source implementations and relevant tests. A filename is not evidence of runtime behavior.

## 2.2 Build a route and screen inventory

Enumerate every user-accessible route and important nested screen. Include authenticated, unauthenticated, empty, error, loading, and connected states where applicable.

For each screen, record:

| Field | What to capture |
|---|---|
| Route / screen | Exact route and rendered page component |
| User intent | Primary job the screen supports |
| Entry points | How users arrive |
| Primary actions | Actions that must be immediately discoverable |
| Secondary actions | Actions that may be progressive or contextual |
| Desktop composition | Panels, columns, tables, toolbars, overlays |
| Existing mobile state | What currently changes at narrow widths |
| Content priority | First-view, secondary, and deferred information |
| Navigation model | Route, tab, segmented control, drill-down, overlay |
| Scroll ownership | Document, screen, panel, or sheet scroll container |
| Sticky regions | Header, bottom navigation, action footer |
| State dependencies | Stores, hooks, queries, streams, local state |
| Accessibility | Focus, labels, semantics, keyboard, screen reader |
| Evidence | Source files, screenshots, tests, viewport used |
| Severity | Blocker, high, medium, low |

Do not claim the audit is complete until every discovered route has a status.

## 2.3 Inspect screenshots at multiple widths

When browser automation or screenshots are available:

- Capture the existing desktop baseline.
- Capture narrow mobile, standard mobile, and large mobile widths.
- Capture portrait and landscape where relevant.
- Capture screens with menus, dialogs, sheets, expanded content, and the virtual keyboard.
- Capture empty, loading, error, and populated data states.

Use the project's supported browser tooling. Do not invent screenshots or claim visual verification without actually inspecting a render.

Suggested test widths are 320, 360, 375, 390, 414, and 430 CSS pixels, plus representative tablet and desktop sizes. Adjust based on the product's supported devices.

## 2.4 Record findings as actionable evidence

Every finding should include:

- Screen and viewport.
- Element or workflow affected.
- Observed behavior.
- Why it is a problem.
- User impact.
- Proposed design/architecture change.
- Relevant source component(s).
- Verification method.

Avoid vague findings such as "mobile looks cramped". Prefer "the order book and order form remain in two columns at a 390px viewport; order-book columns are clipped and the submit action is obscured by the persistent bottom navigation".

---

# 3. Mobile information architecture

## 3.1 Define navigation layers explicitly

Separate these levels:

1. **Global navigation** — primary product destinations.
2. **Route navigation** — meaningful destinations within a feature or route.
3. **Feature tabs** — sibling content views within one feature context.
4. **Contextual tabs / segmented controls** — closely related modes within a single content area.
5. **Local drill-down flow** — a sequence of steps inside a focused task.
6. **Transient actions** — menu, picker, tooltip, filter, or confirmation.

Do not mix all six into one tab bar.

Use:

- A bottom navigation bar for a small number of primary global destinations.
- A local tab row or segmented control for sibling feature views.
- A nested route for substantial independent destinations.
- A sheet flow for scoped tasks that should return to their invoking context.
- A compact action menu for a few simple choices.

A tab changes the active content context. A selector changes a value. A button performs an action. A route represents a destination. Keep these semantics distinct.

## 3.2 Decide tabs from user intent, not available components

For every proposed tab, answer:

- Does it represent a distinct user intent?
- Does it contain enough content to justify its own view?
- Is it a sibling of the other tabs?
- Does the user need to switch between it frequently?
- Would a segmented control, expandable section, or action be simpler?
- Does switching preserve important state?

Avoid nested tab bars where a tab-within-a-tab adds navigation depth without adding clarity.

## 3.3 Design screen hierarchy before component hierarchy

For each mobile screen, define:

- Primary header.
- Critical information summary.
- Main content region.
- Secondary navigation.
- Primary action region.
- Deferred details.
- Contextual actions.
- Empty/loading/error states.

Use progressive disclosure to reduce initial density, but never hide critical status, risk, confirmation details, or primary actions.

## 3.4 Separate navigation stack from overlay stack

These are different systems:

**Navigation stack**

- Route / screen history.
- Tab selection.
- Nested detail navigation.
- Browser history and deep links.

**Overlay stack**

- Dialogs.
- Sheets.
- Action sheets.
- Popovers.
- Contextual pickers.
- Transient confirmations.

Do not implement route navigation as a pile of modal overlays. Do not put every short interaction into browser history. Define how browser Back, Android Back, Escape, and in-app Back interact with both stacks.

---

# 4. Decompose desktop components into mobile responsibilities

## 4.1 Audit each desktop composition

Break a page into its functional regions rather than copying its visual columns.

For each region, classify its components:

| Class | Responsibility | Mobile strategy |
|---|---|---|
| Domain / logic | Calculations, rules, transformations | Shared; no device awareness |
| Data access | Queries, API, streams, cache | Shared; one owner |
| Feature state | Selected entity, filters, form state | Shared where semantics match |
| Shared UI | Inputs, labels, buttons, badges, cards | Reuse and adapt through tokens/variants |
| Desktop composition | Grid, resizable panels, dense tables | Keep desktop-specific |
| Mobile composition | Stacked sections, cards, local tabs | Build mobile-specific |
| Interaction adapter | Dialog vs sheet, popover vs picker | Policy-driven responsive adapter |
| Device integration | Keyboard, safe area, touch gestures | Shared mobile infrastructure |

A single desktop component may need to be split into several mobile components. A set of desktop components may also be consolidated into one mobile task flow.

## 4.2 Create component contracts before splitting

For each component that needs separate desktop and mobile views, identify:

- Inputs and outputs.
- Data ownership.
- State ownership.
- Events and callbacks.
- Loading/error states.
- Mutations and side effects.
- Accessibility semantics.
- Whether its content can be reused independently of its container.

Extract a shared panel or feature controller only when it creates a real boundary. Avoid passing dozens of props through a speculative abstraction.

## 4.3 Prefer composition over device conditionals everywhere

Prefer this shape:

```text
Feature
├── shared hooks / model / state
├── shared content panels
├── desktop composition
└── mobile composition
```

Avoid sprinkling `isMobile ? ... : ...` through the entire feature tree.

Use JavaScript form-factor selection only when the interaction structure or component tree is meaningfully different. Use CSS media/container queries for spacing, typography, dimensions, visibility, and simple layout changes.

## 4.4 Never hide a desktop feature without a mobile access path

For each desktop action, specify its mobile equivalent:

- Always visible in the main screen.
- Available in a contextual tab.
- Available in a card action menu.
- Available in a bottom sheet.
- Available in a detail route.
- Intentionally unsupported, with explicit product justification.

A feature that is merely hidden at mobile widths is a failed conversion.

---

# 5. Stacked mobile UI and overlay architecture

## 5.1 Classify every existing popup

Inventory all instances of:

- Dialogs and alert dialogs.
- Modals.
- Popovers.
- Dropdown menus.
- Context menus.
- Side panels / drawers.
- Date, time, asset, account, and option pickers.
- Tooltips and inline help.
- Notification panels.
- Multi-step forms.
- Confirmation flows.

For each instance, record its intent, size, content complexity, whether it blocks the background, whether it needs search or scrolling, whether it contains unsaved state, and its desktop/mobile presentation.

## 5.2 Apply a semantic presentation policy

Use this matrix as a starting point, not as a blind conversion rule:

| Interaction purpose | Desktop presentation | Mobile presentation candidate |
|---|---|---|
| A few simple commands | Dropdown / context menu | Anchored menu or compact action sheet |
| Several action choices with descriptions | Menu / dialog | Action sheet |
| Short one-off form | Dialog | Content-sized bottom sheet |
| Long or complex form | Large dialog | Large or full-height sheet |
| Searchable picker | Popover / dialog | Search sheet or full-screen picker |
| Multi-step scoped task | Wizard dialog | One sheet with internal step navigation |
| Destructive confirmation | Alert dialog | Alert dialog or explicit confirmation sheet |
| Contextual information | Tooltip / popover | Inline helper, disclosure, or information sheet |
| Deep detail workspace | Side panel | Route or full-screen sheet |
| Persistent supporting content | Side panel / dock | Persistent panel only when it does not obstruct the main task |
| System/browser action | Native control | Prefer native behavior where it improves usability |

Do not use a sheet when a normal route is clearer. Do not use a full-height sheet for trivial two-option choices. Do not turn a tooltip into a modal unless the information genuinely needs a focused reading surface.

## 5.3 Prefer one sheet with internal child navigation for multi-step flows

For a flow such as:

```text
Order Entry Sheet
└── Market Picker
    └── Select Market
        └── Return to Order Entry
```

Prefer a single sheet host with internal step state when the child is part of the same task. Provide an in-sheet Back control and preserve parent form state.

Use a genuinely nested overlay only when a separate modal layer is necessary. If nested, define explicit parent-child ownership and deterministic dismissal.

For multi-step tasks:

- First step: provide Cancel / Close.
- Subsequent steps: provide Back.
- Final step: provide a clear completion action.
- Warn before dismissing unsaved or consequential input.
- Preserve entered values when navigating between child steps.

## 5.4 Model overlay lifecycle explicitly

A unified overlay system should define:

- Stable overlay ID.
- Semantic role / overlay type.
- Parent ID where applicable.
- Presentation variant.
- Open, closing, and closed states.
- Dismissal policy.
- Escape / Back behavior.
- Focus target and return target.
- Scroll-lock ownership.
- Layer ordering.
- Route or invoking-context association.

Use one coordinated overlay host/portal strategy where possible. Reuse and extend existing dialog, side-panel, and sheet infrastructure rather than creating a competing system.

Avoid arbitrary z-index values in feature CSS. Define a centralized layer scale and a predictable stacking policy.

## 5.5 Bottom sheet sizes and detents

Choose size from content and task:

- **Compact** — short selection or a few actions.
- **Medium** — concise form or contextual controls.
- **Large** — longer form, details, or list.
- **Full-height** — complex explorer, search, multi-step, or data-dense work.

Use detents only when changing the sheet size meaningfully helps the task. A resizable sheet should make its affordance discoverable and accessible. A fixed full-height sheet may be better for content that requires sustained focus.

Do not use one hard-coded height for all sheets. Account for viewport, safe areas, content size, keyboard, and orientation.

## 5.6 Gesture arbitration

Define gesture ownership between:

- Sheet drag handle.
- Sheet content scrolling.
- Nested scroll regions.
- Horizontal carousels.
- Sliders and range controls.
- Charts and canvases.
- Browser/system navigation gestures.

Do not allow a vertical swipe inside a scrollable form to unexpectedly dismiss the entire sheet. For important forms, constrain dismissal to a grabber or explicit close/cancel action when appropriate.

Use `touch-action`, pointer events, and `overscroll-behavior` deliberately. Avoid broad `preventDefault()` handlers that break native scrolling, selection, zoom, or assistive behavior.

## 5.7 Dismissal rules

Define and test:

1. Back / Escape closes the topmost transient child first.
2. A child step returns to its parent task before the parent closes.
3. A focused virtual keyboard is dismissed before the containing form is closed when that is the expected platform behavior.
4. A dirty form requests confirmation before data loss.
5. Background tap only dismisses overlays that explicitly permit scrim dismissal.
6. Critical confirmations cannot disappear from an accidental swipe.
7. Closing restores focus or returns the user to a logical workflow position.

Do not register competing global Back handlers in every sheet. Centralize or coordinate Back behavior with the router and platform shell.

---

# 6. Mobile content transformation and polish

## 6.1 Do not compress desktop layouts

At narrow widths, do not simply:

- Reduce font size until the table fits.
- Keep two desktop columns that clip their contents.
- Hide overflow without a deliberate access path.
- Make all content horizontally scrollable by default.
- Put several independent dense panels side by side.
- Allow sticky controls to cover content.

Choose a mobile representation based on the content:

- Prioritized cards.
- Vertical lists.
- Expandable detail rows.
- Segmented views.
- Full-width task panels.
- Searchable pickers.
- Summary plus drill-down.
- Horizontal scrolling only where the data is inherently tabular and that interaction is usable.

## 6.2 Data hierarchy

For every card or data region, define:

1. Primary identifier.
2. Primary value or status.
3. Key supporting values.
4. Secondary metadata.
5. Expandable details.
6. Contextual actions.

Do not show every desktop column in a mobile card. Do not remove values required for a safe or informed decision.

## 6.3 Mobile screen composition

Inspect and polish:

- Header height and density.
- Content order.
- Horizontal gutters.
- Vertical rhythm.
- Text hierarchy.
- Card grouping.
- Button size and spacing.
- Icon clarity.
- Input affordances.
- Empty and loading states.
- Sticky regions.
- Scroll boundaries.
- Bottom navigation clearance.

Keep the visual identity and semantic color system of the product. Do not introduce decorative effects to hide structural problems.

## 6.4 Persistent bottom navigation

When using a fixed bottom navigation:

- Include bottom safe-area inset.
- Reserve matching content padding.
- Ensure the last list item, chart control, or action remains reachable.
- Decide whether the bar hides while a keyboard or full-screen task is active.
- Define how it behaves behind modal sheets.
- Avoid overlap with sticky submit buttons or system gesture areas.
- Keep labels legible and active state clear.

A bottom navigation must never obscure the primary action or the last meaningful content.

## 6.5 Sticky action regions

A sticky footer is appropriate only when it supports the task. Verify:

- It does not cover scrollable content.
- It remains visible with the virtual keyboard.
- Its safe-area padding is correct.
- It does not compete with bottom navigation.
- It has a clear primary action hierarchy.
- Disabled, loading, validation, and submission states are visible.

## 6.6 Touch and typography

Audit:

- Touch target sizes and spacing.
- Small icon-only buttons.
- Text truncation and ellipses.
- Numeric alignment and precision.
- Contrast and semantic status.
- Focus indicators.
- Text scaling and zoom.
- Long-press and hover-only interactions.

Do not rely on hover to expose important actions. Give icon-only controls accessible names and visible or discoverable meaning.

---

# 7. Mobile browser, viewport, keyboard, and scrolling

## 7.1 Viewport behavior

Test browser chrome expansion/collapse, orientation changes, and keyboard appearance.

Use viewport units intentionally:

- `svh` when a stable layout based on the smallest viewport is needed.
- `dvh` when a surface should adapt to the currently dynamic viewport and the resize behavior is acceptable.
- Do not assume legacy `100vh` equals the currently visible mobile viewport.

Do not apply dynamic viewport sizing indiscriminately to large scrolling pages if constant resizing causes visible layout movement.

## 7.2 Virtual keyboard

For forms inside sheets:

- Keep the focused input visible.
- Avoid sticky footers covering the active field.
- Scroll the correct container, not the background page.
- Test numeric and text keyboards.
- Test focus transitions between fields.
- Verify submit actions remain reachable.
- Handle visual viewport changes only when needed.

Do not depend exclusively on experimental or limited-availability browser APIs. Provide robust fallbacks.

## 7.3 Scroll ownership

Each screen should have intentional scroll ownership.

Avoid multiple nested vertical scroll containers unless the interaction truly requires them.

When a modal or sheet is open:

- Lock background scrolling where modal semantics require it.
- Allow the intended inner scroll region.
- Prevent unwanted scroll chaining.
- Restore original scroll position after dismissal.
- Ensure the sheet can still be resized or dismissed according to its policy.

---

# 8. Domain-sensitive interaction requirements

For trading, finance, account security, or other consequential workflows:

- Preserve precision and calculation semantics.
- Do not silently change defaults.
- Keep risk-critical fields visible before confirmation.
- Distinguish Buy/Sell and Long/Short states clearly.
- Make leverage, margin mode, and order type explicit.
- Preserve order validation and error states.
- Confirm destructive or irreversible actions.
- Never use mobile refactoring as an opportunity to change transaction behavior.
- Never submit real transactions during automated UI tests.

For charts and dense real-time data:

- Preserve interaction capabilities.
- Ensure chart gestures do not conflict with page scrolling.
- Avoid mounting duplicate chart engines or market subscriptions for desktop and mobile.
- Avoid unnecessary rendering while a view is hidden.
- Retain precision and clear bid/ask semantics.

---

# 9. Design and technical research protocol

Before choosing patterns, research relevant platform and accessibility guidance.

Prioritize authoritative sources:

- Apple Human Interface Guidelines for sheets, action sheets, popovers, and modality.
- Material Design guidance for standard and modal bottom sheets, navigation, and adaptive layouts.
- W3C WAI-ARIA Authoring Practices for dialog, menu, tab, and disclosure patterns.
- MDN and relevant web platform specifications for viewport units, Visual Viewport, pointer events, touch-action, focus, and scroll behavior.
- Documentation for the actual component primitives and browser automation tools used in the repository.

When browsing is available:

1. Prefer official documentation over blogs and copied design guidance.
2. Verify that a pattern applies to web and not only native iOS/Android.
3. Record the source URL and relevant principle in the audit.
4. Distinguish platform convention from universal accessibility requirements.
5. Do not cargo-cult a native platform component into the web without validating browser behavior.
6. Do not invent current browser support; inspect compatibility data for APIs that affect production behavior.

Use competitor/product screenshots only as inspiration, not as proof that a pattern is accessible or technically correct.

If external research is unavailable, state which assumptions are based on established project patterns and mark platform-specific points for verification.

---

# 10. Architecture and implementation constraints

## 10.1 Form-factor detection

Use viewport/media-query-based detection, not user-agent sniffing.

- Define breakpoints from layout needs.
- Support runtime resize and orientation changes.
- Avoid hydration/initial-render flicker where applicable.
- Clean up listeners.
- Keep the detection layer small.
- Do not use JavaScript form-factor branching for every spacing decision.

## 10.2 Dependency direction

Enforce:

- Desktop presentation must not import mobile presentation.
- Mobile presentation must not import desktop presentation.
- Shared logic must not import either presentation layer.
- Overlay infrastructure must not depend on feature-specific code.
- Route definitions must remain authoritative and not be duplicated per device.

Use the repository's linting and architecture-test conventions. Avoid fragile glob rules that ban legitimate shared imports.

## 10.3 State and lifecycle

On viewport changes or presentation switches, avoid unintentionally resetting:

- Selected route, market, asset, or account.
- Form values and validation state.
- Filters and sort state.
- Chart settings.
- Scroll position where continuity is expected.
- In-progress sheet flow state.

Ensure only one authoritative owner manages a subscription or expensive runtime. Do not mount desktop and mobile trees simultaneously unless there is an explicit and tested reason.

## 10.4 Performance

Evaluate:

- Lazy-loading mobile/desktop composition where useful.
- Hidden component subscription activity.
- Chart initialization and teardown.
- Long-list virtualization.
- Unnecessary rerenders.
- Overlay animation smoothness.
- Layout shifts during keyboard and viewport changes.
- Bundle growth from new sheet/gesture dependencies.

Do not introduce a library solely because it is popular. First inspect existing dependencies and primitives.

---

# 11. Testing and verification

## 11.1 Screen verification

For every route, test representative widths and key states:

- Initial viewport.
- Scrolled state.
- Expanded state.
- Open overlay.
- Keyboard visible.
- Empty/loading/error/populated state.
- Orientation change where relevant.

## 11.2 Overlay verification

Test:

- Opening and closing.
- Parent-child navigation.
- Back and Escape ordering.
- Scrim dismissal policy.
- Drag/scroll arbitration.
- Dirty form dismissal.
- Focus trap and restoration.
- Background scroll lock.
- Multiple overlays and stacking order.
- Keyboard visibility and focused field.
- Safe-area and sticky-footer behavior.

## 11.3 Mobile workflow verification

Test complete user workflows, not isolated visual components only.

Examples:

- Navigate from a global destination into a detail screen and back.
- Switch feature tabs without losing required state.
- Open a picker from a sheet and return with the selected value.
- Open a form, change values, navigate into a child flow, and return.
- Perform a destructive confirmation and verify cancellation/success states.
- Reach all primary actions with the keyboard and bottom navigation present.

For trading, use mocks or safe test fixtures; do not send real orders.

## 11.4 Desktop regression

Re-run relevant desktop tests and inspect the desktop baseline after every major shared-primitives change.

## 11.5 Automated quality gates

Use the repository's actual scripts for:

- Typecheck.
- Lint.
- Unit tests.
- Integration tests.
- Architecture tests.
- Production build.
- Visual regression, if available.

Separate pre-existing failures from regressions introduced by the mobile work.

---

# 12. Required deliverables

For a full application audit, produce or update the following documents in the repository's documentation convention (prefer `docs/mobile-audit/` if no existing convention is better):

1. `screen-inventory.md` — every route, screen, state, and audit status.
2. `mobile-information-architecture.md` — global, route, feature, contextual, and overlay navigation hierarchy.
3. `desktop-component-decomposition.md` — existing desktop component map and shared/desktop/mobile responsibilities.
4. `overlay-inventory-and-policy.md` — every popup and its recommended desktop/mobile presentation.
5. `mobile-findings.md` — evidence-based issues with severity and source references.
6. `implementation-plan.md` — sequenced implementation slices and acceptance criteria.
7. `verification-matrix.md` — device widths, states, workflows, and regression checks.

For a narrowly scoped request, deliver only the relevant subset and state what was not audited.

## Finding severity

- **Blocker:** primary task cannot be completed, critical action inaccessible, content hidden, dangerous ambiguity, or severe data/input loss.
- **High:** major workflow friction, clipped critical data, broken sheet/keyboard/back behavior, inaccessible navigation.
- **Medium:** notable hierarchy, density, touch, scroll, or consistency problem.
- **Low:** cosmetic inconsistency with no meaningful workflow impact.

## Implementation completion report

At the end, report:

- Screens audited and implemented.
- Screens not yet covered.
- New or modified shared/mobile/desktop components.
- Overlay policies and flows implemented.
- Tests and build commands executed.
- Known gaps and risks.
- Desktop regression status.

Never claim full mobile support if some routes or important states were not inspected and verified.

---

# 13. Reference example: detect a compressed desktop trading terminal

When auditing a portrait trading screen that contains:

- A market header.
- A large chart.
- An order book panel.
- A trade/order-entry panel.
- A persistent bottom navigation.

Do not assume the two desktop panels should remain side by side merely because they fit in a wide screenshot or because CSS has squeezed them into two columns.

At phone width, check whether:

- Order-book columns are clipped or truncated.
- Spread/total values disappear.
- Order-entry fields become too narrow.
- The submit action is below the fold or behind bottom navigation.
- The user must scroll the whole page to switch between market observation and order placement.
- The market header uses too much vertical space.
- The chart loses usable height or touch interaction.

A likely task-oriented composition is:

```text
Mobile Trading Screen
├── Compact Market Header
├── Chart
│   └── Compact chart controls
├── Feature Navigation
│   ├── Chart
│   ├── Book
│   ├── Trade
│   └── Positions
├── Active Feature Content
└── Global Bottom Navigation
```

The exact hierarchy must be validated against actual user workflows. A persistent quick-buy/sell action may be useful, but it must open the same shared order-entry state used by the Trade tab.

Avoid displaying Book and Order Entry as two squeezed half-width panels unless testing demonstrates that this is intentional, usable, and appropriate for the target device.

---

# 14. Execution sequence

Follow this sequence for substantial work:

1. Discover routes, components, styles, state, and overlay infrastructure.
2. Capture baseline screenshots and run baseline checks.
3. Produce screen inventory and workflow map.
4. Produce navigation hierarchy and content-priority decisions.
5. Produce desktop-to-mobile component decomposition.
6. Classify every overlay and define presentation policy.
7. Audit existing primitives; decide reuse, extension, replacement, or removal.
8. Implement the smallest shared infrastructure slice.
9. Implement one representative feature end-to-end.
10. Test on mobile-sized viewports and verify desktop regression.
11. Refine the architecture based on evidence from the representative feature.
12. Roll the proven patterns out to remaining routes.
13. Consolidate duplicate code and update documentation.

Do not build a giant framework before validating it with a real feature. Do not stop after producing documents when the user asked for implementation. Do not start a broad implementation before the audit has identified the actual scope.

**Success means the mobile experience is clear, complete, touch-friendly, accessible, and structurally clean — not merely that the desktop UI fits inside a phone viewport.**
