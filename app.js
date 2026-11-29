/* App shell: state, persistence, views and the insight-to-action workflow. */
(function () {
  "use strict";

  const A = window.Analytics;
  const KEY = "risa_sponsor_state_v1";
  const DATA_TABLES = [
    ["targets", "Targets"], ["campaigns", "Campaigns"], ["brands", "Brands"],
    ["contacts", "Contacts"], ["interactions", "Interactions"],
    ["qualifications", "Qualifications"], ["opportunities", "Opportunities"],
    ["opportunityHistory", "Opportunity history"], ["activations", "Activations"],
    ["fieldGuide", "Field guide"],
  ];

  let state;
  let analytics;
  let copilot;
  let currentView = "overview";
  let dataTable = "opportunityHistory";
  let dataSearch = "";
  let demoRunning = false;

  /* ---------------- State ---------------- */

  function defaultState() {
    const budgetDefaults = {
      SC01: 40000, SC02: 75000, SC03: 40000,
      SC04: 75000, SC05: 100000, SC06: 25000,
    };
    const overrides = { campaigns: {}, opportunities: {} };
    Object.entries(budgetDefaults).forEach(([id, budgetAssumption]) => {
      overrides.campaigns[id] = { budgetAssumption };
    });
    return {
      data: JSON.parse(JSON.stringify(window.SOURCE_DATA)),
      asOf: "2025-04-20",
      assumptions: {
        collectionRate: 0.85,
        targetCash: 3570000,
        benchmarks: {
          prospectToEngaged: 0.30,
          engagedToQualified: 0.75,
          qualifiedToOpp: 0.80,
          oppToConfirm: 0.70,
        },
      },
      overrides,
      tasks: [
        { id: "TASK-001", title: "Send tiered proposal to Cedar Pantry", owner: "Riya Kapoor", due: "2026-03-28", campaign: "Warm Partner Introductions", priority: "High", status: "open", note: "Seeded example task." },
        { id: "TASK-002", title: "Brief 10 alumni on warm-intro script", owner: "Nisha Rao", due: "2026-03-14", campaign: "Creator Network Referrals", priority: "Medium", status: "open", note: "Seeded example task." },
        { id: "TASK-003", title: "Publish 2026 sponsor menu tiers", owner: "Kabir Shah", due: "2026-03-07", campaign: "Partner Interest Form", priority: "Medium", status: "done", note: "Seeded example task." },
      ],
      chat: [],
      copilotMemory: null,
      view: "dashboard",
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      const saved = JSON.parse(raw);
      const base = defaultState();
      if (!saved.data || !saved.data.meta) return base;
      const viewMap = { overview: "dashboard", campaigns: "manage", pipeline: "manage", tasks: "manage", data: "manage" };
      const restoredView = viewMap[saved.view] || (["dashboard", "manage", "copilot"].includes(saved.view) ? saved.view : "dashboard");
      return {
        ...base,
        ...saved,
        view: restoredView,
        data: saved.data,
        assumptions: {
          ...base.assumptions,
          ...(saved.assumptions || {}),
          benchmarks: { ...base.assumptions.benchmarks, ...((saved.assumptions || {}).benchmarks || {}) },
        },
        overrides: {
          campaigns: { ...base.overrides.campaigns, ...((saved.overrides || {}).campaigns || {}) },
          opportunities: { ...((saved.overrides || {}).opportunities || {}) },
        },
        tasks: Array.isArray(saved.tasks) ? saved.tasks : base.tasks,
        chat: Array.isArray(saved.chat) ? saved.chat : [],
      };
    } catch (e) {
      console.warn("Could not restore state; starting fresh.", e);
      return defaultState();
    }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { console.warn("Save failed", e); }
  }

  function recompute() {
    analytics = A.compute(state);
    render();
    renderFloatingChat(analytics);
  }

  /* ---------------- Helpers ---------------- */

  function esc(v) {
    return String(v === undefined || v === null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function markdown(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");
  }

  function toast(message) {
    const el = document.getElementById("toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function setView(view) {
    currentView = view;
    state.view = view;
    save();
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + view));
    const titles = {
      dashboard: "Sponsorship dashboard",
      manage: "Manage the plan",
      copilot: "Copilot",
    };
    document.getElementById("viewTitle").textContent = titles[view] || "Sponsorship dashboard";
    render();
  }

  function kpi(label, value, foot, cls) {
    return '<div class="kpi ' + (cls || "") + '"><div class="kpi-label">' + esc(label) +
      '</div><div class="kpi-value">' + esc(value) + '</div><div class="kpi-foot">' + esc(foot) + '</div></div>';
  }

  function svgTrend(trend) {
    if (!trend.length) return '<div class="note">No confirmed deals by this date.</div>';
    const w = 620, h = 180, padL = 48, padR = 16, padT = 16, padB = 30;
    const max = Math.max(...trend.map((p) => p.cumulative), 1);
    const x = (i) => padL + (i * (w - padL - padR)) / Math.max(1, trend.length - 1);
    const y = (v) => h - padB - (v / max) * (h - padT - padB);
    const pts = trend.map((p, i) => x(i) + "," + y(p.cumulative)).join(" ");
    const area = padL + "," + (h - padB) + " " + pts + " " + x(trend.length - 1) + "," + (h - padB);
    const grid = [0, .25, .5, .75, 1].map((f) => {
      const gy = h - padB - f * (h - padT - padB);
      return '<line x1="' + padL + '" y1="' + gy + '" x2="' + (w - padR) + '" y2="' + gy + '" stroke="#e8eef4"/>' +
        '<text x="' + (padL - 7) + '" y="' + (gy + 3) + '" text-anchor="end" font-size="9" fill="#70849a">' + A.fmtMoney(max * f) + '</text>';
    }).join("");
    const labels = trend.map((p, i) => '<text x="' + x(i) + '" y="' + (h - 9) + '" text-anchor="middle" font-size="9" fill="#70849a">' + esc(p.month.slice(2)) + '</text>').join("");
    const dots = trend.map((p, i) => '<circle cx="' + x(i) + '" cy="' + y(p.cumulative) + '" r="3.5" fill="#0f9d8a"><title>' + esc(p.month) + ": " + A.fmtFull(p.cumulative) + '</title></circle>').join("");
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Cumulative confirmed value by month">' +
      '<defs><linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0f9d8a" stop-opacity=".28"/><stop offset="100%" stop-color="#0f9d8a" stop-opacity="0"/></linearGradient></defs>' +
      grid + '<polygon points="' + area + '" fill="url(#trendFill)"/>' +
      '<polyline points="' + pts + '" fill="none" stroke="#0f9d8a" stroke-width="2.5" stroke-linejoin="round"/>' +
      dots + labels + '</svg>';
  }

  /* ---------------- Visual helpers ---------------- */

  function funnelDiagram(m) {
    const stages = [
      ["Prospects", m.prospects, "#e8f7f3", "#0e9382"],
      ["Qualified", m.qualifiedBrands, "#ebf2fd", "#3f72ce"],
      ["Opportunities", m.opportunities, "#fff3e6", "#d9822b"],
      ["Confirmed", m.confirmedDeals, "#f2eefc", "#7659c9"],
    ];
    const max = Math.max(...stages.map((s) => s[1]), 1);
    return stages.map((s, i) => {
      const rate = i ? Math.round((s[1] / stages[i - 1][1]) * 100) + "% of previous" : "entry point";
      return '<div class="viz-row"><div class="viz-label">' + esc(s[0]) +
        '<span class="viz-rate">' + rate + '</span></div>' +
        '<div class="viz-track"><div class="viz-fill" style="width:' + Math.max(5, (s[1] / max) * 100) +
        '%;background:' + s[2] + ';border-left:4px solid ' + s[3] + '"></div></div>' +
        '<div class="viz-value">' + s[1] + '</div></div>';
    }).join("");
  }

  function channelDiagram(warm, cold) {
    const metrics = [
      ["Interactions", warm.interactions, cold.interactions, (v) => A.fmtFull(v)],
      ["Opportunities", warm.opportunities, cold.opportunities, (v) => String(v)],
      ["Confirmed", warm.confirmed, cold.confirmed, (v) => String(v)],
      ["Reported cash", warm.reportedCash, cold.reportedCash, (v) => A.fmtMoney(v)],
    ];
    return '<div class="channel-table"><div class="channel-head"><span></span><b>Warm / inbound</b><b>Cold</b></div>' +
      metrics.map(([label, wv, cv, fmt]) => {
        const max = Math.max(wv, cv, 1);
        return '<div class="channel-row"><span class="channel-label">' + esc(label) + '</span>' +
          '<div class="mini-track"><div class="mini-fill warm" style="width:' + Math.max(3, (wv / max) * 100) + '%"></div><em>' + fmt(wv) + '</em></div>' +
          '<div class="mini-track"><div class="mini-fill cold" style="width:' + Math.max(3, (cv / max) * 100) + '%"></div><em>' + fmt(cv) + '</em></div></div>';
      }).join("") + '</div>';
  }

  function targetDiagram(m) {
    const deals = m.target ? m.target.deals : 0;
    const cash = m.cashTarget || 0;
    const rows = [
      ["Confirmed deals", m.confirmedDeals, deals, m.confirmedDeals + " / " + deals + " target"],
      ["Modeled cash", m.modeledCash, cash, A.fmtMoney(m.modeledCash) + " / " + A.fmtMoney(cash) + " target"],
    ];
    return rows.map(([label, value, goal, note]) => {
      const pct = goal > 0 ? Math.min(100, (value / goal) * 100) : 0;
      return '<div class="target-row"><div class="target-top"><b>' + esc(label) + '</b><span>' + esc(note) + '</span></div>' +
        '<div class="target-track"><div class="target-fill" style="width:' + pct + '%"></div></div></div>';
    }).join("");
  }

  function diagnosisBanner(m) {
    const b = m.bottleneck;
    const warm = m.groupMetrics.warm_or_inbound;
    const share = m.reportedCash > 0 ? warm.reportedCash / m.reportedCash : 0;
    const gapLine = b && b.deficit > 0
      ? "Largest funnel gap: <b>" + esc(b.name) + "</b> at " + A.fmtPct(b.actual) +
        " vs " + A.fmtPct(b.benchmark) + " benchmark."
      : "All funnel stages meet or beat their benchmark at this snapshot.";
    const cashLine = m.reportedCash > 0
      ? "Warm/inbound produced <b>" + A.fmtPct(share) + "</b> of reported confirmed value."
      : "No confirmed value has been recorded by this date.";
    return '<div class="diagnosis"><div class="diagnosis-icon">✦</div><div>' +
      '<div class="diagnosis-title">Executive read</div>' +
      '<div class="diagnosis-text">' + gapLine + " " + cashLine + '</div></div></div>';
  }

  function rateHealth(m) {
    return '<div class="health-grid">' + (m.rates || []).map((r) => {
      const gap = r.actual - r.benchmark;
      const cls = gap < 0 ? "below" : "ok";
      return '<div class="health-item ' + cls + '"><span>' + esc(r.name) + '</span>' +
        '<strong>' + A.fmtPct(r.actual) + '</strong>' +
        '<small>bench ' + A.fmtPct(r.benchmark) + " · " + (gap < 0 ? "−" : "+") + A.fmtPct(Math.abs(gap)) + '</small></div>';
    }).join("") + '</div>';
  }

  function campaignBars(m) {
    const rows = m.campaignMetrics.slice()
      .sort((a, b) => b.reportedCash - a.reportedCash || b.opportunities - a.opportunities)
      .slice(0, 6);
    const max = Math.max(...rows.map((r) => r.reportedCash), 1);
    return rows.map((r) =>
      '<div class="campaign-row"><div class="campaign-name">' + esc(r.name) +
      '<span>' + r.confirmed + ' confirmed · ' + r.opportunities + ' opps</span></div>' +
      '<div class="campaign-track"><div class="campaign-fill" style="width:' +
      Math.max(2, (r.reportedCash / max) * 100) + '%"></div></div>' +
      '<div class="campaign-value">' + A.fmtMoney(r.reportedCash) + '</div></div>').join("");
  }

  /* ---------------- Views ---------------- */

  /* ---------------- Simple views ---------------- */

  function renderDashboard(m) {
    const warm = m.groupMetrics.warm_or_inbound;
    const cold = m.groupMetrics.cold;
    document.getElementById("view-dashboard").innerHTML =
      '<div class="kpi-grid">' +
      kpi("Reported cash", A.fmtMoney(m.reportedCash), m.confirmedDeals + " confirmed opportunities") +
      kpi("Modeled cash", A.fmtMoney(m.modeledCash), "at " + A.fmtPct(m.collectionRate) + " collection") +
      kpi("Deals vs goal", m.confirmedDeals + " / " + (m.target ? m.target.deals : "—"), m.dealTargetGap + " more needed") +
      kpi("Open pipeline", A.fmtMoney(m.openPipelineValue), m.openPipelineCount + " open deals") +
      '</div>' +
      diagnosisBanner(m) +
      '<div class="grid-2">' +
      '<div class="card"><div class="card-title">Acquisition funnel</div>' + funnelDiagram(m) +
      '<div class="note" style="margin-top:10px">' + m.qualifiedNoOpp + ' qualified brands still have no opportunity.</div></div>' +
      '<div class="card"><div class="card-title">Progress to target</div>' + targetDiagram(m) +
      '<div class="note" style="margin-top:12px">Cash gap: <b>' + A.fmtMoney(m.cashTargetGap) + '</b>. Deals gap: <b>' + m.dealTargetGap + '</b>.</div></div>' +
      '</div>' +
      '<div class="grid-2">' +
      '<div class="card"><div class="card-title">Warm vs cold — where cash comes from</div>' + channelDiagram(warm, cold) +
      '<div class="note" style="margin-top:10px">' + A.fmtPct(warm.oppToConfirm) + ' vs ' + A.fmtPct(cold.oppToConfirm) + ' opp→confirm. Channel link is observational.</div></div>' +
      '<div class="card"><div class="card-title">Cumulative confirmed value</div>' +
      '<div class="chart-wrap">' + svgTrend(m.trend) + '</div>' +
      '<div class="note">Reported INR by confirmation month, as of ' + esc(m.asOf) + '.</div></div>' +
      '</div>' +
      '<div class="grid-2">' +
      '<div class="card"><div class="card-title">Conversion health</div>' + rateHealth(m) +
      '<div class="note" style="margin-top:10px">Dots compare the current funnel rate with the editable planning benchmark.</div></div>' +
      '<div class="card"><div class="card-title">Cash by campaign</div>' + campaignBars(m) +
      '<div class="note" style="margin-top:10px">Top six campaigns by reported confirmed value.</div></div>' +
      '</div>' +
      '<div class="card"><div class="card-title">Next best action</div>' +
      '<p>Close the <b>' + m.openPipelineCount + '</b> open deals worth <b>' + A.fmtMoney(m.openPipelineValue) + '</b>, then scale warm introductions. Cash gap to stretch: <b>' + A.fmtMoney(m.cashTargetGap) + '</b>.</p>' +
      '<button class="primary-btn" id="dashAsk">Ask the copilot why</button></div>';
    document.getElementById("dashAsk").addEventListener("click", () => setView("copilot"));
  }

  function renderManage(m) {
    const stages = ["prospecting", "contacted", "proposal_sent", "negotiating", "partner_confirmed", "lost", "withdrawn"];
    const campaignRows = m.campaignMetrics.map((c) =>
      '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.channel) + '</td><td class="num">' + c.opportunities + '</td>' +
      '<td class="num">' + c.confirmed + '</td><td class="num">' + A.fmtMoney(c.reportedCash) + '</td>' +
      '<td class="num"><input class="cell-input num-input" type="number" min="0" step="1000" data-budget="' + esc(c.id) + '" value="' + c.budget + '"></td></tr>').join("");
    const oppRows = m.oppView.slice().sort((a, b) => b.proposed_value_inr - a.proposed_value_inr).map((o) =>
      '<tr><td>' + esc(o.brand_name) + '</td><td>' + esc(o.originating_campaign_name) + '</td>' +
      '<td><select class="cell-input" data-stage="' + esc(o.opportunity_id) + '">' +
      stages.map((s) => '<option value="' + s + '"' + (s === o.stage ? " selected" : "") + '>' + s + '</option>').join("") + '</select></td>' +
      '<td class="num"><input class="cell-input num-input" type="number" min="0" step="5000" data-proposed="' + esc(o.opportunity_id) + '" value="' + o.proposed_value_inr + '"></td>' +
      '<td class="num">' + A.fmtFull(o.confirmed_value_inr) + '</td></tr>').join("");
    const taskRows = state.tasks.map((t) =>
      '<tr class="' + (t.status === "done" ? "done" : "") + '"><td>' + esc(t.title) + '</td><td>' + esc(t.owner) + '</td>' +
      '<td>' + esc(t.due) + '</td><td>' + esc(t.status) + '</td>' +
      '<td><button class="ghost-btn small" data-toggle="' + esc(t.id) + '">' + (t.status === "done" ? "Reopen" : "Done") + '</button> ' +
      '<button class="ghost-btn small" data-delete="' + esc(t.id) + '">Delete</button></td></tr>').join("");
    const owners = ["Riya Kapoor", "Nisha Rao", "Meera Iyer", "Kabir Shah", "Dev Malhotra"];
    const a = state.assumptions;

    document.getElementById("view-manage").innerHTML =
      '<details class="section" open><summary>Campaign budgets <span>edit to recalculate</span></summary>' +
      '<div class="table-wrap"><table><thead><tr><th>Campaign</th><th>Channel</th><th class="num">Opps</th><th class="num">Conf.</th><th class="num">Cash</th><th class="num">Budget ₹</th></tr></thead><tbody>' + campaignRows + '</tbody></table></div></details>' +
      '<details class="section"><summary>Tasks <span>' + m.openTasks + ' open</span></summary>' +
      '<form class="task-form" id="taskForm">' +
      '<input name="title" placeholder="New task" required>' +
      '<select name="owner">' + owners.map((o) => '<option>' + o + '</option>').join("") + '</select>' +
      '<input name="due" type="date" value="2026-04-05" required>' +
      '<select name="campaign">' + state.data.campaigns.map((c) => '<option>' + esc(c.campaign_name) + '</option>').join("") + '</select>' +
      '<select name="priority"><option>High</option><option selected>Medium</option><option>Low</option></select>' +
      '<button class="primary-btn" type="submit">Add</button></form>' +
      '<div class="table-wrap"><table><thead><tr><th>Task</th><th>Owner</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>' + taskRows + '</tbody></table></div></details>' +
      '<details class="section"><summary>Pipeline <span>' + m.opportunities + ' opportunities — edit stage or value</span></summary>' +
      '<div class="table-wrap"><table><thead><tr><th>Brand</th><th>Origin</th><th>Stage</th><th class="num">Proposed ₹</th><th class="num">Confirmed ₹</th></tr></thead><tbody>' + oppRows + '</tbody></table></div></details>' +
      '<details class="section"><summary>Data & assumptions <span>source tables, import/export, planning inputs</span></summary>' +
      '<div class="data-toolbar"><select id="dataTable">' + DATA_TABLES.map(([k, l]) => '<option value="' + k + '"' + (k === dataTable ? " selected" : "") + '>' + l + ' (' + (state.data[k] || []).length + ')</option>').join("") + '</select>' +
      '<input id="dataSearch" placeholder="Search rows" value="' + esc(dataSearch) + '">' +
      '<button class="ghost-btn small" id="downloadData">Download JSON</button>' +
      '<label class="ghost-btn small">Load JSON<input id="loadData" type="file" accept="application/json" hidden></label></div>' +
      '<div class="fields"><label>Collection rate % <input id="collectionRate" type="number" min="0" max="100" value="' + Math.round(a.collectionRate * 100) + '"></label>' +
      '<label>Cash target ₹ <input id="targetCash" type="number" min="0" step="100000" value="' + a.targetCash + '"></label>' +
      Object.entries(a.benchmarks).map(([k, v]) => '<label>' + esc(k.replace(/([A-Z])/g, " $1")) + ' % <input data-bench="' + k + '" type="number" min="0" max="100" value="' + Math.round(v * 100) + '"></label>').join("") + '</div>' +
      '<div id="dataPreview"></div></details>';

    /* Shared bindings */
    document.querySelectorAll("[data-budget]").forEach((input) => input.addEventListener("change", () => {
      const id = input.dataset.budget;
      state.overrides.campaigns[id] = state.overrides.campaigns[id] || {};
      state.overrides.campaigns[id].budgetAssumption = Math.max(0, Number(input.value) || 0);
      save(); recompute(); toast("Budget updated.");
    }));
    function updateOverride(id, patch) {
      const ov = state.overrides.opportunities[id] || {};
      const current = analytics.oppView.find((o) => o.opportunity_id === id) || {};
      state.overrides.opportunities[id] = {
        stage: patch.stage !== undefined ? patch.stage : (ov.stage || current.stage),
        proposedValue: patch.proposedValue !== undefined ? patch.proposedValue : (ov.proposedValue !== undefined ? ov.proposedValue : current.proposed_value_inr),
        confirmedValue: ov.confirmedValue,
        effectiveAt: state.asOf + "T23:59:59",
        ownerName: current.owner_name,
      };
      save(); recompute();
    }
    document.querySelectorAll("[data-stage]").forEach((sel) => sel.addEventListener("change", () => {
      const id = sel.dataset.stage;
      const proposed = Number(document.querySelector('[data-proposed="' + id + '"]').value) || 0;
      updateOverride(id, { stage: sel.value, proposedValue: proposed });
      toast("Stage changed — analytics updated.");
    }));
    document.querySelectorAll("[data-proposed]").forEach((input) => input.addEventListener("change", () => {
      const id = input.dataset.proposed;
      updateOverride(id, { stage: document.querySelector('[data-stage="' + id + '"]').value, proposedValue: Math.max(0, Number(input.value) || 0) });
      toast("Value changed — analytics updated.");
    }));
    document.getElementById("taskForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = e.target;
      createTask({ title: f.title.value.trim(), owner: f.owner.value, due: f.due.value, campaign: f.campaign.value, priority: f.priority.value, note: "Created in Manage." });
      f.title.value = "";
    });
    document.querySelectorAll("[data-toggle]").forEach((b) => b.addEventListener("click", () => {
      const t = state.tasks.find((x) => x.id === b.dataset.toggle);
      if (t) t.status = t.status === "done" ? "open" : "done";
      save(); recompute();
    }));
    document.querySelectorAll("[data-delete]").forEach((b) => b.addEventListener("click", () => {
      state.tasks = state.tasks.filter((x) => x.id !== b.dataset.delete);
      save(); recompute();
    }));
    document.getElementById("dataTable").addEventListener("change", (e) => { dataTable = e.target.value; dataSearch = ""; renderDataPreview(); });
    document.getElementById("dataSearch").addEventListener("input", (e) => { dataSearch = e.target.value; renderDataPreview(); });
    document.getElementById("downloadData").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = "sponsor_data.json"; link.click();
      URL.revokeObjectURL(url);
    });
    document.getElementById("loadData").addEventListener("change", (e) => {
      const file = e.target.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed.meta || !Array.isArray(parsed.opportunities)) throw new Error("Missing tables");
          state.data = parsed; save(); recompute(); toast("New data loaded — analytics recalculated.");
        } catch (err) { toast("Invalid JSON: " + err.message); }
      };
      reader.readAsText(file);
    });
    document.getElementById("collectionRate").addEventListener("change", (e) => {
      state.assumptions.collectionRate = Math.max(0, Math.min(100, Number(e.target.value) || 0)) / 100;
      save(); recompute();
    });
    document.getElementById("targetCash").addEventListener("change", (e) => {
      state.assumptions.targetCash = Math.max(0, Number(e.target.value) || 0);
      save(); recompute();
    });
    document.querySelectorAll("[data-bench]").forEach((input) => input.addEventListener("change", () => {
      state.assumptions.benchmarks[input.dataset.bench] = Math.max(0, Math.min(100, Number(input.value) || 0)) / 100;
      save(); recompute();
    }));
    renderDataPreview();
  }

  function renderDataPreview() {
    const host = document.getElementById("dataPreview");
    if (!host) return;
    const rows = state.data[dataTable] || [];
    const q = dataSearch.toLowerCase();
    const filtered = q ? rows.filter((r) => Object.values(r).some((v) => String(v || "").toLowerCase().includes(q))) : rows;
    const cols = filtered.length ? Object.keys(filtered[0]) : (rows.length ? Object.keys(rows[0]) : []);
    host.innerHTML = '<div class="table-wrap small-table"><table><thead><tr>' + cols.map((c) => '<th>' + esc(c) + '</th>').join("") + '</tr></thead><tbody>' +
      filtered.slice(0, 30).map((r) => '<tr>' + cols.map((c) => '<td>' + esc(r[c]) + '</td>').join("") + '</tr>').join("") +
      '</tbody></table></div><div class="note">Showing 30 of ' + filtered.length + ' rows.</div>';
  }

  function renderOverview(m) {
    const targetDeals = m.target ? m.target.deals : 0;
    const targetQual = m.target ? m.target.qualified : 0;
    const warm = m.groupMetrics.warm_or_inbound;
    const cold = m.groupMetrics.cold;
    const funnelStages = [
      { label: "Prospect brands", value: m.prospects, rate: null },
      { label: "Engaged brands", value: m.engagedBrands, rate: m.engagedBrands / Math.max(1, m.prospects) },
      { label: "Qualified brands", value: m.qualifiedBrands, rate: m.qualifiedBrands / Math.max(1, m.engagedBrands) },
      { label: "Opportunities", value: m.opportunities, rate: m.opportunities / Math.max(1, m.qualifiedBrands) },
      { label: "Confirmed deals", value: m.confirmedDeals, rate: m.confirmedDeals / Math.max(1, m.opportunities) },
    ];
    const funnelHtml = funnelStages.map((s, i) =>
      '<div class="funnel-row"><div class="funnel-label">' + esc(s.label) + '</div>' +
      '<div class="funnel-track"><div class="funnel-fill' + (i > 2 ? " alt" : "") + '" style="width:' +
      Math.max(2, (s.value / Math.max(1, m.prospects)) * 100).toFixed(1) + '%"></div></div>' +
      '<div class="funnel-value">' + s.value + (s.rate !== null ? '<div class="funnel-rate">' + A.fmtPct(s.rate) + '</div>' : '') + '</div></div>'
    ).join("");

    const groups = [
      { name: "Warm / inbound", cls: "warm", data: warm },
      { name: "Cold (email + LinkedIn)", cls: "cold", data: cold },
    ];
    const metricKeys = [
      ["interactions", "Interactions"], ["brands", "Brands"], ["opportunities", "Opportunities"],
      ["confirmed", "Confirmed"], ["reportedCash", "Reported cash"],
    ];
    const channelHtml = metricKeys.map(([key, label]) => {
      const max = Math.max(...groups.map((g) => g.data[key]), 1);
      return '<div style="margin-bottom:9px"><div class="card-sub" style="margin-bottom:4px">' + label + '</div>' +
        groups.map((g) => '<div class="bar-row"><span>' + esc(g.name) + '</span>' +
          '<div class="bar-track"><div class="bar-fill ' + (g.cls === "cold" ? "cold" : "") + '" style="width:' +
          ((g.data[key] / max) * 100).toFixed(1) + '%"></div></div>' +
          '<span class="bar-value">' + (key === "reportedCash" ? A.fmtMoney(g.data[key]) : g.data[key]) + '</span></div>').join("") +
        '</div>';
    }).join("");

    const rateHtml = m.rates.map((r) => {
      const isBottleneck = m.bottleneck && r.name === m.bottleneck.name;
      return '<div class="bar-row"><span>' + esc(r.name) + (isBottleneck ? ' ⚠' : '') + '</span>' +
        '<div class="bar-track"><div class="bar-fill ' + (isBottleneck ? "cold" : "blue") + '" style="width:' +
        Math.min(100, r.actual * 100).toFixed(1) + '%"></div></div>' +
        '<span class="bar-value">' + A.fmtPct(r.actual) + '</span></div>' +
        '<div class="note" style="margin:-5px 0 8px 0">Benchmark ' + A.fmtPct(r.benchmark) + '</div>';
    }).join("");

    document.getElementById("view-overview").innerHTML =
      '<div class="kpi-grid">' +
      kpi("Reported confirmed value", A.fmtMoney(m.reportedCash), m.confirmedDeals + " partner_confirmed opportunities", "") +
      kpi("Modeled cash before fest", A.fmtMoney(m.modeledCash), "at " + A.fmtPct(m.collectionRate) + " collection assumption", "blue") +
      kpi("Confirmed deals", m.confirmedDeals + " / " + targetDeals, m.target ? m.target.version + " goal" : "No active target", m.confirmedDeals >= targetDeals ? "" : "amber") +
      kpi("Qualified brands", m.qualifiedBrands + " / " + targetQual, m.qualifiedNoOpp + " qualified brands have no opportunity", "blue") +
      '</div>' +
      '<div class="grid-2">' +
      '<div class="card"><div class="card-head"><div><div class="card-title">Acquisition funnel</div><div class="card-sub">Distinct brands and opportunities, as of ' + esc(m.asOf) + '</div></div></div>' + funnelHtml +
      '<div class="insight" style="margin-top:14px"><strong>Read-through:</strong> ' + esc(m.prospects) + ' brands produced ' + esc(m.opportunities) +
      ' opportunities and ' + esc(m.confirmedDeals) + ' confirmed deals. Open pipeline is <strong>' + A.fmtMoney(m.openPipelineValue) +
      '</strong> across ' + esc(m.openPipelineCount) + ' deals.</div></div>' +
      '<div class="card"><div class="card-head"><div><div class="card-title">Warm vs cold</div><div class="card-sub">Campaign channel is observational, not causal</div></div></div>' + channelHtml +
      '<div class="insight warn" style="margin-top:8px"><strong>' + A.fmtPct(warm.oppToConfirm) + '</strong> of warm opportunities closed vs <strong>' + A.fmtPct(cold.oppToConfirm) +
      '</strong> for cold. Cold spent ' + esc(cold.interactions) + ' interactions for ' + A.fmtMoney(cold.reportedCash) + '.</div></div>' +
      '</div>' +
      '<div class="grid-2-even">' +
      '<div class="card"><div class="card-head"><div><div class="card-title">Cumulative confirmed value</div><div class="card-sub">Reported INR by confirmation month</div></div></div>' + svgTrend(m.trend) + '</div>' +
      '<div class="card"><div class="card-head"><div><div class="card-title">Conversion health</div><div class="card-sub">Actual vs planning benchmark</div></div></div>' + rateHtml +
      '<div class="insight warn"><strong>Current bottleneck:</strong> ' + esc(m.bottleneck ? m.bottleneck.name : "None") +
      '. Actions are in the Copilot tab; ' + esc(m.openTasks) + ' open tasks are tracked.</div></div>' +
      '</div>';
  }

  function renderCampaigns(m) {
    const rows = m.campaignMetrics.map((c) =>
      '<tr><td><strong>' + esc(c.name) + '</strong><div class="task-meta">' + esc(c.owner) + '</div></td>' +
      '<td><span class="tag ' + (c.group === "warm_or_inbound" ? "warm" : "cold") + '">' + esc(c.channel) + '</span></td>' +
      '<td class="num">' + c.interactions + '</td><td class="num">' + c.brands + '</td>' +
      '<td class="num">' + c.positive + '</td><td class="num">' + c.meetings + '</td>' +
      '<td class="num">' + c.opportunities + '</td><td class="num">' + c.confirmed + '</td>' +
      '<td class="num">' + A.fmtMoney(c.reportedCash) + '</td>' +
      '<td class="num"><input class="cell-input num-input" type="number" min="0" step="1000" data-budget="' + esc(c.id) + '" value="' + c.budget + '"></td>' +
      '<td class="num">' + (c.cashPer1000 === null ? "—" : c.cashPer1000.toFixed(2)) + '</td></tr>'
    ).join("");
    document.getElementById("view-campaigns").innerHTML =
      '<div class="card"><div class="card-head"><div><div class="card-title">Campaign performance</div>' +
      '<div class="card-sub">Budget is a 2026 planning assumption (no spend field in source). Edit it to see cash-efficiency update.</div></div>' +
      '<span class="source-badge">' + m.interactions + ' interactions · ' + m.opportunities + ' opportunities</span></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Campaign</th><th>Channel</th><th class="num">Touches</th><th class="num">Brands</th>' +
      '<th class="num">Positive</th><th class="num">Meetings</th><th class="num">Opps</th><th class="num">Confirmed</th>' +
      '<th class="num">Reported cash</th><th class="num">Plan budget ₹</th><th class="num">Cash / ₹1k</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="insight" style="margin-top:14px"><strong>Decision:</strong> keep cold channels on automation only; move budget and one BD slot into Warm Partner Introductions and Creator Network Referrals. Campaign attribution records a source relationship, not proven causality.</div></div>';

    document.querySelectorAll("[data-budget]").forEach((input) => {
      input.addEventListener("change", () => {
        const id = input.dataset.budget;
        state.overrides.campaigns[id] = state.overrides.campaigns[id] || {};
        state.overrides.campaigns[id].budgetAssumption = Math.max(0, Number(input.value) || 0);
        save(); recompute(); toast("Budget updated — cash efficiency recalculated.");
      });
    });
  }

  function renderPipeline(m) {
    const stages = ["prospecting", "contacted", "proposal_sent", "negotiating", "partner_confirmed", "lost", "withdrawn"];
    const rows = m.oppView.slice().sort((a, b) => b.proposed_value_inr - a.proposed_value_inr).map((o) =>
      '<tr><td><strong>' + esc(o.opportunity_name) + '</strong><div class="task-meta">' + esc(o.brand_name) + '</div></td>' +
      '<td>' + esc(o.originating_campaign_name) + '</td>' +
      '<td><select class="cell-input" data-stage="' + esc(o.opportunity_id) + '">' +
      stages.map((s) => '<option value="' + s + '"' + (s === o.stage ? " selected" : "") + '>' + s + '</option>').join("") + '</select></td>' +
      '<td class="num"><input class="cell-input num-input" type="number" min="0" step="5000" data-proposed="' + esc(o.opportunity_id) + '" value="' + o.proposed_value_inr + '"></td>' +
      '<td class="num">' + A.fmtFull(o.confirmed_value_inr) + '</td>' +
      '<td>' + esc(o.owner_name || "—") + '</td><td>' + esc(String(o.effective_at || "").slice(0, 10)) + '</td></tr>'
    ).join("");
    document.getElementById("view-pipeline").innerHTML =
      '<div class="kpi-grid">' +
      kpi("Open pipeline", A.fmtMoney(m.openPipelineValue), m.openPipelineCount + " negotiating / proposal deals", "blue") +
      kpi("Confirmed value", A.fmtMoney(m.reportedCash), m.confirmedDeals + " closed-won deals", "") +
      kpi("Open tasks", m.openTasks, "execution backlog", "amber") +
      kpi("Lost / withdrawn", m.lostDeals, "opportunities not closed", "red") +
      '</div>' +
      '<div class="card"><div class="card-head"><div><div class="card-title">Opportunity pipeline</div>' +
      '<div class="card-sub">Editing a stage or value appends a new effective version at the selected as-of date. Every dashboard number and chatbot answer recomputes.</div></div></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Opportunity</th><th>Origin campaign</th><th>Stage</th><th class="num">Proposed ₹</th>' +
      '<th class="num">Confirmed ₹</th><th>Owner</th><th>Effective</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';

    function updateOverride(id, patch) {
      const ov = state.overrides.opportunities[id] || {};
      const current = analytics.oppView.find((o) => o.opportunity_id === id) || {};
      state.overrides.opportunities[id] = {
        stage: patch.stage !== undefined ? patch.stage : (ov.stage || current.stage),
        proposedValue: patch.proposedValue !== undefined ? patch.proposedValue : (ov.proposedValue !== undefined ? ov.proposedValue : current.proposed_value_inr),
        confirmedValue: patch.confirmedValue !== undefined ? patch.confirmedValue : ov.confirmedValue,
        effectiveAt: state.asOf + "T23:59:59",
        ownerName: current.owner_name,
      };
      save(); recompute();
    }
    document.querySelectorAll("[data-stage]").forEach((sel) => sel.addEventListener("change", () => {
      const id = sel.dataset.stage;
      const proposed = Number(document.querySelector('[data-proposed="' + id + '"]').value) || 0;
      updateOverride(id, { stage: sel.value, proposedValue: proposed });
      toast("Stage changed — pipeline and cash figures updated.");
    }));
    document.querySelectorAll("[data-proposed]").forEach((input) => input.addEventListener("change", () => {
      const id = input.dataset.proposed;
      const stage = document.querySelector('[data-stage="' + id + '"]').value;
      updateOverride(id, { stage, proposedValue: Math.max(0, Number(input.value) || 0) });
      toast("Proposed value updated — analytics refreshed.");
    }));
  }

  function renderTasks(m) {
    const campaignNames = state.data.campaigns.map((c) => c.campaign_name);
    const owners = ["Riya Kapoor", "Nisha Rao", "Meera Iyer", "Kabir Shah", "Dev Malhotra"];
    const form =
      '<form class="task-form" id="taskForm">' +
      '<div class="field"><label>Task</label><input name="title" required placeholder="e.g. Send proposal to Cedar Pantry"></div>' +
      '<div class="field"><label>Owner</label><select name="owner">' + owners.map((o) => '<option>' + o + '</option>').join("") + '</select></div>' +
      '<div class="field"><label>Due</label><input name="due" type="date" value="2026-04-05" required></div>' +
      '<div class="field"><label>Campaign</label><select name="campaign">' + campaignNames.map((c) => '<option>' + esc(c) + '</option>').join("") + '</select></div>' +
      '<div class="field"><label>Priority</label><select name="priority"><option>High</option><option selected>Medium</option><option>Low</option></select></div>' +
      '<button class="primary-btn" type="submit">Add task</button></form>';
    const rows = state.tasks.map((t) =>
      '<tr class="' + (t.status === "done" ? "task done" : "") + '"><td><div class="task-title">' + esc(t.title) + '</div><div class="task-meta">' + esc(t.note || "") + '</div></td>' +
      '<td>' + esc(t.owner) + '</td><td>' + esc(t.due) + '</td><td>' + esc(t.campaign) + '</td><td>' + esc(t.priority) + '</td>' +
      '<td><span class="tag ' + (t.status === "done" ? "confirmed" : "negotiating") + '">' + esc(t.status) + '</span></td>' +
      '<td><button class="ghost-btn small" data-toggle="' + esc(t.id) + '">' + (t.status === "done" ? "Reopen" : "Done") + '</button> ' +
      '<button class="ghost-btn small" data-delete="' + esc(t.id) + '">Delete</button></td></tr>'
    ).join("");
    document.getElementById("view-tasks").innerHTML =
      '<div class="card"><div class="card-head"><div><div class="card-title">Add an action</div><div class="card-sub">Changes persist in this browser and feed the dashboard and copilot.</div></div></div>' + form + '</div>' +
      '<div class="card" style="margin-top:16px"><div class="card-head"><div><div class="card-title">Action tracker</div><div class="card-sub">' + m.openTasks + ' open / ' + state.tasks.length + ' total</div></div></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Task</th><th>Owner</th><th>Due</th><th>Campaign</th><th>Priority</th><th>Status</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';

    document.getElementById("taskForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = e.target;
      createTask({
        title: f.title.value.trim(), owner: f.owner.value, due: f.due.value,
        campaign: f.campaign.value, priority: f.priority.value, note: "Created in execution manager.",
      });
      f.title.value = "";
    });
    document.querySelectorAll("[data-toggle]").forEach((b) => b.addEventListener("click", () => {
      const t = state.tasks.find((x) => x.id === b.dataset.toggle);
      if (t) t.status = t.status === "done" ? "open" : "done";
      save(); recompute();
    }));
    document.querySelectorAll("[data-delete]").forEach((b) => b.addEventListener("click", () => {
      state.tasks = state.tasks.filter((x) => x.id !== b.dataset.delete);
      save(); recompute(); toast("Task deleted.");
    }));
  }

  function createTask(task) {
    const id = "TASK-" + String(Date.now()).slice(-6);
    const full = { id, status: "open", note: task.note || "", ...task };
    state.tasks.unshift(full);
    save(); recompute();
    return full;
  }

  function confirmPending() {
    if (!copilot || !copilot.memory.pending) return;
    const text = copilot.confirm();
    state.copilotMemory = copilot.memory;
    state.chat.push({ role: "bot", text, ts: Date.now() });
    save(); recompute();
  }

  function cancelPending() {
    if (!copilot || !copilot.memory.pending) return;
    const text = copilot.cancel();
    state.copilotMemory = copilot.memory;
    state.chat.push({ role: "bot", text, ts: Date.now() });
    save(); recompute();
  }

  function renderFloatingChat(m) {
    const host = document.getElementById("floatingChat");
    if (!host || !copilot) return;
    const log = document.getElementById("fcLog");
    log.innerHTML = state.chat.length
      ? state.chat.map((msg) => '<div class="msg ' + esc(msg.role) + '">' + markdown(msg.text) + '</div>').join("")
      : '<div class="msg bot">Hi — ask about the funnel, campaigns, targets or tasks. I answer from the live dataset.</div>';
    log.scrollTop = log.scrollHeight;
    const pending = copilot.memory.pending;
    document.getElementById("fcPending").innerHTML = pending && pending.type === "task"
      ? '<strong>Pending action</strong>' + esc(pending.task.title) +
        '<div class="pending-actions"><button class="primary-btn small" id="fcConfirm">Confirm</button>' +
        '<button class="ghost-btn small" id="fcCancel">Discard</button></div>'
      : "";
    const chips = ["Which campaign is best?", "Why is cold failing?", "What should we prioritize?", "Are we on track?"];
    document.getElementById("fcChips").innerHTML = chips.map((c) =>
      '<button class="chip" data-fcchip="' + esc(c) + '">' + esc(c) + '</button>').join("");
    document.getElementById("fcStatus").textContent = "Live · as of " + m.asOf + " · grounded in current data";
    document.getElementById("chatFab").classList.toggle("has-pending", !!pending);
  }

  function renderCopilot(m) {
    const messages = state.chat.map((msg) =>
      '<div class="msg ' + esc(msg.role) + '">' + markdown(msg.text) + '</div>').join("");
    const pending = copilot.memory.pending;
    const pendingHtml = pending && pending.type === "task"
      ? '<div class="pending-box"><strong>Pending action</strong><div>' + esc(pending.task.title) + '</div>' +
        '<div class="pending-actions"><button class="primary-btn small" id="confirmTask">Confirm &amp; create</button>' +
        '<button class="ghost-btn small" id="cancelTask">Discard</button></div></div>'
      : '<div class="note">No pending action. Ask the copilot to create a task, then confirm it.</div>';
    const chips = [
      "Which campaign is best?", "Why is cold email not working?", "Are we on track?",
      "How many deals did we close in March?", "Average deal size for creator referrals?",
      "What should we prioritize?", "How much cash was actually collected?", "Show tasks",
    ].map((c) => '<button class="chip" data-chip="' + esc(c) + '">' + esc(c) + '</button>').join("");
    document.getElementById("view-copilot").innerHTML =
      '<div class="chat-layout"><div class="card chat-card">' +
      '<div class="chat-head"><div class="chat-avatar">✦</div><div><div class="card-title">Growth analyst copilot</div>' +
      '<div class="chat-status">Grounded in live data · as of ' + esc(m.asOf) + ' · follow-ups supported</div></div></div>' +
      '<div class="chat-log" id="chatLog">' + (messages || '<div class="msg bot">Ask me a question about the sponsor funnel, or click <strong>Run guided workflow</strong> at the top to see a complete insight-to-action flow.</div>') + '</div>' +
      '<div class="chat-composer"><input id="chatInput" placeholder="Ask about campaigns, targets, bottlenecks, tasks…" autocomplete="off">' +
      '<button class="primary-btn" id="sendChat">Send</button></div>' +
      '<div class="suggestions">' + chips + '</div></div>' +
      '<div class="side-panel"><div class="card"><div class="card-title">Approval queue</div>' + pendingHtml + '</div>' +
      '<div class="card"><div class="card-title">What it is grounded in</div><div class="note" style="margin-top:8px">' +
      esc(m.interactions) + ' interactions<br>' + esc(m.opportunities) + ' opportunities<br>' +
      esc(state.data.qualifications.length) + ' qualification history rows<br>' +
      esc(m.tasks.length) + ' tasks<br>' +
      esc(state.data.fieldGuide.length) + ' field-guide definitions</div></div>' +
      '<div class="card"><div class="card-title">Honesty rules</div><div class="note" style="margin-top:8px">' +
      'No receipts field → it will not claim actual cash collected. No spend field → budgets are labeled assumptions. Campaign links are observational.</div></div></div></div>';

    const log = document.getElementById("chatLog");
    log.scrollTop = log.scrollHeight;
    document.getElementById("sendChat").addEventListener("click", sendChatFromInput);
    document.getElementById("chatInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") sendChatFromInput();
    });
    document.querySelectorAll("[data-chip]").forEach((b) => b.addEventListener("click", () => sendChat(b.dataset.chip, true)));
    const confirmBtn = document.getElementById("confirmTask");
    if (confirmBtn) confirmBtn.addEventListener("click", confirmPending);
    const cancelBtn = document.getElementById("cancelTask");
    if (cancelBtn) cancelBtn.addEventListener("click", cancelPending);
  }

  function sendChatFromInput() {
    const input = document.getElementById("chatInput");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    sendChat(text, true);
  }

  function sendChat(text, immediate, fromDemo) {
    if (!text || (demoRunning && !fromDemo)) return;
    state.chat.push({ role: "user", text, ts: Date.now() });
    save(); renderCopilot(analytics); renderFloatingChat(analytics);
    const deliver = () => {
      let answer;
      const q = text.toLowerCase().trim();
      const wantsConfirm = copilot.memory.pending && /^(yes|yeah|yep|confirm|do it|create it|approve|ok|okay|sure)\b/.test(q) || /^(yes|do it|create it)\b/.test(q);
      const wantsCancel = copilot.memory.pending && /^(no|cancel|discard|stop)\b/.test(q);
      if (wantsConfirm) answer = copilot.confirm();
      else if (wantsCancel) answer = copilot.cancel();
      else answer = copilot.respond(text).text;
      state.copilotMemory = copilot.memory;
      state.chat.push({ role: "bot", text: answer, ts: Date.now() });
      save(); recompute();
    };
    if (immediate) deliver();
    else setTimeout(deliver, 220);
  }

  function renderData(m) {
    const keys = DATA_TABLES;
    const rows = state.data[dataTable] || [];
    const q = dataSearch.toLowerCase();
    const filtered = q ? rows.filter((r) => Object.values(r).some((v) => String(v || "").toLowerCase().includes(q))) : rows;
    const cols = filtered.length ? Object.keys(filtered[0]) : (rows.length ? Object.keys(rows[0]) : []);
    const head = cols.map((c) => '<th>' + esc(c) + '</th>').join("");
    const body = filtered.slice(0, 120).map((r) => '<tr>' + cols.map((c) => '<td>' + esc(r[c]) + '</td>').join("") + '</tr>').join("");
    const a = state.assumptions;
    document.getElementById("view-data").innerHTML =
      '<div class="card"><div class="card-head"><div><div class="card-title">Source tables</div>' +
      '<div class="card-sub">Original synthetic sponsor workbook, deduplicated by stable ID. ' + esc(state.data.meta.sourceFile) + '</div></div>' +
      '<span class="source-badge">' + Object.values(state.data.meta.rowCounts).reduce((s, x) => s + x.deduped, 0) + ' rows loaded</span></div>' +
      '<div class="data-toolbar"><select id="dataTable">' + keys.map(([k, label]) => '<option value="' + k + '"' + (k === dataTable ? " selected" : "") + '>' + label + ' (' + (state.data[k] || []).length + ')</option>').join("") + '</select>' +
      '<input id="dataSearch" placeholder="Search all fields…" value="' + esc(dataSearch) + '" style="min-width:220px">' +
      '<button class="ghost-btn small" id="downloadData">Download data JSON</button>' +
      '<label class="ghost-btn small" style="display:inline-block">Load JSON<input id="loadData" type="file" accept="application/json" hidden></label></div>' +
      '<div class="table-wrap"><table><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>' +
      '<div class="note" style="margin-top:8px">Showing first 120 of ' + filtered.length + ' matching rows. Replace the JSON to test the product with changed data — every view and chatbot answer recalculates.</div></div>' +
      '<div class="grid-2-even" style="margin-top:16px">' +
      '<div class="card"><div class="card-title">Planning assumptions</div><div class="note" style="margin-bottom:12px">Not source facts. Edit to test sensitivity.</div>' +
      '<div class="field" style="margin-bottom:10px"><label>Pre-festival collection rate %</label><input id="collectionRate" type="number" min="0" max="100" value="' + Math.round(a.collectionRate * 100) + '"></div>' +
      '<div class="field" style="margin-bottom:10px"><label>Cash stretch target ₹</label><input id="targetCash" type="number" min="0" step="100000" value="' + a.targetCash + '"></div>' +
      Object.entries(a.benchmarks).map(([k, v]) => '<div class="field" style="margin-bottom:8px"><label>' + esc(k.replace(/([A-Z])/g, " $1")) + ' %</label><input data-bench="' + k + '" type="number" min="0" max="100" value="' + Math.round(v * 100) + '"></div>').join("") +
      '</div>' +
      '<div class="card"><div class="card-title">Data provenance</div><div class="badge-row" style="margin:10px 0">' +
      Object.entries(state.data.meta.rowCounts).map(([k, v]) => '<span class="source-badge">' + esc(k) + ': ' + v.deduped + (v.raw !== v.deduped ? ' (' + (v.raw - v.deduped) + ' dupes removed)' : '') + '</span>').join("") + '</div>' +
      '<div class="note">' + esc(state.data.meta.note) + '<br><br>Field meanings are documented in the Field guide table above. All people, brands and amounts are synthetic.</div></div></div>';

    document.getElementById("dataTable").addEventListener("change", (e) => { dataTable = e.target.value; dataSearch = ""; renderData(analytics); });
    document.getElementById("dataSearch").addEventListener("input", (e) => { dataSearch = e.target.value; renderData(analytics); });
    document.getElementById("downloadData").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "sponsor_data.json"; a.click();
      URL.revokeObjectURL(url);
    });
    document.getElementById("loadData").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed.meta || !Array.isArray(parsed.opportunities) || !Array.isArray(parsed.interactions)) throw new Error("Missing required tables");
          state.data = parsed;
          save(); recompute(); toast("New data loaded — all analytics and chatbot answers recomputed.");
        } catch (err) { toast("Invalid JSON: " + err.message); }
      };
      reader.readAsText(file);
    });
    document.getElementById("collectionRate").addEventListener("change", (e) => {
      state.assumptions.collectionRate = Math.max(0, Math.min(100, Number(e.target.value) || 0)) / 100;
      save(); recompute(); toast("Collection assumption updated.");
    });
    document.getElementById("targetCash").addEventListener("change", (e) => {
      state.assumptions.targetCash = Math.max(0, Number(e.target.value) || 0);
      save(); recompute(); toast("Cash target updated.");
    });
    document.querySelectorAll("[data-bench]").forEach((input) => input.addEventListener("change", () => {
      state.assumptions.benchmarks[input.dataset.bench] = Math.max(0, Math.min(100, Number(input.value) || 0)) / 100;
      save(); recompute(); toast("Benchmark updated — bottleneck diagnosis refreshed.");
    }));
  }

  function render() {
    document.getElementById("navTaskCount").textContent = analytics.openTasks;
    if (currentView === "dashboard") renderDashboard(analytics);
    else if (currentView === "manage") renderManage(analytics);
    else if (currentView === "copilot") renderCopilot(analytics);
  }

  /* ---------------- Guided workflow ---------------- */

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  async function runDemo() {
    if (demoRunning) return;
    demoRunning = true;
    setView("copilot");
    state.chat.push({ role: "system", text: "Guided workflow started — diagnose → recommend → act → verify uncertainty." });
    save(); renderCopilot(analytics);
    const steps = [
      "Which campaign should we double down on?",
      "Why is cold email not working?",
      "What should we do about it?",
      "Yes, create it.",
      "Show tasks.",
      "How much cash was actually collected?",
    ];
    for (const step of steps) {
      await sleep(500);
      sendChat(step, true, true);
      await sleep(450);
    }
    state.chat.push({ role: "system", text: "Workflow complete: the copilot used live data, created a tracked task, answered a follow-up and declined to invent cash-receipt evidence." });
    save(); renderCopilot(analytics);
    demoRunning = false;
  }

  /* ---------------- Boot ---------------- */

  document.addEventListener("DOMContentLoaded", () => {
    state = loadState();
    analytics = A.compute(state);
    copilot = window.Chatbot.createCopilot(
      () => ({ analytics, data: state.data }),
      { createTask }
    );
    if (state.copilotMemory) {
      copilot.memory.lastIntent = state.copilotMemory.lastIntent || null;
      copilot.memory.lastTopic = state.copilotMemory.lastTopic || null;
      copilot.memory.lastText = state.copilotMemory.lastText || null;
      copilot.memory.pending = state.copilotMemory.pending || null;
    }
    const floating = document.getElementById("floatingChat");
    const fab = document.getElementById("chatFab");
    fab.addEventListener("click", () => {
      const open = floating.classList.toggle("open");
      floating.setAttribute("aria-hidden", String(!open));
      if (open) {
        renderFloatingChat(analytics);
        setTimeout(() => document.getElementById("fcInput").focus(), 0);
      }
    });
    document.getElementById("fcClose").addEventListener("click", () => {
      floating.classList.remove("open");
      floating.setAttribute("aria-hidden", "true");
    });
    document.getElementById("fcForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("fcInput");
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      sendChat(text, true);
    });
    floating.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-fcchip]");
      if (chip) { sendChat(chip.dataset.fcchip, true); return; }
      if (e.target.closest("#fcConfirm")) { confirmPending(); return; }
      if (e.target.closest("#fcCancel")) cancelPending();
    });

    document.getElementById("nav").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-view]");
      if (btn) setView(btn.dataset.view);
    });
    document.getElementById("asOfDate").addEventListener("change", (e) => {
      state.asOf = e.target.value;
      save(); recompute(); toast("As-of date changed — all figures rebuilt.");
    });
    document.getElementById("runDemo").addEventListener("click", runDemo);
    document.getElementById("resetAll").addEventListener("click", () => {
      if (!confirm("Reset tasks, edits, assumptions and chat back to the original dataset?")) return;
      localStorage.removeItem(KEY);
      state = defaultState();
      analytics = A.compute(state);
      copilot = window.Chatbot.createCopilot(() => ({ analytics, data: state.data }), { createTask });
      document.getElementById("asOfDate").value = state.asOf;
      setView("dashboard"); toast("Demo state reset.");
    });
    document.getElementById("asOfDate").value = state.asOf;
    setView(state.view || "dashboard");
    renderFloatingChat(analytics);
  });
})();
