# SolYield Challenge 1 submission readiness

## Selected compliance scope

This project targets the attached Challenge 1 brief's minimum language set: English↔Malayalam and English↔Hindi. Both directions for both regional languages are required. Tamil and Swahili are optional under that brief; this build has an optional Tamil pack path and no Swahili model. The broader starter-kit README names all four regional languages, so it expresses a wider scope than the selected official brief minimum.

## Project-side checklist

- [x] Local browser application; inference runs in a browser worker with local ONNX model files.
- [x] Proposal studio with five supplied templates, ten supplied customer records, conditional battery rendering, dynamic services and exact decimal financial calculations.
- [x] Import English template/customer JSON; edit customer data in a local preview copy; import, save, and separately export a translated variant and locale category dictionary.
- [x] Free-text paths cover English↔Malayalam and English↔Hindi; context comparison, editable glossary, protected-value warnings, explicit source-text fallback, and optional chunking.
- [x] Language pack activation validates each listed model file's size and SHA-256 before first activation. The manifest is generated with `npm run models:setup` and can be checked offline with `python scripts/setup_models.py --verify-only`.
- [x] Model repositories, revisions, sizes, file checksums, and model licenses are recorded in `data/packs/catalog.json`.
- [x] Expo/Hermes architecture notes describe a native adapter path and explicitly make no mobile performance claim.
- [x] Build, unit tests, offline model-manifest verification, and benchmark regeneration were run for this source revision. See `BENCHMARK_REPORT.md` for measured quality and limits.
- [x] `THIRD_PARTY_NOTICES.md` inventories locked npm dependencies, declared and installed Python dependencies with available license metadata, model references, and AI-assistance disclosure.

## Participant actions still required

- Generate the source-only archive from the final clean commit with `python scripts/package_source.py`. It writes `Source_Code.zip` with a revision marker and excludes Git history, installed dependencies, and local model weights; restore the model files separately with `python scripts/setup_models.py` if needed.
- [ ] Confirm every contributor individually accepted the current hackathon terms and has rights or permission for submitted contributions and incorporated Background IP.
- [ ] Review the terms' assignment of submitted New IP and licence for incorporated Background IP; confirm they are acceptable before submitting.
- [ ] Confirm the public repository or evaluator access, then record the final commit SHA after the last change is pushed. The configured remote is `https://github.com/naevdd/SolYield_Hackathon.git`.
- [ ] Upload `Source_Code.zip` from the final code revision, `Demo_Video.mp4` (maximum five minutes), and `Written_Assessment.pdf` to the participant's named Google Drive folder; share the parent folder with viewer access and downloads enabled.
- [ ] Complete the official Google Form, declarations, participant details, and final submission before the event deadline. This project does not submit to Drive or the form.
- [ ] Complete the assessment independently by hand after the official questions are released. AI assistance and external help are prohibited during that assessment.
- [ ] Disclose AI-assisted work, pre-existing work, model/data/library sources, exact revisions, and applicable obligations in the official submission. The local dependency inventory is metadata, not a legal determination; review package notices before redistribution.
- [ ] Have fluent Malayalam and Hindi speakers review translation meaning and terminology. The automated semantic checks are heuristics, not native review.

## Model artifact declaration

The app uses public, pre-quantized INT8 IndicTrans2 ONNX bundles referenced in the catalog. This project does not fine-tune, quantize, or convert model weights. Under the submission guide's distinction, these existing public artifacts do not by themselves require a `Custom_Models.zip`; confirm the form's model-customization answer against the actual final files and actions.

## Known measurement limits

The benchmark measures the Python ONNX evaluator on this desktop, not browser WASM or a mobile device. Peak Python RSS is not browser incremental memory. The report includes the test host and method; do not present these figures as Android/iOS performance. Performance targets in the brief are aspirational, and actual latency and translation-quality results are reported without claiming those targets were met.
