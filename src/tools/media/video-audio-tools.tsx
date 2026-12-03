import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, DownloadButton, ErrorNote, Panel, SelectField } from '../../components/ui';
import { loadFFmpeg, toUint8Array } from '../../utils/ffmpeg';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import { buildExtractAudioArgs, buildRemoveAudioArgs, buildReplaceAudioArgs, type AudioExtractFormat } from '../../utils/video-tools';

type Mode = 'remove' | 'extract' | 'replace';

export default function VideoAudioTools() {
  const [video, setVideo] = useState<File | null>(null);
  const [audio, setAudio] = useState<File | null>(null);
  const [mode, setMode] = useState<Mode>('remove');
  const [extractFmt, setExtractFmt] = useState<AudioExtractFormat>('mp3');
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; filename: string; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!video) return;
    if (mode === 'replace' && !audio) {
      setError('Selecione o arquivo de áudio para substituir a trilha.');
      return;
    }
    setBusy(true);
    setError(null);
    setProgress(0);
    if (result) URL.revokeObjectURL(result.url);
    setResult(null);

    try {
      const ffmpeg = await loadFFmpeg({
        onProgress: ({ progress: p }) => setProgress(Math.min(100, Math.round(p * 100))),
      });
      const vExt = video.name.split('.').pop() || 'mp4';
      const inVideo = `input.${vExt}`;
      await ffmpeg.writeFile(inVideo, await toUint8Array(video));

      const base = stripExtension(video.name);
      let outName = `${base}-sem-audio.mp4`;
      let mime = 'video/mp4';
      let args: string[];

      if (mode === 'remove') {
        args = buildRemoveAudioArgs(inVideo, 'out.mp4');
      } else if (mode === 'extract') {
        outName = `${base}.${extractFmt}`;
        mime = extractFmt === 'mp3' ? 'audio/mpeg' : extractFmt === 'wav' ? 'audio/wav' : 'audio/mp4';
        args = buildExtractAudioArgs(inVideo, `out.${extractFmt}`, extractFmt);
      } else {
        const aExt = audio!.name.split('.').pop() || 'mp3';
        await ffmpeg.writeFile(`audio.${aExt}`, await toUint8Array(audio!));
        outName = `${base}-novo-audio.mp4`;
        args = buildReplaceAudioArgs(inVideo, `audio.${aExt}`, 'out.mp4');
      }

      const outFile = mode === 'extract' ? `out.${extractFmt}` : 'out.mp4';
      await ffmpeg.exec(args);
      const data = await ffmpeg.readFile(outFile);
      const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
      const blob = new Blob([bytes.slice()], { type: mime });
      setResult({ blob, filename: outName, url: URL.createObjectURL(blob) });

      await ffmpeg.deleteFile(inVideo).catch(() => {});
      await ffmpeg.deleteFile(outFile).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao processar o vídeo no FFmpeg.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="video/*" multiple={false} label={video ? `Vídeo: ${video.name} (${formatBytes(video.size)})` : 'Arraste um vídeo (MP4, WebM, MOV…)'} onFiles={(f) => f[0] && setVideo(f[0])} />
      <ErrorNote message={error} />

      <Panel title="Operação de áudio">
        <div className="space-y-4">
          <ChipGroup
            value={mode}
            onChange={setMode}
            options={[
              { id: 'remove', label: 'Remover áudio (silenciar)' },
              { id: 'extract', label: 'Extrair apenas o áudio' },
              { id: 'replace', label: 'Trocar faixa de áudio' },
            ]}
          />

          {mode === 'extract' && (
            <div className="w-48">
              <SelectField
                label="Formato do áudio"
                value={extractFmt}
                onChange={setExtractFmt}
                options={[
                  { id: 'mp3', label: 'MP3' },
                  { id: 'wav', label: 'WAV (sem perda)' },
                  { id: 'm4a', label: 'M4A (AAC)' },
                ]}
              />
            </div>
          )}

          {mode === 'replace' && (
            <DropZone accept="audio/*" multiple={false} label={audio ? `Áudio: ${audio.name} (${formatBytes(audio.size)})` : 'Arraste o novo arquivo de áudio (MP3, WAV, M4A…)'} onFiles={(f) => f[0] && setAudio(f[0])} />
          )}

          <div className="flex flex-wrap items-center gap-3">
            <ActionButton onClick={run} disabled={!video || busy}>
              {busy ? `Processando${progress !== null ? ` (${progress}%)` : '…'}` : 'Processar vídeo'}
            </ActionButton>
            {mode !== 'extract' && <span className="text-xs text-slate-500">Copia o vídeo sem reencodar a imagem (rápido e sem perda).</span>}
          </div>
        </div>
      </Panel>

      {result && (
        <Panel title={`Pronto (${formatBytes(result.blob.size)})`}>
          <div className="space-y-3">
            {mode === 'extract' ? (
              <audio controls src={result.url} className="w-full" />
            ) : (
              <video controls src={result.url} className="max-h-96 w-full rounded-lg bg-black" />
            )}
            <DownloadButton onClick={() => downloadBlob(result.blob, result.filename)}>Baixar {result.filename}</DownloadButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
