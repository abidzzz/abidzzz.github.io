#!/usr/bin/env python3
"""
Sync the portfolio's project cards with your GitHub repos.

What it does
  1. Fetches all your public repos from the GitHub API (or reads data/repos.json with --offline).
  2. Merges them with data/curated.json (your hand-written titles, blurbs, badges, private projects, order).
  3. Grabs a screenshot from each repo's README when you don't have one yet (needs Pillow).
  4. Rewrites the filter chips and project cards in index.html between the PROJECTS markers.

Usage
  python scripts/sync_repos.py                 # live, unauthenticated (60 requests/hour)
  GITHUB_TOKEN=ghp_xxx python scripts/sync_repos.py
  python scripts/sync_repos.py --offline       # use data/repos.json only
  python scripts/sync_repos.py --dry-run       # print what would change

Rules
  * Forks, archived and private repos are never shown unless listed in curated.json.
  * Only the projects in curated.json are shown (in that order). Set "autoAdd": true there if you
    want new public repos with a description appended automatically.
  * Put a repo name in "hide" to keep it off the site.
"""
import argparse, html, json, os, re, sys, urllib.request, urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CURATED = ROOT / "data" / "curated.json"
CACHE = ROOT / "data" / "repos.json"
INDEX = ROOT / "index.html"
IMG_DIR = ROOT / "src" / "imgs" / "projects"

LABELS = {"hackathon": "Hackathon", "robotics": "Robotics", "web": "Web",
          "python": "Python", "game": "Games", "other": "Other"}
ORDER = list(LABELS)
WEB_LANGS = {"JavaScript", "TypeScript", "HTML", "CSS", "Vue", "Svelte"}

try:
    from PIL import Image
except ImportError:
    Image = None


def api(path, token=None, raw=False):
    req = urllib.request.Request("https://api.github.com" + path)
    req.add_header("User-Agent", "portfolio-sync")
    req.add_header("Accept", "application/vnd.github.raw+json" if raw else "application/vnd.github+json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=20) as r:
        body = r.read()
    return body.decode("utf-8", "replace") if raw else json.loads(body)


def fetch_repos(user, token):
    repos, page = [], 1
    while True:
        batch = api(f"/users/{user}/repos?per_page=100&sort=pushed&page={page}", token)
        repos += batch
        if len(batch) < 100:
            break
        page += 1
    keep = ("name", "description", "language", "topics", "fork", "archived", "private",
            "html_url", "homepage", "pushed_at", "default_branch")
    return [{k: r.get(k) for k in keep} for r in repos]


def load_repos(user, token, offline):
    if not offline:
        try:
            repos = fetch_repos(user, token)
            CACHE.write_text(json.dumps({"repos": repos}, indent=2))
            print(f"Fetched {len(repos)} repos from GitHub")
            return repos, True
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as e:
            print(f"! GitHub API unavailable ({e}). Falling back to data/repos.json", file=sys.stderr)
    if not CACHE.exists():
        sys.exit("No data/repos.json cache and the API is unreachable.")
    return json.loads(CACHE.read_text())["repos"], False


def guess_categories(repo):
    cats, topics = [], {t.lower() for t in (repo.get("topics") or [])}
    lang = repo.get("language")
    if lang == "Python": cats.append("python")
    if lang in WEB_LANGS: cats.append("web")
    if lang == "GDScript" or topics & {"game", "godot", "pygame", "game-development"}: cats.append("game")
    if topics & {"ros", "ros2", "robotics"}: cats.append("robotics")
    if "hackathon" in topics: cats.append("hackathon")
    return cats or ["other"]


def pretty(name):
    return re.sub(r"[-_]+", " ", name).strip().title()


def readme_image(repo, user, token):
    """Download the first image from a repo's README into src/imgs/projects/<name>.webp"""
    if Image is None:
        return None
    try:
        md = api(f"/repos/{user}/{repo['name']}/readme", token, raw=True)
    except Exception:
        return None
    m = re.search(r'!\[[^\]]*\]\(([^)\s]+)', md) or re.search(r'<img[^>]+src=["\']([^"\']+)', md)
    if not m:
        return None
    url = m.group(1)
    if not url.startswith("http"):
        branch = repo.get("default_branch") or "main"
        url = f"https://raw.githubusercontent.com/{user}/{repo['name']}/{branch}/{url.lstrip('./')}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "portfolio-sync"})
        data = urllib.request.urlopen(req, timeout=20).read()
        IMG_DIR.mkdir(parents=True, exist_ok=True)
        tmp = IMG_DIR / f"{repo['name']}.tmp"
        tmp.write_bytes(data)
        im = Image.open(tmp).convert("RGB")
        if im.width > 1200:
            im = im.resize((1200, round(im.height * 1200 / im.width)))
        out = IMG_DIR / f"{repo['name']}.webp"
        im.save(out, "WEBP", quality=80, method=6)
        tmp.unlink()
        return f"src/imgs/projects/{out.name}"
    except Exception:
        return None


def build_projects(user, repos, curated, token, online):
    hide = {h.lower() for h in curated.get("hide", [])}
    by_name = {r["name"].lower(): r for r in repos}
    projects, used = [], set()

    for c in curated["projects"]:
        p = dict(c)
        repo = by_name.get((c.get("repo") or "").lower())
        if repo:
            used.add(repo["name"].lower())
            p.setdefault("title", pretty(repo["name"]))
            p.setdefault("blurb", repo.get("description") or "")
            p.setdefault("categories", guess_categories(repo))
            p.setdefault("tags", ([repo["language"]] if repo.get("language") else []) + (repo.get("topics") or [])[:3])
            if not p.get("links") and not p.get("private"):
                p["links"] = [{"label": "Source", "url": repo["html_url"]}]
                if repo.get("homepage"):
                    p["links"].insert(0, {"label": "Live demo", "url": repo["homepage"]})
        elif c.get("repo"):
            print(f"  note: curated repo '{c['repo']}' not found on your account (kept as a card without source link)")
        p.setdefault("categories", ["other"])
        projects.append(p)

    skipped = []
    if not curated.get("autoAdd", False):
        return projects, skipped   # curated-only mode: show just the hand-picked projects
    for r in repos:
        n = r["name"].lower()
        if n in used or n in hide or r.get("fork") or r.get("archived") or r.get("private"):
            continue
        if not r.get("description"):
            skipped.append(r["name"])
            continue
        p = {"repo": r["name"], "title": pretty(r["name"]), "blurb": r["description"],
             "categories": guess_categories(r),
             "tags": ([r["language"]] if r.get("language") else []) + (r.get("topics") or [])[:3],
             "links": [{"label": "Source", "url": r["html_url"]}]}
        if r.get("homepage"):
            p["links"].insert(0, {"label": "Live demo", "url": r["homepage"]})
        projects.append(p)
        print(f"  + auto-added {r['name']}")

    if online:
        for p in projects:
            repo = by_name.get((p.get("repo") or "").lower())
            if repo and not p.get("image"):
                img = IMG_DIR / f"{repo['name']}.webp"
                p["image"] = f"src/imgs/projects/{img.name}" if img.exists() else readme_image(repo, user, token)
    for p in projects:  # local file present but not referenced
        if p.get("repo") and not p.get("image"):
            f = IMG_DIR / f"{p['repo']}.webp"
            if f.exists():
                p["image"] = f"src/imgs/projects/{f.name}"
    return projects, skipped


def esc(s):
    return html.escape(str(s), quote=True)


def card(p):
    cls = "project-box" + (" featured" if p.get("featured") else "")
    cats = " ".join(p["categories"])
    if p.get("image"):
        size = ""
        f = ROOT / p["image"]
        if Image is not None and f.exists() and f.suffix.lower() != ".svg":
            with Image.open(f) as im:
                size = f' width="{im.width}" height="{im.height}"'
        media = f'<img src="{esc(p["image"])}" alt="{"Illustration" if p["image"].endswith(".svg") else "Screenshot"} of {esc(p["title"])}"{size} loading="lazy">'
    else:
        big = p.get("art") or "".join(w[0] for w in p["title"].split()[:2]).upper()
        small = p.get("artLabel") or ""
        media = f'<div class="art" aria-hidden="true"><b>{esc(big)}</b><span>{esc(small)}</span></div>'
    badge = ""
    if p.get("badge"):
        kind = p["badge"].get("kind", "live")
        badge = f'<span class="badge {esc(kind)}">{esc(p["badge"]["text"])}</span>'
    if p.get("private"):
        badge += '<span class="badge lock">Private repo</span>'
    tags = "".join(f'<span class="tag">{esc(t)}</span>' for t in p.get("tags", []))
    links = "".join(f'<a href="{esc(l["url"])}" target="_blank" rel="noopener">{esc(l["label"])}</a>'
                    for l in p.get("links", []))
    links_html = f'<div class="links">{links}</div>' if links else ""
    return (f'    <article class="{cls}" data-cat="{esc(cats)}">\n      {media}\n      <div class="body">\n'
            f'        <div class="badges">{badge}</div>\n        <h3>{esc(p["title"])}</h3>\n'
            f'        <p>{esc(p["blurb"])}</p>\n        <div class="tags">{tags}</div>\n        {links_html}\n'
            f'      </div>\n    </article>')


def chips(projects):
    present = {c for p in projects for c in p["categories"]}
    out = ['    <button class="chip active" data-f="all" aria-pressed="true">All</button>']
    for c in ORDER:
        if c in present:
            out.append(f'    <button class="chip" data-f="{c}" aria-pressed="false">{LABELS[c]}</button>')
    return "\n".join(out)


def replace_block(text, name, content):
    pat = re.compile(rf"(<!--PROJECTS:{name}-->).*?(<!--/PROJECTS:{name}-->)", re.S)
    if not pat.search(text):
        sys.exit(f"Marker <!--PROJECTS:{name}--> not found in index.html")
    return pat.sub(lambda m: f"{m.group(1)}\n{content}\n    {m.group(2)}", text)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--offline", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--user")
    a = ap.parse_args()

    curated = json.loads(CURATED.read_text())
    user = a.user or curated["username"]
    token = os.environ.get("GITHUB_TOKEN")
    repos, online = load_repos(user, token, a.offline)
    projects, skipped = build_projects(user, repos, curated, token, online)

    text = INDEX.read_text()
    text = replace_block(text, "FILTERS", chips(projects))
    text = replace_block(text, "CARDS", "\n".join(card(p) for p in projects))
    if a.dry_run:
        print(f"[dry run] would write {len(projects)} project cards")
    else:
        INDEX.write_text(text)
        print(f"Wrote {len(projects)} project cards to index.html")
    if skipped:
        print("Skipped (no description on GitHub; add a description or a curated entry):", ", ".join(skipped))


if __name__ == "__main__":
    main()
