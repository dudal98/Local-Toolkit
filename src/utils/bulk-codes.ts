/**
 * Gerador de códigos em massa por blocos ou máscara (CSPRNG), com garantia de unicidade.
 */

export type SegmentKind = 'fixed' | 'upper' | 'lower' | 'digit' | 'alnum' | 'hex' | 'seq' | 'custom';

export interface CodeSegment {
  id: number;
  kind: SegmentKind;
  count: number;
  value: string;
  start?: number;
}

export interface BulkCodeOptions {
  quantity: number;
  unique: boolean;
  avoidAmbiguous: boolean;
  prefix: string;
  suffix: string;
}

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const DIGIT = '0123456789';
const ALNUM = UPPER + DIGIT;
const HEX = '0123456789ABCDEF';
const AMBIGUOUS = new Set(['0', 'O', 'o', '1', 'I', 'l']);

function filterAmbiguous(chars: string, avoid: boolean): string {
  if (!avoid) return chars;
  const filtered = [...chars].filter((c) => !AMBIGUOUS.has(c)).join('');
  return filtered || chars;
}

/** Sorteio uniforme sem viés usando crypto.getRandomValues. */
function pickChar(alphabet: string): string {
  const n = alphabet.length;
  const limit = 256 - (256 % n);
  const buf = new Uint8Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return alphabet[buf[0] % n];
  }
}

function randomFrom(alphabet: string, count: number): string {
  let s = '';
  for (let i = 0; i < count; i++) s += pickChar(alphabet);
  return s;
}

export function renderSegmentCode(segments: readonly CodeSegment[], index: number, avoidAmbiguous: boolean): string {
  let out = '';
  for (const seg of segments) {
    const count = Math.max(1, Math.min(64, Math.round(seg.count || 1)));
    if (seg.kind === 'fixed') out += seg.value;
    else if (seg.kind === 'upper') out += randomFrom(filterAmbiguous(UPPER, avoidAmbiguous), count);
    else if (seg.kind === 'lower') out += randomFrom(filterAmbiguous(LOWER, avoidAmbiguous), count);
    else if (seg.kind === 'digit') out += randomFrom(filterAmbiguous(DIGIT, avoidAmbiguous), count);
    else if (seg.kind === 'alnum') out += randomFrom(filterAmbiguous(ALNUM, avoidAmbiguous), count);
    else if (seg.kind === 'hex') out += randomFrom(HEX, count);
    else if (seg.kind === 'seq') out += String((seg.start ?? 1) + index).padStart(count, '0');
    else if (seg.kind === 'custom') {
      const pool = seg.value || ALNUM;
      out += randomFrom(pool, count);
    }
  }
  return out;
}

/** Converte uma máscara textual (ex.: "AA######", "{PROMO}-****") em segmentos. */
export function maskToSegments(mask: string): CodeSegment[] {
  const out: CodeSegment[] = [];
  let id = 1;
  let i = 0;
  while (i < mask.length) {
    const ch = mask[i];
    if (ch === '{') {
      const close = mask.indexOf('}', i + 1);
      if (close > i) {
        out.push({ id: id++, kind: 'fixed', count: 1, value: mask.slice(i + 1, close) });
        i = close + 1;
        continue;
      }
    }
    const kind: SegmentKind | null =
      ch === 'A' ? 'upper' : ch === 'a' ? 'lower' : ch === '#' || ch === '9' ? 'digit' : ch === '*' ? 'alnum' : ch === 'X' ? 'hex' : null;
    if (!kind) {
      const prev = out[out.length - 1];
      if (prev && prev.kind === 'fixed') prev.value += ch;
      else out.push({ id: id++, kind: 'fixed', count: 1, value: ch });
      i++;
      continue;
    }
    let run = 1;
    while (i + run < mask.length && mask[i + run] === ch) run++;
    out.push({ id: id++, kind, count: run, value: '' });
    i += run;
  }
  return out;
}

export function generateBulkCodes(segments: readonly CodeSegment[], opts: BulkCodeOptions): { codes: string[]; truncated: boolean } {
  const qty = Math.max(1, Math.min(10000, Math.round(opts.quantity)));
  const codes: string[] = [];
  const seen = new Set<string>();
  const maxAttempts = qty * 10 + 50;
  let attempts = 0;

  while (codes.length < qty && attempts < maxAttempts) {
    attempts++;
    const code = `${opts.prefix}${renderSegmentCode(segments, codes.length, opts.avoidAmbiguous)}${opts.suffix}`;
    if (opts.unique) {
      if (seen.has(code)) continue;
      seen.add(code);
    }
    codes.push(code);
  }

  return { codes, truncated: codes.length < qty };
}
