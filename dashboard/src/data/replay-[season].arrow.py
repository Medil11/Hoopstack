"""Every shot, free throw, rebound, turnover and shooting foul of one season, for the Game replay page: replay-2027.arrow is 2026-27.

ESPN lists some plays out of order, so its running score jumps back and forth. The page adds up the points
itself, in game-clock order; that gives the official final score in all but a few games a season.
Other fouls are left out: ESPN gives their spot from the nearest hoop, without saying which one.
"""

import argparse

import pyarrow as pa
from _warehouse import query, write

parser = argparse.ArgumentParser()
parser.add_argument("--season", type=int, required=True)
season = parser.parse_args().season

table = query(f"""
select
    p.game_id::int as game_id,
    (p.game_seconds_elapsed * 10)::usmallint as t,  -- tenths of a second since tip-off
    case when p.type_text like 'Free Throw%' then 1 when p.shooting_play then 0 when p.type_text = 'Shooting Foul' then 3
        when p.type_text in ('Defensive Rebound', 'Offensive Rebound') then 4 else 2 end::tinyint as kind,
    p.points::tinyint as points,
    p.team_id = g.home_team_id as home,
    p.coord_x::tinyint as x, p.coord_y::tinyint as y,  -- feet; the hoop the team attacks is at (25, 1)
    try_cast(regexp_extract(p.description, '(\\d+)-foot', 1) as tinyint) as feet,
    p.type_text as type,
    p.athlete_id::int as athlete_id,
    p.second_athlete_id::int as second_id  -- passer on a made shot, blocker on a miss, stealer on a turnover
from fct_plays p
join fct_games g using (game_id)
where p.season = {season} and p.team_id in (g.home_team_id, g.away_team_id)
    and (
        (p.shooting_play and (p.coord_x is not null or p.type_text like 'Free Throw%'))
        or (p.scoring_play and p.points > 0)  -- whatever its type, a basket counts
        or (p.type_text in ('Defensive Rebound', 'Offensive Rebound') and p.athlete_id is not null)  -- not the team's own
        or (p.coord_x is not null and (p.type_text = 'Shooting Foul' or p.type_text = 'Traveling' or (p.type_text like '%Turnover' and p.type_text <> 'No Turnover')))
    )
order by p.game_id::int, p.game_seconds_elapsed, p.period, p.sequence_number
""")
# each label and player id once, then a 2-byte number per play
for name in ("type", "athlete_id", "second_id"):
    column = table[name].combine_chunks().dictionary_encode()
    column = pa.DictionaryArray.from_arrays(column.indices.cast(pa.int16()), column.dictionary)
    table = table.set_column(table.schema.get_field_index(name), name, column)
write(table)
