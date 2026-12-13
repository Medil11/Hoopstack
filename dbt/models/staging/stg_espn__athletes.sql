-- Player bios. birth_state: US state or Canadian province code. birth_country as ESPN writes it ("USA").
select
    athlete_id,
    birth_city,
    birth_state,
    birth_country,
    citizenship,
    left(birth_date::varchar, 10)::date as birth_date,  -- "1988-03-14T08:00Z": midnight US time, the date is the birthday
    height_in::double as height_in,
    weight_lb::double as weight_lb,
    draft_year::int as draft_year,
    draft_round::int as draft_round,
    draft_pick::int as draft_pick
from {{ source('espn', 'athletes') }}
