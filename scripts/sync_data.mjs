import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'data');
const destination = path.join(root, 'app', 'public', 'data');
await mkdir(path.dirname(destination), { recursive: true });
await rm(destination, { recursive: true, force: true });
await cp(source, destination, { recursive: true });
const docsSource = path.join(root, 'docs');
const docsDestination = path.join(root, 'app', 'public', 'docs');
await mkdir(docsDestination, { recursive: true });
for (const name of ['BENCHMARK_REPORT.md', 'EXPO_HERMES_ARCHITECTURE.md']) {
  const from = path.join(docsSource, name);
  try { await cp(from, path.join(docsDestination, name)); } catch { /* Report may be generated after the first sync. */ }
}
console.log(`Mirrored ${source} -> ${destination}`);

