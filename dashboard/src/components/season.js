// season 2026 is 2025-26: ESPN names a season after the year it ends
export const seasonLabel = (season) => `${season - 1}-${String(season).slice(2)}`;
// the word set huge in a page's hero: "2025–26", or the whole span "2021–27" when no season is picked
export const giantSeason = (season, all = []) =>
  season ? seasonLabel(season).replace("-", "–") : `${Math.min(...all) - 1}–${String(Math.max(...all)).slice(2)}`;
