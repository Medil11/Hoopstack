// Observable Framework: https://observablehq.com/framework/config
export default {
  title: "Hoopstack",
  head: '<link rel="icon" href="logo.svg" type="image/svg+xml">',
  root: "src",
  style: "style.css", // the default theme plus the shared dashboard styles
  pages: [
    {name: "Player leaders", path: "/players"},
    {name: "Player profile", path: "/player"},
    {name: "Teams", path: "/teams"},
    {name: "Game replay", path: "/replay"},
    {name: "Shot charts", path: "/shots"},
    {name: "Birthplaces", path: "/birthplaces"}
  ],
  // data loaders run on the Python that has duckdb: the project's virtual environment locally, setup-python in CI
  interpreters: {".py": [process.env.NBAWH_PYTHON ?? "python"]},
  footer: "Data from ESPN's public API, refreshed daily. Source: github.com/Medil11/Hoopstack."
};
