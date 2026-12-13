import Decimal from 'decimal.js';

Decimal.set({ rounding: Decimal.ROUND_HALF_UP, precision: 28 });
export interface Financials { lineTotals: Decimal[]; subtotal: Decimal; discount: Decimal; tax: Decimal; total: Decimal }

export function calculateFinancials(lines: Array<{ quantity: number | string; unitPrice: number | string }>, discountPercent: number | string, taxPercent: number | string): Financials {
  const lineTotals = lines.map((line) => new Decimal(line.quantity).times(line.unitPrice).toDecimalPlaces(2, Decimal.ROUND_HALF_UP));
  const subtotal = lineTotals.reduce((sum, value) => sum.plus(value), new Decimal(0)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const discount = subtotal.times(discountPercent).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const taxable = subtotal.minus(discount);
  const tax = taxable.times(taxPercent).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return { lineTotals, subtotal, discount, tax, total: subtotal.minus(discount).plus(tax).toDecimalPlaces(2, Decimal.ROUND_HALF_UP) };
}

export function formatCurrency(value: Decimal | number | string, currency: 'INR' | 'AUD', locale = 'en'): string {
  const amount = new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
  const numberLocale = locale === 'hi' || locale === 'ml' || locale === 'ta' ? `${locale}-IN` : currency === 'INR' ? 'en-IN' : 'en-AU';
  const formatted = new Intl.NumberFormat(numberLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  return currency === 'INR' ? `₹${formatted}` : `A$${formatted}`;
}

