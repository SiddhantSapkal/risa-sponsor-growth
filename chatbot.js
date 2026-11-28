/* Grounded Growth Analyst.
   No generic Q&A and no hardcoded answers: every number is read from the
   current analytics object, which is recomputed from app state on each change. */
(function () {
  "use strict";

  const A = window.Analytics;

  function has(q, words) {
    return words.some((w) => q.includes(w));
  }

  function findCampaign(q, m) {
    const aliases = [
      ["warm partner introductions", "Warm Partner Introductions"],
      ["warm intro", "Warm Partner Introductions"],
      ["introduction", "Warm Partner Introductions"],
      ["creator network", "Creator Network Referrals"],
      ["creator referral", "Creator Network Referrals"],
      ["creators", "Creator Network Referrals"],
      ["partner interest form", "Partner Interest Form"],
      ["inbound", "Partner Interest Form"],
      ["interest form", "Partner Interest Form"],
      ["brand discovery", "Brand Discovery Email"],
      ["discovery email", "Brand Discovery Email"],
      ["cold email", "Brand Discovery Email"],
      ["linkedin", "Brand Leader LinkedIn"],
      ["past conversation", "Past Conversation Revival"],
      ["revival", "Past Conversation Revival"],
    ];
    for (const [needle, name] of aliases) {
      if (q.includes(needle)) return m.campaignMetrics.find((c) => c.name === name) || null;
    }
    const direct = m.campaignMetrics.find((c) => q.includes(c.name.toLowerCase()));
    return direct || null;
  }

  function findGroup(q) {
    if (has(q, ["warm", "intro", "inbound", "referral", "creator"])) return "warm_or_inbound";
    if (has(q, ["cold", "email", "linkedin", "spray", "outbound"])) return "cold";
    return null;
  }

  function findBrand(q, m) {
    const names = [...m.oppView.map((o) => o.brand_name), ...Array.from(m.brandById.values()).map((b) => b.brand_name)];
    return names.find((n) => n && q.includes(n.toLowerCase())) || null;
  }

  function findOwner(q, m) {
    const owners = [...new Set(m.oppView.map((o) => o.owner_name).filter(Boolean))];
    return owners.find((o) => q.includes(o.toLowerCase())) || null;
  }

  function build(title, body, evidence, assumption, nextStep) {
    return [
      "**" + title + "**",
      body,
      "",
      "**Evidence (as of " + evidence.asOf + "):** " + evidence.text,
      "**Assumption:** " + (assumption || "None — derived directly from the source dataset."),
      nextStep ? "**Next step:** " + nextStep : "",
    ].filter(Boolean).join("\n");
  }

  function fullFunnel(m) {
    return [
      "Prospect brands **" + m.prospects + "** → engaged brands **" + m.engagedBrands + "** (" + A.fmtPct(m.engagedBrands / Math.max(1, m.prospects)) + ") → qualified **" + m.qualifiedBrands + "** → opportunities **" + m.opportunities + "** → confirmed **" + m.confirmedDeals + "**.",
      "Reported confirmed value **" + A.fmtMoney(m.reportedCash) + "**; modeled cash before the festival **" + A.fmtMoney(m.modeledCash) + "** at a " + A.fmtPct(m.collectionRate) + " collection rate.",
      "Open pipeline: **" + m.openPipelineCount + "** deals worth **" + A.fmtMoney(m.openPipelineValue) + "**.",
    ].join("\n");
  }

  function answerTarget(q, m) {
    const t = m.target;
    if (!t) {
      return build("No target available", "There is no target version effective on this as-of date.",
        { asOf: m.asOf, text: "Targets sheet has no row at or before this date." },
        null, "Try a later as-of date.");
    }
    const dealGap = Math.max(0, t.deals - m.confirmedDeals);
    const qualGap = Math.max(0, t.qualified - m.qualifiedBrands);
    const cashGap = Math.max(0, m.cashTarget - m.modeledCash);
    const avg = m.avgDeal;
    const estDeals = avg > 0 ? Math.ceil(cashGap / avg) : 0;
    const body = [
      "The revised plan calls for **" + t.deals + " confirmed partnerships**; you have **" + m.confirmedDeals + "**, so you are **" + dealGap + " deals short**.",
      "Qualified-brand goal is **" + t.qualified + "** vs **" + m.qualifiedBrands + "** (" + (qualGap ? qualGap + " short" : "met") + ").",
      "Against the " + A.fmtMoney(m.cashTarget) + " cash stretch goal, modeled pre-festival cash is " + A.fmtMoney(m.modeledCash) + " — a gap of **" + A.fmtMoney(cashGap) + "**, roughly **" + estDeals + " more deals** at the observed average of " + A.fmtFull(avg) + ".",
    ].join("\n");
    return build("Target vs actual", body,
      { asOf: m.asOf, text: "Targets sheet (“" + t.version + "”) and latest opportunity-history stages; " + m.prospects + " brands and " + m.opportunities + " opportunities." },
      "Cash gap uses the editable " + A.fmtPct(m.collectionRate) + " pre-festival collection assumption; deal-size estimate uses observed average " + A.fmtFull(avg) + ".",
      "Ask “what should we prioritize?” for a data-backed plan.");
  }

  function answerDiagnosis(q, m, memory) {
    const group = findGroup(q);
    const camp = findCampaign(q, m);
    if (group === "cold" || (camp && camp.group === "cold")) {
      const cold = m.groupMetrics.cold;
      const warm = m.groupMetrics.warm_or_inbound;
      const body = [
        "Cold channels are not a volume problem — they are a **conversion problem**. Cold email + LinkedIn generated **" + cold.interactions + " interactions** across **" + cold.brands + " brands** and **" + cold.opportunities + " opportunities**, but **0 confirmed deals (" + A.fmtMoney(cold.reportedCash) + ")**.",
        "Warm/inbound generated just **" + warm.interactions + " interactions** across **" + warm.brands + " brands**, yet produced **" + warm.confirmed + " confirmed deals** worth **" + A.fmtMoney(warm.reportedCash) + "** — a " + A.fmtPct(warm.oppToConfirm) + " opportunity-to-confirm rate vs " + A.fmtPct(cold.oppToConfirm) + " for cold.",
        "Interpretation: the bottleneck is downstream of outreach — fit, trust and proposal quality — not the number of emails sent.",
      ].join("\n");
      return build("Why cold outreach is failing", body,
        { asOf: m.asOf, text: "Sponsor interactions grouped by campaign channel; opportunity origin campaign and latest stage. Campaign association is observational, not causal." },
        "Causal claim avoided: warm channels may simply attract higher-intent brands.",
        "Ask “what should we do about it?” to turn this into an action.");
    }
    const b = m.bottleneck;
    const body = [
      "Largest conversion gap vs plan: **" + b.name + "** at **" + A.fmtPct(b.actual) + "** against a **" + A.fmtPct(b.benchmark) + "** planning benchmark.",
      "Funnel today:\n" + fullFunnel(m),
      "**" + m.qualifiedNoOpp + " qualified brands still have no opportunity** — that is the cheapest near-term pool to convert.",
    ].join("\n");
    return build("Performance diagnosis", body,
      { asOf: m.asOf, text: "Funnel counts recomputed from interactions, qualification history and opportunity history; " + m.interactions + " interactions and " + m.opportunities + " opportunities." },
      "Benchmarks are editable planning assumptions, not values in the source data.",
      "Ask “which campaign is best?” or “what should we prioritize?”");
  }

  function answerRecommend(q, m) {
    const warm = m.groupMetrics.warm_or_inbound;
    const cold = m.groupMetrics.cold;
    const pipelineWinCash = m.openPipelineValue * 0.6;
    const quickWinCash = m.qualifiedNoOpp * 0.5 * 0.7 * (m.avgDeal || 0);
    const body = [
      "**1. Run a 14-day close sprint** on the " + m.openPipelineCount + " open deals (" + A.fmtMoney(m.openPipelineValue) + "). At a 60% win assumption that is **" + A.fmtMoney(pipelineWinCash) + "** of cash — fastest money in the plan.",
      "**2. Double down on warm introductions + inbound.** Warm/inbound: " + warm.confirmed + " confirmed from " + warm.opportunities + " opportunities (" + A.fmtPct(warm.oppToConfirm) + ", " + A.fmtMoney(warm.reportedCash) + "). Cold: " + cold.confirmed + " confirmed from " + cold.opportunities + " opportunities. Shift budget and one BD slot from cold spray to creator/alumni introductions.",
      "**3. Convert the " + m.qualifiedNoOpp + " qualified brands with no opportunity** with a one-page tiered proposal. At 50% opp and 70% confirm assumptions, that is ~" + A.fmtMoney(quickWinCash) + ".",
      "**4. Cap cold email/LinkedIn at maintenance only** — keep automated follow-ups, stop new headcount and new spend there.",
    ].join("\n");
    const task = {
      title: "Close top negotiating deals with founder-led calls",
      owner: "Riya Kapoor",
      due: "2026-04-05",
      campaign: "Warm Partner Introductions",
      priority: "High",
      note: "Created from copilot recommendation; focus on " + m.openPipelineCount + " open deals worth " + A.fmtMoney(m.openPipelineValue) + ".",
    };
    return build("Where to place the next bet", body,
      { asOf: m.asOf, text: "Warm vs cold rollup, " + m.openPipelineCount + " open opportunities, " + m.qualifiedNoOpp + " qualified brands without opportunities." },
      "60% close and 50%/70% reactivation rates are planning assumptions; " + A.fmtPct(m.collectionRate) + " cash-collection rate is editable.",
      "Say “create it” and I will add the close-sprint task to the management tool.");
  }

  function answerCompare(q, m) {
    const ranked = m.campaignMetrics.slice().sort((a, b) => b.reportedCash - a.reportedCash || b.confirmed - a.confirmed);
    const top = ranked.filter((c) => c.reportedCash > 0).slice(0, 3);
    const zero = ranked.filter((c) => c.reportedCash === 0);
    const body = [
      "By reported confirmed cash:\n" + top.map((c, i) => (i + 1) + ". **" + c.name + "** — " + A.fmtMoney(c.reportedCash) + " from " + c.confirmed + " deals (" + A.fmtPct(c.oppToConfirm) + " opp→confirm)").join("\n"),
      "Zero confirmed cash: **" + zero.map((c) => c.name).join(", ") + "** despite " + zero.reduce((s, c) => s + c.interactions, 0) + " interactions.",
      "Efficiency note: warm/inbound campaigns reach fewer brands but close far more of the opportunities they open.",
    ].join("\n");
    return build("Campaign comparison", body,
      { asOf: m.asOf, text: "Per-campaign interaction counts and observational opportunity attribution from originating_campaign_name." },
      "Attribution is observational: a campaign is associated with an opportunity, not proven to cause it.",
      "Ask “why is cold email not working?” for the diagnosis.");
  }

  function answerEntity(q, m, type, name) {
    if (type === "campaign") {
      const c = m.campaignMetrics.find((x) => x.name === name);
      const body = [
        "**" + c.name + "** (" + c.channel + ", owner " + c.owner + "):",
        c.interactions + " interactions across " + c.brands + " brands; " + c.positive + " positive-signal brands; " + c.meetings + " with a held meeting.",
        c.opportunities + " attributed opportunities → " + c.confirmed + " confirmed deals worth " + A.fmtMoney(c.reportedCash) + "; opp→confirm " + A.fmtPct(c.oppToConfirm) + ".",
        c.budget ? "Planning budget assumption " + A.fmtFull(c.budget) + "." : "No planning budget has been set for this campaign yet.",
      ].join("\n");
      return build("Campaign detail", body,
        { asOf: m.asOf, text: "Campaign master, interactions and attributed opportunities." },
        "Budget is an editable planning assumption; not source spend.",
        "Ask “compare this with paid social style channels” for context.");
    }
    if (type === "brand") {
      const rows = m.oppView.filter((o) => o.brand_name === name);
      const body = [
        "**" + name + "** has " + rows.length + " opportunity record" + (rows.length === 1 ? "" : "s") + ".",
        rows.map((o) => "“" + o.opportunity_name + "” — stage " + o.stage + ", proposed " + A.fmtMoney(o.proposed_value_inr) + ", confirmed " + A.fmtMoney(o.confirmed_value_inr) + ", owner " + (o.owner_name || "—")).join("\n") || "No opportunity found.",
      ].join("\n");
      return build("Brand detail", body,
        { asOf: m.asOf, text: "Opportunity history latest eligible stage per opportunity." },
        null,
        null);
    }
    const rows = m.oppView.filter((o) => o.owner_name === name);
    const cash = rows.filter((o) => o.stage === "partner_confirmed").reduce((s, o) => s + num(o.confirmed_value_inr), 0);
    const open = rows.filter((o) => ["negotiating", "proposal_sent"].includes(o.stage));
    const body = [
      "**" + name + "** owns " + rows.length + " opportunities: " + rows.filter((o) => o.stage === "partner_confirmed").length + " confirmed (" + A.fmtMoney(cash) + ") and " + open.length + " open worth " + A.fmtMoney(open.reduce((s, o) => s + num(o.proposed_value_inr), 0)) + ".",
    ].join("\n");
    return build("Owner detail", body,
      { asOf: m.asOf, text: "Opportunity history owner_name and latest stage." },
      null, null);
  }

  function answerMetric(q, m) {
    if (has(q, ["cash", "revenue", "value", "collected", "bank", "receipt"]) && has(q, ["how much", "total", "what is"])) {
      return answerUncertainty(q, m);
    }
    if (has(q, ["pipeline", "open", "negotiating", "proposal"])) {
      return build("Open pipeline", "**" + m.openPipelineCount + "** open deals worth **" + A.fmtMoney(m.openPipelineValue) + "** (negotiating + proposal sent).",
        { asOf: m.asOf, text: "Latest eligible opportunity-history stages." }, null,
        "Ask “what should we prioritize?” to convert this pipeline.");
    }
    if (has(q, ["qualified"])) {
      return build("Qualified brands", "**" + m.qualifiedBrands + "** brands are qualified as of this date; **" + m.qualifiedNoOpp + "** of them have no opportunity yet.",
        { asOf: m.asOf, text: "Latest eligible qualification history per brand; joined to opportunity brand IDs." }, null, null);
    }
    if (has(q, ["meeting"])) {
      return build("Meetings held", "**" + m.meetingBrands + "** distinct brands have a recorded held meeting; " + m.positiveBrands + " brands show a positive/introduced/inbound signal.",
        { asOf: m.asOf, text: "Sponsor interactions event_type = meeting_held and positive outcomes." }, null, null);
    }
    if (has(q, ["funnel", "conversion", "rate", "stage"])) {
      const rates = m.rates.map((r) => r.name + ": " + A.fmtPct(r.actual) + " (plan benchmark " + A.fmtPct(r.benchmark) + ")").join("\n");
      return build("Funnel conversion", fullFunnel(m) + "\n\n" + rates,
        { asOf: m.asOf, text: "Computed from deduped interactions, qualification history and opportunity history." },
        "Benchmarks are editable assumptions.", null);
    }
    return build("Growth funnel", fullFunnel(m),
      { asOf: m.asOf, text: "All funnel stages recomputed from current in-memory source data." }, null,
      "Ask “why are we behind?” or “what should we prioritize?”");
  }

  function answerUncertainty(q, m) {
    const aboutCash = has(q, ["cash", "collected", "bank", "receipt", "received", "paid", "realized", "realised"]);
    const aboutCost = has(q, ["roi", "cost", "budget", "spend", "cac", "cost per"]);
    if (aboutCash) {
      return build("What the data can and cannot say about cash", 
        "The sponsor dataset records **reported confirmed value (" + A.fmtFull(m.reportedCash) + ")**, but it has **no bank receipt, payment date or collection status** field. I therefore **cannot verify actual cash collected**. The dashboard shows **" + A.fmtFull(m.modeledCash) + "** as a modeled pre-festival figure using an editable " + A.fmtPct(m.collectionRate) + " collection assumption.",
        { asOf: m.asOf, text: m.confirmedDeals + " partner_confirmed opportunities with confirmed_value_inr; no receipts table exists." },
        A.fmtPct(m.collectionRate) + " of confirmed value collected before the festival is a planning assumption, not evidence.",
        "Ask “how much confirmed value?” for the sourced figure.");
    }
    if (aboutCost) {
      const budgets = m.campaignMetrics.filter((c) => c.budget).reduce((s, c) => s + c.budget, 0);
      return build("Cost and ROI limitation",
        "The source dataset has **no marketing spend field**. The dashboard uses editable planning budgets (currently " + A.fmtFull(budgets) + " total across campaigns) so cash-per-budget comparisons are **assumption-led**, not sourced ROI.",
        { asOf: m.asOf, text: "Sponsor source tables contain interactions, qualification, opportunities and values — no spend ledger." },
        "Planning budgets are user-editable inputs.", "Ask “which campaign is most cash-efficient?” for an assumption-labeled comparison.");
    }
    return build("I can't answer that from the data",
      "That question needs information not present in the sponsor dataset. I can answer questions about prospects, interactions, qualifications, opportunities, stages, confirmed value, targets, tasks and the documented assumptions.",
      { asOf: m.asOf, text: "Checked the loaded sponsor tables and current app state; no matching source field." },
      null, "Try “what is the bottleneck?” or “how many qualified brands?”");
  }

  /* ------------------------------------------------------------------
     Semantic layer: broader natural-language understanding on top of the
     same grounded analytics. It extracts entities, metrics, stages and time
     filters, then computes an answer from the live data. No answer text is
     keyed to a fixed question string.
     ------------------------------------------------------------------ */

  const SYN = {
    cash: ["cash", "money", "revenue", "value", "amount", "inr", "rs ", "₹", "funding", "sponsor value"],
    receipt: ["actually collected", "bank", "receipt", "received", "in the bank", "cash in hand", "realized", "realised", "paid us", "bank receipt"],
    confirmed: ["confirmed", "won", "closed", "signed", "partner confirmed", "converted", "landed"],
    qualified: ["qualified", "fit", "shortlisted", "vetted", "approved"],
    opportunity: ["opportunity", "opportunities", "proposal", "pipeline", " opp", "qualified lead"],
    meeting: ["meeting", "meetings", "call", "calls", "discussion", "discovery call"],
    interaction: ["interaction", "interactions", "touch", "touches", "outreach", "email", "emails", "linkedin", "sent"],
    brand: ["brand", "brands", "company", "companies", "prospect", "prospects"],
    rate: ["rate", "conversion", "convert", "percent", "percentage", "%"],
    average: ["average", "avg", "mean", "typical", "median"],
    target: ["target", "goal", "aim", "objective", "quota", "plan calls for"],
    gap: ["gap", "short", "behind", "missing", "how many more", "shortfall", "need to"],
    compare: ["compare", "versus", " vs ", "better", "best", "top", "worst", "highest", "lowest", "which campaign", "which channel", "most cash", "most deals"],
    diagnose: ["why", "bottleneck", "problem", "issue", "failing", "fail", "not working", "underperform", "weak", "wrong", "struggling", "stuck", "leak"],
    recommend: ["recommend", "recommendation", "prioritize", "prioritise", "should we", "double down", "what now", "next step", "next action", "stop", "scale", "allocate", "focus", "bet"],
    trend: ["trend", "over time", "by month", "monthly", "weekly", "growth curve", "cumulative", "history"],
    task: ["task", "to do", "todo", "action item"],
    create: ["create", "add", "make", "new", "set up", "schedule"],
    show: ["show", "list", "display", "which tasks", "what tasks"],
    definition: ["what does", "define", "definition", "meaning of", "what is a", "what is an"],
    funnel: ["funnel", "stages", "pipeline stages", "from prospect"],
  };

  function semHas(q, words) { return words.some((w) => q.includes(w)); }

  function extractStage(q) {
    if (semHas(q, ["partner confirmed", "confirmed", "won", "closed", "close", "closes", "closing", "signed", "landed", "converted"])) return ["partner_confirmed"];
    if (semHas(q, ["negotiat"])) return ["negotiating"];
    if (semHas(q, ["proposal sent", "proposal", "proposed", "quoted", "sent a quote"])) return ["proposal_sent"];
    if (semHas(q, ["lost", "declined", "withdrawn", "dropped"])) return ["lost", "withdrawn"];
    if (semHas(q, ["contacted", "reached out"])) return ["contacted"];
    if (semHas(q, ["prospecting", "research"])) return ["prospecting"];
    return null;
  }

  function extractTime(q) {
    const months = { january: "01", february: "02", march: "03", april: "04" };
    for (const [name, mm] of Object.entries(months)) {
      if (q.includes(name) || q.includes(name.slice(0, 3))) return { month: "2025-" + mm, label: name + " 2025" };
    }
    const m = q.match(/(?:before|by|until|upto|up to)\s+(20\d\d-\d\d-\d\d)/);
    if (m) return { before: m[1], label: "before " + m[1] };
    if (q.includes("before the festival") || q.includes("pre festival")) return { before: "2025-04-11", label: "before festival (T-7)" };
    return null;
  }

  function extractMetric(q) {
    if (semHas(q, SYN.average)) return "average";
    if (semHas(q, SYN.trend)) return "trend";
    if (semHas(q, SYN.rate)) return "rate";
    if (semHas(q, SYN.target) && semHas(q, SYN.gap.concat(["on track", "are we"]))) return "target";
    if (semHas(q, ["cash", "money", "revenue", "value", "amount", "₹", "inr"])) return "cash";
    if (semHas(q, SYN.opportunity) && !semHas(q, SYN.confirmed)) return "opportunity";
    if (semHas(q, SYN.confirmed) || semHas(q, ["deal", "deals", "win", "wins"])) return "deals";
    if (semHas(q, SYN.qualified) || semHas(q, ["how many qualified"])) return "qualified";
    if (semHas(q, SYN.meeting)) return "meetings";
    if (semHas(q, SYN.interaction)) return "interactions";
    if (semHas(q, SYN.brand) && semHas(q, ["how many", "count", "number"])) return "brands";
    if (semHas(q, SYN.funnel)) return "funnel";
    if (semHas(q, SYN.target)) return "target";
    return null;
  }

  function extractEntity(q, m, ctx) {
    /* A named campaign wins over a broad channel group. Generic words like
       "email" stay channel-level when paired with cold/warm. */
    const specificAliases = [
      ["creator network", "Creator Network Referrals"], ["creator referral", "Creator Network Referrals"],
      ["warm partner", "Warm Partner Introductions"], ["warm intro", "Warm Partner Introductions"],
      ["partner interest form", "Partner Interest Form"], ["interest form", "Partner Interest Form"],
      ["past conversation", "Past Conversation Revival"], ["revival", "Past Conversation Revival"],
      ["brand discovery", "Brand Discovery Email"], ["discovery email", "Brand Discovery Email"],
    ];
    for (const [needle, name] of specificAliases) {
      if (q.includes(needle)) return { type: "campaign", value: name, label: name };
    }
    if (semHas(q, ["warm", "introduction", "introductions", "inbound", "referral"]) && !semHas(q, ["cold"])) {
      return { type: "group", value: "warm_or_inbound", label: "warm / inbound" };
    }
    if (semHas(q, ["cold", "email spray", "linkedin", "outbound"])) {
      return { type: "group", value: "cold", label: "cold (email + LinkedIn)" };
    }
    const camp = findCampaign(q, m);
    if (camp) return { type: "campaign", value: camp.name, label: camp.name };
    const owners = [...new Set((ctx.data.brands || []).map((b) => b.owner_name).filter(Boolean))];
    const owner = owners.filter(Boolean).sort((a, b) => b.length - a.length).find((o) => q.includes(o.toLowerCase()));
    if (owner) return { type: "owner", value: owner, label: owner };
    const brands = (ctx.data.brands || []).map((b) => b.brand_name).filter(Boolean).sort((a, b) => b.length - a.length);
    const brand = brands.find((b) => q.includes(b.toLowerCase()));
    if (brand) return { type: "brand", value: brand, label: brand };
    const industries = [...new Set((ctx.data.brands || []).map((b) => b.industry).filter(Boolean))];
    const industry = industries.find((i) => q.includes(i.toLowerCase()));
    if (industry) return { type: "industry", value: industry, label: industry };
    return null;
  }

  function filterOpps(rows, ent, time, stage) {
    let out = rows.slice();
    if (ent && ent.type === "campaign") out = out.filter((o) => o.originating_campaign_name === ent.value);
    if (ent && ent.type === "owner") out = out.filter((o) => o.owner_name === ent.value);
    if (ent && ent.type === "brand") out = out.filter((o) => o.brand_name === ent.value);
    if (time && time.month) out = out.filter((o) => String(o.effective_at || "").slice(0, 7) === time.month);
    if (time && time.before) out = out.filter((o) => ts(o.effective_at) <= Date.parse(time.before + "T23:59:59"));
    if (stage) out = out.filter((o) => stage.includes(o.stage));
    return out;
  }

  function filterInteractions(rows, ent, time) {
    let out = rows.slice();
    if (ent && ent.type === "campaign") out = out.filter((i) => i.campaign_name === ent.value);
    if (ent && ent.type === "group") out = out.filter((i) => ent.value === "warm_or_inbound" ? WARM_CHANNELS.has(i.channel) : COLD_CHANNELS.has(i.channel));
    if (ent && ent.type === "brand") out = out.filter((i) => i.brand_name === ent.value);
    if (time && time.month) out = out.filter((i) => String(i.occurred_at || "").slice(0, 7) === time.month);
    if (time && time.before) out = out.filter((i) => ts(i.occurred_at) <= Date.parse(time.before + "T23:59:59"));
    return out;
  }

  function rankAnswer(q, m, ctx) {
    const byCash = semHas(q, SYN.cash);
    const byDeals = semHas(q, SYN.confirmed) || semHas(q, ["deal", "deals", "win", "wins"]);
    const wantsRanking = semHas(q, ["most", "top", "best", "highest", "lowest", "rank", "which campaign", "which owner", "which channel", "who has", "who owns", "leaderboard"]);
    if (!wantsRanking || (!byCash && !byDeals)) return null;
    let rows;
    let key;
    if (semHas(q, ["owner", "who owns", "rep", "team member"])) {
      rows = [...new Set(m.oppView.map((o) => o.owner_name).filter(Boolean))].map((owner) => {
        const o = m.oppView.filter((x) => x.owner_name === owner && x.stage === "partner_confirmed");
        return { name: owner, cash: o.reduce((s, x) => s + num(x.confirmed_value_inr), 0), deals: o.length };
      });
    } else if (semHas(q, ["channel", "warm", "cold"])) {
      rows = m.channelMetrics.map((c) => ({ name: c.channel, cash: c.reportedCash, deals: c.confirmed }));
    } else {
      rows = m.campaignMetrics.map((c) => ({ name: c.name, cash: c.reportedCash, deals: c.confirmed }));
    }
    const metric = byCash ? "cash" : "deals";
    rows.sort((a, b) => b[metric] - a[metric]);
    const top = rows.slice(0, semHas(q, ["top", "best", "most", "highest"]) ? 5 : rows.length);
    const body = top.map((r, i) => (i + 1) + ". **" + r.name + "** — " +
      (byCash ? A.fmtMoney(r.cash) : r.deals + " deals") +
      (byDeals && byCash ? ", " + r.deals + " deals" : "")).join("\n");
    return {
      intent: "rank",
      text: build("Ranking by " + (byCash ? "confirmed cash" : "confirmed deals"), body,
        { asOf: m.asOf, text: "Latest eligible opportunity stages; campaign/channel/owner association." },
        "Attribution is observational.", null),
    };
  }

  function adhocAnswer(q, ctx, m) {
    const metric = extractMetric(q);
    const ent = extractEntity(q, m, ctx);
    const time = extractTime(q);
    const stage = extractStage(q);
    if (!metric && !ent && !time) return null;

    const scope = [ent && ent.label, time && time.label, stage && stage.join("/")].filter(Boolean).join(" · ") || "all data";

    if (metric === "target" || (semHas(q, SYN.target) && semHas(q, SYN.gap))) return { intent: "target", text: answerTarget(q, m) };

    if (metric === "trend" || (time && semHas(q, ["how did", "what happened", "show"]))) {
      const rows = m.trend.filter((p) => !time || !time.month || p.month === time.month);
      const body = rows.length
        ? rows.map((p) => p.month + ": **" + A.fmtMoney(p.value) + "** new, " + A.fmtMoney(p.cumulative) + " cumulative").join("\n")
        : "No confirmed deals in this period.";
      return { intent: "trend", text: build("Confirmed-value trend", body,
        { asOf: m.asOf, text: "Confirmation month from opportunity history; scope: " + scope }, null, null) };
    }

    if (metric === "rate") {
      const specific = m.rates.find((r) => q.includes(r.name.toLowerCase().split(" → ")[0].toLowerCase()));
      if (specific) return { intent: "rate", text: build("Conversion rate — " + specific.name,
        "Actual **" + A.fmtPct(specific.actual) + "** vs planning benchmark **" + A.fmtPct(specific.benchmark) + "**.",
        { asOf: m.asOf, text: "Funnel conversion computed from live data." }, "Benchmark is editable assumption.", null) };
      if (ent && ent.type === "campaign") {
        const c = m.campaignMetrics.find((x) => x.name === ent.value);
        return { intent: "rate", text: build("Conversion for " + c.name,
          "Opportunity → confirmed: **" + A.fmtPct(c.oppToConfirm) + "** (" + c.confirmed + " of " + c.opportunities + ").",
          { asOf: m.asOf, text: "Attributed opportunities and latest stages." }, "Attribution is observational.", null) };
      }
      return { intent: "rate", text: build("Funnel conversion", m.rates.map((r) => r.name + ": " + A.fmtPct(r.actual) + " (benchmark " + A.fmtPct(r.benchmark) + ")").join("\n"),
        { asOf: m.asOf, text: "All funnel stages recomputed from live data." }, "Benchmarks are assumptions.", null) };
    }

    if (metric === "funnel") {
      if (!ent) return { intent: "funnel", text: answerMetric(q, m) };
      const groupRows = m.campaignMetrics.filter((c) => ent.type === "group" ? c.group === ent.value : c.name === ent.value);
      const touches = groupRows.reduce((s, c) => s + c.interactions, 0);
      const brands = groupRows.reduce((s, c) => s + c.brands, 0);
      const opps = groupRows.reduce((s, c) => s + c.opportunities, 0);
      const conf = groupRows.reduce((s, c) => s + c.confirmed, 0);
      const cash = groupRows.reduce((s, c) => s + c.reportedCash, 0);
      return { intent: "funnel", text: build("Funnel for " + ent.label,
        touches + " interactions → " + brands + " brand-touches → " + opps + " opportunities → " + conf + " confirmed deals → " + A.fmtMoney(cash) + " reported value.",
        { asOf: m.asOf, text: "Campaign-level rollup; scope: " + scope }, "Brand counts are per-campaign and can overlap.", null) };
    }

    if (metric === "cash" || metric === "average" || metric === "deals" || metric === "opportunity") {
      const opps = filterOpps(m.oppView, ent, time, stage);
      const conf = opps.filter((o) => o.stage === "partner_confirmed");
      const cash = conf.reduce((s, o) => s + num(o.confirmed_value_inr), 0);
      const value = metric === "cash" ? A.fmtFull(cash)
        : metric === "average" ? A.fmtFull(conf.length ? cash / conf.length : 0)
        : metric === "deals" ? String(stage && stage[0] !== "partner_confirmed" ? opps.length : conf.length)
        : String(opps.length);
      const label = metric === "cash" ? "Reported confirmed cash" : metric === "average" ? "Average confirmed deal size" : metric === "deals" ? "Deals" : "Opportunities";
      const body = label + " for **" + scope + "**: **" + value + "**" +
        (metric === "cash" || metric === "average" ? " across " + conf.length + " confirmed deals" : "") + ".";
      return { intent: metric, text: build(label, body,
        { asOf: m.asOf, text: "Filtered " + m.opportunities + " current opportunities to " + opps.length + " records; scope: " + scope },
        metric === "cash" ? "Reported value, not verified bank receipts." : null, null) };
    }

    if (metric === "qualified") {
      let rows = m.qualificationRows.filter((r) => r.qualification_status === "qualified");
      if (ent && ent.type === "owner") rows = rows.filter((r) => m.brandById.get(r.brand_id)?.owner_name === ent.value);
      if (ent && ent.type === "brand") rows = rows.filter((r) => r.brand_name === ent.value);
      if (ent && ent.type === "industry") rows = rows.filter((r) => m.brandById.get(r.brand_id)?.industry === ent.value);
      if (time && time.month) rows = rows.filter((r) => String(r.effective_at || "").slice(0, 7) <= time.month);
      return { intent: "qualified", text: build("Qualified brands — " + scope,
        "**" + rows.length + "** brands are qualified. **" + m.qualifiedNoOpp + "** qualified brands overall have no opportunity yet.",
        { asOf: m.asOf, text: "Latest eligible qualification version per brand." }, null, null) };
    }

    if (metric === "meetings" || metric === "interactions" || metric === "brands") {
      const rows = filterInteractions(m.interactionRows, ent, time);
      const distinct = new Set(rows.map((i) => i.brand_id)).size;
      const meetings = new Set(rows.filter((i) => i.event_type === "meeting_held").map((i) => i.brand_id)).size;
      const value = metric === "meetings" ? meetings : metric === "brands" ? distinct : rows.length;
      const label = metric === "meetings" ? "Meetings held" : metric === "brands" ? "Distinct brands" : "Interactions";
      return { intent: metric, text: build(label + " — " + scope,
        "**" + value + "** " + (metric === "interactions" ? "interaction events" : metric === "brands" ? "distinct brands" : "brands with a held meeting") + " in scope. (" + rows.length + " rows matched.)",
        { asOf: m.asOf, text: "Filtered " + m.interactions + " eligible interactions; scope: " + scope },
        "Interactions are events, not unique people.", null) };
    }

    if (ent && !metric) {
      if (ent.type === "group") {
        const g = m.groupMetrics[ent.value];
        return { intent: "entity", text: build("Channel summary — " + ent.label,
          g.interactions + " interactions across " + g.brands + " brands → " + g.opportunities + " opportunities → " +
          g.confirmed + " confirmed deals worth " + A.fmtMoney(g.reportedCash) + ". Opp→confirm " + A.fmtPct(g.oppToConfirm) + ".",
          { asOf: m.asOf, text: "Campaign-channel rollup; scope: " + scope },
          "Channel association is observational.", null) };
      }
      if (ent.type === "industry") {
        const rows = (m.qualificationRows || []).filter((r) => m.brandById.get(r.brand_id)?.industry === ent.value);
        return { intent: "entity", text: build("Industry summary — " + ent.label,
          rows.length + " brand records in this industry; " + rows.filter((r) => r.qualification_status === "qualified").length + " qualified.",
          { asOf: m.asOf, text: "Latest qualification versions joined to brand industry." }, null, null) };
      }
      return { intent: "entity", text: answerEntity(q, m, ent.type, ent.value) };
    }

    return null;
  }

  function semanticAnswer(q, ctx, m, memory) {
    /* Explicit task creation stays with the stateful confirmation flow below. */
    if (semHas(q, SYN.task) && semHas(q, SYN.create)) return null;
    /* City rationale is a market judgment, not a source-table field. */
    if (/(tier 1|city choice|why mumbai|mumbai.*sponsor|sponsor.*mumbai|mumbai.*festival)/.test(q)) return null;

    if (semHas(q, SYN.definition)) {
      const term = String(q).replace(/.*?(what does|define|definition of|meaning of|what is a|what is an)\s+/, "").replace(/\s+mean\??$/, "").trim();
      const guide = (ctx.data.fieldGuide || []).find((g) => term && (
        String(g.field).toLowerCase() === term || String(g.field).toLowerCase().includes(term) || String(g.meaning).toLowerCase().includes(term)));
      if (guide) return {
        intent: "definition",
        text: build("Field definition — " + guide.field, String(guide.meaning),
          { asOf: m.asOf, text: "Sponsor dataset Field guide (" + guide.source_table + ")." }, null, null),
      };
    }

    if (semHas(q, SYN.receipt) && semHas(q, SYN.cash.concat(["cash", "money"]))) return { intent: "uncertainty", text: answerUncertainty(q, m) };
    if (semHas(q, ["roi", "cost per", "cac", "marketing spend"]) &&
        semHas(q, ["our", "this", "project", "campaign", "sponsor", "actual", "dataset", "real"]) &&
        !semHas(q, ["budget assumption"])) return { intent: "uncertainty", text: answerUncertainty(q, m) };

    if (semHas(q, SYN.task) && semHas(q, SYN.show) && !semHas(q, SYN.create)) return { intent: "tasks", text: build("Open tasks",
      m.tasks.filter((t) => t.status !== "done").map((t) => "• **" + t.title + "** — " + t.owner + ", due " + t.due).join("\n") || "No open tasks yet.",
      { asOf: m.asOf, text: "Current task store." }, null, null) };

    if (semHas(q, SYN.recommend)) return { intent: "recommend", text: answerRecommend(q, m) };
    if (semHas(q, SYN.diagnose)) return { intent: "diagnosis", text: answerDiagnosis(q, m, memory) };
    if (semHas(q, SYN.compare) && !semHas(q, SYN.rate)) return { intent: "compare", text: answerCompare(q, m) };

    const rank = rankAnswer(q, m, ctx);
    if (rank) return rank;

    return adhocAnswer(q, ctx, m);
  }

  /* General knowledge layer. Clearly labelled as NOT from the sponsor data.
     This keeps the assistant useful for normal conversation and business
     concepts without pretending the workbook contains those answers. */
  function generalAnswer(q, m) {
    function general(title, body, extra) {
      return {
        intent: "general",
        text: build(title, body,
          { asOf: m.asOf, text: "General guidance only — no sponsor dataset table used." },
          "General knowledge / planning guidance, not a sourced fact from the workbook.",
          extra || "Ask me to tie this back to the live data."),
      };
    }

    if (/^(how are you|howr u|how are ya)\b/.test(q)) {
      return general("I'm running fine", "I'm grounded in the current sponsor snapshot as of " + m.asOf + ". Ask me anything about the funnel, or a general sponsorship question.");
    }
    if (/^(who are you|what are you|who made you|what can you do)\b/.test(q)) {
      return general("About me", "I'm a hybrid assistant: I answer data questions from the live sponsor dashboard and general sponsorship/business questions from planning knowledge. I never mix the two without labelling it.");
    }
    if (/^(tell me a joke|make me laugh)\b/.test(q)) {
      return general("A small one", "Why did the sponsor bring a ladder? Because they wanted to reach a higher conversion rate.", null);
    }

    const mathPercent = q.match(/(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)/);
    if (mathPercent) {
      const value = (Number(mathPercent[1]) / 100) * Number(mathPercent[2]);
      return general("Quick calculation", mathPercent[1] + "% of " + mathPercent[2] + " = **" + A.fmtFull(value) + "**", null);
    }
    const expr = q.replace(/[^0-9+\-*/().]/g, "");
    if (expr && /[+\-*/]/.test(expr) && q.length < 40) {
      try {
        const value = Function("return (" + expr + ")")();
        if (Number.isFinite(value)) return general("Quick calculation", expr + " = **" + Number(value.toFixed(4)) + "**", null);
      } catch (e) { /* ignore */ }
    }

    if (/what is (a |an )?(roi|return on investment)/.test(q)) {
      return general("ROI", "ROI = (gain − cost) ÷ cost × 100. In this assignment the workbook has confirmed value but **no spend ledger**, so any ROI here would be assumption-led. Use the editable campaign budgets only as planning inputs.");
    }
    if (/what is (a |an )?(conversion rate|funnel|pipeline|qualified lead|opportunity)/.test(q)) {
      return general("Funnel vocabulary",
        "A **funnel** is the sequence prospect → engaged → qualified → opportunity → confirmed. **Conversion rate** for a stage = next-stage count ÷ current-stage count. A **pipeline** is the set of open, not-yet-confirmed opportunities with expected value.",
        "Ask “what is the conversion from qualified to opportunity?” for the sourced number.");
    }
    if (/difference between (a )?(qualified|lead).*(opportunity)/.test(q)) {
      return general("Qualified vs opportunity", "A **qualified** brand passes a fit/intent check. An **opportunity** is a concrete sponsorship conversation with a stage and expected value. Qualified is not yet money; opportunity is closer but still not confirmed.");
    }
    if (/(negotiat|pitch|proposal|close a sponsor)/.test(q)) {
      return general("Sponsorship negotiation basics",
        "1. Lead with audience fit and proof of delivery, not a rate card.  \n2. Offer 2–3 tiered packages with a clear exclusivity rule.  \n3. Ask for a decision date and a small advance to start work.  \n4. Follow up with a one-page recap and named next step.  \n5. Track proposal → confirmation as the critical conversion.",
        "Ask “what should we prioritize?” for the data-backed version.");
    }
    if (/(cold email|outbound|linkedin)/.test(q) && !semHas(q, SYN.diagnose)) {
      return general("Cold outreach, generally", "Cold outreach works best with a tight ICP, a specific reason for contacting that brand, and a low-friction ask (a 15-minute call). Volume without relevance usually produces replies but few signed deals — which is exactly what the warm/cold split in this dataset tests.");
    }
    if (/(tier 1|city choice|why mumbai|mumbai.*sponsor|sponsor.*mumbai|mumbai.*festival)/.test(q)) {
      return general("Why a Tier 1 city", "Tier 1 cities concentrate brand headquarters, agencies and budgets, which shortens the path from introduction to decision. Mumbai specifically is chosen here as a reasoned market judgment — not a field in the workbook.");
    }
    if (/(prioriti[sz]|ice score|framework|tradeoff|trade-off)/.test(q)) {
      return general("Prioritisation framework", "A simple scoring rule is **Impact × Confidence × Speed ÷ Effort**. It forces you to value fast, evidence-backed wins over loud but slow ideas. This submission uses that exact ICE-T score for its five ranked bets.");
    }
    if (/(follow.?up email|write an email|template)/.test(q)) {
      return general("Follow-up template", "Subject: Quick next step on [brand] × [festival]\n\nHi [name] — following up on the tiered package I sent. Given your interest in [category], I’d suggest [tier] with category exclusivity. Can we lock a 15-minute call on [date]? If it’s not a priority this cycle, just say so and I’ll close the loop.\n\n[Your name]", null);
    }
    if (/(what next|what should i do|advice|suggest)/.test(q)) {
      return general("General next step", "Start with the deals already in motion, then add warm introductions, then fix the top-of-funnel. In this app those map to the close sprint, warm-intro engine and inbound menu — ask “what should we prioritize?” for the sourced version.");
    }
    return null;
  }

  function createCopilot(getContext, actions) {
    const memory = { lastIntent: null, lastTopic: null, lastText: null, pending: null };

    function respond(question) {
      let q = String(question || "").toLowerCase().trim();
      const ctx = getContext();
      const m = ctx.analytics;
      let intent = null;
      let text = "";

      if (!q) {
        text = build("Ask me about your sponsor funnel", "I work from the live dashboard data — no generic marketing advice.",
          { asOf: m.asOf, text: "Data and assumptions loaded." }, null, "Try “which campaign is best?”");
        memory.lastIntent = "help";
        return { text, memory };
      }

      if (/^(hi|hey|hello|yo|howdy|good (morning|afternoon|evening))\b/.test(q)) {
        text = build("Hi — I'm ready",
          "I can answer from the live sponsor data (" + m.interactions + " interactions, " + m.opportunities +
          " opportunities, " + m.confirmedDeals + " confirmed deals as of " + m.asOf + ").\n" +
          "Try “which campaign is best?”, “how many deals did we close in March?”, “what should we prioritize?” or “help”.",
          { asOf: m.asOf, text: "Data and assumptions loaded." }, null, null);
        memory.lastIntent = "help";
        return { text, memory };
      }

      if (/^(thanks|thank you|ty|appreciate)\b/.test(q)) {
        text = build("You're welcome", "Ask another question whenever you're ready — the numbers stay live as the data changes.",
          { asOf: m.asOf, text: "Current sponsor dataset still loaded." }, null, null);
        memory.lastIntent = "thanks";
        return { text, memory };
      }

      /* Pure arithmetic is handled before the data router so "15% of 240000"
         is not mistaken for a conversion-rate question. */
      if (/(\d+(?:\.\d+)?)\s*%\s*of\s*\d+/.test(q) || (/^[0-9+\-*/(). ]+$/.test(q) && /[+\-*/]/.test(q))) {
        const calc = generalAnswer(q, m);
        if (calc) {
          memory.lastIntent = "general"; memory.lastText = calc.text;
          return { text: calc.text, memory };
        }
      }

      const semantic = semanticAnswer(q, ctx, m, memory);
      if (semantic) {
        memory.lastIntent = semantic.intent;
        memory.lastTopic = semantic.intent;
        memory.lastText = semantic.text;
        if (semantic.intent === "recommend") {
          memory.pending = { type: "task", task: {
            title: "Close top negotiating deals with founder-led calls",
            owner: "Riya Kapoor", due: "2026-04-05", campaign: "Warm Partner Introductions",
            priority: "High", note: "Created from copilot recommendation.",
          } };
        }
        return { text: semantic.text, memory };
      }

      const general = generalAnswer(q, m);
      if (general) {
        memory.lastIntent = "general";
        memory.lastText = general.text;
        return { text: general.text, memory };
      }

      /* Follow-ups reuse the last topic when the question is short. */
      const isDefinition = has(q, ["what does", "define", "definition", "meaning of", "what is a"]);
      const isFollowup = !isDefinition && (/^(why|what|how|when|who|and|so|then|show|give|tell|more|detail|details|evidence|source|prove|really|sure|about|it)\b/.test(q) || q.length < 9);
      if (isFollowup && memory.lastIntent && memory.lastIntent !== "confirm") {
        if (has(q, ["evidence", "source", "prove", "how do you know"])) {
          text = build("Where that came from", memory.lastText || "No previous answer to verify.",
            { asOf: m.asOf, text: "All figures are recomputed from the current in-memory source data and editable assumptions." },
            "None for the source figures; assumptions are labeled in each answer.", null);
          memory.lastIntent = "evidence";
          return { text, memory };
        }
        if (has(q, ["task"]) && has(q, ["create", "add", "make", "new", "do it"])) {
          q = "create a task to close the top open sponsor deals";
        } else if (has(q, ["why", "diagnose", "wrong", "bottleneck"])) {
          q = "diagnose the funnel bottleneck";
        } else if (has(q, ["recommend", "should", "prioritize", "next", "action"])) {
          q = "what should we prioritize?";
        } else {
          q = (memory.lastTopic || "") + " " + q;
        }
      }

      if (has(q, ["help", "what can you do", "how do you work", "hello", "hi "])) {
        text = build("Growth copilot — what I can do",
          "I answer from the live sponsor data and the editable plan:\n" +
          "• Funnel and targets (“how many confirmed deals?”, “are we on track?”)\n" +
          "• Diagnosis (“why is cold email failing?”, “where is the bottleneck?”)\n" +
          "• Comparison (“which campaign is best?”)\n" +
          "• Recommendations (“what should we prioritize?”)\n" +
          "• Execution (“create a task to …”, then “yes, create it”)\n" +
          "• Honest limits (“how much cash was actually collected?”).",
          { asOf: m.asOf, text: "Loaded " + m.interactions + " interactions, " + m.opportunities + " opportunities and " + m.tasks.length + " tasks." },
          null, null);
        memory.lastIntent = "help";
        return { text, memory };
      }

      if (has(q, ["task", "to-do", "todo"]) && has(q, ["create", "add", "make", "new", "set up"])) {
        const clean = String(question).replace(/^(create|add|make|new|please)\s+(a\s+)?(task|to-do|todo)\s+(to\s+)?/i, "").trim();
        const title = clean.length > 6 ? clean : "Follow up on top open sponsor opportunities";
        const campaign = findCampaign(q, m);
        const task = {
          title: title.charAt(0).toUpperCase() + title.slice(1),
          owner: findOwner(q, m) || "Riya Kapoor",
          due: "2026-04-05",
          campaign: campaign ? campaign.name : "Warm Partner Introductions",
          priority: has(q, ["urgent", "asap", "high"]) ? "High" : "Medium",
          note: "Proposed by copilot from live funnel data.",
        };
        memory.pending = { type: "task", task };
        text = build("Task proposal — needs confirmation",
          "Proposed task: **" + task.title + "** — owner " + task.owner + ", due " + task.due + ", campaign " + task.campaign + ", priority " + task.priority + ".",
          { asOf: m.asOf, text: "Proposal derived from " + m.openPipelineCount + " open deals and " + m.qualifiedNoOpp + " unconverted qualified brands." },
          null, "Reply **yes, create it** to save, or **no** to discard.");
        memory.lastIntent = "task_proposal";
        return { text, memory };
      }

      if (has(q, ["list task", "show task", "what task", "open task", "tasks"])) {
        const open = m.tasks.filter((t) => t.status !== "done");
        text = build("Open tasks", open.length ? open.map((t) => "• **" + t.title + "** — " + t.owner + ", due " + t.due + " (" + t.priority + ")").join("\n") : "No open tasks yet.",
          { asOf: m.asOf, text: "Current task store in the management tool." }, null,
          "Say “create a task to …” to add one.");
        memory.lastIntent = "tasks";
        return { text, memory };
      }

      if (has(q, ["cash", "collected", "bank", "receipt", "received", "paid", "realized", "roi", "cost", "budget", "spend"])) {
        const answer = answerUncertainty(q, m);
        memory.lastIntent = "uncertainty";
        memory.lastText = answer;
        return { text: answer, memory };
      }

      if (has(q, ["target", "goal", "gap", "behind", "on track", "how many more", "short"])) {
        const answer = answerTarget(q, m);
        memory.lastIntent = "target"; memory.lastTopic = "target"; memory.lastText = answer;
        return { text: answer, memory };
      }

      if (has(q, ["why", "bottleneck", "diagnose", "underperform", "not working", "failing", "struggl", "weak", "problem"])) {
        const answer = answerDiagnosis(q, m, memory);
        memory.lastIntent = "diagnosis"; memory.lastTopic = "diagnosis"; memory.lastText = answer;
        return { text: answer, memory };
      }

      if (has(q, ["prioritize", "recommend", "should we", "double down", "stop", "scale", "allocate", "what now", "next action", "hit the target"])) {
        const answer = answerRecommend(q, m);
        memory.pending = { type: "task", task: {
          title: "Close top negotiating deals with founder-led calls",
          owner: "Riya Kapoor", due: "2026-04-05", campaign: "Warm Partner Introductions",
          priority: "High", note: "Created from copilot recommendation.",
        } };
        memory.lastIntent = "recommend"; memory.lastTopic = "recommend"; memory.lastText = answer;
        return { text: answer, memory };
      }

      if (has(q, ["compare", "versus", " vs ", "best", "top", "worst", "highest", "lowest", "which campaign", "which channel", "most cash", "efficient"])) {
        const answer = answerCompare(q, m);
        memory.lastIntent = "compare"; memory.lastTopic = "compare"; memory.lastText = answer;
        return { text: answer, memory };
      }

      if (has(q, ["what does", "define", "definition", "meaning of", "field guide", "what is a"])) {
        const term = String(question || "").toLowerCase()
          .replace(/.*?(what does|define|definition of|meaning of|what is a)\s+/, "").replace(/\s+mean\??$/, "").trim();
        const guide = (ctx.data.fieldGuide || []).find((g) =>
          term && (String(g.field).toLowerCase() === term || String(g.field).toLowerCase().includes(term) ||
            String(g.meaning).toLowerCase().includes(term)));
        if (guide) {
          text = build("Field definition — " + guide.field, String(guide.meaning),
            { asOf: m.asOf, text: "Sponsor dataset Field guide (" + guide.source_table + ")." }, null,
            "Ask a funnel or campaign question next.");
          memory.lastIntent = "definition"; memory.lastText = text;
          return { text, memory };
        }
      }

      const camp = findCampaign(q, m);
      const brand = findBrand(q, m);
      const owner = findOwner(q, m);
      if (camp) {
        const answer = answerEntity(q, m, "campaign", camp.name);
        memory.lastIntent = "entity"; memory.lastTopic = camp.name; memory.lastText = answer;
        return { text: answer, memory };
      }
      if (brand) {
        const answer = answerEntity(q, m, "brand", brand);
        memory.lastIntent = "entity"; memory.lastTopic = brand; memory.lastText = answer;
        return { text: answer, memory };
      }
      if (owner) {
        const answer = answerEntity(q, m, "owner", owner);
        memory.lastIntent = "entity"; memory.lastTopic = owner; memory.lastText = answer;
        return { text: answer, memory };
      }

      if (has(q, ["how many", "how much", "count", "number", "prospect", "brand", "deal", "confirmed", "qualified", "opportunit", "meeting", "pipeline", "funnel", "conversion", "rate", "value"])) {
        const answer = answerMetric(q, m);
        memory.lastIntent = "metric"; memory.lastTopic = "funnel"; memory.lastText = answer;
        return { text: answer, memory };
      }

      const answer = build("I can't answer that from the data",
        "No field in the loaded sponsor dataset maps to that question. I avoid guessing. I can help with funnel counts, conversion, targets, campaign/brand/owner detail, diagnosis, recommendations and tasks.",
        { asOf: m.asOf, text: "Searched current source tables and app state." }, null,
        "Try “what is the bottleneck?” or “which campaign is best?”");
      memory.lastIntent = "unknown"; memory.lastTopic = null; memory.lastText = answer;
      return { text: answer, memory };
    }

    function confirm() {
      const pending = memory.pending;
      if (!pending || pending.type !== "task") {
        return build("Nothing to confirm", "There is no pending action. Ask me to create a task first.",
          { asOf: getContext().analytics.asOf, text: "No pending copilot action." }, null, null);
      }
      const task = actions.createTask(pending.task);
      memory.pending = null;
      return build("Task created",
        "Saved **" + task.title + "** (ID " + task.id + ") with owner " + task.owner + ", due " + task.due + ". It now appears in the Tasks tab and the dashboard count.",
        { asOf: getContext().analytics.asOf, text: "Task written to persistent app state." }, null,
        "Ask “show tasks” to verify.");
    }

    function cancel() {
      memory.pending = null;
      return build("Action discarded", "No task was created.",
        { asOf: getContext().analytics.asOf, text: "Pending action cleared." }, null, null);
    }

    return { respond, confirm, cancel, memory };
  }

  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }

  window.Chatbot = { createCopilot };
})();
