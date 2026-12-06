/* =====================================================================
   MORE MOTION: logos and photos glide into page headers, the standings
   time machine, odds that flash when they change, your team's score pulse
   and mini replay, a one-time win celebration and sliding segment pills.
   Everything stands down under Reduce Motion (calm()).
   ===================================================================== */

/* ---------- logos and photos glide from the row you tapped into the new page's header ---------- */
let GLIDE = null;
const glideFresh = () => GLIDE && performance.now() - GLIDE.at < 900;
document.addEventListener("click", e => {
  GLIDE = null;
  if (calm()) return;
  const el = e.target.closest && e.target.closest('[data-act="team"],[data-act="rteam"],[data-act="goteamtab"],[data-act="player"],[data-game],a[href^="#team-"],a[href^="#player-"]');
  if (!el || el.closest(".hacts, #sheet .hero")) return;
  const imgs = [...el.querySelectorAll("img")].filter(i => { const r = i.getBoundingClientRect(); return r.width > 8 && r.height > 8 && i.complete && i.naturalWidth && getComputedStyle(i).visibility !== "hidden"; }).slice(0, 2);
  if (!imgs.length) return;
  const kind = el.dataset.game ? "game" : /player/.test(el.dataset.act || el.getAttribute("href") || "") ? "player" : "team";
  GLIDE = { at: performance.now(), kind, from: imgs.map(i => ({ src: i.currentSrc || i.src, r: i.getBoundingClientRect(), round: getComputedStyle(i).borderRadius })) };
}, true);
(() => { const sh = document.getElementById("sheet"); if (!sh || !window.MutationObserver) return;
  new MutationObserver(() => {
    if (sh.hidden || !glideFresh()) return;
    const g = GLIDE; GLIDE = null; let tries = 0;
    const fly = () => {
      const sel = g.kind === "player" ? ".phero img.ph" : g.kind === "game" ? ".hero img" : ".thero > img";
      const tg = [...sh.querySelectorAll(sel)].filter(i => i.getBoundingClientRect().width > 8);
      if (!tg.length) { if (++tries < 8) requestAnimationFrame(fly); return; }
      for (const f of g.from) {
        const t = g.kind === "player" ? tg[0] : tg.find(i => (i.currentSrc || i.src) === f.src);
        if (!t || t.dataset.glid) continue;
        const r = t.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue;
        const ghost = document.createElement("img"); ghost.src = f.src; ghost.className = "glide"; ghost.alt = "";
        Object.assign(ghost.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", borderRadius: g.kind === "player" ? "50%" : f.round, objectFit: getComputedStyle(t).objectFit || "contain" });
        document.body.appendChild(ghost); t.dataset.glid = "1"; t.style.opacity = "0";
        const dx = f.r.left - r.left, dy = f.r.top - r.top, sx = f.r.width / r.width, sy = f.r.height / r.height;
        const a = ghost.animate([{ transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.85,.25,1)" });
        const done = () => { t.style.opacity = ""; delete t.dataset.glid; ghost.remove(); };
        a.onfinish = done; a.oncancel = done; setTimeout(done, 700);
      }
    };
    requestAnimationFrame(fly);
  }).observe(sh, { attributes: true, attributeFilter: ["hidden", "data-key"] });
})();

/* ---------- standings time machine: drag back through the season and watch the rows move ---------- */
const lastDoneWeek = () => { const ws = D.weeks.filter(w => w.type === 2 && (w.games || []).some(g => g.state === "post")); return ws.length ? Math.max(...ws.map(w => w.num)) : 0; };
function standingsAsOf(N) {
  const meta = teamMeta(), games = seasonGames().filter(g => g.wk <= N && g.state === "post");
  const R = buildRecords(games, meta, actualWinner), tb = makeTB(R, meta), rec = {};
  for (const id in meta) rec[id] = { home: [0, 0, 0], road: [0, 0, 0], div: [0, 0, 0] };
  for (const g of games) { const w = actualWinner(g);
    for (const [me, op, k] of [[g.home.id, g.away.id, "home"], [g.away.id, g.home.id, "road"]]) { if (!rec[me]) continue; const i = w === "T" ? 2 : w === me ? 0 : 1; rec[me][k][i]++; if (meta[op] && meta[op].div === meta[me].div) rec[me].div[i]++; } }
  const fr = a => a[0] + "-" + a[1] + (a[2] ? "-" + a[2] : "");
  const strk = res => { if (!res.length) return "–"; const last = res[res.length - 1].r; let n = 0; for (let i = res.length - 1; i >= 0 && res[i].r === last; i--) n++; return (last === 1 ? "W" : last === 0 ? "L" : "T") + n; };
  return D.standings.map(c => { const sc = seedConference(c.name, R, meta, tb), seed = {}; sc.seeds.forEach((id, i) => seed[id] = i + 1);
    return { name: c.name, divs: c.divs.map(d => ({ name: d.name, rows: (sc.divOrder[d.name] || d.rows.map(r => r.id)).map(id => { const r = R[id], o = d.rows.find(x => x.id === id) || {}, df = r.pf - r.pa;
      return { id, abbr: o.abbr, name: o.name, w: r.w, l: r.l, t: r.t, pct: r.pct.toFixed(3).replace(/^0/, ""), pf: r.pf, pa: r.pa, diff: (df > 0 ? "+" : "") + df, strk: strk(r.res), seed: seed[id], home: fr(rec[id].home), road: fr(rec[id].road), div: fr(rec[id].div) }; }) })) }; });
}
const tmOn = () => D.live && !D.past && lastDoneWeek() > 1;
const tmData = () => S.stWeek && S.stWeek < lastDoneWeek() ? standingsAsOf(S.stWeek) : D.standings;
const tmLabel = () => { const mx = lastDoneWeek(), w = S.stWeek && S.stWeek < mx ? S.stWeek : mx; return `After week <b>${w}</b>${w === mx ? " · now" : ""}`; };
function tmBar() {
  if (!tmOn()) return "";
  const mx = lastDoneWeek(), v = S.stWeek && S.stWeek < mx ? S.stWeek : mx;
  return `<div class="tmach"><span id="tmlbl">${tmLabel()}</span><input type="range" id="tmr" min="1" max="${mx}" step="1" value="${v}" aria-label="Show the standings after this week"><button class="linkbtn" data-act="tmnow"${v === mx ? " hidden" : ""}>Now</button></div>`;
}
function tmBody() { const data = tmData(), past = data !== D.standings;
  return wide() ? panes(...data.map(c => confHTML(c, past))) : confHTML(data.find(c => c.name === S.conf) || data[0], past); }
function tmUpdate() {
  const bar = $("#view .tmach"); if (!bar) return;
  const before = {}; document.querySelectorAll("#view tr[data-tid]").forEach(tr => before[tr.dataset.tid] = tr.getBoundingClientRect().top);
  while (bar.nextSibling) bar.nextSibling.remove();
  bar.insertAdjacentHTML("afterend", tmBody());
  $("#tmlbl").innerHTML = tmLabel(); const nb = bar.querySelector('[data-act="tmnow"]'); if (nb) nb.hidden = !(S.stWeek && S.stWeek < lastDoneWeek());
  if (calm()) return;
  document.querySelectorAll("#view tr[data-tid]").forEach(tr => { const b = before[tr.dataset.tid]; if (b == null) return; const dy = b - tr.getBoundingClientRect().top;
    if (Math.abs(dy) > 1) { tr.classList.add("tmmv"); tr.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.25,.9,.3,1)" }).onfinish = () => tr.classList.remove("tmmv"); } });
}
let tmBusy = false;
document.addEventListener("input", async e => {
  if (e.target.id !== "tmr") return;
  const v = +e.target.value; S.stWeek = v >= lastDoneWeek() ? null : v;
  if (tmBusy) return;
  if (D.weeks.some(w => w.type === 2 && w.num <= v && !w.games)) { tmBusy = true; $("#tmlbl").innerHTML = "Loading the season…"; await ensureSeason().catch(() => {}); tmBusy = false; }
  requestAnimationFrame(tmUpdate);
});
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest('[data-act="tmnow"]'); if (!b) return; S.stWeek = null; const r = $("#tmr"); if (r) r.value = r.max; tmUpdate(); });

/* ---------- odds flash their change ("+6%") when they move while you're watching ---------- */
const SEENODDS = new Map();
function oddsDeltas(root) {
  root.querySelectorAll("[data-dk]").forEach(el => {
    const k = el.dataset.dk, v = +el.dataset.dv, was = SEENODDS.get(k); SEENODDS.set(k, v);
    if (was == null || !isFinite(v) || calm()) return;
    const d = Math.round((v - was) * 100); if (Math.abs(d) < 1) return;
    el.classList.remove("dflash"); void el.offsetWidth; el.classList.add("dflash", d > 0 ? "dup" : "ddn"); el.classList.remove(d > 0 ? "ddn" : "dup");
    const tag = document.createElement("em"); tag.className = "dlt " + (d > 0 ? "up" : "dn"); tag.textContent = (d > 0 ? "+" : "−") + Math.abs(d) + "%"; tag.setAttribute("aria-hidden", "true");
    el.appendChild(tag); setTimeout(() => tag.remove(), 2600);
  });
}

/* ---------- a one-time celebration when one of your teams wins ---------- */
const CHEERKEY = "sideline-cheered";
function cheerCheck() {
  if (!D || !D.live || D.past || PREF.flash === false) return;
  const done = lsJSON(CHEERKEY, []), now = Date.now();
  for (const w of D.weeks) for (const g of w.games || []) {
    if (g.state !== "post" || done.includes(g.id) || spoilOn(g)) continue;
    if (g.date && now - new Date(g.date).getTime() > 30 * 3600e3) continue;   // only games that just ended
    const win = actualWinner(g); if (!win || win === "T" || !isMine(win)) continue;
    lsPut(CHEERKEY, [...done, g.id].slice(-40));
    const me = win === g.home.id ? g.home : g.away, op = win === g.home.id ? g.away : g.home;
    return cheer(win, `${me.score}-${op.score} over the ${tName(op.id)}`);
  }
}
function cheer(id, line) {
  const old = $("#cheer"); if (old) old.remove();
  const c = document.createElement("div"); c.id = "cheer"; c.setAttribute("role", "status"); c.style.setProperty("--tc", tcolor(id)); 
  const bits = calm() ? "" : Array.from({ length: 46 }, (_, i) => `<i style="--x:${(Math.random() * 100).toFixed(1)}vw;--r:${Math.round(Math.random() * 720 - 360)}deg;--t:${(1.6 + Math.random() * 1.4).toFixed(2)}s;--dl:${(Math.random() * .5).toFixed(2)}s;--w:${6 + (i % 4) * 2}px"></i>`).join("");
  c.innerHTML = `${bits}<div class="chin">${logo(id)}<div><b>${esc(tName(id))} win!</b><small>${esc(line)}</small></div></div>`;
  document.body.appendChild(c); c.addEventListener("click", () => c.remove());
  setTimeout(() => c.classList.add("out"), 3600); setTimeout(() => c.remove(), 4200);
}

/* ---------- segment controls: the highlight slides to the option you picked ---------- */
const SEGPOS = new Map();
function segSlide() {
  document.querySelectorAll("#view .seg, #sheet .seg, #subnav.chips, #subnav .chips, #view .chips, #sheet .chips").forEach(seg => {
    const bs = [...seg.children].filter(b => b.tagName === "BUTTON"); if (bs.length < 2) return;
    const key = (seg.closest("#sheet") ? "s:" : seg.closest("#subnav") ? "n:" : "v:") + bs.map(b => b.dataset.id || b.dataset.gtab || b.textContent.trim()).join("|");
    const on = bs.filter(b => b.getAttribute("aria-pressed") === "true"); if (on.length !== 1) return; const i = bs.indexOf(on[0]);
    const b = bs[i], pos = { i, x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight }, was = SEGPOS.get(key); SEGPOS.set(key, pos);
    if (!was || was.i === i || calm() || seg.querySelector(".segpill")) return;
    const chip = !seg.classList.contains("seg"), pill = document.createElement("span"); pill.className = "segpill" + (chip ? " chip chp" : ""); pill.setAttribute("aria-hidden", "true");
    if (chip) pill.innerHTML = b.innerHTML;   // chips have their own fill, so the highlight rides on top carrying the label
    Object.assign(pill.style, { left: pos.x + "px", top: pos.y + "px", width: pos.w + "px", height: pos.h + "px" });
    seg.appendChild(pill); b.classList.add("segto");
    const a = chip ? pill.animate([{ left: was.x + "px", width: was.w + "px" }, { left: pos.x + "px", width: pos.w + "px" }], { duration: 300, easing: "cubic-bezier(.3,1.2,.4,1)" })
      : pill.animate([{ transform: `translateX(${was.x - pos.x}px) scaleX(${was.w / pos.w})` }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(.3,1.25,.4,1)" });
    const done = () => { pill.remove(); b.classList.remove("segto"); }; a.onfinish = done; a.oncancel = done;
  });
}

// run after every redraw of a screen or sheet
(() => { if (!window.MutationObserver) return; let q = false;
  let lastCheer = 0;
  const tick = () => { q = false; segSlide(); oddsDeltas(document); if (Date.now() - lastCheer > 4000) { lastCheer = Date.now(); try { cheerCheck(); } catch (e) {} } };
  const kick = () => { if (!q) { q = true; requestAnimationFrame(tick); } };
  ["view", "sheet", "subnav"].forEach(k => { const el = document.getElementById(k); if (el) new MutationObserver(kick).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-pressed"] }); });
})();
