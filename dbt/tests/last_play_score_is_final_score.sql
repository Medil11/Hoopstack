-- The running score on the last play should equal the final score. ESPN's play-by-play misses or keeps a cancelled
-- basket in about 0.5% of games (37 of 6,961 up to 2026-12-11; the box score always matches the final score):
-- warn and list them, fail only if it becomes common, e.g. plays out of order.
{{ config(warn_if='>0', error_if='>100') }}

with last_play as (
    select game_id, home_score, away_score
    from {{ ref('fct_plays') }}
    qualify row_number() over (partition by game_id order by game_seconds_elapsed desc, sequence_number desc) = 1
)

select g.game_id, g.home_score, l.home_score as play_home_score, g.away_score, l.away_score as play_away_score
from {{ ref('fct_games') }} g
join last_play l using (game_id)
where (g.home_score, g.away_score) != (l.home_score, l.away_score)
