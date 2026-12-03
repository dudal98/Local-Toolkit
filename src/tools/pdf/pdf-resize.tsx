import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, PdfPagePreview, usePdfFile } from '../../components/pdf-shared';
import { ActionButton, CheckboxField, ChipGroup, DownloadButton, ErrorNote, NumberField, Panel, SelectField } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { formatPdfError, pdfBytesToBlob } from '../../utils/pdf';
import { PAGE_SIZES, resizePdf, type ResizeOptions } from '../../utils/pdf-tools';

const SIZES = [...PAGE_SIZES.map((s) => ({ id: s.id, label: s.label })), { id: 'custom', label: 'Personalizado (mm)' }];

export default function PdfResize() {
  const { pdf, error, setError, load } = usePdfFile();
  const [o, setO] = useState<ResizeOptions>({ mode: 'size', size: 'a4', customWmm: 210, customHmm: 297, matchOrientation: true, top: 0, right: 0, bottom: 0, left: 0, scaleContent: true });
  const [result, setResult] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ResizeOptions>(k: K, v: ResizeOptions[K]) => {
    setO((p) => ({ ...p, [k]: v }));
    setResult(null);
  };
  const setAll = (v: number) => {
    setO((p) => ({ ...p, top: v, right: v, bottom: v, left: v }));
    setResult(null);
  };

  const run = async () => {
    if (!pdf) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await resizePdf(pdf.bytes, o));
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao redimensionar.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para mudar o tamanho das páginas" onFiles={(f) => { setResult(null); void load(f); }} />
      <ErrorNote message={error} />
      {pdf && <PdfFileInfo pdf={pdf} />}
      <Panel title="Tamanho e margens">
        <ChipGroup value={o.mode} onChange={(v) => set('mode', v)} options={[{ id: 'size', label: 'Mudar para outro formato' }, { id: 'margins', label: 'Acrescentar margens' }]} />
        {o.mode === 'size' ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <SelectField label="Novo formato" value={o.size} onChange={(v) => set('size', v)} options={SIZES} />
            {o.size === 'custom' && (
              <>
                <NumberField label="Largura (mm)" value={o.customWmm} min={20} max={2000} onChange={(v) => set('customWmm', v)} />
                <NumberField label="Altura (mm)" value={o.customHmm} min={20} max={2000} onChange={(v) => set('customHmm', v)} />
              </>
            )}
            <NumberField label="Margem interna (mm)" value={o.top} min={0} max={80} onChange={setAll} />
            <div className="flex flex-col justify-end gap-2 pb-1 sm:col-span-2">
              <CheckboxField label="Manter a orientação de cada página (paisagem continua paisagem)" checked={o.matchOrientation} onChange={(v) => set('matchOrientation', v)} />
              <CheckboxField label="Ajustar o conteúdo ao novo tamanho (senão, só centraliza)" checked={o.scaleContent} onChange={(v) => set('scaleContent', v)} />
            </div>
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <NumberField label="Topo (mm)" value={o.top} min={0} max={200} onChange={(v) => set('top', v)} />
            <NumberField label="Direita (mm)" value={o.right} min={0} max={200} onChange={(v) => set('right', v)} />
            <NumberField label="Base (mm)" value={o.bottom} min={0} max={200} onChange={(v) => set('bottom', v)} />
            <NumberField label="Esquerda (mm)" value={o.left} min={0} max={200} onChange={(v) => set('left', v)} />
            <p className="text-xs text-slate-500 sm:col-span-4">Aumenta a página sem mexer no conteúdo: útil para encadernar ou ganhar espaço para anotações.</p>
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <ActionButton onClick={run} disabled={!pdf || busy || pdf.encrypted}>
            {busy ? 'Processando…' : 'Aplicar e pré-visualizar'}
          </ActionButton>
          {result && pdf && <DownloadButton onClick={() => downloadBlob(pdfBytesToBlob(result), `${stripExtension(pdf.file.name)}-${o.mode === 'size' ? o.size : 'margens'}.pdf`)}>Baixar PDF</DownloadButton>}
        </div>
      </Panel>
      {(result ?? pdf?.bytes) && (
        <Panel title={result ? 'Pré-visualização (página 1)' : 'Original (página 1)'}>
          <PdfPagePreview bytes={result ?? pdf!.bytes} />
        </Panel>
      )}
    </div>
  );
}
