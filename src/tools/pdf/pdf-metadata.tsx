import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, usePdfFile } from '../../components/pdf-shared';
import { ActionButton, CheckboxField, DownloadButton, ErrorNote, Panel, TextField } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { formatPdfError, pdfBytesToBlob } from '../../utils/pdf';
import { readPdfMetadata, writePdfMetadata, type PdfMetadata } from '../../utils/pdf-tools';
import { locale } from '../../i18n';

const EMPTY: PdfMetadata = { title: '', author: '', subject: '', keywords: '', creator: '', producer: '' };
const FIELDS: ReadonlyArray<[keyof PdfMetadata, string]> = [
  ['title', 'Título'],
  ['author', 'Autor'],
  ['subject', 'Assunto'],
  ['keywords', 'Palavras-chave'],
  ['creator', 'Aplicativo de criação'],
  ['producer', 'Produtor do PDF'],
];

const fmt = (d: Date | null) => (d ? d.toLocaleString(locale()) : '—');

export default function PdfMetadataTool() {
  const { pdf, error, setError, load } = usePdfFile();
  const [meta, setMeta] = useState<PdfMetadata>(EMPTY);
  const [dates, setDates] = useState<{ created: Date | null; modified: Date | null; hasXmp: boolean } | null>(null);
  const [removeXmp, setRemoveXmp] = useState(true);
  const [result, setResult] = useState<{ bytes: Uint8Array; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const open = async (files: File[]) => {
    setResult(null);
    setDates(null);
    await load(files);
  };

  // Lê os metadados assim que o arquivo carrega.
  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    readPdfMetadata(pdf.bytes)
      .then((m) => {
        if (cancelled) return;
        setMeta({ title: m.title, author: m.author, subject: m.subject, keywords: m.keywords, creator: m.creator, producer: m.producer });
        setDates({ created: m.created, modified: m.modified, hasXmp: m.hasXmp });
      })
      .catch((e) => !cancelled && setError(formatPdfError(e, 'Não foi possível ler os metadados.')));
    return () => {
      cancelled = true;
    };
  }, [pdf, setError]);

  const run = async (strip: boolean) => {
    if (!pdf) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await writePdfMetadata(pdf.bytes, strip ? null : meta, { strip, removeXmp: strip || removeXmp });
      setResult({ bytes, label: strip ? 'sem-metadados' : 'metadados' });
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao gravar os metadados.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para ver e editar os metadados" onFiles={open} />
      <ErrorNote message={error} />
      {pdf && (
        <>
          <PdfFileInfo pdf={pdf} />
          <Panel title="Propriedades do documento">
            <div className="grid gap-3 sm:grid-cols-2">
              {FIELDS.map(([k, label]) => (
                <TextField
                  key={k}
                  label={label}
                  value={meta[k]}
                  onChange={(v) => {
                    setMeta((p) => ({ ...p, [k]: v }));
                    setResult(null);
                  }}
                />
              ))}
            </div>
            {dates && (
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                Criado em {fmt(dates.created)} · Modificado em {fmt(dates.modified)} · XMP: {dates.hasXmp ? 'presente' : 'ausente'}
              </p>
            )}
            <div className="mt-3">
              <CheckboxField label="Remover também o bloco XMP (evita que leitores mostrem os dados antigos)" checked={removeXmp} onChange={setRemoveXmp} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <ActionButton onClick={() => run(false)} disabled={busy || pdf.encrypted}>
                Salvar alterações
              </ActionButton>
              <ActionButton variant="secondary" onClick={() => run(true)} disabled={busy || pdf.encrypted}>
                Remover todos os metadados
              </ActionButton>
              {result && <DownloadButton onClick={() => downloadBlob(pdfBytesToBlob(result.bytes), `${stripExtension(pdf.file.name)}-${result.label}.pdf`)}>Baixar PDF</DownloadButton>}
            </div>
            {result && <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">{result.label === 'sem-metadados' ? 'Autor, datas, aplicativo e XMP removidos.' : 'Metadados atualizados.'}</p>}
            {pdf.encrypted && <p className="mt-2 text-xs text-amber-700">PDF protegido: remova a senha antes.</p>}
          </Panel>
        </>
      )}
    </div>
  );
}
