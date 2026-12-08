// Top of the Stack: static reader for data/editions/*.json and data/index.json
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const main = $("#main");

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = (iso, opts = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
const shortDate = (iso) => fmtDate(iso, { day: "numeric", month: "short" });
const itemId = (date, rank) => `${date}-${String(rank).padStart(2, "0")}`;

// ---------- persistent state (this browser only) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem("tots." + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("tots." + k, JSON.stringify(v)); } catch {} },
};
const read = new Set(store.get("read", []));
const saved = new Map(store.get("saved", [])); // id -> savedAt
const ui = { hideRead: store.get("hideRead", false), tags: new Set(), range: store.get("range", 30) };
const persist = () => { store.set("read", [...read].slice(-3000)); store.set("saved", [...saved]); updateSavedBadge(); };

// ---------- data ----------
let TAGS = {}, INDEX = null;
const editionCache = new Map();
const fetchJSON = async (url) => { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };
const getEdition = async (date) => {
  if (!editionCache.has(date)) editionCache.set(date, fetchJSON(`data/editions/${date}.json`));
  return editionCache.get(date);
};

function applyTagColours() {
  const light = Object.entries(TAGS).map(([k, t]) => `--tag-${k}:${t.light}`).join(";");
  const dark = Object.entries(TAGS).map(([k, t]) => `--tag-${k}:${t.dark}`).join(";");
  const st = document.createElement("style");
  st.textContent = `:root{${light}}@media (prefers-color-scheme:dark){:root:where(:not([data-theme="light"])){${dark}}}:root[data-theme="dark"]{${dark}}`;
  document.head.append(st);
}
const tagVar = (t) => `--c:var(--tag-${t})`;

// ---------- shared bits ----------
const impactDots = (n) =>
  `<span class="impact" title="Impact ${n} of 5" aria-label="Impact ${n} of 5">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</span>`;

function storyBadge(storyId, date) {
  const st = storyId && INDEX.stories[storyId];
  if (!st) return "";
  const day = st.dates.indexOf(date) + 1;
  const total = st.dates.length;
  const label = total > 1 ? `Day ${day} of ${total}` : "Running story";
  return `<a class="thread" href="#/story/${esc(storyId)}" title="Every day this story has appeared">↳ ${esc(st.title)} · ${label}</a>`;
}

function updateSavedBadge() {
  const b = $("#saved-count");
  b.textContent = saved.size;
  b.hidden = saved.size === 0;
}

function setNav(name) {
  $$(".nav a").forEach((a) => (a.dataset.nav === name ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
}

// ---------- views ----------
async function viewEdition(date) {
  const eds = INDEX.editions;
  if (!eds.length) { main.innerHTML = `<p class="empty">No editions yet. The first one arrives tomorrow morning.</p>`; return; }
  date = date || eds[0].date;
  const pos = eds.findIndex((e) => e.date === date);
  if (pos < 0) { main.innerHTML = `<p class="empty">No edition for ${esc(fmtDate(date))}. <a href="#/archive">See the archive</a>.</p>`; return; }
  setNav(pos === 0 ? "today" : "archive");
  const ed = await getEdition(date);
  const newer = eds[pos - 1], older = eds[pos + 1];
  const counts = {};
  ed.items.forEach((it) => it.tags.forEach((t) => (counts[t] = (counts[t] || 0) + 1)));

  main.innerHTML = `
    <section class="dayhead">
      <div class="daybar">
        ${older ? `<a href="#/${older.date}" rel="prev" data-day="prev">← ${esc(shortDate(older.date))}</a>` : `<span class="off">←</span>`}
        <span class="when">${esc(fmtDate(date))}${pos === 0 ? " · today's stack" : ""}</span>
        ${newer ? `<a href="#/${newer.date}" rel="next" data-day="next">${esc(shortDate(newer.date))} →</a>` : `<span class="off">→</span>`}
      </div>
      <h1 class="intro">${esc(ed.intro)}</h1>
      <div class="progress" aria-live="polite"></div>
    </section>
    <div class="filters" role="group" aria-label="Filter by topic">
      <button class="chip" data-tag="" aria-pressed="${ui.tags.size === 0}">All <span class="n">${ed.items.length}</span></button>
      ${Object.keys(TAGS).filter((t) => counts[t]).map((t) =>
        `<button class="chip" data-tag="${t}" style="${tagVar(t)}" aria-pressed="${ui.tags.has(t)}" title="${esc(TAGS[t].about)}"><span class="dot"></span>#${t} <span class="n">${counts[t]}</span></button>`).join("")}
      <span class="spacer"></span>
      <label class="toggle"><input type="checkbox" id="hide-read" ${ui.hideRead ? "checked" : ""}> Hide read</label>
    </div>
    <ol class="stack">${ed.items.map((it, i) => storyCard(it, date, i + 1)).join("")}</ol>
    <p class="empty" id="none-left" hidden>Nothing left with these filters. <button class="linkish" data-clear>Show everything</button></p>`;
  refreshEdition();
}

function storyCard(it, date, rank) {
  const id = itemId(date, rank);
  const first = it.sources[0];
  const more = it.sources.slice(1);
  return `
  <li class="story${read.has(id) ? " read" : ""}" id="s-${id}" data-id="${id}" data-tags="${it.tags.join(" ")}">
    <div class="rank" aria-hidden="true">${rank}</div>
    <div>
      <h2><a href="${esc(first.url)}" target="_blank" rel="noopener" data-open>${esc(it.title)}</a></h2>
      <div class="meta">${impactDots(it.impact)}<span>${esc(first.name)}${first.date ? " · " + esc(shortDate(first.date)) : ""}</span>${more.length ? `<span>+${more.length} more source${more.length > 1 ? "s" : ""}</span>` : ""}</div>
      <p>${esc(it.summary)}</p>
      <p class="why"><b>Why it matters:</b> ${esc(it.why)}</p>
      ${more.length ? `<details class="sources"><summary>All sources</summary><ul>${it.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>${s.date ? ` · ${esc(shortDate(s.date))}` : ""}</li>`).join("")}</ul></details>` : ""}
      <div class="row">
        ${it.tags.map((t) => `<button class="tag" data-tag="${t}" style="${tagVar(t)}" title="Show only #${t}">#${t}</button>`).join("")}
        ${storyBadge(it.story?.id, date)}
        <span class="actions">
          <button class="act" data-act="read" aria-pressed="${read.has(id)}">${read.has(id) ? "Read ✓" : "Mark read"}</button>
          <button class="act" data-act="save" aria-pressed="${saved.has(id)}">${saved.has(id) ? "Saved ★" : "Save ☆"}</button>
        </span>
      </div>
    </div>
  </li>`;
}

function refreshEdition() {
  const cards = $$(".story");
  let shown = 0;
  cards.forEach((li) => {
    const id = li.dataset.id;
    const tags = li.dataset.tags.split(" ");
    const isRead = read.has(id);
    const tagOk = ui.tags.size === 0 || tags.some((t) => ui.tags.has(t));
    li.hidden = !tagOk || (ui.hideRead && isRead);
    if (!li.hidden) shown++;
    li.classList.toggle("read", isRead);
    const rb = $('[data-act="read"]', li), sb = $('[data-act="save"]', li);
    rb.setAttribute("aria-pressed", isRead); rb.textContent = isRead ? "Read ✓" : "Mark read";
    sb.setAttribute("aria-pressed", saved.has(id)); sb.textContent = saved.has(id) ? "Saved ★" : "Save ☆";
  });
  $$(".filters .chip").forEach((c) => c.setAttribute("aria-pressed", c.dataset.tag ? ui.tags.has(c.dataset.tag) : ui.tags.size === 0));
  const done = cards.filter((li) => read.has(li.dataset.id)).length;
  const p = $(".progress");
  if (p) p.innerHTML = `<span class="bar"><i style="width:${(done / cards.length) * 100}%"></i></span>${done === cards.length ? "All read. You're on top of the stack." : `${done} of ${cards.length} read`}`;
  const none = $("#none-left");
  if (none) none.hidden = shown > 0;
}

function highlight(text, terms) {
  let out = esc(text);
  terms.forEach((t) => { if (t.length > 1) out = out.replace(new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"), "<mark>$1</mark>"); });
  return out;
}

function resultRow(it, terms = []) {
  return `<li>
    <a class="r-title" href="#/${it.date}?s=${it.id}">${highlight(it.title, terms)}</a>
    <div class="r-meta"><span>${esc(fmtDate(it.date, { day: "numeric", month: "short", year: "numeric" }))} · #${it.rank}</span>${impactDots(it.impact)}
    ${it.tags.map((t) => `<span class="tag" style="${tagVar(t)}">#${t}</span>`).join("")}${saved.has(it.id) ? `<span>★ saved</span>` : ""}</div>
  </li>`;
}

function viewArchive(params) {
  setNav("archive");
  const q = params.get("q") || "";
  const tag = params.get("tag") || "";
  main.innerHTML = `
    <section class="section-head"><h1>Archive</h1><p>${INDEX.editions.length} edition${INDEX.editions.length === 1 ? "" : "s"}, ${INDEX.items.length} stories. Search everything, or pick a day.</p></section>
    <form class="search" role="search" id="search-form">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>
      <input type="search" id="q" value="${esc(q)}" placeholder="Search titles and summaries: nvidia, eu ai act, openai…" aria-label="Search all stories" autocomplete="off">
    </form>
    <div class="filters" role="group" aria-label="Filter by topic" style="border:0">
      <button class="chip" data-atag="" aria-pressed="${!tag}">All topics</button>
      ${Object.keys(TAGS).map((t) => `<button class="chip" data-atag="${t}" style="${tagVar(t)}" aria-pressed="${tag === t}" title="${esc(TAGS[t].about)}"><span class="dot"></span>#${t}</button>`).join("")}
    </div>
    <div id="archive-body"></div>`;
  renderArchiveBody(q, tag);
  const input = $("#q");
  input.addEventListener("input", () => {
    const u = new URLSearchParams(); if (input.value) u.set("q", input.value); if (tag) u.set("tag", tag);
    history.replaceState(null, "", "#/archive" + (u.toString() ? "?" + u : ""));
    renderArchiveBody(input.value, tag);
  });
  $("#search-form").addEventListener("submit", (e) => e.preventDefault());
  if (params.get("focus")) input.focus();
}

function renderArchiveBody(q, tag) {
  const body = $("#archive-body");
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length || tag) {
    const hits = INDEX.items
      .filter((it) => !tag || it.tags.includes(tag))
      .filter((it) => { const hay = `${it.title} ${it.summary} ${it.source} ${it.tags.join(" ")}`.toLowerCase(); return terms.every((t) => hay.includes(t)); })
      .sort((a, b) => b.date.localeCompare(a.date) || a.rank - b.rank);
    body.innerHTML = `<h3 class="sub">${hits.length} match${hits.length === 1 ? "" : "es"}</h3>
      ${hits.length ? `<ul class="results">${hits.slice(0, 200).map((it) => resultRow(it, terms)).join("")}</ul>` : `<p class="empty">Nothing matches. Try fewer words.</p>`}`;
    return;
  }
  // Calendar by month + list of editions
  const byMonth = new Map();
  INDEX.editions.forEach((e) => { const m = e.date.slice(0, 7); if (!byMonth.has(m)) byMonth.set(m, new Set()); byMonth.get(m).add(e.date); });
  const latest = INDEX.editions[0]?.date;
  const months = [...byMonth.entries()].map(([m, dates]) => {
    const [y, mo] = m.split("-").map(Number);
    const first = new Date(Date.UTC(y, mo - 1, 1));
    const lead = (first.getUTCDay() + 6) % 7; // Monday first
    const n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(`<span></span>`);
    for (let d = 1; d <= n; d++) {
      const iso = `${m}-${String(d).padStart(2, "0")}`;
      cells.push(dates.has(iso) ? `<a href="#/${iso}" class="${iso === latest ? "today" : ""}" aria-label="${esc(fmtDate(iso))}">${d}</a>` : `<span>${d}</span>`);
    }
    return `<div class="month"><h4>${esc(first.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }))}</h4>
      <div class="days">${["M", "T", "W", "T", "F", "S", "S"].map((d) => `<span class="dow">${d}</span>`).join("")}${cells.join("")}</div></div>`;
  });
  body.innerHTML = `<h3 class="sub">Calendar</h3><div class="cal">${months.join("")}</div>
    <h3 class="sub">Every edition</h3>
    <ul class="ed-list">${INDEX.editions.map((e) => `<li><time datetime="${e.date}">${esc(fmtDate(e.date, { weekday: "short", day: "numeric", month: "short" }))}</time><a href="#/${e.date}">${esc(e.intro)}</a></li>`).join("")}</ul>`;
}

function mondayOf(iso) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function viewTrends() {
  setNav("trends");
  const latest = INDEX.editions[0]?.date;
  if (!latest) { main.innerHTML = `<p class="empty">No data yet.</p>`; return; }
  const cutoff = (days) => { const d = new Date(latest + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - days + 1); return d.toISOString().slice(0, 10); };
  const ranges = [[7, "7 days"], [30, "30 days"], [90, "90 days"], [0, "All time"]];
  const from = ui.range ? cutoff(ui.range) : "0000";
  const inRange = INDEX.items.filter((it) => it.date >= from);
  const nEd = INDEX.editions.filter((e) => e.date >= from).length;
  const counts = Object.fromEntries(Object.keys(TAGS).map((t) => [t, 0]));
  inRange.forEach((it) => it.tags.forEach((t) => counts[t]++));
  const order = Object.keys(TAGS).sort((a, b) => counts[b] - counts[a]);
  const max = Math.max(1, ...Object.values(counts));
  const share = (n) => (inRange.length ? Math.round((n / inRange.length) * 100) : 0);

  // Weekly heatmap: last 12 weeks that have editions
  const weeks = [...new Set(INDEX.items.map((it) => mondayOf(it.date)))].sort().slice(-12);
  const wk = {}; INDEX.items.forEach((it) => { const w = mondayOf(it.date); it.tags.forEach((t) => { wk[t + w] = (wk[t + w] || 0) + 1; }); });
  const wkMax = Math.max(1, ...Object.values(wk));

  // Running stories in range, by number of days covered
  const stories = Object.entries(INDEX.stories)
    .map(([id, s]) => ({ id, ...s, inRange: s.dates.filter((d) => d >= from).length }))
    .filter((s) => s.inRange > 0).sort((a, b) => b.inRange - a.inRange || b.dates.at(-1).localeCompare(a.dates.at(-1))).slice(0, 10);

  main.innerHTML = `
    <section class="section-head"><h1>Trends</h1><p>What the AI news has been about. A story can carry up to three topics.</p>
      <div class="range" role="group" aria-label="Time range">${ranges.map(([d, l]) => `<button data-range="${d}" aria-pressed="${ui.range === d}">${l}</button>`).join("")}</div>
    </section>
    <h3 class="sub">Topics</h3>
    <div class="viz">
      <h3>Stories per topic</h3>
      <p class="sub2">${inRange.length} stories across ${nEd} edition${nEd === 1 ? "" : "s"}${ui.range ? `, last ${ui.range} days` : ""}. Click a topic to see its stories.</p>
      <div class="bars">${order.map((t) => `
        <a class="lab" href="#/archive?tag=${t}" style="${tagVar(t)}">#${t}</a>
        <div class="track" data-tip="#${t}: ${counts[t]} stories, ${share(counts[t])}% of the period" style="${tagVar(t)}"><div class="fill" style="width:${(counts[t] / max) * 100}%"></div></div>
        <span class="val">${counts[t]} · ${share(counts[t])}%</span>`).join("")}
      </div>
    </div>
    <h3 class="sub">Week by week</h3>
    <div class="viz heat">
      <h3>Stories per topic, per week</h3>
      <p class="sub2">Stronger colour means more stories that week. Weeks start on Monday.</p>
      <table>
        <thead><tr><th></th>${weeks.map((w) => `<th scope="col">${esc(shortDate(w))}</th>`).join("")}</tr></thead>
        <tbody>${Object.keys(TAGS).map((t) => `<tr style="${tagVar(t)}"><th scope="row"><span>#${t}</span></th>${weeks.map((w) => {
          const n = wk[t + w] || 0;
          const pct = n ? Math.round(18 + (n / wkMax) * 72) : 0;
          return n ? `<td data-tip="#${t}, week of ${esc(shortDate(w))}: ${n} stor${n === 1 ? "y" : "ies"}" style="background:color-mix(in srgb, var(--c) ${pct}%, var(--heat-0));${pct > 55 ? "color:#fff" : ""}">${n}</td>` : `<td class="z" data-tip="#${t}, week of ${esc(shortDate(w))}: none">·</td>`;
        }).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>
    <h3 class="sub">Running stories</h3>
    ${stories.length ? `<ol class="story-rank">${stories.map((s) => `<li><a href="#/story/${esc(s.id)}">${esc(s.title)}</a><span class="d">${s.inRange} day${s.inRange === 1 ? "" : "s"} · last ${esc(shortDate(s.dates.at(-1)))}</span></li>`).join("")}</ol>` : `<p class="empty">No running stories in this period.</p>`}`;
}

function viewStory(id) {
  setNav("");
  const st = INDEX.stories[id];
  if (!st) { main.innerHTML = `<p class="empty">Unknown story. <a href="#/trends">See running stories</a>.</p>`; return; }
  const items = INDEX.items.filter((it) => it.story === id).sort((a, b) => b.date.localeCompare(a.date) || a.rank - b.rank);
  main.innerHTML = `
    <section class="section-head"><h1>${esc(st.title)}</h1>
      <p>Running story: ${st.dates.length} day${st.dates.length === 1 ? "" : "s"} in the stack, ${esc(fmtDate(st.dates[0], { day: "numeric", month: "short" }))} – ${esc(fmtDate(st.dates.at(-1), { day: "numeric", month: "short", year: "numeric" }))}. Newest first.</p></section>
    <ol class="timeline">${items.map((it) => `<li><time datetime="${it.date}">${esc(fmtDate(it.date, { weekday: "short", day: "numeric", month: "short" }))} · #${it.rank}</time>
      <h2><a href="#/${it.date}?s=${it.id}">${esc(it.title)}</a></h2><p>${esc(it.summary)}</p></li>`).join("")}</ol>`;
}

function viewSaved() {
  setNav("saved");
  const items = INDEX.items.filter((it) => saved.has(it.id)).sort((a, b) => saved.get(b.id) - saved.get(a.id));
  main.innerHTML = `<section class="section-head"><h1>Saved</h1><p>Stories you starred, newest save first. Kept in this browser only.</p></section>
    ${items.length ? `<ul class="results">${items.map((it) => resultRow(it)).join("")}</ul>` : `<p class="empty">Nothing saved yet. Press <kbd>s</kbd> on a story, or use its Save button.</p>`}`;
}

// ---------- router ----------
async function route() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [path, qs] = raw.split("?");
  const params = new URLSearchParams(qs || "");
  hideTip();
  try {
    if (!path) await viewEdition();
    else if (/^\d{4}-\d{2}-\d{2}$/.test(path)) await viewEdition(path);
    else if (path === "archive") viewArchive(params);
    else if (path === "trends") viewTrends();
    else if (path === "saved") viewSaved();
    else if (path.startsWith("story/")) viewStory(decodeURIComponent(path.slice(6)));
    else main.innerHTML = `<p class="empty">Page not found. <a href="#/">Back to today</a>.</p>`;
  } catch (err) {
    console.error(err);
    main.innerHTML = `<p class="empty">Couldn't load this page (${esc(err.message)}). Check your connection and reload.</p>`;
  }
  const target = params.get("s");
  if (target && $("#s-" + target)) { kbFocus($("#s-" + target)); }
  else window.scrollTo(0, 0);
}

// ---------- interactions ----------
function toggleRead(id, force) {
  const on = force ?? !read.has(id);
  on ? read.add(id) : read.delete(id);
  persist(); refreshEdition();
}
function toggleSave(id) {
  saved.has(id) ? saved.delete(id) : saved.set(id, Date.now());
  persist(); refreshEdition();
}

main.addEventListener("click", (e) => {
  const t = e.target.closest("button, a");
  if (!t) return;
  const card = t.closest(".story");
  if (t.matches("[data-open]") && card) toggleRead(card.dataset.id, true);
  else if (t.dataset.act === "read") toggleRead(card.dataset.id);
  else if (t.dataset.act === "save") toggleSave(card.dataset.id);
  else if (t.dataset.tag !== undefined && $(".stack")) {
    const tag = t.dataset.tag;
    if (!tag) ui.tags.clear();
    else if (t.classList.contains("tag")) { ui.tags.clear(); ui.tags.add(tag); $(".filters").scrollIntoView({ block: "start", behavior: "smooth" }); }
    else ui.tags.has(tag) ? ui.tags.delete(tag) : ui.tags.add(tag);
    refreshEdition();
  } else if (t.dataset.atag !== undefined) {
    const u = new URLSearchParams(); const q = $("#q")?.value; if (q) u.set("q", q); if (t.dataset.atag) u.set("tag", t.dataset.atag);
    location.hash = "#/archive" + (u.toString() ? "?" + u : "");
  } else if (t.dataset.range !== undefined) { ui.range = Number(t.dataset.range); store.set("range", ui.range); viewTrends(); }
  else if (t.hasAttribute("data-clear")) { ui.tags.clear(); ui.hideRead = false; store.set("hideRead", false); $("#hide-read").checked = false; refreshEdition(); }
});
main.addEventListener("change", (e) => {
  if (e.target.id === "hide-read") { ui.hideRead = e.target.checked; store.set("hideRead", ui.hideRead); refreshEdition(); }
});

// Tooltips for chart marks
const tip = $("#tip");
function hideTip() { tip.hidden = true; }
main.addEventListener("pointermove", (e) => {
  const el = e.target.closest("[data-tip]");
  if (!el) return hideTip();
  tip.textContent = el.dataset.tip; tip.hidden = false;
  const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8), y = e.clientY - tip.offsetHeight - 10;
  tip.style.left = x + "px"; tip.style.top = (y < 4 ? e.clientY + 16 : y) + "px";
});
main.addEventListener("pointerleave", hideTip);

// Theme
function toggleTheme() {
  const cur = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("tots.theme", next); } catch {}
}
$("#theme-btn").addEventListener("click", toggleTheme);
$("#search-btn").addEventListener("click", () => { location.hash = "#/archive?focus=1"; });
$("#keys-btn").addEventListener("click", () => $("#keys").showModal());

// Keyboard
let kbIndex = -1;
function kbFocus(li) {
  $$(".story.kb").forEach((x) => x.classList.remove("kb"));
  if (!li) return;
  li.classList.add("kb");
  kbIndex = $$(".story:not([hidden])").indexOf(li);
  li.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.matches("input, textarea")) { if (e.key === "Escape") e.target.blur(); return; }
  if ($("#keys").open) return;
  const cards = $$(".story:not([hidden])");
  const cur = $(".story.kb:not([hidden])");
  const k = e.key;
  if (k === "j" || k === "k") {
    if (!cards.length) return;
    let i = cur ? cards.indexOf(cur) : -1;
    i = k === "j" ? Math.min(cards.length - 1, i + 1) : Math.max(0, i - 1);
    kbFocus(cards[i]);
  } else if ((k === "o" || k === "Enter") && cur && !e.target.closest("a, button")) {
    $("[data-open]", cur).click();
    e.preventDefault();
  } else if (k === "x" && cur) toggleRead(cur.dataset.id);
  else if (k === "s" && cur) toggleSave(cur.dataset.id);
  else if (k === "h") $('[data-day="prev"]')?.click();
  else if (k === "l") $('[data-day="next"]')?.click();
  else if (k === "/") { e.preventDefault(); location.hash = "#/archive?focus=1"; }
  else if (k === "t") toggleTheme();
  else if (k === "?") $("#keys").showModal();
  else return;
});

// ---------- boot ----------
(async function boot() {
  try {
    [TAGS, INDEX] = await Promise.all([fetchJSON("data/tags.json"), fetchJSON("data/index.json")]);
  } catch (err) {
    main.innerHTML = `<p class="empty">Couldn't load the news (${esc(err.message)}). Check your connection and reload.</p>`;
    return;
  }
  applyTagColours();
  updateSavedBadge();
  addEventListener("hashchange", route);
  await route();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
