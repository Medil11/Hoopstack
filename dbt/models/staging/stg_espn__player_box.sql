-- Stats are null for players who did not play.
select
    game_id,
    team_id,
    athlete_id,
    display_name,
    short_name,
    jersey,
    position,
    starter,
    did_not_play,
    case when did_not_play then reason end as dnp_reason,  -- ESPN fills reason for players who played too
    ejected,
    case when minutes = '--' then 0 else minutes::int end as minutes,  -- "--": on the floor for seconds only
    points::int as points,
    split_part("fieldGoalsMade-fieldGoalsAttempted", '-', 1)::int as fgm,
    split_part("fieldGoalsMade-fieldGoalsAttempted", '-', 2)::int as fga,
    split_part("threePointFieldGoalsMade-threePointFieldGoalsAttempted", '-', 1)::int as fg3m,
    split_part("threePointFieldGoalsMade-threePointFieldGoalsAttempted", '-', 2)::int as fg3a,
    split_part("freeThrowsMade-freeThrowsAttempted", '-', 1)::int as ftm,
    split_part("freeThrowsMade-freeThrowsAttempted", '-', 2)::int as fta,
    "offensiveRebounds"::int as oreb,
    "defensiveRebounds"::int as dreb,
    rebounds::int as reb,
    assists::int as ast,
    steals::int as stl,
    blocks::int as blk,
    turnovers::int as tov,
    fouls::int as pf,
    "plusMinus"::int as plus_minus,
    "date" as game_date,
    _loaded_at  -- when flatten wrote the day: drives the incremental facts
from {{ source('espn', 'player_box') }}
