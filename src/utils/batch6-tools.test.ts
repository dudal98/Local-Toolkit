import { describe, expect, it } from 'vitest';
import { buildXlsxBytes, readXlsxBytes, sheetToCsv, sheetToJson } from './xlsx-reader';
import { CHART_PALETTES, buildChartSvg, parseChartCsv } from './chart-svg';
import { generateTypesFromJson } from './json-types';
import { embedStegoMessage, extractStegoMessage, maxStegoBytes } from './steganography';
import { detectAudioSegments, encodeWavSegment } from './audio-split';
import { buildEmailSignatureHtml } from './email-signature';

describe('xlsx-reader', () => {
  it('gera e lê arquivo .xlsx mantendo abas, cabeçalhos e números', async () => {
    const rows = [
      ['Nome', 'Idade'],
      ['Ana', '29'],
      ['Bruno', '34'],
    ];
    const bytes = await buildXlsxBytes(rows, 'Equipe');
    const sheets = await readXlsxBytes(bytes);
    expect(sheets).toHaveLength(1);
    expect(sheets[0].name).toBe('Equipe');
    expect(sheets[0].rows).toEqual(rows);
    expect(sheetToCsv(rows, ';')).toContain('Ana;29');
    expect(JSON.parse(sheetToJson(rows))).toEqual([
      { Nome: 'Ana', Idade: '29' },
      { Nome: 'Bruno', Idade: '34' },
    ]);
  });
});

describe('chart-svg', () => {
  it('lê CSV e gera gráficos SVG de barras, linhas e pizza', () => {
    const series = parseChartCsv('Item,Valor\nA,10\nB,30');
    expect(series).toEqual({ labels: ['A', 'B'], values: [10, 30] });
    expect(buildChartSvg(series, { type: 'bar', title: 'Teste', palette: CHART_PALETTES.vibrant })).toContain('<rect');
    expect(buildChartSvg(series, { type: 'line', title: 'Teste', palette: CHART_PALETTES.lime })).toContain('<path');
    expect(buildChartSvg(series, { type: 'pie', title: 'Teste', palette: CHART_PALETTES.ocean })).toContain('(75%)');
  });
});

describe('json-types', () => {
  it('gera interfaces TypeScript, Zod, Python, Go e SQL', () => {
    const sample = JSON.stringify({ id: 1, nome: 'Ana', ativo: true });
    expect(generateTypesFromJson(sample, 'Pessoa', 'ts')).toContain('export interface Pessoa');
    expect(generateTypesFromJson(sample, 'Pessoa', 'zod')).toContain('PessoaSchema = z.object');
    expect(generateTypesFromJson(sample, 'Pessoa', 'python')).toContain('class Pessoa:');
    expect(generateTypesFromJson(sample, 'Pessoa', 'go')).toContain('type Pessoa struct');
    expect(generateTypesFromJson(sample, 'Pessoa', 'sql')).toContain('CREATE TABLE pessoa');
  });
});

describe('steganography', () => {
  it('oculta e extrai mensagem com e sem senha AES-GCM', async () => {
    const w = 32;
    const h = 32;
    const data = new Uint8ClampedArray(w * h * 4).fill(128);
    for (let i = 3; i < data.length; i += 4) data[i] = 255;

    expect(maxStegoBytes(w, h)).toBeGreaterThan(300);

    const encoded = await embedStegoMessage({ data, width: w, height: h }, 'segredo-123');
    expect(await extractStegoMessage(encoded)).toBe('segredo-123');

    const locked = await embedStegoMessage({ data, width: w, height: h }, 'mensagem cifrada', 'senha-forte');
    expect(await extractStegoMessage(locked, 'senha-forte')).toBe('mensagem cifrada');
    await expect(extractStegoMessage(locked, 'errada')).rejects.toThrow();
  });
});

describe('audio-split', () => {
  it('detecta segmentos separados por silêncio e codifica WAV', () => {
    const sr = 1000; // 1 kHz para teste rápido (20 amostras = 20 ms)
    const samples = new Float32Array(1000);
    // Som de 0.1s..0.3s e 0.6s..0.8s
    for (let i = 100; i < 300; i++) samples[i] = 0.5;
    for (let i = 600; i < 800; i++) samples[i] = 0.5;

    const segs = detectAudioSegments(samples, sr, {
      thresholdDb: -20,
      minSilenceMs: 100,
      minSegmentMs: 100,
      paddingMs: 0,
    });
    expect(segs).toHaveLength(2);
    const wav = encodeWavSegment([samples], sr, segs[0].startSample, segs[0].endSample);
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe('RIFF');
  });
});

describe('email-signature', () => {
  it('gera HTML com escape seguro de caracteres', () => {
    const html = buildEmailSignatureHtml({
      name: 'Ana <Teste>',
      role: 'Dev',
      company: 'Local',
      email: 'ana@a.b',
      phone: '11999990000',
      website: 'a.b',
      linkedin: '',
      accentColor: '#8fd13f',
    });
    expect(html).toContain('Ana &lt;Teste&gt;');
    expect(html).toContain('mailto:ana@a.b');
  });
});
