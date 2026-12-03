import { describe, expect, it } from 'vitest';
import {
  KITS,
  PRESETS,
  TRACKS,
  audibleTracks,
  beatSeconds,
  createBeat,
  drumSample,
  parseBeat,
  parsePattern,
  presetBeat,
  renderBeat,
  resizeBeat,
  serializeBeat,
  swingOffset,
} from './drum-machine';

const RATE = 8000;
const peak = (s: Float32Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe('criador de beats: padrão', () => {
  it('lê padrões em texto', () => {
    expect(parsePattern('x.o.', 8)).toEqual([2, 0, 1, 0, 2, 0, 1, 0]);
  });
  it('duração e swing', () => {
    expect(beatSeconds(createBeat(16, 120))).toBeCloseTo(2);
    expect(swingOffset(0, 50, 0.1)).toBe(0);
    expect(swingOffset(1, 50, 0.1)).toBeCloseTo(0.025);
  });
  it('solo e mudo', () => {
    const beat = createBeat();
    beat.tracks.kick.muted = true;
    expect(audibleTracks(beat)).not.toContain('kick');
    beat.tracks.snare.solo = true;
    expect(audibleTracks(beat)).toEqual(['snare']);
  });
  it('aumentar repete o trecho', () => {
    const beat = createBeat(16);
    beat.tracks.kick.steps[3] = 2;
    expect(resizeBeat(beat, 32).tracks.kick.steps[19]).toBe(2);
  });
});

describe('criador de beats: som', () => {
  it('todo instrumento em todo kit gera som limitado', () => {
    for (const k of KITS) {
      for (const t of TRACKS) {
        const s = drumSample(t.id, RATE, k.id);
        expect(s.length, `${k.id}/${t.id}`).toBeGreaterThan(0);
        expect(peak(s), `${k.id}/${t.id}`).toBeGreaterThan(0.01);
        expect(s.every(Number.isFinite), `${k.id}/${t.id}`).toBe(true);
      }
    }
  });
  it('padrão vazio é silêncio; exemplos tocam sem estourar', () => {
    expect(peak(renderBeat(createBeat(16, 120), RATE))).toBe(0);
    for (const p of PRESETS) {
      if (p.id === 'empty') continue;
      const out = renderBeat(presetBeat(p.id), RATE);
      expect(peak(out), p.id).toBeGreaterThan(0.05);
      expect(peak(out), p.id).toBeLessThanOrEqual(1);
    }
  });
  it('acento soa mais forte que batida normal', () => {
    const a = createBeat(16, 120);
    a.tracks.kick.steps[0] = 1;
    const b = createBeat(16, 120);
    b.tracks.kick.steps[0] = 2;
    expect(peak(renderBeat(b, RATE))).toBeGreaterThan(peak(renderBeat(a, RATE)));
  });
});

describe('criador de beats: projeto', () => {
  it('salva e abre igual', () => {
    const beat = presetBeat('trap');
    expect(parseBeat(serializeBeat(beat))).toEqual(beat);
  });
  it('recusa arquivo errado e corrige valores', () => {
    expect(() => parseBeat('{}')).toThrow();
    const b = parseBeat(JSON.stringify({ format: 'local-toolkit-beat', bpm: 999, swing: -5, kit: 'xyz', tracks: { kick: { steps: [2, 7, 1] } } }));
    expect(b.bpm).toBe(220);
    expect(b.swing).toBe(0);
    expect(b.kit).toBe('classic');
    expect(b.tracks.kick.steps.slice(0, 3)).toEqual([2, 0, 1]);
  });
});
