# Abid Ullah | Portfolio

Static site, no build step: https://abidzzz.github.io

## Update the projects
Project cards are generated from GitHub plus `data/curated.json`:

```bash
pip install pillow                      # optional, for README screenshots + WebP
GITHUB_TOKEN=ghp_xxx python scripts/sync_repos.py
```

- `data/curated.json`: your titles, blurbs, badges, order, private projects (no link shown), and the `hide` list.
- Only the projects listed in `curated.json` are shown. Set `"autoAdd": true` there to also pull in new public repos.
- `.github/workflows/sync.yml` runs the same script every Monday and commits any change.
- `--offline` uses `data/repos.json`; `--dry-run` changes nothing.
