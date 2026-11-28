"""Generate the required exactly-three-slide strategy PDF.

Light, attractive theme with flowchart-style visual structure.
"""
from __future__ import annotations

import math
import os
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "Growth_Strategy_3_Slides.pdf")
W, H = 960, 540
CANDIDATE = "Siddh"  # editable: replace with the candidate's name

# Light palette; dark is reserved for text, small accents and chips.
BG = HexColor("#F7FAFD")
WHITE = HexColor("#FFFFFF")
INK = HexColor("#17324F")
MUTED = HexColor("#667C93")
LINE = HexColor("#DCE7F0")

NAVY = HexColor("#17324F")
TEAL = HexColor("#0E9382")
TEAL_SOFT = HexColor("#E8F7F3")
BLUE = HexColor("#3F72CE")
BLUE_SOFT = HexColor("#EBF2FD")
AMBER = HexColor("#D9822B")
AMBER_SOFT = HexColor("#FFF3E6")
VIOLET = HexColor("#7659C9")
VIOLET_SOFT = HexColor("#F2EEFC")
ROSE = HexColor("#C4546B")
ROSE_SOFT = HexColor("#FDEDF0")

pdfmetrics.registerFont(TTFont("Seg", r"C:\Windows\Fonts\seguisb.ttf"))
pdfmetrics.registerFont(TTFont("SegLight", r"C:\Windows\Fonts\seguisli.ttf"))


def rrect(c, x, y, w, h, fill, stroke=None, r=8, lw=0.8):
    c.setFillColor(fill)
    if stroke:
        c.setStrokeColor(stroke)
        c.setLineWidth(lw)
    c.roundRect(x, H - y - h, w, h, r, fill=1, stroke=1 if stroke else 0)


def text(c, x, y, s, size=11, color=INK, bold=False, width=None, align="left", leading=None):
    font = "Seg" if bold else "SegLight"
    width = width if width is not None else W - x - 24
    leading = leading or size * 1.25
    c.setFont(font, size)
    c.setFillColor(color)
    lines = simpleSplit(str(s), font, size, width)
    for i, line in enumerate(lines):
        yy = H - y - size - i * leading
        if align == "right":
            c.drawRightString(x + width, yy, line)
        elif align == "center":
            c.drawCentredString(x + width / 2, yy, line)
        else:
            c.drawString(x, yy, line)
    return y + len(lines) * leading


def chip(c, x, y, w, h, label, fill, color, size=9):
    rrect(c, x, y, w, h, fill, None, h / 2)
    text(c, x, y, label, size, color, True, width=w, align="center",
         leading=h)


def arrow(c, x1, y1, x2, y2, color=TEAL, lw=1.5, head=6):
    px1, py1 = x1, H - y1
    px2, py2 = x2, H - y2
    c.setStrokeColor(color)
    c.setLineWidth(lw)
    c.line(px1, py1, px2, py2)
    ang = math.atan2(py2 - py1, px2 - px1)
    for offset in (-0.5, 0.5):
        c.line(px2, py2,
               px2 - head * math.cos(ang + offset),
               py2 - head * math.sin(ang + offset))


def header(c, kicker, title, fill, accent):
    rrect(c, 0, 0, W, 72, fill)
    rrect(c, 0, 68, W, 4, accent)
    text(c, 34, 11, kicker, 9, accent, True)
    text(c, 34, 27, title, 21, INK, True)


def footer(c, n, note):
    y = 498
    c.setStrokeColor(LINE)
    c.setLineWidth(0.7)
    c.line(34, H - y, W - 34, H - y)
    text(c, 34, y + 7, note, 7.5, MUTED, width=W - 105)
    text(c, W - 92, y + 7, f"{n} / 3", 8, MUTED, width=58, align="right")


def flowbox(c, x, y, w, h, title, value, sub, fill, accent):
    rrect(c, x, y, w, h, fill, LINE, 9)
    rrect(c, x, y, w, 4, accent, None, 2)
    text(c, x + 8, y + 10, title, 8.2, MUTED, True, width=w - 16)
    text(c, x + 8, y + 24, value, 16, accent, True, width=w - 16)
    text(c, x + 8, y + 43, sub, 7.8, MUTED, width=w - 16)


def slide1(c):
    rrect(c, 0, 0, W, H, BG)
    header(c, "RISA LABS × IIT BOMBAY  ·  CHALLENGE B", "Sponsorship Growth — Mumbai",
           TEAL_SOFT, TEAL)
    chip(c, W - 162, 20, 128, 28, "Prepared by " + CANDIDATE, WHITE, TEAL, 10)

    text(c, 34, 80, "WHY MUMBAI", 9, TEAL, True)
    text(c, 34, 95,
         "Densest concentration of brand HQs, agencies and startup budgets. A Mumbai campus festival turns warm alumni/creator "
         "intros into high-value sponsor conversations in one city — the motion the data proves works.",
         9.3, MUTED, width=890)

    # Aim band
    rrect(c, 34, 120, 892, 44, AMBER_SOFT, None, 10)
    chip(c, 46, 130, 62, 22, "AIM", AMBER, WHITE, 9)
    text(c, 118, 128, "Stretch ₹35.7L cash  ·  Base ₹19.4L  ·  2025 equivalent ₹19.0L", 14, INK, True, width=790)
    text(c, 118, 146, "Cash = confirmed value × 85% collection assumption (the source has no receipts).", 9, MUTED, width=790)

    # Evidence flow
    text(c, 34, 177, "2025 EVIDENCE", 9, TEAL, True)
    ev = [
        ("Prospect brands", "180", "distinct contacted"),
        ("Interactions", "950", "touches logged"),
        ("Qualified", "60", "fit + intent"),
        ("Opportunities", "58", "25 warm / 33 cold"),
        ("Confirmed", "24", "₹93.3k average"),
        ("Reported value", "₹22.4L", "modeled cash ₹19.0L"),
    ]
    bw, gap, x0, y0 = 138, 16, 34, 192
    fills = [TEAL_SOFT, BLUE_SOFT, VIOLET_SOFT, AMBER_SOFT, ROSE_SOFT, TEAL_SOFT]
    accents = [TEAL, BLUE, VIOLET, AMBER, ROSE, TEAL]
    for i, (t, v, s) in enumerate(ev):
        x = x0 + i * (bw + gap)
        flowbox(c, x, y0, bw, 54, t, v, s, fills[i], accents[i])
        if i < len(ev) - 1:
            arrow(c, x + bw + 2, y0 + 27, x + bw + gap - 2, y0 + 27, MUTED, 1.2, 5)

    # Stretch model flow
    text(c, 34, 263, "2026 STRETCH MODEL  ·  +88% vs 2025 modeled cash", 9, BLUE, True)
    st = [
        ("Prospects", "280", "+100 enriched"),
        ("Warm engaged", "84", "30% assumption"),
        ("Qualified", "63", "75% of warm"),
        ("Opportunities", "50", "~79% of qual."),
        ("Confirmed", "40", "80% of opps"),
        ("Reported", "₹42.0L", "₹1.05L avg deal"),
        ("Modeled cash", "₹35.7L", "85% collection"),
    ]
    bw2, gap2, x0, y0 = 122, 12, 25, 278
    for i, (t, v, s) in enumerate(st):
        x = x0 + i * (bw2 + gap2)
        flowbox(c, x, y0, bw2, 54, t, v, s, TEAL_SOFT if i in (5, 6) else BLUE_SOFT,
                TEAL if i in (5, 6) else BLUE)
        if i < len(st) - 1:
            arrow(c, x + bw2 + 1, y0 + 27, x + bw2 + gap2 - 1, y0 + 27, MUTED, 1.1, 4.5)

    text(c, 34, 344,
         "Stretch adds 100 sourced brands, triples warm-intro capacity and lifts deal size with tiered packages. "
         "Rates, uplift and collection are explicit planning assumptions — not historical facts.",
         9, MUTED, width=890)

    # Proof split
    rrect(c, 34, 368, 438, 62, TEAL_SOFT, None, 10)
    text(c, 46, 376, "WARM / INBOUND", 9, TEAL, True)
    text(c, 46, 392, "168 touches → 24 of 25 opps confirmed", 12, INK, True, width=414)
    text(c, 46, 409, "₹22.4L reported · 96% opp→confirm", 9, MUTED, width=414)

    rrect(c, 484, 368, 442, 62, ROSE_SOFT, None, 10)
    text(c, 496, 376, "COLD EMAIL + LINKEDIN", 9, ROSE, True)
    text(c, 496, 392, "782 touches → 0 of 33 opps confirmed", 12, INK, True, width=418)
    text(c, 496, 409, "₹0 · no evidence this channel closes", 9, MUTED, width=418)

    text(c, 34, 444, "CITY NOTE: Mumbai choice is a reasoned market judgment; the workbook contains no city economics field.",
         8.5, MUTED, width=890)
    footer(c, 1, "Source: provided synthetic Sponsor Dataset. 2026 funnel rates, deal-size uplift and 85% collection are explicit assumptions.")


def bet_card(c, x, y, w, h, rank, title, score, body, foot, fill, accent):
    rrect(c, x, y, w, h, WHITE, LINE, 10)
    rrect(c, x, y, 5, h, accent, None, 2)
    chip(c, x + 13, y + 10, 24, 22, str(rank), fill, accent, 10)
    text(c, x + 44, y + 10, title, 10.5, INK, True, width=w - 110)
    chip(c, x + w - 58, y + 10, 46, 22, str(score), fill, accent, 9)
    text(c, x + 44, y + 37, body, 8.5, MUTED, width=w - 58, leading=11.2)
    rrect(c, x + 12, y + h - 29, w - 24, 1, LINE)
    text(c, x + 44, y + h - 25, foot, 8.2, accent, True, width=w - 58)


def slide2(c):
    rrect(c, 0, 0, W, H, BG)
    header(c, "SLIDE 2 · WHERE WILL YOU PLACE YOUR BETS?", "Five bets, ranked by ICE-T",
           BLUE_SOFT, BLUE)
    text(c, 34, 76, "Impact × Confidence × Speed ÷ Effort  (speed is high when impact lands in under two weeks)",
         9.5, MUTED, width=890)

    # Dependency flow
    text(c, 34, 98, "DEPENDENCY FLOW", 9, BLUE, True)
    fw, fg, fx, fy = 186, 30, 57, 112
    flow = [
        ("Inbound menu", "tiered pricing", BLUE_SOFT, BLUE),
        ("Warm intros", "84 engaged", TEAL_SOFT, TEAL),
        ("Close sprint", "14 open deals", AMBER_SOFT, AMBER),
        ("Confirmed cash", "₹35.7L stretch", VIOLET_SOFT, VIOLET),
    ]
    for i, (t, s, fill, accent) in enumerate(flow):
        x = fx + i * (fw + fg)
        rrect(c, x, fy, fw, 44, fill, LINE, 9)
        text(c, x + 12, fy + 9, t, 11, accent, True, width=fw - 24)
        text(c, x + 12, fy + 26, s, 9, MUTED, width=fw - 24)
        if i < len(flow) - 1:
            arrow(c, x + fw + 3, fy + 22, x + fw + fg - 3, fy + 22, MUTED, 1.4, 5)
    chip(c, 34, 116, 18, 36, "↘", ROSE_SOFT, ROSE, 12)
    text(c, 34, 160, "Cold spray is capped and automated — it does not feed this cash path.", 8.2, ROSE, width=890)

    x0, y0, cw, ch, gap = 34, 176, 284, 122, 14
    cards = [
        (1, "14-day close sprint", "50",
         "14 open deals worth ₹10.5L. At a 60% win assumption → ₹6.3L. Fastest cash; owners already named in the data.",
         "₹0.5L · W1–2 · DOUBLE DOWN", AMBER_SOFT, AMBER),
        (2, "Warm intro engine", "33",
         "Warm/inbound closed 24/25 opps (96%). Scale to 84 engaged brands via alumni + creator referrals.",
         "₹1.5L · W1–10 · DOUBLE DOWN", TEAL_SOFT, TEAL),
        (3, "Inbound sponsor menu", "32",
         "3 public tiers (₹75k / ₹1L / ₹1.5L) with category exclusivity. 17 inbound brands → 35; avg deal ₹1.05L.",
         "₹0.75L · W1–6 · FUND", BLUE_SOFT, BLUE),
        (4, "Qualified-gap reactivation", "24",
         "18 qualified brands have no opportunity. One-page tiered proposal; 50% opp × 70% confirm → ~₹2–3L.",
         "₹0.25L · W2–5 · SELECTIVE", VIOLET_SOFT, VIOLET),
        (5, "Cold spray", "0.5",
         "782 cold touches produced 0 confirmed deals. Keep automation only; no new headcount or incremental spend.",
         "₹0.5L cap · DEPRIORITIZE", ROSE_SOFT, ROSE),
    ]
    for i, spec in enumerate(cards):
        row, col = divmod(i, 3)
        bet_card(c, x0 + col * (cw + gap), y0 + row * (ch + 12), cw, ch, *spec)

    # Avoid callout in the sixth slot
    ax = x0 + 2 * (cw + gap)
    rrect(c, ax, y0 + ch + 12, cw, ch, AMBER_SOFT, LINE, 10)
    text(c, ax + 14, y0 + ch + 24, "EXPLICITLY AVOID", 9, AMBER, True)
    text(c, ax + 14, y0 + ch + 44,
         "Untargeted mass email, in-kind-only deals (4 opportunities, zero cash) and discount-led races to the bottom.",
         9.5, INK, width=cw - 28, leading=13)
    text(c, ax + 14, y0 + ch + 94, "Protect price and brand fit.", 9, MUTED, width=cw - 28)

    rrect(c, 34, 446, 892, 40, TEAL_SOFT, None, 10)
    text(c, 46, 453, "ICE-T SCORES", 9, TEAL, True)
    text(c, 132, 452, "Close 50   ·   Warm 33   ·   Inbound 32   ·   Reactivation 24   ·   Cold 0.5",
         11, INK, True, width=780)
    footer(c, 2, "Contribution estimates are planning assumptions anchored to observed 2025 conversion and deal sizes; campaign attribution is observational.")


def signal_card(c, x, y, w, h, title, signal, action, accent, fill):
    rrect(c, x, y, w, h, WHITE, LINE, 9)
    rrect(c, x, y, 4, h, accent, None, 2)
    chip(c, x + 13, y + 9, 14, 18, "●", fill, accent, 8)
    text(c, x + 34, y + 9, title, 10.2, INK, True, width=w - 48)
    text(c, x + 14, y + 31, "Signal: " + signal, 8.5, MUTED, width=w - 28, leading=11)
    text(c, x + 14, y + 52, "Action: " + action, 8.5, accent, True, width=w - 28, leading=11)


def slide3(c):
    rrect(c, 0, 0, W, H, BG)
    header(c, "SLIDE 3 · HOW WILL YOU KNOW WHAT'S WORKING?",
           "Leading signals, hard thresholds, pre-agreed actions", VIOLET_SOFT, VIOLET)

    # Measurement loop
    text(c, 34, 82, "MEASUREMENT LOOP  ·  reviewed weekly", 9, VIOLET, True)
    lw, lg, lx, ly = 162, 20, 30, 98
    loop = [
        ("Early signal", "week 1–3", TEAL_SOFT, TEAL),
        ("Threshold", "scale / change / stop", AMBER_SOFT, AMBER),
        ("Pre-agreed action", "owner + deadline", BLUE_SOFT, BLUE),
        ("Dashboard", "as-of + edit flows", VIOLET_SOFT, VIOLET),
        ("Copilot task", "confirm → create", ROSE_SOFT, ROSE),
    ]
    for i, (t, s, fill, accent) in enumerate(loop):
        x = lx + i * (lw + lg)
        rrect(c, x, ly, lw, 44, fill, LINE, 9)
        text(c, x + 10, ly + 8, t, 10.2, accent, True, width=lw - 20)
        text(c, x + 10, ly + 25, s, 8.5, MUTED, width=lw - 20)
        if i < len(loop) - 1:
            arrow(c, x + lw + 2, ly + 22, x + lw + lg - 2, ly + 22, MUTED, 1.3, 5)
    arrow(c, W - 36, ly + 52, 44, ly + 52, VIOLET, 1.2, 5)
    text(c, W / 2 - 50, ly + 45, "recompute & re-review", 8, VIOLET, True, width=100, align="center")

    # Signal grid
    signals = [
        ("Close sprint", "Proposal→confirm; % of wins paying before T-7",
         "<50% by D14 → founder calls; >70% → scale", AMBER, AMBER_SOFT),
        ("Warm intros", "Intros booked; meeting→opportunity",
         "<12 by D10 → shift 1 BD + ₹0.5L to creators; >75% → scale", TEAL, TEAL_SOFT),
        ("Inbound menu", "Form starts; form→qualified",
         "<15 by W3 → paid form test; ≥50% → scale", BLUE, BLUE_SOFT),
        ("Reactivation", "Qualified→proposal within 10 days",
         "<8 proposals → pause; ≥12 → scale", VIOLET, VIOLET_SOFT),
        ("Cold spray", "Confirmed deals per 100 sends",
         "0 after 100 → cap at ₹0.5L; automate only", ROSE, ROSE_SOFT),
    ]
    sx, sy, sw, sh = 34, 172, 442, 78
    for i, spec in enumerate(signals):
        row, col = divmod(i, 2)
        signal_card(c, sx + col * (sw + 14), sy + row * (sh + 10), sw, sh, *spec)

    # Dashboard + copilot and demo
    by = 434
    rrect(c, 34, by, 560, 52, TEAL_SOFT, None, 10)
    text(c, 46, by + 8, "DASHBOARD + GROUNDED COPILOT", 9, TEAL, True)
    text(c, 46, by + 24,
         "As-of control, funnel, warm/cold split, editable pipeline and tasks. Every edit recomputes analytics and chat answers.",
         8.8, INK, width=536, leading=11.5)

    rrect(c, 606, by, 320, 52, AMBER_SOFT, None, 10)
    text(c, 618, by + 8, "GUIDED DEMO", 9, AMBER, True)
    text(c, 618, by + 24,
         "Best campaign → why cold fails → what to do → “yes, create it” → cash-receipt uncertainty.",
         8.8, INK, width=296, leading=11.5)

    footer(c, 3, "Thresholds are explicit planning rules, not source facts. Leading indicators trigger changes before lagging cash confirms them.")


def main():
    c = canvas.Canvas(OUT, pagesize=(W, H))
    c.setTitle("RISA Growth APM Assignment — Sponsorship Growth Strategy")
    c.setAuthor(CANDIDATE)
    slide1(c)
    c.showPage()
    slide2(c)
    c.showPage()
    slide3(c)
    c.showPage()
    c.save()
    print("Wrote", OUT)


if __name__ == "__main__":
    main()
