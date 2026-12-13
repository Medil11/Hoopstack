-- Latest known name, jersey and position per player, with the bio (birthplace, size, draft) when ESPN has one.
with latest as (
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
)
select
    latest.*,
    a.birth_city,
    a.birth_state,
    a.birth_country,
    a.birth_date,
    a.height_in,
    a.weight_lb,
    a.draft_year,
    a.draft_round,
    a.draft_pick
from latest
left join {{ ref('stg_espn__athletes') }} a using (athlete_id)
