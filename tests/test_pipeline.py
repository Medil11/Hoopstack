"""Land + flatten against a recorded ESPN day (2021-10-25), no network."""

import gzip
from datetime import date
from pathlib import Path

import pyarrow.parquet as pq

from nbawh.flatten import flatten_day
from nbawh.land import land_day

FIX = Path(__file__).parent / "fixtures"
DAY = date(2021, 10, 25)
GAME = "401359865"  # BOS @ CHA, 140-129 OT


class FakeEspn:
    def __init__(self):
        self.calls = []

    def scoreboard(self, day):
        self.calls.append("scoreboard")
        return gzip.decompress((FIX / "scoreboard_20211025.json.gz").read_bytes())

    def summary(self, event_id):
        self.calls.append(event_id)
        return gzip.decompress((FIX / f"summary_{GAME}.json.gz").read_bytes())

    def get(self, url, **params):  # Nominatim
        self.calls.append(params["q"])
        return b'[{"lat": "41.08", "lon": "-81.52", "display_name": "Akron, Ohio", "addresstype": "city"}]'

    def athlete(self, athlete_id):
        self.calls.append(athlete_id)
        return b'{"birthPlace": {"city": "Akron", "state": "OH", "country": "USA"}, "dateOfBirth": "1988-03-14T08:00Z"}'


def test_land_is_idempotent(tmp_path):
    client = FakeEspn()
    ids = land_day(client, str(tmp_path), DAY)
    assert len(ids) == 9 and len(client.calls) == 10  # scoreboard + 9 finished games
    land_day(client, str(tmp_path), DAY)
    assert len(client.calls) == 11  # second run: scoreboard only, summaries already landed
    land_day(client, str(tmp_path), DAY, force=True)
    assert len(client.calls) == 21


def test_flatten_one_game(tmp_path):
    root = str(tmp_path)
    land_day(FakeEspn(), root, DAY)
    for f in (tmp_path / f"raw/summary/date={DAY}").glob("*.json.gz"):  # keep the one real summary
        if f.name != f"{GAME}.json.gz":
            f.unlink()
    counts = flatten_day(root, DAY)
    assert counts["games"] == 1 and counts["team_box"] == 2 and counts["plays"] == 545

    t = lambda name: pq.read_table(tmp_path / f"parquet/{name}/date={DAY}/data.parquet").to_pylist()
    game = t("games")[0]
    assert (game["season_year"], game["season_type"], game["periods"]) == (2022, 2, 5)

    players = t("player_box")
    played = [p for p in players if not p["did_not_play"]]
    for side in ("home", "away"):  # player points add up to the final score
        team = game[f"{side}_team_id"]
        assert sum(int(p["points"]) for p in played if p["team_id"] == team) == int(game[f"{side}_score"])
    assert all(p.get("points") is None for p in players if p["did_not_play"])

    assert flatten_day(root, DAY) == counts  # re-running rewrites the same rows


def test_athletes_update(tmp_path):
    """Every player in the box scores gets a bio row, once: a second run fetches nobody."""
    from nbawh.athletes import update

    test_flatten_one_game(tmp_path)
    espn = FakeEspn()
    assert update(espn, tmp_path.as_posix()) == 26 == len(espn.calls)  # 26 players in BOS @ CHA
    assert update(espn, tmp_path.as_posix()) == 0
    rows = pq.read_table(tmp_path / "parquet/athletes/data.parquet").to_pylist()
    assert len(rows) == 26 and rows[0]["birth_country"] == "USA"


def test_geocode_update(tmp_path):
    """Each birthplace is looked up once: the 26 fake players share Akron, OH."""
    from nbawh.geocode import update

    test_athletes_update(tmp_path)
    osm = FakeEspn()
    assert update(osm, tmp_path.as_posix()) == 1 and osm.calls == ["Akron, OH, USA"]
    assert update(osm, tmp_path.as_posix()) == 0
    assert pq.read_table(tmp_path / "parquet/birth_places/data.parquet").to_pylist()[0]["lat"] == 41.08


def test_dbt_build(tmp_path, monkeypatch):
    """Models build and every dbt test passes on the recorded game, then again incrementally after a re-run day."""
    import duckdb
    from dbt.cli.main import dbtRunner

    test_geocode_update(tmp_path)
    monkeypatch.setenv("NBAWH_PARQUET", (tmp_path / "parquet").as_posix())
    monkeypatch.setenv("NBAWH_DUCKDB", (tmp_path / "nba.duckdb").as_posix())
    project = str(Path(__file__).parents[1] / "dbt")
    args = ["build", "--project-dir", project, "--profiles-dir", project, "--target-path", str(tmp_path / "target")]
    build = lambda: dbtRunner().invoke([*args, "--no-partial-parse", "--quiet"])
    assert (res := build()).success, res.exception

    flatten_day(str(tmp_path), DAY)  # re-run the day: new _loaded_at, same rows
    assert (res := build()).success, res.exception  # incremental this time
    loaded = pq.read_table(tmp_path / f"parquet/plays/date={DAY}/data.parquet").column("_loaded_at")[0].as_py()
    with duckdb.connect(str(tmp_path / "nba.duckdb")) as db:  # same config as dbt's connection, still open in-process
        for t, n in (("fct_plays", 545), ("fct_player_games", 26)):  # rows replaced, not duplicated
            assert db.sql(f"select count(*), min(_loaded_at), max(_loaded_at) from {t}").fetchall() == [
                (n, loaded, loaded)
            ]


def test_dagster_partition(tmp_path, monkeypatch):
    """The Dagster asset lands and flattens its partition's day."""
    from dagster import materialize

    import nbawh.defs as d

    monkeypatch.setattr(d, "Espn", FakeEspn)
    monkeypatch.setattr(d, "ROOT", tmp_path.as_posix())
    res = materialize([d.espn], partition_key=str(DAY))
    assert res.success
    rows = {m.asset_key.path[-1]: m.metadata["rows"].value for m in res.asset_materializations_for_node("espn")}
    assert rows["games"] == 9  # the fake client serves the same summary for each of the 9 finished games
    assert (tmp_path / f"parquet/plays/date={DAY}/data.parquet").exists()


def test_hub_day_patterns():
    """A day's upload takes its raw and Parquet files only, not the next day's nor the DuckDB file."""
    from huggingface_hub.utils import filter_repo_objects

    from nbawh.hub import day_patterns

    files = [
        "raw/scoreboard/date=2021-10-25.json.gz",
        "raw/summary/date=2021-10-25/401359865.json.gz",
        "parquet/plays/date=2021-10-25/data.parquet",
        "raw/summary/date=2021-10-26/401359870.json.gz",
        "parquet/plays/date=2021-10-26/data.parquet",
        "nba.duckdb",
    ]
    assert list(filter_repo_objects(files, allow_patterns=day_patterns(DAY))) == files[:3]
