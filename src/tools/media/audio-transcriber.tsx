import { useEffect, useRef, useState } from 'react';
import { Loader2, Square } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, ChipGroup, CopyButton, ErrorNote, Panel, SelectField, downloadTextFile } from '../../components/ui';
import { formatBytes, stripExtension } from '../../utils/file';
import { formatTimecode } from '../../utils/media';
import { bytesToBlob, decodeAudioFile, runFfmpegJob } from '../../utils/media-browser';
import { LANGUAGES, WHISPER_MODELS, to16kMono, toPlainText, toSrt, toTimestampedText, toVtt, transcribe, type Segment, type WhisperModelId } from '../../utils/transcribe';

/** Decodifica pelo navegador; se não der (MKV, AVI, alguns MOV), extrai o áudio com FFmpeg. */
async function readSamples(file: File, onStatus: (s: string) => void): Promise<Float32Array> {
  try {
    const a = await decodeAudioFile(file);
    return await to16kMono(a.channels, a.sampleRate);
  } catch {
    onStatus('Extraindo o áudio com FFmpeg…');
    const wav = await runFfmpegJob(file, file.name, 'wav', (i, o) => ['-i', i, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-y', o]);
    const a = await decodeAudioFile(bytesToBlob(wav, 'audio/wav'));
    return to16kMono(a.channels, a.sampleRate);
  }
}

export default function AudioTranscriber() {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [model, setModel] = useState<WhisperModelId>(WHISPER_MODELS[0].id);
  const [language, setLanguage] = useState('portuguese');
  const [translate, setTranslate] = useState(false);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mediaRef = useRef<HTMLVideoElement & HTMLAudioElement>(null);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const onFiles = (files: File[]) => {
    const f = files[0];
    setFile(f);
    setUrl(URL.createObjectURL(f));
    setSegments([]);
    setError(null);
    setElapsed(null);
  };

  const run = async () => {
    if (!file) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setSegments([]);
    setElapsed(null);
    const t0 = performance.now();
    try {
      setStatus('Lendo o áudio…');
      const samples = await readSamples(file, setStatus);
      setStatus('Preparando a IA…');
      const result = await transcribe(samples, {
        model,
        language,
        translate,
        signal: controller.signal,
        onDownload: (p) => p.ratio < 1 && setStatus(`Baixando o modelo (só na primeira vez): ${Math.round(p.ratio * 100)}% de ${formatBytes(p.totalBytes)}`),
        onPartial: (segs, done, total) => {
          setSegments(segs);
          setProgress({ done, total });
          setStatus(`Transcrevendo… trecho ${Math.min(done + 1, total)} de ${total}`);
        },
      });
      setSegments(result);
      setElapsed((performance.now() - t0) / 1000);
      if (!result.length) setError('Nenhuma fala foi reconhecida. Confira o idioma ou tente o modelo mais preciso.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha na transcrição.');
    } finally {
      setStatus(null);
      setProgress(null);
      abortRef.current = null;
    }
  };

  const seek = (t: number) => {
    const m = mediaRef.current;
    if (!m) return;
    m.currentTime = t;
    void m.play().catch(() => undefined);
  };

  const base = file ? stripExtension(file.name) : 'transcricao';
  const isVideo = file?.type.startsWith('video/') ?? false;
  const busy = status !== null;

  return (
    <div className="space-y-4">
      <DropZone accept="audio/*,video/*" multiple={false} label={file ? `${file.name} · clique para trocar` : 'Arraste um áudio ou vídeo (MP3, M4A, WAV, OGG, MP4, MOV, WebM…)'} onFiles={onFiles} />
      <ErrorNote message={error} />

      {file && url && (
        <Panel title="Arquivo">
          {isVideo ? <video ref={mediaRef} src={url} controls className="max-h-72 w-full rounded border border-ink bg-black" /> : <audio ref={mediaRef} src={url} controls className="w-full" />}
        </Panel>
      )}

      <Panel title="Opções">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <span className="nb-label block text-xs">Modelo</span>
            <ChipGroup value={model} onChange={(v: WhisperModelId) => setModel(v)} options={WHISPER_MODELS.map((m) => ({ id: m.id, label: m.label }))} />
          </div>
          <SelectField label="Idioma falado" value={language} onChange={setLanguage} options={LANGUAGES} />
          <div className="flex items-end pb-2">
            <CheckboxField label="Traduzir para inglês" checked={translate} onChange={setTranslate} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {busy ? (
            <ActionButton variant="secondary" icon={<Square className="h-4 w-4" />} onClick={() => abortRef.current?.abort()}>
              Parar
            </ActionButton>
          ) : (
            <ActionButton onClick={run} disabled={!file}>
              Transcrever
            </ActionButton>
          )}
          {status && (
            <span className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> {status}
            </span>
          )}
        </div>
        {progress && progress.total > 0 && (
          <div className="mt-3 h-2 overflow-hidden rounded-full border border-ink bg-white dark:bg-slate-800">
            <div className="h-full bg-lime transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
        )}
      </Panel>

      {segments.length > 0 && (
        <Panel title={`Transcrição · ${segments.length} trecho(s)${elapsed ? ` · feita em ${formatTimecode(elapsed, false)}` : ''}`}>
          <div className="mb-3 flex flex-wrap gap-2">
            <CopyButton text={toPlainText(segments)} label="Copiar texto" />
            <ActionButton variant="secondary" onClick={() => downloadTextFile(toPlainText(segments), `${base}.txt`)}>
              TXT
            </ActionButton>
            <ActionButton variant="secondary" onClick={() => downloadTextFile(toTimestampedText(segments), `${base}-com-tempos.txt`)}>
              TXT com tempos
            </ActionButton>
            <ActionButton variant="secondary" onClick={() => downloadTextFile(toSrt(segments), `${base}.srt`, 'application/x-subrip')}>
              Legenda SRT
            </ActionButton>
            <ActionButton variant="secondary" onClick={() => downloadTextFile(toVtt(segments), `${base}.vtt`, 'text/vtt')}>
              Legenda VTT
            </ActionButton>
          </div>
          <ol className="max-h-[28rem] space-y-1 overflow-y-auto pr-1 text-sm">
            {segments.map((s, i) => (
              <li key={`${s.start}-${i}`} className="flex gap-3">
                <button type="button" onClick={() => seek(s.start)} className="shrink-0 font-mono text-xs text-slate-500 underline-offset-2 hover:underline" title="Ouvir deste ponto">
                  {formatTimecode(s.start, false)}
                </button>
                <span className="text-ink dark:text-slate-100">{s.text}</span>
              </li>
            ))}
          </ol>
        </Panel>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Usa o Whisper (IA de reconhecimento de fala) rodando no seu navegador. O modelo é baixado do próprio site uma vez e fica guardado; o áudio não sai do seu
        computador. Em computadores comuns, o modelo rápido leva mais ou menos o tempo do áudio.
      </p>
    </div>
  );
}
