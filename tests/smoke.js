"use strict";

const received = [];
const appReceive = window.receive;
window.receive = message => {
  received.push(message);
  appReceive(message);
};

const wait = (predicate, description) => new Promise((resolve, reject) => {
  const started = Date.now();
  const interval = setInterval(() => {
    if (predicate()) { clearInterval(interval); resolve(); }
    else if (Date.now() - started > 12000) {
      clearInterval(interval);
      reject(new Error(description + " | " + byId("notice").textContent));
    }
  }, 50);
});

const latest = kind => received.filter(message => message.kind === kind).at(-1);
const contains = (element, value) => (byId(element).textContent || "").includes(value);
const select = path => send("select", { key: path });
const nativeTest = "zenity --info --title='Blood native preview smoke' --text='Native app preview'";

async function smoke() {
  await wait(() => model.projects.length === 2, "Two projects did not open");
  const [a, b] = model.projects.map(item => item.root);
  if (project().messages.some(entry => entry.text.includes("Antigravity completed."))) {
    if (prefs().terminal_dock !== "right") throw new Error("Terminal dock preference did not restore");
    if (prefs().font_scale !== 120 || !prefs().high_contrast) throw new Error("Accessibility preferences did not restore");
    select(a);
    await wait(() => root() === a && project().session === "thread-workspace", "Persisted conversation did not restore");
    if (project().model !== "fixture-codex-deep" || project().effort !== "high") {
      throw new Error("Persisted model/effort selection did not restore");
    }
    if (!project().messages.some(entry => entry.text.includes("Codex completed."))) throw new Error("Missing prior transcript");
    send("prompt", { data: "Resume the saved conversation." });
    await wait(() => latest("approval")?.data.includes("Fixture command 101"), "Resume did not start a turn");
    send("approvalDecision", { data: "allow" });
    await wait(() => latest("approval")?.data.includes("Fixture command 102"), "Second approval was lost");
    send("approvalDecision", { data: "deny" });
    await wait(() => !project().running, "Resumed turn did not finish");
    if (!contains("conversation", "fixture-codex-deep/high")) throw new Error("Selected model/effort did not reach Codex");
    send("closeProject", { key: b });
    await wait(() => model.projects.length === 1 && root() === a, "Closing second project failed");
    send("testResult", { data: "RESTORE_OK" });
    send("quit");
    return;
  }

  select(a);
  await wait(() => root() === a, "Could not select the Codex project");
  if (byId("workspace-body").dataset.terminalDock !== "right") throw new Error("Terminal did not default to right side");
  await wait(() => catalogs.get("codex")?.source === "live" && catalogs.get("codex").options.some(o => o.id === "fixture-codex-deep"),
    "Codex live model catalog did not load");
  send("setModel", { model: "fixture-codex-deep", effort: "high" });
  await wait(() => project().model === "fixture-codex-deep" && project().effort === "high", "Could not select Codex model and effort");

  send("terminalOpen");
  await wait(() => latest("terminalReady")?.key === a, "Shell did not open");
  send("terminalResize", { key: a, rows: 14, cols: 72 });
  send("terminalInput", { key: a, data: "printf 'BLOOD_PTY_%s\\n' OK; stty size\r" });
  await wait(() => received.filter(event => event.kind === "terminal").map(event => atob(event.data)).join("").includes("BLOOD_PTY_OK"), "PTY did not run command");
  await wait(() => received.filter(event => event.kind === "terminal").map(event => atob(event.data)).join("").includes("14 72"), "PTY did not resize");
  send("terminalInput", { key: a, data: "sleep 30\r" });
  await new Promise(resolve => setTimeout(resolve, 220));
  send("terminalInput", { key: a, data: "\x03" });
  send("terminalInput", { key: a, data: "printf 'BLOOD_INTERRUPT_%s\\n' OK\r" });
  await wait(() => received.filter(event => event.kind === "terminal").map(event => atob(event.data)).join("").includes("BLOOD_INTERRUPT_OK"), "PTY interrupt did not return control");

  // Multi-tab terminal + dock toggle
  send("terminalOpen", { tab: "2" });
  await wait(() => received.some(event => event.kind === "terminalReady" && event.key === a && event.tab === "2"), "Second terminal tab did not open");
  send("terminalInput", { key: a, tab: "2", data: "printf 'BLOOD_TAB2_%s\\n' OK\r" });
  await wait(() => received.filter(event => event.kind === "terminal" && event.tab === "2").map(event => atob(event.data)).join("").includes("BLOOD_TAB2_OK"), "Second terminal tab did not run command");
  send("terminalClose", { tab: "2" });
  savePrefs({ terminal_dock: "bottom" }, true);
  await wait(() => byId("workspace-body").dataset.terminalDock === "bottom", "Could not switch terminal dock to bottom");
  savePrefs({ terminal_dock: "right", font_scale: 120, high_contrast: true }, true);
  await wait(() => prefs().terminal_dock === "right" && prefs().font_scale === 120 && prefs().high_contrast, "Could not save view/a11y prefs");

  const prompt = byId("prompt-text");
  const press = (key, modifiers = {}) => prompt.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...modifiers })
  );
  prompt.value = "Fix @main";
  prompt.setSelectionRange(prompt.value.length, prompt.value.length);
  prompt.dispatchEvent(new Event("input", { bubbles: true }));
  await wait(() => !byId("mention-menu").hidden, "File mentions did not open");
  if (!press("Enter", { shiftKey: true })) throw new Error("Shift+Enter did not allow a new line");
  if (!press("Enter", { isComposing: true })) throw new Error("Enter interrupted text composition");
  if (press("Tab") || prompt.value !== "Fix @main.txt ") throw new Error("Tab did not complete the mention");

  const multiline = "Fix @main.txt\nKeep drafts open, and check @main";
  prompt.value = multiline;
  prompt.setSelectionRange(prompt.value.length, prompt.value.length);
  prompt.dispatchEvent(new Event("input", { bubbles: true }));
  await wait(() => !byId("mention-menu").hidden, "File mentions did not reopen");
  await addComposerFiles([new File(["fixture attachment contents"], "fixture.txt", { type: "text/plain" })]);
  if (press("Enter") || prompt.value !== "") throw new Error("Enter did not submit the prompt");
  await wait(() => project().messages.some(entry => entry.role === "you" &&
    entry.text.startsWith(multiline + "\n\n") && entry.text.includes("fixture attachment contents")),
    "The submitted prompt did not preserve the new line");
  await wait(() => latest("approval")?.key === a && latest("approval").data.includes("101"), "Codex approval did not appear");
  select(b);
  await wait(() => root() === b, "Could not select the second project");
  send("provider", { data: "claude" });
  await wait(() => project().provider === "claude", "Could not select Claude");
  send("setModel", { model: "opus", effort: "high" });
  await wait(() => project().model === "opus", "Could not set Claude model");
  send("prompt", { data: "Fix the draft save problem in my other project." });
  await wait(() => latest("approval")?.key === b && latest("approval").data.includes("echo fixture"), "Claude approval did not appear");
  send("approvalDecision", { data: "allow" });
  await wait(() => contains("conversation", "Claude completed. [opus]") && !project().running, "Claude turn did not finish with selected model");

  send("provider", { data: "antigravity" });
  await wait(() => project().provider === "antigravity", "Could not select Antigravity");
  await wait(() => catalogs.get("antigravity")?.options.some(o => o.id === "fixture-agy-pro"), "Antigravity live model probe did not load");
  send("setModel", { model: "fixture-agy-pro", effort: "high" });
  await wait(() => project().model === "fixture-agy-pro", "Could not set Antigravity model");
  send("prompt", { data: "Check the change." });
  await wait(() => latest("approval")?.data.includes("Antigravity fixture permission"), "ACP approval did not appear");
  send("approvalDecision", { data: "allow" });
  await wait(() => contains("conversation", "Antigravity completed. [fixture-agy-pro/high]") && !project().running, "Antigravity turn did not finish with selected model/effort");
  send("prompt", { data: "Wait for cancellation." });
  await wait(() => project().running, "Cancellation run did not start");
  send("stop");
  await wait(() => !project().running, "Antigravity run did not cancel");

  select(a);
  await wait(() => root() === a && latest("approval")?.data.includes("101"), "Pending approval did not stay with its project");
  send("approvalDecision", { data: "allow" });
  await wait(() => latest("approval")?.data.includes("102"), "Queued approval did not appear");
  send("approvalDecision", { data: "deny" });
  await wait(() => !project().running && project().files.includes("main.txt"), "Codex changes were missing");
  if (project().files.includes("preexisting.txt")) throw new Error("Attributed a pre-existing edit to the agent");
  if (!project().files.includes("removed.txt") || !project().files.includes("added.txt")) throw new Error("Missing add/remove changes");
  if (!byId("diff-text").querySelector(".diff-line.add")) throw new Error("Colored diff lines did not render");
  if (byId("tab-changes").getAttribute("role") !== "tab" || byId("tab-changes").getAttribute("aria-selected") !== "true") {
    throw new Error("ARIA tab attributes missing");
  }
  readFile("main.txt");
  await wait(() => contains("source", "Drafts now stay open"), "Raw code view did not refresh");
  if (!byId("source").querySelector(".code-line .line-no")) throw new Error("Line numbers did not render in code view");
  send("searchCode", { data: "stay open" });
  await wait(() => received.some(event => event.kind === "searchResults" && event.data.includes("main.txt")), "Full-text search failed");
  send("writeCode", { path: "main.txt", content: "Drafts now stay open after a save fails.\nEdited in Bloodline.\n" });
  await wait(() => contains("source", "Edited in Bloodline."), "Quick edit writeCode did not save and refresh");
  send("explain");
  await wait(() => project()?.summary?.includes("If saving fails"), "Plain language output did not arrive in state");
  tab("changes");
  await wait(() => contains("change-summary", "If saving fails"), "Plain language output did not arrive");

  tab("stats");
  await wait(() => contains("live-provider-usage", "0% used") && contains("live-provider-usage", "Window expired"),
    "Codex fresh quota and expired-window handling did not render");
  if (contains("live-provider-usage", "96%")) throw new Error("Displayed an expired quota percentage");
  const providerFilter = byId("stats-provider-select");
  providerFilter.value = "all";
  providerFilter.dispatchEvent(new Event("change"));
  await wait(() => contains("live-provider-usage", "Fixture Gemini") && contains("live-provider-usage", "20% used"),
    "Antigravity account usage did not render in All providers");
  await wait(() => [...byId("provider-breakdown").children].some(row =>
    row.textContent.includes("Claude Code") && row.textContent.includes("125 tokens")),
    "Claude usage disappeared or moved to Antigravity after switching providers");

  for (const shown of [false, true]) {
    byId("panel-toggle").click();
    if (byId("workgrid").classList.contains("no-panel") === shown
      || byId("panel-toggle").getAttribute("aria-pressed") !== String(shown)) {
      throw new Error("Panel button did not toggle the workbench panel");
    }
  }

  tab("live");
  send("previewStart", { type: "web", command: "python3 -m http.server " + smokePort + " --bind 127.0.0.1",
    url: "http://127.0.0.1:" + smokePort + "/" });
  await wait(() => latest("webReady")?.key === a, "In-app website preview failed");
  const previewStates = received.filter(event => event.kind === "state").length;
  send("childLog", { key: "preview:" + a, data: "PREVIEW_LOG_ONLY" });
  await wait(() => contains("preview-log", "PREVIEW_LOG_ONLY"), "Preview log did not update");
  if (received.filter(event => event.kind === "state").length !== previewStates) {
    throw new Error("A preview log line caused a full workspace refresh");
  }
  const previewLoads = received.filter(event => event.kind === "webReady").length;
  send("previewShow", { type: "web", command: "python3 -m http.server " + smokePort + " --bind 127.0.0.1",
    url: "http://127.0.0.1:" + smokePort + "/" });
  await wait(() => received.filter(event => event.kind === "webReady").length > previewLoads,
    "Refreshing the existing preview failed");
  send("previewStop");
  await wait(() => !project().preview_running, "Website process did not stop");
  send("previewStart", { type: "desktop", command: nativeTest, url: "" });
  await wait(() => project().preview_running, "Native preview did not start");
  await new Promise(resolve => setTimeout(resolve, 700));
  if (!project().preview_running) throw new Error("Native preview exited unexpectedly");
  send("previewStop");
  await wait(() => !project().preview_running, "Native preview process did not stop");

  const field = byId("prompt-text");
  field.value = "/skill";
  field.dispatchEvent(new Event("input", { bubbles: true }));
  await wait(() => !byId("slash-menu").hidden, "Slash menu did not open");
  const skillsCommand = [...byId("slash-menu").querySelectorAll(".slash-item")]
    .find(item => item.dataset.cmd === "/skills");
  if (!skillsCommand) throw new Error("Skills did not appear in slash results");
  skillsCommand.click();
  if (!byId("skill-dialog").open) throw new Error("Slash action did not run");
  byId("skill-dialog").close();

  await addComposerFiles([new File(["attachment payload"], "notes.txt", { type: "text/plain" })]);
  if (!hasComposerAttachments() || !contains("composer-attachments", "notes.txt")) {
    throw new Error("Text attachment chip did not appear");
  }
  const attachedPrompt = prepareComposerAttachments("Read it");
  if (!attachedPrompt.includes("attachment payload") || hasComposerAttachments()) {
    throw new Error("Attachment payload did not follow the prompt");
  }

  send("skillDraft", { name: "shared-smoke", description: "Test a global skill", data: "Bring shared instructions." });
  await wait(() => latest("skillPreview")?.data.includes("shared-smoke"), "Global skill did not preview");
  send("skillInstall", { scope: "global" });
  await wait(() => latest("skillInstalled")?.data.endsWith("shared-smoke"), "Global skill did not install");
  select(b);
  await wait(() => root() === b, "Could not switch projects to check the global skill");
  send("skills");
  await wait(() => latest("skillList")?.key === b && contains("skill-list", "shared-smoke · Global"), "Global skill was missing in the other project");
  send("skillUse", { data: "shared-smoke" });
  await wait(() => contains("composer-attachments", "Skill: shared-smoke"), "Skill was not staged for the next prompt");
  select(a);
  await wait(() => root() === a && !contains("composer-attachments", "shared-smoke"), "Staged skill leaked into another chat");

  send("skillDraft", { name: "check-draft", description: "Check draft behavior", data: "Confirm that the draft stays open." });
  await wait(() => latest("skillPreview")?.data.includes("check-draft"), "Created skill did not preview");
  send("skillInstall");
  await wait(() => latest("skillInstalled")?.data.endsWith("check-draft"), "Created skill did not install");
  send("chosen", { key: "skillFolder", data: a + "/folder-skill" });
  await wait(() => latest("skillPreview")?.data.includes("reference.txt"), "Imported folder lost its companion file");
  send("skillInstall");
  await wait(() => latest("skillInstalled")?.data.endsWith("folder-skill"), "Folder skill did not install");
  send("chosen", { key: "skillFile", data: a + "/file-skill/SKILL.md" });
  await wait(() => latest("skillPreview")?.data.includes("file-skill"), "Imported file did not preview");
  send("skillInstall");
  await wait(() => latest("skillInstalled")?.data.endsWith("file-skill"), "File skill did not install");
  select(b);
  await wait(() => root() === b, "Could not prepare restore");
  send("testResult", { data: "WORKSPACE_OK" });
  send("quit");
}

smoke().catch(error => {
  send("testResult", { data: "FAIL: " + error.message });
  send("quit");
});
