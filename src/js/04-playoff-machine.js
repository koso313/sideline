/* =====================================================================
   PLAYOFFS TAB
   ===================================================================== */
S.poSeg = S.poSeg || "picture";
const PICKKEY = () => "sideline-picks-" + (D && D.season);
let PICKS = null;
const getPicks = () => { if (!PICKS) { try { PICKS = JSON.parse(localStorage.getItem(PICKKEY()) || "{}"); } catch (e) { PICKS = {}; } } return PICKS; };
const savePicks = () => { try { localStorage.setItem(PICKKEY(), JSON.stringify(PICKS)); } catch (e) {} };
function favoriteOf(g, R) {
  const m = String(g.odds || "").match(/^([A-Z]{2,4})\s*-/);
  if (m) { const id = [g.home.id, g.away.id].find(x => abbr(x) === m[1]); if (id) return id; }
  const rh = R[g.home.id], ra = R[g.away.id];
  if (rh && ra && Math.abs(rh.pct - ra.pct) > 1e-9) return rh.pct > ra.pct ? g.home.id : g.away.id;
  return g.home.id;
}
function renderPlayoffs() {
  const postOn = postGames().some(g => g.state !== "pre");
  if (postOn && !S.poSegChosen && S.poSeg === "picture") S.poSeg = "bracket";   // once the playoffs start, open on the bracket
  const segs = D.past ? [["picture", "Final standings"], ["bracket", "Bracket"], ["draft", "Draft"]] : [["picture", "Picture"], ["bracket", "Bracket"], ["predict", "Predictor"], ["draft", "Draft"]];
  $("#subnav").innerHTML = segs.map(([k, l]) => `<button class="chip" data-act="poseg" data-id="${k}" aria-pressed="${S.poSeg === k}">${l}</button>`).join("");
  if (!D.live) { $("#view").innerHTML = liveOnly("Playoffs"); return; }
  const games = seasonGames(), loaded = D.weeks.filter(w => w.type === 2).every(w => w.games) && D.standings;
  if (!loaded) {
    $("#view").innerHTML = spinner("Loading the full season…");
    Promise.all([ensureStandings(), ensureSeason()]).then(() => { if ($("#view").dataset.tab === "playoffs") rerender(); }).catch(() => { $("#view").innerHTML = `<p class="empty">Couldn't load the season. Check your connection.</p>`; });
    return;
  }
  if (S.poSeg === "picture") $("#view").innerHTML = picturePage(games);
  else if (S.poSeg === "predict") $("#view").innerHTML = predictorPage(games);
  else if (S.poSeg === "bracket") $("#view").innerHTML = bracketPage(games);
  else $("#view").innerHTML = draftPage(games);

}
function seedRows(conf, P, opts) {
  const { pct, marks, base, upto = 7 } = opts;
  const ids = P[conf].seeds.slice(0, upto);
  return ids.map((id, i) => {
    const r = P.R[id], p = pct ? pct.po[id] : null, m = marks && marks[id];
    let mv = "";
    if (base) { const was = base[conf].seeds.indexOf(id); if (was > i) mv = `<span class="mv up" title="Up ${was - i}">▲${was - i}</span>`; else if (was < i) mv = `<span class="mv dn" title="Down ${i - was}">▼${i - was}</span>`; }
    return `<div class="seed-row${isMine(id) ? " mine" : ""}${i === 6 && upto > 7 ? " cut" : ""}"><span class="sn">${i + 1}</span>${tbtn(id, `${logo(id)}<b>${esc(tName(id))}</b>`)}${markTag(m)}${i < 4 ? '<span class="dv">DIV</span>' : ""}${mv}<span class="rec num">${recStr(r)}</span>${pct !== undefined ? `<span class="pp ${pClass(p)}">${fmtP(p, m)}</span>` : ""}</div>`;
  }).join("");
}
function confCard(conf, P, opts) {
  const S7 = P[conf].seeds.slice(0, 7);
  return `<div class="card"><h3>${conf}${opts.pct !== undefined ? '<span class="hpp">Playoffs</span>' : ""}</h3><div class="seeds">${seedRows(conf, P, Object.assign({}, opts, { upto: 7 }))}</div>
    <div class="bye">${logo(S7[0])} <b>${esc(tName(S7[0]))}</b> earn the first-round bye</div>
    <button class="cal" data-act="poseg" data-id="bracket">Wild Card matchups ›</button>
    <div class="qh">In the hunt</div><div class="seeds">${seedRows(conf, P, Object.assign({}, opts, { upto: opts.all ? 16 : 12 })).split('<div class="seed-row').slice(8).map(x => '<div class="seed-row' + x).join("")}</div></div>`;
}
/* projected results: each team ends near its expected wins (its wins so far plus its chances in the games left,
   the same odds the simulation uses). Surest games go to the favorite first; once a team reaches its expected
   total, its closer games go the other way. NFL tiebreakers then seed the result like real standings. */
function projWinners(games) {
  const R = teamRatings(games), open = games.filter(g => g.state !== "post"), p = new Map(open.map(g => [g.id, homeWinProb(g, R)]));
  const exp = {}; for (const g of open) { const ph = p.get(g.id); exp[g.home.id] = (exp[g.home.id] || 0) + ph; exp[g.away.id] = (exp[g.away.id] || 0) + 1 - ph; }
  const got = {}, pick = {}, room = id => Math.round(exp[id] || 0) - (got[id] || 0);
  [...open].sort((a, b) => Math.abs(p.get(b.id) - .5) - Math.abs(p.get(a.id) - .5)).forEach(g => {
    const fav = p.get(g.id) >= .5 ? g.home.id : g.away.id, dog = fav === g.home.id ? g.away.id : g.home.id;
    const w = room(fav) <= 0 && room(dog) > 0 ? dog : fav; pick[g.id] = w; got[w] = (got[w] || 0) + 1;
  });
  return g => g.state === "post" ? actualWinner(g) : pick[g.id];
}
function picturePage(games) {
  const now = playoffPicture(actualWinner, games); if (!now) return spinner();
  const left = !D.past && games.some(g => g.state !== "post"), proj = left && S.picProj;
  let P = now;
  if (proj) P = playoffPicture(projWinners(games), games) || now;
  const marks = clinchMarks(now, games);
  const pct = simPlayoffs(games, null, rerenderIf("playoffs", "picture"));
  const moved = proj ? ["AFC", "NFC"].flatMap(c => P[c].seeds.slice(0, 7).filter(id => !now[c].seeds.slice(0, 7).includes(id))) : [];
  const tog = left ? `<div class="seg mini pictog" role="group" aria-label="Playoff picture view">${[["now", "If it ended today"], ["proj", "Projected"]].map(([k, l]) => `<button data-act="picproj" data-id="${k}" aria-pressed="${(k === "proj") === !!proj}">${l}</button>`).join("")}</div>
    <p class="pmeta pictxt">${proj ? `Final records projected from each team's chances in the games it has left.${moved.length ? ` Moves in: ${moved.map(id => `<b>${esc(abbr(id))}</b>`).join(", ")}.` : " Same seven teams in each conference as today."}` : "Seeds as the standings stand right now."}</p>` : "";
  return scenariosCard() + tog + panes(confCard("AFC", P, { pct, marks, all: true }), confCard("NFC", P, { pct, marks, all: true })) +
    `<div class="note">${howTo((proj ? "Projected." : "If the season ended today.") + " DIV leads its division · X clinched playoffs · Z clinched division · OUT eliminated.", "Seeds use NFL tiebreakers: head-to-head, division, common games, conference, strength of victory and schedule. Playoff chances come from simulating the rest of the season, using betting lines where posted and each team's scoring margin otherwise.")}</div>`;
}
/* ---------- the real bracket: live playoff games, projected before the playoffs start, Super Bowl odds ---------- */
function bracketPage(games) {
  const pw = D.weeks.filter(w => w.type === 3 && !/pro bowl/i.test(w.label));
  const missing = pw.filter(w => !w.games || (w.games.some(g => g.state === "in") && Date.now() - w.at > 20e3) || (w.games.some(g => g.state === "pre") && Date.now() - w.at > 10 * 60e3));
  if (missing.length && !S.brLoading) { S.brLoading = true; Promise.all(missing.map(w => ensureWeek(w, true).catch(() => {}))).finally(() => { S.brLoading = false; if ($("#view").dataset.tab === "playoffs" && S.poSeg === "bracket") softRerender(); }); }
  const regDone = games.length && games.every(g => g.state === "post");
  const P = playoffPicture(actualWinner, games);
  if (!P) return spinner();
  const sim = simPlayoffs(games, null, rerenderIf("playoffs", "bracket"));
  const R = sim && sim.rounds;
  const real = runBracket(P, (c, rd, a, b) => { const g = findPost(a, b); if (!g || g.state !== "post") return null; const w = actualWinner(g); return w === "T" ? null : w; });
  const champ = real.SB.w, started = postGames().some(g => g.state !== "pre" && g.home.id);
  const seedOf = (c, id) => c === "SB" ? null : P[c].seeds.indexOf(id) + 1;
  const team = (c, id, g, win, ph) => {
    if (!id) return `<div class="rbt tbd"><span class="bs"></span><b>${esc(ph || "TBD")}</b></div>`;
    const sc = g && g.state !== "pre" ? (g.home.id === id ? g.home.score : g.away.score) : null;
    const odds = !g || g.state === "pre" ? (R ? `<em title="Chance to win the Super Bowl">${fmtP(R.champ[id])}</em>` : "") : "";
    return `<div class="rbt${win === id ? " win" : win ? " lose" : ""}${isMine(id) ? " mine" : ""}"><span class="bs">${c === "SB" ? "" : seedOf(c, id)}</span>${logo(id)}<b>${esc(tName(id))}</b>${sc != null ? `<span class="sc num">${esc(sc)}</span>` : odds}</div>`;
  };
  // an empty slot says who will fill it (the NFL reseeds, so the top seed left plays the lowest seed left)
  const cell = (c, m, ph = []) => {
    // a round nobody has reached yet is one quiet line, not two empty boxes
    if (!m.a && !m.b && ph.length) return `<div class="rbg fut">${ph[2] ? esc(ph[2]) : `${esc(ph[0])} vs ${esc(ph[1].toLowerCase())}`}</div>`;
    const g = m.a && m.b ? findPost(m.a, m.b) : null;
    const status = g ? (g.state === "in" ? `<span class="lv">LIVE</span> ${esc(g.detail || "")}` : g.state === "post" ? esc(g.detail || "Final") : esc(fmtShortDay(g.date) + " · " + fmtTime(g.date)) + (g.tv ? " · " + esc(g.tv) : "")) : (m.a && m.b ? (regDone ? "Date to be set" : "Projected") : "");
    const inner = `${team(c, m.a, g, m.w, ph[0])}${team(c, m.b, g, m.w, ph[1])}${status ? `<div class="rbs">${status}</div>` : ""}`;
    return g ? `<button class="rbg${g.state === "in" ? " live" : ""}" data-game="${esc(g.id)}">${inner}</button>` : `<div class="rbg">${inner}</div>`;
  };
  const conf = c => { const b = real[c];
    return `<div class="card rbconf"><h3>${c}</h3><div class="qh">Wild Card</div><div class="bye2">${logo(b.bye)}<b>${esc(tName(b.bye))}</b> have the bye (No. 1 seed)</div>${b.wc.map(m => cell(c, m)).join("")}
      <div class="qh">Divisional</div>${b.div.map((m, i) => cell(c, m, i ? ["Wild card winner", "Wild card winner", "The other two wild card winners"] : ["No. 1 seed", "Lowest seed left"])).join("")}<div class="qh">Conference Championship</div>${cell(c, b.conf, ["Divisional winner", "Divisional winner", "The two divisional winners"])}</div>`; };
  const sbCard = `<div class="card rbconf"><h3>Super Bowl</h3>${cell("SB", real.SB, ["AFC champion", "NFC champion", "AFC champion vs NFC champion"])}${champ ? `<div class="champ" style="--pc:${deep(champ)}">${logo(champ)}<div><small>${esc(D.season)} season champion</small><b>${esc(D.teams[champ].full || tName(champ))}</b></div></div>` : ""}</div>`;
  let oddsCard = "";
  if (!champ) {
    const ids = R ? Object.keys(R.champ).filter(id => R.champ[id] > 0 || R.sb[id] > 0).sort((a, b) => R.champ[b] - R.champ[a] || R.sb[b] - R.sb[a]).slice(0, 14) : [];
    oddsCard = `<div class="card"><h3>Super Bowl odds<small>Simulated</small></h3>${!R ? spinner("Simulating…") : `<div class="rodds rh"><span></span><span>Conf. game</span><span>Super Bowl</span><span>Win it all</span></div>${ids.map(id => `<div class="rodds${isMine(id) ? " mine" : ""}">${tbtn(id, `${logo(id)}<b>${esc(tName(id))}</b>`)}<span class="num">${fmtP(R.conf[id])}</span><span class="num">${fmtP(R.sb[id])}</span><span class="num win">${fmtP(R.champ[id])}</span></div>`).join("")}<p class="pmeta">Simulated with team ratings and every real result so far.</p>`}</div>`;
  }
  const lead = started ? (champ ? "" : `<p class="pmeta">Live playoff bracket. Tap a game for the box score. The NFL reseeds after the wild card round, so the top seed left hosts the lowest seed left.</p>`)
    : `<p class="pmeta">${regDone ? "Final seeding. Playoff dates appear once the NFL sets them." : "Projected bracket if the season ended today."} Percentages are each team's chance to win the Super Bowl.</p>`;
  return lead + (wide() ? panes(conf("AFC"), conf("NFC")) : conf("AFC") + conf("NFC")) + sbCard + oddsCard;
}

/* ---------- Playoff Machine: pick every game (or tie), see seeds, divisions, tiebreakers, then pick the bracket ---------- */
try { S.pmView = S.pmView || localStorage.getItem("sideline-pmview") || "games"; } catch (e) { S.pmView = "games"; }
const BRKEY = () => "sideline-bracket-" + (D && D.season);
let BRACKET = null;
const getBracket = () => { if (!BRACKET) { try { BRACKET = JSON.parse(localStorage.getItem(BRKEY()) || "{}"); } catch (e) { BRACKET = {}; } } return BRACKET; };
const saveBracket = () => { try { localStorage.setItem(BRKEY(), JSON.stringify(BRACKET)); } catch (e) {} };
/* ---------- AI sim: 1,000 seasons with a fuller game model ----------
   Per game: team ratings (results, efficiency, roster and injured starters) → points (1 OVR ≈ 0.8),
   home field 1.5, +1 for a team coming off a bye, division games 20% closer (familiar opponents),
   then blended 50/50 with the betting line when there is one (the market moves fastest on team news). */
function aiModel(games) {
  const OV = ovrNow(), R = teamRatings(games), meta = teamMeta();
  const str = id => OV && OV.by[id] ? OV.by[id].ovr * .8 : (R[id] || 0);
  const playedWeek = {}; for (const g of games) { (playedWeek[g.home.id] = playedWeek[g.home.id] || new Set()).add(g.wk); (playedWeek[g.away.id] = playedWeek[g.away.id] || new Set()).add(g.wk); }
  const offBye = (id, wk) => wk > 1 && playedWeek[id] && !playedWeek[id].has(wk - 1);
  return g => {
    let m = str(g.home.id) - str(g.away.id) + 1.5 + (offBye(g.home.id, g.wk) ? 1 : 0) - (offBye(g.away.id, g.wk) ? 1 : 0);
    const dh = meta[g.home.id], da = meta[g.away.id]; if (dh && da && dh.div === da.div) m *= .8;
    const mm = String(g.odds || "").match(/^([A-Z]{2,4})\s*-([\d.]+)/);
    if (mm && g.state === "pre") { const fav = [g.home.id, g.away.id].find(x => abbr(x) === mm[1]); if (fav) m = .5 * m + .5 * (fav === g.home.id ? +mm[2] : -mm[2]); }
    if (g.state === "in") { const d = (+g.home.score || 0) - (+g.away.score || 0); return ncdf((d + m * .4) / 9); }
    return ncdf(m / 13.5);
  };
}
function runAISim() {
  if (S.aiBusy) return;
  const games = seasonGames(), model = aiModel(games), tag = "ai" + Date.now();
  S.aiBusy = true; toast("Playing out the rest of the season…"); softRerender();
  const done = () => {
    const res = SIMC.get([...SIMC.keys()].find(k => k.endsWith("|" + tag)));
    S.aiBusy = false; if (!res) return;
    const p = getPicks(); S.aiUndo = Object.assign({}, p);
    for (const g of games) if (g.state !== "post") p[g.id] = (res.prob[g.id] ?? model(g)) >= .5 ? g.home.id : g.away.id;
    savePicks(); BRACKET = {}; saveBracket();
    S.aiRes = res; toast("AI sim done: picks set to the most likely result of every game"); rerender();
  };
  const r = simPlayoffs(games, {}, done, model, tag);
  if (r) done();
}
function aiCard() {
  if (S.aiBusy) return `<div class="card aicard"><h3>AI sim</h3>${spinner(`Playing out the rest of the season…`)}</div>`;
  const res = S.aiRes; if (!res) return "";
  const ids = Object.keys(res.rounds.champ).filter(id => res.rounds.champ[id] > 0).sort((a, b) => res.rounds.champ[b] - res.rounds.champ[a]).slice(0, 8);
  const mine = PREF.my.filter(id => res.po[id] != null);
  const row = id => `<div class="rodds${isMine(id) ? " mine" : ""}">${tbtn(id, `${logo(id)}<b>${esc(tName(id))}</b>`)}<span class="num">${fmtP(res.po[id])}</span><span class="num">${fmtP(res.div[id])}</span><span class="num win">${fmtP(res.rounds.champ[id])}</span></div>`;
  return `<div class="card aicard"><h3>AI sim results<small>Your picks were replaced</small></h3>
    <div class="rodds rh"><span></span><span>Playoffs</span><span>Division</span><span>Super Bowl</span></div>${mine.map(row).join("")}${ids.filter(id => !mine.includes(id)).map(row).join("")}
    ${howTo("Every remaining game picked with its most likely winner.", "The odds above come from playing the season out many times, so close races still show as close. The model uses team ratings with injured starters, the betting line where there is one, tighter division games, home field and rest after a bye.")}
    <div class="tools"><button class="chip" data-act="aiundo">Undo: restore my picks</button><button class="chip" data-act="aisim">Run again</button><button class="chip" data-act="aiclose">Hide</button></div></div>`;
}
function predictorPage(games) {
  const picks = getPicks();
  const remaining = games.filter(g => g.state !== "post");
  const base = playoffPicture(actualWinner, games);
  const winnerOf = g => g.state === "post" ? actualWinner(g) : (picks[g.id] || null);
  const P = playoffPicture(winnerOf, games, true);
  const pct = simPlayoffs(games, picks, rerenderIf("playoffs", "predict"));
  const decided = games.map(g => g.state !== "post" && picks[g.id] ? Object.assign({}, g, { state: "post" }) : g);
  const marks = clinchMarks(P, decided);
  const nPicked = remaining.filter(g => picks[g.id]).length;
  const views = [["games", `Games${nPicked ? ` <small>${nPicked}/${remaining.length}</small>` : ""}`], ["standings", "Standings"], ["bracket", "My bracket"]];
  const seg = `<div class="seg pmseg">${views.map(([k, l]) => `<button data-act="pmview" data-id="${k}" aria-pressed="${S.pmView === k}">${l}</button>`).join("")}</div>`;
  let body;
  if (S.pmView === "standings") body = pmStandings(P, base, pct, marks);
  else if (S.pmView === "bracket") body = pmBracket(P);
  else body = pmGames(games, remaining, picks, P, base, pct);
  const aiBar = `<button class="aibtn" data-act="aisim" ${S.aiBusy ? "disabled" : ""}><b>🤖 AI sim</b><span>${S.aiBusy ? "Playing out the rest of the season…" : "Play out the rest of the season and pick every game for me"}</span></button>`;
  return (S.pmView === "games" ? mineLine(P, pct, marks, picks) : "") + aiBar + aiCard() + seg + body;
}
function pmGames(games, remaining, picks, P, base, pct) {
  const weeks = [...new Set(remaining.map(g => g.wk))].sort((a, b) => a - b);
  if (!weeks.length) return `<div class="card"><p class="empty">The regular season is over. Head to the Bracket to pick the playoffs.</p></div>`;
  if (!weeks.includes(S.pwk)) S.pwk = weeks[0];
  const R = teamRatings(games), R0 = buildRecords(games, teamMeta(), actualWinner);
  const wkGames = remaining.filter(g => g.wk === S.pwk).sort((a, b) => ((isMine(b.home.id) || isMine(b.away.id)) - (isMine(a.home.id) || isMine(a.away.id))) || (a.date < b.date ? -1 : 1));
  const chips = `<div class="chips inview wkchips">${weeks.map(w => { const n = remaining.filter(g => g.wk === w && picks[g.id]).length, t = remaining.filter(g => g.wk === w).length; return `<button class="chip${n === t ? " done" : ""}" data-act="pwk" data-id="${w}" aria-pressed="${w === S.pwk}">Wk ${w} <small>${n}/${t}</small></button>`; }).join("")}</div>`;
  const tools = `<div class="tools"><button class="chip" data-act="pmsim" title="Fills every game you haven't picked, at random, weighted by each team's chance">🎲 Random sim</button><button class="chip" data-act="pickfav">Favorites this week</button><button class="chip" data-act="clearwk">Clear week</button>${Object.keys(picks).length ? '<button class="chip" data-act="clearpicks">Clear all</button>' : ""}</div>`;
  const side = (g, id, ph) => { const pk = picks[g.id], p = id === g.home.id ? ph : 1 - ph;
    return `<button class="pk${pk === id ? " on" : ""}${pk && pk !== id ? " off" : ""}${isMine(id) ? " minepk" : ""}" data-act="pick" data-id="${esc(g.id)}" data-team="${esc(id)}">${logo(id)}<span class="pkt"><b>${esc(abbr(id))}</b><small>${esc(recStr(R0[id] || { w: 0, l: 0, t: 0 }))} · ${Math.round(p * 100)}%</small></span></button>`; };
  const list = wkGames.map(g => { const ph = homeWinProb(g, R), pk = picks[g.id];
    return `<div class="pickrow3${isMine(g.home.id) || isMine(g.away.id) ? " mine" : ""}">${side(g, g.away.id, ph)}<button class="tie${pk === "T" ? " on" : ""}" data-act="pick" data-id="${esc(g.id)}" data-team="T" aria-label="Tie">${g.state === "in" ? '<i class="lv">LIVE</i>' : "TIE"}</button>${side(g, g.home.id, ph)}<span class="pkwhen">${g.state === "in" ? esc(g.away.abbr + " " + g.away.score + ", " + g.home.abbr + " " + g.home.score + " · " + g.detail) : esc(fmtShortDay(g.date) + " · " + fmtTime(g.date))}${g.tv ? " · " + esc(g.tv) : ""}</span></div>`; }).join("");
  const mini = ["AFC", "NFC"].map(c => `<div><div class="qh">${c} seeds<span class="hpp">Playoffs</span></div>${seedRows(c, P, { pct, base, upto: 7 })}</div>`).join("");
  const pickCard = `<div class="card"><h3>Week ${S.pwk}</h3>${chips}<p class="pmeta">Tap the winner (or TIE); tap again to undo.</p>${tools}<div class="picks">${list}</div></div>`;
  // the phone has Standings and My Bracket one tap away (and your team's line on top), so picks stand alone there;
  // on a wide screen the bracket and seeds sit beside the picks and update as you go
  if (!wide()) return pickCard;
  return panes(pickCard,
    miniBracket(P) + `<div class="card"><h3>Seeds with your picks</h3><div class="pgrid">${mini}</div><button class="cal" data-act="pmview" data-id="standings">Full standings and tiebreakers ›</button></div>`);
}
function pmStandings(P, base, pct, marks) {
  const conf = c => {
    const divs = Object.keys(P[c].divOrder).sort();
    const divHTML = divs.map(d => `<div class="pmdiv"><div class="qh">${esc(d)}</div>${P[c].divOrder[d].map((id, i) => `<div class="seed-row${isMine(id) ? " mine" : ""}"><span class="sn">${i + 1}</span>${tbtn(id, `${logo(id)}<b>${esc(tName(id))}</b>`)}${markTag(marks[id])}<span class="rec num">${recStr(P.R[id])}</span><span class="pp ${pClass(pct && pct.div[id])}" title="Win division">${fmtP(pct ? pct.div[id] : null, marks[id] === "z" ? "z" : marks[id] === "e" ? "e" : null)}</span></div>`).join("")}</div>`).join("");
    return `<div class="card"><h3>${c} seeds<span class="hpp">Playoffs</span></h3>${seedRows(c, P, { pct, base, marks, upto: 7 })}<div class="hunt">${seedRows(c, P, { pct, base, marks, upto: 12 }).split('<div class="seed-row').slice(8).map(x => '<div class="seed-row' + x).join("")}</div></div>
      <div class="card"><h3>${c} divisions<span class="hpp">Win div.</span></h3>${divHTML}</div>`;
  };
  // tiebreakers that decided spots that matter: division titles and the top 10 of each conference
  const top = new Set([...P.AFC.seeds.slice(0, 10), ...P.NFC.seeds.slice(0, 10)]);
  const seen = new Set();
  const tb = (P.tblog || []).filter(t => top.has(t.winner) || t.over.some(x => top.has(x))).filter(t => { const k = t.winner + ">" + t.over.join(",") + t.mode; if (seen.has(k)) return false; seen.add(k); return true; });
  const tbHTML = tb.length ? `<div class="card"><h3>Tiebreakers used</h3>${tb.slice(0, 14).map(t => `<div class="tbrow">${logo(t.winner)}<span><b>${esc(abbr(t.winner))}</b> over ${t.over.map(x => esc(abbr(x))).join(", ")} ${t.mode === "div" ? `in the ${esc(t.div)}` : "for seeding"}<small>${esc(t.how)}</small></span></div>`).join("")}</div>` : "";
  return panes(conf("AFC"), conf("NFC")) + tbHTML + `<p class="note">x clinched playoffs · z clinched division · out eliminated, counting your picks as results.</p>`;
}
/* your bracket picks win; any round you haven't picked shows the projected winner (team ratings, home field for the higher seed) */
function pickedBracket(P) {
  const B = getBracket(), OV = ovrNow(), R = teamRatings(seasonGames()), proj = new Set();
  const str = id => OV && OV.by[id] ? OV.by[id].ovr * .8 : (R[id] || 0);
  const br = runBracket(P, (c, rd, a, b) => {
    const key = `${c}-${rd}-${a}-${b}`, w = B[key];
    if (w === a || w === b) return w;
    proj.add(key);
    return str(a) + (c === "SB" ? 0 : 1.5) >= str(b) ? a : b;
  });
  return { br, proj };
}
function pmBracket(P) {
  const { br, proj } = pickedBracket(P);
  const seedOf = (c, id) => P[c].seeds.indexOf(id) + 1;
  const game = (c, round, m) => {
    if (!m.a || !m.b) return `<div class="bgame tbd"><div class="bteam">TBD</div><div class="bteam">TBD</div></div>`;
    const key = `${c}-${round}-${m.a}-${m.b}`, isProj = proj.has(key);
    const t = id => `<button class="bteam${m.w === id ? (isProj ? " pwin" : " win") : " lose"}${isMine(id) ? " minepk" : ""}" data-act="bpick" data-id="${esc(key)}" data-team="${esc(id)}"><span class="bs">${c === "SB" ? esc(abbr(id)) : seedOf(c, id)}</span>${logo(id)}<b>${esc(tName(id))}</b>${m.w === id && isProj ? '<i class="projtag">projected</i>' : ""}</button>`;
    return `<div class="bgame">${t(m.a)}${t(m.b)}</div>`;
  };
  const out = {};
  for (const c of ["AFC", "NFC"]) {
    const b = br[c];
    out[c] = `<div class="card bconf"><h3>${c}</h3>
      <div class="bround"><div class="qh">Wild Card</div><div class="bye2">${logo(b.bye)}<b>${esc(tName(b.bye))}</b> have the bye</div>${b.wc.map(m => game(c, "WC", m)).join("")}</div>
      <div class="bround"><div class="qh">Divisional</div>${b.div.map(m => game(c, "DIV", m)).join("")}</div>
      <div class="bround"><div class="qh">Conference Championship</div>${game(c, "CONF", b.conf)}</div></div>`;
  }
  const sbW = br.SB.w, sbProj = proj.has(`SB-SB-${br.SB.a}-${br.SB.b}`);
  const sb = `<div class="card bsb"><h3>Super Bowl</h3>${game("SB", "SB", br.SB)}${sbW ? `<div class="champ" style="--pc:${deep(sbW)}">${logo(sbW)}<div><small>${sbProj ? "Projected champion" : "Your Super Bowl champion"}</small><b>${esc(D.teams[sbW].full || tName(sbW))}</b></div></div>` : ""}</div>`;
  const tools = `<div class="tools"><button class="chip" data-act="bfill">Pick higher seeds</button><button class="chip" data-act="bsim">🎲 Simulate playoffs</button><button class="chip" data-act="bclear">Clear bracket</button></div>`;
  return `<p class="pmeta">Seeds come from your game picks and update as you change them. Tap a team to pick it; rounds you haven't picked show the projected winner from team ratings.</p>${tools}` + panes(out.AFC, out.NFC) + sb;
}
/* compact bracket beside the weekly picks, updating with every pick */
function miniBracket(P) {
  const { br, proj } = pickedBracket(P);
  const seedOf = (c, id) => c === "SB" ? "" : P[c].seeds.indexOf(id) + 1;
  const side = (c, id, w, isProj) => `<span class="mbt${w === id ? (isProj ? " pw" : " w") : w ? " l" : ""}">${id ? `<i>${seedOf(c, id)}</i>${logo(id)}<b>${esc(abbr(id))}</b>` : "<b>TBD</b>"}</span>`;
  const row = (c, rd, m) => { const isProj = m.a && m.b && proj.has(`${c}-${rd}-${m.a}-${m.b}`); return `<div class="mbg">${side(c, m.a, m.w, isProj)}<em>vs</em>${side(c, m.b, m.w, isProj)}</div>`; };
  const conf = c => { const b = br[c]; return `<div class="mbc"><div class="qh">${c}</div><div class="mbr"><small>Bye</small><span class="mbt w"><i>1</i>${logo(b.bye)}<b>${esc(abbr(b.bye))}</b></span></div>
    <div class="mbr"><small>Wild Card</small>${b.wc.map(m => row(c, "WC", m)).join("")}</div><div class="mbr"><small>Divisional</small>${b.div.map(m => row(c, "DIV", m)).join("")}</div><div class="mbr"><small>Conference</small>${row(c, "CONF", b.conf)}</div></div>`; };
  const sbW = br.SB.w;
  return `<div class="card mbk"><h3>Bracket with your picks<small>Updates as you pick</small></h3><div class="pgrid">${conf("AFC")}${conf("NFC")}</div>
    <div class="mbr sbr"><small>Super Bowl</small>${row("SB", "SB", br.SB)}</div>${sbW ? `<p class="pmeta">${proj.has(`SB-SB-${br.SB.a}-${br.SB.b}`) ? "Projected champion" : "Your champion"}: <b>${esc(D.teams[sbW].full || tName(sbW))}</b>. Faded teams are projected; open the Bracket to pick them.</p>` : ""}
    <button class="cal" data-act="pmview" data-id="bracket">Open the full bracket ›</button></div>`;
}
function bracketAuto(P, how) {
  const B = getBracket(), games = seasonGames(), R = teamRatings(games);
  const seedOf = (c, id) => P[c].seeds.indexOf(id) + 1;
  const pick = (c, round, a, b) => { const key = `${c}-${round}-${a}-${b}`;
    let w; if (how === "seed") w = c === "SB" ? ((R[a] || 0) >= (R[b] || 0) ? a : b) : (seedOf(c, a) < seedOf(c, b) ? a : b);
    else { const home = c === "SB" ? null : seedOf(c, a) < seedOf(c, b) ? a : b; const m = (R[a] || 0) - (R[b] || 0) + (home === a ? 1.5 : home === b ? -1.5 : 0); w = Math.random() < ncdf(m / 13.5) ? a : b; }
    B[key] = w; return w; };
  const ch = {};
  for (const c of ["AFC", "NFC"]) { const s = P[c].seeds.slice(0, 7);
    const wcW = [[s[1], s[6]], [s[2], s[5]], [s[3], s[4]]].map(([a, b]) => pick(c, "WC", a, b));
    const rem = [s[0], ...wcW].sort((x, y) => seedOf(c, x) - seedOf(c, y));
    const dW = [[rem[0], rem[3]], [rem[1], rem[2]]].map(([a, b]) => pick(c, "DIV", a, b)).sort((x, y) => seedOf(c, x) - seedOf(c, y));
    ch[c] = pick(c, "CONF", dW[0], dW[1]); }
  pick("SB", "SB", ch.AFC, ch.NFC); saveBracket();
}
/* ---------- draft: projected order now, the real board (trades, live picks) once ESPN publishes it ---------- */
const draftYear = () => (D.season || new Date().getFullYear()) + 1;
const httpsRef = u => String(u || "").replace(/^http:/, "https:");
const idIn = (u, what) => (String(u || "").match(new RegExp(what + "\\/(\\d+)")) || [])[1];
async function loadDraft() {
  const y = draftYear(), prev = peek("draft-" + y);
  const ttl = prev && prev.state === "in" ? 20e3 : 30 * 60e3;
  return cached("draft-" + y, ttl, async () => {
    const [meta, st, rd] = await Promise.all([getJSON(`${CORE}/seasons/${y}/draft`).catch(() => ({})), getJSON(`${CORE}/seasons/${y}/draft/status`).catch(() => ({})), getJSON(`${CORE}/seasons/${y}/draft/rounds`).catch(() => ({}))]);
    const rounds = (rd.items || []).map(r => ({ n: r.number, picks: (r.picks || []).map(p => ({ overall: p.overall, round: p.round, pick: p.pick, team: idIn((p.team || {}).$ref, "teams"), traded: !!p.traded, note: p.tradeNote || "", made: /SELECTION_MADE/.test(((p.status || {}).name) || ""), ath: httpsRef((p.athlete || {}).$ref) })) })).filter(r => r.picks.length);
    return { year: y, start: meta.startDate, state: ((st.type || {}).state) || "pre", statusText: ((st.type || {}).description) || "", round: st.round, rounds };
  });
}
const draftAth = ref => cached("dath-" + ref, 24 * 3600e3, () => getJSON(ref).then(a => ({ name: a.displayName, pos: (a.position || {}).abbreviation, ht: a.displayHeight, wt: a.displayWeight })));
S.drRound = S.drRound || 1;
function draftPage(games) {
  const dr = peek("draft-" + draftYear());
  if (!dr) { loadDraft().then(rerenderIf("playoffs", "draft")).catch(() => {}); return spinner("Loading the draft…"); }
  let rounds, projected = !dr.rounds.length, sosOf = null, P = null;
  if (projected) {
    P = playoffPicture(actualWinner, games);
    const inPO = new Set([...P.AFC.seeds.slice(0, 7), ...P.NFC.seeds.slice(0, 7)]);
    sosOf = id => P.tb.sos(id);
    const by = (a, b) => (P.R[a].pct - P.R[b].pct) || (sosOf(a) - sosOf(b)) || (abbr(a) < abbr(b) ? -1 : 1);
    const ids = Object.keys(P.R), order = [...ids.filter(id => !inPO.has(id)).sort(by), ...ids.filter(id => inPO.has(id)).sort(by)];
    rounds = Array.from({ length: 7 }, (_, r) => ({ n: r + 1, picks: order.map((id, i) => ({ overall: r * 32 + i + 1, round: r + 1, pick: i + 1, team: id, traded: false, note: inPO.has(id) ? "playoff team" : "", made: false })) }));
  } else rounds = dr.rounds;
  const all = rounds.flatMap(r => r.picks);
  const clock = dr.state === "in" ? all.find(p => !p.made) : null;
  // fetch names for picks we're about to show
  const want = all.filter(p => p.made && p.ath && (p.round === S.drRound || isMine(p.team)) && !peek("dath-" + p.ath));
  if (want.length) Promise.all(want.slice(0, 40).map(p => draftAth(p.ath).catch(() => null))).then(rerenderIf("playoffs", "draft"));
  const athLine = p => { const a = p.ath && peek("dath-" + p.ath); return a ? `<b class="dpl">${esc(a.name)}</b><span class="dps">${esc([a.pos, a.ht, a.wt].filter(Boolean).join(" · "))}</span>` : p.made ? `<span class="dps">Pick made</span>` : ""; };
  const when = dr.start ? new Date(dr.start).toLocaleDateString([], { month: "long", day: "numeric" }) : "late April";
  const head = `<div class="card"><h3>${dr.year} NFL Draft${dr.state === "in" ? ` ${liveTag}` : ""}</h3><p class="pmeta" style="margin:0">${
    dr.state === "in" ? `Live. ${clock ? `Round ${clock.round}, pick ${clock.pick} (No. ${clock.overall}) is on the clock: ${esc(tName(clock.team))}.` : ""} Updates every 20 seconds, including trades.` :
    dr.state === "post" ? "The draft is complete." :
    projected ? `Starts ${esc(when)}. This is the projected order if the season ended today: non-playoff teams by record (weaker schedule picks first), then playoff teams (PO) by record. Each team is shown with its own seven picks. Traded and compensatory picks appear once ESPN publishes the official order after the Super Bowl.` :
    `Starts ${esc(when)}. Official order, including traded picks.`}</p></div>`;
  const mine = PREF.my.length ? `<div class="card yt"><h3>${PREF.my.length > 1 ? "Your teams' picks" : "Your picks"}</h3>${PREF.my.map(id => { const ps = all.filter(p => p.team === id); return `<div class="dmine">${tbtn(id, `${logo(id)}<b>${esc(tName(id))}</b>`)}<span class="rec">${ps.length} pick${ps.length === 1 ? "" : "s"}</span></div><div class="dchips">${ps.map(p => `<button class="dchip${p.made ? " made" : ""}${clock && clock.overall === p.overall ? " clock" : ""}" data-act="drround" data-id="${p.round}"><b>R${p.round}</b> #${p.overall}${p.note && !projected ? ` <small>${esc(p.note)}</small>` : ""}${p.made && p.ath && peek("dath-" + p.ath) ? `<span>${esc(peek("dath-" + p.ath).name)}</span>` : ""}</button>`).join("") || '<span class="pmeta">No picks this year.</span>'}</div>`; }).join("")}</div>` : "";
  const rchips = `<div class="chips inview">${rounds.map(r => `<button class="chip" data-act="drround" data-id="${r.n}" aria-pressed="${r.n === S.drRound}">Round ${r.n}</button>`).join("")}</div>`;
  const cur = rounds.find(r => r.n === S.drRound) || rounds[0];
  const row = p => `<div class="drpick${isMine(p.team) ? " mine" : ""}${clock && clock.overall === p.overall ? " clock" : ""}"><span class="sn">${p.overall}</span>${tbtn(p.team, `${logo(p.team)}<b>${esc(tName(p.team))}</b>`)}<div class="dinfo">${athLine(p)}${clock && clock.overall === p.overall ? '<span class="otc">On the clock</span>' : ""}${p.traded || (p.note && !projected) ? `<span class="trade">${esc(p.note || "Traded")}</span>` : ""}${projected && P ? `<span class="dps">${esc(recStr(P.R[p.team]))} · SOS ${fmtPct(sosOf(p.team))}${p.note ? ` <i class="mk dpo" title="Playoff team">PO</i>` : ""}</span>` : ""}</div></div>`;
  const half = Math.ceil(cur.picks.length / 2);
  return head + mine + rchips + panes(`<div class="card">${cur.picks.slice(0, half).map(row).join("")}</div>`, `<div class="card">${cur.picks.slice(half).map(row).join("")}</div>`);
}

