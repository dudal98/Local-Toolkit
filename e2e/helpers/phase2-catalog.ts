import {
  ALL_CATEGORY_IDS,
  PHASE1_BASELINE_TOOLS,
  type RegistryCategoryId,
} from './vite-loader';

export { ALL_CATEGORY_IDS, PHASE1_BASELINE_TOOLS, type RegistryCategoryId };

export interface Phase2ToolSpec {
  id: string;
  category: RegistryCategoryId;
  wave: '2A' | '2B' | '2C';
  milestone: 'M2' | 'M3' | 'M4' | 'M5';
  featureName: string;
  requiresFileInput: boolean;
  usesWasm: boolean;
}

/**
 * Canonical manifest of all 60 new Phase 2 tool IDs mapped 1:1 from PROJECT.md Feature Inventory.
 * Combined with the 19 Phase 1 baseline tools (including enhanced `regex-tester`), total = 79 tools.
 */
export const PHASE2_NEW_TOOLS: ReadonlyArray<Phase2ToolSpec> = [
  // M2 — images (11)
  { id: 'image-crop', category: 'images', wave: '2A', milestone: 'M2', featureName: 'Image Cropper', requiresFileInput: true, usesWasm: false },
  { id: 'image-redact', category: 'images', wave: '2A', milestone: 'M2', featureName: 'Blur & Redact / Pixelate', requiresFileInput: true, usesWasm: false },
  { id: 'favicon-generator', category: 'images', wave: '2A', milestone: 'M2', featureName: 'Favicon Generator', requiresFileInput: true, usesWasm: false },
  { id: 'image-palette', category: 'images', wave: '2A', milestone: 'M2', featureName: 'Palette from Image', requiresFileInput: true, usesWasm: false },
  { id: 'image-grid-splitter', category: 'images', wave: '2A', milestone: 'M2', featureName: 'Image Grid Splitter', requiresFileInput: true, usesWasm: false },
  { id: 'image-photo-editor', category: 'images', wave: '2B', milestone: 'M2', featureName: 'Photo Editor', requiresFileInput: true, usesWasm: false },
  { id: 'screenshot-studio', category: 'images', wave: '2B', milestone: 'M2', featureName: 'Screenshot Studio', requiresFileInput: true, usesWasm: false },
  { id: 'profile-picture-maker', category: 'images', wave: '2B', milestone: 'M2', featureName: 'Profile Picture Maker', requiresFileInput: true, usesWasm: false },
  { id: 'og-image-maker', category: 'images', wave: '2B', milestone: 'M2', featureName: 'OG Link-Preview Image Maker', requiresFileInput: false, usesWasm: false },
  { id: 'meme-generator', category: 'images', wave: '2C', milestone: 'M2', featureName: 'Meme Generator', requiresFileInput: false, usesWasm: false },
  { id: 'avif-converter', category: 'images', wave: '2C', milestone: 'M2', featureName: 'AVIF Conversion', requiresFileInput: true, usesWasm: true },

  // M2 — design (5)
  { id: 'font-preview', category: 'design', wave: '2B', milestone: 'M2', featureName: 'Font Preview', requiresFileInput: false, usesWasm: false },
  { id: 'type-scale', category: 'design', wave: '2B', milestone: 'M2', featureName: 'Type Scale, clamp() & Font Pairing', requiresFileInput: false, usesWasm: false },
  { id: 'palette-generator', category: 'design', wave: '2B', milestone: 'M2', featureName: 'Palette Generator', requiresFileInput: false, usesWasm: false },
  { id: 'background-generator', category: 'design', wave: '2B', milestone: 'M2', featureName: 'Background & CSS Noise Generator', requiresFileInput: false, usesWasm: false },
  { id: 'css-ui-generators', category: 'design', wave: '2B', milestone: 'M2', featureName: 'CSS Glassmorphism / Border Radius / Blob / Button Generators', requiresFileInput: false, usesWasm: false },

  // M3 — pdf (8)
  { id: 'pdf-watermark', category: 'pdf', wave: '2A', milestone: 'M3', featureName: 'Watermark PDF', requiresFileInput: true, usesWasm: false },
  { id: 'pdf-word-counter', category: 'pdf', wave: '2A', milestone: 'M3', featureName: 'PDF Word Counter', requiresFileInput: true, usesWasm: false },
  { id: 'pdf-crop', category: 'pdf', wave: '2A', milestone: 'M3', featureName: 'Crop PDF', requiresFileInput: true, usesWasm: false },
  { id: 'scan-to-pdf', category: 'pdf', wave: '2B', milestone: 'M3', featureName: 'Scan to PDF', requiresFileInput: true, usesWasm: false },
  { id: 'markdown-to-pdf', category: 'pdf', wave: '2B', milestone: 'M3', featureName: 'Markdown to PDF', requiresFileInput: false, usesWasm: false },
  { id: 'pdf-compress', category: 'pdf', wave: '2C', milestone: 'M3', featureName: 'Compress PDF', requiresFileInput: true, usesWasm: true },
  { id: 'pdf-security', category: 'pdf', wave: '2C', milestone: 'M3', featureName: 'Unlock / Protect PDF', requiresFileInput: true, usesWasm: true },
  { id: 'pdf-studio', category: 'pdf', wave: '2C', milestone: 'M3', featureName: 'PDF Studio / Editor + Redaction', requiresFileInput: true, usesWasm: false },

  // M3 — media (7)
  { id: 'video-frame-extractor', category: 'media', wave: '2B', milestone: 'M3', featureName: 'Video Frame Extractor', requiresFileInput: true, usesWasm: false },
  { id: 'audio-waveform', category: 'media', wave: '2B', milestone: 'M3', featureName: 'Waveform / Spectrogram Viewer', requiresFileInput: true, usesWasm: false },
  { id: 'audio-inspector', category: 'media', wave: '2B', milestone: 'M3', featureName: 'Audio Inspector', requiresFileInput: true, usesWasm: false },
  { id: 'audio-trimmer', category: 'media', wave: '2B', milestone: 'M3', featureName: 'Audio Trimmer / Volume & Fade', requiresFileInput: true, usesWasm: true },
  { id: 'media-converter', category: 'media', wave: '2C', milestone: 'M3', featureName: 'Audio / Media Converter', requiresFileInput: true, usesWasm: true },
  { id: 'video-trimmer', category: 'media', wave: '2C', milestone: 'M3', featureName: 'Video Trimmer + Rotate/Speed', requiresFileInput: true, usesWasm: true },
  { id: 'gif-maker', category: 'media', wave: '2C', milestone: 'M3', featureName: 'GIF Maker', requiresFileInput: true, usesWasm: true },

  // M4 — data (6)
  { id: 'csv-studio', category: 'data', wave: '2A', milestone: 'M4', featureName: 'CSV Studio / Analyzer / Cleaner', requiresFileInput: false, usesWasm: false },
  { id: 'tsv-csv-converter', category: 'data', wave: '2A', milestone: 'M4', featureName: 'TSV <-> CSV & Delimiter Converter', requiresFileInput: false, usesWasm: false },
  { id: 'json-studio', category: 'data', wave: '2A', milestone: 'M4', featureName: 'JSON Studio / Schema Generator / JSON Diff', requiresFileInput: false, usesWasm: false },
  { id: 'xml-formatter', category: 'data', wave: '2A', milestone: 'M4', featureName: 'XML Formatter & Validator', requiresFileInput: false, usesWasm: false },
  { id: 'sql-formatter', category: 'data', wave: '2A', milestone: 'M4', featureName: 'SQL Formatter / Minifier / IN-Clause Generator', requiresFileInput: false, usesWasm: false },
  { id: 'mock-data-generator', category: 'data', wave: '2A', milestone: 'M4', featureName: 'Mock Data Generator', requiresFileInput: false, usesWasm: false },

  // M4 — dev (5 new; regex-tester is enhanced in place)
  { id: 'uuid-generator', category: 'dev', wave: '2A', milestone: 'M4', featureName: 'UUID Generator (v4 / v7 / NanoID)', requiresFileInput: false, usesWasm: false },
  { id: 'jwt-decoder', category: 'dev', wave: '2A', milestone: 'M4', featureName: 'JWT Decoder & Inspector', requiresFileInput: false, usesWasm: false },
  { id: 'hmac-generator', category: 'dev', wave: '2A', milestone: 'M4', featureName: 'HMAC Generator', requiresFileInput: false, usesWasm: false },
  { id: 'timestamp-converter', category: 'dev', wave: '2A', milestone: 'M4', featureName: 'Unix Timestamp Converter', requiresFileInput: false, usesWasm: false },
  { id: 'svg-inspector', category: 'dev', wave: '2A', milestone: 'M4', featureName: 'SVG Viewer / Optimizer / Inspector', requiresFileInput: false, usesWasm: false },

  // M4 — text (5)
  { id: 'text-analyzer', category: 'text', wave: '2A', milestone: 'M4', featureName: 'Word / Character Counter & Text Analyzer', requiresFileInput: false, usesWasm: false },
  { id: 'markdown-editor', category: 'text', wave: '2B', milestone: 'M4', featureName: 'Markdown Editor & Sanitized Preview', requiresFileInput: false, usesWasm: false },
  { id: 'markdown-diff', category: 'text', wave: '2B', milestone: 'M4', featureName: 'Markdown Diff', requiresFileInput: false, usesWasm: false },
  { id: 'social-line-break', category: 'text', wave: '2A', milestone: 'M4', featureName: 'Social Line Break Formatter', requiresFileInput: false, usesWasm: false },
  { id: 'text-transforms', category: 'text', wave: '2A', milestone: 'M4', featureName: 'Case Converter / Text Cleaner / Slug / Lorem Ipsum', requiresFileInput: false, usesWasm: false },

  // M5 — files (3)
  { id: 'file-type-checker', category: 'files', wave: '2A', milestone: 'M5', featureName: 'File Type Checker', requiresFileInput: true, usesWasm: false },
  { id: 'universal-drop', category: 'files', wave: '2A', milestone: 'M5', featureName: 'Universal Drop', requiresFileInput: true, usesWasm: false },
  { id: 'zip-manager', category: 'files', wave: '2A', milestone: 'M5', featureName: 'ZIP Creator / Inspector / Extractor', requiresFileInput: true, usesWasm: false },

  // M5 — security (4)
  { id: 'password-generator', category: 'security', wave: '2A', milestone: 'M5', featureName: 'Password Generator', requiresFileInput: false, usesWasm: false },
  { id: 'text-redactor', category: 'security', wave: '2A', milestone: 'M5', featureName: 'Text Redactor (PII)', requiresFileInput: false, usesWasm: false },
  { id: 'file-encryption', category: 'security', wave: '2A', milestone: 'M5', featureName: 'File & Text Encryption / Decryption', requiresFileInput: false, usesWasm: false },
  { id: 'secret-generator', category: 'security', wave: '2A', milestone: 'M5', featureName: 'Secret / API Key / Token / Key Pair / TOTP Generator', requiresFileInput: false, usesWasm: false },

  // M5 — utilities (3)
  { id: 'unit-converter', category: 'utilities', wave: '2B', milestone: 'M5', featureName: 'Unit Converters', requiresFileInput: false, usesWasm: false },
  { id: 'aspect-ratio-calculator', category: 'utilities', wave: '2B', milestone: 'M5', featureName: 'Aspect Ratio Calculator', requiresFileInput: false, usesWasm: false },
  { id: 'financial-math-calculator', category: 'utilities', wave: '2B', milestone: 'M5', featureName: 'Financial & Math Calculators', requiresFileInput: false, usesWasm: false },

  // M5 — business (2)
  { id: 'business-pdf-generator', category: 'business', wave: '2B', milestone: 'M5', featureName: 'Business PDF Generator', requiresFileInput: false, usesWasm: false },
  { id: 'margin-markup-calculator', category: 'business', wave: '2B', milestone: 'M5', featureName: 'Profit Margin, Markup, Break-even & Commission Calculators', requiresFileInput: false, usesWasm: false },

  // M5 — social (1)
  { id: 'social-media-kit', category: 'social', wave: '2C', milestone: 'M5', featureName: 'Social Media Kit', requiresFileInput: false, usesWasm: false },
];

export const PHASE2_ENHANCED_TOOLS: ReadonlyArray<{ id: string; category: RegistryCategoryId; description: string }> = [
  { id: 'regex-tester', category: 'dev', description: 'Regex Patterns Library added to regex-tester' },
];

export const ALL_EXPECTED_TOOLS: ReadonlyArray<{ id: string; category: RegistryCategoryId }> = [
  ...PHASE1_BASELINE_TOOLS,
  ...PHASE2_NEW_TOOLS.map(({ id, category }) => ({ id, category })),
];

export const EXPECTED_CATEGORY_COUNTS: Record<RegistryCategoryId, number> = {
  images: 16,
  pdf: 13,
  media: 7,
  data: 11,
  dev: 9,
  text: 5,
  design: 5,
  security: 4,
  files: 3,
  utilities: 3,
  business: 2,
  social: 1,
};

export const WASM_TOOL_IDS: ReadonlyArray<string> = PHASE2_NEW_TOOLS.filter((t) => t.usesWasm).map(
  (t) => t.id,
);

export const CATEGORY_SAMPLE_SEARCH_TERMS: Record<RegistryCategoryId, string> = {
  images: 'favicon',
  pdf: 'pdf',
  media: 'gif',
  data: 'sql',
  dev: 'jwt',
  text: 'markdown',
  design: 'paleta',
  security: 'aes',
  files: 'zip',
  utilities: 'unidade',
  business: 'margem',
  social: 'utm',
};
