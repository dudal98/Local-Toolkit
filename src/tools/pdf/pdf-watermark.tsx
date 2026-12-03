import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, PdfPagePreview, usePdfFile } from '../../components/pdf-shared';
import { CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField, TextField, ActionButton } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { formatPdfError, parsePageRanges, pdfBytesToBlob } from '../../utils/pdf';
import { addTextWatermark, type WatermarkLayout, type WatermarkOptions } from '../../utils/pdf-edit';

const LAYOUTS: ReadonlyArray<{ id: WatermarkLayout; label: string }> = [
  { id: 'diagonal', label: 'Diagonal' },
  { id: 'center', label: 'Centro' },
  { id: 'tile', label: 'Repetida' },
  { id: 'footer', label: 'Rodapé' },
];

export default function PdfWatermark() {
  const { pdf, error, setError, load } = usePdfFile();
  const [o, setO] = useState<Omit<WatermarkOptions, 'pageIndices'>>({
    text: 'CONFIDENCIAL',
    fontSize: 64,
    opacity: 0.25,
    color: '#dc2626',
    layout: 'diagonal',
    bold: true,
  });
  const [pages, setPages] = useState('');
  const [preview, setPreview] = useState<Uint8Array | null>(null);
  const [result, setResult] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof o>(k: K, v: (typeof o)[K]) => {
    setO((p) => ({ ...p, [k]: v }));
    setResult(null);
  };

  const apply = async () => {
    if (!pdf) return;
    setBusy(true);
    setError(null);
    try {
      let pageIndices: number[] | undefined;
      if (pages.trim()) {
        const parsed = parsePageRanges(pages, pdf.pageCount);
        if (!parsed.valid) throw new Error(parsed.error ?? 'Intervalo de páginas inválido.');
        pageIndices = parsed.indices;
      }
      const out = await addTextWatermark(pdf.bytes, { ...o, pageIndices });
      setResult(out);
      setPreview(out);
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao aplicar a marca d\'água.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para adicionar marca d'água" onFiles={(f) => { setResult(null); setPreview(null); void load(f); }} />
      <ErrorNote message={error} />
      {pdf && <PdfFileInfo pdf={pdf} />}

      <Panel title="Marca d'água">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <TextField label="Texto" value={o.text} onChange={(v) => set('text', v)} />
            <ChipGroup value={o.layout} onChange={(v) => set('layout', v)} options={LAYOUTS} />
            <ColorField label="Cor" value={o.color} onChange={(v) => set('color', v)} />
            <CheckboxField label="Negrito" checked={o.bold} onChange={(v) => set('bold', v)} />
          </div>
          <div className="space-y-3">
            <RangeField label="Tamanho" value={o.fontSize} onChange={(v) => set('fontSize', v)} min={8} max={160} unit="pt" />
            <RangeField label="Opacidade" value={Math.round(o.opacity * 100)} onChange={(v) => set('opacity', v / 100)} min={5} max={100} unit="%" />
            <TextField label="Páginas (vazio = todas; ex.: 1-3, 5)" value={pages} onChange={(v) => { setPages(v); setResult(null); }} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <ActionButton onClick={apply} disabled={!pdf || busy || pdf.encrypted}>
            {busy ? 'Aplicando…' : 'Aplicar e pré-visualizar'}
          </ActionButton>
          {result && pdf && (
            <DownloadButton onClick={() => downloadBlob(pdfBytesToBlob(result), `${stripExtension(pdf.file.name)}-marca-dagua.pdf`)}>Baixar PDF</DownloadButton>
          )}
        </div>
        {pdf?.encrypted && <p className="mt-2 text-xs text-amber-700">PDF protegido: remova a senha antes com a ferramenta "Proteger / Desbloquear PDF".</p>}
      </Panel>

      {(preview ?? pdf?.bytes) && (
        <Panel title={result ? 'Pré-visualização (página 1)' : 'Original (página 1)'}>
          <PdfPagePreview bytes={preview ?? pdf!.bytes} />
        </Panel>
      )}
    </div>
  );
}
