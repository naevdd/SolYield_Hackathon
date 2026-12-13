const SCRIPT_START: Partial<Record<string, number>> = {
  hi: 0x0900,
  ml: 0x0d00,
  ta: 0x0b80,
};

/** IndicTrans2 uses Devanagari internally; map coordinated Unicode offsets at the model boundary. */
export function toModelScript(text: string, language: string): string {
  if (language === 'hi') return text;
  const sourceStart = SCRIPT_START[language];
  if (sourceStart === undefined) return text;
  return [...text].map((character) => {
    const offset = character.codePointAt(0)! - sourceStart;
    return offset >= 0 && offset <= 111 && character !== '।' && character !== '॥'
      ? String.fromCodePoint(0x0900 + offset)
      : character;
  }).join('');
}

export function fromModelScript(text: string, language: string): string {
  if (language === 'hi') return text;
  const targetStart = SCRIPT_START[language];
  if (targetStart === undefined) return text;
  return [...text].map((character) => {
    const offset = character.codePointAt(0)! - 0x0900;
    if (offset < 0 || offset > 111 || character === '।' || character === '॥') return character;
    let mappedOffset = offset;
    if (language === 'ta') {
      if (mappedOffset >= 0x15 && mappedOffset <= 0x28 && mappedOffset !== 0x1c && !((mappedOffset - 0x15) % 5 === 0 || (mappedOffset - 0x15) % 5 === 4)) mappedOffset = 0x15 + 5 * Math.floor((mappedOffset - 0x15) / 5);
      if ([0x2b, 0x2c, 0x2d].includes(mappedOffset)) mappedOffset = 0x2a;
      if (mappedOffset === 0x36) mappedOffset = 0x37;
    }
    return mappedOffset >= 0 && mappedOffset <= 111
      ? String.fromCodePoint(targetStart + mappedOffset)
      : character;
  }).join('');
}
