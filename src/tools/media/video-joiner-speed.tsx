import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, ChipGroup, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { loadFFmpeg, toUint8Array } from '../../utils/ffmpeg';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import { buildConcatList, buildVideoSpeedArgs } from '../../utils/video-tools';

type Mode = 'join' | 'speed';

export default function VideoJoinerSpeed() {
  const [mode, setMode] = useState<Mode>('join');
  const [files, setFiles] = useState<File[]>([]);
  const [speed, setSpeed] = useState(2);
  const [reverse, setReverse] = useState(false);
  const [mute, setMute] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (files.length === 0) return;
    if (mode === 'join' && files.length < 2) {
      setError('Adicione pelo menos 2 vídeos para juntar.');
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

      if (mode === 'join') {
        const names: string[] = [];
        for (let i = 0; i < files.length; i++) {
          const ext = files[i].name.split('.').pop() || 'mp4';
          const name = `part${i}.${ext}`;
          await ffmpeg.writeFile(name, await toUint8Array(files[i]));
          names.push(name);
        }
        await ffmpeg.writeFile('list.txt', new TextEncoder().encode(buildConcatList(names)));
        await ffmpeg.exec(['-f', 'concat', '-safe', '0', '-i', 'list.txt', '-c', 'copy', '-movflags', '+faststart', 'joined.mp4']);
        const data = await ffmpeg.readFile('joined.mp4');
        const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
        const blob = new Blob([bytes.slice()], { type: 'video/mp4' });
        setResult({ blob, filename: 'videos-juntos.mp4', url: URL.createObjectURL(blob) });
        for (const n of [...names, 'list.txt', 'joined.mp4']) await ffmpeg.deleteFile(n).catch(() => {});
      } else {
        const f = files[0];
        const ext = f.name.split('.').pop() || 'mp4';
        const inName = `in.${ext}`;
        await ffmpeg.writeFile(inName, await toUint8Array(f));
        await ffmpeg.exec(buildVideoSpeedArgs(inName, 'speed.mp4', speed, reverse, mute));
        const data = await ffmpeg.readFile('speed.mp4');
        const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
        const blob = new Blob([bytes.slice()], { type: 'video/mp4' });
        setResult({ blob, filename: `${stripExtension(f.name)}-${speed}x${reverse ? '-reverso' : ''}.mp4`, url: URL.createObjectURL(blob) });
        await ffmpeg.deleteFile(inName).catch(() => {});
        await ffmpeg.deleteFile('speed.mp4').catch(() => {});
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao processar o vídeo. Para juntar sem reencodar, use vídeos com a mesma resolução e codec.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
        }}
        options={[
          { id: 'join', label: 'Juntar vídeos (concatenar)' },
          { id: 'speed', label: 'Alterar velocidade / Reverso' },
        ]}
      />

      <DropZone
        accept="video/*"
        multiple={mode === 'join'}
        label={mode === 'join' ? 'Arraste os vídeos na ordem em que devem aparecer' : 'Arraste o vídeo para acelerar, desacelerar ou inverter'}
        onFiles={(f) => setFiles((p) => (mode === 'join' ? [...p, ...f] : f.slice(0, 1)))}
      />
      <ErrorNote message={error} />

      {files.length > 0 && (
        <Panel title={mode === 'join' ? `Fila (${files.length} vídeos)` : files[0].name}>
          <div className="space-y-4">
            {mode === 'join' ? (
              <ul className="space-y-1 text-sm">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 dark:border-slate-800">
                    <span>
                      {i + 1}. {f.name} ({formatBytes(f.size)})
                    </span>
                    <button type="button" onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))} className="text-xs text-red-600 hover:underline">
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="space-y-3">
                <RangeField label="Velocidade" value={speed} min={0.25} max={4} step={0.25} unit="×" onChange={setSpeed} />
                <div className="flex flex-wrap gap-4">
                  <CheckboxField label="Reproduzir de trás para frente (reverso)" checked={reverse} onChange={setReverse} />
                  <CheckboxField label="Remover áudio" checked={mute} onChange={setMute} />
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <ActionButton onClick={run} disabled={busy}>
                {busy ? `Processando${progress !== null ? ` (${progress}%)` : '…'}` : mode === 'join' ? 'Juntar vídeos' : 'Aplicar ao vídeo'}
              </ActionButton>
              <ActionButton variant="secondary" onClick={() => setFiles([])} icon={<Trash2 className="h-4 w-4" />}>
                Limpar
              </ActionButton>
            </div>
          </div>
        </Panel>
      )}

      {result && (
        <Panel title={`Resultado (${formatBytes(result.blob.size)})`}>
          <div className="space-y-3">
            <video controls src={result.url} className="max-h-96 w-full rounded-lg bg-black" />
            <DownloadButton onClick={() => downloadBlob(result.blob, result.filename)}>Baixar {result.filename}</DownloadButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
