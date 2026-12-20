// Small text helpers used by the engine. No dependencies.

const NUMBER_WORDS = {
  zero: 0, no: 0, none: 0, nil: 0, nill: 0,
  one: 1, single: 1, a: 1, an: 1,
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

const MONTHS = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8,
  september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

export function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function wordRe(word, flags = 'i') {
  return new RegExp(`(?<![A-Za-z0-9])${escapeRe(word)}(?![A-Za-z0-9])`, flags);
}

export function normalizeSpaces(s) {
  return String(s ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Split text into clauses: sentences, then "and"/";"/", " pieces. Keeps decimals intact. */
export function sentences(text) {
  return normalizeSpaces(text)
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"(\[])|\n|;\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function clauses(sentence) {
  return sentence
    .split(/,\s+(?!\d)|\s+and\s+(?!above\b|below\b|more\b|less\b|over\b|under\b)|\s*\+\s*|\s+plus\s+|\s*\|\s*|\s+&\s+(?=[a-z])/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Parse dates such as 2026-01-12, 12/01/2026 (day first), 12 Jan 2026, Jan 12, 2026. Returns ms or null. */
export function parseDate(text) {
  const t = String(text ?? '');
  let m = t.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  m = t.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([A-Za-z]{3,9})\.?,?\s+(20\d{2})\b/);
  if (m && MONTHS[m[2].toLowerCase()] !== undefined) return Date.UTC(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  m = t.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/);
  if (m && MONTHS[m[1].toLowerCase()] !== undefined) return Date.UTC(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
  return null;
}

export function allDates(text) {
  const out = [];
  const t = String(text ?? '');
  const re = /\b(?:20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]20\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?[A-Za-z]{3,9}\.?,?\s+20\d{2}|[A-Za-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+20\d{2})\b/g;
  let m;
  while ((m = re.exec(t))) {
    const d = parseDate(m[0]);
    if (d !== null) out.push({ ms: d, index: m.index, raw: m[0] });
  }
  return out;
}

export function wordNumber(w) {
  const k = String(w).toLowerCase();
  return Object.prototype.hasOwnProperty.call(NUMBER_WORDS, k) ? NUMBER_WORDS[k] : null;
}

export function tokens(s) {
  return normalizeSpaces(s)
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(' ')
    .filter(Boolean);
}
