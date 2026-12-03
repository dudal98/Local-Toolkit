import { describe, expect, it } from 'vitest';
import {
  barPattern,
  bpmFromTaps,
  clickInterval,
  frequencyToNote,
  midiToFrequency,
  parseNote,
  sanitizeDtmf,
  sweepFrequencyAt,
  synthBinaural,
  synthDtmf,
  synthNoise,
  synthSweep,
  synthTone,
  tempoMarking,
  waveValue,
} from './sound-gen';
import { aspectRatio, detectContainer, macTimeToDate, parseMp4, readMp4Structure, resolutionLabel } from './video-info';
import { crc16Ccitt, parseQrContent, splitEscaped, urlWarnings } from './qr-read';

// ----------------------------------------------------------------------------
// MP4 sintético
// ----------------------------------------------------------------------------

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
const str = (s: string) => [...s].map((c) => c.charCodeAt(0));
const zeros = (n: number) => new Array<number>(n).fill(0);
const box = (type: string, ...parts: number[][]) => {
  const body = parts.flat();
  return [...u32(body.length + 8), ...str(type), ...body];
};
const lang = (s: string) => ((s.charCodeAt(0) - 0x60) << 10) | ((s.charCodeAt(1) - 0x60) << 5) | (s.charCodeAt(2) - 0x60);
const MAC_2026 = Date.UTC(2026, 0, 1) / 1000 + 2082844800;

function track(o: { id: number; handler: string; w: number; h: number; timescale: number; duration: number; entry: number[]; stts: [number, number]; sampleSize: number; lang: string }) {
  const tkhd = box('tkhd', u32(3), u32(MAC_2026), u32(MAC_2026), u32(o.id), u32(0), u32(o.duration), zeros(8), zeros(8), zeros(36), u32(o.w * 65536), u32(o.h * 65536));
  const mdhd = box('mdhd', u32(0), u32(MAC_2026), u32(MAC_2026), u32(o.timescale), u32(o.duration), u16(lang(o.lang)), u16(0));
  const hdlr = box('hdlr', u32(0), u32(0), str(o.handler), zeros(12), str('Handler'), [0]);
  const stsd = box('stsd', u32(0), u32(1), o.entry);
  const stts = box('stts', u32(0), u32(1), u32(o.stts[0]), u32(o.stts[1]));
  const stsz = box('stsz', u32(0), u32(o.sampleSize), u32(o.stts[0]));
  return box('trak', tkhd, box('mdia', mdhd, hdlr, box('minf', box('stbl', stsd, stts, stsz))));
}

function makeMp4(): Uint8Array {
  const ftyp = box('ftyp', str('isom'), u32(512), str('isom'), str('avc1'), str('mp41'));
  const mvhd = box('mvhd', u32(0), u32(MAC_2026), u32(MAC_2026), u32(1000), u32(10000), zeros(80));
  const avc1 = box('avc1', zeros(8), zeros(16), u16(1920), u16(1080), zeros(50), box('avcC', [1, 0x64, 0x00, 0x28, 0xff]));
  const video = track({ id: 1, handler: 'vide', w: 1920, h: 1080, timescale: 30000, duration: 300000, entry: avc1, stts: [300, 1000], sampleSize: 1000, lang: 'und' });
  const mp4a = box('mp4a', zeros(8), u16(0), u16(0), u32(0), u16(2), u16(16), u16(0), u16(0), u32(48000 * 65536));
  const audio = track({ id: 2, handler: 'soun', w: 0, h: 0, timescale: 48000, duration: 480000, entry: mp4a, stts: [469, 1024], sampleSize: 400, lang: 'por' });
  const moov = box('moov', mvhd, video, audio);
  const mdat = box('mdat', zeros(32));
  return Uint8Array.from([...ftyp, ...moov, ...mdat]);
}

describe('inspetor de vídeo (MP4)', () => {
  it('lê marca, duração, data e faixas', () => {
    const info = parseMp4(makeMp4());
    expect(info.brand).toBe('isom');
    expect(info.compatibleBrands).toEqual(['isom', 'avc1', 'mp41']);
    expect(info.durationSec).toBe(10);
    expect(info.created?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(info.topLevel).toEqual(['ftyp', 'moov', 'mdat']);
    expect(info.fastStart).toBe(true);
    const [v, a] = info.tracks;
    expect(v).toMatchObject({ id: 1, kind: 'video', codec: 'avc1.640028', codecLabel: 'H.264 / AVC', width: 1920, height: 1080, durationSec: 10, fps: 30, bytes: 300000, bitrateKbps: 240, language: '' });
    expect(a).toMatchObject({ id: 2, kind: 'audio', codec: 'mp4a', codecLabel: 'AAC', channels: 2, sampleRate: 48000, language: 'por', fps: null });
  });
  it('lê só os cabeçalhos de um Blob e detecta contêineres', async () => {
    const bytes = makeMp4();
    const info = await readMp4Structure(new Blob([bytes as Uint8Array<ArrayBuffer>]));
    expect(info.tracks).toHaveLength(2);
    expect(detectContainer(bytes)).toBe('mp4');
    expect(detectContainer(Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]))).toBe('webm');
    expect(detectContainer(Uint8Array.from([...str('RIFF'), 0, 0, 0, 0, ...str('AVI ')]))).toBe('avi');
    expect(() => parseMp4(Uint8Array.from(box('ftyp', str('isom'))))).toThrow(/moov/);
  });
  it('formata proporção, resolução e datas', () => {
    expect(aspectRatio(1920, 1080)).toBe('16:9');
    expect(aspectRatio(1080, 1920)).toBe('9:16');
    expect(aspectRatio(1440, 900)).toBe('16:10');
    expect(resolutionLabel(3840, 2160)).toBe('4K UHD');
    expect(resolutionLabel(1080, 1920)).toBe('1080p (Full HD)');
    expect(macTimeToDate(0)).toBeNull();
  });
});

describe('geradores de som', () => {
  it('gera formas de onda corretas', () => {
    expect(waveValue('sine', 0.25)).toBeCloseTo(1);
    expect(waveValue('square', 0.75)).toBe(-1);
    expect(waveValue('sawtooth', 0.5)).toBe(0);
    expect(waveValue('triangle', 0.5)).toBe(1);
    const tone = synthTone({ wave: 'sine', frequency: 1000, duration: 0.1, sampleRate: 8000, volume: 0.5 });
    expect(tone.length).toBe(800);
    expect(Math.max(...tone)).toBeLessThanOrEqual(0.5);
    expect(tone[0]).toBe(0);
  });
  it('gera ruídos reproduzíveis dentro de [-1, 1]', () => {
    for (const color of ['white', 'pink', 'brown'] as const) {
      const a = synthNoise({ color, duration: 0.2, sampleRate: 8000, volume: 1, seed: 7 });
      const b = synthNoise({ color, duration: 0.2, sampleRate: 8000, volume: 1, seed: 7 });
      expect(a).toEqual(b);
      expect(Math.max(...a.map(Math.abs))).toBeLessThanOrEqual(1);
      expect(a.some((x) => Math.abs(x) > 0.01)).toBe(true);
    }
  });
  it('varre, gera binaural e DTMF', () => {
    expect(sweepFrequencyAt(20, 20000, 0.5, false)).toBe(10010);
    expect(sweepFrequencyAt(20, 20000, 0.5, true)).toBeCloseTo(632.46, 1);
    expect(synthSweep({ wave: 'sine', from: 100, to: 1000, duration: 0.5, sampleRate: 8000, volume: 1, log: true }).length).toBe(4000);
    const [l, r] = synthBinaural({ base: 200, beat: 10, duration: 1, sampleRate: 8000, volume: 0.5 });
    expect(l.length).toBe(r.length);
    expect(l).not.toEqual(r);
    expect(sanitizeDtmf('(11) 9-8a#*')).toBe('1198A#*');
    expect(synthDtmf({ digits: '12', toneMs: 100, gapMs: 50, sampleRate: 8000, volume: 1 }).length).toBe(2400);
    expect(synthDtmf({ digits: '1,', toneMs: 100, gapMs: 50, sampleRate: 8000, volume: 1 }).length).toBe(800 + 400 + 4000);
  });
  it('converte notas e frequências', () => {
    expect(midiToFrequency(69)).toBe(440);
    expect(midiToFrequency(60)).toBeCloseTo(261.63, 2);
    expect(frequencyToNote(440)).toEqual({ name: 'A', octave: 4, midi: 69, cents: 0 });
    expect(frequencyToNote(445).cents).toBe(20);
    expect(parseNote('C4')).toBe(60);
    expect(parseNote('Bb3')).toBe(58);
    expect(parseNote('H2')).toBeNull();
  });
  it('calcula o metrônomo', () => {
    expect(bpmFromTaps([0, 500, 1000, 1500])).toBe(120);
    expect(bpmFromTaps([0, 5000, 5600, 6200])).toBe(100);
    expect(bpmFromTaps([100])).toBeNull();
    expect(barPattern(3, 2)).toEqual(['accent', 'sub', 'beat', 'sub', 'beat', 'sub']);
    expect(clickInterval(120, 2)).toBe(0.25);
    expect(tempoMarking(120)).toBe('Allegro');
    expect(tempoMarking(70)).toBe('Adagio');
  });
});

describe('leitor de QR', () => {
  it('separa com escapes', () => {
    expect(splitEscaped('S:Minha\\;Rede;P:a\\:b;;', ';')).toEqual(['S:Minha;Rede', 'P:a:b', '', '']);
  });
  it('reconhece links e alerta golpes comuns', () => {
    const r = parseQrContent('https://exemplo.com.br/promo');
    expect(r.kind).toBe('url');
    expect(r.warnings).toEqual([]);
    expect(r.action?.href).toBe('https://exemplo.com.br/promo');
    expect(urlWarnings('http://192.168.0.1/login')).toHaveLength(2);
    expect(urlWarnings('https://xn--pypal-4ve.com')[0]).toMatch(/punycode/);
    expect(urlWarnings('https://bit.ly/abc')[0]).toMatch(/encurtado/);
    expect(urlWarnings('https://banco.com@golpe.net/')[0]).toMatch(/@/);
  });
  it('lê Wi‑Fi, contatos, e-mail, SMS, geo e OTP', () => {
    const wifi = parseQrContent('WIFI:T:WPA;S:Casa\\;5G;P:segredo123;H:true;;');
    expect(wifi.kind).toBe('wifi');
    expect(wifi.fields).toEqual([['Rede (SSID)', 'Casa;5G'], ['Segurança', 'WPA'], ['Senha', 'segredo123'], ['Rede oculta', 'Sim']]);
    expect(parseQrContent('WIFI:T:nopass;S:Cafe;;').warnings[0]).toMatch(/aberta/);
    const vcard = parseQrContent('BEGIN:VCARD\nVERSION:3.0\nN:Silva;Maria\nFN:Maria Silva\nORG:Acme;TI\nTEL;TYPE=CELL:+55 11 99999-0000\nEMAIL:maria@acme.com\nEND:VCARD');
    expect(vcard.fields).toEqual([['Nome', 'Maria Silva'], ['Empresa', 'Acme, TI'], ['Telefone', '+55 11 99999-0000'], ['E-mail', 'maria@acme.com']]);
    expect(vcard.action?.href).toBe('tel:+5511999990000');
    expect(parseQrContent('MECARD:N:Silva,Maria;TEL:11999990000;;').fields[0]).toEqual(['Nome', 'Maria Silva']);
    const mail = parseQrContent('mailto:a@b.com?subject=Oi%20tudo&body=Teste');
    expect(mail.fields).toEqual([['Para', 'a@b.com'], ['Assunto', 'Oi tudo'], ['Mensagem', 'Teste']]);
    expect(parseQrContent('SMSTO:+5511999990000:Olá').fields).toEqual([['Número', '+5511999990000'], ['Mensagem', 'Olá']]);
    expect(parseQrContent('geo:-23.55,-46.63').fields.slice(0, 2)).toEqual([['Latitude', '-23.55'], ['Longitude', '-46.63']]);
    const otp = parseQrContent('otpauth://totp/Acme:maria@acme.com?secret=JBSWY3DPEHPK3PXP&issuer=Acme');
    expect(otp.kind).toBe('otp');
    expect(otp.fields.find(([k]) => k === 'Segredo')?.[1]).toBe('JBSW… (16 caracteres)');
    expect(parseQrContent('BEGIN:VEVENT\nSUMMARY:Reunião\nDTSTART:20261203T150000\nEND:VEVENT').fields).toEqual([['Título', 'Reunião'], ['Início', '03/12/2026 15:00']]);
    expect(parseQrContent('só um texto').kind).toBe('text');
  });
  it('lê Pix e confere o CRC', () => {
    const tlv = (id: string, v: string) => id + String(v.length).padStart(2, '0') + v;
    const body =
      tlv('00', '01') +
      tlv('26', tlv('00', 'br.gov.bcb.pix') + tlv('01', 'maria@exemplo.com')) +
      tlv('52', '0000') +
      tlv('53', '986') +
      tlv('54', '25.50') +
      tlv('58', 'BR') +
      tlv('59', 'MARIA SILVA') +
      tlv('60', 'SAO PAULO') +
      tlv('62', tlv('05', 'PEDIDO42')) +
      '6304';
    const code = body + crc16Ccitt(body);
    expect(crc16Ccitt('123456789')).toBe('29B1');
    const r = parseQrContent(code);
    expect(r.kind).toBe('pix');
    expect(r.fields.find(([k]) => k === 'Chave Pix')?.[1]).toBe('maria@exemplo.com');
    expect(r.fields.find(([k]) => k === 'Recebedor')?.[1]).toBe('MARIA SILVA');
    expect(r.fields.find(([k]) => k === 'Identificador (txid)')?.[1]).toBe('PEDIDO42');
    expect(r.fields.find(([k]) => k === 'Código de verificação')?.[1]).toMatch(/válido/);
    const tampered = parseQrContent(code.replace('25.50', '99.50'));
    expect(tampered.warnings[0]).toMatch(/não confere/);
  });
});

describe('gravador', () => {
  it('escolhe formato, extensão e nome do arquivo', async () => {
    const { AUDIO_MIME_CANDIDATES, VIDEO_MIME_CANDIDATES, extensionForMime, mediaErrorMessage, pickMimeType, recordingFileName } = await import('./recorder');
    expect(pickMimeType(VIDEO_MIME_CANDIDATES, (m) => m.startsWith('video/mp4'))).toBe('video/mp4;codecs=avc1,mp4a');
    expect(pickMimeType(AUDIO_MIME_CANDIDATES, () => false)).toBe('');
    expect(extensionForMime('video/mp4;codecs=avc1', 'video')).toBe('mp4');
    expect(extensionForMime('audio/mp4', 'audio')).toBe('m4a');
    expect(extensionForMime('audio/ogg;codecs=opus', 'audio')).toBe('ogg');
    expect(recordingFileName('gravacao-tela', new Date(2026, 11, 3, 14, 5, 9), 'webm')).toBe('gravacao-tela-2026-12-03-14h05m09s.webm');
    expect(mediaErrorMessage({ name: 'NotAllowedError' }, 'a câmera')).toMatch(/Permissão negada para usar a câmera/);
    expect(mediaErrorMessage({ name: 'NotReadableError' }, 'a câmera')).toMatch(/^A câmera está em uso/);
  });
});
