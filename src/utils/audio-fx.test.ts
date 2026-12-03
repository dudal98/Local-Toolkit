import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AUDIO_EFFECTS,
  applyAudioEffects,
  concatClips,
  hasAudioEffects,
  pitchShift,
  removeSilence,
  resampleLinear,
  resampleRate,
  reverseChannels,
  timeStretch,
} from './audio-fx';
import { buildVideoTrimArgs, computeCropRect, videoOutputSize } from './media';

const SR = 8000;

function sine(freq: number, seconds: number, amp = 0.5, rate = SR): Float32Array {
  const n = Math.round(seconds * rate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / rate);
  return out;
}

/** Frequência dominante estimada por cruzamentos de zero. */
function zeroCrossFreq(s: Float32Array, rate = SR): number {
  let crossings = 0;
  for (let i = 1; i < s.length; i++) if ((s[i - 1] < 0) !== (s[i] < 0)) crossings++;
  return crossings / 2 / (s.length / rate);
}

const rms = (s: Float32Array) => Math.sqrt(s.reduce((a, v) => a + v * v, 0) / Math.max(1, s.length));

describe('reamostragem e inversão', () => {
  it('velocidade 2x encurta pela metade e dobra a frequência', () => {
    const out = resampleLinear(sine(200, 1), 2);
    expect(out.length).toBe(SR / 2);
    expect(zeroCrossFreq(out)).toBeCloseTo(400, -1);
  });
  it('troca de taxa de amostragem mantém a duração', () => {
    expect(resampleRate(sine(100, 1, 0.5, 44100), 44100, 48000).length).toBe(48000);
    expect(resampleRate(new Float32Array([1, 2, 3]), 8000, 8000)).toEqual(new Float32Array([1, 2, 3]));
  });
  it('inverte sem mutar a entrada', () => {
    const src = new Float32Array([1, 2, 3]);
    expect(Array.from(reverseChannels([src])[0])).toEqual([3, 2, 1]);
    expect(Array.from(src)).toEqual([1, 2, 3]);
  });
});

describe('andamento e tom', () => {
  it('andamento 2x encurta mantendo a frequência', () => {
    const [out] = timeStretch([sine(220, 2)], SR, 2);
    expect(out.length).toBe(SR);
    expect(zeroCrossFreq(out.subarray(400, out.length - 400))).toBeGreaterThan(200);
    expect(zeroCrossFreq(out.subarray(400, out.length - 400))).toBeLessThan(240);
    expect(rms(out.subarray(400, out.length - 400))).toBeGreaterThan(0.25);
  });
  it('andamento 0,5x alonga mantendo a frequência', () => {
    const [out] = timeStretch([sine(220, 1)], SR, 0.5);
    expect(out.length).toBe(2 * SR);
    const f = zeroCrossFreq(out.subarray(400, out.length - 800));
    expect(f).toBeGreaterThan(200);
    expect(f).toBeLessThan(240);
  });
  it('mantém os canais alinhados', () => {
    const left = sine(300, 1);
    const [l, r] = timeStretch([left, left.slice()], SR, 1.5);
    expect(Array.from(r)).toEqual(Array.from(l));
  });
  it('tom +12 semitons dobra a frequência e mantém a duração', () => {
    const [out] = pitchShift([sine(200, 1)], SR, 12);
    expect(out.length).toBe(SR);
    const f = zeroCrossFreq(out.subarray(400, out.length - 800));
    expect(f).toBeGreaterThan(370);
    expect(f).toBeLessThan(430);
  });
});

describe('silêncio', () => {
  it('remove pausas longas e mantém as curtas', () => {
    const tone = sine(300, 0.5);
    const longGap = new Float32Array(SR); // 1 s
    const shortGap = new Float32Array(SR / 10); // 0,1 s
    const signal = new Float32Array(tone.length * 3 + longGap.length + shortGap.length);
    let o = 0;
    for (const part of [tone, longGap, tone, shortGap, tone]) {
      signal.set(part, o);
      o += part.length;
    }
    const r = removeSilence([signal], SR, { thresholdDb: -40, minSilence: 0.5, padding: 0.1 });
    expect(r.cuts).toBe(1);
    expect(r.removedSeconds).toBeCloseTo(0.8, 1);
    expect(r.channels[0].length).toBe(signal.length - Math.round(r.removedSeconds * SR));
  });
  it('sem silêncio, devolve igual', () => {
    const r = removeSilence([sine(300, 1)], SR, { thresholdDb: -40, minSilence: 0.5, padding: 0.1 });
    expect(r.cuts).toBe(0);
    expect(r.channels[0].length).toBe(SR);
  });
});

describe('cadeia de efeitos e junção', () => {
  it('padrão não aplica nada; mono mistura os canais', () => {
    expect(hasAudioEffects(DEFAULT_AUDIO_EFFECTS)).toBe(false);
    const out = applyAudioEffects([new Float32Array([1, 0]), new Float32Array([0, 1])], SR, { ...DEFAULT_AUDIO_EFFECTS, mono: true });
    expect(out).toHaveLength(1);
    expect(Array.from(out[0])).toEqual([0.5, 0.5]);
  });
  it('junta com silêncio, convertendo taxa e canais', () => {
    const a = { channels: [new Float32Array(SR).fill(0.2)], sampleRate: SR };
    const b = { channels: [new Float32Array(SR * 2).fill(0.1), new Float32Array(SR * 2).fill(-0.1)], sampleRate: SR * 2 };
    const r = concatClips([a, b], { gap: 0.5 });
    expect(r.sampleRate).toBe(SR * 2);
    expect(r.channels).toHaveLength(2);
    expect(r.channels[0].length).toBe(SR * 2 + SR + SR * 2);
    expect(r.channels[1][10]).toBeCloseTo(0.2); // mono duplicado no canal direito
    expect(r.channels[0][SR * 2 + 10]).toBe(0); // silêncio
  });
  it('crossfade sobrepõe e mantém o nível no meio da transição', () => {
    const a = { channels: [new Float32Array(SR).fill(0.5)], sampleRate: SR };
    const r = concatClips([a, a], { crossfade: 0.25 });
    expect(r.channels[0].length).toBe(2 * SR - SR / 4);
    const mid = SR - SR / 8;
    expect(r.channels[0][mid]).toBeCloseTo(0.5, 2);
  });
  it('lista vazia', () => {
    expect(concatClips([]).channels[0].length).toBe(0);
  });
});

describe('vídeo: recorte, resolução e compressão', () => {
  it('recorte centralizado com dimensões pares', () => {
    expect(computeCropRect(1920, 1080, 9, 16)).toEqual({ x: 656, y: 0, width: 606, height: 1080 });
    expect(computeCropRect(1920, 1080, 1, 1)).toEqual({ x: 420, y: 0, width: 1080, height: 1080 });
    expect(computeCropRect(1080, 1920, 16, 9)).toEqual({ x: 0, y: 656, width: 1080, height: 606 });
  });
  it('tamanho de saída nunca amplia', () => {
    expect(videoOutputSize(1920, 1080, null, 720)).toEqual({ width: 1280, height: 720 });
    expect(videoOutputSize(640, 360, null, 720)).toEqual({ width: 640, height: 360 });
    expect(videoOutputSize(1920, 1080, { x: 420, y: 0, width: 1080, height: 1080 }, 480)).toEqual({ width: 480, height: 480 });
  });
  it('monta os filtros e o CRF e desliga a cópia rápida', () => {
    const args = buildVideoTrimArgs('in.mp4', 'out.mp4', {
      start: 0,
      end: 5,
      rotate: 0,
      speed: 1,
      mute: false,
      fastCopy: true,
      crop: { x: 420, y: 0, width: 1080, height: 1080 },
      height: 720,
      crf: 30,
      audioKbps: 96,
    });
    expect(args).not.toContain('copy');
    expect(args[args.indexOf('-vf') + 1]).toBe("crop=1080:1080:420:0,scale=-2:'min(720,ih)'");
    expect(args[args.indexOf('-crf') + 1]).toBe('30');
    expect(args[args.indexOf('-b:a') + 1]).toBe('96k');
  });
});
