import { useMemo, useState } from 'react';
import { Plus, Shuffle, Trash2 } from 'lucide-react';
import { ActionButton, ChipGroup, CodeBlock, DataTable, DownloadButton, NumberField, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { jsonToCsv } from '../../utils/data';
import { MOCK_FIELD_TYPES, generateMockRows, rowsToSqlInserts, type MockField, type MockFieldType } from '../../utils/data-studio';

type Format = 'json' | 'csv' | 'sql';

const DEFAULT_FIELDS: MockField[] = [
  { name: 'id', type: 'id' },
  { name: 'nome', type: 'nome' },
  { name: 'email', type: 'email' },
  { name: 'cpf', type: 'cpf' },
  { name: 'cidade', type: 'cidade' },
  { name: 'uf', type: 'uf' },
  { name: 'saldo', type: 'decimal', min: 0, max: 5000 },
  { name: 'plano', type: 'lista', options: 'grátis, pro, empresa' },
];

export default function MockDataGenerator() {
  const [fields, setFields] = useState<MockField[]>(DEFAULT_FIELDS);
  const [count, setCount] = useState(20);
  const [seed, setSeed] = useState(42);
  const [format, setFormat] = useState<Format>('json');
  const [table, setTable] = useState('clientes');

  const rows = useMemo(() => generateMockRows(fields.filter((f) => f.name.trim()), count, seed), [fields, count, seed]);

  const output = useMemo(() => {
    if (format === 'json') return JSON.stringify(rows, null, 2);
    if (format === 'csv') return rows.length ? jsonToCsv(rows as unknown[]) : '';
    return rowsToSqlInserts(table, rows);
  }, [rows, format, table]);

  const update = (i: number, patch: Partial<MockField>) => setFields((prev) => prev.map((f, idx) => (idx === i ? { ...f, ...patch } : f)));
  const headers = fields.filter((f) => f.name.trim()).map((f) => f.name);
  const ext = format === 'sql' ? 'sql' : format;

  return (
    <div className="space-y-4">
      <Panel title="Campos">
        <div className="space-y-2">
          {fields.map((f, i) => (
            <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_1.4fr_auto]">
              <TextField label="Nome" value={f.name} onChange={(v) => update(i, { name: v })} />
              <SelectField<MockFieldType> label="Tipo" value={f.type} onChange={(v) => update(i, { type: v })} options={MOCK_FIELD_TYPES} />
              {f.type === 'inteiro' || f.type === 'decimal' ? (
                <div className="grid grid-cols-2 gap-2">
                  <NumberField label="Mín." value={f.min ?? 0} onChange={(v) => update(i, { min: v })} />
                  <NumberField label="Máx." value={f.max ?? 1000} onChange={(v) => update(i, { max: v })} />
                </div>
              ) : f.type === 'lista' ? (
                <TextField label="Valores (separados por vírgula)" value={f.options ?? ''} onChange={(v) => update(i, { options: v })} />
              ) : (
                <div />
              )}
              <button
                type="button"
                aria-label={`Remover campo ${f.name}`}
                onClick={() => setFields((prev) => prev.filter((_, idx) => idx !== i))}
                className="mb-1 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3">
          <ActionButton variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setFields((prev) => [...prev, { name: `campo_${prev.length + 1}`, type: 'nome' }])}>
            Adicionar campo
          </ActionButton>
        </div>
      </Panel>

      <Panel title="Geração">
        <div className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <NumberField label="Linhas (máx. 10 000)" value={count} min={1} max={10000} onChange={(v) => setCount(Math.max(1, Math.min(10000, v)))} />
          <NumberField label="Semente" value={seed} onChange={setSeed} />
          <ActionButton variant="secondary" icon={<Shuffle className="h-4 w-4" />} onClick={() => setSeed(Math.floor(Math.random() * 1_000_000))}>
            Nova semente
          </ActionButton>
          {format === 'sql' && <TextField label="Tabela" value={table} onChange={setTable} />}
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          A mesma semente sempre gera os mesmos dados. CPFs e CNPJs têm dígitos verificadores válidos, mas são fictícios; e-mails usam domínios de teste.
        </p>
      </Panel>

      <Panel title="Pré-visualização">
        <DataTable headers={headers} rows={rows.map((r) => headers.map((h) => r[h]))} maxRows={10} />
      </Panel>

      <ChipGroup
        value={format}
        onChange={setFormat}
        options={[
          { id: 'json', label: 'JSON' },
          { id: 'csv', label: 'CSV' },
          { id: 'sql', label: 'SQL INSERT' },
        ]}
      />
      <CodeBlock code={output.length > 20000 ? output.slice(0, 20000) + '\n… (baixe o arquivo para ver tudo)' : output} label={format.toUpperCase()} />
      <DownloadButton onClick={() => downloadTextFile(output, `dados-ficticios.${ext}`, format === 'json' ? 'application/json' : format === 'csv' ? 'text/csv' : 'application/sql')}>
        Baixar .{ext}
      </DownloadButton>
    </div>
  );
}
