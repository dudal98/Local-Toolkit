import { useEffect, useRef, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, ChipGroup, DownloadButton, ErrorNote, Panel, RangeField, SelectField } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { buildVideoTrimArgs, clampRange, computeCropRect, formatTimecode, safeMediaExtension, videoOutputSize, type VideoTrimOptions } from '../../utils/media';
import { bytesToBlob, runFfmpegJob } from '../../utils/media-browser';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

type Aspect = 'none' | '16:9' | '9:16' | '1:1' | '4:5' | '4:3';
const ASPECTS: ReadonlyArray<{ id: Aspect; label: string }> = [
  { id: 'none', label: 'Sem recorte' },
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16 (Stories)' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5 (Feed)' },
  { id: '4:3', label: '4:3' },
];
const HEIGHTS = [0, 1080, 720, 480, 360];
const DEFAULT_CRF = 23;

function qualityLabel(crf: number): string {
  if (crf <= 20) return 'alta (arquivo maior)';
  if (crf <= 25) return 'equilibrada';
  if (crf <= 30) return 'compacta';
  return 'muito compacta (perde detalhes)';
}

export default function VideoTrimmer() {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [o, setO] = useState<VideoTrimOptions>({ start: 0, end: 0, rotate: 0, speed: 1, mute: false, fastCopy: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [aspect, setAspect] = useState<Aspect>('none');
  const [height, setHeight] = useState(0);
  const [crf, setCrf] = useState(DEFAULT_CRF);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const set = <K extends keyof VideoTrimOptions>(k: K, v: VideoTrimOptions[K]) => setO((p) => ({ ...p, [k]: v }));

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const onFiles = (files: File[]) => {
    setError(null);
    setFile(files[0]);
    setUrl(URL.createObjectURL(files[0]));
  };

  const onLoaded = () => {
    const d = videoRef.current?.duration ?? 0;
    setSize({ width: videoRef.current?.videoWidth ?? 0, height: videoRef.current?.videoHeight ?? 0 });
    setDuration(Number.isFinite(d) ? d : 0);
    setO((p) => ({ ...p, start: 0, end: Number.isFinite(d) ? d : 0 }));
  };

  const markFromPlayer = (which: 'start' | 'end') => {
    const t = videoRef.current?.currentTime ?? 0;
    if (which === 'start') set('start', Math.min(t, o.end - 0.1));
    else set('end', Math.max(t, o.start + 0.1));
  };

  const range = clampRange(o.start, o.end, duration);
  const crop = aspect === 'none' || !size.width ? null : computeCropRect(size.width, size.height, ...(aspect.split(':').map(Number) as [number, number]));
  const outSize = videoOutputSize(size.width, size.height, crop, height || null);
  const canCopy = o.rotate === 0 && o.speed === 1 && !crop && !height && crf === DEFAULT_CRF;
  const quarterTurn = o.rotate === 90 || o.rotate === 270;

  const run = async () => {
    if (!file || !range.valid) return;
    setError(null);
    setBusy('Carregando FFmpeg (WebAssembly)…');
    try {
      const ext = o.fastCopy && canCopy ? safeMediaExtension(file.name, 'mp4') : 'mp4';
      const out = await runFfmpegJob(file, file.name, ext, (i, out) =>
          buildVideoTrimArgs(i, out, { ...o, start: range.start, end: range.end, crop, height: height || null, crf: crf === DEFAULT_CRF ? undefined : crf }), (r) =>
        setBusy(`Processando… ${Math.round(r * 100)}%`),
      );
      downloadBlob(bytesToBlob(out, ext === 'mp4' ? 'video/mp4' : file.type || 'video/mp4'), `${stripExtension(file.name)}-editado.${ext}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao processar o vídeo.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="video/*" multiple={false} label="Arraste um vídeo para cortar, recortar, redimensionar, comprimir, girar ou mudar a velocidade" onFiles={onFiles} />
      <ErrorNote message={error} />

      {url && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Panel title={file?.name}>
            <div className="relative">
              <video ref={videoRef} src={url} controls onLoadedMetadata={onLoaded} className="block w-full rounded bg-black" style={{ transform: `rotate(${o.rotate}deg)` }} />
              {crop && o.rotate === 0 && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute border-2 border-lime shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                  style={{
                    left: `${(crop.x / size.width) * 100}%`,
                    top: `${(crop.y / size.height) * 100}%`,
                    width: `${(crop.width / size.width) * 100}%`,
                    height: `${(crop.height / size.height) * 100}%`,
                  }}
                />
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <ActionButton variant="secondary" onClick={() => markFromPlayer('start')}>
                Marcar início ({formatTimecode(o.start)})
              </ActionButton>
              <ActionButton variant="secondary" onClick={() => markFromPlayer('end')}>
                Marcar fim ({formatTimecode(o.end)})
              </ActionButton>
            </div>
            <p className="mt-2 text-xs text-slate-500">Pause o vídeo no ponto desejado e clique em marcar. Duração do corte: {formatTimecode(range.end - range.start)}.</p>
          </Panel>

          <Panel title="Ajustes">
            <div className="space-y-4">
              <div>
                <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Girar</span>
                <ChipGroup
                  value={String(o.rotate) as '0' | '90' | '180' | '270'}
                  onChange={(v) => set('rotate', Number(v) as VideoTrimOptions['rotate'])}
                  options={[
                    { id: '0', label: '0°' },
                    { id: '90', label: '90°' },
                    { id: '180', label: '180°' },
                    { id: '270', label: '270°' },
                  ]}
                />
              </div>
              <SelectField
                label="Velocidade"
                value={String(o.speed)}
                onChange={(v) => set('speed', Number(v))}
                options={SPEEDS.map((s) => ({ id: String(s), label: `${s}×` }))}
              />
              <div>
                <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Recortar no formato</span>
                <ChipGroup value={aspect} onChange={setAspect} options={ASPECTS} />
              </div>
              <SelectField
                label="Resolução (altura)"
                value={String(height)}
                onChange={(v) => setHeight(Number(v))}
                options={HEIGHTS.map((h) => ({ id: String(h), label: h ? `${h}p` : 'Original' }))}
              />
              <RangeField label={`Compressão (CRF): ${qualityLabel(crf)}`} value={crf} onChange={setCrf} min={18} max={35} />
              {size.width > 0 && (
                <p className="text-xs text-slate-500">
                  Original {size.width}×{size.height} → saída {quarterTurn ? `${outSize.height}×${outSize.width}` : `${outSize.width}×${outSize.height}`}
                  {crop ? ', recortado no centro' : ''}. Números maiores de CRF geram arquivos menores.
                </p>
              )}
              <CheckboxField label="Remover áudio" checked={o.mute} onChange={(v) => set('mute', v)} />
              <CheckboxField label="Corte rápido sem reprocessar (para no keyframe mais próximo)" checked={o.fastCopy && canCopy} onChange={(v) => set('fastCopy', v)} />
              {!canCopy && <p className="text-xs text-slate-500">Girar, mudar a velocidade, recortar, reduzir ou comprimir exige reprocessar o vídeo (mais lento).</p>}
              <DownloadButton onClick={run} disabled={!!busy || !range.valid}>
                {busy ?? 'Processar e baixar'}
              </DownloadButton>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
