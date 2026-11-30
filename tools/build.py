#!/usr/bin/env python3
"""Build the Sideline web app from src/ into the repository root.

    python3 tools/build.py            # writes index.html, sw.js, version.json, manifest, robots, README
    python3 tools/build.py --check    # builds in memory and fails if index.html would change

Source layout:
    src/shell.html      page skeleton with {{CSS}} and {{JS}} placeholders
    src/css/app.css     all styles
    src/js/NN-*.js      the app, in load order (one section per file)
    src/sw.js           service worker (offline launch, logo cache)

Everything loads live from ESPN in the visitor's browser; nothing from ESPN is stored here.
"""
import glob, hashlib, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src")


def read(*p):
    return open(os.path.join(SRC, *p), encoding="utf-8").read()


def assemble():
    js = "".join(open(f, encoding="utf-8").read() for f in sorted(glob.glob(os.path.join(SRC, "js", "*.js"))))
    css = read("css", "app.css")
    return read("shell.html").replace("{{CSS}}", css.rstrip("\n"), 1).replace("{{JS}}", js.rstrip("\n"), 1)


def build_public(src):
    src = src.replace("const PUBLIC = false;", "const PUBLIC = true;", 1)
    assert "const PUBLIC = true;" in src
    build = hashlib.sha1(src.encode()).hexdigest()[:12]
    src = src.replace('const BUILD = "__BUILD__";', f'const BUILD = "{build}";', 1)
    cut = src.index("<style>")
    head_bits, body = src[:cut], src[cut:]
    head_bits = head_bits.replace('<meta name="claude:viewport-fit-sides" content="cover">\n', "")
    head_bits = head_bits.replace('<meta name="apple-mobile-web-app-capable" content="yes">\n', "")
    head = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="description" content="Personal, unofficial NFL scoreboard. Data from ESPN. Not affiliated with the NFL or ESPN.">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Sideline">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="theme-color" content="#EDF1EE" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0A110D" media="(prefers-color-scheme: dark)">
<meta name="color-scheme" content="light dark">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">
<link rel="manifest" href="manifest.webmanifest">
{head_bits.strip()}
<style>:root{{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}}body{{margin:0;font:14px/1.4 -apple-system,system-ui,sans-serif}}img{{max-width:100%}}[hidden]{{display:none!important}}</style>
</head>
<body>
"""
    return head + body + "\n</body>\n</html>\n", build


def main():
    page, build = build_public(assemble())
    out = os.path.join(ROOT, "index.html")
    if "--check" in sys.argv:
        cur = open(out, encoding="utf-8").read() if os.path.exists(out) else ""
        strip = lambda t: __import__("re").sub(r'const BUILD = "[0-9a-f]{12}";', 'const BUILD = "";', t)
        if strip(cur) != strip(page):
            sys.exit("index.html is out of date: run python3 tools/build.py")
        print("index.html matches src/")
        return
    open(out, "w", encoding="utf-8").write(page)
    sw = read("sw.js").replace('const BUILD = "__BUILD__"', f'const BUILD = "{build}"', 1)
    open(os.path.join(ROOT, "sw.js"), "w", encoding="utf-8").write(sw)
    json.dump({"build": build}, open(os.path.join(ROOT, "version.json"), "w"))
    json.dump({
        "name": "Sideline", "short_name": "Sideline", "description": "Personal, unofficial NFL scoreboard.",
        "start_url": "./", "scope": "./", "display": "standalone", "background_color": "#0A110D", "theme_color": "#0A110D",
        "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
                  {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"},
                  {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]
    }, open(os.path.join(ROOT, "manifest.webmanifest"), "w"), indent=2)
    open(os.path.join(ROOT, "robots.txt"), "w").write("User-agent: *\nDisallow: /\n")
    open(os.path.join(ROOT, ".nojekyll"), "w").write("")
    open(os.path.join(ROOT, "README.md"), "w").write(
        "# Sideline\n\n"
        "A personal NFL scoreboard: scores, box scores, standings, stat leaders and news, "
        "laid out for phones (including foldables).\n\n"
        "Unofficial and non-commercial. Scores, stats, logos, player photos and stories are loaded "
        "live from ESPN in your browser; none of them are stored in this repository. "
        "Not affiliated with, endorsed by, or sponsored by the NFL, its teams, or ESPN. "
        "Team names and logos are trademarks of their respective owners.\n\n"
        "Team ratings also use a weekly summary of snap counts and EPA from nflverse "
        "(github.com/nflverse, CC BY 4.0; snap counts originate from Pro Football Reference), "
        "built by the GitHub Action in .github/workflows into data/nflverse.json. The app works without it.\n\n"
        "## Working on it\n\n"
        "The app is built from `src/` (`shell.html`, `css/app.css`, `js/NN-*.js` in load order, `sw.js`). "
        "Run `python3 tools/build.py` to regenerate `index.html`, and `node tests/smoke.mjs` to test it "
        "against live data. A daily GitHub Action runs the same checks and opens an issue if anything breaks.\n")
    print(f"built index.html ({len(page) // 1024} KB), build {build}")


if __name__ == "__main__":
    main()
