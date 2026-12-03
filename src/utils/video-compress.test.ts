import { describe, expect, it } from 'vitest';
import { buildCompressArgs, maxDurationFor, planCompression, shrinkPlan } from './video-compress';

const base = { width: 1920, height: 1080, keepAudio: true };

describe('compressor de vídeo por tamanho', () => {
  it('o tamanho esperado cabe no alvo', () => {
    for (const [durationSec, targetMB] of [[30, 10], [120, 8], [600, 25], [5, 50]]) {
      const plan = planCompression({ ...base, durationSec, targetMB });
      expect(plan.expectedBytes, `${durationSec}s/${targetMB}MB`).toBeLessThanOrEqual(targetMB * 1024 * 1024);
    }
  });
  it('vídeo curto mantém a resolução; vídeo longo reduz', () => {
    expect(planCompression({ ...base, durationSec: 10, targetMB: 25 }).height).toBe(0);
    const long = planCompression({ ...base, durationSec: 300, targetMB: 10 });
    expect(long.height).toBeGreaterThan(0);
    expect(long.height).toBeLessThan(1080);
  });
  it('vídeo em pé reduz pelo lado menor', () => {
    const plan = planCompression({ width: 1080, height: 1920, keepAudio: true, durationSec: 120, targetMB: 10 });
    expect(plan.height % 2).toBe(0);
    expect((plan.height * 1080) / 1920).toBeLessThan(1080);
  });
  it('sem áudio sobra mais para o vídeo', () => {
    const a = planCompression({ ...base, durationSec: 60, targetMB: 10 });
    const b = planCompression({ ...base, durationSec: 60, targetMB: 10, keepAudio: false });
    expect(b.audioKbps).toBe(0);
    expect(b.videoKbps).toBeGreaterThan(a.videoKbps);
    expect(buildCompressArgs('i.mp4', 'o.mp4', b)).toContain('-an');
  });
  it('avisa quando o alvo é pequeno demais', () => {
    expect(planCompression({ ...base, durationSec: 3600, targetMB: 8 }).tooSmall).toBe(true);
    expect(planCompression({ ...base, durationSec: 30, targetMB: 8 }).tooSmall).toBe(false);
  });
  it('segunda tentativa reduz o bitrate', () => {
    const plan = planCompression({ ...base, durationSec: 60, targetMB: 10 });
    const next = shrinkPlan(plan, 12 * 1024 * 1024, 10 * 1024 * 1024)!;
    expect(next.videoKbps).toBeLessThan(plan.videoKbps);
    expect(shrinkPlan(plan, 9 * 1024 * 1024, 10 * 1024 * 1024)).toBeNull();
  });
  it('duração máxima', () => {
    expect(maxDurationFor(10)).toBeGreaterThan(200);
  });
});
