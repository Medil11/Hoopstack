"""Bronze layer: land ESPN responses untouched, gzipped, one folder per scoreboard date.

`root` is a local path or any fsspec URL (s3://bucket/prefix once phase 5 adds the bucket).
"""

import gzip
import json
from datetime import date

import fsspec


def scoreboard_path(root: str, day: date) -> str:
    return f"{root}/raw/scoreboard/date={day}.json.gz"


def summary_dir(root: str, day: date) -> str:
    return f"{root}/raw/summary/date={day}"


def write(url: str, body: bytes) -> None:
    fs, path = fsspec.core.url_to_fs(url)
    fs.makedirs(fs._parent(path), exist_ok=True)
    # one write call: S3 puts are atomic; a cut local write fails loudly on read
    fs.pipe_file(path, gzip.compress(body))


def read(url: str):
    fs, path = fsspec.core.url_to_fs(url)
    return json.loads(gzip.decompress(fs.cat_file(path)))


def land_day(client, root: str, day: date, force: bool = False) -> list[str]:
    """Land the day's scoreboard and the summary of every finished game. Returns the game ids.

    The scoreboard is always re-fetched (cheap, carries game status). Summaries already landed
    are kept unless force=True, which re-fetches them to pick up late stat corrections.
    """
    body = client.scoreboard(day)
    write(scoreboard_path(root, day), body)
    ids = []
    for ev in json.loads(body).get("events", []):
        if not ev["status"]["type"].get("completed"):  # postponed or not played yet
            continue
        url = f"{summary_dir(root, day)}/{ev['id']}.json.gz"
        fs, path = fsspec.core.url_to_fs(url)
        if force or not fs.exists(path):
            write(url, client.summary(ev["id"]))
        ids.append(ev["id"])
    return ids
