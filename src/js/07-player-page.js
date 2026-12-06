/* =====================================================================
   PLAYER PAGE
   ===================================================================== */
S.plTab = S.plTab || "overview";
function openPlayer(id) {
  const sh = showSheet("player-" + id, () => { S.plTab = "overview"; });
  if (!D.live) { sh.innerHTML = sheetBar("Player") + `<div class="wrap">${liveOnly("Player details")}</div>`; return; }
  const bio = peek("ath-" + id);
  if (!bio) {
    sh.innerHTML = sheetBar("Player") + `<div class="wrap">${spinner()}</div>`;
    Promise.all([cached("ath-" + id, 60 * 60e3, () => getJSON(`${WAPI}/athletes/${id}`)), cached("athov-" + id, 10 * 60e3, () => getJSON(`${WAPI}/athletes/${id}/overview`)).catch(() => null), cached("athlog-" + id, 10 * 60e3, () => getJSON(`${WAPI}/athletes/${id}/gamelog`)).catch(() => null)])
      .then(() => { if (!sh.hidden && sh.dataset.key === "player-" + id) openPlayer(id); })
      .catch(() => { sh.innerHTML = sheetBar("Player") + `<div class="wrap"><p class="empty">Couldn't load this player.</p></div>`; });
    return;
  }
  const a = bio.athlete || {}, tid = (a.team || {}).id, pos = (a.position || {}).abbreviation || "";
  const ov = peek("athov-" + id) || {};
  BOX = boxLines();
  if (recentGames().some(g => !D.summaries[g.id])) ensureLiveBoxes().then(ch => { const s2 = $("#sheet"); if (ch && !s2.hidden && s2.dataset.key === "player-" + id) softRerender(); }).catch(() => {});
  const bx = BOX[id], playing = bx || null;
  const facts = [["Age", a.age], ["Height", a.displayHeight], ["Weight", a.displayWeight], ["College", (a.college || {}).name], ["Experience", a.displayExperience], ["Draft", a.displayDraft], ["Born", a.displayBirthPlace], ["Status", (a.status || {}).name]].filter(f => f[1]);
  const t2 = D.teams[tid] || {}, sec = /^[0-9a-f]{6}$/i.test(t2.alt || "") ? "#" + t2.alt : "rgba(255,255,255,.4)";
  const hero = `<section class="phero${tid ? " haslogo" : ""}" style="--pc:${deep(tid)};--sc:${sec}">${tid ? `<span class="hstripe"></span><img class="hlogo" src="${esc(safeUrl(`https://a.espncdn.com/i/teamlogos/nfl/500/${String(abbr(tid)).toLowerCase()}.png`) || logoSrc(tid))}" alt="" onerror="this.src='${esc(logoSrc(tid))}'">` : ""}
     <span class="hs xl${a.headshot ? "" : " nophoto"}">${a.headshot ? `<img class="ph" src="${esc(safeUrl(a.headshot.href) || "")}" alt="" onerror="this.parentNode.classList.add('nophoto');this.remove()">` : ""}</span>
     <div><div class="pn">${esc(a.displayName || "")}</div><div class="ps">${esc(a.displayJersey || "")} · ${esc(pos)}${tid ? " · " : ""}${tid ? tbtn(tid, esc(tName(tid))) : ""}</div>${playing && playing.live ? `<button class="livegame" data-act="game" data-id="${esc(playing.gid)}">${liveTag} ${esc(playing.g.away.abbr)} ${esc(playing.g.away.score)}, ${esc(playing.g.home.abbr)} ${esc(playing.g.home.score)} · ${esc(playing.g.detail)}</button>` : ""}</div></section>`;
  const tabs = [["overview", "Overview"], ["log", "Game log"], ["career", "Career"]];
  const cmpBtn = `<button class="star hcmp" data-act="compare" data-id="${esc(id)}" aria-label="Compare with another player" title="Compare">${CMPI}</button>`;
  sh.innerHTML = sheetBar(a.shortName || a.displayName || "Player", tid ? [tid] : null) + `<div class="wrap">${hero.replace("</section>", cmpBtn + "</section>")}<div class="seg">${tabs.map(([k, l]) => `<button data-act="pltab" data-id="${k}" aria-pressed="${S.plTab === k}">${l}</button>`).join("")}</div><div id="plbody"></div></div>`;
  fitLine(sh.querySelector(".phero .pn"), 16);
  const el = $("#plbody");
  if (S.plTab === "overview") {
    const ss = (a.statsSummary || {}).statistics || [];
    const st = ov.statistics || {}, names = st.names || [];
    const split = (st.splits || [])[0];
    // season row with today's game folded in when ESPN hasn't counted it yet
    let row = null, A = null;
    const vals = {};
    for (const x of ss) { const k = groupKey(x.name, names.length ? names : ss.map(y => y.name)), v = numOf(x.value ?? x.displayValue); if (k && v != null) vals[k] = v; }
    if (split) names.forEach((n, i) => { const k = groupKey(n, names), v = numOf(split.stats[i]); if (k && v != null) vals[k] = v; });
    A = liveAdjust(id, vals);
    if (split) row = split.stats.map((v, i) => { const k = groupKey(names[i], names); return k && k in A.vals && Math.abs(A.vals[k] - (vals[k] ?? A.vals[k])) > 1e-9 ? `${fmtStat(k, A.vals[k])}${dlt(k, A.delta[k])}` : esc(v); });
    const statTable = split ? `<div class="card"><h3>${esc(st.displayName || "Season")}${A.live ? " " + liveTag : ""}</h3><div class="scroll-x" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table><thead><tr>${(st.labels || []).map(l => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody><tr>${row.map(v => `<td>${v}</td>`).join("")}</tr>${(st.splits || []).slice(1, 2).map(sp => `<tr class="proj">${sp.stats.map(v => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div><p class="pmeta">${(st.splits || []).slice(0, 2).map(sp => esc(sp.displayName)).join(" · then ")}${A.live ? " · includes today's game so far" : ""}</p></div>` : "";
    const gpLog = (() => { const lg2 = peek("athlog-" + id); return lg2 ? logTotals(lg2).n + (BOX[id] && !(lg2.events || {})[BOX[id].gid] ? 1 : 0) : null; })();
    const tileHeat = s2 => { const k = groupKey(s2.name, names.length ? names : ss.map(x => x.name)); const tot = k && A.vals[k] != null ? A.vals[k] : numOf(s2.value ?? s2.displayValue); return heatRank(s2.rankDisplayValue, s2.name, posGroup(pos), gpLog && tot != null ? tot / gpLog : null); };
    // tiles always show the reconciled totals: ESPN's profile feed can lag its stats feed
    const kpiVal = s2 => { const k = groupKey(s2.name, names.length ? names : ss.map(x => x.name)); return k && k in A.vals ? `${fmtStat(k, A.vals[k])}${dlt(k, A.delta[k])}` : esc(s2.displayValue); };
    const news = ov.rotowire && ov.rotowire.headline ? `<div class="card"><h3>Latest</h3><p style="margin:0">${esc(ov.rotowire.headline)}</p></div>` : "";
    el.innerHTML = (ss.length ? `<div class="card"><h3>${esc((a.statsSummary || {}).displayName || "This season")}</h3><div class="kpis">${ss.slice(0, 4).map(s => `<div class="kpi ${tileHeat(s)}"><b class="num">${kpiVal(s)}</b><span>${esc(s.shortDisplayName || s.displayName)}</span>${s.rankDisplayValue ? `<em>${esc(s.rankDisplayValue)} in NFL</em>` : ""}</div>`).join("")}</div>${tid && !D.past ? milestoneLine(tid, id) : ""}</div>` : "") + usageCard(id) +
      news + statTable + recentGamesHTML(id, pos) + vsOppHTML(id, pos, tid) + `<div class="card"><h3>Bio</h3>${facts.map(([k, v]) => `<div class="srank"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>`;
  } else if (S.plTab === "log") {
    const lg = peek("athlog-" + id);
    if (!lg) { el.innerHTML = spinner(); cached("athlog-" + id, 10 * 60e3, () => getJSON(`${WAPI}/athletes/${id}/gamelog${D.past ? "?season=" + D.season : ""}`)).then(() => openPlayer(id)).catch(() => { el.innerHTML = `<p class="empty">No game log available.</p>`; }); return; }
    const stype = (lg.seasonTypes || []).find(s => /regular/i.test(s.displayName)) || (lg.seasonTypes || [])[0];
    const evs = stype ? (stype.categories || []).flatMap(c => c.events || []) : [];
    const sched = tid && peek("sched-" + tid);
    if (tid && !sched) teamSchedule(tid).then(() => softRerender()).catch(() => {});
    const names = lg.names || [], labels = lg.labels || [], PG = posGroup(pos);
    const byWk = {}; for (const e of evs) { const m = (lg.events || {})[e.eventId] || {}; if (m.week) byWk[m.week] = { e, m }; }
    // the latest game, from its box score, when the log hasn't caught up (or it's live)
    const bx = BOX[id], curWk = (D.weeks[D.week - 1] || {}).num;
    if (bx && curWk && !(lg.events || {})[bx.gid]) byWk[curWk] = { box: bx };
    const fut = {}; if (sched) for (const ev of schedEvents(sched)) if (ev.type === 2) fut[ev.week] = ev;
    const bye = sched && sched.byeWeek;
    const boxCell = (b, n) => { const k = groupKey(n, names); if (!k) return "–"; const v = Object.assign({}, b.s); derive(v);
      if (k === "passing.completionPct") return b.s["passing.passingAttempts"] ? (b.s["passing.completions"] / b.s["passing.passingAttempts"] * 100).toFixed(1) : "–";
      if (k === "passing.yardsPerPassAttempt") return b.s["passing.passingAttempts"] ? (b.s["passing.passingYards"] / b.s["passing.passingAttempts"]).toFixed(1) : "–";
      if (k === "passing.QBRating") return b.s["passing.passingAttempts"] ? rating(b.s["passing.completions"], b.s["passing.passingAttempts"], b.s["passing.passingYards"], b.s["passing.passingTouchdowns"], b.s["passing.interceptions"]).toFixed(1) : "–";
      if (k === "rushing.yardsPerRushAttempt") return b.s["rushing.rushingAttempts"] ? (b.s["rushing.rushingYards"] / b.s["rushing.rushingAttempts"]).toFixed(1) : "–";
      if (k === "receiving.yardsPerReception") return b.s["receiving.receptions"] ? (b.s["receiving.receivingYards"] / b.s["receiving.receptions"]).toFixed(1) : "–";
      return k in b.s ? fmtStat(k, b.s[k]) : "–"; };
    const rows = [];
    for (let wk = 1; wk <= 18; wk++) {
      const r = byWk[wk];
      if (r && r.e) { const m = r.m; rows.push(`<tr><td>${wk}</td><td>${esc((m.atVs || "") + " " + ((m.opponent || {}).abbreviation || ""))}</td><td class="res"><i class="${esc(m.gameResult || "")}">${esc(m.gameResult || "")}</i> ${esc(m.score || "")}</td>${r.e.stats.map((v, i) => { const c = heat(PG, names[i], v); return `<td${c ? ` class="hc ${c}"` : ""}>${esc(v)}</td>`; }).join("")}</tr>`); }
      else if (r && r.box) { const g = r.box.g, home = g.home.id === tid, me = home ? g.home : g.away, op = home ? g.away : g.home;
        rows.push(`<tr class="${r.box.live ? "liverow" : ""}"><td>${wk}</td><td>${home ? "vs" : "@"} ${esc(op.abbr)}</td><td>${r.box.live ? liveTag : `<i class="${+me.score > +op.score ? "W" : +me.score < +op.score ? "L" : "T"}">${+me.score > +op.score ? "W" : +me.score < +op.score ? "L" : "T"}</i>`} ${esc(me.score)}-${esc(op.score)}</td>${names.map(n => { const v = boxCell(r.box, n), c = v === "–" ? "" : heat(PG, n, v); return `<td${c ? ` class="hc ${c}"` : ""}>${v}</td>`; }).join("")}</tr>`); }
      else if (wk === bye) rows.push(`<tr class="byerow"><td>${wk}</td><td colspan="${labels.length + 2}">Bye week</td></tr>`);
      else if (fut[wk] && fut[wk].state !== "post") rows.push(`<tr class="futrow"><td>${wk}</td><td>${fut[wk].home ? "vs" : "@"} ${esc(abbr(fut[wk].opp))}</td><td>${esc(fmtShortDay(fut[wk].date))}</td>${labels.map(() => "<td>–</td>").join("")}</tr>`);
      else if (fut[wk]) rows.push(`<tr class="futrow"><td>${wk}</td><td>${fut[wk].home ? "vs" : "@"} ${esc(abbr(fut[wk].opp))}</td><td>Did not play</td>${labels.map(() => "<td>–</td>").join("")}</tr>`);
      else rows.push(`<tr class="futrow"><td>${wk}</td><td>–</td><td></td>${labels.map(() => "<td>–</td>").join("")}</tr>`);
    }
    el.innerHTML = `<div class="card"><h3>${esc(stype ? stype.displayName : D.season + " Regular Season")}${bx && bx.live ? " " + liveTag : ""}</h3><div class="scroll-x" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="glog${heatOn() ? " heat" : ""}"><thead><tr><th>WK</th><th>OPP</th><th>RES</th>${labels.map(l => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>${bx && !(lg.events || {})[bx.gid] ? `<p class="pmeta">Week ${curWk} comes from the box score${bx.live ? " and updates live" : " until ESPN adds it to the game log"}.</p>` : ""}</div>`;
  } else {
    const cs = peek("athstats-" + id);
    if (!cs) { el.innerHTML = spinner(); cached("athstats-" + id, 60 * 60e3, () => getJSON(`${WAPI}/athletes/${id}/stats`)).then(() => openPlayer(id)).catch(() => { el.innerHTML = `<p class="empty">No career stats available.</p>`; }); return; }
    const careerCard = c => {
      const nm = c.names || [], rowsC = c.statistics || [];
      const curIdx = rowsC.findIndex(r => ((r.season || {}).year) === D.season);
      let curCells = null, totCells = c.totals ? c.totals.map(v => esc(v)) : null, liveC = false;
      if (curIdx >= 0 && nm.length) {
        const vals = {}; nm.forEach((n, i) => { const k = groupKey(n, nm), v = numOf(rowsC[curIdx].stats[i]); if (k && v != null) vals[k] = v; });
        const A = liveAdjust(id, vals); liveC = A.live;
        curCells = rowsC[curIdx].stats.map((v, i) => { const k = groupKey(nm[i], nm); return k && k in A.vals && Math.abs(A.vals[k] - vals[k]) > 1e-9 ? `${fmtStat(k, A.vals[k])}${dlt(k, A.delta[k])}` : esc(v); });
        if (c.totals) totCells = c.totals.map((v, i) => { const k = groupKey(nm[i], nm); const base = numOf(v); if (!k || isRate(k) || base == null || !(k in A.vals)) return esc(v); const add = A.vals[k] - vals[k]; return Math.abs(add) > 1e-9 ? `${fmtStat(k, base + add)}${dlt(k, A.delta[k])}` : esc(v); });
      }
      return `<div class="card"><h3>${esc(c.displayName || c.name)}${liveC ? " " + liveTag : ""}</h3><div class="scroll-x" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table><thead><tr><th>Season</th><th>Team</th>${(c.labels || []).map(l => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody>${rowsC.map((r, ri) => `<tr><td>${esc((r.season || {}).displayName || "")}</td><td>${esc(abbr(r.teamId) || "")}</td>${(ri === curIdx && curCells ? curCells : (r.stats || []).map(v => esc(v))).map(v => `<td>${v}</td>`).join("")}</tr>`).join("")}${totCells ? `<tr class="tot"><td>Career</td><td></td>${totCells.map(v => `<td>${v}</td>`).join("")}</tr>` : ""}</tbody></table></div></div>`;
    };
    el.innerHTML = (cs.categories || []).map(careerCard).join("") || `<p class="empty">No career stats available.</p>`;
  }
}


/* the last five games on the Overview, color-coded like the full game log */
function recentGamesHTML(id, pos) {
  const lg = peek("athlog-" + id); if (!lg) return "";
  const types = lg.seasonTypes || [], evs = types.flatMap(t => (t.categories || []).flatMap(c => c.events || []));
  const rows = evs.map(e => ({ e, m: (lg.events || {})[e.eventId] || {} })).filter(x => x.m.gameDate || x.m.week).sort((a, b) => (a.m.gameDate || "") < (b.m.gameDate || "") ? 1 : -1).slice(0, 5);
  if (!rows.length) return "";
  const names = lg.names || [], labels = lg.labels || [], PG = posGroup(pos), n = Math.min(labels.length, 7);
  const cell = (v, i) => { const c = heat(PG, names[i], v); return `<td${c ? ` class="hc ${c}"` : ""}>${esc(v)}</td>`; };
  const wk = m => /post/i.test(String((m.seasonType || {}).name || "")) ? "PO" : m.week ? "W" + m.week : "";
  return `<div class="card"><h3>Last ${rows.length} games</h3>${trendSVG(lg, pos)}<div class="scroll-x" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="glog"><thead><tr><th>Wk</th><th>Opp</th><th>Result</th>${labels.slice(0, n).map(l => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody>${rows.map(({ e, m }) => `<tr><td>${esc(wk(m))}</td><td>${esc((m.atVs || "") + " " + ((m.opponent || {}).abbreviation || ""))}</td><td class="res"><i class="${esc(m.gameResult || "")}">${esc(m.gameResult || "")}</i> ${esc(m.score || "")}</td>${(e.stats || []).slice(0, n).map(cell).join("")}</tr>`).join("")}</tbody></table></div><button class="cal" data-act="pltab" data-id="log">Full game log ›</button></div>`;
}

/* ---------- the season, game by game: one line for the stat that matters most at the position ---------- */
function keyStat(lg, pos) {
  const n = lg.names || [], pref = { QB: ["passingYards"], RB: ["rushingYards", "receivingYards"], FB: ["rushingYards"], WR: ["receivingYards"], TE: ["receivingYards"], K: ["totalKickingPoints", "fieldGoalsMade"], PK: ["totalKickingPoints", "fieldGoalsMade"], P: ["puntYards", "punts"] }[pos] || ["totalTackles", "soloTackles", "sacks"];
  let i = pref.map(k => n.indexOf(k)).find(x => x >= 0);
  if (i == null) i = n.findIndex(x => /Yards$/.test(x));
  if (i < 0) i = 0;
  return { i, label: ((lg.displayNames || [])[i] || (lg.labels || [])[i] || "").replace(/^Total /, "") };
}
function logGames(lg) {   // every game in a log, oldest first, with its meta
  return (lg.seasonTypes || []).flatMap(t => (t.categories || []).flatMap(c => c.events || [])).map(e => ({ e, m: (lg.events || {})[e.eventId] || {} })).filter(x => x.m.gameDate).sort((a, b) => a.m.gameDate < b.m.gameDate ? -1 : 1);
}
function trendSVG(lg, pos) {
  const G = logGames(lg); if (G.length < 3) return "";
  const k = keyStat(lg, pos), v = G.map(x => numOf((x.e.stats || [])[k.i]) || 0);
  const W = 600, H = 130, pl = 8, pr = 8, pt = 26, pb = 22, max = Math.max(...v, 1), avg = v.reduce((a, b) => a + b, 0) / v.length;
  const x = i => pl + (W - pl - pr) * (v.length === 1 ? .5 : i / (v.length - 1)), y = val => pt + (H - pt - pb) * (1 - val / max);
  const pts = v.map((val, i) => `${x(i).toFixed(1)},${y(val).toFixed(1)}`).join(" "), best = v.indexOf(max), last = v.length - 1;
  const lab = (i, t, anchor) => `<text x="${x(i).toFixed(1)}" y="${(y(v[i]) - 9).toFixed(1)}" text-anchor="${anchor}">${esc(t)}</text>`;
  const desc = `${k.label} by game this season: ${G.map((g, i) => `${(g.m.opponent || {}).abbreviation || ""} ${v[i]}`).join(", ")}. Average ${avg.toFixed(1)}.`;
  return `<div class="ptrend"><div class="ptl"><b>${esc(k.label)} by game</b><span>avg ${fmt1(avg)}</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(desc)}" preserveAspectRatio="none"><line class="pavg" x1="${pl}" x2="${W - pr}" y1="${y(avg).toFixed(1)}" y2="${y(avg).toFixed(1)}"/><polyline points="${pts}"/>${v.map((val, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(val).toFixed(1)}" r="${i === last ? 6 : 4}" class="${val >= avg ? "up" : "dn"}${i === last ? " last" : ""}"/>`).join("")}
    ${lab(best, String(max), best < 2 ? "start" : best > v.length - 3 ? "end" : "middle")}${best !== last ? lab(last, String(v[last]), "end") : ""}
    <text class="pax" x="${pl}" y="${H - 4}">${esc(((G[0].m.opponent || {}).abbreviation || ""))}</text><text class="pax" x="${W - pr}" y="${H - 4}" text-anchor="end">${esc(((G[last].m.opponent || {}).abbreviation || ""))}</text></svg></div>`;
}
const fmt1 = n => Math.abs(n - Math.round(n)) < .05 ? String(Math.round(n)) : n.toFixed(1);
/* ---------- against this week's opponent: the last five seasons of game logs ---------- */
function vsOppHTML(id, pos, tid) {
  if (D.past || !tid || !D.live) return "";
  const n = teamNow(tid), g = n.live || n.next; if (!g) return "";
  const opp = oppOf(g, tid), lg = peek("athlog-" + id); if (!opp || !lg) return "";
  const yrs = [1, 2, 3, 4].map(k => +D.season - k), past = yrs.map(y => peek(`athlog-${id}-${y}`));
  if (past.some(x => x === undefined)) {
    S.vsLoad = S.vsLoad || {};
    if (!S.vsLoad[id]) { S.vsLoad[id] = 1; Promise.all(yrs.map(y => cached(`athlog-${id}-${y}`, 24 * 3600e3, () => getJSON(`${WAPI}/athletes/${id}/gamelog?season=${y}`).catch(() => null)))).then(() => { const sh = $("#sheet"); if (!sh.hidden && sh.dataset.key === "player-" + id) softRerender(); }).finally(() => { delete S.vsLoad[id]; }); }
    return `<div class="card pvs"><h3>vs ${esc(opp.abbr || abbr(opp.id))} this week</h3><p class="pmeta">Looking up past games against the ${esc(tName(opp.id))}…</p></div>`;
  }
  const logs = [lg, ...past].filter(Boolean), names = lg.names || [], labels = lg.labels || [];
  const idx = labels.map((l, i) => i).filter(i => !/PCT|AVG|RTG|QBR|LNG|%|^Y\/|\/G$/i.test(labels[i]) && (lg.names || [])[i] && !/long|pct|avg|rating|per/i.test(names[i])).slice(0, 5);
  const games = logs.flatMap(L => logGames(L).filter(x => String((x.m.opponent || {}).id) === String(opp.id)).map(x => ({ ...x, L }))).sort((a, b) => a.m.gameDate < b.m.gameDate ? 1 : -1);
  const head = `<h3>vs ${esc(tName(opp.id))} <small class="pvsw">${esc(g.state === "in" ? "playing now" : fmtShortDay(g.date))}</small></h3>`;
  if (!games.length) return `<div class="card pvs">${head}<p class="pmeta">No games against them in the last five seasons.</p></div>`;
  const val = (x, name) => { const j = (x.L.names || []).indexOf(name); return j < 0 ? null : numOf((x.e.stats || [])[j]); };
  const avgOf = (list, name) => { const a = list.map(x => val(x, name)).filter(v => v != null); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null; };
  const season = logGames(lg).map(x => ({ ...x, L: lg }));
  const W = games.filter(x => x.m.gameResult === "W").length, Lc = games.filter(x => x.m.gameResult === "L").length;
  const tiles = idx.map(i => { const a = avgOf(games, names[i]), s = avgOf(season, names[i]); if (a == null) return "";
    const d = (s != null && s > 0 ? (a - s) / s : 0) * (/interception|sack|fumble/i.test(names[i]) ? -1 : 1);   // more interceptions than usual is worse, not better
    return `<div class="kpi"><b class="num">${fmt1(a)}</b><span>${esc(labels[i])} / game</span>${s != null ? `<em class="${d > .1 ? "up" : d < -.1 ? "dn" : ""}">${fmt1(s)} this season</em>` : ""}</div>`; }).join("");
  const k = keyStat(lg, pos), yr = x => String(x.m.gameDate).slice(0, 4);
  const list = games.slice(0, 5).map(x => `<div class="pvsg"><span>${esc(yr(x))}${/post/i.test(String((x.m.seasonType || {}).name || "")) ? " · Playoffs" : ""}</span><i class="${esc(x.m.gameResult || "")}">${esc(x.m.gameResult || "")}</i><span>${esc(x.m.score || "")}</span><b>${esc((x.e.stats || [])[(x.L.names || []).indexOf(names[k.i])] ?? "–")} ${esc(labels[k.i] || "")}</b></div>`).join("");
  return `<div class="card pvs">${head}<p class="pmeta">${games.length} game${games.length > 1 ? "s" : ""} since ${esc(yr(games[games.length - 1]))} · record in them ${W}-${Lc}${games.length - W - Lc ? "-" + (games.length - W - Lc) : ""}</p><div class="kpis">${tiles}</div>${list}</div>`;
}
