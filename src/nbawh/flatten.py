"""Raw JSON -> Parquet: one row per game, team box, player box and play, Hive-partitioned by date.

Only flattening happens here: nested paths become columns, values stay as ESPN sent them
(stats are strings like "14-28" or "+22"). Casting and cleaning belong to the dbt staging models.
"""

from datetime import UTC, date, datetime

import fsspec
import pyarrow as pa
import pyarrow.parquet as pq

from nbawh.land import read, scoreboard_path, summary_dir

TABLES = ("games", "team_box", "player_box", "plays")


def game_rows(s: dict, headline: str | None) -> dict[str, list[dict]]:
    c = s["header"]["competitions"][0]
    side = {x["homeAway"]: x for x in c["competitors"]}
    gid, info = c["id"], s.get("gameInfo") or {}
    game = {
        "game_id": gid,
        "start_utc": c["date"],
        "season_year": s["header"]["season"]["year"],  # the year the season ends: 2022 = 2021-22
        "season_type": s["header"]["season"]["type"],  # 2 regular, 3 playoffs, 5 play-in
        "headline": headline,
        "status": c["status"]["type"]["name"],
        "neutral_site": c.get("neutralSite"),
        "periods": len(side["home"].get("linescores") or []),
        "home_team_id": side["home"]["team"]["id"],
        "away_team_id": side["away"]["team"]["id"],
        "home_score": side["home"].get("score"),
        "away_score": side["away"].get("score"),
        "attendance": info.get("attendance"),
        "venue_id": (info.get("venue") or {}).get("id"),
    }
    teams = [
        {
            "game_id": gid,
            "team_id": t["team"]["id"],
            "team_abbr": t["team"].get("abbreviation"),
            "team_name": t["team"].get("displayName"),
            "home_away": t.get("homeAway"),
            **{st["name"]: st.get("displayValue") for st in t.get("statistics", [])},
        }
        for t in s["boxscore"].get("teams", [])
    ]
    players = []
    for block in s["boxscore"].get("players", []):
        st = block["statistics"][0]  # always a single block in every season checked (2021-2026)
        for a in st.get("athletes", []):
            ath = a["athlete"]
            players.append(
                {
                    "game_id": gid,
                    "team_id": block["team"]["id"],
                    "athlete_id": ath["id"],
                    "display_name": ath.get("displayName"),
                    "short_name": ath.get("shortName"),
                    "jersey": ath.get("jersey"),
                    "position": (ath.get("position") or {}).get("abbreviation"),
                    "starter": a.get("starter"),
                    "did_not_play": a.get("didNotPlay"),
                    "reason": a.get("reason"),  # filled even for players who played: trust it only when did_not_play
                    "ejected": a.get("ejected"),
                    **dict(zip(st.get("keys") or [], a.get("stats") or [])),  # empty for DNP rows
                }
            )
    plays = [
        {
            "game_id": gid,
            "play_id": p["id"],
            "sequence_number": p.get("sequenceNumber"),
            "period": (p.get("period") or {}).get("number"),
            "clock": (p.get("clock") or {}).get("displayValue"),
            "type_id": (p.get("type") or {}).get("id"),
            "type_text": (p.get("type") or {}).get("text"),
            "text": p.get("text"),
            "away_score": p.get("awayScore"),
            "home_score": p.get("homeScore"),
            "scoring_play": p.get("scoringPlay"),
            "score_value": p.get("scoreValue"),
            "shooting_play": p.get("shootingPlay"),
            "points_attempted": p.get("pointsAttempted"),
            "team_id": (p.get("team") or {}).get("id"),
            "athlete_ids": [x["athlete"]["id"] for x in p.get("participants") or []],  # shooter first, then assist
            "coord_x": (p.get("coordinate") or {}).get("x"),  # free throws carry a -214748340 sentinel
            "coord_y": (p.get("coordinate") or {}).get("y"),
            "wallclock": p.get("wallclock"),
        }
        for p in s.get("plays") or []
    ]
    return {"games": [game], "team_box": teams, "player_box": players, "plays": plays}


def write_parquet(rows: list[dict], url: str) -> None:
    cols = list(dict.fromkeys(k for r in rows for k in r))  # stat keys can differ between games
    table = pa.Table.from_pylist([{c: r.get(c) for c in cols} for r in rows])
    buf = pa.BufferOutputStream()
    pq.write_table(table, buf)
    fs, path = fsspec.core.url_to_fs(url)
    fs.makedirs(fs._parent(path), exist_ok=True)
    fs.pipe_file(path, buf.getvalue().to_pybytes())


def flatten_day(root: str, day: date) -> dict[str, int]:
    """Rewrite the day's Parquet files from its raw files (idempotent). Returns row counts."""
    headlines = {
        ev["id"]: ((ev["competitions"][0].get("notes") or [{}])[0].get("headline"))
        for ev in read(scoreboard_path(root, day)).get("events", [])
    }
    fs, folder = fsspec.core.url_to_fs(summary_dir(root, day))
    files = sorted(fs.glob(f"{folder}/*.json.gz")) if fs.exists(folder) else []
    out = {t: [] for t in TABLES}
    for f in files:
        s = read(fs.unstrip_protocol(f))
        for t, rows in game_rows(s, headlines.get(s["header"]["competitions"][0]["id"])).items():
            out[t] += rows
    loaded_at = datetime.now(UTC)
    for t, rows in out.items():
        if rows:
            for r in rows:
                r["_loaded_at"] = loaded_at
            write_parquet(rows, f"{root}/parquet/{t}/date={day}/data.parquet")
    return {t: len(rows) for t, rows in out.items()}
