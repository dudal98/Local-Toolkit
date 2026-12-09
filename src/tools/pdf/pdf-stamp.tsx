import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, PdfPagePreview, usePdfFile } from '../../components/pdf-shared';
import { ActionButton, CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, NumberField, Panel, RangeField, TextField } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { formatPdfError, parsePageRanges, pdfBytesToBlob } from '../../utils/pdf';
import { fillStampTemplate, formatBates, stampPdf, type StampSlot } from '../../utils/pdf-tools';
import { pick } from '../../i18n';

type Preset = 'numbers' | 'numbers-of' | 'header-footer' | 'bates' | 'custom';

const PRESETS: ReadonlyArray<{ id: Preset; label: string; slots: Partial<Record<StampSlot, string>> }> = [
  { id: 'numbers', label: 'Só o número', slots: { bc: '{n}' } },
  { id: 'numbers-of', label: 'Página X de Y', slots: { bc: 'Página {n} de {total}' } },
  { id: 'header-footer', label: 'Cabeçalho e rodapé', slots: { tl: '{arquivo}', tr: '{data}', bc: 'Página {n} de {total}' } },
  { id: 'bates', label: 'Bates (jurídico)', slots: { br: '{bates}' } },
  { id: 'custom', label: 'Personalizado', slots: {} },
];

/** Modelos com as variáveis no idioma escolhido ({file}/{date} em inglês). */
const localSlots = (s: Partial<Record<StampSlot, string>>): Partial<Record<StampSlot, string>> =>
  pick(
    s,
    Object.fromEntries(
      Object.entries(s).map(([k, v]) => [k, v?.replace('Página {n} de {total}', 'Page {n} of {total}').replace('{arquivo}', '{file}').replace('{data}', '{date}')]),
    ) as Partial<Record<StampSlot, string>>,
  );

const SLOTS: ReadonlyArray<[StampSlot, string]> = [
  ['tl', 'Topo à esquerda'],
  ['tc', 'Topo ao centro'],
  ['tr', 'Topo à direita'],
  ['bl', 'Rodapé à esquerda'],
  ['bc', 'Rodapé ao centro'],
  ['br', 'Rodapé à direita'],
];

export default function PdfStamp() {
  const { pdf, error, setError, load } = usePdfFile();
  const [preset, setPreset] = useState<Preset>('numbers-of');
  const [slots, setSlots] = useState<Partial<Record<StampSlot, string>>>(() => localSlots(PRESETS[1].slots));
  const [fontSize, setFontSize] = useState(10);
  const [color, setColor] = useState('#333333');
  const [marginMm, setMarginMm] = useState(10);
  const [bold, setBold] = useState(false);
  const [background, setBackground] = useState(false);
  const [startNumber, setStartNumber] = useState(1);
  const [pages, setPages] = useState('');
  const [bates, setBates] = useState({ prefix: 'DOC', start: 1, digits: 6, suffix: '' });
  const [result, setResult] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = () => setResult(null);

  const pickPreset = (p: Preset) => {
    setPreset(p);
    const found = PRESETS.find((x) => x.id === p);
    if (found && p !== 'custom') setSlots(localSlots(found.slots));
    dirty();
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
      const out = await stampPdf(pdf.bytes, {
        slots,
        fontSize,
        color,
        marginMm,
        bold,
        background,
        startNumber,
        pageIndices,
        batesPrefix: bates.prefix,
        batesStart: bates.start,
        batesDigits: bates.digits,
        batesSuffix: bates.suffix,
        fileName: pdf.file.name,
        date: new Date(),
      });
      setResult(out);
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao carimbar o PDF.'));
    } finally {
      setBusy(false);
    }
  };

  const usesBates = Object.values(slots).some((t) => t?.includes('{bates}'));
  const sample = fillStampTemplate(Object.values(slots).find(Boolean) ?? '', {
    n: startNumber,
    total: (pdf?.pageCount ?? 1) + startNumber - 1,
    date: new Date(),
    fileName: pdf?.file.name ?? 'arquivo.pdf',
    bates: formatBates(bates.prefix, bates.start, bates.digits, bates.suffix),
  });

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para numerar ou carimbar" onFiles={(f) => { dirty(); void load(f); }} />
      <ErrorNote message={error} />
      {pdf && <PdfFileInfo pdf={pdf} />}
      <Panel title="O que escrever">
        <ChipGroup value={preset} onChange={pickPreset} options={PRESETS} />
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {SLOTS.map(([id, label]) => (
            <TextField
              key={id}
              label={label}
              value={slots[id] ?? ''}
              onChange={(v) => {
                setSlots((p) => ({ ...p, [id]: v }));
                setPreset('custom');
                dirty();
              }}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {pick(
            'Variáveis: {n} página, {total} total, {data} data de hoje, {arquivo} nome do arquivo, {bates} número Bates. Exemplo: ',
            'Variables: {n} page, {total} total, {date} today\'s date, {file} file name, {bates} Bates number. Example: ',
          )}
          <strong>{sample || '—'}</strong>
        </p>
        {usesBates && (
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <TextField label="Prefixo Bates" value={bates.prefix} onChange={(v) => { setBates((b) => ({ ...b, prefix: v })); dirty(); }} />
            <NumberField label="Número inicial" value={bates.start} min={0} onChange={(v) => { setBates((b) => ({ ...b, start: v })); dirty(); }} />
            <NumberField label="Dígitos" value={bates.digits} min={1} max={12} onChange={(v) => { setBates((b) => ({ ...b, digits: v })); dirty(); }} />
            <TextField label="Sufixo" value={bates.suffix} onChange={(v) => { setBates((b) => ({ ...b, suffix: v })); dirty(); }} />
          </div>
        )}
      </Panel>
      <Panel title="Aparência e páginas">
        <div className="grid gap-3 sm:grid-cols-3">
          <RangeField label="Tamanho da fonte" value={fontSize} min={6} max={36} unit="pt" onChange={(v) => { setFontSize(v); dirty(); }} />
          <RangeField label="Distância da borda" value={marginMm} min={3} max={40} unit="mm" onChange={(v) => { setMarginMm(v); dirty(); }} />
          <ColorField label="Cor" value={color} onChange={(v) => { setColor(v); dirty(); }} />
          <NumberField label="Começar a contar em" value={startNumber} min={0} onChange={(v) => { setStartNumber(v); dirty(); }} />
          <TextField label="Páginas (vazio = todas; ex.: 2-10)" value={pages} onChange={(v) => { setPages(v); dirty(); }} />
          <div className="flex flex-col justify-end gap-2 pb-1">
            <CheckboxField label="Negrito" checked={bold} onChange={(v) => { setBold(v); dirty(); }} />
            <CheckboxField label="Fundo branco atrás do texto" checked={background} onChange={(v) => { setBackground(v); dirty(); }} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <ActionButton onClick={apply} disabled={!pdf || busy || pdf.encrypted}>
            {busy ? 'Aplicando…' : 'Aplicar e pré-visualizar'}
          </ActionButton>
          {result && pdf && <DownloadButton onClick={() => downloadBlob(pdfBytesToBlob(result), `${stripExtension(pdf.file.name)}-numerado.pdf`)}>Baixar PDF</DownloadButton>}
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
