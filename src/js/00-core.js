(() => {
"use strict";
const SCR = () => document.getElementById("scroller") || document.scrollingElement;   // the page content scrolls here, between the header and the tab bar
const PUBLIC = false; // set to true by make_web.py for the public site
let D = null;
const S = { week: null, conf: "AFC", lcat: 0, gtab: "overview", boxTeam: 1, sel: null, overlay: false, tab: "scores", stack: [], eventWeek: {} };
const mqWide = matchMedia("(min-width: 600px)");
const wide = () => mqWide.matches;
const TABS = ["scores", "standings", "playoffs", "stats", "news"];
try { const s = JSON.parse(localStorage.getItem("sideline") || "{}"); if (s.conf) S.conf = s.conf; if (Number.isInteger(s.lcat)) S.lcat = s.lcat; } catch (e) {}
const save = () => { try { localStorage.setItem("sideline", JSON.stringify({ conf: S.conf, lcat: S.lcat })); } catch (e) {} };

const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = u => (typeof u === "string" && u.startsWith("https://")) ? u : null;
const heads = new Set();
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };
const hexOk = h => /^[0-9a-fA-F]{6}$/.test(h || "");
const lum = h => { const n = parseInt(h, 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
function tcolor(id) {
  const t = D.teams[id] || {}; let c = hexOk(t.color) ? t.color : "555555"; const a = hexOk(t.alt) ? t.alt : null;
  const L = lum(c);
  if (isDark() && L < .03 && a && lum(a) > L) c = a;
  if (!isDark() && L > .7 && a) c = a;
  return "#" + c;
}
const deep = id => { const t = D.teams[id] || {}; return "#" + (hexOk(t.color) ? t.color : "333333"); };
const logoSrc = id => D.live ? `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nfl/500/${String((D.teams[id] || {}).abbr || "nfl").toLowerCase()}.png&w=112&h=112` : `logos/${id}.png`;
const logo = (id, cls = "") => `<img class="${cls}" src="${esc(logoSrc(id))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
const abbr = id => (D.teams[id] || {}).abbr || "";
function headshot(pid, name, teamId) {
  const ini = esc(String(name || "").split(" ").map(w => w[0]).filter(Boolean).slice(0, 2).join(""));
  const src = !pid ? null : D.live ? `https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/${pid}.png&w=180&h=132` : heads.has(String(pid)) ? `heads/${pid}.png` : null;
  return `<span class="hs${src ? "" : " nophoto"}">${src ? `<img class="ph" src="${esc(src)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('nophoto');this.remove()">` : ""}${teamId ? `<img class="tb" src="${esc(logoSrc(teamId))}" alt="">` : ""}</span>`;
}
// ESPN marks games without a kickoff time yet as midnight Eastern (04:00 or 05:00 UTC); no NFL game kicks off then
const timeTBD = d => { const t = new Date(d); return t.getUTCMinutes() === 0 && (t.getUTCHours() === 4 || t.getUTCHours() === 5); };
const fmtTime = d => timeTBD(d) ? "Time TBD" : new Date(d).toLocaleTimeString([], typeof PREF !== "undefined" && PREF.h24 ? { hour: "2-digit", minute: "2-digit", hour12: false } : { hour: "numeric", minute: "2-digit" });
const fmtDay = d => new Date(d).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
const fmtShortDay = d => new Date(d).toLocaleDateString([], { weekday: "short", month: "numeric", day: "numeric" });
const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); if (m < 60) return `${Math.max(m, 1)} min ago`; const h = Math.round(m / 60); return h < 24 ? `${h} hr ago` : fmtShortDay(iso); };
const football = `<svg class="poss" viewBox="0 0 28 18" aria-label="has the ball"><ellipse cx="14" cy="9" rx="13" ry="8" fill="#8B4A1F"/><path d="M9 9h10M11.5 6.6v4.8M14 6.6v4.8M16.5 6.6v4.8" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></svg>`;

/* ---------- routing ---------- */
function defaultSel(week) {
  const gs = (D.weeks.find(w => w.week === week) || {}).games || [];
  // Home: the right screen shows your team's game, unless it's over and something better is on right now:
  // another favorite team playing, then a close fourth quarter anywhere (spoiler-hidden games are skipped)
  if (typeof homeOn === "function" && homeOn()) {
    const has = (g, id) => g.home.id === id || g.away.id === id, mine = gs.find(g => has(g, homeTeam()));
    if (mine && mine.state === "in") return mine.id;
    const live = gs.filter(g => g.state === "in" && !spoilOn(g));
    const fav = live.find(g => PREF.my.some(id => has(g, id))), close = live.find(g => +g.period >= 4 && Math.abs(+g.away.score - +g.home.score) <= 8);
    if (fav || close) return (fav || close).id;
    if (mine) return mine.id;
  }
  const g = gs.find(x => x.state === "in") || gs.find(x => x.state === "pre") || gs[gs.length - 1];
  return g ? g.id : null;
}
function markSel() { document.querySelectorAll(".game").forEach(b => b.setAttribute("aria-current", String(wide() && b.dataset.game === S.sel))); }
/* each screen remembers its tabs and scroll so Back returns to exactly where you were */
const PAGESTATE = {};
function savePage() {
  const sh = $("#sheet"); if (sh.hidden || !sh.dataset.key) return;
  PAGESTATE[sh.dataset.key] = { teamTab: S.teamTab, plTab: S.plTab, gtab: S.gtab, boxTeam: S.boxTeam, top: sh.scrollTop };
}
function route() {
  if (S.pendingRoot) return;   // still unwinding to a tab; popstate routes when it lands
  S.routedHash = location.hash;
  savePage();
  let h = (location.hash || "#" + (S.tab || "scores")).slice(1);
  if (h === "leaders") h = "stats";
  if (h === "myteams") h = "settings";
  if (h === "hub") { h = "scores"; S.allScores = false; history.replaceState(null, "", "#scores"); }   // the old My Team page is Home now
  if (h !== "search") S.cmpFor = null;
  const cm = h.match(/^compare-(\d+)-(\d+)$/);
  const m = h.match(/^(game|team|player)-(\d+)$/), tc = h.match(/^tcmp-(\d+)-(\d+)$/), special = (h === "settings" || h === "search" || h === "pickem") ? h : cm ? "compare" : tc ? "tcompare" : null;
  const isDetail = !!(m || special);
  const tab = isDetail ? (S.tab || "scores") : (TABS.includes(h) ? h : "scores");
  const at = S.stack.indexOf("#" + h);
  S.navDir = at >= 0 ? "back" : "fwd";
  S.restoreKey = isDetail && at >= 0 && $("#sheet").dataset.key !== h && PAGESTATE[h] ? h : null;   // returning to a screen we've been on
  if (!isDetail) S.stack = [];
  else { if (at >= 0) S.stack = S.stack.slice(0, at + 1); else S.stack.push("#" + h); }
  S.tab = tab;
  const W = wide();
  if (m && m[1] === "game") {
    const [g, w] = findGame(m[2]);
    if (!g) { resolveGame(m[2]); return; }
    if (W && tab === "scores" && w.week !== S.week) { S.week = w.week; $("#view").dataset.tab = ""; }
    if (tab === "scores") S.sel = m[2];
  }
  document.body.classList.toggle("duo-scores", W && tab === "scores");
  document.body.classList.toggle("duo-detail", W && tab !== "scores" && isDetail);
  const v = $("#view"), det = String(W && tab !== "scores" && isDetail);
  if (v.dataset.tab !== tab || v.dataset.wide !== String(W) || v.dataset.det !== det) renderTab(tab);
  if (isDetail) openDetail(m ? m[1] : special, m ? m[2] : null);
  else if (tab === "scores" && W) {
    if (!S.sel || !findGame(S.sel)[0] || findGame(S.sel)[1].week !== S.week) S.sel = defaultSel(S.week);
    if (S.sel) openGame(S.sel); else closeSheet();
    markSel();
  } else closeSheet();
  updateLiveStrip();
}
function openDetail(kind, id) {
  if (kind === "game") { openGame(id); markSel(); }
  else if (kind === "team") openTeam(id);
  else if (kind === "player") openPlayer(id);
  else if (kind === "settings") openSettings();
  else if (kind === "search") openSearch();
  else if (kind === "pickem") openPickem();
  else if (kind === "tcompare") { const mm = location.hash.match(/tcmp-(\d+)-(\d+)/); if (mm) openTeamCompare(mm[1], mm[2]); }
  else if (kind === "compare") { const mm = location.hash.match(/compare-(\d+)-(\d+)/); if (mm) openCompare(mm[1], mm[2]); }
  S.restoreKey = null;
  if (S.pendingTop != null) { const sh = $("#sheet"), t = S.pendingTop; S.pendingTop = null; sh.scrollTop = t; requestAnimationFrame(() => { sh.scrollTop = t; }); }
}
function resolveGame(id) {
  if (!D.live) { goRoot("#" + S.tab); return; }
  const wk = S.eventWeek[id], w = wk && D.weeks.find(x => x.week === wk);
  (w ? ensureWeek(w) : getJSON(`${API}/summary?event=${id}`).then(d => { const h = d.header || {}; const w2 = D.weeks.find(x => x.type === +((h.season || {}).type) && x.num === +h.week); return w2 && ensureWeek(w2); }))
    .then(() => { if (findGame(id)[0]) route(); else goBack(); })
    .catch(() => goBack());
}
/* ---------- navigation: only screens you open go into the back history ----------
   Opening a game, team, player, search, settings or Pick'em adds one step, so the Back button and
   the iPhone's swipe from the edge both return one screen. Switching tabs adds nothing and closes
   whatever was open on top, so swiping back never wanders through tabs you visited. Every entry
   remembers its depth (history.state.sl), which is how many steps sit above the tab underneath. */
const navDepth = () => (history.state && +history.state.sl) || 0;
function go(hash) {
  if (location.hash === hash) { route(); return; }
  history.pushState({ sl: navDepth() + 1 }, "", hash); route();
}
function goReplace(hash) { history.replaceState({ sl: navDepth() }, "", hash); route(); }
function goRoot(hash) {
  const d = navDepth();
  if (d > 0) { S.pendingRoot = hash; history.go(-d); }   // unwind what's open, then land on the tab
  else goReplace(hash);
}
function goBack() {
  if (typeof sheetExit === "function" && sheetExit(goBackNow)) return;   // the sheet slides away first when it's the last one open
  goBackNow();
}
function goBackNow() {
  if (navDepth() > 0) { history.back(); return; }
  // opened straight to this screen (a shared link, or after a reload): go up a level instead
  S.stack.pop();
  goReplace(S.stack[S.stack.length - 1] || "#" + S.tab);
}
window.addEventListener("popstate", () => {
  if (S.pendingRoot) { const h = S.pendingRoot; S.pendingRoot = null; history.replaceState({ sl: 0 }, "", h); }
  route();
});
// the bottom tabs switch without adding history; tapping the tab you're on goes back to its top
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest(".tabs a[data-tab]"); if (!a) return;
  e.preventDefault();
  const h = "#" + a.dataset.tab, open = navDepth() > 0 || /^#(game|team|player|compare|tcmp)-|^#(settings|search|pickem)$/.test(location.hash);
  if (!open && S.tab === a.dataset.tab) { if (a.dataset.tab === "scores" && (S.allScores || S.gameday)) { S.allScores = false; S.gameday = false; rerender(); } SCR().scrollTo({ top: 0, behavior: "smooth" }); return; }
  goRoot(h);
});
function sheetMode(sh) {
  if (!wide()) { if (!S.overlay) lastScroll = SCR().scrollTop; S.overlay = true; document.body.style.overflow = "hidden"; SCR().style.overflow = "hidden"; }
  else { S.overlay = false; document.body.style.overflow = ""; SCR().style.overflow = ""; }
}
function showSheet(key, onNew) {
  const sh = $("#sheet");
  const same = !sh.hidden && sh.dataset.key === key;
  if (!same) {
    const st = S.restoreKey === key && PAGESTATE[key];
    if (st) { S.teamTab = st.teamTab || S.teamTab; S.plTab = st.plTab || S.plTab; S.pendingTop = st.top; }
    else if (onNew && !S.keepTabs) onNew();
    sh.scrollTop = 0;
  }
  sheetMode(sh); sh.hidden = false; sh.dataset.key = key; delete sh.dataset.game; sh.classList.remove("root");
  return sh;
}
function barStyle(ids) {
  if (!ids || !ids.length || PREF.teamBars === false) return { cls: "", style: "" };
  const t = id => D.teams[id] || {}, hex = h => /^[0-9a-f]{6}$/i.test(h || "") ? "#" + h : null;
  const p1 = hex(t(ids[0]).color) || "#333", s1 = hex(t(ids[0]).alt) || "#999";
  const bg = ids.length > 1 ? `linear-gradient(90deg, ${p1} 0%, ${p1} 42%, ${hex(t(ids[1]).color) || "#333"} 58%, ${hex(t(ids[1]).color) || "#333"} 100%)` : p1;
  const stripe = ids.length > 1 ? `linear-gradient(90deg, ${s1} 50%, ${hex(t(ids[1]).alt) || "#999"} 50%)` : s1;
  return { cls: " teambar", style: `--barbg:${p1};--barimg:${bg};--barstripe:${stripe}` };
}
const sheetBar = (title, ids) => { const b = barStyle(ids); const sh = $("#sheet"); if (sh) { sh.classList.toggle("teambar", !!b.cls); sh.style.cssText = b.style; }
  return `<div class="sheet-bar${b.cls}"><div class="wrap"><button class="back" data-close><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>${S.stack.length > 1 ? "Back" : "Close"}</button>${b.cls ? `<span class="blogos">${ids.map(id => logo(id)).join("")}</span>` : ""}<span class="t">${esc(title)}</span></div>${wide() ? "" : liveStripHTML(sh && sh.dataset.game)}</div>`; };
function renderTab(tab) {
  const v = $("#view"), det = wide() && tab !== "scores" && document.body.classList.contains("duo-detail");
  v.dataset.tab = tab; v.dataset.wide = String(wide()); v.dataset.det = String(det);
  v.classList.toggle("duo", wide() && tab !== "scores" && !det);
  const cur = tab;
  document.querySelectorAll(".tabs a").forEach(a => a.dataset.tab === cur ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  const sub = $("#subnav"); if (tab !== "scores") { sub.dataset.kind = ""; }
  const switched = v.dataset.lastTab !== tab;
  if (switched) { S.centeredKey = null; v.dataset.lastTab = tab; }
  ({ scores: renderScores, standings: renderStandings, playoffs: renderPlayoffs, stats: renderStats, news: renderNews })[tab]();
  if (switched && typeof tabEntrance === "function") tabEntrance(v);
  if (tab !== "scores") { const on = sub.querySelector('[aria-pressed="true"]'); sub.scrollLeft = 0; if (on && on.offsetLeft + on.offsetWidth > sub.clientWidth) centerChip(sub); }
}
// flow: one list split into two columns (news, injuries) scrolls as one page; other split screens scroll each side
const panes = (a, b, flow) => wide() && !document.body.classList.contains("duo-detail") ? `<div class="pane${flow ? " flow" : ""}">${a}</div><div class="pane${flow ? " flow" : ""}">${b}</div>` : a + b;

const centerChip = row => { const c = row.querySelector('[aria-pressed="true"]:not(.gdchip)'); if (c) row.scrollLeft = Math.max(0, c.offsetLeft - (row.clientWidth - c.offsetWidth) / 2); };
/* ---------- scores ---------- */
function weekChips() {
  return D.weeks.map(w => `<button class="chip" data-week="${w.week}" aria-pressed="${w.week === S.week}">${esc(w.short || "Wk " + w.week)}${w.week === D.week ? '<span class="cur" aria-label="current week"></span>' : ""}</button>`).join("");
}
/* ---------- spoiler mode: hide recent scores until you tap to reveal ---------- */
const REVKEY = "sideline-revealed";
function spoilOn(g, teams) {
  const m = PREF.spoil; if (!m || m === "off" || !g || g.state === "pre") return false;
  if (Date.now() - new Date(g.date) > 6 * 864e5) return false;   // only this week's games; older results aren't spoilers
  const rv = lsJSON(REVKEY, {}); if (rv[g.id]) return false;
  const ids = teams || [g.home && g.home.id, g.away && g.away.id];
  return m === "all" || ids.some(isMine);
}
function reveal(id) { const rv = lsJSON(REVKEY, {}), now = Date.now(); for (const k in rv) if (now - rv[k] > 8 * 864e5) delete rv[k]; rv[id] = now; lsPut(REVKEY, rv); }
/* what an upcoming game's card shows besides time and TV: Sideline's pick, the betting line, both or neither */
const cardInfo = () => PREF.cardInfo || (PREF.slpick === false ? "line" : "pick");
function gameCard(g) {
  const live = g.state === "in", post = g.state === "post", pre = g.state === "pre", hide = spoilOn(g);
  const OVC = PREF.ovrCards !== false && D.live && !D.past && !hide ? ovrPeek() : null;
  const row = (t, o) => {
    const lost = post && !t.winner && o.winner && !hide;
    const has = live && g.poss && g.poss === t.id;
    return `<div class="trow${lost ? " lost" : ""}">${logo(t.id)}<div class="tn"><b>${esc(t.abbr)}</b>${OVC && OVC.by[t.id] ? `<i class="covr ${tierOf(OVC.by[t.id].ovr)}" title="Team rating">${OVC.by[t.id].ovr}</i>` : ""}<span>${esc(t.name)}${t.record && !hide ? " · " + esc(t.record) : ""}</span>${isMine(t.id) ? '<span class="mystar" aria-label="my team">★</span>' : ""}${has && !hide ? football : ""}</div><div class="sc num">${pre || hide ? "" : esc(t.score)}</div></div>`;
  };
  let meta;
  if (hide) meta = `<span class="pill hid">🙈 Score hidden</span><span>${live ? "In progress" : "Played"} · tap the game to reveal</span>`;
  else if (live) meta = `<span class="pill live">${esc(g.detail)}</span>${g.tv ? `<span>${esc(g.tv)}</span>` : ""}${g.down ? `<span class="down${g.redzone ? " rz" : ""}">${esc(g.down)}${g.redzone ? " · Red zone" : ""}</span>` : ""}`;
  else if (post) meta = `<span class="pill">${esc(g.detail)}</span>${g.leaders[0] ? `<span>${esc(g.leaders[0].short || g.leaders[0].name)} ${esc(g.leaders[0].val)}</span>` : ""}`;
  else { const ci = cardInfo(), sp = (ci === "pick" || ci === "both") && D.live ? slPick(g) : null, my = D.live ? lsJSON(PEKEY(), {})[g.id] : null;
    meta = `<span class="pill">${esc(fmtShortDay(g.date))} · ${esc(fmtTime(g.date))}</span>${g.tv ? `<span>${esc(g.tv)}</span>` : ""}${g.odds && PREF.odds !== false && (ci === "line" || ci === "both" || (ci === "pick" && !sp)) ? `<span class="sep">|</span><span>${esc(g.odds)}${g.ou ? " · O/U " + esc(g.ou) : ""}</span>` : ""}${sp ? `<span class="slp">Sideline: ${sp.p < .52 ? "Toss-up" : esc(abbr(sp.id)) + " " + Math.round(sp.p * 100) + "%"}</span>` : ""}${my ? `<span class="slp me">You: ${esc(abbr(my))}</span>` : ""}${wxFlag(g)}`; }
  const fl = !hide && PREF.flash !== false && FLASH.get(g.id) && Date.now() - FLASH.get(g.id) < 9000;
  return `<button class="game${fl ? " flash" : ""}${live && g.redzone && !hide ? " rz" : ""}" data-game="${esc(g.id)}" aria-label="${esc(g.away.full)} at ${esc(g.home.full)}">${row(g.away, g.home)}${row(g.home, g.away)}<div class="gmeta">${meta}</div></button>`;
}
function renderScores() {
  if (homeOn()) return renderHome();
  const sub = $("#subnav"); const keepX = sub.scrollLeft, same = sub.dataset.kind === "weeks" + S.week;
  const wk0 = D.weeks.find(x => x.week === S.week), gdOn = gameDayAvail(wk0);
  if (!gdOn) S.gameday = false;
  sub.innerHTML = (D.live && !D.past && homeFavs().length ? `<button class="chip" data-act="homeview">‹ Home</button>` : "") + (gdOn ? gdChip(wk0) : "") + weekChips();
  sub.dataset.kind = "weeks" + S.week;
  if (same) sub.scrollLeft = keepX; else centerChip(sub);
  const w = D.weeks.find(x => x.week === S.week);
  if (!w.games) {
    $("#view").innerHTML = `${spinner(`Loading ${esc(w.label)}…`)}`;
    ensureWeek(w).then(() => { if (S.week === w.week && ($("#view").dataset.tab || "scores") === "scores") rerender(); }).catch(() => { $("#view").innerHTML = `<p class="empty">Couldn't load ${esc(w.label)}. Check your connection.</p>`; });
    return;
  }
  if (S.gameday) { $("#view").innerHTML = gameDayHTML(w); return; }
  const mineG = w.games.filter(g => isMine(g.home.id) || isMine(g.away.id));
  const others = w.games.filter(g => !mineG.includes(g));
  const live = others.filter(g => g.state === "in");
  const groups = new Map();
  others.filter(g => g.state !== "in").forEach(g => { const k = fmtDay(g.date); groups.set(k, [...(groups.get(k) || []), g]); });
  let h = `<div class="hubtop">${hubStrip()}</div>`;
  if (mineG.length) h += `<h2 class="sect-h">Your teams</h2><div class="grid">${mineG.map(gameCard).join("")}</div>`;
  if (live.length) h += `<h2 class="sect-h" style="color:var(--live)">Live now</h2><div class="grid">${live.map(gameCard).join("")}</div>`;
  for (const [day, gs] of groups) h += `<h2 class="sect-h">${esc(day)}</h2><div class="grid">${gs.map(gameCard).join("")}</div>`;
  if (!w.games.length) h = `<p class="empty">No games scheduled this week.</p>`;
  const disc = `<br>Unofficial. Data from ESPN. Not affiliated with the NFL or ESPN.`;
  h += D.past ? `<p class="note">Final results from the ${esc(D.season)} season.${disc}</p>` : D.live ? `<p class="note">Live from ESPN. Refreshes every 15 seconds while games are on.${disc}</p>` : `<p class="note">Scores as of ${esc(new Date(D.updated).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }))}.</p>`;
  $("#view").innerHTML = h; wxPrefetch(w.games);
}

/* ---------- game sheet ---------- */
let lastScroll = 0;
function findGame(id) { for (const w of D.weeks) { const g = (w.games || []).find(x => x.id === id); if (g) return [g, w]; } return [null, null]; }
function closeSheet() {
  const s = $("#sheet"); if (s.hidden) return;
  s.hidden = true; s.innerHTML = ""; document.body.style.overflow = "";
  SCR().style.overflow = ""; if (S.overlay) SCR().scrollTop = lastScroll;
  S.overlay = false;
}
function openGame(id) {
  const [g, w] = findGame(id); if (!g) { goBack(); return; }
  const sh = $("#sheet");
  const same = !sh.hidden && sh.dataset.key === "game-" + id, keepTop = same ? sh.scrollTop : 0;
  if (!same) { const st = S.restoreKey === "game-" + id && PAGESTATE["game-" + id]; if (st) { S.gtab = st.gtab || "overview"; S.boxTeam = st.boxTeam ?? 1; S.pendingTop = st.top; } else if (!S.keepTabs) { S.gtab = "overview"; S.boxTeam = 1; } }
  sheetMode(sh); sh.hidden = false; sh.dataset.game = id; sh.dataset.key = "game-" + id;
  sh.classList.toggle("root", wide() && S.tab === "scores" && S.stack.length === 0);
  const sm = D.summaries[id];
  const live = g.state === "in", pre = g.state === "pre", post = g.state === "post";
  const A = g.away, H = g.home, hide = spoilOn(g);
  const RR = D.live ? ovrNow(() => { const s2 = $("#sheet"); if (!s2.hidden && s2.dataset.game === id) { const tp = s2.scrollTop; openGame(id); s2.scrollTop = tp; } }) : null;
  const status = live ? `<span class="st live">${esc(g.detail)}</span>` : pre ? `<div class="st">${esc(fmtTime(g.date))}</div><div class="sub">${esc(fmtDay(g.date))}</div>` : `<div class="st">${esc(g.detail)}</div>`;
  const sc = pre ? `<div class="score" style="font-size:30px">vs</div>` : hide ? `<button class="revealbtn" data-act="reveal" data-id="${esc(id)}">Reveal score</button>` :
    `<div class="score num"><span class="${post && !A.winner ? "dim" : ""}">${esc(A.score)}</span><span class="${post && !H.winner ? "dim" : ""}">${esc(H.score)}</span></div>`;
  const foot = [g.venue && `${esc(g.venue)}${g.city ? ", " + esc(g.city) : ""}`, g.tv && esc(g.tv), sm && sm.weather && esc(sm.weather), PREF.odds === false || g.state !== "in" ? "" : (sm && sm.odds && sm.odds.line) ? esc(sm.odds.line) + (sm.odds.ou ? " · O/U " + esc(sm.odds.ou) : "") : g.odds && esc(g.odds)].filter(Boolean);
  const tabs = [["overview", "Overview"]];
  if (sm && !pre && sm.players && sm.players.some(p => p.groups.length)) tabs.push(["box", "Box score"]);
  // scoring plays live inside Plays (a switch), and a recap sits at the top of Overview: four tabs that fit
  const hasDrives = sm && (sm.drive || (sm.drives && sm.drives.length)), hasScoring = sm && sm.scoring && sm.scoring.length;
  if (hasDrives || hasScoring) tabs.push(["plays", "Plays"]);
  if (S.gtab === "scoring") { S.gtab = "plays"; S.playsMode = "scoring"; }
  if (sm && sm.preview && sm.preview.type !== "Recap") tabs.push(["preview", "Preview"]);
  if (D.live && !pre) { ytFor(g); gameClips(g, sm); tabs.push(["video", "Highlights"]); }   // from kickoff on; it explains when ESPN has none
  if (hide) tabs.splice(1);
  if (!tabs.some(t => t[0] === S.gtab)) S.gtab = "overview";
  sh.innerHTML = `
    ${sheetBar(w.label, [A.id, H.id])}
    <div class="wrap">
      <section class="hero" style="background:linear-gradient(110deg, ${deep(A.id)} 0%, ${deep(A.id)} 38%, ${deep(H.id)} 62%, ${deep(H.id)} 100%)">
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.08),rgba(0,0,0,.42))"></div>
        <div class="in">
          <button class="tm" data-act="team" data-id="${esc(A.id)}">${logo(A.id)}<b>${esc(A.name)}</b><small>${hide ? "" : esc(A.record || "")}</small>${hide ? "" : ovrHeroTag(A.id, RR)}</button>
          <div class="mid">${sc}${hide ? `<div class="st">${live ? "In progress" : "Played"}</div>` : status}${live && g.down && !hide ? `<div class="sub">${esc(abbr(g.poss))} ball · ${esc(g.down)}</div>` : ""}</div>
          <button class="tm" data-act="team" data-id="${esc(H.id)}">${logo(H.id)}<b>${esc(H.name)}</b><small>${hide ? "" : esc(H.record || "")}</small>${hide ? "" : ovrHeroTag(H.id, RR)}</button>
        </div>
        ${foot.length ? `<div class="foot">${foot.map(f => `<span>${f}</span>`).join("")}</div>` : ""}
      </section>
      ${hide ? "" : `<button class="sharebtn" data-act="sharegame" data-id="${esc(id)}">${SHAREICON} Share this game</button>`}
      ${tabs.length > 1 ? `<div class="seg${tabs.length > 4 ? " scroll" : ""}">${tabs.map(([k, l]) => `<button data-gtab="${k}" aria-pressed="${S.gtab === k}">${l}</button>`).join("")}</div>` : ""}
      <div id="gbody"></div>
    </div>`;
  renderGameBody(g, sm);
  sh.scrollTop = keepTop;
  if (D.live) ensureSummary(id).then(ch => { if (ch && !sh.hidden && sh.dataset.game === id) { const t = sh.scrollTop; openGame(id); sh.scrollTop = t; } }).catch(() => {});
}
function renderGameBody(g, sm) {
  const el = $("#gbody"); const A = g.away, H = g.home; const shEl = $("#sheet"), keep = shEl.scrollTop;
  let h = "";
  if (spoilOn(g)) {   // nothing that gives the result away
    el.innerHTML = `<div class="card spoil"><h3>Spoiler mode is on</h3><p class="pmeta">Scores, stats and plays for this game are hidden. Turn spoiler mode off in Settings, or reveal just this game.</p><button class="revealbtn big" data-act="reveal" data-id="${esc(g.id)}">Reveal this game</button></div>` + infoCard(g, sm);
    shEl.scrollTop = keep; return;
  }
  if (S.gtab === "overview") {
    h += driveCard(g, sm);
    const recap = sm && sm.preview && sm.preview.type === "Recap" ? sm.preview : null;
    if (g.state !== "pre" && A.lines.length) {
      const n = Math.max(A.lines.length, H.lines.length);
      const qh = Array.from({ length: n }, (_, i) => `<th>${i < 4 ? i + 1 : i === 4 ? "OT" : "OT" + (i - 3)}</th>`).join("");
      const r = t => `<tr><td><span class="tcell">${logo(t.id)}<b>${esc(t.abbr)}</b></span></td>${Array.from({ length: n }, (_, i) => `<td>${t.lines[i] ?? "–"}</td>`).join("")}<td class="tot">${esc(t.score)}</td></tr>`;
      h += `<div class="card ls"><div class="scroll-x" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table><thead><tr><th></th>${qh}<th class="tot">T</th></tr></thead><tbody>${r(A)}${r(H)}</tbody></table></div></div>`;
    }
    if (recap) { const link = safeUrl(recap.link), body = PUBLIC ? [] : (recap.body || []).filter(x => x && x !== recap.desc);
      h += `<div class="card prose recap"><small class="rch">Recap</small><h4>${esc(recap.headline)}</h4>${recap.desc ? `<p>${esc(recap.desc)}</p>` : ""}${body.length ? `<details class="pmore"><summary><u>Read the whole recap</u></summary>${body.map(x => `<p>${esc(x)}</p>`).join("")}</details>` : ""}${link ? `<p><a href="${esc(link)}" target="_blank" rel="noopener" style="color:var(--accent);font-weight:600">Full story on ESPN</a></p>` : ""}<div style="font-size:12px;color:var(--faint)">Associated Press via ESPN</div></div>`; }
    if (g.state === "in" && g.lastPlay && !driveCard(g, sm)) h += `<div class="card"><h3>Last play</h3><div>${esc(g.lastPlay)}</div></div>`;
    if (sm && sm.wp && sm.wp.length > 3) h += `<div class="card wp"><h3>Win probability</h3><div class="wpwrap" id="wpwrap"></div>${swingsHTML(g, sm)}</div>`;
    if (g.state === "pre") h += wxCard(g);
    h += predictionCard(g, sm);
    h += stakesCard(g);
    h += leadersBlock(g, sm);
    if (sm && sm.teamStats && sm.teamStats.length === 2 && g.state !== "pre") h += teamStatsBlock(g, sm);
    h += matchupCombined(g);
    h += h2hCard(g);
    if (g.state !== "post") h += injuryCard(g, sm);
    if (sm && sm.last5 && sm.last5.length) {
      h += `<div class="card"><h3>Last five games</h3>${sm.last5.map(t => `<div class="tcell" style="margin:8px 0">${logo(t.id)}<b style="width:3em">${esc(abbr(t.id))}</b><div class="f5">${t.games.map(x => `<span class="${esc(x.res)}" title="${esc(x.at)} ${esc(x.opp)} ${esc(x.score)}">${esc(x.res || "–")}</span>`).join("")}</div></div>`).join("")}</div>`;
    }
    h += infoCard(g, sm);
    if (!sm) h += D.live ? `${spinner(`Loading box score…`)}` : `<p class="note">Full box scores are included for this week's games. Earlier weeks show the final score and top performers.</p>`;
  } else if (S.gtab === "box") h += boxBlock(g, sm);
  else if (S.gtab === "plays") {
    const hasDrives = sm && (sm.drive || (sm.drives && sm.drives.length)), hasScoring = sm && sm.scoring && sm.scoring.length, sc = !hasDrives || S.playsMode === "scoring";
    if (hasDrives && hasScoring) h += `<div class="seg mini plmode"><button data-act="playsmode" data-id="all" aria-pressed="${!sc}">All plays</button><button data-act="playsmode" data-id="scoring" aria-pressed="${sc}">Scoring only</button></div>`;
    h += sc ? scoringBlock(g, sm) : playsHTML(g, sm);
  }
  else if (S.gtab === "video") h += highlightsTab(g, sm);
  else if (S.gtab === "preview") {
    const p = sm.preview, link = safeUrl(p.link);
    const body = PUBLIC ? [p.desc].filter(Boolean) : (p.body && p.body.length ? p.body : [p.desc]);
    h += `<div class="card prose"><h4>${esc(p.headline)}</h4>${body.map(x => `<p>${esc(x)}</p>`).join("")}${link ? `<p><a href="${esc(link)}" target="_blank" rel="noopener" style="color:var(--accent);font-weight:600">Read the full story on ESPN</a></p>` : ""}<div style="font-size:12px;color:var(--faint)">Associated Press via ESPN</div></div>`;
  }
  el.innerHTML = h;
  if (S.gtab === "overview" && sm && sm.wp && sm.wp.length > 3) drawWP(g, sm.wp, sm);
  shEl.scrollTop = keep;
}
// "Michael Penix Jr." -> "M. Penix Jr.", so names fit side by side
// shrink a one-line heading until it fits (stops at min px; the CSS ellipsis covers anything still too long)
const fitLine = (el, min) => { if (!el || !el.clientWidth) return; el.style.fontSize = ""; let f = parseFloat(getComputedStyle(el).fontSize); while (el.scrollWidth > el.clientWidth + 1 && f > min) el.style.fontSize = --f + "px"; };
const shortName = n => { const p = String(n || "").trim().split(/\s+/); return p.length > 1 ? p[0][0] + ". " + p.slice(1).join(" ") : n || ""; };
function leadersBlock(g, sm) {
  if (sm && sm.leaders && sm.leaders.length === 2 && sm.leaders.some(t => t.items.length)) {
    const byId = Object.fromEntries(sm.leaders.map(t => [t.id, t.items]));
    const a = byId[g.away.id] || [], b = byId[g.home.id] || [];
    const cats = [...new Set([...a, ...b].map(x => x.cat))];
    const cell = (it, tid) => it ? `<button class="pl" data-act="player" data-id="${esc(it.id)}">${headshot(it.id, it.name, tid)}<div class="txt"><b>${esc(it.short || shortName(it.name))}</b><span>${esc(it.val)}</span></div></button>` : `<div class="pl"><div class="txt"><span>—</span></div></div>`;
    return `<div class="card"><h3>${g.state === "pre" ? "Season leaders" : "Game leaders"}</h3><div class="ldr">${cats.map(c => `<div class="cat">${esc(c)}</div>${cell(a.find(x => x.cat === c), g.away.id)}${cell(b.find(x => x.cat === c), g.home.id)}`).join("")}</div></div>`;
  }
  if (g.leaders && g.leaders.length) {
    return `<div class="card"><h3>Top performers</h3><div style="display:grid;gap:12px">${g.leaders.map(L => `<button class="pl" data-act="player" data-id="${esc(L.id)}">${headshot(L.id, L.name, L.team)}<div class="txt"><b>${esc(L.name)}</b><span>${esc(L.cat)} · ${esc(L.val)}</span></div></button>`).join("")}</div></div>`;
  }
  return "";
}
function statNum(v) {
  if (v == null) return null; v = String(v);
  if (/^\d+:\d\d$/.test(v)) { const [m, s] = v.split(":").map(Number); return m * 60 + s; }
  if (/^-?\d+(\.\d+)?$/.test(v)) return parseFloat(v);
  return null;
}
function teamStatsBlock(g, sm) {
  const byId = Object.fromEntries(sm.teamStats.map(t => [t.id, t.stats]));
  const a = byId[g.away.id], b = byId[g.home.id]; if (!a || !b) return "";
  const want = ["Total Yards", "Passing", "Rushing", "1st Downs", "3rd down efficiency", "Red Zone (Made-Att)", "Turnovers", "Penalties", "Possession", "Yards per Play", "Sacks-Yards Lost", "Comp/Att", "4th down efficiency", "Total Plays"];
  const bm = new Map(b.map(s => [s[0], s[1]]));
  const seen = new Set();
  const rows = a.filter(s => bm.has(s[0]) && !seen.has(s[0]) && seen.add(s[0]));
  rows.sort((x, y) => { const i = want.indexOf(x[0]), j = want.indexOf(y[0]); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
  const ca = tcolor(g.away.id), ch = tcolor(g.home.id);
  const lower = /Turnovers|Penalties|Sacks|Interceptions thrown|Fumbles lost/i;
  return `<div class="card"><h3>Team stats</h3><div class="cmp"><div class="hdr"><span class="tcell">${logo(g.away.id)}${esc(g.away.abbr)}</span><span class="tcell">${esc(g.home.abbr)}${logo(g.home.id)}</span></div>
    ${rows.map(([lab, va]) => {
      const vb = bm.get(lab); const na = statNum(va), nb = statNum(vb);
      let bar = "";
      if (na != null && nb != null && na + nb > 0 && na >= 0 && nb >= 0) bar = `<div class="bar"><i style="flex:${na};background:${ca}${lower.test(lab) ? ";opacity:.55" : ""}"></i><i style="flex:${nb};background:${ch}${lower.test(lab) ? ";opacity:.55" : ""}"></i></div>`;
      return `<div><div class="r num"><span class="v">${esc(va)}</span><span class="lab">${esc(lab)}</span><span class="v h">${esc(vb)}</span></div>${bar}</div>`;
    }).join("")}</div></div>`;
}
const GN = { passing: "Passing", rushing: "Rushing", receiving: "Receiving", defensive: "Defense", interceptions: "Interceptions", kicking: "Kicking" };
function boxBlock(g, sm) {
  const t = [g.away, g.home][S.boxTeam];
  const p = sm.players.find(x => x.id === t.id);
  let h = `<div class="seg" style="margin-top:12px">${[g.away, g.home].map((x, i) => `<button data-boxteam="${i}" aria-pressed="${S.boxTeam === i}">${esc(x.name)}</button>`).join("")}</div><div class="card box">`;
  if (!p || !p.groups.length) return h + `<p class="empty">No player stats yet.</p></div>`;
  // position from how each player was used: passers are QBs, ball carriers RBs, everyone catching passes WR
  const passers = new Set(), carries = {};
  for (const gr of p.groups) { if (gr.name === "passing") gr.rows.forEach(r => { if (numOf(String(r[3][gr.labels.indexOf("C/ATT")] || "0/0").split("/")[1]) >= 5) passers.add(r[0]); }); if (gr.name === "rushing") gr.rows.forEach(r => carries[r[0]] = numOf(r[3][gr.labels.indexOf("CAR")]) || 0); }
  const pgFor = (grp, id) => grp === "passing" ? "QB" : grp === "rushing" ? (passers.has(id) ? "QB" : (carries[id] || 0) >= 5 ? "RB" : "WR") : grp === "receiving" ? ((carries[id] || 0) >= 5 ? "RB" : "WR") : (grp === "defensive" || grp === "interceptions") ? "DEF" : null;
  for (const gr of p.groups.filter(x => x.name !== "fumbles")) {
    const labels = gr.labels.slice(0, gr.name === "defensive" ? 6 : 7);
    h += `<h4>${GN[gr.name] || esc(gr.name)}</h4><div class="scroll-x" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="bxs"><thead><tr><th>Player</th>${labels.map(l => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody>
      ${gr.rows.map(([id, nm, jer, st]) => `<tr><td><button class="plink" data-act="player" data-id="${esc(id)}" aria-label="${esc(nm)}">${esc(wide() ? nm : shortName(nm))}</button></td>${labels.map((l, i) => { const n = (BOXNAME[gr.name] || {})[l], c = n ? heat(pgFor(gr.name, id), n, st[i]) : ""; return `<td${c ? ` class="hc ${c}"` : ""}>${esc(st[i] ?? "")}</td>`; }).join("")}</tr>`).join("")}
      ${gr.totals && gr.rows.length > 1 && gr.name !== "defensive" ? `<tr class="tot"><td>Team</td>${labels.map((_, i) => `<td>${esc(gr.totals[i] ?? "")}</td>`).join("")}</tr>` : ""}
      </tbody></table></div>`;
  }
  return h + `</div>`;
}
function scoringBlock(g, sm) {
  let h = `<div class="card">`, q = 0;
  const qn = n => n <= 4 ? ["1st", "2nd", "3rd", "4th"][n - 1] + " quarter" : "Overtime";
  for (const p of sm.scoring) {
    if (p.q !== q) { q = p.q; h += `<div class="qh">${qn(q)}</div>`; }
    h += `<div class="play">${logo(p.team)}<div class="tx"><small>${esc(p.type)} · ${esc(p.clock)}</small>${esc(p.text)}</div><div class="ps num">${esc(p.a)}–${esc(p.h)}</div></div>`;
  }
  return h + `<div style="font-size:12px;color:var(--faint);margin-top:6px">Score shown ${esc(g.away.abbr)}–${esc(g.home.abbr)}</div></div>`;
}
function drawWP(g, wp, sm = {}) {
  const box = $("#wpwrap"); if (!box) return;
  const W = 600, Hh = 210, pl = 112, pr = 12, pt = 16, pb = 30;   // a 600-wide drawing shown about 340 wide: labels are drawn big enough to read
  const x = i => pl + (W - pl - pr) * i / (wp.length - 1), y = v => pt + (Hh - pt - pb) * (1 - v);
  const pts = wp.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const line = "M" + pts.join("L");
  const area = `${line}L${x(wp.length - 1)},${y(.5)}L${x(0)},${y(.5)}Z`;
  const ch = tcolor(g.home.id), ca = tcolor(g.away.id);
  const last = wp[wp.length - 1];
  const leadH = last >= .5;
  box.innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Win probability chart. ${esc(leadH ? g.home.abbr : g.away.abbr)} ${(Math.max(last, 1 - last) * 100).toFixed(1)} percent at last update">
    <defs><clipPath id="cTop"><rect x="0" y="0" width="${W}" height="${y(.5)}"/></clipPath><clipPath id="cBot"><rect x="0" y="${y(.5)}" width="${W}" height="${Hh}"/></clipPath></defs>
    ${[0, .25, .5, .75, 1].map(v => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="${v === .5 ? 1.5 : 1}" ${v === .5 ? "" : 'stroke-dasharray="2 4"'}/>`).join("")}
    <g class="wpax"><text x="${pl - 8}" y="${y(1) + 7}" text-anchor="end" font-weight="800">${esc(g.home.abbr)} 100%</text><text x="${pl - 8}" y="${y(.5) + 7}" text-anchor="end">50%</text><text x="${pl - 8}" y="${y(0) + 7}" text-anchor="end" font-weight="800">${esc(g.away.abbr)} 100%</text></g>
    <path d="${area}" fill="${ch}" fill-opacity=".28" clip-path="url(#cTop)"/><path d="${area}" fill="${ca}" fill-opacity=".28" clip-path="url(#cBot)"/>
    <path d="${line}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="${x(wp.length - 1)}" cy="${y(last)}" r="4.5" fill="var(--ink)" stroke="var(--surface)" stroke-width="2"/>

    <text x="${pl}" y="${Hh - 4}">Kickoff</text><text x="${W - pr}" y="${Hh - 4}" text-anchor="end">${g.state === "post" ? "Final" : "Latest"}</text>
    <line id="wpx" x1="0" x2="0" y1="${pt}" y2="${Hh - pb}" stroke="var(--muted)" stroke-width="1" visibility="hidden"/>
    <rect x="${pl}" y="0" width="${W - pl - pr}" height="${Hh}" fill="transparent" id="wphit"/>
  </svg><div class="tip" id="wptip" hidden></div>
  <div style="margin-top:8px;font-weight:600">${esc(leadH ? g.home.name : g.away.name)} ${(Math.max(last, 1 - last) * 100).toFixed(1)}%${g.state === "post" ? "" : " to win"}</div>`;
  const svg = box.querySelector("svg"), hit = $("#wphit"), xl = $("#wpx"), tip = $("#wptip"); box._wpx = x;
  if (sm.wpp) box.insertAdjacentHTML("beforeend", `<input type="range" class="srx" id="wpslide" min="0" max="${wp.length - 1}" step="1" value="${wp.length - 1}" aria-label="Move through the game, play by play" aria-valuetext="${esc(wpSliderText(g, sm, wp.length - 1))}"><div id="wpscrub" class="wpscrub" hidden></div><button class="chip wprep" data-act="wpreplay">▶ Replay the game</button>`);
  const move = e => {
    const r = svg.getBoundingClientRect(); const sx = (e.clientX - r.left) / r.width * W;
    const i = Math.max(0, Math.min(wp.length - 1, Math.round((sx - pl) / (W - pl - pr) * (wp.length - 1))));
    const v = wp[i]; xl.setAttribute("x1", x(i)); xl.setAttribute("x2", x(i)); xl.setAttribute("visibility", "visible");
    tip.hidden = false; tip.textContent = v >= .5 ? `${g.home.abbr} ${(v * 100).toFixed(1)}%` : `${g.away.abbr} ${((1 - v) * 100).toFixed(1)}%`;
    tip.style.left = Math.max(40, Math.min(r.width - 40, x(i) / W * r.width)) + "px"; tip.style.top = (y(v) / Hh * r.height) + "px";
    if (sm.wpp) wpScrubAt(g, sm, i);
  };
  hit.addEventListener("pointermove", move); hit.addEventListener("pointerdown", move);
  const sl = $("#wpslide");
  if (sl) sl.addEventListener("input", () => { const i = +sl.value, v = wp[i]; xl.setAttribute("x1", x(i)); xl.setAttribute("x2", x(i)); xl.setAttribute("visibility", "visible"); sl.setAttribute("aria-valuetext", wpSliderText(g, sm, i)); wpScrubAt(g, sm, i); });
  if (sl) sl.addEventListener("focus", () => sl.dispatchEvent(new Event("input")));
  hit.addEventListener("pointerleave", () => { tip.hidden = true; xl.setAttribute("visibility", "hidden"); });
}

function lazyTab(tab) {
  if (!D.live) return false;
  const missing = !D[tab];
  ensureTab(tab).then(ch => { if (ch && ($("#view").dataset.tab === tab)) rerender(); }).catch(() => { if (missing && $("#view").dataset.tab === tab) $("#view").innerHTML = `<p class="empty">Couldn't load this. Check your connection.</p>`; });
  if (missing) { $("#view").innerHTML = `${spinner(`Loading…`)}`; return true; }
  return false;
}
/* ---------- standings ---------- */
function renderStandings() {
  if (lazyTab("standings")) { $("#subnav").innerHTML = ""; return; }
  if (S.stView === "power") S.stView = "ratings";
  const pw = `<button class="chip" data-act="stview" data-id="ratings" aria-pressed="${S.stView === "ratings"}">Rankings</button>`;
  if (S.stView === "ratings") { $("#subnav").innerHTML = `<button class="chip" data-act="stview" data-id="div">Divisions</button>` + pw; return renderRatings(); }
  $("#subnav").innerHTML = (wide() ? `<button class="chip" data-act="stview" data-id="div" aria-pressed="true">AFC · NFC</button>` : D.standings.map(c => `<button class="chip" data-conf="${esc(c.name)}" aria-pressed="${c.name === S.conf}">${esc(c.name)}</button>`).join("")) + pw;
  $("#view").innerHTML = tmBar() + tmBody();
}
function liveChip(id) {
  const w = D.weeks[D.week - 1]; const g = w && (w.games || []).find(x => x.state === "in" && (x.home.id === id || x.away.id === id)); if (!g) return "";
  const me = g.home.id === id ? g.home : g.away, op = g.home.id === id ? g.away : g.home;
  return `<span class="lvchip" title="Playing now">${liveTag} ${esc(me.score)}-${esc(op.score)}</span>`;
}
/* standings tables are wider than a phone: size the team column so the screen edge falls right after Diff
   (the rest is a swipe away), or so the whole table fits when there's room. Never a column cut in half. */
const STDW = { "c-n": 30, "c-pct": 52, "c-strk": 48, "c-pt": 44, "c-rec": 54, "c-sos": 66 };
function fitStd(root = document) {
  root.querySelectorAll("table.std").forEach(t => {
    const wrap = t.parentElement, W = wrap && wrap.clientWidth; if (!W) return;
    const cols = [...t.querySelectorAll("col")].slice(1), w = cols.map(c => STDW[c.className] || 44);
    const diffAt = cols.map(c => c.className).lastIndexOf("c-pct", cols.findIndex(c => c.className === "c-strk"));
    const sum = n => w.slice(0, n).reduce((a, b) => a + b, 0), all = sum(w.length);
    // the whole table if it fits, else end the view after Diff, else after Pct (narrow phones)
    const fit = [all, sum(diffAt + 1), sum(diffAt)].find(x => W - x >= 140), team = fit != null ? W - fit : 140;
    const c0 = t.querySelector("col.c-team"); if (c0) c0.style.width = team + "px";
    t.style.minWidth = team + all + "px";
  });
}
if (window.MutationObserver) { const v = document.getElementById("view"); if (v) new MutationObserver(() => { if (v.querySelector("table.std")) fitStd(v); }).observe(v, { childList: true, subtree: true }); }
addEventListener("resize", () => fitStd());
function confHTML(conf, past) {
  const SOSC = D.live && !D.past && !past ? sosLeft() : null;   // hardest remaining schedules in red, easiest in green
  const sign = v => { const n = parseInt(v); return isNaN(n) ? "" : n > 0 ? "pos" : n < 0 ? "neg" : ""; };
  const hasT = conf.divs.some(d => d.rows.some(r => +r.t));   // the same columns in every division, so they line up
  const cols = `<colgroup><col class="c-team">${"<col class=\"c-n\">".repeat(hasT ? 3 : 2)}<col class="c-pct"><col class="c-pct"><col class="c-strk"><col class="c-pt"><col class="c-pt"><col class="c-rec"><col class="c-rec"><col class="c-rec">${SOSC ? '<col class="c-sos">' : ""}</colgroup>`, tw = 158 + 30 * (hasT ? 3 : 2) + 52 * 2 + 48 + 44 * 2 + 54 * 3 + (SOSC ? 66 : 0);
  return `<h2 class="sect-h">${esc(conf.name)} ${past ? `after week ${esc(S.stWeek)}` : "standings"} · badge = playoff seed</h2><div class="sgrid">${conf.divs.map(d => `
    <div class="card div"><h3>${esc(d.name.replace(/^(AFC|NFC) /, ""))}</h3><div class="scroll-x" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="std" style="min-width:${tw}px">${cols}
      <thead><tr><th>Team</th><th>W</th><th>L</th>${hasT ? "<th>T</th>" : ""}<th>Pct</th><th>Diff</th><th>Strk</th><th>PF</th><th>PA</th><th>Home</th><th>Road</th><th>Div</th>${SOSC ? '<th title="Strength of remaining schedule, 1 = hardest">SOS left</th>' : ""}</tr></thead>
      <tbody>${d.rows.map(r => `<tr data-tid="${esc(r.id)}"${isMine(r.id) ? ' class="mine"' : ""}><td><button class="tcell tlink" data-act="team" data-id="${esc(r.id)}"><span class="tlg">${logo(r.id)}${+r.seed && +r.seed <= 7 ? `<i class="sdb" aria-label="playoff seed ${esc(r.seed)}">${esc(r.seed)}</i>` : ""}</span><span class="tnm"><b>${esc(r.name)}${isMine(r.id) ? '<span class="mystar">★</span>' : ""}</b>${past ? "" : liveChip(r.id)}</span></button></td><td>${esc(r.w)}</td><td>${esc(r.l)}</td>${hasT ? `<td>${esc(r.t || 0)}</td>` : ""}<td>${esc(r.pct)}</td><td class="${sign(r.diff)}">${esc(r.diff)}</td><td>${esc(r.strk)}</td><td>${esc(r.pf)}</td><td>${esc(r.pa)}</td><td>${esc(r.home)}</td><td>${esc(r.road)}</td><td>${esc(r.div)}</td>${SOSC ? `<td class="${SOSC.rank[r.id] <= 8 ? "neg" : SOSC.rank[r.id] >= 25 ? "pos" : ""}">${SOSC.rank[r.id] ? ordinal(SOSC.rank[r.id]) : "–"}</td>` : ""}</tr>`).join("")}</tbody>
    </table></div></div>`).join("")}</div><p class="note">Swipe a table sideways for points, home/road and division records.</p>`;
}

/* ---------- leaders ---------- */
function renderLeaders() {
  if (lazyTab("leaders")) { $("#subnav").innerHTML = ""; return; }
  $("#subnav").innerHTML = D.leaders.map((c, i) => `<button class="chip" data-lcat="${i}" aria-pressed="${i === S.lcat}">${esc(c.label.replace("Quarterback Rating", "QB Rating").replace("Total ", ""))}</button>`).join("");
  centerChip($("#subnav"));
  const c = D.leaders[S.lcat] || D.leaders[0]; if (!c) { $("#view").innerHTML = `<p class="empty">No leaders yet.</p>`; return; }
  const [top, ...rest] = c.rows;
  const unit = c.label.replace(/^(Passing|Rushing|Receiving|Total|Quarterback) /, "");
  $("#view").innerHTML = panes(`<h2 class="sect-h">${esc(D.season)} season · ${esc(c.label)}</h2>
    <section class="lhero" style="background:linear-gradient(120deg, ${deep(top.team)}, ${deep(top.team)} 55%, rgba(0,0,0,.55)), ${deep(top.team)}">
      ${headshot(top.id, top.name, top.team)}
      <div><div class="rk">League leader · ${esc(abbr(top.team))}${top.pos ? " · " + esc(top.pos) : ""}</div><div class="nm">${esc(top.name)}</div><div class="vl num">${esc(top.val)}<small>${esc(unit)}</small></div></div>
    </section>`, `${wide() ? `<h2 class="sect-h">Top 10</h2>` : ""}<div class="llist">${rest.map((r, i) => `<div class="lrow"><span class="r">${i + 2}</span>${headshot(r.id, r.name, r.team)}<div class="pl"><div class="txt"><b>${esc(r.name)}</b><span>${esc(abbr(r.team))}${r.pos ? " · " + esc(r.pos) : ""}</span></div></div><span class="v num">${esc(r.val)}</span></div>`).join("")}</div>`);
}

/* ---------- news ---------- */
// a team's stories (tagged with 1-3 teams), newest first, then league roundups that mention it: shared by News and Home
function teamNews(team) {
  return cached("tnews-" + team, 5 * 60e3, async () => { const l = X.news(await getJSON(`${API}/news?team=${encodeURIComponent(team)}&limit=24`)); const t = n => Date.parse(n.pub) || 0, byNew = (a, b) => t(b) - t(a);
    return [...l.filter(n => n.nteams <= 3).sort(byNew), ...l.filter(n => n.nteams > 3).sort(byNew).map(n => Object.assign({}, n, { league: true }))]; });
}
function renderNews() {
  if (lazyTab("news")) return;
  // favorite teams first (the first one is the default), then league-wide headlines
  const favs = D.live ? PREF.my.filter(id => D.teams[id]) : [];
  if (S.newsTeam == null || (S.newsTeam !== "all" && !D.teams[S.newsTeam])) S.newsTeam = favs[0] || "all";
  // any other team picked from the list gets its own chip until you switch away
  const shown = [...favs, ...(S.newsTeam !== "all" && !favs.includes(S.newsTeam) ? [S.newsTeam] : [])];
  const allTeams = Object.keys(D.teams).filter(id => D.teams[id] && D.live).sort((a, b) => (D.teams[a].full || tName(a)) < (D.teams[b].full || tName(b)) ? -1 : 1);
  const picker = allTeams.length ? `<label class="chip nsel">Teams ▾<select data-newspick aria-label="Show news for any team"><option value="">Choose a team</option>${allTeams.map(id => `<option value="${esc(id)}"${S.newsTeam === id ? " selected" : ""}>${esc(D.teams[id].full || tName(id))}</option>`).join("")}</select></label>` : "";
  $("#subnav").innerHTML = picker + shown.map(id => `<button class="chip nchip" data-act="newsteam" data-id="${esc(id)}" aria-pressed="${S.newsTeam === id}">${logo(id)}${esc(tName(id))}</button>`).join("") +
    `<button class="chip" data-act="newsteam" data-id="all" aria-pressed="${S.newsTeam === "all"}">Latest headlines</button>`;
  let list = D.news;
  if (S.newsTeam !== "all") {
    const team = S.newsTeam, key = "tnews-" + team, c = CACHE.get(ckey(key));
    if (!c || Date.now() - c.at > 5 * 60e3) {
      teamNews(team)
        .then(() => { if ($("#view").dataset.tab === "news" && S.newsTeam === team) renderNews(); })
        .catch(() => { if (!c && $("#view").dataset.tab === "news" && S.newsTeam === team) $("#view").innerHTML = `<p class="empty">Couldn't load ${esc(tName(team))} news. <button class="cal" data-act="newsteam" data-id="all">Show latest headlines</button></p>`; });
      if (!c) { $("#view").innerHTML = spinner(`Loading ${tName(team)} news…`); return; }
    }
    list = c.data || [];
  }
  const card = n => {
    const u = safeUrl(n.link); const tag = u ? "a" : "div";
    return `<${tag} class="news" ${u ? `href="${esc(u)}" target="_blank" rel="noopener"` : ""}>${n.img ? `<img src="${esc(D.live ? (safeUrl(n.imgUrl) || "") : "news/" + n.id + ".jpg")}" alt="" loading="lazy" onerror="this.remove()">` : ""}<div class="b"><small>${esc(n.type === "Media" ? "Video" : "Story")} · ${esc(ago(n.pub))}</small><h3>${esc(n.headline)}</h3>${n.desc ? `<p>${esc(n.desc)}</p>` : ""}</div></${tag}>`;
  };
  // a team's own stories first (newest first), then league roundups under their own heading
  const col = list => `<div class="ngrid">${list.map((n, i) => (n.league && !(list[i - 1] || {}).league ? `<div class="qh nleague">Around the league</div>` : "") + card(n)).join("")}</div>`;
  $("#view").innerHTML = (list.length ? (wide() ? panes(col(list.filter((_, i) => i % 2 === 0)), col(list.filter((_, i) => i % 2 === 1)), true) : col(list)) : `<p class="empty">No stories right now.</p>`) + `<p class="note">Stories open on ESPN.com.</p>`;
}

/* ---------- events ---------- */
document.addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.dataset.week) { S.week = +t.dataset.week; $("#view").dataset.tab = "scores"; renderScores(); SCR().scrollTop = 0; if (wide()) { S.sel = defaultSel(S.week); if (S.sel) openGame(S.sel); markSel(); } }
  else if (t.dataset.game) { const hsh = "#game-" + t.dataset.game;
    // on the open Duo, picking a game from Home or the scoreboard just changes what the right screen shows
    if (wide() && S.tab === "scores" && (navDepth() === 0 || /^#game-/.test(location.hash)) && !/^#(team|player|settings|search|pickem|compare|tcmp)/.test(location.hash)) { if (/^#game-/.test(location.hash)) S.stack.pop(); goReplace(hsh); } else go(hsh); }
  else if (t.hasAttribute("data-close")) goBack();
  else if (t.dataset.conf) { S.conf = t.dataset.conf; save(); renderStandings(); }
  else if (t.dataset.lcat) { S.lcat = +t.dataset.lcat; save(); renderLeaders(); }
  else if (t.dataset.gtab) { S.gtab = t.dataset.gtab; const id = $("#sheet").dataset.game; const [g] = findGame(id); $("#sheet").querySelectorAll("[data-gtab]").forEach(b => b.setAttribute("aria-pressed", String(b === t))); renderGameBody(g, D.summaries[id]); }
  else if (t.dataset.boxteam) { S.boxTeam = +t.dataset.boxteam; const id = $("#sheet").dataset.game; const [g] = findGame(id); renderGameBody(g, D.summaries[id]); }
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#sheet").hidden) goBack(); });
document.addEventListener("change", e => { const t = e.target; if (t.matches && t.matches("select[data-newspick]") && t.value) { S.newsTeam = t.value; renderNews(); SCR().scrollTop = 0; }
  if (t.matches && t.matches("select[data-pcseason]")) { S.pcardSeason = +t.value; rerender(); }
  if (t.matches && t.matches("select[data-ratcmp]")) { S.ratCmp = S.ratCmp || {}; S.ratCmp[t.dataset.ratcmp] = t.value || null; const sh = $("#sheet"), tp = sh.scrollTop; openTeam(t.dataset.ratcmp); sh.scrollTop = tp; } });
document.addEventListener("click", e => {
  const t = e.target.closest("[data-act]"); if (!t || !D) return;
  const a = t.dataset.act, id = t.dataset.id;
  if (a === "team") go("#team-" + id);
  else if (a === "tcmpgo") { const nx = teamNow(id).next, R0 = ovrPeek(), near = R0 && R0.by[id] ? R0.order[Math.max(0, R0.by[id].rank - (R0.by[id].rank === 1 ? 0 : 2))] : null; const B = nx ? oppOf(nx, id).id : (near && near !== id ? near : Object.keys(D.teams).find(t => t !== id)); go(`#tcmp-${id}-${B}`); }
  else if (a === "favedit") { S.favEdit = !S.favEdit; openSettings(); }
  else if (a === "hub") { if (id) S.hubTeam = id; S.allScores = false; S.gameday = false; if (location.hash === "#scores" || !location.hash) { rerender(); SCR().scrollTop = 0; if (wide()) { S.sel = defaultSel(S.week); if (S.sel) openGame(S.sel); markSel(); } } else goRoot("#scores"); }
  else if (a === "allscores" || a === "homeview") { S.allScores = a === "allscores"; S.gameday = false; $("#subnav").dataset.kind = ""; rerender(); SCR().scrollTop = 0; requestAnimationFrame(() => centerChip($("#subnav"))); }
  else if (a === "homewk") { S.week = +id; rerender(); const g = teamGameIn(D.weeks.find(w => w.week === S.week), homeTeam()); if (wide() && g) { S.sel = g.id; openGame(g.id); markSel(); } }
  else if (a === "goteamtab") { S.teamTabNext = { id, tab: t.dataset.tab, at: Date.now(), inj: t.dataset.tab === "roster" }; go("#team-" + id); }
  else if (a === "newsfor") { S.newsTeam = id; goRoot("#news"); }
  else if (a === "gopo") { S.poSeg = id; S.poSegChosen = true; goRoot("#playoffs"); }
  else if (a === "recclear") { lsPut(RECKEY, []); const el = $("#sres"); if (el) el.innerHTML = searchHome(); }
  else if (a === "ovrhow") { const d = $("#ovrhow"); if (d) { d.open = true; d.scrollIntoView({ behavior: "smooth", block: "start" }); } }
  else if (a === "rteam") { S.teamTabNext = { id, tab: "ratings", at: Date.now() }; go("#team-" + id); }
  else if (a === "player") go("#player-" + id);
  else if (a === "pickcmp") { const other = S.cmpFor; S.cmpFor = null; const pair = S.cmpSlot === "a" ? [id, other] : [other, id]; goReplace("#compare-" + pair.join("-")); }
  else if (a === "game") go("#game-" + id);
  else if (a === "search" || a === "settings" || a === "myteams") go("#" + (a === "myteams" ? "settings" : a));
  else if (a === "theme") { PREF.theme = id; savePref(); applyTheme(); rerender(); }
  else if (a === "resetpicks") { PICKS = {}; savePicks(); toast("Predictor picks cleared"); }
  else if (a === "resetall") { if (t.dataset.armed) { try { Object.keys(localStorage).filter(k => k.startsWith("sideline")).forEach(k => localStorage.removeItem(k)); } catch (e) {} goRoot("#scores"); location.reload(); } else { t.dataset.armed = "1"; t.textContent = "Tap again to reset everything"; } }
  else if (a === "mine") { toggleMine(id); rerender(); }
  else if (a === "poseg") { S.poSeg = id; rerender(); }
  else if (a === "stseg") { S.stSeg = id; rerender(); }
  else if (a === "pstat") { S.pstat = id; rerender(); }
  else if (a === "tstat") { S.tstat = id; rerender(); }
  else if (a === "fppr") { S.fppr = +id; rerender(); }
  else if (a === "fpos") { S.fpos = id; rerender(); }
  else if (a === "teamtab") { S.teamTab = id; rerender(); }
  else if (a === "mtab") { S.mtab = id; const sh = $("#sheet"), mm = (sh.dataset.key || "").match(/^tcmp-(\d+)-(\d+)$/); if (mm) { const tp = sh.scrollTop; openTeamCompare(mm[1], mm[2]); sh.scrollTop = tp; } else { const gid = sh.dataset.game; const [g] = findGame(gid); if (g) renderGameBody(g, D.summaries[gid]); } }
  else if (a === "rosinj") { S.rosterInj = id === "inj"; S.rosterDepth = id === "depth"; rerender(); }
  else if (a === "pltab") { S.plTab = id; rerender(); }
  else if (a === "pick") { const p = getPicks(); if (p[id] === t.dataset.team) delete p[id]; else p[id] = t.dataset.team; savePicks(); rerender(); }
  else if (a === "pwk") { S.pwk = +id; rerender(); }
  else if (a === "stview") { S.stView = id; rerender(); }
  else if (a === "season") viewSeason(id).catch(() => toast("Couldn't load that season"));
  else if (a === "compare") { S.cmpFor = id; S.cmpSlot = t.dataset.slot || "b"; go("#search"); }
  else if (a === "drround") { S.drRound = +id; if (S.poSeg !== "draft") S.poSeg = "draft"; rerender(); }
  else if (a === "pkset1") { const [g] = findGame(id); if (!g || g.state !== "pre") return; const PE = lsJSON(PEKEY(), {}); if (PE[id] === t.dataset.team) delete PE[id]; else PE[id] = t.dataset.team; lsPut(PEKEY(), PE); renderGameBody(g, D.summaries[id]); }
  else if (a === "reveal") { reveal(id); $("#view").dataset.tab = ""; const [g] = findGame(id); if (g && !$("#sheet").hidden && $("#sheet").dataset.game === id) { openGame(id); if (wide()) rerender(); } else rerender(); }
  else if (a === "aisim") runAISim();
  else if (a === "aiundo") { if (S.aiUndo) { const p = getPicks(); for (const k of Object.keys(p)) delete p[k]; Object.assign(p, S.aiUndo); savePicks(); S.aiUndo = null; S.aiRes = null; toast("Your picks are back"); rerender(); } }
  else if (a === "aiclose") { S.aiRes = null; rerender(); }
  else if (a === "injscope") { S.injScope = id; rerender(); }
  else if (a === "picproj") { S.picProj = id === "proj"; softRerender(); }
  else if (a === "playsmode") { S.playsMode = id; const gid = $("#sheet").dataset.game; const [g] = findGame(gid); if (g) renderGameBody(g, D.summaries[gid]); }
  else if (a === "injstart") { S.injStarters = !S.injStarters; rerender(); }
  else if (a === "sharegame") shareGame(id).catch(() => toast("Couldn't share"));
  else if (a === "sharerating") shareRating(id).catch(() => toast("Couldn't share"));
  else if (a === "pushtest") pushSync(true).then(() => toast("Test alert sent")).catch(() => toast("Couldn't reach the notification service"));
  else if (a === "pcard") { S.pcard = { id }; S.pcardSeason = null; rerender(); }
  else if (a === "pcardlead") { S.pcard = null; S.pcardSeason = null; rerender(); }
  else if (a === "pcardtoggle") { S.pcardOpen = !S.pcardOpen; rerender(); }
  else if (a === "pickem") { S.pkWeek = +id || null; go("#pickem"); }
  else if (a === "pkwk") { S.pkWeek = +id; openPickem(); $("#sheet").scrollTop = 0; }
  else if (a === "pkset") { const [g] = findGame(id); if (!g || g.state !== "pre") { toast("That game has started; picks are locked"); openPickem(); return; } const PE = lsJSON(PEKEY(), {}); if (PE[id] === t.dataset.team) delete PE[id]; else PE[id] = t.dataset.team; lsPut(PEKEY(), PE); if ($("#sheet").dataset.key === "pickem" && !$("#sheet").hidden) { const sc = $("#sheet").scrollTop; openPickem(); $("#sheet").scrollTop = sc; } else rerender(); }
  else if (a === "pkcopy" || a === "pkfav" || a === "pkclear") { const w = D.weeks.find(x => x.type === 2 && x.num === +id); const PE = lsJSON(PEKEY(), {}), R = ovrPeek(); for (const g of (w && w.games) || []) { if (g.state !== "pre") continue; if (a === "pkclear") delete PE[g.id]; else { const pick = a === "pkcopy" ? (slPick(g, R) || {}).id : favFromOdds(g); if (pick) PE[g.id] = pick; } } lsPut(PEKEY(), PE); const sc = $("#sheet").scrollTop; openPickem(); $("#sheet").scrollTop = sc; }
  else if (a === "reloadapp") { saveSnap(); setTimeout(() => location.reload(), 300); }
  else if (a === "dismissver") { const b = $("#newver"); if (b) b.remove(); }
  else if (a === "newsteam") { S.newsTeam = id; renderNews(); SCR().scrollTop = 0; }
  else if (a === "poseg") { S.poSegChosen = true; }
  if (a === "pmview") { S.pmView = id; try { localStorage.setItem("sideline-pmview", id); } catch (e) {} rerender(); SCR().scrollTop = 0; }
  else if (a === "pmsim") { const p = getPicks(), gs = seasonGames(), R = teamRatings(gs); for (const g of gs) if (g.state !== "post" && !p[g.id]) p[g.id] = Math.random() < homeWinProb(g, R) ? g.home.id : g.away.id; savePicks(); toast("Random sim: filled every unpicked game"); rerender(); }
  else if (a === "bpick") { const B = getBracket(); if (B[id] === t.dataset.team) delete B[id]; else B[id] = t.dataset.team; saveBracket(); rerender(); }
  else if (a === "bfill" || a === "bsim") { const gs = seasonGames(), picks = getPicks(); const P = playoffPicture(g => g.state === "post" ? actualWinner(g) : (picks[g.id] || null), gs); BRACKET = {}; bracketAuto(P, a === "bfill" ? "seed" : "sim"); rerender(); }
  else if (a === "bclear") { BRACKET = {}; saveBracket(); rerender(); }
  else if (a === "pickfav" || a === "clearwk") { const p = getPicks(), gs = seasonGames(), R0 = buildRecords(gs, teamMeta(), actualWinner); for (const g of gs) if (g.state !== "post" && g.wk === S.pwk) { if (a === "pickfav") p[g.id] = favoriteOf(g, R0); else delete p[g.id]; } savePicks(); rerender(); }
  else if (a === "clearpicks") { PICKS = {}; savePicks(); rerender(); toast("Cleared your picks"); }
  else if (a === "ics") downloadICS(id);
  else if (a === "gameday") { S.gameday = !S.gameday; S.gdPin = null; SCR().scrollTop = 0; $("#subnav").dataset.kind = ""; rerender(); requestAnimationFrame(() => centerChip($("#subnav"))); }
  else if (a === "gdauto") { S.gdPin = null; rerender(); }
});
document.addEventListener("change", e => {
  const t = e.target; if (!D) return;
  if (t.id === "winout" && t.value) { const p = getPicks(); let n = 0; for (const g of seasonGames()) if (g.state !== "post" && (g.home.id === t.value || g.away.id === t.value)) { p[g.id] = t.value; n++; } savePicks(); toast(`${tName(t.value)} win their last ${n}`); rerender(); }
  else if (t.id === "pteam") { S.pteam = t.value; rerender(); }
  else if (t.id === "ppos") { S.ppos = t.value; rerender(); }
  else if (t.id === "fwk") { S.fwk = +t.value; rerender(); }
  else if (t.id === "sound") { PREF.sound = t.checked; savePref(); if (t.checked) beep(); }
  else if (["flash", "odds", "h24", "teamBars", "heat", "slpick", "ovrCards", "badge"].includes(t.id)) { PREF[t.id] = t.checked; savePref(); rerender(); }
  else if (t.id === "seasonPick" && t.value) viewSeason(t.value).catch(() => toast("Couldn't load that season"));
  else if (t.id === "pushOn") { (t.checked ? pushOn() : pushOff()).finally(() => { if (!$("#sheet").hidden && $("#sheet").dataset.key === "settings") openSettings(); }); }
  else if (/^pp-/.test(t.id)) { PREF.pushPrefs = Object.assign(pushPrefs(), { [t.id.slice(3)]: t.checked }); savePref(); pushSync().then(() => toast("Saved")).catch(() => toast("Couldn't reach the notification service")); }
  else if (t.id === "spoil") { PREF.spoil = t.value; savePref(); toast(t.value === "off" ? "Spoiler mode off" : "Spoiler mode on"); rerender(); }
  else if (t.id === "cardInfo") { PREF.cardInfo = t.value; savePref(); rerender(); }
  else if (t.id === "startTab" || t.id === "refresh") { PREF[t.id] = t.value; savePref(); if (t.id === "refresh") liveSchedule(); toast("Saved"); }
});
document.addEventListener("input", e => { if (e.target.id === "q") { clearTimeout(searchTimer); const v = e.target.value; searchTimer = setTimeout(() => runSearch(v), 250); } });
/* fold / unfold: keep the header height in sync for the docked game pane, and re-lay out panes */
const topH = () => document.documentElement.style.setProperty("--top-h", Math.round($(".top").getBoundingClientRect().bottom) + "px");
new ResizeObserver(topH).observe($(".top"));
addEventListener("resize", topH);
mqWide.addEventListener("change", () => { if (!D) return; S.keepTabs = true; try { if (wide()) closeSheet(); route(); } finally { S.keepTabs = false; } });   // fold/unfold keeps the open screen on its tab
try { if (window.viewport && "onsegmentschange" in window.viewport) window.viewport.addEventListener("segmentschange", () => D && route()); } catch (e) {}
window.addEventListener("hashchange", () => { if (location.hash !== S.routedHash && !S.pendingRoot) route(); });   // popstate already routed history steps
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => D && route());

/* ---------- live mode: straight from ESPN when the page is allowed to reach it (on the phone, in Scriptable) ---------- */
const API = "https://site.api.espn.com/apis/site/v2/sports/football/nfl";
const IMG = "https://a.espncdn.com/combiner/i?img=";
const inflight = new Map();
async function getJSON(url, ms = 9000) {
  if (inflight.has(url)) return inflight.get(url);
  const p = (async () => {
    const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
    try { const r = await fetch(url, { signal: c.signal, cache: "no-store" }); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); }
    finally { clearTimeout(t); inflight.delete(url); }
  })();
  inflight.set(url, p); return p;
}
const X = {
  team(t) {
    const tm = t.team || {};
    return { id: tm.id, abbr: tm.abbreviation, name: tm.shortDisplayName || tm.name, full: tm.displayName, color: tm.color, alt: tm.alternateColor,
      score: t.score, record: ((t.records || [])[0] || {}).summary, lines: (t.linescores || []).map(l => Math.round(+l.value || 0)),
      winner: !!t.winner, ha: t.homeAway };
  },
  leaders(list) {
    return (list || []).filter(c => c.leaders && c.leaders.length).map(c => {
      const L = c.leaders[0], a = L.athlete || {};
      return { cat: c.shortDisplayName || c.displayName, name: a.displayName || a.fullName, short: a.shortName, id: a.id, val: L.displayValue, team: (L.team || {}).id || (a.team || {}).id };
    });
  },
  event(e) {
    const c = e.competitions[0], st = c.status || e.status, ty = st.type || {};
    const ts = c.competitors.map(X.team).sort((a, b) => (a.ha === "away" ? 0 : 1) - (b.ha === "away" ? 0 : 1));
    const odds = (c.odds || [])[0] || {}, sit = c.situation || {}, v = c.venue || {};
    return { id: e.id, date: e.date, name: e.shortName, state: ty.state, detail: ty.shortDetail, long: ty.detail, away: ts[0], home: ts[1],
      venue: v.fullName, city: (v.address || {}).city, tv: (c.broadcasts || []).flatMap(b => b.names || []).join(", "),
      odds: odds.details, ou: odds.overUnder, leaders: X.leaders(c.leaders), poss: sit.possession, down: sit.downDistanceText,
      redzone: sit.isRedZone, lastPlay: (sit.lastPlay || {}).text, yl: sit.yardLine, dist: sit.distance,
      wpH: ((sit.lastPlay || {}).probability || {}).homeWinPercentage, indoor: v.indoor, vstate: (v.address || {}).state, period: st.period };
  },
  games: sb => (sb.events || []).map(X.event).sort((a, b) => a.date < b.date ? -1 : 1),
  paras(html) {
    if (!html) return [];
    try {
      const doc = new DOMParser().parseFromString(html, "text/html");
      let ps = [...doc.querySelectorAll("p")].map(p => p.textContent.trim());
      if (!ps.length) ps = (doc.body.textContent || "").split(/\n\s*\n/).map(x => x.trim());
      return ps.filter(t => t.length > 40).slice(0, 6);
    } catch (e) { return []; }
  },
  summary(d, gid) {
    const box = d.boxscore || {}, keep = ["passing", "rushing", "receiving", "defensive", "interceptions", "kicking", "fumbles"];
    const out = { id: gid };
    out.teamStats = (box.teams || []).map(t => ({ id: t.team.id, stats: (t.statistics || []).map(s => [s.label || s.name, s.displayValue]) }));
    out.players = (box.players || []).map(t => ({ id: t.team.id, groups: (t.statistics || []).filter(g => keep.includes(g.name)).map(g => ({
      name: g.name, labels: g.labels || [], totals: g.totals,
      rows: (g.athletes || []).slice(0, 15).map(a => [a.athlete.id, a.athlete.displayName, a.athlete.jersey, a.stats || []]) })).filter(g => g.rows.length) }));
    out.leaders = (d.leaders || []).map(tl => ({ id: tl.team.id, items: (tl.leaders || []).filter(c => c.leaders && c.leaders.length).map(c => {
      const L = c.leaders[0], a = L.athlete || {}; return { cat: c.displayName, id: a.id, name: a.displayName, short: a.shortName, val: L.displayValue }; }) }));
    out.scoring = (d.scoringPlays || []).map(p => ({ q: (p.period || {}).number, clock: (p.clock || {}).displayValue, type: (p.type || {}).abbreviation || (p.type || {}).text,
      team: (p.team || {}).id, text: p.text, a: p.awayScore, h: p.homeScore }));
    const wp = d.winprobability || [];
    if (wp.length) { const step = Math.max(1, Math.floor(wp.length / 80)), pts = wp.filter((_, i) => i % step === 0); pts.push(wp[wp.length - 1]); out.wp = pts.map(x => +(+x.homeWinPercentage).toFixed(3));
      // each chart point's play, for the game flow scrubber: quarter, clock, score, text, team with the ball, yards to go for a touchdown
      const pp = {}; const dd0 = d.drives || {};
      for (const dv of [...(dd0.previous || []), dd0.current].filter(Boolean)) for (const p of dv.plays || []) pp[p.id] = [(p.period || {}).number || 0, (p.clock || {}).displayValue || "", p.awayScore, p.homeScore, String(p.text || "").slice(0, 140), ((p.end || {}).team || {}).id || ((dv.team || {}).id) || null, (p.end || {}).yardsToEndzone ?? null];
      let lastP = null; out.wpp = pts.map(x => (lastP = pp[x.playId] || lastP));
      if (!out.wpp.some(Boolean)) delete out.wpp; }
    // the plays that moved win probability the most (needs the play text, matched by play id)
    if (wp.length > 3) {
      const pm = {}; const dd = d.drives || {};
      for (const dv of [...(dd.previous || []), dd.current].filter(Boolean)) for (const p of dv.plays || []) pm[p.id] = { t: p.text, q: (p.period || {}).number, c: (p.clock || {}).displayValue, team: ((dv.team || {}).id) || null };
      out.swings = wp.map((x, i) => i ? { id: x.playId, d: +x.homeWinPercentage - +wp[i - 1].homeWinPercentage, after: +x.homeWinPercentage } : null).filter(x => x && pm[x.id] && pm[x.id].t)
        .sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 5).map(x => Object.assign({ d: +x.d.toFixed(3), after: +x.after.toFixed(3) }, pm[x.id]));
    }
    // highlight clips (MP4 on ESPN's video CDN)
    out.videos = (d.videos || []).map(v => { const L = v.links || {}, src = L.source || {}; return { t: v.headline, dur: v.duration, img: v.thumbnail, mp4: (src.HD && src.HD.href) || src.href, web: (L.web || {}).href }; }).filter(v => v.mp4).slice(0, 12);
    if (d.predictor) out.predictor = { home: (d.predictor.homeTeam || {}).gameProjection, away: (d.predictor.awayTeam || {}).gameProjection };
    const pc = (d.pickcenter || [])[0];
    if (pc) out.odds = { book: (pc.provider || {}).name, line: pc.details, ou: pc.overUnder, mlA: (pc.awayTeamOdds || {}).moneyLine, mlH: (pc.homeTeamOdds || {}).moneyLine };
    if (d.article) out.preview = { type: d.article.type, headline: d.article.headline, desc: d.article.description, body: PUBLIC ? [] : X.paras(d.article.story), link: (((d.article.links || {}).web || {}).href) || null };
    const gi = d.gameInfo || {}, w = gi.weather || {};
    out.weather = w.temperature != null ? `${w.temperature}° ${w.displayValue || ""}`.trim() : null;
    const cp = p => ({ t: p.text, dd: (p.start || {}).downDistanceText, q: (p.period || {}).number, c: (p.clock || {}).displayValue, s: !!p.scoringPlay, yl: (p.end || {}).yardLine, ylS: (p.start || {}).yardLine, ty: (p.type || {}).text || "" });
    const cd = x => x && ({ team: (x.team || {}).id, desc: x.description, res: x.displayResult, score: !!x.isScore, start: (x.start || {}).text, plays: (x.plays || []).map(cp),
      sc: (() => { const L = [...(x.plays || [])].reverse().find(p => p.awayScore != null); return L ? [L.awayScore, L.homeScore] : null; })() });
    const dr = d.drives || {}; out.drive = cd(dr.current); out.drives = (dr.previous || []).map(cd).reverse();
    if (out.drive && out.drives[0] && out.drives[0].plays.length === out.drive.plays.length && out.drives[0].desc === out.drive.desc) out.drives.shift();
    out.injuries = (d.injuries || []).map(t => ({ id: (t.team || {}).id, items: (t.injuries || []).map(i => ({ id: (i.athlete || {}).id, name: (i.athlete || {}).displayName, pos: ((i.athlete || {}).position || {}).abbreviation, status: i.status, type: (i.details || {}).type || "" })) }));
    out.officials = (gi.officials || []).slice().sort((a, b) => (a.order || 9) - (b.order || 9)).map(o => [(o.position || {}).displayName, o.displayName]);
    out.att = gi.attendance; const vn = gi.venue || {}; out.venueInfo = { city: (vn.address || {}).city, state: (vn.address || {}).state, grass: vn.grass };
    if (pc) { const L = (o, side, oc, k = "line") => (((o || {})[side] || {})[oc] || {})[k]; out.lines = { sAo: L(pc.pointSpread, "away", "open"), sAc: L(pc.pointSpread, "away", "close"), sHo: L(pc.pointSpread, "home", "open"), sHc: L(pc.pointSpread, "home", "close"), to: L(pc.total, "over", "open"), tc: L(pc.total, "over", "close"), mAo: L(pc.moneyline, "away", "open", "odds"), mAc: L(pc.moneyline, "away", "close", "odds"), mHo: L(pc.moneyline, "home", "open", "odds"), mHc: L(pc.moneyline, "home", "close", "odds") }; if (!Object.values(out.lines).some(Boolean)) delete out.lines; }
    out.ats = (d.againstTheSpread || []).map(t => ({ id: (t.team || {}).id, recs: (t.records || []).map(r => [r.type || r.displayName || "", r.summary || ""]) }));
    out.last5 = (d.lastFiveGames || []).map(t => ({ id: t.team.id, games: (t.events || []).map(g => ({ res: g.gameResult, score: g.score, opp: (g.opponent || {}).abbreviation, at: g.atVs })) }));
    return out;
  },
  standings(st) {
    return (st.children || []).map(conf => ({ name: conf.abbreviation || conf.name, divs: (conf.children || []).map(dv => {
      const rows = ((dv.standings || {}).entries || []).map(e => {
        const s = {}; for (const x of e.stats || []) { s[x.name] = x.displayValue; if (x.summary) s[x.type || x.name] = x.summary; }
        return { id: e.team.id, abbr: e.team.abbreviation, name: e.team.shortDisplayName, w: s.wins, l: s.losses, t: s.ties, pct: s.winPercent,
          pf: s.pointsFor, pa: s.pointsAgainst, diff: s.differential || s.pointDifferential, strk: s.streak, seed: s.playoffSeed,
          home: s.home || s.Home, road: s.road || s.Road, div: s.divisionRecord || s["vs. Div."] };
      });
      rows.sort((a, b) => (parseFloat(b.pct) || 0) - (parseFloat(a.pct) || 0) || (+b.w || 0) - (+a.w || 0));
      return { name: dv.name, rows };
    }) }));
  },
  leaderCats(ld) {
    const want = ["passingYards", "passingTouchdowns", "quarterbackRating", "rushingYards", "rushingTouchdowns", "receivingYards", "receptions", "receivingTouchdowns", "sacks", "totalTackles", "interceptions"];
    return ((ld.leaders || {}).categories || []).filter(c => want.includes(c.name)).map(c => ({ key: c.name, label: c.displayName,
      rows: (c.leaders || []).slice(0, 10).map(L => { const a = L.athlete || {}, tm = L.team || a.team || {};
        return { id: a.id, name: a.displayName, pos: (a.position || {}).abbreviation, team: tm.id, val: L.displayValue, num: L.value }; }) }))
      .sort((a, b) => want.indexOf(a.key) - want.indexOf(b.key));
  },
  news(nw) {
    return (nw.articles || []).map(a => {
      const img = ((a.images || []).find(i => i.url) || {}).url, link = ((a.links || {}).web || {}).href;
      return { id: String(a.id), headline: a.headline, desc: a.description, pub: a.published, by: a.byline, type: a.type, img: !!img, imgUrl: img, link: safeUrl(link), nteams: (a.categories || []).filter(c => c.type === "team").length };
    });
  },
  teams(tj) {
    const out = {};
    for (const x of (((tj.sports || [])[0] || {}).leagues || [{}])[0].teams || []) { const t = x.team; out[t.id] = { abbr: t.abbreviation, name: t.shortDisplayName, full: t.displayName, loc: t.location, color: t.color, alt: t.alternateColor }; }
    return out;
  }
};
async function loadTeams() {
  try { const c = JSON.parse(localStorage.getItem("sideline-teams") || "null"); if (c && Date.now() - c.at < 7 * 864e5 && Object.keys(c.teams).length >= 32) return c.teams; } catch (e) {}
  const teams = X.teams(await getJSON(API + "/teams"));
  try { localStorage.setItem("sideline-teams", JSON.stringify({ at: Date.now(), teams })); } catch (e) {}
  return teams;
}
const shortLabel = (type, e) => type === 2 ? "Wk " + e.value : type === 3 ? String(e.label).replace("Divisional Round", "Divisional").replace("Conference Championships", "Conf Champ") : type === 1 ? (+e.value === 1 ? "HOF" : "Pre " + (e.value - 1)) : e.label;
async function bootLive() {
  const [sb, teams] = await Promise.all([getJSON(API + "/scoreboard", 10000), loadTeams()]);
  const sType = (sb.season || {}).type, sNum = (sb.week || {}).number;
  const cal = (((sb.leagues || [])[0] || {}).calendar || []).filter(t => t && t.entries && t.entries.length && ([2, 3].includes(+t.value) || (+t.value === 1 && sType === 1)));
  const weeks = [];
  for (const t of cal) for (const e of t.entries) weeks.push({ week: weeks.length + 1, type: +t.value, num: +e.value, label: e.label, short: shortLabel(+t.value, e), games: null, at: 0 });
  if (!weeks.length) for (let i = 1; i <= 18; i++) weeks.push({ week: i, type: 2, num: i, label: "Week " + i, short: "Wk " + i, games: null, at: 0 });
  const cur = weeks.find(w => w.type === sType && w.num === sNum) || weeks[weeks.length - 1];
  cur.games = X.games(sb); cur.at = Date.now(); setTimeout(() => noteLines(cur.games), 0);
  return { live: true, updated: new Date().toISOString(), season: (sb.season || {}).year, seasonType: sType, week: cur.week, weeks, summaries: {}, standings: null, leaders: null, news: null, teams, heads: [] };
}
const LV = { fail: false, timer: null, at: { standings: 0, leaders: 0, news: 0 } };
async function ensureWeek(w, force) {
  if (!D.live || !w || (w.games && !force)) return false;
  const sb = await getJSON(`${API}/scoreboard?seasontype=${w.type}&week=${w.num}&dates=${D.season}`);
  w.games = X.games(sb); w.at = Date.now(); noteLines(w.games); return true;
}
async function ensureSummary(id) {
  if (!D.live) return false;
  const [g] = findGame(id); if (!g) return false;
  const sm = D.summaries[id], age = sm ? Date.now() - sm.at : Infinity;
  const ttl = g.state === "in" ? 12e3 : g.state === "pre" ? 10 * 60e3 : (sm && sm.state !== "post" ? 0 : Infinity);
  if (age < ttl) return false;
  const d = await getJSON(`${API}/summary?event=${id}`);
  D.summaries[id] = Object.assign(X.summary(d, id), { at: Date.now(), state: g.state });
  return true;
}
const TTL = { standings: 10 * 60e3, leaders: 15 * 60e3, news: 5 * 60e3 };
async function ensureTab(tab, force) {
  if (!D.live || !(tab in TTL)) return false;
  if (!force && D[tab] && Date.now() - LV.at[tab] < TTL[tab]) return false;
  if (tab === "standings") D.standings = X.standings(await getJSON(`https://site.api.espn.com/apis/v2/sports/football/nfl/standings?level=3&season=${D.season}`));
  if (tab === "leaders") D.leaders = X.leaderCats(await getJSON(`https://site.api.espn.com/apis/site/v3/sports/football/nfl/leaders?season=${D.season}&seasontype=2`));
  if (tab === "news") D.news = X.news(await getJSON(API + "/news?limit=18"));
  LV.at[tab] = Date.now(); return true;
}
const focusSel = el => { if (el.id) return "#" + CSS.escape(el.id); const ks = ["act", "id", "team", "game", "gtab", "week"].filter(k => el.dataset[k] != null); return ks.length ? ks.map(k => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join("") : null; };
function rerender() {
  const y = SCR().scrollTop, row = $("#subnav"), sx = row.scrollLeft, sh = $("#sheet"), st = sh.scrollTop;
  const pane = () => [...document.querySelectorAll("#view>.pane")], py = pane().map(p => p.scrollTop);   // the open Duo's sides scroll separately
  const kx = () => [...document.querySelectorAll("#view [data-keepx]")], px = kx().map(e => e.scrollLeft);   // sideways rows (Home's score ribbon) keep their place
  // keep focus on the same control through a redraw (VoiceOver and keyboards would otherwise jump to the top)
  const fa = document.activeElement, fsel = fa && fa !== document.body && fa.closest && fa.closest("#view, #sheet") ? focusSel(fa) : null;
  $("#view").dataset.tab = ""; route();
  row.scrollLeft = sx; SCR().scrollTop = y; sh.scrollTop = st;
  if (fsel && !document.activeElement.closest("#view, #sheet")) { const nf = document.querySelector(fsel); if (nf) nf.focus({ preventScroll: true }); }
  const now = pane(); if (now.length === py.length) now.forEach((p, i) => p.scrollTop = py[i]);
  const nx = kx(); if (nx.length === px.length) nx.forEach((e, i) => e.scrollLeft = px[i]);
  S.quietUntil = performance.now() + 60;   // a refresh of the same screen: no entrance animations
  if (typeof afterRefresh === "function") afterRefresh();
}
// the app's height: the real window height, measured again as the Duo opens, closes or rotates
// (iOS can report the old size for a moment, so it's re-checked shortly after each change)
// A Home Screen app fills the whole screen, but after coming back from the background iOS can report a
// window that's too short; then the screen's own size is used, so the tab bar still reaches the bottom.
// --app-gap is how far the app runs past the reported window, for things pinned to its bottom edge.
(() => { const solo = navigator.standalone === true || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
  const set = () => {
    const ih = Math.round(window.innerHeight || document.documentElement.clientHeight); if (ih < 200) return;
    let h = ih;
    if (solo && window.screen && screen.width && screen.height) {
      const w = window.innerWidth, full = Math.abs(w - screen.width) <= 2 ? screen.height : Math.abs(w - screen.height) <= 2 ? screen.width : 0;
      if (full > ih && full - ih <= 160) h = Math.round(full);
    }
    const r = document.documentElement.style; r.setProperty("--app-h", h + "px"); r.setProperty("--app-gap", (h - ih) + "px");
  };
  const later = () => { set(); requestAnimationFrame(set); setTimeout(set, 150); setTimeout(set, 500); setTimeout(set, 1200); };
  ["resize", "orientationchange", "pageshow", "focus"].forEach(ev => addEventListener(ev, later));
  if (window.visualViewport) visualViewport.addEventListener("resize", later);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) later(); });
  later(); })();
// how tall each side of the open Duo can be: the visible height between the header and the tab bar
(() => { const set = () => { const el = document.getElementById("scroller"); if (el) document.documentElement.style.setProperty("--scr-h", el.clientHeight + "px"); };
  const go = () => { set(); const el = document.getElementById("scroller"); if (el && window.ResizeObserver) new ResizeObserver(set).observe(el); else addEventListener("resize", set); };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", go) : go(); })();
const curWeek = () => D.weeks[D.week - 1];
function liveInterval() {
  const w = curWeek(), gs = (w && w.games) || [], now = Date.now();
  if (gs.some(g => g.state === "in")) return (+PREF.refresh || 15) * 1000;
  const dr = peek("draft-" + draftYear()); if (dr && dr.state === "in") return 20e3;
  if (gs.some(g => g.state === "pre" && Math.abs(new Date(g.date) - now) < 60 * 60e3)) return 60e3;
  return 5 * 60e3;
}
function liveSchedule(ms) { clearTimeout(LV.timer); if (D && D.live) LV.timer = setTimeout(liveTick, ms ?? liveInterval()); }
async function liveTick() {
  if (!D || !D.live) return;
  if (D.past) { stamp(); return; }
  if (document.hidden) return; // picked up again on return
  try {
    const sb = await getJSON(API + "/scoreboard");
    const w = D.weeks.find(x => x.type === (sb.season || {}).type && x.num === (sb.week || {}).number);
    if (w) { const before = {}; (w.games || []).forEach(g => before[g.id] = [g.away.score, g.home.score]); w.games = X.games(sb); w.at = Date.now(); noteLines(w.games); D.week = w.week; noteScores(before, w.games); }
    const jobs = [];
    const vis = D.weeks.find(x => x.week === S.week);
    if (vis && vis !== w && vis.games && vis.games.some(g => g.state === "in")) jobs.push(ensureWeek(vis, true));
    const sh = $("#sheet"); if (!sh.hidden && sh.dataset.game) jobs.push(ensureSummary(sh.dataset.game));
    if (($("#view").dataset.tab || "") === "playoffs" && S.poSeg === "draft") jobs.push(loadDraft());
    if (["stats", "standings"].includes($("#view").dataset.tab || "scores") || /^(player|team|game)-/.test(sh.dataset.key || "")) jobs.push(ensureLiveBoxes());
    const tab = $("#view").dataset.tab || "scores"; if (tab in TTL) jobs.push(ensureTab(tab));
    await Promise.allSettled(jobs);
    D.updated = new Date().toISOString(); LV.fail = false; D.fromSave = false;
    rerender(); saveSnap();
  } catch (e) { LV.fail = true; console.warn("refresh failed", e && e.message); }
  stamp(); liveSchedule();
}
let snapT = 0;
function saveSnap() {
  if (!D || !D.live || D.past || D.fromSave) return;
  clearTimeout(snapT);
  snapT = setTimeout(() => {
    const cw = curWeek(), sums = {};
    for (const g of (cw && cw.games) || []) if (D.summaries[g.id]) sums[g.id] = D.summaries[g.id];
    IDB.set("snap", { v: 1, at: Object.assign({}, LV.at), D: Object.assign({}, D, { summaries: sums }) }).catch(() => {});
  }, 1200);
}
function mergeSnap(fresh, old) {
  if (!old || old.season !== fresh.season) return fresh;
  for (const w of fresh.weeks) {
    const o = old.weeks.find(x => x.type === w.type && x.num === w.num);
    if (o && o.games && !w.games && o.games.every(g => g.state === "post")) { w.games = o.games; w.at = o.at; }   // finished weeks don't change
  }
  for (const k of ["standings", "leaders", "news"]) if (!fresh[k] && old[k]) fresh[k] = old[k];
  fresh.summaries = Object.assign({}, old.summaries, fresh.summaries);
  return fresh;
}
function liveResume() { if (D && D.live && Date.now() - Date.parse(D.updated) > 10e3) liveTick(); else liveSchedule(); }

