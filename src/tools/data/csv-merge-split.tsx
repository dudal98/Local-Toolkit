import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, ChipGroup, DataTable, DownloadButton, NumberField, Panel, SelectField, downloadTextFile } from '../../components/ui';
import { mergeCsvTables, parseCsvTable, serializeCsvTable, splitCsvByColumn, splitCsvByRows, type CsvTable } from '../../utils/csv-ops';
import { downloadAsZip, stripExtension } from '../../utils/file';

type Mode = 'merge' | 'split';
type SplitBy = 'rows' | 'column';

export default function CsvMergeSplit() {
  const [mode, setMode] = useState<Mode>('merge');
  const [files, setFiles] = useState<Array<{ name: string; table: CsvTable }>>([]);
  const [includeSource, setIncludeSource] = useState(true);
  const [splitBy, setSplitBy] = useState<SplitBy>('rows');
  const [chunkSize, setChunkSize] = useState(500);
  const [splitCol, setSplitCol] = useState('');

  const addFiles = async (list: File[]) => {
    const loaded: Array<{ name: string; table: CsvTable }> = [];
    for (const f of list) {
      const table = parseCsvTable(await f.text());
      if (table.headers.length > 0) loaded.push({ name: f.name, table });
    }
    setFiles((p) => (mode === 'merge' ? [...p, ...loaded] : loaded.slice(0, 1)));
  };

  const merged = useMemo(() => (mode === 'merge' && files.length > 0 ? mergeCsvTables(files, includeSource) : null), [mode, files, includeSource]);

  const single = files[0]?.table;
  const activeCol = single?.headers.includes(splitCol) ? splitCol : (single?.headers[0] ?? '');

  const splitParts = useMemo(() => {
    if (mode !== 'split' || !single) return [];
    return splitBy === 'rows' ? splitCsvByRows(single, chunkSize) : splitCsvByColumn(single, activeCol);
  }, [mode, single, splitBy, chunkSize, activeCol]);

  const downloadZip = async () => {
    if (splitParts.length === 0 || !files[0]) return;
    const base = stripExtension(files[0].name);
    await downloadAsZip(
      splitParts.map((p) => ({ name: `${base}-${p.label}.csv`, data: serializeCsvTable(p.table) })),
      `${base}-dividido.zip`,
    );
  };

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={(m) => {
          setMode(m);
          setFiles([]);
        }}
        options={[
          { id: 'merge', label: 'Juntar vários CSVs' },
          { id: 'split', label: 'Dividir um CSV em vários (ZIP)' },
        ]}
      />

      <DropZone
        accept=".csv,.txt"
        multiple={mode === 'merge'}
        label={mode === 'merge' ? 'Arraste vários arquivos .csv (mesmo com colunas em ordem diferente)' : 'Arraste um arquivo .csv grande para dividir'}
        onFiles={addFiles}
      />

      {mode === 'merge' && files.length > 0 && merged && (
        <Panel title={`Mesclado (${files.length} arquivos · ${merged.rows.length} linhas)`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <CheckboxField label="Incluir coluna _arquivo com a origem de cada linha" checked={includeSource} onChange={setIncludeSource} />
            <div className="flex gap-2">
              <DownloadButton onClick={() => downloadTextFile(serializeCsvTable(merged), 'csv-mesclado.csv', 'text/csv')}>
                Baixar CSV único
              </DownloadButton>
              <ActionButton variant="secondary" onClick={() => setFiles([])} icon={<Trash2 className="h-4 w-4" />}>
                Limpar
              </ActionButton>
            </div>
          </div>
          <DataTable headers={merged.headers} rows={merged.rows} maxRows={150} />
        </Panel>
      )}

      {mode === 'split' && single && (
        <Panel title={`Dividir ${files[0].name} (${single.rows.length} linhas)`}>
          <div className="space-y-4">
            <ChipGroup
              value={splitBy}
              onChange={setSplitBy}
              options={[
                { id: 'rows', label: 'Por quantidade de linhas' },
                { id: 'column', label: 'Agrupar por coluna (1 arquivo por valor)' },
              ]}
            />

            {splitBy === 'rows' ? (
              <div className="w-56">
                <NumberField label="Linhas por arquivo" value={chunkSize} min={1} max={100000} step={50} onChange={(v) => setChunkSize(Math.max(1, v))} />
              </div>
            ) : (
              <div className="w-64">
                <SelectField label="Separar pela coluna" value={activeCol} onChange={setSplitCol} options={single.headers.map((h) => ({ id: h, label: h }))} />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <DownloadButton onClick={downloadZip} disabled={splitParts.length === 0}>
                Baixar {splitParts.length} arquivo(s) (.zip)
              </DownloadButton>
              <ActionButton variant="secondary" onClick={() => setFiles([])} icon={<Trash2 className="h-4 w-4" />}>
                Limpar
              </ActionButton>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
