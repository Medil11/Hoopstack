-- Every player game must fall in exactly one stint, and that stint must be with the same team.
-- Days where ESPN lists the player for two teams are left out: see player_listed_for_two_teams_same_day.
select p.game_id, p.athlete_id, p.team_id, count(h.athlete_id) as stints
from {{ ref('fct_player_games') }} p
left join {{ ref('dim_player_team_history') }} h
    on h.athlete_id = p.athlete_id
    and p.game_date >= h.valid_from
    and (p.game_date < h.valid_to or h.valid_to is null)
where (p.athlete_id, p.game_date) not in (
    select (athlete_id, game_date) from {{ ref('fct_player_games') }} group by all having count(*) > 1
)
group by all
having count(h.athlete_id) != 1 or count(*) filter (where h.team_id = p.team_id) != 1
