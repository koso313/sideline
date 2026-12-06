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
      news + statTable + recentGamesHTML(id, pos) + `<div class="card"><h3>Bio</h3>${facts.map(([k, v]) => `<div class="srank"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>`;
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
  return `<div class="card"><h3>Last ${rows.length} games</h3><div class="scroll-x" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="glog"><thead><tr><th>Wk</th><th>Opp</th><th>Result</th>${labels.slice(0, n).map(l => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody>${rows.map(({ e, m }) => `<tr><td>${esc(wk(m))}</td><td>${esc((m.atVs || "") + " " + ((m.opponent || {}).abbreviation || ""))}</td><td class="res"><i class="${esc(m.gameResult || "")}">${esc(m.gameResult || "")}</i> ${esc(m.score || "")}</td>${(e.stats || []).slice(0, n).map(cell).join("")}</tr>`).join("")}</tbody></table></div><button class="cal" data-act="pltab" data-id="log">Full game log ›</button></div>`;
}
