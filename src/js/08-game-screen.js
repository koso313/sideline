/* =====================================================================
   GAME SCREEN ADDITIONS: drive tracker, plays, injuries, info, matchup, betting
   ===================================================================== */
/* ---------- the live field: broadcast-style turf, the line of scrimmage, the first-down line, this drive,
   and a ball that slides to each new spot. On the open Duo it turns into a tilted, end-zone camera
   view that follows the ball with the offense always driving up the screen. ---------- */
const FIELDPOS = {};   // where each game's ball was last drawn, so the next draw can slide from there
// timeouts, kickoffs and period breaks aren't plays from scrimmage: they don't move the ball on the field
const fromScrimmage = p => p.yl != null && !/timeout|kickoff|end (of )?(period|quarter|half|game)|two-minute/i.test(`${p.ty || ""} ${String(p.t || "").slice(0, 40)}`);
const FFONT = `font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="800"`;
function fieldSVG(g, sm, opt = {}) {
  const home = g.home.id, away = g.away.id, dr = sm && sm.drive;
  const allPlays = ((dr && dr.plays) || []).filter(fromScrimmage), last = allPlays[allPlays.length - 1];
  // the live game status has the true spot; the play list can end on a timeout or a kickoff
  let yl = g.yl != null && g.yl !== "" ? +g.yl : last ? +last.yl : NaN;
  if (!isFinite(yl)) return "";
  yl = Math.max(0, Math.min(100, yl));
  const poss = g.poss || (dr && dr.team), toward = poss === home ? 1 : -1;   // yard lines count from the home goal line
  const W = 1200, H = 400, EZ = 100, X = y => EZ + Math.max(0, Math.min(100, y)) * 10;
  const dist = +g.dist || 0, fdY = poss && dist > 0 && !/goal/i.test(g.down || "") ? Math.max(0, Math.min(100, yl + dist * toward)) : null;
  // ESPN can still list the last team's finished drive as "current" after a punt or score: only trail the team with the ball
  const sameDrive = dr && poss && dr.team === poss, plays = sameDrive ? allPlays : [], startY = sameDrive && plays.length && plays[0].ylS != null ? Math.max(0, Math.min(100, +plays[0].ylS)) : null;
  const cur = { poss, x: X(yl), fd: fdY != null ? X(fdY) : null, s: startY != null ? X(startY) : null };
  const prev = FIELDPOS[g.id] && FIELDPOS[g.id].poss === poss ? FIELDPOS[g.id] : null;
  FIELDPOS[g.id] = cur;
  const was = k => prev && prev[k] != null ? prev[k] : cur[k];
  const slide = (k, inner, y = 0) => `<g class="fanim" style="transform:translate(${was(k)}px,${y}px)" data-to="translate(${cur[k]}px,${y}px)">${inner}</g>`;
  const nm = id => esc(String((D.teams[id] || {}).name || abbr(id)).toUpperCase());
  // turf: mowing stripes every 5 yards, a soft light in the middle
  const stripes = Array.from({ length: 20 }, (_, i) => `<rect x="${EZ + i * 50}" y="0" width="50" height="${H}" fill="${i % 2 ? "#2F8A4C" : "#348F51"}"/>`).join("");
  const ylines = Array.from({ length: 21 }, (_, i) => { const x = EZ + i * 50, goal = i === 0 || i === 20; return `<rect x="${x - (goal ? 3 : 1.5)}" y="0" width="${goal ? 6 : 3}" height="${H}" fill="#fff" fill-opacity="${goal ? .95 : i % 2 ? .45 : .7}"/>`; }).join("");
  const hashes = Array.from({ length: 99 }, (_, i) => i + 1).filter(y => y % 5).map(y => { const x = X(y); return [10, H * .37, H * .63 - 12, H - 22].map(t => `<rect x="${x - 1}" y="${t}" width="2" height="12" fill="#fff" fill-opacity=".5"/>`).join(""); }).join("");
  const nums = [10, 20, 30, 40, 50, 60, 70, 80, 90].map(y => { const x = X(y), n = Math.min(y, 100 - y), arrow = y === 50 ? "" : y < 50 ? `<path d="M${x - 44} ${H - 62}l-10 6 10 6z" fill="#fff" fill-opacity=".8"/>` : `<path d="M${x + 44} ${H - 62}l10 6-10 6z" fill="#fff" fill-opacity=".8"/>`;
    return `<text x="${x}" y="${H - 42}" ${FFONT} font-size="48" fill="#fff" fill-opacity=".85" text-anchor="middle" letter-spacing="10">${n}</text>${arrow}<text x="${x}" y="${H - 42}" ${FFONT} font-size="48" fill="#fff" fill-opacity=".85" text-anchor="middle" letter-spacing="10" transform="rotate(180 ${x} ${H / 2})">${n}</text>`; }).join("");
  const endzone = (id, x, rot) => `<rect x="${x}" y="0" width="${EZ}" height="${H}" fill="${deep(id)}"/><rect x="${x}" y="0" width="${EZ}" height="${H}" fill="url(#ezp)"/>
    <text x="${x + EZ / 2}" y="${H / 2 + 15}" ${FFONT} font-size="42" fill="#fff" text-anchor="middle" letter-spacing="7" transform="rotate(${rot} ${x + EZ / 2} ${H / 2})">${nm(id)}</text>`;
  const rz = g.redzone && poss ? (toward > 0 ? `<rect x="${X(80)}" y="0" width="200" height="${H}" fill="#FF3B47" fill-opacity=".16"/>` : `<rect x="${X(0)}" y="0" width="200" height="${H}" fill="#FF3B47" fill-opacity=".16"/>`) : "";
  const dots = plays.slice(0, -1).filter(p => isFinite(+p.yl)).map(p => `<circle cx="${X(+p.yl)}" cy="${H / 2}" r="7" fill="#fff" fill-opacity=".9" stroke="rgba(0,0,0,.25)" stroke-width="2"/>`).join("");
  const trail = cur.s != null ? `<g style="transform:translate(${cur.s}px,0)"><rect class="fanim" x="0" y="${H / 2 - 22}" width="1" height="44" fill="${tcolor(poss)}" fill-opacity=".7" style="transform:scaleX(${(prev && prev.s === cur.s ? was("x") : cur.s) - cur.s})" data-to="scaleX(${cur.x - cur.s})"/></g>` : "";
  const ball = `<circle class="fpulse" r="30" fill="none" stroke="#fff" stroke-width="3"/><ellipse rx="26" ry="15" fill="url(#fbg)" stroke="#fff" stroke-width="2.5"/><path d="M-10 0h20M-6 -4v8M-2 -4v8M2 -4v8M6 -4v8" stroke="#fff" stroke-width="2"/>
    ${poss ? `<g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path class="fchev" d="M${toward * 42} -14l${toward * 16} 14-${toward * 16} 14" opacity=".95"/><path class="fchev two" d="M${toward * 64} -14l${toward * 16} 14-${toward * 16} 14" opacity=".6"/></g>` : ""}`;
  const field = `<rect x="-400" y="-400" width="${W + 800}" height="${H + 800}" fill="#1E5E34"/>${stripes}<rect x="${EZ}" y="0" width="1000" height="${H}" fill="url(#fsh)"/>
    ${endzone(home, 0, -90)}${endzone(away, W - EZ, 90)}${rz}${ylines}${hashes}${nums}
    <image href="${esc(logoSrc(home))}" x="${W / 2 - 75}" y="${H / 2 - 75}" width="150" height="150" opacity=".28"/>
    ${trail}${dots}
    ${fdY != null ? slide("fd", `<rect x="-3" y="0" width="6" height="${H}" fill="#FFD43B" filter="url(#fgl)"/>`) : ""}
    ${slide("x", `<rect x="-3" y="0" width="6" height="${H}" fill="#3D8BFF" filter="url(#fgl)"/>`)}
    ${slide("x", ball, H / 2)}`;
  const defs = `<defs><linearGradient id="fsh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".5" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
    <radialGradient id="fbg" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#B5652E"/><stop offset="1" stop-color="#6E3412"/></radialGradient>
    <pattern id="ezp" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="24" fill="#fff" fill-opacity=".07"/></pattern>
    <filter id="fgl" x="-3" y="-.1" width="7" height="1.2"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  const label = `${esc(abbr(poss))} has the ball${g.down ? ", " + esc(g.down) : ""}`;
  if (!opt.cam) return `<svg viewBox="0 0 ${W} ${H}" class="field" role="img" aria-label="${label}">${defs}<g>${field}</g></svg>`;
  // end-zone camera: the field turned so the offense drives up, panned to keep the ball low in the frame
  const V = 520, put = V * .66, rot = toward > 0 ? "rotate(-90)" : "rotate(90)";
  const cam = x => toward > 0 ? `translate(0px,${put + x}px)` : `translate(${H}px,${put - x}px)`;
  return `<svg viewBox="0 0 ${H} ${V}" class="field cam" role="img" aria-label="${label}">${defs}<g class="fanim" style="transform:${cam(was("x"))}" data-to="${cam(cur.x)}"><g transform="${rot}">${field}</g></g></svg>`;
}
// slide anything drawn with a starting position to where it belongs now (CSS transitions do the motion)
new MutationObserver(() => { const els = document.querySelectorAll(".fanim[data-to]"); if (!els.length) return; requestAnimationFrame(() => requestAnimationFrame(() => els.forEach(el => { el.style.transform = el.dataset.to; el.removeAttribute("data-to"); }))); })
  .observe(document.documentElement, { childList: true, subtree: true });
function driveCard(g, sm) {
  if (g.state !== "in") return "";
  const big = wide(), f = fieldSVG(g, sm, { cam: big }); if (!f) return "";
  const dr = sm && sm.drive, poss = g.poss || (dr && dr.team), sameDrive = dr && dr.team === poss;
  const plays = sameDrive ? ((dr.plays || []).filter(fromScrimmage)) : [];
  const yds = (dr && dr.desc || "").match(/(\d+) plays?, (-?\d+) yards?, ([\d:]+)/);
  const chips = [g.down ? `<b>${esc(g.down)}</b>` : "", g.redzone ? `<em class="rz">Red zone</em>` : "", sameDrive && yds ? `<span>${yds[1]} plays · ${yds[2]} yds · ${yds[3]}</span>` : ""].filter(Boolean).join("");
  const recent = big && plays.length ? `<ol class="frecent">${plays.slice(-3).reverse().map(p => `<li><small>${esc(p.dd || "")}</small>${esc(p.t || "")}</li>`).join("")}</ol>` : (g.lastPlay ? `<p class="lastplay">${esc(g.lastPlay)}</p>` : "");
  return `<div class="card fcard${big ? " big" : ""}"><div class="fhead">${poss ? logo(poss) : ""}<div><b>${poss ? esc(tName(poss)) + " ball" : "Live"}</b><div class="fchips">${chips}</div></div></div>
    <div class="fieldwrap${big ? " cam" : ""}">${f}</div>${recent}</div>`;
}
function playsHTML(g, sm) {
  const all = [sm.drive, ...(sm.drives || [])].filter(Boolean);
  if (!all.length) return `<p class="empty">No plays yet.</p>`;
  return `<div class="card">${all.map((d, i) => `<details class="drive"${i === 0 ? " open" : ""}><summary>${logo(d.team)}<div class="txt"><b>${esc(d.res || (i === 0 && g.state === "in" ? "Current drive" : "Drive"))}</b><span>${esc(d.desc || "")}${d.start ? " · from " + esc(d.start) : ""}</span></div>${d.score ? '<span class="sc-tag">SCORE</span>' : ""}</summary>
    <ol class="plays">${[...(d.plays || [])].reverse().map(p => `<li${p.s ? ' class="scoring"' : ""}><small>${esc(p.dd || "")}${p.c ? " · Q" + esc(p.q) + " " + esc(p.c) : ""}</small>${esc(p.t || "")}</li>`).join("")}</ol></details>`).join("")}</div>`;
}
const shortInj = s => /injured reserve/i.test(s) ? "IR" : /questionable/i.test(s) ? "Quest." : /doubtful/i.test(s) ? "Doubt." : /physically unable|pup/i.test(s) ? "PUP" : /suspend/i.test(s) ? "Susp." : s;
function injuryCard(g, sm) {
  const inj = (sm && sm.injuries || []).filter(t => t.items && t.items.length);
  if (!inj.length) return "";
  const byId = Object.fromEntries(inj.map(t => [t.id, t.items]));
  const col = id => (byId[id] || []).map(i => `<button class="irow" data-act="player" data-id="${esc(i.id)}"><b>${esc(i.name)}</b><span>${esc(i.pos || "")}${i.type ? " · " + esc(i.type) : ""}</span>${injBadge(i.status)}</button>`).join("") || `<p class="pmeta">None listed</p>`;
  return `<div class="card"><h3>Injury report</h3><div class="ldr"><div><div class="cat">${esc(g.away.abbr)}</div>${col(g.away.id)}</div><div><div class="cat">${esc(g.home.abbr)}</div>${col(g.home.id)}</div></div></div>`;
}
function infoCard(g, sm) {
  if (!sm) return "";
  const v = sm.venueInfo || {};
  const rows = [["Stadium", [g.venue, v.city && v.state ? v.city + ", " + v.state : g.city].filter(Boolean).join(" · ")], ["Surface", v.grass == null ? "" : v.grass ? "Grass" : "Turf"], ["Weather", sm.weather], ["Attendance", sm.att ? Number(sm.att).toLocaleString() : ""], ["TV", g.tv]].filter(r => r[1]);
  const off = (sm.officials || []).slice(0, 7), ref = off.find(([p]) => /^referee$/i.test(p)) || off[0], rest = off.filter(o => o !== ref);
  return `<div class="card"><h3>Game info</h3>${rows.map(([k, val]) => `<div class="srank"><span>${esc(k)}</span><b>${esc(val)}</b></div>`).join("")}${ref ? `<div class="srank"><span>${esc(ref[0])}</span><b>${esc(ref[1])}</b></div>` : ""}${rest.length ? `<details class="offs"><summary>${rest.length} more officials</summary>${rest.map(([p, n]) => `<div class="srank"><span>${esc(p)}</span><b>${esc(n)}</b></div>`).join("")}</details>` : ""}</div>`;
}
function matchupCard(g, inner) {
  if (!D.live) return "";
  const bt = peek("byteam");
  if (!bt) { ensureByTeam().then(() => reGame(g)).catch(() => {}); return inner ? spinner() : `<div class="card"><h3>Season matchup</h3>${spinner()}</div>`; }
  const A = g.away.id, H = g.home.id;
  needTeamBoxes(); BOX = boxLines();
  const TL = teamLiveAdjust(bt), B = TL.bt;
  const keys = ["pts", "ptsA", "yds", "ydsA", "pass", "rush", "third", "to", "sacks"];
  const rows = keys.map(k => { const s = TSTAT.find(x => x.k === k), { ranks } = tstatRanks(B, s), a = tstatVal(B, A, s), h = tstatVal(B, H, s); if (!a || !h) return ""; const aBetter = s.low ? a.v < h.v : a.v > h.v, same = a.v === h.v;
    return `<div class="mrow"><span class="${!same && aBetter ? "b" : ""}">${esc(s.fmt(a.v))}${tdl(s, teamDelta(TL, A, s))} ${rankChip(ranks[A])}</span><em>${esc(s.label)}</em><span class="${!same && !aBetter ? "b" : ""}">${rankChip(ranks[H])} ${esc(s.fmt(h.v))}${tdl(s, teamDelta(TL, H, s))}</span></div>`; }).join("");
  const sched = peek("sched-" + A);
  let h2h = "";
  if (sched) {
    const met = schedEvents(sched).filter(e => e.opp === H && e.state === "post" && e.id !== g.id);
    if (met.length) h2h = `<div class="qh">Earlier this season</div>${met.map(e => `<button class="srow" data-act="game" data-id="${esc(e.id)}"><span class="wk">W${esc(e.week)}</span>${logo(e.win ? A : H)}<b>${esc(abbr(e.win ? A : H))} won ${esc(Math.max(+e.my, +e.their))}-${esc(Math.min(+e.my, +e.their))}</b></button>`).join("")}`;
  } else teamSchedule(A).then(() => reGame(g)).catch(() => {});
  const body = `<div class="mhead"><span>${logo(A)}${esc(g.away.abbr)}</span><span>${esc(g.home.abbr)}${logo(H)}</span></div>${rows}${h2h}<p class="pmeta">Season averages with each team's league rank.</p>`;
  return inner ? body : `<div class="card"><h3>Season matchup</h3>${body}</div>`;
}
/* ---------- head-to-head: every meeting over the last six seasons ---------- */
function h2hCard(g) {
  if (!D.live) return "";
  const A = g.away.id, H = g.home.id, key = "h2h-" + [A, H].sort().join("-") + "-" + D.season;
  const c = peek(key);
  if (c === undefined) {
    cached(key, 6 * 3600e3, async () => {
      const years = Array.from({ length: 6 }, (_, i) => D.season - i);
      const out = [];
      await Promise.all(years.map(async y => { try { const sc = y === D.season && peek("sched-" + A) ? peek("sched-" + A) : await getJSON(`${API}/teams/${A}/schedule?season=${y}&seasontype=2`); for (const e of schedEvents(sc)) if (e.opp === H && e.state === "post") out.push(Object.assign({ season: y }, e)); } catch (e) {}
        if (y < D.season) try { const po = await getJSON(`${API}/teams/${A}/schedule?season=${y}&seasontype=3`); for (const e of schedEvents(po)) if (e.opp === H && e.state === "post") out.push(Object.assign({ season: y, po: true }, e)); } catch (e) {} }));
      return out.filter((e, i, arr) => arr.findIndex(x => x.id === e.id) === i).sort((a, b) => a.date < b.date ? 1 : -1);
    }).then(() => reGame(g)).catch(() => {});
    return `<div class="card"><h3>Head to head</h3><p class="loading">Looking up past meetings…</p></div>`;
  }
  const met = (c || []).filter(e => e.id !== g.id);
  if (!met.length) return `<div class="card"><h3>Head to head</h3><p class="pmeta">These teams haven't met since ${D.season - 5}.</p></div>`;
  const aw = met.filter(e => e.win).length, ties = met.filter(e => !e.win && +e.my === +e.their).length, hw = met.length - aw - ties;
  const lead = aw === hw ? `Series tied ${aw}-${hw}${ties ? "-" + ties : ""}` : `${esc(tName(aw > hw ? A : H))} lead ${Math.max(aw, hw)}-${Math.min(aw, hw)}${ties ? "-" + ties : ""}`;
  const row = e => { const w = e.win ? A : +e.my === +e.their ? null : H, hi = Math.max(+e.my, +e.their), lo = Math.min(+e.my, +e.their);
    return `<button class="srow" data-act="game" data-id="${esc(e.id)}"><span class="wk">${e.season}${e.po ? " PO" : ""}</span>${w ? logo(w) : ""}<b>${w ? esc(abbr(w)) + " won " + hi + "-" + lo : "Tie " + hi + "-" + lo}</b><span class="res">${esc(fmtShortDay(e.date))} · ${e.home ? "at " + esc(abbr(A)) : "at " + esc(abbr(H))}</span></button>`; };
  return `<div class="card h2h"><h3>Head to head<small>Since ${D.season - 5}</small></h3><div class="h2hs"><span>${logo(A)}<b>${aw}</b></span><em>${lead}</em><span><b>${hw}</b>${logo(H)}</span></div>${met.slice(0, 8).map(row).join("")}${met.length > 8 ? `<p class="pmeta">${met.length - 8} earlier meetings not shown.</p>` : ""}</div>`;
}
function bettingCard(g, sm, inner) {
  const L = sm && sm.lines; if (!L || PREF.odds === false) return "";
  const r = (lbl, o, c) => (o || c) ? `<div class="srank"><span>${esc(lbl)}</span><b class="num">${o ? esc(o) + " → " : ""}${esc(c || "–")}</b></div>` : "";
  const ats = (sm.ats || []).filter(t => t.recs.length);
  return `${inner ? `<details class="betd"><summary>Betting lines, opening → latest</summary>` : `<div class="card"><h3>Betting</h3>`}<p class="pmeta">Opening line → latest${sm.odds && sm.odds.book ? " (" + esc(sm.odds.book) + ")" : ""}</p>
    ${r(g.away.abbr + " spread", L.sAo, L.sAc)}${r(g.home.abbr + " spread", L.sHo, L.sHc)}${r("Total (over/under)", L.to, L.tc)}${r(g.away.abbr + " moneyline", L.mAo, L.mAc)}${r(g.home.abbr + " moneyline", L.mHo, L.mHc)}
    ${ats.length ? `<div class="qh">Against the spread</div>${ats.map(t => `<div class="srank"><span>${esc(abbr(t.id))}</span><b>${t.recs.map(([k, v]) => esc(k) + " " + esc(v)).join(" · ")}</b></div>`).join("")}` : ""}${inner ? "</details>" : "</div>"}`;
}


/* ---------- one Prediction card: Sideline's pick, ESPN's FPI, the betting favorite, and your pick ---------- */
function predictionCard(g, sm) {
  const pre = g.state === "pre", win = g.state === "post" ? actualWinner(g) : null, A = g.away, H = g.home;
  const res = id => win && id ? (id === win ? ' <i class="ok">✓</i>' : ' <i class="no">✗</i>') : "";
  const rows = [];
  const bar = (pa, ph) => `<div class="split pbar" role="img" aria-label="${esc(A.abbr)} ${Math.round(pa)} percent, ${esc(H.abbr)} ${Math.round(ph)} percent"><i style="flex:${pa};background:${tcolor(A.id)}"></i><i style="flex:${ph};background:${tcolor(H.id)}"></i></div>`;
  const R = D.live && !D.past ? ovrNow() : null, sp = R ? slPick(g, R) : null;
  if (sp) { const pa = (sp.id === A.id ? sp.p : 1 - sp.p) * 100; rows.push(`<div class="prow3"><span class="src">Sideline</span><b>${esc(abbr(sp.id))} ${Math.round(sp.p * 100)}%${res(sp.id)}</b>${bar(pa, 100 - pa)}</div>`); }
  if (sm && sm.predictor && pre) { const pa = parseFloat(sm.predictor.away) || 0, ph = parseFloat(sm.predictor.home) || 0; if (pa + ph) rows.push(`<div class="prow3"><span class="src">ESPN FPI</span><b>${esc(pa >= ph ? A.abbr : H.abbr)} ${Math.max(pa, ph).toFixed(0)}%</b>${bar(pa, ph)}</div>`); }
  const line = PREF.odds === false ? "" : (sm && sm.odds && sm.odds.line) || g.odds || "", ou = (sm && sm.odds && sm.odds.ou) || g.ou;
  const fav = favFromOdds(Object.assign({}, g, { odds: line })) || (pre ? null : lsJSON(LINEKEY(), {})[g.id]);
  if (PREF.odds !== false && (fav || line)) rows.push(`<div class="prow3 nob"><span class="src">Betting</span><b>${line ? esc(line) : esc(abbr(fav)) + " favored"}${ou ? ` <small>O/U ${esc(ou)}</small>` : ""}${res(fav)}</b></div>`);
  let mine = "";
  if (D.live && !D.past && weekOf(g)) {
    const my = lsJSON(PEKEY(), {})[g.id];
    const btn = t => `<button class="pkb${my === t.id ? " on" : ""}" ${pre ? `data-act="pkset1" data-id="${esc(g.id)}" data-team="${esc(t.id)}"` : "disabled"}>${logo(t.id)}<span><b>${esc(t.abbr)}</b></span></button>`;
    if (pre || my) mine = `<div class="qh" style="margin-top:10px">${pre ? "Your pick (locks at kickoff)" : "Your pick"}${my ? res(my) : ""}</div><div class="pkrow2">${btn(A)}${btn(H)}</div><button class="cal" data-act="pickem" data-id="${weekOf(g)}">All of this week's picks ›</button>`;
  }
  const bet = bettingCard(g, sm, true);
  if (!rows.length && !mine && !bet) return "";
  return `<div class="card pred"><h3>Prediction${win ? "<small>How the picks did</small>" : ""}</h3>${rows.join("")}${pre ? `<p class="pmeta">Sideline uses its team ratings; ESPN's Football Power Index is ESPN's own model.</p>` : ""}${mine}${bet}</div>`;
}
/* ---------- one Matchup card: team ratings and season stats, side by side ---------- */
function matchupCombined(g) {
  const hasR = D.live && !D.past;
  if (!D.live) return "";
  const tab = hasR && S.mtab !== "stats" ? "ratings" : "stats";
  const R = hasR ? ovrNow() : null, a = R && R.by[g.away.id], h = R && R.by[g.home.id];
  return `<div class="card mcomb"><h3>Matchup${tab === "ratings" && a && h ? `<small>No. ${a.rank} vs No. ${h.rank}</small>` : ""}</h3>${hasR ? `<div class="seg"><button data-act="mtab" data-id="ratings" aria-pressed="${tab === "ratings"}">Ratings</button><button data-act="mtab" data-id="stats" aria-pressed="${tab === "stats"}">Season stats</button></div>` : ""}${tab === "ratings" ? gameRatingsCard(g, true) : matchupCard(g, true)}</div>`;
}

/* ---------- the plays that swung win probability most, inside the Win probability card ---------- */
function swingsHTML(g, sm) {
  const sw = (sm.swings || []).filter(x => Math.abs(x.d) >= .04); if (!sw.length) return "";
  const row = x => { const forH = x.d > 0, team = forH ? g.home : g.away, pct = Math.round(Math.abs(x.d) * 100), now = Math.round((forH ? x.after : 1 - x.after) * 100);
    return `<div class="swing"><span class="swd" style="background:${tcolor(team.id)}">+${pct}</span><div><b>${esc(team.abbr)} ${now}% after</b><span>${x.q ? (x.q > 4 ? "OT" : "Q" + x.q) + " " + esc(x.c || "") + " · " : ""}${esc(x.t)}</span></div></div>`; };
  return `<div class="qh" style="margin-top:12px">Biggest swings</div>${sw.map(row).join("")}`;
}
/* ---------- highlight clips: play right in the app ---------- */
/* highlight clips. ESPN's game summary rarely carries them now, but it files each game's clips under the
   game in its news feed; every clip's own record has the video file, thumbnail and length */
const CLIPS = "https://content.core.api.espn.com/v1/video/clips/";
// ESPN's feed only keeps a game's clips for a few days, so every list found is also kept on the phone
const CLIPKEY = () => "sideline-clips-" + D.season;
const clipStore = () => lsJSON(CLIPKEY(), {});
function keepClips(id, list) {
  if (!list.length) return;
  const all = clipStore(); all[id] = list.map(({ cid, t, img, mp4, web, dur }) => ({ cid, t, img, mp4, web, dur }));
  const ids = Object.keys(all); if (ids.length > 400) ids.slice(0, ids.length - 400).forEach(k => delete all[k]);   // a season's worth
  lsPut(CLIPKEY(), all);
}
const loadClips = id => cached("clips-" + id, 20 * 60e3, async () => {
  const d = await getJSON(`${API}/news?event=${encodeURIComponent(id)}&limit=20`);
  const seen = new Set(), list = [];
  for (const a of d.articles || []) {
    if (a.type !== "Media") continue;
    const cid = (String(((((a.links || {}).api || {}).self || {}).href) || "").match(/clips\/(\d+)/) || [])[1];
    if (!cid || seen.has(cid)) continue; seen.add(cid);
    // the news item's thumbnail sits next to the video file: …/media/common/…/ID.jpg ↔ …/media/16x9/…/ID.mp4
    const img = ((a.images || [])[0] || {}).url || "", guess = /\/media\/common\/.+\.jpg$/.test(img) ? img.replace("/media/common/", "/media/16x9/").replace(/\.jpg$/, ".mp4") : "";
    list.push({ cid, t: a.headline, img, mp4: guess, web: ((a.links || {}).web || {}).href, dur: 0 });
  }
  const found = list.slice(0, 8).filter(v => v.mp4 || v.web);
  if (found.length) { keepClips(id, found); return found; }
  return clipStore()[id] || [];   // gone from the feed: what was kept earlier
});
// each clip's own record has the exact file and its length; read in the background so the tab shows right away
function clipDetails(id, list) {
  Promise.all(list.filter(v => !v.dur).map(v => getJSON(CLIPS + v.cid, 6000).then(x => { const c = (x.videos || [x])[0] || {}, L = c.links || {}, src = L.source || {}; v.mp4 = (src.HD && src.HD.href) || src.href || v.mp4; v.dur = c.duration || 0; v.img = c.thumbnail || v.img; return true; }).catch(() => false)))
    .then(ok => { if (!ok.some(Boolean)) return; keepClips(id, list); const sh = $("#sheet"); if (sh.hidden || sh.dataset.game !== id || S.gtab !== "video") return;
      if ([...sh.querySelectorAll("video")].some(v => !v.paused)) return;   // never interrupt a clip that's playing
      const tp = sh.scrollTop; S.keepTabs = true; try { openGame(id); } finally { S.keepTabs = false; } sh.scrollTop = tp; });
}
// the clips for a game: the summary's own if it has any, else the news feed's or the ones kept on the phone
function gameClips(g, sm) {
  if (sm && sm.videos && sm.videos.length) return sm.videos;
  const have = peek("clips-" + g.id); if (have) { if (!have.length) gameClips.none[g.id] = true; return have; }   // already looked (Home looks ahead)
  const kept = D.live ? clipStore()[g.id] : null;
  if (D.live && !D.past && g.state !== "pre" && !gameClips.asked[g.id]) {
    gameClips.asked[g.id] = true;
    loadClips(g.id).then(list => { if (!list.length) { gameClips.none[g.id] = true; } else clipDetails(g.id, list);
      const sh = $("#sheet"); if (!sh.hidden && sh.dataset.game === g.id && (list.length || S.gtab === "video")) { if ([...sh.querySelectorAll("video")].some(v => !v.paused)) return; const tp = sh.scrollTop; S.keepTabs = true; try { openGame(g.id); } finally { S.keepTabs = false; } sh.scrollTop = tp; } })
      .catch(() => { delete gameClips.asked[g.id]; gameClips.none[g.id] = true; });   // try again next time the game opens
  }
  return kept || [];
}
gameClips.asked = {}; gameClips.none = {};
// Home looks up the shown week's finished games quietly, so their clips are kept before they leave ESPN's feed
function prefetchClips(w) {
  if (!D.live || D.past || !w || !w.games || prefetchClips.done[w.week]) return;
  prefetchClips.done[w.week] = true;
  const todo = w.games.filter(g => g.state === "post" && !clipStore()[g.id]).map(g => g.id);
  (async () => { for (let i = 0; i < todo.length; i += 3) await Promise.all(todo.slice(i, i + 3).map(id => loadClips(id).catch(() => null))); })();
}
prefetchClips.done = {};
function highlightsHTML(v) {
  v = v || []; if (!v.length) return "";
  const mmss = s => s ? Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0") : "";
  const card = x => { const src = safeUrl(x.mp4), img = safeUrl(x.img), web = safeUrl(x.web), link = web ? ` · <a href="${esc(web)}" target="_blank" rel="noopener">ESPN</a>` : "";
    // if the file won't play here, the card turns into a link to the clip on ESPN
    const media = src ? `<video controls playsinline preload="none" ${img ? `poster="${esc(img)}"` : ""} src="${esc(src)}" onerror="this.closest('.vcard').classList.add('verr')"></video>` : "";
    const out = web ? `<a class="vout" href="${esc(web)}" target="_blank" rel="noopener">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ""}<span>▶ Watch on ESPN</span></a>` : "";
    return `<div class="card vcard${src ? "" : " verr"}">${media}${out}<div class="vt"><b>${esc(x.t)}</b><span>${esc(mmss(x.dur))}${x.dur ? link : link.replace(" · ", "")}</span></div></div>`; };
  return `<div class="vgrid">${v.map(card).join("")}</div><p class="note">Video from ESPN.</p>`;
}

/* the NFL's own game highlights on YouTube: the Sideline service watches the NFL channel and matches
   each "Game Highlights" video to its game; the app plays it in YouTube's embedded player */
const loadYT = () => cached("yt", 10 * 60e3, () => getJSON(PUSH_URL + "/hl", 6000));
function ytFor(g) {
  const m = peek("yt");
  if (!m && D.live && !D.past && PUSH_URL && !ytFor.asked) {
    ytFor.asked = true;
    loadYT().then(map => { const sh = $("#sheet"), id = sh.dataset.game; if (map && id && map[id] && !sh.hidden) { if ([...sh.querySelectorAll("video")].some(v => !v.paused)) return; const tp = sh.scrollTop; S.keepTabs = true; try { openGame(id); } finally { S.keepTabs = false; } sh.scrollTop = tp; } })
      .catch(() => { ytFor.asked = false; });
  }
  return m && m[g.id] && /^[\w-]{6,20}$/.test(m[g.id].v) ? m[g.id] : null;
}
// The NFL doesn't allow its game highlights to play inside other apps (YouTube shows "Video unavailable"),
// so the video is a thumbnail that opens it in the YouTube app
const ytHTML = y => { const url = `https://www.youtube.com/watch?v=${esc(y.v)}`, title = (y.t || "Game highlights").replace(/\s*\|.*$/, "");
  return `<a class="card vcard ytcard" href="${url}" target="_blank" rel="noopener" aria-label="Watch ${esc(title)} on YouTube"><div class="ytwrap"><img src="https://i.ytimg.com/vi/${esc(y.v)}/hqdefault.jpg" alt="" loading="lazy" onerror="this.remove()"><span class="ytplay" aria-hidden="true"></span></div>
  <div class="vt"><b>${esc(title)}</b><span>The NFL on YouTube · opens in the YouTube app</span></div></a>`; };
/* the Highlights tab is always there: the NFL's video (opens in YouTube) with ESPN's clips (play here)
   below it, and otherwise a reason and a YouTube search */
function highlightsTab(g, sm) {
  const y = ytFor(g), v = gameClips(g, sm);
  if (y) return ytHTML(y) + (v.length ? `<h2 class="sect-h">More clips from ESPN</h2>` + highlightsHTML(v) : "");
  if (v.length) return highlightsHTML(v);
  const A = D.teams[g.away.id] || {}, H = D.teams[g.home.id] || {}, w = D.weeks.find(x => (x.games || []).some(y => y.id === g.id));
  const q = encodeURIComponent(`${A.full || g.away.abbr} vs ${H.full || g.home.abbr} ${w ? w.label : ""} ${D.season} highlights`);
  const yt = `<a class="cal" href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">Find this game's highlights on YouTube ›</a>`;
  if (g.state === "pre") return `<p class="empty">Highlights show up here once the game starts.</p>`;
  if (!gameClips.none[g.id] && D.live && !D.past) return `<p class="loading">Looking for highlights…</p>`;
  return `<div class="card"><h3>No highlights here yet</h3><p class="pmeta">The NFL's highlight video for this game hasn't come through yet. Sideline picks it up from the NFL's YouTube channel within about 10 minutes of it being posted, usually an hour or two after the final whistle. Games from before Sideline started watching the channel can be found on YouTube.</p>${yt}</div>`;
}
