# Roadmap e Análise de Lacunas (Jellykit → Local Toolkit Fase 2)

> **Status (02/12/2026):** a **Fase 2 está implementada**. O catálogo em `src/registry/tools.ts` passou de **19 ferramentas em 4 categorias** (Fase 1, inventariada na seção 2) para **79 ferramentas em 12 categorias**. A verificação atualizada contra o catálogo de [`https://jellykit.site/`](https://jellykit.site/) e a proposta de Fase 3 estão em [`JELLYKIT_GAPS.md`](JELLYKIT_GAPS.md) (resumo na seção 6). As seções 2 a 5 abaixo preservam a análise original que originou a Fase 2.
>
> **Aviso de Escopo — Requisito R4 (histórico):** este documento nasceu como avaliação comparativa entre o Jellykit e a **Fase 1**, com caráter exclusivamente documental. Na Fase 1, o catálogo ficou fixo em **19 ferramentas** distribuídas em **4 categorias** (`images`, `pdf`, `data`, `dev`).

> **Invariante Arquitetural (100% Local e Offline-First):** Toda ferramenta futura listada neste roadmap deve manter execução estritamente *client-side* no navegador, com **zero chamadas de backend**, **zero uploads**, **zero telemetria/analytics** e **zero CDNs externas** (todas as bibliotecas e eventuais módulos WebAssembly/Workers devem ser empacotados localmente no bundle).

---

## 1. Resumo Comparativo: Fase 1, Fase 2 e `jellykit.site`

| Dimensão | `local-toolkit` (Fase 1) | `local-toolkit` (Fase 2, atual) | `https://jellykit.site/` (Referência, 02/12/2026) |
|---|---|---|---|
| **Quantidade de ferramentas** | **19 ferramentas** | **79 ferramentas** (cobrem 259 das 546 funções do Jellykit) | **546 ferramentas únicas** (anuncia "540+") |
| **Categorias** | **4 categorias** (`images`, `pdf`, `data`, `dev`) | **12 categorias** | **12 categorias com ferramentas** (+ "Career", vazia) |
| **Modelo de execução** | 100% client-side, offline-first (`Canvas`, `Blob`, Web Crypto, deps locais) | Idem, + WebAssembly local (`ffmpeg.wasm`, QPDF, AVIF), Web Audio e DOMPurify | 100% client-side (JS, Canvas, Web Workers, Web Crypto, WebAssembly) |
| **Roteamento inteligente** | Catálogo lateral com busca (`Ctrl+K`) + `DropZone` por ferramenta | Idem, + `universal-drop` (magic bytes, SHA-256 e recomendação de ferramenta) | Universal Drop (detecção automática por MIME/extensão) + catálogo |

---

## 2. Inventário Completo da Fase 1 (19 Ferramentas em `src/registry/tools.ts`)

### 2.1 Imagens (`images` — 5 ferramentas)

| ID (`tools.ts`) | Nome na UI | Arquivo Alvo | Engine / Biblioteca Local | Equivalente no Jellykit |
|---|---|---|---|---|
| `image-convert` | Conversor de Imagens | `src/tools/images/image-convert.tsx` | HTML5 Canvas, `createImageBitmap`, `Blob`, `jszip` | Image Converter (PNG/JPEG/WebP/SVG) |
| `image-compress` | Compressor de Imagens | `src/tools/images/image-compress.tsx` | HTML5 Canvas, `Blob`, `jszip` | Image Compressor |
| `image-resize` | Redimensionador de Imagens | `src/tools/images/image-resize.tsx` | HTML5 Canvas, `Blob`, `jszip` | Image Resizer |
| `image-strip-exif` | Remover Metadados (EXIF) | `src/tools/images/image-strip-exif.tsx` | HTML5 Canvas (`imageOrientation: 'from-image'`), `jszip` | EXIF / Metadata Remover |
| `svg-to-image` | SVG para PNG / WebP | `src/tools/images/svg-to-image.tsx` | DOM `Image` / `Blob` SVG + HTML5 Canvas, `jszip` | SVG to PNG / Rasterizer |

### 2.2 PDFs (`pdf` — 5 ferramentas)

| ID (`tools.ts`) | Nome na UI | Arquivo Alvo | Engine / Biblioteca Local | Equivalente no Jellykit |
|---|---|---|---|---|
| `pdf-merge` | Juntar PDFs | `src/tools/pdf/pdf-merge.tsx` | `pdf-lib` | Merge PDF |
| `pdf-split` | Dividir / Extrair PDF | `src/tools/pdf/pdf-split.tsx` | `pdf-lib`, `jszip` | Split PDF / Extract Pages |
| `images-to-pdf` | Imagens para PDF | `src/tools/pdf/images-to-pdf.tsx` | `pdf-lib` (+ Canvas para transcodificação WebP→PNG) | Images to PDF |
| `pdf-to-images` | PDF para Imagens | `src/tools/pdf/pdf-to-images.tsx` | `pdfjs-dist` (worker local `?url`), HTML5 Canvas, `jszip` | PDF to Images (PNG/JPEG) |
| `pdf-organize` | Organizar / Rotacionar PDF | `src/tools/pdf/pdf-organize.tsx` | `pdfjs-dist` (miniaturas) + `pdf-lib` (exportação) | Organize / Rotate / Delete PDF Pages |

### 2.3 Texto & Dados (`data` — 5 ferramentas)

| ID (`tools.ts`) | Nome na UI | Arquivo Alvo | Engine / Biblioteca Local | Equivalente no Jellykit |
|---|---|---|---|---|
| `json-yaml-formatter` | Formatador JSON / YAML | `src/tools/data/json-yaml-formatter.tsx` | `JSON` nativo + `js-yaml` | JSON Formatter / YAML Converter |
| `csv-json-converter` | Conversor CSV ↔ JSON | `src/tools/data/csv-json-converter.tsx` | Parser/serializador Pure TS (RFC-4180) | CSV to JSON / JSON to CSV |
| `base64-url-tool` | Base64 & URL Encoder | `src/tools/data/base64-url-tool.tsx` | `TextEncoder`/`TextDecoder` + `encodeURIComponent` + `FileReader` | Base64 Encoder/Decoder & URL Encoder |
| `hash-generator` | Gerador de Hash (Web Crypto) | `src/tools/data/hash-generator.tsx` | Web Crypto API (`crypto.subtle.digest`) | Hash Generator (SHA-1/256/384/512) |
| `text-diff` | Comparador de Textos (Diff) | `src/tools/data/text-diff.tsx` | `diff` (`diffLines`, `diffWords`, `diffChars`) | Text Diff Checker |

### 2.4 Design & Dev (`dev` — 4 ferramentas)

| ID (`tools.ts`) | Nome na UI | Arquivo Alvo | Engine / Biblioteca Local | Equivalente no Jellykit |
|---|---|---|---|---|
| `qr-generator` | Gerador de QR Code | `src/tools/dev/qr-generator.tsx` | `qrcode` (SVG + Canvas PNG) | QR Code Generator |
| `color-converter` | Conversor de Cores & Contraste | `src/tools/dev/color-converter.tsx` | Pure TS (HEX/RGB/HSL + cálculo WCAG 2.1) | Color Converter & Contrast Checker |
| `css-generators` | Gerador de Gradiente & Sombra CSS | `src/tools/dev/css-generators.tsx` | Pure TS + preview CSS em tempo real | CSS Gradient & Box-Shadow Generators |
| `regex-tester` | Testador de Regex | `src/tools/dev/regex-tester.tsx` | `RegExp` nativo com proteção contra match de comprimento zero | Regex Tester |

---

## 3. Backlog Fase 2 por Categoria do Jellykit (Análise de Lacunas)

As subseções abaixo catalogam as ferramentas e famílias funcionais presentes em `https://jellykit.site/` que ficaram fora da Fase 1.

### 3.1 Imagens (~100 ferramentas no Jellykit · 5 na Fase 1)

| Ferramenta / Grupo Omitido | Descrição Funcional | Notas de Implementação Offline |
|---|---|---|
| **Image Cropper** | Recorte interativo livre ou com proporções fixas (1:1, 16:9, 4:3) | HTML5 Canvas (`drawImage` com retângulo de origem) |
| **Blur & Redact / Pixelate** | Ocultação/borrão/pixelização seletiva de áreas sensíveis em imagens | HTML5 Canvas (regiões com `ctx.filter = 'blur(...)'` ou downscale/upscale nearest-neighbor) |
| **Photo Editor** | Ajustes de brilho, contraste, saturação, filtros, texto e formas | HTML5 Canvas 2D / WebGL shaders locais |
| **Screenshot Studio** | Mockup de capturas com fundo gradiente, borda arredondada e sombra | HTML5 Canvas com exportação PNG/WebP |
| **Profile Picture Maker** | Recorte circular, bordas, fundos e tamanhos para avatar | HTML5 Canvas (`clip()` circular) |
| **Social / OG Link-Preview Image Maker** | Geração de imagens Open Graph (1200×630) e cards sociais | HTML5 Canvas / SVG→PNG |
| **Image Grid Splitter** | Fatiamento de imagem em grade (ex.: 3×3 para feeds, spritesheets) | HTML5 Canvas + `jszip` (já instalado) |
| **Palette from Image** | Extração de cores dominantes de uma imagem (HEX/RGB/HSL) | HTML5 Canvas (`getImageData`) + quantização median-cut / k-means em Pure TS |
| **Favicon Generator (ICO/PNG)** | Geração de conjunto `favicon.ico` + PNGs (16, 32, 48, 180, 192, 512) | HTML5 Canvas + empacotador binário `.ico` Pure TS + `jszip` |
| **Meme Generator** | Adição de legendas estilizadas e exportação local | HTML5 Canvas (`fillText` / `strokeText`) |
| **Conversão AVIF** | Codificação/decodificação AVIF em lote | Detecção de suporte nativo do Canvas ou codec WASM local (ex.: `@jsquash/avif`) |

### 3.2 PDFs (60+ ferramentas no Jellykit · 5 na Fase 1)

| Ferramenta / Grupo Omitido | Descrição Funcional | Notas de Implementação Offline |
|---|---|---|
| **Watermark PDF** | Inserção de marca d'água de texto ou imagem com opacidade, rotação e posição | `pdf-lib` (já instalado) |
| **PDF Word Counter** | Contagem de palavras, caracteres e páginas por documento | `pdfjs-dist` (`page.getTextContent()`, já instalado) |
| **Crop PDF** | Ajuste de `CropBox`/`MediaBox` por página ou lote | `pdf-lib` (já instalado) |
| **Scan to PDF** | Captura ou upload com filtros de alto contraste / binarização para PDF | HTML5 Canvas + `pdf-lib` |
| **Markdown to PDF** | Conversão de texto Markdown estilizado para PDF paginado | Parser Markdown local + `pdf-lib` ou impressão CSS / canvas paginado |
| **PDF Studio / Editor** | Anotações, desenho livre, assinatura manuscrita, preenchimento de formulários e tarja (redact) | `pdfjs-dist` + camada SVG/Canvas + `pdf-lib` (para tarja segura, exige rasterização das páginas editadas para não manter texto subjacente) |
| **Compress PDF** | Recompressão de streams/imagens embutidas e limpeza de objetos | `pdfjs-dist` + re-empacotamento ou `qpdf-wasm` / `mupdf-wasm` local |
| **Unlock / Protect PDF** | Remoção ou adição de senha e permissões de criptografia | `qpdf-wasm` / `muPDF` WASM local ou biblioteca dedicada de criptografia PDF (`pdf-lib` padrão não cifra) |

### 3.3 Mídia — Áudio & Vídeo (41+ ferramentas no Jellykit · 0 na Fase 1)

> Nota: Esta categoria foi explicitamente adiada na Fase 1 conforme registrado no plano de implementação (`ffmpeg.wasm`).

| Ferramenta / Grupo Omitido | Descrição Funcional | Notas de Implementação Offline |
|---|---|---|
| **Video Frame Extractor** | Extração de quadros específicos ou em intervalo de vídeos | `<video>` + `seeked` + HTML5 Canvas (viável **sem** `ffmpeg.wasm`) |
| **Waveform / Spectrogram Viewer** | Visualização de forma de onda e espectrograma de áudios | Web Audio API (`AudioContext.decodeAudioData` + `AnalyserNode`/FFT em Canvas — **sem** `ffmpeg.wasm`) |
| **Audio Inspector** | Leitura de duração, taxa de amostragem, canais e tags locais | Web Audio API + parser de cabeçalhos WAV/MP3/FLAC |
| **Audio Trimmer / Volume & Fade** | Corte de trechos, ganho, fade-in/fade-out com exportação WAV/MP3 | Web Audio API (`OfflineAudioContext` para WAV; `ffmpeg.wasm` ou `lamejs` local para MP3) |
| **Audio / Media Converter** | Conversão entre MP3, WAV, OGG, AAC, MP4, WebM | `ffmpeg.wasm` empacotado localmente |
| **Video Trimmer** | Corte de clipes de vídeo no navegador | `ffmpeg.wasm` empacotado localmente |
| **GIF Maker** | Conversão de vídeo ou sequência de imagens para GIF animado | `ffmpeg.wasm` ou encoder GIF em Pure TS (`gifenc` / Worker) |

### 3.4 Dados & Formatos (2 na Fase 1)

| Ferramenta / Grupo Omitido | Descrição Funcional | Notas de Implementação Offline |
|---|---|---|
| **CSV Studio / Analyzer / Cleaner** | Tabela interativa, estatísticas de colunas, remoção de duplicatas e trim | Pure TS (extensão do parser RFC-4180) |
| **TSV ↔ CSV** | Conversão bidirecional entre TSV, CSV e delimitadores customizados | Pure TS |
| **JSON Studio / Schema Generator / JSON Diff** | Visualizador em árvore, inferência de JSON Schema e diff estrutural | Pure TS + `diff` (já instalado) |
| **XML Formatter & Validator** | Indentação, minificação e validação de sintaxe XML | `DOMParser` nativo (`application/xml`) + formatador Pure TS |
| **SQL Formatter / Minifier / IN-Clause Generator** | Formatação de queries SQL e geração de cláusulas `IN (...)` a partir de listas | Pure TS (ou `sql-formatter` local) |
| **Mock Data Generator** | Geração de massa de dados fictícios (CSV/JSON/SQL) | Pure TS + `crypto.getRandomValues` |

### 3.5 Desenvolvedor & Código (4 na Fase 1 entre `data` e `dev`)

| Ferramenta / Grupo Omitido | Descrição Funcional | Notas de Implementação Offline |
|---|---|---|
| **UUID Generator (v4 / v7)** | Geração em lote de UUID v4 e UUID v7 (ordenável por tempo) | `crypto.randomUUID()` / `crypto.getRandomValues()` |
| **JWT Decoder & Inspector** | Decodificação de Header/Payload/expiração + verificação HMAC opcional | Pure TS (`atob`/UTF-8) + `crypto.subtle` (HMAC SHA-256/384/512) |
| **HMAC Generator** | Assinatura HMAC-SHA256 / SHA-512 com chave secreta local | Web Crypto API (`crypto.subtle.importKey` + `sign`) |
| **Unix Timestamp Converter** | Conversão entre epoch (s/ms/ns), ISO 8601 e fusos locais | `Date` / `Intl.DateTimeFormat` nativos |
| **Regex Patterns Library** | Biblioteca de expressões comuns (e-mail, URL, CPF/CNPJ, IPv4, semver) | Pure TS (integrável ao `regex-tester`) |
| **SVG Viewer / Optimizer / Inspector** | Preview seguro, inspeção de `viewBox`/paths e otimização de SVG | Pure TS / `svgo` (build browser empacotado localmente) |
| **File Type Checker (Magic Bytes)** | Identificação real do tipo de arquivo pelos bytes de assinatura (não pela extensão) | `File.slice(0, N).arrayBuffer()` + tabela de magic bytes Pure TS |

### 3.6 Texto & Escrita (0 diretos na Fase 1 além de `text-diff`)

| Ferramenta / Grupo Omitido | Descrição Funcional | Notas de Implementação Offline |
|---|---|---|
| **Word / Character Counter & Text Analyzer** | Contagem de palavras, caracteres, frases, parágrafos, tempo de leitura e frequência | Pure TS (`Intl.Segmenter` quando disponível + fallback) |
| **Markdown Editor & Sanitized Preview** | Editor lado a lado com preview HTML sanitizado e exportação `.md`/`.html` | Parser Markdown local + sanitização estrita anti-XSS (ex.: `marked` + `dompurify`) |
| **Markdown Diff** | Comparação visual de documentos Markdown | `diff` (já instalado) + preview sanitizado |
| **Social Line Break Formatter** | Preservação de quebras de linha e espaçamento invisível para redes sociais | Pure TS |
| **Case Converter / Slug / Lorem Ipsum** | `camelCase`, `snake_case`, `kebab-case`, slugs normalizados (sem acentos) e texto placeholder | Pure TS |

### 3.7 Design & Tipografia / Fontes (45+ ferramentas no Jellykit · 3 em `dev` na Fase 1)

| Ferramenta / Grupo Omitido | Descrição Funcional | Notas de Implementação Offline |
|---|---|---|
| **Font Preview (`FontFace`)** | Carregamento local de `.ttf`/`.otf`/`.woff2` via `FontFace` API, inspeção de glifos e pesos | `FontFace` API + `ArrayBuffer` (100% local) |
| **Type Scale & Font Pairing** | Cálculo de escala tipográfica (Major Third, Golden Ratio) e exportação CSS/Tailwind | Pure TS |
| **Palette Generator** | Geração de paletas harmônicas (análoga, complementar, tríade), *tints* e *shades* | Pure TS (HSL/OKLCH) |
| **Background Generator** | Gerador de fundos CSS/SVG (mesh gradients, ruído/grain, padrões geométricos) | Pure TS + SVG/Canvas |
| **CSS Border Radius / Glassmorphism / Blob / Button Generators** | Geradores visuais de `border-radius` orgânico, `backdrop-filter`, blobs SVG e botões | Pure TS + preview CSS/SVG |

### 3.8 Segurança & Privacidade (36+ ferramentas no Jellykit · parcial na Fase 1)

| Ferramenta / Grupo Omitido | Descrição Funcional | Notas de Implementação Offline |
|---|---|---|
| **Password Generator (CSPRNG + Entropia)** | Geração criptograficamente segura com regras de símbolos e estimativa de entropia | `crypto.getRandomValues()` (CSPRNG nativo) |
| **Text Redactor (Anonimização de PII)** | Detecção e mascaramento local de e-mails, telefones, cartões, IPs, CPF/CNPJ | Pure TS / Regex com revisão manual antes de exportar |
| **File Encryption / Decryption** | Criptografia e descriptografia autenticada de arquivos com senha (PBKDF2 + AES-GCM) | Web Crypto API (`crypto.subtle` PBKDF2 + AES-256-GCM) |
| **Secret / API Key / Token Generators** | Geração local de chaves hex/base64url/ASCII seguras | `crypto.getRandomValues()` |

### 3.9 Arquivos & Utilitários (90+ ferramentas no Jellykit · 0 standalone na Fase 1)

| Ferramenta / Grupo Omitido | Descrição Funcional | Notas de Implementação Offline |
|---|---|---|
| **Universal Drop** | Área única que detecta MIME/extensão/magic bytes e encaminha para a ferramenta adequada | Pure TS + integração com `src/registry/tools.ts` |
| **ZIP Creator / Inspector** | Criação, inspeção da árvore de arquivos e extração seletiva de `.zip` | `jszip` (já instalado no projeto) |
| **Unit Converters** | Conversores de comprimento, massa, temperatura, armazenamento (KB/KiB), velocidade e tempo | Pure TS |
| **Aspect Ratio Calculator** | Cálculo de proporções, resoluções equivalentes e dimensões de vídeo/imagem | Pure TS |
| **Financial & Math Calculators** | Juros Compostos, Regra dos 72, Margem/Markup, Estatística descritiva e porcentagens | Pure TS |

### 3.10 Negócios & Redes Sociais (0 na Fase 1)

| Ferramenta / Grupo Omitido | Descrição Funcional | Notas de Implementação Offline |
|---|---|---|
| **Invoice / Receipt / Quote / Packing Slip / Expense Report (PDF)** | Preenchimento estruturado de faturas, recibos e orçamentos com exportação em PDF | `pdf-lib` (já instalado) + templates Pure TS |
| **Profit Margin & Markup Calculators** | Simulação de margem bruta, markup e ponto de equilíbrio | Pure TS |
| **Social Image Sizing & Character Limit Checkers** | Guias de dimensões por rede social + contador de limites, hashtags e quebras | Pure TS + HTML5 Canvas (quando envolver recorte) |

---

## 4. Priorização em Ondas para a Fase 2

### Fase 2A — Alta Prioridade (*Quick Wins* · Zero ou Baixíssimo Custo de Bundle)
Ferramentas implementáveis com **Web APIs nativas, Canvas, Pure TS ou dependências já instaladas** (`jszip`, `pdf-lib`, `pdfjs-dist`, `diff`), mantendo o bundle leve e 100% offline:
- **Arquivos & Shell:** `ZIP Creator / Inspector` (`jszip`), `Universal Drop` (roteador por tipo/magic bytes), `File Type Checker` (magic bytes).
- **Segurança & Dev:** `Password Generator` (`crypto.getRandomValues`), `UUID Generator v4/v7`, `JWT Decoder & HMAC Verify`, `HMAC Generator`, `Unix Timestamp Converter`, `Text Redactor (PII)`, `File Encryption / Decryption` (`AES-GCM` via `crypto.subtle`).
- **Dados & Texto:** `XML Formatter & Validator` (`DOMParser`), `SQL Formatter / IN-Clause`, `CSV Studio / Cleaner`, `Word & Text Analyzer`, `Case Converter / Slug / Lorem Ipsum`.
- **Imagens & PDF (deps atuais):** `Image Cropper`, `Blur & Redact`, `Favicon Generator`, `Palette from Image`, `Image Grid Splitter`, `Watermark PDF` (`pdf-lib`), `PDF Word Counter` (`pdfjs-dist`), `Crop PDF` (`pdf-lib`).

### Fase 2B — Média Prioridade (UI Rica, APIs Nativas Avançadas ou Bibliotecas Leves)
Ferramentas que exigem interfaces interativas mais elaboradas ou bibliotecas leves adicionais empacotadas localmente:
- **Design & Tipografia:** `Font Preview` (`FontFace` API), `Type Scale & Font Pairing`, `Palette Generator`, `Background Generator`, geradores CSS adicionais (`Glassmorphism`, `Border Radius`, `Blob`).
- **Imagens & Mídia sem `ffmpeg.wasm`:** `Photo Editor`, `Screenshot Studio`, `Video Frame Extractor` (`<video>` + Canvas), `Audio Waveform / Spectrogram Viewer` (Web Audio API).
- **Documentos & Negócios:** `Markdown Editor & Sanitized Preview` (`marked` + `dompurify` com sanitização estrita de HTML/SVG), `Invoice / Receipt / Quote PDF Generator` (`pdf-lib`), `Unit Converters`, `Aspect Ratio Calculator` e `Financial & Math Calculators`.

### Fase 2C — Média/Baixa Prioridade (Dependências WASM Pesadas ou Nicho)
Ferramentas que demandam binários WebAssembly maiores, *Web Workers* dedicados ou políticas de isolamento específicas:
- **Áudio & Vídeo completos (`ffmpeg.wasm`):** `Video Trimmer`, `Audio Trimmer`, `Audio / Media Converter`, `GIF Maker`. Requer empacotamento local dos binários `.wasm` (sem CDN) e atenção especial ao tamanho do bundle e aos cabeçalhos `COOP`/`COEP` caso seja utilizada a variante *multi-threaded* (`SharedArrayBuffer`).
- **PDF Avançado (`qpdf-wasm` / `muPDF` WASM):** `Compress PDF`, `Unlock / Protect PDF`, e `PDF Studio / Editor` completo com tarja (redaction) destrutiva de conteúdo.
- **Redes Sociais & Variantes de Nicho:** `Meme Generator`, `Social Image Sizing`, `Caption/Hashtag & Character Limit Checkers`, `AVIF` via codec WASM local e geradores específicos de marketing.

---

## 5. Nota Metodológica e Transparência

O site [`https://jellykit.site/`](https://jellykit.site/) reúne **mais de 540 micro-utilitários (~546 ferramentas)** distribuídos em 11–12 categorias, incluindo dezenas de variantes granulares (por exemplo, ~100 ferramentas de imagem, 60+ de PDF, 41+ de mídia, 45+ de design/fontes, 36+ de segurança/privacidade e 90+ de utilitários/calculadoras).

Em vez de gerar uma listagem artificial ou exaustiva de 546 micro-variações, este roadmap consolida **todas as categorias observadas** e cataloga as ferramentas representativas e de maior valor prático para o `local-toolkit`, priorizando viabilidade técnica offline-first, reaproveitamento das bibliotecas já presentes no repositório e impacto direto na produtividade do usuário.

---

## 6. Status da Fase 2 e próximos passos (Fase 3)

A Fase 2 foi entregue em seis blocos (M1 a M5 mais a trilha de testes E2E) e somou **60 ferramentas novas** às 19 da Fase 1, cobrindo todas as ondas 2A, 2B e 2C descritas na seção 4, inclusive as dependências WebAssembly locais (`ffmpeg.wasm`, QPDF e o codec AVIF), sem CDN e sem chamadas externas.

A nova verificação contra o Jellykit (M6), detalhada em [`JELLYKIT_GAPS.md`](JELLYKIT_GAPS.md), mostra:

- **Cobertura funcional de 47%** (259 de 546 ferramentas do Jellykit têm equivalente no Local Toolkit). A diferença vem em grande parte da granularidade: o Jellykit publica uma página por variação, e o Local Toolkit agrupa variações numa ferramenta.
- **Maiores lacunas:** Utilitários (calculadoras do dia a dia, 22% de cobertura), PDF (inspeção, carimbos e layout, 40%) e Desenvolvedor (codificadores, rede e referências, 41%).
- **Proposta de Fase 3 em três ondas:**
  - **3A:** ampliar ferramentas existentes sem dependências novas; fecha a maior parte das lacunas de texto, dados, codificação, filtros de imagem e calculadoras.
  - **3B:** ferramentas novas e leves com APIs do navegador (`MediaRecorder`, Web Audio, `webkitdirectory`) ou TypeScript puro, incluindo o Inspetor de PDF e o "valor por extenso" em reais.
  - **3C:** itens pesados (remoção de fundo com ML, DOCX/PPTX → PDF) ou que conflitam com os princípios do projeto. O `http-client` foi descartado porque exige requisições de rede.
