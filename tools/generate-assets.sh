#!/usr/bin/env bash
#
# Regenerates og.png and the favicon set deterministically from the CSS design tokens
# using ImageMagick. Determinism is the point: with generated binaries reproducible from
# this script, the whole change set can travel as a text-only patch and anyone can rebuild
# byte-stable assets. Requires ImageMagick (brew install imagemagick). Runs from anywhere.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$(pwd)"

# ImageMagick 7 ships `magick`; older installs expose `convert`.
if command -v magick >/dev/null 2>&1; then IM="magick";
elif command -v convert >/dev/null 2>&1; then IM="convert";
else
  echo "ImageMagick not found. Install it first:  brew install imagemagick" >&2
  exit 1
fi

# ---- CSS design tokens (light theme, from :root in style.css) ----
BG="#faf9f5"
INK="#191b22"
INK_SOFT="#565a66"
ACCENT="#b23a2e"
ACCENT_DEEP="#1f3a5c"

# ---- Resolve fonts to actual TTF file paths ----
# ImageMagick here has no fontconfig (`magick -list font` is empty), so we point -font at
# real font files. Serif approximates the site's Fraunces; sans stands in for IBM Plex Sans.
pick_font() {
  for f in "$@"; do
    if [ -f "$f" ]; then echo "$f"; return; fi
  done
  echo ""   # fall back to ImageMagick's built-in default
}
SERIF_FONT="$(pick_font \
  /System/Library/Fonts/Supplemental/Georgia.ttf \
  "/System/Library/Fonts/Supplemental/Times New Roman.ttf" \
  /System/Library/Fonts/NewYork.ttf \
  /usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf \
  /Library/Fonts/Georgia.ttf)"
SANS_FONT="$(pick_font \
  /System/Library/Fonts/Supplemental/Arial.ttf \
  /System/Library/Fonts/Helvetica.ttc \
  /System/Library/Fonts/Geneva.ttf \
  /usr/share/fonts/truetype/dejavu/DejaVuSans.ttf \
  /Library/Fonts/Arial.ttf)"
serif_opt() { [ -n "$SERIF_FONT" ] && printf -- "-font %s" "$SERIF_FONT" || true; }
sans_opt()  { [ -n "$SANS_FONT" ]  && printf -- "-font %s" "$SANS_FONT"  || true; }
echo "Fonts: serif='${SERIF_FONT:-<default>}', sans='${SANS_FONT:-<default>}'"

# ---- Favicons: rasterize the source node-graph SVG so the icons match it exactly ----
$IM -background none "$ROOT/favicon.svg" -resize 32x32 "$ROOT/favicon-32.png"
$IM -background none "$ROOT/favicon.svg" -resize 180x180 -background "$BG" -flatten "$ROOT/apple-touch-icon.png"
# .ico containing 16 / 32 / 48 as required.
$IM -background none "$ROOT/favicon.svg" \
  \( -clone 0 -resize 16x16 \) \
  \( -clone 0 -resize 32x32 \) \
  \( -clone 0 -resize 48x48 \) \
  -delete 0 "$ROOT/favicon.ico"

# ---- og.png : 1200x630 LinkedIn share card (name, role, three focus areas) ----
GRAPH_PNG="$(mktemp -t oggraph.XXXXXX).png"
$IM -background none "$ROOT/favicon.svg" -resize 340x340 "$GRAPH_PNG"

$IM -size 1200x630 "canvas:$BG" \
  -fill "$ACCENT" -draw "rectangle 90,128 97,292" \
  $(sans_opt)  -fill "$ACCENT"      -pointsize 25 -annotate +120+150 "GENERATIVE AI ENGINEER" \
  $(serif_opt) -fill "$INK"         -pointsize 70 -annotate +117+258 "Kiran Kanth Oguri" \
  $(sans_opt)  -fill "$ACCENT_DEEP" -pointsize 25 -annotate +120+322 "RAG Retrieval    LLM Evaluation    Agentic Systems" \
  $(sans_opt)  -fill "$INK_SOFT"    -pointsize 21 -annotate +120+382 "Retrieval, evaluation & agentic pipelines shipped end-to-end" \
  "$GRAPH_PNG" -gravity East -geometry +80+0 -composite \
  "$ROOT/og.png"
rm -f "$GRAPH_PNG"

echo "Generated:"
$IM identify "$ROOT/og.png" "$ROOT/favicon-32.png" "$ROOT/apple-touch-icon.png" "$ROOT/favicon.ico"
