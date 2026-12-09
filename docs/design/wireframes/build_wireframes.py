"""Generate Phase 9 low-fidelity wireframes as SVG (ADR 0027).

Documentation tooling only: standard library, no UI code, no Next.js/shadcn install.
Each frame is drawn from the component inventory and state tables in
docs/design/ui-design.md. All numbers, names, and ids are illustrative.

Usage:
    python docs/design/wireframes/build_wireframes.py

Outputs:
    docs/design/exports/<screen>[--<state>].svg
    docs/design/wireframes/src/<screen>.html   (all frames of one screen, for review)
"""

from __future__ import annotations

from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EXPORTS = ROOT.parent / "exports"
SRC = ROOT / "src"

# Grayscale UI palette (shadcn neutral, light mode) + one annotation colour.
INK = "#18181b"
MUTED = "#71717a"
BORDER = "#d4d4d8"
SUBTLE = "#f4f4f5"
PANEL = "#fafafa"
SKEL = "#e4e4e7"
NOTE = "#3b5bdb"
SANS = "Inter, 'Segoe UI', system-ui, sans-serif"
MONO = "'JetBrains Mono', Consolas, ui-monospace, monospace"

W_D, W_M = 1440, 390
CAPTION = 40

CONDITION = "dibanding model yang dilatih pada versi bersih dan dievaluasi pada data bersih"
RIBBON = "Eksperimental: interval dan status belum dibuka sebagai klaim (KL-02, KL-04)."
DATASET = "pelanggan_2026"
SCAN_ID = "scn_7f3a9c21"


def tw(text: str, size: float, weight: int = 400) -> float:
    """Rough text width estimate for layout."""
    factor = 0.56 if weight < 600 else 0.6
    return len(text) * size * factor


def wrap_text(text: str, width: float, size: float) -> list[str]:
    words, lines, cur = text.split(), [], ""
    for w in words:
        cand = f"{cur} {w}".strip()
        if tw(cand, size) <= width or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


class Frame:
    def __init__(self, slug: str, screen: str, state: str, width: int) -> None:
        self.slug, self.screen, self.state, self.w = slug, screen, state, width
        self.h: float = 900
        self.el: list[str] = []
        self.pre: list = []  # drawn first, with the final frame height

    def behind(self, idx: int, fn) -> None:
        """Run fn but place its elements at z-index idx (under later content)."""
        n = len(self.el)
        fn()
        new = self.el[n:]
        del self.el[n:]
        self.el[idx:idx] = new

    # primitives -----------------------------------------------------------
    def rect(self, x, y, w, h, r=6, fill="#fff", stroke=BORDER, dash=None, sw: float = 1):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.el.append(
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{r}" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>'
        )

    def line(self, x1, y1, x2, y2, stroke=BORDER, sw=1, dash=None):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.el.append(
            f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
            f'stroke="{stroke}" stroke-width="{sw}"{d}/>'
        )

    def circle(self, cx, cy, r, fill="none", stroke=INK, sw=1.5, dash=None):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.el.append(
            f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r}" fill="{fill}" stroke="{stroke}" '
            f'stroke-width="{sw}"{d}/>'
        )

    def path(self, d, stroke=INK, sw=1.5, fill="none"):
        self.el.append(
            f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round"/>'
        )

    def text(self, x, y, t, size=14, weight=400, fill=INK, anchor="start", mono=False, italic=False):
        fam = MONO if mono else SANS
        it = ' font-style="italic"' if italic else ""
        self.el.append(
            f'<text x="{x:.1f}" y="{y:.1f}" font-family="{fam}" font-size="{size}" '
            f'font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{it}>{escape(t)}</text>'
        )

    def para(self, x, y, t, width, size=13, fill=MUTED, weight=400, lh=1.45, mono=False) -> float:
        """Wrapped text; y is the first baseline. Returns y below the block."""
        lines = wrap_text(t, width, size)
        for i, ln in enumerate(lines):
            self.text(x, y + i * size * lh, ln, size, weight, fill, mono=mono)
        return y + len(lines) * size * lh

    def note(self, x, y, t, anchor="start"):
        """Annotation (not part of the UI): component / contract field."""
        self.text(x, y, t, 10, 500, NOTE, anchor, mono=True)

    def svg(self) -> str:
        total = self.h + CAPTION
        cap = (
            f'<rect x="0" y="0" width="{self.w}" height="{CAPTION}" fill="#fff"/>'
            f'<text x="16" y="25" font-family="{MONO}" font-size="12" fill="{NOTE}">'
            f"{escape(self.slug)} · {self.w} px · wireframe low-fi · angka ilustrasi</text>"
            f'<line x1="0" y1="{CAPTION}" x2="{self.w}" y2="{CAPTION}" stroke="{NOTE}" stroke-width="1"/>'
        )
        main, self.el = self.el, []
        for fn in self.pre:
            fn()
        body = "\n".join(self.el + main)
        self.el = main
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{total}" '
            f'viewBox="0 0 {self.w} {total}" role="img" aria-labelledby="t-{self.slug}">\n'
            f'<title id="t-{self.slug}">Wireframe {escape(self.screen)}: {escape(self.state)}</title>\n'
            f'<rect width="{self.w}" height="{total}" fill="#fff"/>\n{cap}\n'
            f'<g transform="translate(0 {CAPTION})">\n{body}\n</g>\n</svg>\n'
        )


# icons (lucide-like, 16 px box) -------------------------------------------
def icon(f: Frame, kind: str, x: float, y: float, s: float = 16, c: str = INK):
    k = s / 16
    def P(d):
        f.path(d, stroke=c, sw=1.5)
    if kind == "alert":  # triangle-alert
        P(f"M{x+8*k} {y+1.5*k} L{x+15*k} {y+14*k} L{x+1*k} {y+14*k} Z M{x+8*k} {y+6*k} V{y+9.5*k} M{x+8*k} {y+11.8*k} V{y+12*k}")
    elif kind == "check":  # circle-check
        f.circle(x + 8 * k, y + 8 * k, 6.8 * k, stroke=c)
        P(f"M{x+5*k} {y+8.2*k} L{x+7.2*k} {y+10.4*k} L{x+11*k} {y+6*k}")
    elif kind == "help":  # circle-help
        f.circle(x + 8 * k, y + 8 * k, 6.8 * k, stroke=c, dash="2 1.5")
        P(f"M{x+6*k} {y+6.3*k} Q{x+8*k} {y+3.6*k} {x+10*k} {y+6.3*k} Q{x+10*k} {y+8*k} {x+8*k} {y+8.8*k} V{y+9.8*k} M{x+8*k} {y+11.8*k} V{y+12*k}")
    elif kind == "x":  # circle-x
        f.circle(x + 8 * k, y + 8 * k, 6.8 * k, stroke=c)
        P(f"M{x+5.5*k} {y+5.5*k} L{x+10.5*k} {y+10.5*k} M{x+10.5*k} {y+5.5*k} L{x+5.5*k} {y+10.5*k}")
    elif kind == "clock":
        f.circle(x + 8 * k, y + 8 * k, 6.8 * k, stroke=c)
        P(f"M{x+8*k} {y+4.5*k} V{y+8*k} L{x+10.5*k} {y+9.5*k}")
    elif kind == "loader":
        f.circle(x + 8 * k, y + 8 * k, 6 * k, stroke=SKEL, sw=2)
        P(f"M{x+8*k} {y+2*k} A{6*k} {6*k} 0 0 1 {x+14*k} {y+8*k}")
    elif kind == "upload":
        P(f"M{x+8*k} {y+11*k} V{y+2*k} M{x+4.5*k} {y+5.5*k} L{x+8*k} {y+2*k} L{x+11.5*k} {y+5.5*k} M{x+2*k} {y+11*k} V{y+14*k} H{x+14*k} V{y+11*k}")
    elif kind == "file":
        P(f"M{x+3*k} {y+1.5*k} H{x+10*k} L{x+13*k} {y+4.5*k} V{y+14.5*k} H{x+3*k} Z M{x+10*k} {y+1.5*k} V{y+4.5*k} H{x+13*k}")
    elif kind == "menu":  # panel-left (SidebarTrigger)
        f.rect(x + 1.5 * k, y + 2 * k, 13 * k, 12 * k, r=2, fill="none", stroke=c, sw=1.5)
        P(f"M{x+6*k} {y+2*k} V{y+14*k}")
    elif kind == "plus":
        P(f"M{x+8*k} {y+3*k} V{y+13*k} M{x+3*k} {y+8*k} H{x+13*k}")
    elif kind == "list":
        P(f"M{x+5*k} {y+4*k} H{x+14*k} M{x+5*k} {y+8*k} H{x+14*k} M{x+5*k} {y+12*k} H{x+14*k} M{x+2*k} {y+4*k} V{y+4.1*k} M{x+2*k} {y+8*k} V{y+8.1*k} M{x+2*k} {y+12*k} V{y+12.1*k}")
    elif kind == "book":
        P(f"M{x+2*k} {y+3*k} H{x+7*k} Q{x+8*k} {y+3*k} {x+8*k} {y+4.5*k} V{y+14*k} Q{x+8*k} {y+12.5*k} {x+6.5*k} {y+12.5*k} H{x+2*k} Z M{x+14*k} {y+3*k} H{x+9*k} Q{x+8*k} {y+3*k} {x+8*k} {y+4.5*k} M{x+14*k} {y+3*k} V{y+12.5*k} H{x+9.5*k} Q{x+8*k} {y+12.5*k} {x+8*k} {y+14*k}")
    elif kind == "chev-down":
        P(f"M{x+4*k} {y+6*k} L{x+8*k} {y+10*k} L{x+12*k} {y+6*k}")
    elif kind == "chev-right":
        P(f"M{x+6*k} {y+4*k} L{x+10*k} {y+8*k} L{x+6*k} {y+12*k}")
    elif kind == "chev-left":
        P(f"M{x+10*k} {y+4*k} L{x+6*k} {y+8*k} L{x+10*k} {y+12*k}")
    elif kind == "dots":
        for dx in (4, 8, 12):
            f.circle(x + dx * k, y + 8 * k, 0.9 * k, fill=c, stroke=c, sw=1)
    elif kind == "download":
        P(f"M{x+8*k} {y+2*k} V{y+10.5*k} M{x+4.5*k} {y+7*k} L{x+8*k} {y+10.5*k} L{x+11.5*k} {y+7*k} M{x+2*k} {y+11*k} V{y+14*k} H{x+14*k} V{y+11*k}")
    elif kind == "info":
        f.circle(x + 8 * k, y + 8 * k, 6.8 * k, stroke=c)
        P(f"M{x+8*k} {y+7.5*k} V{y+11.5*k} M{x+8*k} {y+5*k} V{y+5.2*k}")
    elif kind == "wifi-off":
        P(f"M{x+2*k} {y+2*k} L{x+14*k} {y+14*k} M{x+5*k} {y+9.5*k} Q{x+8*k} {y+7*k} {x+11*k} {y+9.5*k} M{x+2*k} {y+6.5*k} Q{x+8*k} {y+1.5*k} {x+14*k} {y+6.5*k} M{x+8*k} {y+12.8*k} V{y+13*k}")
    elif kind == "search-x":
        f.circle(x + 7 * k, y + 7 * k, 5 * k, stroke=c)
        P(f"M{x+10.6*k} {y+10.6*k} L{x+14*k} {y+14*k} M{x+5.3*k} {y+5.3*k} L{x+8.7*k} {y+8.7*k} M{x+8.7*k} {y+5.3*k} L{x+5.3*k} {y+8.7*k}")
    elif kind == "flag":
        P(f"M{x+3*k} {y+15*k} V{y+2*k} M{x+3*k} {y+2.5*k} H{x+13*k} L{x+10.5*k} {y+6*k} L{x+13*k} {y+9.5*k} H{x+3*k}")
    elif kind == "circle-minus":
        f.circle(x + 8 * k, y + 8 * k, 6.8 * k, stroke=c)
        P(f"M{x+5*k} {y+8*k} H{x+11*k}")
    elif kind == "circle-dashed":
        f.circle(x + 8 * k, y + 8 * k, 6.8 * k, stroke=c, dash="2 2")
    elif kind == "search":
        f.circle(x + 7 * k, y + 7 * k, 5 * k, stroke=c)
        P(f"M{x+10.6*k} {y+10.6*k} L{x+14*k} {y+14*k}")
    elif kind == "external":
        P(f"M{x+9*k} {y+2*k} H{x+14*k} V{y+7*k} M{x+14*k} {y+2*k} L{x+7*k} {y+9*k} M{x+12*k} {y+10*k} V{y+14*k} H{x+2*k} V{y+4*k} H{x+6*k}")
    elif kind == "box":
        f.rect(x + 2 * k, y + 2 * k, 12 * k, 12 * k, r=3, fill="none", stroke=c, sw=1.5)
    elif kind == "box-check":
        f.rect(x + 2 * k, y + 2 * k, 12 * k, 12 * k, r=3, fill=c, stroke=c, sw=1.5)
        f.path(f"M{x+5*k} {y+8*k} L{x+7*k} {y+10*k} L{x+11*k} {y+5.5*k}", stroke="#fff", sw=1.5)
    elif kind == "database":
        f.el.append(f'<ellipse cx="{x+8*k:.1f}" cy="{y+3.5*k:.1f}" rx="{6*k:.1f}" ry="{2*k:.1f}" fill="none" stroke="{c}" stroke-width="1.5"/>')
        P(f"M{x+2*k} {y+3.5*k} V{y+12.5*k} Q{x+8*k} {y+16*k} {x+14*k} {y+12.5*k} V{y+3.5*k} M{x+2*k} {y+8*k} Q{x+8*k} {y+11.5*k} {x+14*k} {y+8*k}")


# components ---------------------------------------------------------------
def button(f, x, y, label, variant="default", w=None, disabled=False, icon_kind=None, h=36, size=14):
    pad = 16
    if f.w < 768 and h < 44:
        h = 44
    iw = 22 if icon_kind else 0
    w = w or (tw(label, size, 500) + pad * 2 + iw)
    if variant == "default":
        fill, stroke, col = ("#a1a1aa" if disabled else INK), ("#a1a1aa" if disabled else INK), "#fff"
    elif variant == "ghost":
        fill, stroke, col = "#fff", "#fff", (MUTED if disabled else INK)
    else:  # outline
        fill, stroke, col = "#fff", BORDER, (MUTED if disabled else INK)
    f.rect(x, y, w, h, r=6, fill=fill, stroke=stroke)
    tx = x + w / 2 + iw / 2
    if icon_kind:
        lw = tw(label, size, 500)
        icon(f, icon_kind, x + w / 2 - (lw + iw) / 2, y + h / 2 - 8, 16, col)
    f.text(tx, y + h / 2 + size * 0.35, label, size, 500, col, "middle")
    return w


BADGE_STYLE = {
    "material": ("destructive", "alert", "Material"),
    "tidak_material": ("secondary", "check", "Tidak material"),
    "tidak_yakin": ("outline-dashed", "help", "Tidak yakin"),
}


def badge(f, x, y, label, variant="outline", icon_kind=None, anchor="start"):
    size, h = 12, 22
    iw = 16 if icon_kind else 0
    w = tw(label, size, 600) + 16 + iw
    if anchor == "end":
        x -= w
    dash = None
    if variant == "destructive":
        fill, stroke, col = INK, INK, "#fff"
    elif variant == "secondary":
        fill, stroke, col = SUBTLE, SUBTLE, INK
    elif variant == "outline-dashed":
        fill, stroke, col, dash = "#fff", INK, INK, "3 2"
    else:
        fill, stroke, col = "#fff", BORDER, INK
    f.rect(x, y, w, h, r=11, fill=fill, stroke=stroke, dash=dash)
    if icon_kind:
        icon(f, icon_kind, x + 7, y + 4, 14, col)
    f.text(x + 8 + iw, y + 15, label, size, 600, col)
    return w


def status_badge(f, x, y, value, anchor="start"):
    v, ic, lab = BADGE_STYLE[value]
    return badge(f, x, y, lab, v, ic, anchor)


EXEC_BADGE = {
    "queued": ("outline", "clock", "Antre"),
    "running": ("secondary", "loader", "Berjalan"),
    "done": ("secondary", "check", "Selesai"),
    "failed": ("destructive", "x", "Gagal"),
}


def exec_badge(f, x, y, value):
    v, ic, lab = EXEC_BADGE[value]
    return badge(f, x, y, lab, v, ic)


def alert(f, x, y, w, title, lines=(), variant="default", icon_kind="info", mono_lines=(), note=None):
    """Alert with title, body lines (wrapped) and optional monospace detail lines."""
    size = 13
    tlines = wrap_text(title, w - 58, 14)
    body_h = (len(tlines) - 1) * 20
    wrapped = [wrap_text(t, w - 56, size) for t in lines]
    body_h += sum(len(wl) for wl in wrapped) * size * 1.45
    body_h += len(mono_lines) * 18
    extra = body_h - (len(tlines) - 1) * 20
    h = 20 + 18 + (len(tlines) - 1) * 20 + (6 + extra if (lines or mono_lines) else 0) + 14
    sw = 1.5 if variant == "destructive" else 1
    stroke = INK if variant == "destructive" else BORDER
    f.rect(x, y, w, h, r=8, fill="#fff", stroke=stroke, sw=sw)
    icon(f, icon_kind, x + 16, y + 18, 16, INK)
    for i, tl in enumerate(tlines):
        f.text(x + 42, y + 31 + i * 20, tl, 14, 600)
    yy = y + 31 + (len(tlines) - 1) * 20 + 6 + size * 1.2
    for wl in wrapped:
        for ln in wl:
            f.text(x + 42, yy, ln, size, 400, MUTED)
            yy += size * 1.45
    for ml in mono_lines:
        f.text(x + 42, yy + 2, ml, 12, 400, INK, mono=True)
        yy += 18
    if note:
        f.note(x + w - 8, y - 5, note, anchor="end")
    return h


def card(f, x, y, w, h, note=None):
    f.rect(x, y, w, h, r=12, fill="#fff", stroke=BORDER)
    if note:
        f.note(x + 2, y - 6, note)


def field(f, x, y, w, label, value="", placeholder="", helper=None, error=None, note=None):
    f.text(x, y + 14, label, 14, 500)
    f.rect(x, y + 24, w, 36, r=6, fill="#fff", stroke=INK if error else BORDER)
    if value:
        f.text(x + 12, y + 47, value, 14, 400, INK)
    elif placeholder:
        f.text(x + 12, y + 47, placeholder, 14, 400, "#a1a1aa")
    yy = y + 60
    if helper:
        f.text(x, yy + 18, helper, 12, 400, MUTED)
        yy += 22
    if error:
        f.text(x, yy + 18, error, 12, 500, INK)
        yy += 22
    if note:
        f.note(x + w, y + 12, note, anchor="end")
    return yy - y + 8


def skeleton(f, x, y, w, h, r=6):
    f.rect(x, y, w, h, r=r, fill=SKEL, stroke=SKEL)


def spinner(f, x, y, s=16):
    icon(f, "loader", x, y, s)


def progress(f, x, y, w, frac):
    f.rect(x, y, w, 8, r=4, fill=SUBTLE, stroke=SUBTLE)
    f.rect(x, y, w * frac, 8, r=4, fill=INK, stroke=INK)


def empty(f, x, y, w, icon_kind, title, desc, action=None):
    cx = x + w / 2
    f.rect(cx - 24, y, 48, 48, r=10, fill=SUBTLE, stroke=SUBTLE)
    icon(f, icon_kind, cx - 12, y + 12, 24)
    f.text(cx, y + 76, title, 16, 600, INK, "middle")
    f.text(cx, y + 100, desc, 13, 400, MUTED, "middle")
    h = 112
    if action:
        bw = tw(action, 14, 500) + 54
        button(f, cx - bw / 2, y + 120, action, "default", w=bw, icon_kind="plus")
        h = 160
    return h


def tabs(f, x, y, items, active):
    """items: list of (label, count|None)."""
    widths = [tw(lbl, 13, 500) + (28 if cnt is not None else 0) + 24 for lbl, cnt in items]
    tot = sum(widths) + 8
    f.rect(x, y, tot, 36, r=8, fill=SUBTLE, stroke=SUBTLE)
    xx = x + 4
    for i, ((lbl, cnt), w) in enumerate(zip(items, widths)):
        if i == active:
            f.rect(xx, y + 4, w, 28, r=6, fill="#fff", stroke=BORDER)
        f.text(xx + 12, y + 23, lbl, 13, 500, INK if i == active else MUTED)
        if cnt is not None:
            bx = xx + 12 + tw(lbl, 13, 500) + 6
            f.rect(bx, y + 10, 20, 16, r=8, fill=INK if i == active else "#a1a1aa", stroke="none")
            f.text(bx + 10, y + 22, str(cnt), 10, 600, "#fff", "middle")
        xx += w
    return tot


def table(f, x, y, w, cols, rows, row_h=44, note=None):
    """cols: list of (header, width_frac). rows: list of lists of cell renderers or str."""
    hh = 40
    h = hh + row_h * len(rows)
    f.rect(x, y, w, h, r=10, fill="#fff", stroke=BORDER)
    f.rect(x + 1, y + 1, w - 2, hh - 1, r=9, fill=PANEL, stroke=PANEL)
    xs, acc = [], x
    for _, frac in cols:
        xs.append(acc)
        acc += w * frac
    for (hd, _), cx in zip(cols, xs):
        f.text(cx + 14, y + 25, hd, 12, 600, MUTED)
    for i, row in enumerate(rows):
        ry = y + hh + i * row_h
        f.line(x, ry, x + w, ry)
        for cell, cx, (_, frac) in zip(row, xs, cols):
            if callable(cell):
                cell(f, cx + 14, ry, w * frac - 20, row_h)
            else:
                f.text(cx + 14, ry + row_h / 2 + 5, cell, 13, 400, INK)
    if note:
        f.note(x + 2, y - 6, note)
    return h


# chart placeholders ---------------------------------------------------------
def fmt(v: float) -> str:
    s = f"{abs(v):.3f}".replace(".", ",")
    return ("+" if v > 0 else "−" if v < 0 else "") + s


def fmt_iv(lo, hi):
    return f"[{fmt(lo)}; {fmt(hi)}]"


def g1(f, x, y, w, h, lo, hi, delta, T, uncertain):
    """CeterisChart / G1: interval whisker against threshold T (custom series + markLine)."""
    f.rect(x, y, w, h, r=8, fill="#fff", stroke=BORDER, dash="4 3")
    f.note(x + 8, y + 16, "CeterisChart / G1 · custom series + markLine · aria (deskripsi Indonesia) · lineStyle dashed")
    lo_ax, hi_ax = min(lo, 0, T) - 0.01, max(hi, T) + 0.01
    px = lambda v: x + 40 + (v - lo_ax) / (hi_ax - lo_ax) * (w - 80)
    ay = y + h - 40
    f.line(x + 40, ay, x + w - 40, ay, stroke=MUTED)
    step = 0.01
    t = round(lo_ax / step) * step
    while t <= hi_ax + 1e-9:
        f.line(px(t), ay, px(t), ay + 5, stroke=MUTED)
        f.text(px(t), ay + 20, fmt(t) if abs(t) > 1e-9 else "0", 11, 400, MUTED, "middle")
        t += step
    f.text(x + w - 40, ay + 34, "ΔAUC", 11, 600, MUTED, "end")
    my = y + (h - 40) / 2 + 12
    f.line(px(0), y + 30, px(0), ay, stroke=BORDER)
    f.line(px(T), y + 28, px(T), ay, stroke=INK, sw=1.5, dash="6 4")
    f.text(px(T) + 6, y + 40, f"T = {fmt(T).lstrip('+')}", 12, 600)
    dash = "6 4" if uncertain else None
    f.line(px(lo), my, px(hi), my, stroke=INK, sw=3, dash=dash)
    f.line(px(lo), my - 9, px(lo), my + 9, stroke=INK, sw=2)
    f.line(px(hi), my - 9, px(hi), my + 9, stroke=INK, sw=2)
    if uncertain:
        f.rect(px(lo), my - 14, px(hi) - px(lo), 28, r=2, fill="none", stroke=MUTED, dash="2 3")
        if w > 500:
            f.note(px(hi) + 8, my + 4, "tidak_yakin: tanpa titik estimasi")
        else:
            f.note(px(lo), my - 20, "tidak_yakin: tanpa titik")
    else:
        f.circle(px(delta), my, 6, fill=INK, stroke=INK)
        f.note(px(delta) + 10, my - 12, "estimate.delta")
    f.note(px(lo), my + 28, "estimate.interval_90")


# shells ----------------------------------------------------------------------
def brand(f, x, y, size=16):
    f.rect(x, y, 28, 28, r=7, fill=INK, stroke=INK)
    icon(f, "database", x + 6, y + 6, 16, "#fff")
    f.text(x + 38, y + 19, "Ceteris", size, 600)


def desktop_shell(f: Frame, active: str, title: str, actions=(), title_skeleton=False):
    """dashboard-01: SidebarProvider + AppSidebar variant=inset + SidebarInset + SiteHeader.

    Returns (cx, cy, cw): content origin and width.
    """
    px, pw = 256, f.w - 264

    def background():
        f.rect(0, 0, f.w, f.h, r=0, fill=SUBTLE, stroke=SUBTLE)
        icon(f, "book", 24, f.h - 120)
        f.text(48, f.h - 107, "Dokumentasi", 14, 400, MUTED)
        f.note(16, f.h - 130, "NavSecondary")
        f.line(16, f.h - 84, 240, f.h - 84)
        f.circle(36, f.h - 50, 16, fill=SKEL, stroke=BORDER, sw=1)
        f.text(36, f.h - 45, "A", 11, 600, INK, "middle")
        f.text(60, f.h - 45, "analis@contoh.id", 13, 500)
        icon(f, "dots", 216, f.h - 58)
        f.note(16, f.h - 90, "NavUser: GET /v1/me · menu Tema, Keluar")
        f.rect(px, 8, pw, f.h - 16, r=12, fill="#fff", stroke=BORDER)

    f.pre.append(background)
    f.note(16, 14, "Sidebar variant=inset (dashboard-01)")
    brand(f, 16, 24)
    button(f, 16, 72, "Scan baru", "default", w=224, icon_kind="plus")
    items = [("Daftar scan", "list", "daftar")]
    yy = 124
    for lab, ic, key in items:
        if key == active:
            f.rect(12, yy - 4, 232, 32, r=6, fill="#e4e4e7", stroke="#e4e4e7")
        icon(f, ic, 24, yy + 4)
        f.text(48, yy + 17, lab, 14, 500 if key == active else 400)
        yy += 36
    f.note(16, 186, "NavMain: Scan baru · Daftar scan")
    # SiteHeader
    icon(f, "menu", px + 20, 28)
    f.line(px + 48, 24, px + 48, 48)
    if title_skeleton:
        skeleton(f, px + 62, 28, 220, 16)
    else:
        f.text(px + 62, 42, title, 16, 600)
    ax = px + pw - 20
    for lab, var, ic in reversed(actions):
        bw = tw(lab, 13, 500) + 32 + (22 if ic else 0)
        ax -= bw
        button(f, ax, 18, lab, var, w=bw, icon_kind=ic, h=32, size=13)
        ax -= 8
    f.line(px, 64, px + pw, 64)
    f.note(px + 62, 60, "SiteHeader: SidebarTrigger · Separator · judul · aksi")
    return px + 24, 88, pw - 48


def mobile_shell(f: Frame, title: str, action_icon=None, title_skeleton=False, extra_icon=None):
    """< 768 px: Sidebar becomes Sheet, opened from SidebarTrigger."""
    f.rect(8, 8, 44, 44, r=8, fill="#fff", stroke=BORDER)
    icon(f, "menu", 22, 22)
    if title_skeleton:
        skeleton(f, 64, 22, 160, 16)
    else:
        f.text(64, 36, title, 16, 600)
    if action_icon:
        f.rect(f.w - 52, 8, 44, 44, r=8, fill="#fff", stroke=BORDER)
        icon(f, action_icon, f.w - 38, 22)
    if extra_icon:
        f.rect(f.w - 104, 8, 44, 44, r=8, fill="#fff", stroke=BORDER)
        icon(f, extra_icon, f.w - 90, 22)
    f.line(0, 60, f.w, 60)
    f.note(8, 76, "Sheet < 768 px · tombol ikon 44 px dengan aria-label")
    return 16, 92, f.w - 32


def ribbon(f, x, y, w):
    h = alert(f, x, y, w, "Eksperimental", [RIBBON.replace("Eksperimental: ", "")], "default", "info",
              note="Alert / pita eksperimental · model.experimental (BR-35)")
    return h


# ============================================================================
# 00-masuk (login-03)
# ============================================================================
def masuk(state: str, width: int) -> Frame:
    slug = "00-masuk" + ("" if state == "awal" and width == W_D else f"--{state if width == W_D else '390'}")
    f = Frame(slug, "00 Masuk", state, width)
    f.h = 900 if width == W_D else 780
    f.pre.append(lambda: f.rect(0, 0, f.w, f.h, r=0, fill=SUBTLE, stroke=SUBTLE))
    f.note(16, 20, "login-03: latar bg-muted · merek di atas Card")
    cw = 400 if width == W_D else width - 32
    cx = (width - cw) / 2
    y0 = 200 if width == W_D else 96
    brand(f, width / 2 - 52, y0)
    cy = y0 + 52
    alerts = {
        "galat-kredensial": ("Email atau kata sandi salah.", [], "destructive", "alert", "401 unauthorized"),
        "layanan-tidak-tersedia": ("Tidak dapat menghubungi server Ceteris.",
                                    ["Periksa apakah instans self-host berjalan, lalu coba lagi."],
                                    "destructive", "wifi-off", "tanpa respons / 5xx"),
        "sesi-habis": ("Sesi Anda berakhir. Masuk lagi untuk melanjutkan.", [], "default", "info",
                       "/masuk?lanjut=/scan/scn_7f3a9c21 · lanjut hanya path relatif (D-3)"),
    }
    card_idx = len(f.el)
    f.text(width / 2, cy + 44, "Masuk ke Ceteris", 20, 600, INK, "middle")
    f.text(width / 2, cy + 68, "Gunakan akun yang dibuat operator instans Anda.", 13, 400, MUTED, "middle")
    yy = cy + 92
    if state in alerts:
        t, ls, var, ic, nt = alerts[state]
        alert_h = alert(f, cx + 24, yy, cw - 48, t, ls, var, ic, note=f"Alert role=alert · {nt}")
        yy += alert_h + 16
    f.note(cx + 24, yy - 2, "FieldGroup")
    yy += field(f, cx + 24, yy, cw - 48, "Email", "analis@contoh.id" if state in ("memuat", "galat-kredensial") else "",
                "nama@instansi.id")
    if state == "awal":
        f.rect(cx + 23, yy - 69, cw - 46, 38, r=7, fill="none", stroke=NOTE, dash="3 2")
        f.note(cx + cw - 24, yy - 74, "fokus awal", anchor="end")
    yy += field(f, cx + 24, yy, cw - 48, "Kata sandi", "••••••••••" if state in ("memuat", "galat-kredensial") else "", "")
    loading = state == "memuat"
    if loading:
        f.rect(cx + 24, yy + 4, cw - 48, 36, r=6, fill="#a1a1aa", stroke="#a1a1aa")
        icon(f, "loader", width / 2 - 52, yy + 14, 16, "#fff")
        f.text(width / 2 + 10, yy + 27, "Memproses…", 14, 500, "#fff", "middle")
        f.note(cx + cw - 24, yy + 56, "Button disabled + Spinner", anchor="end")
    else:
        button(f, cx + 24, yy + 4, "Masuk", "default", w=cw - 48)
        f.note(cx + cw - 24, yy + 56, "route login Next.js → POST /v1/auth/login → cookie httpOnly (D-3)", anchor="end")
    ch = yy + 76 - cy
    f.behind(card_idx, lambda: card(f, cx, cy, cw, ch, note="Card · CardHeader rata tengah"))
    f.h = max(f.h, cy + ch + 80)
    return f


# ============================================================================
# 01-unggah
# ============================================================================
def unggah(state: str, width: int) -> Frame:
    desk = width == W_D
    slug = "01-unggah" + ("" if state == "kosong" and desk else f"--{state if desk else '390'}")
    f = Frame(slug, "01 Unggah", state, width)
    f.h = 900 if desk else 1000
    if desk:
        cx, cy, cw = desktop_shell(f, "", "Scan baru")
        cw = 640
    else:
        cx, cy, cw = mobile_shell(f, "Scan baru")
    yy = cy
    if state == "galat-lain":
        yy += alert(f, cx, yy, cw, "Scan tidak dapat dimulai", ["Galat tak terduga dari server (5xx)."],
                    "destructive", "alert", mono_lines=["internal: <error.message>"],
                    note="Alert · error.message + kode (bagian 3.2)") + 12
        button(f, cx, yy, "Coba lagi", "outline")
        f.note(cx + 110, yy + 22, "memakai dataset_id yang sama bila nama & target tidak berubah (C-7)")
        yy += 52
    card_top, card_idx = yy, len(f.el)
    pad = 24
    ix, iw = cx + pad, cw - 2 * pad
    locked = state == "dataset-ada"
    f.text(ix, yy + 36, f"Scan baru untuk {DATASET}" if locked else "Unggah dataset", 18, 600)
    f.text(ix, yy + 58, "Versi baru berkas yang sama; nama dan kolom target mengikuti dataset."
           if locked else "CSV atau Parquet, sampai 500 MB.", 13, 400, MUTED)
    if locked:
        f.note(ix + iw, yy + 18, "/?dataset={id} · GET /v1/datasets/{id} · POST /v1/datasets dilewati (D-2)",
               anchor="end")
    yy += 80
    # dropzone
    dz_h = 150 if desk else 170
    f.rect(ix, yy, iw, dz_h, r=10, fill=PANEL, stroke="#a1a1aa", dash="6 4")
    f.note(ix + 4, yy - 6, "Input type=file di dalam area tarik-lepas (bukan komponen baru)")
    if state in ("kosong", "dataset-ada"):
        icon(f, "upload", ix + iw / 2 - 12, yy + 36, 24)
        f.text(ix + iw / 2, yy + 88, "Tarik berkas ke sini atau", 14, 400, INK, "middle")
        button(f, ix + iw / 2 - 60, yy + 100, "Pilih berkas", "outline", w=120, h=32, size=13)
    else:
        name = "pelanggan_2026.xlsx" if state == "format-tidak-didukung" else (
            "pelanggan_2026.csv")
        size = "612,4 MB" if state == "terlalu-besar" else "48,2 MB"
        icon(f, "file", ix + 24, yy + dz_h / 2 - 12, 24)
        f.text(ix + 60, yy + dz_h / 2 - 2, name, 14, 600)
        f.text(ix + 60, yy + dz_h / 2 + 16, size, 13, 400, MUTED)
        if state != "mengunggah":
            button(f, ix + iw - 140, yy + dz_h / 2 - 16, "Ganti berkas", "outline", w=120, h=32, size=13)
    yy += dz_h + 16
    if state == "terlalu-besar":
        yy += alert(f, ix, yy, iw, "Berkas ditolak",
                    ["Berkas lebih dari 500 MB. Gunakan SDK atau CLI untuk data besar."],
                    "destructive", "alert", note="Alert · cek klien memblokir sebelum kirim; server tetap penentu (413)") + 16
    if state == "format-tidak-didukung":
        yy += alert(f, ix, yy, iw, "Data ditolak kontrak input",
                    ["Format berkas tidak didukung. Gunakan CSV atau Parquet. (BR-10)"],
                    "destructive", "alert", mono_lines=["format_unsupported: .xlsx"],
                    note="Alert · cek ekstensi di klien memblokir; 415: details[0] = ekstensi") + 16
    filled = state != "kosong"
    if locked:
        for lab, val in (("Nama dataset", DATASET), ("Kolom target", "churn")):
            f.text(ix, yy + 14, lab, 14, 500)
            f.rect(ix, yy + 24, iw, 36, r=6, fill=SUBTLE, stroke=BORDER)
            f.text(ix + 12, yy + 47, val, 14, 400, MUTED)
            yy += 76
        f.note(ix, yy - 6, "Input readOnly · dari DatasetOut.name dan .target")
        yy += 6
    else:
        yy += field(f, ix, yy, iw, "Nama dataset", DATASET if filled else "", "mis. pelanggan_2026",
                    helper="Terisi dari nama berkas; boleh diubah." if filled else None,
                    note="Field · DatasetIn.name")
        yy += field(f, ix, yy, iw, "Kolom target", "churn" if filled else "", "nama kolom target",
                    helper="Ketik persis seperti header berkas.", note="Field · DatasetIn.target")
    if state == "mengunggah":
        f.text(ix, yy + 12, "Mengunggah 30,0 dari 48,2 MB", 13, 500)
        f.text(ix + iw, yy + 12, "62%", 13, 500, MUTED, "end")
        progress(f, ix, yy + 22, iw, 0.62)
        f.note(ix, yy + 48, "Progress · POST /v1/scans (multipart)")
        yy += 60
    disabled = state in ("kosong", "dataset-ada", "terlalu-besar", "format-tidak-didukung", "mengunggah")
    bw = button(f, ix, yy + 4, "Mulai scan", "default", disabled=disabled, w=iw if not desk else None)
    if state == "mengunggah":
        button(f, ix + bw + 8, yy + 4, "Batal", "outline")
    f.note(ix, yy + 58, "POST /v1/scans (dataset_id ada) → 202 → /scan/{scan_id}" if locked
           else "POST /v1/datasets → POST /v1/scans → 202 → /scan/{scan_id}")
    yy += 72
    f.behind(card_idx, lambda: card(f, cx, card_top, cw, yy - card_top, note="Card · formulir unggah"))
    f.h = max(f.h, yy + 40)
    return f


# ============================================================================
# 02-status-scan
# ============================================================================
def report_skeleton(f, x, y, w, cols=4):
    gap = 16
    cwid = (w - gap * (cols - 1)) / cols
    for i in range(cols):
        skeleton(f, x + i * (cwid + gap), y, cwid, 120, r=12)
    skeleton(f, x, y + 136, w, 180, r=12)
    skeleton(f, x, y + 332, w * 0.4, 32)
    skeleton(f, x, y + 376, w, 160, r=12)
    f.note(x, y - 6, "Skeleton · bayangan tata letak laporan")
    return 540


def status_scan(state: str, width: int) -> Frame:
    desk = width == W_D
    slug = "02-status-scan" + ("" if state == "running" and desk else f"--{state if desk else '390'}")
    f = Frame(slug, "02 Status scan", state, width)
    f.h = 900 if desk else 1100
    title = f"Scan {SCAN_ID}"
    if desk:
        cx, cy, cw = desktop_shell(f, "", title)
    else:
        cx, cy, cw = mobile_shell(f, "Status scan")
    yy = cy
    if state == "tidak-ditemukan":
        empty(f, cx, yy + 120, cw, "search-x", "Data yang diminta tidak ditemukan.",
              "Scan ini tidak ada atau bukan milik akun Anda.", action="Scan baru")
        f.note(cx + cw / 2, yy + 100, "Empty · 404 not_found", anchor="middle")
        return f
    if state == "lama":
        yy += alert(f, cx, yy, cw, "Scan berjalan lebih lama dari biasanya",
                    ["Hubungi operator instans dan sebutkan ID scan di bawah. Halaman ini tetap memperbarui status."],
                    "default", "clock", note="Alert · > 15 menit sejak created_at (3 × median NFR-1); polling lanjut") + 16
    if state == "jaringan-putus":
        yy += alert(f, cx, yy, cw, "Tidak dapat menghubungi server Ceteris.", [], "destructive", "wifi-off",
                    note="Alert · setelah 3 gagal berturut-turut; polling lanjut tiap 10 detik") + 8
        button(f, cx, yy, "Coba lagi", "outline")
        yy += 52
    # summary card
    sh = 132 if desk else 168
    card(f, cx, yy, cw, sh, note="Card · ringkasan scan · aria-live=polite hanya pada label status")
    f.text(cx + 24, yy + 36, "Status scan", 16, 600)
    ex = {"queued": "queued", "running": "running", "jaringan-putus": "running", "lama": "running",
          "failed-input-contract": "failed", "failed-lain": "failed"}[state]
    bw = exec_badge(f, cx + 24 + tw("Status scan", 16, 600) + 12, yy + 20, ex)
    f.note(cx + 24 + tw("Status scan", 16, 600) + 12 + bw + 8, yy + 35, "Badge · ScanOut.status")
    f.text(cx + 24, yy + 64, "ID scan", 12, 500, MUTED)
    f.text(cx + 24, yy + 82, SCAN_ID, 13, 400, INK, mono=True)
    f.text(cx + (220 if desk else 160), yy + 64, "Dibuat", 12, 500, MUTED)
    f.text(cx + (220 if desk else 160), yy + 82, "05/12/2026 14.05", 13)
    f.note(cx + 24, yy + 100, "ScanOut.id · ScanOut.created_at")
    line_y = yy + (118 if desk else 140)
    if ex == "queued":
        icon(f, "clock", cx + 24, line_y - 12)
        f.text(cx + 48, line_y, "Menunggu giliran", 14, 500)
    elif ex == "running":
        spinner(f, cx + 24, line_y - 12)
        f.text(cx + 48, line_y, "Sedang dipindai · " + ("17 menit 05 detik" if state == "lama" else "1 menit 42 detik"),
               14, 500)
        if desk:
            f.note(cx + cw - 24, line_y, "Spinner · sejak ScanOut.started_at (tanpa Progress palsu)", anchor="end")
    elif ex == "failed":
        icon(f, "x", cx + 24, line_y - 12)
        f.text(cx + 48, line_y, "Scan gagal · selesai 05/12/2026 14.07", 14, 500)
    yy += sh + 24
    if ex in ("queued", "running"):
        report_skeleton(f, cx, yy + 12, cw, cols=4 if desk else 1)
        f.note(cx + cw, yy + 2, "polling GET /v1/scans/{id}: 2 s ×1,5 maks 10 s (4.3)", anchor="end")
        if not desk:
            f.h = 1100
        return f
    if state == "failed-input-contract":
        lines = [
            "Jumlah baris melebihi batas scan. (BR-10)",
            "Jumlah kolom fitur melebihi batas scan. (BR-10)",
        ]
        h = alert(f, cx, yy, cw, "Data ditolak kontrak input",
                  ["Berkas tidak memenuhi kontrak input, sehingga tidak ada estimasi. Alasan:"] + [f"• {l}" for l in lines]
                  + ["Pemeriksaan bisa berhenti pada pelanggaran pertama; setelah diperbaiki, alasan lain dapat muncul."],
                  "destructive", "alert",
                  mono_lines=["too_many_rows: 1250000 > 1000000 (BR-10)", "too_many_columns: 612 > 500 (BR-10)"],
                  note="Alert · error.code=input_contract · satu baris per error.details (6.1)")
        yy += h + 16
        button(f, cx, yy, "Unggah ulang", "default", icon_kind="upload")
        f.note(cx, yy + 52, "ke 01 dengan nama dataset & kolom target terisi; berkas dipilih ulang")
        if desk:
            f.note(cx + 160, yy + 22, "tidak ada estimasi parsial (BR-10, BR-11)")
    else:
        h = alert(f, cx, yy, cw, "Model atau profil tidak cocok dengan versi yang terpasang", [],
                  "destructive", "alert",
                  mono_lines=["artifact: <error.message dari worker>"],
                  note="Alert · judul dari katalog 6.1 + error.message (BR-23)")
        yy += h + 16
        button(f, cx, yy, "Scan baru", "default", icon_kind="plus")
        f.note(cx, yy + 52, "kode lain: snapshot, internal → judul sesuai katalog 6.1")
    return f


# ============================================================================
# 03-laporan
# ============================================================================
SCEN = {
    "material": dict(status="material", lo=0.012, hi=0.041, d=0.023, rel=0.075,
                     reasons=["interval_above_threshold"], ood=False, leak=False),
    "tidak-material": dict(status="tidak_material", lo=-0.002, hi=0.007, d=0.003, rel=0.010,
                           reasons=["interval_below_threshold"], ood=False, leak=False),
    "tidak-yakin-ood": dict(status="tidak_yakin", lo=-0.004, hi=0.038, d=0.017, rel=None,
                            reasons=["interval_crosses_threshold", "ood_high"], ood=True, leak=False),
    "kebocoran-target": dict(status="tidak_yakin", lo=0.031, hi=0.094, d=0.060, rel=None,
                             reasons=["target_leakage"], ood=False, leak=True),
}
REASON_TXT = {
    "interval_above_threshold": "Seluruh interval 90% berada di atas ambang T.",
    "interval_below_threshold": "Seluruh interval 90% berada di bawah ambang T.",
    "interval_crosses_threshold": "Interval 90% menyentuh atau memotong ambang T.",
    "ood_high": "Skor OOD melewati ambang p95 korpus; status dipaksa tidak yakin.",
    "target_leakage": "Ada fitur yang diduga membocorkan target.",
}
# Illustrative findings per scenario; recovery potential stays below the scan's ΔAUC.
FINDINGS_BY = {
    "material": [("Missing", "12,4%", "Diamati", "0,012"), ("Label noise", "8,1%", "Diestimasi", "0,006"),
                 ("Duplikat eksak", "3,0%", "Diamati", None)],
    "tidak-material": [("Missing", "2,1%", "Diamati", "0,002"), ("Duplikat eksak", "0,8%", "Diamati", None)],
    "tidak-yakin-ood": [("Outlier", "6,3%", "Diestimasi", "0,008"), ("Missing", "4,0%", "Diamati", None)],
    "kebocoran-target": [("Label noise", "9,7%", "Diestimasi", "0,021"), ("Missing", "5,2%", "Diamati", None)],
}
WARNINGS = [
    "Kolom dikeluarkan karena terdeteksi sebagai kolom ID: id_pelanggan",
    "Baris tanpa nilai target dikeluarkan dari scan: 214",
    "Kolom tanggal diubah menjadi jumlah hari: tgl_daftar",
]
LEAK_WARN = "Kolom ini diduga membocorkan target: skor_akhir"
ORDER_CAPTION = "Urutan menurut potensi pemulihan ideal (eksploratif, KL-06)."
NULL_FOOT = "¹ Potensi pemulihan ideal tidak ditampilkan (BR-45)."


def card_items(sc):
    """Four SectionCards. No ΔAUC relatif (KL-08 ditolak)."""
    unc = sc["status"] == "tidak_yakin"
    if unc:
        items = [("ΔAUC · interval 90%", f"{fmt(sc['lo'])} s.d. {fmt(sc['hi'])}", ("status", sc["status"]),
                  ["Tanpa titik estimasi (BR-33).", f"ΔAUC {CONDITION}."], "estimate.interval_90 · condition")]
    else:
        items = [("ΔAUC", fmt(sc["d"]), ("status", sc["status"]),
                  [f"Interval 90% {fmt_iv(sc['lo'], sc['hi'])}", f"ΔAUC {CONDITION}."],
                  "estimate.delta · interval_90 · condition")]
    items.append(("Status", BADGE_STYLE[sc["status"]][2], None, [REASON_TXT[r] for r in sc["reasons"]],
                  "status.value · status.reasons"))
    items.append(("Ambang T", "0,010", None, ["Noise floor estimasi 0,006."],
                  "status.threshold · noise_floor_estimated"))
    if sc["ood"]:
        items.append(("Flag OOD", "OOD tinggi", ("ood", "OOD tinggi"),
                      ["Skor OOD melewati ambang p95 korpus (BR-65)."], "status.reasons ∋ ood_high"))
    else:
        items.append(("Flag OOD", "Tanpa flag OOD", ("ood", "Di bawah ambang"),
                      ["Skor OOD di bawah ambang p95 korpus. Interval 90% tetap eksperimental (KL-02)."],
                      "status.reasons ∌ ood_high"))
    return items


def draw_card_badge(f, x, y, bdg, sc):
    if bdg[0] == "status":
        status_badge(f, x, y, bdg[1], anchor="end")
    else:  # OOD flag: solid outline; dashes are reserved for tidak_yakin
        badge(f, x, y, bdg[1], "outline", "alert" if sc["ood"] else "info", anchor="end")


def emphasised(t):
    return t.startswith("Interval 90% [")


def section_cards(f, x, y, w, sc):
    gap = 16
    cwid, ch = (w - 3 * gap) / 4, 196
    for i, (desc, ttl, bdg, foot, nt) in enumerate(card_items(sc)):
        cx_, cy_ = x + i * (cwid + gap), y
        card(f, cx_, cy_, cwid, ch)
        f.note(cx_ + 2, cy_ - 6, f"Card · {nt}")
        f.text(cx_ + 20, cy_ + 30, desc, 13, 400, MUTED)
        f.text(cx_ + 20, cy_ + 66, ttl, 22 if len(ttl) > 12 else 28, 600)
        if bdg:
            draw_card_badge(f, cx_ + cwid - 16, cy_ + 16, bdg, sc)
        fy = cy_ + 96
        for t in foot:
            fy = f.para(cx_ + 20, fy, t, cwid - 40, 12, INK if emphasised(t) else MUTED,
                        500 if emphasised(t) else 400) + 2
    return ch


def stacked_cards(f, x, y, w, sc):
    for desc, ttl, bdg, foot, nt in card_items(sc):
        lines = sum(len(wrap_text(t, w - 40, 12)) for t in foot)
        hh = 92 + lines * 17 + 14
        card(f, x, y, w, hh)
        f.note(x + 2, y - 6, f"Card · {nt}")
        f.text(x + 20, y + 28, desc, 13, 400, MUTED)
        f.text(x + 20, y + 62, ttl, 22 if len(ttl) > 12 else 26, 600)
        if bdg:
            draw_card_badge(f, x + w - 16, y + 14, bdg, sc)
        fy = y + 90
        for t in foot:
            fy = f.para(x + 20, fy, t, w - 40, 12, INK if emphasised(t) else MUTED,
                        500 if emphasised(t) else 400) + 2
        y += hh + 16
    return y


def findings_table(f, x, y, w, findings, empty_state=False, stacked=False, static=False):
    if empty_state:
        card(f, x, y, w, 200, note="Empty · findings = []")
        empty(f, x, y + 32, w, "check", "Tidak ada temuan yang dilaporkan", "Laporan tetap memuat estimasi di atas.")
        return 200
    y0 = y
    f.para(x, y + 14, ORDER_CAPTION, w, 13, MUTED)
    if w > 500:
        f.note(x + w, y + 12, "keterangan urutan, katalog 6.1 (KL-06)", anchor="end")
    y += 30 if w > 500 else 44
    has_null = any(row[3] is None for row in findings)

    def rec_txt(v):
        return f"hingga {v}" if v else "—¹"

    if stacked:
        yy = y + 8
        for jenis, rows, src, rec in findings:
            card(f, x, yy, w, 112)
            f.text(x + 16, yy + 28, jenis, 15, 600)
            badge(f, x + w - 16, yy + 12, src, "outline", anchor="end")
            f.text(x + 16, yy + 60, "Baris terdampak", 12, 400, MUTED)
            f.text(x + w - 16, yy + 60, rows, 13, 500, INK, "end")
            f.text(x + 16, yy + 88, "Potensi pemulihan ideal", 12, 400, MUTED)
            f.text(x + w - 16, yy + 88, rec_txt(rec), 13, 500 if rec else 400, INK if rec else MUTED, "end")
            yy += 124
        f.note(x, y + 2, "ul > kartu (dl/dt/dd) < 768 px · urutan API, tanpa total")
        h = yy - y
    else:
        def src_cell(label):
            return lambda f_, cx, ry, cw, rh: badge(f_, cx, ry + rh / 2 - 11, label, "outline")

        def rec_cell(v):
            def r(f_, cx, ry, cw, rh):
                f_.text(cx, ry + rh / 2 + 5, rec_txt(v), 13, 500 if v else 400, INK if v else MUTED)
            return r

        rows = [[j, r, src_cell(s_), rec_cell(v)] for j, r, s_, v in findings]
        y += 8
        h = table(f, x, y, w, [("Jenis temuan", 0.28), ("Baris terdampak", 0.2), ("Sumber", 0.2),
                               ("Potensi pemulihan ideal", 0.32)], rows,
                  note=("tabel HTML statis" if static else "Table + TanStack")
                  + " · findings[] · urutan API, tanpa urut ulang, tanpa total (BR-41–BR-43)")
    if has_null:
        f.text(x, y + h + 22, NULL_FOOT, 12, 400, MUTED)
        if w > 500:
            f.note(x + w, y + h + 20, "catatan kaki terlihat untuk null, bukan Tooltip (BR-45)", anchor="end")
        h += 30
    return y - y0 + h


def laporan(state: str, width: int) -> Frame:
    desk = width == W_D
    slug = "03-laporan" + ("" if state == "material" and desk else f"--{state if desk else '390'}")
    f = Frame(slug, "03 Laporan", state, width)
    f.h = 1300 if desk else 2600
    loading = state == "memuat"
    sc_key = {"tidak-material": "tidak-material", "tidak-yakin-ood": "tidak-yakin-ood",
              "kebocoran-target": "kebocoran-target", "tanpa-temuan": "tidak-material"}.get(state, "material")
    sc = SCEN[sc_key]
    actions = [("Daftar scan", "ghost", "list"), ("Ekspor HTML", "outline", "download"),
               ("Scan baru untuk dataset ini", "outline", "plus")]
    if desk:
        cx, cy, cw = desktop_shell(f, "", DATASET, actions=actions, title_skeleton=loading)
        f.note(318, 82, "judul: GET /v1/datasets/{id} (ADR 0028) · cadangan dataset_id · scan baru → /?dataset={id} (D-2)")
    else:
        cx, cy, cw = mobile_shell(f, DATASET, action_icon="download", title_skeleton=loading, extra_icon="list")
    yy = cy + (10 if desk else 0)
    if state == "galat":
        yy += alert(f, cx, yy, cw, "Laporan tidak dapat dimuat", ["Data yang diminta tidak ditemukan."],
                    "destructive", "alert", mono_lines=["not_found: report scn_7f3a9c21"],
                    note="Alert · galat GET /v1/scans/{id}/report") + 12
        button(f, cx, yy, "Muat ulang", "outline")
        f.h = 700 if desk else 600
        return f
    if loading:
        report_skeleton(f, cx, yy + 12, cw, cols=4 if desk else 1)
        f.note(cx + cw, yy + 2, "Skeleton · ringkasan, grafik, tabel", anchor="end")
        f.h = 900 if desk else 900
        return f
    yy += ribbon(f, cx, yy, cw) + 16
    if sc["leak"]:
        yy += alert(f, cx, yy, cw, "Ada fitur yang diduga membocorkan target; status tidak dapat ditentukan.",
                    [LEAK_WARN], "destructive", "alert",
                    note="Alert kebocoran target di luar tab · status.reasons ∋ target_leakage (BR-15)") + 16
    yy += 8
    if desk:
        yy += section_cards(f, cx, yy, cw, sc) + 28
    else:
        yy = stacked_cards(f, cx, yy, cw, sc) + 16
    # chart card
    gh = 230 if desk else 240
    card(f, cx, yy, cw, gh + 70, note="Card · grafik (menggantikan ChartAreaInteractive)")
    f.text(cx + 20, yy + 30, "Interval ΔAUC terhadap ambang", 15, 600)
    f.para(cx + 20, yy + 50, f"Padanan teks: interval 90% {fmt_iv(sc['lo'], sc['hi'])}, ambang T 0,010"
           + (", tanpa titik estimasi." if sc["status"] == "tidak_yakin" else f", estimasi {fmt(sc['d'])}."),
           cw - 40, 12)
    g1(f, cx + 16, yy + 64, cw - 32, gh - 6, sc["lo"], sc["hi"], sc["d"], 0.010, sc["status"] == "tidak_yakin")
    yy += gh + 70 + 24
    # tabs
    n_warn = len(WARNINGS) + (1 if sc["leak"] else 0)
    active = {"tab-peringatan": 1, "tab-keterangan": 2}.get(state, 0)
    if desk:
        tabs(f, cx, yy, [("Temuan", None), ("Peringatan input", n_warn), ("Keterangan model", None)], active)
    else:
        tabs(f, cx, yy, [("Temuan", None), ("Peringatan", n_warn), ("Model", None)], active)
    f.note(cx, yy - 6, "Tabs · lencana jumlah = len(input_warnings)")
    yy += 52
    if active == 0:
        yy += findings_table(f, cx, yy, cw, FINDINGS_BY[sc_key], empty_state=state == "tanpa-temuan",
                             stacked=not desk) + 24
    elif active == 1:
        ws = ([LEAK_WARN] if sc["leak"] else []) + WARNINGS
        for i, wtxt in enumerate(ws):
            yy += alert(f, cx, yy, cw, wtxt.split(":")[0] + ":", [wtxt.split(": ")[1]], "default", "alert",
                        note="Alert per butir input_warnings · teks katalog 6.1" if i == 0 else None) + 10
        yy += 14
    else:
        card(f, cx, yy, cw, 200, note="Card · model.* · schema_version · scan_id")
        rows = [("Versi model", "1.1.0"), ("Versi skema profil", "1.0"), ("Versi skema laporan", "1.0"),
                ("ID scan", SCAN_ID), ("Eksperimental", "Ya")]
        for i, (k, v) in enumerate(rows):
            ry = yy + 36 + i * 34
            f.text(cx + 20, ry, k, 13, 400, MUTED)
            f.text(cx + (260 if desk else 190), ry, v, 13, 500, INK, mono=True)
        yy += 224
    # one-click question (K-5)
    fh = 112 if desk else 150
    card(f, cx, yy, cw, fh, note="Card · pertanyaan satu klik (K-5) · endpoint umpan balik Phase 11")
    if state == "satu-klik-terjawab":
        icon(f, "check", cx + 20, yy + 30)
        f.text(cx + 46, yy + 43, "Terima kasih, jawaban Anda tersimpan.", 15, 600)
        f.text(cx + 46, yy + 66, "Tombol tidak tampil lagi untuk scan ini.", 12, 400, MUTED)
        f.note(cx + 46, yy + 90, "role=status · fokus pindah ke teks terima kasih (tabIndex=-1)")
    else:
        f.text(cx + 20, yy + 36, "Apakah laporan ini mengubah keputusan Anda?", 15, 600)
        f.text(cx + 20, yy + 58, "Jawaban membantu menilai manfaat laporan.", 12, 400, MUTED)
        bx, by = (cx + 20, yy + 68) if desk else (cx + 20, yy + 84)
        w1 = button(f, bx, by, "Ya", "outline", w=88, h=36 if desk else 44)
        button(f, bx + w1 + 8, by, "Tidak", "outline", w=88, h=36 if desk else 44)
        if desk:
            f.note(bx + 200, by + 22, "Button outline, langsung terkirim saat diklik")
    yy += fh + 32
    f.h = max(yy, 900)
    return f


# ============================================================================
# 04-daftar-scan
# ============================================================================
SCANS = [
    ("05/12/2026 14.05", "done", "material", (0.012, 0.041, 0.023), "1.1.0"),
    ("28/11/2026 09.40", "done", "tidak_yakin", (-0.004, 0.038, 0.017), "1.1.0"),
    ("14/11/2026 10.03", "done", "tidak_material", (-0.002, 0.007, 0.003), "1.0.0"),
    ("13/11/2026 16.12", "failed", None, None, "—"),
]


def daftar(state: str, width: int) -> Frame:
    """04: status, model version and links only; no ΔAUC/interval/G2 (D-1, BR-65)."""
    desk = width == W_D
    slug = "04-daftar-scan" + ("" if state == "terisi" and desk else f"--{state if desk else '390'}")
    f = Frame(slug, "04 Daftar scan", state, width)
    f.h = 900 if desk else 1100
    loading = state == "memuat"
    sx = 256 + 62 + tw("Daftar scan", 16, 600) + 20
    if desk:
        acts = [("Scan baru untuk dataset ini", "default", "plus")] if state != "belum-ada-dataset" else [
            ("Scan baru", "default", "plus")]
        cx, cy, cw = desktop_shell(f, "daftar", "Daftar scan", actions=acts)
        if state != "belum-ada-dataset":
            f.rect(sx, 18, 240, 32, r=6, fill="#fff", stroke=BORDER)
            if loading:
                skeleton(f, sx + 12, 28, 140, 12)
            else:
                f.text(sx + 12, 39, DATASET, 13, 500)
            icon(f, "chev-down", sx + 214, 26)
            f.note(sx, 14, "Select · GET /v1/datasets (ADR 0028)")
            f.note(256 + 1176 - 20, 62, "→ /?dataset={id} (D-2)", anchor="end")
    else:
        cx, cy, cw = mobile_shell(f, "Daftar scan", action_icon="plus")
        if state != "belum-ada-dataset":
            f.rect(cx, cy, cw, 44, r=6, fill="#fff", stroke=BORDER)
            f.text(cx + 12, cy + 27, DATASET, 14, 500)
            icon(f, "chev-down", cx + cw - 28, cy + 14)
            f.note(cx, cy - 4, "Select dataset · tombol + = scan baru untuk dataset ini (D-2)")
            cy += 60
    yy = cy + (10 if desk else 0)
    yy += ribbon(f, cx, yy, cw) + 16
    if state == "belum-ada-dataset":
        card(f, cx, yy, cw, 260, note="Empty · GET /v1/datasets = [] (dataset tanpa scan disembunyikan, ADR 0028)")
        empty(f, cx, yy + 40, cw, "database", "Belum ada dataset", "Unggah berkas pertama untuk memulai scan.",
              action="Scan baru")
        f.h = max(f.h, yy + 320)
        return f
    f.para(cx, yy + 12, "Angka ΔAUC dan interval ada di laporan tiap scan, bersama flag OOD.", cw, 13, MUTED)
    if desk:
        f.note(cx + cw, yy - 2, "tanpa ΔAUC, interval, dan G2 di layar ini (D-1, BR-65)", anchor="end")
    yy += 34 if desk else 50
    if loading:
        skeleton(f, cx, yy, cw, 40, r=10)
        for i in range(4):
            skeleton(f, cx, yy + 52 + i * 52, cw, 40, r=6)
        f.note(cx, yy - 6, "Skeleton · tabel")
        return f
    if desk:
        def st_cell(v):
            return lambda f_, x, ry, w, rh: (status_badge(f_, x, ry + rh / 2 - 11, v) if v else
                                              f_.text(x, ry + rh / 2 + 5, "—", 13, 400, MUTED))

        def ex_cell(v):
            return lambda f_, x, ry, w, rh: exec_badge(f_, x, ry + rh / 2 - 11, v)

        def link_cell(ex):
            def r(f_, x, ry, w, rh):
                lab = "Buka laporan" if ex == "done" else "Lihat scan"
                f_.text(x, ry + rh / 2 + 5, lab, 13, 500)
                icon(f_, "chev-right", x + tw(lab, 13, 500) + 4, ry + rh / 2 - 8)
            return r

        def group_cell(label):
            def r(f_, x, ry, w, rh):
                f_.rect(x - 13, ry + 1, cw - 2, rh - 1, r=0, fill=PANEL, stroke=PANEL)
                f_.text(x, ry + rh / 2 + 5, label, 12, 600, MUTED)
            return r

        rows, cur = [], None
        for t, ex, st, _iv, mv in SCANS:
            key = mv if mv != "—" else "none"
            if key != cur:
                cur = key
                rows.append([group_cell(f"Model {mv}" if mv != "—" else "Tanpa hasil"), "", "", "", ""])
            rows.append([t, ex_cell(ex), st_cell(st), mv, link_cell(ex)])
        h = table(f, cx, yy, cw, [("Tanggal", 0.22), ("Status eksekusi", 0.2), ("Status scan", 0.22),
                                  ("Versi model", 0.16), ("", 0.2)], rows, row_h=52,
                  note="Table + TanStack · ScanSummary[] · semua baris menaut ke /scan/{id} · aria-label memuat tanggal")
        f.note(cx + cw, yy - 6, "tbody per model_version (BR-61, BR-62) · kelompok Tanpa hasil", anchor="end")
        yy += h + 28
        f.text(cx, yy + 4, "Halaman 1 dari 1", 13, 400, MUTED)
        for i, ic in enumerate(["chev-left", "chev-right"]):
            f.rect(cx + cw - 80 + i * 40, yy - 16, 32, 32, r=6, fill="#fff", stroke=BORDER)
            icon(f, ic, cx + cw - 72 + i * 40, yy - 8)
        f.note(cx + cw, yy + 34, "pagination DataTable", anchor="end")
    else:
        yy2, cur = yy, None
        for t, ex, st, _iv, mv in SCANS:
            key = mv if mv != "—" else "none"
            if key != cur:
                cur = key
                f.text(cx, yy2 + 16, f"Model {mv}" if mv != "—" else "Tanpa hasil", 13, 600, MUTED)
                yy2 += 28
            card(f, cx, yy2, cw, 140)
            f.text(cx + 16, yy2 + 28, t, 14, 600)
            exec_badge(f, cx + cw - 16 - 70, yy2 + 12, ex)
            f.text(cx + 16, yy2 + 62, "Status scan", 12, 400, MUTED)
            if st:
                status_badge(f, cx + cw - 16, yy2 + 48, st, anchor="end")
            else:
                f.text(cx + cw - 16, yy2 + 62, "—", 13, 400, MUTED, "end")
            lab = "Buka laporan" if ex == "done" else "Lihat scan"
            button(f, cx + 16, yy2 + 84, lab, "outline", w=cw - 32, h=44, size=13)
            yy2 += 152
        f.note(cx, yy - 6, "ul > kartu < 768 px · heading per versi model · tautan per kartu")
        yy = yy2
    if state == "pemilih-terbuka" and desk:
        items = [(DATASET, "05/12/2026"), ("transaksi_okt", "28/11/2026"), ("klaim_asuransi", "20/11/2026")]
        f.rect(sx, 54, 300, 16 + 40 * len(items), r=8, fill="#fff", stroke=BORDER, sw=1.5)
        for i, (n, d) in enumerate(items):
            iy = 62 + i * 40
            if i == 0:
                f.rect(sx + 4, iy, 292, 36, r=6, fill=SUBTLE, stroke=SUBTLE)
                icon(f, "check", sx + 270, iy + 10, 14)
            f.text(sx + 14, iy + 16, n, 13, 500)
            f.text(sx + 14, iy + 31, f"scan terakhir {d}", 11, 400, MUTED)
        f.note(sx + 310, 80, "SelectContent · urut scan terakhir · pilih → /dataset/{dataset_id}")
    f.h = max(f.h, yy + 80)
    return f


# ============================================================================
# 05-ekspor-html
# ============================================================================
def ekspor(width: int) -> Frame:
    desk = width == W_D
    slug = "05-ekspor-html" + ("" if desk else "--390")
    f = Frame(slug, "05 Ekspor HTML", "berkas ekspor", width)
    cw = 880 if desk else width - 32
    cx = (width - cw) / 2
    f.note(cx, 20, "ceteris-scn_7f3a9c21.html · lang=id · CSS ditanam · tanpa JS/font/jaringan · terang · @media print")
    yy = 48
    f.text(cx, yy + 24, DATASET, 26, 600)
    f.para(cx, yy + 50, f"Scan {SCAN_ID} · 05/12/2026 14.05 · model 1.1.0", cw, 13)
    yy += 76
    yy += ribbon(f, cx, yy, cw) + 20
    sc = SCEN["material"]
    rows = [("ΔAUC", f"{fmt(sc['d'])}  interval 90% {fmt_iv(sc['lo'], sc['hi'])}. ΔAUC {CONDITION}."),
            ("Status", "Material: seluruh interval 90% berada di atas ambang T."),
            ("Ambang T", "0,010 (noise floor estimasi 0,006)"),
            ("Flag OOD", "Tanpa flag OOD (skor di bawah ambang p95 korpus); interval tetap eksperimental.")]
    for k, v in rows:
        f.text(cx, yy + 16, k, 13, 600)
        yy = f.para(cx + (180 if desk else 0), yy + (16 if desk else 36), v, cw - (180 if desk else 0), 13, INK) + 10
    f.note(cx + cw, yy - 4, "empat nilai kartu 03 sebagai teks · kalimat kondisi di baris ΔAUC · break-inside: avoid",
           anchor="end")
    yy += 10
    g1(f, cx, yy, cw, 200, sc["lo"], sc["hi"], sc["d"], 0.010, False)
    f.note(cx + cw, yy + 214, "G1: ECharts SSR → SVG inline, role=img + title/desc (K-9)", anchor="end")
    yy += 230
    f.text(cx, yy + 16, "Temuan", 16, 600)
    yy += 32
    yy += findings_table(f, cx, yy, cw, FINDINGS_BY["material"], stacked=not desk, static=True) + 24
    f.text(cx, yy + 16, "Peringatan input", 16, 600)
    yy += 28
    for wtxt in WARNINGS:
        yy = f.para(cx, yy + 12, "• " + wtxt, cw, 13, INK) + 2
    yy += 16
    f.text(cx, yy + 16, "Keterangan model", 16, 600)
    yy = f.para(cx, yy + 40, "Versi model 1.1.0 · skema profil 1.0 · skema laporan 1.0 · eksperimental", cw, 13) + 16
    f.line(cx, yy, cx + cw, yy)
    yy = f.para(cx, yy + 22, f"Semua ΔAUC di berkas ini: {CONDITION}. Diekspor 05/12/2026 14.20 (UTC+7).", cw, 12)
    f.note(cx, yy + 10, "catatan kaki: kalimat kondisi (BR-06) + waktu ekspor · tanpa pertanyaan satu klik")
    f.h = yy + 40
    return f


# ============================================================================
# Draf Phase 17 (ADR 0034, 0035): grouped sidebar, 07 katalog, 08 penilaian, 09 unggah data seri.
# UI text names no source system (ADR 0035 K5).
# ============================================================================
ECO_RIBBON = "Eksperimental: penilaian deret waktu belum dibuka sebagai klaim (KT-01–KT-04)."
TRUST = {
    "perlu_ditinjau": ("outline-strong", "flag", "Perlu ditinjau"),
    "tanpa_temuan": ("secondary", "circle-minus", "Tanpa temuan"),
    "tidak_dinilai": ("outline-dashed", "circle-dashed", "Tidak dinilai"),
}
FRESH = {"segar": ("secondary", "check", "Segar"), "terlambat": ("outline-strong", "clock", "Terlambat"),
         "tidak_dinilai": ("outline-dashed", "circle-dashed", "Tidak dinilai")}


def trust_badge(f, x, y, value, table_=TRUST, anchor="start"):
    v, ic, lab = table_[value]
    if v == "outline-strong":
        size, h = 12, 22
        w = tw(lab, size, 600) + 32
        if anchor == "end":
            x -= w
        f.rect(x, y, w, h, r=11, fill="#fff", stroke=INK, sw=1.5)
        icon(f, ic, x + 7, y + 4, 14)
        f.text(x + 24, y + 15, lab, size, 600)
        return w
    return badge(f, x, y, lab, v, ic, anchor)


def eco_shell(f: Frame, active: str, title: str, actions=()):
    """dashboard-01 with two SidebarGroup (ui-design 4.9): Scan and Deret waktu."""
    px, pw = 256, f.w - 264

    def background():
        f.rect(0, 0, f.w, f.h, r=0, fill=SUBTLE, stroke=SUBTLE)
        f.line(16, f.h - 84, 240, f.h - 84)
        f.circle(36, f.h - 50, 16, fill=SKEL, stroke=BORDER, sw=1)
        f.text(36, f.h - 45, "A", 11, 600, INK, "middle")
        f.text(60, f.h - 45, "analis@contoh.id", 13, 500)
        icon(f, "dots", 216, f.h - 58)
        f.note(16, f.h - 90, "NavUser: menu Token API, Tema, Keluar (4.9)")
        f.rect(px, 8, pw, f.h - 16, r=12, fill="#fff", stroke=BORDER)

    f.pre.append(background)
    f.note(16, 14, "Sidebar inset · dua SidebarGroup (4.9) · netral sumber")
    brand(f, 16, 24)
    groups = [("Scan", [("Scan baru", "plus", "scan-baru"), ("Daftar scan", "list", "daftar")]),
              ("Deret waktu", [("Katalog dataset", "database", "katalog"),
                               ("Unggah data seri", "upload", "unggah-ekspor")])]
    yy = 76
    for label, items in groups:
        f.text(24, yy + 12, label, 12, 500, MUTED)
        yy += 24
        for lab, ic, key in items:
            if key == active:
                f.rect(12, yy - 4, 232, 32, r=6, fill="#e4e4e7", stroke="#e4e4e7")
            icon(f, ic, 24, yy + 4)
            f.text(48, yy + 17, lab, 14, 500 if key == active else 400)
            yy += 36
        yy += 12
    f.note(16, yy + 4, "SidebarGroupLabel: Scan · Deret waktu")
    icon(f, "menu", px + 20, 28)
    f.line(px + 48, 24, px + 48, 48)
    f.text(px + 62, 42, title, 16, 600)
    ax = px + pw - 20
    for lab, var, ic in reversed(actions):
        bw = tw(lab, 13, 500) + 32 + (22 if ic else 0)
        ax -= bw
        button(f, ax, 18, lab, var, w=bw, icon_kind=ic, h=32, size=13)
        ax -= 8
    f.line(px, 64, px + pw, 64)
    return px + 24, 88, pw - 48


def eco_ribbon(f, x, y, w):
    return alert(f, x, y, w, "Eksperimental", [ECO_RIBBON.replace("Eksperimental: ", "")], "default", "info",
                 note="Alert · register klaim 1A")


# 07 -------------------------------------------------------------------------
CATALOG = [  # name, n_series, perlu, tanpa, tidak, assessed, data_as_of
    ("Indikator makro kuartalan", 42, 6, 31, 5, "09/12/2026", "07/12/2026"),
    ("Harga pangan bulanan", 118, 14, 90, 14, "08/12/2026", "01/12/2026"),
    ("Statistik kependudukan tahunan", 12, 0, 9, 3, "02/12/2026", "30/11/2026"),
]


def katalog(state: str, width: int) -> Frame:
    desk = width == W_D
    slug = "07-katalog-dataset" + ("" if state == "terisi" and desk else f"--{state if desk else '390'}")
    f = Frame(slug, "07 Katalog dataset", state, width)
    f.h = 900 if desk else 1150
    if desk:
        cx, cy, cw = eco_shell(f, "katalog", "Katalog dataset",
                               actions=[("Unggah data seri", "default", "upload")])
    else:
        cx, cy, cw = mobile_shell(f, "Katalog dataset", action_icon="upload")
    yy = cy + (10 if desk else 0)
    yy += eco_ribbon(f, cx, yy, cw) + 16
    if state == "kosong":
        card(f, cx, yy, cw, 300, note="Empty · belum ada AssessmentReport")
        empty(f, cx, yy + 40, cw, "database", "Belum ada dataset yang dinilai",
              "Unggah berkas data seri untuk memulai penilaian.", action="Unggah data seri")
        f.para(cx + 24, yy + 236, "Katalog hanya berisi dataset yang pernah diunggah.", cw - 48, 12)
        f.h = max(f.h, yy + 360)
        return f
    # search + filters
    sw_ = cw * (0.5 if desk else 1)
    f.rect(cx, yy, sw_, 36, r=6, fill="#fff", stroke=BORDER)
    icon(f, "search", cx + 12, yy + 10)
    f.text(cx + 36, yy + 23, "Cari nama dataset", 14, 400, "#a1a1aa")
    f.note(cx, yy - 4, "InputGroup + ikon search")
    if desk:
        fx = cx + sw_ + 12
        for lab in ("Tingkat: semua", "Kesegaran: semua"):
            w_ = tw(lab, 13, 500) + 44
            f.rect(fx, yy, w_, 36, r=6, fill="#fff", stroke=BORDER)
            f.text(fx + 12, yy + 23, lab, 13, 500)
            icon(f, "chev-down", fx + w_ - 24, yy + 10)
            fx += w_ + 8
        f.note(cx + cw, yy - 4, "Select filter · nilai dari API, UI tidak menghitung", anchor="end")
        yy += 56
    else:
        yy += 44
        for i, lab in enumerate(("Tingkat: semua", "Kesegaran: semua")):
            w_ = (cw - 8) / 2
            f.rect(cx + i * (w_ + 8), yy, w_, 44, r=6, fill="#fff", stroke=BORDER)
            f.text(cx + i * (w_ + 8) + 12, yy + 27, lab, 13, 500)
        yy += 60
    if desk:
        def counts(p, t, n):
            def r(f_, x, ry, w, rh):
                xx = x
                for val, key in ((p, "perlu_ditinjau"), (t, "tanpa_temuan"), (n, "tidak_dinilai")):
                    _, ic, _ = TRUST[key]
                    icon(f_, ic, xx, ry + rh / 2 - 8, 14)
                    f_.text(xx + 18, ry + rh / 2 + 5, str(val), 13, 600 if key == "perlu_ditinjau" else 400)
                    xx += 48
            return r

        def link(f_, x, ry, w, rh):
            f_.text(x, ry + rh / 2 + 5, "Lihat penilaian", 13, 500)
            icon(f_, "chev-right", x + tw("Lihat penilaian", 13, 500) + 4, ry + rh / 2 - 8)

        rows = [[n, str(s), counts(p, t, d), a, da, link] for n, s, p, t, d, a, da in CATALOG]
        h = table(f, cx, yy, cw, [("Dataset", 0.27), ("Seri", 0.07), ("Perlu · Tanpa · Tidak", 0.2),
                                  ("Dinilai", 0.12), ("Tanggal data", 0.14), ("", 0.2)], rows, row_h=52,
                  note="Table · urutan dari API · jumlah per tingkat dari API (BR-95) · ikon + angka, legenda di kepala kolom")
        yy += h + 28
        f.text(cx, yy + 4, "Halaman 1 dari 1", 13, 400, MUTED)
        for i, ic in enumerate(["chev-left", "chev-right"]):
            f.rect(cx + cw - 80 + i * 40, yy - 16, 32, 32, r=6, fill="#fff", stroke=BORDER)
            icon(f, ic, cx + cw - 72 + i * 40, yy - 8)
        f.note(cx + cw, yy + 34, "Pagination · ukuran halaman dari API", anchor="end")
        yy += 40
    else:
        f.note(cx, yy - 6, "ul > kartu < 768 px")
        for n, s, p, t, d, a, da in CATALOG:
            card(f, cx, yy, cw, 192)
            f.text(cx + 16, yy + 28, n, 14, 600)
            f.text(cx + 16, yy + 50, f"{s} seri · data {da} · dinilai {a}", 12, 400, MUTED)
            for j, (val, key) in enumerate(((p, "perlu_ditinjau"), (t, "tanpa_temuan"), (d, "tidak_dinilai"))):
                _, ic, lab = TRUST[key]
                icon(f, ic, cx + 16, yy + 62 + j * 22, 14)
                f.text(cx + 36, yy + 75 + j * 22, f"{val} {lab.lower()}", 13, 400)
            button(f, cx + 16, yy + 134, "Lihat penilaian", "outline", w=cw - 32, h=44, size=13)
            yy += 204
    f.h = max(f.h, yy + 80)
    return f


# 08 -------------------------------------------------------------------------
SERIES = [  # indicator, geo, unit, freq, trust, fresh, n_findings
    ("Cadangan devisa", "Indonesia", "Juta USD", "bulanan", "perlu_ditinjau", "segar", 1),
    ("Rekening finansial, neto", "Indonesia", "USD", "kuartalan", "perlu_ditinjau", "terlambat", 0),
    ("Indeks ketidakpastian", "Indonesia", "Indeks", "kuartalan", "tanpa_temuan", "segar", 0),
    ("Jumlah penduduk", "Indonesia", "Ribu", "tahunan", "tidak_dinilai", "tidak_dinilai", 0),
]


def penilaian(state: str, width: int) -> Frame:
    desk = width == W_D
    slug = "08-penilaian-dataset" + ("" if state == "terisi" and desk else f"--{state if desk else '390'}")
    f = Frame(slug, "08 Penilaian dataset", state, width)
    f.h = 1000 if desk else 1200
    if desk:
        cx, cy, cw = eco_shell(f, "katalog", "Indikator makro kuartalan",
                               actions=[("Buka di sumber", "outline", "external"),
                                        ("Unggah data seri", "default", "upload")])
        f.note(256 + 1176 - 20, 62, "Buka di sumber: tautan dari source (nama sumber tidak ditampilkan)", anchor="end")
    else:
        cx, cy, cw = mobile_shell(f, "Indikator makro", action_icon="external")
    yy = cy + (10 if desk else 0)
    meta = "Data per 07/12/2026 · dinilai 09/12/2026 · aturan ts-0.1 · 3 unggahan"
    yy = f.para(cx, yy + 12, meta, cw, 13) + 4
    if desk:
        f.note(cx, yy + 6, "source.data_as_of · uploaded_at · rule_version · penilaian terbaru per seri dari semua unggahan (ADR 0035 K4)")
    yy += 18
    yy += eco_ribbon(f, cx, yy, cw) + 16
    # SectionCards
    cards = [("Perlu ditinjau", "2", "flag"), ("Tanpa temuan", "1", "circle-minus"),
             ("Tidak dinilai", "1", "circle-dashed"), ("Terlambat", "1", "clock")]
    n = 4 if desk else 2
    gw = (cw - (n - 1) * 12) / n
    for i, (lab, val, ic) in enumerate(cards):
        x = cx + (i % n) * (gw + 12)
        y = yy + (i // n) * 108
        card(f, x, y, gw, 96)
        icon(f, ic, x + 16, y + 16)
        f.text(x + 40, y + 29, lab, 13, 500, MUTED)
        f.text(x + 16, y + 72, val, 28, 600)
    f.note(cx, yy - 6, "SectionCards · jumlah seri per tingkat dan terlambat dari API")
    yy += (108 if desk else 216) + 12
    f.para(cx, yy + 12, "Lonjakan ditandai bila menyimpang lebih dari 3,5 kali sebaran robust dari median "
                        "4 periode sebelumnya.", cw, 13, INK)
    f.note(cx + cw if desk else cx, yy + 2, "kalimat dari parameters, bukan diketik di UI", anchor="end" if desk else "start")
    yy += 40 if desk else 60
    if desk:
        cols = [("Seri", 0.26), ("Satuan", 0.1), ("Frekuensi", 0.1), ("Trust signal", 0.18),
                ("Kesegaran", 0.16), ("Temuan", 0.08), ("", 0.12)]
        xs, acc = [], cx
        for _, fr in cols:
            xs.append(acc)
            acc += cw * fr
        hh, rh = 40, 52
        exp_h = 150
        total = hh + rh * len(SERIES) + exp_h
        f.rect(cx, yy, cw, total, r=10, fill="#fff", stroke=BORDER)
        f.rect(cx + 1, yy + 1, cw - 2, hh - 1, r=9, fill=PANEL, stroke=PANEL)
        for (hd, _), x in zip(cols, xs):
            f.text(x + 14, yy + 25, hd, 12, 600, MUTED)
        ry = yy + hh
        for i, (ind, geo, unit, fq, tr, fr_, nf) in enumerate(SERIES):
            f.line(cx, ry, cx + cw, ry)
            f.text(xs[0] + 14, ry + 22, ind, 13, 500)
            f.text(xs[0] + 14, ry + 40, geo, 12, 400, MUTED)
            f.text(xs[1] + 14, ry + 31, unit, 13)
            f.text(xs[2] + 14, ry + 31, fq, 13)
            trust_badge(f, xs[3] + 14, ry + 15, tr)
            trust_badge(f, xs[4] + 14, ry + 15, fr_, FRESH)
            f.text(xs[5] + 14, ry + 31, str(nf), 13)
            icon(f, "chev-down" if i == 0 else "chev-right", xs[6] + 14, ry + 18)
            ry += rh
            if i == 0:
                f.rect(cx + 1, ry, cw - 2, exp_h, r=0, fill=PANEL, stroke=PANEL)
                f.text(cx + 24, ry + 26, "Alasan", 13, 600)
                f.text(cx + 24, ry + 52, "Lonjakan · periode 2025-09 · skor 9,44 · sumber Ceteris", 13)
                f.text(cx + 24, ry + 76, "Sinyal sumber · 22 observasi tanpa angka (missing) · dari sumber data", 13)
                f.text(cx + 24, ry + 100, "Kesegaran · periode terakhir 2026-10 · jeda rilis 1 bulan", 13)
                f.text(cx + 24, ry + 128, "Data per periode tidak disimpan Ceteris; buka seri di sumbernya untuk melihatnya.",
                       12, 400, MUTED)
                f.note(cx + cw - 16, ry + 20, "AccordionContent · reasons[] (BR-96) · sinyal sumber apa adanya (G9-38)",
                       anchor="end")
                ry += exp_h
        f.note(cx + 2, yy - 6, "Table + Accordion per baris · aria-expanded · tanpa grafik seri (AC-6)")
        yy += total + 24
    else:
        f.note(cx, yy - 6, "ul > kartu < 768 px · Accordion per kartu")
        for i, (ind, geo, unit, fq, tr, fr_, nf) in enumerate(SERIES):
            h = 280 if i == 0 else 132
            card(f, cx, yy, cw, h)
            f.text(cx + 16, yy + 28, ind, 14, 600)
            f.text(cx + 16, yy + 48, f"{geo} · {unit} · {fq}", 12, 400, MUTED)
            w1 = trust_badge(f, cx + 16, yy + 62, tr)
            trust_badge(f, cx + 24 + w1, yy + 62, fr_, FRESH)
            f.rect(cx + 16, yy + 96, cw - 32, 28 if i else 28, r=6, fill="#fff", stroke=BORDER)
            f.text(cx + 28, yy + 115, f"Alasan ({nf} temuan)", 13, 500)
            icon(f, "chev-down" if i == 0 else "chev-right", cx + cw - 40, yy + 102)
            if i == 0:
                yb = f.para(cx + 28, yy + 148, "Lonjakan · 2025-09 · skor 9,44 · Ceteris", cw - 56, 13, INK)
                yb = f.para(cx + 28, yb + 6, "Sinyal sumber · 22 observasi tanpa angka · sumber data", cw - 56, 13, INK)
                f.para(cx + 28, yb + 6, "Data per periode tidak disimpan Ceteris; buka seri di sumbernya.", cw - 56, 12)
            yy += h + 12
    f.h = max(f.h, yy + 60)
    return f


# 09 -------------------------------------------------------------------------
UPLOAD_FILES = [("observasi-1.csv", "50 baris"), ("observasi-2.csv", "50 baris"),
                ("observasi-3.csv", "18 baris")]
PREVIEW = [  # indicator, geo, unit, freq (None = not recognised), range, n_obs, n_missing
    ("Cadangan devisa", "IDN", "Juta USD", "bulanan", "1950-12 – 2026-10", 60, 22),
    ("Rekening finansial, neto", "IDN", "USD", "kuartalan", "1948-Q1 – 1952-Q4", 20, 0),
    ("Indikator X (ilustrasi)", "IDN", "Indeks", None, "2001-W01 – 2001-W12", 12, 0),
]


def unggah_ekspor(state: str, width: int) -> Frame:
    desk = width == W_D
    slug = "09-unggah-data-seri" + ("" if state == "pratinjau" and desk else f"--{state if desk else '390'}")
    f = Frame(slug, "09 Unggah data seri", state, width)
    f.h = 1100 if desk else 1200
    if desk:
        cx, cy, cw = eco_shell(f, "unggah-ekspor", "Unggah data seri")
    else:
        cx, cy, cw = mobile_shell(f, "Unggah data seri")
    yy = cy + (10 if desk else 0)
    fw = min(cw, 720)
    yy = f.para(cx, yy + 14, "Unggah observasi deret waktu dalam CSV. Bila ekspor sumber terbagi per halaman, pilih "
                             "semua halamannya sekaligus. Satu unggahan memuat seri dari satu dataset.", fw, 13) + 8
    f.note(cx, yy + 4, "teks bantuan netral sumber · tautan \"Format berkas\" ke kolom wajib (ADR 0035 K3.2, K5)")
    yy += 16
    # file drop with list
    f.text(cx, yy + 14, "Berkas observasi", 14, 500)
    f.rect(cx, yy + 24, fw, 64, r=8, fill=PANEL, stroke=BORDER, dash="5 4")
    icon(f, "upload", cx + 16, yy + 48)
    f.text(cx + 42, yy + 61, "Pilih berkas CSV (boleh beberapa)", 14, 500)
    f.note(cx + fw, yy + 12, "Field + Input type=file multiple", anchor="end")
    yy += 100
    for name, rows in UPLOAD_FILES:
        icon(f, "file", cx + 4, yy)
        f.text(cx + 28, yy + 13, name, 13, 500)
        f.text(cx + fw, yy + 13, rows, 12, 400, MUTED, "end")
        yy += 26
    yy += 10
    if state == "galat-kolom":
        yy += alert(f, cx, yy, fw, "observasi-2.csv ditolak",
                    ["Kolom wajib tidak ditemukan. Unggahan tidak dinilai sebagian; perbaiki atau buang berkas ini."],
                    "destructive", "alert", mono_lines=["status", "period_end"],
                    note="Alert destructive · daftar kolom hilang (ADR 0035 K3.2)") + 20
    # fields
    if desk:
        half = (fw - 16) / 2
        field(f, cx, yy, half, "ID dataset di sumber", "ds_01h7k2",
              helper="Seperti tercantum di sumber data", note="Field + Input")
        f.text(cx + half + 16, yy + 14, "Tanggal data", 14, 500)
        f.rect(cx + half + 16, yy + 24, half, 36, r=6, fill="#fff", stroke=BORDER)
        f.text(cx + half + 28, yy + 47, "07/12/2026", 14)
        icon(f, "clock", cx + fw - 28, yy + 34)
        f.text(cx + half + 16, yy + 78, "Tanggal pembaruan terakhir di sumber", 12, 400, MUTED)
        f.note(cx + fw, yy + 12, "Calendar + Popover (belum terpasang)", anchor="end")
        yy += 100
        field(f, cx, yy, half, "Jeda rilis (opsional)", "1 bulan", helper="Tanpa jeda rilis, kesegaran tidak dinilai")
        yy += 100
    else:
        yy += field(f, cx, yy, fw, "ID dataset di sumber", "ds_01h7k2", helper="Seperti tercantum di sumber data")
        yy += field(f, cx, yy, fw, "Tanggal data", "07/12/2026", helper="Tanggal pembaruan terakhir di sumber")
        yy += field(f, cx, yy, fw, "Jeda rilis (opsional)", "1 bulan", helper="Tanpa ini, kesegaran tidak dinilai")
    if not desk:
        yy += 14
    icon(f, "box-check" if state != "galat-kolom" else "box", cx, yy)
    yy2 = f.para(cx + 26, yy + 13, "Unggahan ini memuat observasi terbaru setiap seri", fw - 26, 14, INK)
    f.para(cx + 26, yy2 + 2, "Tanpa centang, kesegaran tampil Tidak dinilai (coverage_unconfirmed).", fw - 26, 12)
    f.note(cx + fw if desk else cx, yy - 4, "Checkbox (belum terpasang) · ADR 0035 K3.8", anchor="end" if desk else "start")
    yy = yy2 + 30
    f.text(cx, yy + 14, "Berkas sinyal kualitas dari sumber (opsional)", 14, 500)
    f.rect(cx, yy + 24, fw, 36, r=6, fill="#fff", stroke=BORDER)
    f.text(cx + 12, yy + 47, "Pilih berkas", 14, 400, "#a1a1aa")
    yy += 80
    if state != "galat-kolom":
        f.text(cx, yy + 16, "Seri yang terdeteksi", 16, 600)
        yp = f.para(cx, yy + 40, "Ringkasan dari server, bukan nilai observasi. 118 baris, 4 observasi ganda "
                                 "antarhalaman dihitung sekali.", cw, 13)
        if desk:
            f.note(cx + cw, yy + 10, "pratinjau: source.duplicates_dropped · tanpa nilai (AC-6)", anchor="end")
        yy = yp + 12

        def freq_cell(v):
            def r(f_, x, ry, w, rh):
                if v:
                    f_.text(x, ry + rh / 2 + 5, v, 13)
                else:
                    f_.rect(x, ry + 10, min(w, 150), 32, r=6, fill="#fff", stroke=INK)
                    f_.text(x + 10, ry + 31, "Pilih frekuensi", 13, 500)
                    icon(f_, "chev-down", x + min(w, 150) - 24, ry + 18)
            return r

        if desk:
            rows = [[ind, geo, unit, freq_cell(fq), rg, str(n), str(m)] for ind, geo, unit, fq, rg, n, m in PREVIEW]
            yy += table(f, cx, yy, cw, [("Indikator", 0.24), ("Wilayah", 0.08), ("Satuan", 0.1), ("Frekuensi", 0.16),
                                        ("Rentang periode", 0.2), ("Observasi", 0.1), ("Missing", 0.12)], rows, row_h=52,
                        note="Table · Select di baris frekuensi tak dikenali (BR-94)") + 24
        else:
            for ind, geo, unit, fq, rg, n, m in PREVIEW:
                card(f, cx, yy, cw, 112 if fq else 150)
                f.text(cx + 16, yy + 28, ind, 14, 600)
                f.text(cx + 16, yy + 50, f"{geo} · {unit} · {rg}", 12, 400, MUTED)
                f.text(cx + 16, yy + 74, f"{n} observasi · {m} missing", 12, 400, MUTED)
                if fq:
                    f.text(cx + 16, yy + 98, f"Frekuensi: {fq}", 13)
                    yy += 124
                else:
                    f.rect(cx + 16, yy + 92, cw - 32, 44, r=6, fill="#fff", stroke=INK)
                    f.text(cx + 28, yy + 119, "Pilih frekuensi", 13, 500)
                    yy += 162
        f.para(cx, yy + 8, "Satu seri belum punya frekuensi; tanpa itu kesegarannya tidak dinilai.", cw, 13, INK)
        yy += 30
    button(f, cx, yy + 4, "Nilai unggahan", "default", disabled=state == "galat-kolom",
           w=fw if not desk else None, icon_kind="upload")
    f.note(cx, yy + 60, "Button · nonaktif selama ada berkas ditolak · setelah kirim → 08 (seperti 01 → 02)")
    f.h = max(f.h, yy + 100)
    return f


# ============================================================================
FRAMES = {
    "00-masuk": [masuk(s, W_D) for s in ["awal", "memuat", "galat-kredensial", "layanan-tidak-tersedia", "sesi-habis"]]
                + [masuk("awal", W_M)],
    "01-unggah": [unggah(s, W_D) for s in ["kosong", "berkas-dipilih", "mengunggah", "terlalu-besar",
                                            "format-tidak-didukung", "galat-lain", "dataset-ada"]]
                 + [unggah("berkas-dipilih", W_M)],
    "02-status-scan": [status_scan(s, W_D) for s in ["running", "queued", "failed-input-contract", "failed-lain",
                                                      "tidak-ditemukan", "jaringan-putus", "lama"]]
                      + [status_scan("failed-input-contract", W_M)],
    "03-laporan": [laporan(s, W_D) for s in ["material", "tidak-material", "tidak-yakin-ood", "kebocoran-target",
                                              "tab-peringatan", "tab-keterangan", "tanpa-temuan", "memuat", "galat",
                                              "satu-klik-terjawab"]] + [laporan("tidak-yakin-ood", W_M)],
    "04-daftar-scan": [daftar(s, W_D) for s in ["terisi", "pemilih-terbuka", "belum-ada-dataset", "memuat"]]
                      + [daftar("terisi", W_M)],
    "05-ekspor-html": [ekspor(W_D), ekspor(W_M)],
    "07-katalog-dataset": [katalog(s, W_D) for s in ["terisi", "kosong"]] + [katalog("terisi", W_M)],
    "08-penilaian-dataset": [penilaian("terisi", W_D), penilaian("terisi", W_M)],
    "09-unggah-data-seri": [unggah_ekspor(s, W_D) for s in ["pratinjau", "galat-kolom"]]
                                + [unggah_ekspor("pratinjau", W_M)],
}


def page(screen: str, frames: list[Frame]) -> str:
    blocks = "\n".join(
        f'<section><h2>{escape(fr.slug)}</h2><p>{escape(fr.state)} · {fr.w} px</p>{fr.svg()}</section>'
        for fr in frames
    )
    return (
        "<!DOCTYPE html>\n<html lang=\"id\">\n<head>\n<meta charset=\"UTF-8\">\n"
        f"<title>Wireframe {escape(screen)}</title>\n"
        "<style>body{font-family:system-ui,sans-serif;background:#e4e4e7;margin:0;padding:24px;color:#18181b}"
        "section{margin:0 0 40px}h2{font:600 15px ui-monospace,monospace;margin:0 0 4px}"
        "p{margin:0 0 8px;color:#52525b;font-size:13px}svg{display:block;background:#fff;"
        "box-shadow:0 1px 3px rgba(0,0,0,.15);max-width:100%;height:auto}</style>\n</head>\n<body>\n"
        f"<h1 style=\"font-size:20px\">Wireframe {escape(screen)} (low-fi, angka ilustrasi)</h1>\n"
        "<p>Sumber: docs/design/wireframes/build_wireframes.py · spesifikasi: docs/design/ui-design.md · "
        "teks biru = anotasi komponen shadcn/ui dan field kontrak, bukan bagian UI.</p>\n"
        f"{blocks}\n</body>\n</html>\n"
    )


def main() -> None:
    EXPORTS.mkdir(parents=True, exist_ok=True)
    SRC.mkdir(parents=True, exist_ok=True)
    n = 0
    for screen, frames in FRAMES.items():
        for fr in frames:
            (EXPORTS / f"{fr.slug}.svg").write_text(fr.svg(), encoding="utf-8")
            n += 1
        (SRC / f"{screen}.html").write_text(page(screen, frames), encoding="utf-8")
    print(f"{n} frames written to {EXPORTS}")


if __name__ == "__main__":
    main()
