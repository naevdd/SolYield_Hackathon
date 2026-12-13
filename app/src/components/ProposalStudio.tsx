import { useEffect, useMemo, useState } from 'react';
import type { Locale, ProposalCustomer, ProposalTemplate } from '../types';
import { renderProposal } from '../proposal/renderer';
import { draftVariant, exportVariant, importVariant, loadVariant, saveVariant, type ProposalVariant } from '../proposal/localizer';
import { indexedDbStorage } from '../adapters/indexedDbStorageAdapter';
import { translate } from '../engine';

const locales: Locale[] = ['ml', 'hi', 'ta'];
const templatesUrl = '/data/proposals/templates';
type BaseCategories = { translations?: Record<string, Record<string, Record<string, string>>> };
type LocaleCategories = { translations?: Record<string, Record<string, string>> };

export default function ProposalStudio({ onModelState }: { onModelState: (loaded: boolean) => void }) {
  const [templates, setTemplates] = useState<ProposalTemplate[]>([]);
  const [customers, setCustomers] = useState<ProposalCustomer[]>([]);
  const [dictionary, setDictionary] = useState<Record<string, unknown>>({});
  const [templateId, setTemplateId] = useState('annual_maintenance');
  const [customerId, setCustomerId] = useState('DEMO-C-001');
  const [locale, setLocale] = useState<Locale>('ml');
  const [variant, setVariant] = useState<ProposalVariant>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [categoryText, setCategoryText] = useState('');
  const [fileText, setFileText] = useState('');

  useEffect(() => {
    void Promise.all([
      fetch('/data/proposals/customers/customer_01.json').then((response) => response.json()),
      Promise.all(['annual_maintenance', 'asset_care', 'performance_service', 'safety_service', 'service_renewal'].map((id) => fetch(`${templatesUrl}/${id}.json`).then((response) => response.json()))),
    ]).then(async ([firstCustomer, loadedTemplates]) => {
      const allCustomers = await Promise.all(Array.from({ length: 10 }, (_, index) => fetch(`/data/proposals/customers/customer_${String(index + 1).padStart(2, '0')}.json`).then((response) => response.json())));
      setCustomers(allCustomers);
      setTemplates(loadedTemplates);
      setCustomerId(firstCustomer.customerId);
    }).catch((error) => setMessage(error instanceof Error ? error.message : String(error)));
  }, []);

  const template = templates.find((item) => item.templateId === templateId);
  const customer = customers.find((item) => item.customerId === customerId);
  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      Promise.all([
        fetch('/data/dictionaries/categories.json').then((response) => response.json() as Promise<BaseCategories>),
        fetch(`/data/packs/${locale}/categories.json`).then((response) => response.ok ? response.json() as Promise<LocaleCategories> : ({} as LocaleCategories)).catch(() => ({} as LocaleCategories)),
        indexedDbStorage.get<Record<string, Record<string, string>>>(`categories:${locale}`),
      ]),
      template ? loadVariant(template.templateId, template.schemaVersion, locale) : Promise.resolve(undefined),
    ]).then(([[base, pack, overrides], saved]) => {
      const baseLocale = base.translations?.[locale] ?? {};
      const packTranslations = pack.translations ?? {};
      const merged = structuredClone(baseLocale);
      for (const [group, entries] of Object.entries(packTranslations)) merged[group] = { ...(merged[group] ?? {}), ...entries };
      for (const [group, entries] of Object.entries(overrides ?? {})) merged[group] = { ...(merged[group] ?? {}), ...entries };
      if (!cancelled) { setDictionary({ translations: { [locale]: merged } }); setCategoryText(JSON.stringify(merged, null, 2)); setVariant(saved); }
    });
    return () => { cancelled = true; };
  }, [locale, templateId, template]);

  const rendered = useMemo(() => template && customer ? renderProposal(template, customer, locale, dictionary, variant) : undefined, [template, customer, locale, dictionary, variant]);
  const fields = useMemo(() => template?.blocks.flatMap((block) => [block.id, ...((block.columns as Array<{ id: string }> | undefined) ?? []).map((column) => `${block.id}.${column.id}`), ...Object.keys((block.labels as Record<string, string> | undefined) ?? {}).map((key) => `${block.id}.${key}`)]).filter((key) => key !== 'services') ?? [], [template]);

  async function translateTemplate() {
    if (!template) return;
    setBusy(true); setMessage('Drafting localized template fields…'); onModelState(true);
    try {
      const next = await draftVariant(template, locale, variant, (field) => setMessage(`Translating ${field}…`));
      setVariant({ ...next });
      setMessage('Draft complete. Review before use.');
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); onModelState(false); }
    finally { setBusy(false); }
  }

  async function translateCategories() {
    const current = (dictionary as { translations?: Record<string, Record<string, Record<string, string>>> }).translations?.[locale] ?? {};
    const next = structuredClone(current);
    const pairs: Array<[string, string, string]> = [];
    const baseResponse = await fetch('/data/dictionaries/categories.json');
    const base = await baseResponse.json() as BaseCategories;
    for (const [group, entries] of Object.entries(base.translations?.en ?? {})) {
      next[group] ??= {};
      for (const [key, value] of Object.entries(entries)) if (!next[group][key]) pairs.push([group, key, value]);
    }
    if (!pairs.length) { setMessage('All seed category labels are present.'); return; }
    setBusy(true); onModelState(true); setMessage(`Translating ${pairs.length} missing category labels…`);
    try {
      for (const [group, key, value] of pairs) next[group][key] = (await translate({ text: value, sourceLanguage: 'en', targetLanguage: locale, context: { domain: 'service' } })).text;
      await indexedDbStorage.set(`categories:${locale}`, next);
      setDictionary({ translations: { [locale]: next } });
      setCategoryText(JSON.stringify(next, null, 2));
      setMessage('Missing category labels drafted. Review them before use.');
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }

  async function updateField(key: string, value: string) {
    if (!variant) return;
    const next = { ...variant, fields: { ...variant.fields, [key]: value }, editedFields: { ...variant.editedFields, [key]: true } };
    setVariant(next);
    await saveVariant(next);
  }

  async function importJson() {
    try { const next = await importVariant(fileText); setVariant(next); setMessage('Variant imported and saved locally.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  }

  async function saveCategories() {
    try {
      const parsed = JSON.parse(categoryText) as Record<string, Record<string, string>>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Category translations must be an object keyed by category group.');
      await indexedDbStorage.set(`categories:${locale}`, parsed);
      setDictionary({ translations: { [locale]: parsed } });
      setMessage(`Category edits saved for ${locale.toUpperCase()}.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  }

  return <section className="page-grid">
    <div className="panel controls">
      <div className="eyebrow">Phase 1 · Proposal localization</div>
      <h2>Build a regional proposal</h2>
      <label>Template<select value={templateId} onChange={(event) => setTemplateId(event.target.value)}>{templates.map((item) => <option key={item.templateId} value={item.templateId}>{item.title}</option>)}</select></label>
      <label>Customer<select value={customerId} onChange={(event) => setCustomerId(event.target.value)}>{customers.map((item) => <option key={item.customerId} value={item.customerId}>{item.customerName} · {item.proposalId}</option>)}</select></label>
      <label>Proposal language<select value={locale} onChange={(event) => setLocale(event.target.value as Locale)}>{locales.map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}</select></label>
      <div className="button-row"><button className="primary" disabled={busy || !template} onClick={() => void translateTemplate()}>{busy ? 'Working…' : 'Translate missing fields'}</button><button className="secondary" disabled={busy} onClick={() => void translateCategories()}>Translate categories</button></div>
      <div className="button-row"><button className="secondary" disabled={!variant} onClick={() => { if (variant) void saveVariant(variant).then(() => setMessage('Proposal variant saved locally.')); }}>Save draft</button><button className="secondary" onClick={() => { if (!variant) return; const blob = new Blob([exportVariant(variant)], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${variant.templateId}-${variant.locale}.json`; link.click(); URL.revokeObjectURL(link.href); }}>Export JSON</button></div>
      <details><summary>Import variant JSON</summary><textarea value={fileText} onChange={(event) => setFileText(event.target.value)} placeholder="Paste an exported variant JSON" /><button className="secondary" onClick={() => void importJson()}>Import and save</button></details>
      <details><summary>Edit localized categories</summary><p className="muted">Review the locale’s category translations. Keys remain canonical IDs.</p><textarea value={categoryText} onChange={(event) => setCategoryText(event.target.value)} /><button className="secondary" onClick={() => void saveCategories()}>Save category edits</button></details>
      {message && <p className="notice" role="status">{message}</p>}
    </div>
    <div className="panel proposal-preview">
      <div className="preview-head"><div><div className="eyebrow">Live preview</div><h2>{rendered?.title ?? template?.title ?? 'Loading templates…'}</h2></div><span className="badge">{locale.toUpperCase()} draft</span></div>
      {customer && <div className="customer-strip"><span>{customer.customerName}</span><span>{customer.siteId}</span><span>{customer.plantCapacityKWp} kWp</span><span>{customer.hasBattery ? 'Battery included' : 'No battery'}</span></div>}
      {rendered?.blocks.map((block) => <article className="proposal-block" key={block.id}>
        {block.type === 'serviceTable' ? <><h3>{block.text}</h3><table><thead><tr>{Object.keys(block.rows?.[0] ?? {}).map((key) => <th key={key}>{key}</th>)}</tr></thead><tbody>{block.rows?.map((row, index) => <tr key={index}>{Object.entries(row).map(([key, value]) => <td key={key}>{value}</td>)}</tr>)}</tbody></table></> : block.totals ? <div className="totals">{Object.entries(block.totals).map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div> : <label className="proposal-edit"><span>{block.id}</span><textarea value={variant?.fields[block.id] ?? block.text ?? ''} onChange={(event) => void updateField(block.id, event.target.value)} /></label>}
      </article>)}
      {fields.length > 0 && <details className="field-editor"><summary>Review translated table headers and totals</summary>{fields.filter((key) => key.includes('.')).map((key) => <label key={key}><span>{key}</span><input value={variant?.fields[key] ?? ''} onChange={(event) => void updateField(key, event.target.value)} /></label>)}</details>}
    </div>
  </section>;
}

