import { useState } from 'react';
import ProposalStudio from './components/ProposalStudio';
import FreeTextPlayground from './components/FreeTextPlayground';
import PackManagerView from './components/PackManagerView';
import BenchmarkView from './components/BenchmarkView';
import { unloadModel } from './engine';

const pages = [
  { id: 'proposals', label: 'Proposal Studio', marker: '01', description: 'Localize structured proposals' },
  { id: 'playground', label: 'Free Text', marker: '02', description: 'Translate with domain context' },
  { id: 'packs', label: 'Language Packs', marker: '03', description: 'Manage offline languages' },
  { id: 'benchmarks', label: 'Evaluation', marker: '04', description: 'Review local performance' },
] as const;
type Page = typeof pages[number]['id'];

export default function App() {
  const [page, setPage] = useState<Page>('proposals');
  const [modelLoaded, setModelLoaded] = useState(false);
  const [status, setStatus] = useState('All processing stays on this device');
  async function unload() {
    try { await unloadModel(); setModelLoaded(false); setStatus('Model sessions released from memory'); }
    catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
  }
  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#home" onClick={(event) => { event.preventDefault(); setPage('proposals'); }}><span className="brand-mark">SY</span><span><strong>SolYield</strong><small>LOCALIZE · OFFLINE</small></span></a>
      <div className="workspace-label">WORKSPACE <span>LOCAL</span></div>
      <nav aria-label="Main navigation">{pages.map((item) => <button key={item.id} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => setPage(item.id)}><span className="nav-marker">{item.marker}</span><span className="nav-copy"><strong>{item.label}</strong><small>{item.description}</small></span>{page === item.id && <span className="nav-arrow">↗</span>}</button>)}</nav>
      <div className="sidebar-bottom"><span className="status-dot" /><span>Offline-ready workspace</span><small>v0.1 · local browser runtime</small></div>
    </aside>
    <main className="main-column">
      <header className="topbar"><div><span className="breadcrumb">SolYield / </span><strong>{pages.find((item) => item.id === page)?.label}</strong></div><div className="top-actions"><span className={`runtime-pill ${modelLoaded ? 'runtime-active' : ''}`}><span className="status-dot" />{modelLoaded ? 'Model in memory' : 'Model unloaded'}</span><button className="unload-button" disabled={!modelLoaded} onClick={() => void unload()}>Unload model</button></div></header>
      <div className="content-wrap">
        <section className="welcome-row"><div><p className="eyebrow">SOLAR OPERATIONS · MULTILINGUAL</p><h1>{page === 'proposals' ? 'Clear proposals, in every language.' : page === 'playground' ? 'Translation that keeps context.' : page === 'packs' ? 'Your language tools, ready offline.' : 'Measure what runs locally.'}</h1><p className="welcome-copy">{page === 'proposals' ? 'Draft, review, and reuse regional service proposals without losing exact values.' : page === 'playground' ? 'Protect technical values and compare domain-aware translations side by side.' : page === 'packs' ? 'Install or remove regional language packs while sharing local model weights.' : 'Track quality, integrity, and latency on the same local ONNX models.'}</p></div><div className="sun-token"><span>☼</span><small>DEVICE<br />ONLY</small></div></section>
        <div className="privacy-strip"><span className="privacy-icon">⌂</span><span>{status}</span><span className="privacy-separator" /><span>NO SERVER INFERENCE</span></div>
        {page === 'proposals' && <ProposalStudio onModelState={setModelLoaded} />}
        {page === 'playground' && <FreeTextPlayground onModelState={setModelLoaded} />}
        {page === 'packs' && <PackManagerView />}
        {page === 'benchmarks' && <BenchmarkView />}
        <footer><span>SolYield Localize</span><span>Local-first · MIT model bundles</span><span>{status}</span></footer>
      </div>
    </main>
  </div>;
}

