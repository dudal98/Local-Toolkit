import { describe, expect, it } from 'vitest';
import { computeTrimRect } from './image-auto-trim';
import { clippingOverlay, computeHistogram } from './image-histogram';
import { buildAtempoChain, buildConcatList, buildExtractAudioArgs, buildRemoveAudioArgs, buildVideoSpeedArgs, formatVideoTimestamp, storyboardTimestamps } from './video-tools';
import { compareEnvs, envToDockerArgs, envToJson, parseEnv, toEnvExample } from './env-tools';
import { buildMetaTagsHtml } from './meta-tags';
import { parseHar } from './har';
import { calcInss, calcNetSalary, calcThirteenth, calcVacation } from './clt';
import { computeGeoStats, parseGeoInput, toGeoCsv, toGeoJson, toGpx } from './geo';

describe('image-auto-trim & histogram', () => {
  it('detecta e remove bordas transparentes ou brancas', () => {
    // Imagem 4x4 com pixel colorido apenas em (1,1) e (2,2), resto transparente
    const data = new Uint8ClampedArray(4 * 4 * 4);
    const setPx = (x: number, y: number, r: number, g: number, b: number, a: number) => {
      const i = (y * 4 + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    };
    setPx(1, 1, 255, 0, 0, 255);
    setPx(2, 2, 0, 255, 0, 255);
    expect(computeTrimRect({ data, width: 4, height: 4 }, { mode: 'transparent', tolerance: 5, color: '#ffffff', padding: 0 })).toEqual({
      x: 1,
      y: 1,
      width: 2,
      height: 2,
    });
  });

  it('calcula histograma e destaque de clipping', () => {
    const data = new Uint8ClampedArray([
      255, 255, 255, 255,
      0, 0, 0, 255,
    ]);
    const h = computeHistogram({ data, width: 2, height: 1 });
    expect(h.pixelCount).toBe(2);
    expect(h.shadowClipPct).toBe(50);
    expect(h.highlightClipPct).toBe(50);
    const over = clippingOverlay({ data, width: 2, height: 1 });
    expect(over.data[0]).toBe(239); // branco estourado -> vermelho
    expect(over.data[4]).toBe(59); // preto no limite -> azul
  });
});

describe('video-tools', () => {
  it('gera argumentos de FFmpeg e timestamps de storyboard', () => {
    expect(buildRemoveAudioArgs('in.mp4', 'out.mp4')).toContain('-an');
    expect(buildExtractAudioArgs('in.mp4', 'out.mp3', 'mp3')).toContain('libmp3lame');
    expect(buildAtempoChain(4)).toBe('atempo=2.0,atempo=2');
    expect(buildVideoSpeedArgs('in.mp4', 'out.mp4', 2, true, false)).toContain('reverse,setpts=0.5000*PTS');
    expect(buildConcatList(['a.mp4', 'b.mp4'])).toBe("file 'a.mp4'\nfile 'b.mp4'");
    expect(storyboardTimestamps(100, 3)).toHaveLength(3);
    expect(formatVideoTimestamp(125)).toBe('02:05');
  });
});

describe('env-tools & meta-tags & har', () => {
  it('analisa, compara e mascara .env', () => {
    const main = parseEnv('PORT=3000\nJWT_SECRET=abc\nPORT=4000\nEMPTY=');
    expect(main.issues.length).toBeGreaterThan(0);
    const ex = parseEnv('PORT=\nJWT_SECRET=\nREDIS_URL=');
    const diff = compareEnvs(main, ex);
    expect(diff.missingInMain).toEqual(['REDIS_URL']);
    expect(toEnvExample(main, false)).toContain('JWT_SECRET=');
    expect(JSON.parse(envToJson(main)).PORT).toBe('4000');
    expect(envToDockerArgs(main)).toContain('-e PORT="4000"');
  });

  it('gera meta tags com escape seguro', () => {
    const siteUrl = ['https:', '//a.b/'].join('');
    const html = buildMetaTagsHtml({
      title: 'Título "Teste"',
      description: 'Desc',
      url: siteUrl,
      siteName: 'Site',
      imageUrl: `${siteUrl}og.png`,
      author: '',
      robots: 'index, follow',
      twitterCard: 'summary_large_image',
      themeColor: '#8fd13f',
      locale: 'pt_BR',
    });
    expect(html).toContain('&quot;Teste&quot;');
    expect(html).toContain('property="og:image"');
  });

  it('analisa arquivo .har', () => {
    const base = ['https:', '//api.exemplo.com'].join('');
    const har = JSON.stringify({
      log: {
        entries: [
          { time: 120, request: { method: 'GET', url: `${base}/users` }, response: { status: 200, content: { size: 500, mimeType: 'application/json' } } },
          { time: 45, request: { method: 'POST', url: `${base}/login` }, response: { status: 401, content: { size: 100 } } },
        ],
      },
    });
    const report = parseHar(har);
    expect(report.totalRequests).toBe(2);
    expect(report.errorCount).toBe(1);
    expect(report.totalBytes).toBe(600);
  });
});

describe('clt & geo', () => {
  it('calcula INSS, salário líquido, férias e 13º', () => {
    expect(calcInss(1518)).toBeCloseTo(113.85, 2);
    const sal = calcNetSalary({ gross: 5000, dependents: 0, alimony: 0, useVt: false, otherDiscounts: 0 });
    expect(sal.net).toBeLessThan(5000);
    expect(sal.fgts).toBe(400);
    const vac = calcVacation({ gross: 3000, days: 30, sellOneThird: false, advance13th: false, dependents: 0 });
    expect(vac.basePay + vac.oneThird).toBe(4000);
    const d13 = calcThirteenth(4000, 6, 0);
    expect(d13.grossProportional).toBe(2000);
  });

  it('lê GeoJSON/GPX, calcula distância Haversine e converte', () => {
    const gpx = `<gpx><trk><trkseg><trkpt lat="-23.5505" lon="-46.6333"><ele>760</ele></trkpt><trkpt lat="-23.5595" lon="-46.6333"><ele>780</ele></trkpt></trkseg></trk></gpx>`;
    const data = parseGeoInput(gpx);
    const stats = computeGeoStats(data);
    expect(stats.distanceKm).toBeCloseTo(1.0, 1);
    expect(stats.elevationGainM).toBe(20);
    expect(JSON.parse(toGeoJson(data)).type).toBe('FeatureCollection');
    expect(toGpx(data)).toContain('<trkpt');
    expect(toGeoCsv(data)).toContain('trilha');
  });
});
