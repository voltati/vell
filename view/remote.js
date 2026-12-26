/* In a browser there is no desktop bridge: talk to web.c over a WebSocket instead. */
(() => {
  if (window.webkit?.messageHandlers?.blood) return;
  const limit = 4 * 1024 * 1024;
  const queue = [];
  let socket, connectedBefore = false, chat = "";
  const tell = data => window.receive?.({ kind: "notice", data });

  function post(message) {
    if (message.op === "copy") { navigator.clipboard?.writeText(message.data); return; }
    // Name the chat on this screen: the PC may have switched since.
    const text = JSON.stringify(chat ? { chat, ...message } : message);
    if (new TextEncoder().encode(text).length >= limit) {
      tell("That is too large to send from here (over 4 MB).");
      return;
    }
    if (socket.readyState === WebSocket.OPEN) socket.send(text);
    else queue.push(text);
  }

  function connect() {
    socket = new WebSocket((location.protocol === "http:" ? "ws://" : "wss://") + location.host + "/bridge");
    socket.onopen = () => {
      // After a gap the screen may be stale, so ask for everything again.
      if (connectedBefore) socket.send('{"op":"ready"}');
      connectedBefore = true;
      for (const text of queue.splice(0)) socket.send(text);
    };
    socket.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.kind === "state") chat = JSON.parse(message.data).selected || "";
      window.receive?.(message);
    };
    socket.onclose = () => {
      tell("Reconnecting…");
      setTimeout(async () => {
        try {
          const probe = await fetch("/remote.js", { redirect: "manual" });
          if (probe.type === "opaqueredirect") { location.replace("/login"); return; }
        } catch { /* offline: keep trying */ }
        connect();
      }, 2000);
    };
  }

  // A phone that slept may hold a connection that only looks open.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && socket.readyState === WebSocket.OPEN) socket.close();
  });

  window.webkit = { messageHandlers: { blood: { postMessage: post } } };
  document.body.classList.add("remote");
  connect();
})();
