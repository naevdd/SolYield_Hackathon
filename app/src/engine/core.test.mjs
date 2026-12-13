import assert from 'node:assert/strict';
import test from 'node:test';
import { contextualize } from './domainContext.ts';
import { ChunkBuffer } from './chunkBuffer.ts';
import { protectSpans, restoreSpans } from './spanProtector.ts';
import { fromModelScript, toModelScript } from './indicScript.ts';
import { configureTranslationEngine, translate } from './index.ts';

test('protects identifiers, signed units, template variables, and decimals', () => {
  const source = 'Keep INV-03 at -2.5 kW with {{limit}} and 125.4 kWh.';
  const protectedText = protectSpans(source, ['125.4 kWh']);
  assert.equal(protectedText.spans.length, 4);
  const restored = restoreSpans(protectedText.text, protectedText.spans);
  assert.equal(restored.text, source);
  assert.deepEqual(restored.missing, []);
});

test('warns when a protected sentinel is missing', () => {
  const protectedText = protectSpans('Alarm 039 is active.');
  const restored = restoreSpans('Alarm is active.', protectedText.spans);
  assert.deepEqual(restored.missing, ['039']);
});

test('uses IndicTrans2 model markers and restores spacing variants', () => {
  const protectedText = protectSpans('Alarm 039 is active.');
  assert.equal(protectedText.text, 'Alarm <ID1> is active.');
  assert.equal(restoreSpans('Alarm < ID1 > is active.', protectedText.spans).text, 'Alarm 039 is active.');
  assert.equal(restoreSpans('Alarm <ID1 ] is active.', protectedText.spans).text, 'Alarm 039 is active.');
  assert.equal(restoreSpans('Alarm <ID1′ is active.', protectedText.spans).text, 'Alarm 039 is active.');
});

test('transliterates Malayalam to the model script and back', () => {
  const malayalam = 'സൗരോർജ്ജ നിലയം';
  assert.equal(fromModelScript(toModelScript(malayalam, 'ml'), 'ml'), malayalam);
});

test('flushes only complete chunk boundaries after split IDs and decimals', () => {
  const buffer = new ChunkBuffer();
  assert.deepEqual(buffer.push('INV-').segments, []);
  assert.deepEqual(buffer.push('03 exported 125.').segments, []);
  const first = buffer.push('4 kWh today. ');
  assert.deepEqual(first.segments, ['INV-03 exported 125.4 kWh today. ']);
  buffer.push('The meter showed -');
  const second = buffer.push('2.5 kW. ');
  assert.deepEqual(second.segments, ['The meter showed -2.5 kW. ']);
  assert.equal(buffer.push('', true).segments.length, 0);
});

test('context selects solar, sewing, and neutral string meanings', () => {
  assert.match(contextualize('The string is damaged.', 'solar').text, /solar string/i);
  assert.equal(contextualize('The solar string is damaged.', 'solar').text, 'The solar string is damaged.');
  assert.match(contextualize('The string is damaged.', 'general', 'sewing instructions').text, /thread/i);
  assert.equal(contextualize('The string is damaged.', 'general').ambiguous, true);
});

test('translation engine uses injected runtime, storage, and locale services', async () => {
  const calls = [];
  configureTranslationEngine({
    modelRuntime: {
      async translate(text, source, target) { calls.push({ text, source, target }); return { text, tokens: 3 }; },
      async unload() {},
    },
    storage: { async get() { return undefined; }, async set() {}, async remove() {} },
    async isLocaleInstalled(locale) { return locale === 'ml'; },
    async loadBundledGlossary() { return []; },
  });
  const result = await translate({ text: 'Alarm 039 is active.', sourceLanguage: 'en', targetLanguage: 'ml' });
  assert.equal(result.text, 'Alarm 039 is active.');
  assert.deepEqual(calls, [{ text: 'Alarm <ID1> is active.', source: 'en', target: 'ml' }]);
});

