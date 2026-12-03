// Geradores para Git: .gitignore, mensagens de commit convencionais e nomes de branch.

export interface GitignoreTemplate {
  id: string;
  label: string;
  group: 'Linguagem' | 'Framework' | 'Sistema' | 'Editor';
  lines: string[];
}

export const GITIGNORE_TEMPLATES: readonly GitignoreTemplate[] = [
  { id: 'node', label: 'Node.js', group: 'Linguagem', lines: ['node_modules/', 'npm-debug.log*', 'yarn-debug.log*', 'yarn-error.log*', 'pnpm-debug.log*', '.npm/', '.yarn/cache', '.pnp.*', 'dist/', 'build/', 'coverage/', '.env', '.env.*', '!.env.example', '*.tsbuildinfo', '.eslintcache'] },
  { id: 'python', label: 'Python', group: 'Linguagem', lines: ['__pycache__/', '*.py[cod]', '*$py.class', '*.egg-info/', '.eggs/', 'build/', 'dist/', '.venv/', 'venv/', 'env/', '.pytest_cache/', '.mypy_cache/', '.ruff_cache/', '.coverage', 'htmlcov/', '.ipynb_checkpoints/', '.env'] },
  { id: 'java', label: 'Java / Maven / Gradle', group: 'Linguagem', lines: ['*.class', '*.jar', '*.war', '*.ear', 'hs_err_pid*', 'target/', '.gradle/', 'build/', '!gradle/wrapper/gradle-wrapper.jar', 'out/'] },
  { id: 'go', label: 'Go', group: 'Linguagem', lines: ['*.exe', '*.exe~', '*.dll', '*.so', '*.dylib', '*.test', '*.out', 'vendor/', 'go.work', 'go.work.sum', 'bin/'] },
  { id: 'rust', label: 'Rust', group: 'Linguagem', lines: ['target/', '**/*.rs.bk', '*.pdb'] },
  { id: 'dotnet', label: '.NET / C#', group: 'Linguagem', lines: ['bin/', 'obj/', '*.user', '*.suo', '*.userprefs', '.vs/', 'TestResults/', '*.nupkg', 'packages/', 'project.lock.json', 'artifacts/'] },
  { id: 'php', label: 'PHP / Composer', group: 'Linguagem', lines: ['vendor/', 'composer.phar', '.phpunit.result.cache', '.php-cs-fixer.cache', '.env'] },
  { id: 'ruby', label: 'Ruby / Rails', group: 'Linguagem', lines: ['*.gem', '.bundle/', 'vendor/bundle', 'log/*', 'tmp/*', '!log/.keep', '!tmp/.keep', 'coverage/', '.env', 'storage/*', 'public/assets'] },
  { id: 'next', label: 'Next.js', group: 'Framework', lines: ['.next/', 'out/', 'next-env.d.ts', '.vercel'] },
  { id: 'vite', label: 'Vite', group: 'Framework', lines: ['dist/', 'dist-ssr/', '*.local', '.vite/'] },
  { id: 'android', label: 'Android', group: 'Framework', lines: ['*.apk', '*.aab', '*.ap_', '.gradle/', 'local.properties', 'build/', 'captures/', '.externalNativeBuild/', '.cxx/', '*.keystore', '*.jks'] },
  { id: 'flutter', label: 'Flutter / Dart', group: 'Framework', lines: ['.dart_tool/', '.flutter-plugins', '.flutter-plugins-dependencies', '.packages', 'build/', '.pub-cache/', '.pub/'] },
  { id: 'unity', label: 'Unity', group: 'Framework', lines: ['[Ll]ibrary/', '[Tt]emp/', '[Oo]bj/', '[Bb]uild/', '[Bb]uilds/', '[Ll]ogs/', '[Uu]ser[Ss]ettings/', '*.csproj', '*.sln', '*.pidb', '*.booproj'] },
  { id: 'terraform', label: 'Terraform', group: 'Framework', lines: ['.terraform/', '*.tfstate', '*.tfstate.*', 'crash.log', '*.tfvars', '!*.tfvars.example', '.terraform.lock.hcl'] },
  { id: 'macos', label: 'macOS', group: 'Sistema', lines: ['.DS_Store', '.AppleDouble', '.LSOverride', '._*', '.Spotlight-V100', '.Trashes'] },
  { id: 'windows', label: 'Windows', group: 'Sistema', lines: ['Thumbs.db', 'ehthumbs.db', 'Desktop.ini', '$RECYCLE.BIN/', '*.lnk'] },
  { id: 'linux', label: 'Linux', group: 'Sistema', lines: ['*~', '.fuse_hidden*', '.directory', '.Trash-*', '.nfs*'] },
  { id: 'vscode', label: 'VS Code', group: 'Editor', lines: ['.vscode/*', '!.vscode/settings.json', '!.vscode/tasks.json', '!.vscode/launch.json', '!.vscode/extensions.json', '*.code-workspace'] },
  { id: 'jetbrains', label: 'JetBrains (IntelliJ, WebStorm…)', group: 'Editor', lines: ['.idea/', '*.iml', '*.ipr', '*.iws', 'out/'] },
  { id: 'vim', label: 'Vim / Emacs', group: 'Editor', lines: ['*.swp', '*.swo', '*~', '\\#*\\#', '.\\#*', 'Session.vim'] },
];

/** Junta os modelos escolhidos, sem repetir linhas, com uma seção por modelo. */
export function buildGitignore(ids: readonly string[], extra = ''): string {
  const seen = new Set<string>();
  const sections: string[] = [];
  for (const id of ids) {
    const t = GITIGNORE_TEMPLATES.find((x) => x.id === id);
    if (!t) continue;
    const lines = t.lines.filter((l) => !seen.has(l));
    lines.forEach((l) => seen.add(l));
    if (lines.length) sections.push(`# ${t.label}\n${lines.join('\n')}`);
  }
  const custom = extra
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !seen.has(l));
  if (custom.length) sections.push(`# Personalizado\n${custom.join('\n')}`);
  return sections.length ? `${sections.join('\n\n')}\n` : '';
}

// ---------------------------------------------------------------------------
// Conventional Commits

export const COMMIT_TYPES: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'feat', label: 'feat: nova funcionalidade' },
  { id: 'fix', label: 'fix: correção de bug' },
  { id: 'docs', label: 'docs: só documentação' },
  { id: 'style', label: 'style: formatação, sem mudar lógica' },
  { id: 'refactor', label: 'refactor: reestruturação sem mudar comportamento' },
  { id: 'perf', label: 'perf: desempenho' },
  { id: 'test', label: 'test: testes' },
  { id: 'build', label: 'build: build ou dependências' },
  { id: 'ci', label: 'ci: integração contínua' },
  { id: 'chore', label: 'chore: manutenção geral' },
  { id: 'revert', label: 'revert: desfaz um commit' },
];

export interface CommitInput {
  type: string;
  scope: string;
  description: string;
  body: string;
  breaking: boolean;
  breakingNote: string;
  /** Rodapés livres, um por linha (ex.: "Refs: #123", "Closes #45"). */
  footers: string;
}

export const EMPTY_COMMIT: CommitInput = { type: 'feat', scope: '', description: '', body: '', breaking: false, breakingNote: '', footers: '' };

/** Quebra um parágrafo em linhas de até `width` colunas. */
export function wrapText(text: string, width = 72): string {
  return text
    .split('\n')
    .map((para) => {
      const words = para.split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let cur = '';
      for (const w of words) {
        if (cur && cur.length + 1 + w.length > width) {
          lines.push(cur);
          cur = w;
        } else cur = cur ? `${cur} ${w}` : w;
      }
      if (cur) lines.push(cur);
      return lines.join('\n');
    })
    .join('\n');
}

export function buildCommitMessage(c: CommitInput, wrap = true): string {
  const scope = c.scope.trim() ? `(${c.scope.trim()})` : '';
  const header = `${c.type}${scope}${c.breaking ? '!' : ''}: ${c.description.trim()}`;
  const parts = [header];
  if (c.body.trim()) parts.push(wrap ? wrapText(c.body.trim()) : c.body.trim());
  const footers: string[] = [];
  if (c.breaking && c.breakingNote.trim()) footers.push(`BREAKING CHANGE: ${c.breakingNote.trim()}`);
  footers.push(
    ...c.footers
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean),
  );
  if (footers.length) parts.push(footers.join('\n'));
  return parts.join('\n\n');
}

export interface CommitIssue {
  level: 'erro' | 'aviso';
  message: string;
}

const HEADER_RE = /^(\w+)(\(([^()\r\n]+)\))?(!)?: (.+)$/;

/** Confere uma mensagem contra o padrão Conventional Commits 1.0. */
export function lintCommitMessage(message: string): CommitIssue[] {
  const issues: CommitIssue[] = [];
  const lines = message.replace(/\r\n/g, '\n').split('\n');
  const header = lines[0] ?? '';
  const m = HEADER_RE.exec(header);
  if (!header.trim()) return [{ level: 'erro', message: 'A mensagem está vazia.' }];
  if (!m) {
    issues.push({ level: 'erro', message: 'O título deve seguir "tipo(escopo opcional): descrição", ex.: "fix(login): corrige redirecionamento".' });
  } else {
    if (!COMMIT_TYPES.some((t) => t.id === m[1])) issues.push({ level: 'aviso', message: `Tipo "${m[1]}" fora da lista comum (feat, fix, docs…).` });
    if (m[1] !== m[1].toLowerCase()) issues.push({ level: 'aviso', message: 'Prefira o tipo em minúsculas.' });
    if (/\.$/.test(m[5])) issues.push({ level: 'aviso', message: 'Tire o ponto final do título.' });
    if (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(m[5])) issues.push({ level: 'aviso', message: 'A convenção usa a descrição começando em minúscula.' });
  }
  if (header.length > 72) issues.push({ level: 'aviso', message: `Título com ${header.length} caracteres; o ideal é até 72 (50 é ainda melhor).` });
  if (lines.length > 1 && lines[1].trim() !== '') issues.push({ level: 'erro', message: 'Deixe uma linha em branco entre o título e o corpo.' });
  const longLines = lines.slice(2).filter((l) => l.length > 100 && !/^\S+:\s/.test(l)).length;
  if (longLines) issues.push({ level: 'aviso', message: `${longLines} linha(s) do corpo passam de 100 caracteres.` });
  if (m?.[4] && !/^BREAKING[ -]CHANGE: /m.test(message)) issues.push({ level: 'aviso', message: 'Com "!" no título, explique a quebra num rodapé "BREAKING CHANGE: …".' });
  return issues;
}

// ---------------------------------------------------------------------------
// Nomes de branch

export function slugifyBranch(text: string, separator = '-'): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, separator)
    .replace(new RegExp(`\\${separator}+`, 'g'), separator)
    .replace(new RegExp(`^\\${separator}|\\${separator}$`, 'g'), '');
}

export interface BranchInput {
  prefix: string;
  ticket: string;
  title: string;
  separator: '-' | '_';
  maxLength: number;
}

export function buildBranchName(b: BranchInput): string {
  const ticket = b.ticket.trim().replace(/\s+/g, '-').replace(/[^A-Za-z0-9#._-]/g, '').replace(/^#/, '');
  const slug = slugifyBranch(b.title, b.separator);
  const head = `${b.prefix ? `${b.prefix}/` : ''}${ticket ? `${ticket}${slug ? b.separator : ''}` : ''}`;
  let name = `${head}${slug}`;
  if (b.maxLength > 0 && name.length > b.maxLength) {
    // Corta no último separador dentro do limite, para não partir palavras.
    const cut = name.slice(0, b.maxLength);
    const lastSep = cut.lastIndexOf(b.separator);
    const atBoundary = name[b.maxLength] === b.separator;
    name = atBoundary || lastSep <= head.length ? cut : cut.slice(0, lastSep);
  }
  return name.replace(/[-_.\/]+$/, '');
}

/** Regras do git check-ref-format, resumidas. */
export function validateBranchName(name: string): string[] {
  const errors: string[] = [];
  if (!name) return ['O nome está vazio.'];
  if (/\s/.test(name)) errors.push('Não pode ter espaços.');
  if (/\.\.|@\{|[~^:?*[\\\x00-\x1f\x7f]/.test(name)) errors.push('Não pode ter "..", "@{", ~ ^ : ? * [ ou \\.');
  if (/^[/.-]|[/.]$|\/\/|\/\.|\.lock$|\.lock\//.test(name)) errors.push('Não pode começar com / . ou -, terminar com / ou ., ter // ou partes começando com ponto, nem terminar em .lock.');
  if (name === '@') errors.push('"@" sozinho não é permitido.');
  return errors;
}
