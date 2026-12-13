export interface ProtectedSpan { token: string; value: string }
export interface ProtectedText { text: string; spans: ProtectedSpan[] }

const patterns = [
  /\{\{[a-zA-Z0-9_]+\}\}/g,
  /(?:INR|AUD|₹|\$)\s*\d+(?:,\d{3})*(?:\.\d+)?/g,
  /[+-]?\d+(?:\.\d+)?\s*(?:kWp|kWh|kW|SOC|MPPT|DC|AC|V|A|Hz|%)/gi,
  /\b(?:kW|kWp|kWh|SOC|MPPT|DC|AC)\b/g,
  /\b[A-Z]{2,}-\d+\b/g,
  /\b\d{3,}\b/g,
  /\b\d{1,2}:\d{2}\s*(?:AM|PM)\b/gi,
  /\b\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/gi,
];

export function protectSpans(input: string, extraTerms: string[] = []): ProtectedText {
  const matches: Array<{ start: number; end: number; value: string }> = [];
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    for (const match of input.matchAll(pattern)) {
      if (match.index !== undefined) matches.push({ start: match.index, end: match.index + match[0].length, value: match[0] });
    }
  }
  for (const value of [...extraTerms].sort((a, b) => b.length - a.length)) {
    if (!value) continue;
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const match of input.matchAll(new RegExp(escaped, 'gi'))) {
      if (match.index !== undefined) matches.push({ start: match.index, end: match.index + match[0].length, value: match[0] });
    }
  }
  matches.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const accepted: typeof matches = [];
  for (const item of matches) {
    const previous = accepted.at(-1);
    if (!previous || item.start >= previous.end) accepted.push(item);
  }
  const spans = accepted.map((item, index) => ({ token: `<ID${index + 1}>`, value: item.value }));
  let text = '';
  let cursor = 0;
  accepted.forEach((item, index) => {
    text += input.slice(cursor, item.start) + spans[index].token;
    cursor = item.end;
  });
  text += input.slice(cursor);
  return { text, spans };
}

export function restoreSpans(text: string, spans: ProtectedSpan[]): { text: string; missing: string[] } {
  let output = text;
  const missing: string[] = [];
  for (const span of spans) {
    const number = span.token.match(/\d+/)?.[0];
    const marker = number ? new RegExp(`(?:<|\\[|\\()?\\s*ID\\s*${number}\\s*(?:>|\\]|\\)|′|'|’)?|आई\\s*\\.?\\s*डी\\s*\\.?\\s*${number}|ഐഡി\\s*${number}`, 'gi') : null;
    if (output.includes(span.token)) output = output.split(span.token).join(span.value);
    else if (marker?.test(output)) { marker.lastIndex = 0; output = output.replace(marker, span.value); }
    else missing.push(span.value);
  }
  return { text: output, missing };
}

