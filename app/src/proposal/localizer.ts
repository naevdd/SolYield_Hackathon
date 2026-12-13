import type { Locale, ProposalTemplate } from '../types';
import { indexedDbStorage } from '../adapters/indexedDbStorageAdapter';
import { translate } from '../engine';

export interface ProposalVariant { templateId: string; schemaVersion: number; locale: Locale; title: string; fields: Record<string, string>; editedFields: Record<string, boolean>; savedAt: string }
const keyFor = (id: string, version: number, locale: Locale) => `proposal:${id}:${version}:${locale}`;

export async function loadVariant(id: string, version: number, locale: Locale) {
  return await indexedDbStorage.get<ProposalVariant>(keyFor(id, version, locale));
}

export async function saveVariant(variant: ProposalVariant) {
  variant.savedAt = new Date().toISOString();
  await indexedDbStorage.set(keyFor(variant.templateId, variant.schemaVersion, variant.locale), variant);
}

export async function draftVariant(template: ProposalTemplate, locale: Locale, current?: ProposalVariant, onProgress?: (field: string) => void): Promise<ProposalVariant> {
  const variant: ProposalVariant = current ?? { templateId: template.templateId, schemaVersion: template.schemaVersion, locale, title: template.title, fields: {}, editedFields: {}, savedAt: new Date().toISOString() };
  const draft = async (key: string, source: string) => {
    if (variant.editedFields[key]) return;
    onProgress?.(key);
    const result = await translate({ text: source, sourceLanguage: 'en', targetLanguage: locale, context: { domain: 'service', protectedTerms: [...source.matchAll(/\{\{[a-zA-Z0-9_]+\}\}/g)].map((item) => item[0]) } });
    variant.fields[key] = result.text;
  };
  if (!variant.editedFields.title) variant.title = (await translate({ text: template.title, sourceLanguage: 'en', targetLanguage: locale, context: { domain: 'service' } })).text;
  for (const block of template.blocks) {
    if (block.sourceText) await draft(block.id, block.sourceText);
    const columns = block.columns as Array<{ id: string; sourceText: string }> | undefined;
    for (const column of columns ?? []) await draft(`${block.id}.${column.id}`, column.sourceText);
    const labels = block.labels as Record<string, string> | undefined;
    for (const [key, text] of Object.entries(labels ?? {})) await draft(`${block.id}.${key}`, text);
  }
  await saveVariant(variant);
  return variant;
}

export function exportVariant(variant: ProposalVariant): string { return JSON.stringify(variant, null, 2); }

export async function importVariant(source: string): Promise<ProposalVariant> {
  const parsed = JSON.parse(source) as ProposalVariant;
  if (!parsed.templateId || !parsed.locale || !parsed.fields || !parsed.editedFields) throw new Error('This file is not a SolYield proposal variant.');
  await saveVariant(parsed);
  return parsed;
}

