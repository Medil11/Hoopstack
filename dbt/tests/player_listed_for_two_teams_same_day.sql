-- A player cannot play for two teams on one day. ESPN does list a few (2 up to 2026-12-11, both just after a trade):
-- warn and list them, fail if it becomes common.
{{ config(warn_if='>0', error_if='>20') }}

select athlete_id, game_date, list(team_id order by team_id) as team_ids, list(game_id order by game_id) as game_ids
from {{ ref('fct_player_games') }}
group by athlete_id, game_date
having count(*) > 1
