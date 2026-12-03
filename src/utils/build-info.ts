/**
 * Versão do site e lista de novidades, geradas no build a partir do histórico do git
 * (veja vite.config.ts). Cada commit publicado sobe a versão: v<major>.<nº de commits>.
 */

export interface ChangelogEntry {
  hash: string;
  /** Data do commit em ISO 8601. */
  date: string;
  title: string;
  /** Parágrafos do corpo do commit, sem as linhas de coautoria. */
  details: string[];
}

export interface BuildInfo {
  version: string;
  commit: string;
  date: string;
  changelog: ChangelogEntry[];
}

/** Separadores usados no formato do git log (unidade e registro). */
export const GIT_LOG_FORMAT = '%h%x1f%cI%x1f%s%x1f%b%x1e';

/** Converte a saída de `git log --format=GIT_LOG_FORMAT` em entradas do changelog. */
export function parseGitLog(raw: string): ChangelogEntry[] {
  return raw
    .split('\x1e')
    .map((rec) => rec.replace(/^\s+/, ''))
    .filter(Boolean)
    .map((rec) => {
      const [hash = '', date = '', title = '', body = ''] = rec.split('\x1f');
      const details = body
        .split(/\n\s*\n/)
        .map((p) =>
          p
            .split('\n')
            .filter((l) => !/^\s*(co-authored-by|signed-off-by):/i.test(l))
            .map((l) => l.trim())
            .join(' ')
            .trim(),
        )
        .filter(Boolean);
      return { hash: hash.trim(), date: date.trim(), title: title.trim(), details };
    })
    .filter((e) => e.hash);
}

export function makeVersion(packageVersion: string, commitCount: number): string {
  const major = packageVersion.split('.')[0] || '1';
  return `v${major}.${commitCount}`;
}

declare const __BUILD_INFO__: BuildInfo | undefined;

const FALLBACK: BuildInfo = { version: 'dev', commit: '', date: '', changelog: [] };

/** Informação embutida pelo build; fora do Vite (testes SSR) cai num valor neutro. */
export const BUILD_INFO: BuildInfo = typeof __BUILD_INFO__ !== 'undefined' && __BUILD_INFO__ ? __BUILD_INFO__ : FALLBACK;
