/**
 * Compressão de vídeo para caber num tamanho máximo (Discord, WhatsApp, e-mail).
 * A conta é simples: bits disponíveis ÷ duração = bitrate. A resolução cai
 * junto com o bitrate para o vídeo não virar um borrão de blocos.
 */

export interface SizePreset {
  id: string;
  label: string;
  mb: number;
}

export const SIZE_PRESETS: readonly SizePreset[] = [
  { id: '8', label: '8 MB', mb: 8 },
  { id: '10', label: 'Discord (10 MB)', mb: 10 },
  { id: '16', label: 'WhatsApp (16 MB)', mb: 16 },
  { id: '25', label: 'E-mail (25 MB)', mb: 25 },
  { id: '50', label: '50 MB', mb: 50 },
];

/** Parte do arquivo que vai para o "envelope" MP4 e para a margem de segurança. */
const OVERHEAD = 0.05;
const MIN_VIDEO_KBPS = 60;

export interface CompressInput {
  durationSec: number;
  targetMB: number;
  width: number;
  height: number;
  keepAudio: boolean;
  /** Altura máxima escolhida pelo usuário (0 = automática). */
  maxHeight?: number;
}

export interface CompressPlan {
  videoKbps: number;
  audioKbps: number;
  /** Altura de saída (par); 0 = manter a original. */
  height: number;
  /** Tamanho esperado em bytes. */
  expectedBytes: number;
  /** O alvo é pequeno demais para a duração: vai ficar muito ruim ou não cabe. */
  tooSmall: boolean;
}

/** Bitrate de áudio em função do espaço total disponível. */
export function pickAudioKbps(totalKbps: number, keepAudio: boolean): number {
  if (!keepAudio) return 0;
  if (totalKbps >= 1500) return 128;
  if (totalKbps >= 600) return 96;
  if (totalKbps >= 250) return 64;
  return 32;
}

/** Altura sugerida para um bitrate de vídeo (H.264). */
export function heightForBitrate(videoKbps: number): number {
  if (videoKbps >= 4000) return 1080;
  if (videoKbps >= 1800) return 1080;
  if (videoKbps >= 900) return 720;
  if (videoKbps >= 450) return 480;
  if (videoKbps >= 220) return 360;
  return 240;
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export function planCompression(i: CompressInput): CompressPlan {
  const duration = Math.max(0.1, i.durationSec);
  const bytes = i.targetMB * 1024 * 1024 * (1 - OVERHEAD);
  const totalKbps = (bytes * 8) / 1000 / duration;
  const audioKbps = pickAudioKbps(totalKbps, i.keepAudio);
  const rawVideo = Math.floor(totalKbps - audioKbps);
  const tooSmall = rawVideo < MIN_VIDEO_KBPS;
  const videoKbps = Math.max(MIN_VIDEO_KBPS, rawVideo);

  const srcH = Math.min(i.width, i.height) > 0 ? i.height : 0;
  let height = heightForBitrate(videoKbps);
  // Vídeo em pé (9:16): a "altura" que importa para a qualidade é o lado menor.
  const portrait = i.width > 0 && i.height > i.width;
  const shortSide = portrait ? i.width : i.height;
  if (i.maxHeight) height = Math.min(height, i.maxHeight);
  let outH = 0;
  if (srcH > 0 && shortSide > height) {
    outH = portrait ? even((i.height * height) / i.width) : even(height);
  }

  return {
    videoKbps,
    audioKbps,
    height: outH,
    expectedBytes: Math.round(((videoKbps + audioKbps) * 1000 * duration) / 8 / (1 - OVERHEAD / 2)),
    tooSmall,
  };
}

/** Argumentos do FFmpeg para uma passada com bitrate médio limitado. */
export function buildCompressArgs(input: string, output: string, plan: CompressPlan): string[] {
  const v = plan.videoKbps;
  const args = ['-i', input, '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', `${v}k`, '-maxrate', `${Math.round(v * 1.3)}k`, '-bufsize', `${v * 2}k`, '-pix_fmt', 'yuv420p'];
  if (plan.height) args.push('-vf', `scale=-2:${plan.height}`);
  if (plan.audioKbps) args.push('-c:a', 'aac', '-b:a', `${plan.audioKbps}k`, '-ac', plan.audioKbps <= 64 ? '1' : '2');
  else args.push('-an');
  args.push('-movflags', '+faststart', '-y', output);
  return args;
}

/**
 * Se a primeira tentativa passou do alvo, reduz o bitrate na proporção do excesso
 * (com folga extra). Devolve null se não dá mais para reduzir.
 */
export function shrinkPlan(plan: CompressPlan, actualBytes: number, targetBytes: number): CompressPlan | null {
  if (actualBytes <= targetBytes) return null;
  const ratio = (targetBytes / actualBytes) * 0.92;
  const total = (plan.videoKbps + plan.audioKbps) * ratio;
  const videoKbps = Math.floor(total - plan.audioKbps);
  if (videoKbps < 30) return null;
  return { ...plan, videoKbps, expectedBytes: Math.round(plan.expectedBytes * ratio), tooSmall: plan.tooSmall || videoKbps < MIN_VIDEO_KBPS };
}

/** Tempo máximo de vídeo que cabe num tamanho com uma qualidade mínima aceitável. */
export function maxDurationFor(targetMB: number, minKbps = 300): number {
  return (targetMB * 1024 * 1024 * (1 - OVERHEAD) * 8) / 1000 / minKbps;
}
