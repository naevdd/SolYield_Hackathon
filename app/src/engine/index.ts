import type { DomainType, Locale, TranslateInput, TranslationResult, TranslationWarning } from '../types';
import type { ModelRuntimeAdapter, StorageAdapter } from '../types';
import { protectSpans } from './spanProtector';
import { applyGlossary, contextualize, translateContextTerms, type GlossaryTerm } from './domainContext';
import { validateAndRestore } from './validator';

export interface TranslationEngineDependencies {
  modelRuntime: ModelRuntimeAdapter;
  storage: StorageAdapter;
  isLocaleInstalled(locale: Locale): Promise<boolean>;
  loadBundledGlossary(locale: Locale): Promise<GlossaryTerm[]>;
}

let dependencies: TranslationEngineDependencies | undefined;

/** Inject platform-specific inference, persistence, and pack state at the app boundary. */
export function configureTranslationEngine(next: TranslationEngineDependencies) {
  dependencies = next;
  glossaryCache = new Map<Locale, Promise<GlossaryTerm[]>>();
}

function engineDependencies() {
  if (!dependencies) throw new Error('Translation engine adapters have not been configured.');
  return dependencies;
}

let glossaryCache = new Map<Locale, Promise<GlossaryTerm[]>>();

async function glossary(locale: Locale): Promise<GlossaryTerm[]> {
  const existing = glossaryCache.get(locale);
  if (existing) return existing;
  const load = Promise.all([
    engineDependencies().loadBundledGlossary(locale).catch(() => []),
    engineDependencies().storage.get<GlossaryTerm[]>(`glossary:${locale}`).catch(() => []),
  ]).then(([bundled, custom]) => [...bundled, ...(custom ?? [])]);
  glossaryCache.set(locale, load);
  return load;
}

export async function translate(input: TranslateInput): Promise<TranslationResult> {
  const totalStart = performance.now();
  const context = input.context ?? { domain: 'general' as DomainType };
  const warnings: TranslationWarning[] = [];
  const engine = engineDependencies();
  const sourceInstalled = input.sourceLanguage === 'en' || await engine.isLocaleInstalled(input.sourceLanguage);
  const targetInstalled = input.targetLanguage === 'en' || await engine.isLocaleInstalled(input.targetLanguage);
  if (!sourceInstalled || !targetInstalled) {
    const missing = !sourceInstalled ? input.sourceLanguage : input.targetLanguage;
    return { text: input.text, warnings: [{ code: 'PACK_NOT_INSTALLED', message: `${missing.toUpperCase()} language pack is not installed. No network request was made.` }], metrics: { totalMs: performance.now() - totalStart, preprocessMs: 0, inferenceMs: 0, postprocessMs: 0, tokensPerSec: 0 } };
  }
  if (input.sourceLanguage === input.targetLanguage) return { text: input.text, warnings, metrics: { totalMs: performance.now() - totalStart, preprocessMs: 0, inferenceMs: 0, postprocessMs: 0, tokensPerSec: 0 } };
  const prepStart = performance.now();
  const customized = context.mode !== 'baseline';
  const domain = context.domain;
  const prepared = customized ? contextualize(input.text, domain, context.hint) : { text: input.text, ambiguous: false };
  const protectedText = protectSpans(prepared.text, context.protectedTerms);
  const preprocessMs = performance.now() - prepStart;
  const inferStart = performance.now();
  let raw: string;
  let tokens = 0;
  if (input.targetLanguage === 'sw' || input.sourceLanguage === 'sw') {
    warnings.push({ code: 'PACK_NOT_INSTALLED', message: 'Swahili translation is not available offline in this build.' });
    return { text: input.text, warnings, metrics: { totalMs: performance.now() - totalStart, preprocessMs, inferenceMs: 0, postprocessMs: 0, tokensPerSec: 0 } };
  }
  const inferred = await engine.modelRuntime.translate(protectedText.text, input.sourceLanguage, input.targetLanguage);
  raw = inferred.text;
  tokens = inferred.tokens;
  const inferenceMs = performance.now() - inferStart;
  const postStart = performance.now();
  const restored = validateAndRestore(raw, protectedText.spans);
  warnings.push(...restored.warnings);
  if (prepared.ambiguous) warnings.push({ code: 'AMBIGUOUS_TERM_NEUTRAL', message: '“String” is ambiguous without a domain hint; neutral wording was preserved.' });
  let text = restored.text;
  if (customized) {
    text = translateContextTerms(text, input.targetLanguage, domain);
    text = applyGlossary(text, input.targetLanguage, domain, await glossary(input.targetLanguage));
  }
  const postprocessMs = performance.now() - postStart;
  const totalMs = performance.now() - totalStart;
  return { text, warnings, metrics: { totalMs, preprocessMs, inferenceMs, postprocessMs, tokensPerSec: inferenceMs > 0 ? tokens / (inferenceMs / 1000) : 0 } };
}

export async function unloadModel() { await engineDependencies().modelRuntime.unload(); }
export async function clearGlossaryCache() { glossaryCache = new Map(); }

