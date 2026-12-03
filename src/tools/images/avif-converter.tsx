import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, DownloadButton, ErrorNote, Panel, RangeField, SelectField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas } from '../../utils/canvas';
import { downloadAsZip, downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import { getTargetExtension, type ImageOutputMime } from '../../utils/image';

type Target = 'image/avif' | ImageOutputMime;

interface AvifItem {
  id: string;
  file: File;
  status: 'pending' | 'working' | 'done' | 'error';
  output?: Blob;
  outputName?: string;
  error?: string;
}

const TARGETS: ReadonlyArray<{ id: Target; label: string }> = [
  { id: 'image/avif', label: 'AVIF' },
  { id: 'image/png', label: 'PNG' },
  { id: 'image/jpeg', label: 'JPG' },
  { id: 'image/webp', label: 'WebP' },
];

/** AVIF = caixa ISO-BMFF com "ftyp" + marca avif/avis nos primeiros bytes. */
async function isAvifFile(file: File): Promise<boolean> {
  if (file.type === 'image/avif') return true;
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const text = String.fromCharCode(...head);
  return text.slice(4, 8) === 'ftyp' && /avi[fs]/.test(text.slice(8, 12));
}

async function decodeToCanvas(file: File): Promise<HTMLCanvasElement> {
  if (await isAvifFile(file)) {
    const { default: decode } = await import('@jsquash/avif/decode.js');
    const data = await decode(await file.arrayBuffer());
    if (!data) throw new Error('AVIF inválido ou corrompido.');
    const canvas = createCanvas(data.width, data.height);
    get2d(canvas).putImageData(data, 0, 0);
    return canvas;
  }
  return (await loadImageToCanvas(file)).canvas;
}

export default function AvifConverter() {
  const [items, setItems] = useState<AvifItem[]>([]);
  const [target, setTarget] = useState<Target>('image/avif');
  const [quality, setQuality] = useState(55);
  const [speed, setSpeed] = useState(6);
  const [lossless, setLossless] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addFiles = (files: File[]) => {
    setError(null);
    setItems((prev) => [
      ...prev,
      ...files.map((file) => ({ id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`, file, status: 'pending' as const })),
    ]);
  };

  const update = (id: string, patch: Partial<AvifItem>) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const convertAll = async () => {
    setRunning(true);
    setError(null);
    for (const item of items) {
      if (item.status === 'done') continue;
      update(item.id, { status: 'working', error: undefined });
      try {
        const canvas = await decodeToCanvas(item.file);
        let output: Blob;
        let ext: string;
        if (target === 'image/avif') {
          const { default: encode } = await import('@jsquash/avif/encode.js');
          const pixels = get2d(canvas).getImageData(0, 0, canvas.width, canvas.height);
          const buffer = await encode(pixels, { quality, speed, lossless });
          output = new Blob([buffer], { type: 'image/avif' });
          ext = 'avif';
        } else {
          if (target === 'image/jpeg') {
            const ctx = get2d(canvas);
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          output = await canvasToBlob(canvas, target, quality / 100);
          ext = getTargetExtension(target);
        }
        update(item.id, { status: 'done', output, outputName: `${stripExtension(item.file.name)}.${ext}` });
      } catch (e) {
        update(item.id, { status: 'error', error: e instanceof Error ? e.message : 'Falha na conversão.' });
      }
    }
    setRunning(false);
  };

  const done = items.filter((i) => i.status === 'done' && i.output);

  return (
    <div className="space-y-4">
      <DropZone accept="image/*,.avif" label="Arraste imagens (PNG, JPG, WebP → AVIF ou AVIF → PNG/JPG/WebP)" onFiles={addFiles} />
      <ErrorNote message={error} />

      <Panel title="Configuração">
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField label="Converter para" value={target} onChange={(v) => { setTarget(v); setItems((p) => p.map((i) => ({ ...i, status: 'pending', output: undefined }))); }} options={TARGETS} />
          {!(target === 'image/avif' && lossless) && target !== 'image/png' && (
            <RangeField label="Qualidade" value={quality} onChange={setQuality} min={1} max={100} />
          )}
          {target === 'image/avif' && (
            <div className="space-y-2">
              <RangeField label="Velocidade (0 = menor arquivo)" value={speed} onChange={setSpeed} min={0} max={10} />
              <CheckboxField label="Sem perdas (lossless)" checked={lossless} onChange={setLossless} />
            </div>
          )}
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          O codificador AVIF (WebAssembly) é carregado localmente só quando necessário. Imagens grandes podem levar alguns segundos.
        </p>
      </Panel>

      {items.length > 0 && (
        <Panel title={`${items.length} arquivo(s)`}>
          <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
            {items.map((it) => (
              <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-200">{it.file.name}</span>
                <span className="tabular-nums text-xs text-slate-500">
                  {formatBytes(it.file.size)}
                  {it.output && ` → ${formatBytes(it.output.size)}`}
                </span>
                {it.status === 'working' && <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />}
                {it.status === 'error' && <span className="text-xs text-red-600">{it.error}</span>}
                {it.status === 'done' && it.output && (
                  <button type="button" onClick={() => downloadBlob(it.output!, it.outputName!)} className="text-xs font-medium text-indigo-600 hover:underline">
                    Baixar
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <ActionButton onClick={convertAll} disabled={running}>
              {running ? 'Convertendo…' : 'Converter'}
            </ActionButton>
            {done.length > 1 && (
              <DownloadButton onClick={() => downloadAsZip(done.map((d) => ({ name: d.outputName!, data: d.output! })), 'convertidas.zip')}>
                Baixar todas (.zip)
              </DownloadButton>
            )}
            <ActionButton variant="secondary" onClick={() => setItems([])} disabled={running}>
              Limpar
            </ActionButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
