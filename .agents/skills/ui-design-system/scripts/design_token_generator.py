#!/usr/bin/env python3
"""
UI Design System — Design Token Generator
Usage: python scripts/design_token_generator.py [brand_color] [style] [format]
  - brand_color: Hex color (e.g. #7cc8ff or #2f7dff). Default: #2f7dff
  - style: modern | classic | playful. Default: modern
  - format: json | css | scss. Default: css
"""

from __future__ import annotations

import colorsys
import json
import math
import sys
from typing import Dict, Any, Tuple


STYLE_PROFILES: Dict[str, Dict[str, Any]] = {
    "modern": {
        "type_ratio": 1.25,
        "font_display": "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        "font_body": "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        "font_mono": "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
        "radii": {"xs": "6px", "sm": "8px", "md": "12px", "lg": "16px", "xl": "24px", "pill": "9999px"},
        "motion": {
            "fast": "150ms",
            "base": "240ms",
            "slow": "420ms",
            "ease-standard": "cubic-bezier(0.2, 0, 0, 1)",
            "ease-out": "cubic-bezier(0.16, 1, 0.3, 1)",
            "ease-spring": "cubic-bezier(0.22, 1, 0.36, 1)",
        },
    },
    "classic": {
        "type_ratio": 1.2,
        "font_display": "'Georgia', 'Merriweather', serif",
        "font_body": "'Inter', 'Helvetica Neue', Arial, sans-serif",
        "font_mono": "'JetBrains Mono', ui-monospace, monospace",
        "radii": {"xs": "2px", "sm": "4px", "md": "6px", "lg": "8px", "xl": "12px", "pill": "9999px"},
        "motion": {
            "fast": "120ms",
            "base": "200ms",
            "slow": "320ms",
            "ease-standard": "cubic-bezier(0.4, 0, 0.2, 1)",
            "ease-out": "cubic-bezier(0, 0, 0.2, 1)",
            "ease-spring": "cubic-bezier(0.25, 0.8, 0.25, 1)",
        },
    },
    "playful": {
        "type_ratio": 1.333,
        "font_display": "'Plus Jakarta Sans', 'Nunito', -apple-system, sans-serif",
        "font_body": "'Inter', 'Nunito', -apple-system, sans-serif",
        "font_mono": "'JetBrains Mono', ui-monospace, monospace",
        "radii": {"xs": "8px", "sm": "12px", "md": "18px", "lg": "24px", "xl": "32px", "pill": "9999px"},
        "motion": {
            "fast": "180ms",
            "base": "300ms",
            "slow": "480ms",
            "ease-standard": "cubic-bezier(0.34, 1.56, 0.64, 1)",
            "ease-out": "cubic-bezier(0.16, 1, 0.3, 1)",
            "ease-spring": "cubic-bezier(0.34, 1.56, 0.64, 1)",
        },
    },
}

SHADE_LIGHTNESS = {
    "50": 0.96,
    "100": 0.91,
    "200": 0.82,
    "300": 0.71,
    "400": 0.60,
    "500": 0.50,
    "600": 0.42,
    "700": 0.34,
    "800": 0.25,
    "900": 0.16,
    "950": 0.09,
}


def hex_to_rgb(hex_color: str) -> Tuple[int, int, int]:
    cleaned = hex_color.strip().lstrip("#")
    if len(cleaned) == 3:
        cleaned = "".join(c * 2 for c in cleaned)
    if len(cleaned) != 6:
        raise ValueError(f"Invalid hex color: {hex_color}")
    return int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16)


def rgb_to_hex(r: int, g: int, b: int) -> str:
    return f"#{max(0, min(255, r)):02x}{max(0, min(255, g)):02x}{max(0, min(255, b)):02x}"


def relative_luminance(rgb: Tuple[int, int, int]) -> float:
    def channel(c: int) -> float:
        s = c / 255.0
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4

    r, g, b = rgb
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def contrast_ratio(c1: Tuple[int, int, int], c2: Tuple[int, int, int]) -> float:
    l1 = relative_luminance(c1)
    l2 = relative_luminance(c2)
    hi, lo = (l1, l2) if l1 >= l2 else (l2, l1)
    return round((hi + 0.05) / (lo + 0.05), 2)


def generate_scale(base_hex: str, sat_factor: float = 1.0) -> Dict[str, str]:
    r, g, b = hex_to_rgb(base_hex)
    h, _, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
    s = max(0.0, min(1.0, s * sat_factor))
    palette: Dict[str, str] = {}
    for stop, lightness in SHADE_LIGHTNESS.items():
        # Gently soften saturation at very high/low lightness for natural perceptual balance
        adj_s = s * (0.72 if lightness > 0.88 else (0.85 if lightness < 0.18 else 1.0))
        rr, gg, bb = colorsys.hls_to_rgb(h, lightness, adj_s)
        palette[stop] = rgb_to_hex(round(rr * 255), round(gg * 255), round(bb * 255))
    return palette


def build_tokens(brand_color: str, style: str) -> Dict[str, Any]:
    if style not in STYLE_PROFILES:
        raise ValueError(f"Unsupported style '{style}'. Choose from: {', '.join(STYLE_PROFILES)}")

    profile = STYLE_PROFILES[style]
    brand_rgb = hex_to_rgb(brand_color)
    primary = generate_scale(brand_color, sat_factor=1.0)
    neutral = generate_scale(brand_color, sat_factor=0.14)

    on_brand = "#050912" if contrast_ratio(brand_rgb, (5, 9, 18)) >= contrast_ratio(brand_rgb, (255, 255, 255)) else "#ffffff"

    ratio = profile["type_ratio"]
    base_px = 16.0
    type_steps = {
        "xs": round(base_px / (ratio ** 1.5), 2),
        "sm": round(base_px / ratio, 2),
        "base": base_px,
        "lg": round(base_px * (ratio ** 0.75), 2),
        "xl": round(base_px * ratio, 2),
        "2xl": round(base_px * (ratio ** 2), 2),
        "3xl": round(base_px * (ratio ** 3), 2),
        "4xl": round(base_px * (ratio ** 4), 2),
    }

    spacing = {
        "0": "0px",
        "1": "4px",
        "2": "8px",
        "3": "12px",
        "4": "16px",
        "5": "20px",
        "6": "24px",
        "8": "32px",
        "10": "40px",
        "12": "48px",
        "16": "64px",
        "20": "80px",
    }

    return {
        "meta": {
            "brand": brand_color.lower(),
            "style": style,
            "wcag_on_brand": on_brand,
            "wcag_contrast_on_brand": contrast_ratio(brand_rgb, hex_to_rgb(on_brand)),
        },
        "color": {
            "brand": brand_color.lower(),
            "on-brand": on_brand,
            "primary": primary,
            "neutral": neutral,
            "semantic": {
                "success": "#22c55e",
                "warning": "#f59e0b",
                "danger": "#ef4444",
                "info": primary["400"],
            },
        },
        "typography": {
            "font-display": profile["font_display"],
            "font-body": profile["font_body"],
            "font-mono": profile["font_mono"],
            "size": {k: f"{v}px" for k, v in type_steps.items()},
            "line-height": {"tight": "1.15", "snug": "1.3", "normal": "1.5", "relaxed": "1.65"},
        },
        "spacing": spacing,
        "radius": profile["radii"],
        "shadow": {
            "sm": "0 2px 8px -2px rgba(2, 6, 18, 0.32)",
            "md": "0 10px 26px -8px rgba(2, 6, 18, 0.48)",
            "lg": "0 24px 56px -14px rgba(2, 6, 18, 0.68)",
            "glass-rim": "inset 0 1px 0 rgba(255, 255, 255, 0.28)",
        },
        "motion": profile["motion"],
        "breakpoints": {
            "sm": "640px",
            "md": "768px",
            "lg": "1024px",
            "xl": "1280px",
            "2xl": "1536px",
        },
    }


def flatten_tokens(obj: Dict[str, Any], prefix: str = "") -> Dict[str, str]:
    flat: Dict[str, str] = {}
    for k, v in obj.items():
        if k == "meta":
            continue
        key = f"{prefix}-{k}" if prefix else str(k)
        if isinstance(v, dict):
            flat.update(flatten_tokens(v, key))
        else:
            flat[key] = str(v)
    return flat


def format_output(tokens: Dict[str, Any], fmt: str) -> str:
    if fmt == "json":
        return json.dumps(tokens, indent=2)
    flat = flatten_tokens(tokens)
    if fmt == "css":
        lines = [":root {"] + [f"  --ds-{k}: {v};" for k, v in flat.items()] + ["}"]
        return "\n".join(lines)
    if fmt == "scss":
        return "\n".join(f"$ds-{k}: {v};" for k, v in flat.items())
    raise ValueError(f"Unsupported format '{fmt}'. Choose from: json, css, scss")


def main() -> int:
    brand_color = sys.argv[1] if len(sys.argv) > 1 else "#2f7dff"
    style = (sys.argv[2] if len(sys.argv) > 2 else "modern").lower()
    fmt = (sys.argv[3] if len(sys.argv) > 3 else "css").lower()

    tokens = build_tokens(brand_color, style)
    print(format_output(tokens, fmt))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
