# E2E Test Infra: local-toolkit (Phase 1 Baseline + Phase 2 Expansion)

## Test Philosophy
- **Opaque-box, requirement-driven**: Derived strictly from `ORIGINAL_REQUEST.md`, `ROADMAP.md`, `PROJECT.md`, and `src/registry/tools.ts`, with zero coupling to unimplemented internal helper symbol names in `src/utils/*.ts`.
- **Opaque-Box Layer Boundary vs. M7 Tier 5 White-Box Hardening**: `e2e/phase2-tier1..4.e2e.ts` intentionally operates at the opaque-box layer pre-M2–M4 — verifying the 12-category registry, SSR safety of all 79 `/src/tools/<category>/<id>.tsx` components, `src/utils/{ffmpeg,pdf-wasm}.ts` loaders, `dompurify` source contracts, `universal-drop` registry parity, reference binary/crypto protocols, and `dist/` zero-CDN / local WASM (`ffmpeg-core`, `qpdf`, `avif_dec`, `avif_enc`) bundling without coupling to unimplemented internal `src/utils/*` symbol names. Consequently, **M7 Phase 2 (Tier 5 white-box adversarial hardening)** must add direct runtime and DOM verification against the implemented `src/utils/*.ts` and `src/tools/**` modules — specifically exercising `zip-manager` zip-slip rejection, `file-encryption` PBKDF2+AES-256-GCM implementation, `pdf-studio` rasterized redaction, and runtime `DOMPurify` XSS execution (`markdown-editor`, `markdown-diff`, `svg-inspector` under `jsdom`/browser DOM).
- **100% Offline-First**: Runs entirely locally on installed `vitest` (`2.1.x`), `vite` (`6.x`), `node` (`>=22` with native `globalThis.crypto.subtle`), `react-dom/server` (`renderToStaticMarkup`), and locally bundled runtime packages (`pdf-lib`, `pdfjs-dist/legacy/build/pdf.mjs`, `jszip`, `qrcode`, `js-yaml`, `diff`, `marked`, `dompurify`, `gifenc`). Zero network downloads, zero external CDNs, zero modification to `package.json`, `tsconfig.json`, or `src/`.
- **Zero False Passes**: Pre-M2–M5 typechecking (`tsc -p tsconfig.e2e.json --noEmit`) always exits `0` via dynamic `loadSrcModule`, while `vitest run --config vitest.e2e.config.ts` genuinely asserts against real registry slices, `/src/tools/<category>/<id>.tsx` SSR modules, `regex-tester` expansion, and `dist/` WASM/chunk assets — failing fast on unimplemented M2–M5 items until those milestones and `npm.cmd run build` complete.
- **Methodology**: Category-Partition + Boundary Value Analysis (BVA) + Pairwise Combinatorial Testing + Real-World Workload Testing across Tiers 1–4.

## Catalog Scope (12 Categories, 79 Tools = 19 Phase 1 + 60 New Phase 2 + `regex-tester` Enhancement)

### Categories (`ALL_CATEGORY_IDS`)
`images` (16), `pdf` (13), `media` (7), `data` (11), `dev` (9), `text` (5), `design` (5), `security` (4), `files` (3), `utilities` (3), `business` (2), `social` (1).

### Phase 1 Baseline Feature Inventory (21 Features — Preserved Unbroken, 246 Cases)
| # | Feature | Source (requirement) | Tier 1 | Tier 2 | Tier 3 | Tier 4 |
|---|---------|---------------------|:------:|:------:|:------:|:------:|
| F01–F05 | `image-convert`, `image-compress`, `image-resize`, `image-strip-exif`, `svg-to-image` | `ORIGINAL_REQUEST`, `tools.ts` | 25 | 25 | ✓ | ✓ |
| F06–F10 | `pdf-merge`, `pdf-split`, `images-to-pdf`, `pdf-to-images`, `pdf-organize` | `ORIGINAL_REQUEST`, `tools.ts` | 25 | 25 | ✓ | ✓ |
| F11–F15 | `json-yaml-formatter`, `csv-json-converter`, `base64-url-tool`, `hash-generator`, `text-diff` | `ORIGINAL_REQUEST`, `tools.ts` | 25 | 25 | ✓ | ✓ |
| F16–F19 | `qr-generator`, `color-converter`, `css-generators`, `regex-tester` | `ORIGINAL_REQUEST`, `tools.ts` | 20 | 20 | ✓ | ✓ |
| F20 | `offline-bundle-compliance` | `ORIGINAL_REQUEST` R3, `PROJECT.md` | 5 | 5 | ✓ | ✓ |
| F21 | `jellykit-roadmap-r4` | `ROADMAP.md`, `PROJECT.md` | 5 | 5 | ✓ | ✓ |

### Phase 2 Feature Inventory (61 Functional Items across `ROADMAP.md` 3.1–3.10 & Section 4)
| Group / Category | Items Covered | Phase 2 Tool IDs / Scope | Wave / Milestone |
|---|---|---|---|
| **Platform Foundation** | 12 categories, `Layout` / `Home` scaling, local WASM loaders (`ffmpeg.ts`, `pdf-wasm.ts`), unfreeze | `ALL_CATEGORY_IDS`, `CATEGORIES`, `TOOLS`, `vite.config.ts` | M1 |
| **Images (`images`, +11)** | Crop, Blur/Redact, Favicon (`.ico`), Palette, Grid Splitter, Photo Editor, Screenshot Studio, Profile Picture, OG Image (1200x630), Meme Generator, AVIF (`@jsquash/avif`) | `image-crop`, `image-redact`, `favicon-generator`, `image-palette`, `image-grid-splitter`, `image-photo-editor`, `screenshot-studio`, `profile-picture-maker`, `og-image-maker`, `meme-generator`, `avif-converter` | 2A–2C / M2 |
| **Design (`design`, +5)** | Font Preview (`FontFace`), Type Scale (`clamp()`), Palette Generator, Background & CSS Noise, CSS UI Generators | `font-preview`, `type-scale`, `palette-generator`, `background-generator`, `css-ui-generators` | 2B / M2 |
| **PDFs (`pdf`, +8)** | Watermark, Word Counter, Crop, Scan to PDF, Markdown to PDF, Compress (`qpdf-wasm`), Security (`qpdf-wasm`), Studio + Rasterized Redaction | `pdf-watermark`, `pdf-word-counter`, `pdf-crop`, `scan-to-pdf`, `markdown-to-pdf`, `pdf-compress`, `pdf-security`, `pdf-studio` | 2A–2C / M3 |
| **Media (`media`, +7)** | Video Frame Extractor, Audio Waveform, Audio Inspector, Audio Trimmer, Media Converter (`ffmpeg.wasm`), Video Trimmer (`ffmpeg.wasm`), GIF Maker (`gifenc` + `ffmpeg.wasm`) | `video-frame-extractor`, `audio-waveform`, `audio-inspector`, `audio-trimmer`, `media-converter`, `video-trimmer`, `gif-maker` | 2B–2C / M3 |
| **Data (`data`, +6)** | CSV Studio, TSV<->CSV, JSON Studio/Schema/Diff, XML Formatter, SQL Formatter/IN-clause, Mock Data Generator | `csv-studio`, `tsv-csv-converter`, `json-studio`, `xml-formatter`, `sql-formatter`, `mock-data-generator` | 2A / M4 |
| **Dev (`dev`, +5 + 1 enhance)** | UUID v4/v7/NanoID, JWT Decoder/Verify, HMAC, Unix Timestamp, `regex-tester` Patterns Library, SVG Inspector (`dompurify`) | `uuid-generator`, `jwt-decoder`, `hmac-generator`, `timestamp-converter`, `regex-tester` (enhanced), `svg-inspector` | 2A / M4 |
| **Text (`text`, +5)** | Word/Char Analyzer, Markdown Editor (`marked`+`dompurify`), Markdown Diff, Social Line Break, Case/Slug/Lorem | `text-analyzer`, `markdown-editor`, `markdown-diff`, `social-line-break`, `text-transforms` | 2A–2B / M4 |
| **Files (`files`, +3)** | File Type Checker (Magic Bytes), Universal Drop router, ZIP Manager (zip-slip guarded) | `file-type-checker`, `universal-drop`, `zip-manager` | 2A / M5 |
| **Security (`security`, +4)** | Password Generator (CSPRNG), Text Redactor (PII), File Encryption (PBKDF2+AES-256-GCM), Secret/TOTP Generator | `password-generator`, `text-redactor`, `file-encryption`, `secret-generator` | 2A / M5 |
| **Utilities (`utilities`, +3)** | Unit Converters (SI/IEC/Temp/etc.), Aspect Ratio Calculator, Financial & Math Calculators | `unit-converter`, `aspect-ratio-calculator`, `financial-math-calculator` | 2B / M5 |
| **Business (`business`, +2)** | Business PDF Generator (Invoice/Receipt/Quote/Packing/Expense), Margin/Markup/Break-even/Commission | `business-pdf-generator`, `margin-markup-calculator` | 2B / M5 |
| **Social (`social`, +1)** | Social Media Kit (Image Sizing, Char Limits, URL UTM Cleaner) | `social-media-kit` | 2C / M5 |

## Test Architecture
- **Test runner command**: `npx.cmd vitest run --config vitest.e2e.config.ts`
- **Typecheck command**: `npx.cmd tsc -p tsconfig.e2e.json --noEmit`
- **Vitest Node + Vite `ssrLoadModule` Design**:
  - `vitest.e2e.config.ts` runs in `environment: 'node'`, `fileParallelism: false`, `testTimeout: 30_000`, `include: ['e2e/**/*.e2e.ts']`.
  - `tsconfig.e2e.json` extends `tsconfig.json` (`strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`) with `"types": ["node"]` and `"include": ["vitest.e2e.config.ts", "e2e/**/*.ts"]`.
  - Dynamic `/src/...` imports use Vite's `ssrLoadModule` (`e2e/helpers/vite-loader.ts`) + `react-dom/server` (`renderToStaticMarkup` with `localStorage` stub). Every `.e2e.ts` suite closes the Vite dev server in `afterAll(() => closeViteLoader())`.
  - **Node runtime caveats**: `DOMPurify.isSupported === false` in raw Node without `jsdom`, so XSS sanitization is verified via strict import/usage source contracts on `markdown-editor.tsx`, `markdown-diff.tsx`, and `svg-inspector.tsx` plus SSR safety and raw payload checks. `gifenc` is accessed via a CJS/ESM-safe wrapper (`getGifenc()` in `e2e/helpers/phase2-fixtures.ts`). Browser-only WASM loaders (`loadFFmpeg()`, `loadQpdfWasm()`) are verified via their pure Node-testable config/CLI builders, SSR error guards, and `dist/assets/*.wasm` bundle checks.
- **Pre-M2–M5 vs Post-M5 Verification Semantics**:
  - **Pre-M2–M5**:
    - `npx.cmd tsc -p tsconfig.e2e.json --noEmit` exits `0`.
    - Phase 1 baseline suite (`e2e/tier1-features.e2e.ts`..`e2e/tier4-scenarios.e2e.ts`) passes `246/246` (exit `0`).
    - Phase 2 suite (`e2e/phase2-tier1.e2e.ts`..`e2e/phase2-tier4.e2e.ts`) passes all pure algorithmic, binary protocol, Web Crypto, local library, and M1 WASM-loader tests, failing *only* on unimplemented M2–M5 registry entries/SSR tool modules, `regex-tester` pattern expansion, DOMPurify source contracts on uncreated tool files, and unbuilt `dist/` Phase 2 chunks/WASM binaries.
  - **Post-M5 (after `npm.cmd run build` in M7)**:
    - Both `npx.cmd tsc -p tsconfig.e2e.json --noEmit` and `npx.cmd vitest run --config vitest.e2e.config.ts` pass 100% with exit code `0`, followed by M7 Tier 5 white-box hardening against `src/utils/*.ts` and runtime DOM/XSS behavior.
- **Directory layout**:
  ```text
  C:\Users\User\.gemini\antigravity\scratch\local-toolkit\
  ├── TEST_INFRA.md
  ├── TEST_READY.md
  ├── vitest.e2e.config.ts
  ├── tsconfig.e2e.json
  └── e2e/
      ├── helpers/
      │   ├── vite-loader.ts
      │   ├── fixtures.ts
      │   ├── phase2-catalog.ts
      │   └── phase2-fixtures.ts
      ├── tier1-features.e2e.ts
      ├── tier2-boundaries.e2e.ts
      ├── tier3-combinations.e2e.ts
      ├── tier4-scenarios.e2e.ts
      ├── phase2-tier1.e2e.ts
      ├── phase2-tier2.e2e.ts
      ├── phase2-tier3.e2e.ts
      └── phase2-tier4.e2e.ts
  ```

## M7: Tier 5 (white-box adversarial hardening), concluído em 02/12/2026

Dois arquivos novos rodam junto com a suíte E2E (`npx.cmd vitest run --config vitest.e2e.config.ts`):

- `e2e/phase2-tier5-whitebox.e2e.ts` (Node, 25 testes): importa `src/utils/*` diretamente e ataca:
  - zip-slip na leitura e na criação, zip bomb (inclusive com tamanho declarado falso) e limite de entradas;
  - adulteração de cada região do pacote PBKDF2 + AES-256-GCM, iterações fora do intervalo e pacotes truncados;
  - ausência de texto e de metadados sensíveis após a redação rasterizada do PDF Studio;
  - injeção de fórmulas em CSV, injeção na cláusula `IN` e strings preservadas no SQL;
  - XML com entidades e entradas patológicas;
  - JWT `alg: none` ou adulterado e HMAC truncado;
  - caracteres bidi/invisíveis.
- `e2e/phase2-tier5-dom.e2e.ts` (`jsdom`, 4 testes): monta `markdown-editor`, `markdown-diff` e `svg-inspector` com React num DOM real e confirma que 10 vetores de XSS são removidos pelo DOMPurify e nenhum executa.

Correções feitas a partir desses testes:
- `createZip` passou a reescrever caminhos com `..` no meio.
- `extractZipEntries` ganhou limites de bytes (1 GB, verificado em fluxo) e de entradas (20 000).
- O CSV Studio passou a neutralizar fórmulas na exportação.
- O validador de XML passou a rejeitar `<` solto, sem varredura quadrática.
- A limpeza de texto passou a remover controles bidi.
- O slug passou a usar NFKD.

Dependência de teste adicionada: `jsdom` (somente `devDependencies`).
