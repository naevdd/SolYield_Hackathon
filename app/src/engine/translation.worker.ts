import * as ort from 'onnxruntime-web';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import wasmModuleUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import { Tokenizer } from '@huggingface/tokenizers';
import type { Locale } from '../types';
import { fromModelScript, toModelScript } from './indicScript';

// Vite fingerprints binary assets. Point ORT at those emitted URLs instead of
// its default un-fingerprinted filename, which can fall through to index.html.
ort.env.wasm.wasmPaths = { wasm: wasmUrl, mjs: wasmModuleUrl };

type TokenizerLike = ((text: string, options?: Record<string, unknown>) => Promise<{ input_ids: { data: ArrayLike<number | bigint> }; attention_mask: { data: ArrayLike<number | bigint> } }>) & {
  decode(ids: number[], options?: Record<string, unknown>): string;
};
type Bundle = { encoder: ort.InferenceSession; decoder: ort.InferenceSession; decoderPast: ort.InferenceSession; src: TokenizerLike; tgt: TokenizerLike; meta: { src_dict_size: number; tgt_dict_size: number; unk_id: number }; startId: number; eosId: number; layers: number };
const bundles = new Map<string, Promise<Bundle>>();
const langCodes: Record<Locale, string> = { en: 'eng_Latn', ml: 'mal_Mlym', hi: 'hin_Deva', ta: 'tam_Taml', sw: 'swa_Latn' };

async function loadTokenizer(directory: string): Promise<TokenizerLike> {
  const [tokenizerResponse, configResponse] = await Promise.all([
    fetch(`${directory}/tokenizer.json`),
    fetch(`${directory}/tokenizer_config.json`),
  ]);
  if (!tokenizerResponse.ok || !configResponse.ok) throw new Error(`Tokenizer files are missing in ${directory}.`);
  const [tokenizerJson, tokenizerConfig] = await Promise.all([tokenizerResponse.json(), configResponse.json()]);
  const tokenizer = new Tokenizer(tokenizerJson, tokenizerConfig);
  const encode = async (text: string, options?: Record<string, unknown>) => {
    const encoding = tokenizer.encode(text, { add_special_tokens: options?.add_special_tokens !== false });
    return { input_ids: { data: encoding.ids }, attention_mask: { data: encoding.attention_mask } };
  };
  return Object.assign(encode, { decode: (ids: number[], options?: Record<string, unknown>) => tokenizer.decode(ids, options) }) as TokenizerLike;
}

async function loadBundle(direction: 'en-indic' | 'indic-en'): Promise<Bundle> {
  const existing = bundles.get(direction);
  if (existing) return existing;
  const promise = (async () => {
    const base = `/models/${direction}`;
    const [encoderDataResponse, decoderDataResponse] = await Promise.all([
      fetch(`${base}/encoder_model.onnx.data`),
      fetch(`${base}/decoder_shared.onnx.data`),
    ]);
    if (!encoderDataResponse.ok || !decoderDataResponse.ok) throw new Error(`ONNX weight shards are missing for ${direction}.`);
    const [encoderData, decoderData] = await Promise.all([encoderDataResponse.arrayBuffer(), decoderDataResponse.arrayBuffer()]);
    const [encoder, decoder, decoderPast, src, tgt, metaResponse, generationResponse] = await Promise.all([
      ort.InferenceSession.create(`${base}/encoder_model.onnx`, { executionProviders: ['wasm'], externalData: [{ path: 'encoder_model.onnx.data', data: encoderData }] }),
      ort.InferenceSession.create(`${base}/decoder_model.onnx`, { executionProviders: ['wasm'], externalData: [{ path: 'decoder_shared.onnx.data', data: decoderData }] }),
      ort.InferenceSession.create(`${base}/decoder_with_past_model.onnx`, { executionProviders: ['wasm'], externalData: [{ path: 'decoder_shared.onnx.data', data: decoderData }] }),
      loadTokenizer(`${base}/tokenizer-src`),
      loadTokenizer(`${base}/tokenizer-tgt`),
      fetch(`${base}/tokenizer_meta.json`).then((response) => { if (!response.ok) throw new Error(`Missing tokenizer metadata for ${direction}.`); return response.json(); }),
      fetch(`${base}/generation_config.json`).then((response) => response.ok ? response.json() : {}),
    ]) as [ort.InferenceSession, ort.InferenceSession, ort.InferenceSession, TokenizerLike, TokenizerLike, { src_dict_size: number; tgt_dict_size: number; unk_id: number }, { decoder_start_token_id?: number; eos_token_id?: number }];
    const layers = Math.floor((decoder.outputNames.length - 1) / 4);
    if (!layers) throw new Error(`Decoder cache outputs are missing in ${direction}.`);
    return { encoder, decoder, decoderPast, src, tgt, meta: metaResponse, startId: Number(generationResponse.decoder_start_token_id ?? 2), eosId: Number(generationResponse.eos_token_id ?? 2), layers };
  })();
  bundles.set(direction, promise);
  try { return await promise; } catch (error) { bundles.delete(direction); throw error; }
}

function int64(values: number[]): ort.Tensor {
  return new ort.Tensor('int64', BigInt64Array.from(values, BigInt), [1, values.length]);
}

function argmax(tensor: ort.Tensor): number {
  const values = tensor.data as Float32Array;
  const dims = tensor.dims;
  const vocab = dims[dims.length - 1] ?? values.length;
  const offset = Math.max(0, values.length - vocab);
  let bestIndex = 0;
  let bestValue = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < vocab; index += 1) if (values[offset + index] > bestValue) { bestValue = values[offset + index]; bestIndex = index; }
  return bestIndex;
}

async function runTranslation(text: string, source: Locale, target: Locale) {
  const direction = source === 'en' ? 'en-indic' : 'indic-en';
  const model = await loadBundle(direction);
  const modelInput = toModelScript(text, source);
  const encoded = await model.src(`${langCodes[source]} ${langCodes[target]} ${modelInput}`, { add_special_tokens: false });
  const inputIds = Array.from(encoded.input_ids.data, Number).map((id) => id < model.meta.src_dict_size ? id : model.meta.unk_id);
  const mask = Array.from(encoded.attention_mask.data, Number);
  const encoderOutput = await model.encoder.run({ input_ids: int64(inputIds), attention_mask: int64(mask) });
  const hidden = encoderOutput.last_hidden_state;
  if (!hidden) throw new Error('Encoder did not return last_hidden_state.');
  let decoderInput = [model.startId];
  let decoderInputTensor = int64(decoderInput);
  let cached: ort.Tensor[] | undefined;
  const outputIds = [model.startId];
  for (let step = 0; step < 128; step += 1) {
    const result = step === 0
      ? await model.decoder.run({ input_ids: decoderInputTensor, encoder_hidden_states: hidden, encoder_attention_mask: int64(mask) })
      : await model.decoderPast.run({
        input_ids: decoderInputTensor,
        encoder_attention_mask: int64(mask),
        ...Object.fromEntries(cached!.flatMap((tensor, index) => {
          const layer = Math.floor(index / 4);
          const component = index % 4;
          const kind = ['decoder.key', 'decoder.value', 'encoder.key', 'encoder.value'][component];
          return [[`past_key_values.${layer}.${kind}`, tensor]];
        })),
      });
    const logits = result[model.decoder.outputNames[0]] ?? result[model.decoderPast.outputNames[0]];
    if (!logits) throw new Error('Decoder did not return logits.');
    cached = (step === 0 ? model.decoder.outputNames : model.decoderPast.outputNames).slice(1).map((name) => result[name]).filter(Boolean);
    const next = argmax(logits);
    outputIds.push(next);
    if (next === model.eosId) break;
    decoderInputTensor = int64([next]);
  }
  const safe = outputIds.map((id) => id < model.meta.tgt_dict_size ? id : model.meta.unk_id);
  const decoded = model.tgt.decode(safe, { skip_special_tokens: true });
  return { text: fromModelScript(decoded, target), tokens: inputIds.length };
}

self.onmessage = async ({ data }: MessageEvent<{ id: number; type: string; text?: string; sourceLanguage?: Locale; targetLanguage?: Locale }>) => {
  try {
    if (data.type === 'UNLOAD') {
      const all = await Promise.allSettled([...bundles.values()]);
      for (const item of all) if (item.status === 'fulfilled') await Promise.all([item.value.encoder.release(), item.value.decoder.release(), item.value.decoderPast.release()]);
      bundles.clear();
      self.postMessage({ id: data.id, ok: true });
      return;
    }
    if (data.type !== 'TRANSLATE' || !data.text || !data.sourceLanguage || !data.targetLanguage) throw new Error('Invalid translation request.');
    const translated = await runTranslation(data.text, data.sourceLanguage, data.targetLanguage);
    self.postMessage({ id: data.id, ok: true, ...translated });
  } catch (error) {
    self.postMessage({ id: data.id, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};

