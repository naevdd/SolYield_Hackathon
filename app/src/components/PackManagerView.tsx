import { useEffect, useState } from 'react';
import type { Locale } from '../types';
import { activatePack, installPack, loadCatalog, loadPackState, removePack, sharedAssetReferences, type PackCatalog, type PackState } from '../packs/packManager';

const regions: Array<{ locale: Locale; name: string; script: string }> = [
  { locale: 'ml', name: 'Malayalam', script: 'മലയാളം' }, { locale: 'hi', name: 'Hindi', script: 'हिन्दी' },
  { locale: 'ta', name: 'Tamil', script: 'தமிழ்' }, { locale: 'sw', name: 'Swahili', script: 'Kiswahili' },
];

export default function PackManagerView() {
  const [catalog, setCatalog] = useState<PackCatalog>();
  const [state, setState] = useState<PackState>();
  const [modelsPresent, setModelsPresent] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { void loadCatalog().then(async (result) => { setCatalog(result); setState(await loadPackState()); }); void Promise.all(['/models/en-indic/encoder_model.onnx', '/models/indic-en/encoder_model.onnx'].map((url) => fetch(url, { method: 'HEAD' }).then((response) => response.ok).catch(() => false))).then((results) => setModelsPresent(results.every(Boolean))); }, []);
  const refs = state ? sharedAssetReferences(state) : { 'indic-en': 0, 'en-indic': 0 };
  async function update(action: 'install' | 'activate' | 'remove', locale: Locale) {
    if (action !== 'remove' && !modelsPresent) { setMessage('Download the ONNX bundles with npm run models:setup before installing an offline language pack.'); return; }
    try {
      if (action === 'install') setMessage(`Checking ${locale.toUpperCase()} model files and SHA-256 values…`);
      const next = action === 'install' ? await installPack(locale, setMessage) : action === 'activate' ? await activatePack(locale) : await removePack(locale);
      setState(next); setMessage(`${locale.toUpperCase()} pack ${action === 'remove' ? 'removed' : action === 'activate' ? 'activated' : 'installed'} locally.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  }
  return <section className="panel pack-page"><div className="page-heading"><div><div className="eyebrow">Language pack lifecycle</div><h2>Offline language packs</h2><p className="muted">Install verifies every manifest file before activating the locale. Shared ONNX weights are reused across Indic languages.</p></div><span className={`badge ${modelsPresent ? 'good' : 'warn'}`}>{modelsPresent ? 'Shared model files detected' : 'Model files missing'}</span></div>
    <div className="asset-summary">{catalog?.assets.map((asset) => <div className="asset-row" key={asset.id}><div><strong>{asset.id}</strong><span>{asset.candidate}</span></div><div className="asset-meta"><span>{asset.sizeBytes ? `${(asset.sizeBytes / 1_000_000).toFixed(1)} MB` : 'Not downloaded'}</span><code>{asset.sha256 ? `${asset.sha256.slice(0, 14)}…` : 'SHA-256 pending'}</code><span>{asset.license ?? 'MIT'}</span></div></div>)}</div>
    <div className="pack-grid">{regions.map(({ locale, name, script }) => { const pack = catalog?.packs.find((entry) => entry.locale === locale); const packState = state?.[locale]; const unsupported = locale === 'sw'; const dependencies = unsupported ? [] : pack?.dependencies ?? []; const licenses = dependencies.map((id) => catalog?.assets.find((asset) => asset.id === id)?.license).filter(Boolean); return <article className="pack-card" key={locale}><div className="pack-card-head"><span className="pack-code">{locale.toUpperCase()}</span><span className={`badge ${packState?.installed ? 'good' : unsupported ? 'muted-badge' : 'warn'}`}>{unsupported ? 'Not included' : packState?.installed ? packState.active ? 'Active' : 'Installed' : 'Available'}</span></div><h3>{name}</h3><div className="script-sample">{script}</div><p className="muted">{unsupported ? 'Translation is not implemented in this build.' : pack?.directions.join(' · ') ?? `${locale} translation`}</p><div className="pack-details"><span>Version {unsupported ? '—' : pack?.version ?? '0.1'}</span><span>Model license {licenses.length ? [...new Set(licenses)].join(', ') : 'Not available'}</span><span>Shared dependencies: {dependencies.length ? dependencies.join(', ') : 'None in this build'}</span></div><div className="button-row">{packState?.installed ? <><button className="secondary" disabled={packState.active} onClick={() => void update('activate', locale)}>Activate</button><button className="ghost-danger" onClick={() => void update('remove', locale)}>Remove</button></> : <button className="secondary" disabled={unsupported || !modelsPresent} onClick={() => void update('install', locale)}>{unsupported ? 'Unavailable offline' : 'Install and verify pack'}</button>}</div></article>; })}</div>
    <div className="reference-counts"><span>en-indic model references: <strong>{refs['en-indic']}</strong></span><span>indic-en model references: <strong>{refs['indic-en']}</strong></span></div>{message && <p className="notice" role="status">{message}</p>}
  </section>;
}

