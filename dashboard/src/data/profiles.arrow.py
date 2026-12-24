from _warehouse import emit

# One row per player: the bio on the player page. team = the team of the player's latest game.
emit("""
select
    p.athlete_id::int as id, p.display_name as name, p.position, p.jersey, t.abbreviation as team, t.name as team_name,
    p.last_game_date::varchar as last_game, p.birth_date::varchar as birth_date, p.height_in::smallint as height_in,
    p.weight_lb::smallint as weight_lb, p.draft_year::smallint as draft_year, p.draft_round::tinyint as draft_round,
    p.draft_pick::smallint as draft_pick, p.birth_city, p.birth_state, p.birth_country
from dim_players p
left join dim_teams t on t.team_id = p.latest_team_id
order by p.display_name
""")
