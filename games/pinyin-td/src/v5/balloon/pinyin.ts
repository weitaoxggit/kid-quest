const accents: Record<string, string> = { a: 'āáǎà', o: 'ōóǒò', e: 'ēéěè', i: 'īíǐì', u: 'ūúǔù', v: 'ǖǘǚǜ' };

function vowelAt(base: string) {
  if (base.includes('a')) return base.indexOf('a');
  if (base.includes('e')) return base.indexOf('e');
  if (base.includes('ou')) return base.indexOf('o');
  return Math.max(...Object.keys(accents).map((v) => base.lastIndexOf(v)));
}

export function marked(base: string, tone: number) {
  const i = vowelAt(base);
  const text = base.replace(/v/g, 'ü');
  if (i < 0 || !tone) return text;
  return text.slice(0, i) + accents[base[i]][tone - 1] + text.slice(i + 1);
}

// 录入一个音节。未标声调时保留空值，等家长选定。实际可用范围由各音库决定。
export function parsePinyin(raw: string) {
  let text = raw.trim().normalize('NFC').toLowerCase().replace(/u:/g, 'ü');
  let tone = Number(text.match(/[1-4]$/)?.[0] || 0);
  if (tone) text = text.slice(0, -1);
  let base = '',
    position = -1;
  for (const c of text) {
    const vowel = Object.keys(accents).find((k) => accents[k].includes(c));
    if (vowel) {
      if (tone) return null;
      tone = accents[vowel].indexOf(c) + 1;
      position = base.length;
      base += vowel;
    } else base += c === 'ü' ? 'v' : c;
  }
  base = base.replace(/^([jqxy])v/, '$1u');
  if (!/^[a-z]{1,6}$/.test(base) || vowelAt(base) < 0) return null;
  if (position !== -1 && position !== vowelAt(base)) return null;
  return { base, tone };
}
