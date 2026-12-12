"""python -m nbawh 2021-10-25 [2021-10-31] [--root data] [--force]: land then flatten each day."""

import argparse
from datetime import date, timedelta

from nbawh.espn import Espn
from nbawh.flatten import flatten_day
from nbawh.land import land_day


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("start", type=date.fromisoformat)
    ap.add_argument("end", type=date.fromisoformat, nargs="?")
    ap.add_argument("--root", default="data", help="local folder or fsspec URL (e.g. s3://bucket/nba)")
    ap.add_argument("--force", action="store_true", help="re-fetch summaries already landed")
    args = ap.parse_args()
    client, day = Espn(), args.start
    while day <= (args.end or args.start):
        ids = land_day(client, args.root, day, force=args.force)
        print(day, f"{len(ids)} games", flatten_day(args.root, day) if ids else "")
        day += timedelta(days=1)


if __name__ == "__main__":
    main()
