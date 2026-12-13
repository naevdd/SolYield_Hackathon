# SolYield Offline Localization Engine

A browser-first localization workspace for solar operations. Translation inference runs locally in a Web Worker through ONNX Runtime Web; proposal rendering, pack state, edited glossaries, and saved variants stay on the device.

## Quick start

Requirements: Node.js 20+, Python 3.10+, and about 1 GB of free disk space for both INT8 model bundles.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r scripts/requirements.txt
npm install
npm run sync:data
npm run models:setup
npm run dev
```

Open the Vite URL printed in the terminal. The model download needs an internet connection once. After setup, `npm run build` and `npm run preview` serve a static app with local model files; translation makes no network requests. Keep the local preview server running when working offline.

## What is included

- **Proposal Studio:** Five dynamic templates, ten sample customers, conditional battery content, exact Decimal arithmetic, editable translated fields, IndexedDB variants, and JSON import/export.
- **Free Text:** English, Malayalam, Hindi, and Tamil paths supported by the shared IndicTrans2 bundles; context comparison, protected-value warnings, glossary editing, and chunk buffering. Swahili displays an explicit missing-pack warning.
- **Language Packs:** Install/activate/remove local locale state, shared model references, SHA-256 and size inspection, and no-network missing-pack handling.
- **Evaluation:** Offline corpus scoring and performance report generation with the same ONNX bundle files.

## Models and licenses

`scripts/setup_models.py` downloads the MIT-licensed distilled IndicTrans2 INT8 bundles from Hugging Face, prepares browser tokenizer directories, calculates per-file SHA-256 digests and sizes, and updates `data/packs/catalog.json` and its public copy. Model files are intentionally excluded from Git; rerun the setup script to restore them.

The downloaded bundles currently occupy about 635 MB combined; exact per-file sizes and checksums are recorded in the generated catalog. The local browser runtime does not fetch model assets from Hugging Face.

## Evaluate

```powershell
python scripts/evaluate.py
```

The report records chrF++, BLEU, protected-value retention, cold initialization, warm median/P95 latency, and desktop process memory. Supplied parallel target passages are used only after generation as scoring references. Extra probes have no expected output and are used for timing and integrity coverage. Semantic expectations are listed for human review; do not treat heuristic overlap as proof of meaning preservation.

## Project layout

```text
data/                 Original starter data organized for the application
scripts/              Model setup, data mirroring, and offline evaluator
docs/                 Benchmark output and mobile architecture notes
app/src/engine/       Translation API, worker, context, span protection, validation
app/src/proposal/     Generic rendering, localization drafts, exact financial math
app/src/packs/        Locale lifecycle and shared weight references
app/src/adapters/     Browser ONNX and IndexedDB adapters
app/src/components/   Four application views
```

The mobile document describes an Expo Dev Build/Hermes adapter path. This project does not include a native Expo application.

