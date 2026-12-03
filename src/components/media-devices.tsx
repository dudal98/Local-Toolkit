import { useCallback, useEffect, useRef, useState } from 'react';
import { mediaErrorMessage } from '../utils/recorder';

/** Liga e desliga um MediaStream (câmera, microfone ou tela) e libera tudo ao sair da ferramenta. */
export function useMediaStream() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<MediaStream | null>(null);

  const stop = useCallback(() => {
    ref.current?.getTracks().forEach((t) => t.stop());
    ref.current = null;
    setStream(null);
  }, []);

  const start = useCallback(
    async (get: () => Promise<MediaStream>, what: string) => {
      setError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
        setError('Este navegador não oferece acesso a câmera, microfone ou tela aqui (é preciso HTTPS ou localhost).');
        return null;
      }
      try {
        const s = await get();
        ref.current?.getTracks().forEach((t) => t.stop());
        ref.current = s;
        setStream(s);
        // Se o usuário encerrar pelo navegador (ex.: "Parar de compartilhar"), reflete aqui.
        s.getTracks().forEach((t) =>
          t.addEventListener('ended', () => {
            if (ref.current === s && s.getTracks().every((x) => x.readyState === 'ended')) {
              ref.current = null;
              setStream(null);
            }
          }),
        );
        return s;
      } catch (e) {
        setError(mediaErrorMessage(e, what));
        return null;
      }
    },
    [],
  );

  useEffect(() => () => ref.current?.getTracks().forEach((t) => t.stop()), []);

  return { stream, error, setError, start, stop };
}

/** Mostra um MediaStream ao vivo (sempre mudo, para não dar microfonia). */
export function LivePreview({ stream, mirror = false, className = '', videoRef }: { stream: MediaStream | null; mirror?: boolean; className?: string; videoRef?: React.MutableRefObject<HTMLVideoElement | null> }) {
  const own = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const v = own.current;
    if (!v) return;
    v.srcObject = stream;
    if (stream) void v.play().catch(() => undefined);
  }, [stream]);
  return (
    <video
      ref={(el) => {
        own.current = el;
        if (videoRef) videoRef.current = el;
      }}
      muted
      playsInline
      autoPlay
      className={`${mirror ? '-scale-x-100' : ''} ${className}`}
    />
  );
}

/** Lista câmeras ou microfones (os nomes só aparecem depois da primeira permissão). */
export function useDevices(kind: MediaDeviceKind, refreshKey: unknown) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    let cancelled = false;
    const load = () =>
      navigator.mediaDevices
        .enumerateDevices()
        .then((list) => !cancelled && setDevices(list.filter((d) => d.kind === kind && d.deviceId)))
        .catch(() => undefined);
    void load();
    navigator.mediaDevices.addEventListener?.('devicechange', load);
    return () => {
      cancelled = true;
      navigator.mediaDevices.removeEventListener?.('devicechange', load);
    };
  }, [kind, refreshKey]);
  return devices;
}
