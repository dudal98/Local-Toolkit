import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, NumberField, Panel, SelectField } from '../../components/ui';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import { MEDIA_TARGETS, buildConvertArgs, type MediaTargetFormat } from '../../utils/media';
import { bytesToBlob, runFfmpegJob } from '../../utils/media-browser';
import { t as tr } from '../../i18n';

interface Job {
  id: string;
  file: File;
  status: 'pending' | 'working' | 'done' | 'error';
  progress: number;
  output?: Blob;
  outputName?: string;
  error?: string;
}

export default function MediaConverter() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [target, setTarget] = useState<MediaTargetFormat>('mp3');
  const [bitrate, setBitrate] = useState(192);
  const [mono, setMono] = useState(false);
  const [maxWidth, setMaxWidth] = useState(1280);
  const [fps, setFps] = useState(12);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const meta = MEDIA_TARGETS.find((t) => t.id === target)!;
  const update = (id: string, patch: Partial<Job>) => setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));

  const addFiles = (files: File[]) =>
    setJobs((prev) => [...prev, ...files.map((file) => ({ id: `${file.name}-${Math.random().toString(36).slice(2)}`, file, status: 'pending' as const, progress: 0 }))]);

  const run = async () => {
    setRunning(true);
    setStatus('Carregando FFmpeg (WebAssembly, ~30 MB na primeira vez)…');
    for (const job of jobs) {
      if (job.status === 'done') continue;
      update(job.id, { status: 'working', progress: 0, error: undefined });
      try {
        const out = await runFfmpegJob(
          job.file,
          job.file.name,
          target,
          (i, o) =>
            buildConvertArgs(i, o, {
              target,
              audioBitrateKbps: bitrate,
              mono,
              maxWidth: meta.kind === 'video' ? maxWidth : undefined,
              fps: target === 'gif' ? fps : undefined,
            }),
          (r) => {
            setStatus(null);
            update(job.id, { progress: r });
          },
        );
        update(job.id, { status: 'done', progress: 1, output: bytesToBlob(out, meta.mime), outputName: `${stripExtension(job.file.name)}.${target}` });
      } catch (e) {
        update(job.id, { status: 'error', error: e instanceof Error ? e.message : 'Falha na conversão.' });
      }
    }
    setStatus(null);
    setRunning(false);
  };

  const lossy = ['mp3', 'ogg', 'm4a'].includes(target);

  return (
    <div className="space-y-4">
      <DropZone accept="audio/*,video/*" label="Arraste arquivos de áudio ou vídeo" onFiles={addFiles} />

      <Panel title="Saída">
        <div className="grid gap-4 sm:grid-cols-4">
          <SelectField
            label="Converter para"
            value={target}
            onChange={(v) => {
              setTarget(v);
              setJobs((prev) => prev.map((j) => ({ ...j, status: 'pending', output: undefined, progress: 0 })));
            }}
            options={MEDIA_TARGETS.map((t) => ({ id: t.id, label: `${t.label} · ${t.kind === 'audio' ? tr('áudio') : tr('vídeo')}` }))}
          />
          {lossy && <NumberField label="Bitrate (kbps)" value={bitrate} min={32} max={320} step={32} onChange={setBitrate} />}
          {meta.kind === 'audio' && (
            <div className="flex items-end pb-2">
              <CheckboxField label="Converter para mono" checked={mono} onChange={setMono} />
            </div>
          )}
          {meta.kind === 'video' && <NumberField label="Largura máxima (px)" value={maxWidth} min={120} max={3840} step={10} onChange={setMaxWidth} />}
          {target === 'gif' && <NumberField label="Quadros por segundo" value={fps} min={1} max={30} onChange={setFps} />}
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          A conversão usa FFmpeg em WebAssembly (single-thread) dentro do navegador. Vídeos longos podem demorar vários minutos.
        </p>
      </Panel>

      {jobs.length > 0 && (
        <Panel title={`${jobs.length} arquivo(s)`}>
          <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
            {jobs.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-200">{j.file.name}</span>
                <span className="text-xs tabular-nums text-slate-500">
                  {formatBytes(j.file.size)}
                  {j.output && ` → ${formatBytes(j.output.size)}`}
                </span>
                {j.status === 'working' && (
                  <span className="flex items-center gap-1 text-xs text-indigo-600">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> {Math.round(j.progress * 100)}%
                  </span>
                )}
                {j.status === 'error' && <span className="w-full text-xs text-red-600">{j.error}</span>}
                {j.status === 'done' && j.output && (
                  <button type="button" onClick={() => downloadBlob(j.output!, j.outputName!)} className="text-xs font-medium text-indigo-600 hover:underline">
                    Baixar
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <ActionButton onClick={run} disabled={running}>
              {running ? 'Convertendo…' : 'Converter'}
            </ActionButton>
            <ActionButton variant="secondary" onClick={() => setJobs([])} disabled={running}>
              Limpar
            </ActionButton>
            {status && <span className="text-xs text-slate-500">{status}</span>}
          </div>
        </Panel>
      )}
    </div>
  );
}
