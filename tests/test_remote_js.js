// Tests for view/remote.js. Run: node tests/test_remote_js.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../view/remote.js"), "utf8");

function load({ desktop = false, signedOut = false, local = false } = {}) {
  const sockets = [], timers = [], got = [], copied = [], moved = [], classes = [], listeners = {};
  class Socket {
    static OPEN = 1;
    constructor(url) { this.url = url; this.sent = []; this.readyState = 0; sockets.push(this); }
    send(text) { this.sent.push(text); }
    open() { this.readyState = 1; this.onopen(); }
    drop() { this.readyState = 3; this.onclose(); }
    close() { this.drop(); }
  }
  const window = { receive: message => got.push(message) };
  if (desktop) window.webkit = { messageHandlers: { blood: {} } };
  const context = {
    window, WebSocket: Socket, TextEncoder, JSON,
    location: { protocol: local ? "http:" : "https:", host: "pc.tail.ts.net", replace: to => moved.push(to) },
    document: { visibilityState: "visible", body: { classList: { add: name => classes.push(name) } },
      addEventListener: (name, run) => { listeners[name] = run; } },
    navigator: { clipboard: { writeText: async text => copied.push(text) } },
    setTimeout: (run, ms) => timers.push({ run, ms }),
    fetch: async () => ({ type: signedOut ? "opaqueredirect" : "basic" }),
  };
  vm.runInNewContext(source, context);
  const send = message => window.webkit.messageHandlers.blood.postMessage(message);
  return { window, sockets, timers, got, copied, moved, classes, send, listeners };
}

const tests = {
  "desktop window is left alone"() {
    const page = load({ desktop: true });
    assert.equal(page.sockets.length, 0);
    assert.equal(page.classes.length, 0);
  },
  "messages wait for the connection"() {
    const page = load();
    page.send({ op: "ready" });
    assert.equal(page.sockets[0].url, "wss://pc.tail.ts.net/bridge");
    assert.deepEqual(page.sockets[0].sent, []);
    page.sockets[0].open();
    assert.deepEqual(page.sockets[0].sent, ['{"op":"ready"}']);
    assert.deepEqual(page.classes, ["remote"]);
  },
  "plain http on the PC itself uses ws"() {
    assert.equal(load({ local: true }).sockets[0].url, "ws://pc.tail.ts.net/bridge");
  },
  "incoming messages reach the view"() {
    const page = load();
    page.sockets[0].open();
    page.sockets[0].onmessage({ data: '{"kind":"notice","data":"hi"}' });
    assert.equal(page.got.at(-1).data, "hi");
  },
  async "reconnect asks for the whole state again"() {
    const page = load();
    page.send({ op: "ready" });
    page.sockets[0].open();
    page.sockets[0].drop();
    assert.equal(page.got.at(-1).data, "Reconnecting…");
    assert.equal(page.timers[0].ms, 2000);
    page.timers[0].run();
    await new Promise(resolve => setImmediate(resolve));
    page.sockets[1].open();
    assert.deepEqual(page.sockets[1].sent, ['{"op":"ready","fills_gaps":true}']);
  },
  "a message over 4 MiB is refused out loud"() {
    const page = load();
    page.sockets[0].open();
    page.send({ op: "prompt", data: "ä".repeat(2.1 * 1024 * 1024) });
    assert.deepEqual(page.sockets[0].sent, []);
    assert.match(page.got.at(-1).data, /too large/);
  },
  "messages name the chat that was on screen"() {
    const page = load();
    page.sockets[0].open();
    page.sockets[0].onmessage({ data: JSON.stringify({ kind: "state", data: JSON.stringify({ selected: "/p#2" }) }) });
    page.send({ op: "prompt", data: "hi" });
    assert.equal(JSON.parse(page.sockets[0].sent[0]).chat, "/p#2");
  },
  async "a message typed while disconnected is sent afterwards"() {
    const page = load();
    page.sockets[0].open();
    page.sockets[0].drop();
    page.send({ op: "prompt", data: "later" });
    page.timers[0].run();
    await new Promise(resolve => setImmediate(resolve));
    page.sockets[1].open();
    assert.deepEqual(page.sockets[1].sent.map(text => JSON.parse(text).op), ["ready", "prompt"]);
  },
  async "waking the phone reconnects at once"() {
    const page = load();
    page.sockets[0].open();
    page.listeners.visibilitychange();
    page.send({ op: "prompt", data: "awake" });
    assert.deepEqual(page.sockets[0].sent, []);
    page.timers[0].run();
    await new Promise(resolve => setImmediate(resolve));
    page.sockets[1].open();
    assert.equal(page.sockets[1].sent.length, 2);
  },
  "copy uses this device's clipboard"() {
    const page = load();
    page.sockets[0].open();
    page.send({ op: "copy", data: "text" });
    assert.deepEqual(page.copied, ["text"]);
    assert.deepEqual(page.sockets[0].sent, []);
  },
  async "an expired sign-in goes back to the password page"() {
    const page = load({ signedOut: true });
    page.sockets[0].drop();
    page.timers[0].run();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(page.moved, ["/login"]);
  },
};

(async () => {
  let failed = 0;
  for (const [name, test] of Object.entries(tests)) {
    try { await test(); } catch (error) { failed++; console.log("FAIL", name, error.message); }
  }
  console.log(`${Object.keys(tests).length - failed}/${Object.keys(tests).length} passed`);
  process.exit(failed ? 1 : 0);
})();
