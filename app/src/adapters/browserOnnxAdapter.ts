import type { Locale, ModelRuntimeAdapter } from '../types';

type WorkerReply = { id: number; ok: true; text?: string; tokens?: number } | { id: number; ok: false; error: string };

export class BrowserOnnxAdapter implements ModelRuntimeAdapter {
  private worker?: Worker;
  private nextId = 1;
  private pending = new Map<number, { resolve: (reply: WorkerReply) => void; reject: (error: Error) => void }>();

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('../engine/translation.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        const pending = this.pending.get(data.id);
        if (!pending) return;
        this.pending.delete(data.id);
        data.ok ? pending.resolve(data) : pending.reject(new Error(data.error));
      };
      this.worker.onerror = (event) => {
        for (const pending of this.pending.values()) pending.reject(new Error(event.message || 'Translation worker failed.'));
        this.pending.clear();
      };
    }
    return this.worker;
  }

  private send<T extends Record<string, unknown>>(message: T): Promise<WorkerReply> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.getWorker().postMessage({ ...message, id });
    });
  }

  async translate(text: string, sourceLanguage: Locale, targetLanguage: Locale) {
    const reply = await this.send({ type: 'TRANSLATE', text, sourceLanguage, targetLanguage });
    if (!reply.ok) throw new Error(reply.error);
    return { text: reply.text ?? '', tokens: reply.tokens ?? 0 };
  }

  async unload() {
    if (!this.worker) return;
    await this.send({ type: 'UNLOAD' });
    this.worker.terminate();
    this.worker = undefined;
  }
}

export const browserOnnxAdapter = new BrowserOnnxAdapter();

