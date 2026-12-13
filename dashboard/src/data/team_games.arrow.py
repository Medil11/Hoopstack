from _warehouse import emit

emit("""
select tg.game_id, tg.game_date::varchar as game_date, tg.season::smallint as season, g.season_type_name as season_type, g.is_cup_final,
    t.abbreviation as team, t.name as team_name, t.conference, t.division, o.abbreviation as opponent,
    tg.is_home, tg.points, tg.opponent_points, tg.is_win,
    tg.fgm, tg.fga, tg.fg3m, tg.fg3a, tg.ftm, tg.fta, tg.reb, tg.ast, tg.tov
from fct_team_games tg
join fct_games g using (game_id)
join dim_teams t on t.team_id = tg.team_id
join dim_teams o on o.team_id = tg.opponent_team_id
order by tg.game_date, tg.game_id
""")
