---
name: blood-animations
description: Build deterministic 60 fps animations, stateless pure-frame motion, fixed-point easing curves, damped spring physics, bloodyframes timelines, Vim keyboard motions, and reduced-motion-safe MotionPlan outputs in Blood. Use when implementing UI animations, transitions, scroll physics, or motion graphics.
---

# Blood Animation & Motion Engineering

Keep animation math, timing schedules, and reduced-motion clamping in compiled Blood (`motion.blood` for UI, `scene.blood` for `bloodyframes`), treating the renderer/frontend as a thin frame player.

## Core Architecture Principles
1. **Stateless Pure-Frame Determinism** (from `bloodyframes`):
   - A frame depends **only on its frame index / timestamp** so workers can draw frames out of order in parallel. Keep nothing mutable from frame to frame; derive deterministic variation via `bf.random_of("key $n")` or seeded hashing.
2. **Deterministic Fixed-Point Curves & Springs (UI / `motion.blood`)**:
   - Compute easing progress in integer permille (`0..1000`) for zero floating-point drift:
     - `linear`: `t` (use only for perpetual motion like spinning discs)
     - `ease_out_cubic` (snappy Vim default): `1000 - (1000 - t)^3 / 1_000_000`
     - `ease_in_out_cubic`: piecewise cubic
     - `ease_out_expo`: fast exponential snap
     - `ease_out_back`: crisp overshoot (`2.701*(t-1)^3 + 1.701*(t-1)^2`)
     - `spring`: 60 Hz (`dt = 16ms`) fixed-point damped harmonic oscillator (`force = (1000 - pos) * stiffness / 100`, `drag = vel * damping / 10`).
   - Always land cleanly on the exact target endpoint (`to_val`), and ensure scroll delta arrays sum **exactly** to `total`.
3. **Bloodyframes Timeline Primitives (`scene.blood`)**:
   - Use `f.move_to(at, until, from, to, .EaseOut)` for single moves, `f.animate([bf.Step { ... }])` for chained keyframes, and `f.animate_as<bf.Color>` / `f.animate_as<bf.Transform>` for color and transform interpolation.
   - Use `.Spring { stiffness: 180.0, damping: 12.0 }` for tactile physical entrances and `.Overlap(0.5)` + `f.arrived` (0→1) for custom scene transitions.
4. **Motion Design Timing Rules**:
   - **Prefer one continuous shot over a row of slides**: let one element survive each transition (morph, camera fly-through, or shared anchor).
   - **One idea at a time**: give the eye one moving focal point and a brief rest before the next.
   - **Entrances**: `0.3–0.8s` with `.EaseOut` or `.Spring`; **exits**: half as long.
   - **Staggers**: `0.05–0.15s` between list items.
   - **Readability**: hold titles ~`0.3s` per word after arrival; in vertical `1080x1920` video keep text out of top 12% and bottom 20%.
5. **Reduced-Motion First**:
   - Always accept `reduce_motion: bool` in Blood animation builders and collapse to a single instant frame (`[to_val]` / `[total]`). Provide static PNG fallbacks via `<picture><source media="(prefers-reduced-motion: reduce)" srcset="..."></picture>` in docs.

## Verification
- **Bloodline UI (`motion.blood`)**: Unit-test exact delta sums, deceleration (`frames[0] > frames[last]`), `reduce_motion == true` 1-frame collapse, and Vim multi-key chords (`g` -> `gg`).
- **Bloodyframes scenes**: Inspect motion spacing with `bf onion my-film 1s..2s` (tight dots = slow, wide = fast) and catch accidental jumps with `bf inspect my-film --pops`.
