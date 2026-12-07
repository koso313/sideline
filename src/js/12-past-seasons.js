/* =====================================================================
   PAST SEASONS: swap the whole app onto an earlier season's data
   ===================================================================== */
let LIVE_D = null;
async function viewSeason(year) {
  year = +year;
  if (!LIVE_D) LIVE_D = D;
  if (!year || year === LIVE_D.season) { D = LIVE_D; S.week = D.week; S.stack = []; LV.at = { standings: 0, leaders: 0, news: 0 }; stamp(); goRoot("#" + (S.tab || "scores")); rerender(); liveSchedule(); toast("Back to the " + D.season + " season"); return; }
  toast(`Loading the ${year} season…`);
  const sb = await getJSON(`${API}/scoreboard?dates=${year}&seasontype=2&week=1`);
  const cal = (((sb.leagues || [])[0] || {}).calendar || []).filter(t => t && t.entries && t.entries.length && [2, 3].includes(+t.value));
  const weeks = [];
  for (const t of cal) for (const e of t.entries) weeks.push({ week: weeks.length + 1, type: +t.value, num: +e.value, label: e.label, short: shortLabel(+t.value, e), games: null, at: 0 });
  if (!weeks.length) for (let i = 1; i <= 17; i++) weeks.push({ week: i, type: 2, num: i, label: "Week " + i, short: "Wk " + i, games: null, at: 0 });
  weeks[0].games = X.games(sb); weeks[0].at = Date.now();
  const lastReg = weeks.filter(w => w.type === 2).slice(-1)[0];
  D = { live: true, past: true, updated: new Date().toISOString(), season: year, seasonType: 2, week: lastReg.week, weeks, summaries: {}, standings: null, leaders: null, news: LIVE_D.news, teams: LIVE_D.teams, heads: [] };
  LV.at = { standings: 0, leaders: 0, news: 0 };
  S.week = D.week; S.stack = []; S.pwk = null; S.fwk = null; if (S.poSeg === "predict") S.poSeg = "picture";
  stamp(); goRoot("#" + (S.tab || "scores")); rerender();
}
const seasonChoices = () => { const now = (LIVE_D || D).season, out = []; for (let y = now; y >= 2004; y--) out.push(y); return out; };


/* ---------- team playoff path: seed odds, division odds, what's left ---------- */
function outlookHTML(id) {
  if (!D.live) return liveOnly("Playoff path");
  const loaded = D.weeks.filter(w => w.type === 2).every(w => w.games) && D.standings;
  if (!loaded) { Promise.all([ensureStandings(), ensureSeason()]).then(() => softRerender()).catch(() => {}); return spinner("Loading the season…"); }
  const games = seasonGames(), sim = simPlayoffs(games, null, () => softRerender());
  const P = playoffPicture(actualWinner, games), conf = P.meta[id] && P.meta[id].conf;
  const R = teamRatings(games), recs = buildRecords(games, teamMeta(), actualWinner);
  const left = games.filter(g => g.state !== "post" && (g.home.id === id || g.away.id === id)).sort((a, b) => a.wk - b.wk);
  const pWin = g => { const ph = homeWinProb(g, R); return g.home.id === id ? ph : 1 - ph; };
  const exp = left.reduce((t, g) => t + pWin(g), 0), me = recs[id];
  // remaining strength of schedule: the same number the standings show
  const SOS = sosLeft(), sVal = SOS && SOS.v[id] != null ? SOS.v[id] : null, sRank = SOS ? SOS.rank[id] : null;
  const seedRow = sim ? sim.seed[id] : null, po = sim ? sim.po[id] : null, dv = sim ? sim.div[id] : null;
  const bars = seedRow ? [...seedRow, 1 - po].map((p, i) => { const lab = i < 7 ? `#${i + 1}` : "Out"; return `<div class="sbar"><span class="sbv">${p >= .005 ? Math.round(p * 100) + "%" : p > 0 ? "<1%" : "–"}</span><i style="height:${Math.max(2, p * 100)}%;background:${i < 4 ? tcolor(id) : i < 7 ? `color-mix(in srgb, ${tcolor(id)} 55%, var(--chip))` : "var(--faint)"}"></i><span class="sbl">${lab}</span></div>`; }).join("") : "";
  const cur = P[conf] ? P[conf].seeds.indexOf(id) + 1 : null;
  return `<div class="card"><h3>Playoff path</h3>
      <div class="kpis"><div class="kpi ${po == null ? "" : po >= .75 ? "h-g" : po >= .25 ? "h-y" : "h-r"}"><b class="num">${fmtP(po)}</b><span>Make the playoffs</span></div><div class="kpi"><b class="num">${fmtP(dv)}</b><span>Win the division</span></div>
      <div class="kpi"><b class="num">${(me.w + exp).toFixed(1)}–${(me.l + left.length - exp).toFixed(1)}</b><span>Projected record</span></div><div class="kpi"><b class="num">${cur ? "No. " + cur : "–"}</b><span>Seed if it ended today</span></div></div>
      ${bars ? `<div class="qh">Chance of each seed</div><div class="sbars">${bars}</div>` : spinner("Simulating the rest of the season…")}
      ${oddsChartHTML(id, () => softRerender())}
      <p class="pmeta">Based on simulating the rest of the season, with NFL tiebreakers. Seeds 1–4 go to division winners.</p></div>
    ${clinchTracker(id)}
    <div class="card"><h3>What's left · ${left.length} game${left.length === 1 ? "" : "s"}</h3>
      ${sVal != null ? `<p class="pmeta">${SOS.byRating ? `Remaining opponents average a ${sVal.toFixed(1)} rating` : `Remaining opponents win ${(sVal * 100).toFixed(1)}% of their games`}: the ${ordinal(sRank)} toughest schedule left.</p>` : ""}
      ${left.map(g => { const home = g.home.id === id, op = home ? g.away.id : g.home.id, p = pWin(g); return `<button class="srow" data-act="game" data-id="${esc(g.id)}"><span class="wk">W${g.wk}</span><span class="vs">${home ? "vs" : "@"}</span>${logo(op)}<b>${esc(tName(op))} <small class="rec">${esc(recStr(recs[op]))}</small></b><span class="pp ${p >= .6 ? "hi" : p <= .4 ? "lo" : "mid"}">${Math.round(p * 100)}%</span></button>`; }).join("") || `<p class="pmeta">Regular season complete.</p>`}
      ${left.length ? `<p class="pmeta">Win chance for each game, from the betting line where posted, otherwise both teams' scoring margins and home field.</p>` : ""}</div>`;
}


/* ---------- player comparison ---------- */
const STAT_LABEL = { "passing.completions": "Completions", "passing.passingAttempts": "Attempts", "passing.completionPct": "Completion %", "passing.passingYards": "Passing yards", "passing.yardsPerPassAttempt": "Yards per attempt", "passing.passingTouchdowns": "Passing TDs", "passing.interceptions": "Interceptions", "passing.sacks": "Sacks taken", "passing.QBRating": "Passer rating",
  "rushing.rushingAttempts": "Carries", "rushing.rushingYards": "Rushing yards", "rushing.yardsPerRushAttempt": "Yards per carry", "rushing.rushingTouchdowns": "Rushing TDs",
  "receiving.receptions": "Receptions", "receiving.receivingTargets": "Targets", "receiving.receivingYards": "Receiving yards", "receiving.yardsPerReception": "Yards per catch", "receiving.receivingTouchdowns": "Receiving TDs",
  "defensive.totalTackles": "Tackles", "defensive.soloTackles": "Solo tackles", "defensive.sacks": "Sacks", "defensive.tacklesForLoss": "Tackles for loss", "defensive.passesDefended": "Passes defended", "defensiveinterceptions.interceptions": "Interceptions" };
const STAT_ORDER = Object.keys(STAT_LABEL);
function playerSeason(id) {
  const ov = peek("athov-" + id) || {}, st = ov.statistics || {}, names = st.names || [], split = (st.splits || [])[0];
  const vals = {}; if (split) names.forEach((n, i) => { const k = groupKey(n, names), v = numOf(split.stats[i]); if (k && v != null) vals[k] = v; });
  const A = liveAdjust(id, vals), lg = peek("athlog-" + id);
  const gp = lg ? logTotals(lg).n + (BOX[id] && !(lg.events || {})[BOX[id].gid] ? 1 : 0) : null;
  let fpts = null;
  if (lg) { const L = logTotals(lg).vals, v = Object.assign({}, L); const b = BOX[id]; if (b && !(lg.events || {})[b.gid]) for (const k in b.s) v[k] = (v[k] || 0) + b.s[k];
    const g = k => v[k] || 0; fpts = g("passing.passingYards") / 25 + g("passing.passingTouchdowns") * 4 - g("passing.interceptions") * 2 + g("rushing.rushingYards") / 10 + g("rushing.rushingTouchdowns") * 6 + g("receiving.receptions") + g("receiving.receivingYards") / 10 + g("receiving.receivingTouchdowns") * 6; }
  const last = lg ? (() => { const ev = []; for (const s2 of lg.seasonTypes || []) if (/regular/i.test(s2.displayName || "")) for (const c of s2.categories || []) for (const e of c.events || []) ev.push(e); return ev.map(e => ({ e, m: (lg.events || {})[e.eventId] || {} })).sort((x, y) => (y.m.week || 0) - (x.m.week || 0)).slice(0, 5); })() : [];
  return { A, gp, fpts, names: lg ? lg.names || [] : [], last };
}
function openCompare(a, b) {
  const sh = showSheet("compare-" + a + "-" + b);
  const need = [a, b].flatMap(id => [["ath-" + id, `${WAPI}/athletes/${id}`, 60 * 60e3], ["athov-" + id, `${WAPI}/athletes/${id}/overview`, 10 * 60e3], ["athlog-" + id, `${WAPI}/athletes/${id}/gamelog`, 10 * 60e3]]).filter(([k]) => !peek(k));
  if (need.length) { sh.innerHTML = sheetBar("Compare") + `<div class="wrap">${spinner()}</div>`; Promise.all(need.map(([k, u, ttl]) => cached(k, ttl, () => getJSON(u)).catch(() => null))).then(() => { if (!sh.hidden && sh.dataset.key === "compare-" + a + "-" + b) openCompare(a, b); }); return; }
  BOX = boxLines(); if (recentGames().some(g => !D.summaries[g.id])) ensureLiveBoxes().then(ch => ch && softRerender()).catch(() => {});
  const bio = id => (peek("ath-" + id) || {}).athlete || {};
  const P = [a, b].map(id => Object.assign({ id, bio: bio(id) }, playerSeason(id)));
  const head = P.map((p, i) => { const tid = (p.bio.team || {}).id; return `<div class="cside" style="--pc:${deep(tid)}">${tid ? `<img class="clogo" src="${esc(logoSrc(tid))}" alt="">` : ""}${headshot(p.id, p.bio.displayName)}<b>${esc(p.bio.displayName || "")}</b><span>${esc((p.bio.position || {}).abbreviation || "")}${tid ? " · " + esc(abbr(tid)) : ""}</span><button class="chg" data-act="compare" data-id="${esc(P[1 - i].id)}" data-slot="${i ? "b" : "a"}">Change</button></div>`; }).join(`<span class="cvs">vs</span>`);
  const keys = STAT_ORDER.filter(k => P.some(p => p.A.vals[k] != null));
  const pg0 = posGroup((P[0].bio.position || {}).abbreviation), pg1 = posGroup((P[1].bio.position || {}).abbreviation);
  const cell = (p, k, v, perGame, pg) => { if (v == null) return `<span class="cv">–</span>`; const c = perGame ? heat(pg, k.split(".")[1], v) : ""; return `<span class="cv ${c ? "hc " + c : ""}">${fmtStat(k, v)}</span>`; };
  const row = (label, k, va, vb, perGame) => { const lowBetter = BADSTAT.has(k); const win = va == null || vb == null || va === vb ? 0 : (lowBetter ? va < vb : va > vb) ? 1 : 2;
    return `<div class="crow"><div class="${win === 1 ? "win" : ""}">${cell(P[0], k, va, perGame, pg0)}</div><em>${esc(label)}</em><div class="${win === 2 ? "win" : ""}">${cell(P[1], k, vb, perGame, pg1)}</div></div>`; };
  const season = keys.map(k => row(STAT_LABEL[k], k, P[0].A.vals[k], P[1].A.vals[k], false)).join("");
  const perGame = keys.filter(k => !isRate(k)).map(k => row(STAT_LABEL[k] + " / game", k, P[0].gp && P[0].A.vals[k] != null ? P[0].A.vals[k] / P[0].gp : null, P[1].gp && P[1].A.vals[k] != null ? P[1].A.vals[k] / P[1].gp : null, true)).join("");
  const fp = P.map(p => p.fpts != null && p.gp ? p.fpts / p.gp : null);
  const fpRow = `<div class="crow big"><div class="${fp[0] != null && fp[1] != null && fp[0] > fp[1] ? "win" : ""}"><span class="cv">${fp[0] != null ? fp[0].toFixed(1) : "–"}</span></div><em>Fantasy points per game (PPR)</em><div class="${fp[0] != null && fp[1] != null && fp[1] > fp[0] ? "win" : ""}"><span class="cv">${fp[1] != null ? fp[1].toFixed(1) : "–"}</span></div></div>`;
  const lastCol = p => p.last.map(({ e, m }) => { const nm = p.names; const g = k => { const i = nm.findIndex(n => groupKey(n, nm) === k); return i < 0 ? 0 : numOf(e.stats[i]) || 0; };
    const pts = g("passing.passingYards") / 25 + g("passing.passingTouchdowns") * 4 - g("passing.interceptions") * 2 + g("rushing.rushingYards") / 10 + g("rushing.rushingTouchdowns") * 6 + g("receiving.receptions") + g("receiving.receivingYards") / 10 + g("receiving.receivingTouchdowns") * 6;
    const pos = posGroup((p.bio.position || {}).abbreviation), fpos = pos === "DEF" || !pos ? "WR" : pos;
    return `<div class="lastg"><span>W${esc(m.week || "")} ${esc(m.atVs || "")} ${esc((m.opponent || {}).abbreviation || "")}</span><b class="fpts ${fantHeat(fpos, pts, 1)}">${pts.toFixed(1)}</b></div>`; }).join("") || `<p class="pmeta">No games yet.</p>`;
  sh.innerHTML = sheetBar("Compare") + `<div class="wrap"><div class="chead">${head}</div>
    <div class="card"><h3>${esc(D.season)} season</h3>${fpRow}${season || `<p class="pmeta">No stats yet this season.</p>`}</div>
    ${perGame ? `<div class="card"><h3>Per game</h3><p class="pmeta">${P.map(p => `${esc(p.bio.shortName || p.bio.displayName || "")}: ${p.gp ?? "–"} games`).join(" · ")}. Colors show how each average would grade as a single game.</p>${perGame}</div>` : ""}
    <div class="card"><h3>Last 5 games · fantasy points</h3><div class="clast"><div>${lastCol(P[0])}</div><div>${lastCol(P[1])}</div></div></div>
    <p class="note">The better number in each row is highlighted. Totals include today's game when ESPN hasn't counted it yet.</p></div>`;
}

/* read-only hook for automated checks */
window.__sideline = { ovr: () => computeOVR(), asOf: n => standingsAsOf(n), lastDoneWeek: () => lastDoneWeek(), clinch: () => { CLINCH.key = ""; return clinchScenarios(); }, pages: () => PAGESTATE, playoffPicture: (...a) => playoffPicture(...a), actualWinner, seasonGames: () => seasonGames(), abbr: id => abbr(id), get D() { return D; } };
let searchTimer = null;
function openSearch() {
  const sh = showSheet("search");
  const mode = S.cmpFor ? "cmp" : "all";
  if (!sh.querySelector("#q") || sh.dataset.mode !== mode) {
    sh.dataset.mode = mode;
    sh.innerHTML = sheetBar(S.cmpFor ? "Compare with…" : "Search") + `<div class="wrap"><div class="card">${S.cmpFor ? `<p class="pmeta">Pick the player to compare.</p>` : ""}<input id="q" class="q" type="search" placeholder="${S.cmpFor ? "Search players" : "Search players and teams"}" autocomplete="off" enterkeyhint="search"><div id="sres">${S.cmpFor ? "" : searchHome()}</div></div></div>`;
    setTimeout(() => { const q = $("#q"); if (q) q.focus(); }, 60);
  }
}
async function runSearch(q) {
  const el = $("#sres"); if (!el) return;
  q = q.trim(); if (!q) { el.innerHTML = S.cmpFor ? "" : searchHome(); return; }
  const ql = q.toLowerCase();
  const teams = S.cmpFor ? [] : Object.keys(D.teams).filter(id => { const t = D.teams[id]; return [t.full, t.name, t.abbr, t.loc].some(x => String(x || "").toLowerCase().includes(ql)); });
  const tHTML = teams.map(id => `<button class="prow" data-act="team" data-id="${esc(id)}">${logo(id)}<div class="txt"><b>${esc(D.teams[id].full || tName(id))}</b><span>Team</span></div></button>`).join("");
  el.innerHTML = tHTML + (D.live && q.length >= 2 ? spinner("Searching players…") : "");
  if (!D.live || q.length < 2) return;
  try {
    const d = await getJSON(`https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(q)}&limit=15&mode=prefix&type=player&sport=football&league=nfl`);
    if (($("#q") || {}).value !== undefined && $("#q").value.trim() !== q) return;
    const pl = (d.items || []).filter(i => i.type === "player" && (i.league || "nfl") === "nfl");
    el.innerHTML = tHTML + (pl.length ? pl.map(p => { const tm = ((p.teamRelationships || [])[0] || {}).core || {}; return `<button class="prow" data-act="${S.cmpFor ? "pickcmp" : "player"}" data-id="${esc(p.id)}">${headshot(p.id, p.displayName, tm.id)}<div class="txt"><b>${esc(p.displayName)}</b><span>${esc(tm.displayName || "")}${p.position ? " · " + esc(p.position.abbreviation || p.position.displayName || p.position) : ""}${p.jersey ? " · #" + esc(p.jersey) : ""}</span></div></button>`; }).join("") : (teams.length ? "" : `<p class="empty">No matches.</p>`));
  } catch (e) { el.innerHTML = tHTML + `<p class="empty">Player search is unavailable right now.</p>`; }
}
/* score alerts */
const FLASH = new Map();
let audioCtx = null;
function beep() {
  if (!PREF.sound) return;
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = "triangle"; o.frequency.value = 880; g.gain.setValueAtTime(.0001, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(.25, audioCtx.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime + .45); o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + .5); } catch (e) {}
}
/* close games: within one score in the 4th quarter (or overtime), flagged once per game while the app is open */
function noteClose(games) {
  if (!D.live || D.past) return;
  const seen = lsJSON("sideline-close", {}), sh = $("#sheet");
  const g = games.find(g => g.state === "in" && +g.period >= 4 && Math.abs(+g.away.score - +g.home.score) <= 8 && !seen[g.id] && !spoilOn(g));
  if (!g) return;
  seen[g.id] = Date.now(); for (const k in seen) if (Date.now() - seen[k] > 7 * 864e5) delete seen[k]; lsPut("sideline-close", seen);
  if (!sh.hidden && sh.dataset.game === g.id) return;   // already watching it
  const old = $("#closealert"); if (old) old.remove();
  const b = document.createElement("button"); b.id = "closealert"; b.dataset.game = g.id;
  b.innerHTML = `<span class="cadot"></span><span><small>Close game · ${esc(+g.period > 4 ? "Overtime" : g.detail || "4th quarter")}</small><b>${esc(g.away.abbr)} ${esc(g.away.score)}, ${esc(g.home.abbr)} ${esc(g.home.score)}</b></span><em>Watch ›</em>`;
  document.body.appendChild(b); setTimeout(() => b.classList.add("on"), 30);
  const bye = () => { b.classList.remove("on"); setTimeout(() => b.remove(), 400); };
  b.addEventListener("click", bye); setTimeout(bye, 9000);
}
function noteScores(before, games) {
  noteClose(games);
  const changed = [];
  for (const g of games) { const b = before[g.id]; if (b && (b[0] !== g.away.score || b[1] !== g.home.score) && !spoilOn(g)) { FLASH.set(g.id, Date.now()); changed.push(g); } }   // spoiler mode: no pop-ups or sounds for hidden games
  if (changed.length) {
    S.scoreFX = changed.map(g => ({ id: g.id, before: before[g.id] }));   // animated after the screen redraws
    const g = changed[0], mine = changed.find(x => isMine(x.home.id) || isMine(x.away.id)) || g;
    toast(`Score: ${mine.away.abbr} ${mine.away.score}, ${mine.home.abbr} ${mine.home.score}${changed.length > 1 ? ` (+${changed.length - 1} more)` : ""}`);
    beep();
  }
}
let toastTimer = null;
function toast(msg) {
  let el = $("#toast"); if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = msg; el.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("on"), 4000);
}
/* Duo dual view: two live games, one per screen */
/* ---------- updating: the page asks Claude to pull fresh ESPN data and republish ---------- */
const TRIGGER = "";
const CCR = "Claude Code Remote";
const FRESH_MS = 3 * 60e3, AUTO_MS = 5 * 60e3, GIVE_UP_MS = 7 * 60e3;
const U = { busy: false, t0: 0, autos: 0, timer: null };
const lsGet = k => { try { return +localStorage.getItem(k) || 0; } catch (e) { return 0; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) {} };
const dataAge = () => Date.now() - Date.parse(D.updated);
const agoTxt = ms => { const m = Math.floor(ms / 60e3); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} hr ${m % 60} min ago`; };
let mcpP = null;
const getMcp = () => mcpP || (mcpP = (window.claude && window.claude.use ? window.claude.use("mcp").catch(() => null) : Promise.resolve(null)));
function stamp() {
  const w = D.weeks[D.week - 1] || {}; const lbl = w.label || "Week " + D.week;
  if (D.past) { $("#stamp").innerHTML = `<b>${esc(D.season)} season</b><br><button class="rf" data-act="season" data-id="live">Back to ${esc(LIVE_D.season)} ›</button>`; return; }
  if (D.live) {
    $("#stamp").innerHTML = `<b>${esc(D.season)} · ${esc(lbl)}</b><br><span class="dot${LV.fail ? " off" : LV.loading ? " wait" : ""}"></span><span id="agetxt">${liveStatus()}</span>`;
    return;
  }
  $("#stamp").innerHTML = `<b>${esc(D.season)} · ${esc(lbl)}</b><br><span id="agetxt">Updated ${esc(agoTxt(dataAge()))}</span><button class="rf" id="rf" ${U.busy ? "disabled" : ""}>${U.busy ? "Updating" : "Update"}</button>`;
}
const liveStatus = () => LV.loading ? "Updating… · saved " + esc(liveAgo()) : (LV.fail ? (D && D.fromSave ? "Offline · saved " : "Offline · ") : "Live · ") + esc(liveAgo());
const liveAgo = () => { const s = Math.max(0, Math.round(dataAge() / 1000)); return s < 60 ? s + "s ago" : agoTxt(dataAge()); };
function showUpd(kind, msg) {
  const el = $("#upd"); el.hidden = !kind; el.className = "upd" + (kind === "err" ? " err" : kind === "ok" ? " ok" : "");
  if (msg) $("#updmsg").textContent = msg;
  stamp();
}
function progress() {
  if (!U.busy) return;
  const el = Date.now() - U.t0;
  // a fresh Claude session usually takes 1.5–3 minutes end to end
  const pct = Math.min(94, 100 * (1 - Math.exp(-el / 70e3)));
  $("#updfill").style.width = pct.toFixed(1) + "%";
  $("#updmsg").textContent = el < 25e3 ? "Starting update…" : el < 100e3 ? "Pulling the latest from ESPN…" : el < 200e3 ? "Publishing new scores…" : "Almost there…";
  if (el > GIVE_UP_MS) { U.busy = false; showUpd("err", "The update is taking longer than usual. New scores will appear as soon as it lands; tap Update to try again."); return; }
  checkNewData();
}
async function checkNewData() {
  try {
    const r = await fetch("data.json?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) return;
    const d = await r.json();
    if (Date.parse(d.updated) > Date.parse(D.updated)) applyData(d, true);
  } catch (e) {}
}
function applyData(d, fresh) {
  D = d; heads.clear(); d.heads.forEach(h => heads.add(String(h)));
  if (!D.weeks.some(w => w.week === S.week)) S.week = d.week;
  if (fresh) {
    U.busy = false; showUpd("ok", "Scores updated");
    setTimeout(() => { if (!U.busy) $("#upd").hidden = true; }, 2500);
    const y = SCR().scrollTop, sh = $("#sheet"), st = sh.scrollTop;
    $("#view").dataset.tab = ""; route(); SCR().scrollTop = y; sh.scrollTop = st;
  }
  stamp();
}
async function watchRun(mcp) {
  const poll = async () => {
    if (!U.busy) return;
    try {
      const r = await mcp.callTool(CCR, "get_trigger", { trigger_id: TRIGGER }, { cache: false });
      const p = r && r.payload || {}; const lr = p.last_run || (p.trigger && p.trigger.last_run);
      if (lr && Date.parse(lr.fired_at) >= U.t0 - 90e3 && /FAIL|ERROR|CANCEL/i.test(String(lr.status || ""))) {
        U.busy = false; showUpd("err", "The update didn't finish. Tap Update to try again."); return;
      }
    } catch (e) {}
    setTimeout(poll, 10e3);
  };
  setTimeout(poll, 10e3);
}
async function requestUpdate(why) {
  if (U.busy || !D || PUBLIC || !TRIGGER) return;
  const mcp = await getMcp();
  if (!mcp) {
    if (why === "manual") showUpd("err", "Updating works when this page is open in the Claude app or on claude.ai.");
    return;
  }
  U.busy = true; U.t0 = Date.now(); lsSet("sideline-fire", U.t0);
  showUpd("run", "Starting update…"); progress();
  try {
    await mcp.callTool(CCR, "fire_trigger", { trigger_id: TRIGGER, text: "Started from the Sideline page (" + why + ")." }, { cache: false });
    watchRun(mcp);
  } catch (e) {
    const c = e && e.code;
    if (c === "server_unavailable" || c === "upstream_error" || c === "cancelled") { watchRun(mcp); return; } // may have started; keep watching
    U.busy = false;
    showUpd("err", ({
      approval_required: "Allow Sideline to use Claude Code Remote when Claude asks, then tap Update.",
      not_in_manifest: "Updates are turned off for this page. Turn on Claude Code Remote in this page's Permissions, then tap Update.",
      consent_required: "Allow Sideline to use Claude Code Remote, then tap Update.",
      server_not_connected: "Add the Claude Code Remote connector in claude.ai Settings → Connectors, then tap Update.",
      selection_required: "Choose which Claude Code Remote connector to use when Claude asks, then tap Update.",
      needs_reauth: "Reconnect Claude Code Remote in claude.ai Settings → Connectors, then tap Update.",
      blocked_by_policy: "Your organization's settings block this update.",
      tool_error: "The update job couldn't start: " + String(e.message || "").slice(0, 120),
      not_granted: "Updating isn't available in this view.",
      capability_disabled: "Updating isn't available in this view."
    })[c] || "Couldn't start the update. Tap Update to try again.");
  }
}
function maybeUpdate(why) {
  if (!D || D.live || U.busy || document.hidden) return;
  const sinceFire = Date.now() - lsGet("sideline-fire");
  if (dataAge() < FRESH_MS) return;
  if (sinceFire < FRESH_MS + 4 * 60e3 && sinceFire < dataAge()) {
    // an update started recently (e.g. before the page reloaded): show it instead of starting another
    U.busy = true; U.t0 = Date.now() - sinceFire; showUpd("run"); progress(); return;
  }
  const live = D.weeks[D.week - 1].games.some(g => g.state === "in");
  if (why === "auto") { if (!live || dataAge() < AUTO_MS || U.autos >= 12) return; U.autos++; }
  requestUpdate(why);
}
setInterval(() => {
  if (!D) return;
  if (D.live) { const a = $("#agetxt"); if (a) a.innerHTML = liveStatus(); return; }
  const a = $("#agetxt"); if (a) a.textContent = D.live ? (LV.fail ? "Offline · " : "Live · ") + "updated " + liveAgo() : "Updated " + agoTxt(dataAge());
  progress();
}, 5000);
setInterval(() => maybeUpdate("auto"), 60e3);
document.addEventListener("visibilitychange", () => { if (document.hidden) { saveSnap(); return; } if (D && D.live) { liveResume(); checkVersion(); } else maybeUpdate("resume"); });
addEventListener("pageshow", () => D && D.live && liveResume());
addEventListener("online", () => D && D.live && liveTick());
document.addEventListener("click", e => { if (e.target.closest("#rf")) requestUpdate("manual"); });

async function loadSaved() {
  const all = await IDB.all();
  for (const [k, v] of Object.entries(all)) if (k.startsWith("c:") && v && v.data !== undefined && !CACHE.has(k.slice(2))) CACHE.set(k.slice(2), v);
  return all.snap || null;
}
// Launch: show the last saved data as soon as it's read (the phone's storage can be slow on a cold start), then fetch
// fresh data. A failed fetch never blanks the screen while saved data exists; it keeps retrying, sooner when the
// network comes back or the app returns to the front.
let bootRun = null, bootT = null, savedP = null;
function useSaved(saved) {
  if (D != null || !(saved && saved.D && saved.D.live && saved.D.weeks)) return false;
  D = saved.D; D.fromSave = true; Object.assign(LV.at, saved.at || {}); LV.loading = !LV.fail;
  S.week = D.week; stamp(); $("#view").dataset.tab = ""; route();     // force a redraw over any message on screen
  return true;
}
function boot() { clearTimeout(bootT); return bootRun || (bootRun = bootOnce().finally(() => { bootRun = null; })); }
const bootLater = ms => { clearTimeout(bootT); bootT = setTimeout(boot, ms); };
async function bootOnce() {
  if (D == null) {
    savedP = savedP || loadSaved().catch(() => null);
    savedP.then(sv => { try { useSaved(sv); } catch (e) { console.error(e); } });   // whenever it arrives, if nothing better has
    await Promise.race([savedP, new Promise(r => setTimeout(r, 4000))]);
  }
  let fresh;
  try { fresh = await bootLive(); }
  catch (e) {
    if (D == null) { const sv = await Promise.race([savedP, new Promise(r => setTimeout(() => r(null), 1500))]); try { useSaved(sv); } catch (er) { console.error(er); } }
    LV.loading = false; LV.fail = true;
    if (D && D.fromSave) stamp();
    else if (D == null) { $("#view").dataset.tab = ""; $("#view").innerHTML = `<p class="empty">Couldn't reach ESPN. Check your connection; it will try again in a few seconds.</p>`; }
    bootLater(D ? 10e3 : 5e3);
    return;
  }
  const wasSaved = D && D.fromSave ? D : null, keepWeek = wasSaved && S.week !== wasSaved.week ? S.week : null;
  D = mergeSnap(fresh, wasSaved); LV.loading = false; LV.fail = false;
  S.week = keepWeek && D.weeks[keepWeek - 1] ? keepWeek : D.week;
  try { stamp(); $("#view").dataset.tab = ""; wasSaved ? rerender() : route(); } catch (e) { console.error(e); }   // a drawing bug isn't "offline"
  liveSchedule(); saveSnap();
}
const bootIfStuck = () => { if (!D || D.fromSave) boot(); };
addEventListener("online", bootIfStuck);
document.addEventListener("visibilitychange", () => { if (!document.hidden) bootIfStuck(); });

