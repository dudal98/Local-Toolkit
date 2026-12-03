import { useEffect, useRef, useState } from 'react';
import { Camera, Trash2, VideoOff } from 'lucide-react';
import { LivePreview, useDevices, useMediaStream } from '../../components/media-devices';
import { ActionButton, CheckboxField, ChipGroup, DownloadButton, ErrorNote, Panel, SelectField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d } from '../../utils/canvas';
import { downloadAsZip, downloadBlob } from '../../utils/file';
import { recordingFileName } from '../../utils/recorder';

type Format = 'image/png' | 'image/jpeg';

const FILTERS = [
  { id: 'none', label: 'Original' },
  { id: 'grayscale(1)', label: 'Preto e branco' },
  { id: 'sepia(0.9)', label: 'Sépia' },
  { id: 'contrast(1.4) saturate(1.3)', label: 'Vívido' },
  { id: 'brightness(1.15) contrast(0.9)', label: 'Suave' },
];

const RESOLUTIONS = [
  { id: '720', label: 'HD (1280×720)' },
  { id: '1080', label: 'Full HD (1920×1080)' },
  { id: '2160', label: '4K, se a câmera suportar' },
];

interface Shot {
  id: number;
  url: string;
  blob: Blob;
  name: string;
  width: number;
  height: number;
}

export default function WebcamPhoto() {
  const { stream, error, start, stop } = useMediaStream();
  const [camId, setCamId] = useState('');
  const [resolution, setResolution] = useState('1080');
  const [mirror, setMirror] = useState(true);
  const [grid, setGrid] = useState(false);
  const [filter, setFilter] = useState('none');
  const [delay, setDelay] = useState<'0' | '3' | '5' | '10'>('0');
  const [format, setFormat] = useState<Format>('image/jpeg');
  const [countdown, setCountdown] = useState(0);
  const [flash, setFlash] = useState(false);
  const [shots, setShots] = useState<Shot[]>([]);
  const video = useRef<HTMLVideoElement | null>(null);
  const cams = useDevices('videoinput', stream);

  const open = (id = camId) =>
    start(() => navigator.mediaDevices.getUserMedia({ video: { ...(id ? { deviceId: { exact: id } } : { facingMode: 'user' }), width: { ideal: (Number(resolution) * 16) / 9 }, height: { ideal: Number(resolution) } }, audio: false }), 'a câmera');

  useEffect(() => {
    if (stream) void open();
    // Reabre com a nova câmera ou resolução.
  }, [camId, resolution]);

  // Prévia com o mesmo filtro que vai na foto.
  useEffect(() => {
    if (video.current) video.current.style.filter = filter === 'none' ? '' : filter;
  }, [filter, stream]);

  useEffect(
    () => () =>
      setShots((list) => {
        list.forEach((s) => URL.revokeObjectURL(s.url));
        return list;
      }),
    [],
  );

  const capture = async () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = createCanvas(v.videoWidth, v.videoHeight);
    const ctx = get2d(c);
    if (filter !== 'none') ctx.filter = filter;
    if (mirror) {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 150);
    const blob = await canvasToBlob(c, format, 0.92);
    const name = recordingFileName('foto-webcam', new Date(), format === 'image/png' ? 'png' : 'jpg');
    setShots((list) => [{ id: Date.now(), url: URL.createObjectURL(blob), blob, name, width: c.width, height: c.height }, ...list]);
  };

  const shoot = () => {
    const secs = Number(delay);
    if (!secs) return void capture();
    setCountdown(secs);
    let left = secs;
    const t = window.setInterval(() => {
      left -= 1;
      setCountdown(left);
      if (left <= 0) {
        window.clearInterval(t);
        void capture();
      }
    }, 1000);
  };

  const remove = (id: number) =>
    setShots((list) =>
      list.filter((s) => {
        if (s.id === id) URL.revokeObjectURL(s.url);
        return s.id !== id;
      }),
    );

  return (
    <div className="space-y-4">
      <Panel>
        {!stream ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <Camera className="h-10 w-10 text-slate-400" />
            <p className="text-sm text-slate-600 dark:text-slate-300">A imagem da câmera fica só no seu navegador: nada é enviado.</p>
            <ActionButton icon={<Camera className="h-4 w-4" />} onClick={() => void open()}>
              Ligar a câmera
            </ActionButton>
          </div>
        ) : (
          <>
            <div className="relative mx-auto max-w-3xl overflow-hidden rounded-lg bg-black">
              <LivePreview stream={stream} mirror={mirror} videoRef={video} className="block w-full" />
              {grid && (
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({ length: 9 }, (_, i) => (
                    <span key={i} className="border border-white/30" />
                  ))}
                </div>
              )}
              {countdown > 0 && <div className="absolute inset-0 flex items-center justify-center text-8xl font-bold text-white drop-shadow-lg">{countdown}</div>}
              {flash && <div className="absolute inset-0 bg-white/80" />}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <ActionButton icon={<Camera className="h-4 w-4" />} onClick={shoot} disabled={countdown > 0}>
                {countdown > 0 ? `Foto em ${countdown}…` : 'Tirar foto'}
              </ActionButton>
              <ActionButton variant="secondary" icon={<VideoOff className="h-4 w-4" />} onClick={stop}>
                Desligar câmera
              </ActionButton>
            </div>
          </>
        )}
        <ErrorNote message={error} />
      </Panel>
      <Panel title="Ajustes">
        <div className="grid gap-3 sm:grid-cols-3">
          {cams.length > 1 && <SelectField label="Câmera" value={camId} onChange={setCamId} options={[{ id: '', label: 'Padrão' }, ...cams.map((d, i) => ({ id: d.deviceId, label: d.label || `Câmera ${i + 1}` }))]} />}
          <SelectField label="Resolução" value={resolution} onChange={setResolution} options={RESOLUTIONS} />
          <SelectField label="Filtro" value={filter} onChange={setFilter} options={FILTERS} />
          <SelectField label="Formato" value={format} onChange={setFormat} options={[{ id: 'image/jpeg', label: 'JPG (menor)' }, { id: 'image/png', label: 'PNG (sem perdas)' }]} />
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Temporizador</span>
            <ChipGroup value={delay} onChange={setDelay} options={[{ id: '0', label: 'Sem' }, { id: '3', label: '3 s' }, { id: '5', label: '5 s' }, { id: '10', label: '10 s' }]} />
          </div>
          <div className="flex flex-col justify-end gap-2 pb-1">
            <CheckboxField label="Espelhar (como um espelho)" checked={mirror} onChange={setMirror} />
            <CheckboxField label="Grade (regra dos terços)" checked={grid} onChange={setGrid} />
          </div>
        </div>
      </Panel>
      {shots.length > 0 && (
        <Panel title={`Fotos (${shots.length})`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {shots.map((s) => (
              <figure key={s.id} className="group relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                <img src={s.url} alt={s.name} className="aspect-video w-full object-cover" />
                <figcaption className="flex items-center justify-between gap-1 p-1.5 text-xs">
                  <span className="text-slate-500">
                    {s.width}×{s.height}
                  </span>
                  <span className="flex gap-1">
                    <button type="button" onClick={() => downloadBlob(s.blob, s.name)} className="rounded px-1.5 py-0.5 underline">
                      Baixar
                    </button>
                    <button type="button" aria-label="Apagar foto" onClick={() => remove(s.id)} className="rounded p-0.5 text-slate-500 hover:text-red-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
          {shots.length > 1 && (
            <div className="mt-3">
              <DownloadButton onClick={() => void downloadAsZip(shots.map((s) => ({ name: s.name, data: s.blob })), 'fotos-webcam.zip')}>Baixar todas (.zip)</DownloadButton>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
