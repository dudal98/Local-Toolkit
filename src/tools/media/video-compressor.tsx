import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, ChipGroup, DownloadButton, ErrorNote, NumberField, Panel } from '../../components/ui';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import { formatTimecode } from '../../utils/media';
import { bytesToBlob, loadVideoElement, runFfmpegJob } from '../../utils/media-browser';
import { SIZE_PRESETS, buildCompressArgs, planCompression, shrinkPlan, type CompressPlan } from '../../utils/video-compress';

const HEIGHT_LIMITS = [
  { id: '0', label: 'Automática' },
  { id: '1080', label: 'Até 1080p' },
  { id: '720', label: 'Até 720p' },
  { id: '480', label: 'Até 480p' },
];

interface Info {
  duration: number;
  width: number;
  height: number;
}

export default function VideoCompressor() {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [preset, setPreset] = useState('10');
  const [customMB, setCustomMB] = useState(10);
  const [keepAudio, setKeepAudio] = useState(true);
  const [maxHeight, setMaxHeight] = useState('0');
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ blob: Blob; plan: CompressPlan; tries: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const targetMB = preset === 'custom' ? customMB : Number(preset);
  const plan = useMemo(
    () => (info ? planCompression({ durationSec: info.duration, targetMB, width: info.width, height: info.height, keepAudio, maxHeight: Number(maxHeight) }) : null),
    [info, targetMB, keepAudio, maxHeight],
  );
  const alreadySmall = file ? file.size <= targetMB * 1024 * 1024 : false;

  const onFiles = async (files: File[]) => {
    const f = files[0];
    setError(null);
    setResult(null);
    setInfo(null);
    setFile(f);
    setUrl(URL.createObjectURL(f));
    try {
      const { video, url: tmp } = await loadVideoElement(f);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      URL.revokeObjectURL(tmp);
      if (!duration) throw new Error('Não foi possível ler a duração do vídeo.');
      setInfo({ duration, width: video.videoWidth, height: video.videoHeight });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Vídeo inválido.');
    }
  };

  const run = async () => {
    if (!file || !plan) return;
    setError(null);
    setResult(null);
    const targetBytes = targetMB * 1024 * 1024;
    let current: CompressPlan | null = plan;
    let tries = 0;
    try {
      while (current && tries < 3) {
        tries++;
        setBusy(tries === 1 ? 'Carregando FFmpeg e comprimindo…' : `Ficou um pouco grande; tentativa ${tries} com menos qualidade…`);
        setProgress(0);
        const usePlan: CompressPlan = current;
        const out = await runFfmpegJob(file, file.name, 'mp4', (i, o) => buildCompressArgs(i, o, usePlan), setProgress);
        const blob = bytesToBlob(out, 'video/mp4');
        setResult({ blob, plan: usePlan, tries });
        current = shrinkPlan(usePlan, blob.size, targetBytes);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao comprimir.');
    } finally {
      setBusy(null);
    }
  };

  const fits = result ? result.blob.size <= targetMB * 1024 * 1024 : false;

  return (
    <div className="space-y-4">
      <DropZone accept="video/*" label="Arraste um vídeo (MP4, MOV, WebM…)" onFiles={onFiles} />
      <ErrorNote message={error} />

      {file && url && (
        <Panel title="Vídeo">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <video src={url} controls className="max-h-72 w-full rounded border border-ink bg-black" />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 self-start text-sm">
              <dt className="text-slate-500">Arquivo</dt>
              <dd className="truncate font-medium">{file.name}</dd>
              <dt className="text-slate-500">Tamanho</dt>
              <dd className="font-medium tabular-nums">{formatBytes(file.size)}</dd>
              {info && (
                <>
                  <dt className="text-slate-500">Duração</dt>
                  <dd className="font-medium tabular-nums">{formatTimecode(info.duration, false)}</dd>
                  <dt className="text-slate-500">Resolução</dt>
                  <dd className="font-medium tabular-nums">
                    {info.width}×{info.height}
                  </dd>
                </>
              )}
            </dl>
          </div>
        </Panel>
      )}

      <Panel title="Tamanho máximo">
        <div className="space-y-4">
          <ChipGroup value={preset} onChange={setPreset} options={[...SIZE_PRESETS.map((p) => ({ id: p.id, label: p.label })), { id: 'custom', label: 'Outro' }]} />
          <div className="grid gap-4 sm:grid-cols-3">
            {preset === 'custom' && <NumberField label="Tamanho (MB)" value={customMB} min={1} max={2000} onChange={setCustomMB} />}
            <div className="space-y-1.5">
              <span className="nb-label block text-xs">Resolução</span>
              <ChipGroup value={maxHeight} onChange={setMaxHeight} options={HEIGHT_LIMITS} />
            </div>
            <div className="flex items-end pb-2">
              <CheckboxField label="Manter o áudio" checked={keepAudio} onChange={setKeepAudio} />
            </div>
          </div>
          {plan && info && (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Plano: vídeo a <strong>{plan.videoKbps} kbps</strong>
              {plan.audioKbps ? `, áudio a ${plan.audioKbps} kbps` : ', sem áudio'}
              {plan.height ? `, reduzido para ${plan.height}p de altura` : ', resolução original'}. Resultado previsto: ~{formatBytes(plan.expectedBytes)}.
            </p>
          )}
          {plan?.tooSmall && (
            <p className="rounded border border-ink bg-amber-100 px-3 py-2 text-sm text-ink">
              O vídeo é longo demais para {targetMB} MB: vai ficar com qualidade muito baixa. Corte um trecho no Cortador de Vídeo ou escolha um tamanho maior.
            </p>
          )}
          {alreadySmall && <p className="text-sm text-emerald-700 dark:text-emerald-400">Este vídeo já tem menos de {targetMB} MB; não precisa comprimir.</p>}
          <div className="flex flex-wrap items-center gap-3">
            <ActionButton onClick={run} disabled={!plan || !!busy}>
              {busy ? 'Comprimindo…' : 'Comprimir'}
            </ActionButton>
            {busy && (
              <span className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> {busy} {Math.round(progress * 100)}%
              </span>
            )}
          </div>
        </div>
      </Panel>

      {result && file && (
        <Panel title="Resultado">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm">
              {formatBytes(file.size)} → <strong className={fits ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}>{formatBytes(result.blob.size)}</strong>
              {fits ? ` (cabe em ${targetMB} MB)` : ` (ainda acima de ${targetMB} MB; tente sem áudio ou com resolução menor)`}
            </span>
            <DownloadButton onClick={() => downloadBlob(result.blob, `${stripExtension(file.name)}-${targetMB}mb.mp4`)}>Baixar MP4</DownloadButton>
          </div>
        </Panel>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        A compressão usa FFmpeg em WebAssembly dentro do seu navegador; o vídeo não sai do seu computador. Vídeos longos podem levar vários minutos.
      </p>
    </div>
  );
}
