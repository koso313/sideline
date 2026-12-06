/* =====================================================================
   MY TEAMS, SEARCH, ALERTS, DUAL VIEW
   ===================================================================== */
function applyTheme() {
  const t = PREF.theme || "auto", root = document.documentElement;
  if (t === "auto") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", t);
  const dark = t === "dark" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.setAttribute("content", dark ? "#0A110D" : "#EDF1EE"); m.removeAttribute("media"); });
}
/* ---------- notifications while the app is closed (web push through the Sideline worker) ---------- */
const PUSH_URL = "https://sideline-push.sl-97dcf8aa.workers.dev";   // the Sideline notification service (Cloudflare Worker)
const PUSH_KEY = "BADl4HflncXT5H9rSnftu4_6UlyDSj6T0y0OYLyKu_h11TziobyWWEce3vmL5-pqMh7KXiB7UtcdATVN0rTO-No";
const pushPrefs = () => Object.assign({ start: true, score: true, final: true, close: true, closeAll: false, inj: true, pickem: true, hideScores: PREF.spoil && PREF.spoil !== "off" }, PREF.pushPrefs || {});
const pushSupport = () => {
  if (!PUSH_URL) return "Notifications are almost ready: they switch on once the Sideline notification service is installed.";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return (navigator.standalone === false || !matchMedia("(display-mode: standalone)").matches) ? "Open Sideline from its Home Screen icon to turn on notifications (iPhone allows them only for Home Screen apps, iOS 16.4 or later)." : "This device doesn't support web notifications.";
  return "";
};
const keyBytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
/* which weeks you've started or finished picking, so the pick'em reminder only goes to people who haven't */
function pickedWeeks() {
  if (!D || D.past) return {};
  const PE = lsJSON(PEKEY(), {}), out = {};
  for (const w of D.weeks.filter(x => x.type === 2 && x.games && x.games.some(g => g.state === "pre")).slice(0, 3)) {
    const n = w.games.filter(g => PE[g.id]).length; if (n) out[D.season + "-" + w.num] = n >= w.games.length ? "all" : "some";
  }
  return out;
}
function pickedChanged() {   // re-sync only when a week goes from none to some, or some to all (a couple of saves a week)
  if (!PREF.push) return;
  const now = JSON.stringify(pickedWeeks()); let was = null; try { was = localStorage.getItem("sideline-pksent"); } catch (e) {}
  if (now === was) return;
  try { localStorage.setItem("sideline-pksent", now); } catch (e) {}
  pushSync().catch(() => {});
}
async function pushSync(test) {
  if (!PREF.push || pushSupport()) return false;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUSH_KEY) });
  const r = await fetch(PUSH_URL + "/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON(), teams: PREF.my, prefs: pushPrefs(), picked: pickedWeeks(), test: !!test }) });
  if (!r.ok) throw new Error("subscribe " + r.status);
  return true;
}
async function pushOn() {
  const why = pushSupport(); if (why) { toast(why); return false; }
  const perm = await Notification.requestPermission();
  if (perm !== "granted") { toast("Notifications are blocked. Allow them in iPhone Settings › Notifications › Sideline."); return false; }
  PREF.push = true; savePref();
  try { await pushSync(true); toast("Notifications on. A test alert is on its way."); return true; }
  catch (e) { PREF.push = false; savePref(); toast("Couldn't reach the notification service. Try again in a minute."); return false; }
}
async function pushOff() {
  PREF.push = false; savePref();
  try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) { if (PUSH_URL) await fetch(PUSH_URL + "/unsubscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {}); await sub.unsubscribe(); } } catch (e) {}
  toast("Notifications off");
}
function pushCard(tog) {
  const why = pushSupport(), pp = pushPrefs(), on = !!PREF.push && !why;
  const opt = (k, label, help) => tog("pp-" + k, label, pp[k], help);
  return `<div class="card"><h3>Notifications</h3>${why ? `<p class="pmeta">${esc(why)}</p>` : ""}
    ${why ? "" : tog("pushOn", "Alerts when the app is closed", on, PREF.my.length ? `For ${PREF.my.map(tName).join(", ")}. Change them under Favorite teams above.` : "Pick a favorite team first under Favorite teams above.")}
    ${on ? `<div class="qh">Your teams</div>${opt("score", "Your team scores")}${opt("final", "Final scores")}${opt("start", "Kickoffs")}${opt("inj", "Injury news on your starters", "When a starter lands on the injury report, a status changes, or a starter is cleared.")}
      <div class="qh">Around the league</div>${opt("close", "Close games late", "Within one score with five minutes or less left in the 4th.")}${opt("closeAll", "Close games for every team, not just mine")}${opt("pickem", "Pick'em reminder", "An hour before each week's first kickoff, if you haven't finished your picks.")}
      <div class="qh">Spoilers</div>${opt("hideScores", "Keep scores out of alerts", "Spoiler-safe: alerts say something happened without the score.")}
      <button class="cal" data-act="pushtest">Send a test alert</button>` : ""}</div>`;
}
function openSettings() {
  const sh = showSheet("settings");
  const keepY = sh.scrollTop;
  const confs = D.standings && D.standings.length ? D.standings : null;
  const grid = ids => `<div class="tgrid">${ids.map(id => `<button class="tpick${isMine(id) ? " on" : ""}" data-act="mine" data-id="${esc(id)}" aria-pressed="${isMine(id)}">${logo(id)}<span>${esc(tName(id))}</span></button>`).join("")}</div>`;
  const teams = confs ? confs.map(c => c.divs.map(d => `<div class="qh">${esc(d.name)}</div>${grid(d.rows.map(r => r.id))}`).join("")).join("") : grid(Object.keys(D.teams).sort((x, y) => tName(x) < tName(y) ? -1 : 1));
  const th = PREF.theme || "auto";
  const tog = (id, label, on, help) => `<label class="tog"><input type="checkbox" id="${id}" ${on ? "checked" : ""}><span>${label}${help ? `<small>${help}</small>` : ""}</span></label>`;
  const sel = (id, label, opts, val) => `<label class="srow2"><span>${label}</span><select id="${id}">${opts.map(([v, l]) => `<option value="${v}" ${String(val) === String(v) ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
  sh.innerHTML = sheetBar("Settings") + `<div class="wrap">
    <div class="card"><h3>Appearance</h3><div class="seg">${[["dark", "Dark"], ["light", "Light"], ["auto", "Auto"]].map(([k, l]) => `<button data-act="theme" data-id="${k}" aria-pressed="${th === k}">${l}</button>`).join("")}</div>
      <p class="pmeta" style="margin-top:8px">Auto follows your iPhone's Light/Dark setting.</p>
      ${tog("teamBars", "Team colors in title bars", PREF.teamBars !== false, "Team, player and game screens use the team's primary and secondary colors.")}
      ${tog("h24", "24-hour clock", !!PREF.h24)}</div>
    <div class="card"><h3>Favorite teams${PREF.my.length && !S.favEdit ? `<button class="linkbtn" data-act="favedit" style="float:right">Edit</button>` : ""}</h3><p class="pmeta">Your teams' games show first, and they're pinned and highlighted in Stats, Playoffs and the Draft. The first one is your Home page.</p>
      ${PREF.my.length && !S.favEdit ? `<div class="favs">${PREF.my.filter(id => D.teams[id]).map(id => `<button class="tpick on" data-act="hub" data-id="${esc(id)}">${logo(id)}<span>${esc(tName(id))}</span></button>`).join("")}</div>` : `${teams}${PREF.my.length ? `<button class="cal" data-act="favedit">Done</button>` : ""}`}</div>
    <div class="card"><h3>Live games</h3>
      ${sel("refresh", "Refresh during games", [[10, "Every 10 seconds"], [15, "Every 15 seconds"], [30, "Every 30 seconds"], [60, "Every minute (saves data)"]], PREF.refresh || 15)}
      ${tog("flash", "Flash a game when someone scores", PREF.flash !== false)}
      ${tog("sound", "Sound when a score changes", !!PREF.sound, "Plays while the app is open.")}
      ${tog("badge", "Badge on the app icon while your team plays", PREF.badge !== false, "Shows how many of your teams are playing right now. iPhone shows badges once notifications are allowed.")}</div>
    ${pushCard(tog)}
    <div class="card"><h3>Content</h3>
      ${sel("startTab", "Open the app on", [["scores", "Home"], ["standings", "Standings"], ["playoffs", "Playoffs"], ["stats", "Stats"], ["news", "News"]], PREF.startTab || "scores")}
      ${tog("odds", "Show betting lines and odds", PREF.odds !== false)}
      ${sel("spoil", "Spoiler mode", [["off", "Off"], ["mine", "Hide my teams' scores"], ["all", "Hide all scores"]], PREF.spoil || "off")}
      <p class="pmeta" style="margin:-4px 0 8px">Hides this week's scores, stats and plays on the scoreboard, game screens and team schedules until you tap to reveal. Standings and news can still give results away.</p>
      ${tog("ovrCards", "Show team ratings on the scoreboard", PREF.ovrCards !== false, "Each team's overall rating (62–99) next to its name.")}
      ${sel("cardInfo", "Upcoming games show", [["pick", "Sideline's pick"], ["line", "Betting line"], ["both", "Both"], ["none", "Neither"]], cardInfo())}
      <p class="pmeta" style="margin:-4px 0 8px">Sideline's pick is the team its ratings favor and its chance to win. Lines need betting odds turned on.</p>
      ${tog("heat", "Color-code stats", PREF.heat !== false, "Green very good, yellow okay, red poor, in game logs, box scores, season stats, fantasy points and team ranks.")}</div>
    <div class="card"><h3>Past seasons</h3><p class="pmeta">Browse any season back to 2004: scores, standings, stats, team pages and that year's draft.</p>
      <label class="srow2"><span>Season</span><select id="seasonPick">${seasonChoices().map(y => `<option value="${y}" ${y === D.season ? "selected" : ""}>${y}${y === (LIVE_D || D).season ? " (current)" : ""}</option>`).join("")}</select></label></div>
    <div class="card"><h3>Data</h3><button class="cal" data-act="resetpicks">Clear predictor picks</button><button class="cal danger" data-act="resetall">Reset all settings</button>
      <p class="pmeta" style="margin-top:10px">Sideline is a personal, unofficial app. Scores, stats, logos, photos and stories load live from ESPN. Not affiliated with the NFL or ESPN.</p></div></div>`;
  sh.scrollTop = keepY;
  if (!confs && D.live) ensureStandings().then(() => { if (!sh.hidden && sh.dataset.key === "settings") openSettings(); }).catch(() => {});
}

/* ---------- live stat add-ons ----------
   ESPN folds a game into season totals some time after it ends. Until then we add the
   box score ourselves: live games show +/- deltas and a LIVE tag; finished games are
   added silently until the player's game log shows ESPN has counted them. */
const BADSTAT = new Set(["passing.interceptions", "passing.sacks", "fumbles.lost"]);
const DERIVED = ["passing.QBRating", "passing.completionPct", "passing.yardsPerPassAttempt", "rushing.yardsPerRushAttempt", "receiving.yardsPerReception"];
let BOX = {};
function recentGames() {
  const w = D.weeks[D.week - 1]; if (!w || !w.games) return [];
  return w.games.filter(g => g.state === "in" || (g.state === "post" && Date.now() - new Date(g.date) < 54 * 3600e3));
}
async function ensureLiveBoxes() {
  if (!D.live) return false;
  const gs = recentGames(); let ch = false;
  for (let i = 0; i < gs.length; i += 6) { const r = await Promise.all(gs.slice(i, i + 6).map(g => ensureSummary(g.id).catch(() => false))); ch = ch || r.some(Boolean); }
  return ch;
}
function boxLines() {
  const out = {};
  if (!D.live) return out;
  for (const g of recentGames()) {
    const sm = D.summaries[g.id]; if (!sm) continue;
    for (const t of sm.players || []) for (const gr of t.groups || []) for (const row of gr.rows) {
      const id = row[0]; if (!id) continue;
      const o = out[id] = out[id] || { gid: g.id, live: g.state === "in", g, s: {} };
      const L = gr.labels, raw = lab => { const i = L.indexOf(lab); return i < 0 ? null : String(row[3][i] ?? ""); };
      const n = lab => { const x = raw(lab); return x == null || x === "" ? 0 : parseFloat(x.replace(/,/g, "")) || 0; };
      const b = o.s;
      if (gr.name === "passing") { const ca = (raw("C/ATT") || "0/0").split("/"); b["passing.completions"] = +ca[0] || 0; b["passing.passingAttempts"] = +ca[1] || 0; b["passing.passingYards"] = n("YDS"); b["passing.passingTouchdowns"] = n("TD"); b["passing.interceptions"] = n("INT"); b["passing.sacks"] = +((raw("SACKS") || "0-0").split("-")[0]) || 0; }
      if (gr.name === "rushing") { b["rushing.rushingAttempts"] = n("CAR"); b["rushing.rushingYards"] = n("YDS"); b["rushing.rushingTouchdowns"] = n("TD"); }
      if (gr.name === "receiving") { b["receiving.receptions"] = n("REC"); b["receiving.receivingYards"] = n("YDS"); b["receiving.receivingTouchdowns"] = n("TD"); b["receiving.receivingTargets"] = n("TGTS"); }
      if (gr.name === "defensive") { b["defensive.totalTackles"] = n("TOT"); b["defensive.soloTackles"] = n("SOLO"); b["defensive.sacks"] = n("SACKS"); b["defensive.tacklesForLoss"] = n("TFL"); b["defensive.passesDefended"] = n("PD"); }
      if (gr.name === "interceptions") b["defensiveinterceptions.interceptions"] = n("INT");
      if (gr.name === "fumbles") b["fumbles.lost"] = n("LOST");
    }
  }
  return out;
}
let rrTimer = null;
const softRerender = () => { clearTimeout(rrTimer); rrTimer = setTimeout(() => rerender(), 350); };
/* ESPN adds a finished game to a player's game log before it updates the season totals,
   so the game log is the reliable record: season before the latest game = sum of every
   other logged game; the latest game comes from its box score. */
const logQueue = new Set();
function needLog(aid) {
  if (peek("athlog-" + aid) || logQueue.has(aid)) return;
  logQueue.add(aid);
  cached("athlog-" + aid, 10 * 60e3, () => getJSON(`${WAPI}/athletes/${aid}/gamelog`)).then(() => { logQueue.delete(aid); softRerender(); }).catch(() => logQueue.delete(aid));
}
function logTotals(lg, skipId) {
  const names = lg.names || [], ev = {};
  for (const st of lg.seasonTypes || []) { if (!/regular/i.test(st.displayName || "")) continue; for (const c of st.categories || []) for (const e of c.events || []) ev[e.eventId] = e.stats; }
  const vals = {};
  for (const [eid, row] of Object.entries(ev)) {
    if (eid === skipId) continue;
    names.forEach((n, i) => { const k = groupKey(n, names); if (!k || isRate(k)) return; const v = numOf(row[i]); if (v != null) vals[k] = (vals[k] || 0) + v; });
  }
  return { vals, n: Object.keys(ev).length };
}
function rating(c, a, y, t, i) {
  if (!a) return 0; const cl = x => Math.max(0, Math.min(2.375, x));
  return (cl((c / a - .3) * 5) + cl((y / a - 3) * .25) + cl(t / a * 20) + cl(2.375 - i / a * 25)) / 6 * 100;
}
function derive(v) {
  const g = k => v[k] || 0;
  if ("passing.QBRating" in v) v["passing.QBRating"] = rating(g("passing.completions"), g("passing.passingAttempts"), g("passing.passingYards"), g("passing.passingTouchdowns"), g("passing.interceptions"));
  if ("passing.completionPct" in v && g("passing.passingAttempts")) v["passing.completionPct"] = g("passing.completions") / g("passing.passingAttempts") * 100;
  if ("passing.yardsPerPassAttempt" in v && g("passing.passingAttempts")) v["passing.yardsPerPassAttempt"] = g("passing.passingYards") / g("passing.passingAttempts");
  if ("rushing.yardsPerRushAttempt" in v && g("rushing.rushingAttempts")) v["rushing.yardsPerRushAttempt"] = g("rushing.rushingYards") / g("rushing.rushingAttempts");
  if ("receiving.yardsPerReception" in v && g("receiving.receptions")) v["receiving.yardsPerReception"] = g("receiving.receivingYards") / g("receiving.receptions");
}
/* official: ESPN's season totals {"group.stat": number}. Returns the true running totals,
   plus +/- for a game in progress. */
function liveAdjust(aid, official) {
  const b = BOX[aid], lg = peek("athlog-" + aid);
  if (b) needLog(aid);
  if (!b) {
    if (!lg) return { vals: official, delta: {}, live: false };
    const L = logTotals(lg).vals, out = Object.assign({}, official);
    for (const k in out) if (!isRate(k) && L[k] != null && L[k] > out[k]) out[k] = L[k];
    derive(out); return { vals: out, delta: {}, live: false };
  }
  if (!lg && !b.live) return { vals: official, delta: {}, live: false };      // wait for the game log
  const L = lg ? logTotals(lg, b.gid).vals : null;
  const before = Object.assign({}, official), after = Object.assign({}, official);
  for (const k in official) {
    if (isRate(k)) continue;
    const prior = L && L[k] != null ? L[k] : official[k];
    before[k] = prior;
    after[k] = b.live ? prior + (b.s[k] || 0) : Math.max(official[k], prior + (b.s[k] || 0));
  }
  derive(before); derive(after);
  const delta = {};
  if (b.live) for (const k in after) { const d = after[k] - before[k]; if (Math.abs(d) > 1e-9) delta[k] = d; }
  return { vals: after, delta, live: b.live, g: b.g };
}
const isRate = k => /Pct|yardsPer|Rating|QBR/.test(k);
const fmtStat = (k, v) => v == null || isNaN(v) ? "–" : isRate(k) ? (+v).toFixed(1) : Math.round(v).toLocaleString();
const dlt = (k, d) => d ? `<sup class="dlt ${(BADSTAT.has(k) ? d > 0 : d < 0) ? "neg" : "pos"}">${d > 0 ? "+" : "−"}${fmtStat(k, Math.abs(d))}</sup>` : "";
const liveTag = `<i class="lv sm" aria-label="playing now">LIVE</i>`;
/* plain stat names (player pages) -> grouped keys */
function groupKey(name, names) {
  const qb = names.includes("passingAttempts");
  const m = { completions: "passing", passingAttempts: "passing", passingYards: "passing", passingTouchdowns: "passing", QBRating: "passing", completionPct: "passing", yardsPerPassAttempt: "passing",
    rushingAttempts: "rushing", rushingYards: "rushing", rushingTouchdowns: "rushing", yardsPerRushAttempt: "rushing",
    receptions: "receiving", receivingYards: "receiving", receivingTouchdowns: "receiving", receivingTargets: "receiving", yardsPerReception: "receiving",
    totalTackles: "defensive", soloTackles: "defensive", tacklesForLoss: "defensive", passesDefended: "defensive" }[name];
  if (m) return m + "." + name;
  if (name === "interceptions") return qb ? "passing.interceptions" : "defensiveinterceptions.interceptions";
  if (name === "sacks") return qb ? "passing.sacks" : "defensive.sacks";
  return null;
}
const numOf = x => { const v = parseFloat(String(x ?? "").replace(/,/g, "")); return isNaN(v) ? null : v; };


/* ---------- live team stats ----------
   ESPN's team season stats lag behind games too. A team's record (from the scoreboard)
   tells us how many games are done; if ESPN's games-played is behind, or a game is in
   progress, fold that game's box score into the per-game averages and totals. */
function teamLiveAdjust(bt) {
  const res = { bt, live: {} };
  if (!D.live || !bt) return res;
  const games = recentGames(); if (!games.length) return res;
  const out = {}; for (const id in bt) out[id] = { own: Object.assign({}, bt[id].own), opp: Object.assign({}, bt[id].opp) };
  const num = v => { const x = parseFloat(String(v ?? "").replace(/,/g, "")); return isNaN(x) ? 0 : x; };
  const tv = (sm, tid, label) => { const t = (sm.teamStats || []).find(x => x.id === tid); const r = t && t.stats.find(z => z[0] === label); return r ? r[1] : null; };
  const pair = (v, i) => num(String(v || "0-0").split("-")[i]);
  for (const g of games) {
    const sm = D.summaries[g.id]; if (!sm || !sm.teamStats || sm.teamStats.length < 2) continue;
    const isLive = g.state === "in";
    for (const [me, op] of [[g.home, g.away], [g.away, g.home]]) {
      const T = out[me.id]; if (!T) continue;
      const gp = num((T.own["general.gamesPlayed"] || {}).v);
      const played = String(me.record || "").split("-").reduce((a, b) => a + num(b), 0);
      if (!gp || (isLive ? gp > played : gp >= played)) continue;
      const before = { own: Object.assign({}, T.own), opp: Object.assign({}, T.opp) };
      const per = (side, key, add) => { const r = T[side][key]; if (!r || r.v == null) return; T[side][key] = Object.assign({}, r, { v: (r.v * gp + add) / (gp + 1) }); };
      const tot = (side, key, add) => { const r = T[side][key]; if (!r || r.v == null) return; T[side][key] = Object.assign({}, r, { v: r.v + add }); };
      per("own", "passing.totalPointsPerGame", num(me.score)); per("opp", "passing.totalPointsPerGame", num(op.score));
      per("own", "passing.yardsPerGame", num(tv(sm, me.id, "Total Yards"))); per("opp", "passing.yardsPerGame", num(tv(sm, op.id, "Total Yards")));
      per("own", "passing.netPassingYardsPerGame", num(tv(sm, me.id, "Passing"))); per("opp", "passing.netPassingYardsPerGame", num(tv(sm, op.id, "Passing")));
      per("own", "rushing.rushingYardsPerGame", num(tv(sm, me.id, "Rushing"))); per("opp", "rushing.rushingYardsPerGame", num(tv(sm, op.id, "Rushing")));
      const c3 = T.own["miscellaneous.thirdDownConvs"], a3 = T.own["miscellaneous.thirdDownAttempts"], e3 = tv(sm, me.id, "3rd down efficiency");
      if (c3 && a3 && e3) { const c = c3.v + pair(e3, 0), a = a3.v + pair(e3, 1); T.own["miscellaneous.thirdDownConvs"] = Object.assign({}, c3, { v: c }); T.own["miscellaneous.thirdDownAttempts"] = Object.assign({}, a3, { v: a }); if (T.own["miscellaneous.thirdDownConvPct"] && a) T.own["miscellaneous.thirdDownConvPct"] = Object.assign({}, T.own["miscellaneous.thirdDownConvPct"], { v: c / a * 100 }); }
      const toMe = num(tv(sm, me.id, "Turnovers")), toOp = num(tv(sm, op.id, "Turnovers"));
      tot("own", "miscellaneous.totalTakeaways", toOp); tot("own", "miscellaneous.turnOverDifferential", toOp - toMe);
      tot("opp", "passing.sacks", pair(tv(sm, op.id, "Sacks-Yards Lost"), 0)); tot("own", "passing.sacks", pair(tv(sm, me.id, "Sacks-Yards Lost"), 0));
      tot("own", "miscellaneous.totalPenaltyYards", pair(tv(sm, me.id, "Penalties"), 1));
      tot("own", "general.gamesPlayed", 1);
      res.live[me.id] = { live: isLive, g, before };
    }
  }
  res.bt = out;
  return res;
}
function teamDelta(TL, id, s) {
  const L = TL.live[id]; if (!L || !L.live) return 0;
  const a = tstatVal(TL.bt, id, s), b = ((L.before[s.side] || {})[s.key] || {}).v;
  return a && b != null ? a.v - b : 0;
}
const tdl = (s, d) => Math.abs(d) < 0.05 ? "" : `<sup class="dlt ${(s.low ? d > 0 : d < 0) ? "neg" : "pos"}">${d > 0 ? "+" : "−"}${Number.isInteger(d) ? Math.abs(d) : Math.abs(d).toFixed(1)}</sup>`;
function needTeamBoxes(tab) { if (D.live && recentGames().some(g => !D.summaries[g.id])) ensureLiveBoxes().then(ch => { if (ch) softRerender(); }).catch(() => {}); }


