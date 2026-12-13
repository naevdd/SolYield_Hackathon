export type Locale = 'en' | 'ml' | 'hi' | 'ta' | 'sw';
export type DomainType = 'solar' | 'battery_management' | 'service' | 'billing' | 'general';
export interface TranslationContext {
  domain: DomainType;
  hint?: string;
  protectedTerms?: string[];
  mode?: 'baseline' | 'customized';
}
export interface TranslationWarning {
  code: 'MISSING_PROTECTED_VALUE' | 'ALTERED_SIGN_OR_UNIT' | 'AMBIGUOUS_TERM_NEUTRAL' | 'PACK_NOT_INSTALLED';
  message: string;
  token?: string;
}
export interface TranslationMetrics {
  totalMs: number;
  preprocessMs: number;
  inferenceMs: number;
  postprocessMs: number;
  tokensPerSec: number;
}
export interface TranslationResult { text: string; warnings: TranslationWarning[]; metrics: TranslationMetrics }
export interface TranslateInput {
  text: string;
  sourceLanguage: Locale;
  targetLanguage: Locale;
  context?: TranslationContext;
}
export interface ModelRuntimeAdapter {
  translate(text: string, sourceLanguage: Locale, targetLanguage: Locale): Promise<{ text: string; tokens: number }>;
  unload(): Promise<void>;
}
export interface StorageAdapter {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}
export interface ProposalCustomer {
  [key: string]: unknown;
  customerId: string;
  proposalId: string;
  customerName: string;
  siteId: string;
  plantCapacityKWp: number;
  batteryCapacityKWh: number;
  plantCategory: string;
  mountingType: string;
  serviceFrequency: string;
  validUntil: string;
  hasBattery: boolean;
  currency: 'INR' | 'AUD';
  discountPercent: number;
  taxPercent: number;
  services: Array<{ serviceId: string; quantity: number; unitPrice: number }>;
}
export interface ProposalTemplate {
  schemaVersion: number;
  templateId: string;
  sourceLocale: string;
  title: string;
  variables: Record<string, { type: string; source: string; dictionary?: string }>;
  blocks: Array<Record<string, unknown> & { id: string; type: string; sourceText?: string }>;
}
export interface RenderedProposal {
  title: string;
  locale: string;
  blocks: Array<{ id: string; type: string; text?: string; rows?: Array<Record<string, string | number>>; totals?: Record<string, string | number> }>;
}

