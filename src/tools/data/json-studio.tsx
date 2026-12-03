import { useMemo, useState } from 'react';
import { CheckboxField, ChipGroup, CodeBlock, DownloadButton, ErrorNote, Panel, SelectField, TextField, TextFileButton, downloadTextFile } from '../../components/ui';
import { sortObjectKeys } from '../../utils/data';
import { diffJson, inferJsonSchema, queryJsonPath } from '../../utils/data-studio';

type Mode = 'format' | 'schema' | 'diff' | 'query';

const SAMPLE = `{
  "id": 1,
  "nome": "Local Toolkit",
  "ativo": true,
  "criadoEm": "2026-01-15T10:30:00Z",
  "tags": ["offline", "privacidade"],
  "usuarios": [
    { "id": 1, "email": "ana@exemplo.com.br", "admin": true },
    { "id": 2, "email": "bruno@exemplo.com.br" }
  ]
}`;

const SAMPLE_B = `{
  "id": 1,
  "nome": "Local Toolkit Pro",
  "tags": ["offline"],
  "usuarios": [
    { "id": 1, "email": "ana@exemplo.com.br", "admin": false }
  ],
  "versao": 2
}`;

function parse(text: string, label: string): { value: unknown; error: string | null } {
  if (!text.trim()) return { value: undefined, error: null };
  try {
    return { value: JSON.parse(text), error: null };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'JSON inválido';
    const pos = /position (\d+)/.exec(msg);
    const line = pos ? text.slice(0, Number(pos[1])).split('\n').length : null;
    return { value: undefined, error: `${label}: ${msg}${line ? ` (linha ${line})` : ''}` };
  }
}

const KIND_STYLE = {
  added: 'text-emerald-700 dark:text-emerald-400',
  removed: 'text-red-700 dark:text-red-400',
  changed: 'text-amber-700 dark:text-amber-400',
} as const;
const KIND_LABEL = { added: '+ adicionado', removed: '− removido', changed: '~ alterado' } as const;

export default function JsonStudio() {
  const [mode, setMode] = useState<Mode>('format');
  const [text, setText] = useState(SAMPLE);
  const [other, setOther] = useState(SAMPLE_B);
  const [indent, setIndent] = useState<'2' | '4' | 'tab' | 'min'>('2');
  const [sortKeys, setSortKeys] = useState(false);
  const [path, setPath] = useState('$.usuarios[*].email');

  const a = useMemo(() => parse(text, 'JSON'), [text]);
  const b = useMemo(() => (mode === 'diff' ? parse(other, 'JSON B') : { value: undefined, error: null }), [other, mode]);

  const output = useMemo(() => {
    if (a.error || a.value === undefined) return '';
    try {
      if (mode === 'format') {
        const v = sortKeys ? sortObjectKeys(a.value) : a.value;
        return indent === 'min' ? JSON.stringify(v) : JSON.stringify(v, null, indent === 'tab' ? '\t' : Number(indent));
      }
      if (mode === 'schema') return JSON.stringify(inferJsonSchema(a.value), null, 2);
      if (mode === 'query') return JSON.stringify(queryJsonPath(a.value, path), null, 2);
    } catch (e) {
      return e instanceof Error ? `Erro: ${e.message}` : '';
    }
    return '';
  }, [a, mode, indent, sortKeys, path]);

  const diff = useMemo(() => (mode === 'diff' && !a.error && !b.error && a.value !== undefined && b.value !== undefined ? diffJson(a.value, b.value) : null), [mode, a, b]);

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={setMode}
        options={[
          { id: 'format', label: 'Formatar / validar' },
          { id: 'schema', label: 'Gerar JSON Schema' },
          { id: 'diff', label: 'Comparar (diff)' },
          { id: 'query', label: 'Consultar caminho' },
        ]}
      />
      <div className={`grid gap-4 ${mode === 'diff' ? 'lg:grid-cols-2' : ''}`}>
        <Panel title={mode === 'diff' ? 'JSON A (original)' : 'JSON'}>
          <div className="mb-2 flex items-center gap-2">
            <TextFileButton accept=".json,application/json,.txt" onText={(t) => setText(t)} />
            {!a.error && a.value !== undefined && <span className="text-xs text-emerald-600 dark:text-emerald-400">✓ JSON válido</span>}
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={14}
            spellCheck={false}
            aria-label="JSON de entrada"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </Panel>
        {mode === 'diff' && (
          <Panel title="JSON B (novo)">
            <div className="mb-2">
              <TextFileButton accept=".json,application/json,.txt" onText={(t) => setOther(t)} />
            </div>
            <textarea
              value={other}
              onChange={(e) => setOther(e.target.value)}
              rows={14}
              spellCheck={false}
              aria-label="JSON B"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </Panel>
        )}
      </div>
      <ErrorNote message={a.error ?? b.error} />

      {mode === 'format' && (
        <Panel title="Opções">
          <div className="grid gap-3 sm:grid-cols-[200px_auto] sm:items-end">
            <SelectField
              label="Indentação"
              value={indent}
              onChange={setIndent}
              options={[
                { id: '2', label: '2 espaços' },
                { id: '4', label: '4 espaços' },
                { id: 'tab', label: 'Tabulação' },
                { id: 'min', label: 'Minificado' },
              ]}
            />
            <CheckboxField label="Ordenar chaves alfabeticamente" checked={sortKeys} onChange={setSortKeys} />
          </div>
        </Panel>
      )}
      {mode === 'query' && (
        <Panel title="Caminho">
          <TextField label="Ex.: $.usuarios[0].email, tags[*], $.a.b" value={path} onChange={setPath} />
        </Panel>
      )}

      {output && mode !== 'diff' && (
        <>
          <CodeBlock code={output} label={mode === 'schema' ? 'JSON Schema (2020-12)' : 'Resultado'} />
          <DownloadButton onClick={() => downloadTextFile(output, mode === 'schema' ? 'schema.json' : 'dados.json', 'application/json')}>Baixar .json</DownloadButton>
        </>
      )}

      {diff && (
        <Panel title={diff.length ? `${diff.length} diferença(s)` : 'Sem diferenças'}>
          {diff.length === 0 ? (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">Os dois JSON são estruturalmente iguais.</p>
          ) : (
            <ul className="space-y-1 font-mono text-xs">
              {diff.map((d, i) => (
                <li key={i} className={KIND_STYLE[d.kind]}>
                  <span className="font-semibold">{KIND_LABEL[d.kind]}</span> {d.path}
                  {d.kind !== 'added' && <span className="text-slate-500"> · antes: {JSON.stringify(d.before)}</span>}
                  {d.kind !== 'removed' && <span className="text-slate-500"> · depois: {JSON.stringify(d.after)}</span>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </div>
  );
}
