---
name: apple-design-intelligence
description: Understand and apply Apple's design philosophy, UX architecture, iOS 26 interaction patterns, Liquid Glass materials, motion language, and platform-aware visual principles. Use when designing, implementing, auditing, or refining interfaces across web, mobile, and desktop technologies.
---

# Apple Design Intelligence

## Mission

This skill teaches an agent to reason about an Apple-quality experience before it chooses how to implement it.

It combines three kinds of knowledge:

1. **Design intelligence:** Apple's principles for clarity, hierarchy, content, interaction, continuity, and accessibility.
2. **Platform pattern knowledge:** concrete iOS 26 conventions and illustrated patterns, including navigation, lists, controls, sheets, typography, sizing, and system behaviors.
3. **Material and motion intelligence:** Liquid Glass as a dynamic material and functional layer, plus the motion and rendering principles that make interactions feel coherent.

The skill is technology-independent at its core. React + Vite, Tauri, Rust-native desktop frameworks, SwiftUI, UIKit, and AppKit are implementation environments, not design philosophies.

The objective is not to copy Apple's appearance indiscriminately. Understand why a pattern exists, choose whether it fits the user's context, and preserve its intent in the target platform.

## Source hierarchy and evidence discipline

Use sources in this order:

1. Current Apple Human Interface Guidelines and Apple Developer documentation for normative Apple behavior and APIs.
2. Apple platform demonstrations, WWDC sessions, sample projects, and direct observation for behavior and motion.
3. The Learn UI Design article, *The iOS 26 Design Guidelines: An Illustrated Guide* (Erik D. Kennedy, updated April 22, 2026), as a practical, illustrated secondary guide to iPhone UX patterns.
4. Independent experiments and reverse engineering for implementation hypotheses, clearly labeled as such.

The Learn UI Design guide is a useful synthesis, not an Apple specification. Its dimensions, screen-size advice, typography values, and behavioral generalizations are reference heuristics. Verify exact behavior against current Apple documentation and the target OS/device before treating a value as mandatory.

For every important technical claim, distinguish:
- **Documented:** explicitly stated by Apple.
- **Observed:** visible in Apple's UI, screenshots, or demonstrations.
- **Guide-derived:** a practical recommendation from the Learn UI Design article.
- **Measured:** estimated from a captured interface or video, with method and tolerance.
- **Inferred:** a plausible implementation explanation, not confirmed as Apple's internal implementation.
- **Unknown:** not established by available evidence.

Never present an inferred shader, optical formula, spring constant, blur radius, or internal rendering pipeline as Apple's actual implementation.

## Operating model: understand, decide, adapt, implement

Always work in this order:

1. **Understand the product and user journey.** Identify the user's goal, task frequency, information hierarchy, navigation, constraints, and failure/recovery paths.
2. **Identify the target platform and form factor.** Determine whether the experience is iPhone, iPad, Mac/desktop, web, or a hybrid. Do not apply iPhone-specific conventions to desktop by default.
3. **Choose the UX pattern.** Select the pattern because it fits the task, not because it looks Apple-like.
4. **Define material and motion intent.** Specify what is content, what is functional chrome, what material each surface needs, and how state transitions should behave.
5. **Inspect the existing repository.** Detect framework, renderer, component system, styling, animation libraries, accessibility support, and project conventions.
6. **Choose the implementation adapter.** Load only the relevant stack adapter from `adapters/`.
7. **Implement and validate.** Verify real interaction states, layout, motion, contrast, responsiveness, accessibility, and rendering behavior.

Do not start by adding blur, gradients, shadows, or animations. Start by understanding the experience.

## 1. Core design philosophy

Prioritize:

- Clarity over decoration.
- Content over interface chrome.
- Hierarchy over visual complexity.
- Familiar conventions over reinvention without benefit.
- Consistency over isolated visual effects.
- Purposeful motion over decorative animation.
- Natural interaction over arbitrary transitions.
- Material behavior over superficial glass imitation.
- Accessibility and legibility over visual novelty.
- Context preservation over unnecessary navigation resets.

Every interface element must have a purpose. Remove visual effects that do not improve comprehension, feedback, hierarchy, or atmosphere.

### Content and functional layers

Think of the interface as two related layers:

- **Content layer:** the actual work: data, lists, charts, media, forms, documents, and primary task content.
- **Functional layer:** navigation and controls that help people move through or act on the content: tab bars, toolbars, sidebars, navigation controls, floating actions, menus, and transient controls.

Liquid Glass is primarily a functional-layer material. Content should remain readable, stable, and visually dominant. Use standard/opaque surfaces within the content layer when they provide better structure or legibility.

### Design intent is not brand imitation

Do not automatically copy Apple's colors, typography, radii, or exact screen layouts. Preserve the product's own brand identity and semantic color meanings. Borrow Apple's hierarchy, behavior, restraint, material logic, and interaction principles where they fit.

## 2. Experience and UX architecture

Before designing screens, answer:

- Who is using the product, and in what environment?
- What are the primary tasks and their frequency?
- What information must remain visible during each task?
- What is the navigation hierarchy?
- Which actions are global, contextual, or destructive?
- Which tasks should preserve the current context?
- Which states must persist when the user switches destinations?
- What happens during loading, empty, error, offline, disabled, and recovery states?
- Which inputs are touch, pointer, keyboard, trackpad, voice, or assistive technology?

Think in journeys and state transitions, not isolated screenshots.

For each important flow, define:
- Entry point and prior context.
- User action and system response.
- Intermediate and terminal states.
- Navigation and dismissal behavior.
- Persistent state and reset behavior.
- Error and recovery behavior.
- Keyboard/focus/accessibility behavior.

Use the iOS patterns in `references/ios-26-patterns.md` only when the target is iPhone/iOS or when the same pattern has been deliberately adapted to another platform.

## 3. Liquid Glass mental model

Treat Liquid Glass as a dynamic material and a system-level interaction language, not as `backdrop-filter: blur()` with a white border.

Analyze these dimensions:

### Material and environment

- Light transmission and translucency.
- Background sampling and adaptation.
- Blur and luminosity adjustment.
- Reflection and specular response.
- Edge definition, rim light, and perceived thickness.
- Refraction/lensing and optical distortion.
- Tint and environmental color interaction.
- Surface geometry and corner curvature.
- Layer ordering, occlusion, and depth.

### Composition and hierarchy

- Functional layer versus content layer.
- Clear separation between navigation and content.
- Glass grouping and spatial relationships.
- Shape merge, separation, and morph transitions where supported.
- Legibility over changing content.
- Appropriate use of regular, clear, standard, and opaque treatments.

### Interaction states

Define material behavior for idle, hover, focus, pressed, dragged, selected, expanded, disabled, appearing, and disappearing states. Do not assume every component needs every state or a visible material animation.

### Native guidance

Follow current Apple guidance:
- Use Liquid Glass to distinguish important controls and navigation from the content beneath them.
- Do not spread Liquid Glass across the content layer merely to make the interface look more glassy.
- Use it sparingly for the most important functional elements.
- Use regular material when text and controls need reliable legibility over varied content.
- Use clear material primarily over visually rich backgrounds when showing the background is important; add an appropriate dimming layer when bright content harms contrast.
- Prefer standard materials or opaque surfaces for content grouping and sustained reading.
- Prefer native system components when available because they adapt to platform appearance and accessibility settings.

### Important distinction

A web or custom GPU implementation can reproduce selected visible properties, but it is not equivalent to Apple's native Liquid Glass implementation. Describe it as an approximation or platform-specific interpretation when appropriate.

For deeper guidance, load `references/liquid-glass.md`.

## 4. Motion language

Motion must explain state, preserve spatial continuity, and provide feedback. It must not compete with the user's task.

For each animation, specify:
- Trigger and user intent.
- Initial and final states.
- Geometry: position, scale, size, shape, opacity, and layer order.
- Duration or measured estimate.
- Easing or spring model.
- Gesture velocity and momentum behavior, when relevant.
- Interruptibility and reversal.
- Stagger and choreography, if multiple elements move.
- Reduced-motion alternative.

Use one primary motion idea per interaction. Do not combine unrelated movement, glow, scale, blur, and color changes merely to demonstrate capability.

Prefer continuity: an element should appear to move from its previous location or state rather than vanish and reappear without explanation. Use gesture-driven transitions when the user directly manipulates the object. Make completion states settle cleanly.

Do not invent exact Apple spring parameters. Measure from available references or define values as project-specific design decisions.

For detailed interaction and motion rules, load `references/motion-and-interaction.md`.

## 5. Platform-aware UX patterns

### iPhone and iOS

Use the iOS 26 pattern reference for:
- Safe areas, status bar, navigation bar, large/compact titles, and scroll-edge effects.
- Floating/inset tab bars and dedicated search entry points.
- Per-tab navigation state and reselection behavior.
- Back gestures, modal dismissal, and bottom sheets.
- Lists, row accessories, buttons, inputs, switches, pickers, menus, and picker screens.
- iOS typography hierarchy, point-based sizing, and touch targets.
- App icon appearance modes and system integration.

Do not blindly apply every pattern. A trading workflow, media app, editor, or dense professional tool may need a different information architecture while still respecting iOS interaction conventions.

### iPadOS

Use adaptive navigation and layout. A tab bar may move to the top or adapt to a sidebar depending on the system pattern and app complexity. Use available space for split views, inspectors, and multi-column layouts without simply scaling an iPhone screen.

### macOS and desktop

Do not add an iPhone tab bar, home indicator, bottom-up sheet, or touch-only gesture model by default. Use desktop-native concepts where appropriate: window chrome, title bars, toolbars, sidebars, inspectors, split views, menus, keyboard shortcuts, focus management, pointer hover, resizable panes, and contextual menus.

Liquid Glass principles may inform navigation and transient controls, but the composition and interaction model must fit desktop use.

### Web and hybrid applications

Use web conventions where the platform expects them. An iOS-like pattern is appropriate only when the product is intentionally delivering an iOS-like mobile experience. Preserve browser navigation, keyboard behavior, responsive layout, and accessibility semantics.

## 6. Design specification before implementation

Create a concise implementation-independent specification for the requested experience.

For each screen or component, define:

### UX contract
- Purpose and user goal.
- Context and entry point.
- Navigation role.
- Primary and secondary actions.
- State transitions and dismissal.
- Persistent state behavior.

### Visual contract
- Hierarchy and content priority.
- Surface role and material choice.
- Geometry, dimensions, spacing, and alignment.
- Typography hierarchy.
- Brand and semantic colors.
- Responsive/adaptive constraints.

### Motion contract
- Trigger.
- Initial/intermediate/final states.
- Timing and easing/spring intent.
- Gesture mapping.
- Interruption and reduced-motion behavior.

### Accessibility contract
- Semantic roles and labels.
- Keyboard and focus order.
- Touch target or pointer target.
- Text and non-text contrast.
- Dynamic type/zoom behavior.
- Reduced motion and reduced transparency.

Use precise values when grounded by a platform guideline, actual measurements, or an explicit project decision. Mark approximations as approximations.

## 7. Technology-aware implementation

Never assume the implementation stack.

Before coding, inspect:
1. Repository and project structure.
2. Language and package/build manifests.
3. UI framework and rendering backend.
4. Existing component and design-token architecture.
5. Current animation and graphics libraries.
6. State management and routing.
7. Accessibility and test tooling.
8. Performance and platform constraints.

Then load the matching adapter:
- React + Vite or web-based UI: `adapters/react-vite.md`.
- Rust desktop: `adapters/rust-desktop.md`.
- SwiftUI/UIKit/AppKit: `adapters/apple-native.md`.

For a hybrid app, identify which layer renders the UI. For example, Tauri + React is a WebView-rendered UI with Rust integration; it is not automatically a native Rust widget renderer.

Preserve design intent while adapting:
- Rendering techniques.
- Animation APIs.
- GPU pipeline.
- Component structure.
- State management.
- Platform-specific controls.

Do not introduce a new renderer or library when the existing stack can meet the requirement. Do not rewrite architecture solely to reproduce a decorative effect.

## 8. Implementation workflow

### Phase 1 — Context discovery
Inspect the repository, target platforms, current UX, and existing implementation.

### Phase 2 — Experience audit
Map the user journey, navigation, information hierarchy, states, and input methods.

### Phase 3 — Pattern selection
Choose applicable Apple/iOS or desktop patterns. Explain why a pattern fits. Identify patterns that should not be copied.

### Phase 4 — Material and motion specification
Assign material roles and define meaningful interaction transitions.

### Phase 5 — Capability mapping
Choose the rendering and animation approach supported by the existing stack.

### Phase 6 — Implementation
Build reusable components using project conventions. Keep semantics, state, visual presentation, and rendering concerns appropriately separated.

### Phase 7 — Preview and validation
Inspect representative screenshots and animation states before finalizing. Validate on the actual target form factors and appearance modes.

### Phase 8 — Refinement
Fix the underlying design or rendering issue. Avoid cosmetic patches that add more layers without solving the problem.

## 9. Visual and interaction quality gates

### UX
- Is the main task obvious?
- Is navigation predictable and recoverable?
- Does the UI preserve context where expected?
- Are global and contextual actions distinct?
- Are lists and controls structured around user intent?

### Visual hierarchy
- Is content more prominent than chrome?
- Are surfaces differentiated without excessive borders or shadows?
- Is brand color used intentionally?
- Does the interface avoid needless decoration?

### Liquid Glass
- Is glass used in the functional layer for a reason?
- Does the chosen treatment suit the background and content density?
- Is the foreground readable over varied backgrounds?
- Are stacked glass surfaces and reflections controlled?
- Does the material adapt to light/dark and accessibility settings?

### Motion
- Does motion communicate a state change?
- Is it responsive and interruptible where appropriate?
- Is the final state stable?
- Does reduced motion retain the information and functionality?

### Engineering
- Does the approach fit the current technology stack?
- Is the renderer appropriate for the required fidelity?
- Are unsupported effects given useful fallbacks?
- Is performance acceptable under real content and interaction?

## 10. Final principle

Understand the user's experience first.
Understand Apple's design philosophy and the relevant platform conventions second.
Understand material and motion behavior third.
Inspect the target technology fourth.
Implement only after those decisions are clear.

**Design intelligence first. Platform-appropriate UX second. Technology-specific implementation third.**

## Reference loading guide

Load only the supporting files relevant to the task:

- Liquid Glass or material work: `references/liquid-glass.md`.
- Motion or interaction work: `references/motion-and-interaction.md`.
- iPhone/iOS UX work: `references/ios-26-patterns.md`.
- Image-based design review: `references/illustration-observations.md`.
- Any cross-platform design task: `references/platform-adaptation.md`.
- React + Vite implementation: `adapters/react-vite.md`.
- Rust desktop implementation: `adapters/rust-desktop.md`.
- Apple native implementation: `adapters/apple-native.md`.
- Sources and evidence policy: `references/sources-and-evidence.md`.
