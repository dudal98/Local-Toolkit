# Phase 2 E2E Test Suite Ready (`local-toolkit`)

## Runner & Typecheck Commands (Windows PowerShell)
- **E2E Typecheck**:
  ```powershell
  npx.cmd tsc -p tsconfig.e2e.json --noEmit
  ```
- **Full E2E Suite (Phase 1 Baseline + Phase 2 Expansion)**:
  ```powershell
  npx.cmd vitest run --config vitest.e2e.config.ts
  ```
- **Phase 1 Baseline Only (246 cases)**:
  ```powershell
  npx.cmd vitest run --config vitest.e2e.config.ts e2e/tier1-features.e2e.ts e2e/tier2-boundaries.e2e.ts e2e/tier3-combinations.e2e.ts e2e/tier4-scenarios.e2e.ts
  ```
- **Phase 2 E2E Suite Only (114 cases)**:
  ```powershell
  npx.cmd vitest run --config vitest.e2e.config.ts e2e/phase2-tier1.e2e.ts e2e/phase2-tier2.e2e.ts e2e/phase2-tier3.e2e.ts e2e/phase2-tier4.e2e.ts
  ```

## Test Suite Inventory
| File | Purpose | Cases |
|---|---|---:|
| `TEST_INFRA.md` | Expanded 12-category, 79-tool E2E architecture & feature inventory | — |
| `e2e/helpers/phase2-catalog.ts` | Canonical 12-category / 79-tool manifest (19 Phase 1 + 60 Phase 2 + `regex-tester` enhancement) | — |
| `e2e/helpers/phase2-fixtures.ts` | ICO (`ICONDIR`), WAV PCM, GIF (`gifenc`), magic-byte, zip-slip, PBKDF2+AES-256-GCM, HMAC/HS256 JWT, UUID v4/v7, TOTP helpers | — |
| `e2e/phase2-tier1.e2e.ts` | Tier 1: M1 foundation, all 12 categories, 60 Phase 2 SSR tool contracts, `regex-tester` patterns, domain protocol/library checks | 81 |
| `e2e/phase2-tier2.e2e.ts` | Tier 2: Boundaries, XSS (`dompurify`) contracts, zip-slip guard, AES-GCM tamper/wrong-pass, JWT `alg=none`/malformed, WASM/PDF/WAV/math edges | 14 |
| `e2e/phase2-tier3.e2e.ts` | Tier 3: Cross-feature multi-tool pipelines across data, text, security, files, PDF, images, media, design, utilities, business, social | 12 |
| `e2e/phase2-tier4.e2e.ts` | Tier 4: Real-world workflows, full 12-category / 79-tool SSR smoke, `dist/` zero-CDN + 79 chunks + PDF worker + all 3 `.wasm` families audit | 7 |
| **Phase 2 Total** | **`phase2-tier1..4.e2e.ts`** | **114** |
| **Combined Total** | **Phase 1 (`246`) + Phase 2 (`114`)** | **360** |

## Pre-M2–M5 vs Post-M5 Verification Status
- **Typecheck (`npx.cmd tsc -p tsconfig.e2e.json --noEmit`)**: **PASS (exit 0)** right now and after M2–M5.
- **Phase 2 E2E Pre-M2–M5 Baseline (`114` tests)**:
  - **45 passed**: 100% of algorithmic, binary protocol, Web Crypto, local library (`marked`, `gifenc`, `pdf-lib`, `pdfjs-dist`, `jszip`, `diff`, `qrcode`), and M1 `ffmpeg.ts` / `pdf-wasm.ts` / `Home.tsx` tests pass immediately.
  - **69 expected pre-implementation failures**: Exclusively assert not-yet-implemented M2–M5 artifacts (60 Phase 2 tool registrations/SSR modules, `TOOLS.length >= 79`, `Layout` populated 12-category groups, `regex-tester` expanded Patterns Library, `dompurify` source checks on uncreated M4 tools, `universal-drop` registry parity, and `dist/` Phase 2 chunks + `.wasm` assets for `@ffmpeg/core`, `@neslinesli93/qpdf-wasm`, and `@jsquash/avif`). Zero false passes.
- **Phase 1 E2E Note (Escalation)**:
  - `e2e/tier1-features.e2e.ts` `T1-F20-04` currently reports 1 failure (`245/246` passed) because concurrent M5 work added `src/utils/social.test.ts` calling `cleanTrackingUrl('https://...')`, which triggers `T1-F20-04`'s regex `/(?:src|href|url|...)\s*[:=(]\s*["'\`]https?:\/\//i` on `.test.ts` files under `src/`.
- **Post-M5 (M7 Final Integration after `npm.cmd run build`)**:
  - Expected result once M2–M5 complete and `npm.cmd run build` runs: `tsc -p tsconfig.e2e.json --noEmit` exits `0` and `vitest run --config vitest.e2e.config.ts` passes 100% (`360/360`).

## Full 12-Category / 61-Item Phase 2 Checklist
- **M1 Platform Foundation (1 item)**: 12 categories (`ALL_CATEGORY_IDS`), `Layout` & `Home` scaling, `ffmpeg.ts` & `pdf-wasm.ts` local WASM configs, Phase 1 unfreeze (`P2-T1-M1-01..04`, `T4-P2-06..07`)
- **`images` (+11)**: `image-crop`, `image-redact`, `favicon-generator`, `image-palette`, `image-grid-splitter`, `image-photo-editor`, `screenshot-studio`, `profile-picture-maker`, `og-image-maker`, `meme-generator`, `avif-converter`
- **`design` (+5)**: `font-preview`, `type-scale`, `palette-generator`, `background-generator`, `css-ui-generators`
- **`pdf` (+8)**: `pdf-watermark`, `pdf-word-counter`, `pdf-crop`, `scan-to-pdf`, `markdown-to-pdf`, `pdf-compress`, `pdf-security`, `pdf-studio`
- **`media` (+7)**: `video-frame-extractor`, `audio-waveform`, `audio-inspector`, `audio-trimmer`, `media-converter`, `video-trimmer`, `gif-maker`
- **`data` (+6)**: `csv-studio`, `tsv-csv-converter`, `json-studio`, `xml-formatter`, `sql-formatter`, `mock-data-generator`
- **`dev` (+5 new + 1 enhancement)**: `uuid-generator`, `jwt-decoder`, `hmac-generator`, `timestamp-converter`, `regex-tester` (Patterns Library), `svg-inspector`
- **`text` (+5)**: `text-analyzer`, `markdown-editor`, `markdown-diff`, `social-line-break`, `text-transforms`
- **`files` (+3)**: `file-type-checker`, `universal-drop`, `zip-manager`
- **`security` (+4)**: `password-generator`, `text-redactor`, `file-encryption`, `secret-generator`
- **`utilities` (+3)**: `unit-converter`, `aspect-ratio-calculator`, `financial-math-calculator`
- **`business` (+2)**: `business-pdf-generator`, `margin-markup-calculator`
- **`social` (+1)**: `social-media-kit`
