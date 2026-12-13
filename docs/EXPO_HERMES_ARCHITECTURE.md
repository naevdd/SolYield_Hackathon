# Expo + Hermes Architecture Path

The current deliverable is the browser app. The translation orchestration, span protection, domain rules, chunk buffering, proposal renderer, and Decimal financial calculations remain in platform-independent TypeScript modules so an Expo Dev Build can reuse their behavior.

## Adapter boundaries

| Capability | Browser implementation | Expo/Hermes implementation path |
|---|---|---|
| Model runtime | `BrowserOnnxAdapter` with ONNX Runtime Web in a Web Worker | `onnxruntime-react-native` behind `ModelRuntimeAdapter` |
| Model files | Static local files under `app/public/models/` | Bundle or copy verified ONNX files with `expo-file-system` |
| Persistent data | IndexedDB `StorageAdapter` | `react-native-mmkv` or an Expo FileSystem-backed store |
| UI | React + Vite | React Native screens calling the same engine and proposal interfaces |

## Native lifecycle

1. An Expo Dev Build downloads or imports the selected model bundle while online and validates the catalog SHA-256 values before activation.
2. Model sessions run on device and expose explicit `unload()` behavior. Locale pack activation and shared-weight references remain independent from customer and proposal data.
3. The app persists edited glossaries, category dictionaries, and approved proposal variants locally. Customer payloads stay separate from template content and generated translations.
4. When a locale has no installed pack, return `PACK_NOT_INSTALLED` locally without attempting a network fallback.

## Hermes notes

Keep inference and filesystem APIs in native adapters; do not import browser-only APIs such as IndexedDB, `Worker`, `window`, or `fetch` assumptions into the reusable engine. Provide a native worker/task queue or background JS execution strategy for autoregressive decoding so UI rendering remains responsive. Confirm the selected ONNX Runtime React Native execution provider and device memory budget on physical Android and iOS devices before claiming mobile latency or footprint results.

No mobile measurements are inferred from the desktop WASM benchmark report.

