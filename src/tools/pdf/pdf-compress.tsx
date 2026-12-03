import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, usePdfFile } from '../../components/pdf-shared';
import { ActionButton, ChipGroup, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { canvasToBlob } from '../../utils/canvas';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import { calculateSavingsPercent } from '../../utils/image';
import { formatPdfError, pdfBytesToBlob } from '../../utils/pdf';
import { replacePagesWithImages, type RasterPage } from '../../utils/pdf-edit';
import { openPdf, renderPdfPage } from '../../utils/pdf-render';
import { buildQpdfCompressArgs, runQpdfCommand } from '../../utils/pdf-wasm';

type Mode = 'lossless' | 'strong';

export default function PdfCompress() {
  const { pdf, error, setError, load } = usePdfFile();
  const [mode, setMode] = useState<Mode>('lossless');
  const [dpi, setDpi] = useState(120);
  const [quality, setQuality] = useState(65);
  const [result, setResult] = useState<Uint8Array | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const compress = async () => {
    if (!pdf) return;
    setError(null);
    setResult(null);
    try {
      let bytes = pdf.bytes;
      if (mode === 'strong') {
        const doc = await openPdf(bytes);
        const rasters: RasterPage[] = [];
        try {
          for (let i = 1; i <= doc.numPages; i++) {
            setStatus(`Rasterizando página ${i}/${doc.numPages}…`);
            const canvas = await renderPdfPage(doc, i, dpi / 72, { maxSide: 4000 });
            const blob = await canvasToBlob(canvas, 'image/jpeg', quality / 100);
            rasters.push({ index: i - 1, bytes: new Uint8Array(await blob.arrayBuffer()), format: 'jpeg' });
            canvas.width = 0;
            canvas.height = 0;
          }
        } finally {
          await doc.destroy();
        }
        setStatus('Montando PDF…');
        bytes = await replacePagesWithImages(bytes, rasters);
      }
      setStatus('Otimizando estrutura com QPDF (WebAssembly)…');
      const optimized = await runQpdfCommand(bytes, (inPath, outPath) =>
        buildQpdfCompressArgs(inPath, outPath, { objectStreams: 'generate', recompressFlate: true, compressionLevel: 9 }),
      );
      // Nunca entregue um arquivo maior que o original.
      setResult(optimized.length < pdf.bytes.length ? optimized : pdf.bytes);
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao comprimir o PDF.'));
    } finally {
      setStatus(null);
    }
  };

  const saved = result && pdf ? calculateSavingsPercent(pdf.bytes.length, result.length) : 0;

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para comprimir" onFiles={(f) => { setResult(null); void load(f); }} />
      <ErrorNote message={error} />
      {pdf && <PdfFileInfo pdf={pdf} />}

      <Panel title="Nível de compressão">
        <ChipGroup
          value={mode}
          onChange={(v) => { setMode(v); setResult(null); }}
          options={[
            { id: 'lossless', label: 'Sem perdas (recomendado)' },
            { id: 'strong', label: 'Forte (converte páginas em imagem)' },
          ]}
        />
        {mode === 'strong' && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <RangeField label="Resolução" value={dpi} onChange={setDpi} min={72} max={200} unit=" dpi" />
            <RangeField label="Qualidade JPEG" value={quality} onChange={setQuality} min={30} max={90} unit="%" />
            <p className="text-xs text-amber-700 sm:col-span-2 dark:text-amber-400">
              No modo forte o texto deixa de ser selecionável/pesquisável. Ideal para PDFs digitalizados ou cheios de fotos.
            </p>
          </div>
        )}
        <div className="mt-4">
          <ActionButton onClick={compress} disabled={!pdf || !!status || pdf.encrypted}>
            {status ?? 'Comprimir'}
          </ActionButton>
        </div>
        {pdf?.encrypted && <p className="mt-2 text-xs text-amber-700">PDF protegido: remova a senha antes com "Proteger / Desbloquear PDF".</p>}
      </Panel>

      {result && pdf && (
        <Panel title="Resultado">
          <p className="text-sm text-slate-700 dark:text-slate-200">
            {formatBytes(pdf.bytes.length)} → <strong>{formatBytes(result.length)}</strong>{' '}
            {saved > 0 ? <span className="text-emerald-600">(−{saved}%)</span> : <span className="text-slate-500">(o arquivo já estava otimizado)</span>}
          </p>
          <div className="mt-3">
            <DownloadButton onClick={() => downloadBlob(pdfBytesToBlob(result), `${stripExtension(pdf.file.name)}-comprimido.pdf`)}>Baixar PDF</DownloadButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
