import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, ExternalLink, VideoOff } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { LivePreview, useDevices, useMediaStream } from '../../components/media-devices';
import { ActionButton, CopyButton, ErrorNote, Panel, SelectField } from '../../components/ui';
import { loadImageToCanvas } from '../../utils/canvas';
import { FORMAT_LABELS, decodeCanvas, hasNativeDetector, type DecodedCode } from '../../utils/qr-decode';
import { parseQrContent } from '../../utils/qr-read';

interface Result extends DecodedCode {
  id: number;
  source: string;
}

function ResultCard({ r }: { r: Result }) {
  const info = parseQrContent(r.text);
  const isQr = r.format === 'qr_code';
  return (
    <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span className="rounded bg-lime px-1.5 py-0.5 font-semibold text-ink">{isQr ? info.label : FORMAT_LABELS[r.format] ?? r.format}</span>
        <span>{FORMAT_LABELS[r.format] ?? r.format}</span>
        <span>· {r.source}</span>
        <span>· leitor {r.engine}</span>
      </div>
      {isQr ? (
        <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
          {info.fields.map(([k, v], i) => (
            <div key={i} className="contents">
              <dt className="text-slate-500">{k}</dt>
              <dd className="break-all">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-3 break-all font-mono text-lg">{r.text}</p>
      )}
      {isQr && info.warnings.length > 0 && (
        <ul className="mt-3 space-y-1">
          {info.warnings.map((w) => (
            <li key={w} className="flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {w}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <CopyButton text={r.text} label="Copiar conteúdo" />
        {isQr && info.action && (
          <a href={info.action.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-ink px-3 py-1.5 text-sm font-medium hover:bg-lime dark:border-slate-600 dark:hover:text-ink">
            <ExternalLink className="h-4 w-4" />
            {info.action.label}
          </a>
        )}
      </div>
      {isQr && info.kind !== 'text' && (
        <details className="mt-3 text-xs text-slate-500">
          <summary className="cursor-pointer">Texto bruto</summary>
          <pre className="mt-1 whitespace-pre-wrap break-all">{r.text}</pre>
        </details>
      )}
    </div>
  );
}

export default function QrReader() {
  const [results, setResults] = useState<Result[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [nativeOk, setNativeOk] = useState<boolean | null>(null);
  const [camId, setCamId] = useState('');
  const [scanning, setScanning] = useState(false);
  const { stream, error: camError, start, stop } = useMediaStream();
  const video = useRef<HTMLVideoElement | null>(null);
  const cams = useDevices('videoinput', stream);

  useEffect(() => {
    void hasNativeDetector().then(setNativeOk);
  }, []);

  const add = (found: DecodedCode[], source: string) => {
    setResults((list) => {
      const fresh = found.filter((f) => list[0]?.text !== f.text).map((f, i) => ({ ...f, source, id: Date.now() + i }));
      return [...fresh, ...list].slice(0, 30);
    });
  };

  const readFiles = async (files: File[], source = 'imagem') => {
    setError(null);
    for (const f of files) {
      try {
        const img = await loadImageToCanvas(f);
        const found = await decodeCanvas(img.canvas);
        if (found.length) add(found, `${source}: ${f.name}`);
        else setError(`Nenhum código encontrado em ${f.name}. Tente uma foto mais nítida, reta e com o código maior.`);
      } catch {
        setError(`Não foi possível abrir ${f.name}.`);
      }
    }
  };

  // Colar imagem (Ctrl+V) em qualquer lugar da ferramenta.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (files.length) void readFiles(files, 'colado');
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  // Leitura contínua da câmera até achar um código.
  useEffect(() => {
    if (!stream || !scanning) return;
    let stopped = false;
    const canvas = document.createElement('canvas');
    const tick = async () => {
      const v = video.current;
      if (stopped) return;
      if (v && v.videoWidth) {
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        canvas.getContext('2d', { willReadFrequently: true })!.drawImage(v, 0, 0);
        const found = await decodeCanvas(canvas, true).catch(() => []);
        if (found.length && !stopped) {
          add(found, 'câmera');
          navigator.vibrate?.(80);
          setScanning(false);
          return;
        }
      }
      if (!stopped) window.setTimeout(tick, 200);
    };
    void tick();
    return () => {
      stopped = true;
    };
  }, [stream, scanning]);

  const openCamera = async (id = camId) => {
    const s = await start(() => navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } }, audio: false }), 'a câmera');
    if (s) setScanning(true);
  };

  const closeCamera = () => {
    setScanning(false);
    stop();
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="De uma imagem">
          <DropZone accept="image/*" label="Arraste, escolha ou cole (Ctrl+V) uma imagem" hint="Print de tela, foto ou arquivo com QR Code ou código de barras" onFiles={(f) => void readFiles(f)} />
        </Panel>
        <Panel title="Pela câmera">
          {!stream ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <Camera className="h-8 w-8 text-slate-400" />
              <ActionButton icon={<Camera className="h-4 w-4" />} onClick={() => void openCamera()}>
                Ligar a câmera
              </ActionButton>
              <p className="text-xs text-slate-500">As imagens são analisadas no aparelho; nada é enviado.</p>
            </div>
          ) : (
            <>
              <div className="relative overflow-hidden rounded-lg bg-black">
                <LivePreview stream={stream} videoRef={video} className="block max-h-80 w-full object-contain" />
                <div className="pointer-events-none absolute inset-[18%] rounded-xl border-2 border-lime/80" />
                {!scanning && <div className="absolute inset-x-0 bottom-0 bg-black/60 p-2 text-center text-sm text-white">Código lido! Toque em “Ler outro” para continuar.</div>}
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                {!scanning && <ActionButton onClick={() => setScanning(true)}>Ler outro</ActionButton>}
                <ActionButton variant="secondary" icon={<VideoOff className="h-4 w-4" />} onClick={closeCamera}>
                  Desligar
                </ActionButton>
                {cams.length > 1 && (
                  <div className="w-48">
                    <SelectField label="Câmera" value={camId} onChange={(v) => { setCamId(v); void openCamera(v); }} options={[{ id: '', label: 'Traseira / padrão' }, ...cams.map((d, i) => ({ id: d.deviceId, label: d.label || `Câmera ${i + 1}` }))]} />
                  </div>
                )}
              </div>
            </>
          )}
          <ErrorNote message={camError} />
        </Panel>
      </div>
      <ErrorNote message={error} />
      {nativeOk === false && <p className="text-xs text-slate-500">Seu navegador não tem leitor nativo: usando o leitor embutido, que lê só QR Code (códigos de barras precisam de Chrome, Edge ou Android).</p>}
      {results.length > 0 && (
        <Panel title={`Lidos (${results.length})`}>
          <div className="space-y-3">
            {results.map((r) => (
              <ResultCard key={r.id} r={r} />
            ))}
          </div>
          <button type="button" onClick={() => setResults([])} className="mt-3 text-sm underline">
            Limpar histórico
          </button>
        </Panel>
      )}
    </div>
  );
}
