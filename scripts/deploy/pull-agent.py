#!/usr/bin/env python3
"""Pulls verified production releases from GitHub Actions and deploys atomically to /srv/apps/portfolio."""
import fcntl
import json
import logging
import os
from pathlib import Path
import re
import signal
import subprocess
import tarfile
import tempfile
import threading

REPO = os.environ.get("PORTFOLIO_REPO", "Esmail514/Esmail-Portfolio.githup.io")
BRANCH = os.environ.get("PORTFOLIO_BRANCH", "master")
WORKFLOW_FILE = os.environ.get("PORTFOLIO_WORKFLOW", "deploy.yml")
ARTIFACT_NAME = os.environ.get("PORTFOLIO_ARTIFACT", "portfolio-release")
APP_ROOT = Path(os.environ.get("PORTFOLIO_APP_ROOT", "/srv/apps/portfolio"))
POLL_SECONDS = int(os.environ.get("PORTFOLIO_POLL_SECONDS", "20"))
STOP = threading.Event()


def gh_api(path: str):
    result = subprocess.run(
        ["gh", "api", f"repos/{REPO}/{path}"],
        check=True,
        capture_output=True,
        text=True,
        timeout=30,
    )
    return json.loads(result.stdout)


def find_verified_run(head_sha: str, runs: list, jobs_for):
    if not re.fullmatch(r"[a-f0-9]{40}", head_sha):
        raise ValueError(f"Invalid revision SHA: {head_sha}")
    for run in runs:
        if (
            run.get("head_sha") != head_sha
            or run.get("head_branch") != BRANCH
            or run.get("event") not in ("push", "workflow_dispatch")
            or run.get("head_repository", {}).get("full_name") != REPO
        ):
            continue
        jobs = jobs_for(run["id"])
        if any(job.get("name") == "verify" and job.get("conclusion") == "success" for job in jobs):
            return run
    return None


def tick():
    head_sha = gh_api(f"git/ref/heads/{BRANCH}")["object"]["sha"]
    current = APP_ROOT / "current"
    if current.is_symlink() and current.resolve().name == head_sha:
        return

    runs = gh_api(f"actions/workflows/{WORKFLOW_FILE}/runs?branch={BRANCH}&per_page=5")["workflow_runs"]
    run = find_verified_run(
        head_sha,
        runs,
        lambda run_id: gh_api(f"actions/runs/{run_id}/jobs?filter=all")["jobs"],
    )
    if run is None:
        return

    run_key = f"{run['id']}:{run.get('run_attempt', 1)}"
    failed_marker = APP_ROOT / "failed-run"
    if failed_marker.exists() and failed_marker.read_text().strip() == run_key:
        return

    artifacts = gh_api(f"actions/runs/{run['id']}/artifacts")["artifacts"]
    if not any(item.get("name") == ARTIFACT_NAME and not item.get("expired") for item in artifacts):
        return

    logging.info("Deploying verified release %s from workflow run %s", head_sha, run["id"])
    with tempfile.TemporaryDirectory(prefix="portfolio-pull-") as temp_dir:
        subprocess.run(
            ["gh", "run", "download", str(run["id"]), "--repo", REPO, "--name", ARTIFACT_NAME, "--dir", temp_dir],
            check=True,
            timeout=120,
        )
        archive = Path(temp_dir) / "portfolio-release.tar.gz"
        with tarfile.open(archive, "r:gz") as bundle:
            member = next(m for m in bundle.getmembers() if m.name.lstrip("./") == "scripts/deploy/release.sh")
            release_script = Path(temp_dir) / "release.sh"
            release_script.write_bytes(bundle.extractfile(member).read())

        result = subprocess.run(["bash", str(release_script), head_sha, str(archive)], timeout=300)
        if result.returncode != 0:
            failed_marker.write_text(run_key)
            raise RuntimeError("Deployment failed and was rolled back.")

        failed_marker.unlink(missing_ok=True)
        logging.info("Production is now running verified release %s", head_sha)


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    APP_ROOT.mkdir(parents=True, exist_ok=True)
    with (APP_ROOT / "deployer.lock").open("w") as lock_file:
        fcntl.flock(lock_file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        for sig in (signal.SIGTERM, signal.SIGINT):
            signal.signal(sig, lambda *_: STOP.set())
        while not STOP.is_set():
            try:
                tick()
            except Exception as exc:
                logging.error("Deployer cycle error (%s): %s", type(exc).__name__, exc)
            STOP.wait(POLL_SECONDS)


if __name__ == "__main__":
    main()
