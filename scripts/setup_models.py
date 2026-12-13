#!/usr/bin/env python3
"""Download and verify the local IndicTrans2 ONNX bundles used by the app."""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
MODEL_ROOT = ROOT / "app" / "public" / "models"
CATALOG = ROOT / "data" / "packs" / "catalog.json"
REPOS = {
    "en-indic": "hari31416/indictrans2-en-indic-dist-200M-ONNX-int8",
    "indic-en": "hari31416/indictrans2-indic-en-dist-200M-ONNX-int8",
}
ALLOW_PATTERNS = ["*.onnx", "*.onnx.data", "*.json", "translate.py", "README.md", "LICENSE*"]
REQUIRED = ["encoder_model.onnx", "encoder_model.onnx.data", "decoder_model.onnx", "decoder_shared.onnx.data", "decoder_with_past_model.onnx", "tokenizer_src.json", "tokenizer_tgt.json", "tokenizer_meta.json", "generation_config.json"]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(4 * 1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def prepare_tokenizers(folder: Path) -> None:
    config = json.loads((folder / "config.json").read_text(encoding="utf-8"))
    base_config = {"tokenizer_class": "PreTrainedTokenizerFast", "model_max_length": 512, "clean_up_tokenization_spaces": False}
    for name, source in (("tokenizer-src", "tokenizer_src.json"), ("tokenizer-tgt", "tokenizer_tgt.json")):
        target = folder / name
        target.mkdir(exist_ok=True)
        shutil.copy2(folder / source, target / "tokenizer.json")
        shutil.copy2(folder / "tokenizer_meta.json", target / "tokenizer_meta.json")
        (target / "tokenizer_config.json").write_text(json.dumps(base_config, indent=2) + "\n", encoding="utf-8")
        (target / "config.json").write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")


def snapshot(repo_id: str, folder: Path) -> str:
    try:
        from huggingface_hub import HfApi, snapshot_download
    except ImportError as error:
        raise SystemExit("Install scripts/requirements.txt before model setup.") from error
    folder.mkdir(parents=True, exist_ok=True)
    downloaded = snapshot_download(repo_id=repo_id, local_dir=folder, allow_patterns=ALLOW_PATTERNS, ignore_patterns=["*.png", "*.safetensors"])
    info = HfApi().model_info(repo_id)
    return info.sha or Path(downloaded).name


def file_manifest(folder: Path) -> list[dict[str, Any]]:
    records = []
    for item in sorted(folder.rglob("*")):
        if not item.is_file() or ".cache" in item.parts or "__pycache__" in item.parts or item.suffix == ".pyc":
            continue
        records.append({"path": item.relative_to(folder).as_posix(), "sizeBytes": item.stat().st_size, "sha256": sha256(item)})
    return records


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify-only", action="store_true", help="Verify files against the saved local manifest without network access.")
    args = parser.parse_args()
    if args.verify_only:
        try:
            catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            raise SystemExit(f"Could not read the saved model manifest at {CATALOG}: {error}") from error
        expected_assets = {asset.get("id"): asset for asset in catalog.get("assets", [])}
        for asset_id, repo_id in REPOS.items():
            folder = MODEL_ROOT / asset_id
            expected = expected_assets.get(asset_id)
            if not expected or not expected.get("files"):
                raise SystemExit(f"No saved file manifest exists for {asset_id}; run model setup once while online.")
            for filename in REQUIRED:
                if not (folder / filename).is_file():
                    raise SystemExit(f"Required model file is missing: {folder / filename}")
            actual_files = file_manifest(folder)
            expected_files = {entry["path"]: (entry["sizeBytes"], entry["sha256"]) for entry in expected["files"]}
            actual_by_path = {entry["path"]: (entry["sizeBytes"], entry["sha256"]) for entry in actual_files}
            if actual_by_path != expected_files:
                missing = sorted(expected_files.keys() - actual_by_path.keys())
                unexpected = sorted(actual_by_path.keys() - expected_files.keys())
                changed = sorted(path for path in expected_files.keys() & actual_by_path.keys() if expected_files[path] != actual_by_path[path])
                raise SystemExit(f"Model manifest mismatch for {asset_id}. Missing: {missing}; unexpected: {unexpected}; changed: {changed}")
            print(f"Verified {asset_id} ({expected.get('version', repo_id)}): {len(actual_files)} files match the saved SHA-256 manifest.", flush=True)
        return
    assets: list[dict[str, Any]] = []
    revisions: dict[str, str] = {}
    for asset_id, repo_id in REPOS.items():
        folder = MODEL_ROOT / asset_id
        print(f"Downloading {repo_id} into {folder} (large model bundle)…", flush=True)
        revisions[asset_id] = snapshot(repo_id, folder)
        for filename in REQUIRED:
            if not (folder / filename).exists():
                raise SystemExit(f"Required model file is missing: {folder / filename}. Run without --verify-only to download it.")
        prepare_tokenizers(folder)
        files = file_manifest(folder)
        byte_count = sum(item["sizeBytes"] for item in files)
        assets.append({
            "id": asset_id,
            "candidate": "IndicTrans2 distilled 200M INT8",
            "repository": repo_id,
            "version": revisions[asset_id],
            "license": "MIT",
            "status": "installed",
            "path": f"/models/{asset_id}",
            "sizeBytes": byte_count,
            "sha256": hashlib.sha256("".join(item["sha256"] for item in files).encode()).hexdigest(),
            "files": files,
        })
        print(f"Verified {asset_id}: {byte_count:,} bytes across {len(files)} files", flush=True)
    catalog = {
        "schemaVersion": 1,
        "note": "Model files are measured and hashed by scripts/setup_models.py; local pack installation checks listed sizes and SHA-256 values before activation. The runtime does not fetch remote assets.",
        "packs": [
            {"locale": locale, "version": "1.0.0", "directions": directions, "dependencies": dependencies, "categories": f"{locale}/categories.json", "glossary": f"{locale}/glossary.json", "status": status, "active": active}
            for locale, status, active, directions, dependencies in (
                ("ml", "available", False, ["en-ml", "ml-en"], ["indic-en", "en-indic"]),
                ("hi", "available", False, ["en-hi", "hi-en"], ["indic-en", "en-indic"]),
                ("ta", "available", False, ["en-ta", "ta-en"], ["indic-en", "en-indic"]),
                ("sw", "not_included", False, [], []),
            )
        ],
        "assets": assets,
    }
    CATALOG.parent.mkdir(parents=True, exist_ok=True)
    CATALOG.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    public_catalog = ROOT / "app" / "public" / "data" / "packs" / "catalog.json"
    public_catalog.parent.mkdir(parents=True, exist_ok=True)
    public_catalog.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Catalog updated: {CATALOG}")


if __name__ == "__main__":
    main()

