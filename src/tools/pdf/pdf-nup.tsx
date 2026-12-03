import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, PdfPagePreview, usePdfFile } from '../../components/pdf-shared';
import { ActionButton, CheckboxField, ChipGroup, DownloadButton, ErrorNote, Panel, RangeField, SelectField } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { formatPdfError, pdfBytesToBlob } from '../../utils/pdf';
import { PAGE_SIZES, bookletOrder, bookletPdf, nUpPdf, type NUpOptions } from '../../utils/pdf-tools';

type Mode = 'nup' | 'booklet';
const PER_SHEET = ['2', '4', '6', '8', '9', '16'] as const;
const SHEETS = PAGE_SIZES.filter((s) => ['a3', 'a4', 'a5', 'letter', 'legal', 'tabloid'].includes(s.id)).map((s) => ({ id: s.id, label: s.label }));

export default function PdfNup() {
  const { pdf, error, setError, load } = usePdfFile();
  const [mode, setMode] = useState<Mode>('nup');
  const [perSheet, setPerSheet] = useState<(typeof PER_SHEET)[number]>('2');
  const [sheet, setSheet] = useState('a4');
  const [order, setOrder] = useState<NUpOptions['order']>('horizontal');
  const [marginMm, setMarginMm] = useState(5);
  const [gapMm, setGapMm] = useState(4);
  const [borders, setBorders] = useState(false);
  const [result, setResult] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = () => setResult(null);

  const run = async () => {
    if (!pdf) return;
    setBusy(true);
    setError(null);
    try {
      const out =
        mode === 'nup'
          ? await nUpPdf(pdf.bytes, { perSheet: Number(perSheet) as NUpOptions['perSheet'], sheet, order, marginMm, gapMm, borders })
          : await bookletPdf(pdf.bytes, { sheet, marginMm, gutterMm: gapMm });
      setResult(out);
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao montar as folhas.'));
    } finally {
      setBusy(false);
    }
  };

  const sheets = pdf ? (mode === 'nup' ? Math.ceil(pdf.pageCount / Number(perSheet)) : bookletOrder(pdf.pageCount).length) : 0;

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para imprimir várias páginas por folha" onFiles={(f) => { dirty(); void load(f); }} />
      <ErrorNote message={error} />
      {pdf && <PdfFileInfo pdf={pdf} />}
      <Panel title="Imposição">
        <ChipGroup value={mode} onChange={(v) => { setMode(v); dirty(); }} options={[{ id: 'nup', label: 'Várias páginas por folha' }, { id: 'booklet', label: 'Livreto (dobrar ao meio)' }]} />
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {mode === 'nup' && <SelectField label="Páginas por folha" value={perSheet} onChange={(v) => { setPerSheet(v); dirty(); }} options={PER_SHEET.map((n) => ({ id: n, label: `${n} por folha` }))} />}
          <SelectField label="Folha de saída" value={sheet} onChange={(v) => { setSheet(v); dirty(); }} options={SHEETS} />
          {mode === 'nup' && <SelectField label="Ordem" value={order} onChange={(v) => { setOrder(v); dirty(); }} options={[{ id: 'horizontal', label: 'Por linhas (Z)' }, { id: 'vertical', label: 'Por colunas (N)' }]} />}
          <RangeField label="Margem da folha" value={marginMm} min={0} max={25} unit="mm" onChange={(v) => { setMarginMm(v); dirty(); }} />
          <RangeField label={mode === 'nup' ? 'Espaço entre páginas' : 'Medianiz (dobra)'} value={gapMm} min={0} max={25} unit="mm" onChange={(v) => { setGapMm(v); dirty(); }} />
          {mode === 'nup' && (
            <div className="flex items-end pb-1">
              <CheckboxField label="Moldura em cada página" checked={borders} onChange={(v) => { setBorders(v); dirty(); }} />
            </div>
          )}
        </div>
        {mode === 'booklet' && <p className="mt-2 text-xs text-slate-500">Imprima frente e verso virando pela borda curta, dobre a pilha ao meio e grampeie. Páginas em branco completam múltiplos de 4.</p>}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <ActionButton onClick={run} disabled={!pdf || busy || pdf.encrypted}>
            {busy ? 'Montando…' : 'Gerar PDF'}
          </ActionButton>
          {result && pdf && <DownloadButton onClick={() => downloadBlob(pdfBytesToBlob(result), `${stripExtension(pdf.file.name)}-${mode === 'nup' ? `${perSheet}-por-folha` : 'livreto'}.pdf`)}>Baixar PDF</DownloadButton>}
          {pdf && pdf.pageCount > 0 && <span className="text-sm text-slate-500">{pdf.pageCount} páginas → {sheets} {mode === 'nup' ? 'folha(s)' : 'face(s) de folha'}</span>}
        </div>
      </Panel>
      {result && (
        <Panel title="Pré-visualização (folha 1)">
          <PdfPagePreview bytes={result} />
        </Panel>
      )}
    </div>
  );
}
