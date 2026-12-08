import { describe, expect, it } from 'vitest';
import { EMPTY_TAGS, mergeTags, readAudioTags, tagsFromFilename, writeAudioTags, type AudioTags } from './audio-tags';

/** Um "quadro" MPEG falso: só precisa começar com o sincronismo 0xFFFB. */
const MP3_AUDIO = new Uint8Array([0xff, 0xfb, 0x90, 0x64, ...new Array(400).fill(0x55)]);

function flacFile(extraBlocks: Array<[number, Uint8Array]> = []): Uint8Array {
  const streaminfo = new Uint8Array(34).fill(7);
  const blocks: Array<[number, Uint8Array]> = [[0, streaminfo], ...extraBlocks];
  const parts: number[] = [...'fLaC'].map((c) => c.charCodeAt(0));
  blocks.forEach(([type, data], i) => {
    parts.push((i === blocks.length - 1 ? 0x80 : 0) | type, (data.length >> 16) & 0xff, (data.length >> 8) & 0xff, data.length & 0xff, ...data);
  });
  parts.push(0xff, 0xf8, 1, 2, 3, 4, 5);
  return new Uint8Array(parts);
}

const sample: AudioTags = {
  ...EMPTY_TAGS,
  title: 'Águas de Março',
  artist: 'Elis & Tom',
  album: 'Elis & Tom',
  albumArtist: 'Elis Regina',
  date: '1974-03-22',
  track: '1/14',
  disc: '1/1',
  genre: 'MPB',
  composer: 'Tom Jobim',
  comment: 'Remasterizado — 2024',
};

const cover = { mime: 'image/png', data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5]) };

describe('MP3 (ID3v2.3)', () => {
  it('grava e lê todos os campos, com acentos e capa', () => {
    const out = writeAudioTags(MP3_AUDIO, 'mp3', sample, { kind: 'set', cover });
    const back = readAudioTags(out, 'a.mp3');
    expect(back.format).toBe('mp3');
    expect(back.tags).toEqual(sample);
    expect(back.cover?.mime).toBe('image/png');
    expect([...back.cover!.data]).toEqual([...cover.data]);
  });

  it('mantém o áudio intacto e substitui a tag antiga e o ID3v1', () => {
    const first = writeAudioTags(MP3_AUDIO, 'mp3', { ...EMPTY_TAGS, title: 'Velho' });
    const v1 = new Uint8Array(128);
    v1.set([0x54, 0x41, 0x47]);
    const withV1 = new Uint8Array([...first, ...v1]);
    const second = writeAudioTags(withV1, 'mp3', { ...EMPTY_TAGS, title: 'Novo' });
    expect(readAudioTags(second).tags.title).toBe('Novo');
    // Áudio no fim, sem a tag ID3v1.
    expect([...second.subarray(second.length - MP3_AUDIO.length)]).toEqual([...MP3_AUDIO]);
    expect(String.fromCharCode(...second.subarray(0, 3))).toBe('ID3');
  });

  it('preserva quadros que não edita e a capa quando pedido "manter"', () => {
    const withCover = writeAudioTags(MP3_AUDIO, 'mp3', sample, { kind: 'set', cover });
    const edited = writeAudioTags(withCover, 'mp3', { ...sample, title: 'Outro' });
    const back = readAudioTags(edited);
    expect(back.tags.title).toBe('Outro');
    expect(back.cover).not.toBeNull();
    const removed = readAudioTags(writeAudioTags(edited, 'mp3', sample, { kind: 'remove' }));
    expect(removed.cover).toBeNull();
  });

  it('lê ID3v1 quando não há ID3v2', () => {
    const v1 = new Uint8Array(128);
    const put = (s: string, o: number) => v1.set([...s].map((c) => c.charCodeAt(0)), o);
    put('TAG', 0);
    put('Song', 3);
    put('Band', 33);
    put('1999', 93);
    v1[126] = 5;
    v1[127] = 17;
    const tags = readAudioTags(new Uint8Array([...MP3_AUDIO, ...v1]), 'x.mp3').tags;
    expect(tags).toMatchObject({ title: 'Song', artist: 'Band', date: '1999', track: '5', genre: 'Rock' });
  });
});

describe('FLAC (comentários Vorbis)', () => {
  it('grava e lê os campos, separa faixa/total e mantém o áudio', () => {
    const src = flacFile();
    const out = writeAudioTags(src, 'flac', sample, { kind: 'set', cover });
    const back = readAudioTags(out, 'a.flac');
    expect(back.format).toBe('flac');
    expect(back.tags).toEqual(sample);
    expect(back.cover?.mime).toBe('image/png');
    expect([...out.subarray(out.length - 7)]).toEqual([0xff, 0xf8, 1, 2, 3, 4, 5]);
    // STREAMINFO continua sendo o primeiro bloco.
    expect(out[4]! & 0x7f).toBe(0);
  });

  it('preserva comentários desconhecidos', () => {
    const enc = new TextEncoder();
    const vendor = enc.encode('ref');
    const c = enc.encode('BPM=120');
    const vc = new Uint8Array([vendor.length, 0, 0, 0, ...vendor, 1, 0, 0, 0, c.length, 0, 0, 0, ...c]);
    const out = writeAudioTags(flacFile([[4, vc]]), 'flac', { ...EMPTY_TAGS, title: 'X' });
    expect(new TextDecoder().decode(out)).toContain('BPM=120');
    expect(readAudioTags(out).tags.title).toBe('X');
  });
});

describe('ajudantes', () => {
  it('mergeTags só aplica campos preenchidos', () => {
    expect(mergeTags(sample, { artist: '  Novo ', album: '' })).toEqual({ ...sample, artist: 'Novo' });
  });

  it('tagsFromFilename entende os padrões comuns', () => {
    expect(tagsFromFilename('Artista - Música.mp3', 'artist-title')).toEqual({ artist: 'Artista', title: 'Música' });
    expect(tagsFromFilename('03 - Música.mp3', 'track-title')).toEqual({ track: '3', title: 'Música' });
    expect(tagsFromFilename('07. Música boa.flac', 'track-title')).toEqual({ track: '7', title: 'Música boa' });
    expect(tagsFromFilename('01 - Banda - Hit.mp3', 'track-artist-title')).toEqual({ track: '1', artist: 'Banda', title: 'Hit' });
    expect(tagsFromFilename('minha_faixa.mp3', 'title')).toEqual({ title: 'minha faixa' });
  });

  it('recusa formatos não suportados', () => {
    expect(() => readAudioTags(new Uint8Array([1, 2, 3, 4]), 'a.ogg')).toThrow();
  });
});
