"""Keep data/ in a private Hugging Face dataset: the durable copy of the raw JSON and Parquet files.

python -m nbawh.hub push 2026-12-10 2026-12-12   upload those days' raw and Parquet files and the player bios, in one commit
python -m nbawh.hub push --all                   first upload of everything, one commit per year
python -m nbawh.hub pull                         download the Parquet files data/ does not have yet

The dataset is NBAWH_HF_DATASET (e.g. user/nba-espn); the token comes from HF_TOKEN or `hf auth login`.
"""

import argparse
import os
from datetime import date, timedelta

from huggingface_hub import snapshot_download, upload_folder

REPO_TYPE = "dataset"
ATHLETES = [
    "raw/athletes/*",
    "parquet/athletes/*",
    "parquet/birth_places/*",
]  # bios, birthplace coordinates: sent every push


def day_patterns(day: date) -> list[str]:
    return [f"raw/scoreboard/date={day}.json.gz", f"raw/summary/date={day}/*", f"parquet/*/date={day}/*"]


def push(repo: str, root: str, days: list[date], message: str) -> None:
    patterns = [p for d in days for p in day_patterns(d)] + ATHLETES
    upload_folder(repo_id=repo, repo_type=REPO_TYPE, folder_path=root, allow_patterns=patterns, commit_message=message)


def push_all(repo: str, root: str) -> None:
    years = sorted({p.split("date=")[1][:4] for p in os.listdir(f"{root}/raw/scoreboard") if "date=" in p})
    for y in years:  # one commit per year (~3,000 files): smaller commits than one of 15,000
        patterns = [f"raw/scoreboard/date={y}-*", f"raw/summary/date={y}-*/*", f"parquet/*/date={y}-*/*"]
        upload_folder(
            repo_id=repo, repo_type=REPO_TYPE, folder_path=root, allow_patterns=patterns, commit_message=f"backfill {y}"
        )
        print(y, "uploaded")
    upload_folder(
        repo_id=repo, repo_type=REPO_TYPE, folder_path=root, allow_patterns=ATHLETES, commit_message="player bios"
    )


def pull(repo: str, root: str) -> None:
    # files already in root with the same content are kept: with a cached data/ only new days are downloaded
    snapshot_download(repo_id=repo, repo_type=REPO_TYPE, local_dir=root, allow_patterns=["parquet/**"])


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("action", choices=["push", "pull"])
    ap.add_argument("start", type=date.fromisoformat, nargs="?")
    ap.add_argument("end", type=date.fromisoformat, nargs="?")
    ap.add_argument("--all", action="store_true", help="push: every file in data/")
    ap.add_argument("--root", default="data")
    args = ap.parse_args()
    if args.action == "push" and not (args.all or args.start):
        ap.error("push needs a start date or --all")
    repo = os.environ["NBAWH_HF_DATASET"]
    if args.action == "pull":
        pull(repo, args.root)
    elif args.all:
        push_all(repo, args.root)
    else:
        days = [args.start + timedelta(n) for n in range(((args.end or args.start) - args.start).days + 1)]
        push(repo, args.root, days, f"days {days[0]} to {days[-1]}")


if __name__ == "__main__":
    main()
