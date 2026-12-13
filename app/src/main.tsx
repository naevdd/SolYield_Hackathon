import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { configureTranslationEngine } from './engine';
import { browserOnnxAdapter } from './adapters/browserOnnxAdapter';
import { indexedDbStorage } from './adapters/indexedDbStorageAdapter';
import { loadPackState } from './packs/packManager';

configureTranslationEngine({
  modelRuntime: browserOnnxAdapter,
  storage: indexedDbStorage,
  isLocaleInstalled: async (locale) => {
    const state = await loadPackState();
    return Boolean(state[locale]?.installed && state[locale]?.active);
  },
  loadBundledGlossary: async (locale) => {
    const response = await fetch(`/data/packs/${locale}/glossary.json`);
    if (!response.ok) return [];
    const data = await response.json() as { terms?: import('./engine/domainContext').GlossaryTerm[] };
    return data.terms ?? [];
  },
});

createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>,
);

