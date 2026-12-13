import type { ProposalCustomer, ProposalTemplate, RenderedProposal } from '../types';
import { calculateFinancials, formatCurrency } from './math';

type Dictionary = { translations?: Record<string, Record<string, Record<string, string>>> | Record<string, Record<string, string>> };
type Variant = { title?: string; fields?: Record<string, string> };

function lookup(dictionary: Dictionary, group: string, key: string, locale: string): string {
  const translations = dictionary.translations ?? {};
  const localeCandidate = translations[locale];
  const localeTranslations = (localeCandidate && typeof localeCandidate === 'object' ? localeCandidate : translations) as Record<string, Record<string, string>>;
  const value = localeTranslations[group]?.[key];
  if (value) return value;
  return key.replaceAll('_', ' ');
}

function interpolate(source: string, template: ProposalTemplate, customer: ProposalCustomer, locale: string, dictionary: Dictionary): string {
  const localeTag = locale === 'ml' ? 'ml-IN' : locale === 'hi' ? 'hi-IN' : locale === 'ta' ? 'ta-IN' : locale === 'sw' ? 'sw-KE' : 'en-GB';
  return source.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, name: string) => {
    const variable = template.variables[name];
    if (!variable) return `{{${name}}}`;
    const value = customer[variable.source];
    if (variable.type === 'date' && typeof value === 'string') return new Intl.DateTimeFormat(localeTag, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${value}T00:00:00`));
    if (variable.type === 'enum' && typeof value === 'string') return lookup(dictionary, variable.dictionary ?? variable.source, value, locale);
    if (typeof value === 'number') return new Intl.NumberFormat(localeTag, { maximumFractionDigits: 2 }).format(value);
    return String(value ?? '');
  });
}

export function renderProposal(template: ProposalTemplate, customer: ProposalCustomer, locale: string, dictionary: Dictionary, variant: Variant = {}): RenderedProposal {
  const fields = variant.fields ?? {};
  const lines = customer.services.filter((line) => customer.hasBattery || line.serviceId !== 'battery_inspection');
  const financials = calculateFinancials(lines, customer.discountPercent, customer.taxPercent);
  const blocks: RenderedProposal['blocks'] = [];
  for (const raw of template.blocks) {
    const block = raw as ProposalTemplate['blocks'][number] & { visibleWhen?: { field: string; equals: unknown }; columns?: Array<{ id: string; sourceText: string; type: string; dictionary?: string }>; labels?: Record<string, string> };
    if (block.type === 'conditionalText' && block.visibleWhen && customer[block.visibleWhen.field] !== block.visibleWhen.equals) continue;
    if (block.type === 'serviceTable') {
      const columns = block.columns ?? [];
      const rows = lines.map((line, index) => Object.fromEntries(columns.map((column) => {
        const header = fields[`${block.id}.${column.id}`] ?? column.sourceText;
        if (column.id === 'serviceId') return [header, lookup(dictionary, column.dictionary ?? 'serviceId', line.serviceId, locale)];
        if (column.id === 'quantity') return [header, line.quantity];
        if (column.id === 'unitPrice') return [header, formatCurrency(line.unitPrice, customer.currency, locale)];
        if (column.id === 'lineTotal') return [header, formatCurrency(financials.lineTotals[index], customer.currency, locale)];
        return [header, String(line[column.id as keyof typeof line] ?? '')];
      })));
      blocks.push({ id: block.id, type: block.type, text: fields[`${block.id}.title`] ?? block.sourceText ?? '', rows });
    } else if (block.type === 'totals') {
      const labels = block.labels ?? {};
      blocks.push({ id: block.id, type: block.type, totals: Object.fromEntries(Object.entries(labels).map(([key, label]) => [fields[`${block.id}.${key}`] ?? label, formatCurrency(financials[key as keyof typeof financials] as never, customer.currency, locale)])) });
    } else {
      blocks.push({ id: block.id, type: block.type, text: interpolate(fields[block.id] ?? block.sourceText ?? '', template, customer, locale, dictionary) });
    }
  }
  return { title: variant.title ?? template.title, locale, blocks };
}

