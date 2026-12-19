from _warehouse import emit

# Every player's name, for pages that ship player ids.
emit("select athlete_id::int as id, display_name as name from dim_players order by id")
