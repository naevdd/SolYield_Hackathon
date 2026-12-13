#!/usr/bin/env python3
"""Run local ONNX translation quality, integrity, and performance measurements."""
from __future__ import annotations

import importlib.util
import argparse
import json
import platform
import re
import shutil
import statistics
import sys
import time
from importlib.metadata import version
from pathlib import Path
from typing import Any

import psutil
from sacrebleu.metrics import BLEU, CHRF

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
MODEL_DIRS = {"en-indic": ROOT / "app" / "public" / "models" / "en-indic", "indic-en": ROOT / "app" / "public" / "models" / "indic-en"}
REPORT = ROOT / "docs" / "BENCHMARK_REPORT.md"
LANG = {"en": "eng_Latn", "ml": "mal_Mlym", "hi": "hin_Deva"}
PROTECTED_PATTERNS = (
    re.compile(r"\{\{[a-zA-Z0-9_]+\}\}"),
    re.compile(r"(?:INR|AUD|₹|\$)\s*\d+(?:,\d{3})*(?:\.\d+)?", re.I),
    re.compile(r"[+-]?\d+(?:\.\d+)?\s*(?:kWp|kWh|kW|SOC|MPPT|DC|AC|V|A|Hz|%)", re.I),
    re.compile(r"\b[A-Z]{2,}-\d+\b"),
    re.compile(r"\b\d{3,}\b"),
    re.compile(r"\b\d{1,2}:\d{2}\s*(?:AM|PM)\b", re.I),
    re.compile(r"\b\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b", re.I),
)
SEMANTIC_RULES: dict[str, list[tuple[tuple[str, ...], tuple[str, ...]]]] = {
    "T01": [
        ((r"generation|generated|generat|produced", r"energy|electricity|power"), ()),
        ((r"decreas|reduc|lower|less|drop|fall",), (r"increase|increas|rise|higher",)),
        ((r"less than expected|below expected|lower than expected",), ()),
        ((r"check|inspect|review|alternative",), (r"caused by|cause is|because of",)),
    ],
    "T02": [
        ((r"\bsoc\b", r"85", r"20", r"decreas|reduc|drop|fall"), ()),
        ((r"-2\.5",), ()),
        ((r"export", r"not import|rather than import|instead of import"), ()),
        ((r"alarm", r"039|active|activated"), ()),
        ((r"do not|don't|must not|never", r"until", r"fault", r"resolved|fixed|cleared"), ()),
    ],
    "T03": [
        ((r"fee|service charge",), ()),
        ((r"discount", r"subtotal", r"only"), ()),
        ((r"31 january 2027|31 january,? 2027",), ()),
        ((r"frequency", r"do not|not change|unchanged|same"), ()),
    ],
    "T05": [
        ((r"4:30\s*pm", r"after|once|following"), ()),
        ((r"sealed", r"package"), ()),
        ((r"reception",), ()),
        ((r"do not|don't|must not|never", r"until", r"confirm|confirmation"), ()),
        ((r"next morning|tomorrow morning",), ()),
    ],
}


def load_model(folder: Path):
    helper = folder / "translate.py"
    if not helper.exists():
        raise SystemExit(f"Model helper not found at {helper}; run python scripts/setup_models.py first.")
    spec = importlib.util.spec_from_file_location(f"indictrans_{folder.name}", helper)
    if not spec or not spec.loader:
        raise SystemExit(f"Could not load model helper: {helper}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    started = time.perf_counter()
    model = module.IndicTransONNX(str(folder))
    return model, (time.perf_counter() - started) * 1000


def find_protected(text: str, declared: list[str] | None = None) -> list[str]:
    found = list(declared or [])
    for pattern in PROTECTED_PATTERNS:
        found.extend(match.group(0) for match in pattern.finditer(text))
    return list(dict.fromkeys(sorted(found, key=len, reverse=True)))


def mask(text: str, protected: list[str]) -> tuple[str, list[tuple[str, str]]]:
    spans: list[tuple[str, str]] = []
    for term in protected:
        if term not in text:
            continue
        token = f"<ID{len(spans) + 1}>"
        text = text.replace(term, token)
        spans.append((token, term))
    return text, spans


def model_translate(model: Any, text: str, source: str, target: str, declared: list[str] | None = None, max_new_tokens: int = 128, started_at: float | None = None) -> tuple[str, float, list[str]]:
    started = started_at or time.perf_counter()
    protected = find_protected(text, declared)
    prepared, spans = mask(text, protected)
    output = model.translate(prepared, src_lang=LANG[source], tgt_lang=LANG[target], max_new_tokens=max_new_tokens)
    for token, original in spans:
        number = re.search(r"\d+", token).group(0)
        marker = re.compile(rf"(?:(?:<|\[|\()\s*ID\s*{number}\s*(?:>|\]|\)|′|'|’)?|आई\s*\.?\s*डी\s*\.?\s*{number}|ഐഡി\s*{number})", re.I)
        output = marker.sub(lambda _: original, output)
    missing = [original for token, original in spans if original not in output]
    elapsed = (time.perf_counter() - started) * 1000
    return output, elapsed, missing


def context_variant(text: str, domain: str, hint: str = "") -> str:
    if re.search(r"\bstring\b", text, re.I):
        if domain == "solar" or re.search(r"pv|photovoltaic", hint, re.I):
            text = re.sub(
                r"\bstring\b",
                lambda match: match.group(0) if re.search(r"\bsolar\s+$", text[:match.start()], re.I) else "solar string",
                text,
                flags=re.I,
            )
        elif re.search(r"sewing|thread|tailoring", hint, re.I): text = re.sub(r"\bstring\b", "thread", text, flags=re.I)
    if domain == "solar":
        for source, replacement in (("plant", "solar power plant"), ("export", "grid electricity export"), ("trip", "circuit breaker trip")):
            text = re.sub(rf"\b{source}\b", replacement, text, flags=re.I)
    if domain == "battery_management": text = re.sub(r"\bcharge\b", "electrical charge", text, flags=re.I).replace("cell", "battery cell")
    if domain == "billing": text = re.sub(r"\bcharge\b", "service fee", text, flags=re.I)
    if domain == "general": text = re.sub(r"\bplant\b", "living plant", text, flags=re.I)
    return text


def expected_passes(sample_id: str, english_text: str) -> list[bool]:
    checks = SEMANTIC_RULES.get(sample_id, [])
    lower = english_text.lower()
    results = []
    for required, forbidden in checks:
        passed = all(re.search(pattern, lower) for pattern in required)
        passed = passed and not any(re.search(pattern, lower) for pattern in forbidden)
        results.append(bool(passed))
    return results


def percentile(values: list[float], fraction: float) -> float:
    if not values: return 0.0
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round((len(ordered) - 1) * fraction))]


def markdown(value: Any) -> str:
    return str(value).replace("|", "\\|").replace("\n", " ")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--en-indic-dir", type=Path, default=MODEL_DIRS["en-indic"])
    parser.add_argument("--indic-en-dir", type=Path, default=MODEL_DIRS["indic-en"])
    parser.add_argument("--output", type=Path, default=REPORT, help="Markdown report destination")
    parser.add_argument("--model-label", default="current model")
    parser.add_argument("--no-public-copy", action="store_true", help="Do not overwrite the app's displayed benchmark report")
    args = parser.parse_args()
    model_dirs = {"en-indic": args.en_indic_dir, "indic-en": args.indic_en_dir}
    report_path = args.output.resolve()
    if not all((folder / "encoder_model.onnx").exists() for folder in model_dirs.values()):
        raise SystemExit("Both ONNX bundles must be present; run python scripts/setup_models.py first.")
    process = psutil.Process()
    baseline_rss = process.memory_info().rss
    peak_rss = baseline_rss
    models: dict[str, Any] = {}
    cold_ms: dict[str, float] = {}
    for direction, folder in model_dirs.items():
        print(f"Loading {direction} ONNX model…", flush=True)
        models[direction], cold_ms[direction] = load_model(folder)
        print(f"Loaded {direction} in {cold_ms[direction]:.0f} ms", flush=True)
        peak_rss = max(peak_rss, process.memory_info().rss)
    samples = json.loads((DATA / "evaluation" / "free_text_samples.json").read_text(encoding="utf-8"))["samples"]
    extra = json.loads((ROOT / "scripts" / "benchmark_extras.json").read_text(encoding="utf-8"))
    results: dict[str, dict[str, Any]] = {}
    all_times: list[float] = []
    total_checks = baseline_checks = customized_checks = 0
    protected_total = protected_kept = 0
    semantic_samples: dict[str, list[float]] = {}
    report_lines = [f"# SolYield {args.model_label} benchmark report", "", f"Generated locally: {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())}", "", "All inference calls use local ONNX files. Parallel target passages are read only after generation for corpus scoring. `expectedChecks` are used only by a separate back-translation heuristic, never by the generation call.", "", "## Test Environment and Method", "", f"- OS: {platform.platform()}", f"- CPU: {platform.processor() or platform.machine()} ({psutil.cpu_count(logical=False) or 'unknown'} physical / {psutil.cpu_count(logical=True) or 'unknown'} logical cores)", f"- Installed RAM: {psutil.virtual_memory().total / 1_000_000_000:.1f} GB", f"- Python: {platform.python_version()}", f"- ONNX Runtime: {version('onnxruntime')}", "- Evaluator: `scripts/evaluate.py` loads each bundle's pinned `translate.py` helper and uses its IndicTransToolkit preprocessing/postprocessing with local ONNX Runtime; no network calls are made. Warm calls are uncached; context preparation, span masking, and protected-value validation are included in timing. Cold initialization is reported separately.", "- These quality results use the Python helper path. They do not directly score the browser worker's JavaScript preprocessing, and desktop Python latency is not browser or mobile latency.", "", "## Model and Runtime Footprint", "", "| Direction | Revision | Downloaded size (MB) | Cold init (ms) |", "|---|---|---:|---:|"]
    for direction, folder in model_dirs.items():
        revision_file = folder / ".cache" / "huggingface" / "download" / "encoder_model.onnx.metadata"
        revision = revision_file.read_text(encoding="utf-8").splitlines()[0] if revision_file.is_file() else "local bundle"
        size_bytes = sum(item.stat().st_size for item in folder.rglob("*") if item.is_file() and ".cache" not in item.parts and "__pycache__" not in item.parts and item.suffix != ".pyc")
        report_lines.append(f"| {direction} | {revision} | {size_bytes / 1_000_000:.1f} | {cold_ms.get(direction, 0):.0f} |")
    runtime_assets = ROOT / "app" / "dist" / "assets"
    runtime_bytes = sum(item.stat().st_size for item in runtime_assets.iterdir() if item.is_file() and (item.name.startswith("ort-") or item.name.startswith("translation.worker"))) if runtime_assets.exists() else 0
    report_lines += [f"", f"Built offline browser runtime assets (worker + WASM): {runtime_bytes / 1_000_000:.1f} MB. Peak incremental Python benchmark RSS: {(peak_rss - baseline_rss) / 1_000_000:.1f} MB before translation probes.", "", "## Quality by Direction", "", "chrF++ and BLEU are corpus metrics against the supplied reference passages. Semantic check rates are keyword heuristics over English output or a local back-translation; language review remains necessary.", "", "| Direction | Passages | chrF++ | BLEU | Protected values | Semantic checks baseline/custom | Median (ms) | P95 (ms) |", "|---|---:|---:|---:|---:|---:|---:|---:|"]
    for source, target in (("en", "ml"), ("ml", "en"), ("en", "hi"), ("hi", "en")):
        print(f"Scoring {source} to {target}...", flush=True)
        direction = "en-indic" if source == "en" else "indic-en"
        reverse_model = models["indic-en"] if target != "en" else None
        refs: list[str] = []
        hyps: list[str] = []
        timings: list[float] = []
        per_sample: list[dict[str, Any]] = []
        direction_protected = direction_kept = 0
        check_base = check_custom = check_count = 0
        for sample in samples:
            source_text = (DATA / "evaluation" / sample["files"][source]).read_text(encoding="utf-8").strip()
            reference = (DATA / "evaluation" / sample["files"][target]).read_text(encoding="utf-8").strip()
            declared = sample["context"].get("protectedTerms", []) if source == "en" else []
            baseline_started = time.perf_counter()
            baseline, elapsed, missing = model_translate(models[direction], source_text, source, target, declared, started_at=baseline_started)
            custom_started = time.perf_counter()
            prepared = context_variant(source_text, sample["context"]["domain"])
            customized, custom_elapsed, custom_missing = model_translate(models[direction], prepared, source, target, declared, started_at=custom_started)
            timings += [elapsed, custom_elapsed]; all_times += [elapsed, custom_elapsed]
            refs.append(reference); hyps.append(customized)
            direction_protected += len(find_protected(source_text, declared)) * 2
            direction_kept += (len(find_protected(source_text, declared)) - len(missing)) + (len(find_protected(prepared, declared)) - len(custom_missing))
            if sample["id"] in SEMANTIC_RULES:
                baseline_english = baseline if target == "en" else model_translate(reverse_model, baseline, target, "en")[0]
                custom_english = customized if target == "en" else model_translate(reverse_model, customized, target, "en")[0]
                base_pass = expected_passes(sample["id"], baseline_english)
                custom_pass = expected_passes(sample["id"], custom_english)
                check_count += len(base_pass); check_base += sum(base_pass); check_custom += sum(custom_pass)
                total_checks += len(base_pass); baseline_checks += sum(base_pass); customized_checks += sum(custom_pass)
            else:
                base_pass = custom_pass = []
            peak_rss = max(peak_rss, process.memory_info().rss)
            per_sample.append({"id": sample["id"], "source": source_text, "baseline": baseline, "customized": customized, "reference": reference, "expectedChecks": sample.get("expectedChecks", []), "baselineSemantic": base_pass, "customizedSemantic": custom_pass, "baselineMs": elapsed, "customizedMs": custom_elapsed, "missingProtected": sorted(set(missing + custom_missing))})
        bleu = BLEU().corpus_score(hyps, [refs]); chrf = CHRF(word_order=2).corpus_score(hyps, [refs])
        keep_rate = 100.0 if not direction_protected else 100 * direction_kept / direction_protected
        baseline_rate = 100 * check_base / check_count if check_count else 0
        custom_rate = 100 * check_custom / check_count if check_count else 0
        median_ms = statistics.median(timings); p95_ms = percentile(timings, .95)
        report_lines.append(f"| {source} → {target} | {len(hyps)} | {chrf.score:.2f} | {bleu.score:.2f} | {keep_rate:.1f}% | {baseline_rate:.1f}% / {custom_rate:.1f}% | {median_ms:.1f} | {p95_ms:.1f} |")
        results[f"{source}-{target}"] = {"chrf": chrf.score, "bleu": bleu.score, "preservationRate": keep_rate, "baselineSemanticRate": baseline_rate, "customSemanticRate": custom_rate, "medianMs": median_ms, "p95Ms": p95_ms, "samples": per_sample}
        protected_total += direction_protected; protected_kept += direction_kept
        semantic_samples[f"{source}-{target}"] = [baseline_rate, custom_rate]
    report_lines += ["", "## Context Contrast · T04", "", "| Context | Customized output (ml) | Latency (ms) |", "|---|---|---:|"]
    t04 = next(item for item in samples if item["id"] == "T04")
    t04_text = (DATA / "evaluation" / t04["files"]["en"]).read_text(encoding="utf-8").strip()
    for label, domain, hint in (("Solar", "solar", "photovoltaic equipment"), ("General + sewing hint", "general", "sewing instructions"), ("General, no hint", "general", "")):
        started = time.perf_counter()
        prepared = context_variant(t04_text, domain, hint)
        result, elapsed, _ = model_translate(models["en-indic"], prepared, "en", "ml", started_at=started)
        all_times.append(elapsed); report_lines.append(f"| {label} | {markdown(result)} | {elapsed:.1f} |")
    report_lines += ["", "## Additional Probe Coverage", "", "Five short technical/general messages and two multi-sentence passages are evaluated per source language. English probes run to both Malayalam and Hindi; regional probes run to English. Probe text has no reference output and is excluded from corpus BLEU/chrF.", "", "| Direction | Probe inputs | Median (ms) | P95 (ms) | Missing protected values |", "|---|---:|---:|---:|---:|"]
    for source, target in (("en", "ml"), ("en", "hi"), ("ml", "en"), ("hi", "en")):
        print(f"Running extra probes {source} to {target}...", flush=True)
        model = models["en-indic"] if source == "en" else models["indic-en"]
        times: list[float] = []; missing_all: list[str] = []
        for entry in extra[source]:
            _, elapsed, missing = model_translate(model, entry["text"], source, target)
            times.append(elapsed); all_times.append(elapsed); missing_all.extend(missing)
            peak_rss = max(peak_rss, process.memory_info().rss)
        report_lines.append(f"| {source} → {target} | {len(times)} | {statistics.median(times):.1f} | {percentile(times, .95):.1f} | {markdown(', '.join(sorted(set(missing_all))) or '0')} |")
    chunks_data = json.loads((DATA / "evaluation" / "optional_chunks.json").read_text(encoding="utf-8"))
    chunk_text = ""; buffered = ""; emitted: list[str] = []; first_translation_ms: float | None = None
    chunk_start = time.perf_counter(); chunk_times: list[float] = []
    for fragment in chunks_data["chunks"]:
        chunk_text += fragment; buffered += fragment
        boundary = re.search(r"[.?!।]\s+", buffered)
        while boundary:
            sentence = buffered[:boundary.end()]
            buffered = buffered[boundary.end():]
            emitted.append(sentence)
            print(f"Translating chunk segment {len(emitted)}...", flush=True)
            _, elapsed, _ = model_translate(models["en-indic"], sentence, "en", "ml", max_new_tokens=48)
            chunk_times.append(elapsed); all_times.append(elapsed)
            if first_translation_ms is None: first_translation_ms = (time.perf_counter() - chunk_start) * 1000
            boundary = re.search(r"[.?!।]\s+", buffered)
        time.sleep(max(0, chunks_data.get("intervalMs", 0)) / 1000)
    if buffered.strip():
        emitted.append(buffered)
        print(f"Translating chunk segment {len(emitted)}...", flush=True)
        _, elapsed, _ = model_translate(models["en-indic"], buffered, "en", "ml", max_new_tokens=48)
        chunk_times.append(elapsed); all_times.append(elapsed)
        if first_translation_ms is None: first_translation_ms = (time.perf_counter() - chunk_start) * 1000
    critical = chunks_data["context"]["protectedTerms"]
    split_errors = sum(1 for term in critical if term.replace(" ", "") not in chunk_text.replace(" ", ""))
    peak_rss = max(peak_rss, process.memory_info().rss)
    report_lines += ["", "## Incremental Chunk Buffer", "", f"Emitted segments: {len(emitted)}. TTFT: {first_translation_ms or 0:.1f} ms. Completion: {(time.perf_counter() - chunk_start) * 1000:.1f} ms. Split-token errors: {split_errors}.", "", "| Segment | Source text | Translation latency (ms) |", "|---:|---|---:|"]
    for index, (segment, elapsed) in enumerate(zip(emitted, chunk_times), 1): report_lines.append(f"| {index} | {markdown(segment)} | {elapsed:.1f} |")
    report_lines += ["", "## Aggregate Integrity and Semantic Heuristic", "", f"Protected-value retention: {100 * protected_kept / protected_total if protected_total else 100:.1f}% ({protected_kept}/{protected_total}).", f"English semantic-check heuristic: baseline {100 * baseline_checks / total_checks if total_checks else 0:.1f}%; customized {100 * customized_checks / total_checks if total_checks else 0:.1f}% ({baseline_checks}/{total_checks}; {customized_checks}/{total_checks}).", "", "The semantic heuristic checks simple English keyword patterns after translation or back-translation. It is a screening aid, not human evaluation. Review outputs with fluent Malayalam and Hindi speakers. All performance numbers are desktop measurements, not mobile benchmarks.", "", "## Detailed Outputs", ""]
    for direction, payload in results.items():
        report_lines += [f"### {direction}", "", "| Sample | Baseline | Customized | Reference | Baseline semantic checks | Customized semantic checks | Expected checks |", "|---|---|---|---|---|---|---|"]
        for item in payload["samples"]:
            base_score = f"{sum(item['baselineSemantic'])}/{len(item['baselineSemantic'])}" if item["baselineSemantic"] else "—"
            custom_score = f"{sum(item['customizedSemantic'])}/{len(item['customizedSemantic'])}" if item["customizedSemantic"] else "—"
            checks = "; ".join(item["expectedChecks"])
            report_lines.append(f"| {markdown(item['id'])} | {markdown(item['baseline'])} | {markdown(item['customized'])} | {markdown(item['reference'])} | {base_score} | {custom_score} | {markdown(checks)} |")
        report_lines.append("")
    report_lines += ["## Peak Process Memory", "", f"Peak incremental RSS over evaluator startup: {(peak_rss - baseline_rss) / 1_000_000:.1f} MB. This is the Python ONNX evaluator process; browser WASM memory is not measured here.", ""]
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text("\n".join(report_lines) + "\n", encoding="utf-8")
    if not args.no_public_copy:
        public_report = ROOT / "app" / "public" / "docs" / report_path.name
        public_report.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(report_path, public_report)
    print(f"Benchmark report written to {report_path}")
    print(f"Protected value retention: {100 * protected_kept / protected_total if protected_total else 100:.1f}%")
    print(f"Semantic heuristic baseline/customized: {100 * baseline_checks / total_checks if total_checks else 0:.1f}% / {100 * customized_checks / total_checks if total_checks else 0:.1f}%")
    print(f"Inference calls: {len(all_times)}; median={statistics.median(all_times):.1f} ms; p95={percentile(all_times, .95):.1f} ms")


if __name__ == "__main__":
    main()

