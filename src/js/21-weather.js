/* =====================================================================
   KICKOFF WEATHER for outdoor games (Open-Meteo: free, no key)
   The venue's city is looked up once and remembered; the forecast is read for the kickoff hour.
   Domes are skipped. Only games in the next 10 days (forecasts further out aren't worth showing).
   ===================================================================== */
const US_STATES = { AL: "Alabama", AZ: "Arizona", CA: "California", CO: "Colorado", FL: "Florida", GA: "Georgia", IL: "Illinois", IN: "Indiana", LA: "Louisiana", MA: "Massachusetts", MD: "Maryland", MI: "Michigan", MN: "Minnesota", MO: "Missouri", NC: "North Carolina", NJ: "New Jersey", NV: "Nevada", NY: "New York", OH: "Ohio", PA: "Pennsylvania", TN: "Tennessee", TX: "Texas", WA: "Washington", WI: "Wisconsin", DC: "District of Columbia" };
const wxWanted = g => g && g.state === "pre" && !g.indoor && g.city && D.live && !D.past && new Date(g.date) - Date.now() < 10 * 864e5 && new Date(g.date) > Date.now() - 3600e3;
async function wxPlace(g) {
  const key = (g.city + "|" + (g.vstate || "")).toLowerCase(), memo = lsJSON("sideline-geo", {});
  if (memo[key]) return memo[key];
  const d = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(g.city)}&count=10&language=en&format=json`);
  const list = d.results || [], want = US_STATES[g.vstate];
  const hit = (want && list.find(r => r.country_code === "US" && r.admin1 === want)) || (g.vstate ? list.find(r => r.country_code === "US") : null) || list[0];
  if (!hit) return null;
  memo[key] = [+hit.latitude.toFixed(3), +hit.longitude.toFixed(3)]; lsPut("sideline-geo", memo);
  return memo[key];
}
const loadWx = g => cached("wx-" + g.id, 90 * 60e3, () => wxFetch(g).catch(() => null));   // a failure is remembered too, so it isn't retried on every redraw
async function wxFetch(g) {
  const at = await wxPlace(g); if (!at) return null;
  const d = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${at[0]}&longitude=${at[1]}&hourly=temperature_2m,precipitation_probability,wind_speed_10m,wind_gusts_10m,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=GMT&forecast_days=16`);
  const H = d.hourly || {}, times = H.time || [], k = new Date(g.date).getTime();
  let i = -1, best = Infinity; times.forEach((t, j) => { const dt = Math.abs(Date.parse(t + "Z") - k); if (dt < best) { best = dt; i = j; } });
  if (i < 0 || best > 2 * 3600e3) return null;
  const v = key => (H[key] || [])[i], t = Math.round(v("temperature_2m")), wind = Math.round(v("wind_speed_10m")), gust = Math.round(v("wind_gusts_10m") || 0), pop = Math.round(v("precipitation_probability") || 0), code = v("weather_code") || 0;
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86 || (pop >= 40 && t <= 33);
  const flags = [];
  if (wind >= 15 || gust >= 28) flags.push(["wind", "Windy"]);
  if (pop >= 50) flags.push([snow ? "snow" : "rain", snow ? "Snow likely" : "Rain likely"]);
  if (t <= 25) flags.push(["cold", "Frigid"]); else if (t >= 88) flags.push(["hot", "Hot"]);
  return { t, wind, gust, pop, code, snow, flags };
}
const WX_ICON = { wind: "💨", rain: "🌧️", snow: "❄️", cold: "🥶", hot: "🔥" };
const wxSky = w => w.snow && w.pop >= 30 ? "❄️" : w.code >= 95 ? "⛈️" : w.code >= 51 || w.pop >= 50 ? "🌧️" : w.code >= 45 ? "🌫️" : w.code >= 2 ? "⛅" : "☀️";
/* the line on the game screen's preview */
function wxCard(g) {
  if (!wxWanted(g)) return "";
  const w = peek("wx-" + g.id);
  if (w === undefined) { loadWx(g).then(x => { const sh = $("#sheet"); if (x && !sh.hidden && sh.dataset.game === g.id && (S.gtab || "overview") === "overview") renderGameBody(g, D.summaries[g.id]); }).catch(() => {}); return ""; }
  if (!w) return "";
  return `<div class="card wxc${w.flags.length ? " flag" : ""}"><span class="wxsky" aria-hidden="true">${wxSky(w)}</span><div><small>Kickoff forecast${g.city ? " · " + esc(g.city) : ""}</small><b>${w.t}°F · Wind ${w.wind} mph${w.gust >= w.wind + 8 ? ` (gusts ${w.gust})` : ""} · ${w.snow ? "Snow" : "Rain"} ${w.pop}%</b>${w.flags.length ? `<span class="wxflags">${w.flags.map(([k, l]) => `<em class="wxf ${k}">${WX_ICON[k]} ${esc(l)}</em>`).join("")}</span>` : ""}</div></div>`;
}
/* a small flag on upcoming score cards when the weather could matter (reads what's already loaded) */
function wxFlag(g) {
  const w = wxWanted(g) && peek("wx-" + g.id);
  return w && w.flags.length ? `<span class="wxmini" title="${esc(w.flags.map(f => f[1]).join(", "))} · ${w.t}°F, wind ${w.wind} mph">${w.flags.map(([k]) => WX_ICON[k]).join("")}</span>` : "";
}
/* fetch forecasts for the next few days' outdoor games, then redraw once */
let wxBusy = false;
function wxPrefetch(games) {
  if (wxBusy || !navigator.onLine) return;
  const todo = (games || []).filter(g => wxWanted(g) && new Date(g.date) - Date.now() < 5 * 864e5 && peek("wx-" + g.id) === undefined).slice(0, 16);
  if (!todo.length) return;
  wxBusy = true;
  Promise.allSettled(todo.map(loadWx)).then(r => { wxBusy = false; if (r.some(x => x.value)) softRerender(); });
}
/* one short line for Home's next-game card */
function wxShort(g) {
  const w = wxWanted(g) && peek("wx-" + g.id);
  if (!w) return "";
  return ` · <span class="wxs">${wxSky(w)} ${w.t}°F, wind ${w.wind} mph${w.pop >= 30 ? `, ${w.snow ? "snow" : "rain"} ${w.pop}%` : ""}</span>${w.flags.length ? `<em class="wxf ${w.flags[0][0]}">${WX_ICON[w.flags[0][0]]} ${esc(w.flags[0][1])}</em>` : ""}`;
}
