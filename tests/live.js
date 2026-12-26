"use strict";

const received = [];
const appReceive = window.receive;
window.receive = message => {
  received.push(message);
  appReceive(message);
};

const wait = (predicate, description, timeout = 6000) => new Promise((resolve, reject) => {
  const started = Date.now();
  const interval = setInterval(() => {
    if (predicate()) { clearInterval(interval); resolve(); }
    else if (Date.now() - started > timeout) {
      clearInterval(interval);
      reject(new Error(description + " | " + byId("notice").textContent));
    }
  }, 50);
});

async function live() {
  await wait(() => model.projects.length === 3, "Project fixtures did not open");
  const names = ["codex", "claude", "antigravity"];
  const paths = model.projects.map(item => item.root);
  for (let i = 0; i < names.length; i++) {
    send("select", { key: paths[i] });
    await wait(() => root() === paths[i], "Project selection failed");
    send("provider", { data: names[i] });
    await wait(() => project().provider === names[i], "Provider selection failed");
    send("prompt", { data: "This is an isolated app integration check. Reply with exactly BLOOD_PROVIDER_OK. Do not read files, run commands, or use tools." });
    await wait(() => project().messages.some(entry => entry.role === "you"), "Prompt was not accepted");
  }
  send("skillGithub", { url: "https://github.com/anthropics/skills/tree/main/skills/brand-guidelines" });
  await wait(() => received.some(event => event.kind === "skillPreview" && event.data.includes("brand-guidelines")),
    "Remote skill was not previewed", 30000);
  send("skillInstall");
  await wait(() => received.some(event => event.kind === "skillInstalled" && event.data.endsWith("brand-guidelines")),
    "Remote skill did not install", 12000);
  send("testResult", { data: "GITHUB_IMPORT_OK" });

  try {
    await wait(() => model.projects.every(item => !item.running), "Some providers did not finish", 45000);
  } catch (error) {
    send("testResult", { data: error.message });
  }
  for (const item of model.projects) {
    const answered = item.messages.some(entry => entry.role === "agent" && entry.text.includes("BLOOD_PROVIDER_OK"));
    const lastStatus = item.messages.filter(entry => entry.role === "status").at(-1)?.text || "";
    const status = answered ? "OK" : "UNVERIFIED";
    send("testResult", { data: item.provider + " " + status + (answered ? "" : " " + lastStatus.slice(0, 330)) });
  }
  send("quit");
}

live().catch(error => {
  send("testResult", { data: "FAIL: " + error.message });
  send("quit");
});
