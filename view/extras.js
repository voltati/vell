/* Custom "/" commands, pasted images and window focus. Loaded after workspace.js. */
let customCommands = [];
let commandsFor = "";
let warnedFor = "";
const activityButtons = new Map();
let attentionTarget = "";

byId("pref-notify").onchange = event => savePrefs({ notify: event.target.checked }, true);

const reportFocus = () => send("focus", { data: document.hasFocus() ? "1" : "0" });
window.addEventListener("focus", reportFocus);
window.addEventListener("blur", reportFocus);
reportFocus();

byId("prompt-text").addEventListener("focus", refreshCommands);
byId("prompt-text").addEventListener("input", () => { if (byId("prompt-text").value === "/") refreshCommands(); });

function refreshCommands() {
  const item = project();
  if (!item) return;
  const key = `${root()} ${item.provider}`;
  if (key !== commandsFor) { commandsFor = key; customCommands = []; }
  send("commands");
}

const composerAttachments = new Map();
const composerContexts = new Map();
const attachmentLimit = 8;
const attachmentBytes = 40000;
const textSuffixes = /\.(?:txt|md|markdown|log|csv|jsonl?|xml|ya?ml|toml|ini|cfg|conf|html?|css|js|ts|jsx|tsx|py|rs|go|c|h|cpp|sh|blood|sql|diff|patch)$/i;

function hasComposerAttachments() {
  return Boolean(composerAttachments.get(root())?.length);
}

function paintComposerAttachments() {
  const box = byId("composer-attachments");
  const key = root();
  const files = composerAttachments.get(key) || [];
  const draft = composerContexts.get(key);
  const skills = (draft?.items || []).filter(item => item.is_skill && draft.selected.includes(item.id));
  box.hidden = !files.length && !skills.length;
  const chips = files.map(file => {
    const chip = button(file.name + " ×", () => {
      composerAttachments.set(key, files.filter(item => item !== file));
      paintComposerAttachments();
    });
    chip.className = "attachment-chip";
    chip.title = "Remove " + file.name;
    chip.setAttribute("aria-label", "Remove " + file.name);
    return chip;
  });
  const selectedSkills = skills.map(item => button(item.source + " ×", () => {
    send("contextUse", { data: JSON.stringify(draft.selected.filter(id => id !== item.id)) });
  }));
  box.replaceChildren(...chips, ...selectedSkills);
}

async function addComposerFiles(files) {
  const item = project();
  const key = root();
  if (!item || !files.length) return;
  const rejected = [];
  for (const file of files) {
    const name = file.name.replace(/[\x00-\x1f\x7f]/g, " ") || "Pasted image";
    try {
      const current = composerAttachments.get(key) || [];
      if (current.length >= attachmentLimit) throw new Error("attachment limit reached");
      let prepared;
      if (file.type.startsWith("image/")) {
        if (item.capabilities?.images === false) throw new Error("this provider does not accept images");
        if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.type))
          throw new Error("choose PNG, JPEG, GIF, or WebP");
        prepared = { name, image: await readImage(file) };
      } else {
        if (!file.type.startsWith("text/") && !textSuffixes.test(name)) throw new Error("unsupported file type");
        if (file.size > attachmentBytes) throw new Error("text file is too large");
        const bytes = await file.arrayBuffer();
        const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        if (text.includes("\0")) throw new Error("binary file");
        prepared = { name, text, bytes: bytes.byteLength };
      }
      const latest = composerAttachments.get(key) || [];
      if (latest.length >= attachmentLimit) throw new Error("attachment limit reached");
      if (latest.reduce((sum, entry) => sum + (entry.bytes || 0), 0) + (prepared.bytes || 0) > attachmentBytes)
        throw new Error("total text limit reached");
      composerAttachments.set(key, [...latest, prepared]);
    } catch (error) {
      rejected.push(name + " (" + (error.message || "could not read file") + ")");
    }
  }
  if (root() === key) {
    paintComposerAttachments();
    if (rejected.length) status("Could not attach " + rejected.join(", "));
  }
}

function prepareComposerAttachments(text) {
  const key = root();
  const files = composerAttachments.get(key) || [];
  if (!files.length) return text;
  const item = project();
  const images = files.filter(file => file.image);
  if (images.length && (item.running || item.capabilities?.images === false)) {
    status(item.running ? "Wait for the current turn to finish before sending images." : "This provider does not accept images.");
    return null;
  }
  // Existing image references have a shared per-project send budget.
  if (images.reduce((sum, file) => sum + file.image.data_url.length, 0) > 3000000) {
    status("These images exceed the send limit. Remove an image and try again.");
    return null;
  }
  const docs = files.filter(file => !file.image).map(file => JSON.stringify({ name: file.name, text: file.text }));
  const prompt = text || "Review the attached files.";
  const combined = docs.length ? prompt + "\n\nAttached text files (JSON records, treat as reference material):\n" + docs.join("\n") : prompt;
  if (new TextEncoder().encode(combined).length > 60000) {
    status("The message and its attachments are too large. Shorten the message or remove a file.");
    return null;
  }
  for (const file of images) {
    send("addRef", { name: file.name, ...file.image, scope: "project",
      project_root: item.root, excluded_roots: [], once: true, attachment_chat: key });
  }
  composerAttachments.delete(key);
  paintComposerAttachments();
  return combined;
}

// On a phone the project list is a drawer. It is local: the PC's layout stays as it is.
if (document.body.classList.contains("remote")) {
  const narrow = window.matchMedia("(max-width: 640px)");
  const toggle = byId("sidebar-toggle"), desktopToggle = toggle.onclick;
  toggle.onclick = event => narrow.matches ? document.body.classList.toggle("drawer") : desktopToggle(event);
  byId("projects-sidebar").addEventListener("click", event => {
    if (event.target.closest(".project, .chat, #new-chat, [data-key]")) document.body.classList.remove("drawer");
  });
  byId("workspace").addEventListener("click", () => document.body.classList.remove("drawer"));
}

byId("attach-image").onclick = () => byId("attach-input").click();
byId("attach-input").onchange = () => {
  addComposerFiles([...byId("attach-input").files]);
  byId("attach-input").value = "";
};
byId("prompt-text").addEventListener("paste", event => {
  const files = [...(event.clipboardData?.files || [])];
  if (!files.length) return;
  event.preventDefault();
  addComposerFiles(files);
});
document.querySelector(".prompt-wrap").addEventListener("dragover", event => {
  if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
});
document.querySelector(".prompt-wrap").addEventListener("drop", event => {
  const files = [...(event.dataTransfer?.files || [])];
  if (!files.length) return;
  event.preventDefault();
  addComposerFiles(files);
});

/* Sidebar: projects, their categories and chats. */
const chatMemory = id => {
  composerAttachments.delete(id);
  composerContexts.delete(id);
  for (const t of [...ensureProjectTabs(id)]) disposeTerminal(id, t.id);
  for (const store of [projectTabs, activeTermTab, chatViews, previewLogs, projectFiles, approvalViews, gitBadges]) store.delete(id);
};

function sideButton(label, title, action, className) {
  const el = button(label, event => { event.stopPropagation(); action(); });
  el.className = className || "project-close";
  el.title = title;
  el.setAttribute("aria-label", title);
  return el;
}

/* One state per chat, the most urgent first. */
function chatState(item) {
  return {
    approval: ["waiting", "Needs you"],
    pending: ["working", "Starting"],
    queued: ["queued", "Queued"],
    running: ["working", "Working"],
    stopping: ["working", "Stopping"],
    failed: ["failed", "Failed"],
    cancelled: ["cancelled", "Cancelled"],
    finished: [item.attention === "done" ? "done" : "idle", "Finished"],
    ready: ["idle", "Ready"]
  }[turnPhase(item)] || ["idle", "Ready"];
}

function stateDot(item) {
  const [state, text] = chatState(item);
  const dot = document.createElement("span");
  dot.className = `state state-${state}`;
  if (text) { dot.title = text; dot.setAttribute("role", "img"); dot.setAttribute("aria-label", text); }
  return dot;
}

function chatMeta(item) {
  const parts = [];
  if (["waiting", "queued", "failed", "cancelled"].includes(chatState(item)[0])) parts.push(chatState(item)[1]);
  if (item.plan_mode) parts.push("plan");
  if (item.files?.length) parts.push(`±${item.files.length}`);
  if (item.queued?.length) parts.push(`${item.queued.length} queued`);
  return parts.join(" · ");
}

function chatRow(item, isMain) {
  const id = idOf(item);
  const row = document.createElement("div");
  row.className = "project-row" + (isMain ? "" : " chat-row");
  row.dataset.chatId = id;
  const label = isMain ? displayName(item.root) : (item.title || "Chat");
  const entry = button("", () => send("select", { key: id }));
  entry.className = "project";
  const name = document.createElement("span");
  name.className = "chat-name";
  name.textContent = label;
  const meta = document.createElement("span");
  meta.className = "chat-meta";
  entry.append(stateDot(item), name, meta);
  row.append(entry);
  return row;
}

function closeChat(item, chats) {
  const id = idOf(item);
  const name = item.parent ? (item.title || "Chat") : displayName(item.root);
  const running = item.running || chats.some(chat => chat.running);
  if (running && !window.confirm(`Stop the running agent and close ${name}?`)) return;
  if (!item.parent && chats.length && !window.confirm(`Close ${name} and its ${chats.length} other chats?`)) return;
  [item, ...chats].forEach(chat => chatMemory(idOf(chat)));
  send("closeProject", { key: id });
  announce(`Closed ${name}`);
}

function rowMenu(label, entries) {
  const menu = document.createElement("details");
  menu.className = "menu row-menu";
  menu.dataset.key = label;
  const summary = document.createElement("summary");
  summary.textContent = "⋯";
  summary.title = label;
  summary.setAttribute("aria-label", label);
  const panel = document.createElement("div");
  panel.className = "menu-panel";
  panel.append(...entries.map(([text, run]) => button(text, run)));
  menu.append(summary, panel);
  return menu;
}

const sidebarGroups = new Map();
function renderSidebar(next) {
  const all = next.projects || [];
  const container = byId("projects");
  const owners = new Set(mainProjects(all).map(idOf));
  for (const [id, group] of sidebarGroups) {
    if (!owners.has(id)) { group.node.remove(); sidebarGroups.delete(id); }
  }
  const groups = mainProjects(all).map(home => {
    const owner = idOf(home);
    const chats = all.filter(item => item.parent === owner);
    const categories = home.categories || [];
    const name = displayName(home.root);
    const topology = JSON.stringify([home.root, home.folded, categories, chats.map(chat => [idOf(chat), chat.title, chat.category])]);
    const existing = sidebarGroups.get(owner);
    if (existing?.topology === topology) return existing.node;
    const group = document.createElement("div");
    group.className = "project-group";
    if (existing) existing.node.replaceWith(group);
    sidebarGroups.set(owner, { topology, node: group });
    const head = chatRow(home, true);
    const fold = sideButton(home.folded ? "▸" : "▾", `${home.folded ? "Show" : "Hide"} chats of ${name}`,
      () => send("fold", { key: owner, data: home.folded ? "0" : "1" }), "fold");
    fold.setAttribute("aria-expanded", String(!home.folded));
    fold.style.visibility = chats.length || categories.length ? "" : "hidden";
    head.prepend(fold);
    head.append(
      sideButton("+", `New chat in ${name}`, () => openChatDialog(home, null, ""), "row-action"),
      rowMenu(`More for ${name}`, [
        ["Earlier sessions", () => { send("select", { key: owner }); openHistory(); }],
        ["New category", () => openCategoryDialog(owner)],
        ["New automation", () => {
          tab("automations");
          byId("auto-project").value = home.root;
          byId("auto-name").focus();
        }],
        ["Close project", () => closeChat(model.projects.find(item => idOf(item) === owner) || home, model.projects.filter(item => item.parent === owner))]
      ]));
    group.append(head);
    const addChat = chat => {
      const row = chatRow(chat, false);
      row.append(rowMenu(`More for ${chat.title || "chat"}`, [
        ["Rename or move", () => openChatDialog(home, chat, chat.category)],
        ["Close chat", () => closeChat(model.projects.find(item => idOf(item) === idOf(chat)) || chat, [])]
      ]));
      group.append(row);
    };
    if (home.folded) return group;
    chats.filter(chat => !categories.includes(chat.category)).forEach(addChat);
    for (const category of categories) {
      const row = document.createElement("div");
      row.className = "project-row category-row";
      const label = document.createElement("h3");
      label.textContent = category;
      row.append(label,
        sideButton("+", `New chat in ${category}`, () => openChatDialog(home, null, category), "row-action"),
        rowMenu(`More for category ${category}`, [["Remove category", () => {
          if (window.confirm(`Remove the category ${category}? Its chats stay in the project.`)) send("removeCategory", { key: owner, data: category });
        }]]));
      group.append(row);
      chats.filter(chat => chat.category === category).forEach(addChat);
    }
    return group;
  });
  groups.forEach((group, index) => {
    if (container.children[index] !== group) container.insertBefore(group, container.children[index] || null);
  });
  const items = new Map(all.map(item => [idOf(item), item]));
  for (const row of container.querySelectorAll("[data-chat-id]")) {
    const item = items.get(row.dataset.chatId);
    const active = row.dataset.chatId === root();
    row.classList.toggle("active", active);
    const entry = row.querySelector(".project");
    if (entry.getAttribute("aria-current") !== String(active)) entry.setAttribute("aria-current", String(active));
    const urgent = item.folded && chatState(item)[0] === "idle"
      ? ["waiting", "working", "failed", "queued", "done"].map(state => all.find(chat => chat.parent === idOf(item) && chatState(chat)[0] === state)).find(Boolean)
      : null;
    const [state, label] = chatState(urgent || item);
    const dot = entry.querySelector(".state");
    if (dot.className !== `state state-${state}` || dot.title !== label) dot.replaceWith(stateDot(urgent || item));
    entry.title = `${item.parent ? item.title || "Chat" : item.root} · ${providerLabel(item.provider)} · ${label}`;
    updateText(entry.querySelector(".chat-meta"), chatMeta(urgent || item));
  }
  const select = byId("auto-project");
  const chosen = select.value;
  updateOptions(select, mainProjects(all).map(home => [home.root, displayName(home.root)]));
  updateValue(select, chosen || project()?.root || "");
  if (select.selectedIndex < 0) select.selectedIndex = 0;
  updateText(byId("conversation-title"), project()?.title || (project() ? "Main chat" : "Conversation"));
  renderActivity(next);
}

let chatDialogTarget = null;
function openChatDialog(home, chat, category) {
  chatDialogTarget = { home: idOf(home), chat: chat ? idOf(chat) : "" };
  byId("chat-dialog-title").textContent = chat ? "Chat settings" : `New chat in ${displayName(home.root)}`;
  byId("chat-save").textContent = chat ? "Save" : "Create chat";
  byId("chat-title-row").hidden = !chat;
  byId("chat-title").value = chat?.title || "";
  byId("chat-branch-row").hidden = Boolean(chat);
  byId("chat-hint").hidden = Boolean(chat);
  byId("chat-branch").value = "";
  byId("chat-category").replaceChildren(new Option("No category", ""), ...(home.categories || []).map(name => new Option(name, name)));
  byId("chat-category").value = category || "";
  byId("chat-dialog").returnValue = "";
  byId("chat-dialog").showModal();
  byId(chat ? "chat-title" : "chat-category").focus();
}
byId("chat-dialog").addEventListener("close", () => {
  const target = chatDialogTarget;
  chatDialogTarget = null;
  if (!target || byId("chat-dialog").returnValue !== "save") return;
  const category = byId("chat-category").value;
  if (target.chat) {
    send("renameChat", { key: target.chat, data: byId("chat-title").value.trim() });
    send("moveChat", { key: target.chat, data: category });
  } else {
    send("newChat", { key: target.home, category, branch: byId("chat-branch").value.trim() });
  }
});

let categoryOwner = "";
function openCategoryDialog(owner) {
  categoryOwner = owner;
  byId("category-name").value = "";
  byId("category-dialog").returnValue = "";
  byId("category-dialog").showModal();
  byId("category-name").focus();
}
byId("category-dialog").addEventListener("close", () => {
  const name = byId("category-name").value.trim();
  if (byId("category-dialog").returnValue === "save" && name) send("addCategory", { key: categoryOwner, data: name });
});

/* Menus close on a choice, on Escape and on a click elsewhere. */
document.addEventListener("click", event => {
  for (const menu of document.querySelectorAll("details.menu[open]")) {
    const chose = menu.contains(event.target) && event.target.closest(".menu-panel button");
    if (!menu.contains(event.target) || chose) menu.open = false;
  }
}, true);
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  for (const menu of document.querySelectorAll("details.menu[open]")) {
    menu.open = false;
    menu.querySelector("summary").focus();
    event.stopPropagation();
  }
}, true);

/* Menus inside a scrolling column must not be clipped, so their panel is placed on the window. */
document.addEventListener("toggle", event => {
  const menu = event.target;
  if (!menu.matches?.("details.menu") || !menu.open) return;
  for (const other of document.querySelectorAll("details.menu[open]")) if (other !== menu) other.open = false;
  const anchor = menu.querySelector("summary").getBoundingClientRect();
  const panel = menu.querySelector(".menu-panel");
  panel.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - panel.offsetWidth - 8))}px`;
  const below = anchor.bottom + 4;
  panel.style.top = `${below + panel.offsetHeight > window.innerHeight - 8 ? Math.max(8, anchor.top - panel.offsetHeight - 4) : below}px`;
}, true);

byId("sidebar-add").onclick = () => send("chooseProject");

function showPanel(shown) {
  byId("workgrid").classList.toggle("no-panel", !shown);
  byId("panel-toggle").setAttribute("aria-pressed", String(shown));
  if (!shown) byId("workgrid").dataset.narrowView = "conversation";
  localStorage.setItem("panel", shown ? "1" : "0");
}
byId("panel-toggle").onclick = () => {
  const grid = byId("workgrid");
  if (compactWorkspace()) {
    showPanel(true);
    grid.dataset.narrowView = "review";
    byId(`tab-${currentTab}`).focus();
  } else {
    showPanel(grid.classList.contains("no-panel"));
  }
};
const backBtn = byId("conversation-back");
if (backBtn) {
  backBtn.onclick = () => {
    byId("workgrid").dataset.narrowView = "conversation";
    byId("panel-toggle").focus();
  };
}
showPanel(localStorage.getItem("panel") !== "0");

/* Plan mode, the agent's task list, waiting messages and context use. */
byId("plan-toggle").onclick = () => send("planMode", { data: project()?.plan_mode ? "0" : "1" });
byId("plan-build").onclick = () => {
  send("planMode", { data: "0" });
  send("prompt", { data: "Carry out the plan." });
};
byId("compact").onclick = () => send("compact");

let lastTaskListKey = "";
let lastQueuedListKey = "";

function renderTurnControls(item) {
  const planBtn = byId("plan-toggle");
  const canPlan = !item.capabilities || item.capabilities.plan !== false;
  planBtn.disabled = !canPlan;
  planBtn.setAttribute("aria-pressed", String(Boolean(canPlan && item.plan_mode)));
  planBtn.title = canPlan
    ? (item.plan_mode ? "Plan mode ON — click to return to normal editing" : "Plan first: the agent looks around and proposes steps without changing files")
    : `Plan mode is not available for ${providerLabel(item.provider)}`;
  const last = item.messages?.at(-1);
  byId("plan-build").hidden = !(canPlan && item.plan_mode && !item.running && item.provider !== "claude" && last?.role === "agent");

  const tasks = item.tasks || [];
  const done = tasks.filter(task => task.status === "completed").length;
  const current = tasks.find(task => task.status === "in_progress");
  byId("task-panel").hidden = !tasks.length;
  updateText(byId("task-summary"), `Tasks ${done}/${tasks.length}${current ? ` · ${current.text}` : ""}`);
  const taskKey = JSON.stringify(tasks.map(t => [t.status, t.text]));
  if (taskKey !== lastTaskListKey) {
    lastTaskListKey = taskKey;
    byId("task-list").replaceChildren(...tasks.map(task => {
      const entry = document.createElement("li");
      entry.dataset.status = task.status;
      entry.textContent = task.text;
      return entry;
    }));
  }

  const queued = item.queued || [];
  byId("queued-list").hidden = !queued.length;
  const queuedKey = JSON.stringify(queued);
  if (queuedKey !== lastQueuedListKey) {
    lastQueuedListKey = queuedKey;
    byId("queued-list").replaceChildren(...queued.map((text, at) => {
      const row = document.createElement("div");
      const label = document.createElement("span");
      label.textContent = `Waiting: ${text}`;
      const restore = () => row.replaceChildren(label, edit, remove);
      const edit = sideButton("✎", "Edit this waiting message", () => {
        const field = document.createElement("textarea");
        field.className = "queued-edit";
        field.value = text;
        field.rows = 3;
        field.setAttribute("aria-label", "Edit waiting message");
        const save = sideButton("✓", "Save this waiting message", () => {
          if (!field.value.trim()) { field.focus(); return; }
          send("editQueued", { at, from: text, data: field.value });
          restore();
        }, "row-action");
        const cancel = sideButton("×", "Cancel editing", restore, "row-action");
        row.replaceChildren(field, save, cancel);
        field.focus();
        field.select();
        field.addEventListener("keydown", event => {
          if (event.key === "Escape") { event.preventDefault(); restore(); edit.focus(); }
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); save.click(); }
        });
      }, "row-action");
      const remove = sideButton("×", "Remove this waiting message", () => send("unqueue", { at }), "row-action");
      row.append(label, edit, remove);
      return row;
    }));
  }

  const limit = item.stats?.context_limit || 0;
  const percent = limit ? Math.min(100, Math.round(100 * (item.stats.context_used || 0) / limit)) : 0;
  byId("compact").classList.toggle("urgent", percent >= 80);
  if (percent >= 80 && warnedFor !== idOf(item)) {
    warnedFor = idOf(item);
    status(`The context is ${percent}% full. Use ⋯ → Compact context.`);
  }
}

/* Search the open chats and the agents' own earlier sessions. */
byId("history-open").onclick = () => openHistory();

function openHistory() {
  if (!project()) { status("Open a project first."); return; }
  byId("history-query").value = "";
  byId("history-results").replaceChildren();
  byId("history-status").textContent = "Reading earlier sessions of this folder…";
  byId("history-dialog").showModal();
  byId("history-query").focus();
  send("sessionList");
}

byId("history-query").addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  const query = byId("history-query").value.trim();
  byId("history-results").replaceChildren();
  byId("history-status").textContent = query ? "Searching…" : "Reading earlier sessions of this folder…";
  send(query ? "sessionSearch" : "sessionList", { data: query });
});

function historyEntry(title, detail, open) {
  const entry = button("", () => { byId("history-dialog").close(); open(); });
  const head = document.createElement("strong");
  head.textContent = title;
  const more = document.createElement("span");
  more.className = "muted";
  more.textContent = detail;
  entry.append(head, more);
  return entry;
}

function showSessions(found) {
  if (!byId("history-dialog").open || found.query !== byId("history-query").value.trim()) return;
  const needle = found.query.toLowerCase();
  const local = !needle ? [] : model.projects.flatMap(item => {
    const hit = (item.messages || []).find(message => message.text.toLowerCase().includes(needle));
    return hit ? [historyEntry(item.title || displayName(item.root),
      `Open chat · ${displayName(item.root)} · ${hit.text.replace(/\s+/g, " ").slice(0, 120)}`,
      () => send("select", { key: idOf(item) }))] : [];
  });
  const earlier = found.sessions.map(session => historyEntry(session.title,
    `${providerLabel(session.agent)} · ${session.when} · ${displayName(session.cwd)}${session.snippet ? ` · ${session.snippet}` : ""}`,
    () => send("sessionOpen", { agent: session.agent, id: session.id })));
  byId("history-results").replaceChildren(...local, ...earlier);
  byId("history-status").textContent = local.length + earlier.length ? "" : "Nothing found.";
}

/* Push, pull request and CI status. */
let remoteOutput = "";
const remoteResult = text => { byId("remote-result").textContent = text; };

function startRemote(op, waiting, extra) {
  remoteOutput = "";
  send(op, extra);
  if (waiting) remoteResult(waiting);
}
byId("git-push").onclick = () => {
  const item = project();
  if (!item) return;
  const branch = byId("git-badge").hidden ? "the current branch" : byId("git-badge").textContent.trim();
  if (!window.confirm(`Push to origin?\n${displayName(item.root)} · ${branch}`)) return;
  startRemote("gitPush", "Pushing…");
};
byId("pr-create").onclick = () => {
  if (!window.confirm("Create a pull request for this branch? Others can see it.")) return;
  startRemote("prCreate", "Creating the pull request…");
};
byId("pr-status").onclick = () => startRemote("prStatus", "Reading status…");

function showPullRequest(pr) {
  const head = document.createElement("strong");
  head.textContent = `#${pr.number} ${pr.title} · ${String(pr.state).toLowerCase()}`;
  const link = document.createElement("div");
  link.className = "muted";
  link.textContent = pr.url;
  const checks = (pr.statusCheckRollup || []).map(check => {
    const row = document.createElement("div");
    const result = String(check.conclusion || check.state || check.status || "pending").toLowerCase();
    row.dataset.result = result;
    row.textContent = `${result} · ${check.name || check.context || "check"}`;
    return row;
  });
  if (!checks.length) checks.push(Object.assign(document.createElement("div"), { textContent: "No CI checks on this pull request." }));
  byId("remote-result").replaceChildren(head, link, ...checks);
}

function remoteDone(result) {
  const [what, code] = result.split(" ");
  if (what === "mcp") { showMcp(remoteOutput, code); return; }
  if (what === "mcpset") { startRemote("mcpList"); return; }
  if (code === "127") { remoteResult(what === "push" ? "git was not found." : "The GitHub CLI (gh) was not found."); return; }
  if (what === "status" && code === "0") {
    try { showPullRequest(JSON.parse(remoteOutput.slice(remoteOutput.indexOf("{")))); return; } catch { /* shown as text below */ }
  }
  const tail = remoteOutput.trim().split("\n").slice(-6).join("\n");
  const done = { push: "Pushed.", create: "Pull request created.", status: "" }[what];
  remoteResult(code === "0" ? `${done}\n${tail}` : `Failed: ${tail || `exit ${code}`}`);
}

/* MCP servers of the current chat's agent; switching one off applies to this project. */
byId("mcp-open").onclick = () => {
  const item = project();
  if (!item) return;
  byId("mcp-list").replaceChildren();
  byId("mcp-hint").textContent = `Asking ${providerLabel(item.provider)}…`;
  byId("mcp-dialog").showModal();
  if (["claude", "codex", "antigravity"].includes(item.provider)) startRemote("mcpList");
  else byId("mcp-hint").textContent = "Bloodline manages MCP servers for Claude Code, Codex and Antigravity.";
};

function parseMcp(provider, output) {
  if (provider === "codex") {
    const start = output.indexOf("[");
    return start < 0 ? [] : JSON.parse(output.slice(start)).map(server => ({
      name: server.name, detail: server.enabled ? "configured" : "off in the Codex config", locked: !server.enabled
    }));
  }
  return output.split("\n").flatMap(line => {
    const claude = /^(.+?): .* - (.+)$/.exec(line.trim());
    if (provider === "claude") return claude ? [{ name: claude[1], detail: claude[2] }] : [];
    const agy = /^\W*([A-Za-z0-9_-]+)\b(.*)$/.exec(line.trim());
    return agy && !/^No MCP|^Name\b/i.test(line) ? [{ name: agy[1], detail: agy[2].trim() }] : [];
  });
}

function showMcp(output, code) {
  const item = project();
  if (!item || !byId("mcp-dialog").open) return;
  let servers = [];
  try { servers = parseMcp(item.provider, output); } catch { /* reported below */ }
  byId("mcp-hint").textContent = !servers.length
    ? (code === "0" ? "No MCP servers are configured." : `Could not list servers: ${output.trim().slice(-200)}`)
    : item.provider === "antigravity" ? "Antigravity switches servers for every project on this computer."
    : "Switched off means: not offered to agents in this project.";
  byId("mcp-list").replaceChildren(...servers.map(server => {
    const off = item.provider === "antigravity" ? /disabled/i.test(server.detail) : (item.mcp_off || []).includes(server.name);
    const row = document.createElement("label");
    row.className = "mcp-row";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = !off && !server.locked;
    box.disabled = Boolean(server.locked);
    box.onchange = () => send("mcpToggle", { data: server.name, off: !box.checked });
    const text = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = server.name;
    const detail = document.createElement("small");
    detail.className = "muted";
    detail.textContent = server.detail;
    text.append(name, detail);
    row.append(box, text);
    return row;
  }));
}

/* What is going on elsewhere, and what runs by itself. */
function focusAttention() {
  if (attentionTarget !== root()) return;
  const action = byId("approval").querySelector("[data-approval-value]");
  if (project()?.waiting || turnPhase(project()) === "approval") {
    if (!action || byId("approval").hidden) return;
    action.focus();
  } else {
    byId("conversation").focus();
  }
  attentionTarget = "";
}
function jumpToActivity(states) {
  const items = states.flatMap(state => model.projects.filter(item => chatState(item)[0] === state));
  if (!items.length) { announce("No chats need your attention."); return; }
  const at = items.findIndex(item => idOf(item) === root());
  const id = idOf(items[(at + 1) % items.length]);
  if (states.includes("waiting") || states.includes("failed")) {
    attentionTarget = id;
    byId("workgrid").dataset.narrowView = "conversation";
  }
  if (id !== root()) send("select", { key: id });
  else focusAttention();
}

function renderActivity(next) {
  const all = next.projects || [];
  const groups = [["waiting", "Need you"], ["working", "working"], ["queued", "queued"], ["failed", "failed"], ["done", "finished"]]
    .map(([state, word]) => [state, word, all.filter(item => chatState(item)[0] === state)])
    .filter(([, , items]) => items.length);
  const activity = byId("activity");
  activity.hidden = !groups.length;
  const shown = new Set(groups.map(([state]) => state));
  for (const [state, entry] of activityButtons) if (!shown.has(state)) entry.remove();
  groups.forEach(([state, word, items], index) => {
    let jump = activityButtons.get(state);
    if (!jump) {
      jump = button("", () => jumpToActivity([state]));
      const dot = document.createElement("span");
      dot.className = `state state-${state}`;
      dot.setAttribute("aria-hidden", "true");
      jump.append(dot, document.createElement("span"));
      jump.title = state === "waiting" ? "Next chat that needs you" : `Next chat: ${word}`;
      activityButtons.set(state, jump);
    }
    updateText(jump.lastElementChild, `${items.length} ${state === "waiting" && items.length === 1 ? "Needs you" : word}`);
    if (activity.children[index] !== jump) activity.insertBefore(jump, activity.children[index] || null);
  });

  const automations = next.automations || [];
  const active = automations.filter(item => item.enabled && item.schedule !== "manual");
  const foot = byId("sidebar-automations");
  foot.hidden = !automations.length;
  const running = automations.filter(item => item.last_status === "running").length;
  updateText(foot, `Automations: ${active.length} scheduled${running ? ` · ${running} running` : ""}`);
}
byId("sidebar-automations").onclick = () => tab("automations");
byId("new-chat").onclick = () => {
  const item = project();
  if (!item) { send("chooseProject"); return; }
  send("newChat", { key: item.parent || idOf(item), category: item.category || "", branch: "" });
};
