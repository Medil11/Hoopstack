"""Field goals binned into court hexagons: one row per (kind, id, season, hexagon). See _shots.py.

ESPN gives whole feet, so the warehouse groups by 1-ft cell, then each cell is mapped to its hexagon here.
"""

import math

import duckdb
from _shots import shots_by
from _warehouse import write

R = 1.5  # hexagon radius in feet; shots.md draws with the same value
DX, DY = R * math.sqrt(3), R * 1.5


def hexagon(x: float, y: float) -> tuple[int, int]:
    """The hexagon (i, j) holding point (x, y), rounded like d3-hexbin so shots.md finds the same centers."""
    py = y / DY
    pj = math.floor(py + 0.5)
    px = x / DX - (pj & 1) / 2
    pi = math.floor(px + 0.5)
    py1 = py - pj
    if abs(py1) * 3 > 1:
        px1 = px - pi
        pi2 = pi + (-1 if px < pi else 1) / 2
        pj2 = pj + (-1 if py < pj else 1)
        px2, py2 = px - pi2, py - pj2
        if px1 * px1 + py1 * py1 > px2 * px2 + py2 * py2:
            pi, pj = pi2 + (1 if pj & 1 else -1) / 2, pj2
    return int(pi), int(pj)


assert hexagon(0, 0) == (0, 0) and hexagon(DX, 0) == (1, 0) and hexagon(DX / 2, DY) == (0, 1)

shots = shots_by("x, y")
con = duckdb.connect()
con.execute("create table cells (x int, y int, i tinyint, j tinyint)")
con.executemany(
    "insert into cells values (?, ?, ?, ?)",
    [(x, y, *hexagon(x, y)) for x in range(-25, 26) for y in range(-6, 41)],
)
write(
    con.sql("""
    select kind::tinyint as kind, id::int as id, season::smallint as season, i, j,
        sum(fga)::int as fga, sum(fgm)::int as fgm
    from shots join cells using (x, y)
    group by all
    order by kind, id, season, j, i
    """).to_arrow_table()
)
