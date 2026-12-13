import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateFinancials, formatCurrency } from './math.ts';

test('calculates subtotal, discount, tax, and total with ROUND_HALF_UP', () => {
  const result = calculateFinancials([{ quantity: '1', unitPrice: '10.005' }, { quantity: 2, unitPrice: 3.1 }], '7.5', '18');
  assert.equal(result.lineTotals[0].toFixed(2), '10.01');
  assert.equal(result.subtotal.toFixed(2), '16.21');
  assert.equal(result.discount.toFixed(2), '1.22');
  assert.equal(result.tax.toFixed(2), '2.70');
  assert.equal(result.total.toFixed(2), '17.69');
});

test('formats INR and AUD with two decimal places', () => {
  assert.match(formatCurrency('12500', 'INR'), /₹/);
  assert.match(formatCurrency('12.5', 'AUD'), /A\$/);
});

