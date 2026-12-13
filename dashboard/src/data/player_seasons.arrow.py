from _warehouse import emit

# Regular season only (no Cup final), players who played. team = the last team of the season.
emit("""
with s as (
    select
        athlete_id, g.season, count(*) as games,
        sum(minutes) as minutes, sum(points) as points, sum(reb) as reb, sum(ast) as ast,
        sum(stl) as stl, sum(blk) as blk, sum(fgm) as fgm, sum(fga) as fga,
        sum(fg3m) as fg3m, sum(fg3a) as fg3a, sum(ftm) as ftm, sum(fta) as fta,
        arg_max(pg.team_id, pg.game_date) as team_id
    from fct_player_games pg
    join fct_games g using (game_id)
    where not pg.did_not_play and g.season_type = 2 and not g.is_cup_final
    group by all
)
select
    s.athlete_id, p.display_name as player, s.season::smallint as season, t.abbreviation as team, s.games::int as games,
    round(s.minutes / s.games, 1) as mpg, round(s.points / s.games, 1) as ppg,
    round(s.reb / s.games, 1) as rpg, round(s.ast / s.games, 1) as apg,
    round(s.stl / s.games, 1) as spg, round(s.blk / s.games, 1) as bpg,
    round(100 * s.fgm / nullif(s.fga, 0), 1) as fg_pct,
    round(100 * s.fg3m / nullif(s.fg3a, 0), 1) as fg3_pct,
    round(100 * s.ftm / nullif(s.fta, 0), 1) as ft_pct,
    s.points::int as points
from s
join dim_players p using (athlete_id)
join dim_teams t on t.team_id = s.team_id
order by s.season, s.points desc
""")
