import { useEffect, useRef, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, ChipGroup, DownloadButton, ErrorNote, Panel, SelectField } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { buildVideoTrimArgs, clampRange, formatTimecode, safeMediaExtension, type VideoTrimOptions } from '../../utils/media';
import { bytesToBlob, runFfmpegJob } from '../../utils/media-browser';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export default function VideoTrimmer() {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [o, setO] = useState<VideoTrimOptions>({ start: 0, end: 0, rotate: 0, speed: 1, mute: false, fastCopy: false });
  const [busy, setBusy] = useState<string | null>(null);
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
    setDuration(Number.isFinite(d) ? d : 0);
    setO((p) => ({ ...p, start: 0, end: Number.isFinite(d) ? d : 0 }));
  };

  const markFromPlayer = (which: 'start' | 'end') => {
    const t = videoRef.current?.currentTime ?? 0;
    if (which === 'start') set('start', Math.min(t, o.end - 0.1));
    else set('end', Math.max(t, o.start + 0.1));
  };

  const range = clampRange(o.start, o.end, duration);
  const canCopy = o.rotate === 0 && o.speed === 1;

  const run = async () => {
    if (!file || !range.valid) return;
    setError(null);
    setBusy('Carregando FFmpeg (WebAssembly)…');
    try {
      const ext = o.fastCopy && canCopy ? safeMediaExtension(file.name, 'mp4') : 'mp4';
      const out = await runFfmpegJob(file, file.name, ext, (i, out) => buildVideoTrimArgs(i, out, { ...o, start: range.start, end: range.end }), (r) =>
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
      <DropZone accept="video/*" multiple={false} label="Arraste um vídeo para cortar, girar ou mudar a velocidade" onFiles={onFiles} />
      <ErrorNote message={error} />

      {url && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Panel title={file?.name}>
            <video ref={videoRef} src={url} controls onLoadedMetadata={onLoaded} className="w-full rounded bg-black" style={{ transform: `rotate(${o.rotate}deg)` }} />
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
              <CheckboxField label="Remover áudio" checked={o.mute} onChange={(v) => set('mute', v)} />
              <CheckboxField label="Corte rápido sem reprocessar (para no keyframe mais próximo)" checked={o.fastCopy && canCopy} onChange={(v) => set('fastCopy', v)} />
              {!canCopy && <p className="text-xs text-slate-500">Girar ou mudar a velocidade exige reprocessar o vídeo (mais lento).</p>}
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
