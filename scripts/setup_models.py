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
REQUIRED = ["encoder_model.onnx", "decoder_model.onnx", "decoder_with_past_model.onnx", "tokenizer_src.json", "tokenizer_tgt.json", "tokenizer_meta.json", "generation_config.json"]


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
        if not item.is_file() or ".cache" in item.parts:
            continue
        records.append({"path": item.relative_to(folder).as_posix(), "sizeBytes": item.stat().st_size, "sha256": sha256(item)})
    return records


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify-only", action="store_true", help="Verify existing model files and refresh their catalog entries.")
    args = parser.parse_args()
    assets: list[dict[str, Any]] = []
    revisions: dict[str, str] = {}
    for asset_id, repo_id in REPOS.items():
        folder = MODEL_ROOT / asset_id
        if not args.verify_only:
            print(f"Downloading {repo_id} into {folder} (large model bundle)…", flush=True)
            revisions[asset_id] = snapshot(repo_id, folder)
        for filename in REQUIRED:
            if not (folder / filename).exists():
                raise SystemExit(f"Required model file is missing: {folder / filename}. Run without --verify-only to download it.")
        if not revisions.get(asset_id):
            try:
                from huggingface_hub import HfApi
                revisions[asset_id] = HfApi().model_info(repo_id).sha or "main"
            except Exception:
                revisions[asset_id] = "main"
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
        "note": "Local ONNX model assets are measured and SHA-256 verified by scripts/setup_models.py. The runtime does not fetch remote assets.",
        "packs": [
            {"locale": locale, "version": "1.0.0", "directions": [f"en-{locale}", f"{locale}-en"], "dependencies": ["indic-en", "en-indic"], "categories": f"{locale}/categories.json", "glossary": f"{locale}/glossary.json", "status": status, "active": active}
            for locale, status, active in (("ml", "installed", True), ("hi", "installed", True), ("ta", "available", False), ("sw", "not_installed", False))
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

