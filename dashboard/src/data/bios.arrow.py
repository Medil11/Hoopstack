from _warehouse import emit

# One row per player and regular season (no Cup final), with the bio: birthplace, height, draft. team = last team that season.
emit("""
select
    pg.athlete_id, p.display_name as player, g.season::smallint as season,
    arg_max(t.abbreviation, pg.game_date) as team,
    count(*)::int as games, count(*) filter (where pg.starter)::int as starts,
    sum(pg.minutes)::int as minutes, sum(pg.points)::int as points,
    p.birth_city, p.birth_state, p.birth_country, p.birth_lat, p.birth_lon, p.height_in, p.draft_year, p.draft_pick,
    p.birth_country is null and p.draft_year is null as no_bio  -- ESPN has no bio for this player
from fct_player_games pg
join fct_games g using (game_id)
join dim_players p using (athlete_id)
join dim_teams t on t.team_id = pg.team_id
where not pg.did_not_play and g.season_type = 2 and not g.is_cup_final
group by all
order by season, points desc
""")
