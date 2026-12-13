import type { Locale } from '../types';
import { indexedDbStorage } from '../adapters/indexedDbStorageAdapter';

export interface PackCatalogEntry { locale: Locale; version: string; directions: string[]; dependencies: string[]; categories: string; glossary: string; status?: string; active?: boolean; assets?: Array<{ id: string; path: string; sizeBytes: number; sha256: string; license: string }> }
export interface PackCatalog { schemaVersion: number; packs: PackCatalogEntry[]; assets: Array<{ id: string; candidate: string; status: string; path?: string; sizeBytes?: number; sha256?: string; license?: string; version?: string }> }
export type PackState = Record<Locale, { installed: boolean; active: boolean }>;
const stateKey = 'packs:state';

export async function loadCatalog(): Promise<PackCatalog> {
  const response = await fetch('/data/packs/catalog.json');
  if (!response.ok) throw new Error('Language pack catalog could not be loaded.');
  return await response.json() as PackCatalog;
}

export async function loadPackState(catalog?: PackCatalog): Promise<PackState> {
  const stored = await indexedDbStorage.get<PackState>(stateKey);
  if (stored) return stored;
  const source = catalog ?? await loadCatalog();
  const state = Object.fromEntries((['en', 'ml', 'hi', 'ta', 'sw'] as Locale[]).map((locale) => {
    const pack = source.packs.find((item) => item.locale === locale);
    return [locale, { installed: locale === 'en' || pack?.status === 'installed', active: locale === 'en' || Boolean(pack?.active) }];
  })) as PackState;
  return state;
}

async function save(state: PackState) { await indexedDbStorage.set(stateKey, state); }

export async function activatePack(locale: Locale): Promise<PackState> {
  const state = await loadPackState();
  if (!state[locale].installed) throw new Error(`${locale} pack is not installed.`);
  state[locale].active = true;
  await save(state);
  return state;
}

export async function installPack(locale: Locale): Promise<PackState> {
  if (locale === 'sw') throw new Error('Swahili is not included in the offline model bundles.');
  const state = await loadPackState();
  state[locale] = { installed: true, active: true };
  await save(state);
  return state;
}

export async function removePack(locale: Locale): Promise<PackState> {
  if (locale === 'en') throw new Error('English is the source language and cannot be removed.');
  const state = await loadPackState();
  state[locale] = { installed: false, active: false };
  await save(state);
  return state;
}

export function sharedAssetReferences(state: PackState): Record<string, number> {
  const refs = { 'indic-en': 0, 'en-indic': 0 };
  for (const locale of ['ml', 'hi', 'ta'] as Locale[]) if (state[locale]?.installed) { refs['indic-en'] += 1; refs['en-indic'] += 1; }
  return refs;
}

