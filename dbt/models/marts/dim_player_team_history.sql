-- SCD type 2: one row per stint of a player with a team, rebuilt from the box scores.
-- A dbt snapshot would record when we noticed a change, so a 5-season backfill would have no history;
-- box scores say when it happened. Inactive (did not play) rows count: they show the roster.
with player_days as (
    -- ESPN sometimes lists a player for two teams on one day (stale roster after a trade): keep the game he played most
    select athlete_id, team_id, game_date, game_id
    from {{ ref('fct_player_games') }}
    qualify row_number() over (
        partition by athlete_id, game_date order by did_not_play, minutes desc nulls last, game_id
    ) = 1
),

games as (
    select
        *,
        coalesce(team_id != lag(team_id) over (partition by athlete_id order by game_date, game_id), true) as is_new_stint
    from player_days
),

stints as (
    select
        *,
        sum(is_new_stint::int) over (
            partition by athlete_id order by game_date, game_id rows between unbounded preceding and current row
        ) as stint_number
    from games
)

select
    athlete_id,
    stint_number,
    team_id,
    min(game_date) as valid_from,  -- first game listed with the team, not the trade date
    -- exclusive end: the next stint's first game. Null = still with the team as far as the box scores know.
    lead(min(game_date)) over (partition by athlete_id order by stint_number) as valid_to,
    lead(min(game_date)) over (partition by athlete_id order by stint_number) is null as is_current,
    max(game_date) as last_game_date,
    count(*) as games_listed
from stints
group by athlete_id, stint_number, team_id
