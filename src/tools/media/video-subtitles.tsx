import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField, SelectField, TextFileButton, downloadTextFile } from '../../components/ui';
import { DEFAULT_STYLE, buildConcatList, captionAt, drawCaption, parseSubtitles, splitForCaptions, type SubtitleStyle } from '../../utils/burn-subtitles';
import { canvasToBlob } from '../../utils/canvas';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import { formatTimecode, parseTimecode } from '../../utils/media';
import { bytesToBlob, loadVideoElement, runFfmpegFiles } from '../../utils/media-browser';
import { LANGUAGES, WHISPER_MODELS, readSpeechSamples, toSrt, transcribe, type Segment, type WhisperModelId } from '../../utils/transcribe';

const LOOKS: ReadonlyArray<{ id: SubtitleStyle['look']; label: string }> = [
  { id: 'outline', label: 'Contorno' },
  { id: 'box', label: 'Tarja' },
  { id: 'shadow', label: 'Sombra' },
];
const POSITIONS: ReadonlyArray<{ id: SubtitleStyle['position']; label: string }> = [
  { id: 'bottom', label: 'Embaixo' },
  { id: 'middle', label: 'No meio' },
  { id: 'top', label: 'Em cima' },
];

interface VideoInfo {
  width: number;
  height: number;
  duration: number;
}

export default function VideoSubtitles() {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [style, setStyle] = useState<SubtitleStyle>(DEFAULT_STYLE);
  const [model, setModel] = useState<WhisperModelId>(WHISPER_MODELS[0].id);
  const [language, setLanguage] = useState('portuguese');
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<Blob | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const set = <K extends keyof SubtitleStyle>(k: K, v: SubtitleStyle[K]) => setStyle((s) => ({ ...s, [k]: v }));

  // Prévia: desenha a legenda do instante atual por cima do vídeo, com o mesmo código da exportação.
  useEffect(() => {
    const video = videoRef.current;
    const canvas = overlayRef.current;
    if (!video || !canvas || !info) return;
    let raf = 0;
    const scale = Math.min(1, 960 / Math.max(info.width, info.height));
    canvas.width = Math.round(info.width * scale);
    canvas.height = Math.round(info.height * scale);
    const paint = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const seg = captionAt(segments, video.currentTime);
      if (seg) drawCaption(ctx, canvas.width, canvas.height, seg.text, style);
      raf = requestAnimationFrame(paint);
    };
    paint();
    return () => cancelAnimationFrame(raf);
  }, [segments, style, info]);

  const onFiles = async (files: File[]) => {
    const f = files[0];
    setFile(f);
    setUrl(URL.createObjectURL(f));
    setOutput(null);
    setError(null);
    setInfo(null);
    try {
      const { video, url: tmp } = await loadVideoElement(f);
      URL.revokeObjectURL(tmp);
      setInfo({ width: video.videoWidth, height: video.videoHeight, duration: Number.isFinite(video.duration) ? video.duration : 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Vídeo inválido.');
    }
  };

  const generate = async () => {
    if (!file) return;
    setError(null);
    setOutput(null);
    try {
      setBusy('Lendo o áudio…');
      const samples = await readSpeechSamples(file, setBusy);
      setBusy('Preparando a IA…');
      const result = await transcribe(samples, {
        model,
        language,
        translate: false,
        onDownload: (p) => p.ratio < 1 && setBusy(`Baixando o modelo (só na primeira vez): ${Math.round(p.ratio * 100)}% de ${formatBytes(p.totalBytes)}`),
        onPartial: (segs, done, total) => {
          setSegments(splitForCaptions(segs, style.lineChars));
          setBusy(`Transcrevendo… trecho ${Math.min(done + 1, total)} de ${total}`);
        },
      });
      setSegments(splitForCaptions(result, style.lineChars));
      if (!result.length) setError('Nenhuma fala foi reconhecida. Confira o idioma ou escreva as legendas à mão.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha na transcrição.');
    } finally {
      setBusy(null);
    }
  };

  const loadFile = (text: string) => {
    const parsed = parseSubtitles(text);
    if (!parsed.length) setError('Não encontrei legendas nesse arquivo (use SRT ou VTT).');
    else {
      setError(null);
      setSegments(parsed);
      setOutput(null);
    }
  };

  const updateSeg = (i: number, patch: Partial<Segment>) => setSegments((l) => l.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const addSeg = () => {
    const t = videoRef.current?.currentTime ?? 0;
    setSegments((l) => [...l, { start: t, end: t + 2, text: 'Nova legenda' }].sort((a, b) => a.start - b.start));
  };

  const burn = async () => {
    if (!file || !info) return;
    setError(null);
    setOutput(null);
    setBusy('Desenhando as legendas…');
    setProgress(0);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = info.width;
      canvas.height = info.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas indisponível.');
      const images: Array<{ name: string; data: Blob }> = [{ name: 'vazio.png', data: await canvasToBlob(canvas, 'image/png') }];
      for (let i = 0; i < segments.length; i++) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        drawCaption(ctx, canvas.width, canvas.height, segments[i].text, style);
        images.push({ name: `leg${i}.png`, data: await canvasToBlob(canvas, 'image/png') });
      }
      const list = buildConcatList(segments, info.duration);
      const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
      setBusy('Gravando o vídeo com as legendas (FFmpeg)…');
      const out = await runFfmpegFiles(
        [{ name: `video.${ext}`, data: file }, ...images, { name: 'lista.txt', data: list }],
        'saida.mp4',
        [
          '-i', `video.${ext}`,
          '-f', 'concat', '-safe', '0', '-i', 'lista.txt',
          '-filter_complex', '[0:v][1:v]overlay=0:0:format=auto,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p[v]',
          '-map', '[v]', '-map', '0:a?',
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
          '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-y', 'saida.mp4',
        ],
        setProgress,
      );
      setOutput(bytesToBlob(out, 'video/mp4'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gravar o vídeo.');
    } finally {
      setBusy(null);
    }
  };

  const base = file ? stripExtension(file.name) : 'video';

  return (
    <div className="space-y-4">
      <DropZone accept="video/*" multiple={false} label={file ? `${file.name} · clique para trocar` : 'Arraste o vídeo que vai ganhar legenda'} onFiles={onFiles} />
      <ErrorNote message={error} />
      {busy && (
        <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" /> {busy}
          {busy.startsWith('Gravando') && ` ${Math.round(progress * 100)}%`}
        </p>
      )}

      {file && url && info && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Panel title="Prévia">
            <div className="relative mx-auto w-fit max-w-full">
              <video ref={videoRef} src={url} controls className="block max-h-[60vh] max-w-full rounded border border-ink bg-black" />
              <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {info.width}×{info.height} · {formatTimecode(info.duration, false)}. A prévia mostra a legenda como ela vai ficar gravada.
            </p>
          </Panel>

          <Panel title="Estilo">
            <div className="space-y-3">
              <RangeField label="Tamanho da letra" value={style.size} onChange={(v) => set('size', v)} min={2.5} max={12} step={0.5} unit="%" />
              <RangeField label="Letras por linha" value={style.lineChars} onChange={(v) => set('lineChars', v)} min={12} max={60} />
              <ChipGroup value={style.look} onChange={(v) => set('look', v)} options={LOOKS} />
              <ChipGroup value={style.position} onChange={(v) => set('position', v)} options={POSITIONS} />
              <div className="grid gap-3 sm:grid-cols-3">
                <ColorField label="Cor do texto" value={style.color} onChange={(v) => set('color', v)} />
                <div className="flex items-end pb-2">
                  <CheckboxField label="Negrito" checked={style.bold} onChange={(v) => set('bold', v)} />
                </div>
                <div className="flex items-end pb-2">
                  <CheckboxField label="Tudo maiúsculo" checked={style.uppercase} onChange={(v) => set('uppercase', v)} />
                </div>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {file && info && (
        <Panel title="Legendas">
          <div className="grid gap-4 md:grid-cols-[auto_minmax(0,14rem)_auto] md:items-end">
            <div className="space-y-1.5">
              <span className="nb-label block text-xs">Gerar com IA (Whisper)</span>
              <ChipGroup value={model} onChange={(v: WhisperModelId) => setModel(v)} options={WHISPER_MODELS.map((m) => ({ id: m.id, label: m.label }))} />
            </div>
            <SelectField label="Idioma falado" value={language} onChange={setLanguage} options={LANGUAGES} />
            <ActionButton onClick={generate} disabled={!!busy}>
              Gerar legendas
            </ActionButton>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <TextFileButton accept=".srt,.vtt,text/vtt" label="Abrir SRT/VTT" onText={loadFile} />
            <ActionButton variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={addSeg}>
              Adicionar no tempo atual
            </ActionButton>
            {segments.length > 0 && (
              <ActionButton variant="secondary" onClick={() => setSegments((l) => splitForCaptions(l, style.lineChars))}>
                Quebrar em legendas curtas
              </ActionButton>
            )}
          </div>

          {segments.length > 0 && (
            <ol className="mt-4 max-h-[26rem] space-y-2 overflow-y-auto pr-1">
              {segments.map((s, i) => (
                <li key={i} className="grid gap-2 rounded border border-ink p-2 sm:grid-cols-[7rem_7rem_minmax(0,1fr)_auto] sm:items-start">
                  {(['start', 'end'] as const).map((k) => (
                    <input
                      key={k}
                      defaultValue={formatTimecode(s[k])}
                      onBlur={(e) => {
                        const t = parseTimecode(e.target.value);
                        if (t !== null) updateSeg(i, { [k]: t });
                        else e.target.value = formatTimecode(s[k]);
                      }}
                      onFocus={() => k === 'start' && videoRef.current && (videoRef.current.currentTime = s.start + 0.01)}
                      aria-label={k === 'start' ? 'Início' : 'Fim'}
                      className="rounded border border-ink bg-white px-2 py-1 font-mono text-xs dark:bg-slate-900"
                    />
                  ))}
                  <textarea
                    value={s.text}
                    onChange={(e) => updateSeg(i, { text: e.target.value })}
                    onFocus={() => videoRef.current && (videoRef.current.currentTime = s.start + 0.01)}
                    rows={2}
                    aria-label={`Texto da legenda ${i + 1}`}
                    className="nb-prose w-full rounded border border-ink bg-white px-2 py-1 text-sm dark:bg-slate-900"
                  />
                  <button type="button" aria-label="Apagar legenda" onClick={() => setSegments((l) => l.filter((_, k) => k !== i))} className="p-1 text-slate-500 hover:text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      )}

      {file && info && segments.length > 0 && (
        <Panel title="Gravar">
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton onClick={burn} disabled={!!busy}>
              Gravar legendas no vídeo
            </ActionButton>
            <ActionButton variant="secondary" onClick={() => downloadTextFile(toSrt(segments), `${base}.srt`, 'application/x-subrip')}>
              Baixar só o SRT
            </ActionButton>
            {output && (
              <DownloadButton onClick={() => downloadBlob(output, `${base}-legendado.mp4`)}>
                Baixar MP4 legendado ({formatBytes(output.size)})
              </DownloadButton>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">O vídeo é recodificado no seu navegador com FFmpeg; vídeos longos ou em 4K podem levar vários minutos.</p>
        </Panel>
      )}
    </div>
  );
}
