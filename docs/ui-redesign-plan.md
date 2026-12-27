# Bloodline UI Redesign Plan

**Goal:** Make every Bloodline capability easy to find, name, and reach; reduce control clutter in the conversation header and composer; remove duplicate entry points and menus while preserving the existing host protocol, commands, shortcuts, and test selectors.

## Information architecture

1. **Top bar = app/global chrome**
   - Sidebar toggle, brand, active project path, Git badge.
   - One explicit **Commands** button (`Ctrl+P`) instead of palette entries duplicated in the menu/composer.
   - Explicit **Terminal** and **Panel** layout toggles.
   - One **Settings** menu for Skills, Plugins, API keys, MCP servers, Remote control, View & accessibility, and Keyboard shortcuts.
   - Project create/open moves to the Projects sidebar footer; the app menu stops duplicating project actions.

2. **Workbench bar = always-visible destinations**
   - Replace the right-pane tab strip + hidden `More` select with one labelled horizontal workbench navigator below the top bar.
   - Groups and tabs:
     - **Build:** Changes, Code, Live preview
     - **Orchestrate:** Agents, Swarm, Automations
     - **Assets:** References, Media, Motion
     - **Insight:** Stats
   - All tabs are visible and keyboard-operable (ARIA tablist); no `data-more`, no `#more-tabs` dropdown.
   - Right inspection pane gets a compact title + description header so the active destination is unmistakable.

3. **Conversation header = current chat only**
   - Title, active Agent profile, fork selector when present, and one contextual **Chat** menu.
   - Terminal/Panel move to the global bar; model badge, Skills, and pinned tab shortcuts are removed (all duplicated elsewhere).

4. **Composer = one clear input flow**
   - First row: message textarea + Attach, Mic, Stop, Send.
   - Second row: labelled Agent / Model / Effort / Access selectors with Model refresh next to the model control.
   - Final row/meta: Plan first / Build plan, running status, context pill linking to Stats.
   - Remove the duplicate composer **Commands** button.

5. **Remove remaining duplication**
   - Remove sidebar Automations footer link (Automations tab already shows counts) and sidebar `+` open-folder duplicate (explicit `New project` / `Open folder` actions replace it).
   - Remove pinnable toolbar actions (duplicate Changes/Agents/Terminal destinations).

## Visual system

- Keep `DESIGN.md` rules: 0px radius, zero blur/backdrop-filter, canonical color tokens, sharp borders, Nerd Font stack, Blood anatomy telemetry untouched.
- Stronger hierarchy: top bar 44px, workbench bar 40px, inspection header 44px; grouped tabs separated by quiet rules; tabs use active red underline + surface fill; panel controls remain quiet until hover/focus.
- Responsive behavior: workbench bar scrolls horizontally on narrow screens; phone layout hides global desktop actions and keeps chat title/menu + single composer row; remote mode hides workbench/inspection as before.
- Accessibility: retain ARIA tablist/tab/tabpanel wiring and keyboard navigation; visible focus rings; labels on composer selects; reduced-motion/high-contrast/font-scale support unchanged.

## Verification

- `node --check view/workspace.js view/extras.js view/remote.js`
- `node tests/test_remote_js.js`
- `./tests/smoke.sh` (loads real WebKit UI and checks tabs, stats, live preview, skills, composer, persistence)
- Inspect final markup for remaining duplicate IDs / dead `more-tabs` / `pinned-actions` references.
