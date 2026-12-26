# Bloodline Remote Control Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Control the running Bloodline from Safari on a Mac or iPhone over Tailscale.

**Architecture:** A small web server in the GTK host (`web.c`, libsoup 3) serves the existing `view/` folder and a WebSocket. The browser sends the same JSON messages the desktop view sends, and receives every message the desktop view receives. It listens on `127.0.0.1` only; `tailscale serve` puts HTTPS in front of it. The Blood code does not change.

**Tech Stack:** C (GLib, libsoup-3.0, json-glib), the existing JavaScript view, Python stdlib for tests.

**Spec:** `docs/superpowers/specs/2026-12-26-remote-control-design.md`

## Global Constraints
- Off by default, and off again after every restart.
- Listens on `127.0.0.1:8787` only. Never `tailscale funnel`.
- Password: 24 random characters from `/dev/urandom`, stored mode 0600 in `$BLOOD_WORKSPACE_STATE` (else `$XDG_STATE_HOME/blood-workspace`) as `remote-password`.
- Session cookie: `HttpOnly; Secure; SameSite=Strict`, kept in memory, dropped when Remote is switched off.
- 5 wrong passwords lock logins for 60 seconds.
- Remote may send only these `op`s: `ready select prompt stop approvalDecision setModel provider newChat renameChat sessionList sessionOpen planMode unqueue compact fork switchFork listModels files mentionFiles commands quickSuggestions gitStatus dictSearch focus`. Everything else is dropped, including terminal, file pickers, preview, voice, clipboard, `uiPrefs`, `accessMode` and `quit`.
- No second UI: the phone uses `view/index.html`.

## Review Focus
- Phone sleeps mid-reply and reconnects: the whole reply is visible, with no duplicated or missing text.
- A large photo from the iPhone (over 4 MB): the phone says it is too large; nothing crashes or silently disappears.
- Port 8787 is taken: the Remote dialog says so and stays off.
- PC and phone act at once (switching chats): both end on the same chat; a prompt never lands in another chat than the sender saw.
- Remote switched off while a phone is connected: the phone is disconnected at once and cannot reconnect.

---

### Task 1: The web server

**Files:** Create `web.c`, `web.h`, `tests/web_harness.c`, `tests/test_web.py`.

**Interfaces — Produces (`web.h`):**
```c
typedef void (*WebSink)(const char *json, size_t length);
bool web_start(const char *view_dir, const char *state_dir, guint port, WebSink sink, GError **error);
void web_stop(void);
void web_broadcast(const char *json, size_t length);
const char *web_password(void);   /* NULL while off */
```
Routes: `GET /login` (form), `POST /login` (field `password`), `GET /` and static files from `view_dir` (cookie required, else 303 to `/login`), `WS /bridge` (cookie and an `Origin` whose host equals the `Host` header). Messages up to 4 MiB. `terminalData` messages are not broadcast.

- [ ] **Step 1:** Write `tests/web_harness.c` (args: view dir, state dir, port; its sink broadcasts each accepted message back) and `tests/test_web.py`, which compiles the harness with `pkg-config --cflags --libs libsoup-3.0 json-glib-1.0` and has these tests:
  - `test_no_cookie_redirects_to_login`: `GET /` → 303, `Location: /login`
  - `test_wrong_password_then_lockout`: 5 × 401, then 429 even with the right password
  - `test_login_serves_view`: 303 with the cookie flags above; `GET /workspace.js` → 200
  - `test_path_escape`: `/../web.c` and `/%2e%2e/web.c` → 404; a symlink in the view dir pointing outside → 404
  - `test_bridge_needs_cookie_and_origin`: no cookie → 401; `Origin: https://evil.example` → 403
  - `test_allowlist`: send `{"op":"terminalInput"}`, `{"op":"quit"}`, `not json`, `{"op":"ready"}`; only `ready` comes back
  - `test_password_file_mode`: `0o600`, 24 characters, the same after a restart
- [ ] **Step 2:** `python3 -I tests/test_web.py` → fails (no `web.c`).
- [ ] **Step 3:** Implement `web.c`. It must not include GTK. Compare passwords and tokens in constant time.
- [ ] **Step 4:** `python3 -I tests/test_web.py` → all pass.
- [ ] **Step 5:** Commit `web.c web.h tests/web_harness.c tests/test_web.py`.

### Task 2: Connect it to the app and the view

**Files:** Modify `host.c`, `package.blood` (add `web.c` to `c_sources`, `soup-3.0` to `libs`), `gtk-cc` and `build.sh` (add `libsoup-3.0`), `view/index.html`, `view/workspace.js`, `view/style.css`. Create `view/remote.js`.

**Interfaces — Consumes:** `web.h`. **Produces:** PC-view message `{op:"remote", on:boolean}` handled in `browser_message` (never forwarded to Blood), answered with `window.receive({kind:"remote", data: JSON.stringify({on, password, port, error})})`.

- [ ] **Step 1:** In `bw_display`, also call `web_broadcast`; accepted remote messages go into the existing `events` queue; `bw_shutdown` calls `web_stop`.
- [ ] **Step 2:** `view/remote.js`, loaded before `workspace.js`: only when `window.webkit?.messageHandlers?.blood` is missing, define it over `new WebSocket("wss://" + location.host + "/bridge")`, queue messages until open, reconnect after 2 s and then send `{op:"ready"}`, show "Reconnecting…", add `body.remote`, and refuse messages over 4 MiB with a visible notice. Add `connect-src 'self'` to the CSP.
- [ ] **Step 3:** Add **Remote** to the `⋯` menu: a dialog with the switch, the password, and the command `tailscale serve --bg 8787`. In `body.remote`, hide the controls for the dropped `op`s.
- [ ] **Step 4:** `./build.sh && python3 -I tests/test_web.py && BLOOD_CC="$PWD/gtk-cc" blood test workspace_tests.blood` → build ok, all pass.
- [ ] **Step 5:** With a throwaway `BLOOD_WORKSPACE_STATE`, switch Remote on, log in from a local browser, send a prompt to the local model; it appears in both windows. Walk through the five Review Focus cases and fix what fails.
- [ ] **Step 6:** Commit.

### Task 3: Phone layout and setup

**Files:** Modify `view/style.css`, `view/index.html`, `README.md`, `web.c`. Create `view/manifest.webmanifest`, `view/icon-180.png`.

- [ ] **Step 1:** Screenshot the remote view at 390×844. Under `body.remote` at `max-width: 520px`: chat fills the screen, project list behind `☰`, no sideways scrolling, tap targets at least 44 px, input text at least 16 px, safe-area padding.
- [ ] **Step 2:** Add the manifest, `apple-mobile-web-app-capable` and a 180 px icon made from `blood-workspace.svg`; `web.c` serves `.webmanifest` as `application/manifest+json`. Test `test_manifest_type` in `tests/test_web.py`.
- [ ] **Step 3:** README section with the setup: `sudo pacman -S tailscale`, `sudo systemctl enable --now tailscaled`, `sudo tailscale up`, `tailscale serve --bg 8787`, Tailscale app on Mac and iPhone, then "Add to Home Screen".
- [ ] **Step 4:** Tests and screenshot again; commit.
