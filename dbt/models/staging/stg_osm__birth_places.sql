-- One row per birthplace text ("Akron, OH, USA"). lat/lon are null where OpenStreetMap found nothing.
select
    place,
    lat::double as lat,
    lon::double as lon,
    osm_name
from {{ source('osm', 'birth_places') }}
