import { useMemo, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { ActionButton, CheckboxField, CodeBlock, DownloadButton, ErrorNote, Panel, SelectField, TextFileButton, downloadTextFile } from '../../components/ui';
import { detectCsvDelimiter, parseCsv } from '../../utils/data';
import { serializeCsv } from '../../utils/data-studio';
import { pick } from '../../i18n';

type Delim = ',' | ';' | '\t' | '|';
type InDelim = 'auto' | Delim;

const OPTIONS: ReadonlyArray<{ id: Delim; label: string }> = [
  { id: ',', label: 'CSV (vírgula)' },
  { id: ';', label: 'CSV (ponto e vírgula, Excel BR)' },
  { id: '\t', label: 'TSV (tabulação)' },
  { id: '|', label: 'Barra vertical (|)' },
];

const SAMPLE = 'nome\tidade\tcidade\n"Silva, Ana"\t28\tSP\nBruno\t35\tPR';

const SAMPLE_EN = 'name\tage\tstate\n"Silva, Ana"\t28\tNY\nBruno\t35\tCA';

export default function TsvCsvConverter() {
  const [input, setInput] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [from, setFrom] = useState<InDelim>('auto');
  const [to, setTo] = useState<Delim>(',');
  const [crlf, setCrlf] = useState(false);
  const [bom, setBom] = useState(false);

  const result = useMemo(() => {
    if (!input.trim()) return { output: '', error: null, detected: ',' as string, rows: 0 };
    try {
      const d = from === 'auto' ? detectCsvDelimiter(input) : from;
      const rows = parseCsv(input, { delimiter: d });
      return { output: serializeCsv(rows, to, crlf ? '\r\n' : '\n'), error: null, detected: d, rows: rows.length };
    } catch (e) {
      return { output: '', error: e instanceof Error ? e.message : 'Entrada inválida.', detected: ',', rows: 0 };
    }
  }, [input, from, to, crlf]);

  const ext = to === '\t' ? 'tsv' : 'csv';
  const detectedLabel = OPTIONS.find((o) => o.id === result.detected)?.label ?? result.detected;

  return (
    <div className="space-y-4">
      <Panel title="Entrada">
        <div className="mb-2 flex items-center gap-2">
          <TextFileButton accept=".csv,.tsv,.txt,.psv" onText={(t) => setInput(t)} />
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {result.rows} linha(s){from === 'auto' && input.trim() ? ` · detectado: ${detectedLabel}` : ''}
          </span>
        </div>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={8}
          spellCheck={false}
          aria-label="Dados de entrada"
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Dica: cole células copiadas do Excel ou Google Planilhas (elas vêm separadas por tabulação).</p>
      </Panel>

      <Panel title="Conversão">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
          <SelectField label="De" value={from} onChange={setFrom} options={[{ id: 'auto', label: 'Detectar automaticamente' }, ...OPTIONS]} />
          <ActionButton
            variant="secondary"
            icon={<ArrowLeftRight className="h-4 w-4" />}
            onClick={() => {
              if (result.output) setInput(result.output);
              setTo(from === 'auto' ? (result.detected as Delim) : from);
              setFrom(to);
            }}
          >
            Inverter
          </ActionButton>
          <SelectField label="Para" value={to} onChange={setTo} options={OPTIONS} />
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <CheckboxField label="Quebra de linha Windows (CRLF)" checked={crlf} onChange={setCrlf} />
          <CheckboxField label="Incluir BOM UTF-8 (acentos no Excel)" checked={bom} onChange={setBom} />
        </div>
      </Panel>

      <ErrorNote message={result.error} />
      {result.output && (
        <>
          <CodeBlock code={result.output} label={ext.toUpperCase()} />
          <DownloadButton onClick={() => downloadTextFile((bom ? '\uFEFF' : '') + result.output, `convertido.${ext}`, ext === 'tsv' ? 'text/tab-separated-values' : 'text/csv')}>
            Baixar .{ext}
          </DownloadButton>
        </>
      )}
    </div>
  );
}
