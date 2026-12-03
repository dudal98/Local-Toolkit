import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { DENOISE_RATE, denoiseChannels, normalizePeak, resampleTo48k } from '../../utils/denoise';
import { downloadBlob, stripExtension } from '../../utils/file';
import { encodeWavPcm16, formatTimecode } from '../../utils/media';
import { bytesToBlob, decodeAudioFile, runFfmpegFiles, runFfmpegJob } from '../../utils/media-browser';

/** Decodifica pelo navegador; se não der, extrai o áudio com FFmpeg. */
async function readChannels(file: File, onStatus: (s: string) => void): Promise<Float32Array[]> {
  try {
    const a = await decodeAudioFile(file);
    return await resampleTo48k(a.channels, a.sampleRate);
  } catch {
    onStatus('Extraindo o áudio com FFmpeg…');
    const wav = await runFfmpegJob(file, file.name, 'wav', (i, o) => ['-i', i, '-vn', '-ar', String(DENOISE_RATE), '-c:a', 'pcm_s16le', '-y', o]);
    const a = await decodeAudioFile(bytesToBlob(wav, 'audio/wav'));
    return resampleTo48k(a.channels, a.sampleRate);
  }
}

export default function AudioDenoiser() {
  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [source, setSource] = useState<Float32Array[] | null>(null);
  const [strength, setStrength] = useState(100);
  const [gate, setGate] = useState(false);
  const [normalize, setNormalize] = useState(true);
  const [result, setResult] = useState<{ wav: Blob; url: string; voice: number; seconds: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (originalUrl) URL.revokeObjectURL(originalUrl);
  }, [originalUrl]);
  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);

  const isVideo = file?.type.startsWith('video/') ?? false;

  const onFiles = (files: File[]) => {
    const f = files[0];
    setFile(f);
    setOriginalUrl(URL.createObjectURL(f));
    setSource(null);
    setResult(null);
    setError(null);
  };

  const run = async () => {
    if (!file) return;
    setError(null);
    const t0 = performance.now();
    try {
      let channels = source;
      if (!channels) {
        setBusy('Lendo o áudio…');
        channels = await readChannels(file, setBusy);
        setSource(channels);
      }
      setBusy('Removendo o ruído…');
      // Deixa a mensagem aparecer antes do processamento, que ocupa o navegador.
      await new Promise((r) => setTimeout(r, 30));
      const out = await denoiseChannels(channels, { strength, gateSilence: gate });
      const final = normalize ? normalizePeak(out.channels) : out.channels;
      const wav = new Blob([encodeWavPcm16(final, DENOISE_RATE).slice()], { type: 'audio/wav' });
      setResult({ wav, url: URL.createObjectURL(wav), voice: out.voiceRatio, seconds: (performance.now() - t0) / 1000 });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível limpar o áudio.');
    } finally {
      setBusy(null);
    }
  };

  const base = file ? stripExtension(file.name) : 'audio';

  const exportMp3 = async () => {
    if (!result) return;
    setBusy('Gerando MP3…');
    try {
      const mp3 = await runFfmpegJob(result.wav, 'limpo.wav', 'mp3', (i, o) => ['-i', i, '-c:a', 'libmp3lame', '-b:a', '192k', '-y', o]);
      downloadBlob(bytesToBlob(mp3, 'audio/mpeg'), `${base}-sem-ruido.mp3`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar o MP3.');
    } finally {
      setBusy(null);
    }
  };

  const exportVideo = async () => {
    if (!result || !file) return;
    setBusy('Montando o vídeo com o áudio limpo…');
    try {
      const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
      const out = await runFfmpegFiles(
        [
          { name: `video.${ext}`, data: file },
          { name: 'limpo.wav', data: result.wav },
        ],
        'saida.mp4',
        ['-i', `video.${ext}`, '-i', 'limpo.wav', '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', '-y', 'saida.mp4'],
      );
      downloadBlob(bytesToBlob(out, 'video/mp4'), `${base}-sem-ruido.mp4`);
    } catch (e) {
      setError(e instanceof Error ? `${e.message} Se o vídeo não for MP4/MOV, converta antes no Conversor de Áudio & Vídeo.` : 'Falha ao montar o vídeo.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="audio/*,video/*" multiple={false} label={file ? `${file.name} · clique para trocar` : 'Arraste um áudio ou vídeo com chiado, vento, ventilador ou barulho de fundo'} onFiles={onFiles} />
      <ErrorNote message={error} />

      <Panel title="Ajustes">
        <div className="grid gap-4 md:grid-cols-3">
          <RangeField label="Intensidade" value={strength} onChange={setStrength} min={0} max={100} unit="%" />
          <div className="flex items-end pb-2">
            <CheckboxField label="Abaixar os trechos sem voz" checked={gate} onChange={setGate} />
          </div>
          <div className="flex items-end pb-2">
            <CheckboxField label="Ajustar o volume no máximo" checked={normalize} onChange={setNormalize} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ActionButton onClick={run} disabled={!file || !!busy}>
            {result ? 'Limpar de novo com estes ajustes' : 'Remover ruído'}
          </ActionButton>
          {busy && (
            <span className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> {busy}
            </span>
          )}
        </div>
      </Panel>

      {file && originalUrl && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Antes">
            {isVideo ? <video src={originalUrl} controls className="max-h-60 w-full rounded border border-ink bg-black" /> : <audio src={originalUrl} controls className="w-full" />}
          </Panel>
          <Panel title="Depois">
            {result ? (
              <>
                <audio src={result.url} controls className="w-full" />
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Feito em {formatTimecode(result.seconds, false)}. Voz detectada em {Math.round(result.voice * 100)}% do áudio.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <DownloadButton onClick={() => downloadBlob(result.wav, `${base}-sem-ruido.wav`)}>WAV</DownloadButton>
                  <DownloadButton onClick={exportMp3} disabled={!!busy}>
                    MP3
                  </DownloadButton>
                  {isVideo && (
                    <DownloadButton onClick={exportVideo} disabled={!!busy}>
                      Vídeo com áudio limpo
                    </DownloadButton>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">Clique em “Remover ruído”.</p>
            )}
          </Panel>
        </div>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Usa o RNNoise, uma rede neural pequena feita para voz, rodando no seu navegador: o arquivo não sai do seu computador. Funciona melhor em fala (aulas, reuniões,
        podcasts, áudios de WhatsApp); em música pode abafar os instrumentos.
      </p>
    </div>
  );
}
