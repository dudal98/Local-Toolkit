import { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { CheckboxField, ChipGroup, CodeBlock, CopyButton, ErrorNote, Panel, SelectField, TextField } from '../../components/ui';
import { DEFAULT_SPLIT, alternation, escapeRegex, ipv4Formats, parseAnyIpv4, parseGithubUrl, searchGitRecipes, splitByRegex, type RegexFlavor } from '../../utils/dev-extras';

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : 'Entrada inválida.' };
  }
}

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-1.5 last:border-0 dark:border-slate-800">
      <span className="shrink-0 text-xs text-slate-500">{label}</span>
      <span className="flex min-w-0 items-center gap-2">
        <code className="break-all text-right font-mono text-xs">{value}</code>
        <CopyButton text={value} label="Copiar" />
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Regex: escapar e dividir

export function RegexEscapePanel() {
  const [text, setText] = useState('R$ 1.000,00 (à vista)?');
  const [flavor, setFlavor] = useState<RegexFlavor>('js');
  const [words, setWords] = useState('gato\ngatos\nc++');
  const [whole, setWhole] = useState(true);
  const list = words.split('\n').map((w) => w.trim()).filter(Boolean);
  return (
    <div className="space-y-4">
      <Panel title="Escapar texto">
        <TextField label="Texto que deve ser encontrado literalmente" value={text} onChange={setText} multiline rows={3} />
        <div className="mt-3 max-w-xs">
          <SelectField<RegexFlavor>
            label="Onde vai usar"
            value={flavor}
            onChange={setFlavor}
            options={[
              { id: 'js', label: 'JavaScript / Python / Java' },
              { id: 'literal', label: 'Literal JS entre barras (/…/)' },
              { id: 'pcre', label: 'PCRE / PHP (modo x)' },
              { id: 'posix', label: 'POSIX básico (grep, sed)' },
            ]}
          />
        </div>
        <div className="mt-3">
          <CodeBlock code={escapeRegex(text, flavor)} label="Padrão" />
        </div>
      </Panel>
      <Panel title="Lista de palavras → alternação">
        <TextField label="Uma palavra ou frase por linha" value={words} onChange={setWords} multiline rows={4} />
        <div className="mt-2">
          <CheckboxField label="Só palavra inteira (\b)" checked={whole} onChange={setWhole} />
        </div>
        {list.length > 0 && (
          <div className="mt-3">
            <CodeBlock code={alternation(list, whole)} label="Padrão" />
            <p className="mt-2 text-xs text-slate-500">As opções mais longas vêm primeiro, para “gatos” não parar em “gato”.</p>
          </div>
        )}
      </Panel>
    </div>
  );
}

export function RegexSplitPanel() {
  const [text, setText] = useState('maçã, banana;laranja ;; uva\nmanga');
  const [pattern, setPattern] = useState('[,;\\n]+');
  const [opts, setOpts] = useState({ ...DEFAULT_SPLIT, flags: '' });
  const [limit, setLimit] = useState('');
  const result = useMemo(() => attempt(() => splitByRegex(text, pattern, { ...opts, limit: limit.trim() ? Math.max(1, Number(limit) || 1) : undefined })), [text, pattern, opts, limit]);
  const items = result.value ?? [];
  return (
    <div className="space-y-4">
      <Panel title="Dividir texto por regex">
        <TextField label="Texto" value={text} onChange={setText} multiline rows={5} />
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_6rem_8rem]">
          <TextField label="Separador (regex)" value={pattern} onChange={setPattern} />
          <TextField label="Flags" value={opts.flags} onChange={(v) => setOpts((o) => ({ ...o, flags: v.replace(/[^imsu]/g, '') }))} />
          <TextField label="Máx. de itens" value={limit} onChange={setLimit} />
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <CheckboxField label="Tirar espaços das pontas" checked={opts.trim} onChange={(v) => setOpts((o) => ({ ...o, trim: v }))} />
          <CheckboxField label="Remover itens vazios" checked={opts.dropEmpty} onChange={(v) => setOpts((o) => ({ ...o, dropEmpty: v }))} />
          <CheckboxField label="Manter o separador no item" checked={opts.keepSeparator} onChange={(v) => setOpts((o) => ({ ...o, keepSeparator: v }))} />
        </div>
      </Panel>
      <ErrorNote message={result.error} />
      {result.value && (
        <Panel title={`${items.length} ${items.length === 1 ? 'item' : 'itens'}`}>
          <ol className="list-decimal space-y-1 pl-6 font-mono text-sm">
            {items.map((it, i) => (
              <li key={i} className="break-all">
                {it === '' ? <span className="italic text-slate-400">(vazio)</span> : it}
              </li>
            ))}
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton text={items.join('\n')} label="Copiar um por linha" />
            <CopyButton text={JSON.stringify(items)} label="Copiar como JSON" />
          </div>
        </Panel>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// GitHub

/** Mostra o que um link do GitHub aponta e os endereços derivados. */
export function GithubResult({ input }: { input: string }) {
  const r = useMemo(() => (input.trim() ? attempt(() => parseGithubUrl(input)) : { value: null, error: null }), [input]);
  const g = r.value;
  const facts: Array<[string, string | undefined]> = g
    ? [
        ['Tipo', g.kind],
        ['Dono', g.owner],
        ['Repositório', g.repo],
        ['Branch, tag ou commit', g.ref],
        ['Caminho', g.path],
        ['Número', g.number !== undefined ? String(g.number) : undefined],
        ['Commit', g.sha],
        ['Tag', g.tag],
        ['Linhas', g.lines ? (g.lines[0] === g.lines[1] ? String(g.lines[0]) : `${g.lines[0]} a ${g.lines[1]}`) : undefined],
      ]
    : [];
  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">Aceita links de repositório, arquivo, pasta, issue, PR, release, commit, gist e git@github.com:…. Só lê o texto: nada é consultado no GitHub.</p>
      <ErrorNote message={r.error} />
      {g && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="O que é">
            <dl className="space-y-1 text-sm">
              {facts
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="break-all text-right font-mono text-xs">{v}</dd>
                  </div>
                ))}
            </dl>
          </Panel>
          <Panel title="Links e comandos derivados">
            {g.links.map((l) => (
              <CopyRow key={l.label} label={l.label} value={l.value} />
            ))}
          </Panel>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// IPv4

export function IpConverterPanel() {
  const [input, setInput] = useState('192.168.0.1');
  const r = useMemo(() => (input.trim() ? attempt(() => ipv4Formats(parseAnyIpv4(input))) : { value: null, error: null }), [input]);
  const f = r.value;
  return (
    <div className="space-y-4">
      <Panel title="Endereço IPv4">
        <TextField label="Em qualquer formato: 192.168.0.1, 3232235521, 0xC0A80001 ou binário" value={input} onChange={setInput} />
      </Panel>
      <ErrorNote message={r.error} />
      {f && (
        <Panel title={`Formatos · ${f.kind}`}>
          <CopyRow label="Pontuado" value={f.dotted} />
          <CopyRow label="Decimal (inteiro)" value={f.decimal} />
          <CopyRow label="Hexadecimal" value={f.hex} />
          <CopyRow label="Hexadecimal por octeto" value={f.hexDotted} />
          <CopyRow label="Binário" value={f.binary} />
          <CopyRow label="Octal por octeto" value={f.octalDotted} />
          <CopyRow label="IPv6 mapeado" value={f.ipv6Mapped} />
          <CopyRow label="DNS reverso (PTR)" value={f.reverseDns} />
        </Panel>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Comandos Git

export function GitCommandsPanel() {
  const [query, setQuery] = useState('');
  const found = useMemo(() => searchGitRecipes(query), [query]);
  const groups = [...new Set(found.map((r) => r.group))];
  const [group, setGroup] = useState('todos');
  const shown = group === 'todos' ? found : found.filter((r) => r.group === group);
  return (
    <div className="space-y-4">
      <Panel title="O que você quer fazer?">
        <TextField label="Buscar (ex.: desfazer último commit, renomear branch, stash)" value={query} onChange={setQuery} />
        {groups.length > 1 && (
          <div className="mt-3">
            <ChipGroup value={groups.includes(group) ? group : 'todos'} onChange={setGroup} options={[{ id: 'todos', label: 'Todos' }, ...groups.map((g) => ({ id: g, label: g }))]} />
          </div>
        )}
      </Panel>
      {shown.length === 0 && <p className="text-sm text-slate-500">Nada encontrado. Tente outras palavras.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {shown.map((r) => (
          <Panel key={r.title} title={r.title}>
            <CodeBlock code={r.commands} label={r.group} />
            {r.note && (
              <p className={`mt-2 flex items-start gap-1.5 text-xs ${r.danger ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500'}`}>
                {r.danger && <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                {r.note}
              </p>
            )}
          </Panel>
        ))}
      </div>
    </div>
  );
}
