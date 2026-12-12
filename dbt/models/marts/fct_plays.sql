-- One row per play-by-play event.
select
    p.* exclude (game_date),
    g.game_date,
    g.season,
    g.season_type
from {{ ref('stg_espn__plays') }} p
join {{ ref('fct_games') }} g using (game_id)
