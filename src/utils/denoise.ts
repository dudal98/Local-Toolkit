/**
 * Remover ruído de gravações de voz com o RNNoise (rede neural pequena, Apache-2.0),
 * rodando em WebAssembly no navegador. O RNNoise trabalha em 48 kHz, em blocos de 480
 * amostras, com valores na escala de 16 bits.
 */

export const DENOISE_RATE = 48000;
export const FRAME = 480;

export interface DenoiseOptions {
  /** 0–100: mistura entre o original (0) e o limpo (100). */
  strength: number;
  /** Abaixa os trechos em que não há voz (respiração, chiado entre frases). */
  gateSilence: boolean;
}

export interface DenoiseResult {
  samples: Float32Array;
  /** Fração dos blocos com voz detectada (0–1). */
  voiceRatio: number;
}

/** Processa um canal. `processFrame` altera o bloco no lugar e devolve a chance de haver voz (0–1). */
export function denoiseChannel(input: Float32Array, processFrame: (frame: Float32Array) => number, o: DenoiseOptions): DenoiseResult {
  const out = new Float32Array(input.length);
  const frame = new Float32Array(FRAME);
  const wet = Math.max(0, Math.min(100, o.strength)) / 100;
  let gain = 1;
  let voiced = 0;
  let frames = 0;
  for (let start = 0; start < input.length; start += FRAME) {
    const n = Math.min(FRAME, input.length - start);
    frame.fill(0);
    for (let i = 0; i < n; i++) frame[i] = input[start + i] * 32768;
    const vad = processFrame(frame);
    frames++;
    if (vad >= 0.5) voiced++;
    // Portão suave: abre rápido quando há voz, fecha devagar (sem cortar o fim das palavras).
    const target = o.gateSilence ? (vad >= 0.35 ? 1 : 0.08) : 1;
    for (let i = 0; i < n; i++) {
      gain += (target - gain) * (target > gain ? 0.02 : 0.0015);
      const clean = frame[i] / 32768;
      out[start + i] = (input[start + i] * (1 - wet) + clean * wet) * gain;
    }
  }
  return { samples: out, voiceRatio: frames ? voiced / frames : 0 };
}

/** Aumenta o volume até o pico chegar a `peak` (sem distorcer). */
export function normalizePeak(channels: Float32Array[], peak = 0.95): Float32Array[] {
  let max = 0;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) max = Math.max(max, Math.abs(ch[i]));
  if (max < 1e-6) return channels;
  const g = peak / max;
  return channels.map((ch) => ch.map((v) => v * g));
}

/** Converte para 48 kHz no navegador. */
export async function resampleTo48k(channels: readonly Float32Array[], sampleRate: number): Promise<Float32Array[]> {
  if (sampleRate === DENOISE_RATE) return channels.map((c) => c.slice());
  const length = channels[0]?.length ?? 0;
  const outLength = Math.ceil((length * DENOISE_RATE) / sampleRate);
  const ctx = new OfflineAudioContext(channels.length, outLength, DENOISE_RATE);
  const buffer = ctx.createBuffer(channels.length, length, sampleRate);
  channels.forEach((c, i) => buffer.copyToChannel(new Float32Array(c), i));
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);
  src.start();
  const rendered = await ctx.startRendering();
  return Array.from({ length: rendered.numberOfChannels }, (_, i) => rendered.getChannelData(i).slice());
}

/** Roda o RNNoise em todos os canais (um estado por canal). */
export async function denoiseChannels(channels: readonly Float32Array[], o: DenoiseOptions): Promise<{ channels: Float32Array[]; voiceRatio: number }> {
  const { Rnnoise } = await import('@shiguredo/rnnoise-wasm');
  const rnnoise = await Rnnoise.load();
  const out: Float32Array[] = [];
  let voice = 0;
  for (const ch of channels) {
    const state = rnnoise.createDenoiseState();
    try {
      const r = denoiseChannel(ch, (f) => state.processFrame(f), o);
      out.push(r.samples);
      voice = Math.max(voice, r.voiceRatio);
    } finally {
      state.destroy();
    }
  }
  return { channels: out, voiceRatio: voice };
}
