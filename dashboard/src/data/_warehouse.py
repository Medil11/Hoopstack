"""Shared by the data loaders: run one query on the warehouse, write the result to stdout as Parquet.

NBAWH_WAREHOUSE is md:nba in the daily build (MotherDuck); by default, the local data/nba.duckdb.
"""

import os
import sys
from pathlib import Path

import duckdb
import pyarrow.parquet as pq

LOCAL = Path(__file__).parents[3] / "data" / "nba.duckdb"


def emit(query: str) -> None:
    target = os.environ.get("NBAWH_WAREHOUSE", str(LOCAL))
    con = duckdb.connect(target, read_only=not target.startswith("md:"))
    pq.write_table(con.sql(query).to_arrow_table(), sys.stdout.buffer)
