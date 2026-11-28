/* Analytics layer. Every number shown in the UI and every number quoted by the
   chatbot is derived here from the current in-memory data + assumptions. */
(function () {
  "use strict";

  const WARM_CHANNELS = new Set(["introduction", "web_inbound"]);
  const COLD_CHANNELS = new Set(["email", "linkedin"]);
  const ENGAGED_EVENTS = new Set(["replied", "meeting_held", "introduction_received", "web_inbound"]);
  const POSITIVE_OUTCOMES = new Set(["positive", "interest_submitted", "introduced", "attended"]);
  const OPEN_STAGES = new Set(["proposal_sent", "negotiating"]);
  const PROPOSAL_STAGES = new Set(["proposal_sent", "negotiating", "partner_confirmed"]);
  const LOST_STAGES = new Set(["lost", "withdrawn"]);

  function ts(value) {
    if (!value) return -Infinity;
    const t = Date.parse(String(value).replace(" ", "T"));
    return Number.isFinite(t) ? t : -Infinity;
  }

  function asOfEnd(dateStr) {
    const t = Date.parse(String(dateStr) + "T23:59:59");
    return Number.isFinite(t) ? t : Infinity;
  }

  function latestBy(rows, key, cutoff, dateField) {
    const field = dateField || "effective_at";
    const map = new Map();
    for (const row of rows) {
      const t = ts(row[field]);
      const k = row[key];
      if (!k || t === -Infinity || t > cutoff) continue;
      const prev = map.get(k);
      if (!prev || t > ts(prev[field]) ||
          (t === ts(prev[field]) && String(row.history_id || "") > String(prev.history_id || ""))) {
        map.set(k, row);
      }
    }
    return map;
  }

  function num(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function pct(part, whole) {
    return whole > 0 ? part / whole : 0;
  }

  function fmtMoney(value) {
    const n = num(value);
    if (Math.abs(n) >= 1e7) return "₹" + (n / 1e7).toFixed(2) + "Cr";
    if (Math.abs(n) >= 1e5) return "₹" + (n / 1e5).toFixed(1) + "L";
    if (Math.abs(n) >= 1e3) return "₹" + (n / 1e3).toFixed(0) + "k";
    return "₹" + Math.round(n).toLocaleString("en-IN");
  }

  function fmtFull(value) {
    return "₹" + Math.round(num(value)).toLocaleString("en-IN");
  }

  function fmtPct(value, digits) {
    return (num(value) * 100).toFixed(digits === undefined ? 0 : digits) + "%";
  }

  function compute(state) {
    const data = state.data;
    const cutoff = asOfEnd(state.asOf);
    const assumptions = state.assumptions || {};
    const overrides = state.overrides || {};
    const collectionRate = num(assumptions.collectionRate);
    const benchmarks = assumptions.benchmarks || {};

    const campaigns = data.campaigns || [];
    const campaignById = new Map(campaigns.map((c) => [c.sponsor_campaign_id, c]));
    const campaignByName = new Map(campaigns.map((c) => [c.campaign_name, c]));

    const brands = (data.brands || []).filter((b) => ts(b.created_at) <= cutoff);
    const contacts = (data.contacts || []).filter((c) => ts(c.created_at) <= cutoff);
    const interactions = (data.interactions || []).filter((i) => ts(i.occurred_at) <= cutoff);

    const brandById = new Map(brands.map((b) => [b.brand_id, b]));

    /* Qualification: full-state history, latest eligible version per brand. */
    const qualLatest = latestBy(data.qualifications || [], "brand_id", cutoff);
    const qualifiedBrands = [...qualLatest.values()].filter((q) => q.qualification_status === "qualified");

    /* Opportunities: latest eligible history row, with user overrides appended
       as a new effective version so edits flow through every downstream metric. */
    const historyBase = latestBy(data.opportunityHistory || [], "opportunity_id", cutoff);
    const oppOverrides = overrides.opportunities || {};
    const oppView = (data.opportunities || []).map((opp) => {
      const base = historyBase.get(opp.opportunity_id) || {
        opportunity_id: opp.opportunity_id,
        stage: "prospecting",
        proposed_value_inr: 0,
        confirmed_value_inr: 0,
        effective_at: opp.created_at,
        owner_name: "Unassigned",
      };
      let view = { ...base };
      const ov = oppOverrides[opp.opportunity_id];
      if (ov && ts(ov.effectiveAt) <= cutoff) {
        const stage = ov.stage || view.stage;
        const proposed = ov.proposedValue === undefined || ov.proposedValue === null
          ? num(view.proposed_value_inr) : num(ov.proposedValue);
        const confirmed = stage === "partner_confirmed"
          ? (ov.confirmedValue === undefined || ov.confirmedValue === null ? proposed : num(ov.confirmedValue))
          : 0;
        view = {
          ...view,
          stage,
          proposed_value_inr: proposed,
          confirmed_value_inr: confirmed,
          effective_at: ov.effectiveAt || state.asOf,
          owner_name: ov.ownerName || view.owner_name,
        };
      }
      return {
        ...view,
        opportunity_name: opp.opportunity_name,
        brand_name: opp.brand_name,
        brand_id: opp.brand_id,
        originating_campaign_name: opp.originating_campaign_name,
        support_type: opp.support_type,
        primary_contact_name: opp.primary_contact_name,
      };
    });

    const stageCounts = {};
    for (const o of oppView) stageCounts[o.stage] = (stageCounts[o.stage] || 0) + 1;

    const confirmed = oppView.filter((o) => o.stage === "partner_confirmed");
    const openPipeline = oppView.filter((o) => OPEN_STAGES.has(o.stage));
    const proposals = oppView.filter((o) => PROPOSAL_STAGES.has(o.stage));
    const reportedCash = confirmed.reduce((s, o) => s + num(o.confirmed_value_inr), 0);
    const modeledCash = reportedCash * collectionRate;
    const openPipelineValue = openPipeline.reduce((s, o) => s + num(o.proposed_value_inr), 0);
    const proposedValue = oppView.reduce((s, o) => s + num(o.proposed_value_inr), 0);

    const engagedBrands = new Set();
    const positiveBrands = new Set();
    const meetingBrands = new Set();
    for (const i of interactions) {
      if (ENGAGED_EVENTS.has(i.event_type) && POSITIVE_OUTCOMES.has(i.outcome)) engagedBrands.add(i.brand_id);
      if (POSITIVE_OUTCOMES.has(i.outcome)) positiveBrands.add(i.brand_id);
      if (i.event_type === "meeting_held") { meetingBrands.add(i.brand_id); engagedBrands.add(i.brand_id); }
    }
    for (const i of interactions) {
      if (i.event_type === "introduction_received" || i.event_type === "web_inbound") engagedBrands.add(i.brand_id);
    }

    const contactedBrands = new Set(interactions.map((i) => i.brand_id).filter(Boolean));
    const oppBrandIds = new Set(oppView.map((o) => o.brand_id));
    const qualifiedNoOpp = qualifiedBrands.filter((q) => !oppBrandIds.has(q.brand_id));

    const latestTarget = (data.targets || [])
      .filter((t) => ts(t.effective_at) <= cutoff)
      .sort((a, b) => ts(a.effective_at) - ts(b.effective_at))
      .pop() || null;

    /* Campaign metrics: interaction evidence + observational opportunity attribution. */
    const campaignMetrics = campaigns.map((c) => {
      const ints = interactions.filter((i) => i.sponsor_campaign_id === c.sponsor_campaign_id);
      const opps = oppView.filter((o) => o.originating_campaign_name === c.campaign_name);
      const conf = opps.filter((o) => o.stage === "partner_confirmed");
      const cash = conf.reduce((s, o) => s + num(o.confirmed_value_inr), 0);
      const budget = num((overrides.campaigns || {})[c.sponsor_campaign_id]?.budgetAssumption);
      const positive = new Set(ints.filter((i) => POSITIVE_OUTCOMES.has(i.outcome)).map((i) => i.brand_id));
      const meetings = new Set(ints.filter((i) => i.event_type === "meeting_held").map((i) => i.brand_id));
      const warm = WARM_CHANNELS.has(c.channel);
      return {
        id: c.sponsor_campaign_id,
        name: c.campaign_name,
        channel: c.channel,
        group: warm ? "warm_or_inbound" : "cold",
        objective: c.objective,
        owner: c.owner_name,
        interactions: ints.length,
        brands: new Set(ints.map((i) => i.brand_id)).size,
        positive: positive.size,
        meetings: meetings.size,
        opportunities: opps.length,
        confirmed: conf.length,
        reportedCash: cash,
        modeledCash: cash * collectionRate,
        budget,
        oppToConfirm: pct(conf.length, opps.length),
        cashPer1000: budget > 0 ? cash / (budget / 1000) : null,
      };
    });

    /* Channel and cold-vs-warm rollups. */
    function rollup(list) {
      const brands = new Set();
      const engaged = new Set();
      let interactionsCount = 0, opps = 0, confirmed = 0, cash = 0;
      for (const c of list) {
        const ints = interactions.filter((i) => i.sponsor_campaign_id === c.id);
        interactionsCount += ints.length;
        ints.forEach((i) => brands.add(i.brand_id));
        const pos = ints.filter((i) => POSITIVE_OUTCOMES.has(i.outcome));
        pos.forEach((i) => engaged.add(i.brand_id));
        const co = campaignMetrics.find((m) => m.id === c.id);
        opps += co.opportunities;
        confirmed += co.confirmed;
        cash += co.reportedCash;
      }
      return {
        interactions: interactionsCount,
        brands: brands.size,
        engaged: engaged.size,
        opportunities: opps,
        confirmed,
        reportedCash: cash,
        modeledCash: cash * collectionRate,
        oppToConfirm: pct(confirmed, opps),
      };
    }
    const channelMetrics = [...new Set(campaigns.map((c) => c.channel))].map((channel) => ({
      channel,
      warm: WARM_CHANNELS.has(channel),
      ...rollup(campaignMetrics.filter((c) => c.channel === channel)),
    }));
    const groupMetrics = {
      warm_or_inbound: rollup(campaignMetrics.filter((c) => c.group === "warm_or_inbound")),
      cold: rollup(campaignMetrics.filter((c) => c.group === "cold")),
    };

    /* Cumulative confirmed value by month (from the effective confirmation date). */
    const trendMap = new Map();
    for (const o of confirmed) {
      const key = String(o.effective_at || "").slice(0, 7);
      trendMap.set(key, (trendMap.get(key) || 0) + num(o.confirmed_value_inr));
    }
    let running = 0;
    const trend = [...trendMap.entries()].sort().map(([month, value]) => {
      running += value;
      return { month, value, cumulative: running };
    });

    /* Bottleneck diagnosis: compare funnel conversion with explicit assumptions. */
    const rates = [
      { name: "Prospect → engaged brand", actual: pct(engagedBrands.size, brands.length), benchmark: num(benchmarks.prospectToEngaged) },
      { name: "Engaged brand → qualified", actual: pct(qualifiedBrands.length, engagedBrands.size), benchmark: num(benchmarks.engagedToQualified) },
      { name: "Qualified → opportunity", actual: pct(oppView.length, qualifiedBrands.length), benchmark: num(benchmarks.qualifiedToOpp) },
      { name: "Opportunity → confirmed", actual: pct(confirmed.length, oppView.length), benchmark: num(benchmarks.oppToConfirm) },
    ].map((r) => ({ ...r, deficit: r.benchmark - r.actual }));
    const bottleneck = rates.slice().sort((a, b) => b.deficit - a.deficit)[0];

    const tasks = state.tasks || [];
    const openTasks = tasks.filter((t) => t.status !== "done").length;

    return {
      asOf: state.asOf,
      cutoff,
      prospects: brands.length,
      contacts: contacts.length,
      interactions: interactions.length,
      interactionRows: interactions,
      qualificationRows: [...qualLatest.values()],
      contactedBrands: contactedBrands.size,
      engagedBrands: engagedBrands.size,
      positiveBrands: positiveBrands.size,
      meetingBrands: meetingBrands.size,
      qualifiedBrands: qualifiedBrands.length,
      qualifiedNoOpp: qualifiedNoOpp.length,
      qualifiedNoOppList: qualifiedNoOpp,
      opportunities: oppView.length,
      proposals: proposals.length,
      confirmedDeals: confirmed.length,
      reportedCash,
      modeledCash,
      collectionRate,
      openPipelineCount: openPipeline.length,
      openPipelineValue,
      proposedValue,
      lostDeals: oppView.filter((o) => LOST_STAGES.has(o.stage)).length,
      avgDeal: pct(reportedCash, confirmed.length),
      stageCounts,
      oppView,
      confirmed,
      campaignMetrics,
      channelMetrics,
      groupMetrics,
      trend,
      rates,
      bottleneck,
      target: latestTarget && {
        qualified: num(latestTarget.qualified_brands_goal),
        deals: num(latestTarget.confirmed_partnerships_goal),
        version: latestTarget.target_version,
        effectiveAt: latestTarget.effective_at,
      },
      cashTarget: num(assumptions.targetCash),
      cashTargetGap: num(assumptions.targetCash) - modeledCash,
      dealTargetGap: latestTarget ? num(latestTarget.confirmed_partnerships_goal) - confirmed.length : 0,
      openTasks,
      tasks,
      assumptions,
      campaignById,
      campaignByName,
      brandById,
    };
  }

  window.Analytics = {
    compute,
    fmtMoney,
    fmtFull,
    fmtPct,
    WARM_CHANNELS,
    COLD_CHANNELS,
    ts,
  };
})();
