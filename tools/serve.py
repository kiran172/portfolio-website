#!/usr/bin/env python3
"""Local static server that mirrors how Netlify serves this site.

`python3 -m http.server` cannot test this site: the nav points at extensionless
`/projects` and `/about`, which Netlify resolves via pretty-URLs but http.server
returns 404 for (serving its own error page, not 404.html). This server:

  * resolves clean URLs   (/  -> index.html,  /projects -> projects.html)
  * serves 404.html with a real HTTP 404 status for unknown paths
  * parses _headers and applies the matching header rules to every response, so a
    Content-Security-Policy that would block the site's own inline scripts fails
    HERE (locally) instead of silently after a deploy.

Use --no-headers to serve without the _headers rules, to isolate whether a problem
is caused by the CSP/headers or by the markup itself.

    python3 tools/serve.py [--port 8000] [--no-headers]
"""
import argparse
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".webp": "image/webp",
    ".xml": "application/xml",
    ".txt": "text/plain; charset=utf-8",
    ".pdf": "application/pdf",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
}


def parse_headers_file(path):
    """Parse a Netlify _headers file into an ordered list of (pattern, [(name, value)])."""
    rules = []
    if not os.path.isfile(path):
        return rules
    current = None
    with open(path, "r", encoding="utf-8") as fh:
        for raw in fh:
            line = raw.rstrip("\n")
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                continue
            if not line[:1].isspace():
                # A path pattern starts a new rule block.
                current = (stripped, [])
                rules.append(current)
            elif current is not None and ":" in stripped:
                name, value = stripped.split(":", 1)
                current[1].append((name.strip(), value.strip()))
    return rules


def pattern_matches(pattern, path):
    """Netlify-style match: '/*' matches all, '/*.ext' matches by suffix, else prefix/exact."""
    if pattern == "/*":
        return True
    if pattern.startswith("/*."):
        return path.endswith(pattern[2:])  # '/*.pdf' -> endswith '.pdf'
    if pattern.endswith("/*"):
        return path.startswith(pattern[:-2] + "/") or path == pattern[:-2]
    return path == pattern


class Handler(BaseHTTPRequestHandler):
    server_version = "PortfolioDevServer/1.0"
    header_rules = []
    apply_headers = True

    def _resolve(self, path):
        """Map a request path to a file on disk, mirroring Netlify pretty-URLs.

        Returns (filesystem_path, status). status is 200 if resolved, 404 otherwise
        (in which case filesystem_path points at 404.html when it exists).
        """
        path = path.split("?", 1)[0].split("#", 1)[0]
        rel = path.lstrip("/")
        if rel == "":
            rel = "index.html"

        # Prevent path traversal.
        candidate = os.path.normpath(os.path.join(ROOT, rel))
        if not candidate.startswith(ROOT):
            return os.path.join(ROOT, "404.html"), 404

        if os.path.isdir(candidate):
            index = os.path.join(candidate, "index.html")
            if os.path.isfile(index):
                return index, 200
            return os.path.join(ROOT, "404.html"), 404

        if os.path.isfile(candidate):
            return candidate, 200

        # Clean URL: /projects -> projects.html
        if not os.path.splitext(candidate)[1]:
            html = candidate + ".html"
            if os.path.isfile(html):
                return html, 200

        return os.path.join(ROOT, "404.html"), 404

    def _send(self, method):
        fs_path, status = self._resolve(self.path)
        req_path = self.path.split("?", 1)[0].split("#", 1)[0]

        try:
            with open(fs_path, "rb") as fh:
                body = fh.read()
        except OSError:
            status = 404
            body = b"404 Not Found"
            fs_path = "x.txt"

        ext = os.path.splitext(fs_path)[1].lower()
        self.send_response(status)
        self.send_header("Content-Type", MIME.get(ext, "application/octet-stream"))
        self.send_header("Content-Length", str(len(body)))
        if self.apply_headers:
            for pattern, headers in self.header_rules:
                if pattern_matches(pattern, req_path):
                    for name, value in headers:
                        self.send_header(name, value)
        self.end_headers()
        if method == "GET":
            self.wfile.write(body)

    def do_GET(self):
        self._send("GET")

    def do_HEAD(self):
        self._send("HEAD")

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))


def main():
    ap = argparse.ArgumentParser(description="Local static server with Netlify-style clean URLs and _headers.")
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--no-headers", action="store_true",
                    help="Do not apply _headers rules (isolate a CSP/header problem).")
    args = ap.parse_args()

    Handler.apply_headers = not args.no_headers
    Handler.header_rules = [] if args.no_headers else parse_headers_file(os.path.join(ROOT, "_headers"))

    httpd = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    mode = "headers OFF" if args.no_headers else "%d _headers rule(s) applied" % len(Handler.header_rules)
    print("Serving %s at http://127.0.0.1:%d  (%s)" % (ROOT, args.port, mode))
    print("Clean URLs enabled; unknown paths return 404.html with a real 404. Ctrl-C to stop.")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
        httpd.server_close()


if __name__ == "__main__":
    main()
