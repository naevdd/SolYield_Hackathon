#!/usr/bin/env python3
"""Create a license inventory from npm lock data and Python requirements."""
from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

try:
    from importlib import metadata
except ImportError:  # pragma: no cover - Python 3.7 compatibility
    import importlib_metadata as metadata

ROOT = Path(__file__).resolve().parents[1]
LOCKFILE = ROOT / "package-lock.json"
OUTPUT = ROOT / "docs" / "THIRD_PARTY_NOTICES.md"


def main() -> None:
    lock = json.loads(LOCKFILE.read_text(encoding="utf-8"))
    packages = [
        (path.removeprefix("node_modules/"), info)
        for path, info in lock.get("packages", {}).items()
        if path.startswith("node_modules/")
    ]
    lines = [
        "# Third-party components and license inventory",
        "",
        "Generated from `package-lock.json`; regenerate with `python scripts/generate_dependency_notices.py`.",
        "This inventory reports the license metadata recorded in the lockfile. It is not a legal opinion or a substitute for reviewing each package's included license and notice files before redistribution.",
        "",
        "## npm dependency tree",
        "",
        "| Package | Locked version | License metadata |",
        "|---|---:|---|",
    ]
    for name, info in sorted(packages):
        license_name = info.get("license", "Not stated in package-lock.json")
        if isinstance(license_name, dict):
            license_name = license_name.get("type", json.dumps(license_name, ensure_ascii=False))
        lines.append(f"| `{name}` | `{info.get('version', 'unknown')}` | {license_name} |")
    lines.extend([
        "",
        "## Python dependencies",
        "",
        "Versions below are the installed environment used to generate this inventory; `scripts/requirements.txt` contains the accepted version ranges. Re-run this generator in the submission environment to refresh the versions. License values come from installed distribution metadata and should be checked against each distribution's included license files.",
        "",
        "| Package | Requirement | Installed version | License metadata |",
        "|---|---|---:|---|",
    ])
    requirement_path = ROOT / "scripts" / "requirements.txt"
    for raw_line in requirement_path.read_text(encoding="utf-8").splitlines():
        requirement = raw_line.strip()
        if not requirement or requirement.startswith("#"):
            continue
        match = re.match(r"([A-Za-z0-9_.-]+)", requirement)
        if not match:
            continue
        package = match.group(1)
        try:
            distribution = metadata.distribution(package)
            installed = distribution.version
            license_name = distribution.metadata.get("License-Expression") or distribution.metadata.get("License")
            if not license_name:
                license_name = "Not stated in installed metadata; inspect distribution files"
            license_name = " ".join(license_name.split())[:140]
        except metadata.PackageNotFoundError:
            installed = "not installed"
            license_name = "Unavailable until dependency is installed"
        version_range = requirement[len(package):].strip() or "*"
        lines.append(f"| `{package}` | `{version_range}` | `{installed}` | {license_name} |")
    lines.extend([
        "",
        "## Translation model assets",
        "",
        "| Asset | Repository | Revision | License |",
        "|---|---|---|---|",
    ])
    catalog = json.loads((ROOT / "data" / "packs" / "catalog.json").read_text(encoding="utf-8"))
    for asset in sorted(catalog.get("assets", []), key=lambda item: item["id"]):
        repository = asset.get("repository", "not recorded")
        revision = asset.get("version", "not recorded")
        lines.append(f"| `{asset['id']}` | [{repository}](https://huggingface.co/{repository}) | `{revision}` | {asset.get('license', 'not recorded')} |")
    lines.extend([
        "",
        "## Contributor and AI disclosure",
        "",
        "This project was developed with AI assistance, including code generation, debugging, and documentation review. Participants must disclose AI-assisted contributions and any pre-existing work in the official submission as required by the hackathon terms. Each contributor remains responsible for confirming ownership or permission for their contributions and any incorporated Background IP.",
        "",
        "The official terms assign submitted New IP to the Organiser and grant a separate licence for disclosed Background IP incorporated in or needed to use the submission. Each participant must personally accept the terms; this file does not record or imply acceptance.",
        "",
    ])
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {OUTPUT} with {len(packages)} locked npm packages.")


if __name__ == "__main__":
    main()
