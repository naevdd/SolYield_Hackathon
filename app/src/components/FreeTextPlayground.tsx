import { useEffect, useState } from 'react';
import type { DomainType, Locale, TranslationResult } from '../types';
import { translate } from '../engine';
import { ChunkBuffer } from '../engine/chunkBuffer';
import { indexedDbStorage } from '../adapters/indexedDbStorageAdapter';
import { clearGlossaryCache } from '../engine';

const sampleOptions = [
  { label: 'Solar performance', id: 'T01', source: 'en' as Locale, target: 'ml' as Locale, domain: 'solar' as DomainType },
  { label: 'Battery safety', id: 'T02', source: 'en' as Locale, target: 'hi' as Locale, domain: 'battery_management' as DomainType },
  { label: 'Service billing', id: 'T03', source: 'en' as Locale, target: 'ml' as Locale, domain: 'billing' as DomainType },
  { label: 'Context contrast', id: 'T04', source: 'en' as Locale, target: 'ml' as Locale, domain: 'solar' as DomainType },
  { label: 'General logistics', id: 'T05', source: 'en' as Locale, target: 'hi' as Locale, domain: 'general' as DomainType },
];
const domains: DomainType[] = ['solar', 'battery_management', 'service', 'billing', 'general'];
const locales: Locale[] = ['en', 'ml', 'hi', 'ta', 'sw'];

export default function FreeTextPlayground({ onModelState }: { onModelState: (loaded: boolean) => void }) {
  const [source, setSource] = useState<Locale>('en');
  const [target, setTarget] = useState<Locale>('ml');
  const [domain, setDomain] = useState<DomainType>('solar');
  const [hint, setHint] = useState('');
  const [sampleId, setSampleId] = useState('');
  const [text, setText] = useState('The solar string produced 125.4 kWh today.');
  const [contextResult, setContextResult] = useState<TranslationResult>();
  const [baselineResult, setBaselineResult] = useState<TranslationResult>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [chunks, setChunks] = useState<Array<{ source: string; output: string }>>([]);
  const [pending, setPending] = useState('');
  const [chunkTtft, setChunkTtft] = useState<number>();
  const [glossaryText, setGlossaryText] = useState('[]');
  const [contextContrasts, setContextContrasts] = useState<Array<{ title: string; result: TranslationResult }>>([]);
  const [sourceFallbacks, setSourceFallbacks] = useState<Record<string, string>>({});

  useEffect(() => { void indexedDbStorage.get<unknown[]>(`glossary:${target}`).then((items) => setGlossaryText(JSON.stringify(items ?? [], null, 2))).catch(() => undefined); }, [target]);

  async function loadSample(id: string) {
    const sample = sampleOptions.find((item) => item.id === id);
    if (!sample) return;
    const response = await fetch(`/data/evaluation/texts/${id}_${sample.source}.txt`);
    setText(await response.text()); setSource(sample.source); setTarget(sample.target); setDomain(sample.domain); setHint(''); setSampleId(id);
  }

  async function run() {
    setBusy(true); setMessage('Loading local model…'); setSourceFallbacks({}); onModelState(true);
    try {
      const [baseline, customized] = await Promise.all([
        translate({ text, sourceLanguage: source, targetLanguage: target, context: { domain, mode: 'baseline' } }),
        translate({ text, sourceLanguage: source, targetLanguage: target, context: { domain, hint, mode: 'customized' } }),
      ]);
      setBaselineResult(baseline); setContextResult(customized);
      const integrityFallbacks: Record<string, string> = {};
      if (baseline.warnings.some((warning) => warning.code === 'MISSING_PROTECTED_VALUE' || warning.code === 'ALTERED_SIGN_OR_UNIT')) integrityFallbacks['Baseline · context off'] = text;
      if (customized.warnings.some((warning) => warning.code === 'MISSING_PROTECTED_VALUE' || warning.code === 'ALTERED_SIGN_OR_UNIT')) integrityFallbacks['Customized · context on'] = text;
      setSourceFallbacks(integrityFallbacks);
      const unavailable = [baseline, customized].some((result) => result.warnings.some((warning) => warning.code === 'PACK_NOT_INSTALLED'));
      const protectedValueFallback = Object.keys(integrityFallbacks).length > 0;
      setMessage(unavailable
        ? 'The selected language pack is unavailable. No network translation was attempted.'
        : protectedValueFallback
          ? 'A protected ID or value was not preserved. The original source is shown for the affected result.'
          : 'Translation completed in the local model.');
      if (sampleId === 'T04') {
        const [sewing, neutral] = await Promise.all([
          translate({ text, sourceLanguage: source, targetLanguage: target, context: { domain: 'general', hint: 'sewing instructions', mode: 'customized' } }),
          translate({ text, sourceLanguage: source, targetLanguage: target, context: { domain: 'general', mode: 'customized' } }),
        ]);
        const contrasts = [{ title: 'General · sewing hint', result: sewing }, { title: 'General · no hint', result: neutral }];
        setContextContrasts(contrasts);
      } else setContextContrasts([]);
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); onModelState(false); }
    finally { setBusy(false); }
  }

  async function saveGlossary() {
    try { const parsed = JSON.parse(glossaryText); if (!Array.isArray(parsed)) throw new Error('Glossary must be an array of term objects.'); await indexedDbStorage.set(`glossary:${target}`, parsed); await clearGlossaryCache(); setMessage(`Custom ${target.toUpperCase()} glossary saved on this device.`); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  }

  async function runChunkCase() {
    const fragments = ['INV-', '03 exported 125.', '4 kWh today. ', 'The meter showed -', '2.5 kW. '];
    const buffer = new ChunkBuffer();
    const assembled: string[] = [];
    const emitted: Array<{ source: string; output: string }> = [];
    const started = performance.now();
    let ttft: number | undefined;
    setBusy(true); onModelState(true); setChunks([]); setChunkTtft(undefined);
    for (const fragment of fragments) {
      assembled.push(fragment);
      const result = buffer.push(fragment);
      setPending(result.pending);
      for (const segment of result.segments) {
        const translated = await translate({ text: segment, sourceLanguage: 'en', targetLanguage: target, context: { domain: 'battery_management', protectedTerms: ['INV-03', '125.4 kWh', '-2.5 kW'] } });
        emitted.push({ source: segment, output: translated.text });
        if (ttft === undefined) { ttft = performance.now() - started; setChunkTtft(ttft); }
        setChunks([...emitted]);
      }
    }
    const tail = buffer.push('', true);
    for (const segment of tail.segments) {
      const translated = await translate({ text: segment, sourceLanguage: 'en', targetLanguage: target, context: { domain: 'battery_management', protectedTerms: ['INV-03', '125.4 kWh', '-2.5 kW'] } });
      emitted.push({ source: segment, output: translated.text });
      if (ttft === undefined) { ttft = performance.now() - started; setChunkTtft(ttft); }
    }
    setChunks([...emitted]); setPending(''); setBusy(false);
    setText(assembled.join(''));
    setMessage(`Translated ${emitted.length} complete segment${emitted.length === 1 ? '' : 's'}; first translated segment in ${(ttft ?? 0).toFixed(0)} ms.`);
  }

  return <section className="playground-grid">
    <div className="panel controls">
      <div className="eyebrow">Phase 2 · Free text</div><h2>Translate with context</h2>
      <label>Starter sample<select value={sampleId} onChange={(event) => void loadSample(event.target.value)}><option value="">Choose a sample…</option>{sampleOptions.map((sample) => <option key={sample.id} value={sample.id}>{sample.label}</option>)}</select></label>
      <div className="split-fields"><label>From<select value={source} onChange={(event) => setSource(event.target.value as Locale)}>{locales.map((locale) => <option key={locale} value={locale}>{locale.toUpperCase()}</option>)}</select></label><label>To<select value={target} onChange={(event) => setTarget(event.target.value as Locale)}>{locales.map((locale) => <option key={locale} value={locale}>{locale.toUpperCase()}</option>)}</select></label></div>
      <label>Domain<select value={domain} onChange={(event) => setDomain(event.target.value as DomainType)}>{domains.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select></label>
      <label>Context hint<input value={hint} onChange={(event) => setHint(event.target.value)} placeholder="e.g. sewing instructions" /></label>
      <label>Text to translate<textarea className="input-text" value={text} onChange={(event) => setText(event.target.value)} rows={7} /></label>
      <div className="button-row"><button className="primary" disabled={busy || !text.trim()} onClick={() => void run()}>{busy ? 'Translating…' : 'Compare context on and off'}</button><button className="secondary" onClick={() => void runChunkCase()}>Run chunking sample</button></div>
      {message && <p className="notice" role="status">{message}</p>}
    </div>
    <div className="panel results">
      <div className="eyebrow">Same input · different context mode</div>
      <div className="result-columns">{[{ title: 'Baseline · context off', value: baselineResult }, { title: 'Customized · context on', value: contextResult }, ...contextContrasts.map(({ title, result }) => ({ title, value: result }))].map(({ title, value }) => { const useFallback = Object.hasOwn(sourceFallbacks, title); const protectedValueWarning = value?.warnings.some((warning) => warning.code === 'MISSING_PROTECTED_VALUE' || warning.code === 'ALTERED_SIGN_OR_UNIT'); return <article className="result-card" key={title}><h3>{title}</h3><p className="translated-text">{useFallback ? sourceFallbacks[title] : value?.text ?? 'Run a translation to see the result.'}</p>{useFallback && <p className="warning">Source text fallback is being shown for this result.</p>}{value && <div className="metric-line">{value.metrics.totalMs.toFixed(0)} ms · {value.metrics.tokensPerSec.toFixed(1)} tokens/s</div>}{value?.warnings.map((warning, index) => <div className="warning" key={index}><strong>{warning.code}</strong><span>{warning.message}</span></div>)}{protectedValueWarning && !useFallback && <button className="secondary" onClick={() => setSourceFallbacks((current) => ({ ...current, [title]: text }))}>Use source text fallback</button>}</article>; })}</div>
      <details className="glossary-editor"><summary>Custom glossary for {target.toUpperCase()}</summary><p className="muted">Edit JSON entries with term, preferredTranslations, preserveExact, and domains. Changes stay in IndexedDB on this device.</p><textarea rows={9} value={glossaryText} onChange={(event) => setGlossaryText(event.target.value)} /><button className="secondary" onClick={() => void saveGlossary()}>Save glossary</button></details>
      <div className="chunk-panel"><div><div className="eyebrow">Incremental buffer</div><h3>Sentence and token boundaries</h3><p className="muted">{chunkTtft === undefined ? 'TTFT will appear when the first full segment is translated.' : `Time to first translated segment: ${chunkTtft.toFixed(0)} ms`}</p></div><div className="chunk-stream">{chunks.map((chunk, index) => <span className="chunk" key={index}><strong>Input {index + 1}</strong><br />{chunk.source}<br /><strong>Output</strong><br />{chunk.output}</span>)}{pending && <span className="chunk pending">Buffering: {pending}</span>}{!chunks.length && !pending && <span className="muted">Run the sample to view emitted translations.</span>}</div></div>
    </div>
  </section>;
}

