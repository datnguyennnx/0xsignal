---
name: apple-ui-mobile
description: Polish and correct a phone-sized, touch-first interface using Apple's Liquid Glass philosophy and fluid-interface principles, covering material and light, layout and distribution, navigation and overlay mechanics, touch response and motion, and the platform-layer behaviors that make a web app feel installed instead of embedded. Use whenever a mobile screen needs an audit, redesign or polish; when sheets, tab bars, dialogs, keyboards, gestures, scrolling or safe areas misbehave; when glass or translucent surfaces look wrong or hurt legibility; when a desktop layout was squeezed onto a phone; or when something "works on desktop but feels wrong on my phone", even if the user never says "Liquid Glass".
---

# Apple UI: Mobile

## 1. Purpose and stance

This skill polishes a touch-first interface and corrects how it behaves. It fixes three things together, because they cannot be separated: how the interface **looks** (material, light, layout), how it **works** (navigation, overlays, gestures, keyboard, scroll), and how it **moves** (response, continuity, motion).

It speaks about what is right, not how to code it. The implementation adapts to the stack the project already uses: web, hybrid or native. Do not introduce a new library or rewrite the architecture to reproduce an effect.

The goal is not to imitate Apple's appearance. The goal is to understand why Apple builds interfaces this way, then apply those reasons to this product's own content and tasks.

**Evidence discipline.** Keep three kinds of claim apart: what Apple has _documented_, what can be _observed_ in Apple's own apps, and what is _inferred or approximated_. Never present an approximation as Apple's internal implementation. Numbers quoted here come from Apple's published guidance and are starting points to verify by feel, not constants.

## 2. Order of precedence

When principles conflict, decide in this order:

1. The person can complete the task correctly and safely.
2. Everything is legible and operable by everyone (contrast, text size, reduced-motion and reduced-transparency settings).
3. Structure and hierarchy are clear.
4. The interface responds instantly and stays continuous.
5. Material and light give depth and identity.
6. Delight.

Glass is the last decision and the first thing to sacrifice. A lower layer is never rescued by a higher one: glass over a broken structure still has a broken structure, and often hides it. Diagnose from the bottom up (section 11).

## 3. Understand before touching anything

- **Task first.** Who uses this, what are they trying to do, what information matters most, what must stay visible while they act, which interactions are essential. Think in journeys across screens, not isolated screens.
- **Evidence over assumption.** A screenshot shows the current presentation, not the intended structure. A component's name does not show its behavior. Read how it actually works before judging it.
- **One source of truth for logic, separate presentation per form factor.** Desktop and mobile are two presentation trees over the same product logic: the same data, rules, validation and subscriptions. Never fork business logic because the UI differs, never mount both trees at once, and never let duplicate subscriptions run for a hidden view.
- **Share the visual language by role, not by copy.** What a floating control surface is, what a raised sheet is, how spacing breathes, how motion feels: these are shared roles. Do not paste each screen's own values.
- **Specialized components keep their own logic.** Charts, live order books, editors and maps have interaction rules of their own. Polish their surroundings, their frame, and the conflicts between their gestures and the page. Do not change their calculations or behavior without understanding them. If you cannot say in one sentence what such a component owns, leave it alone and report it.
- **Never convert by hiding.** Every desktop action needs a mobile path: visible, in a tab, in a menu, in a sheet, in a detail screen, or an explicit product decision that it is unsupported. A feature merely hidden at narrow width is a failed conversion.

## 4. Material and light: Liquid Glass

### 4.1 What it is, and what it is not

Documented: Liquid Glass is a material that bends, shapes and concentrates light in real time (lensing), where earlier materials scattered light. It continuously adapts to what is behind it (lighter over light, deeper over dark, with shadows that adapt too). It has a gel-like flexibility and reacts to touch by lighting up from within, and that light reflects onto neighboring glass. It appears and disappears by gradually changing its optical effect, not by fading. Its primary goal is to defer to the content beneath it.

Consequence: **blur plus transparency is not Liquid Glass.** It is the previous generation of material. It can be an honest approximation, but name it as one (4.9).

### 4.2 Two layers

- The **content layer** is what the person came for: data, text, media, charts. It is not glass.
- The **functional layer** floats above it: navigation, toolbars, tab bars, sheets, controls. This is where glass belongs.

Content passes beneath the functional layer, so the interface feels expansive and chrome never consumes a fixed strip. Use the standard, calmer materials inside the content layer when you need separation there.

### 4.3 Restraint and grouping

- Glass is for the few most important functional elements. If everything is glass, nothing has hierarchy.
- **Never put glass on glass.** A glass button inside a glass bar, a glass card inside a glass sheet: it adds clutter and kills legibility. Elements that belong together share one surface and can merge or separate as a group. Elements with different functions get separate surfaces.
- Tint is meaning, not decoration. Use it for the single primary action or a real semantic signal, on few elements. Keep semantic colors (buy and sell, gain and loss, error) on solid parts, not on translucent foregrounds.

### 4.4 Two variants

- **Regular** is the default: adaptive and legible over almost anything.
- **Clear** is permanently transparent and needs more care. Use it only when all three hold: the element sits over visually rich media, the content layer tolerates a dimming layer beneath it, and the content above it is bold and bright. Apple's guidance suggests a dimming layer of about a third opacity when the content beneath is bright. Everywhere else, use regular.

### 4.5 Hierarchy through material

- Heavier, more opaque material separates structural regions. Lighter material draws the eye to controls.
- Bigger surfaces read as thicker: stronger separation and deeper shadow than a small chip.
- Dim to focus, separate to keep flow. A blocking task pairs its surface with a scrim and pushes the background back. A parallel, non-blocking task uses translucency and offset with no scrim, so the flow is not interrupted. Stacked sheets recede progressively.
- The more a sheet takes over the screen, the more solid and focused it should become. A partial sheet can stay light and let context show through. Apple's own sheets behave this way.
- Replace hard divider lines under floating chrome with a soft fade where content meets the chrome, and only where they actually overlap.

### 4.6 Light

- **One light world.** Edges, highlights and shadows on every surface agree on one direction. Mixed directions make a screen look assembled from different sources.
- **Edge light describes thickness and curvature.** A thin bright rim follows the shape of the surface. Larger and thicker surfaces carry a stronger rim and a deeper shadow.
- **Light is information, not ornament.** At rest the interface is calm. Interaction changes the light: a pressed control brightens from within and its glow touches nearby glass. Idle shimmer and looping glints are noise. They spend attention and battery for nothing.
- **Shadow separates.** It matters more over busy or text-heavy content and less over a plain background. Identical shadows everywhere are decoration.
- **Adaptation must be smooth.** When what is beneath changes (scrolling, or live data updating), the glass changes with it, but damped. A surface that flips light and dark on every tick looks broken.
- **Dark is not inversion.** Re-tune contrast and lower highlight intensity, keep the light direction, and ease theme changes instead of flashing them.

### 4.7 Shape and concentricity

- Rounded, capsule-like shapes fit a fingertip and the curve of the device. Keep one family of radii.
- **Nested shapes share a center of curvature:** the inner radius is the outer radius minus the padding between them. When this is off, corners look pinched or bloated, and it is the most common reason a polished layout still feels wrong.
- Shapes that merge, split or morph must express a real relationship. A bubble that grows out of its button says "this content belongs to that control".

### 4.8 Legibility is a hard constraint

- Contrast minimums are 4.5:1 for body text and 3:1 for large text and for the boundaries of controls, measured on the **worst** backdrop, not the average one.
- Text and icons over glass use heavier weight, higher contrast and slightly looser tracking. Never thin gray. Put color on a solid layer, not on the translucent foreground.
- Test over the brightest, darkest and busiest backdrops the screen can show (images, dense tables, colored candles), with content scrolling and updating beneath, at large text sizes, and with reduced transparency on.
- **Apple's own course correction is evidence.** After a year of readability complaints, Apple reportedly gave people control over glass intensity, from opaque to clear, and strengthened contrast in the 2026 releases. Legibility outranks the material, and people should be able to dial it.
- If the product exposes tunable material controls (fill, blur, saturation, tint, scrim behind overlays), treat them as **one perceptual axis from solid to clear**, not independent knobs. As the surface gets clearer, the protection behind text (scrim, tint, weight) must rise with it. Defaults are chosen for worst-case legibility, not the prettiest screenshot. Every point on the range must pass contrast, and a reset to the default must exist.

### 4.9 Fidelity ladder and capability honesty

Native Liquid Glass and a web or custom rendering are not equivalent. Climb a ladder and stop at the highest rung that holds:

1. **Solid surface with a defined edge.** Guaranteed legibility and no rendering cost.
2. **Frosted translucency** with a lit edge. An honest approximation of the older material.
3. **Refractive distortion of the backdrop**, only where the platform does it smoothly.

Choose the highest rung that keeps the frame rate and legibility on the weakest supported phone. Drop a rung automatically when reduced transparency, low power or an unsupported platform demands it. Never fake lensing by piling effects on top of each other. Budget the glass: few surfaces over moving content, and avoid large glass that animates, which is among the costliest things on a phone. If frames drop, simplify the surface, never the interaction. State the limitation openly.

## 5. Layout and distribution

- **Compose by task, not by desktop parity.** A phone screen does not need every panel. Ask what must be visible at once, what must be compared side by side, what can be a secondary view, what is its own destination, what is a short task, and what must never hide behind a bar, a keyboard or a sheet footer.
- **One focus per screen.** Define the order: compact header, the critical summary, the main content, secondary navigation, the primary action region, then deferred detail. Design empty, loading and error states as part of it.
- **Never hide risk.** Progressive disclosure reduces first-view density, but status, risk, confirmation details and the primary action stay visible.
- **Do not compress a desktop layout.** Shrinking type until a table fits, keeping two desktop columns that clip, hiding overflow with no way back, or making everything scroll sideways are all failures. Choose a representation by content: prioritized cards, lists, expandable rows, segmented views, summary plus drill-down. Sideways scrolling is for inherently tabular data, and only if it is genuinely usable.
- **Hierarchy inside a card.** Primary identifier, primary value or status, key supporting values, secondary metadata, expandable detail, contextual actions. Do not copy every desktop column, and do not drop a value someone needs to decide safely.
- **Reach and targets.** Frequent actions sit where the thumb rests. Destructive actions sit away from accidental reach. Touch targets are at least 44 points with breathing room around them. Icon-only controls have an accessible name and a discoverable meaning. Nothing important depends on hover.
- **Edge to edge, with clearance.** Content extends beneath floating chrome. The last item and the primary action must never be trapped under a bar. Floating chrome yields while the person reads (Apple's tab bars shrink out of the way on scroll and return on reverse scroll).
- **Rhythm and grouping.** One spacing scale. Proximity implies relationship, so group related controls in one container and put a control next to what it changes. If a control needs a label to explain what it affects, its placement is weak. Align to shared edges and correct optically where geometry lies. Things that look the same behave the same and live in the same place.
- **Type.** Default to the system face. Tracking depends on size: tighter for large display text, slightly looser for small text, so one fixed value is wrong somewhere. Leading shrinks as size grows. Build hierarchy from weight, size and leading together. Spacing is relative to text size, so large-text settings never clip or overlap. Changing numbers use digits of equal width so columns and live values do not jitter. Name navigation items for their contents, not vague umbrellas.

## 6. Navigation and overlay mechanics

### 6.1 Navigation has layers; do not flatten them

1. **Global navigation:** a few primary destinations.
2. **Route navigation:** meaningful destinations inside a feature.
3. **Feature tabs:** sibling views of one context.
4. **Contextual segments:** closely related modes within one content area.
5. **Drill-down flow:** steps inside a focused task.
6. **Transient actions:** menu, picker, filter, confirmation.

Keep their meanings distinct. A tab changes the content context. A selector changes a value. A button performs an action. A route is a destination. Do not put all six into one tab bar, and avoid tabs inside tabs.

For every proposed tab ask: is it a distinct intent, is there enough content to justify a view, is it a true sibling, is it switched often, would a segment or an expandable section be simpler, and does switching keep important state?

### 6.2 Bottom navigation

Few destinations, clear labels, an unmistakable active state, and bottom clearance for the system's home area. It must never cover the last content or the primary action. Decide deliberately how it behaves with the keyboard, behind sheets and during full-screen tasks.

### 6.3 Two stacks, not one

The **navigation stack** holds routes, tabs, detail history and deep links. The **overlay stack** holds sheets, menus, pickers, alerts and confirmations. Do not build navigation out of a pile of modals, and do not push every transient overlay into history. Define in one place how system Back, in-app Back and Escape act on both stacks, and do not let each sheet register its own competing Back behavior.

### 6.4 Choose the presentation by intent

A bottom sheet is one pattern, not the answer to every popup. Decide by purpose, content length, decision complexity, the need to keep context, and the cost of interrupting.

- A few simple commands: an anchored menu or compact action sheet.
- Several choices with descriptions: an action sheet.
- A short one-off form: a sheet sized to its content.
- A long or complex form: a large or full-height sheet.
- A searchable picker: a search sheet or a full-screen picker.
- A multi-step task: one sheet with internal steps.
- A destructive confirmation: an alert or explicit confirmation that cannot be dismissed by an accidental swipe.
- Contextual help: inline disclosure. Touch has no tooltip.
- A deep detail workspace: a route or full-screen sheet.

Do not use a sheet when a route is clearer, and do not use a full-height sheet for a two-option choice.

### 6.5 Sheets

- **Size follows content and task:** compact, medium, large, full-height. Offer resizable stops only when resizing really helps, and make the handle discoverable.
- **Origin is anchored.** The overlay grows from the control that triggered it, so the relationship between the button and its content is obvious. It leaves along the same path it arrived on. In from the right and out through the bottom feels disconnected.
- **One sheet, internal steps** for a flow whose child belongs to the same task (for example, order entry that opens a market picker). Provide Back inside the sheet, keep the parent's entered values, give the first step Cancel and the last step a clear completion action. Use a genuinely nested overlay only when it is truly separate, with explicit parent-child ownership.
- **Unsaved or consequential input** asks before it is lost.

### 6.6 Gesture arbitration

Every touch region has one owner: the sheet's handle, its content scroll, a nested scroller, a horizontal carousel, a slider, a chart. Decide the owner for each region explicitly. A vertical swipe inside a form must not dismiss the whole sheet. For important forms, dismissal belongs to the handle or an explicit control. Never intercept touches broadly to win an argument with the browser, because it breaks scrolling, selection, zoom and assistive technology.

### 6.7 Dismissal rules

1. Back or Escape closes the topmost transient layer first.
2. A child step returns to its parent task before the parent closes.
3. An open keyboard is dismissed before its form closes, where that is the platform's habit.
4. A dirty form asks before data is lost.
5. Tapping the scrim dismisses only overlays that explicitly allow it.
6. A critical confirmation never disappears by accident.
7. Closing returns focus and place to a logical spot.

### 6.8 Scroll ownership

Each screen has one intentional scroller. Avoid nested vertical scrollers unless the task truly needs them. While a modal is open, the background is locked, the intended inner region scrolls, scroll does not chain to the page behind, and the original position returns on close. Overscroll belongs to the product: app-like screens do not want the whole-page bounce or pull-to-refresh, scrolling documents may, and inner containers keep their own bounce without moving the page.

## 7. The platform layer: where a web app gives itself away

A few platform behaviors separate a website from something installed. The rule behind all of them: **ask the platform what it can do, never guess from the device type.** Touch and mouse coexist (tablets with trackpads, laptops with touch screens), so design for capability.

| Symptom                                       | Root cause                                                                                      | Correct treatment                                                                                                                                       |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover look sticks after a tap                 | Touch has no hover, so the browser fakes one and keeps it until the next tap                    | Apply hover styling only where the primary input can truly hover and point precisely. Give touch a pressed state instead                                |
| Gray or blue flash on tap                     | The browser's default tap highlight competes with the designed feedback                         | Remove it globally, and make sure every tappable element has its own pressed state, or the control goes mute                                            |
| Tap feels laggy                               | Browsers wait for a possible second tap, and feedback is shown on release instead of on contact | Declare that controls do not need double-tap zoom, and show feedback on press and not on release                                                        |
| Page zooms when a field is focused            | Field text below roughly 16 points triggers zoom, and it does not zoom back                     | Size field text correctly. Never disable zoom, which is an accessibility failure                                                                        |
| Wrong height, bar covers the bottom action    | The largest possible height is not the visible height, because browser chrome comes and goes    | App shells and bottom-pinned UI follow the visible height. First screens use the smallest height so nothing is ever cut off                             |
| Content collides with the notch or home area  | The page is letterboxed or paints under the system areas                                        | Paint edge to edge and pad content away from the system areas, including fixed bars, sheets and toasts                                                  |
| Pull-to-refresh or page bounce hijacks a drag | The root scroller owns overscroll                                                               | Turn it off at the root of app-like screens, and contain it inside inner scrollers. Never block it by intercepting touch                                |
| Long press selects a button's text            | Controls behave like text                                                                       | Controls are not selectable. Content (addresses, errors, order numbers) must stay selectable. Never apply it to the whole page                          |
| Carousel drags the page                       | The browser cannot tell which axis the element owns                                             | Declare which axes the element owns. Prefer native snap scrolling over hand-built physics where it is enough                                            |
| Status bar does not match the page            | One color for both schemes                                                                      | One color per color scheme, matched to the top surface, not the brand color                                                                             |
| Keyboard covers the active field or footer    | The layout does not react to the keyboard                                                       | Keep the focused field visible by scrolling the right container, keep the submit action reachable, and use the right keyboard type and return-key label |

**Verify on real hardware.** Sticky hover, tap delay, bounce, safe areas, the changing browser bar and the keyboard do not reproduce in desktop emulation. Test on an actual phone, ideally an older one, with the keyboard open, in landscape once, and installed if that is a target. Say which fixes were verified from reasoning and which still need a device. Never claim "fixed" from emulation.

## 8. Motion and touch response

This section follows Apple's fluid-interface principles. The through-line: an interface feels alive when motion starts from the current on-screen value, inherits the person's velocity, projects momentum forward, and can be grabbed and reversed at any instant.

- **Response first.** Once lag appears, directness collapses. Feedback arrives on contact, not on release, and a drag updates continuously, never only at the end. Audit every artificial delay on the input path. A press acknowledges in about a tenth of a second and eases out.
- **Direct manipulation.** The element stays glued to the finger and keeps the offset from where it was grabbed. Tracking continues when the finger leaves the element's bounds. Keep a short history of positions, because velocity is needed at release.
- **Interruptibility is the most important principle.** The thought and the gesture happen in parallel. Never lock input during a transition. Always start a new motion from the value on screen right now, never from the logical target, or the element visibly jumps. A closing sheet that is grabbed again follows the finger and does not finish closing first. When a gesture reverses, carry velocity through instead of cutting it, and decompose two-dimensional motion into independent horizontal and vertical motion. Fixed-duration, pre-scripted animations cannot be grabbed mid-flight, so do not use them for anything a finger can touch.
- **Behavior over animation: use springs.** A spring responds to new input by changing its target while staying continuous. Think in two parameters. _Damping_ controls overshoot: fully damped settles smoothly, lower values overshoot. _Response_ is how quickly it reaches the target and is not a duration. Default to fully damped. Add a little bounce only when the gesture itself carried momentum (a flick, a throw). Overshoot on a menu that merely appeared feels wrong, and on a card the person flicked it feels right. Starting points from Apple's fluid-interface talk: repositioning with no bounce and a response near 0.4 s, rotation and drawers with slight bounce near 0.8 damping and 0.3 to 0.4 s. These are not Liquid Glass internals, and a web spring library's parameters are not Apple's damping ratio, so tune by feel and do not claim parity.
- **Velocity handoff.** When the finger lifts, the animation continues at the finger's exact velocity. A visible seam between dragging and animating is the biggest tell of a merely "fine" interface.
- **Momentum projection.** Do not snap to the boundary nearest the release point. Use the release velocity to project where the motion would naturally come to rest (an exponential, scroll-like deceleration, not constant deceleration), then snap to the target nearest that projection. This makes a flick throw the element.
- **Spatial consistency.** Things leave the way they arrived and emerge from where they came. Intermediate frames point at the outcome, because people predict a final state from the trajectory.
- **Soft boundaries.** At an edge, resist progressively. A hard stop reads as frozen, and growing resistance reads as responsive with nothing more to see.
- **Gesture details.** Highlight on touch-down, commit on touch-up, give a forgiving hit margin, and allow cancel by dragging away and back. Require a small movement threshold (about ten points) before committing to a direction, then track one to one. Run all plausible gestures in parallel from the first move and cancel the losers once intent is clear. Avoid recognizers that report only a final state, since they throw away the continuous tracking that feedback needs. Pay the delay of double-tap detection only where double tap exists.
- **Materialize, do not just fade.** A glass element arrives by changing blur and optical strength together with a small change in scale, so it reads as a material arriving. It morphs from its source control. Motion never moves content the person is reading.
- **Cheap frames.** Animate position, scale and opacity. Measure before reaching for performance hints. For very fast motion a subtle stretch or blur encodes speed better than a sharp streak.
- **Multimodal feedback.** Cause is obvious (it fires on the real event), the visual, sound and haptic land on the same frame, and it is reserved for meaningful moments (commit, snap, error). Constant feedback trains people to ignore all of it.

## 9. Adaptive modes: designed once, applied everywhere

Three independent system signals must each change the design, not just be tolerated. Honor them in one place so every surface behaves consistently.

- **Reduce motion:** replace slides, springs and parallax with short cross-fades or static changes. Drop overshoot. Keep color and opacity changes that help comprehension. This is a gentler equivalent, not no feedback. Avoid full-screen moving backgrounds, slow looping oscillation, and abrupt brightness jumps.
- **Reduce transparency:** glass becomes frostier or solid, with a defined edge.
- **Increase contrast:** near-solid backgrounds with a clear, contrasting border.

Also respect the person's text size, and keep zoom available. Layout scales with the text.

## 10. Consequential and real-time products

For trading, finance, account security and similar work:

- Preserve precision and calculation semantics. Do not silently change defaults. Mobile refactoring is never a chance to change how a transaction behaves.
- Risk-critical fields (leverage, margin mode, order type, size, side) are visible before confirmation. Buy and sell, long and short are unmistakable. Destructive or irreversible actions confirm.
- Never place glass or motion over fast-changing numbers where it harms legibility. Keep digits stable. Never animate a value in a way that misrepresents its current state, such as smoothing a price.
- Charts and dense live data keep their interaction. Their gestures must not fight page scrolling. Never mount a second chart engine or market subscription for the mobile tree, and hidden views do no work.
- Tests never send real transactions. Use mocks or safe fixtures.

## 11. Working method

1. **Discover.** Routes and screens, existing mobile behavior, the overlay system, tokens and primitives. Write each specialized component's job in one sentence.
2. **Inspect with evidence.** Screens at small, standard and large phone widths, with the keyboard, with overlays, in empty, loading, error and populated states, and on a real device when possible. Never claim visual verification without looking at a render.
3. **Diagnose from the bottom up.** In this order: does it work, is it reachable and dismissible (mechanics); is the structure and hierarchy right (layout); is it legible in worst cases; does it respond and move correctly; only then material and light. Fix lower layers first.
4. **Record findings** with severity (blocker: task cannot be completed or critical content is hidden; high: major friction or broken sheet, keyboard or Back behavior; medium: hierarchy, density, touch or scroll problems; low: cosmetic). Each has where, what was observed, why it matters, and the correct treatment. "Looks cramped" is not a finding.
5. **Fix by role, not by screen.** Change the material role, the sheet policy or the spacing rhythm once, and let every screen inherit. Reuse existing primitives before adding any. A new shared component must replace several copies and shrink total complexity.
6. **Verify by flow**, not by isolated visuals: go into a detail and back, switch tabs without losing state, open a picker from a sheet and return with the value, change a form, enter a child step and return, cancel and confirm a destructive action, and reach every primary action with the keyboard open and the bottom bar present. Re-check desktop for regressions after any shared change.
7. **Report briefly:** what was wrong, what changed, what still needs a device, what was not covered. Never claim full mobile support if routes or states were not inspected.

## 12. Common failure patterns

| Pattern                                              | Why it is wrong                                | Correct treatment                                                    |
| ---------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| Everything is glass                                  | No hierarchy, and content competes with chrome | Reduce glass to the functional layer                                 |
| Glass on glass                                       | Clutter and lost legibility                    | Group into one surface                                               |
| Thin gray text over glass                            | Fails contrast on busy backdrops               | Heavier, higher contrast, or a more solid surface                    |
| Blur only, no edge, no shadow, no adaptation         | A flat imitation                               | Name it an approximation, get edge and adaptation right, or go solid |
| Tint on every control                                | Color stops meaning anything                   | Tint only primary and semantic items                                 |
| Glass flickers with live data                        | Adaptation is undamped                         | Smooth the adaptation, or use a steadier surface there               |
| Two squeezed half-width panels                       | Desktop layout compressed                      | Task-oriented composition with local navigation                      |
| Bottom bar covers the last item or the submit action | No clearance                                   | Reserve clearance, yield the bar on scroll                           |
| Sheet closes on a swipe inside a form                | Gesture ownership is undefined                 | Dismissal only from the handle or an explicit control                |
| Back or Escape closes the wrong layer                | Competing handlers                             | One coordinated policy over both stacks                              |
| Every popup became a bottom sheet                    | Presentation ignores intent                    | Choose by purpose                                                    |
| Animation must finish before input works             | Input is locked                                | Make every motion interruptible                                      |
| Bounce on ordinary UI                                | Overshoot without momentum                     | Fully damped unless the gesture carried momentum                     |
| Motion over live numbers                             | Distorts reading and trust                     | Keep digits and values still and truthful                            |

## 13. Done when

- Every screen in scope was inspected in its key states and widths, and the findings are fixed or listed with a reason.
- No glass sits on glass, content is not glass, and legibility passes in the worst-case backdrops and in all three adaptive modes.
- Navigation and overlays follow one coherent policy, with predictable Back and dismissal, and no unsaved loss.
- Touch response is immediate, every motion is interruptible, and nothing important depends on hover.
- The platform-layer symptoms are resolved or flagged for a device check.
- Desktop and business logic were not regressed, and no logic was duplicated.
