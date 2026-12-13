import time
import argparse

from database import get_admin_client
from processor import process_next_job
from packages.engine.deletion import recover_deletions


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--once",
        action="store_true",
        help="Process at most one pending job"
    )

    args = parser.parse_args()

    admin = get_admin_client()

    print("AI Meeting Copilot Worker started")

    try:

        while True:

            try:

                recover_deletions(admin)
                processed = process_next_job(admin)

                if args.once:

                    if not processed:

                        print("No pending jobs")

                    break

                if not processed:

                    time.sleep(5)

            except Exception as error:

                print(
                    "Worker error:",
                    type(error).__name__
                )

                if args.once:

                    raise

                time.sleep(5)

    except KeyboardInterrupt:

        print("Worker stopped")


if __name__ == "__main__":

    main()