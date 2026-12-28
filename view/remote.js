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
      if (connectedBefore) socket.send('{"op":"ready","fills_gaps":true}');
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

  // A phone gets one header row and one composer row; the other controls wait behind +.
  function phoneLayout() {
    const narrow = window.matchMedia?.("(max-width: 640px)");
    if (!narrow) return;
    const byId = id => document.getElementById(id);
    const form = byId("prompt"), text = byId("prompt-text"), wrap = form.parentElement;
    const more = document.createElement("button");
    more.type = "button";
    more.id = "phone-more";
    more.textContent = "+";
    more.setAttribute("aria-label", "Agent, model and attachments");
    const open = on => {
      wrap.classList.toggle("options-open", on);
      more.setAttribute("aria-expanded", String(on));
    };
    more.onclick = () => open(!wrap.classList.contains("options-open"));
    byId("conversation").addEventListener("click", () => open(false));
    const moved = [byId("conversation-title"), byId("chat-menu"), byId("stop"), byId("send"), byId("attach-image")]
      .map(node => ({ node, home: node.parentElement, next: node.nextSibling }));
    const placeholder = text.placeholder, rows = text.rows;
    const apply = () => {
      const phone = narrow.matches;
      document.body.classList.toggle("phone", phone);
      text.placeholder = phone ? "Message" : placeholder;
      text.rows = phone ? 1 : rows;
      open(false);
      if (phone) {
        const header = document.querySelector("header.top");
        header.append(moved[0].node, moved[1].node);
        form.prepend(more);
        form.append(moved[4].node, moved[2].node, moved[3].node);
      } else {
        more.remove();
        for (const { node, home, next } of [...moved].reverse()) home.insertBefore(node, next);
      }
    };
    narrow.addEventListener("change", apply);
    apply();
  }

  window.webkit = { messageHandlers: { blood: { postMessage: post } } };
  document.body.classList.add("remote");
  phoneLayout();
  connect();
})();
