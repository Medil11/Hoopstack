-- Rows returned = failures: a team whose players' points do not add up to the final score.
select t.game_id, t.team_id, t.points, sum(p.points) as player_points
from {{ ref('fct_team_games') }} t
join {{ ref('fct_player_games') }} p using (game_id, team_id)
group by all
having coalesce(sum(p.points), 0) != t.points
