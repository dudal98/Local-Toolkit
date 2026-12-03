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
  freeCount: number;
  corpCount: number;
  items: EmailCleanItem[];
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

export function cleanEmailList(raw: string, applyTypoFixes = true): EmailListReport {
  const tokens = raw
    .split(/[\s,;<>()[\]"']+/)
    .map((s) => s.trim())
    .filter((s) => s.includes('@'));

  const seen = new Set<string>();
  const uniqueValid: string[] = [];
  const invalid: string[] = [];
  const typos: Array<{ original: string; suggestion: string }> = [];
  const items: EmailCleanItem[] = [];
  let freeCount = 0;
  let corpCount = 0;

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
    const finalDomain = norm.slice(norm.lastIndexOf('@') + 1);
    const duplicate = valid && seen.has(norm);
    const isFreeProvider = FREE_DOMAINS.has(finalDomain);

    if (valid && !duplicate) {
      seen.add(norm);
      uniqueValid.push(norm);
      if (isFreeProvider) freeCount++;
      else corpCount++;
    } else if (!valid) {
      invalid.push(orig);
    }

    items.push({ original: orig, normalized: norm, valid, duplicate, suggestion, domain: finalDomain, isFreeProvider });
  }

  return {
    total: tokens.length,
    uniqueValid,
    invalid,
    typos,
    freeCount,
    corpCount,
    items,
  };
}
