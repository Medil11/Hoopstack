# nba-data-warehouse

Every NBA game since 2021-22, from ESPN's public API to a tested star schema, refreshed daily.

```
ESPN API ──► raw JSON (untouched, gzipped) ──► Parquet by date ──► dbt (staging → marts) ──► dashboard
```

## Status

| Phase | | |
|---|---|---|
| 0 | Payload facts checked on the real API | done: [docs/espn-payload.md](docs/espn-payload.md) |
| 1 | Extract, land raw JSON, flatten to Parquet | done |
| 2 | dbt models and tests on DuckDB | done |
| 3 | Player team history (SCD type 2), incremental models | next |
| 4 | Dagster: daily partitions, backfill of 5 seasons | |
| 5 | Cloud storage + MotherDuck + daily GitHub Actions run | |
| 6 | Dashboard (Evidence on GitHub Pages) | |

## Run it

Python 3.11+.

```bash
python -m venv .venv
.venv/Scripts/activate            # macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
python -m nbawh 2021-10-19 2021-10-25   # land + flatten a week (~1 min, one request per second)
cd dbt && dbt build && cd ..            # models + data tests into data/nba.duckdb
pytest -q                                # no network: runs on a recorded day, dbt included
```

`--root` takes a local folder (default `data/`) or any fsspec URL such as `s3://bucket/nba`.
`--force` re-fetches summaries already landed, to pick up late stat corrections.

## Layout

```
data/raw/scoreboard/date=2021-10-25.json.gz            what ESPN sent, never edited
data/raw/summary/date=2021-10-25/<game id>.json.gz
data/parquet/{games,team_box,player_box,plays}/date=2021-10-25/data.parquet
```

- `src/nbawh/espn.py`: the two endpoints, one request per second, retries on 429 and 5xx.
- `src/nbawh/land.py`: bronze layer. Re-running a day is safe: summaries already landed are skipped.
- `src/nbawh/flatten.py`: one row per game, team box, player box and play. It only flattens: values stay as
  ESPN sent them, casting and cleaning happen in dbt staging.
- `dbt/models/staging`: one view per Parquet table. Casts types, splits `"14-28"` into made and attempted,
  turns the clock into seconds, drops ESPN's sentinel coordinates.
- `dbt/models/marts`: the star schema. `fct_games`, `fct_team_games`, `fct_player_games`, `fct_plays`,
  `dim_players`, and the seed `dim_teams` (the 30 franchises). Only real games: no preseason, no All-Star.
- `dbt/tests`: checks across tables. Player points add up to the team score, the last play's score is the
  final score, one winner per game.

The paths default to `data/`. Set `NBAWH_PARQUET` and `NBAWH_DUCKDB` to point dbt elsewhere.

## Design notes

- **Land first, parse later.** The API is unofficial. Keeping the raw responses means any model can be rebuilt
  without calling ESPN again, and a parsing bug never loses data.
- **Partitions by game date** (the US date ESPN files the game under), so a day can be re-run or backfilled
  on its own, and the result is the same every time.

## Data

Game data comes from ESPN's public API and belongs to ESPN. It is not redistributed: `data/` is git-ignored.
