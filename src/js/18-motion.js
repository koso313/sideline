/* =====================================================================
   MOTION: score moments, screen transitions, loading shimmer, numbers that
   count up, the tab bar's sliding highlight and the pull-to-refresh football.
   Live refreshes of the same screen don't replay entrances, and everything
   stands down when the iPhone's Reduce Motion setting is on.
   ===================================================================== */
const calm = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- score moments: numbers roll, tiles flash, and your team's scores get a banner ---------- */
function afterRefresh() {
  const fx = S.scoreFX; S.scoreFX = null;
  if (!fx || !fx.length || PREF.flash === false || calm()) return;
  let banner = null;
  for (const { id, before } of fx) {
    const [g] = findGame(id); if (!g || spoilOn(g) || !before) continue;
    const gained = [[g.away, +g.away.score - +before[0]], [g.home, +g.home.score - +before[1]]].filter(([, d]) => d > 0);
    ROLLS.push({ id, g, gained }); ROLLS.until = performance.now() + 1200;
    // the banner: your teams' scores, and any score in the game you have open
    const sh = $("#sheet"), watching = !sh.hidden && sh.dataset.game === id;
    if (!banner) for (const [t, d] of gained) if ((isMine(t.id) || watching) && d !== 1) { banner = { t, d, g }; break; }
  }
  applyRolls();
  if (banner) scoreBanner(banner.t, banner.d, banner.g);
}
// the scored numbers roll and their tiles flash; a redraw right after a score shows the motion again instead of cutting it off
let ROLLS = []; ROLLS.until = 0;
function applyRolls() {
  if (performance.now() > ROLLS.until) { ROLLS = []; ROLLS.until = 0; return; }
  for (const { id, g, gained } of ROLLS) {
    document.querySelectorAll(`[data-game="${id}"]`).forEach(el => {
      if (el.dataset.fx === "1") return; el.dataset.fx = "1";
      el.classList.add("flash"); el.style.setProperty("--fc", tcolor((gained[0] || [g.home])[0].id));
      const mineT = gained.find(([t]) => isMine(t.id)); if (mineT) { el.classList.add("mypulse"); el.style.setProperty("--fc", tcolor(mineT[0].id)); }
      for (const [t] of gained) el.querySelectorAll(".num").forEach(n => { if (n.textContent.trim() === String(t.score)) n.classList.add("roll"); });
    });
    const sh = $("#sheet");
    if (!sh.hidden && sh.dataset.game === id) { const sc = sh.querySelector(".hero .score"); if (sc && sc.dataset.fx !== "1") { sc.dataset.fx = "1"; const sp = sc.querySelectorAll("span"); gained.forEach(([t]) => { const i = t.id === g.away.id ? 0 : 1; if (sp[i]) sp[i].classList.add("roll"); }); } }
  }
}
if (window.MutationObserver) ["view", "sheet"].forEach(k => { const el = document.getElementById(k); if (el) new MutationObserver(() => { if (ROLLS.length) applyRolls(); }).observe(el, { childList: true }); });
function scoreBanner(t, d, g) {
  const word = d >= 6 ? "Touchdown" : d === 3 ? "Field goal" : d === 2 ? "Two points" : "Score";
  const old = $("#scorebanner"); if (old) old.remove();
  const tst = $("#toast"); if (tst) tst.classList.remove("on");   // the banner says it; no second pop-up underneath
  const b = document.createElement("div"); b.id = "scorebanner"; b.setAttribute("role", "status"); b.style.setProperty("--tc", tcolor(t.id));
  const td = d >= 6, play = g && g.lastPlay ? String(g.lastPlay).replace(/\s*\(.*?(kick|pass|run).*?\)\s*$/i, "").slice(0, 90) : "";
  // the mini replay: the ball runs into the end zone (a touchdown) or sails through the uprights (a field goal)
  const mini = `<div class="sbmini ${td ? "td" : d === 3 ? "fg" : "pt"}" aria-hidden="true"><span class="ez"></span><i class="ball"></i>${d === 3 ? '<span class="up"></span>' : ""}</div>`;
  b.innerHTML = `<div class="sbin">${logo(t.id)}<div><small>${esc(tName(t.id))}</small><b>${esc(word)}</b>${mini}${play ? `<em>${esc(play)}</em>` : ""}</div></div>${Array.from({ length: 14 }, (_, i) => `<i style="--a:${i * 360 / 14}deg;--d:${60 + (i % 3) * 30}px"></i>`).join("")}`;
  document.body.appendChild(b); setTimeout(() => b.classList.add("out"), play ? 3600 : 2600); setTimeout(() => b.remove(), play ? 4200 : 3200);
}

/* ---------- screen transitions ---------- */
function tabEntrance(v) {
  if (calm() || !S.booted) { S.booted = true; return; }
  v.classList.remove("tab-in"); void v.offsetWidth; v.classList.add("tab-in");
}
// a sheet opening slides in; moving from one sheet to the next slides its content forward or back
(() => { let lastKey = null, wasHidden = true;
  const sh = document.getElementById("sheet"); if (!sh || !window.MutationObserver) return;
  new MutationObserver(() => {
    const hidden = sh.hidden, key = sh.dataset.key || null;
    if (!hidden && !calm()) {
      const cls = glideFresh() ? "sh-glide" : wasHidden ? (wide() ? "sh-fade" : "sh-in") : key !== lastKey ? (S.navDir === "back" ? "sh-back" : "sh-fwd") : null;
      if (cls) { sh.classList.remove("sh-in", "sh-fade", "sh-back", "sh-fwd", "sh-glide"); void sh.offsetWidth; sh.classList.add(cls); }
    }
    wasHidden = hidden; lastKey = hidden ? null : key;
  }).observe(sh, { attributes: true, attributeFilter: ["hidden", "data-key"] });
})();
// tapping Close on the last open sheet: it slides away, then the app goes back
function sheetExit(then) {
  const sh = $("#sheet");
  if (calm() || wide() || sh.hidden || S.stack.length > 1 || sh.classList.contains("sh-out")) return false;
  sh.classList.add("sh-out"); setTimeout(() => { sh.classList.remove("sh-out"); then(); }, 210);
  return true;
}

/* ---------- numbers count up and bars fill when a screen first appears ---------- */
const COUNT = ".ovrb, .hodds b, .hubodds b, .kpi > b, .lrow .v, .ytrow .v";
function countUp(root) {
  if (calm()) return;
  const vh = innerHeight;
  [...root.querySelectorAll(COUNT)].slice(0, 60).forEach(el => {
    const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh) return;
    const node = [...el.childNodes].find(n => n.nodeType === 3 && /\d/.test(n.nodeValue)); if (!node) return;
    const txt = node.nodeValue, m = txt.match(/^(\s*[−-]?)([\d,]+(?:\.\d+)?)(.*)$/s); if (!m) return;
    const target = parseFloat(m[2].replace(/,/g, "")), dec = (m[2].split(".")[1] || "").length, comma = m[2].includes(","); if (!isFinite(target) || target === 0) return;
    const t0 = performance.now(), dur = 700;
    const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = target * e;
      node.nodeValue = k >= 1 ? txt : m[1] + (comma ? Math.round(v).toLocaleString() : v.toFixed(dec)) + m[3];
      if (k < 1 && node.isConnected) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  root.querySelectorAll('i[style*="width:"]').forEach(i => { const w = i.style.width; if (!/%$/.test(w)) return; i.style.transition = "none"; i.style.width = "0%"; requestAnimationFrame(() => requestAnimationFrame(() => { i.style.transition = "width .8s cubic-bezier(.22,.8,.24,1)"; i.style.width = w; })); });
}
// only when a screen (or a sheet, or one of its tabs) first appears: never on refreshes of what's already showing
const screenKey = el => el.id === "sheet" ? (el.hidden ? "" : `${el.dataset.key}|${S.gtab || ""}|${S.teamTab || ""}|${S.plTab || ""}`) : `${el.dataset.tab}|${S.stSeg || ""}|${S.poSeg || ""}|${S.stView || ""}|${S.allScores ? 1 : 0}`;
(() => { if (!window.MutationObserver) return;
  const seen = new WeakMap();
  // a screen that first showed a loading placeholder counts up when its real content arrives
  const watch = el => el && new MutationObserver(() => {
    // "still loading" means the screen itself is a placeholder, not one card inside it waiting on news or clips
    const k = screenKey(el), was = seen.get(el) || {}, loading = !!el.querySelector(":scope > .skel, :scope > .loading, :scope > .wrap > .skel:only-child, :scope > .wrap > .loading:only-child") && el.querySelectorAll(".card").length < 2;
    if (was.k === k && !was.loading) return;
    seen.set(el, { k, loading }); if (!loading) countUp(el);
  }).observe(el, { childList: true });
  watch(document.getElementById("view")); watch(document.getElementById("sheet"));
})();

/* ---------- the tab bar: a sliding highlight and a little bounce ---------- */
(() => { const bar = document.querySelector(".tabs .in"); if (!bar) return;
  const ind = document.createElement("span"); ind.className = "tabind"; ind.setAttribute("aria-hidden", "true"); bar.appendChild(ind);
  const place = () => { const a = bar.querySelector('a[aria-current="page"]'); if (!a) { ind.style.opacity = 0; return; }
    const r = a.getBoundingClientRect(), p = bar.getBoundingClientRect(), w = Math.min(56, r.width * .6);
    ind.style.opacity = 1; ind.style.width = w + "px"; ind.style.transform = `translateX(${r.left - p.left + (r.width - w) / 2}px)`; };
  new MutationObserver(place).observe(bar, { attributes: true, subtree: true, attributeFilter: ["aria-current"] });
  addEventListener("resize", place); setTimeout(place, 300);
  bar.addEventListener("click", e => { const a = e.target.closest("a"); if (!a || calm()) return; a.classList.remove("tap"); void a.offsetWidth; a.classList.add("tap"); });
})();
