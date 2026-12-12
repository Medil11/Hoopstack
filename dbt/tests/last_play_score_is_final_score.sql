-- The running score on the last play must equal the final score.
with last_play as (
    select game_id, home_score, away_score
    from {{ ref('fct_plays') }}
    qualify row_number() over (partition by game_id order by game_seconds_elapsed desc, sequence_number desc) = 1
)

select g.game_id, g.home_score, l.home_score as play_home_score, g.away_score, l.away_score as play_away_score
from {{ ref('fct_games') }} g
join last_play l using (game_id)
where (g.home_score, g.away_score) != (l.home_score, l.away_score)
