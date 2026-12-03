import { describe, expect, it } from 'vitest';
import { createSong, demoSong, noteLabel, parseSong, renderSong, resizeSong, serializeSong, songSeconds, stepSeconds } from './chiptune';

const RATE = 8000;
const peak = (s: Float32Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe('música 8-bit: tempo e notas', () => {
  it('passo = semicolcheia', () => {
    expect(stepSeconds(120)).toBeCloseTo(0.125);
    expect(songSeconds(createSong(32, 120))).toBeCloseTo(4);
  });
  it('nome das notas', () => {
    expect(noteLabel(60)).toBe('C4');
    expect(noteLabel(69)).toBe('A4');
    expect(noteLabel(70)).toBe('A#4');
  });
});

describe('música 8-bit: síntese', () => {
  it('padrão vazio é silêncio com a duração certa', () => {
    const out = renderSong(createSong(16, 120), RATE);
    expect(out.length).toBe(Math.ceil(2 * RATE));
    expect(peak(out)).toBe(0);
  });
  it('gera som sem estourar e respeita o mudo', () => {
    const song = demoSong('adventure');
    const out = renderSong(song, RATE);
    expect(peak(out)).toBeGreaterThan(0.05);
    expect(peak(out)).toBeLessThanOrEqual(1);
    for (const ch of Object.values(song.channels)) ch.muted = true;
    expect(peak(renderSong(song, RATE))).toBe(0);
  });
  it('é determinístico (tocar e exportar soam igual)', () => {
    const song = demoSong('dungeon');
    expect(renderSong(song, RATE)).toEqual(renderSong(song, RATE));
  });
  it('toca só um canal quando pedido', () => {
    const song = createSong(16, 120);
    song.channels.noise.notes[0] = 'snare';
    expect(peak(renderSong(song, RATE, 'pulse1'))).toBe(0);
    expect(peak(renderSong(song, RATE, 'noise'))).toBeGreaterThan(0);
  });
});

describe('música 8-bit: projeto', () => {
  it('salva e abre o mesmo projeto', () => {
    const song = demoSong('adventure');
    expect(parseSong(serializeSong(song))).toEqual(song);
  });
  it('descarta valores inválidos e recusa outros arquivos', () => {
    const bad = JSON.stringify({ format: 'local-toolkit-chiptune', steps: 16, bpm: 9999, channels: { pulse1: { notes: [60, 'x', 500], volume: 7 }, noise: { notes: ['kick', 61] } } });
    const song = parseSong(bad);
    expect(song.bpm).toBe(300);
    expect(song.channels.pulse1.notes.slice(0, 3)).toEqual([60, null, null]);
    expect(song.channels.pulse1.volume).toBe(1);
    expect(song.channels.noise.notes.slice(0, 2)).toEqual(['kick', null]);
    expect(() => parseSong('{"a":1}')).toThrow();
    expect(() => parseSong('não é json')).toThrow();
  });
  it('aumentar o padrão repete o trecho', () => {
    const song = createSong(16);
    song.channels.pulse1.notes[1] = 64;
    const bigger = resizeSong(song, 32);
    expect(bigger.channels.pulse1.notes[17]).toBe(64);
    expect(resizeSong(bigger, 16).channels.pulse1.notes.length).toBe(16);
  });
});
