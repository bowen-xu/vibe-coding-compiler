from html import escape
import math
from typing import Sequence


def render_svg_chart(title: str, points: Sequence[dict[str, object]]) -> str:
    """Render a crisp 760x380 dark-slate SVG bar + trend chart without mutating input."""
    clean: list[tuple[str, float]] = []
    for item in points:
        label = str(item.get("label", "")).strip()
        val = item.get("value")
        if label and isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(val):
            clean.append((label, float(val)))

    safe_title = escape(title)
    if not clean:
        return (
            '<svg xmlns="http://www.w3.org/2000/svg" width="760" height="380" viewBox="0 0 760 380">'
            '<rect width="760" height="380" rx="16" fill="#0f172a"/>'
            f'<text x="36" y="48" fill="#f8fafc" font-family="system-ui,sans-serif" font-size="20" font-weight="700">{safe_title}</text>'
            '<text x="380" y="205" text-anchor="middle" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="16">No valid numeric data</text>'
            "</svg>"
        )

    w, h = 760, 380
    left, right, top, bottom = 64, 36, 92, 56
    plot_w, plot_h = w - left - right, h - top - bottom
    vals = [v for _, v in clean]
    mean_val = sum(vals) / len(vals)
    max_val = max(max(vals), 1.0)
    peak_label = max(clean, key=lambda p: p[1])[0]

    step = plot_w / len(clean)
    bar_w = min(56.0, step * 0.56)
    bars: list[str] = []
    coords: list[str] = []
    dots: list[str] = []

    for idx, (label, val) in enumerate(clean):
        cx = left + step * (idx + 0.5)
        bar_h = max(2.0, (max(0.0, val) / max_val) * plot_h)
        y = top + plot_h - bar_h
        x = cx - bar_w / 2
        bars.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{bar_w:.1f}" height="{bar_h:.1f}" rx="7" fill="url(#barGrad)"/>')
        coords.append(f"{cx:.1f},{y:.1f}")
        dots.append(
            f'<circle cx="{cx:.1f}" cy="{y:.1f}" r="4.5" fill="#38bdf8" stroke="#0f172a" stroke-width="2"/>'
            f'<text x="{cx:.1f}" y="{y - 10:.1f}" text-anchor="middle" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="12" font-weight="600">{val:g}</text>'
            f'<text x="{cx:.1f}" y="{top + plot_h + 24:.1f}" text-anchor="middle" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="12">{escape(label)}</text>'
        )

    mean_y = top + plot_h - (max(0.0, mean_val) / max_val) * plot_h
    grid = "".join(
        f'<line x1="{left}" y1="{top + plot_h * frac:.1f}" x2="{w - right}" y2="{top + plot_h * frac:.1f}" stroke="#1e293b" stroke-width="1"/>'
        for frac in (0.0, 0.25, 0.5, 0.75, 1.0)
    )

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
        '<defs><linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0%" stop-color="#60a5fa"/><stop offset="100%" stop-color="#2563eb" stop-opacity="0.72"/>'
        "</linearGradient></defs>"
        f'<rect width="{w}" height="{h}" rx="16" fill="#0f172a"/>'
        f'<text x="36" y="44" fill="#f8fafc" font-family="system-ui,sans-serif" font-size="20" font-weight="700">{safe_title}</text>'
        f'<text x="36" y="68" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="13">Samples: {len(clean)}  ·  Mean: {mean_val:.1f}  ·  Peak: {escape(peak_label)} ({max_val:g})</text>'
        f"{grid}"
        f'{"".join(bars)}'
        f'<line x1="{left}" y1="{mean_y:.1f}" x2="{w - right}" y2="{mean_y:.1f}" stroke="#f59e0b" stroke-dasharray="6 4" stroke-width="1.5"/>'
        f'<text x="{w - right}" y="{mean_y - 6:.1f}" text-anchor="end" fill="#fbbf24" font-family="system-ui,sans-serif" font-size="11">mean {mean_val:.1f}</text>'
        f'<polyline points="{" ".join(coords)}" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linejoin="round"/>'
        f'{"".join(dots)}'
        "</svg>"
    )
