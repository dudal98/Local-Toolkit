import { useEffect, useRef, useState } from 'react';
import { Circle, Pause, Play, Square, Trash2 } from 'lucide-react';
import { LivePreview, useDevices, useMediaStream } from '../../components/media-devices';
import { ActionButton, CheckboxField, ChipGroup, DownloadButton, ErrorNote, Panel, SelectField } from '../../components/ui';
import { downloadBlob, formatBytes } from '../../utils/file';
import { formatTimecode } from '../../utils/media';
import { AUDIO_MIME_CANDIDATES, VIDEO_MIME_CANDIDATES, extensionForMime, pickMimeType, recordingFileName } from '../../utils/recorder';

type Source = 'screen' | 'camera' | 'voice';

interface Take {
  id: number;
  url: string;
  blob: Blob;
  name: string;
  seconds: number;
  kind: 'video' | 'audio';
}

const SOURCES: ReadonlyArray<{ id: Source; label: string }> = [
  { id: 'screen', label: 'Tela' },
  { id: 'camera', label: 'Webcam' },
  { id: 'voice', label: 'Só voz' },
];

const QUALITY = [
  { id: '720', label: 'HD (720p)' },
  { id: '1080', label: 'Full HD (1080p)' },
  { id: '480', label: 'Leve (480p)' },
];

const supported = (m: string) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m);

export default function MediaRecorderTool() {
  const [source, setSource] = useState<Source>('screen');
  const [withMic, setWithMic] = useState(true);
  const [systemAudio, setSystemAudio] = useState(true);
  const [quality, setQuality] = useState('720');
  const [camId, setCamId] = useState('');
  const [micId, setMicId] = useState('');
  const [state, setState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [takes, setTakes] = useState<Take[]>([]);
  const { stream, error, setError, start, stop } = useMediaStream();
  const recorder = useRef<MediaRecorder | null>(null);
  const extra = useRef<{ close: () => void } | null>(null);
  const clock = useRef({ startedAt: 0, accumulated: 0 });
  const cams = useDevices('videoinput', stream);
  const mics = useDevices('audioinput', stream);

  useEffect(() => {
    if (state !== 'recording') return;
    const t = window.setInterval(() => setElapsed(clock.current.accumulated + (performance.now() - clock.current.startedAt) / 1000), 200);
    return () => window.clearInterval(t);
  }, [state]);

  useEffect(
    () => () => {
      extra.current?.close();
      setTakes((list) => {
        list.forEach((t) => URL.revokeObjectURL(t.url));
        return list;
      });
    },
    [],
  );

  const height = Number(quality);
  const micConstraint = (): MediaTrackConstraints | boolean => (micId ? { deviceId: { exact: micId }, echoCancellation: true, noiseSuppression: true } : { echoCancellation: true, noiseSuppression: true });

  /** Abre as fontes e devolve o stream que será gravado (tela + microfone viram uma faixa só). */
  const openSources = async (): Promise<MediaStream | null> => {
    extra.current?.close();
    extra.current = null;
    if (source === 'voice') return start(() => navigator.mediaDevices.getUserMedia({ audio: micConstraint() }), 'o microfone');
    if (source === 'camera') {
      return start(
        () =>
          navigator.mediaDevices.getUserMedia({
            video: { ...(camId ? { deviceId: { exact: camId } } : {}), height: { ideal: height } },
            audio: withMic ? micConstraint() : false,
          }),
        'a câmera',
      );
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError('Este navegador não permite gravar a tela (no celular, use a gravação de tela do próprio sistema).');
      return null;
    }
    return start(async () => {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: { height: { ideal: height }, frameRate: { ideal: 30 } }, audio: systemAudio });
      if (!withMic) return display;
      let mic: MediaStream;
      try {
        mic = await navigator.mediaDevices.getUserMedia({ audio: micConstraint() });
      } catch (e) {
        display.getTracks().forEach((t) => t.stop());
        throw e;
      }
      // Mistura áudio do sistema e microfone numa faixa só (MediaRecorder grava uma faixa de áudio).
      const ctx = new AudioContext();
      const dest = ctx.createMediaStreamDestination();
      for (const s of [display, mic]) if (s.getAudioTracks().length) ctx.createMediaStreamSource(s).connect(dest);
      extra.current = {
        close: () => {
          mic.getTracks().forEach((t) => t.stop());
          void ctx.close();
        },
      };
      return new MediaStream([...display.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    }, 'a captura de tela');
  };

  const finishTake = (chunks: Blob[], mime: string, kind: 'video' | 'audio') => {
    const blob = new Blob(chunks, { type: mime || chunks[0]?.type || (kind === 'audio' ? 'audio/webm' : 'video/webm') });
    const prefix = source === 'screen' ? 'gravacao-tela' : source === 'camera' ? 'gravacao-webcam' : 'gravacao-voz';
    const take: Take = { id: Date.now(), url: URL.createObjectURL(blob), blob, name: recordingFileName(prefix, new Date(), extensionForMime(blob.type, kind)), seconds: clock.current.accumulated, kind };
    setTakes((list) => [take, ...list]);
  };

  const record = async () => {
    setError(null);
    if (typeof MediaRecorder === 'undefined') {
      setError('Este navegador não grava mídia (MediaRecorder indisponível).');
      return;
    }
    const s = stream ?? (await openSources());
    if (!s) return;
    const kind = s.getVideoTracks().length ? 'video' : 'audio';
    const mime = pickMimeType(kind === 'video' ? VIDEO_MIME_CANDIDATES : AUDIO_MIME_CANDIDATES, supported);
    const rec = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: height >= 1080 ? 6_000_000 : height >= 720 ? 3_000_000 : 1_200_000, audioBitsPerSecond: 128_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      if (rec.state === 'inactive' && clock.current.startedAt) clock.current.accumulated += (performance.now() - clock.current.startedAt) / 1000;
      clock.current.startedAt = 0;
      finishTake(chunks, rec.mimeType || mime, kind);
      setState('idle');
      recorder.current = null;
      // Fecha câmera, microfone e compartilhamento de tela ao fim de cada gravação.
      extra.current?.close();
      extra.current = null;
      stop();
    };
    // Se o usuário parar o compartilhamento pelo navegador, encerra a gravação.
    s.getVideoTracks()[0]?.addEventListener('ended', () => rec.state !== 'inactive' && rec.stop());
    rec.start(1000);
    recorder.current = rec;
    clock.current = { startedAt: performance.now(), accumulated: 0 };
    setElapsed(0);
    setState('recording');
  };

  const pause = () => {
    const rec = recorder.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      clock.current.accumulated += (performance.now() - clock.current.startedAt) / 1000;
      clock.current.startedAt = 0;
      setState('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      clock.current.startedAt = performance.now();
      setState('recording');
    }
  };

  const finish = () => {
    const rec = recorder.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      clock.current.accumulated += (performance.now() - clock.current.startedAt) / 1000;
      clock.current.startedAt = 0;
    }
    rec.stop();
  };

  const remove = (id: number) =>
    setTakes((list) =>
      list.filter((t) => {
        if (t.id === id) URL.revokeObjectURL(t.url);
        return t.id !== id;
      }),
    );

  const busy = state !== 'idle';

  return (
    <div className="space-y-4">
      <Panel title="O que gravar">
        <ChipGroup value={source} onChange={(v) => { if (!busy) { stop(); setSource(v); } }} options={SOURCES} />
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {source !== 'voice' && <SelectField label="Qualidade" value={quality} onChange={setQuality} options={QUALITY} />}
          {source === 'camera' && cams.length > 1 && <SelectField label="Câmera" value={camId} onChange={setCamId} options={[{ id: '', label: 'Padrão' }, ...cams.map((d, i) => ({ id: d.deviceId, label: d.label || `Câmera ${i + 1}` }))]} />}
          {(source === 'voice' || withMic) && mics.length > 1 && <SelectField label="Microfone" value={micId} onChange={setMicId} options={[{ id: '', label: 'Padrão' }, ...mics.map((d, i) => ({ id: d.deviceId, label: d.label || `Microfone ${i + 1}` }))]} />}
          <div className="flex flex-col justify-end gap-2 pb-1">
            {source !== 'voice' && <CheckboxField label="Gravar o microfone junto" checked={withMic} onChange={setWithMic} />}
            {source === 'screen' && <CheckboxField label="Incluir o som da aba ou do sistema" checked={systemAudio} onChange={setSystemAudio} />}
          </div>
        </div>
        {source === 'screen' && <p className="mt-2 text-xs text-slate-500">O navegador vai perguntar o que compartilhar: a tela inteira, uma janela ou uma aba. O som do sistema só está disponível em alguns navegadores (no Chrome, ao compartilhar uma aba ou a tela no Windows).</p>}
      </Panel>
      <Panel>
        <div className="flex flex-wrap items-center gap-3">
          {!busy ? (
            <ActionButton icon={<Circle className="h-4 w-4 fill-red-500 text-red-500" />} onClick={record}>
              Começar a gravar
            </ActionButton>
          ) : (
            <>
              <ActionButton variant="secondary" icon={state === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />} onClick={pause}>
                {state === 'paused' ? 'Continuar' : 'Pausar'}
              </ActionButton>
              <ActionButton icon={<Square className="h-4 w-4" />} onClick={finish}>
                Parar e salvar
              </ActionButton>
            </>
          )}
          {busy && (
            <span className={`flex items-center gap-2 font-mono text-lg tabular-nums ${state === 'recording' ? 'text-red-600' : 'text-slate-500'}`}>
              <span className={`h-3 w-3 rounded-full ${state === 'recording' ? 'animate-pulse bg-red-600' : 'bg-slate-400'}`} />
              {formatTimecode(elapsed, false)}
              {state === 'paused' && <span className="text-sm">(pausado)</span>}
            </span>
          )}
        </div>
        <ErrorNote message={error} />
        {stream && stream.getVideoTracks().length > 0 && <LivePreview stream={stream} mirror={source === 'camera'} className="mt-4 max-h-[50vh] w-full rounded-lg bg-black object-contain" />}
        {stream && source === 'voice' && <p className="mt-4 text-sm text-slate-500">Gravando o microfone…</p>}
      </Panel>
      {takes.length > 0 && (
        <Panel title={`Gravações (${takes.length})`}>
          <div className="space-y-4">
            {takes.map((t) => (
              <div key={t.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                {t.kind === 'video' ? <video src={t.url} controls className="max-h-80 w-full rounded bg-black" /> : <audio src={t.url} controls className="w-full" />}
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                  <span className="font-medium">{t.name}</span>
                  <span className="text-slate-500">
                    {formatTimecode(t.seconds, false)} · {formatBytes(t.blob.size)}
                  </span>
                  <span className="flex-1" />
                  <DownloadButton onClick={() => downloadBlob(t.blob, t.name)}>Baixar</DownloadButton>
                  <button type="button" aria-label="Apagar gravação" onClick={() => remove(t.id)} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">As gravações ficam só na memória desta aba: baixe antes de fechar. Para converter WebM em MP4, use o Conversor de Mídia.</p>
        </Panel>
      )}
    </div>
  );
}
