#!/usr/bin/env python3
"""Weekly supplement for Sideline's team ratings, built from nflverse data (CC BY 4.0).

Writes data/nflverse.json: per-team EPA, success rate and pressure rates from
play-by-play, plus each team's snap-count starters (for the injury rule), plus
per-team play-quality measures from Pro Football Reference's advanced stats and
the NFL's Next Gen Stats (both via nflverse) for the unit ratings ("adv").
The app treats this file as optional. If anything here fails or looks wrong,
the script leaves the last good file in place and the ratings carry on with
ESPN data only.
"""
import datetime, functools, io, json, os, sys, urllib.request
import pandas as pd

BASE = "https://github.com/nflverse/nflverse-data/releases/download"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "nflverse.json")
ESPN = {"ARI": "22", "ATL": "1", "BAL": "33", "BUF": "2", "CAR": "29", "CHI": "3", "CIN": "4", "CLE": "5", "DAL": "6", "DEN": "7",
        "DET": "8", "GB": "9", "HOU": "34", "IND": "11", "JAX": "30", "KC": "12", "LA": "14", "LAR": "14", "LAC": "24", "LV": "13",
        "MIA": "15", "MIN": "16", "NE": "17", "NO": "18", "NYG": "19", "NYJ": "20", "PHI": "21", "PIT": "23", "SEA": "26", "SF": "25",
        "TB": "27", "TEN": "10", "WAS": "28", "WSH": "28",
        # Pro Football Reference spellings, in case a file uses them
        "GNB": "9", "KAN": "12", "LVR": "13", "NWE": "17", "NOR": "18", "SFO": "25", "TAM": "27", "OAK": "13", "SD": "24", "STL": "14"}
OFF_POS = {"QB", "RB", "FB", "WR", "TE", "T", "G", "C", "OL", "OT", "OG"}
DEF_POS = {"DE", "DT", "NT", "DL", "LB", "ILB", "OLB", "MLB", "CB", "S", "FS", "SS", "DB"}


@functools.lru_cache(maxsize=None)   # the team and player passes read the same files
def fetch(path):
    with urllib.request.urlopen(f"{BASE}/{path}", timeout=180) as r:
        return r.read()


def keep_last_good(why):
    print(f"::warning::nflverse supplement not updated ({why}); keeping the last good file")
    sys.exit(0)


def adv_stats(season, pbp, players):
    """Per-team play-quality measures. Every source and every column is optional: whatever can't be
    read is simply left out, and the app uses the rest (or nothing) for that unit."""
    adv = {}
    pos_of = {}
    try:
        pos_of = {r.pfr_id: str(r.position).upper() for r in players.dropna(subset=["pfr_id"]).itertuples() if isinstance(r.position, str)}
    except Exception:
        pass
    gsis_pos = {}
    try:
        gsis_pos = {r.gsis_id: str(r.position).upper() for r in players.dropna(subset=["gsis_id"]).itertuples() if isinstance(r.position, str)}
    except Exception:
        pass

    def put(tid, unit, key, val):
        if tid and val is not None and pd.notna(val):
            adv.setdefault(tid, {}).setdefault(unit, {})[key] = round(float(val), 4)

    def grp(p):
        p = str(p or "").upper()
        return "WR" if p == "WR" else "TE" if p == "TE" else "RB" if p in ("RB", "FB", "HB") else "QB" if p == "QB" else \
            "DL" if p in ("DE", "DT", "NT", "DL", "EDGE") else "LB" if p.endswith("LB") or p == "LB" else "DB" if p in ("CB", "S", "FS", "SS", "DB", "SAF") else ""

    def wavg(df, col, w):
        d = df[[col, w]].dropna()
        d = d[d[w] > 0]
        return float((d[col] * d[w]).sum() / d[w].sum()) if len(d) else None

    def pfr(kind):
        try:
            df = pd.read_csv(io.BytesIO(fetch(f"pfr_advstats/advstats_week_{kind}_{season}.csv")))
            if "game_type" in df.columns:
                df = df[df.game_type == "REG"]
            return df
        except Exception as e:
            print(f"::notice::PFR advanced {kind} stats unavailable ({e})")
            return None

    # dropbacks per team, for rates
    drop = pbp[pbp.qb_dropback == 1].groupby("posteam").size()
    drop_against = pbp[pbp.qb_dropback == 1].groupby("defteam").size()

    ps = pfr("pass")
    if ps is not None:
        for abbr, d in ps.groupby("team"):
            tid = ESPN.get(abbr)
            if "times_pressured" in d.columns and abbr in drop:
                put(tid, "OL", "pressAllowed", d.times_pressured.sum() / drop[abbr])       # lower is better
            if "passing_bad_throws" in d.columns and "times_pressured" in d.columns:
                att = d["passing_bad_throw_pct"].notna().sum()
                put(tid, "QB", "badThrow", wavg(d.assign(_w=1), "passing_bad_throw_pct", "_w") if "passing_bad_throw_pct" in d.columns else None)   # lower is better
    rs = pfr("rush")
    if rs is not None:
        for abbr, d in rs.groupby("team"):
            tid = ESPN.get(abbr)
            if "carries" not in d.columns:
                continue
            car = d.carries.sum()
            if car <= 0:
                continue
            if "rushing_yards_before_contact" in d.columns:
                put(tid, "OL", "ybc", d.rushing_yards_before_contact.sum() / car)          # the line's run blocking
            backs = d[d.pfr_player_id.map(lambda x: grp(pos_of.get(x)) == "RB")] if "pfr_player_id" in d.columns else d
            bc = backs.carries.sum()
            if bc > 0:
                if "rushing_yards_after_contact" in d.columns:
                    put(tid, "RB", "yac", backs.rushing_yards_after_contact.sum() / bc)
                if "rushing_broken_tackles" in d.columns:
                    put(tid, "RB", "btk", backs.rushing_broken_tackles.sum() / bc)
    rc = pfr("rec")
    if rc is not None and "pfr_player_id" in rc.columns:
        rc = rc.assign(_g=rc.pfr_player_id.map(lambda x: grp(pos_of.get(x))))
        for (abbr, g), d in rc[rc._g.isin(["WR", "TE"])].groupby(["team", "_g"]):
            tid = ESPN.get(abbr)
            if "receiving_drop" in d.columns:
                tg = d["receiving_drop"].sum()
                rec = d["receptions"].sum() if "receptions" in d.columns else None
                if rec:
                    put(tid, g, "drop", tg / (rec + tg))                                    # lower is better
            if "receiving_broken_tackles" in d.columns and "receptions" in d.columns and d.receptions.sum() > 0:
                put(tid, g, "btk", d.receiving_broken_tackles.sum() / d.receptions.sum())
            if "receiving_rat" in d.columns and "targets" in d.columns:
                put(tid, g, "rat", wavg(d, "receiving_rat", "targets"))
    df = pfr("def")
    if df is not None and "pfr_player_id" in df.columns:
        df = df.assign(_g=df.pfr_player_id.map(lambda x: grp(pos_of.get(x))))
        for abbr, d in df.groupby("team"):
            tid = ESPN.get(abbr)
            if "def_pressures" in d.columns and abbr in drop_against:
                put(tid, "DL", "press", d[d._g.isin(["DL", "LB"])].def_pressures.sum() / drop_against[abbr])
            for g in ("LB", "DB"):
                dd = d[d._g == g]
                if "def_passer_rating_allowed" in dd.columns and "def_targets" in dd.columns:
                    put(tid, g, "ratAllowed", wavg(dd, "def_passer_rating_allowed", "def_targets"))   # lower is better
                if "def_missed_tackles" in dd.columns and "def_tackles_combined" in dd.columns:
                    t = dd.def_tackles_combined.sum() + dd.def_missed_tackles.sum()
                    if t > 0:
                        put(tid, g, "missTk", dd.def_missed_tackles.sum() / t)               # lower is better
            if "def_ints" in d.columns and "def_targets" in d.columns:
                db = d[d._g == "DB"]
                if db.def_targets.sum() > 0:
                    put(tid, "DB", "intRate", db.def_ints.sum() / db.def_targets.sum())

    # efficiency by position group from play-by-play: expected points per running back carry, and per target
    # to receivers and to tight ends (quarterback runs and throws to other positions don't count)
    try:
        pl = pbp[pbp.get("two_point_attempt", 0) != 1] if "two_point_attempt" in pbp.columns else pbp
        runs = pl[(pl.rush == 1) & pl.rusher_player_id.notna()]
        runs = runs.assign(_g=runs.rusher_player_id.map(lambda x: grp(gsis_pos.get(x))))
        for abbr, d in runs[runs._g == "RB"].groupby("posteam"):
            if len(d) >= 30:
                put(ESPN.get(abbr), "RB", "epa", d.epa.mean())
        tg = pl[(pl["pass"] == 1) & pl.receiver_player_id.notna() & (pl.sack != 1)]
        tg = tg.assign(_g=tg.receiver_player_id.map(lambda x: grp(gsis_pos.get(x))))
        for (abbr, g), d in tg[tg._g.isin(["WR", "TE"])].groupby(["posteam", "_g"]):
            if len(d) >= 20:
                put(ESPN.get(abbr), g, "epa", d.epa.mean())
    except Exception as e:
        print(f"::notice::position efficiency skipped ({e})")

    # Next Gen Stats: the season rows (week 0) for the regular season
    def ngs(kind):
        try:
            d = pd.read_csv(io.BytesIO(fetch(f"nextgen_stats/ngs_{season}_{kind}.csv.gz")), compression="gzip")
            d = d[d.season_type == "REG"] if "season_type" in d.columns else d
            season_rows = d[d.week == 0] if "week" in d.columns else d
            return season_rows if len(season_rows) else d
        except Exception as e:
            print(f"::notice::Next Gen Stats {kind} unavailable ({e})")
            return None
    pa = ngs("passing")
    if pa is not None and "team_abbr" in pa.columns:
        for abbr, d in pa.groupby("team_abbr"):
            if "completion_percentage_above_expectation" in d.columns and "attempts" in d.columns:
                put(ESPN.get(abbr), "QB", "cpoe", wavg(d, "completion_percentage_above_expectation", "attempts"))
    ru = ngs("rushing")
    if ru is not None and "team_abbr" in ru.columns:
        for abbr, d in ru.groupby("team_abbr"):
            if "rush_yards_over_expected_per_att" in d.columns and "rush_attempts" in d.columns:
                put(ESPN.get(abbr), "RB", "ryoe", wavg(d, "rush_yards_over_expected_per_att", "rush_attempts"))
    re_ = ngs("receiving")
    if re_ is not None and "team_abbr" in re_.columns:
        re_ = re_.assign(_g=[grp(p) or grp(gsis_pos.get(gid)) for p, gid in zip(re_.get("player_position", [""] * len(re_)), re_.get("player_gsis_id", [""] * len(re_)))])
        for (abbr, g), d in re_[re_._g.isin(["WR", "TE"])].groupby(["team_abbr", "_g"]):
            tid = ESPN.get(abbr)
            if "avg_separation" in d.columns and "targets" in d.columns:
                put(tid, g, "sep", wavg(d, "avg_separation", "targets"))
            if "avg_yac_above_expectation" in d.columns and "receptions" in d.columns:
                put(tid, g, "yacoe", wavg(d, "avg_yac_above_expectation", "receptions"))
    return adv


def player_adv(season, pbp, players, usage):
    """Per-player play quality, added to usage[espn_id]["adv"] with the sample size behind each number
    so the app can shrink small samples. Every source is optional."""
    gsis = dict(players[["gsis_id", "espn_id"]].dropna().drop_duplicates("gsis_id").values)
    pfr_e = dict(players[["pfr_id", "espn_id"]].dropna().drop_duplicates("pfr_id").values)

    def put(eid, key, val, nd=3):
        if eid in usage and val is not None and pd.notna(val):
            usage[eid].setdefault("adv", {})[key] = round(float(val), nd)

    def read_pfr(kind):
        try:
            d = pd.read_csv(io.BytesIO(fetch(f"pfr_advstats/advstats_week_{kind}_{season}.csv")))
            return d[d.game_type == "REG"] if "game_type" in d.columns else d
        except Exception as e:
            print(f"::notice::PFR advanced {kind} (players) unavailable ({e})")
            return None

    def sums(d, cols):
        cols = [c for c in cols if c in d.columns]
        return d.groupby("pfr_player_id")[cols].sum() if cols and "pfr_player_id" in d.columns else None

    pl = pbp[pbp.two_point_attempt != 1]
    # expected points: per dropback for passers, per carry for runners, per target for pass catchers
    drops = pl[(pl["pass"] == 1) & pl.passer_player_id.notna()]
    att = drops[drops.sack != 1].groupby("passer_player_id").size()
    for gid, d in drops.groupby("passer_player_id"):
        if len(d) >= 20:
            put(gsis.get(gid), "epa", d.epa.mean()); put(gsis.get(gid), "drp", len(d), 0)
    for col, key, lo in (("rusher_player_id", "repa", 15), ("receiver_player_id", "tepa", 10)):
        frame = pl[(pl.rush == 1) & pl[col].notna()] if key == "repa" else pl[(pl["pass"] == 1) & pl[col].notna() & (pl.sack != 1)]
        for gid, d in frame.groupby(col):
            if len(d) >= lo:
                put(gsis.get(gid), key, d.epa.mean())

    ps = read_pfr("pass")
    t = sums(ps, ["passing_bad_throws"]) if ps is not None else None
    if t is not None:
        gsis_of = {v: k for k, v in gsis.items()}
        for pid, r in t.iterrows():
            eid = pfr_e.get(pid); a = att.get(gsis_of.get(eid), 0)
            if a >= 20:
                put(eid, "bad", r.passing_bad_throws / a)
    rs = read_pfr("rush")
    t = sums(rs, ["carries", "rushing_yards_after_contact", "rushing_broken_tackles"]) if rs is not None else None
    if t is not None and "carries" in t.columns:
        for pid, r in t[t.carries >= 15].iterrows():
            eid = pfr_e.get(pid)
            if "rushing_yards_after_contact" in t.columns:
                put(eid, "yac", r.rushing_yards_after_contact / r.carries)
            if "rushing_broken_tackles" in t.columns:
                put(eid, "rbtk", r.rushing_broken_tackles / r.carries)
    rc = read_pfr("rec")
    t = sums(rc, ["receiving_drop", "receiving_broken_tackles"]) if rc is not None else None
    if t is not None:
        for pid, r in t.iterrows():
            eid = pfr_e.get(pid); tg = (usage.get(eid) or {}).get("tgt", 0)
            if tg >= 10:
                if "receiving_drop" in t.columns:
                    put(eid, "drop", r.receiving_drop / tg)
                if "receiving_broken_tackles" in t.columns:
                    put(eid, "cbtk", r.receiving_broken_tackles / tg)
        if "receiving_rat" in rc.columns:
            for pid, d in rc.groupby("pfr_player_id"):
                put(pfr_e.get(pid), "rat", d.receiving_rat.dropna().mean(), 1)
    df = read_pfr("def")
    t = sums(df, ["def_pressures", "def_sacks", "def_targets", "def_ints", "def_tackles_combined", "def_missed_tackles"]) if df is not None else None
    if t is not None:
        if "def_passer_rating_allowed" in df.columns and "def_targets" in df.columns:
            dd = df[["pfr_player_id", "def_passer_rating_allowed", "def_targets"]].dropna()
            dd = dd[dd.def_targets > 0]
            rat = (dd.def_passer_rating_allowed * dd.def_targets).groupby(dd.pfr_player_id).sum() / dd.def_targets.groupby(dd.pfr_player_id).sum()
        else:
            rat = {}
        for pid, r in t.iterrows():
            eid = pfr_e.get(pid)
            if "def_pressures" in t.columns:
                put(eid, "prs", r.def_pressures, 0)
            if "def_targets" in t.columns:
                put(eid, "tgtA", r.def_targets, 0)
                if r.def_targets >= 10 and pid in rat:
                    put(eid, "ratA", rat[pid], 1)
            if "def_missed_tackles" in t.columns and "def_tackles_combined" in t.columns and r.def_tackles_combined + r.def_missed_tackles >= 10:
                put(eid, "miss", r.def_missed_tackles / (r.def_tackles_combined + r.def_missed_tackles))

    def ngs(kind):
        try:
            d = pd.read_csv(io.BytesIO(fetch(f"nextgen_stats/ngs_{season}_{kind}.csv.gz")), compression="gzip")
            d = d[d.season_type == "REG"] if "season_type" in d.columns else d
            return d[d.week == 0] if "week" in d.columns and (d.week == 0).any() else None
        except Exception as e:
            print(f"::notice::Next Gen Stats {kind} (players) unavailable ({e})")
            return None
    for kind, cols in (("passing", [("completion_percentage_above_expectation", "cpoe")]),
                       ("rushing", [("rush_yards_over_expected_per_att", "ryoe")]),
                       ("receiving", [("avg_separation", "sep"), ("avg_yac_above_expectation", "yacoe")])):
        d = ngs(kind)
        if d is None or "player_gsis_id" not in d.columns:
            continue
        for r in d.itertuples():
            for c, k in cols:
                if hasattr(r, c):
                    put(gsis.get(r.player_gsis_id), k, getattr(r, c))
    return sum(1 for u in usage.values() if "adv" in u)


def main():
    today = datetime.date.today()
    season = int(os.environ.get("SEASON") or (today.year if today.month >= 3 else today.year - 1))
    try:
        pbp = pd.read_parquet(io.BytesIO(fetch(f"pbp/play_by_play_{season}.parquet")),
                              columns=["week", "season_type", "posteam", "defteam", "epa", "success", "qb_dropback", "rush", "pass", "sack", "qb_hit", "qb_kneel", "qb_spike",
                                       "receiver_player_id", "rusher_player_id", "passer_player_id", "two_point_attempt"])
        snaps = pd.read_csv(io.BytesIO(fetch(f"snap_counts/snap_counts_{season}.csv")))
        players = pd.read_csv(io.BytesIO(fetch("players/players.csv")), dtype=str)
        players = players[[c for c in ("pfr_id", "gsis_id", "espn_id", "position") if c in players.columns]]
        if "position" not in players.columns:
            players = players.assign(position=None)
    except Exception as e:  # network or format trouble
        keep_last_good(f"download failed: {e}")

    pbp = pbp[(pbp.season_type == "REG") & pbp.epa.notna() & ((pbp["pass"] == 1) | (pbp.rush == 1)) & (pbp.qb_kneel != 1) & (pbp.qb_spike != 1)]
    if pbp.empty:
        keep_last_good("no regular-season plays yet")
    week = int(pbp.week.max())
    pbp = pbp.assign(press=((pbp.sack == 1) | (pbp.qb_hit == 1)).astype(float))

    def side(df):
        drop, run = df[df.qb_dropback == 1], df[(df.rush == 1) & (df.qb_dropback != 1)]
        return {"epa": round(float(df.epa.mean()), 4), "sr": round(float(df.success.mean()), 4), "pass": round(float(drop.epa.mean()), 4),
                "rush": round(float(run.epa.mean()), 4), "press": round(float(drop.press.mean()), 4), "plays": int(len(df))}

    teams = {}
    for abbr, df in pbp.groupby("posteam"):
        if abbr in ESPN:
            teams.setdefault(ESPN[abbr], {})["off"] = side(df)
    for abbr, df in pbp.groupby("defteam"):
        if abbr in ESPN:
            teams.setdefault(ESPN[abbr], {})["def"] = side(df)

    # snap-count starters: average share of snaps in the games each player appeared in
    espn_of = dict(players[["pfr_id", "espn_id"]].dropna().drop_duplicates("pfr_id").values)
    espn_of_gsis = dict(players[["gsis_id", "espn_id"]].dropna().drop_duplicates("gsis_id").values)
    snaps = snaps[snaps.game_type == "REG"]
    for abbr, df in snaps.groupby("team"):
        tid = ESPN.get(abbr)
        if not tid or tid not in teams:
            continue
        games = int(df.game_id.nunique())
        out = []
        for pid, p in df.groupby("pfr_player_id"):
            pos = str(p.position.iloc[-1]).upper()
            on = p[(p.offense_snaps + p.defense_snaps) > 0]
            if on.empty:
                continue
            pct = float(on.offense_pct.mean()) if pos in OFF_POS else float(on.defense_pct.mean()) if pos in DEF_POS else 0.0
            if pct < 0.6:
                continue
            out.append({"espn": espn_of.get(pid), "name": str(p.player.iloc[-1]), "pos": pos, "pct": round(pct, 2), "gp": int(len(on)), "last": int(on.week.max())})
        teams[tid]["games"] = games
        teams[tid]["starters"] = sorted(out, key=lambda x: -x["pct"])

    # per-player usage for player pages and depth charts: snap share by week, plus target and carry share
    usage = {}
    for (pid, abbr), p in snaps.groupby(["pfr_player_id", "team"]):
        eid = espn_of.get(pid)
        if not eid or abbr not in ESPN:
            continue
        pos = str(p.position.iloc[-1]).upper()
        side = "offense" if pos in OFF_POS else "defense" if pos in DEF_POS else "st"
        col = side + "_pct"
        on = p[(p.offense_snaps + p.defense_snaps + p.st_snaps) > 0].sort_values("week")
        if on.empty:
            continue
        prev = usage.get(eid)
        if prev and prev["last"] > int(on.week.max()):
            continue   # keep the player's current team
        wk = [[int(w), round(float(v) * 100)] for w, v in zip(on.week, on[col])]
        usage[eid] = {"team": ESPN[abbr], "side": side[0], "pos": pos, "snap": round(float(on[col].mean()) * 100), "last3": round(float(on[col].tail(3).mean()) * 100),
                      "st": round(float(on.st_pct.mean()) * 100), "wk": wk, "last": int(on.week.max())}
    plays = pbp[pbp.two_point_attempt != 1]
    tg = plays[(plays["pass"] == 1) & plays.receiver_player_id.notna() & (plays.sack != 1)]
    ca = plays[(plays.rush == 1) & plays.rusher_player_id.notna()]
    for frame, key in ((tg, "tgt"), (ca, "car")):
        team_tot = frame.groupby("posteam").size()
        col = "receiver_player_id" if key == "tgt" else "rusher_player_id"
        for (gid, abbr), n in frame.groupby([col, "posteam"]).size().items():
            eid = espn_of_gsis.get(gid)
            if eid in usage and usage[eid]["team"] == ESPN.get(abbr):
                usage[eid][key] = int(n)
                usage[eid][key + "Sh"] = round(100 * n / team_tot[abbr], 1)

    # each player's own play quality, so the app can rate the players who start now (optional)
    try:
        n = player_adv(season, pbp, players, usage)
        print(f"advanced stats for {n} players")
    except Exception as e:
        print(f"::warning::player advanced stats skipped ({e})")

    # sanity checks before replacing anything
    bad = [t for t, v in teams.items() if "off" not in v or "def" not in v or v["off"]["plays"] < 40 or len(v.get("starters", [])) < 12]
    if len(teams) < 32 or bad:
        keep_last_good(f"only {len(teams)} teams, incomplete: {bad[:5]}")

    # play-quality measures for the unit ratings: optional, never blocks the rest of the file
    try:
        adv = adv_stats(season, pbp, players)
        for tid, v in adv.items():
            if tid in teams:
                teams[tid]["adv"] = v
        print(f"advanced stats for {sum(1 for t in teams.values() if 'adv' in t)} teams")
    except Exception as e:
        print(f"::warning::advanced stats skipped ({e})")

    doc = {"source": "nflverse (github.com/nflverse), CC BY 4.0. Snap counts and advanced stats originate from Pro Football Reference; tracking stats from NFL Next Gen Stats.",
           "season": season, "week": week, "teams": teams, "players": usage}
    try:
        old = json.load(open(OUT))
        if {k: v for k, v in old.items() if k != "built"} == doc:
            print("nflverse supplement unchanged")
            return
    except Exception:
        pass
    doc["built"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    tmp = OUT + ".tmp"
    with open(tmp, "w") as f:
        json.dump(doc, f, separators=(",", ":"))
    os.replace(tmp, OUT)
    print(f"wrote {OUT}: season {season}, through week {week}, {sum(len(v['starters']) for v in teams.values())} starters")


if __name__ == "__main__":
    main()
