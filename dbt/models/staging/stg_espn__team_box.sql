-- leadChanges and leadPercentage are left out: ESPN only has them from 2026-27.
select
    game_id,
    team_id,
    team_abbr,
    home_away,
    split_part("fieldGoalsMade-fieldGoalsAttempted", '-', 1)::int as fgm,
    split_part("fieldGoalsMade-fieldGoalsAttempted", '-', 2)::int as fga,
    split_part("threePointFieldGoalsMade-threePointFieldGoalsAttempted", '-', 1)::int as fg3m,
    split_part("threePointFieldGoalsMade-threePointFieldGoalsAttempted", '-', 2)::int as fg3a,
    split_part("freeThrowsMade-freeThrowsAttempted", '-', 1)::int as ftm,
    split_part("freeThrowsMade-freeThrowsAttempted", '-', 2)::int as fta,
    "offensiveRebounds"::int as oreb,
    "defensiveRebounds"::int as dreb,
    "totalRebounds"::int as reb,
    assists::int as ast,
    steals::int as stl,
    blocks::int as blk,
    "totalTurnovers"::int as tov,  -- includes team turnovers (shot clock, 8 seconds)
    fouls::int as pf,
    "technicalFouls"::int as tech_fouls,
    "flagrantFouls"::int as flagrant_fouls,
    "turnoverPoints"::int as points_off_turnovers,
    "fastBreakPoints"::int as fast_break_points,
    "pointsInPaint"::int as points_in_paint,
    "largestLead"::int as largest_lead
from {{ source('espn', 'team_box') }}
