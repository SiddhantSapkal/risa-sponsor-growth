"""
Rebuild data.js from the original Sponsor Dataset.xlsx.

The workbook is the authoritative source. We deduplicate exact repeats of
stable IDs (as the workbook's Read me sheet instructs) and keep every field
needed by the dashboard and the grounded chatbot.
"""
from __future__ import annotations

import json
import os
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = (
    r"C:\Users\siddh\Downloads\Datasets-20261128T051026Z-1-001"
    r"\Datasets-20261128T051026Z-1-001\Datasets\Sponsor Dataset.xlsx"
)
OUTPUT = os.path.join(HERE, "data.js")


def clean(value):
    if value is None:
        return None
    if isinstance(value, float) and pd.isna(value):
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat(sep=" ")
    return value


def rows(df: pd.DataFrame, columns: list[str]) -> list[dict]:
    out = []
    for _, row in df.iterrows():
        out.append({c: clean(row.get(c)) for c in columns if c in df.columns})
    return out


def load(xl, sheet: str, id_col: str | None = None) -> tuple[pd.DataFrame, int]:
    df = pd.read_excel(xl, sheet_name=sheet)
    raw = len(df)
    for c in df.select_dtypes(include="object"):
        df[c] = df[c].astype(str).str.strip()
        df[c] = df[c].replace({"nan": None, "NaT": None, "None": None})
    if id_col:
        df = df.drop_duplicates(subset=[id_col])
    return df, raw


def main() -> None:
    xl = pd.ExcelFile(SOURCE)
    counts: dict[str, dict] = {}

    event, n = load(xl, "Event")
    counts["event"] = {"raw": n, "deduped": len(event)}

    targets, n = load(xl, "Targets")
    counts["targets"] = {"raw": n, "deduped": len(targets)}

    campaigns, n = load(xl, "Sponsor campaigns", "sponsor_campaign_id")
    counts["campaigns"] = {"raw": n, "deduped": len(campaigns)}

    brands, n = load(xl, "Brands", "brand_id")
    counts["brands"] = {"raw": n, "deduped": len(brands)}

    contacts, n = load(xl, "Sponsor contacts", "contact_id")
    counts["contacts"] = {"raw": n, "deduped": len(contacts)}

    interactions, n = load(xl, "Sponsor interactions", "interaction_id")
    counts["interactions"] = {"raw": n, "deduped": len(interactions)}

    qualifications, n = load(xl, "Brand qualification", "history_id")
    counts["qualifications"] = {"raw": n, "deduped": len(qualifications)}

    opportunities, n = load(xl, "Partner opportunities", "opportunity_id")
    counts["opportunities"] = {"raw": n, "deduped": len(opportunities)}

    opp_history, n = load(xl, "Opportunity history", "history_id")
    counts["opportunityHistory"] = {"raw": n, "deduped": len(opp_history)}

    activations, n = load(xl, "Sponsor activations", "activation_id")
    counts["activations"] = {"raw": n, "deduped": len(activations)}

    field_guide, n = load(xl, "Field guide")
    counts["fieldGuide"] = {"raw": n, "deduped": len(field_guide)}

    payload = {
        "meta": {
            "sourceFile": os.path.basename(SOURCE),
            "event": rows(event, list(event.columns))[0],
            "generatedBy": "export_data.py",
            "note": "Synthetic source data. Identical stable IDs deduplicated; no values invented.",
            "rowCounts": counts,
        },
        "targets": rows(
            targets,
            ["effective_at", "qualified_brands_goal", "confirmed_partnerships_goal", "target_version"],
        ),
        "campaigns": rows(
            campaigns,
            [
                "campaign_name", "channel", "objective", "audience", "owner_name",
                "planned_start_at", "planned_end_at", "created_at",
                "sponsor_campaign_id", "owner_id",
            ],
        ),
        "brands": rows(brands, ["brand_id", "brand_name", "industry", "owner_name", "created_at", "owner_id"]),
        "contacts": rows(
            contacts,
            ["contact_id", "contact_name", "job_title", "brand_id", "brand_name", "created_at"],
        ),
        "interactions": rows(
            interactions,
            [
                "interaction_id", "attempt_id", "origin_interaction_id", "brand_id", "brand_name",
                "contact_id", "contact_name", "sponsor_campaign_id", "campaign_name", "channel",
                "event_type", "outcome", "summary", "occurred_at", "owner_id",
            ],
        ),
        "qualifications": rows(
            qualifications,
            [
                "history_id", "brand_id", "brand_name", "qualification_status", "reason",
                "source_campaign_name", "sponsor_campaign_id", "effective_at",
            ],
        ),
        "opportunities": rows(
            opportunities,
            [
                "opportunity_id", "opportunity_name", "brand_id", "brand_name",
                "primary_contact_id", "primary_contact_name", "originating_campaign_name",
                "support_type", "created_at", "sponsor_campaign_id",
            ],
        ),
        "opportunityHistory": rows(
            opp_history,
            [
                "history_id", "opportunity_id", "opportunity_name", "brand_id", "brand_name",
                "stage", "proposed_value_inr", "confirmed_value_inr", "owner_name",
                "owner_id", "effective_at",
            ],
        ),
        "activations": rows(
            activations,
            [
                "activation_id", "brand_id", "brand_name", "opportunity_id", "opportunity_name",
                "attendee_campaign_name", "attendee_campaign_id", "activation_note", "linked_at",
            ],
        ),
        "fieldGuide": rows(field_guide, ["source_table", "field", "data_type", "meaning"]),
    }

    js = "/* Generated by export_data.py from the original Sponsor Dataset.xlsx. Do not hand-edit. */\n"
    js += "window.SOURCE_DATA = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    with open(OUTPUT, "w", encoding="utf-8") as f:
        f.write(js)
    print(f"Wrote {OUTPUT} ({len(js):,} bytes)")


if __name__ == "__main__":
    main()
