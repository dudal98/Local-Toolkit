// ============================================================================
// Social Image Sizing Presets & Safe Zone Geometry
// ============================================================================

export type SocialPlatformId =
  | 'instagram'
  | 'x'
  | 'linkedin'
  | 'youtube'
  | 'tiktok';

export interface SafeZoneInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface SocialImagePreset {
  id: string;
  platform: SocialPlatformId;
  platformLabel: string;
  label: string;
  width: number;
  height: number;
  /** Frações (0..0.45) das margens seguras onde a UI do app pode sobrepor ícones/texto. */
  safeZoneInsets: SafeZoneInsets;
  safeZoneNote: string;
}

export const SOCIAL_IMAGE_PRESETS: readonly SocialImagePreset[] = [
  {
    id: 'ig-square',
    platform: 'instagram',
    platformLabel: 'Instagram',
    label: 'Feed Quadrado (1:1)',
    width: 1080,
    height: 1080,
    safeZoneInsets: { top: 0.06, right: 0.06, bottom: 0.06, left: 0.06 },
    safeZoneNote: 'Margem de respiro de 6% em todos os lados.',
  },
  {
    id: 'ig-portrait',
    platform: 'instagram',
    platformLabel: 'Instagram',
    label: 'Feed Retrato (4:5)',
    width: 1080,
    height: 1350,
    safeZoneInsets: { top: 0.06, right: 0.06, bottom: 0.1, left: 0.06 },
    safeZoneNote: 'Evite texto colado na base (10%) devido à barra de legenda/preview 1:1.',
  },
  {
    id: 'ig-story',
    platform: 'instagram',
    platformLabel: 'Instagram',
    label: 'Stories / Reels (9:16)',
    width: 1080,
    height: 1920,
    safeZoneInsets: { top: 0.14, right: 0.12, bottom: 0.2, left: 0.06 },
    safeZoneNote: 'Topo (14%) reservado ao perfil; base (20%) e direita (12%) aos botões de interação.',
  },
  {
    id: 'x-post',
    platform: 'x',
    platformLabel: 'X (Twitter)',
    label: 'Post / Card (16:9)',
    width: 1600,
    height: 900,
    safeZoneInsets: { top: 0.06, right: 0.06, bottom: 0.06, left: 0.06 },
    safeZoneNote: 'Proporção 16:9 sem cortes automáticos na timeline.',
  },
  {
    id: 'x-header',
    platform: 'x',
    platformLabel: 'X (Twitter)',
    label: 'Capa de Perfil (3:1)',
    width: 1500,
    height: 500,
    safeZoneInsets: { top: 0.12, right: 0.06, bottom: 0.24, left: 0.22 },
    safeZoneNote: 'Canto inferior esquerdo (22% x 24%) pode ficar atrás da foto de avatar.',
  },
  {
    id: 'linkedin-post',
    platform: 'linkedin',
    platformLabel: 'LinkedIn',
    label: 'Post / Link Preview',
    width: 1200,
    height: 627,
    safeZoneInsets: { top: 0.07, right: 0.06, bottom: 0.07, left: 0.06 },
    safeZoneNote: 'Área segura central de 86% para manchetes e logos.',
  },
  {
    id: 'linkedin-banner',
    platform: 'linkedin',
    platformLabel: 'LinkedIn',
    label: 'Capa de Perfil (4:1)',
    width: 1584,
    height: 396,
    safeZoneInsets: { top: 0.12, right: 0.06, bottom: 0.25, left: 0.24 },
    safeZoneNote: 'Evite texto no canto inferior esquerdo coberto pelo avatar no desktop.',
  },
  {
    id: 'youtube-thumb',
    platform: 'youtube',
    platformLabel: 'YouTube',
    label: 'Thumbnail (16:9)',
    width: 1280,
    height: 720,
    safeZoneInsets: { top: 0.06, right: 0.14, bottom: 0.16, left: 0.06 },
    safeZoneNote: 'Canto inferior direito exibe o badge de duração do vídeo.',
  },
  {
    id: 'youtube-banner',
    platform: 'youtube',
    platformLabel: 'YouTube',
    label: 'Banner do Canal (16:9)',
    width: 2560,
    height: 1440,
    safeZoneInsets: { top: 0.35, right: 0.2, bottom: 0.35, left: 0.2 },
    safeZoneNote: 'Zona segura universal (1546x423 central) visível em celular, desktop e TV.',
  },
  {
    id: 'tiktok-vertical',
    platform: 'tiktok',
    platformLabel: 'TikTok',
    label: 'Vídeo / Capa Vertical (9:16)',
    width: 1080,
    height: 1920,
    safeZoneInsets: { top: 0.12, right: 0.14, bottom: 0.24, left: 0.06 },
    safeZoneNote: 'Direita (14%) e base (24%) ficam atrás de botões, legenda e trilha sonora.',
  },
];

export interface SafeZoneBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computeSafeZoneBox(preset: SocialImagePreset): SafeZoneBox {
  const x = Math.round(preset.width * preset.safeZoneInsets.left);
  const y = Math.round(preset.height * preset.safeZoneInsets.top);
  const right = Math.round(preset.width * (1 - preset.safeZoneInsets.right));
  const bottom = Math.round(preset.height * (1 - preset.safeZoneInsets.bottom));
  return {
    x,
    y,
    width: Math.max(1, right - x),
    height: Math.max(1, bottom - y),
  };
}

export interface DrawGeometry {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

export function computeCoverContainGeometry(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  mode: 'cover' | 'contain',
  panX = 0,
  panY = 0,
): DrawGeometry {
  if (srcW <= 0 || srcH <= 0 || targetW <= 0 || targetH <= 0) {
    return { dx: 0, dy: 0, dw: Math.max(1, targetW), dh: Math.max(1, targetH) };
  }
  const scale =
    mode === 'cover'
      ? Math.max(targetW / srcW, targetH / srcH)
      : Math.min(targetW / srcW, targetH / srcH);
  const dw = srcW * scale;
  const dh = srcH * scale;
  const clampedPanX = Math.max(-1, Math.min(1, panX));
  const clampedPanY = Math.max(-1, Math.min(1, panY));
  const freeX = (targetW - dw) / 2;
  const freeY = (targetH - dh) / 2;

  return {
    dx: Math.round(freeX + clampedPanX * Math.abs(freeX)),
    dy: Math.round(freeY + clampedPanY * Math.abs(freeY)),
    dw: Math.round(dw),
    dh: Math.round(dh),
  };
}

// ============================================================================
// Social Character Limit Counter (Grapheme + UTF-16 + Weighted X + SMS)
// ============================================================================

export interface PlatformLimitResult {
  id: string;
  platform: string;
  limit: number;
  used: number;
  remaining: number;
  percentUsed: number;
  unitLabel: string;
  overLimit: boolean;
  extraNote?: string;
}

export function countGraphemes(text: string): number {
  if (!text) return 0;
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' });
    let count = 0;
    for (const _seg of segmenter.segment(text)) {
      void _seg;
      count += 1;
    }
    return count;
  }
  return Array.from(text).length;
}

export function countUtf16Units(text: string): number {
  return text.length;
}

const URL_TOKEN_REGEX = /https?:\/\/[^\s]+/gi;

export function countTwitterWeighted(text: string): number {
  if (!text) return 0;
  let total = 0;
  let lastIdx = 0;
  URL_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  const scoreSegment = (seg: string): number => {
    let w = 0;
    for (const ch of seg) {
      const cp = ch.codePointAt(0) ?? 0;
      // Latin / ASCII / common punctuation weight 1; CJK / emoji / high Unicode weight 2
      w += cp > 0x10ff ? 2 : 1;
    }
    return w;
  };

  while ((match = URL_TOKEN_REGEX.exec(text)) !== null) {
    if (match.index > lastIdx) {
      total += scoreSegment(text.slice(lastIdx, match.index));
    }
    total += 23; // t.co link weight
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < text.length) {
    total += scoreSegment(text.slice(lastIdx));
  }
  return total;
}

const GSM7_BASIC =
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\x1BÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const GSM7_EXTENDED = '^{}\\[~]|€';

export function isGsm7Text(text: string): boolean {
  for (const ch of text) {
    if (!GSM7_BASIC.includes(ch) && !GSM7_EXTENDED.includes(ch)) {
      return false;
    }
  }
  return true;
}

export function computeSmsInfo(text: string): {
  encoding: 'GSM-7' | 'UCS-2';
  used: number;
  singleLimit: number;
  segments: number;
} {
  if (text.length === 0) {
    return { encoding: 'GSM-7', used: 0, singleLimit: 160, segments: 0 };
  }
  const gsm = isGsm7Text(text);
  if (gsm) {
    let septets = 0;
    for (const ch of text) {
      septets += GSM7_EXTENDED.includes(ch) ? 2 : 1;
    }
    const segments = septets <= 160 ? 1 : Math.ceil(septets / 153);
    return { encoding: 'GSM-7', used: septets, singleLimit: 160, segments };
  }
  const units = text.length;
  const segments = units <= 70 ? 1 : Math.ceil(units / 67);
  return { encoding: 'UCS-2', used: units, singleLimit: 70, segments };
}

export function evaluatePlatformLimits(text: string): PlatformLimitResult[] {
  const graphemes = countGraphemes(text);
  const utf16 = countUtf16Units(text);
  const twitter = countTwitterWeighted(text);
  const sms = computeSmsInfo(text);

  const build = (
    id: string,
    platform: string,
    limit: number,
    used: number,
    unitLabel: string,
    extraNote?: string,
  ): PlatformLimitResult => ({
    id,
    platform,
    limit,
    used,
    remaining: limit - used,
    percentUsed: Math.min(999, Number(((used / limit) * 100).toFixed(1))),
    unitLabel,
    overLimit: used > limit,
    extraNote,
  });

  return [
    build('x-post', 'X (Twitter) Post', 280, twitter, 'ponderados', 'Links contam 23; emojis contam 2'),
    build('instagram-caption', 'Instagram Legenda', 2200, utf16, 'UTF-16', 'Primeiros ~125 chars visíveis sem "ver mais"'),
    build('instagram-bio', 'Instagram Bio', 150, utf16, 'UTF-16'),
    build('linkedin-post', 'LinkedIn Post', 3000, utf16, 'UTF-16'),
    build('tiktok-caption', 'TikTok Legenda', 2200, utf16, 'UTF-16'),
    build('youtube-title', 'YouTube Título', 100, utf16, 'UTF-16'),
    build('youtube-desc', 'YouTube Descrição', 5000, utf16, 'UTF-16'),
    build('threads-post', 'Threads', 500, utf16, 'UTF-16'),
    build('bluesky-post', 'Bluesky', 300, graphemes, 'grafemas'),
    build('seo-title', 'SEO Meta Title', 60, graphemes, 'grafemas'),
    build('seo-desc', 'SEO Meta Description', 160, graphemes, 'grafemas'),
    build(
      'sms',
      `SMS (${sms.encoding})`,
      sms.singleLimit,
      sms.used,
      sms.encoding === 'GSM-7' ? 'septetos' : 'UTF-16',
      sms.segments > 0 ? `${sms.segments} segmento(s)` : 'Acento/emoji alterna para UCS-2 (70)',
    ),
  ];
}

export function extractHashtagsAndMentions(text: string): {
  hashtags: string[];
  mentions: string[];
  urls: string[];
} {
  const hashtags = Array.from(new Set(text.match(/#[\p{L}\p{N}_]+/gu) ?? []));
  const mentions = Array.from(new Set(text.match(/@[\p{L}\p{N}._]+/gu) ?? []));
  const urls = Array.from(new Set(text.match(/https?:\/\/[^\s]+/gi) ?? []));
  return { hashtags, mentions, urls };
}

// ============================================================================
// URL & UTM Tracking Parameter Cleaner
// ============================================================================

export const KNOWN_TRACKING_PARAMS: ReadonlySet<string> = new Set([
  'fbclid',
  'gclid',
  'gbraid',
  'wbraid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'igsh',
  'si',
  'ref',
  'ref_src',
  'ref_url',
  'trk',
  'trk_contact',
  'trk_msg',
  'trk_module',
  'trk_sid',
  '_ga',
  '_gl',
  '_hsenc',
  '_hsmi',
  'hsctatracking',
  'yclid',
  'wickedid',
  'oly_enc_id',
  'oly_anon_id',
  'vero_id',
  'mkt_tok',
  'spm',
  'scm',
  's_kwcid',
  'ef_id',
]);

export interface CleanUrlOptions {
  stripUtmPrefix?: boolean;
  customStripParams?: readonly string[];
  keepParams?: readonly string[];
}

export interface CleanUrlResult {
  valid: boolean;
  originalUrl: string;
  cleanedUrl: string;
  removedParams: Array<{ key: string; value: string }>;
  keptParams: Array<{ key: string; value: string }>;
  changed: boolean;
  error?: string;
}

function isTrackingParamKey(key: string, options: CleanUrlOptions): boolean {
  const lower = key.toLowerCase();
  const keepSet = new Set((options.keepParams ?? []).map((p) => p.trim().toLowerCase()).filter(Boolean));
  if (keepSet.has(lower)) return false;

  const stripUtm = options.stripUtmPrefix ?? true;
  if (stripUtm && lower.startsWith('utm_')) return true;

  if (KNOWN_TRACKING_PARAMS.has(lower)) return true;

  const customSet = new Set(
    (options.customStripParams ?? []).map((p) => p.trim().toLowerCase()).filter(Boolean),
  );
  return customSet.has(lower);
}

export function cleanTrackingUrl(
  rawUrl: string,
  options: CleanUrlOptions = {},
): CleanUrlResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      originalUrl: rawUrl,
      cleanedUrl: '',
      removedParams: [],
      keptParams: [],
      changed: false,
      error: 'Informe uma URL para limpar.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      originalUrl: rawUrl,
      cleanedUrl: '',
      removedParams: [],
      keptParams: [],
      changed: false,
      error: 'URL inválida. Inclua o protocolo (ex: https://exemplo.com.br/...).',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      originalUrl: rawUrl,
      cleanedUrl: '',
      removedParams: [],
      keptParams: [],
      changed: false,
      error: 'Somente URLs http:// ou https:// são suportadas.',
    };
  }

  const removedParams: Array<{ key: string; value: string }> = [];
  const keptParams: Array<{ key: string; value: string }> = [];
  const nextSearch = new URLSearchParams();

  for (const [key, value] of parsed.searchParams.entries()) {
    if (isTrackingParamKey(key, options)) {
      removedParams.push({ key, value });
    } else {
      keptParams.push({ key, value });
      nextSearch.append(key, value);
    }
  }

  const nextSearchString = nextSearch.toString();
  parsed.search = nextSearchString ? `?${nextSearchString}` : '';
  const cleanedUrl = parsed.toString();

  return {
    valid: true,
    originalUrl: trimmed,
    cleanedUrl,
    removedParams,
    keptParams,
    changed: removedParams.length > 0,
  };
}

export function cleanTrackingUrlsBatch(
  rawLines: string,
  options: CleanUrlOptions = {},
): CleanUrlResult[] {
  const lines = rawLines
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  return lines.map((line) => cleanTrackingUrl(line, options));
}
