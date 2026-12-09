import { useMemo, useState } from 'react';
import { CheckboxField, ChipGroup, CodeBlock, DownloadButton, ErrorNote, Panel, SelectField, TextField, TextFileButton, downloadTextFile } from '../../components/ui';
import { sortObjectKeys } from '../../utils/data';
import { diffJson, inferJsonSchema, queryJsonPath } from '../../utils/data-studio';
import {
  DEFAULT_SQL_INSERT,
  DEFAULT_TS_OPTIONS,
  escapeJsonString,
  flattenJson,
  jsonToSqlInserts,
  jsonToTypeScript,
  unescapeJsonString,
  unflattenJson,
  type SqlInsertOptions,
  type TsOptions,
} from '../../utils/data-extra';
import { pick } from '../../i18n';

type Mode = 'format' | 'schema' | 'diff' | 'query' | 'flatten' | 'escape' | 'typescript' | 'sql';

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

const SAMPLE_EN = `{
  "id": 1,
  "name": "Local Toolkit",
  "active": true,
  "createdAt": "2026-01-15T10:30:00Z",
  "tags": ["offline", "privacy"],
  "users": [
    { "id": 1, "email": "ana@example.com", "admin": true },
    { "id": 2, "email": "bruno@example.com" }
  ]
}`;

const SAMPLE_B_EN = `{
  "id": 1,
  "name": "Local Toolkit Pro",
  "tags": ["offline"],
  "users": [
    { "id": 1, "email": "ana@example.com", "admin": false }
  ],
  "version": 2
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

const OUTPUT_META: Record<Mode, { label: string; file: string; mime: string }> = {
  format: { label: 'Resultado', file: 'dados.json', mime: 'application/json' },
  schema: { label: 'JSON Schema (2020-12)', file: 'schema.json', mime: 'application/json' },
  diff: { label: 'Resultado', file: 'dados.json', mime: 'application/json' },
  query: { label: 'Resultado', file: 'resultado.json', mime: 'application/json' },
  flatten: { label: 'Resultado', file: 'dados.json', mime: 'application/json' },
  escape: { label: 'Resultado', file: 'texto.txt', mime: 'text/plain' },
  typescript: { label: 'TypeScript', file: 'tipos.ts', mime: 'text/plain' },
  sql: { label: 'SQL', file: 'inserts.sql', mime: 'application/sql' },
};

export default function JsonStudio() {
  const [mode, setMode] = useState<Mode>('format');
  const [text, setText] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [other, setOther] = useState(() => pick(SAMPLE_B, SAMPLE_B_EN));
  const [indent, setIndent] = useState<'2' | '4' | 'tab' | 'min'>('2');
  const [sortKeys, setSortKeys] = useState(false);
  const [path, setPath] = useState(() => pick('$.usuarios[*].email', '$.users[*].email'));
  const [flatDir, setFlatDir] = useState<'flatten' | 'unflatten'>('flatten');
  const [flatSep, setFlatSep] = useState('.');
  const [bracket, setBracket] = useState(false);
  const [escDir, setEscDir] = useState<'escape' | 'unescape'>('escape');
  const [ts, setTs] = useState<TsOptions>(DEFAULT_TS_OPTIONS);
  const [sql, setSql] = useState<SqlInsertOptions>({ ...DEFAULT_SQL_INSERT, table: 'usuarios' });

  const a = useMemo(() => (mode === 'escape' ? { value: undefined, error: null } : parse(text, 'JSON')), [text, mode]);
  const b = useMemo(() => (mode === 'diff' ? parse(other, 'JSON B') : { value: undefined, error: null }), [other, mode]);

  const output = useMemo(() => {
    if (mode === 'escape') {
      if (!text) return '';
      try {
        return escDir === 'escape' ? escapeJsonString(text) : unescapeJsonString(text);
      } catch (e) {
        return e instanceof Error ? `Erro: ${e.message}` : '';
      }
    }
    if (a.error || a.value === undefined) return '';
    try {
      if (mode === 'format') {
        const v = sortKeys ? sortObjectKeys(a.value) : a.value;
        return indent === 'min' ? JSON.stringify(v) : JSON.stringify(v, null, indent === 'tab' ? '\t' : Number(indent));
      }
      if (mode === 'schema') return JSON.stringify(inferJsonSchema(a.value), null, 2);
      if (mode === 'query') return JSON.stringify(queryJsonPath(a.value, path), null, 2);
      if (mode === 'flatten') {
        const v = flatDir === 'flatten' ? flattenJson(a.value, flatSep || '.', bracket) : unflattenJson(a.value as Record<string, unknown>, flatSep || '.');
        return JSON.stringify(v, null, 2);
      }
      if (mode === 'typescript') return jsonToTypeScript(a.value, ts);
      if (mode === 'sql') return jsonToSqlInserts(a.value, sql);
    } catch (e) {
      return e instanceof Error ? `Erro: ${e.message}` : '';
    }
    return '';
  }, [a, text, mode, indent, sortKeys, path, flatDir, flatSep, bracket, escDir, ts, sql]);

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
          { id: 'flatten', label: 'Achatar / desachatar' },
          { id: 'escape', label: 'Escapar string' },
          { id: 'typescript', label: 'JSON → TypeScript' },
          { id: 'sql', label: 'JSON → SQL' },
        ]}
      />
      <div className={`grid gap-4 ${mode === 'diff' ? 'lg:grid-cols-2' : ''}`}>
        <Panel title={mode === 'diff' ? 'JSON A (original)' : mode === 'escape' ? 'Texto' : 'JSON'}>
          <div className="mb-2 flex items-center gap-2">
            <TextFileButton accept=".json,application/json,.txt" onText={(t) => setText(t)} />
            {mode !== 'escape' && !a.error && a.value !== undefined && <span className="text-xs text-emerald-600 dark:text-emerald-400">✓ JSON válido</span>}
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={14}
            spellCheck={false}
            aria-label={mode === 'escape' ? 'Texto de entrada' : 'JSON de entrada'}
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

      {mode === 'flatten' && (
        <Panel title="Opções">
          <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
            <SelectField
              label="Direção"
              value={flatDir}
              onChange={setFlatDir}
              options={[
                { id: 'flatten', label: 'Achatar ({"a":{"b":1}} → {"a.b":1})' },
                { id: 'unflatten', label: 'Desachatar ({"a.b":1} → {"a":{"b":1}})' },
              ]}
            />
            <TextField label="Separador" value={flatSep} onChange={setFlatSep} />
            {flatDir === 'flatten' && <CheckboxField label="Índices de lista como a[0]" checked={bracket} onChange={setBracket} />}
          </div>
        </Panel>
      )}
      {mode === 'escape' && (
        <Panel title="Opções">
          <ChipGroup
            value={escDir}
            onChange={setEscDir}
            options={[
              { id: 'escape', label: 'Texto → string JSON escapada' },
              { id: 'unescape', label: 'String JSON escapada → texto' },
            ]}
          />
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Escapa aspas, barras, quebras de linha e caracteres de controle para colar o texto dentro de um JSON.</p>
        </Panel>
      )}
      {mode === 'typescript' && (
        <Panel title="Opções">
          <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
            <TextField label="Nome do tipo raiz" value={ts.rootName} onChange={(v) => setTs({ ...ts, rootName: v })} />
            <CheckboxField label="Usar type em vez de interface" checked={ts.useType} onChange={(v) => setTs({ ...ts, useType: v })} />
            <CheckboxField label="Campos readonly" checked={ts.readonly} onChange={(v) => setTs({ ...ts, readonly: v })} />
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Campos que faltam em alguns itens de uma lista viram opcionais (?).</p>
        </Panel>
      )}
      {mode === 'sql' && (
        <Panel title="Opções">
          <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
            <TextField label="Tabela" value={sql.table} onChange={(v) => setSql({ ...sql, table: v })} />
            <CheckboxField label="Um único INSERT com várias linhas" checked={sql.multiRow} onChange={(v) => setSql({ ...sql, multiRow: v })} />
            <CheckboxField label="Incluir CREATE TABLE" checked={sql.createTable} onChange={(v) => setSql({ ...sql, createTable: v })} />
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Use uma lista de objetos. Valores aninhados viram texto JSON; aspas simples são escapadas.</p>
        </Panel>
      )}

      {output && mode !== 'diff' && (
        <>
          <CodeBlock code={output} label={OUTPUT_META[mode].label} />
          <DownloadButton onClick={() => downloadTextFile(output, OUTPUT_META[mode].file, OUTPUT_META[mode].mime)}>Baixar {OUTPUT_META[mode].file.replace(/^[^.]*/, '')}</DownloadButton>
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
