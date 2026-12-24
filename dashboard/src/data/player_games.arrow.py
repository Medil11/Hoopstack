from _warehouse import emit

# Every game a player played (regular season, play-in, playoffs), for the player page. Date, opponent and score come from games.arrow.
emit("""
select
    pg.athlete_id::int as athlete_id, pg.game_id::int as game_id, pg.team_id = g.home_team_id as home, pg.starter,
    pg.minutes::tinyint as min, pg.points::tinyint as pts, pg.reb::tinyint as reb, pg.ast::tinyint as ast,
    pg.stl::tinyint as stl, pg.blk::tinyint as blk, pg.tov::tinyint as tov,
    pg.fgm::tinyint as fgm, pg.fga::tinyint as fga, pg.fg3m::tinyint as fg3m, pg.fg3a::tinyint as fg3a,
    pg.ftm::tinyint as ftm, pg.fta::tinyint as fta, pg.plus_minus::tinyint as pm
from fct_player_games pg
join fct_games g using (game_id)
where not pg.did_not_play
order by athlete_id, g.start_at_utc
""")
