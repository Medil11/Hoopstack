from _shots import shots_by
from _warehouse import write

# Field goals per (kind, id, season, zone); zones: 1 restricted area, 2 paint, 3 mid-range, 4 corner 3, 5 above the break 3.
write(shots_by("zone").sort_by([("kind", "ascending"), ("id", "ascending"), ("season", "ascending")]))
