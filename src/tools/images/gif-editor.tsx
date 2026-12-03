import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Copy, FlipHorizontal, FlipVertical, RotateCw, Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, DownloadButton, ErrorNote, NumberField, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { createCanvas, get2d, pixelsToCanvas } from '../../utils/canvas';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import { decodeGif, effectiveDelay } from '../../utils/gif';
import {
  boomerangFrames,
  moveFrame,
  reverseEditableFrames,
  scaleFrameDelays,
  setAllFrameDelays,
  thinFrames,
  totalGifDurationMs,
  type EditableFrame,
} from '../../utils/gif-editor';
import { encodeGif, fitGifSize, type GifFrameInput } from '../../utils/media';

interface FramePayload {
  canvas: HTMLCanvasElement;
  thumbUrl: string;
}

type Frame = EditableFrame<FramePayload>;

export default function GifEditor() {
  const [file, setFile] = useState<File | null>(null);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [origSize, setOrigSize] = useState<{ width: number; height: number } | null>(null);
  const [maxWidth, setMaxWidth] = useState(480);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [caption, setCaption] = useState('');
  const [captionPos, setCaptionPos] = useState<'bottom' | 'top'>('bottom');
  const [colors, setColors] = useState(128);
  const [loopOnce, setLoopOnce] = useState(false);
  const [speedInput, setSpeedInput] = useState(1);
  const [fixedDelay, setFixedDelay] = useState(100);
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nextId = useRef(1);
  const urlsRef = useRef<string[]>([]);

  const revokeFrameUrls = (list: readonly string[]) => {
    for (const u of list) URL.revokeObjectURL(u);
  };

  useEffect(() => {
    return () => {
      revokeFrameUrls(urlsRef.current);
      if (result) URL.revokeObjectURL(result.url);
    };
  }, [result]);

  const handleFile = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    if (result) {
      URL.revokeObjectURL(result.url);
      setResult(null);
    }

    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const info = decodeGif(bytes, 350);
      const newUrls: string[] = [];
      const loaded: Frame[] = [];

      for (const gf of info.frames) {
        const canvas = pixelsToCanvas(gf.rgba, info.width, info.height);
        const thumbUrl = canvas.toDataURL('image/png');
        loaded.push({
          id: nextId.current++,
          data: { canvas, thumbUrl },
          width: info.width,
          height: info.height,
          delayMs: effectiveDelay(gf.delay),
          enabled: true,
        });
      }

      revokeFrameUrls(urlsRef.current);
      urlsRef.current = newUrls;
      setFile(f);
      setOrigSize({ width: info.width, height: info.height });
      setMaxWidth(Math.min(640, info.width));
      setRotation(0);
      setFlipH(false);
      setFlipV(false);
      setFrames(loaded);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir este arquivo GIF.');
    } finally {
      setBusy(false);
    }
  };

  const activeFrames = useMemo(() => frames.filter((f) => f.enabled), [frames]);
  const totalDuration = useMemo(() => totalGifDurationMs(frames), [frames]);

  const exportGif = async () => {
    if (activeFrames.length === 0 || !origSize) return;
    setBusy(true);
    setError(null);
    try {
      const rotSwap = rotation === 90 || rotation === 270;
      const baseW = rotSwap ? origSize.height : origSize.width;
      const baseH = rotSwap ? origSize.width : origSize.height;
      const target = fitGifSize(baseW, baseH, maxWidth);

      const inputs: GifFrameInput[] = [];
      const work = createCanvas(target.width, target.height);
      const ctx = get2d(work);

      for (const f of activeFrames) {
        ctx.clearRect(0, 0, target.width, target.height);
        ctx.save();
        ctx.translate(target.width / 2, target.height / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
        const drawW = rotSwap ? target.height : target.width;
        const drawH = rotSwap ? target.width : target.height;
        ctx.drawImage(f.data.canvas, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        if (caption.trim()) {
          const fontSize = Math.max(14, Math.round(target.height * 0.08));
          ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = captionPos === 'top' ? 'top' : 'bottom';
          const y = captionPos === 'top' ? 10 : target.height - 10;
          ctx.lineWidth = Math.max(2, Math.round(fontSize / 6));
          ctx.strokeStyle = '#000000';
          ctx.fillStyle = '#ffffff';
          ctx.strokeText(caption.trim(), target.width / 2, y, target.width - 16);
          ctx.fillText(caption.trim(), target.width / 2, y, target.width - 16);
        }

        const rgba = ctx.getImageData(0, 0, target.width, target.height).data;
        inputs.push({ rgba: new Uint8Array(rgba), width: target.width, height: target.height, delayMs: f.delayMs });
      }

      const encoded = encodeGif(inputs, colors, loopOnce ? 1 : 0);
      const blob = new Blob([encoded.slice()], { type: 'image/gif' });
      if (result) URL.revokeObjectURL(result.url);
      setResult({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar o GIF editado.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept=".gif,image/gif" multiple={false} label={file ? `GIF: ${file.name} (${formatBytes(file.size)})` : 'Arraste um arquivo .gif animado para editar'} onFiles={handleFile} />
      <ErrorNote message={error} />
      {busy && <p className="text-sm text-slate-500">Processando quadros do GIF…</p>}

      {frames.length > 0 && origSize && (
        <>
          <Panel title="Transformações e legenda">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <RangeField label="Largura máxima" value={maxWidth} min={64} max={Math.max(64, origSize.width * 2)} step={8} unit=" px" onChange={setMaxWidth} />
              <SelectField
                label="Cores por quadro"
                value={String(colors)}
                onChange={(v) => setColors(Number(v))}
                options={[
                  { id: '256', label: '256 cores (máxima qualidade)' },
                  { id: '128', label: '128 cores (equilibrado)' },
                  { id: '64', label: '64 cores (leve)' },
                  { id: '32', label: '32 cores (muito leve)' },
                  { id: '16', label: '16 cores (retrô)' },
                ]}
              />
              <TextField label="Legenda no GIF (opcional)" value={caption} onChange={setCaption} placeholder="Ex.: Quando compila de primeira" />
              <SelectField
                label="Posição da legenda"
                value={captionPos}
                onChange={setCaptionPos}
                options={[
                  { id: 'bottom', label: 'Embaixo' },
                  { id: 'top', label: 'Em cima' },
                ]}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <ActionButton variant="secondary" onClick={() => setRotation((r) => ((r + 90) % 360) as 0 | 90 | 180 | 270)} icon={<RotateCw className="h-4 w-4" />}>
                Girar ({rotation}°)
              </ActionButton>
              <ActionButton variant="secondary" onClick={() => setFlipH((v) => !v)} icon={<FlipHorizontal className="h-4 w-4" />}>
                {flipH ? 'Espelhado H ✓' : 'Espelhar H'}
              </ActionButton>
              <ActionButton variant="secondary" onClick={() => setFlipV((v) => !v)} icon={<FlipVertical className="h-4 w-4" />}>
                {flipV ? 'Espelhado V ✓' : 'Espelhar V'}
              </ActionButton>
              <CheckboxField label="Tocar apenas 1 vez (sem loop)" checked={loopOnce} onChange={setLoopOnce} />
            </div>
          </Panel>

          <Panel title={`Linha do tempo (${activeFrames.length} de ${frames.length} quadros · ${(totalDuration / 1000).toFixed(2)} s)`}>
            <div className="mb-4 flex flex-wrap items-end gap-2">
              <ActionButton variant="secondary" onClick={() => setFrames((f) => reverseEditableFrames(f))}>
                Inverter (reverso)
              </ActionButton>
              <ActionButton variant="secondary" onClick={() => setFrames((f) => boomerangFrames(f, () => nextId.current++))}>
                Vai-e-volta (boomerang)
              </ActionButton>
              <ActionButton variant="secondary" onClick={() => setFrames((f) => thinFrames(f, 2))}>
                Manter 1 a cada 2 quadros
              </ActionButton>
              <div className="flex items-end gap-1.5">
                <div className="w-24">
                  <NumberField label="Velocidade ×" value={speedInput} min={0.25} max={4} step={0.25} onChange={setSpeedInput} />
                </div>
                <ActionButton variant="secondary" onClick={() => setFrames((f) => scaleFrameDelays(f, speedInput))}>
                  Aplicar
                </ActionButton>
              </div>
              <div className="flex items-end gap-1.5">
                <div className="w-28">
                  <NumberField label="Atraso fixo (ms)" value={fixedDelay} min={20} max={5000} step={10} onChange={setFixedDelay} />
                </div>
                <ActionButton variant="secondary" onClick={() => setFrames((f) => setAllFrameDelays(f, fixedDelay))}>
                  Aplicar a todos
                </ActionButton>
              </div>
            </div>

            <div className="grid max-h-96 grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-6">
              {frames.map((f, idx) => (
                <div
                  key={f.id}
                  className={`flex flex-col justify-between rounded-xl border p-2 text-xs ${
                    f.enabled ? 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950' : 'border-dashed border-slate-300 opacity-45 dark:border-slate-800'
                  }`}
                >
                  <div className="relative flex h-24 items-center justify-center overflow-hidden rounded bg-white dark:bg-slate-900">
                    <img src={f.data.thumbUrl} alt={`Quadro ${idx + 1}`} className="max-h-full max-w-full object-contain" />
                    <span className="absolute left-1 top-1 rounded bg-ink/75 px-1.5 py-0.5 text-[10px] text-white">#{idx + 1}</span>
                  </div>

                  <div className="mt-2 flex items-center gap-1">
                    <input
                      type="number"
                      aria-label={`Atraso do quadro ${idx + 1} em ms`}
                      value={f.delayMs}
                      min={20}
                      step={10}
                      onChange={(e) => {
                        const val = Math.max(20, Number(e.target.value));
                        setFrames((prev) => prev.map((x) => (x.id === f.id ? { ...x, delayMs: val } : x)));
                      }}
                      className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] tabular-nums dark:border-slate-700 dark:bg-slate-900"
                    />
                    <span className="text-[10px] text-slate-500">ms</span>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-1">
                    <div className="flex gap-1">
                      <button type="button" onClick={() => setFrames((p) => moveFrame(p, idx, -1))} disabled={idx === 0} aria-label="Mover para trás" className="rounded border border-slate-300 p-1 disabled:opacity-30 dark:border-slate-700">
                        <ArrowLeft className="h-3 w-3" />
                      </button>
                      <button type="button" onClick={() => setFrames((p) => moveFrame(p, idx, 1))} disabled={idx === frames.length - 1} aria-label="Mover para frente" className="rounded border border-slate-300 p-1 disabled:opacity-30 dark:border-slate-700">
                        <ArrowRight className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFrames((p) => {
                            const copy: Frame = { ...f, id: nextId.current++ };
                            const out = [...p];
                            out.splice(idx + 1, 0, copy);
                            return out;
                          })
                        }
                        aria-label="Duplicar quadro"
                        className="rounded border border-slate-300 p-1 dark:border-slate-700"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFrames((p) => p.map((x) => (x.id === f.id ? { ...x, enabled: !x.enabled } : x)))}
                      aria-label={f.enabled ? 'Desativar quadro' : 'Ativar quadro'}
                      className={`rounded border px-1.5 py-0.5 text-[10px] ${f.enabled ? 'border-red-300 text-red-600' : 'border-emerald-300 text-emerald-600'}`}
                    >
                      {f.enabled ? <Trash2 className="h-3 w-3" /> : 'Restaurar'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <ActionButton onClick={exportGif} disabled={busy || activeFrames.length === 0}>
                {busy ? 'Gerando GIF…' : 'Gerar GIF editado'}
              </ActionButton>
            </div>
          </Panel>

          {result && (
            <Panel title={`GIF gerado (${formatBytes(result.blob.size)}${file ? ` vs ${formatBytes(file.size)} original` : ''})`}>
              <div className="flex flex-col items-start gap-4">
                <img src={result.url} alt="GIF editado" className="max-h-96 rounded-lg border border-slate-200 dark:border-slate-800" />
                <DownloadButton onClick={() => downloadBlob(result.blob, `${stripExtension(file?.name ?? 'animacao')}-editado.gif`)}>
                  Baixar GIF
                </DownloadButton>
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
