import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, DownloadButton, ErrorNote, NumberField, Panel, SelectField } from '../../components/ui';
import { canvasToBlob } from '../../utils/canvas';
import { downloadAsZip, downloadBlob, stripExtension } from '../../utils/file';
import { evenlySpacedTimes, formatTimecode, intervalTimes } from '../../utils/media';
import { captureVideoFrame, loadVideoElement, seekVideo } from '../../utils/media-browser';

type Mode = 'count' | 'interval';
type Format = 'image/png' | 'image/jpeg';

interface Frame {
  time: number;
  url: string;
  blob: Blob;
}

export default function VideoFrameExtractor() {
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [mode, setMode] = useState<Mode>('count');
  const [count, setCount] = useState(8);
  const [interval, setIntervalSec] = useState(5);
  const [format, setFormat] = useState<Format>('image/jpeg');
  const [frames, setFrames] = useState<Frame[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const playerRef = useRef<HTMLVideoElement>(null);
  const framesRef = useRef<Frame[]>([]);
  framesRef.current = frames;

  useEffect(() => () => {
    framesRef.current.forEach((f) => URL.revokeObjectURL(f.url));
  }, []);
  useEffect(() => () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  }, [videoUrl]);

  const clearFrames = () => {
    framesRef.current.forEach((f) => URL.revokeObjectURL(f.url));
    setFrames([]);
  };

  const onFiles = async (files: File[]) => {
    setError(null);
    clearFrames();
    const f = files[0];
    try {
      const { video, url } = await loadVideoElement(f);
      setFile(f);
      setDuration(video.duration);
      setSize({ w: video.videoWidth, h: video.videoHeight });
      setVideoUrl(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir o vídeo.');
    }
  };

  const grab = async (video: HTMLVideoElement, time: number): Promise<Frame> => {
    await seekVideo(video, time);
    const canvas = captureVideoFrame(video);
    const blob = await canvasToBlob(canvas, format, 0.92);
    return { time, blob, url: URL.createObjectURL(blob) };
  };

  const captureCurrent = async () => {
    const player = playerRef.current;
    if (!player) return;
    try {
      const canvas = captureVideoFrame(player);
      const blob = await canvasToBlob(canvas, format, 0.92);
      setFrames((prev) => [...prev, { time: player.currentTime, blob, url: URL.createObjectURL(blob) }].sort((a, b) => a.time - b.time));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao capturar o quadro.');
    }
  };

  const extractBatch = async () => {
    if (!file) return;
    setError(null);
    clearFrames();
    const times = mode === 'count' ? evenlySpacedTimes(duration, Math.min(100, count)) : intervalTimes(0, duration, Math.max(0.1, interval), 300);
    const { video, url } = await loadVideoElement(file);
    try {
      const out: Frame[] = [];
      for (let i = 0; i < times.length; i++) {
        setProgress(`Extraindo ${i + 1}/${times.length}…`);
        out.push(await grab(video, times[i]));
        setFrames([...out]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao extrair quadros.');
    } finally {
      URL.revokeObjectURL(url);
      setProgress(null);
    }
  };

  const ext = format === 'image/png' ? 'png' : 'jpg';
  const nameFor = (f: Frame) => `${stripExtension(file?.name ?? 'video')}-${formatTimecode(f.time).replace(/[:.]/g, '-')}.${ext}`;

  return (
    <div className="space-y-4">
      <DropZone accept="video/*" multiple={false} label="Arraste um vídeo (MP4, WebM, MOV…)" onFiles={onFiles} />
      <ErrorNote message={error} />

      {videoUrl && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Panel title={`${size.w}×${size.h} · ${formatTimecode(duration)}`}>
            <video ref={playerRef} src={videoUrl} controls className="w-full rounded bg-black" />
            <div className="mt-3">
              <ActionButton variant="secondary" icon={<Camera className="h-4 w-4" />} onClick={captureCurrent}>
                Capturar quadro atual
              </ActionButton>
            </div>
          </Panel>
          <Panel title="Extração em lote">
            <div className="space-y-3">
              <ChipGroup
                value={mode}
                onChange={setMode}
                options={[
                  { id: 'count', label: 'Quantidade fixa' },
                  { id: 'interval', label: 'A cada N segundos' },
                ]}
              />
              {mode === 'count' ? (
                <NumberField label="Quadros (máx. 100)" value={count} min={1} max={100} onChange={setCount} />
              ) : (
                <NumberField label="Intervalo (s)" value={interval} min={0.1} step={0.5} onChange={setIntervalSec} />
              )}
              <SelectField
                label="Formato"
                value={format}
                onChange={setFormat}
                options={[
                  { id: 'image/jpeg', label: 'JPG' },
                  { id: 'image/png', label: 'PNG (sem perdas)' },
                ]}
              />
              <ActionButton onClick={extractBatch} disabled={!!progress}>
                {progress ?? 'Extrair quadros'}
              </ActionButton>
            </div>
          </Panel>
        </div>
      )}

      {frames.length > 0 && (
        <Panel title={`${frames.length} quadro(s)`}>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {frames.map((f) => (
              <li key={f.url} className="text-center">
                <button type="button" onClick={() => downloadBlob(f.blob, nameFor(f))} title="Baixar" className="block w-full">
                  <img src={f.url} alt={`Quadro em ${formatTimecode(f.time)}`} className="w-full rounded border border-slate-200 dark:border-slate-700" />
                </button>
                <span className="text-xs tabular-nums text-slate-500">{formatTimecode(f.time)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            <DownloadButton onClick={() => downloadAsZip(frames.map((f) => ({ name: nameFor(f), data: f.blob })), `${stripExtension(file?.name ?? 'video')}-quadros.zip`)}>
              Baixar todos (.zip)
            </DownloadButton>
            <ActionButton variant="secondary" onClick={clearFrames}>
              Limpar
            </ActionButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
