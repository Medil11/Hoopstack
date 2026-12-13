"""Dagster: one daily partition per scoreboard date (US Eastern), then the dbt models.

dagster dev                   UI on http://localhost:3000, with the daily schedule
dagster asset materialize -m nbawh.defs --select "espn/*" --partition-range 2021-10-19...2026-12-11
"""

import os
import shutil
import sys
from datetime import date
from pathlib import Path

from dagster import (
    AssetExecutionContext,
    AssetKey,
    AssetSelection,
    AssetSpec,
    BackfillPolicy,
    DailyPartitionsDefinition,
    DefaultScheduleStatus,
    DefaultSensorStatus,
    Definitions,
    MaterializeResult,
    RunRequest,
    asset_sensor,
    build_schedule_from_partitioned_job,
    define_asset_job,
    multi_asset,
)
from dagster_dbt import DbtCliResource, DbtProject, dbt_assets

from nbawh.espn import Espn
from nbawh.flatten import TABLES, flatten_day
from nbawh.land import land_day

REPO = Path(__file__).parents[2]
ROOT = os.environ.get("NBAWH_ROOT", (REPO / "data").as_posix())  # dbt reads ../data/parquet unless NBAWH_PARQUET

# 2021-10-19 is the first game of 2021-22. The last partition is yesterday in New York: ESPN files games by US date.
daily = DailyPartitionsDefinition(start_date="2021-10-19", timezone="America/New_York")


@multi_asset(
    specs=[AssetSpec(["espn", t], description=f"Parquet: {t}, one file per day") for t in TABLES],
    partitions_def=daily,
    # one run per backfill, whatever its size: one client, so one request per second to ESPN in total
    backfill_policy=BackfillPolicy.single_run(),
)
def espn(context: AssetExecutionContext):
    """Land each day's raw ESPN responses, then flatten them to Parquet."""
    client, totals = Espn(), dict.fromkeys(TABLES, 0)
    for key in context.partition_keys:
        day = date.fromisoformat(key)
        ids = land_day(client, ROOT, day)
        counts = flatten_day(ROOT, day) if ids else {}
        context.log.info(f"{day}: {len(ids)} games {counts}")
        for t, n in counts.items():
            totals[t] += n
    for t in TABLES:
        yield MaterializeResult(asset_key=["espn", t], metadata={"rows": totals[t]})


# the dbt installed next to this Python, so it works without an activated virtual environment
DBT = shutil.which("dbt", path=Path(sys.executable).parent) or "dbt"
dbt_project = DbtProject(project_dir=REPO / "dbt", dbt_executable=DBT)
dbt_project.preparer.prepare(dbt_project)  # dbt parse (~3 s): the manifest always matches the models


@dbt_assets(manifest=dbt_project.manifest_path)
def dbt_models(context: AssetExecutionContext, dbt: DbtCliResource):
    """dbt build: models and their tests. The big facts are incremental, so one run catches up any number of days."""
    yield from dbt.cli(["build"], context=context).stream()


# Two jobs: the daily-partitioned download and the unpartitioned dbt build run separately.
espn_job = define_asset_job("espn_daily", AssetSelection.assets(espn))
dbt_job = define_asset_job("dbt_build", AssetSelection.assets(dbt_models))

# 6:00 New York, for yesterday's partition: every game of the previous US day is final.
espn_schedule = build_schedule_from_partitioned_job(
    espn_job, hour_of_day=6, default_status=DefaultScheduleStatus.RUNNING
)


# Watches the data, not runs: runs started from the CLI have no code location, so a run status sensor misses them.
@asset_sensor(asset_key=AssetKey(["espn", "games"]), job=dbt_job, default_status=DefaultSensorStatus.RUNNING)
def dbt_after_espn(context, asset_event):
    """dbt build after a download: the daily run, a UI backfill or `dagster asset materialize`."""
    return RunRequest(run_key=asset_event.run_id)  # one dbt run per download run, however many days it covered


defs = Definitions(
    assets=[espn, dbt_models],
    jobs=[espn_job, dbt_job],
    schedules=[espn_schedule],
    sensors=[dbt_after_espn],
    resources={"dbt": DbtCliResource(project_dir=dbt_project)},
)
