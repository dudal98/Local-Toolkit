import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { DataTable, DownloadButton, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { parseCsvTable, pivotCsvTable, serializeCsvTable, type AggregateOp } from '../../utils/csv-ops';
import { pick } from '../../i18n';

const SAMPLE = `categoria,produto,valor
Eletrônicos,Teclado,250
Eletrônicos,Mouse,120
Móveis,Cadeira,890
Eletrônicos,Monitor,1400
Móveis,Mesa,650`;

const SAMPLE_EN = `category,product,amount
Electronics,Keyboard,250
Electronics,Mouse,120
Furniture,Chair,890
Electronics,Monitor,1400
Furniture,Desk,650`;

export default function CsvPivot() {
  const [csv, setCsv] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [groupCol, setGroupCol] = useState(() => pick('categoria', 'category'));
  const [valueCol, setValueCol] = useState(() => pick('valor', 'amount'));
  const [op, setOp] = useState<AggregateOp>('sum');

  const table = useMemo(() => parseCsvTable(csv), [csv]);
  const gCol = table.headers.includes(groupCol) ? groupCol : (table.headers[0] ?? '');
  const vCol = table.headers.includes(valueCol) ? valueCol : (table.headers[table.headers.length - 1] ?? '');

  const pivot = useMemo(() => {
    if (!gCol) return null;
    try {
      return pivotCsvTable(table, gCol, vCol, op);
    } catch {
      return null;
    }
  }, [table, gCol, vCol, op]);

  const jsonOut = useMemo(() => {
    if (!pivot) return '[]';
    return JSON.stringify(
      pivot.rows.map((r) => Object.fromEntries(pivot.headers.map((h, i) => [h, r[i]]))),
      null,
      2,
    );
  }, [pivot]);

  return (
    <div className="space-y-4">
      <DropZone accept=".csv,.txt" multiple={false} label="Arraste um CSV para agrupar e resumir" onFiles={async (f) => f[0] && setCsv(await f[0].text())} />

      <Panel title="Dados e agrupamento">
        <div className="space-y-3">
          <TextField label="CSV de entrada" value={csv} onChange={setCsv} multiline rows={6} />
          {table.headers.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              <SelectField label="Agrupar por coluna" value={gCol} onChange={setGroupCol} options={table.headers.map((h) => ({ id: h, label: h }))} />
              <SelectField
                label="Operação"
                value={op}
                onChange={setOp}
                options={[
                  { id: 'sum', label: 'Soma' },
                  { id: 'avg', label: 'Média' },
                  { id: 'count', label: 'Contagem' },
                  { id: 'min', label: 'Mínimo' },
                  { id: 'max', label: 'Máximo' },
                ]}
              />
              {op !== 'count' && <SelectField label="Coluna numérica" value={vCol} onChange={setValueCol} options={table.headers.map((h) => ({ id: h, label: h }))} />}
            </div>
          )}
        </div>
      </Panel>

      {pivot && (
        <Panel title={`Resumo agrupado (${pivot.rows.length} grupos)`}>
          <div className="mb-3 flex flex-wrap gap-2">
            <DownloadButton onClick={() => downloadTextFile(serializeCsvTable(pivot), 'csv-agrupado.csv', 'text/csv')}>Baixar CSV</DownloadButton>
            <DownloadButton onClick={() => downloadTextFile(jsonOut, 'csv-agrupado.json', 'application/json')}>Baixar JSON</DownloadButton>
          </div>
          <DataTable headers={pivot.headers} rows={pivot.rows} maxRows={500} />
        </Panel>
      )}
    </div>
  );
}
