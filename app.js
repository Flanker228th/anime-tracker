(() => {
"use strict";


const LISTS = [["watched","Watched"],["watching","Watching"],["want","Want to watch"],["rec","Recommended"]];
const CATS = [["fanservice","Fan service"],["romance","Romance"],["comedy","Comedy"],["action","Action"],["drama","Drama"],["mystery","Mystery"],["horror","Horror"],["sliceoflife","Slice of life"]];
const STATUS = {completed:"Completed",ongoing:"Ongoing",announced:"New season announced",nonews:"No news of more"};
const DUB = {yes:"Dubbed",partial:"Partly dubbed",no:"Sub only",unknown:"Dub unknown"};
const NEWSF = [["all","All"],["watched","Watched"],["watching","Watching"],["want","My list"],["rec","Recommended"],["general","General"]];
const TABS = ["watched","watching","want","rec","netflix","news"];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

let statsOpen = ls.get("at-stats-open", false);
let shows = [], news = [], tab = ls.get("at-tab", "watched"), nfilter = "all";

/* ---------- storage: Supabase when configured, this browser otherwise ---------- */
const cfg = window.ANIME_SHELF_CONFIG || {};
const sb = (cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase)
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

const clean = s => ({
  title: String(s.title || "").trim().slice(0, 200),
  list: LISTS.some(l => l[0] === s.list) ? s.list : "watched",
  dub: DUB[s.dub] ? s.dub : "unknown",
  status: STATUS[s.status] ? s.status : "completed",
  platform: String(s.platform || "").slice(0, 80),
  notes: String(s.notes || "").slice(0, 2000),
  reason: String(s.reason || "").slice(0, 1000),
  scores: Object.fromEntries(CATS.filter(([k]) => typeof s.scores?.[k] === "number").map(([k]) => [k, Math.max(0, Math.min(10, Math.round(s.scores[k])))])),
  seasons: Array.isArray(s.seasons) ? s.seasons.slice(0, 60).map(x => ({ name: String(x?.name || "Season").slice(0, 80), rating: typeof x?.rating === "number" ? Math.max(1, Math.min(10, Math.round(x.rating))) : null })) : []
});

const store = sb ? {
  async load() {
    const { data, error } = await sb.from("shows").select("*").order("title");
    if (error) throw error;
    return data;
  },
  async add(rows) {
    const { data, error } = await sb.from("shows").insert(rows.map(clean)).select();
    if (error) throw error;
    return data;
  },
  async update(id, patch) {
    const { data, error } = await sb.from("shows").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select().single();
    if (error) throw error;
    return data;
  },
  async remove(id) {
    const { error } = await sb.from("shows").delete().eq("id", id);
    if (error) throw error;
  }
} : {
  async load() { return ls.get("at-shows", []); },
  async add(rows) {
    const made = rows.map(r => ({ ...clean(r), id: crypto.randomUUID(), updated_at: new Date().toISOString() }));
    ls.set("at-shows", [...ls.get("at-shows", []), ...made]);
    return made;
  },
  async update(id, patch) {
    const all = ls.get("at-shows", []);
    const i = all.findIndex(s => s.id === id);
    all[i] = { ...all[i], ...patch, updated_at: new Date().toISOString() };
    ls.set("at-shows", all);
    return all[i];
  },
  async remove(id) { ls.set("at-shows", ls.get("at-shows", []).filter(s => s.id !== id)); }
};

const say = m => { $("status").textContent = m; };
const fail = (what, e) => say(`Couldn't ${what}: ${e?.message || "unknown error"}`);

/* ---------- rendering ---------- */
$("sort").innerHTML = [["title","Sort: title"],["mine","Sort: my rating"],["updated","Sort: recently changed"],...CATS.map(([k,n]) => [k, "Sort: most " + n.toLowerCase()])].map(([v,t]) => `<option value="${v}">${t}</option>`).join("");
$("fstatus").innerHTML += Object.entries(STATUS).map(([k,v]) => `<option value="${k}">${v}</option>`).join("");
$("nchips").innerHTML = NEWSF.map(([k,n]) => `<button class="chip" data-f="${k}" aria-pressed="${k === "all"}">${n}</button>`).join("");

const avgRating = s => { const r = (s.seasons || []).map(x => x.rating).filter(x => typeof x === "number"); return r.length ? r.reduce((a,b) => a + b, 0) / r.length : null; };

// Which of my lists does a news item touch? Matches on show titles.
function newsTags(n) {
  const tags = new Set();
  const titles = (n.shows || []).map(norm).filter(Boolean);
  for (const s of shows) {
    const t = norm(s.title);
    if (t && titles.some(x => x === t || x.includes(t) || t.includes(x))) tags.add(s.list);
  }
  if (n.general || !titles.length) tags.add("general");
  return [...tags];
}

function renderHeader() {
  const c = Object.fromEntries(LISTS.map(([k]) => [k, shows.filter(s => s.list === k).length]));
  c.rec += visibleRecs().length;
  const short = { watched:"Watched", watching:"Watching now", want:"On the watchlist", rec:"Picked for you" };
  $("counts").innerHTML = LISTS.map(([k]) => `<div class="stat"><strong>${c[k]}</strong><span class="label">${short[k]}</span></div>`).join("");
  const tot = shows.length || 1, col = { watched:"#e2333b", watching:"#9aa8ff", want:"#e8b04b", rec:"#8e8e93" };
  $("shelfbar").innerHTML = shows.length ? LISTS.map(([k]) => `<i style="width:${c[k] / tot * 100}%;background:${col[k]}"></i>`).join("") : "";
  $("tabs").innerHTML = [...LISTS.map(([k,n]) => [k, n, c[k]]), ["netflix","Netflix",netflixShows().length], ["news","News",news.length]].map(([k,n,x]) => `<button role="tab" data-t="${k}" aria-selected="${k === tab}">${n}<small>${x}</small></button>`).join("");
}

const siteClass = x => /crunchy/i.test(x) ? " cr" : /hidive/i.test(x) ? " hd" : /netflix/i.test(x) ? " nf" : "";
function card(s) {
  const sc = s.scores || {}, r = avgRating(s), seasons = s.seasons || [];
  const rows = CATS.filter(([k]) => typeof sc[k] === "number").map(([k,n]) => `<span>${n}</span><span class="bar"><i style="width:${sc[k] * 10}%"></i></span><b>${sc[k]}</b>`).join("");
  const top = CATS.filter(([k]) => sc[k] > 0).sort((a, b) => sc[b[0]] - sc[a[0]]).slice(0, 3).map(([k, n]) => `${esc(n)} ${sc[k]}`).join(" · ");
  const opts = v => `<option value="">Rate</option>` + [10,9,8,7,6,5,4,3,2,1].map(i => `<option value="${i}"${v === i ? " selected" : ""}>${i} / 10</option>`).join("");
  const srows = seasons.map((x,i) => `<div class="srow"><span>${esc(x.name)}</span><select data-season="${i}" data-id="${esc(s.id)}" aria-label="Rate ${esc(x.name)}">${opts(x.rating)}</select></div>`).join("");
  const move = LISTS.filter(([k]) => k !== s.list && k !== "rec").map(([k,n]) => `<option value="${k}">${n}</option>`).join("");
  const rated = seasons.filter(x => typeof x.rating === "number").length;
  const nf = tab === "netflix", listName = (LISTS.find(l => l[0] === s.list) || [])[1];
  const hint = [rows ? "Stats" : "", seasons.length ? `${seasons.length} season${seasons.length === 1 ? "" : "s"}` : "", s.notes || s.reason ? "Notes" : ""].filter(Boolean).join(" · ") || "Edit";
  return `<article class="card" data-list="${esc(s.list)}">
    <div class="chead"><h3>${esc(s.title)}</h3>${r !== null ? `<span class="rank" title="My average, ${rated} season${rated === 1 ? "" : "s"} rated">${r.toFixed(1)}</span>` : ""}</div>
    <div class="badges">${nf ? `<span class="badge">${esc(listName)}</span>` : ""}<span class="badge dub">${DUB[s.dub] || DUB.unknown}</span><span class="badge st-${esc(s.status)}">${STATUS[s.status] || "Status unknown"}</span>${s.platform ? `<span class="badge${siteClass(s.platform)}">${esc(s.platform)}</span>` : ""}</div>
    <details class="more"${statsOpen ? " open" : ""}><summary>${esc(hint)}</summary>
      ${s.reason ? `<p class="reason">${esc(s.reason)}</p>` : ""}
      ${rows ? `<details class="sub" open><summary>Stats${top ? ` <span class="top">${top}</span>` : ""}</summary><div class="scores">${rows}</div></details>` : ""}
      ${seasons.length ? `<details class="sub seasons"${s.list === "watching" ? " open" : ""}><summary>Seasons (${seasons.length})${r !== null ? ` · ${rated} rated` : ""}</summary>${srows}</details>` : ""}
      ${s.notes ? `<p class="note">${esc(s.notes)}</p>` : ""}
      <div class="cardfoot"><button class="btn ghost" data-edit="${esc(s.id)}">Edit</button><select data-move="${esc(s.id)}" aria-label="Move to list"><option value="">Move to…</option>${move}</select>${nf && !saysNetflix(s) ? `<button class="btn ghost" data-nfhide="${esc(s.id)}">Not on my Netflix</button>` : ""}</div>
    </details>
    ${nf ? `<a class="nflink" href="${esc(netflixUrl(s))}" target="_blank" rel="noopener">Open on Netflix</a>` : ""}
  </article>`;
}

const EMPTY = {
  watched: ["Your shelf is empty", "Add shows one at a time, or use Import list at the bottom to bring in a whole history at once."],
  watching: ["Nothing in progress", "Shows you're partway through land here."],
  want: ["No watchlist yet", "Add what's on your Crunchyroll or HIDIVE watchlist so it's all in one place."],
  rec: ["No picks yet", "Picks show up here automatically, based on what you watch and rate."]
};

function renderShows() {
  const q = norm($("q").value), srt = $("sort").value, fd = $("fdub").value, fs = $("fstatus").value;
  const pool = tab === "netflix" ? netflixShows() : shows.filter(s => s.list === tab);
  const list = pool.filter(s => (!q || norm(s.title).includes(q)) && (!fd || s.dub === fd) && (!fs || s.status === fs));
  const key = s => srt === "title" ? norm(s.title) : srt === "mine" ? -(avgRating(s) ?? -1) : srt === "updated" ? -Date.parse(s.updated_at || 0) : -((s.scores || {})[srt] ?? -1);
  list.sort((a,b) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0; });
  if (tab === "rec") { renderRecs(list); return; }
  if (tab === "netflix") { renderNetflix(list, pool.length); return; }
  if (!list.length) {
    const msg = shows.some(s => s.list === tab) ? ["Nothing matches", "Try clearing the search or filters."] : EMPTY[tab];
    $("grid").innerHTML = `<div class="empty"><h2>${msg[0]}</h2><p>${msg[1]}</p></div>`;
    return;
  }
  $("grid").innerHTML = list.map(card).join("");
}

/* News dates: a pick list of the days that have news, and when the next update lands in the viewer's own time. */
const NEWS_UTC_HOUR = 13; // the daily job runs at 13:00 UTC (8 AM US Eastern)
function dayLabel(d) {
  const today = new Date(), iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const y = new Date(today); y.setDate(y.getDate() - 1);
  if (d === iso(today)) return "Today";
  if (d === iso(y)) return "Yesterday";
  const dt = new Date(d + "T12:00:00");
  return isNaN(dt) ? d : dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
function newsDates() {
  const sel = $("ndate"), cur = sel.value;
  const days = [...new Set(news.map(n => n.date).filter(Boolean))].sort().reverse();
  const html = `<option value="">Any date</option>` + days.map(d => `<option value="${esc(d)}">${esc(dayLabel(d))} (${news.filter(n => n.date === d).length})</option>`).join("");
  if (sel.dataset.sig !== days.join()) { sel.innerHTML = html; sel.dataset.sig = days.join(); sel.value = days.includes(cur) ? cur : ""; }
  const t = new Date(); t.setUTCHours(NEWS_UTC_HOUR, 0, 0, 0);
  $("nupdated").textContent = `Updated every day at ${t.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} your time.` + (days[0] ? ` Latest news: ${dayLabel(days[0]).toLowerCase() === "today" ? "today" : dayLabel(days[0])}.` : "");
}

function renderNews() {
  const q = norm($("nq").value), day = $("ndate").value;
  newsDates();
  const list = news.map(n => ({ ...n, tags: newsTags(n) }))
    .filter(n => (nfilter === "all" || n.tags.includes(nfilter)) && (!day || n.date === day) && (!q || norm(`${n.title} ${n.body} ${(n.shows || []).join(" ")}`).includes(q)))
    .sort((a,b) => String(b.date).localeCompare(String(a.date)));
  if (!list.length) {
    $("news").innerHTML = `<div class="empty"><h2>${news.length ? "Nothing matches" : "No news yet"}</h2><p>${news.length ? "Try another filter." : "New seasons, announcements and dub news get posted here every week."}</p></div>`;
    return;
  }
  const label = t => (NEWSF.find(f => f[0] === t) || [, t])[1];
  $("news").innerHTML = list.map(n => `<div class="item"><time>${esc(n.date)}</time><div>
    <h3>${esc(n.title)}</h3>${n.body ? `<p>${esc(n.body)}</p>` : ""}
    ${/^https:\/\//.test(n.link || "") ? `<p><a href="${esc(n.link)}" target="_blank" rel="noopener">Source</a></p>` : ""}
    <div class="badges">${n.tags.map(t => `<span class="badge">${esc(label(t))}</span>`).join("")}${(n.shows || []).map(t => `<span class="badge dub">${esc(t)}</span>`).join("")}</div>
  </div></div>`).join("");
}

/* ---------- automatic recommendations (AniList, worked out in the browser from your own lists) ---------- */
const REC_KEY = "at-recs-v2", REC_HIDE = "at-recs-hidden";
let recs = ls.get(REC_KEY, null), recBusy = false, recErr = "";
const hiddenRecs = () => new Set(ls.get(REC_HIDE, []));
const recTitle = m => m.title.english || m.title.romaji;
const ownTitles = () => new Set(shows.map(s => norm(s.title)));
function visibleRecs() {
  if (!recs?.items) return [];
  const own = ownTitles(), hid = hiddenRecs();
  return recs.items.filter(m => !hid.has(m.id) && !own.has(norm(m.title.english)) && !own.has(norm(m.title.romaji)));
}
// Shows the picks are based on: best rated first, then watched, then watching.
function recSources() {
  const w = s => (avgRating(s) ?? (s.list === "watched" ? 7 : 6));
  return shows.filter(s => s.list === "watched" || s.list === "watching").sort((a, b) => w(b) - w(a)).slice(0, 18);
}
async function loadRecs(force) {
  const src = recSources();
  if (!src.length || recBusy) return;
  const sig = src.map(s => norm(s.title) + ":" + (avgRating(s) ?? "")).join("|");
  if (!force && recs && recs.sig === sig && Date.now() - recs.at < 3 * 86400000) return;
  recBusy = true; recErr = ""; if (tab === "rec") renderShows();
  const F = "id title{english romaji} siteUrl format status episodes averageScore genres coverImage{medium} externalLinks{site}";
  const tally = new Map(), seen = new Set();
  try {
    for (let i = 0; i < src.length; i += 6) {
      const part = src.slice(i, i + 6);
      const query = `query(${part.map((_, j) => `$s${j}:String`).join(",")}){${part.map((_, j) => `m${j}:Media(search:$s${j},type:ANIME){id recommendations(sort:RATING_DESC,perPage:10){nodes{rating mediaRecommendation{${F}}}}}`).join(" ")}}`;
      const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables: Object.fromEntries(part.map((s, j) => [`s${j}`, s.title])) }) });
      if (!r.ok) throw new Error(r.status === 429 ? "AniList is busy, try again in a minute" : "AniList error " + r.status);
      const j = await r.json();
      part.forEach((s, k) => {
        const m = j.data?.[`m${k}`]; if (!m) return;
        seen.add(m.id);
        const weight = (avgRating(s) ?? (s.list === "watched" ? 7 : 6)) / 10;
        for (const n of m.recommendations?.nodes || []) {
          const x = n.mediaRecommendation; if (!x || n.rating <= 0) continue;
          const t = tally.get(x.id) || { ...x, score: 0, because: [] };
          t.score += weight * (1 + Math.log1p(n.rating));
          if (!t.because.includes(s.title)) t.because.push(s.title);
          tally.set(x.id, t);
        }
      });
    }
    // Roll later seasons up to the show's first season, so "Season 5" becomes the show itself.
    const al = async (query, variables) => {
      const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables }) });
      if (!r.ok) throw new Error(r.status === 429 ? "AniList is busy, try again in a minute" : "AniList error " + r.status);
      return (await r.json()).data?.Page?.media || [];
    };
    const parent = new Map(); // id -> prequel id
    let todo = [...new Set([...tally.keys(), ...seen])];
    for (let round = 0; round < 8 && todo.length; round++) {
      const next = [];
      for (let i = 0; i < todo.length; i += 50) {
        const media = await al("query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){id relations{edges{relationType node{id type}}}}}}", { ids: todo.slice(i, i + 50) });
        for (const m of media) {
          const pre = (m.relations?.edges || []).find(e => (e.relationType === "PREQUEL" || e.relationType === "PARENT") && e.node.type === "ANIME");
          if (pre && !parent.has(m.id) && pre.node.id !== m.id) { parent.set(m.id, pre.node.id); if (!parent.has(pre.node.id)) next.push(pre.node.id); }
        }
      }
      todo = [...new Set(next)];
    }
    const rootOf = id => { const path = new Set([id]); while (parent.has(id) && !path.has(parent.get(id))) { id = parent.get(id); path.add(id); } return id; };
    const seenRoots = new Set([...seen].map(rootOf));
    const merged = new Map();
    for (const x of tally.values()) {
      const root = rootOf(x.id);
      if (seen.has(x.id) || seenRoots.has(root) || x.format === "MUSIC") continue;
      const t = merged.get(root) || { rootId: root, score: 0, because: [], best: x };
      t.score += x.score; x.because.forEach(b => t.because.includes(b) || t.because.push(b));
      merged.set(root, t);
    }
    const top = [...merged.values()].sort((a, b) => b.score - a.score).slice(0, 40);
    const need = top.filter(t => t.rootId !== t.best.id).map(t => t.rootId), info = new Map();
    for (let i = 0; i < need.length; i += 50) for (const m of await al(`query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){${F}}}}`, { ids: need.slice(i, i + 50) })) info.set(m.id, m);
    const items = top.map(t => ({ ...(info.get(t.rootId) || t.best), score: t.score, because: t.because }))
      .sort((a, b) => b.score - a.score || (b.averageScore || 0) - (a.averageScore || 0));
    recs = { sig, at: Date.now(), items }; ls.set(REC_KEY, recs);
  } catch (e) { recErr = e.message || String(e); }
  recBusy = false;
  if (!$("appView").hidden) render();
}
const FORMAT = { TV: "TV", TV_SHORT: "TV short", MOVIE: "Movie", OVA: "OVA", ONA: "ONA", SPECIAL: "Special" };
const ALSTATUS = { FINISHED: ["completed", "Finished"], RELEASING: ["ongoing", "Airing"], NOT_YET_RELEASED: ["announced", "Coming soon"], HIATUS: ["nonews", "On hiatus"], CANCELLED: ["nonews", "Cancelled"] };
function recCard(m) {
  const sites = [...new Set((m.externalLinks || []).map(l => l.site).filter(x => /crunchyroll|hidive|netflix|hulu|prime|disney/i.test(x)))];
  const st = ALSTATUS[m.status] || ["", ""];
  return `<article class="card" data-list="rec">
    <div class="chead"><h3>${esc(recTitle(m))}</h3>${m.averageScore ? `<span class="rank" title="AniList average score">${(m.averageScore / 10).toFixed(1)}</span>` : ""}</div>
    <div class="badges">${st[1] ? `<span class="badge st-${st[0]}">${st[1]}</span>` : ""}${FORMAT[m.format] ? `<span class="badge">${FORMAT[m.format]}${m.episodes ? ` · ${m.episodes} ep` : ""}</span>` : ""}${sites.map(x => `<span class="badge${siteClass(x)}">${esc(x)}</span>`).join("")}</div>
    <p class="because">Because you watched ${m.because.slice(0, 3).map(t => `<b>${esc(t)}</b>`).join(", ")}${m.because.length > 3 ? ` and ${m.because.length - 3} more` : ""}</p>
    <details class="more"><summary>${esc((m.genres || []).slice(0, 4).join(" · ") || "More")}</summary>
      <div class="cardfoot"><button class="btn" data-recadd="${m.id}">Add to Want to watch</button><button class="btn ghost" data-rechide="${m.id}">Not for me</button>${/^https:\/\//.test(m.siteUrl || "") ? `<a class="linkbtn" href="${esc(m.siteUrl)}" target="_blank" rel="noopener">AniList</a>` : ""}</div>
    </details>
  </article>`;
}
function renderRecs(manual) {
  const q = norm($("q").value);
  const auto = visibleRecs().filter(m => !q || norm(recTitle(m)).includes(q));
  const src = recSources();
  let head = "";
  if (!src.length) head = `<div class="empty"><h2>Nothing to go on yet</h2><p>Add shows to Watched or Watching and rate a few seasons. Picks show up here based on what you like.</p></div>`;
  else if (recBusy && !auto.length) head = `<div class="empty"><h2>Finding picks…</h2><p>Checking what fans of your top shows watched next.</p></div>`;
  else if (recErr && !auto.length) head = `<div class="empty"><h2>Couldn't load picks</h2><p>${esc(recErr)}. <button class="linkbtn" data-recrefresh>Try again</button></p></div>`;
  const note = src.length ? `<p class="recnote"><b>Recommended for you.</b> Your own shows are in the Watched, Watching and Want to watch tabs. Picked from AniList fans of your ${Math.min(src.length, 18)} best-rated shows. Rate more seasons to sharpen them. <button class="linkbtn" data-recrefresh>${recBusy ? "Refreshing…" : "Refresh"}</button></p>` : "";
  $("grid").innerHTML = note + head + manual.map(card).join("") + auto.map(recCard).join("");
}
$("grid").addEventListener("click", async e => {
  const add = e.target.closest("[data-recadd]"), hide = e.target.closest("[data-rechide]"), ref = e.target.closest("[data-recrefresh]");
  if (ref) { loadRecs(true); return; }
  if (hide) { const h = ls.get(REC_HIDE, []); h.push(+hide.dataset.rechide); ls.set(REC_HIDE, h.slice(-500)); render(); return; }
  if (add) {
    const m = (recs?.items || []).find(x => x.id === +add.dataset.recadd); if (!m) return;
    add.disabled = true;
    const site = (m.externalLinks || []).map(l => l.site).find(x => /crunchyroll|hidive/i.test(x)) || "";
    try {
      const [row] = await store.add([{ title: recTitle(m), list: "want", status: (ALSTATUS[m.status] || ["completed"])[0], platform: site, reason: "Picked for you because you watched " + m.because.slice(0, 3).join(", ") }]);
      shows.push(row); render(); say(`Added ${recTitle(m)} to Want to watch.`);
    } catch (err) { add.disabled = false; say("Couldn't add it: " + err.message); }
  }
});

/* ---------- Netflix tab: shows from every list that AniList links to on Netflix, or that say Netflix under Where ---------- */
const NF_KEY = "at-netflix-v1", NF_HIDE = "at-netflix-hidden", NF_DAYS = 14;
let nfCache = ls.get(NF_KEY, {}), nfBusy = false, nfErr = "", nfRun = 0; // nfCache: normalized title -> { url, at }; url is "" when it isn't there
const saysNetflix = s => /netflix/i.test(s.platform || "");
const netflixUrl = s => nfCache[norm(s.title)]?.url || "https://www.netflix.com/search?q=" + encodeURIComponent(s.title);
function netflixShows() {
  const hid = new Set(ls.get(NF_HIDE, []));
  return shows.filter(s => saysNetflix(s) || (nfCache[norm(s.title)]?.url && !hid.has(norm(s.title))));
}
const isNetflixUrl = u => { try { const x = new URL(u); return x.protocol === "https:" && /(^|\.)netflix\.com$/.test(x.hostname); } catch { return false; } };
const netflixDue = () => [...new Map(shows.filter(s => norm(s.title)).map(s => [norm(s.title), s.title])).entries()]
  .filter(([k]) => !nfCache[k] || Date.now() - nfCache[k].at > NF_DAYS * 86400000);
async function loadNetflix() {
  if (nfBusy) return;
  const due = netflixDue();
  if (!due.length) return;
  const run = nfRun;
  nfBusy = true; nfErr = "";
  try {
    for (let i = 0; i < due.length && run === nfRun; i += 10) {
      if (tab === "netflix") renderShows();
      const part = due.slice(i, i + 10);
      const query = `query(${part.map((_, j) => `$s${j}:String`).join(",")}){${part.map((_, j) => `m${j}:Media(search:$s${j},type:ANIME,sort:SEARCH_MATCH){externalLinks{site url}}`).join(" ")}}`;
      const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables: Object.fromEntries(part.map(([, t], j) => [`s${j}`, t])) }) });
      if (r.status === 429) throw new Error("AniList is busy, try again in a minute");
      // A title AniList doesn't know turns the whole answer into a 404, but the other titles still come back in data.
      const data = (await r.json().catch(() => null))?.data;
      if (!data) throw new Error("AniList error " + r.status);
      part.forEach(([k], j) => { nfCache[k] = { url: (data[`m${j}`]?.externalLinks || []).map(l => l.url).find(isNetflixUrl) || "", at: Date.now() }; });
      ls.set(NF_KEY, nfCache);
      renderHeader();
      if (i + 10 < due.length) await new Promise(ok => setTimeout(ok, 2100)); // AniList allows about 30 requests a minute
    }
  } catch (e) { nfErr = e.message || String(e); }
  nfBusy = false;
  if (!$("appView").hidden) { renderHeader(); if (tab === "netflix") { renderShows(); if (run !== nfRun) loadNetflix(); } }
}
function renderNetflix(list, total) {
  const left = netflixDue().length;
  const progress = nfBusy ? `Checking your shows, ${left} to go…` : nfErr ? `Couldn't finish checking: ${esc(nfErr)}. <button class="linkbtn" data-nfretry>Try again</button>` : "";
  const note = shows.length ? `<p class="recnote"><b>On Netflix, from all your lists.</b> Netflix's catalog changes by country, so a show here may be missing in yours. If one is missing from this tab, edit it and put Netflix under Where. ${progress}</p>` : "";
  const msg = total ? ["Nothing matches", "Try clearing the search or filters."]
    : !shows.length ? ["Nothing here yet", "Add shows to your lists and the ones on Netflix show up here."]
    : nfBusy ? ["Checking Netflix…", "Shows appear here as they're found."]
    : nfErr ? ["Couldn't check Netflix", "Use Try again above in a minute."]
    : ["None of your shows are on Netflix", "Edit a show and put Netflix under Where to add it here."];
  // Results arrive while the person may be reading, so cards they opened stay open.
  const opened = new Set([...$("grid").querySelectorAll("details.more[open] [data-edit]")].map(b => b.dataset.edit));
  $("grid").innerHTML = note + (list.length ? list.map(s => card(s)).join("") : `<div class="empty"><h2>${msg[0]}</h2><p>${msg[1]}</p></div>`);
  $("grid").querySelectorAll("[data-edit]").forEach(b => { if (opened.has(b.dataset.edit)) b.closest("details.more").open = true; });
}
$("grid").addEventListener("click", e => {
  if (e.target.closest("[data-nfretry]")) { loadNetflix(); return; }
  const hide = e.target.closest("[data-nfhide]"); if (!hide) return;
  const s = shows.find(x => x.id === hide.dataset.nfhide); if (!s) return;
  ls.set(NF_HIDE, [...new Set([...ls.get(NF_HIDE, []), norm(s.title)])]);
  render(); say(`Hid ${s.title} from the Netflix tab. It's still on your list.`);
});

/* per-tab heading; art: [file, width, height] once Flanker picks a pinup for that tab */
const TAB_HEADS = {
  watched:  { n: "02", kick: "Finished", title: "Watched", sub: "Every show you've finished, with your ratings and dub notes", art: ["yor-2.webp", 720, 740] },
  watching: { n: "03", kick: "In progress", title: "Watching", sub: "What you're in the middle of right now", art: ["frieren-2.webp", 720, 740] },
  want:     { n: "04", kick: "Up next", title: "Want to watch", sub: "Your backlog, ready when you are", art: ["power.webp", 720, 740] },
  rec:      { n: "05", kick: "Picked for you", title: "Recommended", sub: "Shows the site thinks you'll like, based on what you watch", art: ["reze.webp", 720, 740] },
  netflix:  { n: "06", kick: "Streaming", title: "On Netflix", sub: "Shows from your lists you can stream on Netflix" },
};
function renderTabHead() {
  const h = TAB_HEADS[tab]; if (!h) return;
  $("thNum").textContent = h.n; $("thKick").textContent = h.kick; $("thTitle").textContent = h.title; $("thSub").textContent = h.sub;
  const img = $("tabArt");
  if (h.art) { img.src = "images/roster/" + h.art[0]; img.width = h.art[1]; img.height = h.art[2]; img.hidden = false; img.classList.add("round"); }
  else { img.hidden = true; img.removeAttribute("src"); }
  $("tabhead").classList.toggle("hasart", !!h.art);
}

function render() {
  renderHeader();
  renderTabHead();
  $("showView").hidden = tab === "news";
  $("newsView").hidden = tab !== "news";
  tab === "news" ? renderNews() : renderShows();
  if (tab === "netflix" && !nfErr) loadNetflix();
}

/* ---------- events ---------- */
const setTab = t => { if (!TABS.includes(t)) return; tab = t; ls.set("at-tab", tab); if (!$("appView").hidden) render(); };
$("tabs").onclick = e => { const b = e.target.closest("[data-t]"); if (b) setTab(b.dataset.t); };
document.addEventListener("click", e => { const a = e.target.closest("[data-go]"); if (a) setTab(a.dataset.go); });
["q","sort","fdub","fstatus"].forEach(id => $(id).addEventListener("input", renderShows));
$("nq").addEventListener("input", renderNews);
$("ndate").addEventListener("input", renderNews);
$("nchips").onclick = e => { const b = e.target.closest("[data-f]"); if (!b) return; nfilter = b.dataset.f; $("nchips").querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", c === b)); renderNews(); };

async function patch(id, p) {
  try { const row = await store.update(id, p); shows = shows.map(s => s.id === id ? row : s); render(); }
  catch (e) { fail("save that change", e); }
}
$("grid").addEventListener("change", e => {
  const t = e.target;
  if (t.dataset.season !== undefined) {
    const s = shows.find(x => x.id === t.dataset.id); if (!s) return;
    const seasons = s.seasons.map(x => ({ ...x }));
    seasons[+t.dataset.season].rating = t.value ? +t.value : null;
    patch(s.id, { seasons });
  }
  if (t.dataset.move && t.value) patch(t.dataset.move, { list: t.value });
});
$("grid").addEventListener("click", e => { const b = e.target.closest("[data-edit]"); if (b) openForm(shows.find(x => x.id === b.dataset.edit)); });
$("addBtn").onclick = () => openForm(null);
const statsLabel = () => { $("statsBtn").textContent = statsOpen ? "Collapse all" : "Expand all"; $("statsBtn").setAttribute("aria-pressed", statsOpen); };
statsLabel();
$("statsBtn").onclick = () => { statsOpen = !statsOpen; ls.set("at-stats-open", statsOpen); statsLabel(); document.querySelectorAll("#grid details.more").forEach(d => d.open = statsOpen); };

/* ---------- add / edit form ---------- */
const seasonRow = x => `<div><input class="sname" value="${esc(x.name)}" aria-label="Season name"><select class="srate" aria-label="Rating"><option value="">Rate</option>${[10,9,8,7,6,5,4,3,2,1].map(i => `<option${x.rating === i ? " selected" : ""}>${i}</option>`).join("")}</select><button type="button" class="btn ghost sdel" aria-label="Remove season">✕</button></div>`;

function openSheet(html) { $("sheet").innerHTML = html; $("sheet").hidden = false; }
function closeSheet() { $("sheet").hidden = true; $("sheet").innerHTML = ""; }
$("sheet").addEventListener("click", e => { if (e.target === $("sheet")) closeSheet(); });
addEventListener("keydown", e => { if (e.key === "Escape" && !$("sheet").hidden) closeSheet(); });

function openForm(s) {
  const d = s || { title:"", list: tab === "news" ? "watched" : tab === "netflix" ? "want" : tab, dub:"unknown", status:"completed", scores:{}, seasons:[{ name:"Season 1", rating:null }], platform: tab === "netflix" ? "Netflix" : "", notes:"", reason:"" };
  const opt = (obj, v) => Object.entries(obj).map(([k,n]) => `<option value="${k}"${v === k ? " selected" : ""}>${n}</option>`).join("");
  openSheet(`<form class="form" id="f"><h2>${s ? "Edit show" : "Add a show"}</h2>
    <label>Title<input id="ft" required value="${esc(d.title)}"></label>
    <div class="two">
      <label>List<select id="fl">${opt(Object.fromEntries(LISTS), d.list)}</select></label>
      <label>Dub<select id="fd">${opt(DUB, d.dub)}</select></label>
      <label>Status<select id="fs">${opt(STATUS, d.status)}</select></label>
      <label>Where<input id="fp" value="${esc(d.platform)}" placeholder="Crunchyroll, HIDIVE, Netflix…"></label>
    </div>
    <div><b style="font-size:14px">Category scores (0 to 10)</b><div class="sliders">${CATS.map(([k,n]) => { const v = typeof d.scores?.[k] === "number" ? d.scores[k] : 0; return `<label class="sl"><span>${n}</span><input type="range" min="0" max="10" step="1" value="${v}" data-cat="${k}"><output>${v}</output></label>`; }).join("")}</div></div>
    <div><b style="font-size:14px">Seasons</b><div class="seasonedit" id="se">${(d.seasons || []).map(seasonRow).join("")}</div><button type="button" class="btn ghost" id="sadd" style="margin-top:6px">Add season</button></div>
    <label>Why it's recommended (optional)<input id="fr" value="${esc(d.reason)}"></label>
    <label>Notes<textarea id="fn" rows="2">${esc(d.notes)}</textarea></label>
    <div class="cardfoot"><button class="btn red" type="submit">Save</button><button class="btn ghost" type="button" id="fc">Cancel</button>${s ? `<button class="btn ghost" type="button" id="fx" style="margin-left:auto">Delete</button>` : ""}</div>
    <p class="note" id="fmsg" role="status"></p></form>`);
  $("ft").focus();
  $("f").addEventListener("input", e => { if (e.target.dataset.cat) e.target.nextElementSibling.textContent = e.target.value; });
  $("sadd").onclick = () => $("se").insertAdjacentHTML("beforeend", seasonRow({ name: "Season " + ($("se").children.length + 1), rating: null }));
  $("se").onclick = e => { if (e.target.closest(".sdel")) e.target.closest("div").remove(); };
  $("fc").onclick = closeSheet;
  if (s) $("fx").onclick = async e => {
    if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = "Tap again to delete"; return; }
    try { await store.remove(s.id); shows = shows.filter(x => x.id !== s.id); closeSheet(); render(); } catch (err) { $("fmsg").textContent = "Couldn't delete: " + err.message; }
  };
  $("f").onsubmit = async e => {
    e.preventDefault();
    const scores = {}; $("f").querySelectorAll("[data-cat]").forEach(i => scores[i.dataset.cat] = +i.value);
    const seasons = [...$("se").children].map(r => ({ name: r.querySelector(".sname").value.trim() || "Season", rating: r.querySelector(".srate").value ? +r.querySelector(".srate").value : null }));
    const body = clean({ title: $("ft").value, list: $("fl").value, dub: $("fd").value, status: $("fs").value, platform: $("fp").value.trim(), notes: $("fn").value.trim(), reason: $("fr").value.trim(), scores, seasons });
    if (!body.title) return;
    try {
      if (s) { const row = await store.update(s.id, body); shows = shows.map(x => x.id === s.id ? row : x); }
      else { const [row] = await store.add([body]); shows.push(row); }
      closeSheet(); render();
    } catch (err) { $("fmsg").textContent = "Couldn't save: " + err.message; }
  };
}

/* ---------- import / export ---------- */
const XLSX_SRC = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
let xlsxReady;
const loadXlsx = () => xlsxReady ||= new Promise((ok, bad) => {
  if (window.XLSX) return ok(window.XLSX);
  const t = Object.assign(document.createElement("script"), { src: XLSX_SRC, onload: () => ok(window.XLSX), onerror: () => { xlsxReady = null; bad(new Error("Couldn't load the spreadsheet reader. Check your connection and try again.")); } });
  document.head.append(t);
});

/* Map a cell to one of our lists, or "" when it isn't a watch status. */
const listOf = v => {
  const t = norm(v);
  if (!t) return "";
  if (/^(rec|recs|recommend|recommended|recommendation|recommendations|suggested)/.test(t)) return "rec";
  if (/(plan|want|wish|watch ?list|my list|queue|backlog|to watch|ptw|not started)/.test(t)) return "want";
  if (/(currently|watching|in progress|on hold|paused|ongoing for me|started|airing for me)/.test(t)) return "watching";
  if (/(watched|completed|complete|finished|done|seen|dropped)/.test(t)) return "watched";
  return "";
};
const statusOf = v => {
  const t = norm(v);
  if (/(announc|confirmed|upcoming|coming|renewed|new season)/.test(t)) return "announced";
  if (/(ongoing|airing|releasing|current)/.test(t)) return "ongoing";
  if (/(no news|cancel|hiatus|unknown|none)/.test(t)) return "nonews";
  if (/(complete|finished|ended|done)/.test(t)) return "completed";
  return "";
};
const dubOf = v => {
  const t = norm(v);
  if (!t) return "";
  if (/(partial|partly|some|part)/.test(t)) return "partial";
  if (/^(y|yes|dub|dubbed|english|eng|en|true|x|1)$/.test(t) || /dubbed|english dub/.test(t)) return "yes";
  if (/^(n|no|sub|subbed|sub only|false|0|none|japanese)$/.test(t) || /sub only|no dub/.test(t)) return "no";
  return "";
};
const num = v => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };

/* Work out which column is which from the header row. */
function columns(headers, rows) {
  const col = { scores: {}, seasons: [] };
  headers.forEach((h, i) => {
    const t = norm(h);
    if (!t) return;
    const cat = CATS.find(([k, n]) => t === norm(n) || t === k || t.replace(/ /g, "") === k);
    if (cat) { col.scores[cat[0]] = i; return; }
    if (col.title == null && /^(title|name|anime|show|series|anime title|show title|anime name|show name)$/.test(t)) col.title = i;
    else if (/^(season|s) ?\d+/.test(t) || /^(movie|ova|film)/.test(t)) col.seasons.push(i);
    else if (/dub|audio|language/.test(t)) col.dub ??= i;
    else if (/release|airing|anime status|show status|series status|news/.test(t)) col.status ??= i;
    else if (/^(list|section|category|my status|watch status|watched status|progress status|state|watched)$/.test(t)) col.list ??= i;
    else if (t === "status") col.ambig ??= i;
    else if (/platform|service|where|streaming|site|app/.test(t)) col.platform ??= i;
    else if (/reason|why/.test(t)) col.reason ??= i;
    else if (/note|comment|progress|episode/.test(t)) col.notes ??= i;
    else if (/^(rating|score|my rating|my score|overall|overall rating|stars)$/.test(t)) col.rating ??= i;
  });
  if (col.title == null) col.title = headers.findIndex(h => String(h).trim()) ;
  /* A plain "Status" column: a watch status if it holds things like Watching / Plan to watch, else release status. */
  if (col.ambig != null) {
    const vals = rows.map(r => r[col.ambig]).filter(Boolean);
    const watchy = vals.some(v => /(watching|plan|want|dropped|hold|watched|to watch)/.test(norm(v)));
    if (watchy && col.list == null) col.list = col.ambig; else col.status ??= col.ambig;
  }
  return col;
}

/* Turn one sheet (array of arrays, first row = headers) into show rows. */
function sheetShows(aoa, sheetName, fallbackList) {
  const grid = aoa.filter(r => Array.isArray(r) && r.some(c => String(c ?? "").trim()));
  if (!grid.length) return [];
  const first = grid[0].map(c => String(c ?? ""));
  const looksLikeHeader = first.some(c => /^(title|name|anime|show|series)/i.test(c.trim()));
  const headers = looksLikeHeader ? first : ["Title"];
  const body = looksLikeHeader ? grid.slice(1) : grid;
  const col = columns(headers, body);
  const tabList = listOf(sheetName) || fallbackList;
  return body.map(r => {
    const title = String(r[col.title] ?? "").trim();
    if (!title) return null;
    const scores = {};
    for (const [k, i] of Object.entries(col.scores)) { const n = num(r[i]); if (n != null) scores[k] = n; }
    const seasons = col.seasons.map(i => ({ name: String(headers[i]).trim(), rating: num(r[i]) })).filter(x => x.rating != null);
    if (!seasons.length && col.rating != null && num(r[col.rating]) != null) seasons.push({ name: "Overall", rating: num(r[col.rating]) });
    return {
      title,
      list: (col.list != null && listOf(r[col.list])) || tabList,
      dub: (col.dub != null && dubOf(r[col.dub])) || "unknown",
      status: (col.status != null && statusOf(r[col.status])) || "completed",
      platform: col.platform != null ? String(r[col.platform] ?? "").trim() : "",
      notes: col.notes != null ? String(r[col.notes] ?? "").trim() : "",
      reason: col.reason != null ? String(r[col.reason] ?? "").trim() : "",
      scores, seasons
    };
  }).filter(Boolean);
}

async function readSpreadsheet(data, fallbackList) {
  const X = await loadXlsx();
  const wb = X.read(data, { type: typeof data === "string" ? "string" : "array" });
  return wb.SheetNames.flatMap(n => sheetShows(X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: "" }), wb.SheetNames.length > 1 ? n : "", fallbackList));
}

/* A Google Sheets link shared as "Anyone with the link" can be read straight from Google. */
async function readGoogleSheet(url, fallbackList) {
  const id = url.match(/\/spreadsheets\/d\/([\w-]+)/)?.[1];
  if (!id) throw new Error("That isn't a Google Sheets link.");
  const gid = url.match(/[#&?]gid=(\d+)/)?.[1];
  const res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv${gid ? "&gid=" + gid : ""}`).catch(() => null);
  const text = res && res.ok ? await res.text() : "";
  if (!text || /^\s*</.test(text)) throw new Error("Couldn't open that sheet. In Google Sheets tap Share, set it to \"Anyone with the link\", and try again. Or use File, Download, Microsoft Excel and upload the file.");
  return readSpreadsheet(text, fallbackList);
}

const TEMPLATE = [["Title", "List", "Dub", "Release status", "Platform", "Season 1", "Season 2", ...CATS.map(c => c[1]), "Notes"],
  ["Frieren: Beyond Journey's End", "Watched", "Yes", "Announced", "Crunchyroll", "10", "", "0", "2", "3", "5", "9", "2", "0", "8", "Favourite"],
  ["Spy x Family", "Watching", "Yes", "Ongoing", "Crunchyroll", "9", "8", "0", "3", "9", "6", "4", "3", "0", "7", ""],
  ["Dandadan", "Want to watch", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]];
const csvCell = v => /[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
const download = (name, text, type) => {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
};

$("importBtn").onclick = () => {
  openSheet(`<form class="form" id="imp"><h2>Import list</h2>
    <p class="note">Upload a spreadsheet (Excel, Google Sheets, CSV), paste a Google Sheets link, or paste plain titles one per line. Titles you already have are skipped.</p>
    <p class="note">Spreadsheets need a <b>Title</b> column. Optional columns: List (Watched, Watching, Want to watch, Recommended), Dub, Release status, Platform, Season 1, Season 2…, ${CATS.map(c => c[1]).join(", ")}, Notes. Separate tabs named Watched, Watching and so on work too. <button class="linkbtn" type="button" id="itpl">Download a template</button></p>
    <label>Anything without a list goes in<select id="il">${LISTS.map(([k,n]) => `<option value="${k}">${n}</option>`).join("")}</select></label>
    <label>File<input type="file" id="ifile" accept=".xlsx,.xls,.xlsm,.ods,.csv,.tsv,.json,.txt,application/json,text/plain,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"></label>
    <label>Or paste titles, JSON, or a Google Sheets link<textarea id="itext" rows="6" placeholder='https://docs.google.com/spreadsheets/d/…&#10;or&#10;Frieren: Beyond Journey&apos;s End&#10;Spy x Family'></textarea></label>
    <div id="iprev"></div>
    <div class="cardfoot"><button class="btn red" type="submit" id="igo">Import</button><button class="btn ghost" type="button" id="ic">Cancel</button></div>
    <p class="note" id="imsg" role="status"></p></form>`);
  let fileRows = null;
  const fb = () => $("il").value;
  const preview = rows => {
    const counts = LISTS.map(([k, n]) => [n, rows.filter(r => r.list === k).length]).filter(x => x[1]);
    $("iprev").innerHTML = rows.length ? `<p class="note">Found <b>${rows.length}</b> shows: ${counts.map(([n, c]) => `${c} ${esc(n)}`).join(", ")}. First few: ${rows.slice(0, 4).map(r => esc(r.title)).join(", ")}${rows.length > 4 ? "…" : ""}</p>` : "";
  };
  $("ic").onclick = closeSheet;
  $("itpl").onclick = () => download("anime-tracker-template.csv", TEMPLATE.map(r => r.map(csvCell).join(",")).join("\n"), "text/csv");
  $("ifile").onchange = async e => {
    const f = e.target.files[0]; fileRows = null; $("iprev").innerHTML = ""; $("imsg").textContent = "";
    if (!f) return;
    if (/\.(json|txt)$/i.test(f.name)) { $("itext").value = await f.text(); return; }
    $("imsg").textContent = "Reading spreadsheet…";
    try { fileRows = await readSpreadsheet(new Uint8Array(await f.arrayBuffer()), fb()); $("imsg").textContent = fileRows.length ? "" : "No titles found in that file."; preview(fileRows); }
    catch (err) { $("imsg").textContent = "Couldn't read that file: " + err.message; }
  };
  $("il").onchange = () => { const f = $("ifile").files[0]; if (fileRows && f) $("ifile").onchange({ target: { files: [f] } }); };
  $("imp").onsubmit = async e => {
    e.preventDefault();
    const raw = $("itext").value.trim();
    let rows = fileRows;
    if (!rows) {
      if (!raw) return;
      if (/docs\.google\.com\/spreadsheets/.test(raw)) {
        $("imsg").textContent = "Opening Google Sheet…";
        try { rows = await readGoogleSheet(raw, fb()); } catch (err) { $("imsg").textContent = err.message; return; }
      } else {
        try { const j = JSON.parse(raw); rows = Array.isArray(j) ? j : j.shows; }
        catch {
          const lines = raw.split(/\r?\n/);
          rows = /[\t]/.test(raw) || /^\s*"?title"?\s*,/i.test(lines[0])
            ? await readSpreadsheet(raw, fb()).catch(() => null)
            : lines.map(t => t.trim()).filter(Boolean).map(title => ({ title, list: fb() }));
        }
      }
    }
    if (!Array.isArray(rows)) { $("imsg").textContent = "That doesn't look like a list."; return; }
    const have = new Set(shows.map(s => norm(s.title)));
    const fresh = rows.filter(r => r && r.title && !have.has(norm(r.title)) && have.add(norm(r.title)));
    if (!fresh.length) { $("imsg").textContent = "Nothing new to import."; return; }
    $("igo").disabled = true; $("imsg").textContent = `Importing ${fresh.length} shows…`;
    try {
      for (let i = 0; i < fresh.length; i += 200) shows.push(...await store.add(fresh.slice(i, i + 200)));
      closeSheet(); render(); say(`Imported ${fresh.length} shows. ${rows.length - fresh.length} skipped as duplicates.`);
    } catch (err) { $("igo").disabled = false; $("imsg").textContent = "Import failed: " + err.message; }
  };
};
$("exportBtn").onclick = () => {
  download("anime-tracker.json", JSON.stringify(shows.map(s => ({ ...clean(s) })), null, 2), "application/json");
};

/* ---------- auth ---------- */
let mode = "in";
document.querySelector(".seg").onclick = e => {
  const b = e.target.closest("[data-mode]"); if (!b) return;
  mode = b.dataset.mode;
  document.querySelectorAll(".seg button").forEach(x => x.setAttribute("aria-selected", x === b));
  $("authSubmit").textContent = mode === "in" ? "Sign in" : "Create account";
  $("password").autocomplete = mode === "in" ? "current-password" : "new-password";
  $("authMsg").textContent = "";
};
$("authForm").onsubmit = async e => {
  e.preventDefault();
  const email = $("email").value.trim(), password = $("password").value;
  $("authSubmit").disabled = true; $("authMsg").textContent = "";
  const redirect = location.origin + location.pathname;
  const { data, error } = mode === "in"
    ? await sb.auth.signInWithPassword({ email, password })
    : await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
  $("authSubmit").disabled = false;
  if (error) { $("authMsg").textContent = error.message; return; }
  if (mode === "up" && !data.session) $("authMsg").textContent = "Check your email for a link to confirm your account, then sign in.";
};
$("forgot").onclick = async () => {
  const email = $("email").value.trim();
  if (!email) { $("authMsg").textContent = "Type your email above first."; return; }
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  $("authMsg").textContent = error ? error.message : "If that email has an account, a reset link is on its way.";
};
$("signOut").onclick = $("signOutNav").onclick = () => sb.auth.signOut();

function ctas(signedIn) {
  $("navCta").textContent = $("heroCta").textContent = signedIn ? "Open my log" : "Sign in";
  $("signOutNav").hidden = !signedIn || !sb;
}
async function enterApp(email) {
  $("authView").hidden = true; $("appView").hidden = false; ctas(true);
  $("who").textContent = email ? "Signed in // " + email : "Preview mode // saved in this browser only";
  $("signOut").hidden = !sb;
  render();
  try { shows = await store.load(); render(); loadRecs(); } catch (e) { fail("load your shows", e); }
}

async function setNewPassword() {
  openSheet(`<form class="form" id="np"><h2>Set a new password</h2><label>New password<input type="password" id="npw" minlength="6" autocomplete="new-password" required></label><div class="cardfoot"><button class="btn red" type="submit">Save password</button></div><p class="note" id="npm"></p></form>`);
  $("np").onsubmit = async e => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password: $("npw").value }); if (error) $("npm").textContent = error.message; else closeSheet(); };
}

fetch("news.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : []).then(j => { news = Array.isArray(j) ? j : []; render(); }).catch(() => {});

if (!sb) {
  enterApp(null);
} else {
  let current; // undefined until the first auth event, so a signed-out start still shows the sign-in screen
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") setNewPassword();
    const uid = session?.user?.id || null;
    if (uid === current) return;
    current = uid;
    if (session) enterApp(session.user.email);
    else { shows = []; nfRun++; $("appView").hidden = true; $("authView").hidden = false; ctas(false); }
  });
}
})();

/* emblem section test: pinups slide in from the sides as the section scrolls by */
(() => {
  const em = document.querySelector(".emblem-pin.popup");
  if (!em || !document.documentElement.classList.contains("motion")) return;
  const stage = em.querySelector(".emblem-stage");
  const clamp = v => Math.max(0, Math.min(1, v));
  const ease = t => 1 - Math.pow(1 - t, 3);
  let queued = false;
  const draw = () => {
    queued = false;
    const r = em.getBoundingClientRect();
    const p = clamp(-r.top / Math.max(1, em.offsetHeight - stage.offsetHeight) * 1.0 + 0.35);
    const l = ease(clamp(p / 0.45)), rr = ease(clamp((p - 0.25) / 0.45));
    em.style.setProperty("--pl", (1 - l).toFixed(3));
    em.style.setProperty("--pr", (1 - rr).toFixed(3));
    em.style.setProperty("--cap", clamp((p - 0.6) / 0.2).toFixed(2));
  };
  const req = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  addEventListener("scroll", req, { passive: true }); addEventListener("resize", req); draw();
})();
