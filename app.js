(() => {
"use strict";

// a different 228th anime emblem in the hero on each visit
{ const L = ["makima","power","reze","frieren","raphtalia","aqua","darkness","frieren-2","uzaki","mikasa","mikasa-2","yor","yor-2","yor-3","roxy","roxy-2","scout","scout-2","scout-roxy","commander"], i = document.getElementById("heroLogo"); if (i) i.src = "images/roster/" + L[Math.floor(Math.random() * L.length)] + ".webp"; }

const LISTS = [["watched","Watched"],["watching","Watching"],["want","Want to watch"],["rec","Recommended"]];
const CATS = [["fanservice","Fan service"],["romance","Romance"],["comedy","Comedy"],["action","Action"],["drama","Drama"],["mystery","Mystery"],["horror","Horror"],["sliceoflife","Slice of life"]];
const STATUS = {completed:"Completed",ongoing:"Ongoing",announced:"New season announced",nonews:"No news of more"};
const DUB = {yes:"Dubbed",partial:"Partly dubbed",no:"Sub only",unknown:"Dub unknown"};
const NEWSF = [["all","All"],["watched","Watched"],["watching","Watching"],["want","My list"],["rec","Recommended"],["general","General"]];
const TABS = ["watched","watching","want","rec","news"];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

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
  const short = { watched:"Watched", watching:"Watching now", want:"On the watchlist", rec:"Picked for you" };
  $("counts").innerHTML = LISTS.map(([k]) => `<div class="stat"><strong>${c[k]}</strong><span class="label">${short[k]}</span></div>`).join("");
  const tot = shows.length || 1, col = { watched:"#e2333b", watching:"#9aa8ff", want:"#e8b04b", rec:"#8e8e93" };
  $("shelfbar").innerHTML = shows.length ? LISTS.map(([k]) => `<i style="width:${c[k] / tot * 100}%;background:${col[k]}"></i>`).join("") : "";
  $("tabs").innerHTML = [...LISTS.map(([k,n]) => [k, n, c[k]]), ["news","News",news.length]].map(([k,n,x]) => `<button role="tab" data-t="${k}" aria-selected="${k === tab}">${n}<small>${x}</small></button>`).join("");
}

function card(s) {
  const sc = s.scores || {}, r = avgRating(s), seasons = s.seasons || [];
  const rows = CATS.filter(([k]) => typeof sc[k] === "number").map(([k,n]) => `<span>${n}</span><span class="bar"><i style="width:${sc[k] * 10}%"></i></span><b>${sc[k]}</b>`).join("");
  const opts = v => `<option value="">Rate</option>` + [10,9,8,7,6,5,4,3,2,1].map(i => `<option value="${i}"${v === i ? " selected" : ""}>${i} / 10</option>`).join("");
  const srows = seasons.map((x,i) => `<div class="srow"><span>${esc(x.name)}</span><select data-season="${i}" data-id="${esc(s.id)}" aria-label="Rate ${esc(x.name)}">${opts(x.rating)}</select></div>`).join("");
  const move = LISTS.filter(([k]) => k !== s.list && k !== "rec").map(([k,n]) => `<option value="${k}">${n}</option>`).join("");
  const rated = seasons.filter(x => typeof x.rating === "number").length;
  return `<article class="card" data-list="${esc(s.list)}">
    <h3>${esc(s.title)}</h3>
    <div class="badges"><span class="badge dub">${DUB[s.dub] || DUB.unknown}</span><span class="badge st-${esc(s.status)}">${STATUS[s.status] || "Status unknown"}</span>${s.platform ? `<span class="badge">${esc(s.platform)}</span>` : ""}</div>
    ${r !== null ? `<div class="my"><strong>${r.toFixed(1)}</strong>my average, ${rated} season${rated === 1 ? "" : "s"} rated</div>` : ""}
    ${s.reason ? `<p class="reason">${esc(s.reason)}</p>` : ""}
    ${rows ? `<div class="scores">${rows}</div>` : `<p class="note">No category scores yet.</p>`}
    ${seasons.length ? `<details class="seasons"${s.list === "watching" ? " open" : ""}><summary>Seasons (${seasons.length})</summary>${srows}</details>` : ""}
    ${s.notes ? `<p class="note">${esc(s.notes)}</p>` : ""}
    <div class="cardfoot"><button class="btn ghost" data-edit="${esc(s.id)}">Edit</button><select data-move="${esc(s.id)}" aria-label="Move to list"><option value="">Move to…</option>${move}</select></div>
  </article>`;
}

const EMPTY = {
  watched: ["Your shelf is empty", "Add shows one at a time, or use Import list at the bottom to bring in a whole history at once."],
  watching: ["Nothing in progress", "Shows you're partway through land here."],
  want: ["No watchlist yet", "Add what's on your Crunchyroll or HIDIVE watchlist so it's all in one place."],
  rec: ["No recommendations yet", "Recommendations you import or add show up here, with the reason for each."]
};

function renderShows() {
  const q = norm($("q").value), srt = $("sort").value, fd = $("fdub").value, fs = $("fstatus").value;
  const list = shows.filter(s => s.list === tab && (!q || norm(s.title).includes(q)) && (!fd || s.dub === fd) && (!fs || s.status === fs));
  const key = s => srt === "title" ? norm(s.title) : srt === "mine" ? -(avgRating(s) ?? -1) : srt === "updated" ? -Date.parse(s.updated_at || 0) : -((s.scores || {})[srt] ?? -1);
  list.sort((a,b) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0; });
  if (!list.length) {
    const msg = shows.some(s => s.list === tab) ? ["Nothing matches", "Try clearing the search or filters."] : EMPTY[tab];
    $("grid").innerHTML = `<div class="empty"><h2>${msg[0]}</h2><p>${msg[1]}</p></div>`;
    return;
  }
  $("grid").innerHTML = list.map(card).join("");
}

function renderNews() {
  const q = norm($("nq").value);
  const list = news.map(n => ({ ...n, tags: newsTags(n) }))
    .filter(n => (nfilter === "all" || n.tags.includes(nfilter)) && (!q || norm(`${n.title} ${n.body} ${(n.shows || []).join(" ")}`).includes(q)))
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

function render() {
  renderHeader();
  $("showView").hidden = tab === "news";
  $("newsView").hidden = tab !== "news";
  tab === "news" ? renderNews() : renderShows();
}

/* ---------- events ---------- */
const setTab = t => { if (!TABS.includes(t)) return; tab = t; ls.set("at-tab", tab); if (!$("appView").hidden) render(); };
$("tabs").onclick = e => { const b = e.target.closest("[data-t]"); if (b) setTab(b.dataset.t); };
document.addEventListener("click", e => { const a = e.target.closest("[data-go]"); if (a) setTab(a.dataset.go); });
["q","sort","fdub","fstatus"].forEach(id => $(id).addEventListener("input", renderShows));
$("nq").addEventListener("input", renderNews);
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

/* ---------- add / edit form ---------- */
const seasonRow = x => `<div><input class="sname" value="${esc(x.name)}" aria-label="Season name"><select class="srate" aria-label="Rating"><option value="">Rate</option>${[10,9,8,7,6,5,4,3,2,1].map(i => `<option${x.rating === i ? " selected" : ""}>${i}</option>`).join("")}</select><button type="button" class="btn ghost sdel" aria-label="Remove season">✕</button></div>`;

function openSheet(html) { $("sheet").innerHTML = html; $("sheet").hidden = false; }
function closeSheet() { $("sheet").hidden = true; $("sheet").innerHTML = ""; }
$("sheet").addEventListener("click", e => { if (e.target === $("sheet")) closeSheet(); });
addEventListener("keydown", e => { if (e.key === "Escape" && !$("sheet").hidden) closeSheet(); });

function openForm(s) {
  const d = s || { title:"", list: tab === "news" ? "watched" : tab, dub:"unknown", status:"completed", scores:{}, seasons:[{ name:"Season 1", rating:null }], platform:"", notes:"", reason:"" };
  const opt = (obj, v) => Object.entries(obj).map(([k,n]) => `<option value="${k}"${v === k ? " selected" : ""}>${n}</option>`).join("");
  openSheet(`<form class="form" id="f"><h2>${s ? "Edit show" : "Add a show"}</h2>
    <label>Title<input id="ft" required value="${esc(d.title)}"></label>
    <div class="two">
      <label>List<select id="fl">${opt(Object.fromEntries(LISTS), d.list)}</select></label>
      <label>Dub<select id="fd">${opt(DUB, d.dub)}</select></label>
      <label>Status<select id="fs">${opt(STATUS, d.status)}</select></label>
      <label>Where<input id="fp" value="${esc(d.platform)}" placeholder="Crunchyroll, HIDIVE…"></label>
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
$("importBtn").onclick = () => {
  openSheet(`<form class="form" id="imp"><h2>Import list</h2>
    <p class="note">Paste a JSON list exported from 228th Anime Tracker, or plain titles, one per line. Titles you already have are skipped.</p>
    <label>Put plain titles in<select id="il">${LISTS.map(([k,n]) => `<option value="${k}">${n}</option>`).join("")}</select></label>
    <label>File<input type="file" id="ifile" accept=".json,.txt,application/json,text/plain"></label>
    <label>Or paste<textarea id="itext" rows="8" placeholder='Frieren: Beyond Journey&apos;s End&#10;Spy x Family'></textarea></label>
    <div class="cardfoot"><button class="btn red" type="submit" id="igo">Import</button><button class="btn ghost" type="button" id="ic">Cancel</button></div>
    <p class="note" id="imsg" role="status"></p></form>`);
  $("ic").onclick = closeSheet;
  $("ifile").onchange = async e => { const f = e.target.files[0]; if (f) $("itext").value = await f.text(); };
  $("imp").onsubmit = async e => {
    e.preventDefault();
    const raw = $("itext").value.trim(); if (!raw) return;
    let rows;
    try { const j = JSON.parse(raw); rows = Array.isArray(j) ? j : j.shows; }
    catch { rows = raw.split(/\r?\n/).map(t => t.trim()).filter(Boolean).map(title => ({ title, list: $("il").value })); }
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
  const data = JSON.stringify(shows.map(s => ({ ...clean(s) })), null, 2);
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([data], { type: "application/json" })), download: "anime-tracker.json" });
  document.body.append(a); a.click(); a.remove();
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
  try { shows = await store.load(); render(); } catch (e) { fail("load your shows", e); }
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
    else { shows = []; $("appView").hidden = true; $("authView").hidden = false; ctas(false); }
  });
}
})();
