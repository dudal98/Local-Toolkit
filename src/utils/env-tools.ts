/**
 * Parser, validador, comparador e conversor de arquivos .env em TypeScript puro.
 */

export interface EnvEntry {
  line: number;
  key: string;
  value: string;
  duplicate: boolean;
  empty: boolean;
}

export interface EnvIssue {
  line: number;
  message: string;
}

export interface ParsedEnv {
  entries: EnvEntry[];
  issues: EnvIssue[];
  map: Record<string, string>;
}

export function parseEnv(text: string): ParsedEnv {
  const entries: EnvEntry[] = [];
  const issues: EnvIssue[] = [];
  const map: Record<string, string> = {};
  const seen = new Set<string>();

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith('#')) continue;
    const lineNo = i + 1;
    const stripped = raw.replace(/^export\s+/, '');
    const eq = stripped.indexOf('=');
    if (eq <= 0) {
      issues.push({ line: lineNo, message: `Linha sem "=" válido: ${raw.slice(0, 40)}` });
      continue;
    }
    const key = stripped.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      issues.push({ line: lineNo, message: `Nome de variável inválido: "${key}"` });
    }
    let val = stripped.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"') && val.length >= 2) || (val.startsWith("'") && val.endsWith("'") && val.length >= 2)) {
      val = val.slice(1, -1);
    } else {
      // Remove comentário inline após espaço + #
      const hashIdx = val.search(/\s+#/);
      if (hashIdx >= 0) val = val.slice(0, hashIdx).trim();
    }

    const duplicate = seen.has(key);
    if (duplicate) issues.push({ line: lineNo, message: `Chave duplicada: "${key}"` });
    seen.add(key);
    map[key] = val;
    entries.push({ line: lineNo, key, value: val, duplicate, empty: val === '' });
  }

  return { entries, issues, map };
}

export interface EnvDiff {
  missingInMain: string[];
  extraInMain: string[];
  emptyInMain: string[];
  matching: string[];
}

export function compareEnvs(main: ParsedEnv, example: ParsedEnv): EnvDiff {
  const mainKeys = new Set(Object.keys(main.map));
  const exKeys = new Set(Object.keys(example.map));

  const missingInMain = [...exKeys].filter((k) => !mainKeys.has(k));
  const extraInMain = [...mainKeys].filter((k) => !exKeys.has(k));
  const emptyInMain = [...mainKeys].filter((k) => exKeys.has(k) && main.map[k] === '');
  const matching = [...mainKeys].filter((k) => exKeys.has(k) && main.map[k] !== '');

  return { missingInMain, extraInMain, emptyInMain, matching };
}

const SECRET_KEY_RE = /(secret|password|passwd|pwd|token|key|api_key|apikey|auth|private|credential|dsn|url|cert)/i;

export function toEnvExample(parsed: ParsedEnv, maskAll = false): string {
  return parsed.entries
    .map((e) => {
      const placeholder = maskAll || SECRET_KEY_RE.test(e.key) ? '' : e.value;
      return `${e.key}=${placeholder}`;
    })
    .join('\n');
}

export function envToJson(parsed: ParsedEnv): string {
  return JSON.stringify(parsed.map, null, 2);
}

export function envToDockerArgs(parsed: ParsedEnv): string {
  return parsed.entries.map((e) => `-e ${e.key}=${JSON.stringify(e.value)}`).join(' \\\n  ');
}
