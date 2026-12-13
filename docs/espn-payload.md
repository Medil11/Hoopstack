# ESPN payload facts

Checked on the real API on 2026-12-12, on games from 2021-22 (regular season), 2023 (playoffs), 2024 (play-in),
the 2023 NBA Cup final, the 2022 All-Star game and 2026-27. Base URL:
`https://site.api.espn.com/apis/site/v2/sports/basketball/nba`. Unofficial and undocumented: it can change
without notice, which is why every response is landed untouched before anything is parsed.

## Endpoints

| Endpoint | Use | Size |
|---|---|---|
| `scoreboard?dates=YYYYMMDD` | The day's games, status, notes (headline) | ~10–100 KB |
| `summary?event=<id>` | Box score, play-by-play, header, game info | ~350–470 KB per game |

## Facts the models rely on

- **Dates.** `dates=` is the US calendar date of the games; `event.date` is UTC (`2023-05-30T00:30Z` for a
  game listed on 2023-05-29). Partitions use the scoreboard date.
- **Season.** `season.year` is the year the season ends (2022 = 2021-22). `season.type`: 1 preseason,
  2 regular season, 3 playoffs, 5 play-in.
- **Games that are not real games.** The All-Star game is `season.type = 2` with teams like `DUR` and `LEB`:
  filter it by keeping only the 30 franchise team ids. The NBA Cup final is also type 2, although it does not count
  in the standings: headline `NBA In-Season Tournament Championship` in 2023, `NBA Cup Championship` since 2024.
  All-Star games since 2025 also have "Championship" in their headline: match the Cup headlines exactly.
- **Schema is stable from 2021 to 2026.** Additions only: team stats gained `leadChanges` and `leadPercentage`
  in 2026-27. Parquet files are read with `union_by_name`.
- **Player stats** are strings in an array, aligned with `statistics[0].keys`
  (`minutes`, `points`, `fieldGoalsMade-fieldGoalsAttempted`, ..., `plusMinus`). Made-attempted pairs are
  `"14-28"`, plus-minus is `"+22"`. There is always one statistics block per team.
- **Did not play.** `didNotPlay: true` and `stats: []`. `reason` (e.g. `COACH'S DECISION`) is also filled for
  players who played: trust it only when `didNotPlay` is true.
- **Minutes `--`.** A player on the floor for a few seconds has `minutes = "--"` and zeros elsewhere (301 rows in
  5 seasons). It is the only non-numeric stat value.
- **Same player, two teams, one day.** 2 cases up to 2026-12-11, both right after a trade: the old team still lists
  him. Team history keeps the game he played most that day.
- **Plays.** `id` is unique (24,053 of 24,053 on the test week). `participants[0]` is the shooter,
  `participants[1]` the assist (up to 3). Free throws carry a `-214748340` sentinel in `coordinate`.
  `pointsAttempted` is 0 on some made threes in 2021-22: use `scoreValue` and the text instead.
  `sequenceNumber` is not game order: plays added later (reviews, corrections) get higher numbers although
  they happened earlier (5 of 50 games on the test week). Order by period and clock, then `sequenceNumber`.
- **Encoding.** Responses are UTF-8 and contain non-ASCII characters: always decode as UTF-8 (Windows defaults to cp1252).
- **Play-by-play score.** In 37 of 6,961 games (0.5%) the running score on the last play is not the final score:
  a basket missing or kept after being cancelled. The header score and the box score always agree: use them for
  totals, the plays for sequences.
- **Check.** Player points add up to the final score in every game from 2021-10-19 to 2026-12-11 (6,961 of 6,961).
  Per season: 1,230 regular-season games (+1 Cup final from 2023-24), 6 play-in, 82–87 playoff games.
