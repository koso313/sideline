/* =====================================================================
   MY TEAM HUB, LIVE STRIP, CLINCHING SCENARIOS, SEARCH START PAGE
   ===================================================================== */

/* ---------- a favorite team's games, from the weeks loaded so far ---------- */
function teamGames(id) {
  return D.weeks.filter(w => w.games).flatMap(w => w.games.filter(g => g.home.id === id || g.away.id === id).map(g => Object.assign({ wkLabel: w.label }, g)))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}
function teamNow(id) {
  const gs = teamGames(id), out = { live: gs.find(g => g.state === "in"), next: gs.find(g => g.state === "pre"), last: [...gs].reverse().find(g => g.state === "post") };
  // the next game may be in a week that isn't loaded yet: fetch the next couple of weeks once
  if (!out.live && !out.next && D.live && !D.past && !teamNow.asked) {
    teamNow.asked = true;
    const after = D.weeks.slice(D.week).filter(w => !w.games).slice(0, 2);
    if (after.length) Promise.all(after.map(w => ensureWeek(w).catch(() => {}))).then(() => { if (($("#view").dataset.tab || "scores") === "scores" || $("#sheet").dataset.key === "hub") rerender(); });
  }
  return out;
}
const oppOf = (g, id) => g.home.id === id ? g.away : g.home;
const atVs = (g, id) => g.home.id === id ? "vs" : "at";
function resultTxt(g, id) {
  const me = g.home.id === id ? g.home : g.away, op = oppOf(g, id), a = +me.score, b = +op.score;
  return `${a > b ? "W" : a < b ? "L" : "T"} ${Math.max(a, b)}-${Math.min(a, b)} ${atVs(g, id)} ${op.abbr}`;
}

/* ---------- top of the scoreboard with no favorite team: a prompt to pick one (Home takes over once you do) ---------- */
function hubStrip() {
  if (!D.live || D.past || PREF.my.some(id => D.teams[id])) return "";
  return `<button class="hubrow empty" data-act="settings"><span>★</span><div class="txt"><b>Pick your team</b><span>Home turns into your team's page: its season week by week, next game, playoff chances, injuries and news.</span></div><i>›</i></button>`;
}

/* ---------- the My Team sections, shown on Home under the next game ---------- */
function teamSections(id, R, loaded, again) {
  const r = R && R.by[id];
  // playoff chances and this week's scenarios
  let odds = "";
  if (loaded && D.live) {
    const sim = simPlayoffs(seasonGames(), null, again);
    const sc = clinchScenarios()[id];
    const cell = (l, p, k) => `<div><b>${p == null ? "…" : fmtP(p)}${k ? oddsTrend(id, p, k) : ""}</b><span>${l}</span></div>`;
    odds = `<div class="card"><h3>Playoff chances</h3><div class="hubodds">${cell("Win division", sim && sim.div[id], "dv")}${cell("Win Super Bowl", sim && sim.rounds.champ[id])}</div>${sc ? scenarioHTML(id, sc) : ""}<button class="cal" data-act="goteamtab" data-id="${esc(id)}" data-tab="outlook">Odds by week and the full path ›</button></div>`;
  }
  // injured starters
  const inj = r ? `<div class="card"><h3>Injured starters<small>${r.inj.list.length ? "−" + r.inj.pts.toFixed(1) + " OVR" : "None"}</small></h3>${r.inj.list.length ? (() => { const all = injuryMap() || {}; return r.inj.list.map(p => injRow(Object.assign({}, all[p.id] || {}, { id: p.id, name: p.name, pos: p.pos, status: p.status, what: p.what || (all[p.id] || {}).what }), id, p)).join(""); })() : `<p class="pmeta">Every regular starter is available.</p>`}<button class="cal" data-act="goteamtab" data-id="${esc(id)}" data-tab="roster">Full injury report ›</button></div>` : "";
  // news
  const nk = "tnews-" + id, nc = CACHE.get(ckey(nk));
  if (D.live && (!nc || Date.now() - nc.at > 5 * 60e3)) cached(nk, 5 * 60e3, async () => { const l = X.news(await getJSON(`${API}/news?team=${encodeURIComponent(id)}&limit=24`)); return [...l.filter(x => x.nteams <= 3), ...l.filter(x => x.nteams > 3)]; }).then(again).catch(() => {});
  const stories = ((nc && nc.data) || []).slice(0, 4);
  const news = `<div class="card"><h3>Latest news</h3>${stories.length ? stories.map(s => { const u = safeUrl(s.link); return `<a class="hubnews" ${u ? `href="${esc(u)}" target="_blank" rel="noopener"` : ""}>${s.img ? `<img src="${esc(safeUrl(s.imgUrl) || "")}" alt="" loading="lazy" onerror="this.remove()">` : ""}<span>${esc(s.headline)}</span></a>`; }).join("") : spinner("Loading news…")}<button class="cal" data-act="newsfor" data-id="${esc(id)}">More ${esc(tName(id))} news ›</button></div>`;
  return { odds, inj, news };
}

/* ---------- live strip: your teams' live games, on every screen but Scores ---------- */
function liveStripHTML(skipId) {
  if (!D || !D.live || D.past || !PREF.my.length) return "";
  const cw = curWeek(); if (!cw || !cw.games) return "";
  const gs = cw.games.filter(g => g.state === "in" && g.id !== skipId && (isMine(g.home.id) || isMine(g.away.id)));
  if (!gs.length) return "";
  return `<div class="lstrip" role="status" aria-label="Your teams' live games">${gs.map(g => spoilOn(g)
    ? `<button data-game="${esc(g.id)}"><i class="dot"></i>${esc(g.away.abbr)} at ${esc(g.home.abbr)} · live</button>`
    : `<button data-game="${esc(g.id)}"><i class="dot"></i>${logo(g.away.id)}<b>${esc(g.away.score)}</b><span>–</span><b>${esc(g.home.score)}</b>${logo(g.home.id)}<em>${esc(g.detail)}</em></button>`).join("")}</div>`;
}
function updateLiveStrip() {
  const el = $("#livestrip"); if (!el) return;
  try { const cw = D && D.live && !D.past ? curWeek() : null, n = cw && cw.games ? cw.games.filter(g => g.state === "in" && (isMine(g.home.id) || isMine(g.away.id))).length : 0;
    if ("setAppBadge" in navigator && PREF.badge !== false && n) navigator.setAppBadge(n).catch(() => {}); else if ("clearAppBadge" in navigator) navigator.clearAppBadge().catch(() => {}); } catch (e) {}
  const h = ($("#view").dataset.tab || S.tab) === "scores" && !location.hash.match(/^#(team|player|hub|pickem|settings|search)/) ? "" : liveStripHTML();
  el.innerHTML = h; el.hidden = !h;
}

/* ---------- clinching scenarios for this week ----------
   Uses the same safe bound as the clinch marks (wins only, never tiebreakers), so it
   never claims a team clinches when it might not. Tries every result and every pair
   of results from this week's open games. */
let CLINCH = { key: "", val: {} };
function clinchScenarios() {
  if (!D.live || D.past || !D.standings) return {};
  const cw = curWeek(); if (!cw || cw.type !== 2 || !cw.games) return {};
  const games = seasonGames(), open = games.filter(g => g.wk === cw.num && g.state !== "post");
  const leftAfter = games.filter(g => g.state !== "post").length - open.length;
  if (!open.length || leftAfter > 16 * 5) return {};   // only the last few weeks: earlier, nobody can clinch on wins alone
  const key = cw.num + "|" + games.filter(g => g.state === "post").length;
  if (CLINCH.key === key) return CLINCH.val;
  const meta = teamMeta(), base = g => g.state === "post" ? actualWinner(g) : null;
  const evalSet = fixed => {
    const gs = games.map(g => fixed[g.id] ? Object.assign({}, g, { state: "post" }) : g);
    const R = buildRecords(games, meta, g => fixed[g.id] || base(g));
    return clinchMarks({ R, meta }, gs);
  };
  const now = evalSet({});
  const outs = open.flatMap(g => [[g, g.home.id], [g, g.away.id]]);
  const sets = [...outs.map(o => [o])];
  for (let i = 0; i < outs.length; i++) for (let j = i + 2 - (i % 2); j < outs.length; j++) sets.push([outs[i], outs[j]]);   // pairs of different games
  const res = sets.map(s => ({ s, m: evalSet(Object.fromEntries(s.map(([g, w]) => [g.id, w]))) }));
  const out = {};
  for (const id in meta) {
    const goals = [["z", m => m === "z"], ["x", m => m === "x" || m === "z"], ["e", m => m === "e"]];
    const o = { now: now[id] || null };
    for (const [k, ok] of goals) {
      if (ok(now[id])) continue;
      if (k === "x" && now[id] === "e") continue;
      const hits = res.filter(r => ok(r.m[id])).map(r => r.s);
      // keep only minimal sets (no smaller set also works)
      const key2 = s => s.map(([g, w]) => g.id + ":" + w).sort().join(",");
      const singles = new Set(hits.filter(s => s.length === 1).map(key2));
      const min = hits.filter(s => s.length === 1 || !s.some(x => singles.has(key2([x]))));
      if (min.length) o[k] = min.slice(0, 4);
    }
    if (o.z || o.x || o.e) out[id] = o;
  }
  CLINCH = { key, val: out };
  return out;
}
function condTxt(id, [g, w]) {
  const lose = w === g.home.id ? g.away.id : g.home.id;
  if (g.home.id === id || g.away.id === id) return w === id ? "a win" : "a loss";
  const myConf = (teamMeta()[id] || {}).conf, loserConf = (teamMeta()[lose] || {}).conf;
  return loserConf === myConf ? `a ${tName(lose)} loss` : `a ${tName(w)} win`;
}
function scenarioHTML(id, sc) {
  const own = t => /^a (win|loss)$/.test(t) ? 0 : 1;
  const list = sets => sets.map(s => s.map(c => condTxt(id, c)).sort((a, b) => own(a) - own(b)).join(" and ")).filter((t, i, a) => a.indexOf(t) === i)
    .sort((a, b) => a.split(" and ").length - b.split(" and ").length || own(a) - own(b));
  const join = l => l.length > 1 ? l.slice(0, -1).join(", ") + ", or " + l[l.length - 1] : l[0];
  const nm = tName(id), lines = [];
  if (sc.z) lines.push(`<b>${esc(nm)}</b> clinch the division with ${esc(join(list(sc.z)))}.`);
  if (sc.x && !(sc.z && list(sc.x).every(t => list(sc.z).includes(t)))) lines.push(`<b>${esc(nm)}</b> clinch a playoff spot with ${esc(join(list(sc.x)))}.`);
  if (sc.e) lines.push(`<b>${esc(nm)}</b> are eliminated with ${esc(join(list(sc.e)))}.`);
  return lines.length ? `<div class="scen"><div class="qh">This week's scenarios</div>${lines.map(l => `<p>${l}</p>`).join("")}<small>Counted on wins alone, so tiebreakers can open up more ways than these.</small></div>` : "";
}
function scenariosCard() {
  const sc = clinchScenarios(), ids = Object.keys(sc);
  if (!ids.length) return "";
  const R = playoffPicture(actualWinner, seasonGames());
  const sorted = ids.sort((a, b) => (isMine(b) - isMine(a)) || ((R && R.R[b] ? R.R[b].pct : 0) - (R && R.R[a] ? R.R[a].pct : 0)));
  const body = sorted.map(id => `<div class="scrow${isMine(id) ? " mine" : ""}">${logo(id)}<div>${scenarioHTML(id, sc[id]).replace(/<div class="qh">.*?<\/div>/, "").replace(/<small>.*?<\/small>/, "")}</div></div>`).join("");
  return `<details class="card scards"${PREF.my.some(id => sc[id]) ? " open" : ""}><summary><h3>Clinching scenarios this week</h3></summary>${body}<p class="pmeta">Counted on wins alone, so tiebreakers can open up more ways than these.</p></details>`;
}

/* ---------- search: a start page before you type ---------- */
const RECKEY = "sideline-recent";
function searchHome() {
  const out = [];
  const rec = lsJSON(RECKEY, []);
  if (rec.length) out.push(`<div class="qh">Recent<button class="linkbtn" data-act="recclear" style="float:right;font-size:12px">Clear</button></div>${rec.map(x => `<button class="prow" data-act="${esc(x.act)}" data-id="${esc(x.id)}">${x.act === "team" ? logo(x.id) : headshot(x.id, x.name, x.tid)}<div class="txt"><b>${esc(x.name)}</b><span>${esc(x.sub || (x.act === "team" ? "Team" : ""))}</span></div></button>`).join("")}`);
  if (D.live) {
    const pf = peek("pfeed2");
    if (pf === undefined) loadPlayerFeed().then(() => { const el = $("#sres"), q = $("#q"); if (el && q && !q.value.trim()) el.innerHTML = searchHome(); }).catch(() => {});
    for (const tid of PREF.my.filter(t => D.teams[t]).slice(0, 2)) {
      const roles = pf && pf[tid] ? pf[tid].filter(p => p && p.roles && p.roles.some(r => /Starting QB|Lead back|target|Sack leader/.test(r))).slice(0, 6) : [];
      if (roles.length) out.push(`<div class="qh">${esc(tName(tid))} key players</div>${roles.map(p => `<button class="prow" data-act="player" data-id="${esc(p.id)}">${headshot(p.id, p.name, tid)}<div class="txt"><b>${esc(p.name)}</b><span>${esc(p.pos)} · ${esc(p.roles[0])}</span></div></button>`).join("")}`);
    }
    // this week's top performers: the best passing, rushing and receiving games so far
    const wk = D.weeks.slice(0, D.week).reverse().find(w => w.games && w.games.some(g => g.state === "post"));
    if (wk) {
      const L = wk.games.filter(g => g.state === "post" && !spoilOn(g)).flatMap(g => (g.leaders || []).map(l => Object.assign({ g }, l))).filter(l => l.id && /pass|rush|rec/i.test(l.cat));
      const top = cat => L.filter(l => new RegExp(cat, "i").test(l.cat)).sort((a, b) => parseInt(b.val) - parseInt(a.val)).slice(0, 2);
      const best = [...top("pass"), ...top("rush"), ...top("rec")];
      if (best.length) out.push(`<div class="qh">Top performers · ${esc(wk.label)}</div>${best.map(l => `<button class="prow" data-act="player" data-id="${esc(l.id)}">${headshot(l.id, l.name, l.team)}<div class="txt"><b>${esc(l.name)}</b><span>${esc(abbr(l.team))} · ${esc(l.val)}</span></div></button>`).join("")}`);
    }
  }
  return out.join("") || `<p class="pmeta">Search any player or team. Players you open from here show up as recent searches.</p>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("#sres .prow[data-act]"); if (!b || S.cmpFor) return;
  const q = $("#q"); if (!q || !q.value.trim()) return;   // only real searches count as recent
  const act = b.dataset.act; if (act !== "player" && act !== "team") return;
  const name = (b.querySelector(".txt b") || {}).textContent || "", sub = (b.querySelector(".txt span") || {}).textContent || "";
  const tid = act === "team" ? b.dataset.id : (Object.keys(D.teams).find(t => sub.startsWith((D.teams[t] || {}).full || "~")) || "");
  lsPut(RECKEY, [{ act, id: b.dataset.id, name, sub, tid }, ...lsJSON(RECKEY, []).filter(x => !(x.act === act && x.id === b.dataset.id))].slice(0, 6));
}, true);
