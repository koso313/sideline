/* =====================================================================
   INSIGHTS woven into existing screens (no new tabs):
   - why a team's rating moved          → team page › Ratings › OVR by week
   - playoff odds week by week          → team page › Playoff path (+ arrows on My Team)
   - remaining schedule strength        → Playoff path text and a standings column (one number)
   - milestone watch                    → My Team page, and one line on player pages
   - this week's agenda                 → My Team page
   - how accurate Sideline has been     → Standings › Rankings
   - team vs team                        → reuses the game screen's matchup and head-to-head cards
   ===================================================================== */

/* ---------- why the rating moved ---------- */
const RSNAPKEY = () => "sideline-rsnap-" + D.season;
function saveRatingSnap(R) {
  if (!R || R.partial || D.past) return;
  const all = lsJSON(RSNAPKEY(), {});
  all[R.lastWk] = Object.fromEntries(R.order.map(id => { const r = R.by[id]; return [id, { o: r.ovr, r: r.comp.results, u: r.comp.units, ro: r.comp.roster, f: r.comp.form, i: +r.inj.pts.toFixed(2) }]; }));
  for (const k of Object.keys(all)) if (+k < R.lastWk - 3) delete all[k];
  lsPut(RSNAPKEY(), all);
}
function whyHTML(id, R) {
  const r = R.by[id], h = r.hist; if (!h || h.length < 2) return "";
  saveRatingSnap(R);
  const prev = h[h.length - 2], delta = r.ovr - prev, p = (lsJSON(RSNAPKEY(), {})[R.lastWk - 1] || {})[id];
  const rows = [];
  if (p) {
    [["Results", (r.comp.results - p.r) * .35, "record, margin and strength of record"], ["Units", (r.comp.units - p.u) * .30, "offense, defense and special teams"], ["Roster", (r.comp.roster - p.ro) * .20, "position-unit grades"], ["Form", (r.comp.form - p.f) * .15, "last four games"], ["Injuries", -(r.inj.pts - p.i), "injured starters"]]
      .filter(x => Math.abs(x[1]) >= .3).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).forEach(([n, v, d]) => rows.push([n, d, v]));
  }
  // the last game, against what Sideline expected going in
  const last = seasonGames().filter(g => g.state === "post" && (g.home.id === id || g.away.id === id)).sort((a, b) => a.date < b.date ? 1 : -1)[0];
  let gameLine = "";
  if (last) {
    const me = last.home.id === id ? last.home : last.away, op = last.home.id === id ? last.away : last.home, a = +me.score, b = +op.score;
    const sp = slPick(last, R), pre = sp ? Math.round((sp.id === id ? sp.p : 1 - sp.p) * 100) : null;
    gameLine = `${a > b ? "Beat" : a < b ? "Lost to" : "Tied"} ${esc(op.abbr)} ${Math.max(a, b)}-${Math.min(a, b)}${pre != null ? `, with a ${pre}% chance going in${(a > b && pre < 45) ? " (an upset win)" : (a < b && pre > 55) ? " (an upset loss)" : ""}` : ""}.`;
  }
  if (!p && r.inj.pts >= .5) rows.push(["Injuries", "injured starters right now", -r.inj.pts]);
  for (const [n, d] of r.notes) if (/limit|cap|99/i.test(n)) rows.push([n, d, null]);
  const arrow = delta > 0 ? `<span class="up">▲${delta}</span>` : delta < 0 ? `<span class="dn">▼${-delta}</span>` : "no change";
  return `<div class="why"><div class="qh">Since Week ${R.lastWk - 1}: ${arrow}</div>${gameLine ? `<p class="pmeta">${gameLine}</p>` : ""}
    ${rows.map(([n, d, v]) => `<div class="adj"><span>${esc(n)} <em>${esc(d)}</em></span>${v == null ? "" : `<b class="${v > 0 ? "up" : "dn"}">${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}</b>`}</div>`).join("")}
    ${p ? `<p class="pmeta">Approximate points each part added or took away.</p>` : `<p class="pmeta">A part-by-part breakdown starts once the app has seen two weeks of ratings.</p>`}</div>`;
}

/* ---------- playoff odds week by week (simulated as each week stood, saved once) ---------- */
const OHKEY = () => "sideline-oddshist-" + D.season;
let OHBUSY = false;
function gamesAsOf(w) { return seasonGames().map(g => g.wk > w && g.state !== "pre" ? Object.assign({}, g, { state: "pre", home: Object.assign({}, g.home, { score: "0", winner: false }), away: Object.assign({}, g.away, { score: "0", winner: false }) }) : g); }
function oddsHistory(onChange) {
  if (!D.live || D.past || !D.standings) return null;
  const games = seasonGames(); if (!D.weeks.filter(w => w.type === 2).every(w => w.games)) return null;
  const lastWk = Math.max(0, ...games.filter(g => g.state === "post").map(g => g.wk));
  const done = games.filter(g => g.wk <= lastWk).every(g => g.state === "post") ? lastWk : lastWk - 1;   // the newest complete week
  const hist = lsJSON(OHKEY(), {});
  const missing = []; for (let w = 1; w <= done; w++) if (!hist[w]) missing.push(w);
  if (missing.length && !OHBUSY) {
    OHBUSY = true;
    const run = () => {
      const w = missing.shift(); if (w == null) { OHBUSY = false; if (onChange) onChange(); return; }
      const gs = w === done ? games : gamesAsOf(w), tag = "asof" + w;
      const save = res => { if (res) { const h2 = lsJSON(OHKEY(), {}); h2[w] = { po: res.po, dv: res.div }; lsPut(OHKEY(), h2); } setTimeout(run, 30); };
      const r = simPlayoffs(gs, null, () => save(simPlayoffs(gs, null, null, null, tag)), null, tag); if (r) save(r);
    };
    run();
  }
  return { hist, done };
}
function oddsChartHTML(id, onChange) {
  const H = oddsHistory(onChange); if (!H) return "";
  const pts = Object.keys(H.hist).map(Number).filter(w => w <= H.done).sort((a, b) => a - b).map(w => [w, H.hist[w].po[id] || 0, H.hist[w].dv[id] || 0]);
  if (pts.length < 2) return OHBUSY ? `<div class="qh">Chances by week</div>${spinner("Working out each week's odds…")}` : "";
  const W = 320, Hh = 110, x = i => 24 + i * (W - 34) / (pts.length - 1), y = v => 8 + (1 - v) * (Hh - 26);
  const line = k => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  const grid = [0, .5, 1].map(v => `<line x1="24" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" class="avg"/><text x="0" y="${y(v) + 4}">${v * 100}%</text>`).join("");
  const xt = pts.map((p, i) => (i === 0 || i === pts.length - 1 || p[0] % 3 === 0) ? `<text x="${x(i)}" y="${Hh - 2}" text-anchor="middle">W${p[0]}</text>` : "").join("");
  const first = pts[0], lastP = pts[pts.length - 1];
  return `<div class="qh">Chances by week</div><svg viewBox="0 0 ${W} ${Hh}" class="ochart" role="img" aria-label="Playoff chances by week, from ${Math.round(first[1] * 100)}% to ${Math.round(lastP[1] * 100)}%">${grid}${xt}<path d="${line(2)}" style="stroke:${tcolor(id)};stroke-dasharray:4 4;opacity:.7"/><path d="${line(1)}" style="stroke:${tcolor(id)}"/><circle cx="${x(pts.length - 1)}" cy="${y(lastP[1])}" r="3.5" fill="${tcolor(id)}"/></svg>
    <div class="bleg"><span><i style="background:${tcolor(id)}"></i>Make playoffs</span><span><i style="background:${tcolor(id)};opacity:.5"></i>Win division (dashed)</span></div>`;
}
/* small ▲▼ since last week for the My Team page */
function oddsTrend(id, now, key) {
  const H = lsJSON(OHKEY(), {}), ws = Object.keys(H).map(Number).sort((a, b) => b - a);
  const cw = curWeek(), lastDone = ws.find(w => !cw || w < (cw.num || 99)); if (lastDone == null || now == null) return "";
  const then = (H[lastDone] || {})[key] && H[lastDone][key][id]; if (then == null) return "";
  const d = Math.round((now - then) * 100); return Math.abs(d) < 1 ? "" : `<i class="${d > 0 ? "up" : "dn"}">${d > 0 ? "▲" : "▼"}${Math.abs(d)}</i>`;
}

/* ---------- remaining schedule strength: average rating of the opponents still to play ---------- */
let SOSM = { key: "", val: null };
function sosLeft() {
  const games = seasonGames(); if (!D.weeks.filter(w => w.type === 2).every(w => w.games)) return null;
  const R = D.live ? ovrNow() : null, recs = R ? null : buildRecords(games, teamMeta(), actualWinner);
  const key = games.filter(g => g.state === "post").length + "|" + (R ? R.lastWk + ":" + R.order.join("") : "rec");
  if (SOSM.key === key) return SOSM.val;
  const str = t => R && R.by[t] ? R.by[t].ovr : recs && recs[t] ? recs[t].pct : 0;
  const v = {}; for (const id of Object.keys(D.teams)) { const gs = games.filter(g => g.state !== "post" && (g.home.id === id || g.away.id === id)); if (gs.length) v[id] = gs.reduce((t, g) => t + str(g.home.id === id ? g.away.id : g.home.id), 0) / gs.length; }
  const rank = {}; Object.keys(v).sort((a, b) => v[b] - v[a]).forEach((id, i) => rank[id] = i + 1);
  SOSM = { key, val: { v, rank, byRating: !!R } };
  return SOSM.val;
}

/* ---------- milestone watch ---------- */
const MILESTONES = [["passing.passingYards", "passing yards", [3000, 4000, 5000]], ["passing.passingTouchdowns", "passing TDs", [20, 30, 40, 50]], ["rushing.rushingYards", "rushing yards", [1000, 1500, 2000]], ["rushing.rushingTouchdowns", "rushing TDs", [10, 15, 20]],
  ["receiving.receivingYards", "receiving yards", [1000, 1500, 2000]], ["receiving.receptions", "catches", [100, 120]], ["receiving.receivingTouchdowns", "receiving TDs", [10, 15]], ["defensive.sacks", "sacks", [10, 15, 20]]];
function milestones(tid, pid) {
  const pf = peek("pfeed2"); if (pf === undefined && D.live) { if (!milestones.asked) { milestones.asked = true; loadPlayerFeed().then(() => softRerender()).catch(() => {}); } return []; }
  const full = D.weeks.filter(w => w.type === 2).every(w => w.games);
  const teamGp = Math.max(0, ...((pf && pf[tid]) || []).map(p => p.gp || 0));
  const left = full ? seasonGames().filter(g => g.state !== "post" && (g.home.id === tid || g.away.id === tid)).length : Math.max(0, 17 - teamGp);   // before the whole schedule loads: 17 games minus games played
  const out = [];
  for (const p of (pf && pf[tid]) || []) {
    if (pid && String(p.id) !== String(pid)) continue;
    const gp = p.gp || 0; if (!gp || !p.s) continue;
    for (const [k, label, steps] of MILESTONES) {
      const cur = p.s[k]; if (!cur) continue;
      const next = steps.find(t => t > cur); if (!next) continue;
      const per = cur / gp, need = next - cur, pace = Math.round(cur + per * left);
      if (per * left >= need * .9 || pid) out.push({ p, label, next, need, pace, soon: need / Math.max(per, .01), reach: per * left >= need * .9 });
    }
  }
  return out.sort((a, b) => a.soon - b.soon);
}
const fmtN = n => Number(n).toLocaleString();
function milestonesCard(tid) {
  const m = milestones(tid).slice(0, 5); if (!m.length) return "";
  return `<div class="card"><h3>Milestones within reach</h3>${m.map(x => `<div class="msrow">${pbtn(x.p.id, `<b>${esc(x.p.name)}</b><span>${fmtN(x.need)} from ${fmtN(x.next)} ${esc(x.label)} · on pace for ${fmtN(x.pace)}</span>`)}</div>`).join("")}</div>`;
}
function milestoneLine(tid, pid) {
  const m = milestones(tid, pid).filter(x => x.reach).slice(0, 2); if (!m.length) return "";
  return `<p class="msline">${m.map(x => `🎯 ${fmtN(x.need)} from ${fmtN(x.next)} ${esc(x.label)} · on pace for ${fmtN(x.pace)}`).join("<br>")}</p>`;
}

/* ---------- this week, for the My Team page (only what the page doesn't already show) ---------- */
function agendaHTML(id) {
  const cw = curWeek(); if (!cw || !cw.games || D.past) return "";
  const items = [];
  const mineG = cw.games.filter(g => g.state !== "post" && PREF.my.some(t => t !== id && (g.home.id === t || g.away.id === t)) && g.home.id !== id && g.away.id !== id);
  for (const g of mineG) items.push(`<button class="agrow" data-game="${esc(g.id)}"><span class="agw">${esc(g.state === "in" ? "LIVE" : fmtShortDay(g.date))}</span>${logo(g.away.id)}${logo(g.home.id)}<b>${esc(g.away.abbr)} at ${esc(g.home.abbr)}</b><em>${esc(g.state === "in" ? g.detail : fmtTime(g.date))}${g.tv ? " · " + esc(g.tv) : ""}</em></button>`);
  if (!cw.games.some(g => g.home.id === id || g.away.id === id) && cw.type === 2) items.push(`<div class="agrow"><span class="agw">Bye</span><b>${esc(tName(id))} have the week off</b></div>`);
  if (cw.type === 2) { const PE = lsJSON(PEKEY(), {}), open = cw.games.filter(g => g.state === "pre"), left = open.filter(g => !PE[g.id]);
    if (left.length) { const first = open.sort((a, b) => a.date < b.date ? -1 : 1)[0]; items.push(`<button class="agrow" data-act="pickem" data-id="${cw.num}"><span class="agw">Pick'em</span><b>${left.length} game${left.length > 1 ? "s" : ""} to pick</b><em>first lock ${esc(fmtShortDay(first.date))} ${esc(fmtTime(first.date))}</em></button>`); } }
  const R = ovrPeek(), q = R && R.by[id] ? R.by[id].inj.list.filter(p => /question|doubt/i.test(p.status)) : [];
  if (q.length) items.push(`<button class="agrow" data-act="goteamtab" data-id="${esc(id)}" data-tab="roster"><span class="agw">Injuries</span><b>${q.map(p => esc(p.name)).join(", ")}</b><em>${q.length > 1 ? "are" : "is"} ${esc(q[0].status.toLowerCase())} · final calls come out the day before the game</em></button>`);
  return items.length ? `<div class="card"><h3>This week</h3>${items.join("")}</div>` : "";
}

/* ---------- how accurate Sideline has been ---------- */
function accuracyHTML(R) {
  const games = seasonGames().filter(g => g.state === "post" && g.wk >= 2);
  const B = [[.5, .6], [.6, .7], [.7, .8], [.8, 1.01]].map(([lo, hi]) => ({ lo, hi, n: 0, won: 0, sum: 0 }));
  let n = 0, won = 0, brier = 0;
  for (const g of games) { const w = actualWinner(g); if (!w || w === "T") continue; const sp = slPick(g, R); if (!sp) continue;
    n++; const ok = sp.id === w; if (ok) won++; brier += (1 - (ok ? sp.p : 1 - sp.p)) ** 2;
    const b = B.find(b => sp.p >= b.lo && sp.p < b.hi); if (b) { b.n++; b.sum += sp.p; if (ok) b.won++; } }
  if (n < 10) return "";
  const rec = pickRecords(R), fav = rec.favOnMine && rec.fav[0] + rec.fav[1] ? rec.fav : null;
  const rows = B.filter(b => b.n).map(b => { const said = Math.round(b.sum / b.n * 100), got = Math.round(b.won / b.n * 100), off = got - said;
    return `<div class="acrow"><span>${Math.round(b.lo * 100)}–${Math.min(99, Math.round(b.hi * 100) - 1)}%</span><span>${b.n}</span><span>${said}%</span><b class="${Math.abs(off) <= 6 ? "ok" : off > 0 ? "up" : "dn"}">${got}%</b></div>`; }).join("");
  return `<details class="card accd"><summary><h3>How accurate is Sideline?</h3></summary>
    <p class="pmeta">Every game since Week 2, picked with the ratings each team had going into that week.</p>
    <div class="kpis"><div class="kpi"><b class="num">${Math.round(won / n * 100)}%</b><span>Winners picked</span><small>${won} of ${n}</small></div><div class="kpi"><b class="num">${(brier / n).toFixed(3)}</b><span>Brier score</span><small>0.25 is a coin flip; lower is better</small></div></div>
    <div class="qh" style="margin-top:12px">When Sideline said…</div><div class="acrow ach"><span>Chance</span><span>Games</span><span>Said</span><span>Won</span></div>${rows}
    <p class="pmeta">Close to "said" means the percentages can be trusted.${fav ? ` Betting favorites went ${recTxt(fav)} on the games this app saw lines for.` : ""} Week-by-week records, yours included, are in <button class="linkbtn" data-act="pickem">Pick'em</button>.</p></details>`;
}

/* ---------- team vs team: the game screen's matchup and head-to-head cards for any two teams ---------- */
function rankHist(R) {
  const ids = R.order, n = R.by[ids[0]].hist.length, rh = {}; ids.forEach(id => rh[id] = []);
  for (let i = 0; i < n; i++) [...ids].sort((a, b) => R.by[b].hist[i] - R.by[a].hist[i] || R.by[b].score - R.by[a].score).forEach((id, k) => rh[id].push(k + 1));
  return { rh, n };
}
function cmpGame(A, B) { const t = id => ({ id, abbr: abbr(id), name: tName(id), full: (D.teams[id] || {}).full || tName(id) }); return { id: `cmp-${A}-${B}`, cmp: true, away: t(A), home: t(B), state: "pre" }; }
function openTeamCompare(A, B) {
  const sh = showSheet(`tcmp-${A}-${B}`);
  if (!D.live) { sh.innerHTML = sheetBar("Compare teams") + `<div class="wrap">${liveOnly("Team compare")}</div>`; return; }
  const g = cmpGame(A, B), R = ovrNow(() => reGame(g));
  const recs = buildRecords(seasonGames(), teamMeta(), actualWinner);
  const side = id => { const r = R && R.by[id]; return `<div class="tcs" style="--pc:${deep(id)}">${logo(id)}<b>${esc(tName(id))}</b><span>${recs[id] ? esc(recStr(recs[id])) : ""}${r ? ` · No. ${r.rank}` : ""}</span>${r ? ovrB(r.ovr, "big") : ""}</div>`; };
  const pick = `<label class="srow2"><span>Compare with</span><select data-tcmp="${esc(A)}">${Object.keys(D.teams).filter(t => t !== A).sort((x, y) => tName(x) < tName(y) ? -1 : 1).map(t => `<option value="${esc(t)}" ${t === B ? "selected" : ""}>${esc(tName(t))}</option>`).join("")}</select></label>`;
  let bump = "";
  if (R) { const { rh, n } = rankHist(R); if (n > 1) bump = `<div class="card"><h3>Rank by week</h3>${bumpChart({ hist: rh, lastWk: n }, [A, B])}<div class="bleg">${[A, B].map(id => `<span><i style="background:${tcolor(id)}"></i>${esc(tName(id))}</span>`).join("")}</div></div>`; }
  sh.innerHTML = sheetBar(`${abbr(A)} vs ${abbr(B)}`, [A, B]) + `<div class="wrap"><div class="card"><div class="tcmp">${side(A)}<em>vs</em>${side(B)}</div>${pick}</div>${panes(matchupCombined(g), bump + h2hCard(g))}</div>`;
}
/* re-render whichever screen a matchup card belongs to once its data arrives */
function reGame(g) {
  const sh = $("#sheet"); if (sh.hidden) return; const t = sh.scrollTop;
  if (g.cmp) { if (sh.dataset.key === `tcmp-${g.away.id}-${g.home.id}`) { openTeamCompare(g.away.id, g.home.id); sh.scrollTop = t; } }
  else if (sh.dataset.game === g.id && S.gtab === "overview") { openGame(g.id); sh.scrollTop = t; }
}
document.addEventListener("change", e => { const s = e.target; if (s.matches && s.matches("select[data-tcmp]") && s.value) location.hash = `#tcmp-${s.dataset.tcmp}-${s.value}`; });
