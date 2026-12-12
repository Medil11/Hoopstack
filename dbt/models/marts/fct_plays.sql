{{ config(materialized="incremental", unique_key="game_id", incremental_strategy="delete+insert") }}
-- Incremental: only days flattened since the last run are read; their games are deleted then re-inserted,
-- so a re-run day (--force, late stat corrections) or a backfill in any order replaces its rows.
-- One row per play-by-play event.
select
    p.* exclude (game_date),
    g.game_date,
    g.season,
    g.season_type
from {{ ref('stg_espn__plays') }} p
join {{ ref('fct_games') }} g using (game_id)
{% if is_incremental() %}
where p._loaded_at > (select max(_loaded_at) from {{ this }})
{% endif %}
