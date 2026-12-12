-- One row per real NBA game: preseason and games with a non-franchise team (All-Star) are left out.
select
    game_id,
    game_date,
    start_at_utc,
    season,
    season_type,
    case season_type when 2 then 'Regular Season' when 3 then 'Playoffs' when 5 then 'Play-In' end as season_type_name,
    -- the Cup final is filed as a regular-season game but does not count in the standings
    -- shortcut: matched on the headline ("NBA Cup Championship"), check it when backfilling 2023-24 and 2024-25
    coalesce(season_type = 2 and headline ilike '%championship%', false) as is_cup_final,
    headline,
    neutral_site,
    periods,
    periods > 4 as is_overtime,
    home_team_id,
    away_team_id,
    home_score,
    away_score,
    case when home_score > away_score then home_team_id else away_team_id end as winner_team_id,
    attendance,
    venue_id
from {{ ref('stg_espn__games') }}
where season_type in (2, 3, 5)
    and home_team_id in (select team_id from {{ ref('dim_teams') }})
    and away_team_id in (select team_id from {{ ref('dim_teams') }})
