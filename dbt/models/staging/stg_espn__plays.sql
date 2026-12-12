with plays as (
    select
        *,
        -- "11:42" above one minute, "0.4" (seconds) under it
        case when clock like '%:%'
            then split_part(clock, ':', 1)::int * 60 + split_part(clock, ':', 2)::double
            else clock::double
        end as clock_seconds
    from {{ source('espn', 'plays') }}
)

select
    game_id,
    play_id,
    sequence_number::int as sequence_number,
    period,
    clock_seconds,
    -- regulation periods last 12 minutes, overtimes 5
    case when period <= 4
        then (period - 1) * 720 + 720 - clock_seconds
        else 2880 + (period - 5) * 300 + 300 - clock_seconds
    end as game_seconds_elapsed,
    type_id,
    replace(type_text, chr(10), ' ') as type_text,  -- a few types have a line break: "Bad Pass\nTurnover"
    "text" as description,
    home_score,
    away_score,
    scoring_play,
    case when scoring_play then score_value else 0 end as points,  -- pointsAttempted is wrong on some 2021-22 threes
    shooting_play,
    team_id,
    athlete_ids[1] as athlete_id,  -- shooter, fouler, rebounder...
    athlete_ids[2] as second_athlete_id,  -- assister on made shots, fouled player on fouls
    athlete_ids,
    case when coord_x > -1000000 then coord_x end as coord_x,  -- free throws and non-shots carry a -2147483xx sentinel
    case when coord_y > -1000000 then coord_y end as coord_y,
    wallclock::timestamptz at time zone 'UTC' as wallclock_utc,
    "date" as game_date,
    _loaded_at  -- when flatten wrote the day: drives the incremental facts
from plays
