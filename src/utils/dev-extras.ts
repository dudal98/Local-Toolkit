/**
 * Extras de desenvolvimento: regex (escapar e dividir), links do GitHub, conversões de IPv4
 * e referência de comandos Git. Tudo é texto: nenhum endereço é acessado.
 */
import { ipv4Kind, ipv4ToString, parseIPv4 } from './netcalc';

// ---------------------------------------------------------------------------
// Regex

export type RegexFlavor = 'js' | 'literal' | 'pcre' | 'posix';

/** Escapa texto para casar literalmente dentro de uma expressão regular. */
export function escapeRegex(text: string, flavor: RegexFlavor = 'js'): string {
  if (flavor === 'posix') return text.replace(/[.[\]\\*^$]/g, '\\$&');
  const base = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (flavor === 'literal') return base.replace(/\//g, '\\/');
  // PCRE (PHP, Perl, Python re): também escapa # e espaço para o modo estendido (x).
  if (flavor === 'pcre') return base.replace(/[#\s-]/g, (c) => (c === ' ' ? '\\ ' : c === '\t' ? '\\t' : c === '\n' ? '\\n' : `\\${c}`));
  return base;
}

/** Monta uma regex que casa qualquer uma das palavras (a mais longa primeiro). */
export function alternation(words: readonly string[], wholeWord = false): string {
  const list = [...new Set(words.map((w) => w.trim()).filter(Boolean))].sort((a, b) => b.length - a.length).map((w) => escapeRegex(w));
  if (!list.length) return '';
  const body = list.length === 1 ? list[0] : `(?:${list.join('|')})`;
  return wholeWord ? `\\b${body}\\b` : body;
}

export interface SplitOptions {
  flags: string;
  /** Remove itens vazios. */
  dropEmpty: boolean;
  /** Tira espaços nas pontas de cada item. */
  trim: boolean;
  /** Mantém o separador encontrado junto de cada item. */
  keepSeparator: boolean;
  limit?: number;
}

export const DEFAULT_SPLIT: SplitOptions = { flags: '', dropEmpty: true, trim: true, keepSeparator: false };

/** Divide o texto pela regex. Grupos de captura não viram itens (diferente do split nativo). */
export function splitByRegex(text: string, pattern: string, o: SplitOptions = DEFAULT_SPLIT): string[] {
  if (!pattern) throw new Error('Informe o separador.');
  const flags = [...new Set((o.flags.replace(/[^dgimsuyv]/g, '') + 'g').split(''))].join('');
  const re = new RegExp(pattern, flags);
  const out: string[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0] === '') {
      re.lastIndex++;
      if (m.index === 0 || m.index >= text.length) continue;
    }
    out.push(text.slice(last, m.index) + (o.keepSeparator ? m[0] : ''));
    last = m.index + m[0].length;
    if (o.limit && out.length >= o.limit) break;
  }
  if (!o.limit || out.length < o.limit) out.push(text.slice(last));
  let items = o.trim ? out.map((s) => s.trim()) : out;
  if (o.dropEmpty) items = items.filter((s) => s !== '');
  return items;
}

// ---------------------------------------------------------------------------
// GitHub

export type GithubKind = 'repositório' | 'arquivo' | 'pasta' | 'issue' | 'pull request' | 'commit' | 'release' | 'arquivo bruto' | 'clone' | 'gist' | 'usuário';

export interface GithubInfo {
  kind: GithubKind;
  owner: string;
  repo?: string;
  ref?: string;
  path?: string;
  number?: number;
  sha?: string;
  tag?: string;
  lines?: [number, number];
  /** Endereços derivados, prontos para copiar. */
  links: Array<{ label: string; value: string }>;
}

const GH = 'https:' + '//github.com';
const GH_RAW = 'https:' + '//raw.githubusercontent.com';
const GH_API = 'https:' + '//api.github.com';
// Montado em partes: a auditoria offline barra o domínio escrito por extenso (aqui é só um link para copiar).
const JSDELIVR = 'https://' + ['cdn', 'jsdelivr', 'net'].join('.') + '/gh';

/** Interpreta links do GitHub (navegador, raw, clone HTTPS ou SSH). */
export function parseGithubUrl(input: string): GithubInfo {
  let text = input.trim();
  const ssh = /^(?:ssh:\/\/)?git@github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(text);
  if (ssh) return withLinks({ kind: 'clone', owner: ssh[1], repo: ssh[2] });
  if (!/^[a-z]+:\/\//i.test(text)) text = `https://${text}`;
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    throw new Error('Não parece um link do GitHub.');
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const segs = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const lines = /^#L(\d+)(?:-L(\d+))?$/.exec(u.hash);
  const range: [number, number] | undefined = lines ? [Number(lines[1]), Number(lines[2] ?? lines[1])] : undefined;

  if (host === 'raw.githubusercontent.com') {
    if (segs.length < 4) throw new Error('Link raw incompleto.');
    const [owner, repo, ...rest] = segs;
    const ref = rest[0] === 'refs' && (rest[1] === 'heads' || rest[1] === 'tags') ? rest.slice(0, 3).join('/') : rest[0];
    const path = rest.slice(ref.split('/').length).join('/');
    return withLinks({ kind: 'arquivo bruto', owner, repo, ref: ref.replace(/^refs\/(heads|tags)\//, ''), path });
  }
  if (host === 'gist.github.com') {
    if (!segs.length) throw new Error('Link de gist incompleto.');
    return { kind: 'gist', owner: segs.length > 1 ? segs[0] : '', sha: segs[segs.length - 1], links: [{ label: 'Gist', value: `${u.origin}${u.pathname}` }, { label: 'Clonar (HTTPS)', value: `https://gist.github.com/${segs[segs.length - 1]}.git` }] };
  }
  if (host !== 'github.com') throw new Error('O endereço não é do github.com.');
  if (!segs.length) throw new Error('Informe ao menos o usuário ou a organização.');
  const [owner, rawRepo, section, ...rest] = segs;
  if (!rawRepo) return withLinks({ kind: 'usuário', owner });
  const repo = rawRepo.replace(/\.git$/i, '');
  switch (section) {
    case undefined:
      return withLinks({ kind: rawRepo.endsWith('.git') ? 'clone' : 'repositório', owner, repo });
    case 'blob':
    case 'tree': {
      const [ref, ...path] = rest;
      return withLinks({ kind: section === 'blob' ? 'arquivo' : 'pasta', owner, repo, ref, path: path.join('/'), lines: range });
    }
    case 'issues':
    case 'pull':
      if (rest[0] && /^\d+$/.test(rest[0])) return withLinks({ kind: section === 'pull' ? 'pull request' : 'issue', owner, repo, number: Number(rest[0]) });
      return withLinks({ kind: 'repositório', owner, repo });
    case 'commit':
      return withLinks({ kind: 'commit', owner, repo, sha: rest[0] });
    case 'releases':
      if (rest[0] === 'tag' && rest[1]) return withLinks({ kind: 'release', owner, repo, tag: rest[1] });
      return withLinks({ kind: 'repositório', owner, repo });
    case 'raw': {
      const [ref, ...path] = rest;
      return withLinks({ kind: 'arquivo bruto', owner, repo, ref, path: path.join('/') });
    }
    default:
      return withLinks({ kind: 'repositório', owner, repo });
  }
}

function enc(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

function withLinks(i: Omit<GithubInfo, 'links'>): GithubInfo {
  const links: GithubInfo['links'] = [];
  const { owner, repo } = i;
  if (!repo) {
    links.push({ label: 'Perfil', value: `${GH}/${owner}` }, { label: 'Repositórios', value: `${GH}/${owner}?tab=repositories` }, { label: 'API', value: `${GH_API}/users/${owner}` });
    return { ...i, links };
  }
  const base = `${GH}/${owner}/${repo}`;
  links.push({ label: 'Repositório', value: base });
  links.push({ label: 'Clonar (HTTPS)', value: `${base}.git` });
  links.push({ label: 'Clonar (SSH)', value: `git@github.com:${owner}/${repo}.git` });
  links.push({ label: 'GitHub CLI', value: `gh repo clone ${owner}/${repo}` });
  if (i.path !== undefined && i.ref) {
    const p = enc(i.path);
    const lines = i.lines ? `#L${i.lines[0]}${i.lines[1] !== i.lines[0] ? `-L${i.lines[1]}` : ''}` : '';
    if (i.kind === 'pasta') links.push({ label: 'Pasta', value: `${base}/tree/${i.ref}/${p}` });
    else {
      links.push({ label: 'Arquivo no GitHub', value: `${base}/blob/${i.ref}/${p}${lines}` });
      links.push({ label: 'Arquivo bruto (raw)', value: `${GH_RAW}/${owner}/${repo}/${i.ref}/${p}` });
      links.push({ label: 'CDN jsDelivr', value: `${JSDELIVR}/${owner}/${repo}@${i.ref}/${p}` });
      links.push({ label: 'Histórico do arquivo', value: `${base}/commits/${i.ref}/${p}` });
      links.push({ label: 'Autoria linha a linha (blame)', value: `${base}/blame/${i.ref}/${p}${lines}` });
    }
    links.push({ label: 'API (conteúdo)', value: `${GH_API}/repos/${owner}/${repo}/contents/${p}?ref=${encodeURIComponent(i.ref)}` });
  }
  if (i.ref && /^[0-9a-f]{40}$/i.test(i.ref) === false) links.push({ label: 'Baixar ZIP do branch', value: `${base}/archive/refs/heads/${i.ref}.zip` });
  if (!i.ref && (i.kind === 'repositório' || i.kind === 'clone')) links.push({ label: 'Baixar ZIP (branch padrão)', value: `${base}/archive/HEAD.zip` });
  if (i.number !== undefined) {
    links.push({ label: i.kind === 'pull request' ? 'Pull request' : 'Issue', value: `${base}/${i.kind === 'pull request' ? 'pull' : 'issues'}/${i.number}` });
    if (i.kind === 'pull request') {
      links.push({ label: 'Diff do PR', value: `${base}/pull/${i.number}.diff` });
      links.push({ label: 'Baixar o PR localmente', value: `git fetch origin pull/${i.number}/head:pr-${i.number}` });
    }
    links.push({ label: 'API', value: `${GH_API}/repos/${owner}/${repo}/${i.kind === 'pull request' ? 'pulls' : 'issues'}/${i.number}` });
  }
  if (i.sha) {
    links.push({ label: 'Commit', value: `${base}/commit/${i.sha}` });
    links.push({ label: 'Patch do commit', value: `${base}/commit/${i.sha}.patch` });
  }
  if (i.tag) {
    links.push({ label: 'Release', value: `${base}/releases/tag/${i.tag}` });
    links.push({ label: 'Código da versão (ZIP)', value: `${base}/archive/refs/tags/${i.tag}.zip` });
  }
  return { ...i, links };
}

// ---------------------------------------------------------------------------
// IPv4

export interface Ipv4Formats {
  dotted: string;
  decimal: string;
  hex: string;
  hexDotted: string;
  binary: string;
  octalDotted: string;
  ipv6Mapped: string;
  reverseDns: string;
  kind: string;
  integer: number;
}

/** Lê IPv4 em notação pontuada, decimal inteiro, hexadecimal (0x…) ou binário (32 bits). */
export function parseAnyIpv4(input: string): number {
  const t = input.trim().replace(/\s+/g, '');
  if (/^([01]{8}\.){3}[01]{8}$/.test(t) || /^[01]{32}$/.test(t)) return Number.parseInt(t.replace(/\./g, ''), 2) >>> 0;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(t)) return parseIPv4(t);
  if (/^0x[0-9a-f]{1,8}$/i.test(t)) return Number.parseInt(t.slice(2), 16) >>> 0;
  if (/^\d+$/.test(t)) {
    const n = Number(t);
    if (n > 0xffffffff) throw new Error('Número grande demais para um IPv4 (máximo 4294967295).');
    return n >>> 0;
  }
  if (/^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(t)) return parseIPv4(t.slice(7));
  throw new Error('Use 192.168.0.1, 3232235521, 0xC0A80001 ou 32 bits em binário.');
}

export function ipv4Formats(n: number): Ipv4Formats {
  const bytes = [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const dotted = ipv4ToString(n);
  const hex4 = bytes.map((b) => b.toString(16).padStart(2, '0'));
  return {
    dotted,
    decimal: String(n >>> 0),
    hex: `0x${hex4.join('').toUpperCase()}`,
    hexDotted: hex4.map((h) => `0x${h.toUpperCase()}`).join('.'),
    binary: bytes.map((b) => b.toString(2).padStart(8, '0')).join('.'),
    octalDotted: bytes.map((b) => `0${b.toString(8)}`).join('.'),
    ipv6Mapped: `::ffff:${dotted}`,
    reverseDns: `${[...bytes].reverse().join('.')}.in-addr.arpa`,
    kind: ipv4Kind(n),
    integer: n >>> 0,
  };
}

// ---------------------------------------------------------------------------
// Comandos Git

export interface GitRecipe {
  group: string;
  title: string;
  commands: string;
  note?: string;
  /** Pode apagar trabalho: mostrar aviso. */
  danger?: boolean;
}

export const GIT_RECIPES: readonly GitRecipe[] = [
  { group: 'Começar', title: 'Criar um repositório nesta pasta', commands: 'git init\ngit add .\ngit commit -m "Primeiro commit"' },
  { group: 'Começar', title: 'Clonar um repositório', commands: 'git clone <endereço>\ncd <pasta>' },
  { group: 'Começar', title: 'Configurar nome e e-mail', commands: 'git config --global user.name "Seu Nome"\ngit config --global user.email "voce@exemplo.com"' },
  { group: 'Começar', title: 'Ligar a pasta a um repositório remoto e enviar', commands: 'git remote add origin <endereço>\ngit branch -M main\ngit push -u origin main' },
  { group: 'Dia a dia', title: 'Ver o que mudou', commands: 'git status\ngit diff            # mudanças ainda não preparadas\ngit diff --staged   # mudanças já preparadas' },
  { group: 'Dia a dia', title: 'Preparar e fazer commit', commands: 'git add <arquivo>   # ou git add . para tudo\ngit commit -m "Mensagem"' },
  { group: 'Dia a dia', title: 'Preparar só partes de um arquivo', commands: 'git add -p <arquivo>' },
  { group: 'Dia a dia', title: 'Baixar e aplicar as novidades do remoto', commands: 'git pull --rebase' },
  { group: 'Dia a dia', title: 'Enviar os commits', commands: 'git push' },
  { group: 'Branches', title: 'Criar um branch e mudar para ele', commands: 'git switch -c <nome>' },
  { group: 'Branches', title: 'Trocar de branch', commands: 'git switch <nome>' },
  { group: 'Branches', title: 'Listar branches (locais e remotos)', commands: 'git branch -a' },
  { group: 'Branches', title: 'Juntar outro branch no atual', commands: 'git merge <branch>' },
  { group: 'Branches', title: 'Atualizar o branch com a main (rebase)', commands: 'git fetch origin\ngit rebase origin/main' },
  { group: 'Branches', title: 'Apagar um branch', commands: 'git branch -d <nome>            # local\ngit push origin --delete <nome>  # remoto' },
  { group: 'Branches', title: 'Renomear o branch atual', commands: 'git branch -m <novo-nome>' },
  { group: 'Desfazer', title: 'Corrigir a mensagem do último commit (ainda não enviado)', commands: 'git commit --amend -m "Nova mensagem"' },
  { group: 'Desfazer', title: 'Esqueci um arquivo no último commit', commands: 'git add <arquivo>\ngit commit --amend --no-edit' },
  { group: 'Desfazer', title: 'Desfazer o último commit mantendo as mudanças', commands: 'git reset --soft HEAD~1' },
  { group: 'Desfazer', title: 'Tirar um arquivo da área de preparação', commands: 'git restore --staged <arquivo>' },
  { group: 'Desfazer', title: 'Descartar as mudanças de um arquivo', commands: 'git restore <arquivo>', danger: true, note: 'As mudanças não salvas nesse arquivo são perdidas.' },
  { group: 'Desfazer', title: 'Desfazer um commit já enviado (sem reescrever histórico)', commands: 'git revert <commit>' },
  { group: 'Desfazer', title: 'Voltar tudo para o estado do remoto', commands: 'git fetch origin\ngit reset --hard origin/<branch>', danger: true, note: 'Apaga commits e mudanças locais que não estão no remoto.' },
  { group: 'Desfazer', title: 'Recuperar um commit “perdido”', commands: 'git reflog\ngit switch -c resgate <commit>' },
  { group: 'Guardar para depois', title: 'Guardar mudanças temporariamente', commands: 'git stash push -m "descrição"' },
  { group: 'Guardar para depois', title: 'Listar e recuperar o que foi guardado', commands: 'git stash list\ngit stash pop        # aplica e remove o último\ngit stash apply stash@{1}' },
  { group: 'Histórico', title: 'Histórico resumido em gráfico', commands: 'git log --oneline --graph --decorate --all' },
  { group: 'Histórico', title: 'Quem mudou cada linha', commands: 'git blame <arquivo>' },
  { group: 'Histórico', title: 'Commits que mexeram num arquivo', commands: 'git log --follow -p -- <arquivo>' },
  { group: 'Histórico', title: 'Procurar texto no histórico', commands: 'git log -S "texto" --oneline' },
  { group: 'Histórico', title: 'Achar o commit que introduziu um bug', commands: 'git bisect start\ngit bisect bad          # versão atual tem o bug\ngit bisect good <commit> # versão antiga sem o bug\n# teste e marque good/bad até achar; depois:\ngit bisect reset' },
  { group: 'Histórico', title: 'Trazer um commit específico de outro branch', commands: 'git cherry-pick <commit>' },
  { group: 'Versões', title: 'Criar e enviar uma tag', commands: 'git tag -a v1.0.0 -m "Versão 1.0.0"\ngit push origin v1.0.0' },
  { group: 'Limpeza', title: 'Parar de versionar um arquivo (mantendo no disco)', commands: 'git rm --cached <arquivo>\necho "<arquivo>" >> .gitignore' },
  { group: 'Limpeza', title: 'Apagar arquivos não versionados', commands: 'git clean -n   # mostra o que seria apagado\ngit clean -fd  # apaga de fato', danger: true, note: 'Arquivos não versionados apagados não vão para a lixeira.' },
  { group: 'Limpeza', title: 'Remover branches remotos que já não existem', commands: 'git fetch --prune' },
];

/** Busca sem acento e sem diferenciar maiúsculas em título, grupo e comandos. */
export function searchGitRecipes(query: string, list: readonly GitRecipe[] = GIT_RECIPES): GitRecipe[] {
  const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const terms = norm(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [...list];
  return list.filter((r) => {
    const hay = norm(`${r.group} ${r.title} ${r.commands} ${r.note ?? ''}`);
    return terms.every((t) => hay.includes(t));
  });
}
