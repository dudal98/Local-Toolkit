// Versionamento semântico (semver.org 2.0.0) com faixas no estilo do npm.

export interface SemVer {
  major: number;
  minor: number;
  patch: number;
  prerelease: Array<string | number>;
  build: string[];
}

const SEMVER_RE =
  /^[v=]?\s*(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export function parseSemver(text: string): SemVer | null {
  const m = SEMVER_RE.exec(text.trim());
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] ? m[4].split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [],
    build: m[5] ? m[5].split('.') : [],
  };
}

export function formatSemver(v: SemVer, withBuild = false): string {
  let s = `${v.major}.${v.minor}.${v.patch}`;
  if (v.prerelease.length) s += `-${v.prerelease.join('.')}`;
  if (withBuild && v.build.length) s += `+${v.build.join('.')}`;
  return s;
}

function cmpIdent(a: string | number, b: string | number): number {
  const an = typeof a === 'number';
  const bn = typeof b === 'number';
  if (an && bn) return a === b ? 0 : a < b ? -1 : 1;
  if (an) return -1;
  if (bn) return 1;
  return a === b ? 0 : a < b ? -1 : 1;
}

/** -1, 0 ou 1. Metadados de build (+...) não entram na comparação. */
export function compareSemver(a: SemVer, b: SemVer): number {
  for (const k of ['major', 'minor', 'patch'] as const) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  if (!a.prerelease.length && !b.prerelease.length) return 0;
  if (!a.prerelease.length) return 1;
  if (!b.prerelease.length) return -1;
  for (let i = 0; i < Math.max(a.prerelease.length, b.prerelease.length); i++) {
    if (a.prerelease[i] === undefined) return -1;
    if (b.prerelease[i] === undefined) return 1;
    const c = cmpIdent(a.prerelease[i], b.prerelease[i]);
    if (c) return c;
  }
  return 0;
}

/** Ordena versões (crescente) e separa as inválidas. */
export function sortVersions(list: readonly string[]): { sorted: string[]; invalid: string[] } {
  const valid: Array<{ raw: string; v: SemVer }> = [];
  const invalid: string[] = [];
  for (const raw of list.map((s) => s.trim()).filter(Boolean)) {
    const v = parseSemver(raw);
    if (v) valid.push({ raw, v });
    else invalid.push(raw);
  }
  valid.sort((x, y) => compareSemver(x.v, y.v));
  return { sorted: valid.map((x) => x.raw), invalid };
}

export type BumpKind = 'major' | 'minor' | 'patch' | 'premajor' | 'preminor' | 'prepatch' | 'prerelease';

export function bumpSemver(v: SemVer, kind: BumpKind, preid = ''): SemVer {
  const pre = (): Array<string | number> => (preid ? [preid, 0] : [0]);
  switch (kind) {
    case 'major':
      // 2.0.0-beta.1 → 2.0.0 (só remove a pré-versão quando minor e patch já são 0)
      return { major: v.prerelease.length && v.minor === 0 && v.patch === 0 ? v.major : v.major + 1, minor: 0, patch: 0, prerelease: [], build: [] };
    case 'minor':
      return { major: v.major, minor: v.prerelease.length && v.patch === 0 ? v.minor : v.minor + 1, patch: 0, prerelease: [], build: [] };
    case 'patch':
      return { major: v.major, minor: v.minor, patch: v.prerelease.length ? v.patch : v.patch + 1, prerelease: [], build: [] };
    case 'premajor':
      return { major: v.major + 1, minor: 0, patch: 0, prerelease: pre(), build: [] };
    case 'preminor':
      return { major: v.major, minor: v.minor + 1, patch: 0, prerelease: pre(), build: [] };
    case 'prepatch':
      return { major: v.major, minor: v.minor, patch: v.patch + 1, prerelease: pre(), build: [] };
    case 'prerelease': {
      if (!v.prerelease.length) return { major: v.major, minor: v.minor, patch: v.patch + 1, prerelease: pre(), build: [] };
      const p = [...v.prerelease];
      if (preid && p[0] !== preid) return { ...v, prerelease: [preid, 0], build: [] };
      let i = p.length - 1;
      while (i >= 0 && typeof p[i] !== 'number') i--;
      if (i < 0) p.push(0);
      else p[i] = (p[i] as number) + 1;
      return { ...v, prerelease: p, build: [] };
    }
  }
}

// --- faixas -----------------------------------------------------------------

type Op = '>' | '>=' | '<' | '<=' | '=';
interface Comparator {
  op: Op;
  v: SemVer;
}

interface Partial {
  major: number | null;
  minor: number | null;
  patch: number | null;
  prerelease: Array<string | number>;
}

const isX = (s: string | undefined) => s === undefined || s === '' || /^[xX*]$/.test(s);

function parsePartial(text: string): Partial {
  const t = text.trim().replace(/^[v=]/, '');
  if (t === '' || isX(t)) return { major: null, minor: null, patch: null, prerelease: [] };
  const m = /^(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(t);
  if (!m) throw new Error(`Versão inválida na faixa: "${text}".`);
  const num = (s: string | undefined) => (isX(s) ? null : Number(s));
  const major = num(m[1]);
  const minor = major === null ? null : num(m[2]);
  const patch = minor === null ? null : num(m[3]);
  return { major, minor, patch, prerelease: m[4] && patch !== null ? m[4].split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [] };
}

const sv = (major: number, minor: number, patch: number, prerelease: Array<string | number> = []): SemVer => ({ major, minor, patch, prerelease, build: [] });
const ZERO_PRE: Array<string | number> = [0];

function lowerOf(p: Partial): SemVer {
  return sv(p.major ?? 0, p.minor ?? 0, p.patch ?? 0, p.prerelease);
}

/** Limite superior exclusivo de uma versão parcial (1.2 → <1.3.0-0). */
function upperExclusive(p: Partial): SemVer | null {
  if (p.major === null) return null;
  if (p.minor === null) return sv(p.major + 1, 0, 0, ZERO_PRE);
  if (p.patch === null) return sv(p.major, p.minor + 1, 0, ZERO_PRE);
  return null;
}

function desugar(token: string): Comparator[] {
  const m = /^(\^|~>?|>=|<=|>|<|=)?\s*(.*)$/.exec(token)!;
  const op = m[1] ?? '';
  const p = parsePartial(m[2]);
  const lo = lowerOf(p);
  const any: Comparator[] = [{ op: '>=', v: sv(0, 0, 0) }];
  switch (op) {
    case '^': {
      if (p.major === null) return any;
      let upper: SemVer;
      if (p.major > 0 || p.minor === null) upper = sv(p.major + 1, 0, 0, ZERO_PRE);
      else if (p.minor > 0 || p.patch === null) upper = sv(0, p.minor + 1, 0, ZERO_PRE);
      else upper = sv(0, 0, p.patch + 1, ZERO_PRE);
      return [{ op: '>=', v: lo }, { op: '<', v: upper }];
    }
    case '~':
    case '~>': {
      if (p.major === null) return any;
      const upper = p.minor === null ? sv(p.major + 1, 0, 0, ZERO_PRE) : sv(p.major, p.minor + 1, 0, ZERO_PRE);
      return [{ op: '>=', v: lo }, { op: '<', v: upper }];
    }
    case '>':
      if (p.major === null) return [{ op: '<', v: sv(0, 0, 0, ZERO_PRE) }]; // nada satisfaz
      if (p.minor === null) return [{ op: '>=', v: sv(p.major + 1, 0, 0) }];
      if (p.patch === null) return [{ op: '>=', v: sv(p.major, p.minor + 1, 0) }];
      return [{ op: '>', v: lo }];
    case '>=':
      return p.major === null ? any : [{ op: '>=', v: lo }];
    case '<':
      if (p.major === null) return [{ op: '<', v: sv(0, 0, 0, ZERO_PRE) }];
      return [{ op: '<', v: p.patch === null ? sv(p.major, p.minor ?? 0, 0, ZERO_PRE) : lo }];
    case '<=': {
      if (p.major === null) return any;
      const up = upperExclusive(p);
      return up ? [{ op: '<', v: up }] : [{ op: '<=', v: lo }];
    }
    default: {
      // Sem operador ou "=": exato, ou faixa X (1.2.x).
      if (p.major === null) return any;
      const up = upperExclusive(p);
      return up ? [{ op: '>=', v: lo }, { op: '<', v: up }] : [{ op: '=', v: lo }];
    }
  }
}

function parseRangeSet(set: string): Comparator[] {
  const t = set.trim();
  const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(t);
  if (hyphen) {
    const a = parsePartial(hyphen[1]);
    const b = parsePartial(hyphen[2]);
    const out: Comparator[] = [];
    if (a.major !== null) out.push({ op: '>=', v: lowerOf(a) });
    if (b.major !== null) {
      const up = upperExclusive(b);
      out.push(up ? { op: '<', v: up } : { op: '<=', v: lowerOf(b) });
    }
    return out.length ? out : [{ op: '>=', v: sv(0, 0, 0) }];
  }
  // Junta operador separado da versão: ">= 1.2.3" → ">=1.2.3"
  const tokens = t.replace(/(\^|~>?|>=|<=|>|<|=)\s+/g, '$1').split(/\s+/).filter(Boolean);
  if (!tokens.length) return [{ op: '>=', v: sv(0, 0, 0) }];
  return tokens.flatMap(desugar);
}

export interface ParsedRange {
  sets: Comparator[][];
  /** Forma expandida, ex.: ">=1.2.3 <2.0.0-0 || >=3.0.0". */
  normalized: string;
}

export function parseRange(range: string): ParsedRange {
  const sets = range.split('||').map(parseRangeSet);
  return { sets, normalized: sets.map((s) => s.map((c) => `${c.op === '=' ? '' : c.op}${formatSemver(c.v)}`).join(' ')).join(' || ') };
}

function test(c: Comparator, v: SemVer): boolean {
  const r = compareSemver(v, c.v);
  switch (c.op) {
    case '>':
      return r > 0;
    case '>=':
      return r >= 0;
    case '<':
      return r < 0;
    case '<=':
      return r <= 0;
    case '=':
      return r === 0;
  }
}

function testSet(set: Comparator[], v: SemVer): boolean {
  if (!set.every((c) => test(c, v))) return false;
  if (!v.prerelease.length) return true;
  // Pré-versões só casam se algum comparador tiver pré-versão na mesma major.minor.patch.
  return set.some((c) => c.v.prerelease.length > 0 && c.v.major === v.major && c.v.minor === v.minor && c.v.patch === v.patch);
}

export function satisfies(version: string, range: string): boolean {
  const v = parseSemver(version);
  if (!v) throw new Error(`Versão inválida: "${version}".`);
  return parseRange(range).sets.some((s) => testSet(s, v));
}

export function maxSatisfying(versions: readonly string[], range: string): string | null {
  const r = parseRange(range);
  let best: { raw: string; v: SemVer } | null = null;
  for (const raw of versions) {
    const v = parseSemver(raw);
    if (!v || !r.sets.some((s) => testSet(s, v))) continue;
    if (!best || compareSemver(v, best.v) > 0) best = { raw: raw.trim(), v };
  }
  return best?.raw ?? null;
}
