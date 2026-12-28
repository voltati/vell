"use strict";

// Usage in View2. Daily counts are unrounded, including cache reads within input.
const { openUsage, drawUsage } = (() => {
  const tabs = { overview: "Overview", activity: "Tokens", "model-usage": "Models", costs: "Costs", limits: "Limits" };
  const names = ["New input", "Cached input", "Output"];
  const colors = ["var(--accent)", "var(--violet)", "var(--green)"];
  const rates = new Map();
  let active = "overview", period = 7, lastPage, selectedModel = "";
  const number = n => n.toLocaleString("en-US");
  const percent = (n, total) => total ? (100 * n / total).toFixed(1) + "%" : "—";
  const money = n => n > 0 && n < .0001 ? "<$0.0001" : n.toLocaleString("en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: n < 1 ? 4 : 2
  });
  const note = text => el("p", { className: "u-note", textContent: text });
  const title = text => el("h3", { textContent: text });
  const stats = items => el("dl", {}, ...items.map(([label, value, detail]) =>
    el("div", {}, el("dt", { textContent: label }), el("dd", { textContent: value, title: detail || value }))));
  const sum = values => values.reduce((a, b) => a + b, 0);
  const counts = row => [row.input - Math.min(row.input, row.cached), Math.min(row.input, row.cached), row.output];
  const key = row => JSON.stringify([row.agent, row.model]);
  const modelName = row => row.model || "Unknown";
  const dot = color => {
    const node = el("i", { className: "dot" });
    node.style.background = color;
    return node;
  };
  function breakdown(values, format) {
    const total = sum(values);
    let angle = 0;
    const stops = values.map((value, i) => {
      const start = angle;
      angle += total ? value / total * 360 : 0;
      return colors[i] + " " + start + "deg " + angle + "deg";
    });
    const ring = el("div", { className: "u-ring", ariaHidden: "true" });
    if (total) ring.style.background = "conic-gradient(" + stops.join(",") + ")";
    return el("div", { className: "u-mix" }, ring, el("div", {}, ...values.map((value, i) =>
      el("div", { className: "u-split" }, el("span", {}, dot(colors[i]), names[i]),
        el("strong", { textContent: format(value) }), el("small", { textContent: percent(value, total) })))));
  }

  function show(id) {
    active = id;
    for (const tab of $("usage-nav").children) {
      const selected = tab.dataset.pageId === id;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      $(tab.dataset.pageId).hidden = !selected;
    }
    $("tokens").scrollTop = 0;
    $("period").hidden = id === "limits";
    $("usage-source").textContent = id === "limits" ? "Current provider reports. Reset times are independent of log history."
      : id === "costs" ? "Estimates only. Rates are kept until you quit Vell."
      : "Local Claude Code and Codex logs · All projects · Includes today";
  }
  for (const [id,label] of Object.entries(tabs)) {
    const button = el("button", { id: "tab-" + id, role: "tab", type: "button", textContent: label, onclick: () => { show(id); button.focus({preventScroll:true}); } });
    button.dataset.pageId = id;
    button.setAttribute("aria-controls", id);
    $(id).setAttribute("role", "tabpanel");
    $(id).setAttribute("aria-labelledby", button.id);
    $(id).tabIndex = 0;
    $("usage-nav").append(button);
  }
  $("usage-nav").onkeydown = event => {
    const ids = Object.keys(tabs);
    const index = ids.indexOf(active);
    const to = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: ids.length - 1 }[event.key];
    if (to == null) return;
    event.preventDefault();
    show(ids[(to + ids.length) % ids.length]);
    $("tab-" + active).focus({preventScroll:true});
  };
  function request(refresh = false) {
    for (const b of $("period").children) b.setAttribute("aria-pressed", String(+b.dataset.days === period));
    send("usagePage", { days: period, refresh });
  }
  for (const b of $("period").children) b.onclick = () => { period = +b.dataset.days; request(); };
  $("usage-close").onclick = () => $("usage").close();
  $("usage-refresh").onclick = () => request(true);
  function openUsage() {
    show(active);
    if (!$("usage").open) $("usage").showModal();
    $("tab-" + active).focus({preventScroll:true});
    request();
  }

  function limits(accounts) {
    $("limits").replaceChildren(...accounts.map(account => el("section", {},
      el("h3", {}, agentName(account.agent), el("small", { textContent: [account.plan, account.note].filter(Boolean).join(" · ") })),
      ...account.limits.map(limit => {
        const bar = el("div", { className: limit.left <= 10 ? "bar low" : "bar" }, el("i"));
        bar.firstChild.style.width = limit.left + "%";
        const detail = [limit.resets, limit.time_left >= 0 ? limit.time_left + "% of time left" : ""].filter(Boolean);
        return el("div", { className: "limit" }, el("span", { textContent: limit.label }), bar,
          el("strong", { textContent: limit.left + "% left" }),
          el("small", { textContent: detail.join(" · ") }));
      }))));
    if (!accounts.length) $("limits").append(note("No provider limits reported. Refresh after signing in to a provider."));
  }

  function daily(page, totals) {
    const peak = Math.max(...totals);
    const axis = el("span", { className: "said" });
    const bars = page.bars.map((bar,i) => {
      const text = bar.label + " · " + number(totals[i]) + " tokens";
      const day = el("div", { className: "day", role: "listitem", tabIndex: 0, ariaLabel: text, title: text });
      for (const part of bar.parts) {
        const n = sum(bar.rows.filter(r => r.agent === part.agent).map(r => r.input + r.output));
        const column = el("i", { className: part.agent });
        column.style.height = 100 * n / peak + "%";
        day.append(column);
      }
      day.onmouseenter = day.onfocus = () => { axis.textContent = text; };
      return day;
    });
    axis.textContent = "Peak · " + number(peak);
    return [title("Daily tokens"), el("div", { className: "days", role: "list", ariaLabel: "Tokens per day" }, ...bars),
      el("p", { className: "axis" }, page.bars[0].label, axis, "Today"),
      el("ul", { className: "legend" }, ...page.agents.map(row => el("li", {},
        el("i", { className: "dot " + row.agent }), agentName(row.agent), el("small", { textContent: row.tokens + " · " + row.share + "%" }))))];
  }

  function table(headers, rows) {
    return el("table", {}, el("thead", {}, el("tr", {}, ...headers.map(textContent => el("th", { textContent })))),
      el("tbody", {}, ...rows.map(cells => el("tr", {}, ...cells.map(value => el("td", {}, value))))));
  }
  function modelsReport(models,total) {
    $("model-usage").replaceChildren(title("Token share by model"), ...models.map(model => {
      const n = sum(model.values);
      const bar = el("div", { className: "bar" }, el("i", { className: model.agent }));
      bar.firstChild.style.width = n / total * 100 + "%";
      return el("div", { className: "u-rank" }, el("div", { className: "u-split" },
        el("span", {}, modelName(model), el("small", { textContent: " · " + agentName(model.agent) })),
        el("strong", { textContent: number(n) }), el("small", { textContent: percent(n,total) })), bar);
    }), title("Token breakdown"), table(["Model", ...names], models.map(m => [modelName(m), ...m.values.map(number)])));
  }

  function calculator(models) {
    const select = el("select", { ariaLabel: "Model for cost estimate" });
    for (const m of models) select.add(new Option(agentName(m.agent) + " · " + modelName(m),key(m)));
    select.add(new Option("Custom scenario","custom"));
    if (![...select.options].some(o => o.value === selectedModel)) selectedModel = select.options[0].value;
    select.value = selectedModel;
    const form = el("div", { className: "u-form" });
    const result = el("div", { className: "u-result", ariaLive: "polite" });
    function populate() {
      selectedModel = select.value;
      const model = models.find(m => key(m) === selectedModel);
      const values = model?.values || [0,0,0];
      const saved = rates.get(selectedModel) || ["","",""];
      const field = (label,value,step) => el("input", { type:"number", min:"0", step, value:String(value),
        ariaLabel:label, placeholder:"—", oninput:calculate });
      const tokens = names.map((name,i) => field(name + " tokens",values[i],"1"));
      const prices = names.map((name,i) => field(name + " USD per million",saved[i],"any"));
      const parts = names.map(() => el("span", { className:"u-part" }));
      function calculate() {
        rates.set(selectedModel,prices.map(p => p.value));
        const amounts = tokens.map((t,i) => {
          const price = prices[i];
          if (!Number.isSafeInteger(t.valueAsNumber) || !t.validity.valid || !price.validity.valid) return NaN;
          return t.valueAsNumber === 0 ? 0 : t.valueAsNumber / 1e6 * price.valueAsNumber;
        });
        amounts.forEach((v,i) => { parts[i].textContent = Number.isFinite(v) ? money(v) : "—"; });
        const total = sum(amounts);
        const changed = tokens.some((t,i) => t.valueAsNumber !== values[i]);
        if (!Number.isFinite(total)) {
          result.replaceChildren(note("Enter nonnegative token counts and a rate for each used category. Use 0 for free tokens."));
          return;
        }
        result.replaceChildren(stats([[changed || !model ? "Scenario" : period + "-day estimate", money(total)],
          ["Total tokens",number(sum(tokens.map(t => t.valueAsNumber)))]]), breakdown(amounts,money));
      }
      const reset = el("button", { type:"button",className:"outline",textContent:model ? "Restore log counts" : "Clear counts",
        onclick:() => { tokens.forEach((t,i) => { t.value = String(values[i]); }); calculate(); } });
      form.replaceChildren(...["Category","Tokens","USD / 1M","Estimate"].map(textContent => el("small",{textContent})),
        ...names.flatMap((name,i) => [el("span",{},dot(colors[i]),name),tokens[i],prices[i],parts[i]]));
      $("costs").replaceChildren(title("Cost calculator"),select,
        note("Enter your model’s rates per million tokens. Edit counts to try a scenario. Cache writes count as new input. Subscription fees are excluded."),
        form,reset,result);
      calculate();
    }
    select.onchange = populate;
    populate();
  }

  function drawUsage(page) {
    if (page.days !== period) return;
    limits(page.accounts);
    $("usage-refresh").disabled = page.loading;
    if (page.loading && lastPage?.days === period && lastPage.bars.length) return;
    // Quota updates arrive separately. Keep the calculator intact when only a limit changes.
    const fingerprint = JSON.stringify([page.days,page.failed,page.loading,page.bars]);
    if (lastPage?.fingerprint === fingerprint) return;
    lastPage = { ...page, fingerprint };
    const rows = page.bars.flatMap(b => b.rows);
    const groups = new Map();
    for (const row of rows) {
      const id = key(row);
      if (!groups.has(id)) groups.set(id,{agent:row.agent,model:row.model,values:[0,0,0]});
      counts(row).forEach((n,i) => { groups.get(id).values[i] += n; });
    }
    const models = [...groups.values()].sort((a,b) => sum(b.values) - sum(a.values));
    if (page.failed || !rows.length) {
      const message = page.failed ? "Could not read the logs. Try refreshing." : page.loading ? "Reading local logs…" : "No tokens recorded in this period.";
      for (const id of ["overview","activity","model-usage"]) $(id).replaceChildren(note(message));
      if (page.loading) $("costs").replaceChildren(note(message));
      else calculator([]);
      return;
    }
    const mix = names.map((_,i) => sum(models.map(m => m.values[i])));
    const total = sum(mix);
    const totals = page.bars.map(bar => sum(bar.rows.map(r => r.input + r.output)));
    const activeDays = totals.filter(Boolean).length;
    $("overview").replaceChildren(stats(page.figures.map((f,i) => [f.label, f.value,number([total,...mix][i])])),
      ...daily(page,totals), stats([["Active days",activeDays + " / " + period],["Daily average",number(Math.round(total / period))],
      ["Cache read share",percent(mix[1],mix[0]+mix[1])],["Models",String(models.length)]]));
    $("activity").replaceChildren(title("Token mix"), breakdown(mix,number), title("Daily totals"),
      table(["Day", ...names],page.bars.map(bar => [bar.label,...names.map((_,i) => number(sum(bar.rows.map(r => counts(r)[i]))))]).reverse()));
    modelsReport(models,total);
    calculator(models);
  }
  show(active);
  return { openUsage, drawUsage };
})();
