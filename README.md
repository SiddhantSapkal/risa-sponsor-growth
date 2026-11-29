# RISA Growth APM Assignment — Challenge B (Sponsorship Growth)

**Candidate:** Siddh  
**Chosen city:** Mumbai  
**Chosen challenge:** Challenge B — maximize sponsorship cash collected before the festival.

## 1. What is submitted

| Deliverable | Location |
|---|---|
| Exactly 3-slide strategy PDF (name on slide 1; light flowchart theme) | `slides/Growth_Strategy_3_Slides.pdf` |
| Working product (dashboard + management tool + embedded copilot) | `index.html` + `styles.css` + `analytics.js` + `chatbot.js` + `app.js` + `data.js` |
| Local demo server | `server.py` |
| This README | `README.md` |
| Reproducible data export | `export_data.py` |
| Slide source | `slides/generate_slides.py` |

**Live deployed demo:** **https://siddhantsapkal.github.io/risa-sponsor-growth/**

**Local demo:** run `python server.py`, then open **http://127.0.0.1:8765/index.html**.  
The app is fully static (no build step, no API key, no backend). It can also be opened directly as `index.html`; using the server is recommended for consistent browser storage.

**Deployment:** GitHub Pages (free), deployed directly from the `main` branch of `SiddhantSapkal/risa-sponsor-growth`. No paid tools or external AI APIs were used.

---

## 2. Why Mumbai, why Challenge B

**Mumbai** is chosen because it has the densest concentration of brand headquarters, advertising agencies and startup budgets among Tier 1 Indian cities. Sponsorship growth is a trust-and-introduction business; a Mumbai campus festival can pack many high-intent brand conversations into a short pre-festival window. This is a reasoned market judgment, **not** a field in the supplied dataset.

**Challenge B** was chosen over Attendee Growth because the sponsor data contains a decision-ready, counterintuitive result:

- Warm introductions + inbound + creator referrals generated **₹22.4L** of **₹22.4L (100%)** confirmed value from just **168 interactions / 44 brands**.
- Cold email + LinkedIn generated **782 interactions / 141 brands / 33 opportunities / ₹0 confirmed**.

That makes prioritization and tradeoffs explicit — the part of the rubric most submissions will hand-wave.

---

## 3. Data sources and how facts were derived

### Source
`Sponsor Dataset.xlsx` from the assignment pack. All records are synthetic (`fictional = true`). The workbook's *Read me* and *Field guide* sheets were followed.

### Export and hygiene (`export_data.py`)
| Table | Raw rows | Rows used | Rule |
|---|---:|---:|---|
| brands | 180 | 180 | dedupe `brand_id` |
| contacts | 270 | 270 | dedupe `contact_id` |
| sponsor interactions | 953 | 950 | dedupe `interaction_id` |
| brand qualification | 434 | 433 | dedupe `history_id` |
| partner opportunities | 58 | 58 | dedupe `opportunity_id` |
| opportunity history | 230 | 228 | dedupe `history_id` |
| sponsor campaigns | 6 | 6 | dedupe `sponsor_campaign_id` |
| targets | 2 | 2 | full versions, dated |
| activations | 3 | 3 | dedupe `activation_id` |
| field guide | 87 | 87 | definitions |

Identical source IDs repeated after an import retry were removed; separate attempts by the same contact/brand were **kept**.

### Snapshot logic
Every selected date means **end of day in Asia/Kolkata**. Interaction events and history rows are only eligible if their timestamp is ≤ the selected as-of date. For full-state history tables, the **latest eligible version per entity** is used. Planned dates are never treated as outcomes.

### Definitions used consistently
- **Prospect:** a brand in the source list created by the as-of date (180 at 2025-04-20).
- **Engaged brand:** distinct brand with a positive reply, held meeting, received introduction or inbound interest form.
- **Qualified brand:** latest `qualification_status = qualified`.
- **Opportunity:** distinct `opportunity_id`; stage is its latest eligible history version (plus any user edit, see §6).
- **Confirmed deal:** latest stage `partner_confirmed`.
- **Reported confirmed value:** `confirmed_value_inr` on confirmed opportunities. **This is not proof of bank receipt.**
- **Modeled cash before festival:** reported confirmed value × editable collection rate (default 85%).
- **Warm/inbound:** channels `introduction` and `web_inbound` (Warm Partner Introductions, Creator Network Referrals, Partner Interest Form). **Cold:** `email` and `linkedin`.
- **Campaign attribution:** observational association via `originating_campaign_name`; never called causal.

### Sourced facts at 2025-04-20 (all from the dataset)
| Metric | Value |
|---|---:|
| Brands / contacts | 180 / 270 |
| Interactions | 950 |
| Distinct brands contacted | 180 |
| Engaged brands | 79 |
| Qualified brands | 60 |
| Qualified brands with no opportunity | 18 |
| Opportunities | 58 |
| Confirmed deals | 24 |
| Reported confirmed value | ₹22,40,000 |
| Average / median confirmed deal | ₹93,333 / ₹92,500 |
| Open pipeline (8 negotiating + 6 proposal_sent) | ₹10,50,000 |
| Revised target (effective 2025-03-15) | 55 qualified, 28 confirmed |
| Warm/inbound | 168 interactions, 44 brands, 25 opps, 24 confirmed, ₹22.4L (96% opp→confirm) |
| Cold | 782 interactions, 141 brands, 33 opps, 0 confirmed, ₹0 |
| Spend / bank receipts | **not present in the dataset** |

---

## 4. Target model and detailed calculations

### 2025 baseline equivalent
`₹22,40,000 reported × 85% collection assumption = ₹19,04,000 ≈ ₹19.0L` modeled cash before the festival.

### Funnel model (2026 plan, Mumbai)

| Stage | 2025 evidence | 2026 Base | 2026 Stretch |
|---|---:|---:|---:|
| Prospect brands | 180 | 220 | 280 |
| Warm/inbound engaged | 44 (24% of prospects) | 55 (25%) | 84 (30%) |
| Qualified brands | 60 | 42 (75% of warm) | 63 (75% of warm) |
| Opportunities | 58 total / 25 warm | 31 (~74% of qualified) | 50 (~79% of qualified) |
| Confirmed deals | 24 | 24 (77% of opps) | 40 (80% of opps) |
| Average confirmed deal | ₹93,333 | ₹95,000 | ₹1,05,000 |
| Reported confirmed value | ₹22.4L | `24 × 95,000 = ₹22.8L` | `40 × 1,05,000 = ₹42.0L` |
| Modeled cash before festival (85%) | ₹19.0L | **₹19.4L** | **₹35.7L** |

**Why the numbers are defensible**

- The 96% warm opp→confirm rate is based on only 25 opportunities; planning deliberately uses 77–80%, still above the 70% benchmark but far below the observed rate.
- The 18 qualified brands with no opportunity are the bridge from qualification to proposals.
- The stretch adds 100 sourced/enriched brands and triples warm-intro capacity (alumni + creators + inbound form); 30% warm engagement is an assumption, not a historical fact.
- Deal-size uplift to ₹1.05L comes from tiered packages and category exclusivity — also an assumption.
- Stretch uplift: `35.7 / 19.04 − 1 ≈ 88%` versus 2025 modeled cash. Base is essentially flat, which is the honest starting point before new capacity is built.

### Cash-collection assumption
The sponsor workbook has `confirmed_value_inr` but **no receipts, payment dates or collection status**. The 85% pre-festival collection rate is an explicit planning assumption, editable in the *Data & assumptions* tab. The app and copilot always say "modeled cash", never "collected cash".

---

## 5. Prioritization framework and the five bets

**Framework: ICE-T** = `Impact × Confidence × Speed ÷ Effort` (Impact 1–5, Confidence 1–5, Speed 1–5 where 5 = <2 weeks, Effort 1–5 where 1 = low).

| Rank | Bet | I | C | S | E | Score | Expected contribution | Budget / time | Decision |
|---:|---|---:|---:|---:|---:|---:|---|---|---|
| 1 | 14-day close sprint on 14 open deals | 4 | 5 | 5 | 2 | **50** | 60% win × ₹10.5L ≈ ₹6.3L | ₹0.5L · W1–2 | Double down |
| 2 | Warm intro engine (alumni + creators) | 5 | 5 | 4 | 3 | **33** | ~₹12–15L incremental | ₹1.5L · W1–10 | Double down |
| 3 | Inbound sponsor menu + tiered pricing | 4 | 4 | 4 | 2 | **32** | ₹5–7L via 35 inbound brands and ₹1L+ avg deal | ₹0.75L · W1–6 | Fund |
| 4 | Qualified-gap reactivation | 3 | 4 | 4 | 2 | **24** | 18 × 50% opp × 70% confirm × ₹93k ≈ ₹2–3L | ₹0.25L · W2–5 | Selective |
| 5 | Cold email / LinkedIn spray | 1 | 1 | 2 | 4 | **0.5** | Historically ₹0 from 782 touches | ₹0.5L cap · W1–12 | Deprioritize |

**Dependencies:** bet 3 supplies the pricing bet 1 needs; bet 2 supplies the pipeline bet 1 converts.  
**Explicitly avoided:** untargeted mass outreach, in-kind-only deals (4 opportunities, zero cash) and discount-led races to the bottom.

---

## 6. The working product

The UI is deliberately simple but lively: a **bright light palette** (mint, blue, amber, violet, rose), larger readable typography, three tabs, collapsible sections and a persistent floating copilot instead of a crowded dashboard.

### Tabs
1. **Dashboard** — four KPI cards, an executive diagnosis banner, and six lightweight figures: a proportional funnel diagram, progress-to-target bars, a grouped warm-vs-cold comparison, a cumulative confirmed-value line chart, conversion-health cards and a campaign cash ranking. The as-of date selector (2025-01-15 → 2025-04-20) rebuilds every figure and prevents future outcomes leaking into earlier snapshots.
2. **Manage** — four collapsible sections: campaign budgets, tasks, pipeline (editable stage/value for all 58 opportunities) and data & assumptions (source tables, search, JSON import/export, collection rate, cash target and benchmarks). Edits append a new effective version at the selected as-of date and flow into every analytics and chatbot answer.
3. **Copilot** — full chat view with suggestion chips, approval queue and grounding cards. A compact **floating copilot** is also available from a button in the bottom-right corner on **every tab**, sharing the same conversation, memory and task-confirmation flow.

### Persistence
State is stored in browser `localStorage` under `risa_sponsor_state_v1`: data, as-of date, assumptions, campaign budgets, opportunity overrides, tasks, chat and copilot memory. **Reset demo state** restores the original dataset.

### Testing changed data
Reviewers can change underlying data in two ways:
- Edit an opportunity stage/value or a campaign budget in *Manage*.
- Download the data JSON, edit any field, and load it back from *Manage → Data & assumptions*. All views and chatbot calculations use the replaced data.

---

## 7. Embedded AI Growth Analyst & Copilot

This is a **grounded analyst**, not a decorative chatbot. It has no hardcoded answer strings for specific metrics: it reads the current analytics object, which is recomputed from in-memory data on every change. A semantic layer extracts **metrics, entities, stages and time filters** from natural phrasing, so it handles questions it was not explicitly taught, e.g. “how many deals did we close in March?”, “average deal size for creator referrals”, “which owner has the most confirmed cash?” or “what happened in February?”.

### What it does
- **Understands data:** funnel counts, conversion rates, targets vs actuals, budgets, pipeline, tasks, campaign/brand/owner detail, as-of date, field-guide definitions.
- **Diagnoses:** cold-vs-warm comparison, bottleneck detection against explicit benchmarks, evidence vs assumption separation.
- **Recommends:** prioritized actions with numeric expected contribution from live data.
- **Connects to execution:** proposes a task, waits for explicit confirmation ("yes, create it"), then writes it to the task store; "no" discards it.
- **Handles follow-ups:** "why?", "show evidence", "what should we do?", "create it", "show tasks" reuse the last topic.
- **Handles general questions too:** a clearly labelled general layer answers greetings, definitions (ROI, funnel, conversion rate), negotiation advice, prioritisation frameworks, quick arithmetic and simple business conversation. Those answers explicitly say they are **general guidance, not sourced from the workbook**.
- **Handles uncertainty:** refuses to claim actual cash collected (no receipts), sourced ROI (no spend), or answers outside the dataset.

Every answer ends with **Evidence (as of …)** and **Assumption** lines. Evidence always cites the loaded tables and the selected as-of date.

### Example questions it handles
- "Which campaign is best?" / "Compare warm and cold" / "Which owner has the most confirmed cash?"
- "Why is cold email not working?" / "Where is the bottleneck?" / "What is leaking in the funnel?"
- "Are we on track?" / "How many more deals do we need?" / "How many deals did we close in March?"
- "What was the average deal size for creator referrals?" / "How many interactions did Brand Discovery Email send in March?"
- "What is the conversion from qualified to opportunity?" / "Funnel for warm introductions" / "What happened in February?"
- "What should we prioritize?" → then "Yes, create it." → then "Show tasks."
- "How much cash was actually collected?" → honest limitation answer
- "Beardo", "Riya Kapoor", "What about cold?", "What does qualified mean?", "help"

### Complete workflow demo
Click **▶ Run guided workflow** at the top. It demonstrates: best campaign → cold-channel diagnosis → recommendation → task proposal → user confirmation → task created in the management tool → follow-up question → refusal to invent cash-receipt evidence.

---

## 8. Tools used

| Tool | Use | Plan |
|---|---|---|
| Python 3.12 + pandas/openpyxl | Read workbook, dedupe, generate `data.js` | Free/local |
| ReportLab | Generate the 3-slide PDF | Free/local |
| HTML + CSS + vanilla JavaScript | Static product, SVG charts, localStorage persistence | Free/local |
| Chromium browser | Functional testing of views, edits, persistence and chat | Free/local |
| No paid tools, no external AI API, no live integrations | As allowed by the assignment | — |

Everything reused was written for this submission; no template or third-party dashboard/ChatGPT service was used.

---

## 9. Known limitations

1. All source records are synthetic; the city rationale and all 2026 funnel rates are reasoned assumptions, not external research findings.
2. No spend ledger exists, so budgets are planning assumptions; "cash per ₹1k" is an efficiency indicator, not ROI.
3. No receipts/payment dates exist, so actual cash collected cannot be verified; only reported confirmed value and modeled cash are shown.
4. Campaign attribution is observational. Warm channels may simply attract higher-intent brands; the app never claims proven causality.
5. The 96% warm opp→confirm rate is based on 25 opportunities; stretch planning uses a more conservative 80%.
6. The copilot is a deterministic, data-grounded semantic NLU engine (entity/metric/stage/time extraction + rules). It understands many untrained phrasings, but it is not a general LLM and will say so when a question is outside its data.
7. `localStorage` is per browser/profile; there is no multi-user sync or authentication.
8. As-of filtering uses the workbook's naive IST timestamps; the date picker means end-of-day IST.
9. Opportunity/task edits are appended as effective versions at the selected as-of date. Moving the as-of date earlier intentionally hides edits made later.
10. The stretch target requires 100 additional prospects and 3× warm-intro capacity; execution risk is real and is why it is labelled stretch, not base.

---

## 10. How to change the candidate name

Edit the string `"Siddh"` in `slides/generate_slides.py` (slide 1 `drawRightString`) and in this README, then run:

```bash
python slides/generate_slides.py
```
