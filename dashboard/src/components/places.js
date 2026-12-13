// ESPN birth country -> name in world-atlas countries-110m. Names that already match are not listed.
const ALIASES = {
  "USA": "United States of America",
  "United States": "United States of America",
  "Türkiye": "Turkey",
  "Turkiye": "Turkey",
  "Democratic Republic of the Congo": "Dem. Rep. Congo",
  "Democratic Republic of Congo": "Dem. Rep. Congo",
  "DR Congo": "Dem. Rep. Congo",
  "Congo DR": "Dem. Rep. Congo",
  "Republic of the Congo": "Congo",
  "Bosnia and Herzegovina": "Bosnia and Herz.",
  "Bosnia-Herzegovina": "Bosnia and Herz.",
  "Bosnia & Herzegovina": "Bosnia and Herz.",
  "Dominican Republic": "Dominican Rep.",
  "Central African Republic": "Central African Rep.",
  "South Sudan": "S. Sudan",
  "Czech Republic": "Czechia",
  "North Macedonia": "Macedonia",
  "Ivory Coast": "Côte d'Ivoire",
  "Cote d'Ivoire": "Côte d'Ivoire",
  "England": "United Kingdom",
  "Scotland": "United Kingdom",
  "Wales": "United Kingdom",
  "Great Britain": "United Kingdom",
  "Equatorial Guinea": "Eq. Guinea",
  "Trinidad & Tobago": "Trinidad and Tobago",
  "Eswatini": "eSwatini",
  "Korea": "South Korea",
  "Republic of Korea": "South Korea",
  "Bahamas, The": "Bahamas",
  "The Bahamas": "Bahamas"
};
// ESPN writes "Congo" for both: Kinshasa and Lubumbashi are DR Congo, Brazzaville the Republic of the Congo
const CONGO_REPUBLIC_CITIES = new Set(["Brazzaville", "Pointe-Noire"]);
export function atlasName(country, city) {
  if (country === "Congo") return CONGO_REPUBLIC_CITIES.has(city) ? "Congo" : "Dem. Rep. Congo";
  return country ? ALIASES[country] ?? country : null;
}

// Continent of birth, by world-atlas name. A country missing here shows as "Other".
const CONTINENTS = {
  "North America": [
    "United States of America", "Canada", "Mexico", "Bahamas", "Jamaica", "Haiti", "Dominican Rep.", "Puerto Rico", "Cuba",
    "Panama", "Costa Rica", "Honduras", "Guatemala", "Belize", "El Salvador", "Nicaragua", "Trinidad and Tobago",
    "U.S. Virgin Islands", "Saint Lucia", "Barbados", "Antigua and Barbuda", "Guadeloupe", "Martinique", "Saint Vincent and the Grenadines",
    "Cayman Islands", "British Virgin Islands"
  ],
  "South America": ["Brazil", "Argentina", "Uruguay", "Venezuela", "Colombia", "Chile", "Peru", "Ecuador", "Paraguay", "Bolivia", "Guyana", "Suriname"],
  "Europe": [
    "France", "Germany", "Serbia", "Spain", "Italy", "Greece", "Turkey", "Croatia", "Slovenia", "Lithuania", "Latvia", "Estonia",
    "Montenegro", "Bosnia and Herz.", "Macedonia", "Ukraine", "Russia", "Finland", "Sweden", "Norway", "Denmark", "Netherlands",
    "Belgium", "Switzerland", "Austria", "Czechia", "Slovakia", "Poland", "Hungary", "Romania", "Bulgaria", "Portugal",
    "United Kingdom", "Ireland", "Iceland", "Georgia", "Israel", "Belarus", "Albania", "Kosovo", "Luxembourg", "Cyprus", "Moldova", "Armenia",
    "Yugoslavia" // born before the 1990s break-up: not on today's map
  ],
  "Africa": [
    "Nigeria", "Cameroon", "Senegal", "Dem. Rep. Congo", "Congo", "S. Sudan", "Sudan", "Mali", "Egypt", "Angola", "Ghana",
    "Guinea", "Côte d'Ivoire", "Gabon", "Central African Rep.", "Tunisia", "Morocco", "Algeria", "Kenya", "Uganda", "Tanzania",
    "Rwanda", "Burundi", "Ethiopia", "South Africa", "Cape Verde", "Burkina Faso", "Benin", "Togo", "Liberia", "Sierra Leone",
    "Chad", "Niger", "Zimbabwe", "Zambia", "Mozambique", "Eq. Guinea", "Gambia"
  ],
  "Asia": ["China", "Japan", "South Korea", "Philippines", "Taiwan", "India", "Iran", "Lebanon", "Jordan", "Kazakhstan", "Indonesia", "Thailand", "Qatar", "Uzbekistan", "Mongolia"],
  "Oceania": ["Australia", "New Zealand", "Fiji", "Papua New Guinea", "Vanuatu", "Samoa", "Tonga", "Guam"]
};
const continent = new Map(Object.entries(CONTINENTS).flatMap(([c, list]) => list.map((n) => [n, c])));
export const continentOf = (country) => continent.get(country) ?? "Other";

// ESPN gives US states as postal codes; us-atlas names them in full
const STATES = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska",
  NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina",
  ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island",
  SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming"
};
export const stateName = (code) => STATES[code] ?? code;
