"use strict";
async function exerciseSSHWindow() {
  const wait = async (test, note) => {
    for (let i = 0; i < 180; i++) {
      if (test()) return;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error(note + " " + $("ssh-message").textContent + " " + $("notice").textContent);
  };
  await wait(() => sshHost === "fixture" && chat(), "workspace");
  openWorkspaceFiles();
  await wait(() => $("file-list").children.length, "files");
  [...$("file-list").children].find(b => b.textContent === "main.txt").click();
  await wait(() => $("file-body").value === "before\n", "read");
  $("file-body").value = "Desktop edit\n";
  $("file-body").dispatchEvent(new Event("input"));
  $("file-save").click();
  await wait(() => $("file-result").textContent === "Saved", "save");
  $("file-close").click();
  showTerminal(true);
  await wait(() => shells.has(model.selected), "terminal");
  send("terminalInput", { key: model.selected, tab: "1", data: "cat main.txt > received; echo VELL_$((6*7))\r" });
  await wait(() => {
    const lines = shells.get(model.selected).term.buffer.active;
    for (let i=0; i<lines.length; i++) if (lines.getLine(i).translateToString().startsWith("VELL_42")) return true;
  }, "shell");
  showTerminal(false);
  setInput("Make the fixture change");
  submit();
  for (const id of [101,102]) {
    await wait(() => $("approval").textContent.includes("Fixture command " + id), "approval " + id);
    $("approval").querySelector("button").click();
  }
  await wait(() => $("log").textContent.includes("Codex completed."), "agent");
  showPanel("browser");
  $("url").value = "http://127.0.0.1:LOCAL_PORT/";
  $("serve-command").value = "exec python3 -u dev.py";
  $("serve").requestSubmit();
  await wait(() => $("serve-log").textContent.includes("READY"), "dev server startup");
  $("address").requestSubmit();
  await wait(() => $("serve-log").textContent.includes("FORWARDED"), "loopback forwarding");
  send("testResult", { data: "SSH_WINDOW_OK" });
  send("sshEnd");
}
exerciseSSHWindow().catch(error => { send("testResult", { data: "FAIL " + error.message }); send("quit"); });
