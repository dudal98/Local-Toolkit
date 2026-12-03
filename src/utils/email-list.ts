/**
 * Validação, deduplicação e correção de erros comuns de digitação em listas de e-mail.
 */

export interface EmailCleanItem {
  original: string;
  normalized: string;
  valid: boolean;
  duplicate: boolean;
  suggestion?: string;
  domain: string;
  isFreeProvider: boolean;
}

export interface EmailListReport {
  total: number;
  uniqueValid: string[];
  invalid: string[];
  typos: Array<{ original: string; suggestion: string }>;
  excludedCount: number;
  freeCount: number;
  corpCount: number;
  topDomains: Array<{ domain: string; count: number }>;
  items: EmailCleanItem[];
}

export interface EmailCleanOptions {
  applyTypoFixes?: boolean;
  /** Domínios ou trechos separados por vírgula, ponto e vírgula ou quebra de linha (ex.: "@cpf.com, noreply@"). */
  excludeText?: string;
  /** Remove e-mails cujo usuário (antes do @) contém apenas dígitos. */
  excludeNumericLocal?: boolean;
}

const DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmail.com.br': 'gmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'yaho.com': 'yahoo.com',
  'yaho.com.br': 'yahoo.com.br',
  'yhoo.com': 'yahoo.com',
  'icloud.con': 'icloud.com',
  'uol.com.b': 'uol.com.br',
  'bol.com.b': 'bol.com.br',
};

const FREE_DOMAINS = new Set([
  'gmail.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'msn.com',
  'yahoo.com',
  'yahoo.com.br',
  'icloud.com',
  'me.com',
  'uol.com.br',
  'bol.com.br',
  'terra.com.br',
  'ig.com.br',
  'proton.me',
  'protonmail.com',
]);

const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

export function parseExcludePatterns(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function matchesExclusion(email: string, domain: string, patterns: readonly string[]): boolean {
  for (const p of patterns) {
    if (p.startsWith('@')) {
      const target = p.slice(1);
      if (domain === target || domain.endsWith(`.${target}`)) return true;
    } else if (email.includes(p)) {
      return true;
    }
  }
  return false;
}

export function cleanEmailList(raw: string, optsOrFix: boolean | EmailCleanOptions = true): EmailListReport {
  const opts: EmailCleanOptions = typeof optsOrFix === 'boolean' ? { applyTypoFixes: optsOrFix } : optsOrFix;
  const applyTypoFixes = opts.applyTypoFixes ?? true;
  const patterns = parseExcludePatterns(opts.excludeText ?? '');
  const excludeNumericLocal = opts.excludeNumericLocal ?? false;

  const tokens = raw
    .split(/[\s,;<>()[\]"']+/)
    .map((s) => s.trim())
    .filter((s) => s.includes('@'));

  const seen = new Set<string>();
  const uniqueValid: string[] = [];
  const invalid: string[] = [];
  const typos: Array<{ original: string; suggestion: string }> = [];
  const items: EmailCleanItem[] = [];
  const domainCounts = new Map<string, number>();
  let freeCount = 0;
  let corpCount = 0;
  let excludedCount = 0;

  for (const orig of tokens) {
    let norm = orig.toLowerCase();
    const at = norm.lastIndexOf('@');
    const local = norm.slice(0, at);
    const domain = norm.slice(at + 1);
    const fixedDomain = DOMAIN_TYPOS[domain];
    let suggestion: string | undefined;

    if (fixedDomain) {
      suggestion = `${local}@${fixedDomain}`;
      typos.push({ original: orig, suggestion });
      if (applyTypoFixes) norm = suggestion;
    }

    const valid = EMAIL_RE.test(norm);
    const finalAt = norm.lastIndexOf('@');
    const finalLocal = norm.slice(0, finalAt);
    const finalDomain = norm.slice(finalAt + 1);

    if (valid && ((excludeNumericLocal && /^\d+$/.test(finalLocal)) || matchesExclusion(norm, finalDomain, patterns))) {
      excludedCount++;
      continue;
    }

    const duplicate = valid && seen.has(norm);
    const isFreeProvider = FREE_DOMAINS.has(finalDomain);

    if (valid && !duplicate) {
      seen.add(norm);
      uniqueValid.push(norm);
      domainCounts.set(finalDomain, (domainCounts.get(finalDomain) ?? 0) + 1);
      if (isFreeProvider) freeCount++;
      else corpCount++;
    } else if (!valid) {
      invalid.push(orig);
    }

    items.push({ original: orig, normalized: norm, valid, duplicate, suggestion, domain: finalDomain, isFreeProvider });
  }

  const topDomains = [...domainCounts.entries()]
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  return {
    total: tokens.length,
    uniqueValid,
    invalid,
    typos,
    excludedCount,
    freeCount,
    corpCount,
    topDomains,
    items,
  };
}
