import type { Locale } from '../types';
import { indexedDbStorage } from '../adapters/indexedDbStorageAdapter';

export interface PackCatalogEntry { locale: Locale; version: string; directions: string[]; dependencies: string[]; categories: string; glossary: string; status?: string; active?: boolean; assets?: Array<{ id: string; path: string; sizeBytes: number; sha256: string; license: string }> }
export interface PackAssetFile { path: string; sizeBytes: number; sha256: string }
export interface PackCatalogAsset { id: string; candidate: string; status: string; path?: string; sizeBytes?: number; sha256?: string; license?: string; version?: string; files?: PackAssetFile[] }
export interface PackCatalog { schemaVersion: number; packs: PackCatalogEntry[]; assets: PackCatalogAsset[] }
export type PackState = Record<Locale, { installed: boolean; active: boolean }>;
const stateKey = 'packs:state:v2';

export async function loadCatalog(): Promise<PackCatalog> {
  const response = await fetch('/data/packs/catalog.json');
  if (!response.ok) throw new Error('Language pack catalog could not be loaded.');
  return await response.json() as PackCatalog;
}

export async function loadPackState(): Promise<PackState> {
  const stored = await indexedDbStorage.get<PackState>(stateKey);
  if (stored) return stored;
  const state = Object.fromEntries((['en', 'ml', 'hi', 'ta', 'sw'] as Locale[]).map((locale) => {
    return [locale, { installed: locale === 'en', active: locale === 'en' }];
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

const verifiedAssetKey = (asset: PackCatalogAsset) => `packs:verified:${asset.id}:${asset.version}:${asset.sha256}`;

async function verifyAsset(asset: PackCatalogAsset, onProgress?: (message: string) => void) {
  if (!asset.path || !asset.files?.length) throw new Error(`No model manifest is available for ${asset.id}. Run npm run models:setup first.`);
  if (await indexedDbStorage.get<boolean>(verifiedAssetKey(asset))) return;
  for (const [index, file] of asset.files.entries()) {
    const relative = file.path.split('/').map(encodeURIComponent).join('/');
    const response = await fetch(`${asset.path.replace(/\/$/, '')}/${relative}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Could not read ${asset.id}/${file.path}; reinstall the model bundle with npm run models:setup.`);
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength !== file.sizeBytes) throw new Error(`Size check failed for ${asset.id}/${file.path}. Run npm run models:setup to restore the bundle.`);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const actual = [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');
    if (actual !== file.sha256) throw new Error(`SHA-256 check failed for ${asset.id}/${file.path}. Run npm run models:setup to restore the bundle.`);
    onProgress?.(`Verified ${asset.id}: ${index + 1}/${asset.files.length} files`);
  }
  await indexedDbStorage.set(verifiedAssetKey(asset), true);
}

export async function installPack(locale: Locale, onProgress?: (message: string) => void): Promise<PackState> {
  if (locale === 'sw') throw new Error('Swahili is not included in the offline model bundles.');
  const catalog = await loadCatalog();
  const pack = catalog.packs.find((item) => item.locale === locale);
  if (!pack) throw new Error(`No ${locale.toUpperCase()} pack is present in the catalog.`);
  const assets = pack.dependencies.map((id) => catalog.assets.find((asset) => asset.id === id));
  if (assets.some((asset) => !asset)) throw new Error(`A required model asset for ${locale.toUpperCase()} is missing from the catalog.`);
  for (const asset of assets as PackCatalogAsset[]) await verifyAsset(asset, onProgress);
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

