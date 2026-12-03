import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, PdfPagePreview, usePdfFile } from '../../components/pdf-shared';
import { ActionButton, DataTable, DownloadButton, ErrorNote, Panel } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { formatPdfError, pdfBytesToBlob } from '../../utils/pdf';
import { flattenPdfForm, listFormFields, type FormFieldInfo } from '../../utils/pdf-tools';

const TYPE_LABEL: Record<string, string> = {
  TextField: 'Texto',
  CheckBox: 'Caixa de seleção',
  RadioGroup: 'Opções',
  Dropdown: 'Lista',
  OptionList: 'Lista múltipla',
  Button: 'Botão',
  Signature: 'Assinatura',
};

export default function PdfFlatten() {
  const { pdf, error, setError, load } = usePdfFile();
  const [fields, setFields] = useState<FormFieldInfo[] | null>(null);
  const [result, setResult] = useState<{ bytes: Uint8Array; fields: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    setFields(null);
    listFormFields(pdf.bytes)
      .then((f) => !cancelled && setFields(f))
      .catch((e) => !cancelled && setError(formatPdfError(e, 'Não foi possível ler o formulário.')));
    return () => {
      cancelled = true;
    };
  }, [pdf, setError]);

  const run = async () => {
    if (!pdf) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await flattenPdfForm(pdf.bytes));
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao achatar o formulário.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF com formulário preenchido" hint="Os campos viram texto fixo: ninguém consegue mais editar as respostas" onFiles={(f) => { setResult(null); void load(f); }} />
      <ErrorNote message={error} />
      {pdf && (
        <>
          <PdfFileInfo pdf={pdf} />
          <Panel title={fields ? `Campos encontrados (${fields.length})` : 'Lendo campos…'}>
            {fields && fields.length === 0 && <p className="text-sm text-slate-500">Este PDF não tem campos de formulário: não há o que achatar.</p>}
            {fields && fields.length > 0 && <DataTable headers={['Campo', 'Tipo', 'Valor']} rows={fields.map((f) => [f.name, TYPE_LABEL[f.type] ?? f.type, f.value || '—'])} />}
            <div className="mt-4 flex flex-wrap gap-2">
              <ActionButton onClick={run} disabled={busy || !fields?.length || pdf.encrypted}>
                {busy ? 'Achatando…' : 'Achatar formulário'}
              </ActionButton>
              {result && <DownloadButton onClick={() => downloadBlob(pdfBytesToBlob(result.bytes), `${stripExtension(pdf.file.name)}-achatado.pdf`)}>Baixar PDF</DownloadButton>}
            </div>
            {result && <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">{result.fields} campo(s) convertidos em conteúdo fixo da página.</p>}
          </Panel>
          {result && (
            <Panel title="Resultado (página 1)">
              <PdfPagePreview bytes={result.bytes} />
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
