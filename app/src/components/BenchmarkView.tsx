import { useEffect, useState } from 'react';

export default function BenchmarkView() {
  const [report, setReport] = useState('No benchmark report has been generated yet. Run `npm run evaluate` after the local model setup.');
  useEffect(() => { void fetch('/docs/BENCHMARK_REPORT.md').then(async (response) => { if (response.ok) setReport(await response.text()); }).catch(() => undefined); }, []);
  return <section className="panel benchmark-page"><div className="page-heading"><div><div className="eyebrow">Offline evaluation</div><h2>Benchmark report</h2><p className="muted">All inference runs locally with the downloaded ONNX bundles.</p></div><span className="badge">Desktop · WASM</span></div><div className="benchmark-kpis"><article><span>Directions</span><strong>en ↔ ml · en ↔ hi</strong></article><article><span>Quality metrics</span><strong>chrF++ · BLEU</strong></article><article><span>Integrity</span><strong>Protected values · semantic checks</strong></article><article><span>Performance</span><strong>Cold · median · P95 · RAM</strong></article></div><pre className="report-view">{report}</pre></section>;
}

