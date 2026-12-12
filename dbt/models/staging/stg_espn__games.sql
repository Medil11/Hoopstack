select
    game_id,
    "date" as game_date,  -- US date ESPN files the game under
    start_utc::timestamptz at time zone 'UTC' as start_at_utc,
    season_year as season,  -- year the season ends: 2022 = 2021-22
    season_type,
    headline,
    status,
    neutral_site,
    periods,
    home_team_id,
    away_team_id,
    home_score::int as home_score,
    away_score::int as away_score,
    attendance,
    venue_id
from {{ source('espn', 'games') }}
