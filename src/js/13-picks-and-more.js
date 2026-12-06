/* =====================================================================
   SIDELINE'S PICKS and YOUR PICK'EM
   Sideline picks every game with the team ratings it had going into that week
   (1 OVR point ≈ 0.8 points, home field 1.5). Betting favorites are saved as the
   app sees them before kickoff, because ESPN drops lines from finished games.
   ===================================================================== */
const lsJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") || d; } catch (e) { return d; } };
const lsPut = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} if (D && k === PEKEY() && typeof pickedChanged === "function") setTimeout(pickedChanged, 0); };
const LINEKEY = () => "sideline-lines-" + D.season, PEKEY = () => "sideline-pickem-" + D.season;
const favFromOdds = g => { const mm = String(g.odds || "").match(/^([A-Z]{2,4})\s*-([\d.]+)/); return mm ? ([g.home.id, g.away.id].find(x => abbr(x) === mm[1]) || null) : null; };
function noteLines(games) {
  if (!D || D.past || !games) return;
  const L = lsJSON(LINEKEY(), {}); let ch = false;
  for (const g of games) if (g.state === "pre" && g.odds) { const f = favFromOdds(g); if (f && L[g.id] !== f) { L[g.id] = f; ch = true; } }
  if (ch) lsPut(LINEKEY(), L);
}
const ovrPeek = () => (RLOAD.done || (D.weeks.filter(w => w.type === 2).every(w => w.games) && peek("byteam") && peek("fpi"))) ? computeOVR() : null;   // never starts a download
const weekOf = g => { const w = findGame(g.id)[1]; return w && w.type === 2 ? w.num : null; };
function slPick(g, R) {
  R = R || ovrPeek(); if (!R) return null;
  const wk = g.wk || weekOf(g); if (!wk) return null;
  const at = id => { const r = R.by[id]; if (!r) return 77; return wk >= 2 && r.hist[wk - 2] != null ? r.hist[wk - 2] : (wk >= 2 ? r.ovr : 77); };
  const pH = ncdf(((at(g.home.id) - at(g.away.id)) * .8 + 1.5) / 13.5);
  return pH >= .5 ? { id: g.home.id, p: pH } : { id: g.away.id, p: 1 - pH };
}
function pickRecords(R) {
  R = R || ovrPeek();
  const L = lsJSON(LINEKEY(), {}), PE = lsJSON(PEKEY(), {}), out = { sl: [0, 0], fav: [0, 0], me: [0, 0], slOnMine: [0, 0], favOnMine: [0, 0], weeks: {}, seq: { me: [], slm: [] } };
  for (const g of seasonGames().sort((a, b) => a.wk - b.wk || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    if (g.state !== "post") continue; const win = actualWinner(g); if (!win || win === "T") continue;
    const wk = g.wk, W = out.weeks[wk] = out.weeks[wk] || { sl: [0, 0], fav: [0, 0], me: [0, 0], slm: [0, 0] };
    const add = (k, ok, wkToo = true) => { out[k][ok ? 0 : 1]++; if (wkToo && W[k]) W[k][ok ? 0 : 1]++; };
    const sp = R && wk >= 2 ? slPick(g, R) : null; if (sp) add("sl", sp.id === win);
    if (L[g.id]) add("fav", L[g.id] === win);
    if (PE[g.id]) { add("me", PE[g.id] === win); out.seq.me.push(PE[g.id] === win); if (sp) { add("slOnMine", sp.id === win, false); W.slm[sp.id === win ? 0 : 1]++; out.seq.slm.push(sp.id === win); } if (L[g.id]) add("favOnMine", L[g.id] === win, false); }
  }
  return out;
}
const recTxt = r => r[0] + r[1] ? `${r[0]}-${r[1]}` : "–";
const pctTxt = r => r[0] + r[1] ? Math.round(100 * r[0] / (r[0] + r[1])) + "%" : "";
S.pkWeek = S.pkWeek || null;
function openPickem(wkNum) {
  const sh = showSheet("pickem");
  const reg = D.weeks.filter(x => x.type === 2);
  if (wkNum) S.pkWeek = +wkNum;
  if (!S.pkWeek) { const cur = curWeek(); S.pkWeek = cur && cur.type === 2 ? cur.num : (reg.find(x => x.games && x.games.some(g => g.state === "pre")) || reg[reg.length - 1]).num; }
  const w = reg.find(x => x.num === S.pkWeek) || reg[reg.length - 1];
  if (!w.games) { sh.innerHTML = sheetBar("Pick'em") + `<div class="wrap">${spinner()}</div>`; ensureWeek(w).then(() => { if (!sh.hidden && sh.dataset.key === "pickem") openPickem(); }).catch(() => {}); return; }
  const R = ovrNow(() => { if (!sh.hidden && sh.dataset.key === "pickem") { const t = sh.scrollTop; openPickem(); sh.scrollTop = t; } });
  const PE = lsJSON(PEKEY(), {}), L = lsJSON(LINEKEY(), {}), rec = pickRecords(R), W = rec.weeks[w.num] || { sl: [0, 0], fav: [0, 0], me: [0, 0] };
  const chips = `<div class="chips inview">${reg.map(x => `<button class="chip" data-act="pkwk" data-id="${x.num}" aria-pressed="${x.num === w.num}">Wk ${x.num}</button>`).join("")}</div>`;
  const row = g => {
    const sp = R ? slPick(g, R) : null, fav = g.state === "pre" ? favFromOdds(g) : L[g.id], my = PE[g.id], locked = g.state !== "pre", win = g.state === "post" ? actualWinner(g) : null;
    const side = t => { const on = my === t.id, cls = [on ? "on" : "", win ? (win === t.id ? "won" : "lostt") : "", isMine(t.id) ? "minepk" : ""].join(" ");
      return `<button class="pkb ${cls}" ${locked ? "disabled" : `data-act="pkset" data-id="${esc(g.id)}" data-team="${esc(t.id)}"`}>${logo(t.id)}<span><b>${esc(t.abbr)}</b><small>${esc(t.record || "")}</small></span>${g.state !== "pre" ? `<em class="num">${esc(t.score)}</em>` : ""}${on && win ? (win === t.id ? '<i class="ok">✓</i>' : '<i class="no">✗</i>') : ""}</button>`; };
    const tags = [sp ? `<span class="tg sl${win ? (sp.id === win ? " ok" : " no") : ""}">Sideline: ${esc(abbr(sp.id))} ${Math.round(sp.p * 100)}%</span>` : "", fav ? `<span class="tg fv${win ? (fav === win ? " ok" : " no") : ""}">Favorite: ${esc(abbr(fav))}${g.state === "pre" && g.odds ? " (" + esc(g.odds.replace(/^[A-Z]+\s*/, "")) + ")" : ""}</span>` : ""].join("");
    return `<div class="pkrow">${side(g.away)}<span class="pkat">${locked ? (g.state === "in" ? '<i class="lv">LIVE</i>' : "🔒") : "@"}</span>${side(g.home)}<div class="pkmeta">${tags}<span>${g.state === "pre" ? esc(fmtShortDay(g.date) + " · " + fmtTime(g.date)) : esc(g.detail || "")}</span></div></div>`;
  };
  const games = [...w.games].sort((a, b) => (a.date < b.date ? -1 : 1));
  const open = games.filter(g => g.state === "pre");
  const tbl = `<div class="card"><h3>Records<small>Regular season</small></h3>${pkScoreboard(rec)}<div class="pkrec"><span></span><span>${esc(w.label)}</span><span>Season</span></div>
    ${[["You", "me"], ["Sideline", "sl"], ["Favorites", "fav"]].map(([l, k]) => `<div class="pkrec"><b>${l}</b><span>${recTxt(W[k])}</span><span>${recTxt(rec[k])} <small>${pctTxt(rec[k])}</small></span></div>`).join("")}
    ${rec.favOnMine[0] + rec.favOnMine[1] ? `<p class="pmeta">Favorites on the games you picked: ${recTxt(rec.favOnMine)}.</p>` : ""}
    ${howTo("Sideline picks with the ratings it had going into each week.", "Favorites are counted from when this app first saw each game's line, since ESPN drops lines once games finish.")}</div>`;
  const tools = open.length ? `<div class="tools"><button class="chip" data-act="pkcopy" data-id="${w.num}" aria-label="Copy Sideline's picks">Copy Sideline</button><button class="chip" data-act="pkfav" data-id="${w.num}" aria-label="Pick the favorites">Favorites</button><button class="chip" data-act="pkclear" data-id="${w.num}" aria-label="Clear my picks">Clear</button></div>` : "";
  requestAnimationFrame(() => { const r = sh.querySelector(".chips.inview"); if (r) centerChip(r); });
  sh.innerHTML = sheetBar("Pick'em") + `<div class="wrap">${chips}<div class="card"><h3>${esc(w.label)}<small>${open.length ? "Picks lock at kickoff" : "All games locked"}</small></h3>${tools}<div class="pklist">${games.map(row).join("")}</div></div>${tbl}</div>`;
}

/* ---------- share as image: draw a card on a canvas and hand it to the share sheet ---------- */
const loadImg = src => new Promise(res => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const fullLogo = id => `https://a.espncdn.com/i/teamlogos/nfl/500/${String((D.teams[id] || {}).abbr || "nfl").toLowerCase()}.png`;
async function shareCanvas(cv, name, text) {
  const blob = await new Promise(r => cv.toBlob(r, "image/png"));
  if (!blob) { toast("Couldn't make the image"); return; }
  const file = new File([blob], name, { type: "image/png" });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  toast("Image saved");
}
function cardBase(W, H, c1, c2) {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const x = cv.getContext("2d");
  const gr = x.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, c1); gr.addColorStop(.42, c1); gr.addColorStop(.58, c2); gr.addColorStop(1, c2);
  x.fillStyle = gr; x.fillRect(0, 0, W, H); x.fillStyle = "rgba(0,0,0,.28)"; x.fillRect(0, 0, W, H);
  return [cv, x];
}
const FONT = w => `${w} ${getComputedStyle(document.documentElement).getPropertyValue("--display").trim() || "Arial Narrow, sans-serif"}`;
function drawBrand(x, W, H) { x.textAlign = "right"; x.font = FONT("800 34px"); x.fillStyle = "#fff"; x.fillText("SIDE", W - 128, H - 34); x.fillStyle = "#47B874"; x.textAlign = "left"; x.fillText("LINE", W - 128, H - 34); }
async function shareGame(id) {
  const [g, w] = findGame(id); if (!g) return;
  if (spoilOn(g)) { toast("Reveal the score first"); return; }
  toast("Making the image…");
  const W = 1200, H = 675, A = g.away, Hm = g.home, [cv, x] = cardBase(W, H, deep(A.id), deep(Hm.id));
  const [la, lh] = await Promise.all([loadImg(fullLogo(A.id)), loadImg(fullLogo(Hm.id))]);
  if (la) x.drawImage(la, 70, 160, 240, 240); if (lh) x.drawImage(lh, W - 310, 160, 240, 240);
  x.fillStyle = "#fff"; x.textAlign = "center";
  x.font = FONT("700 44px"); x.fillText(A.name.toUpperCase(), 190, 470); x.fillText(Hm.name.toUpperCase(), W - 190, 470);
  x.font = FONT("600 28px"); x.globalAlpha = .85; x.fillText(A.record || "", 190, 512); x.fillText(Hm.record || "", W - 190, 512); x.globalAlpha = 1;
  if (g.state === "pre") {
    x.font = FONT("800 110px"); x.fillText("VS", W / 2, 320);
    x.font = FONT("600 34px"); x.fillText(`${fmtShortDay(g.date)} · ${fmtTime(g.date)}`, W / 2, 390);
    const sp = slPick(g); if (sp) { x.font = FONT("700 30px"); x.fillText(`Sideline pick: ${abbr(sp.id)} ${Math.round(sp.p * 100)}%`, W / 2, 440); }
  } else {
    x.font = FONT("800 150px"); x.globalAlpha = g.state === "post" && !A.winner ? .55 : 1; x.fillText(String(A.score), W / 2 - 120, 340);
    x.globalAlpha = g.state === "post" && !Hm.winner ? .55 : 1; x.fillText(String(Hm.score), W / 2 + 120, 340); x.globalAlpha = 1;
    x.font = FONT("700 36px"); x.fillText(String(g.detail || "").toUpperCase(), W / 2, 410);
  }
  x.textAlign = "left"; x.font = FONT("700 30px"); x.globalAlpha = .9; x.fillText(`${D.season} · ${(w && w.label) || ""}`.toUpperCase(), 48, H - 34); x.globalAlpha = 1;
  drawBrand(x, W, H);
  await shareCanvas(cv, `${A.abbr}-${Hm.abbr}.png`, `${A.name} ${g.state === "pre" ? "vs" : A.score + ","} ${Hm.name}${g.state === "pre" ? "" : " " + Hm.score}`);
}
async function shareRating(id) {
  const R = ovrNow(); const r = R && R.by[id]; if (!r) { toast("Ratings are still loading"); return; }
  toast("Making the image…");
  const W = 1080, H = 1080, c = deep(id), [cv, x] = cardBase(W, H, c, c);
  const lg = await loadImg(fullLogo(id)); if (lg) { x.globalAlpha = .9; x.drawImage(lg, W - 470, 40, 430, 430); x.globalAlpha = 1; }
  x.fillStyle = "#fff"; x.textAlign = "left"; x.font = FONT("800 76px"); x.fillText((D.teams[id].full || tName(id)).toUpperCase(), 60, 130);
  x.font = FONT("600 34px"); x.globalAlpha = .85; x.fillText(`${recStr(r.rec)} · No. ${r.rank} of 32 · after Week ${R.lastWk}`, 60, 185); x.globalAlpha = 1;
  const tier = (v, box) => v >= 90 ? (box ? "#E3C463" : "#2FD47A") : v >= 85 ? "#3FBF6E" : v >= 80 ? "#9BD35A" : v >= 75 ? "#E8C547" : v >= 70 ? "#EE9A42" : "#E5544B";
  x.fillStyle = tier(r.ovr, true); x.beginPath(); x.roundRect ? x.roundRect(60, 230, 230, 250, 36) : x.rect(60, 230, 230, 250); x.fill();
  x.fillStyle = "#07110B"; x.textAlign = "center"; x.font = FONT("800 150px"); x.fillText(String(r.ovr), 175, 405); x.font = FONT("700 36px"); x.fillText("OVR", 175, 455);
  [["OFF", r.off], ["DEF", r.def], ["ST", r.st]].forEach(([l, v], i) => { const cx = 380 + i * 150; x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(cx - 62, 330, 124, 150); x.fillStyle = "#fff"; x.font = FONT("800 70px"); x.fillText(String(v), cx, 420); x.font = FONT("700 26px"); x.fillText(l, cx, 460); });
  // unit ratings: rounded gradient bars on a 50–99 scale with guide lines and the league average (77)
  const rr = (X, Y, w, h, rad) => { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, rad); else x.rect(X, Y, w, h); };
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * k)))); return `rgb(${c.join(",")})`; };
  const L = 210, R2 = W - 170, BW = R2 - L, top = 548, rowH = Math.min(56, Math.floor(450 / UNITS.length)), bh = 18, px = v => L + BW * (Math.max(50, Math.min(99, v)) - 50) / 49;
  x.textAlign = "left"; x.fillStyle = "rgba(255,255,255,.7)"; x.font = FONT("700 24px"); x.fillText("UNIT RATINGS", 60, top - 26);
  x.fillStyle = "rgba(255,255,255,.18)"; x.fillRect(60, top - 12, W - 120, 2);
  for (const t of [60, 70, 80, 90]) { x.fillStyle = "rgba(255,255,255,.08)"; x.fillRect(px(t) - 1, top, 2, rowH * UNITS.length - 14); x.fillStyle = "rgba(255,255,255,.4)"; x.font = FONT("600 18px"); x.textAlign = "center"; x.fillText(String(t), px(t), top + rowH * UNITS.length + 10); }
  x.setLineDash([6, 6]); x.strokeStyle = "rgba(255,255,255,.55)"; x.lineWidth = 2; x.beginPath(); x.moveTo(px(77), top - 4); x.lineTo(px(77), top + rowH * UNITS.length - 14); x.stroke(); x.setLineDash([]);
  x.fillStyle = "rgba(255,255,255,.75)"; x.font = FONT("700 18px"); x.textAlign = "center"; x.fillText("LEAGUE AVG 77", px(77), top - 26);
  UNITS.forEach((u, i) => {
    const v = r.units[u], cy = top + i * rowH + 14, col = tier(v);
    x.textAlign = "left"; x.fillStyle = "#fff"; x.font = FONT("700 30px"); x.fillText(u, 60, cy + bh / 2 + 10);
    rr(L, cy, BW, bh, bh / 2); x.fillStyle = "rgba(255,255,255,.10)"; x.fill();
    const g2 = x.createLinearGradient(L, 0, px(v), 0); g2.addColorStop(0, shade(col, .55)); g2.addColorStop(1, col);
    x.save(); x.shadowColor = col; x.shadowBlur = 16; rr(L, cy, Math.max(bh, px(v) - L), bh, bh / 2); x.fillStyle = g2; x.fill(); x.restore();
    x.save(); rr(L, cy, Math.max(bh, px(v) - L), bh / 2, [bh / 2, bh / 2, 0, 0]); x.fillStyle = "rgba(255,255,255,.18)"; x.fill(); x.restore();
    rr(W - 140, cy - 9, 80, 36, 10); x.fillStyle = col; x.fill();
    x.fillStyle = "#07110B"; x.textAlign = "center"; x.font = FONT("800 28px"); x.fillText(String(v), W - 100, cy + bh / 2 + 9);
  });
  drawBrand(x, W, H);
  await shareCanvas(cv, `${abbr(id)}-rating.png`, `${tName(id)}: ${r.ovr} OVR on Sideline`);
}

/* ---------- pull to refresh ---------- */
async function pullRefresh() {
  if (!D || !D.live || D.past) return;
  const sh = $("#sheet"), key = sh.hidden ? "" : (sh.dataset.key || ""), tab = $("#view").dataset.tab || "scores";
  const stale = re => { for (const [k, v] of CACHE) if (re.test(k)) v.at = 0; };
  const jobs = [];
  if (tab in TTL) LV.at[tab] = 0;
  const tm = key.match(/^team-(\w+)/); if (tm) { stale(new RegExp(`(^|:)(sched|roster|tnews)-${tm[1]}$`)); jobs.push(teamSchedule(tm[1]).catch(() => {}), teamRoster(tm[1]).catch(() => {})); }
  const pm = key.match(/^player-(\w+)/); if (pm) for (const k of [...CACHE.keys()]) if (new RegExp(`^ath\\w*-${pm[1]}$`).test(k)) CACHE.delete(k);
  if (tab === "news" && S.newsTeam && S.newsTeam !== "all") stale(new RegExp(`(^|:)tnews-${S.newsTeam}$`));
  if ((tab === "standings" && S.stView === "ratings") || (tm && S.teamTab === "ratings")) { stale(/(^|:)(byteam|inj|rinj|fpi)$/); RLOAD = {}; }
  if (tab === "stats") stale(/(^|:)(plist-|byteam$)/);
  if (sh.dataset.game && D.summaries[sh.dataset.game]) D.summaries[sh.dataset.game].at = 0;
  await Promise.allSettled(jobs);
  await liveTick();
}
(() => {
  const ind = document.createElement("div"); ind.id = "ptr"; ind.setAttribute("aria-hidden", "true"); ind.innerHTML = `<svg viewBox="0 0 40 26" width="20" height="13" aria-hidden="true"><ellipse cx="20" cy="13" rx="18" ry="11" fill="#8B4A1F" stroke="currentColor" stroke-width="2"/><path d="M12 13h16M16 9.5v7M20 9.5v7M24 9.5v7" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`; document.body.appendChild(ind);
  let y0 = null, x0 = 0, pull = 0, sc = null, pn = null, busy = false;
  const top = el => el.scrollTop;
  document.addEventListener("touchstart", e => {
    if (busy || e.touches.length !== 1 || !D || !D.live) return;
    const t = e.target, sh = $("#sheet");
    if (t.closest("input,select,textarea,.scroll-x,.chips,#subnav,.seg,.tabs")) return;
    sc = !sh.hidden && sh.contains(t) ? sh : SCR();
    pn = sc === sh ? null : t.closest("#view.duo>.pane");   // a scrolled-down side of the open Duo isn't at the top
    if (top(sc) > 0 || (pn && pn.scrollTop > 0)) { y0 = null; return; }
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; pull = 0;
  }, { passive: true });
  document.addEventListener("touchmove", e => {
    if (y0 == null) return;
    const dy = e.touches[0].clientY - y0, dx = Math.abs(e.touches[0].clientX - x0);
    if (dy <= 0 || dx > dy || top(sc) > 0 || (pn && pn.scrollTop > 0)) { pull = 0; ind.style.opacity = 0; return; }
    pull = Math.min(110, dy * .5);
    ind.style.opacity = Math.min(1, pull / 60); ind.style.transform = `translate(-50%, ${pull}px) rotate(${pull * 3}deg)`;
    ind.classList.toggle("ready", pull > 64);
  }, { passive: true });
  document.addEventListener("touchend", async () => {
    if (y0 == null) return; y0 = null;
    if (pull > 64) {
      busy = true; ind.classList.add("spin"); ind.style.transform = "translate(-50%, 56px)";
      try { await pullRefresh(); } finally { busy = false; ind.classList.remove("spin", "ready"); ind.style.opacity = 0; ind.style.transform = "translate(-50%, 0)"; }
    } else { ind.style.opacity = 0; ind.style.transform = "translate(-50%, 0)"; }
    pull = 0;
  });
})();

/* ---------- new version available ---------- */
const BUILD = "__BUILD__";   // set by make_web.py
let verAt = 0;
async function checkVersion() {
  if (!PUBLIC || BUILD.startsWith("__") || Date.now() - verAt < 60e3) return; verAt = Date.now();
  try {
    const v = await getJSON("version.json?t=" + Date.now(), 6000);
    if (v && v.build && v.build !== BUILD && !$("#newver")) {
      const b = document.createElement("div"); b.id = "newver"; b.className = "newver"; b.setAttribute("role", "status");
      b.innerHTML = `<span>A new version of Sideline is ready.</span><button data-act="reloadapp">Refresh</button><button class="x" data-act="dismissver" aria-label="Not now">✕</button>`;
      document.body.appendChild(b);
      try { const reg = await navigator.serviceWorker?.getRegistration(); reg && reg.update(); } catch (e) {}
    }
  } catch (e) {}
}
setInterval(checkVersion, 15 * 60e3);
// also look for a new version right after launch and whenever the app comes back to the front
addEventListener("load", () => setTimeout(checkVersion, 3000));
document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(checkVersion, 1500); });
if (PUBLIC && "serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
applyTheme();
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);
// the launch screen is the bottom of the back history: nothing to swipe back to from a tab
if (!location.hash) history.replaceState({ sl: 0 }, "", "#" + (PREF.startTab && PREF.startTab !== "myteam" ? PREF.startTab : "scores"));
else if (!history.state) history.replaceState({ sl: 0 }, "", location.hash);
