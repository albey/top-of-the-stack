# Top of the Stack

The 10 AI stories that matter today, ranked by impact, tagged by topic, with why each one matters.

A static site with no backend. Each morning a scheduled Claude run searches the news, writes `data/editions/YYYY-MM-DD.json`, runs `scripts/build.py` and pushes. GitHub Pages serves the result.

## Features

- **Ranked by impact (1–5)**, each story with a two-to-three-sentence summary, a *why it matters* line and links to up to three sources
- **Topic hashtags**: `#policy` `#hardtech` `#product` `#finance` `#humanistic` `#research` `#safety`, defined in `data/tags.json`; filter a day by topic
- **Running stories**: a story that continues across days links to a timeline ("Day 3 of 5")
- **Archive**: calendar, list of every edition, full-text search with topic filter
- **Trends**: stories per topic over 7/30/90 days or all time, a topic-by-week heatmap, the longest-running stories
- **Reading**: read/unread with progress, hide read, saved stories, light/dark theme. All of it is stored in the browser.
- **Keyboard**: `j`/`k` move, `o` open, `x` read, `s` save, `h`/`l` previous/next day, `/` search, `t` theme, `?` help
- Installable on a phone (web app manifest, works offline from cache); RSS at `feed.xml`

## Layout

```
index.html, assets/        the page (vanilla JS, no build step)
data/tags.json             topic hashtags, colours, definitions
data/editions/*.json       one file per day: the source of truth
data/index.json            generated: editions, compact items, running stories
feed.xml                   generated RSS
scripts/build.py           validates editions, regenerates index.json and feed.xml
ROUTINE.md                 instructions for the daily scheduled run
```

## Run locally

```
python3 scripts/build.py
python3 -m http.server 8000    # then open http://localhost:8000
```

## Licence

Code: MIT. Summaries are original; headlines link to the original reporting.
