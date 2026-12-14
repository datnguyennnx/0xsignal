---
name: apple-ui-desktop
description: Polish and correct a desktop-class interface (pointer, keyboard, large and resizable windows, multi-pane work) using Apple's Liquid Glass philosophy and interaction principles, covering material and light on large surfaces, multi-pane layout and density, pointer and keyboard mechanics, overlays, and a motion budget suited to repeated use. Use whenever a desktop screen, dashboard, sidebar, toolbar, panel, table, popover or dialog needs an audit, redesign or polish; when glass or translucent chrome hurts legibility over dense content; when hover, focus, keyboard, resize or scroll behavior is wrong; or when an interface feels like a stretched phone layout or a pile of floating cards, even if the user never says "Liquid Glass".
---

# Apple UI: Desktop

## 1. Purpose and stance

This skill polishes a pointer-and-keyboard interface and corrects how it behaves. It fixes three things together: how it **looks** (material, light, layout), how it **works** (focus, keyboard, pointer, overlays, resize, scroll), and how it **moves** (response, continuity, and how much motion repeated use can bear).

It speaks about what is right, not how to code it. The implementation adapts to the stack in use, whether web, desktop shell or native. Do not add a library or rewrite the architecture to reproduce an effect.

The desktop's defining traits shape everything below. People sit in front of it for hours, repeat the same actions hundreds of times, work in dense content, use the keyboard, and rearrange the window. So **predictability, density with hierarchy, and calm** outrank expressiveness. Liquid Glass is a way to serve those, not a reason to decorate.

**Evidence discipline.** Keep three kinds of claim apart: what Apple has _documented_, what can be _observed_ in Apple's own apps, and what is _inferred or approximated_. Never present an approximation as Apple's internal implementation. Numbers come from published guidance and are starting points to verify.

## 2. Order of precedence

When principles conflict, decide in this order:

1. The person can complete the task correctly and safely, including by keyboard alone.
2. Everything is legible and operable by everyone (contrast, text size, zoom, reduced-motion and reduced-transparency settings).
3. Structure, hierarchy and predictability are clear.
4. The interface responds instantly and stays continuous.
5. Material and light give depth and identity.
6. Delight.

Glass is the last decision and the first to sacrifice. A lower layer is never rescued by a higher one. Diagnose from the bottom up (section 10).

## 3. Understand before touching anything

- **Workflows and frequency first.** Who uses this, how often, for how long, in which modes (monitoring, composing, comparing, analyzing)? Which actions repeat all day, which are rare? What must stay visible while acting? Frequency drives everything: shortcuts, density, how much motion is tolerable.
- **Evidence over assumption.** A screenshot shows the current presentation, not the intended structure. A component's name does not show its behavior. Read how it actually works.
- **One source of truth for logic, separate presentation per form factor.** Desktop and mobile are different presentation trees over the same data, rules, validation and subscriptions. Never fork business logic for the sake of the UI, and never mount both trees at once. Changes to shared tokens or primitives must not regress the mobile experience.
- **Share the visual language by role.** What a raised panel is, what the chrome is, how spacing breathes, how motion feels: these are shared roles, not copied values.
- **Specialized components keep their own logic.** Charts, live order books, data grids, editors and terminals have interaction rules of their own: selection, measurement, virtualized rows, drag behavior, update cadence. Polish their frame, their surroundings and how they coexist with the page. Do not change their behavior without understanding it. If you cannot say in one sentence what such a component owns, leave it and report it.
- **Capability, not device.** Laptops have touch screens, tablets have trackpads and keyboards. Support pointer and touch at once, and gate behavior by what the input can do.

## 4. Material and light: Liquid Glass on desktop

### 4.1 What it is, and what it is not

Documented: Liquid Glass is a material that bends, shapes and concentrates light in real time (lensing), where earlier materials scattered light. It adapts continuously to what is behind it, reacts to interaction by lighting up from within (and that light reflects onto neighboring glass), and appears and disappears by gradually changing its optical effect instead of fading. Its primary goal is to defer to content. **Blur plus transparency is the previous generation of material**, an acceptable approximation if named as one (4.8).

### 4.2 Desktop makes the rules stricter

Surfaces are larger, live on screen for hours, and sit over denser content than on a phone. This raises both the legibility risk and the rendering cost.

- **Glass belongs to a few chrome surfaces:** a sidebar, a toolbar, floating panels, popovers, a command surface. The main work area (tables, charts, code, forms) is standard, calmer material, because sustained reading and scanning needs a stable ground.
- **Glass needs something worth refracting.** Over a flat, uniform background it adds cost and noise and nothing else. On the web the only "behind" is the page itself, so ask what the glass actually sits over before using it.
- **Never glass on glass.** A glass control inside a glass toolbar inside a glass panel clutters and kills legibility. Controls that belong together share one surface and can merge or separate as a group. Separate functions get separate surfaces.
- **Restraint.** If everything is glass, nothing has hierarchy. Tint is meaning, not decoration: use it for the primary action or a real semantic signal. Semantic colors (buy and sell, gain and loss, error) stay on solid parts.
- **Two variants.** _Regular_ is the default and adapts to nearly anything. _Clear_ is permanently transparent and fits only over visually rich media, where a dimming layer beneath is acceptable (about a third opacity is the documented suggestion for bright content). It is rarely right on a work surface.

### 4.3 Chrome: sidebar, toolbar, panels

- **Sidebar.** When it floats, content may pass beneath it. Selection and the current location must be unmistakable. Color used for recognition in navigation has a function, so do not strip it for uniformity. Apple reportedly restored color to sidebar icons in its 2026 releases, which is a signal that scanability outranks minimalism.
- **Toolbar.** Uniform and predictable across views. Related controls are grouped in one glass container, the primary action stands out, and controls do not relocate from view to view. Apple reportedly brought back a uniform toolbar on the Mac in 2026 for the same reason.
- **Panels and popovers.** Raised, anchored, and never stacked deeper than necessary. The more a surface takes over the window, the more solid it should be. Light and translucent surfaces suit a transient, non-blocking one.
- **Soft edges, not hard rules.** Where content scrolls under chrome, fade it softly at the junction instead of drawing a divider, and only where they overlap.

### 4.4 Hierarchy through material

Heavier, more opaque material separates structural regions. Lighter material draws attention to controls. Bigger surfaces read as thicker, with stronger separation and a deeper shadow. Elevation has tiers: window chrome, then panels, then popovers, then modals, each with its own consistent shadow and edge. Dim to focus, separate to keep flow: a blocking task dims the background with a scrim, and a parallel non-blocking panel uses translucency and offset with no scrim.

### 4.5 Light

- **One light world.** Edges, highlights and shadows agree on one direction across every panel. Mixed directions make a dashboard look assembled from different sources.
- **Edge light describes thickness and curvature.** A thin bright rim follows each shape, stronger on larger and thicker surfaces.
- **Light is information, not ornament.** At rest the interface is calm and edges are quiet. Hover raises light subtly, press raises it more, and the glow can touch neighboring glass. A resting interface with idle shimmer or looping glints is noise and drains attention over an hours-long session.
- **Shadow separates.** It matters more over busy content, less over plain backgrounds. Identical shadows everywhere are decoration.
- **Adaptation is damped.** When what is beneath changes (scrolling, live data), glass follows smoothly. A surface that flips light and dark on every tick looks broken.
- **Dark is not inversion.** Re-tune contrast, lower highlight intensity, keep the light direction, and ease theme changes instead of flashing them.
- **The active region may lead, gently.** The focused panel or window can carry slightly more emphasis than inactive ones. Overdoing this turns a workspace into a spotlight show.

### 4.6 Shape and concentricity

One family of radii across the product. **Nested shapes share a center of curvature:** the inner radius is the outer radius minus the padding between them. Panels in a dashboard, a window's content area, and controls in a toolbar all follow this. Apple reportedly unified window corner radii in 2026, because inconsistent corners were a leading cause of "something is off". A panel with a radius of its own that ignores its container is the most common cause of a polished layout still feeling wrong.

### 4.7 Legibility is a hard constraint

- Contrast minimums are 4.5:1 for body text and 3:1 for large text and control boundaries, measured on the **worst** backdrop, not the average.
- Dense content behind glass is the desktop's biggest risk: tables, candles, code, text. Test over the busiest, brightest and darkest backdrops, while content scrolls and updates beneath, at large text sizes, at browser zoom up to 200 percent, and with reduced transparency on.
- Text over glass uses heavier weight and stronger contrast. Never thin gray. Color goes on a solid layer.
- **Apple's own course correction is evidence.** After a year of readability complaints, Apple reportedly gave people control over glass intensity, from opaque to clear, and strengthened contrast. Legibility outranks the material.
- If the product exposes tunable material controls (fill, blur, saturation, tint, scrim behind overlays), treat them as **one perceptual axis from solid to clear**. As the surface gets clearer, the protection behind text (scrim, tint, weight) rises with it. Defaults are chosen for the worst case, every point of the range passes contrast, and a reset exists.

### 4.8 Fidelity ladder and cost

Native Liquid Glass and a web or custom rendering are not equivalent. Climb and stop at the highest rung that holds:

1. **Solid surface with a defined edge.** Guaranteed legibility, no cost.
2. **Frosted translucency** with a lit edge. An honest approximation.
3. **Refractive distortion of the backdrop**, only where the platform does it smoothly.

Large blurred or refracting areas over scrolling or live content, on high-resolution displays, are expensive. Budget them: few surfaces, and never animate a large glass region. If frames drop, simplify the surface, never the interaction. Drop a rung automatically for reduced transparency, low power or an unsupported platform. Never fake lensing by piling up effects. State the limitation openly.

## 5. Layout and distribution

### 5.1 Multi-pane architecture

- **Each pane has one job and the relationships are spatial and persistent.** A typical arrangement: navigation (sidebar), a list or collection, a detail or workspace, and an inspector. Do not make a pane do two jobs.
- **Panes have a minimum, a preferred size and a collapse order.** Remember the person's arrangement. When space shrinks, degrade by priority: the inspector first, then the secondary list, then the sidebar becomes compact, and only then does the layout restack. Clipping is a failure.
- **Wide screens add context, not size.** Cap reading widths, and do not stretch single-column content across a very wide window. Use spare width for related context, not for larger elements.
- **Preserve what already works.** Resizable dashboards, existing panel layouts, chart interactions and keyboard workflows are product features, not decoration.

### 5.2 Density with hierarchy

Desktop can show a lot. Density is not clutter, and the difference is hierarchy through size, weight, position and contrast.

- Consistent row heights and alignment. Numeric columns align at the decimal point or right edge, use digits of equal width and a consistent precision, so live values do not jitter.
- Group with spacing before lines. Use separators only where grouping alone fails. Heavy borders on every cell are noise.
- Column priority, with truncation that never loses access to the full value. Sticky headers where scrolling long data.
- Every region has a purpose. If a region would not be missed, remove it. Show the common path first and keep advanced options one level deeper.

### 5.3 Rhythm, proximity, mapping

One spacing scale. Proximity implies relationship, so a control sits near what it changes and related controls share a container. If a control needs a label to explain what it affects, its placement is weak. Align to shared edges and correct optically. Things that look the same behave the same and live in the same place.

### 5.4 Targets and type

- Pointer precision allows smaller targets than touch, but never cramped. The hit area extends past the visible glyph, and spacing prevents mis-clicks on adjacent controls.
- Default to the system face. Tracking depends on size: tighter for large display text, slightly looser for small text, so a fixed value is wrong somewhere. Leading shrinks as size grows. Build hierarchy from weight, size and leading together.
- Content is selectable and copyable (numbers, identifiers, messages). Controls are not.
- Layout survives user zoom and larger text without clipping.
- Name navigation items for their contents, not vague umbrellas.

## 6. Interaction mechanics

### 6.1 A complete state model

Every interactive element distinguishes: rest, hover, keyboard focus, pressed, selected, disabled and loading. Each must be visibly different from the others.

- **Hover is an enhancement.** It never carries the only copy of important information, and it is never the only way to reach an action. Touch-capable desktops exist.
- **Focus is separate from hover and from selection.** It is always visible, follows a logical order, and is never lost when content re-renders or live data updates. After an overlay closes, focus returns to where the person was.
- **Pressed is immediate.** Feedback arrives on contact, not on release.

### 6.2 Keyboard parity

- Everything reachable by pointer is reachable by keyboard, in a logical order, with no traps.
- Frequent actions have shortcuts, and shortcuts are discoverable where the action is shown (in menus, in tooltips). They respect text fields and do not collide with system or browser shortcuts.
- Composite widgets (lists, tabs, menus, grids, trees) use arrow keys inside and one tab stop outside. Typeahead helps long lists.
- Escape closes the topmost transient layer first, then the next. Enter confirms the default. Modal layers trap focus, and non-modal ones do not.

### 6.3 Pointer semantics

- The cursor communicates affordance: text, pressable, resize, grab, not-allowed.
- Tooltips appear after a deliberate delay, and instantly when moving to the next one. They explain, they are not the only label.
- Right-click menus repeat actions that exist elsewhere and are never the only access.
- Drag and drop shows the valid targets, gives feedback while dragging, and Escape cancels. Resize handles have a generous hit zone and become visible on hover.
- Multi-selection follows the platform's modifier-key conventions. A double click does one predictable thing.

### 6.4 Choose the overlay by intent

| Purpose                                       | Presentation                                            |
| --------------------------------------------- | ------------------------------------------------------- |
| Commands                                      | Menu or context menu                                    |
| Short contextual choice or settings           | Popover anchored to its trigger, light dismissal        |
| A scoped task for one window or panel         | Sheet attached to its parent, blocking only that parent |
| An app-wide interruption                      | Dialog, used rarely                                     |
| An irreversible or consequential confirmation | Alert that names the consequence                        |
| Persistent supporting content                 | Non-modal panel or inspector                            |
| Transient status                              | Toast that never covers controls the person needs       |
| Explanation of a control                      | Tooltip                                                 |

Rules: an overlay grows from its trigger (the relationship between control and content must be obvious) and leaves along the same path. Popovers stay inside the window and flip placement when they would clip. Do not use a modal for what can be inline. Do not stack more than two levels. A blocking task dims, a parallel one does not. Define one coordinated policy for Escape and dismissal, and do not let each overlay invent its own. Background scroll locks only for truly modal layers.

### 6.5 Undo and forgiveness

Make actions reversible and offer undo instead of asking first. Confirm only what is irreversible, and name the consequence. Overusing confirmation teaches people to click through it.

### 6.6 Scroll ownership

Each region has one intentional scroller. Avoid nested scrollers that fight over the wheel. Scroll position survives switching tabs or panes. Wheel and trackpad both feel natural, so do not replace native scrolling with custom physics unless it is essential. Keyboard scrolling works. Sticky regions never cover content or focus.

### 6.7 Resize and window state

- **Resizing is continuous.** Layout responds as the person drags, without jumps or thrash. State (selection, scroll, form values, filters) survives crossing a layout change. A presentation switch must never reset work.
- **Hidden or backgrounded views do no unnecessary work.** Pause non-essential updates and resume gracefully, without a flash of stale data.
- **One owner for each subscription or expensive runtime.**

## 7. Motion on desktop

Motion on desktop is judged by repetition. An animation that delights the first time irritates the five-hundredth.

- **Frequency sets the motion budget.** The more often an action happens, the less and shorter its motion, down to none for the most frequent. Larger, rarer changes (opening a workspace, collapsing a sidebar, a popover appearing) earn fuller motion. Motion has a purpose: to explain a change of state or a spatial relationship. If it explains nothing, remove it.
- **Response first.** Hover and press feedback arrive immediately. Nothing on the input path waits for an animation.
- **Interruptible always.** Never lock input during a transition. New motion starts from the value on screen now, not from the logical target. Pre-scripted, fixed-duration motion cannot be redirected, so keep it for decoration-level moments only.
- **Direct manipulation is one to one.** A dragged panel, splitter or item tracks the pointer exactly and keeps the offset from where it was grabbed. Tracking continues when the pointer leaves the element.
- **Springs, fully damped by default.** A spring responds to new input while staying continuous. Overshoot belongs only where the gesture carried momentum, such as a flick on a trackpad, and chrome never bounces. Apple's fluid-interface starting points (repositioning with no bounce and a response near 0.4 s) are a reference, not Liquid Glass internals, and a web spring library's parameters are not Apple's damping ratio, so tune by feel.
- **Velocity handoff and projection** matter where a gesture releases into an animation. Continue at the release velocity, and snap to the target nearest the projected resting point, not the release point.
- **Spatial consistency.** Things leave the way they arrived. A sidebar collapses toward the side it reveals from. A popover scales from its trigger, not from its center. Intermediate frames point at the outcome.
- **Soft boundaries.** Progressive resistance at an edge, instead of a hard stop.
- **Materialize, do not just fade.** A glass panel arrives by changing blur and optical strength together with a small change in scale. Used sparingly and briefly, because on desktop it repeats.
- **Cheap frames.** Animate position, scale and opacity. Never animate a large blurred area. Resize panes through real layout only while the person drags, never as an ornamental animation.
- **Live data is never animated into misrepresentation.** Do not smooth a price, and keep digits stable.

## 8. Adaptive modes: designed once, applied everywhere

Three independent system signals must each change the design. Honor them in one place so every surface behaves the same.

- **Reduce motion:** replace slides, springs and parallax with short cross-fades or static changes. Drop overshoot. Keep color and opacity changes that help comprehension. This is a gentler equivalent, not no feedback. Avoid full-window moving backgrounds, slow looping oscillation and abrupt brightness jumps.
- **Reduce transparency:** glass becomes frostier or solid, with a defined edge.
- **Increase contrast:** near-solid backgrounds with a clear, contrasting border.

Zoom and text-size changes keep layout intact, and keyboard and assistive technology paths stay complete.

## 9. Dense, real-time and consequential products

For trading, finance, administration and similar work:

- Preserve precision and calculation semantics. Do not silently change defaults. Polish is never a chance to change how a transaction behaves.
- Risk-critical fields (size, leverage, margin mode, order type, side) are visible before confirmation. Buy and sell, long and short are unmistakable by more than color alone. Irreversible actions confirm.
- Multi-panel dashboards keep each panel's job and refresh cadence. Visual updates are coalesced so tickers do not flicker. One owner per subscription, and a hidden panel does no work.
- Never place glass or motion over fast-changing numbers where it harms legibility.
- Alerts and toasts never cover the controls someone needs at that moment.
- Tests never send real transactions. Use mocks or safe fixtures.

## 10. Working method

1. **Discover.** Routes, shell and window structure, panels, existing overlays, tokens and primitives. Write each specialized component's job in one sentence.
2. **Inspect with evidence.** Small laptop, standard and very wide windows, different zoom levels and text sizes, the busiest content states, keyboard-only passes, and reduced-motion, reduced-transparency and contrast modes. Never claim visual verification without looking at a render.
3. **Diagnose from the bottom up.** Does it work, is it keyboard-operable and dismissible (mechanics); is structure and density right (layout); is it legible in the worst cases; does it respond and move correctly; only then material and light. Fix lower layers first.
4. **Record findings** with severity (blocker: a task cannot be completed or a critical action is inaccessible; high: broken keyboard, focus, overlay or resize behavior, or clipped critical data; medium: hierarchy, density or consistency; low: cosmetic). Each has where, what was observed, why it matters, and the correct treatment.
5. **Fix by role, not by screen.** Change the material role, the overlay policy, the pane rules or the spacing rhythm once, and let every screen inherit. Reuse existing primitives before adding new ones. A new shared component must replace several copies and shrink total complexity.
6. **Verify by workflow:** a keyboard-only pass through the main task, a resize across every layout change with state intact, an overlay opened and dismissed with Escape in the right order, a long session of repeated actions to judge whether motion irritates, and a mobile regression check after any shared change.
7. **Report briefly:** what was wrong, what changed, what was not covered. Never claim full coverage if routes or states were not inspected.

## 11. Common failure patterns

| Pattern                                   | Why it is wrong                         | Correct treatment                                        |
| ----------------------------------------- | --------------------------------------- | -------------------------------------------------------- |
| Glass over dense tables or charts         | Legibility collapses on busy backdrops  | Standard material in the work area, glass only in chrome |
| Glass over a flat background              | Cost and noise with nothing to refract  | Use a solid surface                                      |
| Glass on glass                            | Clutter                                 | Group into one surface                                   |
| Every card floating and translucent       | No structure, no hierarchy              | Panes with one job each, calm ground                     |
| Panels with unrelated corner radii        | Concentricity broken                    | One radius family, inner equals outer minus padding      |
| Toolbar controls move between views       | Predictability lost                     | Uniform, grouped toolbar                                 |
| Hover-only actions                        | Touch and keyboard users are locked out | Visible or keyboard-reachable equivalents                |
| Focus ring missing or confused with hover | Keyboard users are lost                 | Distinct, always-visible focus                           |
| Focus lost after a live update            | Re-render steals position               | Preserve focus and selection across updates              |
| Escape closes the wrong layer             | Competing handlers                      | One coordinated policy                                   |
| Modal used for an inline task             | Needless interruption                   | Popover, inline or panel                                 |
| Stretched phone layout on a wide window   | Wasted space, long lines                | Multi-pane with capped reading widths                    |
| Resize resets selection or scroll         | State tied to the layout                | State owned above the presentation                       |
| Motion on the most frequent actions       | Irritates through repetition            | Shorter, quieter, or none                                |
| Springs with bounce on chrome             | Overshoot without momentum              | Fully damped                                             |
| Glass flickers with live data             | Adaptation is undamped                  | Smooth it, or use a steadier surface there               |
| Animated numbers that lag the truth       | Misrepresents state                     | Keep values still and exact                              |

## 12. Done when

- Every screen in scope was inspected at the relevant window sizes, zoom levels and states, and the findings are fixed or listed with a reason.
- Glass lives only in chrome, never on glass, never over dense work content, and legibility passes in the worst-case backdrops and in all three adaptive modes.
- The main workflows are fully keyboard-operable, with visible focus that survives updates, and overlays dismiss in the right order.
- Panes degrade by priority, state survives every resize, and nothing clips.
- Motion fits the frequency of each action, every motion is interruptible, and nothing animates live data into misrepresentation.
- Mobile and business logic were not regressed, and no logic was duplicated.
