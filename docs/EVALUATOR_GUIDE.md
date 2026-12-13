# Evaluator run guide

## Selected model and language scope

The app uses the distilled 200M INT8 IndicTrans2 model pair, about 635 MB combined. It supports English↔Malayalam and English↔Hindi. The evaluated 1B INT8 pair is a separate candidate and is not selected by the app.

## First-time setup

Requirements: Node.js 20+, Python 3.10+, and about 1 GB of free disk space. From the project root in PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r scripts/requirements.txt
npm install
npm run sync:data
python scripts/setup_models.py
npm run dev
```

The initial model setup needs internet access. Open the local Vite URL, then use **Language Packs** to install/activate Malayalam and Hindi. Pack installation verifies the model files against the saved size and SHA-256 manifest. Once the local files are set up, browser inference uses local assets.

## Suggested walkthrough

1. In **Proposal Studio**, select a template and fictional customer. Compare customers with and without a battery, then inspect the rendered proposal and localized fields.
2. In **Free Text**, run the **Context contrast** sample to compare baseline, solar, sewing, and neutral wording.
3. Try a protected-value example. If an identifier or number is missing or altered, the app warns and displays the source-text fallback for that result.
4. Open **Benchmark** to view the measured report and its limitations.

## Reproduce checks

```powershell
npm test
npm run build
python scripts/setup_models.py --verify-only
python scripts/evaluate.py
```

Model verification and evaluation require the model setup above. The benchmark runs through the pinned Python ONNX helper; it does not directly measure browser WASM or mobile performance. Its semantic checks are heuristics, not human translation review. No fluent Malayalam or Hindi speaker reviewed these outputs, and the reports contain examples of known translation errors.

See [BENCHMARK_REPORT.md](BENCHMARK_REPORT.md) for current-model results and [MODEL_COMPARISON.md](MODEL_COMPARISON.md) for the separate 1B candidate comparison.
