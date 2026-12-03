import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Pause, Play } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, DownloadButton, ErrorNote, Panel, NumberField, RangeField, SelectField } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { buildConvertArgs, computePeaks, editChannels, encodeWavPcm16, formatTimecode, mixToMono } from '../../utils/media';
import { bytesToBlob, decodeAudioFile, runFfmpegJob, type DecodedAudio } from '../../utils/media-browser';

type OutFormat = 'wav' | 'mp3';
const W = 1200;
const H = 160;

export default function AudioTrimmer() {
  const [file, setFile] = useState<File | null>(null);
  const [audio, setAudio] = useState<DecodedAudio | null>(null);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [fadeIn, setFadeIn] = useState(0);
  const [fadeOut, setFadeOut] = useState(0);
  const [gainDb, setGainDb] = useState(0);
  const [normalize, setNormalize] = useState(false);
  const [format, setFormat] = useState<OutFormat>('mp3');
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const dragRef = useRef<'start' | 'end' | null>(null);

  useEffect(() => () => {
    sourceRef.current?.stop();
    void ctxRef.current?.close();
  }, []);

  const onFiles = async (files: File[]) => {
    setError(null);
    stop();
    try {
      const decoded = await decodeAudioFile(files[0]);
      setFile(files[0]);
      setAudio(decoded);
      setStart(0);
      setEnd(decoded.duration);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao ler o áudio.');
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !audio) return;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, H);
    const peaks = computePeaks(mixToMono(audio.channels), W);
    const sx = (start / audio.duration) * W;
    const ex = (end / audio.duration) * W;
    peaks.forEach((p, x) => {
      ctx.fillStyle = x >= sx && x <= ex ? '#818cf8' : '#334155';
      const top = H / 2 - p.max * (H / 2 - 4);
      ctx.fillRect(x, top, 1, Math.max(1, (p.max - p.min) * (H / 2 - 4)));
    });
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(sx - 1, 0, 3, H);
    ctx.fillRect(ex - 1, 0, 3, H);
  }, [audio, start, end]);

  const timeAt = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!audio) return 0;
    const box = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(audio.duration, ((e.clientX - box.left) / box.width) * audio.duration));
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const t = timeAt(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = Math.abs(t - start) <= Math.abs(t - end) ? 'start' : 'end';
    if (dragRef.current === 'start') setStart(Math.min(t, end - 0.01));
    else setEnd(Math.max(t, start + 0.01));
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const t = timeAt(e);
    if (dragRef.current === 'start') setStart(Math.max(0, Math.min(t, end - 0.01)));
    else setEnd(Math.min(audio?.duration ?? t, Math.max(t, start + 0.01)));
  };

  const edited = () =>
    audio ? editChannels(audio.channels, audio.sampleRate, { start, end, fadeIn, fadeOut, gainDb, normalize }) : [];

  function stop() {
    sourceRef.current?.stop();
    sourceRef.current = null;
    setPlaying(false);
  }

  const play = () => {
    if (!audio) return;
    if (playing) return stop();
    const ctx = ctxRef.current ?? new AudioContext();
    ctxRef.current = ctx;
    const chans = edited();
    const buffer = ctx.createBuffer(chans.length, chans[0]?.length || 1, audio.sampleRate);
    chans.forEach((c, i) => buffer.getChannelData(i).set(c));
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.onended = () => setPlaying(false);
    src.start();
    sourceRef.current = src;
    setPlaying(true);
  };

  const exportAudio = async () => {
    if (!audio || !file) return;
    setError(null);
    try {
      setBusy('Processando…');
      const wav = encodeWavPcm16(edited(), audio.sampleRate);
      const base = `${stripExtension(file.name)}-cortado`;
      if (format === 'wav') {
        downloadBlob(bytesToBlob(wav, 'audio/wav'), `${base}.wav`);
      } else {
        setBusy('Carregando FFmpeg (WebAssembly)…');
        const mp3 = await runFfmpegJob(bytesToBlob(wav, 'audio/wav'), 'audio.wav', 'mp3', (i, o) => buildConvertArgs(i, o, { target: 'mp3', audioBitrateKbps: 192 }), (r) =>
          setBusy(`Codificando MP3… ${Math.round(r * 100)}%`),
        );
        downloadBlob(bytesToBlob(mp3, 'audio/mpeg'), `${base}.mp3`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao exportar.');
    } finally {
      setBusy(null);
    }
  };

  const selection = Math.max(0, end - start);

  return (
    <div className="space-y-4">
      <DropZone accept="audio/*,video/*" multiple={false} label="Arraste um áudio para cortar" onFiles={onFiles} />
      <ErrorNote message={error} />

      {audio && (
        <>
          <Panel title={`Seleção: ${formatTimecode(start)} → ${formatTimecode(end)} (${formatTimecode(selection)})`}>
            <canvas ref={canvasRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (dragRef.current = null)} className="h-auto w-full cursor-ew-resize touch-none rounded" />
            <p className="mt-1 text-xs text-slate-500">Clique ou arraste perto de uma das marcas laranja para mover o início ou o fim.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <NumberField label="Início (s)" value={Math.round(start * 100) / 100} min={0} step={0.01} onChange={(t) => setStart(Math.max(0, Math.min(t, end - 0.01)))} />
              <NumberField label="Fim (s)" value={Math.round(end * 100) / 100} min={0} step={0.01} onChange={(t) => setEnd(Math.min(audio.duration, Math.max(t, start + 0.01)))} />
              <div className="flex items-end">
                <ActionButton variant="secondary" icon={playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={play}>
                  {playing ? 'Parar' : 'Ouvir resultado'}
                </ActionButton>
              </div>
            </div>
          </Panel>

          <Panel title="Volume e transições">
            <div className="grid gap-4 sm:grid-cols-3">
              <RangeField label="Fade in" value={fadeIn} onChange={setFadeIn} min={0} max={Math.min(10, selection)} step={0.1} unit=" s" />
              <RangeField label="Fade out" value={fadeOut} onChange={setFadeOut} min={0} max={Math.min(10, selection)} step={0.1} unit=" s" />
              <div className="space-y-2">
                {!normalize && <RangeField label="Ganho" value={gainDb} onChange={setGainDb} min={-20} max={20} step={0.5} unit=" dB" />}
                <CheckboxField label="Normalizar para −1 dBFS" checked={normalize} onChange={setNormalize} />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div className="w-40">
                <SelectField
                  label="Formato"
                  value={format}
                  onChange={setFormat}
                  options={[
                    { id: 'mp3', label: 'MP3 (192 kbps)' },
                    { id: 'wav', label: 'WAV (sem perdas)' },
                  ]}
                />
              </div>
              <DownloadButton onClick={exportAudio} disabled={!!busy || selection <= 0}>
                {busy ?? 'Exportar'}
              </DownloadButton>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
