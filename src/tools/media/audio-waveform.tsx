import { useEffect, useMemo, useRef, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { canvasToBlob } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { computePeaks, computeSpectrogram, formatTimecode, mixToMono } from '../../utils/media';
import { decodeAudioFile, type DecodedAudio } from '../../utils/media-browser';
import { locale } from '../../i18n';

type View = 'waveform' | 'spectrogram';

const WIDTH = 1600;
const HEIGHT = 360;

/** Mapa de cor "magma" simplificado: 0 → escuro, 1 → claro. */
function heat(t: number): [number, number, number] {
  const stops: Array<[number, number, number]> = [
    [0, 0, 4],
    [80, 18, 123],
    [182, 54, 121],
    [251, 136, 97],
    [252, 253, 191],
  ];
  const x = Math.max(0, Math.min(0.9999, t)) * (stops.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  return [0, 1, 2].map((c) => Math.round(stops[i][c] + (stops[i + 1][c] - stops[i][c]) * f)) as [number, number, number];
}

function drawWaveform(canvas: HTMLCanvasElement, audio: DecodedAudio, color: string, background: string) {
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const lanes = audio.channels.length > 1 ? 2 : 1;
  const laneH = HEIGHT / lanes;
  for (let lane = 0; lane < lanes; lane++) {
    const peaks = computePeaks(audio.channels[lane], WIDTH);
    const mid = laneH * lane + laneH / 2;
    ctx.fillStyle = color;
    peaks.forEach((p, x) => {
      const top = mid - p.max * (laneH / 2 - 4);
      const bottom = mid - p.min * (laneH / 2 - 4);
      ctx.fillRect(x, top, 1, Math.max(1, bottom - top));
    });
    ctx.fillStyle = 'rgba(148,163,184,0.35)';
    ctx.fillRect(0, mid, WIDTH, 1);
  }
}

function drawSpectrogram(canvas: HTMLCanvasElement, audio: DecodedAudio, floorDb: number) {
  const ctx = canvas.getContext('2d')!;
  const cols = computeSpectrogram(mixToMono(audio.channels), 1024, 600);
  const img = ctx.createImageData(cols.length, 256);
  const bins = cols[0]?.length ?? 1;
  for (let x = 0; x < cols.length; x++) {
    for (let y = 0; y < 256; y++) {
      // Escala logarítmica de frequência (graves embaixo, com mais resolução).
      const frac = 1 - y / 255;
      const bin = Math.min(bins - 1, Math.floor((Math.pow(bins, frac) - 1) * 1));
      const db = cols[x][Math.max(1, bin)];
      const [r, g, b] = heat((db - floorDb) / -floorDb);
      const o = (y * cols.length + x) * 4;
      img.data[o] = r;
      img.data[o + 1] = g;
      img.data[o + 2] = b;
      img.data[o + 3] = 255;
    }
  }
  const tmp = document.createElement('canvas');
  tmp.width = cols.length;
  tmp.height = 256;
  tmp.getContext('2d')!.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(tmp, 0, 0, WIDTH, HEIGHT);
}

export default function AudioWaveform() {
  const [file, setFile] = useState<File | null>(null);
  const [audio, setAudio] = useState<DecodedAudio | null>(null);
  const [view, setView] = useState<View>('waveform');
  const [color, setColor] = useState('#6366f1');
  const [background, setBackground] = useState('#0f172a');
  const [floorDb, setFloorDb] = useState(-90);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioUrl = useMemo(() => (file && typeof URL !== 'undefined' ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
  }, [audioUrl]);

  const onFiles = async (files: File[]) => {
    setError(null);
    setLoading(true);
    try {
      const decoded = await decodeAudioFile(files[0]);
      setFile(files[0]);
      setAudio(decoded);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao ler o áudio.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !audio) return;
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    if (view === 'waveform') drawWaveform(canvas, audio, color, background);
    else drawSpectrogram(canvas, audio, floorDb);
  }, [audio, view, color, background, floorDb]);

  const download = async () => {
    if (!canvasRef.current || !file) return;
    downloadBlob(await canvasToBlob(canvasRef.current, 'image/png'), `${stripExtension(file.name)}-${view === 'waveform' ? 'onda' : 'espectrograma'}.png`);
  };

  return (
    <div className="space-y-4">
      <DropZone accept="audio/*,video/*" multiple={false} label="Arraste um áudio (MP3, WAV, OGG, M4A, FLAC…)" onFiles={onFiles} />
      <ErrorNote message={error} />
      {loading && <p className="text-sm text-slate-500">Decodificando áudio…</p>}

      {audio && (
        <>
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ChipGroup
                value={view}
                onChange={setView}
                options={[
                  { id: 'waveform', label: 'Forma de onda' },
                  { id: 'spectrogram', label: 'Espectrograma' },
                ]}
              />
              <span className="text-xs tabular-nums text-slate-500">
                {formatTimecode(audio.duration)} · {audio.sampleRate.toLocaleString(locale())} Hz · {audio.channels.length} canal(is)
              </span>
            </div>
            <canvas ref={canvasRef} className="mt-3 h-auto w-full rounded" />
            {audioUrl && <audio src={audioUrl} controls className="mt-3 w-full" />}
          </Panel>
          <Panel title="Aparência">
            <div className="grid gap-4 sm:grid-cols-3">
              {view === 'waveform' ? (
                <>
                  <ColorField label="Onda" value={color} onChange={setColor} />
                  <ColorField label="Fundo" value={background} onChange={setBackground} />
                </>
              ) : (
                <RangeField label="Piso de ruído" value={floorDb} onChange={setFloorDb} min={-140} max={-40} unit=" dB" />
              )}
            </div>
            <div className="mt-4">
              <DownloadButton onClick={download}>Baixar PNG</DownloadButton>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
