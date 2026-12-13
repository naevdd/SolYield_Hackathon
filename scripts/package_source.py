#!/usr/bin/env python3
"""Create the source-only submission archive from the current project tree."""
from __future__ import annotations

import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "Source_Code.zip"
EXCLUDED_DIRS = {".git", "node_modules", ".venv", "__pycache__", ".pytest_cache", "dist", "models"}
EXCLUDED_FILES = {"Source_Code.zip", "starter_kit.zip", "SUBMISSION_READINESS.md"}


def current_revision() -> str:
    try:
        revision = subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL
        ).strip()
        dirty = subprocess.check_output(
            ["git", "status", "--porcelain"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL
        ).strip()
        return revision + ("-dirty" if dirty else "")
    except (OSError, subprocess.CalledProcessError):
        return "uncommitted source snapshot"


def main() -> None:
    revision = current_revision()
    with zipfile.ZipFile(OUTPUT, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        archive.writestr("SolYield_Hackathon_Starter_Kit/SOURCE_REVISION.txt", revision + "\n")
        for path in sorted(ROOT.rglob("*")):
            if not path.is_file() or path.name in EXCLUDED_FILES:
                continue
            relative = path.relative_to(ROOT)
            if any(part in EXCLUDED_DIRS for part in relative.parts):
                continue
            archive.write(path, Path("SolYield_Hackathon_Starter_Kit") / relative)
    with zipfile.ZipFile(OUTPUT) as archive:
        bad_file = archive.testzip()
        if bad_file:
            raise RuntimeError(f"Archive integrity check failed at {bad_file}")
        print(f"Created {OUTPUT} ({len(archive.namelist())} entries; revision {revision})")


if __name__ == "__main__":
    main()
