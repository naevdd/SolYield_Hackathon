# SolYield Offline Localization Engine

A browser-first localization workspace for solar operations. Translation inference runs locally in a Web Worker through ONNX Runtime Web; proposal rendering, pack state, edited glossaries, and saved variants stay on the device.

## Quick start

Requirements: Node.js 20+, Python 3.10+, and at least 1 GB of free disk space for the two INT8 model bundles and browser runtime.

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

In the app, open **Language Packs** and install/activate **Malayalam** and **Hindi** before translating. This verifies the local model files against the saved manifest and records pack state in this browser. The packs start inactive in a fresh browser profile.

## What is included

- **Proposal Studio:** Five dynamic templates, ten sample customers, conditional battery content, exact Decimal arithmetic, editable translated fields, IndexedDB variants, and JSON import/export.
- **Free Text:** English↔Malayalam and English↔Hindi are the required, evaluated paths. Tamil is an optional third path using the same IndicTrans2 bundles. Swahili is listed in the broader starter-kit data but is not implemented in this build.
- **Proposal data:** Import English template and customer JSON files, edit customer values in a preview-only copy, and export the translated variant and category dictionary as separate locale files.
- **Language Packs:** Install/activate/remove local locale state; installation checks every model asset's size and SHA-256 against the local manifest. Shared model references and offline missing-pack handling are included.
- **Evaluation:** Offline corpus scoring and performance report generation with the same ONNX bundle files.

## Models and licenses

`scripts/setup_models.py` downloads the MIT-licensed **distilled 200M INT8** IndicTrans2 bundles selected for the app from Hugging Face, prepares browser tokenizer directories, calculates per-file SHA-256 digests and sizes, and updates `data/packs/catalog.json` and its public copy. Model files are intentionally excluded from Git and `Source_Code.zip`; rerun the setup script to restore them. The exact repositories, revisions, sizes, checksums, and licenses are recorded in the catalog. `python scripts/setup_models.py --verify-only` checks local files against the saved manifest without accessing the network.

The downloaded bundles currently occupy about 635 MB combined; exact repository revisions, per-file sizes, checksums and licenses are recorded in the generated catalog. The local browser runtime does not fetch model assets from Hugging Face. The npm and Python license metadata inventory is in [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md); regenerate it with `npm run licenses` after installing Python requirements.

## Evaluate

```powershell
npm test
npm run build
python scripts/setup_models.py --verify-only
python scripts/evaluate.py
```

The first two commands run unit checks and create the production build. Manifest verification is offline and requires the model files to have been set up already. The evaluator also requires both model bundles; on a fresh checkout, run `python scripts/setup_models.py` once while online before verifying/evaluating. Its report records chrF++, BLEU, protected-value retention, cold initialization, warm median/P95 latency, and desktop process memory. Supplied parallel target passages are used only after generation as scoring references. Extra probes have no expected output and are used for timing and integrity coverage. Semantic expectations are listed for human review; do not treat heuristic overlap as proof of meaning preservation.

`docs/MODEL_COMPARISON.md` records the separate 1B INT8 candidate evaluation. The app continues to use the smaller 200M INT8 bundles; candidate weights are not in the app, source archive, or model catalog.

For a submission-ready benchmark, regenerate it from the final source/model revision and include the host CPU, RAM, OS, browser/runtime versions, and exact test method. Have fluent Malayalam and Hindi speakers review generated quality; this project does not claim native-speaker approval or mobile performance.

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

## Hackathon scope and submission notes

This build targets the attached Challenge 1 brief's minimum language set: Malayalam plus Hindi, with both directions for each. Tamil remains optional; Swahili is not part of this selected minimum. The broader `data/STARTER_README.md` lists all four regional languages, so it describes a larger scope than the attached challenge brief.

AI assistance was used during implementation and must be accurately disclosed in the official submission. The hackathon terms require each contributor to accept the IP assignment individually and disclose pre-existing work and third-party materials. See [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md) and [SUBMISSION_READINESS.md](docs/SUBMISSION_READINESS.md). No participant acceptance or external submission is recorded by this repository.

Create the source-only submission archive after committing the final source with `python scripts/package_source.py`. It includes a revision marker and excludes Git history, installed dependencies, and local model weights; keep model artifacts separately if the organizer requires them.

