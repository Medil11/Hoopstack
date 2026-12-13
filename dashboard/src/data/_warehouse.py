"""Shared by the data loaders: run a query on the warehouse, write the result to stdout as an Arrow IPC stream.

Arrow, not Parquet: GitHub Pages gzips files, which breaks DuckDB-WASM's byte-range reads of Parquet;
Framework downloads .arrow files whole.

NBAWH_WAREHOUSE is md:nba in the daily build (MotherDuck); by default, the local data/nba.duckdb.
"""

import os
import sys
from pathlib import Path

import duckdb
import pyarrow as pa

LOCAL = Path(__file__).parents[3] / "data" / "nba.duckdb"


def query(sql: str) -> pa.Table:
    target = os.environ.get("NBAWH_WAREHOUSE", str(LOCAL))
    con = duckdb.connect(target, read_only=not target.startswith("md:"))
    return con.sql(sql).to_arrow_table()


def write(table: pa.Table) -> None:
    with pa.ipc.new_stream(sys.stdout.buffer, table.schema) as out:
        out.write_table(table)


def emit(sql: str) -> None:
    write(query(sql))
