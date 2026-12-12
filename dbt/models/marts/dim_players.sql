-- Latest known name, jersey and position per player. Team history (SCD type 2) comes in phase 3.
select
    athlete_id,
    display_name,
    short_name,
    jersey,
    position,
    team_id as latest_team_id,
    game_date as last_game_date
from {{ ref('stg_espn__player_box') }}
where game_id in (select game_id from {{ ref('fct_games') }})
qualify row_number() over (partition by athlete_id order by game_date desc, game_id desc) = 1
