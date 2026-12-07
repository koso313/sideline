// Column alignment check, run inside the page by tests/smoke.mjs on every screen.
// Finds every vertical list of repeated rows (same tag and class, same left edge and width, stacked) and, for
// each piece that appears in every row at the same place in the row's structure, checks that it lines up by
// its left edge, its right edge or its center. Anything that lines up by none of the three is reported.
// Rows are only compared where they're built the same way, so a header row or an optional badge is skipped.
export const alignCheck = () => {
  // tags and notes that follow a name or sit in a sentence on purpose (not columns)
  // and the game-card meta line, which reads like a sentence ("Thu 8:15 PM · Prime Video")
  const ALLOW = ".injb, small.rec, .dsub b.snp, .pkmeta span, h3 .hcount, .mbt b, .mystar, .lvchip, .gmeta > span:not(.slp)";
  // checkVisibility also rules out content inside a closed <details> (laid out but not shown in newer Chromium)
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden" && (!el.checkVisibility || el.checkVisibility()); };
  const kidsOf = el => [...el.children].filter(c => vis(c));
  const sig = el => kidsOf(el).map(c => c.tagName).join(",");
  // path: each step is the parent's child-tag signature plus the child's position, so differently built rows share no paths
  const desc = row => { const m = {}; const walk = (el, pre) => { const ks = kidsOf(el), s = sig(el); ks.forEach((c, i) => { const p = `${pre}/${s}#${i}`; m[p] = c; if (c.tagName !== "svg") walk(c, p); }); }; walk(row, ""); return m; };
  const label = el => el.tagName.toLowerCase() + [...el.classList].map(c => "." + c).join("");
  const out = [];
  for (const root of document.querySelectorAll("#view, #sheet:not([hidden]), #side:not([hidden])")) for (const par of root.querySelectorAll("*")) {
    if (par.closest("svg, .chips, .lstrip, .seg, canvas")) continue;
    const groups = {};
    for (const k of kidsOf(par)) { const g = k.tagName + "." + [...k.classList].sort().join("."); (groups[g] = groups[g] || []).push(k); }
    for (const rows of Object.values(groups)) {
      if (rows.length < 3) continue;
      const th = r => [...r.querySelectorAll("thead th")].map(x => x.textContent.trim()).join("|");
      if (rows.some(r => th(r) !== th(rows[0]))) continue;                           // tables only match tables with the same columns
      const tables = !!th(rows[0]);                                                  // cards of matching tables (standings divisions) must line up too
      if (!tables && rows.some(r => r.classList.contains("card"))) continue;
      const rr = rows.map(r => r.getBoundingClientRect());
      if (rr[0].width < 200 || rr.some(r => (!tables && r.height > 160) || Math.abs(r.left - rr[0].left) > 2 || Math.abs(r.width - rr[0].width) > 2)) continue;
      if (new Set(rr.map(r => Math.round(r.top))).size < rows.length) continue;      // side by side, not a list
      const ds = rows.map(desc);
      for (const pk of Object.keys(ds[0]).filter(k => ds.every(d => d[k]))) {
        const el0 = ds[0][pk]; if (el0.closest(ALLOW)) continue;
        const rs = ds.map(d => d[pk].getBoundingClientRect());
        if (rs.some(r => r.width > rr[0].width * .8)) continue;                       // spans the row
        const sp = f => { const v = rs.map(f); return Math.max(...v) - Math.min(...v); };
        const L = sp(r => r.left), R = sp(r => r.right), C = sp(r => (r.left + r.right) / 2);
        if (Math.min(L, R, C) > 3) { const box = rows[0].closest(".card, details, .sheet"); out.push(`${label(rows[0])} › ${label(el0)} off by ${Math.round(Math.min(L, R, C))}px ("${(rows[0].innerText || rows[0].textContent || "").replace(/\s+/g, " ").trim().slice(0, 40)}"${box ? ` in ${label(box)}` : ""})`); }
      }
    }
  }
  return [...new Set(out)];
};
