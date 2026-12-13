"""Field goals with a court spot, shared by shots.arrow.py and zones.arrow.py.

Coordinates are feet with the hoop at (0, 0) (ESPN's x - 25, y - 1). Heaves past 40 ft are left out.
kind 0 = whole league (id 0), 1 = team, 2 = player with 250+ such shots.
"""

from _warehouse import query

MIN_SHOTS = 250

SHOTS = f"""
with s as (
    select
        athlete_id, team_id, season, coord_x - 25 as x, coord_y - 1 as y, scoring_play as made,
        case when scoring_play then points else 0 end as pts,
        -- made shots carry their value; ESPN leaves "three point" off some misses, so fall back to the spot
        case when scoring_play then points = 3
             else description ilike '%three point%'
                  or (coord_x - 25) ^ 2 + (coord_y - 1) ^ 2 >= 24 ^ 2
                  or (abs(coord_x - 25) >= 22 and coord_y - 1 <= 9) end as is3
    from fct_plays
    where shooting_play and coord_x is not null and coord_y - 1 <= 40
),
z as (
    select *, case
        when is3 and abs(x) >= 21 and y <= 9 then 4   -- corner 3
        when is3 then 5                               -- above the break 3
        when x * x + y * y <= 16 then 1               -- restricted area (4 ft)
        when abs(x) <= 8 and y <= 14 then 2           -- paint, outside the restricted area
        else 3 end as zone                            -- mid-range
    from s
),
players as (select athlete_id from z group by 1 having count(*) >= {MIN_SHOTS})
"""


def shots_by(cols: str):
    """FGA, FGM and points per (kind, id, season, <cols>), for the league, each team and each player."""
    agg = "count(*) as fga, count_if(made) as fgm, sum(pts) as pts"
    return query(f"""{SHOTS}
    select kind::tinyint as kind, id::int as id, season::smallint as season, {cols},
        fga::int as fga, fgm::int as fgm, pts::int as pts
    from (
        select 0 as kind, 0 as id, season, {cols}, {agg} from z group by all
        union all
        select 1, team_id::int, season, {cols}, {agg} from z group by all
        union all
        select 2, athlete_id::int, season, {cols}, {agg} from z semi join players using (athlete_id) group by all
    )
    """)
