from _warehouse import emit

# Who the shot chart can show: teams, and players with 250+ located shots (same rule as shots.arrow.py).
emit("""
with shots as (
    select athlete_id, count(*) as fga, arg_max(team_id, game_date) as team_id
    from fct_plays
    where shooting_play and coord_x is not null and coord_y - 1 <= 40
    group by 1
    having count(*) >= 250  -- _shots.MIN_SHOTS
)
select 2::tinyint as kind, s.athlete_id::int as id, p.display_name as name, t.abbreviation as team, s.fga
from shots s
join dim_players p using (athlete_id)
left join dim_teams t on t.team_id = s.team_id
union all
select 1::tinyint, t.team_id::int, t.name, t.abbreviation, null
from dim_teams t
order by kind desc, fga desc nulls last, name
""")
