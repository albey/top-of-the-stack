# Daily edition: instructions for the scheduled run

You are writing today's edition of **Top of the Stack**: the 10 AI stories a busy, technical reader most needs to know today. Work in this repository. Finish the whole run in one turn: if you stop early, nothing is published.

## 1. Set up

- Today is the date in Europe/London. The edition file is `data/editions/YYYY-MM-DD.json`. If it already exists, stop and report "already published".
- Read the last 7 editions in `data/editions/` and `data/index.json` → `stories`. You need them to avoid repeats and to continue running stories.

## 2. Find the news

Cover the last ~36 hours (since the previous edition's morning). Run several web searches in parallel, for example:
- "AI news today", "artificial intelligence <today's date>"
- frontier labs: OpenAI, Anthropic, Google DeepMind, Meta, xAI, Mistral, DeepSeek, Alibaba Qwen, Moonshot
- chips and compute: Nvidia, AMD, TSMC, data centres, energy
- money: AI funding round, acquisition, IPO, earnings
- policy: AI regulation, EU AI Act, US Congress AI, China AI rules, courts and copyright
- research: notable papers, benchmarks, AI for science
- people and society: AI and jobs, education, creative industries, health

Daily digests (The Neuron, ai.info, ai-news.ikangai.com, explainx.ai) are good for *finding* stories. Before you include a story, trace it to the original source: the company's own post, the paper, or a primary outlet such as Reuters, Bloomberg, FT, The Verge, TechCrunch, Ars Technica, CNBC or Nature. Cite the digest only when no primary source exists, and say in the summary that the claim is unconfirmed or self-reported.

## 3. Choose and rank 10

Score each candidate on **impact** (1–5):
- 5: changes the field or the market for months (a frontier model generation, a major law in force, a $10B+ deal, a real security break)
- 4: big for a whole sector, or a clear turn in a running story
- 3: notable and concrete, worth knowing today
- 2: interesting signal, smaller stakes
- 1: only if the day is thin

Rules:
- Order items by impact, highest first. Within the same impact, put the most consequential first.
- **No repeats.** If a story appeared in the last 7 editions, include it again only when something materially new happened, and say what is new in the first sentence.
- Balance: aim for at least 4 different tags across the 10, and no more than 3 items from the same company. Never pad: if fewer than 10 stories are worth it, publish 8 or 9 (minimum 5).
- Skip rumours with a single anonymous source, listicles, "how to use ChatGPT" pieces and pure press-release fluff.

## 4. Write each item

```json
{
  "title": "Plain factual headline, max ~90 characters, no clickbait",
  "summary": "2–3 sentences: what happened, with the concrete figures (amounts, dates, scores, who).",
  "why": "1–2 sentences: the consequence for the reader. What it changes, who it affects, what to watch.",
  "impact": 4,
  "tags": ["policy", "hardtech"],
  "story": { "id": "nvidia-china-exports", "title": "Nvidia, China and chip exports" },
  "sources": [ { "name": "Reuters", "url": "https://…", "date": "YYYY-MM-DD" } ]
}
```

- **Tags**: 1–3 from `data/tags.json` only (policy, hardtech, product, finance, humanistic, research, safety), most relevant first. Read each tag's `about` field there.
- **Story**: set it when the item belongs to a thread that runs over several days. **Reuse an existing `id` from `data/index.json` → `stories` whenever the story continues**; create a new kebab-case id only for a genuinely new thread. Use `null` for one-off news.
- **Sources**: 1–3, best first. The first one is where the headline links. Only real URLs you actually saw in search results or fetched; never build or guess a URL. No duplicate URLs within the edition.
- British English. Neutral, direct. Don't hype ("revolutionary", "game-changer") or editorialise in the summary; keep judgement for `why`.

The edition file:

```json
{ "date": "YYYY-MM-DD", "intro": "One sentence (max ~200 characters) that captures the day's top 2–3 stories.", "items": [ … ] }
```

## 5. Build, check, publish

1. `python3 scripts/build.py`. It validates every edition and rebuilds `data/index.json` and `feed.xml`. If it fails, fix the edition and run it again.
2. Re-read your edition once: is every figure taken from a source? Is every URL one you saw?
3. Commit and push to `main`:
   - `git add data feed.xml`
   - `git commit -m "Edition YYYY-MM-DD"`
   - `git push origin main`. If the push is rejected, `git pull --rebase` and push again.
4. Report in 3–4 lines: the 10 headlines with impact and tags, and anything you left out or could not verify.
