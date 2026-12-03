import { useMemo, useState } from 'react';
import { CheckboxField, ChipGroup, CodeBlock, CopyButton, DownloadButton, NumberField, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { buildBranchName, buildCommitMessage, buildGitignore, COMMIT_TYPES, EMPTY_COMMIT, GITIGNORE_TEMPLATES, lintCommitMessage, validateBranchName, type CommitInput } from '../../utils/git-helpers';
import { GitCommandsPanel } from './dev-extra-panels';

type View = 'gitignore' | 'commit' | 'branch' | 'recipes';

function GitignoreView() {
  const [selected, setSelected] = useState<string[]>(['node', 'vscode', 'macos', 'windows']);
  const [extra, setExtra] = useState('');
  const output = useMemo(() => buildGitignore(selected, extra), [selected, extra]);
  const toggle = (id: string, on: boolean) => setSelected((p) => (on ? [...p, id] : p.filter((x) => x !== id)));
  const groups = ['Linguagem', 'Framework', 'Sistema', 'Editor'] as const;
  return (
    <>
      <Panel title="Modelos">
        <div className="grid gap-4 sm:grid-cols-4">
          {groups.map((g) => (
            <div key={g}>
              <p className="mb-2 text-xs font-semibold text-slate-500">{g}</p>
              <div className="space-y-1.5">
                {GITIGNORE_TEMPLATES.filter((t) => t.group === g).map((t) => (
                  <CheckboxField key={t.id} label={t.label} checked={selected.includes(t.id)} onChange={(v) => toggle(t.id, v)} />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <TextField label="Linhas extras (uma por linha)" value={extra} onChange={setExtra} multiline rows={3} placeholder="uploads/&#10;*.sqlite" />
        </div>
      </Panel>
      <Panel title=".gitignore">
        {output ? <CodeBlock code={output} label=".gitignore" /> : <p className="text-sm text-slate-500">Escolha pelo menos um modelo.</p>}
        <div className="mt-3">
          <DownloadButton onClick={() => downloadTextFile(output, '.gitignore')} disabled={!output}>
            Baixar .gitignore
          </DownloadButton>
        </div>
      </Panel>
    </>
  );
}

function CommitView() {
  const [c, setC] = useState<CommitInput>({ ...EMPTY_COMMIT, scope: 'login', description: 'permite entrar com código enviado por e-mail' });
  const [check, setCheck] = useState('');
  const set = <K extends keyof CommitInput>(k: K, v: CommitInput[K]) => setC((p) => ({ ...p, [k]: v }));
  const message = buildCommitMessage(c);
  const issues = lintCommitMessage(check || message);
  const headerLen = message.split('\n')[0].length;
  return (
    <>
      <Panel title="Montar mensagem (Conventional Commits)">
        <div className="grid gap-3 sm:grid-cols-[260px_180px_1fr]">
          <SelectField label="Tipo" value={c.type} onChange={(v) => set('type', v)} options={COMMIT_TYPES} />
          <TextField label="Escopo (opcional)" value={c.scope} onChange={(v) => set('scope', v)} placeholder="api, ui, deps" />
          <TextField label="Descrição curta (imperativo, minúscula)" value={c.description} onChange={(v) => set('description', v)} />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <TextField label="Corpo: o que mudou e por quê (opcional)" value={c.body} onChange={(v) => set('body', v)} multiline rows={4} />
          <TextField label="Rodapés (um por linha)" value={c.footers} onChange={(v) => set('footers', v)} multiline rows={4} placeholder="Refs: #123&#10;Co-authored-by: Nome <email>" />
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <CheckboxField label="Quebra compatibilidade (!)" checked={c.breaking} onChange={(v) => set('breaking', v)} />
          {c.breaking && (
            <div className="min-w-[16rem] flex-1">
              <TextField label="O que quebra (BREAKING CHANGE)" value={c.breakingNote} onChange={(v) => set('breakingNote', v)} />
            </div>
          )}
        </div>
      </Panel>
      <Panel title="Mensagem">
        <CodeBlock code={message} label={`Título: ${headerLen} caracteres`} />
        <p className="mt-2 text-xs text-slate-500">O corpo é quebrado em 72 colunas. Para usar no terminal: git commit -F arquivo.txt, ou cole no editor do git.</p>
      </Panel>
      <Panel title="Conferir uma mensagem">
        <TextField label="Cole uma mensagem existente (vazio confere a de cima)" value={check} onChange={setCheck} multiline rows={3} />
        <ul className="mt-3 space-y-1 text-sm">
          {issues.length === 0 ? (
            <li className="font-medium text-emerald-600">Segue o padrão Conventional Commits.</li>
          ) : (
            issues.map((i) => (
              <li key={i.message} className={i.level === 'erro' ? 'text-rose-600' : 'text-amber-600'}>
                {i.level === 'erro' ? 'Erro' : 'Aviso'}: {i.message}
              </li>
            ))
          )}
        </ul>
      </Panel>
    </>
  );
}

const PREFIXES = ['feature', 'feat', 'fix', 'bugfix', 'hotfix', 'release', 'chore', 'docs', 'refactor', 'test', ''].map((p) => ({ id: p, label: p ? `${p}/` : '(sem prefixo)' }));

function BranchView() {
  const [prefix, setPrefix] = useState('feature');
  const [ticket, setTicket] = useState('LOJA-482');
  const [title, setTitle] = useState('Adicionar pagamento por Pix na finalização');
  const [separator, setSeparator] = useState<'-' | '_'>('-');
  const [maxLength, setMaxLength] = useState(50);
  const name = buildBranchName({ prefix, ticket, title, separator, maxLength });
  const errors = validateBranchName(name);
  return (
    <Panel title="Nome de branch">
      <div className="grid gap-3 sm:grid-cols-[180px_160px_1fr]">
        <SelectField label="Prefixo" value={prefix} onChange={setPrefix} options={PREFIXES} />
        <TextField label="Ticket (opcional)" value={ticket} onChange={setTicket} placeholder="PROJ-123" />
        <TextField label="Título da tarefa" value={title} onChange={setTitle} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-[180px_160px]">
        <SelectField label="Separador" value={separator} onChange={setSeparator} options={[{ id: '-', label: 'hífen (-)' }, { id: '_', label: 'sublinhado (_)' }]} />
        <NumberField label="Tamanho máximo (0 = livre)" value={maxLength} min={0} max={200} onChange={setMaxLength} />
      </div>
      <div className="mt-4 space-y-2">
        {[name, `git switch -c ${name}`, `git push -u origin ${name}`].map((line) => (
          <div key={line} className="flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm dark:bg-slate-800">{line}</code>
            <CopyButton text={line} />
          </div>
        ))}
      </div>
      {errors.length > 0 && <p className="mt-2 text-xs text-rose-600">{errors.join(' ')}</p>}
      <p className="mt-2 text-xs text-slate-500">Acentos e símbolos viram texto simples; o corte respeita palavras inteiras.</p>
    </Panel>
  );
}

export default function GitHelpers() {
  const [view, setView] = useState<View>('commit');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'commit', label: 'Mensagem de commit' },
          { id: 'branch', label: 'Nome de branch' },
          { id: 'gitignore', label: '.gitignore' },
          { id: 'recipes', label: 'Comandos Git' },
        ]}
      />
      {view === 'gitignore' && <GitignoreView />}
      {view === 'commit' && <CommitView />}
      {view === 'branch' && <BranchView />}
      {view === 'recipes' && <GitCommandsPanel />}
    </div>
  );
}
