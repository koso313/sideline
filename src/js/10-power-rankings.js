/* =====================================================================
   POWER RANKINGS: a blended index, recomputed after every week
   Sources: ESPN FPI · schedule-adjusted scoring margin · record ·
   strength of record (ESPN) · last-4-games form. Offense/defense ranks
   come from opponent-adjusted points scored and allowed.
   ===================================================================== */
S.stView = S.stView || "div";
async function loadFPI() {
  return cached("fpi", 60 * 60e3, async () => {
    const d = await getJSON(`https://site.api.espn.com/apis/fitt/v3/sports/football/nfl/powerindex?season=${D.season}`);
    const names = ((d.categories || [])[0] || {}).names || [];
    const ix = n => names.indexOf(n), out = {};
    for (const t of d.teams || []) { const c = (t.categories || []).find(x => x.name === "fpi") || {}; const v = c.values || []; out[t.team.id] = { fpi: v[ix("fpi")], off: v[ix("epaoffense")], def: v[ix("epadefense")], st: v[ix("epaspecialteams")], sor: v[ix("accomplishmentrank")], rank: v[ix("fpirank")] }; }
    return out;
  });
}
function powerModel(games, uptoWeek) {
  const done = games.filter(g => g.state === "post" && g.wk <= uptoWeek);
  const ids = Object.keys(D.teams), G = {};
  ids.forEach(id => G[id] = []);
  for (const g of done) { const h = g.home.id, a = g.away.id, hs = +g.home.score, as = +g.away.score; if (!G[h] || !G[a]) continue; G[h].push({ opp: a, f: hs, a: as, wk: g.wk }); G[a].push({ opp: h, f: as, a: hs, wk: g.wk }); }
  const all = done.flatMap(g => [+g.home.score, +g.away.score]); const L = all.length ? all.reduce((x, y) => x + y, 0) / all.length : 22;
  let o = {}, d = {}; ids.forEach(id => { o[id] = 0; d[id] = 0; });
  for (let it = 0; it < 40; it++) {
    const o2 = {}, d2 = {};
    for (const id of ids) { const gs = G[id]; if (!gs.length) { o2[id] = 0; d2[id] = 0; continue; }
      const cap = x => Math.max(-24, Math.min(24, x));
      o2[id] = gs.reduce((s, x) => s + cap(x.f - L) + d[x.opp], 0) / gs.length;
      d2[id] = gs.reduce((s, x) => s + cap(L - x.a) + o[x.opp], 0) / gs.length; }
    const mo = ids.reduce((s, i) => s + o2[i], 0) / ids.length, md = ids.reduce((s, i) => s + d2[i], 0) / ids.length;
    ids.forEach(i => { o[i] = o2[i] - mo; d[i] = d2[i] - md; });
  }
  const out = {};
  for (const id of ids) {
    const gs = G[id], w = gs.filter(x => x.f > x.a).length, t = gs.filter(x => x.f === x.a).length;
    const last = gs.slice().sort((x, y) => y.wk - x.wk).slice(0, 4);
    out[id] = { srs: o[id] + d[id], off: o[id], def: d[id], pct: gs.length ? (w + t / 2) / gs.length : 0, form: last.length ? last.reduce((s, x) => s + Math.max(-21, Math.min(21, x.f - x.a)) + (o[x.opp] + d[x.opp]), 0) / last.length : 0, w, l: gs.length - w - t, t, gp: gs.length };
  }
  return out;
}
const zs = (ids, f) => { const v = ids.map(f), m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 1; const o = {}; ids.forEach((id, i) => o[id] = (v[i] - m) / sd); return o; };
const rankBy = (ids, score, asc) => { const s = [...ids].sort((a, b) => asc ? score[a] - score[b] : score[b] - score[a]); const r = {}; s.forEach((id, i) => r[id] = i + 1); return r; };
function powerRankings(games, fpi) {
  const ids = Object.keys(D.teams);
  const lastWk = Math.max(0, ...games.filter(g => g.state === "post").map(g => g.wk));
  const hist = {}; ids.forEach(id => hist[id] = []);
  let cur = null;
  for (let w = 1; w <= lastWk; w++) {
    const M = powerModel(games, w);
    const zS = zs(ids, id => M[id].srs), zP = zs(ids, id => M[id].pct), zF = zs(ids, id => M[id].form);
    const isNow = w === lastWk && fpi;
    const zFpi = isNow ? zs(ids, id => (fpi[id] || {}).fpi || 0) : null, zSor = isNow ? zs(ids, id => -((fpi[id] || {}).sor || 16)) : null;
    const score = {};
    ids.forEach(id => score[id] = isNow ? .35 * zS[id] + .25 * zFpi[id] + .15 * zP[id] + .15 * zF[id] + .10 * zSor[id] : .5 * zS[id] + .25 * zP[id] + .25 * zF[id]);
    const rk = rankBy(ids, score);
    ids.forEach(id => hist[id].push(rk[id]));
    if (w === lastWk) cur = { M, score, rk, src: { srs: rankBy(ids, Object.fromEntries(ids.map(i => [i, M[i].srs]))), rec: rankBy(ids, Object.fromEntries(ids.map(i => [i, M[i].pct + M[i].srs / 1000]))), form: rankBy(ids, Object.fromEntries(ids.map(i => [i, M[i].form]))), fpi: fpi ? rankBy(ids, Object.fromEntries(ids.map(i => [i, (fpi[i] || {}).fpi || -99]))) : null, sor: fpi ? Object.fromEntries(ids.map(i => [i, (fpi[i] || {}).sor])) : null, off: rankBy(ids, Object.fromEntries(ids.map(i => [i, M[i].off]))), def: rankBy(ids, Object.fromEntries(ids.map(i => [i, M[i].def]))) } };
  }
  return { cur, hist, lastWk };
}
function spark(arr) {
  if (arr.length < 2) return "";
  const W = 64, H = 22, x = i => (i / (arr.length - 1)) * (W - 4) + 2, y = r => 2 + (r - 1) / 31 * (H - 4);
  const last = arr[arr.length - 1];
  return `<svg class="spk" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M${arr.map((r, i) => x(i).toFixed(1) + "," + y(r).toFixed(1)).join("L")}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="${x(arr.length - 1)}" cy="${y(last)}" r="2.4" fill="currentColor"/></svg>`;
}
function bumpChart(P, focus) {
  const W = 600, Hh = 260, pl = 30, pr = 56, pt = 12, pb = 24, n = P.lastWk;
  if (n < 2) return "";
  const x = w => pl + (w - 1) / (n - 1) * (W - pl - pr), y = r => pt + (r - 1) / 31 * (Hh - pt - pb);
  const grid = [1, 8, 16, 24, 32].map(r => `<line x1="${pl}" x2="${W - pr}" y1="${y(r)}" y2="${y(r)}" stroke="var(--line)" stroke-dasharray="2 4"/><text x="${pl - 6}" y="${y(r) + 4}" text-anchor="end">${r}</text>`).join("");
  const xt = Array.from({ length: n }, (_, i) => i + 1).filter(w => w === 1 || w === n || w % 3 === 0).map(w => `<text x="${x(w)}" y="${Hh - 6}" text-anchor="middle">Wk ${w}</text>`).join("");
  const lines = focus.map(id => { const h = P.hist[id]; return `<path d="M${h.map((r, i) => x(i + 1).toFixed(1) + "," + y(r).toFixed(1)).join("L")}" fill="none" stroke="${tcolor(id)}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${x(n)}" cy="${y(h[n - 1])}" r="4.5" fill="${tcolor(id)}" stroke="var(--surface)" stroke-width="2"/><text x="${x(n) + 9}" y="${y(h[n - 1]) + 4}" font-weight="700" style="fill:var(--ink)">${esc(abbr(id))} ${h[n - 1]}</text>`; }).join("");
  return `<svg viewBox="0 0 ${W} ${Hh}" class="bump" role="img" aria-label="Power ranking by week for ${esc(focus.map(abbr).join(", "))}">${grid}${xt}${lines}</svg>`;
}
function renderPower() {
  if (!D.live) { $("#view").innerHTML = liveOnly("Power rankings"); return; }
  const loaded = D.weeks.filter(w => w.type === 2).every(w => w.games);
  const fpi = peek("fpi");
  if (!loaded || fpi === undefined) {
    $("#view").innerHTML = spinner("Building power rankings…");
    Promise.all([ensureSeason(), loadFPI().catch(() => null)]).then(() => { if ($("#view").dataset.tab === "standings" && S.stView === "power") rerender(); });
    return;
  }
  const P = powerRankings(seasonGames(), fpi);
  if (!P.cur) { $("#view").innerHTML = `<p class="empty">Power rankings start after Week 1.</p>`; return; }
  const ids = Object.keys(D.teams).sort((a, b) => P.cur.rk[a] - P.cur.rk[b]);
  const focus = (PREF.my.length ? PREF.my : ids.slice(0, 3)).filter(id => P.hist[id]);
  const src = P.cur.src;
  const row = id => {
    const h = P.hist[id], now = h[h.length - 1], prev = h[h.length - 2], mv = prev ? prev - now : 0, M = P.cur.M[id];
    const chips = [["ESPN FPI", src.fpi && src.fpi[id]], ["Adj. margin", src.srs[id]], ["Record", src.rec[id]], ["Last 4", src.form[id]], ["Str. of record", src.sor && src.sor[id]]].filter(c => c[1]);
    return `<details class="prow2${isMine(id) ? " mine" : ""}"><summary><span class="sn">${now}</span><span class="mv2 ${mv > 0 ? "up" : mv < 0 ? "dn" : ""}">${mv > 0 ? "▲" + mv : mv < 0 ? "▼" + -mv : "–"}</span>${logo(id)}<div class="txt"><b>${esc(tName(id))}</b><span>${recStr(M)} · <em>OFF ${ordinal(src.off[id])}</em> · <em>DEF ${ordinal(src.def[id])}</em></span></div><span class="spkw" style="color:${tcolor(id)}">${spark(h)}</span></summary>
      <div class="srcs"><div class="qh" style="margin-top:2px">How the sources rank them</div><div class="srcg">${chips.map(([l, r]) => `<div><b>${ordinal(r)}</b><span>${l}</span></div>`).join("")}</div>
      <p class="pmeta">Offense ${M.off >= 0 ? "+" : ""}${M.off.toFixed(1)} and defense ${M.def >= 0 ? "+" : ""}${M.def.toFixed(1)} points per game vs. an average team, adjusted for opponents.</p>${tbtn(id, "Open team page →")}</div></details>`;
  };
  const half = Math.ceil(ids.length / 2);
  $("#view").innerHTML = `<div class="card"><h3>Power rankings · after Week ${P.lastWk}</h3>
      <p class="pmeta">A blended index from five sources: ESPN's Football Power Index (25%), each team's scoring margin adjusted for strength of schedule (35%), record (15%), form over the last four games (15%) and ESPN's strength of record (10%). Earlier weeks use the margin, record and form only. Recomputed after every game.</p>
      ${bumpChart(P, focus)}<div class="bleg">${focus.map(id => `<span><i style="background:${tcolor(id)}"></i>${esc(tName(id))}</span>`).join("")}</div></div>` +
    panes(`<div class="card plist">${ids.slice(0, half).map(row).join("")}</div>`, `<div class="card plist">${ids.slice(half).map(row).join("")}</div>`) +
    `<p class="note">Tap a team to see how each source ranks it. OFF and DEF are opponent-adjusted points scored and allowed.</p>`;
}


