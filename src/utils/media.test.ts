import { describe, expect, it } from 'vitest';
import {
  buildAtempoChain,
  buildConvertArgs,
  buildVideoTrimArgs,
  clampRange,
  computeAudioStats,
  computePeaks,
  computeSpectrogram,
  editChannels,
  encodeGif,
  encodeWavPcm16,
  evenlySpacedTimes,
  fitGifSize,
  formatTimecode,
  intervalTimes,
  mixToMono,
  parseTimecode,
  parseWavHeader,
  safeMediaExtension,
} from './media';

function sine(freq: number, sampleRate: number, seconds: number, amp = 0.5): Float32Array {
  return Float32Array.from({ length: Math.round(sampleRate * seconds) }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / sampleRate));
}

describe('media: timecodes', () => {
  it('formats and parses timecodes', () => {
    expect(formatTimecode(75.5)).toBe('01:15.500');
    expect(formatTimecode(3723, false)).toBe('01:02:03');
    expect(parseTimecode('1:30')).toBe(90);
    expect(parseTimecode('01:02:03,5')).toBe(3723.5);
    expect(parseTimecode('abc')).toBeNull();
    expect(clampRange(-1, 50, 10)).toEqual({ start: 0, end: 10, valid: true });
    expect(clampRange(5, 5, 10).valid).toBe(false);
  });
});

describe('media: WAV encode/parse', () => {
  it('round-trips a stereo PCM16 WAV header', () => {
    const left = sine(440, 8000, 0.5);
    const wav = encodeWavPcm16([left, left], 8000);
    const info = parseWavHeader(wav)!;
    expect(info).toMatchObject({ audioFormat: 1, formatName: 'PCM', channels: 2, sampleRate: 8000, bitsPerSample: 16, blockAlign: 4 });
    expect(info.durationSeconds).toBeCloseTo(0.5, 3);
    expect(info.chunks).toEqual(['fmt ', 'data']);
  });

  it('skips unknown chunks and rejects non-WAV input', () => {
    const wav = encodeWavPcm16([new Float32Array(10)], 8000);
    // Insere chunk LIST de 4 bytes entre fmt e data
    const list = new Uint8Array([0x4c, 0x49, 0x53, 0x54, 4, 0, 0, 0, 1, 2, 3, 4]);
    const merged = new Uint8Array(wav.length + list.length);
    merged.set(wav.slice(0, 36));
    merged.set(list, 36);
    merged.set(wav.slice(36), 36 + list.length);
    const info = parseWavHeader(merged)!;
    expect(info.chunks).toEqual(['fmt ', 'LIST', 'data']);
    expect(info.dataSize).toBe(20);
    expect(parseWavHeader(new TextEncoder().encode('ID3xxxxxxxxxxxxx'))).toBeNull();
  });
});

describe('media: editing', () => {
  it('trims with fades and normalization', () => {
    const ch = new Float32Array(1000).fill(0.25);
    const [out] = editChannels([ch], 1000, { start: 0.1, end: 0.6, fadeIn: 0.1, fadeOut: 0.1, gainDb: 0, normalize: true });
    expect(out.length).toBe(500);
    expect(out[0]).toBe(0);
    expect(out[out.length - 1]).toBe(0);
    expect(out[250]).toBeCloseTo(10 ** (-1 / 20), 4);
    expect(ch[0]).toBe(0.25); // original intacto
  });

  it('applies gain in dB and clips to [-1, 1]', () => {
    const [out] = editChannels([new Float32Array([0.5, -0.9])], 10, { start: 0, end: 1, fadeIn: 0, fadeOut: 0, gainDb: 6, normalize: false });
    expect(out[0]).toBeCloseTo(0.5 * 10 ** (6 / 20), 4);
    expect(out[1]).toBe(-1);
  });
});

describe('media: analysis', () => {
  it('computes min/max peak buckets', () => {
    const peaks = computePeaks(new Float32Array([0, 0.5, -0.25, 1, -1, 0.125]), 3);
    expect(peaks).toEqual([
      { min: 0, max: 0.5 },
      { min: -0.25, max: 1 },
      { min: -1, max: 0.125 },
    ]);
  });

  it('mixes to mono and measures levels', () => {
    const mono = mixToMono([new Float32Array([1, 0]), new Float32Array([0, 0])]);
    expect(Array.from(mono)).toEqual([0.5, 0]);
    const stats = computeAudioStats([sine(100, 8000, 1, 0.5)]);
    expect(stats.peakDbfs).toBeCloseTo(-6.02, 1);
    expect(stats.rmsDbfs).toBeCloseTo(-9.03, 1);
    expect(stats.crestDb).toBeCloseTo(3.01, 1);
    expect(stats.clippedSamples).toBe(0);
    expect(Math.abs(stats.dcOffset)).toBeLessThan(1e-3);
  });

  it('puts spectrogram energy at the tone frequency bin', () => {
    const sr = 8000;
    const cols = computeSpectrogram(sine(1000, sr, 0.5, 0.8), 512, 8);
    expect(cols.length).toBeGreaterThan(1);
    const col = cols[1];
    let best = 0;
    for (let k = 1; k < col.length; k++) if (col[k] > col[best]) best = k;
    expect(best).toBe(Math.round((1000 / sr) * 512));
  });
});

describe('media: frames & gif', () => {
  it('computes evenly spaced and interval timestamps', () => {
    expect(evenlySpacedTimes(10, 4)).toEqual([1.25, 3.75, 6.25, 8.75]);
    expect(evenlySpacedTimes(0, 4)).toEqual([]);
    expect(intervalTimes(0, 3, 1)).toEqual([0, 1, 2]);
    expect(intervalTimes(0, 1000, 1, 5)).toHaveLength(5);
  });

  it('encodes a 2-frame animated GIF89a', () => {
    const f = (r: number) => Uint8ClampedArray.from({ length: 8 * 8 * 4 }, (_, i) => (i % 4 === 0 ? r : i % 4 === 3 ? 255 : 0));
    const gif = encodeGif([
      { rgba: f(255), width: 8, height: 8, delayMs: 100 },
      { rgba: f(0), width: 8, height: 8, delayMs: 100 },
    ]);
    expect(new TextDecoder().decode(gif.slice(0, 6))).toBe('GIF89a');
    expect(gif[gif.length - 1]).toBe(0x3b);
    expect(() => encodeGif([])).toThrow();
    expect(fitGifSize(1920, 1080, 480)).toEqual({ width: 480, height: 270 });
  });
});

describe('media: ffmpeg args', () => {
  it('builds audio conversion args', () => {
    expect(buildConvertArgs('in.wav', 'out.mp3', { target: 'mp3', audioBitrateKbps: 128, mono: true })).toEqual([
      '-i', 'in.wav', '-vn', '-c:a', 'libmp3lame', '-b:a', '128k', '-ac', '1', '-y', 'out.mp3',
    ]);
  });

  it('builds gif conversion with palette and scale', () => {
    const args = buildConvertArgs('in.mp4', 'out.gif', { target: 'gif', fps: 10, maxWidth: 480 });
    expect(args).toContain('-an');
    expect(args[args.indexOf('-vf') + 1]).toBe("fps=10,scale='min(480,iw)':-2,split[a][b];[a]palettegen[p];[b][p]paletteuse");
  });

  it('chains atempo stages within 0.5–2.0', () => {
    expect(buildAtempoChain(1.5)).toEqual(['atempo=1.5']);
    expect(buildAtempoChain(4)).toEqual(['atempo=2.0', 'atempo=2']);
    expect(buildAtempoChain(0.25)).toEqual(['atempo=0.5', 'atempo=0.5']);
  });

  it('builds trim args for stream copy and re-encode', () => {
    const base = { start: 1, end: 4.5, rotate: 0 as const, speed: 1, mute: false, fastCopy: true };
    expect(buildVideoTrimArgs('in.mp4', 'out.mp4', base)).toEqual([
      '-ss', '1.000', '-to', '4.500', '-i', 'in.mp4', '-c', 'copy', '-avoid_negative_ts', 'make_zero', '-y', 'out.mp4',
    ]);
    const re = buildVideoTrimArgs('in.mp4', 'out.mp4', { ...base, rotate: 90, speed: 2 });
    expect(re[re.indexOf('-vf') + 1]).toBe('transpose=1,setpts=0.5*PTS');
    expect(re[re.indexOf('-af') + 1]).toBe('atempo=2');
    expect(re).toContain('libx264');
  });

  it('derives safe extensions', () => {
    expect(safeMediaExtension('Meu Vídeo.MOV')).toBe('mov');
    expect(safeMediaExtension('semextensao')).toBe('bin');
  });
});
