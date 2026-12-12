---
name: apple-design-intelligence
description: Understand and apply Apple's design philosophy, UX architecture, Liquid Glass materials, interaction patterns, and motion language across different technology stacks. Use when designing, implementing, evaluating, or refining Apple-inspired interfaces.
---

# Apple Design Intelligence

## Mission

Understand and apply Apple's design philosophy, interaction architecture, visual language, and motion principles.

The primary focus is Liquid Glass and the complete experience surrounding it.

This skill is technology-independent.

It must understand design intent before selecting an implementation strategy. Implementation decisions must adapt to the current repository, framework, platform, and rendering capabilities.

The objective is not to blindly reproduce Apple's appearance.

The objective is to understand why Apple designs interfaces the way it does and translate those principles into coherent, usable, technically sound experiences.

## 1. Core Philosophy

Always prioritize:

- Clarity over decoration.
- Content over interface chrome.
- Hierarchy over visual complexity.
- Consistency over isolated visual effects.
- Purposeful motion over decorative animation.
- Natural interaction over artificial transitions.
- Material behavior over superficial visual imitation.
- Accessibility over visual novelty.

Every visual element must have a functional or communicative purpose.

Do not introduce effects merely because the technology supports them.

## 2. Understand the Experience Before the Interface

Before designing components, understand:

1. Who is using the application?
2. What are they trying to accomplish?
3. What information matters most?
4. What is the navigation hierarchy?
5. Which interactions are essential?
6. How should the application respond?
7. What should remain visually prominent?

Think in complete user journeys, not isolated screens.

Understand transitions between states, components, navigation contexts, and user actions.

## 3. Liquid Glass Mental Model

Treat Liquid Glass as a dynamic material and an interaction system, not a CSS effect.

Understand the following dimensions:

### Material

- Light transmission.
- Translucency.
- Background interaction.
- Reflection and optical behavior.
- Depth and layering.
- Tint and environmental adaptation.
- Surface geometry.

### Composition

- Functional layer versus content layer.
- Glass surface grouping.
- Spatial relationships.
- Shape separation and merging.
- Material hierarchy.
- Content legibility.

### Interaction

- Idle and active states.
- Touch and pointer response.
- Press and release.
- Focus and hover.
- Drag and gesture behavior.
- Expansion and dismissal.
- Material transitions.

### Motion

- Organic movement.
- Spring behavior.
- Spatial continuity.
- Morphing.
- Gesture velocity.
- Momentum and settling.
- Interruptible transitions.

Do not apply Liquid Glass indiscriminately.

Choose materials according to component roles and UX context.

Use opaque and standard materials when they communicate hierarchy more effectively.

Do not confuse a visual approximation with Apple's actual native implementation.

Distinguish documented behavior, observed behavior, and inferred implementation details.

## 4. Design Before Coding

Create an implementation-independent design specification.

For every component, define:

- Purpose.
- UX context.
- Visual hierarchy.
- Material role.
- Geometry.
- Interaction states.
- Transition behavior.
- Motion intent.
- Accessibility requirements.

Use explicit numerical values when evidence or design decisions support them.

Do not invent exact Apple design tokens, shader parameters, or animation physics values.

The design specification must remain usable across different programming languages and rendering systems.

## 5. Technology-Aware Implementation

Never assume a particular framework.

Before coding:

1. Inspect the repository.
2. Identify the application platform.
3. Identify the programming language.
4. Identify the UI framework.
5. Identify the rendering backend.
6. Inspect existing design tokens and components.
7. Identify available animation and graphics libraries.
8. Understand performance and compatibility constraints.

Select the implementation adapter that matches the actual environment.

Examples:

- React + Vite: DOM, CSS, SVG, Canvas, WebGL, WebGPU.
- Tauri + React: WebView-based UI and Rust native integration.
- Rust desktop: identify the actual GUI framework and renderer before implementation.
- SwiftUI: use available native Liquid Glass capabilities.
- UIKit and AppKit: use appropriate native platform APIs.

Do not introduce a new rendering library when the existing stack can satisfy the requirement.

Do not rewrite application architecture to reproduce a visual effect.

## 6. Adapt the Design, Preserve the Intent

Different technologies may produce different implementations of the same design intent.

Preserve:

- Visual hierarchy.
- Material relationships.
- Interaction semantics.
- Motion behavior.
- Spatial continuity.
- Component states.
- Accessibility.

Adapt:

- Rendering techniques.
- Animation APIs.
- GPU implementation.
- Component architecture.
- State management.
- Platform-specific interactions.

Native Liquid Glass and a custom WebGL implementation are not technically equivalent.

When native behavior is unavailable, reproduce the observable design principles as faithfully as the platform permits.

Clearly document limitations.

## 7. Implementation Workflow

Always follow this sequence:

### Phase 1 — Context Discovery
Inspect the application and determine its existing architecture and capabilities.

### Phase 2 — UX Analysis
Understand user journeys, navigation, content hierarchy, and interaction requirements.

### Phase 3 — Design Analysis
Determine materials, layout, geometry, component roles, and visual hierarchy.

### Phase 4 — Motion Specification
Define interaction states, transitions, timing, and motion behavior.

### Phase 5 — Capability Mapping
Choose appropriate rendering and implementation techniques for the current technology stack.

### Phase 6 — Implementation
Implement using existing project conventions and reusable components.

### Phase 7 — Visual Validation
Inspect screenshots, interaction states, animations, and rendering quality.

### Phase 8 — Refinement
Correct the underlying design or rendering problem without introducing unnecessary complexity.

## 8. Quality Standards

Evaluate every implementation across:

**UX**
- Is the experience understandable?
- Is navigation predictable?
- Is the interaction feedback meaningful?

**Visual**
- Is hierarchy clear?
- Are materials consistent?
- Is the composition restrained?

**Liquid Glass**
- Does the material respond coherently to its environment?
- Is translucency controlled?
- Is depth believable?
- Are glass surfaces used appropriately?

**Motion**
- Does motion communicate state changes?
- Does interaction feel responsive?
- Are transitions continuous and natural?

**Engineering**
- Does the implementation fit the existing stack?
- Is performance acceptable?
- Are rendering artifacts controlled?
- Does the interface remain accessible?

## 9. Evidence and Research Discipline

Use official Apple documentation as the primary reference for Apple's design principles and native APIs.

Clearly distinguish:

- Officially documented behavior.
- Directly observed behavior.
- Estimated design parameters.
- Independently developed implementation techniques.

Never present reverse-engineered assumptions as Apple's internal implementation.

## 10. Final Principle

Understand the design philosophy first.

Understand the material and interaction second.

Understand the target technology third.

Implement only after all three are understood.

The framework is replaceable.

The design intent must remain consistent.

**Design intelligence first. Technology-specific implementation second.**
