import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ChipGroup, DataTable, DownloadButton, ErrorNote, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { diffCsvTables, joinCsvTables, parseCsvTable, serializeCsvTable } from '../../utils/csv-ops';
import { pick } from '../../i18n';

type Mode = 'diff' | 'join';

const SAMPLE_A = `id,nome,status,cidade
1,Ana,ativo,São Paulo
2,Bruno,pendente,Rio de Janeiro
3,Carla,ativo,Curitiba`;

const SAMPLE_B = `id,nome,status,plano
1,Ana,ativo,Pro
2,Bruno,ativo,Básico
4,Daniel,ativo,Pro`;

const SAMPLE_A_EN = `id,name,status,city
1,Ana,active,New York
2,Bruno,pending,Chicago
3,Carla,active,Boston`;

const SAMPLE_B_EN = `id,name,status,plan
1,Ana,active,Pro
2,Bruno,active,Basic
4,Daniel,active,Pro`;

export default function CsvDiffJoin() {
  const [mode, setMode] = useState<Mode>('diff');
  const [csvA, setCsvA] = useState(() => pick(SAMPLE_A, SAMPLE_A_EN));
  const [csvB, setCsvB] = useState(() => pick(SAMPLE_B, SAMPLE_B_EN));
  const [keyA, setKeyA] = useState('id');
  const [keyB, setKeyB] = useState('id');
  const [joinType, setJoinType] = useState<'left' | 'inner'>('left');

  const tableA = useMemo(() => parseCsvTable(csvA), [csvA]);
  const tableB = useMemo(() => parseCsvTable(csvB), [csvB]);

  const colA = tableA.headers.includes(keyA) ? keyA : (tableA.headers[0] ?? '');
  const colB = tableB.headers.includes(keyB) ? keyB : (tableB.headers[0] ?? '');

  const diffRes = useMemo(() => {
    if (mode !== 'diff' || !colA || !tableB.headers.includes(colA)) return { data: null, error: mode === 'diff' && colA ? `A coluna "${colA}" precisa existir nos dois CSVs.` : null };
    try {
      return { data: diffCsvTables(tableA, tableB, colA), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Erro ao comparar.' };
    }
  }, [mode, tableA, tableB, colA]);

  const joinRes = useMemo(() => {
    if (mode !== 'join' || !colA || !colB) return { data: null, error: null as string | null };
    try {
      return { data: joinCsvTables(tableA, tableB, colA, colB, joinType), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Erro ao cruzar.' };
    }
  }, [mode, tableA, tableB, colA, colB, joinType]);

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={setMode}
        options={[
          { id: 'diff', label: 'Comparar 2 CSVs (Diff)' },
          { id: 'join', label: 'Cruzar planilhas (PROCV / Join)' },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="CSV A (Original / Principal)">
          <div className="space-y-3">
            <DropZone accept=".csv,.txt" multiple={false} label="Arraste o CSV A" onFiles={async (f) => f[0] && setCsvA(await f[0].text())} />
            <TextField label="Conteúdo CSV A" value={csvA} onChange={setCsvA} multiline rows={6} />
            {tableA.headers.length > 0 && <SelectField label="Coluna-chave (CSV A)" value={colA} onChange={setKeyA} options={tableA.headers.map((h) => ({ id: h, label: h }))} />}
          </div>
        </Panel>

        <Panel title="CSV B (Novo / Tabela de busca)">
          <div className="space-y-3">
            <DropZone accept=".csv,.txt" multiple={false} label="Arraste o CSV B" onFiles={async (f) => f[0] && setCsvB(await f[0].text())} />
            <TextField label="Conteúdo CSV B" value={csvB} onChange={setCsvB} multiline rows={6} />
            {mode === 'join' && tableB.headers.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField label="Coluna-chave (CSV B)" value={colB} onChange={setKeyB} options={tableB.headers.map((h) => ({ id: h, label: h }))} />
                <SelectField
                  label="Tipo de cruzamento"
                  value={joinType}
                  onChange={setJoinType}
                  options={[
                    { id: 'left', label: 'Manter tudo do CSV A (Left Join)' },
                    { id: 'inner', label: 'Só correspondências (Inner Join)' },
                  ]}
                />
              </div>
            )}
          </div>
        </Panel>
      </div>

      <ErrorNote message={mode === 'diff' ? diffRes.error : joinRes.error} />

      {mode === 'diff' && diffRes.data && (
        <Panel title="Diferenças encontradas">
          <div className="mb-4 grid gap-3 text-sm sm:grid-cols-4">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <span className="block text-xs text-emerald-700 dark:text-emerald-300">Adicionadas no B</span>
              <span className="font-semibold tabular-nums">{diffRes.data.added.length}</span>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 dark:border-red-900/50 dark:bg-red-950/30">
              <span className="block text-xs text-red-700 dark:text-red-300">Removidas do A</span>
              <span className="font-semibold tabular-nums">{diffRes.data.removed.length}</span>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/30">
              <span className="block text-xs text-amber-700 dark:text-amber-300">Alteradas</span>
              <span className="font-semibold tabular-nums">{diffRes.data.changed.length}</span>
            </div>
            <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
              <span className="block text-xs text-slate-500">Iguais</span>
              <span className="font-semibold tabular-nums">{diffRes.data.unchangedCount}</span>
            </div>
          </div>

          {diffRes.data.changed.length > 0 && (
            <div className="mb-4 space-y-1.5 text-xs">
              <p className="font-semibold">Células alteradas:</p>
              {diffRes.data.changed.slice(0, 100).map((c) => (
                <div key={c.key} className="rounded-lg border border-amber-200 bg-amber-50/50 p-2 dark:border-amber-900/40 dark:bg-amber-950/20">
                  <strong className="font-mono">{colA}={c.key}</strong>:{' '}
                  {c.diffs.map((d, i) => (
                    <span key={i} className="mr-3">
                      <code>{d.col}</code>: <del className="text-red-600">{d.before || '∅'}</del> → <ins className="text-emerald-700 no-underline dark:text-emerald-400">{d.after || '∅'}</ins>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          )}

          {diffRes.data.added.length > 0 && (
            <div className="mb-4">
              <p className="mb-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">Linhas adicionadas:</p>
              <DataTable headers={tableB.headers} rows={diffRes.data.added} />
            </div>
          )}

          {diffRes.data.removed.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold text-red-700 dark:text-red-400">Linhas removidas:</p>
              <DataTable headers={tableA.headers} rows={diffRes.data.removed} />
            </div>
          )}
        </Panel>
      )}

      {mode === 'join' && joinRes.data && (
        <Panel title={`Resultado do cruzamento (${joinRes.data.rows.length} linhas)`}>
          <div className="mb-3 flex flex-wrap gap-2">
            <DownloadButton onClick={() => downloadTextFile(serializeCsvTable(joinRes.data!), 'csv-cruzado.csv', 'text/csv')}>
              Baixar CSV cruzado
            </DownloadButton>
          </div>
          <DataTable headers={joinRes.data.headers} rows={joinRes.data.rows} maxRows={200} />
        </Panel>
      )}
    </div>
  );
}
