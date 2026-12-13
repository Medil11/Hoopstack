"""ESPN's public, unofficial NBA API: the endpoints the warehouse needs. Facts: docs/espn-payload.md."""

import time

import requests

BASE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba"
CORE = "https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba"  # player bios
RETRY = {429, 500, 502, 503, 504}


class Espn:
    def __init__(self, pause: float = 1.0, retries: int = 3):
        self.pause, self.retries = pause, retries
        self.session = requests.Session()
        self.session.headers["User-Agent"] = "nba-data-warehouse (personal learning project)"

    def get(self, endpoint: str, **params) -> bytes:
        """Raw response body, so the landed file is exactly what ESPN sent."""
        for attempt in range(self.retries):
            time.sleep(self.pause)  # at most one request per `pause` seconds
            last = attempt == self.retries - 1
            try:
                url = endpoint if endpoint.startswith("https://") else f"{BASE}/{endpoint}"
                r = self.session.get(url, params=params, timeout=30)
            except (requests.ConnectionError, requests.Timeout):
                if last:
                    raise
            else:
                if r.status_code == 200:
                    return r.content
                if r.status_code not in RETRY or last:
                    r.raise_for_status()
            time.sleep(5 * 2**attempt)
        raise AssertionError("unreachable")

    def scoreboard(self, day) -> bytes:
        return self.get("scoreboard", dates=f"{day:%Y%m%d}")

    def summary(self, event_id: str) -> bytes:
        return self.get("summary", event=event_id)

    def athlete(self, athlete_id: str) -> bytes:
        return self.get(f"{CORE}/athletes/{athlete_id}")
