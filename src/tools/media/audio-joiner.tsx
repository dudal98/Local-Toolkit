import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Pause, Play, X } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, DownloadButton, ErrorNote, Panel, RangeField, SelectField } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { buildConvertArgs, encodeWavPcm16, formatTimecode } from '../../utils/media';
import { bytesToBlob, decodeAudioFile, runFfmpegJob, type DecodedAudio } from '../../utils/media-browser';
import { concatClips } from '../../utils/audio-fx';
import { reorderList } from '../../utils/pdf';

interface Clip {
  id: number;
  file: File;
  audio: DecodedAudio;
}

type OutFormat = 'mp3' | 'wav';
type JoinMode = 'none' | 'gap' | 'crossfade';

export default function AudioJoiner() {
  const [clips, setClips] = useState<Clip[]>([]);
  const [mode, setMode] = useState<JoinMode>('none');
  const [seconds, setSeconds] = useState(1);
  const [format, setFormat] = useState<OutFormat>('mp3');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const idRef = useRef(0);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => () => {
    sourceRef.current?.stop();
    void ctxRef.current?.close();
  }, []);

  const onFiles = async (files: File[]) => {
    setError(null);
    const failed: string[] = [];
    setBusy('Lendo áudios…');
    for (const file of files) {
      try {
        const audio = await decodeAudioFile(file);
        idRef.current += 1;
        const clip = { id: idRef.current, file, audio };
        setClips((prev) => [...prev, clip]);
      } catch {
        failed.push(file.name);
      }
    }
    setBusy(null);
    if (failed.length) setError(`Não foi possível ler: ${failed.join(', ')}.`);
  };

  const joined = () =>
    concatClips(
      clips.map((c) => ({ channels: c.audio.channels, sampleRate: c.audio.sampleRate })),
      { gap: mode === 'gap' ? seconds : 0, crossfade: mode === 'crossfade' ? seconds : 0 },
    );

  const stop = () => {
    sourceRef.current?.stop();
    sourceRef.current = null;
    setPlaying(false);
  };

  const play = () => {
    if (playing) return stop();
    const { channels, sampleRate } = joined();
    if (!channels[0]?.length) return;
    const ctx = ctxRef.current ?? new AudioContext();
    ctxRef.current = ctx;
    const buffer = ctx.createBuffer(channels.length, channels[0].length, sampleRate);
    channels.forEach((c, i) => buffer.getChannelData(i).set(c));
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.onended = () => setPlaying(false);
    src.start();
    sourceRef.current = src;
    setPlaying(true);
  };

  const exportAudio = async () => {
    if (clips.length < 2) return;
    setError(null);
    try {
      setBusy('Juntando…');
      await new Promise((r) => setTimeout(r, 30));
      const { channels, sampleRate } = joined();
      const wav = encodeWavPcm16(channels, sampleRate);
      const base = `${stripExtension(clips[0].file.name)}-unido`;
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

  const totalSeconds = clips.reduce((s, c) => s + c.audio.duration, 0);
  const shortest = clips.length ? Math.min(...clips.map((c) => c.audio.duration)) : 0;
  const estimated = clips.length < 2 ? totalSeconds : mode === 'gap' ? totalSeconds + seconds * (clips.length - 1) : mode === 'crossfade' ? totalSeconds - Math.min(seconds, shortest / 2) * (clips.length - 1) : totalSeconds;

  return (
    <div className="space-y-4">
      <DropZone accept="audio/*,video/*" multiple label="Arraste dois ou mais áudios para juntar em um só" onFiles={onFiles} />
      <ErrorNote message={error} />

      {clips.length > 0 && (
        <Panel title={`Ordem (${clips.length} ${clips.length === 1 ? 'arquivo' : 'arquivos'})`}>
          <ul className="space-y-2">
            {clips.map((c, idx) => (
              <li key={c.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700">
                <span className="w-6 text-xs font-semibold tabular-nums text-slate-500">{idx + 1}.</span>
                <span className="min-w-0 flex-1 truncate text-sm text-slate-800 dark:text-slate-100">{c.file.name}</span>
                <span className="text-xs tabular-nums text-slate-500">
                  {formatTimecode(c.audio.duration, false)} · {c.audio.channels.length === 1 ? 'mono' : 'estéreo'} · {c.audio.sampleRate / 1000} kHz
                </span>
                <button type="button" aria-label={`Mover ${c.file.name} para cima`} disabled={idx === 0} onClick={() => setClips((p) => reorderList(p, idx, idx - 1))} className="rounded p-1 text-slate-500 disabled:opacity-30">
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button type="button" aria-label={`Mover ${c.file.name} para baixo`} disabled={idx === clips.length - 1} onClick={() => setClips((p) => reorderList(p, idx, idx + 1))} className="rounded p-1 text-slate-500 disabled:opacity-30">
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button type="button" aria-label={`Remover ${c.file.name}`} onClick={() => setClips((p) => p.filter((x) => x.id !== c.id))} className="rounded p-1 text-slate-500 hover:text-rose-600">
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {clips.length > 0 && (
        <Panel title="Transição e exportação">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Entre um arquivo e outro"
              value={mode}
              onChange={setMode}
              options={[
                { id: 'none', label: 'Emendar direto' },
                { id: 'gap', label: 'Inserir silêncio' },
                { id: 'crossfade', label: 'Crossfade (um some enquanto o outro entra)' },
              ]}
            />
            {mode !== 'none' && <RangeField label={mode === 'gap' ? 'Silêncio' : 'Duração do crossfade'} value={seconds} onChange={setSeconds} min={0.1} max={10} step={0.1} unit=" s" />}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Duração final estimada: {formatTimecode(Math.max(0, estimated), false)}. Arquivos com taxa de amostragem ou número de canais diferentes são convertidos para o maior.
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <ActionButton variant="secondary" icon={playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={play} disabled={clips.length < 2 || !!busy}>
              {playing ? 'Parar' : 'Ouvir resultado'}
            </ActionButton>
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
            <DownloadButton onClick={exportAudio} disabled={!!busy || clips.length < 2}>
              {busy ?? 'Juntar e baixar'}
            </DownloadButton>
          </div>
          {clips.length < 2 && <p className="mt-2 text-xs text-slate-500">Adicione pelo menos dois arquivos.</p>}
        </Panel>
      )}
    </div>
  );
}
