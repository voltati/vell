<p align="center">
  <img src="assets/hero.svg" alt="BLOODLINE — Linux AI coding workbench built in Blood" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/blood-0.0.23-dc1f3a?style=flat-square&labelColor=131211" alt="Blood 0.0.23">
  <img src="https://img.shields.io/badge/gtk3-webkitgtk_4.1-f2f0eb?style=flat-square&labelColor=131211" alt="GTK3 + WebKitGTK 4.1">
  <img src="https://img.shields.io/badge/tests-41%2F41_passing-84e6ae?style=flat-square&labelColor=131211" alt="41/41 tests passing">
  <img src="https://img.shields.io/badge/lint-0_findings-dc1f3a?style=flat-square&labelColor=131211" alt="0 lint findings">
  <img src="https://img.shields.io/badge/platform-linux-a2a2a2?style=flat-square&labelColor=131211" alt="Linux">
  <img src="https://img.shields.io/badge/license-MIT-9e9a94?style=flat-square&labelColor=131211" alt="MIT License">
</p>

<p align="center">
  sharp desktop AI coding workbench for <strong>Codex</strong>, <strong>Claude Code</strong>, <strong>Antigravity</strong>, <strong>Gemini CLI</strong>, and <strong>OpenCode</strong>.<br/>
  compiled <strong>Blood</strong> core · thin C GTK3/WebKitGTK host · brutalist <code>0px</code> print aesthetic (<code>#0a0a0a</code>, <code>#dc1f3a</code>, <code>#f2f0eb</code>).<br/>
  part of the Blood ecosystem with <a href="https://github.com/xyzleonn/blood-notes">blood-notes</a> &amp; <a href="https://github.com/xyzleonn/blood-dotfiles">blood-dotfiles</a>.
</p>

<p align="center">
  <img src="assets/divider.svg" width="100%" alt="" />
</p>

## `▸` preview

<p align="center">
  <img src="assets/preview-workbench.svg" alt="Animated preview of the Bloodline desktop workbench with Blood Reservoir, Live Provider Usage bars, ECG token pulse, Refill Calculator, Voice-to-Text, and right-side terminal" width="100%">
</p>

<p align="center">
  <img src="assets/divider.svg" width="100%" alt="" />
</p>

## `▸` features

- **Multi-provider orchestration** — Live model discovery & mid-session switching for **Codex** (`app-server`), **Claude Code** (`stream-json`), **Antigravity** (`acp`), **Gemini CLI**, **OpenCode**, and custom **OpenAI/Anthropic/Gemini API Bindings**.
- **Parallel chats** — Several chats per project, grouped in categories, optionally each in its own git worktree, with a status mark for working, waiting, finished and failed.
- **Plan, steer, tasks** — Plan mode, messages to a working agent, its task list, context compaction, images as references and your own `/` commands.
- **Sessions, automations, remote** — Reopen and search earlier agent sessions, run scheduled prompts, push, create a pull request with CI status, and switch MCP servers on or off.
- **Environment Access Modes** — Per-project `Ask all` (*default*), `Ask sensitive` (Blood risk classifier pauses for `rm`, `sudo`, `git push --force`, `.env`, SSH keys, secrets, network commands), and `Full access` (crimson warning border).
- **Provider Usage & Refill Estimate** — The Stats tab fetches Codex and Antigravity account quotas through their CLIs, reads Claude Code’s cached quota and shows usage recorded in Bloodline for each provider. Codex and Claude also show token counts from sampled local logs. The refill estimate uses the selected chat’s recent turns and a budget you set.
- **Prompt Dictionary (`Ctrl+Shift+D` / `Words`)** — Pure Blood catalog across 9 categories (**UI**, **Motion**, **Code**, **Debug**, **Perf**, **UX**, **Tone**, **Writing**, **Media**) that turns vague words (*smooth*, *less cluttered*, *fast*) into sharper prompt vocabulary with descriptions and drop-in examples.
- **Voice-to-Text (`Ctrl+M` / `Mic`)** — Web Speech API fast path with native Linux fallback (`pw-record` / `arecord` / `parecord` → local `whisper-cli` / `whisper-cpp` / `whisper`).
- **Prebuilt Swarm Squads & Skills** — One-click **Feature**, **Polish & Speed**, and **Full Audit** squads plus 8 specialist role templates (**Coordinator**, **UI Designer**, **Quality Check**, **Code Reducer**, **Performance**, **Motion Engineer**, **Media Studio**, **Security & Diff**) automatically bound to installed `.agents/skills/` & `.claude/skills/` files.
- **Vim Motions & Blood Animation Builder** — Fixed-point easing curves, damped spring physics, Normal-mode navigation (`j/k`, `gg/G`, `h/l`, `i`, `:`, `t`, `b`), and live Motion previewer with code output.
- **Workbench essentials** — Right/bottom dockable multi-tab PTY terminal, searchable Code tab (`Ctrl+K`) with full-text search (`Ctrl+Shift+F`) and edit/save (`Ctrl+S`), Git diff/commit/worktrees, fork branching (`/fork`), `@file` mentions, Automations, Reference Images scoping, Media Studio Canvas visualizer, and first-run onboarding.

<p align="center">
  <img src="assets/divider.svg" width="100%" alt="" />
</p>

## `▸` swarm &amp; installed skills

<p align="center">
  <img src="assets/preview-swarm.svg" alt="Prebuilt Swarm squads and specialist roles automatically bound to installed Blood skills" width="100%">
</p>

<p align="center">
  <img src="assets/divider.svg" width="100%" alt="" />
</p>

## `▸` architecture

<p align="center">
  <img src="assets/architecture.svg" alt="Bloodline architecture: Provider CLIs connect over stdio RPC to Blood core modules, driving a thin GTK3 + WebKitGTK host" width="100%">
</p>

- **Blood core (`*.blood`, ~5.5k lines)** owns state, provider protocols, model discovery, risk classification, live usage scanning, Prompt Dictionary ranking, Swarm templates, Vim motion math, and procedural SVG asset generation (`assets.blood`).
- **C host (`host.c`, ~560 lines)** binds GTK 3, WebKitGTK 4.1, JSON-GLib, POSIX PTYs, and `bw_read_tail()` (0 warnings under `-Wall -Wextra -Wpedantic`).
- **View (`view/`)** renders directly in WebKitGTK with strict CSP (`0` `innerHTML` uses), `0` blur filters, and Nerd Font + bundled `OpenMono`/`OpenCond`/`Anton` typography.

<p align="center">
  <img src="assets/streaming.svg" alt="Before vs After optimization: full state JSON replaced with incremental Blood chunk deltas, cached live usage, and 128 KB tail reads" width="100%">
</p>

<p align="center">
  <img src="assets/languages.svg" alt="True source breakdown: Blood 49.6%, JavaScript 26.7%, CSS 8.9%, HTML 8.8%, C 3.6%, Python 1.3%, Shell 1.0%" width="100%">
</p>

<p align="center">
  <img src="assets/divider.svg" width="100%" alt="" />
</p>

## `▸` install &amp; run (linux)

Requires **Blood 0.0.23**, Clang, Git, GTK 3, WebKitGTK 4.1, and JSON-GLib.

```sh
git clone https://github.com/xyzleonn/bloodline.git
cd bloodline
./install.sh
```

`./install.sh` builds the release binary (`build/blood-workspace`), installs `~/.local/bin/bloodline`, and registers **`bloodline.desktop`** in your app launcher with the grain-drawn blood drop icon.

```sh
bloodline
# or open project folders immediately
bloodline /path/to/project-a /path/to/project-b
```

<p align="center">
  <img src="assets/divider.svg" width="100%" alt="" />
</p>

### the rebuilt interface

`./run.sh --new` starts the rebuilt interface from `view2/`: chats on the left, one conversation, and everything else closed until you ask for it. It uses the same engine but its own state in `~/.local/state/blood-workspace-2`, so it can run next to the current one. Bring an earlier conversation over with `Ctrl+P` → **Continue an earlier session**.

- Use the pin beside a project or chat to keep it at the top of its list. Right-click or use `Ctrl+P` to pin or unpin, too. **All chats** filters the sidebar by pinned items, active work or chats that need your input. A pinned project includes all its chats in the pinned view.
- **Pinned** is a collapsible section above Projects. Right-click a project to create a folder, then right-click a chat to move it or add a color label. Unpin a chat to return it to its folder.
- **Split** opens a second live conversation with its own text composer. Choose another chat from the dropdown or right-click a chat and choose **Open in split**. **Swap** exchanges panes.
- **Approvals** gathers requests across projects. Each chat shows its next pending decision and queue count. **Settings → General** controls notifications and sound. Vein shows alerts in the app while focused and uses `notify-send` in the background. Sound uses the freedesktop message tone and `paplay` or `pw-play`.
- **Checkpoints** lists the ten most recent successful pre-turn Git snapshots for the chat. Tracked edits are saved under `refs/vein/checkpoints/<commit>` without changing the branch, working files or stash list. Local refs remain after entries leave the list. Untracked files are excluded. Copy an ID to inspect with `git show`. The existing Undo command still previews file-level changes.
- **Chat chapters** beside the title lets you jump to or name a message. The default groups every five prompts. Change the interval or choose manual chapters in **Settings → Chat**. Chapter names are saved with their messages in the rolling 260-message history.
- **Auto-compact context** requests compaction after a successful turn at 85% usage for running Codex, Claude and Antigravity sessions. Change the threshold or disable it under **Chat**. Local agents retain their own limit handling. **Queue follow-ups** sends new prompts after the current turn finishes.
- **Settings** has search, terminal scrollback and a reading width control. **Appearance** previews Midnight, Forest, Plum and Paper alongside System, Dark and Light.
- **Search** (`Ctrl+P`) in the sidebar suggests chats, commands and skills as you type.
- The **side panel** (`Ctrl+Shift+B`) has Changes, Terminal, Browser, Context, Notes and Tasks.
- Under the message box you pick the checkout or a new worktree, the branch, and what the agent may do.
- `Ctrl+B` or the button at the top left folds the sidebar away.
- A request you make a third time is offered as a skill. A yes puts the request for writing it into the box; you send it.
- New sessions are told to check their skills before a task and to ask you before using one (Settings → Chat).
- **Fun** (Settings → Appearance) swaps in sillier working words and splashes a few drops when a turn is done.
- **Browser** keeps My tab and Agent separate, with shared website logins. Bookmarks persist across restarts. Choose **Point at it**, then click a page element to add its selector, label and size to your draft. Escape cancels.
- Agent browsing opens the panel and highlights click and typing targets. Agents can request viewport screenshots and recent console output, including page errors. **Stop** closes the agent tab and blocks further browser calls until **Resume**. Disable browser access for new sessions in **Settings → Chat**.
- **Tasks** starts up to six chats from a Notes list or open GitHub issues fetched with `gh`. Review the prompts before starting. Multiple tasks default to separate Git worktrees at the repository root. Each starts from HEAD and stays on disk for review. Choose the shared checkout to include uncommitted changes. Select a task to follow its progress or respond to an approval request.
- Right-click a message to **branch** into a new chat through that message. Choose a worktree for separate files. The **Timeline** shows messages, commands, approvals, changes and available token counts. Use its conversation tree to switch among open branches created with this version.
- Open **Context → Preview context** to inspect the instructions, imported text and draft for a new turn. Provider history and images are excluded.
- Under **Review & QA**, enter a trusted shell command to run in the current checkout. Optionally run it after successful turns when the chat becomes idle. Changing the command disables automation. Commands and automation are scoped to one chat for the current session.
- The **Merge center** in that panel previews committed changes from open worktrees. Both checkouts must be clean and idle. Confirm a fast-forward to the project’s local checkout, or resolve divergent branches manually. Worktrees stay on disk.
- **Project memory** in Context adds shared instructions to new requests across the project’s chats. The book button in the composer opens built-in and saved prompt templates.
- In **Browser**, take a **Baseline**, then **Compare** at the same viewport size. Vein keeps one baseline in memory and highlights changed pixels.
- Automatic routing can favor lower-cost models within a provider for simple tasks or low remaining quota. Explicit model choices take priority.
- After an interrupted turn, review the recovered prompt before resending. Resume queued requests separately.
- **Pull requests** lists the open ones through `gh` and can open one from the current branch.

Vein follows the system theme unless you pick one under **Settings** → Appearance (`Ctrl+,`), along with accent color, text size and density.

- **Mode** next to the agent has **Plan** and **Fast**. Fast is only offered for models that support it, and it uses up more of your limit.
- **Issues** reads the open GitHub issues through `gh`. **Work on this** puts one into the message box; **New issue** creates one.
- **Notes** is a scratchpad per project, saved as Markdown under the state folder. **Ask AI** starts one read-only run of Claude Code or Codex.
- **Skills** (or `/`) lists what the agent reports itself, including plugins.
- **Dictionary** (in Settings or the search) explains your slang to the agent. When you use a word it cannot place, it asks, and then offers to save your explanation. Nothing is saved until you say yes.
- The bar at the bottom of the message box shows how full the context is. Click it for the numbers.
- The current effort sits beside the agent. Click it for the slider.
- The microphone dictates into the message box with `pw-record` and `whisper-cli`, all on your computer. `Escape` cancels. It needs a model in `~/.local/share/whisper`; a `.en` model understands English only.
- After a turn that changed files, **Undo** puts them back and **Second opinion** lets the other agent read the changes in plan mode. Undo works until the app is closed.
- **Tasks** in the notes turns ticked list lines into chats, at most six at a time.
- A warning appears above the message box when a Claude Code or Codex limit has 15% or less left.
- **While you were away** (`Ctrl+R`) lists what every chat did in the last two days.
- **Settings** has tabs for `context.md`, `design.md` and `soul.md`. `context.md` and `design.md` live in `~/.config/bloodline/`; a project can add its own design from `~/.config/bloodline/designs/` under **Edit project**. New sessions read them.
- Only a short list of skills is offered (the Blood ones and a few everyday ones). The rest sit under **Hidden** in Skills, one click from coming back. Nothing is uninstalled.

Its look and parts of its code come from [T3 Code](https://github.com/pingdotgg/t3code) (MIT, [license](view2/vendor/t3code-LICENSE)); it is not affiliated with or endorsed by T3 Tools.

**Usage** (`Ctrl+U`) shows what is left of your limits and the tokens per day and model. The tokens are read from the logs Claude Code and Codex keep on your computer; other agents are not counted. A running chat says how long it has been working.

One rule keeps it clean: a new feature goes into an existing place (the sidebar foot, the side panel, the row under the box or Settings) or into the search.

## `▸` local model chats

Enable **Blood native tool loop** in the OpenAI binding for your local model. Chats use the project's `AGENTS.md` and `README.md`, the selected agent profile and skills, and the Blood primer for Blood projects. Loopback bindings also receive the user instructions in `~/.codex/AGENTS.md` and local background in `~/.config/bloodline/context.md` when present. The model can load installed skills and [curated Blood references](tools/blood-resources.md) on demand.

When the model needs another folder, Bloodline shows its path and reason for your approval. The grant belongs to the current chat session and covers file listing, reading, and search. Open the other folder as a project to edit or run commands there.

## `▸` remote control

Use this PC's Bloodline from a Mac or iPhone. The models, projects and logins stay on the PC, which has to be on with Bloodline running.

Once, on the PC (Arch; `tailscale serve` also asks you to enable HTTPS for your tailnet the first time):

```bash
sudo pacman -S tailscale
sudo systemctl enable --now tailscaled
sudo tailscale up
tailscale serve --bg 8787
```

Install Tailscale on the Mac or iPhone and sign in to the same account. In Bloodline choose **Settings** → **Remote control**, switch it on, open the address `tailscale serve` printed and enter the password shown. On an iPhone, *Share* → *Add to Home Screen*.

- Remote is off after every restart of Bloodline.
- It listens on `127.0.0.1` only. Never use `tailscale funnel`: anyone who gets in can run commands on this PC.
- To get a new password, switch Remote off, delete `remote-password` in `~/.local/state/blood-workspace/` and switch it on again. To choose your own (at least 8 characters), write it into that file instead.
- The terminal, file pickers, preview, voice and settings stay on the PC. The phone and the PC share the open chat.

## `▸` shortcuts

| Shortcut | Action |
| --- | --- |
| `Enter` | Send prompt |
| `Shift+Enter` | Insert a new line in the prompt |
| `Tab` | Complete the highlighted command or file mention |
| `Ctrl+P` | Command Palette & prompt templates |
| `Ctrl+Shift+D` | Prompt Dictionary (find better words) |
| `Ctrl+M` | Toggle voice-to-text dictation |
| `Ctrl+`` ` `` / `Ctrl+Shift+`` ` `` | Toggle Terminal / New terminal tab |
| `Ctrl+K` / `Ctrl+Shift+F` | Filter files / Full-text project search |
| `Ctrl+B` / `Ctrl+,` / `Ctrl+/` | Sidebar / View & Accessibility / Shortcuts |
| `Alt+Y` / `Alt+N` | Allow / Deny pending permission prompt |

<p align="center">
  <img src="assets/divider.svg" width="100%" alt="" />
</p>

## `▸` verification

```sh
node --check view/workspace.js
blood check
blood lint
BLOOD_CC="$PWD/gtk-cc" blood test
./build.sh
./tests/smoke.sh
```

All animated SVGs in `assets/` are generated directly from compiled Blood ([`assets.blood`](assets.blood)). See [`assets/bloodyframes/`](assets/bloodyframes/) for the optional 60 fps `bloodyframes` (`bf`) promo scene.

<p align="center">
  <sub>MIT License · <a href="DESIGN.md">DESIGN.md</a> · Bundles xterm.js 5.5.0 &amp; Fit Addon 0.10.0 (MIT).</sub>
</p>
