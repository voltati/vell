"use strict";
/* Chats, conversation and composer. Rule of this view: nothing new gets a permanent
   button. It goes into the command list (panels.js) first. */

const $ = id => document.getElementById(id);
const send = (op, fields = {}) => window.webkit.messageHandlers.blood.postMessage({ op, ...fields });
const agents = { codex: "Codex", claude: "Claude Code", opencode: "OpenCode", antigravity: "Antigravity", gemini: "Gemini CLI" };
const efforts = { codex: ["low", "medium", "high", "xhigh"], claude: ["low", "medium", "high", "max"], antigravity: ["low", "medium", "high", "xhigh", "max"] };

let model = { projects: [], selected: "", prefs: {}, bindings: [] };
let shown = "";            // the chat on screen
let commands = [];         // the project's own / commands and skills
let approval = null;
const catalogs = new Map();
const drafts = new Map();
const files = new Map();   // chat -> attachments for the next message

const idOf = item => item.id || item.root;
const chat = () => model.projects.find(item => idOf(item) === model.selected);
const act = (op, fields = {}) => send(op, { chat: model.selected, ...fields });
const folder = path => path.split("/").filter(Boolean).at(-1) || path;
const nameOf = item => item.title || (item.messages?.length ? folder(item.root) : "New chat");
const agentName = id => agents[id] || model.bindings?.find(b => "api:" + b.id === id)?.label || id;
const busy = item => Boolean(item?.running);
const can = (item, what) => item?.capabilities?.[what] !== false;

let noticeTimer = 0;
function notice(text) {
  $("notice").textContent = text;
  $("notice").hidden = !text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $("notice").hidden = true; }, 5000);
}

/* Sidebar */
let sideKey = "";
function mark(item) {
  if (item.waiting) return ["needs you", true];
  if (item.running) return ["working", false];
  if (item.attention === "failed") return ["failed", true];
  if (item.attention === "done") return ["done", false];
  return ["", false];
}
function drawSide() {
  const key = JSON.stringify([model.selected, model.projects.map(p => [idOf(p), p.parent, p.root, nameOf(p), mark(p)])]);
  if (key === sideKey) return;
  sideKey = key;
  const focused = document.activeElement?.closest?.("#chats") && document.activeElement.dataset.key;
  const rows = [];
  for (const owner of model.projects.filter(item => !item.parent)) {
    const id = idOf(owner);
    rows.push(el("div", { className: "project", title: owner.root },
      el("h2", { textContent: folder(owner.root) }),
      el("button", { type: "button", textContent: "+", ariaLabel: `New chat in ${folder(owner.root)}`, onclick: () => newChat(id) })));
    for (const item of [owner, ...model.projects.filter(other => other.parent === id)]) {
      const own = idOf(item), [text, hot] = mark(item), on = own === model.selected;
      const pick = el("button", { type: "button", className: "pick", title: nameOf(item), onclick: () => select(own) },
        el("span", { className: "name", textContent: nameOf(item) }),
        el("span", { className: hot ? "mark hot" : "mark", textContent: text }));
      pick.dataset.key = own;
      if (on) pick.setAttribute("aria-current", "true");
      const row = el("div", { className: on ? "chat on" : "chat" }, pick);
      // The first chat is the project itself; "Close project" in the command list removes it.
      if (item.parent) row.append(el("button", { type: "button", className: "close", textContent: "×", ariaLabel: `Close ${nameOf(item)}`, onclick: () => closeChat(item) }));
      rows.push(row);
    }
  }
  $("chats").replaceChildren(...rows);
  if (focused) [...$("chats").querySelectorAll(".pick")].find(node => node.dataset.key === focused)?.focus();
}
function select(key) { if (key !== model.selected) { saveDraft(); send("select", { key }); } $("input").focus(); }
function newChat(owner) {
  const item = chat();
  if (!item) { send("chooseProject"); return; }
  const home = owner || item.parent || idOf(item);
  const unused = model.projects.find(p => (p.parent || idOf(p)) === home && !p.messages?.length && !busy(p));
  if (unused) select(idOf(unused));
  else { saveDraft(); send("newChat", { key: home }); }
}
function closeChat(item, whole = false) {
  const id = idOf(item);
  const running = model.projects.some(p => (idOf(p) === id || (whole && p.parent === id)) && busy(p));
  if ((whole || running || item.messages?.length) &&
    !confirm(whole ? `Close ${folder(item.root)} and all its chats? Your files stay.` : `Close "${nameOf(item)}"?${running ? " Its agent is still working." : ""}`)) return;
  send("closeProject", { key: id });
}

/* Conversation: tool calls and thinking between two answers fold into one line. */
let groups = [];
const kindOf = role => role === "tool" || role === "thinking" ? "work" : ["you", "agent", "error"].includes(role) ? role : "status";
function groupsOf(item) {
  const out = [];
  for (const message of item.messages || []) {
    if (message.role === "thinking" && model.prefs.show_thinking === false) continue;
    const kind = kindOf(message.role), last = out.at(-1);
    if (kind === "work" && last?.kind === "work") last.items.push(message);
    else out.push({ kind, text: message.text, items: kind === "work" ? [message] : null });
  }
  return out;
}
const line = text => text.trim().split("\n", 1)[0].slice(0, 160);
function workBody(group) { return group.items.map(m => (m.role === "thinking" ? "Thinking\n" : "") + m.text.trim()).join("\n\n"); }
function drawGroup(group, old, live) {
  if (old?.kind === group.kind) group.node = old.node;
  else group.node = group.kind === "work"
    ? el("details", { className: "work" }, el("summary"), el("pre", { tabIndex: 0 }))
    : el("div", { className: group.kind });
  const { node, kind } = group;
  if (kind === "work") {
    const tools = group.items.filter(m => m.role === "tool").length, last = group.items.at(-1);
    const label = live ? (last.role === "thinking" ? "Thinking" : line(last.text)) : tools ? `${tools} ${tools === 1 ? "step" : "steps"}` : "Thinking";
    if (node.firstChild.textContent !== label) node.firstChild.textContent = label;
    node.classList.toggle("live", live);
    const fill = () => { if (node.open) { const text = workBody(group); if (node.lastChild.textContent !== text) node.lastChild.textContent = text; } };
    node.ontoggle = fill;
    fill();
  } else if (old?.node !== node || old.text !== group.text) {
    if (kind === "agent") markdown(node, group.text); else node.textContent = group.text;
  }
}
let stuck = true;          // following the newest message
const nearEnd = () => $("log").scrollHeight - $("log").scrollTop - $("log").clientHeight < 80;
function drawLog() {
  const item = chat();
  if (!item) return;
  const log = $("log"), switched = shown !== idOf(item), follow = switched || stuck;
  if (switched) { groups = []; log.replaceChildren(); shown = idOf(item); }
  const next = groupsOf(item), working = busy(item) && !item.waiting;
  // The engine drops the oldest messages of a long chat; keep the rows that stayed.
  const same = (a, b) => a && b && a.kind === b.kind && (a.kind === "work" ? a.items[0].text === b.items[0].text : a.text === b.text);
  if (groups.length > 1 && next.length > 1 && !same(groups[0], next[0])) {
    const cut = groups.findIndex((group, i) => same(group, next[0]) && same(groups[i + 1], next[1]));
    if (cut > 0) groups.splice(0, cut).forEach(group => group.node.remove());
  }
  next.forEach((group, i) => {
    const old = groups[i];
    drawGroup(group, old, working && i === next.length - 1);
    if (old && old.node !== group.node) old.node.replaceWith(group.node);
    else if (!old) log.insertBefore(group.node, $("busy"));
  });
  groups.slice(next.length).forEach(group => group.node.remove());
  groups = next;
  const quiet = working && !["work", "agent"].includes(next.at(-1)?.kind);
  if (quiet && !$("busy")) log.append(el("div", { id: "busy", textContent: "Working" }));
  if (!quiet) $("busy")?.remove();
  if (follow) { stuck = true; log.scrollTop = log.scrollHeight; }
  $("latest").hidden = stuck;
}
let frame = 0;
function stream(key, role, text, used) {
  const item = model.projects.find(p => idOf(p) === key);
  if (!item || !text) return;
  item.messages ||= [];
  const last = item.messages.at(-1);
  if (last?.role === role && last.agent === item.provider) last.text += text;
  else item.messages.push({ role, text, agent: item.provider, model: used || "" });
  if (key === model.selected && !frame) frame = requestAnimationFrame(() => { frame = 0; drawLog(); });
}

/* Everything around the message box */
function options(node, rows, value) {
  const key = JSON.stringify(rows);
  if (node.dataset.rows !== key) { node.dataset.rows = key; node.replaceChildren(...rows.map(([id, text]) => new Option(text, id))); }
  node.value = value;
}
function drawPicker(item) {
  const catalog = catalogs.get(item.provider)?.options || [];
  options($("agent"), [...Object.entries(agents), ...(model.bindings || []).map(b => ["api:" + b.id, b.label])], item.provider);
  const rows = [["", item.active_model && !item.model ? `Default (${item.active_model})` : "Default"], ...catalog.map(o => [o.id, o.label])];
  if (item.model && !catalog.some(o => o.id === item.model)) rows.push([item.model, item.model]);
  rows.push(["*", "Other…"]);
  if ($("custom-row").hidden) options($("model"), rows, item.model || "");
  const found = catalog.find(o => o.id === (item.model || item.active_model)) || (!item.model && catalog.find(o => o.is_default));
  const levels = found?.efforts?.length ? found.efforts : efforts[item.provider] || [];
  options($("effort"), [["", "Default"], ...levels.map(level => [level, level])], item.effort || "");
  $("effort-row").hidden = !can(item, "effort") || !levels.length;
  $("plan-row").hidden = !can(item, "plan");
  $("plan").checked = Boolean(item.plan_mode);
  $("access").value = item.access_mode;
  for (const id of ["agent", "model", "effort"]) $(id).disabled = busy(item);
  const label = catalog.find(o => o.id === item.model)?.label || item.model || item.active_model;
  const parts = [agentName(item.provider), label, item.effort, item.plan_mode && "Plan first"].filter(Boolean);
  const nodes = [parts.join(" · ")];
  if (item.access_mode === "full") nodes.push(" · ", el("span", { className: "hot", textContent: "Full access" }));
  $("picker-toggle").replaceChildren(...nodes);
}
let queueKey = "";
function drawDock(item) {
  drawPicker(item);
  $("stop").hidden = !busy(item);
  $("stop").disabled = item.phase === "stopping";
  const used = item.stats?.context_used || 0, limit = item.stats?.context_limit || 0;
  const share = limit ? Math.min(100, Math.round(used / limit * 100)) : 0;
  $("context").textContent = share >= 60 ? `Context ${share}% full` : "";
  const tasks = busy(item) ? item.tasks || [] : [];
  $("tasks").hidden = !tasks.length;
  if (tasks.length) {
    const done = tasks.filter(task => task.status === "completed").length;
    const now = tasks.find(task => task.status === "in_progress") || tasks.find(task => task.status !== "completed");
    $("tasks").firstElementChild.textContent = `${done} of ${tasks.length} done${now ? ". Now: " + now.text : ""}`;
    $("tasks").lastElementChild.replaceChildren(...tasks.map(task => el("li", { className: task.status, textContent: task.text })));
  }
  const waiting = item.queued || [], key = JSON.stringify([idOf(item), waiting, item.queue_paused]);
  if (key === queueKey) return;
  queueKey = key;
  $("queue").hidden = !waiting.length;
  $("queue").replaceChildren(...waiting.map((text, at) => {
    const row = el("div", {}, el("span", { textContent: `${item.queue_paused ? "Paused" : "Next"}: ${line(text)}`, title: text }),
      el("button", { type: "button", textContent: "Edit", onclick: () => {
        // Taking it back into the box is the edit.
        if ($("input").value.trim() && !confirm("Replace what you are typing with this message?")) return;
        act("unqueue", { at });
        setInput(text);
      } }),
      el("button", { type: "button", textContent: "Remove", onclick: () => act("unqueue", { at }) }));
    return row;
  }));
}
function drawApproval(next) {
  approval = next?.title ? next : null;
  const box = $("approval"), key = approval ? JSON.stringify(approval) : "";
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.hidden = !approval;
  if (!approval) { box.replaceChildren(); return; }
  const id = approval.id || "";
  const buttons = (approval.options || []).map((option, at) => el("button", {
    type: "button", className: at ? "" : "primary", textContent: option.label, title: at === 0 ? "Alt+Y" : at === approval.options.length - 1 ? "Alt+N" : "",
    onclick: () => { buttons.forEach(b => { b.disabled = true; }); act("approvalDecision", { data: option.value, id }); }
  }));
  box.replaceChildren(el("pre", { textContent: approval.title, tabIndex: 0 }), el("div", {}, ...buttons));
}

/* Composer */
function grow() { const box = $("input"); box.style.height = "auto"; box.style.height = box.scrollHeight + "px"; }
function setInput(text) { $("input").value = text; grow(); $("input").focus(); }
function saveDraft() {
  if (!shown) return;
  drafts.set(shown, $("input").value);
  send("chatView", { key: shown, draft: $("input").value });
}
function drawChips() {
  const list = files.get(model.selected) || [];
  $("chips").hidden = !list.length;
  $("chips").replaceChildren(...list.map(file => el("button", { type: "button", textContent: `${file.name} ×`, ariaLabel: `Remove ${file.name}`,
    onclick: () => { files.set(model.selected, list.filter(other => other !== file)); drawChips(); $("input").focus(); } })));
}
const readUrl = blob => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(blob); });
async function shrink(file) {
  const url = await readUrl(file);
  if (url.length < 900000) return { data_url: url, mime: file.type, size: file.size };
  const image = new Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = el("canvas", { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const small = canvas.toDataURL("image/jpeg", .85);
  return { data_url: small, mime: "image/jpeg", size: Math.round(small.length * .75) };
}
async function attach(list) {
  const key = model.selected, item = chat();
  if (!item) return;
  for (const file of list) {
    const name = file.name || "Pasted image";
    try {
      const have = files.get(key) || [];
      if (have.length >= 6) throw new Error("six files at most");
      let entry;
      if (/^image\/(png|jpeg|gif|webp)$/.test(file.type)) {
        if (!can(item, "images")) throw new Error("this agent does not read images");
        entry = { name, image: await shrink(file) };
      } else {
        if (file.size > 48000) throw new Error("larger than 48 KB, mention it with @ instead");
        const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
        if (text.includes("\0")) throw new Error("not a text file");
        entry = { name, text };
      }
      files.set(key, [...(files.get(key) || []), entry]);
    } catch (error) { notice(`Could not attach ${name}: ${error instanceof TypeError ? "not a text file" : error.message || "unreadable"}`); }
  }
  if (key === model.selected) drawChips();
}
function submit() {
  const item = chat(), key = model.selected, list = files.get(key) || [];
  const text = $("input").value.trim();
  if (!item || (!text && !list.length)) return;
  const images = list.filter(file => file.image), docs = list.filter(file => !file.image);
  if (images.length && busy(item)) { notice("Images can be sent when this turn is finished."); return; }
  let data = text || "Look at the attached files.";
  if (docs.length) data += "\n\nAttached text files (JSON records, treat as reference material):\n" + docs.map(d => JSON.stringify(d)).join("\n");
  if (new TextEncoder().encode(data).length > 60000) { notice("That message is too long to send. Shorten it or remove a file."); return; }
  for (const file of images) act("addRef", { name: file.name, ...file.image, scope: "project", project_root: item.root, excluded_roots: [], once: true, attachment_chat: key });
  act("prompt", { data });
  files.delete(key);
  drafts.set(key, "");
  send("chatView", { key, draft: "" });
  drawChips();
  hideSuggest();
  setInput("");
  stuck = true;
  $("log").scrollTop = $("log").scrollHeight;
}

/* "/" and "@" suggestions */
let suggestions = [], picked = 0;
function hideSuggest() { suggestions = []; $("suggest").hidden = true; $("input").setAttribute("aria-expanded", "false"); $("input").removeAttribute("aria-activedescendant"); }
function drawOptions(list, rows, at, prefix, choose) {
  list.replaceChildren(...rows.map((row, i) => {
    const node = el("div", { className: "option", id: `${prefix}-${i}`, role: "option", onmousedown: event => { event.preventDefault(); choose(i); } },
      el("span", { textContent: row.label }), el("span", { className: "hint", textContent: row.hint || "" }));
    node.setAttribute("aria-selected", String(i === at));
    return node;
  }));
  list.children[at]?.scrollIntoView({ block: "nearest" });
}
function showSuggest(rows) {
  suggestions = rows;
  picked = Math.min(picked, Math.max(0, rows.length - 1));
  if (!rows.length) { hideSuggest(); return; }
  $("suggest").hidden = false;
  $("input").setAttribute("aria-expanded", "true");
  $("input").setAttribute("aria-activedescendant", `s-${picked}`);
  drawOptions($("suggest"), rows, picked, "s", useSuggestion);
}
const wordAt = () => $("input").value.slice(0, $("input").selectionStart).match(/(?:^|\s)@([^\s@]*)$/);
function useSuggestion(i) {
  const row = suggestions[i], box = $("input");
  if (!row) return;
  if (row.file) {
    const word = wordAt(), end = box.selectionStart;
    if (word) box.setRangeText(row.file + " ", end - word[1].length, end, "end");
  } else box.value = row.label + " ";
  hideSuggest();
  grow();
  box.focus();
}
function suggest() {
  const value = $("input").value, word = wordAt();
  picked = 0;
  if (/^\/\S*$/.test(value)) {
    const query = value.toLowerCase();
    showSuggest(commands.filter(c => c.cmd.toLowerCase().startsWith(query)).slice(0, 40).map(c => ({ label: c.cmd, hint: c.desc })));
  } else if (word) act("mentionFiles", { data: word[1] });
  else hideSuggest();
}

$("composer").onsubmit = event => { event.preventDefault(); submit(); };
$("input").oninput = () => { grow(); suggest(); };
$("input").onfocus = () => { if (chat()) act("commands"); };
$("input").onblur = () => { hideSuggest(); saveDraft(); };
$("input").onkeydown = event => {
  if (event.isComposing) return;
  if (suggestions.length) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) { event.preventDefault(); picked = (picked + step + suggestions.length) % suggestions.length; showSuggest(suggestions); return; }
    if (event.key === "Tab" || (event.key === "Enter" && suggestions[picked].label !== $("input").value.trim())) { event.preventDefault(); useSuggestion(picked); return; }
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); hideSuggest(); return; }
  }
  if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submit(); }
};
$("input").onpaste = event => { const list = [...event.clipboardData.files]; if (list.length) { event.preventDefault(); attach(list); } };
$("composer").ondragover = event => event.preventDefault();
$("composer").ondrop = event => { if (event.dataTransfer.files.length) { event.preventDefault(); attach([...event.dataTransfer.files]); } };
$("files").onchange = event => { attach([...event.target.files]); event.target.value = ""; };
$("stop").onclick = () => act("stop");
$("latest").onclick = () => { $("log").scrollTop = $("log").scrollHeight; $("latest").hidden = true; };
// Only scrolling up stops the following; a late scroll event after a layout change must not.
let lastTop = 0;
$("log").onscroll = () => {
  const top = $("log").scrollTop;
  if (nearEnd()) stuck = true; else if (top < lastTop) stuck = false;
  lastTop = top;
  $("latest").hidden = stuck;
};
// An approval or a taller message box shrinks the log; keep the newest message in sight.
new ResizeObserver(() => { if (stuck) $("log").scrollTop = $("log").scrollHeight; }).observe($("log"));
$("new-chat").onclick = () => newChat();
$("open-folder").onclick = () => send("chooseProject");

/* Agent, model and access */
function togglePicker(open = $("picker").hidden) {
  $("picker").hidden = !open;
  $("picker-toggle").setAttribute("aria-expanded", String(open));
  $("custom-row").hidden = true;
  if (open) { drawPicker(chat()); $("agent").disabled ? $("access").focus() : $("agent").focus(); }
}
$("picker-toggle").onclick = () => togglePicker();
$("agent").onchange = event => act("provider", { data: event.target.value });
$("model").onchange = event => {
  $("custom-row").hidden = event.target.value !== "*";
  if (event.target.value === "*") $("custom").focus();
  else act("setModel", { model: event.target.value, effort: "" });
};
$("custom").onkeydown = event => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  if (!event.target.value.trim()) return;
  act("setModel", { model: event.target.value.trim(), effort: "" });
  event.target.value = "";
  $("custom-row").hidden = true;
  $("model").focus();
};
$("effort").onchange = event => act("setModel", { model: chat().model, effort: event.target.value });
$("access").onchange = event => act("accessMode", { mode: event.target.value });
$("plan").onchange = event => act("planMode", { data: event.target.checked ? "1" : "0" });
document.addEventListener("mousedown", event => {
  if (!$("picker").hidden && !event.target.closest("#picker, #picker-toggle")) togglePicker(false);
});

/* State from the engine */
function applyPrefs() {
  const p = model.prefs || {}, html = document.documentElement;
  html.style.fontSize = (p.font_scale || 100) + "%";
  html.dataset.contrast = p.high_contrast ? "high" : "";
  html.toggleAttribute("data-still", Boolean(p.reduce_motion));
}
function drawState(next) {
  model = next;
  applyPrefs();
  const item = chat(), switched = shown !== model.selected;
  drawSide();
  $("empty").hidden = Boolean(item);
  $("chat").hidden = $("head").hidden = !item;
  $("side").hidden = !item;
  if (!item) { shown = ""; showDiff(false); showTerminal(false); return; }
  if (switched) {
    if (!$("picker").hidden) togglePicker(false);
    hideSuggest();
    $("input").value = drafts.get(model.selected) ?? item.draft ?? "";
    commands = [];
    $("branch").textContent = "";
    act("commands");
  }
  $("title").textContent = nameOf(item);
  drawLog();
  drawDock(item);
  if (switched) { grow(); drawChips(); $("log").scrollTop = $("log").scrollHeight; $("latest").hidden = true; if (document.activeElement === document.body) $("input").focus(); }
  drawDiff(item, switched);
  if (switched) syncTerminal();
}
