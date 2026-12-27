"use strict";
const faults = [];
window.addEventListener("error", event => faults.push(event.message));
const wait = (test, what) => new Promise((done, fail) => {
  const started = Date.now();
  const timer = setInterval(() => {
    if (test()) { clearInterval(timer); done(); }
    else if (Date.now() - started > 9000) { clearInterval(timer); fail(new Error(`${what} | notice: ${$("notice").textContent}`)); }
  }, 40);
});
const check = (ok, what) => { if (!ok) throw new Error(what); };
const type = text => { $("input").focus(); $("input").value = text; $("input").setSelectionRange(text.length, text.length); $("input").dispatchEvent(new Event("input", { bubbles: true })); };
const press = (node, key, more = {}) => node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }));
const command = text => {
  press(document.body, "p", { ctrlKey: true });
  $("palette-input").value = text;
  $("palette-input").dispatchEvent(new Event("input"));
  press($("palette-input"), "Enter");
};
const approve = async (text, button) => {
  await wait(() => $("approval").textContent.includes(text), `No approval for ${text}`);
  [...$("approval").querySelectorAll("div button")].at(button).click();
};
window.confirm = () => true;

async function smoke() {
  await wait(() => model.projects.length, "Projects did not open");
  if (model.projects.some(p => p.messages.length)) {
    const old = model.projects.find(p => p.messages.length);
    select(idOf(old));
    await wait(() => $("log").textContent.includes("Codex completed."), "The conversation did not come back");
    check(model.prefs.font_scale === 110 && document.documentElement.style.fontSize === "110%", "Text size did not come back");
    check($("diff").hidden && $("term").hidden, "Panels should start closed");
    check(!faults.length, faults.join("; "));
    send("testResult", { data: "VIEW2_RESTORE_OK" });
    send("quit");
    return;
  }
  await wait(() => model.projects.length === 2, "Two projects did not open");
  const [a, b] = model.projects.map(idOf);
  [...$("chats").querySelectorAll(".pick")].find(node => node.dataset.key === a).click();
  await wait(() => shown === a, "Sidebar did not switch chats");
  check($("diff").hidden && $("term").hidden && $("picker").hidden, "Panels should start closed");

  // Picker
  await wait(() => catalogs.get("codex")?.options.some(o => o.id === "fixture-codex-deep"), "Models did not load");
  press(document.body, "m", { ctrlKey: true });
  $("model").value = "fixture-codex-deep";
  $("model").dispatchEvent(new Event("change"));
  await wait(() => chat().model === "fixture-codex-deep" && [...$("effort").options].some(o => o.value === "high"), "Model was not set");
  $("effort").value = "high";
  $("effort").dispatchEvent(new Event("change"));
  await wait(() => $("picker-toggle").textContent.includes("high"), "The picker does not show the effort");
  press(document.body, "Escape");
  check($("picker").hidden, "Escape did not close the picker");

  // Drafts belong to their chat
  type("Half a thought");
  select(b);
  await wait(() => shown === b, "Could not switch");
  check($("input").value === "", "A draft leaked into another chat");
  select(a);
  await wait(() => shown === a && $("input").value === "Half a thought", "The draft was lost");

  // Mentions, attachments, sending, approvals
  type("Fix @mai");
  await wait(() => suggestions.some(s => s.file === "main.txt"), "@ did not find the file");
  press($("input"), "Tab");
  check($("input").value === "Fix @main.txt ", "The file was not inserted: " + $("input").value);
  await attach([new File(["fixture attachment contents"], "fixture.txt", { type: "text/plain" })]);
  check($("chips").textContent.includes("fixture.txt"), "No chip for the attachment");
  type("Fix @main.txt Keep drafts open, and check");
  hideSuggest();
  press($("input"), "Enter");
  await approve("Fixture command 101", 0);
  check(nearEnd(), "The approval covered the newest message");
  check(!$("stop").hidden && $("log").querySelector(".you"), "A running turn is not visible");
  await approve("Fixture command 102", 0);
  await wait(() => !busy(chat()) && $("log").querySelector(".agent")?.textContent.includes("fixture-codex-deep/high"), "The turn did not finish");
  check($("stop").hidden && $("approval").hidden && !$("busy"), "The finished turn left controls behind");

  // Scrolling up is respected, everything else follows the newest message
  for (let i = 0; i < 40; i++) stream(a, "agent", "\n\nLine " + i, "");
  await wait(() => $("log").scrollHeight > $("log").clientHeight + 300 && nearEnd(), "The log did not follow the stream");
  $("log").scrollTop = 0;
  await wait(() => !$("latest").hidden, "Scrolling up was ignored");
  stream(a, "agent", " more", "");
  await new Promise(done => setTimeout(done, 100));
  check($("log").scrollTop === 0, "The stream pulled the reader down");
  $("latest").click();
  await wait(nearEnd, "Jump to latest did not work");

  // Changes and commit
  $("diff-toggle").click();
  await wait(() => $("diff-files").querySelectorAll(".file").length === 3, "Changes did not list three files");
  check(["added.txt", "main.txt", "removed.txt"].every(name => [...$("diff-files").querySelectorAll(".path")].some(n => n.textContent === name)), "Wrong file names");
  $("commit-text").value = "Keep drafts open";
  $("commit").requestSubmit();
  await wait(() => $("diff-files").textContent.includes("No changes here."), "Commit left changes behind");
  press(document.body, "d", { ctrlKey: true });
  check($("diff").hidden, "Ctrl+D did not close the changes");

  // Command list
  command("new chat");
  await wait(() => model.projects.length === 3 && chat().parent === a, "The command list did not make a chat");
  $("new-chat").click();
  await new Promise(done => setTimeout(done, 200));
  check(model.projects.length === 3, "A second empty chat was made");
  command("close chat");
  await wait(() => model.projects.length === 2, "The chat did not close");
  select(a);
  await wait(() => shown === a, "Could not go back");

  // Terminal
  press(document.body, "`", { ctrlKey: true, code: "Backquote" });
  await wait(() => shells.has(a) && !$("term").hidden, "The terminal did not open");
  send("terminalInput", { key: a, tab: "1", data: "echo VIEW2_$((40+2))\r" });
  await wait(() => { const lines = shells.get(a).term.buffer.active; for (let i = 0; i < lines.length; i++) if (lines.getLine(i).translateToString().startsWith("VIEW2_42")) return true; return false; }, "The shell did not answer");
  press(document.body, "`", { ctrlKey: true, code: "Backquote" });
  check($("term").hidden, "The terminal did not close");

  // Settings
  command("settings");
  check($("settings").open, "Settings did not open");
  $("s-font_scale").value = "110";
  $("s-font_scale").dispatchEvent(new Event("change"));
  await wait(() => document.documentElement.style.fontSize === "110%", "Text size did not change");
  $("settings-close").click();

  // Markdown stays text
  const box = el("div");
  markdown(box, "# T\n\n- a\n- **b**\n\n| x | y |\n|---|---|\n| 1 | `2` |\n\n```js\nconst a = 1;\n```\n<img src=x onerror=alert(1)>");
  check(box.querySelectorAll("li").length === 2 && box.querySelectorAll("td").length === 2 && box.querySelector(".code") && !box.querySelector("img"), "Markdown is wrong");
  const parsed = filesOf("diff --git a/q.sql b/q.sql\n--- a/q.sql\n+++ b/q.sql\n@@ -1,2 +1,2 @@\n--- old\n+++ new\n x\n--- n.txt (before)\n+++ n.txt (after)\n@@ line 1 @@\n+hi\n");
  check(parsed.length === 2 && parsed[0].add === 1 && parsed[0].del === 1 && parsed[1].path === "n.txt", "Diff parsing is wrong: " + JSON.stringify(parsed));

  check(!faults.length, faults.join("; "));
  send("testResult", { data: "VIEW2_OK" });
  send("quit");
}
smoke().catch(error => { send("testResult", { data: "FAIL: " + error.message + " " + faults.join("; ") }); send("quit"); });
