---
name: blood-ui-accessibility
description: Fast, accessible desktop UI design for Blood + GTK3/WebKitGTK applications: incremental IPC fast paths, lazy tab rendering, CSP-safe DOM updates, WAI-ARIA landmarks/tabs/splitters, Nerd Font stacks, and sharp custom controls. Use when building or polishing Bloodline UI components.
---

# Blood Desktop UI & Accessibility Guide

Build WebKitGTK interfaces that stay fast, keyboard-operable, and visually unified with zero native widget leaks.

## Performance & IPC Rules
- **Incremental Deltas**: Never re-serialize full workspace state on high-frequency events. Emit tiny typed events (`chunk`, `thinking`, `prefs`, `motion`, `subLog`, `autoLog`, `bloodLog`) and patch only the affected DOM node.
- **Lazy Tab Rendering**: Only build DOM/SVG trees for the currently visible inspection tab; render inactive tabs on demand when switched to.
- **Memoize Preferences**: Skip CSS variable writes and xterm.js theme/fit updates when `UiPrefs` has not changed.
- **Blood-Side Search & Aggregation**: Run file filtering (`filter_files`), `@file` mentions (`mentionFiles`), full-text search (`search_project`), and analytics (`compute_analytics`) in compiled Blood.

## Security & CSP Rules
- Never use `innerHTML` with untrusted strings. Construct Markdown, syntax-highlighted code, diffs, and trees exclusively with `document.createElement` and `textContent`.
- Keep WebKit preview views isolated with no desktop command bridge.

## Accessibility & Visual Polish
- Provide skip links, semantic landmarks, WAI-ARIA `role="tablist"`/`role="tab"`/`role="tabpanel"` with roving `tabindex`, and keyboard-operable `role="separator"` splitters.
- Style native checkboxes, range sliders, search inputs, and scrollbars with `appearance: none` and sharp `0px` borders so WebKitGTK never renders mismatched rounded controls.
- Support font scaling (`80%`–`150%` synced to xterm.js), high-contrast mode (`data-contrast="high"`), reduced motion (`data-reduce-motion="true"` + `@media (prefers-reduced-motion: reduce)` + static `<picture>` fallbacks in docs), and Nerd Font stacks with `OpenMono` fallback.
- Verify JS syntax with `node --check` and run `./tests/smoke.sh` after UI changes.
