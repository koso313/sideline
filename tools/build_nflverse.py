#!/usr/bin/env python3
"""Weekly supplement for Sideline's team ratings, built from nflverse data (CC BY 4.0).

Writes data/nflverse.json: per-team EPA, success rate and pressure rates from
play-by-play, plus each team's snap-count starters (for the injury rule).
The app treats this file as optional. If anything here fails or looks wrong,
the script leaves the last good file in place and the ratings carry on with
ESPN data only.
"""
import datetime, io, json, os, sys, urllib.request
import pandas as pd

BASE = "https://github.com/nflverse/nflverse-data/releases/download"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "nflverse.json")
ESPN = {"ARI": "22", "ATL": "1", "BAL": "33", "BUF": "2", "CAR": "29", "CHI": "3", "CIN": "4", "CLE": "5", "DAL": "6", "DEN": "7",
        "DET": "8", "GB": "9", "HOU": "34", "IND": "11", "JAX": "30", "KC": "12", "LA": "14", "LAR": "14", "LAC": "24", "LV": "13",
        "MIA": "15", "MIN": "16", "NE": "17", "NO": "18", "NYG": "19", "NYJ": "20", "PHI": "21", "PIT": "23", "SEA": "26", "SF": "25",
        "TB": "27", "TEN": "10", "WAS": "28", "WSH": "28"}
OFF_POS = {"QB", "RB", "FB", "WR", "TE", "T", "G", "C", "OL", "OT", "OG"}
DEF_POS = {"DE", "DT", "NT", "DL", "LB", "ILB", "OLB", "MLB", "CB", "S", "FS", "SS", "DB"}


def fetch(path):
    with urllib.request.urlopen(f"{BASE}/{path}", timeout=180) as r:
        return r.read()


def keep_last_good(why):
    print(f"::warning::nflverse supplement not updated ({why}); keeping the last good file")
    sys.exit(0)


def main():
    today = datetime.date.today()
    season = int(os.environ.get("SEASON") or (today.year if today.month >= 3 else today.year - 1))
    try:
        pbp = pd.read_parquet(io.BytesIO(fetch(f"pbp/play_by_play_{season}.parquet")),
                              columns=["week", "season_type", "posteam", "defteam", "epa", "success", "qb_dropback", "rush", "pass", "sack", "qb_hit", "qb_kneel", "qb_spike",
                                       "receiver_player_id", "rusher_player_id", "two_point_attempt"])
        snaps = pd.read_csv(io.BytesIO(fetch(f"snap_counts/snap_counts_{season}.csv")))
        players = pd.read_csv(io.BytesIO(fetch("players/players.csv")), usecols=["pfr_id", "gsis_id", "espn_id"], dtype=str)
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
        usage[eid] = {"team": ESPN[abbr], "side": side[0], "snap": round(float(on[col].mean()) * 100), "last3": round(float(on[col].tail(3).mean()) * 100),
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

    # sanity checks before replacing anything
    bad = [t for t, v in teams.items() if "off" not in v or "def" not in v or v["off"]["plays"] < 40 or len(v.get("starters", [])) < 12]
    if len(teams) < 32 or bad:
        keep_last_good(f"only {len(teams)} teams, incomplete: {bad[:5]}")

    doc = {"source": "nflverse (github.com/nflverse), CC BY 4.0. Snap counts originate from Pro Football Reference.",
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
