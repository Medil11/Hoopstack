-- One row per player per game, including players who did not play (stats null).
select
    p.game_id,
    p.athlete_id,
    p.team_id,
    g.game_date,
    g.season,
    g.season_type,
    p.* exclude (game_id, athlete_id, team_id, game_date, display_name, short_name, jersey, position)
from {{ ref('stg_espn__player_box') }} p
join {{ ref('fct_games') }} g using (game_id)
