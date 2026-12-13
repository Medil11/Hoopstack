"""python -m nbawh.geocode [--root data]: latitude and longitude of every birthplace in the player bios.

Looks places up on OpenStreetMap's Nominatim, one request per second as its usage policy asks, and only
the places not already in parquet/birth_places/data.parquet. Place data © OpenStreetMap contributors (ODbL).
"""

import argparse
import json

import duckdb
import fsspec
import pyarrow.parquet as pq

from nbawh.espn import Espn
from nbawh.flatten import write_parquet

NOMINATIM = "https://nominatim.openstreetmap.org/search"
SAVE_EVERY = 100
# ESPN spellings OpenStreetMap does not find, and what to search for instead
FIXES = {
    "Cardoba, Argentina": "Córdoba, Argentina",
    "Geraldton, WAS, Australia": "Geraldton, Western Australia, Australia",
    "Perth, WAS, Australia": "Perth, Western Australia, Australia",
    "Goma, Democratic Republic of Congo": "Goma, Democratic Republic of the Congo",
    "Las Palmas De Gas, Spain": "Las Palmas de Gran Canaria, Spain",
    "Nalchick, Russia": "Nalchik, Russia",
}


def place(city: str | None, state: str | None, country: str | None) -> str:
    """The lookup text and the join key: "Akron, OH, USA". dbt builds the same with concat_ws(', ', ...)."""
    return ", ".join(x for x in (city, state, country) if x)


def update(client, root: str) -> int:
    """Look up the birthplaces not known yet. Returns how many were added."""
    url = f"{root}/parquet/birth_places/data.parquet"
    fs, path = fsspec.core.url_to_fs(url)
    rows = pq.read_table(path, filesystem=fs).to_pylist() if fs.exists(path) else []
    # a place not found before that has a fix since is asked again
    rows = [r for r in rows if r["lat"] is not None or r["place"] not in FIXES]
    known = {r["place"] for r in rows}
    # shortcut: duckdb reads a local root only; an s3:// root would need its httpfs extension
    bios = duckdb.sql(
        "select distinct birth_city, birth_state, birth_country "
        f"from read_parquet('{root}/parquet/athletes/data.parquet') where birth_city is not null"
    ).fetchall()
    missing = sorted({place(*b) for b in bios} - known)
    for n, q in enumerate(missing, 1):
        hits = json.loads(client.get(NOMINATIM, q=FIXES.get(q, q), format="jsonv2", limit=1))
        hit = hits[0] if hits else {}  # not found: a row without coordinates, so it is not asked again
        rows.append(
            {
                "place": q,
                "lat": float(hit["lat"]) if hit else None,
                "lon": float(hit["lon"]) if hit else None,
                "osm_name": hit.get("display_name"),  # what OSM matched, to check a doubtful point
                "osm_type": hit.get("addresstype"),
            }
        )
        if n % SAVE_EVERY == 0 or n == len(missing):
            write_parquet(rows, url)
            print(f"{n}/{len(missing)} places")
    return len(missing)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--root", default="data")
    # the ESPN client's polite pause (one request per second) and retries suit Nominatim too
    print(update(Espn(), ap.parse_args().root), "places added")


if __name__ == "__main__":
    main()
