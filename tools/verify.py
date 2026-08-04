#!/usr/bin/env python3
"""Pre-deploy structural gate for the portfolio site.

Runs a set of cheap, deterministic structural checks and exits non-zero on the first
category that fails, so it can be wired into a deploy/pre-commit step. It chdir's to the
repo root first, so it works from anywhere.

Checks:
  * HTML tag balance (open/close, ignoring void + self-closed SVG leaf elements)
  * every aria-controls / aria-labelledby resolves to a real id on the same page
  * no heading-level skips (a heading is never more than one level deeper than the last)
  * exactly one <h1>, one <main>, and one skip link per page
  * required social/SEO head tags present (og/twitter/canonical on real pages; noindex on 404)
  * the stat counters render real values in the HTML (no bare "0")
  * CSS<->JS contract: every class the JS toggles/adds/removes exists in style.css
  * sitemap.xml parses as XML
"""
import os
import re
import sys
from html.parser import HTMLParser
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

REAL_PAGES = ["index.html", "projects.html", "about.html"]
ALL_PAGES = REAL_PAGES + ["404.html"]
JS_FILES = ["script.js", "interactive.js"]

errors = []


def err(msg):
    errors.append(msg)


def read(path):
    with open(path, "r", encoding="utf-8") as fh:
        return fh.read()


# ---- HTML tag balance + structure --------------------------------------------------
VOID = {
    "meta", "link", "br", "img", "input", "hr", "area", "base", "col", "embed",
    "param", "source", "track", "wbr",
    # SVG leaf elements (written self-closed in these files; listed for safety)
    "path", "circle", "line", "rect", "polyline", "polygon", "ellipse", "stop", "use",
}


class Balancer(HTMLParser):
    def __init__(self, page):
        super().__init__(convert_charrefs=True)
        self.page = page
        self.stack = []
        self.ids = set()
        self.aria_refs = []          # (attr_name, id_value)
        self.headings = []           # heading levels in document order
        self.h1 = 0
        self.main = 0
        self.skip = 0

    def _collect(self, tag, attrs):
        d = dict(attrs)
        if "id" in d and d["id"]:
            self.ids.add(d["id"])
        for a in ("aria-controls", "aria-labelledby"):
            if a in d and d[a]:
                for token in d[a].split():
                    self.aria_refs.append((a, token))
        if re.fullmatch(r"h[1-6]", tag):
            self.headings.append(int(tag[1]))
            if tag == "h1":
                self.h1 += 1
        if tag == "main":
            self.main += 1
        if tag == "a" and "skip-link" in d.get("class", "").split():
            self.skip += 1

    def handle_starttag(self, tag, attrs):
        self._collect(tag, attrs)
        if tag not in VOID:
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        self._collect(tag, attrs)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        if not self.stack:
            err("%s: stray closing </%s>" % (self.page, tag))
            return
        if self.stack[-1] == tag:
            self.stack.pop()
        elif tag in self.stack:
            # close intervening implicitly-closed tags back to the match
            while self.stack and self.stack[-1] != tag:
                self.stack.pop()
            if self.stack:
                self.stack.pop()
        else:
            err("%s: unmatched closing </%s>" % (self.page, tag))


def check_html():
    for page in ALL_PAGES:
        if not os.path.isfile(page):
            err("missing page: %s" % page)
            continue
        html = read(page)
        b = Balancer(page)
        b.feed(html)

        if b.stack:
            err("%s: unclosed tags: %s" % (page, ", ".join(b.stack)))

        # aria references resolve
        for attr, ref in b.aria_refs:
            if ref not in b.ids:
                err("%s: %s=\"%s\" does not resolve to an element id" % (page, attr, ref))

        # heading order (no level skips going deeper)
        prev = 0
        for lvl in b.headings:
            if lvl > prev + 1:
                err("%s: heading level skip (h%d after h%d)" % (page, lvl, prev))
            prev = lvl

        # exactly one h1 / main / skip link
        if b.h1 != 1:
            err("%s: expected exactly one <h1>, found %d" % (page, b.h1))
        if b.main != 1:
            err("%s: expected exactly one <main>, found %d" % (page, b.main))
        if b.skip != 1:
            err("%s: expected exactly one skip link, found %d" % (page, b.skip))


# ---- Head tags ---------------------------------------------------------------------
def check_head_tags():
    for page in REAL_PAGES:
        html = read(page)
        required = [
            ('rel="canonical"', "canonical link"),
            ('property="og:title"', "og:title"),
            ('property="og:description"', "og:description"),
            ('property="og:image"', "og:image"),
            ('property="og:url"', "og:url"),
            ('name="twitter:card" content="summary_large_image"', "twitter:card=summary_large_image"),
            ('name="twitter:image"', "twitter:image"),
            ('name="theme-color"', "theme-color"),
            ('href="favicon-32.png"', "favicon-32 link"),
            ('href="apple-touch-icon.png"', "apple-touch-icon link"),
            ("preconnect", "font preconnect"),
        ]
        for needle, label in required:
            if needle not in html:
                err("%s: missing %s" % (page, label))
        # absolute og:image URL (crawlers require absolute)
        for m in re.finditer(r'property="og:image" content="([^"]+)"', html):
            if not m.group(1).startswith("http"):
                err("%s: og:image is not an absolute URL" % page)

    nf = read("404.html")
    if 'name="robots" content="noindex"' not in nf:
        err("404.html: missing robots noindex")


# ---- Stat counters render real values ----------------------------------------------
def check_stats():
    html = read("index.html")
    values = re.findall(r'<div class="stat-num"[^>]*>([^<]*)</div>', html)
    if not values:
        err("index.html: no stat-num elements found")
    for v in values:
        if v.strip() in ("", "0"):
            err("index.html: stat-num renders a bare '%s' without JS" % v.strip())


# ---- CSS <-> JS class contract -----------------------------------------------------
def check_css_js_contract():
    css = read("style.css")
    css_classes = set(re.findall(r"\.([A-Za-z][\w-]*)", css))
    referenced = set()
    for jf in JS_FILES:
        js = read(jf)
        for m in re.finditer(r"classList\.(?:add|remove|toggle)\(\s*'([^']+)'", js):
            referenced.add(m.group(1))
        for m in re.finditer(r'classList\.(?:add|remove|toggle)\(\s*"([^"]+)"', js):
            referenced.add(m.group(1))
    for cls in sorted(referenced):
        if cls not in css_classes:
            err("CSS<->JS: class '%s' toggled in JS but not defined in style.css" % cls)


# ---- sitemap.xml parses ------------------------------------------------------------
def check_sitemap():
    if not os.path.isfile("sitemap.xml"):
        err("missing sitemap.xml")
        return
    try:
        ET.parse("sitemap.xml")
    except ET.ParseError as e:
        err("sitemap.xml does not parse: %s" % e)


def main():
    check_html()
    check_head_tags()
    check_stats()
    check_css_js_contract()
    check_sitemap()

    if errors:
        print("Structural checks FAILED (%d):" % len(errors))
        for e in errors:
            print("  - " + e)
        sys.exit(1)
    print("All structural checks passed.")
    sys.exit(0)


if __name__ == "__main__":
    main()
