import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ChipGroup, CodeBlock, DataTable, DownloadButton, ErrorNote, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { buildXlsxBytes, readXlsxBytes, sheetToCsv, sheetToJson, type XlsxSheet } from '../../utils/xlsx-reader';

type Direction = 'read' | 'create';

function parseSimpleCsv(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length === 0) return [];
  const sep = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  return lines.map((line) => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else cur += ch;
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === sep) {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  });
}

export default function XlsxConverter() {
  const [dir, setDir] = useState<Direction>('read');
  const [sheets, setSheets] = useState<XlsxSheet[]>([]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [filename, setFilename] = useState('planilha');
  const [outFmt, setOutFmt] = useState<'csv' | 'csv_br' | 'json'>('json');
  const [csvInput, setCsvInput] = useState('nome,cargo,salario\nAna,Engenheira,8500\nBruno,Designer,6200');
  const [error, setError] = useState<string | null>(null);

  const handleXlsx = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    try {
      const loaded = await readXlsxBytes(new Uint8Array(await f.arrayBuffer()));
      setSheets(loaded);
      setSheetIdx(0);
      setFilename(stripExtension(f.name));
    } catch (e) {
      setSheets([]);
      setError(e instanceof Error ? e.message : 'Não foi possível ler o arquivo .xlsx.');
    }
  };

  const active = sheets[sheetIdx] ?? sheets[0];
  const outputText = useMemo(() => {
    if (!active) return '';
    if (outFmt === 'csv') return sheetToCsv(active.rows, ',');
    if (outFmt === 'csv_br') return '\ufeff' + sheetToCsv(active.rows, ';');
    return sheetToJson(active.rows);
  }, [active, outFmt]);

  const exportXlsx = async () => {
    setError(null);
    try {
      const rows = parseSimpleCsv(csvInput);
      if (rows.length === 0) {
        setError('Informe dados CSV ou JSON para gerar a planilha.');
        return;
      }
      const bytes = await buildXlsxBytes(rows, 'Dados');
      downloadBlob(
        new Blob([bytes.slice()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        'planilha.xlsx',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar o arquivo .xlsx.');
    }
  };

  return (
    <div className="space-y-4">
      <ChipGroup
        value={dir}
        onChange={setDir}
        options={[
          { id: 'read', label: 'Excel (.xlsx) → CSV / JSON' },
          { id: 'create', label: 'CSV → Excel (.xlsx)' },
        ]}
      />
      <ErrorNote message={error} />

      {dir === 'read' ? (
        <>
          <DropZone accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple={false} label="Arraste uma planilha Excel (.xlsx)" onFiles={handleXlsx} />
          {active && (
            <>
              <Panel title={`Prévia (${active.name} · ${active.rows.length} linhas)`}>
                <div className="mb-3 flex flex-wrap items-end gap-3">
                  {sheets.length > 1 && (
                    <div className="w-56">
                      <SelectField label="Aba" value={String(sheetIdx)} onChange={(v) => setSheetIdx(Number(v))} options={sheets.map((s, i) => ({ id: String(i), label: s.name }))} />
                    </div>
                  )}
                  <div className="w-56">
                    <SelectField
                      label="Formato de saída"
                      value={outFmt}
                      onChange={setOutFmt}
                      options={[
                        { id: 'json', label: 'JSON' },
                        { id: 'csv', label: 'CSV (vírgula)' },
                        { id: 'csv_br', label: 'CSV (ponto e vírgula / Excel BR)' },
                      ]}
                    />
                  </div>
                  <DownloadButton onClick={() => downloadTextFile(outputText, `${filename}.${outFmt === 'json' ? 'json' : 'csv'}`, outFmt === 'json' ? 'application/json' : 'text/csv')}>
                    Baixar .{outFmt === 'json' ? 'json' : 'csv'}
                  </DownloadButton>
                </div>

                {active.rows.length > 0 && <DataTable headers={active.rows[0]} rows={active.rows.slice(1)} maxRows={200} />}
              </Panel>
              <Panel title="Saída">
                <CodeBlock code={outputText} label={outFmt === 'json' ? 'JSON' : 'CSV'} />
              </Panel>
            </>
          )}
        </>
      ) : (
        <Panel title="Gerar arquivo .xlsx a partir de CSV">
          <div className="space-y-3">
            <TextField label="Cole o conteúdo CSV (vírgula ou ponto e vírgula)" value={csvInput} onChange={setCsvInput} multiline rows={8} />
            <DownloadButton onClick={exportXlsx}>Baixar planilha (.xlsx)</DownloadButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
