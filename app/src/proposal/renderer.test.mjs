import assert from 'node:assert/strict';
import test from 'node:test';
import { renderProposal } from './renderer.ts';

test('renders without battery text or inspection row when customer has no battery', () => {
  const template = {
    schemaVersion: 1, templateId: 'test', sourceLocale: 'en', title: 'Service offer', variables: {},
    blocks: [
      { id: 'battery', type: 'conditionalText', sourceText: 'Battery service', visibleWhen: { field: 'hasBattery', equals: true } },
      { id: 'services', type: 'serviceTable', sourceText: 'Services', columns: [{ id: 'serviceId', sourceText: 'Service', dictionary: 'serviceId' }, { id: 'lineTotal', sourceText: 'Line total' }] },
      { id: 'totals', type: 'totals', labels: { subtotal: 'Subtotal', discount: 'Discount', tax: 'Tax', total: 'Total' } },
    ],
  };
  const customer = { customerId: 'DEMO-C-001', proposalId: 'DEMO-P-001', customerName: 'Demo', siteId: 'DEMO-PV-1001', plantCapacityKWp: 5.5, batteryCapacityKWh: 0, plantCategory: 'residential', mountingType: 'rooftop', serviceFrequency: 'annual', validUntil: '2027-01-11', hasBattery: false, currency: 'INR', discountPercent: 0, taxPercent: 0, services: [{ serviceId: 'panel_cleaning', quantity: 2, unitPrice: 100 }, { serviceId: 'battery_inspection', quantity: 1, unitPrice: 200 }] };
  const rendered = renderProposal(template, customer, 'en', { translations: { en: { serviceId: { panel_cleaning: 'Panel cleaning' } } } });
  assert.equal(rendered.blocks.some((block) => block.id === 'battery'), false);
  const table = rendered.blocks.find((block) => block.id === 'services');
  assert.equal(table.rows.length, 1);
  assert.equal(table.rows[0].Service, 'Panel cleaning');
  assert.equal(table.rows[0]['Line total'], '₹200.00');
  assert.equal(rendered.blocks.find((block) => block.id === 'totals').totals.Subtotal, '₹200.00');
});

