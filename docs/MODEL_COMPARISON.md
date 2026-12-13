# IndicTrans2 model comparison

Generated 2026-12-13 from the same five project passages per direction, evaluator, desktop, and local ONNX Runtime. Detailed outputs are in `BENCHMARK_REPORT.md` (current distilled 200M INT8) and `BENCHMARK_REPORT_1B.md` (1B INT8 candidate). These are Python-helper results, not direct browser-WASM results or native-speaker evaluations.

Candidate repositories: [English→Indic 1B INT8](https://huggingface.co/hari31416/indictrans2-en-indic-1B-ONNX-int8) and [Indic→English 1B INT8](https://huggingface.co/hari31416/indictrans2-indic-en-1B-ONNX-int8). Their model cards state MIT licensing. Candidate weight files are stored outside the project under `Documents\SolYield_1B_Eval_Models`; they are not part of the app or source archive.

## Aggregate comparison

| Measure | Current 200M INT8 | Candidate 1B INT8 | Change |
|---|---:|---:|---:|
| Downloaded model files | 634.7 MB | 2,225.1 MB | +1,590.4 MB |
| Aggregate protected-value retention | 91.4% (106/116) | 89.7% (104/116) | -1.7 points |
| Semantic keyword heuristic, baseline | 70.8% | 73.6% | +2.8 points |
| Semantic keyword heuristic, context customized | 72.2% | 73.6% | +1.4 points |
| Warm inference median | 567.7 ms | 1,304.7 ms | 2.30× slower |
| Warm inference P95 | 1,056.0 ms | 2,477.1 ms | 2.35× slower |
| Peak incremental Python process RSS | 838.8 MB | 3,104.5 MB | +2,265.7 MB |

Keyword rates are screening heuristics, not translation accuracy. The corpus has five passages per direction, and the benchmark does not measure browser or mobile memory/latency.

## Direction-level corpus scores

| Direction | 200M chrF++ / BLEU | 1B chrF++ / BLEU | 200M protected | 1B protected |
|---|---:|---:|---:|---:|
| English → Malayalam | 56.10 / 31.39 | 61.15 / 32.81 | 93.3% | 93.3% |
| Malayalam → English | 65.26 / 43.42 | 68.28 / 52.32 | 100.0% | 85.7% |
| English → Hindi | 58.39 / 33.07 | 57.46 / 31.75 | 93.3% | 100.0% |
| Hindi → English | 69.15 / 50.48 | 70.51 / 56.98 | 78.6% | 78.6% |

## Previously reported examples

- The customized English → Hindi solar sample now retains `INV-03`, `20%`, and `125.4 kWh` in the candidate output. This is an improvement for that example, but the candidate's direction-wide protected-value rate still misses values elsewhere.
- The Malayalam → English billing output now has the clearer sentence “The quotation is valid until 31 January 2027,” but still renders “service subtotal” awkwardly as “sub-amount of services.”
- Hindi → English logistics improves “Do not open the recipient” to “Do not open it before the recipient confirms it.” However, the candidate also says the recipient will “purchase” the package rather than collect it, and phrases the arrival condition awkwardly. That is still a material meaning error.

## Decision

Do not replace the current browser model pack with this candidate based on these results. The 1B candidate gives modest and mixed corpus gains, only a 1.4-point improvement in the customized semantic heuristic, lower protected-value retention, and substantially higher latency, storage, and Python memory use. It also does not resolve all observed meaning errors. Keep the candidate weights in the separate evaluation folder until an explicit model change is chosen.

No fluent Malayalam or Hindi speaker reviewed these outputs. The reports should be presented as automated benchmark evidence only, with that limitation disclosed.
