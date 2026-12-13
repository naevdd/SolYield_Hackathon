import type { DomainType, Locale } from '../types';

const substitutions: Record<Locale, Partial<Record<DomainType, Record<string, string>>>> = {
  en: {},
  ml: {
    solar: { 'solar string': 'സോളാർ സ്ട്രിംഗ്', plant: 'സോളാർ പ്ലാന്റ്', export: 'ഗ്രിഡിലേക്ക് വൈദ്യുതി കയറ്റുമതി', trip: 'സർക്യൂട്ട് ബ്രേക്കർ ട്രിപ്പ്' },
    battery_management: { charge: 'ചാർജ്', cell: 'ബാറ്ററി സെൽ' },
    billing: { charge: 'നിരക്ക്' },
    general: { plant: 'ചെടി', string: 'നൂൽ', trip: 'യാത്ര', cell: 'കോശം' },
  },
  hi: {
    solar: { 'solar string': 'सोलर स्ट्रिंग', plant: 'सौर संयंत्र', export: 'ग्रिड में बिजली निर्यात', trip: 'सर्किट ब्रेकर ट्रिप' },
    battery_management: { charge: 'चार्ज', cell: 'बैटरी सेल' },
    billing: { charge: 'शुल्क' },
    general: { plant: 'पौधा', string: 'धागा', trip: 'यात्रा', cell: 'कोशिका' },
  },
  ta: { solar: { plant: 'சூரிய மின் நிலையம்' }, general: { plant: 'தாவரம்' } },
  sw: {},
};

export interface GlossaryTerm { term: string; preferredTranslations?: Record<string, string>; preserveExact?: boolean; domains?: DomainType[] }

export function contextualize(text: string, domain: DomainType, hint?: string): { text: string; ambiguous: boolean } {
  let result = text;
  const lowerHint = (hint ?? '').toLowerCase();
  const hasString = /\bstring\b/i.test(text);
  if (hasString && (domain === 'solar' || /pv|photovoltaic/.test(lowerHint))) {
    result = result.replace(/\bstring\b/gi, (match, offset: number, source: string) =>
      /\bsolar\s+$/i.test(source.slice(0, offset)) ? match : 'solar string');
  } else if (hasString && domain === 'general' && /sewing|thread|tailoring/.test(lowerHint)) {
    result = result.replace(/\bstring\b/gi, 'thread');
  }
  if (domain === 'solar') {
    result = result.replace(/\bplant\b/gi, 'solar power plant').replace(/\bexport\b/gi, 'grid electricity export').replace(/\btrip\b/gi, 'circuit breaker trip');
  }
  if (domain === 'battery_management') result = result.replace(/\bcharge\b/gi, 'electrical charge').replace(/\bcell\b/gi, 'battery cell');
  if (domain === 'billing') result = result.replace(/\bcharge\b/gi, 'service fee');
  if (domain === 'general') result = result.replace(/\bplant\b/gi, 'living plant');
  return { text: result, ambiguous: hasString && domain === 'general' && !/sewing|thread|tailoring/.test(lowerHint) };
}

export function applyGlossary(text: string, locale: Locale, domain: DomainType, terms: GlossaryTerm[] = []): string {
  let result = text;
  const preferred = [...terms].filter((term) => !term.domains?.length || term.domains.includes(domain)).sort((a, b) => b.term.length - a.term.length);
  for (const term of preferred) {
    const translation = term.preferredTranslations?.[locale];
    if (!translation || term.preserveExact) continue;
    result = result.replace(new RegExp(term.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), translation);
  }
  const exact: RegExpExecArray | null = null;
  void exact;
  return result;
}

export function translateContextTerms(text: string, locale: Locale, domain: DomainType): string {
  const mappings = substitutions[locale][domain] ?? {};
  let result = text;
  for (const [source, target] of Object.entries(mappings).sort((a, b) => b[0].length - a[0].length)) {
    result = result.replace(new RegExp(source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), target);
  }
  return result;
}

