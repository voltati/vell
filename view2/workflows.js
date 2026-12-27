"use strict";

/* Every branch is a separate chat. A stale message index must never fork later text. */
function branchButton(item, at) {
  const message = item.messages[at];
  return el("button", { type: "button", className: "only branch-at", title: "Branch from here",
    ariaLabel: "Branch from message " + (at + 1), onclick: () => {
      $("branch-message").textContent = line(message.text);
      $("branch-isolate").checked = false;
      $("branch-go").onclick = () => {
        saveDraft();
        send("branchChat", { chat: idOf(item), at, turn: message.turn_id, original: message.text, isolated: $("branch-isolate").checked });
        $("branch-dialog").close();
        if ($("chapters").open) $("chapters").close();
      };
      $("branch-dialog").showModal();
    }
  }, svg("branch"));
}
$("log").addEventListener("contextmenu", event => {
  if (String(getSelection())) return;
  const group = groups.find(g => g.node.contains(event.target));
  if (!group || group.kind === "work") return;
  const item = chat(), at = item.messages.indexOf(group.message);
  if (at >= 0) menu(group.node, [{ label: "Branch from here", icon: svg("branch"), run: () => branchButton(item, at).click() }], { point: spot(event) });
});

function drawTimeline() {
  const item = chat();
  if (!item) return;
  const box = $("timeline"), key = idOf(item);
  const expanded = new Set([...box.querySelectorAll("details[open]")].map(node => node.dataset.turn));
  const rows = [el("h2", { textContent: "Agent timeline" })];
  if (item.branched_from) rows.push(el("p", { textContent: "Branched from " + item.branched_from }));
  const records = new Map(item.timeline.map(turn => [turn.id, turn]));
  const messages = new Map();
  item.messages.forEach((message, at) => {
    if (message.role === "thinking" && !model.prefs.show_thinking) return;
    if (!messages.has(message.turn_id)) messages.set(message.turn_id, []);
    messages.get(message.turn_id).push(at);
  });
  const ids = [...records.keys()].filter(id => !messages.has(id)).concat([...messages.keys()]);
  for (const id of ids.reverse()) {
    const turn = records.get(id), indices = messages.get(id) || [];
    const review = item.reviews.find(r => r.id === id);
    const title = turn?.title || item.messages[indices[0]]?.text || id;
    const node = el("details", {}, el("summary", { textContent: line(title) }));
    node.dataset.turn = id;
    node.open = box.dataset.chat === key ? expanded.has(id) : rows.length < 3;
    if (turn) {
      node.append(el("small", { textContent: [new Date(turn.finished * 1000).toLocaleString(), agentName(turn.provider),
        turn.model, turn.outcome, turn.seconds + "s", (turn.estimated ? "≈ " : "") + turn.input + " in / " + turn.output + " out"].filter(Boolean).join(" · ") }));
      if (turn.route) node.append(el("p", { textContent: turn.route }));
    }
    for (const at of indices) {
      const m = item.messages[at];
      node.append(el("div", { className: "timeline-event" },
        el("details", {}, el("summary", { textContent: m.role + " · " + line(m.text) }), el("pre", { textContent: m.text })), branchButton(item, at)));
    }
    for (const decision of turn?.decisions || []) node.append(el("p", { textContent: "Decision · " + decision }));
    if (review?.files.length) node.append(el("details", {}, el("summary", { textContent: "Changed files · " + review.files.length }),
      el("pre", { textContent: review.files.join("\n") + "\n" + review.diff })));
    rows.push(node);
  }
  if (!ids.length) rows.push(el("p", { className: "none", textContent: "Send a message to start the timeline." }));
  box.dataset.chat = key;
  box.replaceChildren(...rows);
}

function drawRecovery(item) {
  const box = $("recovery");
  const paused = item.queue_paused && item.queued.length;
  box.hidden = !item.recovery && !paused;
  if (box.hidden) return;
  const rows = [];
  if (item.recovery) {
    rows.push(el("span", { textContent: "Interrupted · Check changes before retrying." }),
      el("button", { textContent: "Review", onclick: () => showPanel("diff") }),
      el("button", { textContent: "Restore prompt", onclick: async () => {
        if ($("input").value.trim() && !await ask({ title: "Replace the current draft?", action: "Replace" })) return;
        if (model.selected === idOf(item)) { setInput(item.recovery); saveDraft(); }
      } }),
      el("button", { textContent: "Dismiss", onclick: () => send("dismissRecovery", { chat: idOf(item), data: item.recovery }) }));
  }
  if (paused) rows.push(el("button", { className: "outline", textContent: "Resume queue (" + item.queued.length + ")", onclick: () => send("resumeQueue", { chat: idOf(item) }) }));
  box.replaceChildren(...rows);
}

/* Shared by the owner and every chat, including worktrees. */
function fitsLibrary(text) { return new TextEncoder().encode(text).length <= 16000; }
function openMemory(owner) {
  const input = $("memory-text");
  input.value = owner.memory;
  $("memory-note").textContent = projectName(owner) + " · Included with each new task across this project. Keep credentials out.";
  $("memory-save").onclick = () => {
    if (!fitsLibrary(input.value)) { input.setCustomValidity("Use at most 16,000 bytes."); input.reportValidity(); return; }
    send("projectMemory", { chat: idOf(owner), data: input.value });
    $("project-memory").close();
  };
  input.oninput = () => input.setCustomValidity("");
  $("project-memory").showModal();
  input.focus();
}
const builtInPrompts = [
  ["Code review", "Review the current diff for correctness, regressions and missing tests. Rank findings by impact and cite files and lines. Leave the code unchanged."],
  ["Debug", "Reproduce the following bug, narrow it to a cause, add a regression test, and verify the smallest fix.\n\n"],
  ["Release check", "Inspect the changes since the latest release. Run relevant checks and summarize blockers, migrations and rollback steps. Do not publish."],
  ["Test coverage", "Identify the riskiest untested behavior in the current changes. Add focused tests and report what they verify."]
];
$("prompts-open").onclick = openPrompts;
function openPrompts() {
  const owner = homeOf(chat()), input = $("prompt-body"), name = $("prompt-name");
  const selectTemplate = (title, text, saved) => {
    name.value = saved ? title : "";
    input.value = text;
    $("prompt-delete").hidden = !saved;
    $("prompt-delete").onclick = async () => {
      if (!await ask({ title: "Delete " + title + "?", action: "Delete", danger: true })) return;
      send("removeTemplate", { chat: idOf(owner), name: title });
      $("prompts").close();
    };
  };
  const button = (title, text, saved) => el("button", { type: "button", textContent: title, className: "outline", onclick: () => selectTemplate(title, text, saved) });
  $("prompt-list").replaceChildren(...owner.templates.map(t => button(t.name, t.text, true)),
    ...builtInPrompts.map(([title, text]) => button(title, text, false)));
  selectTemplate("", $("input").value, false);
  $("prompt-save").onclick = async () => {
    const title = name.value.trim(), data = input.value.trim();
    if (!title || !data || new TextEncoder().encode(title).length > 64 || !fitsLibrary(data)) {
      input.setCustomValidity("Enter a name up to 64 bytes and a prompt up to 16,000 bytes.");
      input.reportValidity();
      return;
    }
    if (owner.templates.some(t => t.name === title) && !await ask({ title: "Replace " + title + "?", action: "Replace" })) return;
    send("saveTemplate", { chat: idOf(owner), name: title, data });
    $("prompts").close();
  };
  input.oninput = name.oninput = () => input.setCustomValidity("");
  $("prompt-use").onclick = () => {
    if (!input.value.trim()) return;
    $("prompts").close();
    if ($("input").value !== input.value) setInput([$("input").value.trimEnd(), input.value].filter(Boolean).join("\n\n"));
  };
  $("prompts").showModal();
}

/* Baselines stay in this desktop session. No screenshots enter workspace state. */
let baseline = null, pendingShot = null;
const shotKey = () => JSON.stringify([model.selected, agentPage]);
function syncComparison() {
  $("compare-shot").disabled = !!pendingShot || baseline?.key !== shotKey();
  $("base-shot").disabled = !!pendingShot;
}
function requestShot(compare) {
  if (pendingShot) return;
  pendingShot = { key: shotKey(), compare };
  syncComparison();
  send("captureViewport");
}
$("base-shot").onclick = () => requestShot(false);
$("compare-shot").onclick = () => requestShot(true);
function highlightChanges(first, second) {
  let changed = 0;
  for (let i = 0; i < first.length; i += 4) {
    const diff = Math.max(Math.abs(first[i] - second[i]), Math.abs(first[i+1] - second[i+1]), Math.abs(first[i+2] - second[i+2]));
    if (diff > 12) {
      changed++;
      second[i] = 255; second[i+1] = 40; second[i+2] = 95;
    } else {
      const gray = (second[i] + second[i+1] + second[i+2]) / 6;
      second[i] = second[i+1] = second[i+2] = gray;
    }
  }
  return changed;
}
window.viewportReady = async png => {
  const request = pendingShot;
  if (!request) return;
  try {
    if (!png) throw new Error("Open a page before taking a screenshot.");
    const image = new Image();
    image.src = "data:image/png;base64," + png;
    await image.decode();
    if (request.key !== shotKey()) return;
    if (!request.compare) {
      baseline = { key: request.key, image };
      notice("Baseline saved. Compare after updating the page.");
      return;
    }
    const before = baseline.image, { naturalWidth: width, naturalHeight: height } = image;
    if (width !== before.naturalWidth || height !== before.naturalHeight) throw new Error("Viewport size changed. Restore the original size or take a new baseline.");
    const canvas = el("canvas", { width, height });
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const pixels = frame => { ctx.drawImage(frame, 0, 0); return ctx.getImageData(0, 0, width, height); };
    const first = pixels(before), second = pixels(image);
    const count = highlightChanges(first.data, second.data);
    ctx.putImageData(second, 0, 0);
    $("visual-result").textContent = count + " pixels changed (" + (100 * count / width / height).toFixed(2) + "%). Changes appear in pink.";
    const frames = [before, image, canvas];
    const buttons = [...$("visual-tabs").children];
    buttons.forEach((button, i) => button.onclick = () => {
      $("visual-images").replaceChildren(frames[i]);
      buttons.forEach(other => other.setAttribute("aria-pressed", String(other === button)));
    });
    buttons[2].click();
    $("visual-review").showModal();
  } catch (error) { notice(error.message); }
  finally { pendingShot = null; syncComparison(); }
};
