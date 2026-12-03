/**
 * Construtores puros de argumentos do FFmpeg e utilitários para storyboard de vídeo.
 */

export type AudioExtractFormat = 'mp3' | 'wav' | 'm4a';

export function buildRemoveAudioArgs(input: string, output: string): string[] {
  return ['-i', input, '-c:v', 'copy', '-an', '-movflags', '+faststart', output];
}

export function buildExtractAudioArgs(input: string, output: string, format: AudioExtractFormat): string[] {
  if (format === 'wav') return ['-i', input, '-vn', '-acodec', 'pcm_s16le', output];
  if (format === 'm4a') return ['-i', input, '-vn', '-c:a', 'aac', '-b:a', '192k', output];
  return ['-i', input, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', output];
}

export function buildReplaceAudioArgs(videoInput: string, audioInput: string, output: string): string[] {
  return ['-i', videoInput, '-i', audioInput, '-c:v', 'copy', '-map', '0:v:0', '-map', '1:a:0', '-shortest', '-movflags', '+faststart', output];
}

/** Constrói cadeia de filtros `atempo` (cada etapa aceita 0.5..2.0). */
export function buildAtempoChain(speed: number): string {
  const filters: string[] = [];
  let s = Math.max(0.25, Math.min(8, speed));
  while (s > 2.0) {
    filters.push('atempo=2.0');
    s /= 2.0;
  }
  while (s < 0.5) {
    filters.push('atempo=0.5');
    s /= 0.5;
  }
  filters.push(`atempo=${s.toFixed(4).replace(/\.?0+$/, '')}`);
  return filters.join(',');
}

export function buildVideoSpeedArgs(input: string, output: string, speed: number, reverse = false, mute = false): string[] {
  const vFilters: string[] = [];
  if (reverse) vFilters.push('reverse');
  if (speed !== 1) vFilters.push(`setpts=${(1 / speed).toFixed(4)}*PTS`);

  const args = ['-i', input];
  if (vFilters.length) args.push('-vf', vFilters.join(','));

  if (mute) {
    args.push('-an');
  } else {
    const aFilters: string[] = [];
    if (reverse) aFilters.push('areverse');
    if (speed !== 1) aFilters.push(buildAtempoChain(speed));
    if (aFilters.length) args.push('-af', aFilters.join(','));
  }

  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-movflags', '+faststart', output);
  return args;
}

export function buildConcatList(filenames: readonly string[]): string {
  return filenames.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n');
}

export function storyboardTimestamps(durationSec: number, count: number): number[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0 || count <= 0) return [];
  const step = durationSec / (count + 1);
  return Array.from({ length: count }, (_, i) => Math.min(durationSec - 0.05, Math.max(0, step * (i + 1))));
}

export function formatVideoTimestamp(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
