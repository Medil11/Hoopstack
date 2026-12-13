"""python -m nbawh.athletes [--root data]: bios (birthplace, birth date, size, draft) of every player in the box scores.

Only players missing from parquet/athletes/data.parquet are fetched, so the daily run asks for a handful.
Each response is landed raw (raw/athletes/<id>.json.gz) and flattened into that one Parquet file.
"""

import argparse
import json

import duckdb
import fsspec
import pyarrow.parquet as pq
import requests

from nbawh.espn import Espn
from nbawh.flatten import write_parquet
from nbawh.land import write

SAVE_EVERY = 100  # the first run asks for ~1,500 players: save progress so a cut run resumes


def athlete_row(athlete_id: str, a: dict) -> dict:
    """Values as ESPN sent them: birth_state is a US state or Canadian province code, empty elsewhere."""
    place, draft = a.get("birthPlace") or {}, a.get("draft") or {}
    return {
        "athlete_id": athlete_id,
        "birth_city": place.get("city"),
        "birth_state": place.get("state"),
        "birth_country": place.get("country"),
        "citizenship": a.get("citizenship"),
        "birth_date": a.get("dateOfBirth"),
        "height_in": a.get("height"),
        "weight_lb": a.get("weight"),
        "draft_year": draft.get("year"),
        "draft_round": draft.get("round"),
        "draft_pick": draft.get("selection"),
    }


def update(client, root: str) -> int:
    """Fetch the players not known yet. Returns how many were added."""
    url = f"{root}/parquet/athletes/data.parquet"
    fs, path = fsspec.core.url_to_fs(url)
    rows = pq.read_table(path, filesystem=fs).to_pylist() if fs.exists(path) else []
    known = {r["athlete_id"] for r in rows}
    # shortcut: duckdb reads a local root only; an s3:// root would need its httpfs extension
    ids = duckdb.sql(
        f"select distinct athlete_id from read_parquet('{root}/parquet/player_box/*/*.parquet')"
    ).fetchall()
    missing = sorted({i for (i,) in ids if i} - known)
    for n, athlete_id in enumerate(missing, 1):
        try:
            body = client.athlete(athlete_id)
        except requests.HTTPError as e:
            if e.response is None or e.response.status_code != 404:
                raise
            rows.append(athlete_row(athlete_id, {}))  # unknown to ESPN: keep an empty row so it is not asked again
        else:
            write(f"{root}/raw/athletes/{athlete_id}.json.gz", body)
            rows.append(athlete_row(athlete_id, json.loads(body)))
        if n % SAVE_EVERY == 0 or n == len(missing):
            write_parquet(rows, url)
            print(f"{n}/{len(missing)} players")
    return len(missing)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--root", default="data")
    print(update(Espn(), ap.parse_args().root), "players added")


if __name__ == "__main__":
    main()
