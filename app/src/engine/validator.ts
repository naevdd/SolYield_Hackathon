import type { TranslationWarning } from '../types';
import { restoreSpans, type ProtectedSpan } from './spanProtector';

export function validateAndRestore(output: string, spans: ProtectedSpan[]): { text: string; warnings: TranslationWarning[] } {
  const { text, missing } = restoreSpans(output, spans);
  const warnings: TranslationWarning[] = missing.map((token) => ({
    code: /[-+]?\d|%|kW|kWh|SOC|MPPT|DC|AC|INR|AUD|₹|\$/.test(token) ? 'ALTERED_SIGN_OR_UNIT' : 'MISSING_PROTECTED_VALUE',
    message: `The translation may have changed or omitted protected value “${token}”.`,
    token,
  }));
  return { text, warnings };
}

