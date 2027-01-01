#!/usr/bin/env python3
"""Pulls verified production releases from GitHub Actions and deploys atomically to /srv/apps/portfolio."""
import fcntl
import json
import logging
import os
from pathlib import Path, PurePosixPath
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
RELEASE_SCRIPT = Path(os.environ.get("PORTFOLIO_RELEASE_SCRIPT", str(APP_ROOT / "deployer" / "release.sh")))
SERVICE_NAME = os.environ.get("PORTFOLIO_SERVICE_NAME", "esmail-portfolio.service")
VERIFY_ATTESTATION = os.environ.get("PORTFOLIO_VERIFY_ATTESTATION", "true").lower() not in ("0", "false", "no")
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


def validate_tar_archive(archive: Path) -> None:
    with tarfile.open(archive, "r:gz") as bundle:
        for member in bundle.getmembers():
            raw_name = member.name
            if not raw_name or "\x00" in raw_name or "\\" in raw_name:
                raise ValueError(f"Unsafe archive entry name: {raw_name!r}")
            if raw_name.startswith("/"):
                raise ValueError(f"Absolute archive path rejected: {raw_name!r}")
            parts = PurePosixPath(raw_name).parts
            if ".." in parts:
                raise ValueError(f"Path traversal entry rejected: {raw_name!r}")
            if member.issym() or member.islnk():
                raise ValueError(f"Link entry rejected in archive: {raw_name!r}")
            if member.isdev() or member.isfifo() or member.ischr() or member.isblk():
                raise ValueError(f"Special device entry rejected in archive: {raw_name!r}")
            if not (member.isfile() or member.isdir()):
                raise ValueError(f"Unsupported entry type in archive: {raw_name!r}")


def find_verified_run(head_sha: str, runs: list, jobs_for):
    if not re.fullmatch(r"[a-f0-9]{40}", head_sha):
        raise ValueError(f"Invalid revision SHA: {head_sha}")
    for run in runs:
        if (
            run.get("head_sha") != head_sha
            or run.get("head_branch") != BRANCH
            or run.get("event") not in ("push", "workflow_dispatch")
            or run.get("head_repository", {}).get("full_name") != REPO
            or run.get("status") != "completed"
            or run.get("conclusion") != "success"
        ):
            continue
        jobs = jobs_for(run["id"])
        if any(job.get("name") == "verify" and job.get("conclusion") == "success" for job in jobs):
            return run
    return None


def rollback_current(previous_target: str | None) -> None:
    if not previous_target:
        return
    releases_root = (APP_ROOT / "releases").resolve()
    candidate = (APP_ROOT / previous_target).resolve()
    try:
        candidate.relative_to(releases_root)
    except ValueError:
        logging.error("Refusing rollback to path outside releases/: %s", previous_target)
        return
    if not candidate.is_dir():
        return
    current = APP_ROOT / "current"
    tmp_link = APP_ROOT / ".current.rollback"
    tmp_link.unlink(missing_ok=True)
    tmp_link.symlink_to(previous_target)
    os.replace(tmp_link, current)
    subprocess.run(["systemctl", "--user", "restart", SERVICE_NAME], check=False, timeout=30)


def tick():
    head_sha = gh_api(f"git/ref/heads/{BRANCH}")["object"]["sha"]
    current = APP_ROOT / "current"
    current_rev_file = APP_ROOT / "current-revision"
    if current.is_symlink() and current.exists():
        current_rev = current_rev_file.read_text().strip() if current_rev_file.is_file() else ""
        if current_rev == head_sha or current.resolve().name == head_sha:
            return

    runs = gh_api(f"actions/workflows/{WORKFLOW_FILE}/runs?branch={BRANCH}&per_page=5")["workflow_runs"]
    run = find_verified_run(
        head_sha,
        runs,
        lambda run_id: gh_api(f"actions/runs/{run_id}/jobs?filter=latest")["jobs"],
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

    if not RELEASE_SCRIPT.is_file() or RELEASE_SCRIPT.is_symlink():
        raise RuntimeError(f"Trusted local release script not found or is a symlink: {RELEASE_SCRIPT}")

    previous_target = os.readlink(current) if current.is_symlink() else None
    logging.info("Deploying verified release %s from workflow run %s", head_sha, run["id"])
    with tempfile.TemporaryDirectory(prefix="portfolio-pull-") as temp_dir:
        subprocess.run(
            ["gh", "run", "download", str(run["id"]), "--repo", REPO, "--name", ARTIFACT_NAME, "--dir", temp_dir],
            check=True,
            timeout=120,
        )
        archive = Path(temp_dir) / "portfolio-release.tar.gz"
        if not archive.is_file() or archive.is_symlink():
            raise RuntimeError("Downloaded release archive is missing or invalid.")

        if VERIFY_ATTESTATION:
            subprocess.run(
                ["gh", "attestation", "verify", str(archive), "--repo", REPO],
                check=True,
                timeout=60,
            )

        validate_tar_archive(archive)

        try:
            result = subprocess.run(["bash", str(RELEASE_SCRIPT), head_sha, str(archive)], timeout=300)
        except subprocess.TimeoutExpired as exc:
            failed_marker.write_text(run_key)
            rollback_current(previous_target)
            raise RuntimeError("Deployment timed out; marked failed and attempted rollback.") from exc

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
