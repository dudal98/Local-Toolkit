/** Escolhas de formato para gravações com MediaRecorder (puro, testável). */

export const VIDEO_MIME_CANDIDATES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a', 'video/mp4'];
export const AUDIO_MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'];

/** Primeiro formato que o navegador grava; '' deixa o navegador escolher. */
export function pickMimeType(candidates: readonly string[], isSupported: (mime: string) => boolean): string {
  return candidates.find((m) => isSupported(m)) ?? '';
}

export function extensionForMime(mime: string, kind: 'video' | 'audio'): string {
  const base = mime.split(';')[0].trim();
  if (base.endsWith('/mp4')) return kind === 'audio' ? 'm4a' : 'mp4';
  if (base.endsWith('/ogg')) return 'ogg';
  if (base.endsWith('/webm')) return 'webm';
  return kind === 'audio' ? 'webm' : 'webm';
}

/** Nome de arquivo com data e hora locais: gravacao-tela-2026-12-03-14h05m09s.webm */
export function recordingFileName(prefix: string, date: Date, ext: string): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${prefix}-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}-${p(date.getHours())}h${p(date.getMinutes())}m${p(date.getSeconds())}s.${ext}`;
}

/** Mensagem em português para erros de câmera, microfone e captura de tela. */
export function mediaErrorMessage(e: unknown, what = 'o dispositivo'): string {
  const name = e instanceof Error || (typeof e === 'object' && e && 'name' in e) ? String((e as { name: string }).name) : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return `Permissão negada para usar ${what}. Libere o acesso no ícone ao lado do endereço do site e tente de novo.`;
    case 'NotFoundError':
    case 'OverconstrainedError':
      return `Não encontrei ${what} neste aparelho.`;
    case 'NotReadableError':
    case 'AbortError':
      return `${what[0].toUpperCase()}${what.slice(1)} está em uso por outro programa ou falhou ao iniciar.`;
    case 'TypeError':
      return 'Este navegador não permite essa captura aqui (é preciso HTTPS ou localhost).';
    default:
      return e instanceof Error && e.message ? e.message : `Não foi possível acessar ${what}.`;
  }
}
