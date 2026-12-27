"use strict";
/* Changes, terminal, command list and settings: everything that stays closed until asked for. */

/* Changes */
let diffKey = "", wasBusy = false;
const diffOpen = () => !$("diff").hidden;
function filesOf(diff) {
  const out = [];
  const lines = diff.split("\n");
  let file = null, header = false;
  const start = () => { file = { path: "", rows: [], add: 0, del: 0 }; out.push(file); };
  const clean = text => text.replace(/^[ab]\//, "").replace(/ \((?:before|after)\)$/, "").replace(/\t.*$/, "");
  lines.forEach((row, i) => {
    if (row.startsWith("diff --git ")) { start(); header = true; file.path = clean(row.slice(row.lastIndexOf(" b/") + 1)); return; }
    if (row.startsWith("--- ") && lines[i + 1]?.startsWith("+++ ") && !(file && !header && inHunk(lines, i))) {
      if (!header) start();
      header = true;
      const after = clean(lines[i + 1].slice(4));
      file.path = after === "/dev/null" ? clean(row.slice(4)) : after;
      return;
    }
    if (!file) return;
    if (row.startsWith("@@")) { header = false; file.rows.push(["hunk", row]); return; }
    if (header) { if (row.startsWith("Binary files")) file.rows.push(["hunk", "Binary file"]); return; }
    if (row.startsWith("+")) { file.add++; file.rows.push(["add", row]); }
    else if (row.startsWith("-")) { file.del++; file.rows.push(["del", row]); }
    else if (row || i < lines.length - 1) file.rows.push(["", row]);
  });
  return out;
}
/* A deleted "-- x" line followed by an added "++ y" line looks like a file header; a real one is followed by a hunk. */
const inHunk = (lines, i) => !lines[i + 2]?.startsWith("@@");
function drawDiff(item, switched) {
  const count = (item.files || []).length;
  $("diff-toggle").textContent = count ? `Changes ${count}` : "Changes";
  const finished = wasBusy && !busy(item) && !switched;
  wasBusy = busy(item);
  if (!diffOpen()) return;
  if (switched || finished) act("gitDiff", { scope: $("scope").value });
  const key = idOf(item) + "\0" + (item.diff || "");
  if (key === diffKey) return;
  const same = diffKey.startsWith(idOf(item) + "\0");
  const closed = new Set(same ? [...$("diff-files").querySelectorAll("details:not([open])")].map(node => node.dataset.path) : []);
  diffKey = key;
  const list = filesOf(item.diff || "");
  const total = list.reduce((sum, f) => [sum[0] + f.add, sum[1] + f.del], [0, 0]);
  $("diff-sum").textContent = list.length ? `${list.length} ${list.length === 1 ? "file" : "files"}, +${total[0]} −${total[1]}` : "";
  const top = same ? $("diff-files").scrollTop : 0;
  $("diff-files").replaceChildren(...(list.length ? list.map((file, i) => {
    const rows = file.rows.slice(0, 1500).map(([kind, text]) => el("span", { className: kind, textContent: text || " " }));
    if (file.rows.length > 1500) rows.push(el("span", { className: "hunk", textContent: `${file.rows.length - 1500} more lines` }));
    const node = el("details", { className: "file", open: !closed.has(file.path) && (i < 12) },
      el("summary", {}, el("span", { className: "path", textContent: file.path, title: file.path }),
        el("span", { className: "plus", textContent: `+${file.add}` }), el("span", { className: "minus", textContent: `−${file.del}` })),
      el("pre", { tabIndex: 0 }, el("code", {}, ...rows)));
    node.dataset.path = file.path;
    return node;
  }) : [el("p", { textContent: "No changes here." })]));
  $("diff-files").scrollTop = top;
}
function showDiff(open = !diffOpen()) {
  if (open === diffOpen()) return;
  $("diff").hidden = $("diff-split").hidden = !open;
  $("diff-toggle").setAttribute("aria-expanded", String(open));
  if (!open) { if (chat()) $("input").focus(); return; }
  diffKey = "";
  drawDiff(chat(), false);
  act("gitDiff", { scope: $("scope").value });
}
$("diff-toggle").onclick = () => showDiff();
$("diff-close").onclick = () => showDiff(false);
$("scope").onchange = event => { $("commit").hidden = event.target.value !== "uncommitted"; act("gitDiff", { scope: event.target.value }); };
$("commit").onsubmit = event => {
  event.preventDefault();
  const message = $("commit-text").value.trim();
  if (!message) { $("commit-text").focus(); return; }
  if (busy(chat()) && !confirm("The agent is still working. Commit what is there now?")) return;
  act("gitCommit", { message });
  $("commit-text").value = "";
};
function setSplit(percent) {
  const value = Math.round(Math.min(75, Math.max(25, percent)));
  document.documentElement.style.setProperty("--diff", value + "%");
  $("diff-split").setAttribute("aria-valuenow", value);
}
$("diff-split").onpointerdown = event => {
  const box = $("body").getBoundingClientRect();
  event.target.setPointerCapture(event.pointerId);
  event.target.onpointermove = move => setSplit((box.right - move.clientX) / box.width * 100);
  event.target.onpointerup = () => { event.target.onpointermove = null; };
};
$("diff-split").onkeydown = event => {
  const step = { ArrowLeft: 3, ArrowRight: -3 }[event.key];
  if (step) { event.preventDefault(); setSplit(Number(event.target.getAttribute("aria-valuenow")) + step); }
};

/* Terminal: one shell per chat */
const shells = new Map();
const termOpen = () => !$("term").hidden;
function shell(key) {
  if (shells.has(key)) return shells.get(key);
  const node = el("div");
  $("term").append(node);
  const term = new Terminal({ fontFamily: getComputedStyle(document.documentElement).getPropertyValue("--mono"),
    fontSize: Math.round(13 * (model.prefs.font_scale || 100) / 100), scrollback: 4000,
    theme: { background: "#0a0a0a", foreground: "#f2f0eb", cursor: "#dc1f3a", selectionBackground: "#662132" } });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.open(node);
  // Only the shortcut that closes the terminal is taken from the shell.
  term.attachCustomKeyEventHandler(event => !(event.ctrlKey && event.code === "Backquote"));
  term.onData(data => send("terminalInput", { key, tab: "1", data }));
  term.onResize(({ rows, cols }) => send("terminalResize", { key, tab: "1", rows, cols }));
  const item = { term, fit, node };
  new ResizeObserver(() => { if (node.offsetHeight && node.offsetWidth) fit.fit(); }).observe(node);
  shells.set(key, item);
  return item;
}
function syncTerminal() {
  for (const [key, item] of shells) item.node.hidden = key !== model.selected;
  if (termOpen() && !shells.has(model.selected)) act("terminalOpen", { tab: "1" });
}
function showTerminal(open = !termOpen()) {
  if (open === termOpen() || (open && !chat())) return;
  $("term").hidden = !open;
  if (!open) { if (chat()) $("input").focus(); return; }
  syncTerminal();
  const item = shells.get(model.selected);
  if (item) requestAnimationFrame(() => { item.fit.fit(); item.term.focus(); });
}

/* Command list */
let results = [], at = 0, sessions = null;
function actions() {
  const item = chat(), out = [];
  const add = (label, run, hint = "") => out.push({ label, run, hint });
  if (item) {
    const home = model.projects.find(p => idOf(p) === (item.parent || idOf(item)));
    add("New chat", () => newChat(), "Ctrl N");
    add("Show changes", () => showDiff(), "Ctrl D");
    add("Terminal", () => showTerminal(), "Ctrl `");
    add("Change agent, model or access", () => togglePicker(true), "Ctrl M");
    add("Attach files", () => $("files").click());
    add("Rename chat", () => { const title = prompt("Chat name", nameOf(item)); if (title?.trim()) send("renameChat", { key: idOf(item), data: title }); });
    add("Continue an earlier session", () => { sessions = []; act("sessionList"); openPalette("Loading sessions"); });
    if (!busy(item)) {
      add("Start over with an empty context", () => act("newSession"));
      if (can(item, "compact")) add("Compact context", () => act("compact"));
    } else add("Stop the agent", () => act("stop"));
    add("Copy conversation as Markdown", () => act("exportMarkdown"));
    add("Push branch", () => { if (confirm("Push this branch to origin?")) act("gitPush"); });
    add("Refresh model list", () => send("listModels", { data: item.provider }));
    if (item.parent) add("Close chat", () => closeChat(item));
    add("Close project", () => closeChat(home, true), folder(home.root));
  }
  add("Open folder", () => send("chooseProject"), "Ctrl O");
  add("Hide or show sidebar", () => document.body.classList.toggle("no-side"), "Ctrl B");
  add("Settings", openSettings, "Ctrl ,");
  add("Quit", () => send("quit"));
  return out;
}
function search() {
  const words = $("palette-input").value.toLowerCase().split(/\s+/).filter(Boolean);
  const all = sessions
    ? sessions.map(s => ({ label: s.title || s.id, hint: `${agentName(s.agent)}, ${s.when}`, run: () => act("sessionOpen", { agent: s.agent, id: s.id }) }))
    : [...actions(), ...model.projects.filter(p => idOf(p) !== model.selected).map(p => ({ label: nameOf(p), hint: folder(p.root), run: () => select(idOf(p)) }))];
  results = all.filter(row => words.every(word => (row.label + " " + row.hint).toLowerCase().includes(word))).slice(0, 60);
  at = 0;
  drawResults();
}
function drawResults() {
  drawOptions($("palette-list"), results, at, "p", choose);
  if (results.length) $("palette-input").setAttribute("aria-activedescendant", `p-${at}`);
  else {
    $("palette-input").removeAttribute("aria-activedescendant");
    $("palette-list").replaceChildren(el("p", { textContent: "Nothing matches." }));
  }
}
function choose(i) {
  const row = results[i];
  if (!row) return;
  $("palette").close();
  row.run();
}
function openPalette(waiting = "") {
  if ($("settings").open) $("settings").close();
  if (!waiting) sessions = null;
  $("palette-input").value = "";
  if (!$("palette").open) $("palette").showModal();
  if (waiting) { results = []; $("palette-list").replaceChildren(el("p", { textContent: waiting })); } else search();
  $("palette-input").focus();
}
$("open-palette").onclick = () => openPalette();
$("palette-input").oninput = search;
$("palette-input").onkeydown = event => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (step && results.length) { event.preventDefault(); at = (at + step + results.length) % results.length; drawResults(); }
  if (event.key === "Enter") { event.preventDefault(); choose(at); }
};
for (const id of ["palette", "settings"]) $(id).onmousedown = event => { if (event.target === $(id) && outside($(id), event)) $(id).close(); };
function outside(node, event) {
  const box = node.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}

/* Settings */
const settings = ["font_scale", "show_thinking", "notify", "high_contrast", "reduce_motion"];
function drawSettings() {
  for (const name of settings) {
    const node = $("s-" + name), value = model.prefs[name];
    if (node.type === "checkbox") node.checked = Boolean(value); else node.value = String(value);
  }
  $("bindings").replaceChildren(...(model.bindings || []).map(b => el("div", { className: "binding" },
    el("span", { textContent: `${b.label}, ${b.model || "default model"}`, title: b.base_url }),
    el("button", { type: "button", textContent: "Remove", ariaLabel: `Remove ${b.label}`, onclick: () => { if (confirm(`Remove ${b.label}?`)) send("deleteBinding", { key: b.id }); } }))));
}
function openSettings() { drawSettings(); if (!$("settings").open) $("settings").showModal(); }
for (const name of settings) $("s-" + name).onchange = event =>
  send("uiPrefs", { [name]: event.target.type === "checkbox" ? event.target.checked : Number(event.target.value) });
$("settings-close").onclick = () => $("settings").close();
$("binding").onsubmit = event => {
  event.preventDefault();
  const form = event.target, data = Object.fromEntries(new FormData(form));
  send("saveBinding", { ...data, agentic: form.agentic.checked });
  form.reset();
  $("binding-add").open = false;
};

/* Shortcuts */
document.addEventListener("keydown", event => {
  const mod = event.ctrlKey || event.metaKey;
  if (mod && event.code === "Backquote") { event.preventDefault(); showTerminal(); return; }
  if ($("term").contains(document.activeElement)) return;
  if (event.key === "Escape" && !$("picker").hidden) { togglePicker(false); $("input").focus(); return; }
  if (event.altKey && !mod && approval) {
    const buttons = [...$("approval").querySelectorAll("div button")];
    const button = { y: buttons[0], n: buttons.at(-1) }[event.key.toLowerCase()];
    if (button) { event.preventDefault(); button.click(); }
    return;
  }
  if (!mod || event.altKey || event.shiftKey) return;
  const run = { p: () => $("palette").open ? $("palette").close() : openPalette(), n: () => newChat(), o: () => send("chooseProject"),
    b: () => document.body.classList.toggle("no-side"), ",": openSettings,
    d: () => chat() && showDiff(), m: () => chat() && togglePicker() }[event.key.toLowerCase()];
  if (!run || (document.querySelector("dialog[open]") && event.key.toLowerCase() !== "p")) return;
  event.preventDefault();
  run();
});
const focus = () => send("focus", { data: document.hasFocus() ? "1" : "0" });
window.addEventListener("focus", focus);
window.addEventListener("blur", focus);

/* Messages from the engine. Kinds this view has no use for are ignored. */
let remoteText = "";
window.receive = message => {
  const here = message.key === model.selected, data = () => JSON.parse(message.data);
  switch (message.kind) {
    case "state": drawState(data()); if ($("settings").open) drawSettings(); break;
    case "prefs": model.prefs = data(); applyPrefs(); drawLog(); break;
    case "chunk": stream(message.key, "agent", message.data, message.tab); break;
    case "thinking": stream(message.key, "thinking", message.data); break;
    case "approval": if (!message.key || here) drawApproval(data()); break;
    case "notice": if (message.data) notice(message.data); break;
    case "models": { const next = data(); catalogs.set(next.provider, next); if (chat()?.provider === next.provider) drawPicker(chat()); break; }
    case "commands": if (here) commands = data(); break;
    case "mentionResults": if (here && wordAt()) { picked = 0; showSuggest(data().map(file => ({ label: file, file }))); } break;
    case "gitBadge": if (here) { const git = data(); $("branch").textContent = git.branch ? git.branch + (git.dirty ? `, ${git.dirty} uncommitted` : "") : ""; } break;
    case "sessions": sessions = data().sessions || []; if ($("palette").open) search(); break;
    case "remoteLog": if (here) remoteText += message.data; break;
    case "remoteDone": if (here) { notice(remoteText.trim().split("\n").at(-1) || "Done"); remoteText = ""; } break;
    case "terminalReady": if (here) { $("term").hidden = false; const item = shell(message.key); syncTerminal(); requestAnimationFrame(() => { item.fit.fit(); item.term.focus(); }); } break;
    case "terminal": shell(message.key).term.write(Uint8Array.from(atob(message.data), c => c.charCodeAt(0))); syncHidden(); break;
    case "terminalExit": { const item = shells.get(message.key); if (item) { item.term.dispose(); item.node.remove(); shells.delete(message.key); } if (here) showTerminal(false); break; }
  }
};
function syncHidden() { for (const [key, item] of shells) item.node.hidden = key !== model.selected; }

send("ready");
