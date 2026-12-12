select game_id
from {{ ref('fct_team_games') }}
group by game_id
having count(*) != 2 or count(*) filter (where is_win) != 1
