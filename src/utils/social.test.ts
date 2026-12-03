import { describe, expect, it } from 'vitest';
import {
  SOCIAL_IMAGE_PRESETS,
  cleanTrackingUrl,
  cleanTrackingUrlsBatch,
  computeCoverContainGeometry,
  computeSafeZoneBox,
  computeSmsInfo,
  countGraphemes,
  countTwitterWeighted,
  evaluatePlatformLimits,
  extractHashtagsAndMentions,
} from './social';

describe('social utils - image presets & safe zones', () => {
  it('computes safe zone box and cover/contain geometry', () => {
    const story = SOCIAL_IMAGE_PRESETS.find((p) => p.id === 'ig-story')!;
    const box = computeSafeZoneBox(story);
    expect(box.x).toBeGreaterThan(0);
    expect(box.y).toBeGreaterThan(0);
    expect(box.width).toBeLessThan(story.width);
    expect(box.height).toBeLessThan(story.height);

    const cover = computeCoverContainGeometry(2000, 1000, 1080, 1080, 'cover');
    expect(cover.dh).toBe(1080);
    expect(cover.dw).toBe(2160);
    expect(cover.dx).toBe(-540);

    const contain = computeCoverContainGeometry(2000, 1000, 1080, 1080, 'contain');
    expect(contain.dw).toBe(1080);
    expect(contain.dh).toBe(540);
    expect(contain.dy).toBe(270);
  });
});

describe('social utils - character limits, graphemes & SMS', () => {
  it('counts graphemes vs UTF-16 units and weighted X characters', () => {
    const emoji = '👨\u200D👩\u200D👧\u200D👦'; // 1 grapheme, 11 UTF-16 code units
    expect(countGraphemes(emoji)).toBe(1);
    expect(emoji.length).toBe(11);

    const xText = 'Confira https://exemplo.com.br/produto/1234567890 🚀';
    const weight = countTwitterWeighted(xText);
    // "Confira " (8) + URL (23) + " " (1) + emoji (2) = 34
    expect(weight).toBe(34);
  });

  it('distinguishes GSM-7 vs UCS-2 SMS segments and evaluates platforms', () => {
    const gsm = computeSmsInfo('Ola mundo simples');
    expect(gsm.encoding).toBe('GSM-7');
    expect(gsm.singleLimit).toBe(160);
    expect(gsm.segments).toBe(1);

    const ucs2 = computeSmsInfo('Olá 🚀');
    expect(ucs2.encoding).toBe('UCS-2');
    expect(ucs2.singleLimit).toBe(70);

    const limits = evaluatePlatformLimits('Teste #dev @local');
    expect(limits.some((l) => l.id === 'bluesky-post')).toBe(true);
    expect(extractHashtagsAndMentions('Oi #dev @time https://exemplo.com.br')).toEqual({
      hashtags: ['#dev'],
      mentions: ['@time'],
      urls: ['https://exemplo.com.br'],
    });
  });
});

describe('social utils - URL & UTM cleaner', () => {
  it('strips UTM and click-id trackers while preserving real params and hash', () => {
    const trackedLink =
      'https://loja.local/produto?id=42&utm_source=news&utm_medium=email&fbclid=abc123&gclid=xyz&cor=azul#detalhes';
    const res = cleanTrackingUrl(trackedLink);
    expect(res.valid).toBe(true);
    expect(res.changed).toBe(true);
    expect(res.cleanedUrl).toBe('https://loja.local/produto?id=42&cor=azul#detalhes');
    expect(res.removedParams.map((p) => p.key)).toEqual([
      'utm_source',
      'utm_medium',
      'fbclid',
      'gclid',
    ]);
    expect(res.keptParams.map((p) => p.key)).toEqual(['id', 'cor']);
  });

  it('handles keepParams, invalid URLs, and batch lines', () => {
    const referralLink = 'https://exemplo.com.br/?ref=parceiro&utm_campaign=x';
    const kept = cleanTrackingUrl(referralLink, {
      keepParams: ['ref'],
    });
    expect(kept.cleanedUrl).toBe('https://exemplo.com.br/?ref=parceiro');

    const batch = cleanTrackingUrlsBatch(
      'https://exemplo.com.br/?si=123\ninvalid-url\nhttps://loja.local/?q=livro&igsh=99',
    );
    expect(batch).toHaveLength(3);
    expect(batch[0]!.cleanedUrl).toBe('https://exemplo.com.br/');
    expect(batch[1]!.valid).toBe(false);
    expect(batch[2]!.cleanedUrl).toBe('https://loja.local/?q=livro');
  });
});
