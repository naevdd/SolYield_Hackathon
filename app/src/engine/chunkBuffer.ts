export interface ChunkResult { segments: string[]; pending: string; ttftMs?: number; totalMs?: number }
export class ChunkBuffer {
  private pending = '';
  private startedAt?: number;
  private firstAt?: number;
  push(fragment: string, endOfInput = false): ChunkResult {
    if (!this.startedAt) this.startedAt = performance.now();
    this.pending += fragment;
    const segments: string[] = [];
    const boundaries = /[.?!।]\s+/g;
    let consumed = 0;
    while (boundaries.exec(this.pending)) {
      const end = boundaries.lastIndex;
      const complete = this.pending.slice(consumed, end);
      const finalToken = complete.trimEnd().split(/\s+/).at(-1) ?? '';
      if (/^[A-Z]+-$/.test(finalToken) || /-$/.test(finalToken)) continue;
      segments.push(complete);
      consumed = end;
    }
    if (consumed > 0) {
      this.pending = this.pending.slice(consumed);
      if (!this.firstAt) this.firstAt = performance.now();
    }
    if (endOfInput && this.pending.trim()) {
      segments.push(this.pending);
      this.pending = '';
      if (!this.firstAt) this.firstAt = performance.now();
    }
    const now = performance.now();
    return { segments, pending: this.pending, ttftMs: this.firstAt && this.startedAt ? this.firstAt - this.startedAt : undefined, totalMs: endOfInput && this.startedAt ? now - this.startedAt : undefined };
  }
  reset(): void { this.pending = ''; this.startedAt = undefined; this.firstAt = undefined; }
}

