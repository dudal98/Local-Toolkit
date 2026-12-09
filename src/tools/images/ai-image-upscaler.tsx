import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { ActionButton, ChipGroup, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { UPSCALE_MODELS, inputScaleFor, planTiles, upscaleCanvas, usesGpu, type UpscaleModelId } from '../../utils/upscale';
import { t } from '../../i18n';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';

/** Tamanho do quadro de comparação "de perto", em pixels do resultado. */
const LOUPE = 360;

function formatDuration(s: number): string {
  if (s < 60) return `${Math.max(1, Math.round(s))} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${Math.round(s - m * 60)} s`;

}

export default function AiImageUpscaler() {
  const [original, setOriginal] = useState<LoadedImage | null>(null);
  const [model, setModel] = useState<UpscaleModelId>(UPSCALE_MODELS[0].id);
  const [result, setResult] = useState<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState({ x: 0.5, y: 0.5 });
  const [split, setSplit] = useState(50);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);

  const scale = UPSCALE_MODELS.find((m) => m.id === model)!.scale;

  /** A imagem que vai para a IA (reduzida se o resultado passaria de 4096 px). */
  const input = useMemo(() => {
    if (!original) return null;
    const k = inputScaleFor(original.width, original.height, scale);
    if (k >= 1) return original.canvas;
    const c = createCanvas(Math.max(1, Math.round(original.width * k)), Math.max(1, Math.round(original.height * k)));
    const ctx = get2d(c);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(original.canvas, 0, 0, c.width, c.height);
    return c;
  }, [original, scale]);

  const tiles = input ? planTiles(input.width, input.height).length : 0;
  /** Palpite de tempo em segundos por bloco (medido num notebook comum). */
  const guess = tiles * (usesGpu() ? (scale === 4 ? 1.5 : 0.5) : scale === 4 ? 20 : 7);

  useEffect(() => () => abort.current?.abort(), []);

  const load = async (f: File | undefined) => {
    if (!f) return;
    abort.current?.abort();
    setError(null);
    setResult(null);
    setElapsed(null);
    try {
      setOriginal(await loadImageToCanvas(f));
      setFocus({ x: 0.5, y: 0.5 });
    } catch {
      setError('Não foi possível abrir a imagem.');
    }
  };

  const run = async () => {
    if (!input) return;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setError(null);
    setResult(null);
    setProgress(0);
    setBusy('Preparando a IA…');
    const t0 = performance.now();
    let firstTileAt = t0;
    try {
      const out = await upscaleCanvas(input, {
        model,
        signal: ctrl.signal,
        onDownload: (p) => setBusy(p.ratio < 1 ? t('Baixando o modelo de IA (só na primeira vez): {0}% de {1}', { 0: Math.round(p.ratio * 100), 1: formatBytes(p.totalBytes) }) : t('Ampliando…')),
        onTile: (done, total) => {
          // Estima o tempo restante pela média dos blocos já feitos (o 1º inclui carregar o modelo).
          const now = performance.now();
          if (done === 1) firstTileAt = now;
          const per = done > 1 ? (now - firstTileAt) / (done - 1) : 0;
          const left = per && done < total ? t(' · faltam ~{0}', { 0: formatDuration((per * (total - done)) / 1000) }) : '';
          setBusy(t('Ampliando… bloco {0} de {1}', { 0: done, 1: total }) + left);
          setProgress(done / total);
        },
      });
      setResult(out);
      setElapsed((performance.now() - t0) / 1000);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        setError(e instanceof Error ? t('A IA não conseguiu processar: {0}', { 0: e.message }) : t('A IA não conseguiu processar a imagem.'));
      }
    } finally {
      setBusy(null);
      if (abort.current === ctrl) abort.current = null;
    }
  };

  /** Quadro "de perto": à esquerda a ampliação comum, à direita a da IA. */
  const loupe = useMemo(() => {
    if (!result || !input) return null;
    const size = Math.min(LOUPE, result.width, result.height);
    const sx = Math.round(Math.min(Math.max(focus.x * result.width - size / 2, 0), result.width - size));
    const sy = Math.round(Math.min(Math.max(focus.y * result.height - size / 2, 0), result.height - size));
    const c = createCanvas(size, size);
    const ctx = get2d(c);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(input, sx / scale, sy / scale, size / scale, size / scale, 0, 0, size, size);
    const cut = Math.round((split / 100) * size);
    ctx.drawImage(result, sx + cut, sy, size - cut, size, cut, 0, size - cut, size);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cut - 1, 0, 2, size);
    return c;
  }, [result, input, focus, split, scale]);

  const pickFocus = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.currentTarget.querySelector('canvas') ?? e.currentTarget) as HTMLElement;
    const r = target.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    setFocus({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) });
  };

  const download = async (mime: 'image/png' | 'image/jpeg') => {
    if (!result || !original) return;
    const blob = await canvasToBlob(result, mime, 0.92);
    downloadBlob(blob, `${stripExtension(original.name)}-${scale}x.${mime === 'image/png' ? 'png' : 'jpg'}`);
  };

  const reduced = original && input && input.width < original.width;

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label={original ? t('{0} · clique para trocar', { 0: original.name }) : 'Arraste uma foto ou imagem pequena para ampliar'} onFiles={(f) => load(f[0])} />
      <ErrorNote message={error} />

      {original && input && (
        <Panel title="Ampliação">
          <div className="space-y-3">
            <ChipGroup value={model} onChange={(v) => { setModel(v); setResult(null); }} options={UPSCALE_MODELS.map((m) => ({ id: m.id, label: m.label }))} />
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t('{0} × {1} px → {2} × {3} px', { 0: original.width, 1: original.height, 2: input.width * scale, 3: input.height * scale })}
              {reduced && t(' (reduzida antes para {0} × {1} px, para o resultado não passar de 4096 px)', { 0: input.width, 1: input.height })}
            </p>
            {guess > 60 && !busy && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                {t('Pode levar uns {0} (depende do computador). Para ir mais rápido, use o modo 2× ou uma imagem menor.', { 0: formatDuration(guess) })}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton icon={<Sparkles className="h-4 w-4" />} onClick={run} disabled={!!busy}>
                {t('Ampliar {0}×', { 0: scale })}
              </ActionButton>
              {busy && (
                <ActionButton variant="secondary" icon={<X className="h-4 w-4" />} onClick={() => abort.current?.abort()}>
                  Cancelar
                </ActionButton>
              )}
            </div>
            {busy && (
              <div className="space-y-1">
                <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin" /> {busy}
                </p>
                <div className="h-2 overflow-hidden rounded bg-slate-200 dark:bg-slate-700">
                  <div className="h-full bg-indigo-500 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
              </div>
            )}
          </div>
        </Panel>
      )}

      {result && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title={t('Resultado · {0} × {1} px', { 0: result.width, 1: result.height }) + (elapsed ? ` · ${elapsed.toFixed(1)} s` : '')}>
            <div className="cursor-crosshair" onClick={pickFocus} title="Clique para escolher o trecho comparado">
              <CanvasView canvas={result} maxHeight={420} label="Imagem ampliada" />
            </div>
            <p className="mt-2 text-xs text-slate-500">Clique na imagem para escolher o trecho que aparece de perto.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <DownloadButton onClick={() => download('image/png')}>Baixar PNG</DownloadButton>
              <DownloadButton onClick={() => download('image/jpeg')}>Baixar JPG</DownloadButton>
            </div>
          </Panel>
          <Panel title="De perto: comum × IA">
            {loupe && <CanvasView canvas={loupe} maxHeight={420} checker={false} label="Comparação de perto" />}
            <div className="mt-3">
              <RangeField label="Divisão (esquerda: ampliação comum · direita: IA)" value={split} onChange={setSplit} min={0} max={100} unit="%" />
            </div>
          </Panel>
        </div>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        {t('A IA (Swin2SR) é baixada do próprio site uma vez e roda no seu navegador, usando a placa de vídeo quando disponível: a imagem não sai do seu computador. Funciona melhor em fotos pequenas ou borradas; a ampliação recria detalhes plausíveis, não recupera informação que a foto não tem.')}
      </p>
    </div>
  );
}
