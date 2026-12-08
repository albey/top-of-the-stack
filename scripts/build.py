#!/usr/bin/env python3
"""Validate every edition in data/editions/ and rebuild data/index.json and feed.xml.

Run after adding or changing an edition:  python3 scripts/build.py
Exits non-zero (and writes nothing) if any edition is invalid.
"""
import json
import re
import sys
from datetime import date, datetime, timezone
from email.utils import format_datetime
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
EDITIONS = DATA / "editions"
SITE_URL = "https://albey.github.io/top-of-the-stack/"

TAGS = json.loads((DATA / "tags.json").read_text())
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
STORY_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def check_edition(path: Path, ed: dict) -> list[str]:
    errs = []
    where = path.name
    if ed.get("date") != path.stem:
        errs.append(f"{where}: date field {ed.get('date')!r} must match the file name")
    if not isinstance(ed.get("intro"), str) or not ed["intro"].strip():
        errs.append(f"{where}: intro missing")
    items = ed.get("items")
    if not isinstance(items, list) or not 5 <= len(items) <= 10:
        errs.append(f"{where}: needs 5-10 items")
        return errs
    seen_urls = set()
    for n, it in enumerate(items, 1):
        w = f"{where} item {n}"
        for field in ("title", "summary", "why"):
            if not isinstance(it.get(field), str) or not it[field].strip():
                errs.append(f"{w}: {field} missing")
        if it.get("impact") not in (1, 2, 3, 4, 5):
            errs.append(f"{w}: impact must be 1-5")
        tags = it.get("tags")
        if not isinstance(tags, list) or not 1 <= len(tags) <= 3:
            errs.append(f"{w}: 1-3 tags")
        else:
            for t in tags:
                if t not in TAGS:
                    errs.append(f"{w}: unknown tag {t!r} (allowed: {', '.join(TAGS)})")
        story = it.get("story")
        if story is not None:
            if not isinstance(story, dict) or not STORY_RE.match(str(story.get("id", ""))) or not story.get("title"):
                errs.append(f"{w}: story must be null or {{id: kebab-case, title}}")
        sources = it.get("sources")
        if not isinstance(sources, list) or not sources:
            errs.append(f"{w}: at least one source")
        else:
            for s in sources:
                url = s.get("url", "")
                if not url.startswith("https://") or not s.get("name"):
                    errs.append(f"{w}: source needs name and https url")
                if url in seen_urls:
                    errs.append(f"{w}: duplicate source url {url}")
                seen_urls.add(url)
                if s.get("date") and not DATE_RE.match(s["date"]):
                    errs.append(f"{w}: source date must be YYYY-MM-DD")
    impacts = [it.get("impact", 0) for it in items]
    if impacts != sorted(impacts, reverse=True):
        errs.append(f"{where}: items must be ordered by impact, highest first")
    return errs


def main() -> int:
    editions, errs = [], []
    for path in sorted(EDITIONS.glob("*.json")):
        if not DATE_RE.match(path.stem):
            errs.append(f"{path.name}: file name must be YYYY-MM-DD.json")
            continue
        try:
            ed = json.loads(path.read_text())
        except json.JSONDecodeError as e:
            errs.append(f"{path.name}: invalid JSON: {e}")
            continue
        errs += check_edition(path, ed)
        editions.append(ed)
    if errs:
        print("Invalid editions, nothing written:", *errs, sep="\n  ", file=sys.stderr)
        return 1

    stories: dict[str, dict] = {}
    items = []
    for ed in editions:  # oldest first, so story titles end up as the latest wording
        for rank, it in enumerate(ed["items"], 1):
            story = it.get("story")
            day = None
            if story:
                st = stories.setdefault(story["id"], {"title": story["title"], "dates": []})
                st["title"] = story["title"]
                if ed["date"] not in st["dates"]:
                    st["dates"].append(ed["date"])
                day = len(st["dates"])
            items.append({
                "id": f"{ed['date']}-{rank:02d}",
                "date": ed["date"],
                "rank": rank,
                "title": it["title"],
                "summary": it["summary"],
                "tags": it["tags"],
                "impact": it["impact"],
                "story": story["id"] if story else None,
                "storyDay": day,
                "url": it["sources"][0]["url"],
                "source": it["sources"][0]["name"],
            })

    index = {
        "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "editions": [
            {"date": ed["date"], "intro": ed["intro"], "count": len(ed["items"])}
            for ed in reversed(editions)
        ],
        "stories": stories,
        "items": items,
    }
    (DATA / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")))

    # RSS: one entry per edition, last 30 days
    entries = []
    for ed in list(reversed(editions))[:30]:
        d = date.fromisoformat(ed["date"])
        pub = format_datetime(datetime(d.year, d.month, d.day, 6, 0, tzinfo=timezone.utc))
        body = "".join(
            f"<p><b>{n}. <a href=\"{escape(it['sources'][0]['url'])}\">{escape(it['title'])}</a></b>"
            f" <i>{' '.join('#' + t for t in it['tags'])}</i><br>{escape(it['summary'])}"
            f"<br><i>Why it matters:</i> {escape(it['why'])}</p>"
            for n, it in enumerate(ed["items"], 1)
        )
        link = f"{SITE_URL}#/{ed['date']}"
        entries.append(
            f"<item><title>{escape(d.strftime('%A %-d %B %Y'))}: {escape(ed['intro'])}</title>"
            f"<link>{link}</link><guid>{link}</guid><pubDate>{pub}</pubDate>"
            f"<description>{escape(body)}</description></item>"
        )
    feed = (
        '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>'
        f"<title>Top of the Stack</title><link>{SITE_URL}</link>"
        "<description>The 10 AI stories that matter today.</description>"
        + "".join(entries) + "</channel></rss>\n"
    )
    (ROOT / "feed.xml").write_text(feed)
    print(f"OK: {len(editions)} editions, {len(items)} items, {len(stories)} running stories")
    return 0


if __name__ == "__main__":
    sys.exit(main())
