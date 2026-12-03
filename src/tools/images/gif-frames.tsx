import { useEffect, useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { StatCard, StatGrid } from '../../components/calc-ui';
import { canvasToBlob, canvasToPngBytes, createCanvas, get2d, loadImageToCanvas } from '../../utils/canvas';
import { downloadAsZip, downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import { decodeGif, effectiveDelay, isGif, type GifInfo } from '../../utils/gif';

type Mode = 'gif' | 'convert';

function frameCanvas(info: GifInfo, i: number): HTMLCanvasElement {
  const c = createCanvas(info.width, info.height);
  get2d(c).putImageData(new ImageData(new Uint8ClampedArray(info.frames[i].rgba), info.width, info.height), 0, 0);
  return c;
}

function GifView() {
  const [name, setName] = useState('');
  const [size, setSize] = useState(0);
  const [info, setInfo] = useState<GifInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [everyN, setEveryN] = useState(1);

  const load = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (!isGif(bytes)) throw new Error('O arquivo não é um GIF.');
      const decoded = decodeGif(bytes);
      setInfo(decoded);
      setName(f.name);
      setSize(f.size);
      setCurrent(0);
    } catch (e) {
      setInfo(null);
      setError(e instanceof Error ? e.message : 'GIF inválido.');
    }
  };

  useEffect(() => {
    if (!info) return setThumbs([]);
    // Miniaturas limitadas para não travar com GIFs de centenas de quadros.
    setThumbs(info.frames.slice(0, 200).map((_, i) => frameCanvas(info, i).toDataURL('image/png')));
  }, [info]);

  useEffect(() => {
    if (!playing || !info) return;
    const t = window.setTimeout(() => setCurrent((c) => (c + 1) % info.frames.length), effectiveDelay(info.frames[current].delay));
    return () => window.clearTimeout(t);
  }, [playing, current, info]);

  const currentUrl = useMemo(() => (info ? frameCanvas(info, current).toDataURL('image/png') : ''), [info, current]);
  const selected = useMemo(() => (info ? info.frames.map((_, i) => i).filter((i) => i % Math.max(1, everyN) === 0) : []), [info, everyN]);

  const downloadAll = async () => {
    if (!info) return;
    setBusy(true);
    try {
      const pad = String(info.frames.length).length;
      const items = [];
      for (const i of selected) items.push({ name: `${stripExtension(name)}-quadro-${String(i + 1).padStart(pad, '0')}.png`, data: await canvasToPngBytes(frameCanvas(info, i)) });
      await downloadAsZip(items, `${stripExtension(name)}-quadros.zip`);
    } finally {
      setBusy(false);
    }
  };

  const downloadStrip = async () => {
    if (!info) return;
    const cols = Math.min(selected.length, Math.ceil(Math.sqrt(selected.length)));
    const rows = Math.ceil(selected.length / cols);
    const sheet = createCanvas(cols * info.width, rows * info.height);
    const ctx = get2d(sheet);
    selected.forEach((i, k) => ctx.drawImage(frameCanvas(info, i), (k % cols) * info.width, Math.floor(k / cols) * info.height));
    downloadBlob(await canvasToBlob(sheet), `${stripExtension(name)}-sprite.png`);
  };

  return (
    <>
      <DropZone accept="image/gif,.gif" multiple={false} label={info ? `${name} · clique para trocar` : 'Arraste um GIF animado'} onFiles={(f) => load(f[0])} />
      <ErrorNote message={error} />
      {info && (
        <>
          <StatGrid cols={4}>
            <StatCard label="Quadros" value={info.frames.length} hint={info.truncated ? 'limitado a 500' : undefined} />
            <StatCard label="Dimensões" value={`${info.width} × ${info.height}`} />
            <StatCard label="Duração" value={`${(info.frames.reduce((s, f) => s + effectiveDelay(f.delay), 0) / 1000).toFixed(2).replace('.', ',')} s`} />
            <StatCard label="Repetição" value={info.loopCount === null ? 'Toca uma vez' : info.loopCount === 0 ? 'Infinita' : `${info.loopCount}×`} hint={formatBytes(size)} />
          </StatGrid>
          <Panel title={`Quadro ${current + 1} de ${info.frames.length} · ${effectiveDelay(info.frames[current].delay)} ms`}>
            {currentUrl && <img src={currentUrl} alt={`Quadro ${current + 1}`} className="mx-auto max-h-80 max-w-full" style={{ imageRendering: info.width < 200 ? 'pixelated' : 'auto' }} />}
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <ActionButton variant="secondary" icon={playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={() => setPlaying((p) => !p)}>
                {playing ? 'Pausar' : 'Reproduzir'}
              </ActionButton>
              <div className="min-w-60 flex-1">
                <RangeField label="Quadro" value={current + 1} min={1} max={info.frames.length} onChange={(v) => setCurrent(v - 1)} />
              </div>
              <DownloadButton onClick={async () => downloadBlob(await canvasToBlob(frameCanvas(info, current)), `${stripExtension(name)}-quadro-${current + 1}.png`)}>Baixar este quadro</DownloadButton>
            </div>
          </Panel>
          <Panel title="Exportar">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-60">
                <RangeField label={`Pegar 1 a cada ${everyN} quadro(s) · ${selected.length} no total`} value={everyN} min={1} max={Math.max(1, Math.min(20, info.frames.length))} onChange={setEveryN} />
              </div>
              <DownloadButton onClick={downloadAll} disabled={busy}>
                {busy ? 'Gerando…' : 'Baixar quadros em PNG (.zip)'}
              </DownloadButton>
              <ActionButton variant="secondary" onClick={downloadStrip}>
                Baixar como sprite sheet
              </ActionButton>
            </div>
            <div className="mt-4 grid max-h-96 grid-cols-4 gap-2 overflow-auto sm:grid-cols-8">
              {thumbs.map((t, i) => (
                <button key={i} type="button" onClick={() => { setPlaying(false); setCurrent(i); }} className={`rounded border p-1 ${i === current ? 'border-ink dark:border-lime' : 'border-slate-200 dark:border-slate-700'} ${selected.includes(i) ? '' : 'opacity-40'}`}>
                  <img src={t} alt={`Quadro ${i + 1}`} className="mx-auto max-h-16" />
                  <span className="text-[10px] text-slate-500">{i + 1}</span>
                </button>
              ))}
            </div>
          </Panel>
        </>
      )}
    </>
  );
}

function ConvertView() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const convert = async (files: File[]) => {
    setBusy(true);
    setError(null);
    const items: Array<{ name: string; data: Blob }> = [];
    const failed: string[] = [];
    for (const f of files) {
      try {
        const img = await loadImageToCanvas(f);
        items.push({ name: `${stripExtension(f.name)}.png`, data: await canvasToBlob(img.canvas) });
      } catch {
        failed.push(f.name);
      }
    }
    if (failed.length) setError(`Não foi possível abrir: ${failed.join(', ')}.`);
    if (items.length === 1) downloadBlob(items[0].data, items[0].name);
    else if (items.length > 1) await downloadAsZip(items, 'convertidas-png.zip');
    setDone(items.map((i) => i.name));
    setBusy(false);
  };
  return (
    <>
      <DropZone accept="image/bmp,image/gif,image/x-icon,image/vnd.microsoft.icon,.bmp,.gif,.ico,.cur,.dib" label={busy ? 'Convertendo…' : 'Arraste arquivos BMP, GIF ou ICO'} hint="Vira PNG sem perda; de GIFs animados sai o primeiro quadro" onFiles={convert} />
      <ErrorNote message={error} />
      {done.length > 0 && <p className="text-sm text-emerald-700 dark:text-emerald-400">Convertidos: {done.join(', ')}</p>}
    </>
  );
}

export default function GifFrames() {
  const [mode, setMode] = useState<Mode>('gif');
  return (
    <div className="space-y-4">
      <ChipGroup value={mode} onChange={setMode} options={[{ id: 'gif', label: 'Quadros do GIF' }, { id: 'convert', label: 'BMP, GIF e ICO → PNG' }]} />
      {mode === 'gif' ? <GifView /> : <ConvertView />}
    </div>
  );
}
