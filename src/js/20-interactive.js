/* =====================================================================
   INTERACTIVE: "What if" on Home, the game flow scrubber, weekly team
   stories you can share, unit rating breakdowns, the clinch tracker and
   the pick'em scoreboard.
   ===================================================================== */

/* ---------- magic numbers (ignore tiebreakers, so they can only ever be a game early, never late) ---------- */
function magicNumbers(id) {
  if (!D.live || D.past || !D.standings) return null;
  const games = seasonGames(), P = playoffPicture(actualWinner, games), R = P.R, meta = P.meta; if (!meta[id]) return null;
  const conf = meta[id].conf, div = meta[id].div, marks = clinchMarks(P, games);
  const G = {}; for (const t in R) G[t] = 0; for (const g of games) if (g.state !== "post") { if (g.home.id in G) G[g.home.id]++; if (g.away.id in G) G[g.away.id]++; }
  const W = t => R[t].w + R[t].t / 2, L = t => R[t].l + R[t].t / 2, tot = t => R[t].w + R[t].l + R[t].t + G[t];
  const vs = (r) => Math.max(0, Math.ceil(tot(id) + 1 - W(id) - L(r)));          // our wins + their losses to finish clear of them
  const worst = rs => rs.reduce((b, r) => { const m = vs(r); return !b || m > b.m ? { m, r } : b; }, null);
  const confIds = Object.keys(R).filter(t => t !== id && meta[t].conf === conf), divIds = confIds.filter(t => meta[t].div === div);
  const seeds = P[conf].seeds, cur = seeds.indexOf(id) + 1, out = { left: G[id], cur, rows: [] };
  // division
  const dLead = P[conf].divOrder[div][0];
  if (marks[id] === "z") out.rows.push({ k: "div", label: `Win the ${div}`, done: true });
  else if (divIds.some(r => W(r) > W(id) + G[id])) out.rows.push({ k: "div", label: `Win the ${div}`, out: true });
  else if (dLead === id) { const w = worst(divIds); out.rows.push({ k: "div", label: `Win the ${div}`, m: w.m, r: w.r }); }
  else out.rows.push({ k: "div", label: `Win the ${div}`, back: (W(dLead) - W(id) + L(id) - L(dLead)) / 2, r: dLead });
  // a playoff spot: finish clear of every team outside the top seven
  if (marks[id] === "x" || marks[id] === "z") out.rows.push({ k: "po", label: "Make the playoffs", done: true });
  else if (marks[id] === "e") out.rows.push({ k: "po", label: "Make the playoffs", out: true });
  else if (cur && cur <= 7) { const w = worst(seeds.slice(7).filter(t => t !== id)); out.rows.push({ k: "po", label: "Make the playoffs", m: w.m, r: w.r }); }
  else { const s7 = seeds[6]; out.rows.push({ k: "po", label: "Make the playoffs", back: (W(s7) - W(id) + L(id) - L(s7)) / 2, r: s7 }); }
  // the bye: only worth showing for a team near the top
  if (cur && cur <= 3) { const w = worst(confIds); if (w.m <= G[id] * 2) out.rows.push({ k: "one", label: "Clinch the No. 1 seed", m: w.m, r: w.r }); }
  return out;
}
const magicLine = x => x.done ? `<b class="mgk ok">Clinched</b>` : x.out ? `<b class="mgk no">Eliminated</b>` : x.m != null ? `<b class="mgk">${x.m}</b>` : `<b class="mgk bk">${x.back % 1 ? x.back.toFixed(1) : x.back} GB</b>`;
function clinchTracker(id) {
  const M = magicNumbers(id); if (!M) return "";
  const nm = tName(id);
  const rows = M.rows.map(x => `<div class="mgrow"><div><span>${esc(x.label)}</span><small>${x.done ? "Locked up" : x.out ? "Mathematically out" : x.m != null ? (x.m === 0 ? "Done once it's official" : `Any mix of ${esc(nm)} wins and ${esc(tName(x.r))} losses adding up to ${x.m}`) : `${esc(tName(x.r))} lead${x.k === "po" ? " for the last spot" : ""}; ${M.left} game${M.left === 1 ? "" : "s"} left`}</small></div>${magicLine(x)}</div>`).join("");
  return `<div class="card"><h3>Clinch tracker<small>Magic numbers</small></h3>${rows}${howTo("Tiebreakers aren't counted, so a number can hit zero a game late, never early.", "A magic number is how many of your wins plus a rival's losses it takes to finish ahead of them for sure. For the playoffs it's measured against every team outside the top seven; GB is games behind the team you're chasing.")}</div>`;
}

/* ---------- "What if": tap W or L on the games left and watch the odds move ---------- */
S.whatIf = S.whatIf || {};
function whatIfCard(id, loaded) {
  if (!loaded || !D.live || D.past || !D.standings) return "";
  const games = seasonGames(), left = games.filter(g => g.state === "pre" && (g.home.id === id || g.away.id === id)).sort((a, b) => a.wk - b.wk);
  if (!left.length) return "";
  const W = S.whatIf, fixed = {}; for (const g of left) if (W[g.id]) fixed[g.id] = W[g.id];
  // folded to one line until you open it (or have picks in it)
  if (!S.wifOpen && !Object.keys(fixed).length) return `<button class="card wif wifc0" data-act="wifopen"><b>What if…</b><span>Pick wins and losses for ${esc(tName(id))}' ${left.length} game${left.length === 1 ? "" : "s"} left and watch the odds move</span><i>›</i></button>`;
  const again = () => { if (($("#view").dataset.tab || "scores") === "scores" && !S.allScores) softRerender(); };
  const base = simPlayoffs(games, null, again), n = Object.keys(fixed).length, alt = n ? simPlayoffs(games, fixed, again) : null;
  const me = buildRecords(games, teamMeta(), actualWinner)[id] || { w: 0, l: 0, t: 0 };
  const pw = left.filter(g => fixed[g.id] === id).length, pl = n - pw;
  const rows = left.map(g => { const op = oppOf(g, id), v = W[g.id];
    return `<div class="wifr"><span class="wk">W${g.wk}</span><span class="vs">${g.home.id === id ? "vs" : "@"}</span>${logo(op.id)}<b>${esc(tName(op.id))}</b><span class="seg mini wifb" role="group" aria-label="Week ${g.wk}, ${g.home.id === id ? "vs" : "at"} ${esc(tName(op.id))}"><button data-act="wif" data-id="${esc(g.id)}" data-team="${esc(id)}" aria-pressed="${v === id}" aria-label="${esc(tName(id))} beat the ${esc(tName(op.id))}, week ${g.wk}">W</button><button data-act="wif" data-id="${esc(g.id)}" data-team="${esc(op.id)}" aria-pressed="${!!v && v !== id}" aria-label="${esc(tName(id))} lose to the ${esc(tName(op.id))}, week ${g.wk}">L</button></span></div>`; }).join("");
  const cell = (label, a, b) => { const d = a != null && b != null ? Math.round((b - a) * 100) : null;
    return `<div class="wifc"><b class="num">${b == null ? "…" : fmtP(b)}${d ? `<i class="${d > 0 ? "up" : "dn"}">${d > 0 ? "+" : "−"}${Math.abs(d)}</i>` : ""}</b><span>${label}</span></div>`; };
  const res = n ? `<div class="wifres"><div class="wifc"><b class="num">${me.w + pw}-${me.l + pl}${me.t ? "-" + me.t : ""}</b><span>Record${n < left.length ? " so far" : ""}</span></div>${cell("Make playoffs", base && base.po[id], alt && alt.po[id])}${cell("Win division", base && base.div[id], alt && alt.div[id])}</div>`
    : `<p class="pmeta">Tap W or L on any game to see how ${esc(tName(id))}' odds change.</p>`;
  if (n && alt) { const key = id + JSON.stringify(fixed); if (S.wifSaid !== key) { S.wifSaid = key; announce(`${tName(id)} ${me.w + pw}-${me.l + pl}${me.t ? "-" + me.t : ""}${n < left.length ? " so far" : ""}. Make playoffs ${fmtP(alt.po[id])}, was ${fmtP(base && base.po[id])}. Win division ${fmtP(alt.div[id])}.`); } }
  const M = magicNumbers(id), mg = M ? M.rows.filter(x => x.m != null || x.done).map(x => `${x.k === "div" ? "Division" : x.k === "po" ? "Playoffs" : "No. 1 seed"} ${x.done ? "clinched" : x.m}`).join(" · ") : "";
  return `<div class="card wif"><div class="cardh"><h3>What if…</h3><small><button class="linkbtn" data-act="wifall" data-id="${esc(id)}">Win out</button>${n ? ` · <button class="linkbtn" data-act="wifall" data-id="">Reset</button>` : ` · <button class="linkbtn" data-act="wifclose">Close</button>`}</small></div>
    ${res}<div class="wifl">${rows}</div>${mg ? `<p class="pmeta">Magic number: ${esc(mg)}. <button class="linkbtn" data-act="goteamtab" data-id="${esc(id)}" data-tab="outlook">Clinch tracker ›</button></p>` : ""}</div>`;
}

/* ---------- weekly team story: the last game in a few lines, shareable as an image ---------- */
S.storyAsked = S.storyAsked || {};
function storyData(id) {
  const n = teamNow(id), g = n.last; if (!g || spoilOn(g) || n.live) return null;
  if (n.next && n.next.date && Date.now() > new Date(n.next.date).getTime()) return null;
  if (g.date && Date.now() - new Date(g.date).getTime() > 14 * 864e5) return null;   // up until the next kickoff (a bye week included)
  const me = g.home.id === id ? g.home : g.away, op = oppOf(g, id), ms = +me.score, os = +op.score;
  const verb = ms > os ? "beat" : ms < os ? "fall to" : "tie", head = `${tName(id)} ${verb} the ${tName(op.id)} ${Math.max(ms, os)}-${Math.min(ms, os)}`;
  let place = "", rec = me.record || "";
  for (const c of D.standings || []) for (const d of c.divs) { const i = d.rows.findIndex(x => x.id === id); if (i >= 0) { const x = d.rows[i]; rec = `${x.w}-${x.l}${+x.t ? "-" + x.t : ""}`; place = `${ordinal(i + 1)} in the ${d.name}`; } }
  const lines = [];
  const sm = D.summaries[g.id];
  if (sm && sm.leaders) { const tl = sm.leaders.find(l => l.id === id); if (tl) tl.items.slice(0, 2).forEach(it => lines.push(`${it.short || shortName(it.name)}: ${it.val}`)); }
  else if (!S.storyAsked[g.id]) { S.storyAsked[g.id] = 1; ensureSummary(g.id).then(ch => { if (ch && (($("#view").dataset.tab || "scores") === "scores")) softRerender(); }).catch(() => {}); }
  const H = lsJSON(OHKEY(), {}), now = H[g.wk] && H[g.wk].po && H[g.wk].po[id], was = H[g.wk - 1] && H[g.wk - 1].po && H[g.wk - 1].po[id];
  const odds = now != null ? `Playoff chances ${fmtP(now)}${was != null && Math.round((now - was) * 100) ? ` (${now > was ? "up" : "down"} ${Math.abs(Math.round((now - was) * 100))})` : ""}` : "";
  const next = n.next ? `Next: ${atVs(n.next, id)} ${tName(oppOf(n.next, id).id)}, ${fmtShortDay(n.next.date)} ${fmtTime(n.next.date)}` : "";
  const wkl = (findGame(g.id)[1] || {}).label || `Week ${g.wk}`;
  return { g, id, op: op.id, won: ms > os, head, sub: [rec, place].filter(Boolean).join(" · "), lines, odds, next, wkl, ms, os };
}
function storyCard(id) {
  const s = storyData(id); if (!s) return "";
  return `<div class="card story" style="--pc:${deep(id)}"><div class="sth"><small>${esc(s.wkl)}</small><b>${esc(s.head)}</b><span>${esc(s.sub)}</span></div>
    <ul>${[...s.lines, s.odds, s.next].filter(Boolean).map(l => `<li>${esc(l)}</li>`).join("")}</ul>
    <button class="chip" data-act="storyshare" data-id="${esc(id)}">Share this story</button></div>`;
}
async function shareStory(id) {
  const s = storyData(id); if (!s) return;
  toast("Making the image…");
  const W = 1080, H = 1350, [cv, x] = cardBase(W, H, deep(id), deep(id));
  const [lm, lo] = await Promise.all([loadImg(fullLogo(id)), loadImg(fullLogo(s.op))]);
  if (lm) { x.globalAlpha = .18; x.drawImage(lm, W - 640, -60, 720, 720); x.globalAlpha = 1; }
  x.fillStyle = "#fff"; x.textAlign = "left";
  x.font = FONT("700 36px"); x.globalAlpha = .85; x.fillText(`${D.season} · ${s.wkl}`.toUpperCase(), 70, 110); x.globalAlpha = 1;
  // the score
  if (lm) x.drawImage(lm, 70, 170, 220, 220); if (lo) x.drawImage(lo, 70, 420, 220, 220);
  x.font = FONT("800 180px"); x.textAlign = "right"; x.globalAlpha = s.won || s.ms === s.os ? 1 : .6; x.fillText(String(s.ms), W - 80, 350); x.globalAlpha = !s.won || s.ms === s.os ? 1 : .6; x.fillText(String(s.os), W - 80, 600); x.globalAlpha = 1;
  x.textAlign = "left"; x.font = FONT("800 68px");
  const wrap = (t, X, Y, max, lh) => { const words = t.split(" "); let line = "", y = Y; for (const w of words) { const tr = line ? line + " " + w : w; if (x.measureText(tr).width > max && line) { x.fillText(line, X, y); line = w; y += lh; } else line = tr; } x.fillText(line, X, y); return y + lh; };
  let y = wrap(s.head.toUpperCase(), 70, 760, W - 140, 74);
  x.font = FONT("600 38px"); x.globalAlpha = .85; x.fillText(s.sub, 70, y + 4); x.globalAlpha = 1; y += 80;
  x.font = FONT("600 40px");
  for (const l of [...s.lines, s.odds, s.next].filter(Boolean)) { x.fillStyle = "#47B874"; x.fillRect(70, y - 22, 12, 12); x.fillStyle = "#fff"; y = wrap(l, 100, y, W - 170, 50) + 12; if (y > H - 120) break; }
  drawBrand(x, W, H);
  await shareCanvas(cv, `${abbr(id)}-${s.wkl.replace(/\s+/g, "")}.png`, s.head);
}

/* ---------- unit rating breakdown: each starter's numbers and where they rank among starters ---------- */
S.unitBd = S.unitBd || null;
const BDSTATS = {
  QB: [["Rating", x => { if (!x.att) return null; const c = v => Math.max(0, Math.min(2.375, v)); return (c((x.cmp / x.att - .3) * 5) + c((x.pyd / x.att - 3) * .25) + c(x.ptd / x.att * 20) + c(2.375 - x.int / x.att * 25)) / 6 * 100; }, 1], ["Yds/g", x => x.gp ? x.pyd / x.gp : null, 0], ["TD", x => x.ptd, 0], ["INT", x => x.int, 0, true], ["EPA/play", (x, a) => a && a.epa, 2]],
  RB: [["Rush yds/g", x => x.gp ? x.ryd / x.gp : null, 0], ["Yds/carry", x => x.car ? x.ryd / x.car : null, 1], ["TD", x => x.rtd + x.td, 0], ["Rec yds/g", x => x.gp ? x.yds / x.gp : null, 0], ["Yds over exp.", (x, a) => a && a.ryoe, 2]],
  WR: [["Yds/g", x => x.gp ? x.yds / x.gp : null, 0], ["Yds/target", x => x.tgt ? x.yds / x.tgt : null, 1], ["TD", x => x.td, 0], ["Catch %", x => x.tgt ? x.rec / x.tgt * 100 : null, 0], ["Separation", (x, a) => a && a.sep, 1]],
  DL: [["Sacks", x => x.sacks, 1], ["TFL", x => x.tfl, 0], ["Pressures", (x, a) => a && a.prs, 0], ["Tackles", x => x.tk, 0]],
  LB: [["Tackles", x => x.tk, 0], ["TFL", x => x.tfl, 0], ["Sacks", x => x.sacks, 1], ["Passes def.", x => x.pd, 0]],
  DB: [["Passes def.", x => x.pd, 0], ["INT", x => x.ints, 0], ["Rating allowed", (x, a) => a && a.ratA, 1, true], ["Tackles", x => x.tk, 0]]
};
BDSTATS.TE = BDSTATS.WR;
function unitBreakdown(id, u, R) {
  const L = R.by[id] && R.by[id].lineup, st = L && L[u], defs = BDSTATS[u];
  if (!st || !st.length || !defs) return `<p class="pmeta ubd">${u === "OL" ? "The line is graded on team numbers: sacks allowed, rushing efficiency and pressure." : "Graded on team numbers, not individual players."}</p>`;
  const ply = peek("pfeedply") || {}, nfv = nflverseFor(R.lastWk), nfp = nfv && nfv.players || {};
  // everyone who starts at this spot, league-wide, ranks each number
  const pool = []; for (const t of Object.keys(R.by)) ((R.by[t].lineup || {})[u] || []).forEach(p => { if (p.w >= .5) pool.push(p.id); });
  const val = (pid, f) => { const x = ply[pid]; if (!x) return null; const v = f(x, nfp[pid] && nfp[pid].adv); return v == null || !isFinite(+v) ? null : +v; };
  const rank = (pid, f, low) => { const v = val(pid, f); if (v == null) return null; const vs = pool.map(p => val(p, f)).filter(z => z != null); return { r: 1 + vs.filter(z => low ? z < v : z > v).length, n: vs.length }; };
  const rows = st.map(p => { const x = ply[p.id];
    const cells = defs.map(([lab, f, dp, low]) => { const v = val(p.id, f), rk = p.w >= .5 ? rank(p.id, f, low) : null, top = rk && rk.r <= Math.ceil(rk.n / 4), bot = rk && rk.r > rk.n - Math.ceil(rk.n / 4);
      return `<div class="bdc"><span class="srx">${esc(lab)} ${v == null ? "not available" : v.toFixed(dp)}${rk ? `, ${ordinal(rk.r)} of ${rk.n} starters` : ""}</span><b aria-hidden="true">${v == null ? "–" : v.toFixed(dp)}</b><span aria-hidden="true">${esc(lab)}</span>${rk ? `<em class="${top ? "hi" : bot ? "lo" : ""}" aria-hidden="true">${ordinal(rk.r)}</em>` : ""}</div>`; }).join("");
    return `<div class="bdp"><button class="tlink" data-act="player" data-id="${esc(p.id)}"><b>${esc(p.name || (x && x.n) || "Player")}</b><small>${p.w >= .5 ? "Starter" : "Rotation"}${x && x.gp ? ` · ${x.gp} games` : ""}</small></button><div class="bdcs">${cells}</div></div>`; }).join("");
  return `<div class="ubd">${rows}<p class="pmeta">Ranks are among the ${pool.length} starters at this spot across the league.</p></div>`;
}

/* ---------- the pick'em scoreboard: you against Sideline on the games you picked ---------- */
function pkScoreboard(rec) {
  if (!(rec.me[0] + rec.me[1])) return "";
  const run = a => { let cur = 0; const last = a.length ? a[a.length - 1] : null; for (let i = a.length - 1; i >= 0 && a[i] === last; i--) cur++; let best = 0, k = 0; for (const v of a) { k = v ? k + 1 : 0; best = Math.max(best, k); } return { cur, hot: last === true, best }; };
  const me = run(rec.seq.me), sl = run(rec.seq.slm);
  let wW = 0, wL = 0, wT = 0; const strip = [];
  for (const [wk, W] of Object.entries(rec.weeks).sort((a, b) => a[0] - b[0])) { if (!(W.me[0] + W.me[1])) { strip.push(`<i title="Week ${wk}: no picks"></i>`); continue; }
    const d = W.me[0] - W.slm[0]; if (d > 0) wW++; else if (d < 0) wL++; else wT++;
    strip.push(`<i class="${d > 0 ? "w" : d < 0 ? "l" : "t"}" title="Week ${wk}: you ${W.me[0]}, Sideline ${W.slm[0]}">${wk}</i>`); }
  const lead = rec.me[0] - rec.slOnMine[0];
  const st = (who, s) => s.cur ? `${who} ${s.hot ? `${s.cur} right in a row` : `${s.cur} wrong in a row`} · best ${s.best}` : "";
  return `<div class="pksb"><div class="pkside${lead >= 0 ? " lead" : ""}"><small>You</small><b class="num">${rec.me[0]}</b></div><div class="pkmid"><span>${lead === 0 ? "All square" : lead > 0 ? `You +${lead}` : `Sideline +${-lead}`}</span><small>on the ${rec.me[0] + rec.me[1]} games you picked</small></div><div class="pkside${lead <= 0 ? " lead" : ""}"><small>Sideline</small><b class="num">${rec.slOnMine[0]}</b></div></div>
    <div class="pkweeks">${strip.join("")}</div><p class="pmeta">Weeks won: you ${wW}, Sideline ${wL}${wT ? `, tied ${wT}` : ""}.${[st("You:", me), st("Sideline:", sl)].filter(Boolean).map(t => " " + t + ".").join("")}</p>`;
}

/* ---------- game flow scrubber: drag across the win probability chart to replay the game ---------- */
function wpScrubAt(g, sm, i) {
  const box = $("#wpscrub"); if (!box || !sm.wpp) return;
  const p = sm.wpp[Math.max(0, Math.min(sm.wpp.length - 1, i))]; if (!p) return;
  const [q, clk, as, hs, txt, team, yte] = p, v = sm.wp[i];
  box.hidden = false;
  const poss = team === g.home.id ? g.home : team === g.away.id ? g.away : null;
  // the home team defends the left end zone and drives right; the away team drives left
  const bx = poss && yte != null ? (poss === g.home ? 100 - yte : yte) : null;
  box.innerHTML = `<div class="wpsh"><b>${q > 4 ? "OT" : "Q" + q} ${esc(clk || "")}</b><span>${esc(g.away.abbr)} ${as} · ${esc(g.home.abbr)} ${hs}</span><em>${esc(v >= .5 ? g.home.abbr : g.away.abbr)} ${Math.round(Math.max(v, 1 - v) * 100)}%</em></div>
    <div class="wpfield" style="--ca:${tcolor(g.away.id)};--ch:${tcolor(g.home.id)}"><span class="eza">${esc(g.away.abbr)}</span><span class="ezh">${esc(g.home.abbr)}</span>${bx != null ? `<i class="wpball${poss === g.home ? " r" : " l"}" style="left:${(8.33 + bx * .8333).toFixed(2)}%"></i>` : ""}</div>
    <p>${esc(txt || "")}</p>`;
}
let WPREPLAY = null;
function wpReplay(g, sm, btn) {
  if (WPREPLAY) { clearInterval(WPREPLAY); WPREPLAY = null; btn.textContent = "▶ Replay the game"; return; }
  let i = 0; btn.textContent = "■ Stop";
  const n = sm.wp.length, wrap = $("#wpwrap"), xl = $("#wpx");
  WPREPLAY = setInterval(() => {
    if (!btn.isConnected || i >= n) { clearInterval(WPREPLAY); WPREPLAY = null; if (btn.isConnected) btn.textContent = "▶ Replay the game"; return; }
    if (wrap && wrap._wpx && xl) { const x = wrap._wpx(i); xl.setAttribute("x1", x); xl.setAttribute("x2", x); xl.setAttribute("visibility", "visible"); }
    wpScrubAt(g, sm, i); i++;
  }, Math.max(60, Math.min(160, 9000 / n)));
}

/* ---------- "jump to" buttons for your team's players in a long list (instead of repeating their rows in a box) ---------- */
function jumpTo(list, shown) {
  if (!list.length) return "";
  return `<div class="jumpto"><span>${PREF.my.length > 1 ? "Your teams" : "Your team"}</span>${list.slice(0, 6).map(([id, name, i]) => `<button class="chip" data-act="${i < shown ? "jumprow" : "player"}" data-id="${esc(id)}">${esc(shortName(name))} <small>${ordinal(i + 1)}</small></button>`).join("")}</div>`;
}
/* ---------- the Home team card while your game is on: down and distance, and a win-probability bar ---------- */
function liveHeroExtra(g, id) {
  const sm = D.summaries[g.id], wpH = sm && sm.wp && sm.wp.length ? sm.wp[sm.wp.length - 1] : g.wpH != null ? +g.wpH : null;
  const dn = g.down ? `<span class="hdown${g.redzone ? " rz" : ""}">${esc(abbr(g.poss))} ball · ${esc(g.down)}${g.redzone ? " · red zone" : ""}</span>` : "";
  if (wpH == null || !isFinite(wpH)) return dn;
  const p = g.home.id === id ? wpH : 1 - wpH;
  return `${dn}<span class="hwp" title="Chance to win"><i style="width:${(p * 100).toFixed(1)}%"></i></span><small class="hwpl">${Math.round(p * 100)}% to win</small>`;
}
/* ---------- taps ---------- */
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-act]"); if (!t || !D) return;
  const a = t.dataset.act, id = t.dataset.id;
  if (a === "wifopen") { S.wifOpen = true; softRerender(); }
  else if (a === "injmore") { S.injOpen[id] = !S.injOpen[id]; softRerender(); }
  else if (a === "wif") { if (S.whatIf[id] === t.dataset.team) delete S.whatIf[id]; else S.whatIf[id] = t.dataset.team; softRerender(); }
  else if (a === "wifall") { const tid = id; for (const g of seasonGames()) if (g.state === "pre" && (g.home.id === homeTeam() || g.away.id === homeTeam())) { if (tid) S.whatIf[g.id] = tid; else delete S.whatIf[g.id]; } softRerender(); }
  else if (a === "wifclose") { S.wifOpen = false; softRerender(); }
  else if (a === "jumprow") { const row = document.querySelector(`#view .lrow[data-id="${CSS.escape(id)}"]`); if (!row) { go("#player-" + id); return; }
    row.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "center" }); row.classList.remove("jumped"); void row.offsetWidth; row.classList.add("jumped"); }
  else if (a === "storyshare") shareStory(id);
  else if (a === "unitbd") { S.unitBd = S.unitBd === id ? null : id; const sh = $("#sheet"), mm = (sh.dataset.key || "").match(/^team-(\d+)$/); if (mm) { const tp = sh.scrollTop; openTeam(mm[1]); sh.scrollTop = tp; } refocus(`.unit[data-act="unitbd"][data-id="${CSS.escape(id)}"]`); }
  else if (a === "wpreplay") { const gid = $("#sheet").dataset.game || S.sel, [g] = findGame(gid), sm = D.summaries[gid]; if (g && sm && sm.wpp) wpReplay(g, sm, t); }
});
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches('.unit[data-act="unitbd"]')) { e.preventDefault(); e.target.click(); } });
/* ---------- VoiceOver helpers ---------- */
// a polite live region that stays on the page, so results computed after a tap get read out
function announce(msg) {
  let el = document.getElementById("srlive");
  if (!el) { el = document.createElement("div"); el.id = "srlive"; el.className = "srx"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); document.body.appendChild(el); }
  el.textContent = ""; setTimeout(() => { el.textContent = msg; }, 60);
}
// a redraw replaces the tapped button; put focus back on its replacement so VoiceOver stays in place
function refocus(sel) { requestAnimationFrame(() => { const b = document.querySelector(sel); if (b) b.focus({ preventScroll: true }); }); }
/* the win-probability scrubber for VoiceOver and keyboards: an adjustable slider over the same moments */
function wpSliderText(g, sm, i) {
  const p = sm.wpp && sm.wpp[Math.max(0, Math.min(sm.wpp.length - 1, i))], v = sm.wp[i];
  if (!p) return v == null ? "" : `Kickoff. ${v >= .5 ? g.home.abbr : g.away.abbr} ${Math.round(Math.max(v, 1 - v) * 100)} percent to win.`;
  const [q, clk, as, hs, txt] = p;
  return `${q > 4 ? "Overtime" : "Quarter " + q} ${clk || ""}. ${g.away.abbr} ${as}, ${g.home.abbr} ${hs}. ${v >= .5 ? g.home.abbr : g.away.abbr} ${Math.round(Math.max(v, 1 - v) * 100)} percent to win. ${txt || ""}`;
}
