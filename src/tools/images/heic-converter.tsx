import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, DownloadButton, Panel, RangeField, SelectField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d } from '../../utils/canvas';
import { downloadAsZip, downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import { decodeHeif } from '../../utils/heic';

type Target = 'image/jpeg' | 'image/png' | 'image/webp';

const TARGETS: ReadonlyArray<{ id: Target; label: string }> = [
  { id: 'image/jpeg', label: 'JPG' },
  { id: 'image/png', label: 'PNG' },
  { id: 'image/webp', label: 'WebP' },
];
const EXT: Record<Target, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

interface Output {
  name: string;
  blob: Blob;
}

interface HeicItem {
  id: string;
  file: File;
  status: 'pending' | 'working' | 'done' | 'error';
  outputs: Output[];
  error?: string;
}

async function imageDataToBlob(data: ImageData, target: Target, quality: number): Promise<Blob> {
  const canvas = createCanvas(data.width, data.height);
  const ctx = get2d(canvas);
  ctx.putImageData(data, 0, 0);
  if (target === 'image/jpeg') {
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvasToBlob(canvas, target, quality / 100);
}

export default function HeicConverter() {
  const [items, setItems] = useState<HeicItem[]>([]);
  const [target, setTarget] = useState<Target>('image/jpeg');
  const [quality, setQuality] = useState(90);
  const [all, setAll] = useState(false);
  const [running, setRunning] = useState(false);

  const addFiles = (files: File[]) => {
    setItems((prev) => [
      ...prev,
      ...files.map((file) => ({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
        file,
        status: 'pending' as const,
        outputs: [],
      })),
    ]);
  };

  const update = (id: string, patch: Partial<HeicItem>) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const resetOutputs = () => setItems((p) => p.map((i) => ({ ...i, status: 'pending', outputs: [], error: undefined })));

  const convertAll = async () => {
    setRunning(true);
    for (const item of items) {
      if (item.status === 'done') continue;
      update(item.id, { status: 'working', error: undefined });
      try {
        const images = await decodeHeif(await item.file.arrayBuffer(), all);
        const base = stripExtension(item.file.name);
        const outputs: Output[] = [];
        for (const [i, data] of images.entries()) {
          const suffix = images.length > 1 ? `-${i + 1}` : '';
          outputs.push({ name: `${base}${suffix}.${EXT[target]}`, blob: await imageDataToBlob(data, target, quality) });
        }
        update(item.id, { status: 'done', outputs });
      } catch (e) {
        update(item.id, { status: 'error', error: e instanceof Error ? e.message : 'Falha na conversão.' });
      }
    }
    setRunning(false);
  };

  const outputs = items.flatMap((i) => i.outputs);

  return (
    <div className="space-y-4">
      <DropZone accept=".heic,.heif,image/heic,image/heif" label="Arraste fotos HEIC/HEIF (iPhone) para converter em JPG, PNG ou WebP" onFiles={addFiles} />

      <Panel title="Configuração">
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField label="Converter para" value={target} onChange={(v) => { setTarget(v); resetOutputs(); }} options={TARGETS} />
          {target !== 'image/png' && <RangeField label="Qualidade" value={quality} onChange={(v) => { setQuality(v); resetOutputs(); }} min={1} max={100} />}
          <CheckboxField label="Extrair todas as imagens do arquivo (sequências)" checked={all} onChange={(v) => { setAll(v); resetOutputs(); }} />
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          O decodificador HEIC (WebAssembly) vem junto do site e roda no seu navegador: as fotos não são enviadas a nenhum servidor.
          Os metadados (EXIF, GPS) não são copiados para o arquivo convertido.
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
                  {it.outputs.length > 0 && ` → ${formatBytes(it.outputs.reduce((n, o) => n + o.blob.size, 0))}`}
                </span>
                {it.status === 'working' && <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />}
                {it.status === 'error' && <span className="text-xs text-red-600">{it.error}</span>}
                {it.status === 'done' &&
                  it.outputs.map((o) => (
                    <button key={o.name} type="button" onClick={() => downloadBlob(o.blob, o.name)} className="text-xs font-medium text-indigo-600 hover:underline">
                      Baixar {it.outputs.length > 1 ? o.name : ''}
                    </button>
                  ))}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <ActionButton onClick={convertAll} disabled={running}>
              {running ? 'Convertendo…' : 'Converter'}
            </ActionButton>
            {outputs.length > 1 && (
              <DownloadButton onClick={() => downloadAsZip(outputs.map((o) => ({ name: o.name, data: o.blob })), 'heic-convertidas.zip')}>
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
