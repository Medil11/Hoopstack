from _warehouse import emit

emit("""
select g.game_id, g.game_date::varchar as game_date, g.season::smallint as season, g.season_type_name as season_type, g.is_cup_final, g.periods::smallint as periods,
    h.abbreviation as home, g.home_score, a.abbreviation as away, g.away_score, w.abbreviation as winner
from fct_games g
join dim_teams h on h.team_id = g.home_team_id
join dim_teams a on a.team_id = g.away_team_id
join dim_teams w on w.team_id = g.winner_team_id
order by g.start_at_utc
""")
