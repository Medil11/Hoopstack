# <img src="docs/logo.svg" width="36" alt=""> Hoopstack

Every NBA game since 2021-22, from ESPN's public API to a tested star schema, refreshed daily.

**Dashboard: https://medil11.github.io/Hoopstack/** (standings, player leaders, teams, game replay, shot charts, birthplaces).

[![Dashboard: the Standings page, with the conference leaders and their logos above the standings of both conferences](docs/dashboard.png)](https://medil11.github.io/Hoopstack/)

![How Hoopstack works: ESPN and OpenStreetMap, raw JSON, Parquet, dbt and DuckDB, then the dashboard; Hugging Face, MotherDuck and GitHub Pages keep the copies; GitHub Actions runs it three times a day](docs/architecture.drawio.svg)

The image is also the draw.io diagram:
[open it in draw.io](https://app.diagrams.net/#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FMedil11%2FHoopstack%2Fmain%2Fdocs%2Farchitecture.drawio.svg), or open [`docs/architecture.drawio.svg`](docs/architecture.drawio.svg) in draw.io desktop or VS Code
(Draw.io Integration extension) to edit it.

## Status

| Phase | | |
|---|---|---|
| 0 | Payload facts checked on the real API | done: [docs/espn-payload.md](docs/espn-payload.md) |
| 1 | Extract, land raw JSON, flatten to Parquet | done |
| 2 | dbt models and tests on DuckDB | done |
| 3 | Player team history (SCD type 2), incremental models | done |
| 4 | Dagster: daily partitions, backfill of 5 seasons | done |
| 5 | Hugging Face dataset + MotherDuck + daily GitHub Actions run | done |
| 6 | Dashboard (Observable Framework on GitHub Pages) | done: [live](https://medil11.github.io/Hoopstack/) |

## What is in it

Up to 2026-12-11: 6,961 games (5 full seasons and the start of 2026-27), 182,267 player games, 3.3 million plays,
1,126 players and 2,290 player-team stints. 300 MB of raw JSON, 170 MB of Parquet, 300 MB of DuckDB.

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

### With Dagster

```bash
export DAGSTER_HOME=$PWD/.dagster    # run history survives restarts (PowerShell: $env:DAGSTER_HOME="$PWD\.dagster")
dagster dev                          # UI on http://localhost:3000, daily schedule and dbt sensor running
# backfill: every day since the first game of 2021-22, in one run (~3.5 h at one request per second)
dagster asset materialize -m nbawh.defs --select 'key:"espn/*"' --partition-range "2021-10-19...2026-12-11"
```

- `espn/*`: one partition per scoreboard date (US Eastern). The schedule runs yesterday's at 6:00 New York.
- `dbt_after_espn`: when new ESPN data lands, by schedule, UI backfill or CLI, one `dbt build` follows.

Windows with Smart App Control blocks the compiled add-on of `sqlglot` (used by dagster-dbt):
`pip uninstall sqlglotc` makes it fall back to plain Python.

### Daily in the cloud

`.github/workflows/daily.yml` is scheduled at 08:17, 11:17 and 14:17 UTC, because GitHub often starts scheduled runs hours late
(a repeat just fetches the same days again). It also runs by hand from the Actions tab with a date range:

1. restore `data/` from the last run's cache, then download the Parquet files it lacks from the private
   Hugging Face dataset that keeps `data/` (`python -m nbawh.hub pull`);
2. fetch the last 3 days from ESPN again, to pick up stat corrections and catch up after a missed run;
3. upload those days to the dataset, in one commit (`python -m nbawh.hub push`);
4. `dbt build --target prod` into MotherDuck. Staging is inlined there (ephemeral): no view in the cloud
   points at files that only exist on the runner.

Repository settings it needs: secrets `HF_TOKEN` (write access to the dataset) and `MOTHERDUCK_TOKEN`, variable
`NBAWH_HF_DATASET` (`user/dataset`). First upload of a local `data/`: `python -m nbawh.hub push --all`.

### Dashboard

`dashboard/` is an [Observable Framework](https://observablehq.com/framework/) site. Its data loaders
(`dashboard/src/data/*.arrow.py`) run one SQL query each on the warehouse at build time and ship small Arrow files
(~400 KB); the pages query them in the browser with DuckDB. `.github/workflows/dashboard.yml` rebuilds it from
MotherDuck after every successful daily run and deploys it to GitHub Pages.

```bash
cd dashboard && npm install
NBAWH_PYTHON=../.venv/Scripts/python npm run dev   # preview on http://localhost:3000, from the local data/nba.duckdb
```

`package.json` swaps esbuild and rollup for their WebAssembly builds: Windows Smart App Control blocks the native ones.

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
  `dim_players`, `dim_player_team_history`, and the seed `dim_teams` (the 30 franchises). Only real games:
  no preseason, no All-Star. `fct_plays` and `fct_player_games` are incremental.
- `dbt/tests`: checks across tables. Player points add up to the team score, the last play's score is the
  final score, one winner per game, every player game falls in one stint with the same team.

The paths default to `data/`. Set `NBAWH_PARQUET` and `NBAWH_DUCKDB` to point dbt elsewhere.

## Design notes

- **Land first, parse later.** The API is unofficial. Keeping the raw responses means any model can be rebuilt
  without calling ESPN again, and a parsing bug never loses data.
- **Partitions by game date** (the US date ESPN files the game under), so a day can be re-run or backfilled
  on its own, and the result is the same every time.
- **Incremental by load time, not by game date.** The big facts read only days flattened since the last run,
  then delete and re-insert those games. A re-fetched day or a backfill in any order replaces its rows.
  `dbt build --full-refresh` rebuilds everything.
- **One run per backfill.** Dagster's single-run backfill policy hands the asset every day of the range, so one
  client keeps the one request per second limit however many days are asked. Re-running is safe: games already
  landed are skipped.
- **Team history from box scores, not dbt snapshots.** A snapshot records when we noticed a trade, so a
  backfill would show no history. Box scores say when it happened: a stint starts at the first game listed
  with the new team (not the trade date) and ends at the first game with the next one.

## Data

Game data comes from ESPN's public API and belongs to ESPN. It is not redistributed: `data/` is git-ignored.
