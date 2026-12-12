-- One row per team per game.
select
    b.game_id,
    b.team_id,
    g.game_date,
    g.season,
    g.season_type,
    b.home_away = 'home' as is_home,
    case when b.home_away = 'home' then g.away_team_id else g.home_team_id end as opponent_team_id,
    case when b.home_away = 'home' then g.home_score else g.away_score end as points,
    case when b.home_away = 'home' then g.away_score else g.home_score end as opponent_points,
    g.winner_team_id = b.team_id as is_win,
    b.* exclude (game_id, team_id, team_abbr, home_away)
from {{ ref('stg_espn__team_box') }} b
join {{ ref('fct_games') }} g using (game_id)
