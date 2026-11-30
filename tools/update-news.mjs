// Daily news for 228th Anime Tracker. Run by .github/workflows/news.yml.
// Gathers the titles people track, asks AniList about new seasons / airing / finished shows,
// scans Anime News Network's feed, and merges everything into news.json.
import { readFile, writeFile } from "node:fs/promises";

const NEWS = "news.json", KEEP_DAYS = 60, MAX_ITEMS = 300;
const today = new Date().toISOString().slice(0, 10);
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(...a);

/* ---------- 1. titles people track ---------- */
async function trackedTitles() {
  const titles = new Set(JSON.parse(await readFile("tools/news-titles.json", "utf8")));
  try {
    const cfgText = await readFile("config.js", "utf8");
    const url = cfgText.match(/supabaseUrl:\s*"([^"]+)"/)?.[1], key = cfgText.match(/supabaseAnonKey:\s*"([^"]+)"/)?.[1];
    if (url && key) {
      const r = await fetch(`${url}/rest/v1/rpc/tracked_titles`, { method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: "{}" });
      if (r.ok) { const rows = await r.json(); rows.forEach(t => titles.add(typeof t === "string" ? t : t.tracked_titles || t.title)); log(`Supabase: ${rows.length} titles`); }
      else log(`Supabase titles not available (${r.status}); using the starter list only.`);
    }
  } catch (e) { log("Supabase lookup failed:", e.message); }
  return [...titles].filter(t => t && String(t).trim()).map(t => String(t).trim());
}

/* ---------- 2. AniList ---------- */
const FIELDS = `id title{romaji english} status siteUrl format nextAiringEpisode{episode airingAt} startDate{year month day} endDate{year month day}`;
const Q = `${FIELDS} relations{edges{relationType node{type ${FIELDS}}}}`;
const fmtDate = d => d?.year ? [d.year, d.month, d.day].filter(Boolean).map((x, i) => i ? String(x).padStart(2, "0") : x).join("-") : "";
const nice = m => m.title.english || m.title.romaji;

async function anilist(titles) {
  const out = new Map(); // user title -> media
  for (let i = 0; i < titles.length; i += 6) {
    const batch = titles.slice(i, i + 6);
    const vars = Object.fromEntries(batch.map((t, j) => [`s${j}`, t]));
    const query = `query(${batch.map((_, j) => `$s${j}:String`).join(",")}){${batch.map((_, j) => `m${j}:Media(search:$s${j},type:ANIME,sort:SEARCH_MATCH){${Q}}`).join(" ")}}`;
    for (let attempt = 0; attempt < 4; attempt++) {
      const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables: vars }) });
      if (r.status === 429) { const wait = (Number(r.headers.get("retry-after")) || 60) * 1000; log(`AniList rate limit, waiting ${wait / 1000}s`); await sleep(wait); continue; }
      const j = await r.json().catch(() => ({}));
      batch.forEach((t, k) => { const m = j.data?.[`m${k}`]; if (m) out.set(t, m); });
      break;
    }
    await sleep(process.env.FAST?0:2500);
  }
  log(`AniList: matched ${out.size} of ${titles.length}`);
  return out;
}

function anilistItems(media) {
  const items = [], now = Date.now() / 1000, seen = new Set();
  for (const [title, m] of media) {
    // Sequels and new seasons
    for (const e of m.relations?.edges || []) {
      const n = e.node;
      if (e.relationType !== "SEQUEL" || n.type !== "ANIME" || seen.has(n.id)) continue;
      seen.add(n.id);
      if (n.status === "NOT_YET_RELEASED") {
        const d = fmtDate(n.startDate);
        items.push({ id: `al-announced-${n.id}`, title: `New season announced: ${nice(n)}`, body: d ? `Starts ${d}.` : "No start date yet.", link: n.siteUrl, shows: [title] });
      } else if (n.status === "RELEASING") {
        const ep = n.nextAiringEpisode;
        items.push({ id: `al-airing-${n.id}`, title: `${nice(n)} is airing now`, body: ep ? `Episode ${ep.episode} airs ${new Date(ep.airingAt * 1000).toUTCString().slice(0, 16)}.` : "", link: n.siteUrl, shows: [title] });
      }
    }
    // The show itself
    const ep = m.nextAiringEpisode;
    if (m.status === "RELEASING" && ep && ep.airingAt - now < 7 * 86400) {
      items.push({ id: `al-ep-${m.id}-${ep.episode}`, title: `${nice(m)}: episode ${ep.episode} this week`, body: `Airs ${new Date(ep.airingAt * 1000).toUTCString().slice(0, 16)}.`, link: m.siteUrl, shows: [title] });
    }
    if (m.status === "NOT_YET_RELEASED" && !seen.has(m.id)) {
      seen.add(m.id);
      const d = fmtDate(m.startDate);
      items.push({ id: `al-announced-${m.id}`, title: `Coming soon: ${nice(m)}`, body: d ? `Starts ${d}.` : "No start date yet.", link: m.siteUrl, shows: [title] });
    }
    const end = fmtDate(m.endDate);
    if (m.status === "FINISHED" && end && (Date.now() - Date.parse(end)) / 86400000 < 21) {
      items.push({ id: `al-finished-${m.id}`, title: `${nice(m)} finished airing`, body: `Final episode aired ${end}.`, link: m.siteUrl, shows: [title] });
    }
  }
  return items;
}

/* ---------- 3. Anime News Network feed ---------- */
const decode = s => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).trim();

async function annItems(titles, media) {
  let xml = "";
  try { const r = await fetch("https://www.animenewsnetwork.com/all/rss.xml?ann-edition=us", { headers: { "User-Agent": "228th-anime-tracker-news/1.0" } }); xml = r.ok ? await r.text() : ""; } catch (e) { log("ANN fetch failed:", e.message); }
  if (!xml) return [];
  // Names to look for: the tracked title plus AniList's English and romaji names, 5+ characters.
  const names = [];
  for (const t of titles) {
    const m = media.get(t);
    for (const n of new Set([t, m?.title.english, m?.title.romaji].filter(Boolean).map(norm))) if (n.length >= 5) names.push([n, t]);
  }
  const items = [];
  for (const block of xml.split(/<item[\s>]/).slice(1)) {
    const get = tag => decode(block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1]);
    const title = get("title"), link = get("link"), desc = get("description"), pub = Date.parse(get("pubDate"));
    if (!title || !/^https:\/\//.test(link)) continue;
    const hay = ` ${norm(title + " " + desc)} `;
    const shows = [...new Set(names.filter(([n]) => hay.includes(` ${n} `)).map(([, t]) => t))];
    const fresh = !pub || Date.now() - pub < 3 * 86400000;
    if (!shows.length && !fresh) continue;
    // General (untracked) news: anime only, skip manga / novel / game / review posts.
    if (!shows.length && /manga|light novel|novel|review|game|figure|merch|volume|chapter|box office|ranking/i.test(title)) continue;
    items.push({ id: `ann-${link.replace(/[^a-z0-9]+/gi, "-").slice(-80)}`, title, body: desc.slice(0, 280), link, shows, general: !shows.length, date: pub ? new Date(pub).toISOString().slice(0, 10) : undefined });
  }
  log(`ANN: ${items.length} items, ${items.filter(i => i.shows.length).length} about tracked shows`);
  return items;
}

/* ---------- 4. merge ---------- */
const titles = await trackedTitles();
log(`Tracking ${titles.length} titles`);
const media = await anilist(titles);
const fresh = [...anilistItems(media), ...await annItems(titles, media)];

let old = [];
try { old = JSON.parse(await readFile(NEWS, "utf8")); } catch {}
const byId = new Map(old.filter(n => n && n.id).map(n => [n.id, n]));
let added = 0;
for (const n of fresh) {
  const prev = byId.get(n.id);
  if (!prev) added++;
  byId.set(n.id, { date: prev?.date || n.date || today, ...n, date: prev?.date || n.date || today, ...(n.general ? {} : { general: undefined }) });
}
const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
const all = [...byId.values(), ...old.filter(n => n && !n.id)]
  .filter(n => String(n.date) >= cutoff)
  .sort((a, b) => String(b.date).localeCompare(String(a.date)))
  .slice(0, MAX_ITEMS)
  .map(n => JSON.parse(JSON.stringify(n)));
await writeFile(NEWS, JSON.stringify(all, null, 1) + "\n");
log(`news.json: ${all.length} items (${added} new)`);
