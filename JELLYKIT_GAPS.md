# Lacunas em relação ao Jellykit (M6)

> **Levantamento feito em 02/12/2026** a partir do catálogo público de `jellykit.site` (sitemap e páginas de categoria) e comparado com as **79 ferramentas** registradas em `src/registry/tools.ts` ao fim da Fase 2.
> **Revalidado em 02/12/2026, após o M8:** o sitemap do Jellykit continua com as mesmas 546 ferramentas (nenhuma nova, nenhuma removida) e o Local Toolkit continua com 79 ferramentas (M7 e M8 não criaram ferramentas), então as lacunas abaixo seguem válidas.
> Este documento é só de planejamento: não muda o código. O Local Toolkit segue 100% local, sem backend, sem upload, sem telemetria e sem CDN.

## 1. Resumo

| | Local Toolkit (fim da Fase 2) | Jellykit (02/12/2026) |
|---|---|---|
| Ferramentas | **79** (várias reúnem muitas funções) | **546** endereços únicos de ferramenta (o site anuncia "540+") |
| Categorias | 12 | 12 com ferramentas + "Career" (vazia no levantamento) |
| Funções equivalentes cobertas | **259 das 546 (47%)** | — |
| Lacunas | **287** | — |

A diferença de contagem é sobretudo de **granularidade**: o Jellykit publica uma página por variação (por exemplo `camel-case`, `snake-case`, `kebab-case`, `jpg-to-png`, `png-to-webp`), enquanto o Local Toolkit agrupa variações numa única ferramenta (por exemplo `text-transforms`, `image-convert`). Por isso, boa parte das lacunas restantes pode ser fechada **ampliando ferramentas existentes**, sem criar dezenas de páginas novas.

**Diferenciais do Local Toolkit sem equivalente direto no Jellykit:** `hmac-generator` (assinatura e conferência de webhooks), `scan-to-pdf` (foto de documento → PDF com realce), validação e geração de **CPF/CNPJ** e dados fictícios em pt-BR, `universal-drop` com recomendação de ferramenta, e redação de PII ajustada a documentos brasileiros.

## 2. Cobertura por categoria

| Categoria no Jellykit | Ferramentas listadas | Primárias¹ | Cobertas pelo Local Toolkit | Lacunas | Cobertura |
|---|---:|---:|---:|---:|---:|
| Imagens (`/images/`) | 99 | 99 | 50 | 49 | 51% |
| PDF (`/pdf/`) | 61 | 58 | 23 | 35 | 40% |
| Dados (`/data/`) | 38 | 38 | 25 | 13 | 66% |
| Desenvolvedor (`/developer/`) | 134 | 109 | 45 | 64 | 41% |
| Texto (`/text/`) | 68 | 50 | 29 | 21 | 58% |
| Design (`/design/`) | 45 | 21 | 15 | 6 | 71% |
| Arquivos (`/files/`) | 17 | 12 | 7 | 5 | 58% |
| Utilitários (`/utilities/`) | 90 | 80 | 18 | 62 | 22% |
| Negócios (`/business/`) | 32 | 20 | 10 | 10 | 50% |
| Redes sociais (`/social/`) | 33 | 16 | 13 | 3 | 81% |
| Segurança (`/security/`) | 36 | 8 | 6 | 2 | 75% |
| Mídia (`/media/`) | 41 | 35 | 18 | 17 | 51% |
| **Total (únicas)** | — | **546** | **259** | **287** | **47%** |

¹ Uma mesma ferramenta do Jellykit aparece em várias categorias (por exemplo `qr-generator` em Utilitários, Negócios e Redes sociais). Para não contar duas vezes, cada uma foi atribuída à **primeira** categoria em que aparece, na ordem do menu do site.

**Critério de "coberta":** o Local Toolkit oferece a mesma função, mesmo que dentro de uma ferramenta maior ou com opções diferentes. A correspondência foi feita manualmente, pelo nome e pela função descrita; o mapeamento completo está no Apêndice A.

## 3. Lacunas priorizadas (proposta de Fase 3)

### Onda 3A: ampliar ferramentas existentes (sem dependências novas)

> **Progresso:** bloco 3A-1 concluído em 02/12/2026: `text-transforms` (linhas, localizar e substituir, extrair, repetições, path/case), `social-line-break` (cursiva, bolhas, versalete, tachado, sublinhado, de cabeça para baixo e texto fancy → simples) e a ferramenta nova `encoders` (entidades HTML, hex/binário/octal/decimal, Base32, ROT13/ROT47, Morse, pontos de código Unicode, bases numéricas). Bloco 3A-2 concluído em 02/12/2026: `json-studio` (achatar/desachatar, escapar string, JSON → TypeScript, JSON → SQL) e `csv-studio` (dividir, juntar e filtrar colunas, validar, Markdown e texto alinhado, CSV → SQL, gráfico SVG). Bloco 3A-3 concluído em 02/12/2026: `image-photo-editor` (nitidez, gama, vinheta, granulação, posterizar, limiar, solarizar, duotone, relevo, bordas, esboço a lápis e retícula) e `screenshot-studio` (moldura Windows, mockups de celular e notebook, juntar capturas na vertical e na horizontal). Bloco 3A-4 concluído em 02/12/2026: `pdf-organize` (inverter ordem, duplicar páginas, só ímpares ou pares, detectar e remover páginas em branco), `pdf-merge` (intercalar páginas, com opção de ler um arquivo de trás para frente), `pdf-security` (trocar senha; e agora abre PDFs AES-256 gerados pelo qpdf) e `pdf-to-images` (WebP). Bloco 3A-5 concluído em 02/12/2026: `financial-math-calculator` (juros simples, financiamento Price e SAC com tabela, inflação e taxa real, meta de poupança, CAGR, desconto em sequência, imposto por dentro e por fora, média ponderada e percentil), `margin-markup-calculator` (ROAS, ROI, CTR, CPC, CPM, conversão e CPA), `business-pdf-generator` (pedido de compra, fatura proforma, nota de crédito e fatura por horas), `timestamp-converter` (diferença entre datas, somar dias corridos ou úteis, dias úteis com feriados nacionais, relógio mundial e duração) e `qr-generator` (formulários de Wi-Fi e vCard; códigos de barras EAN-13, UPC-A e Code 128). 3A-6 (mídia): efeitos no Cortador de Áudio (velocidade, andamento, tom, inversão, estéreo→mono, remoção de silêncio), nova ferramenta Juntar Áudios (silêncio ou crossfade, MP3/WAV), recorte por proporção, resolução e compressão (CRF) no Cortador de Vídeo, e o FFmpeg reiniciado após falha. **Onda 3A concluída.**

Ganho alto com pouco código, reaproveitando a interface e os utilitários atuais.

| Ferramenta a ampliar | O que entra | Lacunas fechadas |
|---|---|---|
| `text-transforms` | inverter/embaralhar linhas, localizar e substituir (com regex), numerar linhas, `path/case`, visualizar espaços, extrair URLs, e-mails, telefones e números, palavras e frases repetidas | ~14 |
| `social-line-break` | mais estilos Unicode (cursiva, tachado, versalete, de cabeça para baixo, bolhas) e converter "texto fancy" de volta para texto simples | 7 |
| `json-studio` / `csv-studio` | achatar/desachatar JSON, escapar/desescapar, JSON → TypeScript, JSON/CSV → SQL `INSERT`, dividir e juntar colunas, filtro, validador de CSV, gráfico simples | 12 |
| `base64-url-tool` → "Codificadores" | entidades HTML, hex, binário, octal, ASCII, Base32, ROT13, Morse, pontos de código Unicode | ~13 |
| `image-photo-editor` | nitidez, gama, vinheta, granulação, posterizar, limiar, duotone, solarizar, relevo, detecção de bordas (filtros de convolução em canvas) | ~11 |
| `screenshot-studio` | moldura Windows, mockups de celular e notebook, juntar capturas na vertical/horizontal | 5 |
| `pdf-organize` / `pdf-security` / `pdf-to-images` | inverter, duplicar, ímpares/pares, intercalar, remover páginas em branco; trocar senha; exportar WebP | 7 |
| `financial-math-calculator` | percentil, média ponderada, CAGR, juros simples, financiamento (Price e SAC), inflação, meta de poupança, desconto, impostos | ~12 |
| `margin-markup-calculator` / `business-pdf-generator` | ROAS, CTR, CPM, CPC, taxa de conversão; pedido de compra, fatura proforma, nota de crédito, fatura por horas | 9 |
| `timestamp-converter` | diferença entre datas, somar dias, dias úteis (com feriados nacionais), fusos e relógio mundial, duração | 6 |
| `qr-generator` | presets de Wi‑Fi e vCard; códigos de barras EAN-13, UPC-A e Code 128 (encoder em TypeScript puro) | 5 |
| `audio-trimmer` / `media-converter` / `video-trimmer` | velocidade, tempo, tom, inverter áudio, estéreo → mono, remover silêncio, juntar áudios; recortar, redimensionar e comprimir vídeo (FFmpeg já empacotado) | ~10 |

### Onda 3B: ferramentas novas e leves (APIs do navegador ou TypeScript puro)

> **Progresso:** dividida em 7 blocos: 3B-1 dev (rede e linha de comando), 3B-2 dev (geradores, formatadores e referências), 3B-3 utilitários, 3B-4 arquivos, design e redes sociais, 3B-5 imagens, 3B-6 PDF, 3B-7 mídia nativa e leitor de QR. Bloco 3B-1 concluído em 02/12/2026 com 6 ferramentas novas: `url-analyzer` (partes, parâmetros editáveis, UTM e limpeza de rastreadores), `curl-converter` (fetch, axios e Python requests), `cron-helper` (descrição em português e próximas execuções), `chmod-calculator`, `subnet-calculator` (IPv4/IPv6, dividir rede, intervalo → CIDR) e `semver-tool` (comparar, ordenar, incrementar e faixas do npm). Bloco 3B-2 concluído em 02/12/2026 com mais 6: `git-helpers` (Conventional Commits com verificador, nomes de branch e .gitignore), `code-formatter` (formatar e minificar HTML e CSS), `http-reference` (status, cabeçalhos e MIME), `browser-info` (navegador e tela, User-Agent e teste de teclado), `ascii-table` (com Latin-1) e `code-to-image` (realce de sintaxe próprio em canvas, PNG 2× e cópia). Bloco 3B-3 concluído em 02/12/2026 com mais 7: `scientific-calculator` (expressões com trigonometria, log, fatorial, histórico e frações), `number-tools` (primos, fatoração, MDC/MMC, fatorial grande, combinações e romanos), `number-to-words` (valor em reais, números e ordinais por extenso), `random-picker` (números, nomes, times, dados, moedas e cores com gerador criptográfico), `timer-tools` (cronômetro com voltas, timer com alarme e Pomodoro), `health-calculators` (IMC, calorias, idade e ritmo de corrida) e `everyday-costs` (combustível, etanol ou gasolina, energia e dividir a conta); total de 100 ferramentas. Bloco 3B-4 concluído em 03/12/2026 com mais 8: `batch-rename` (localizar e substituir, numeração, modelos e caixa; ZIP ou script do PowerShell), `duplicate-finder` (duplicados por SHA-256 em pastas inteiras), `file-compare` (byte a byte, com hex lado a lado), `folder-inspector` (tamanhos por tipo e subpasta, maiores arquivos, árvore e CSV), `css-effects` (sombra de texto, neumorfismo e neo-brutalismo), `design-calculators` (px↔rem, vw/vh e clamp(), grid, espaçamento, proporção áurea, DPI e PPI), `thread-hashtags` (divisor de threads para X, Threads, Bluesky e Mastodon e formatador de hashtags) e `pin-generator`; os modelos de imagem para redes já estavam no `social-media-kit`. Total de 108 ferramentas. Bloco 3B-5 concluído em 03/12/2026 com mais 11: `contact-sheet` (folha de contatos, mosaico e sprite sheet com CSS e JSON), `image-compare` (deslizante, mapa de diferenças, lado a lado e piscar), `image-watermark` (texto ou logo, posição ou mosaico, em lote), `image-border` (borda, cantos, moldura, sombra e círculo), `app-icon-generator` (ícones de letras, emoji ou logo para favicon, iOS, Android e PWA), `placeholder-image` (PNG, JPG, WebP, SVG e data URI, em lote), `image-to-ascii`, `color-blindness` (8 tipos, modelo de Machado), `exif-viewer` (leitor próprio de EXIF, GPS e texto de PNG, com alerta de privacidade), `gif-frames` (decodificador de GIF próprio, quadros em PNG ou sprite; BMP, GIF e ICO → PNG) e `background-remover` (fundo branco, assinatura e chroma key). Total de 119 ferramentas. Bloco 3B-6 concluído em 03/12/2026 com 10 ferramentas de PDF (leitor com modo apresentação, inspetor com análise de tamanho, metadados, numeração/cabeçalho/rodapé/Bates, achatar formulário, várias páginas por folha e livreto, redimensionar e margens, comparar textos, assinar e PDF para HTML/Markdown), total 129. Bloco 3B-7 concluído em 03/12/2026 com 6 ferramentas: `media-recorder` (tela, webcam e voz com MediaRecorder, pausa e som do sistema), `webcam-photo` (temporizador, espelho, grade, filtros e ZIP), `sound-generator` (tom, ruídos branco/rosa/marrom, varredura, binaural e DTMF, com exportação WAV), `metronome` (compasso, subdivisões, acento e tap tempo), `video-inspector` (codecs, fps, bitrate e faixas lendo só os cabeçalhos MP4/MOV) e `qr-reader` (BarcodeDetector nativo com jsQR local de reserva; Pix com verificação de CRC, Wi‑Fi, vCard e alerta de links suspeitos). Total de 135 ferramentas; onda 3B concluída.

- **Dev:** analisador de URL e montador de query string/UTM; conversor de cURL para `fetch`/axios (só gera código, não envia requisição); assistente de cron; `chmod`; calculadoras de sub-rede, CIDR e IPv6; SemVer (parser e comparador); gerador de `.gitignore`, commits convencionais e nomes de branch; formatador/minificador de HTML e CSS; referências de status HTTP, cabeçalhos e MIME; informações do navegador, user-agent e teste de teclado; tabela ASCII; código como imagem.
- **Utilitários:** calculadora científica e de frações; primos, MDC/MMC, fatorial, números romanos; **valor por extenso em reais** (alto valor para o público brasileiro); sorteios (número, item da lista, dados, cor, nome); cronômetro, contagem regressiva e Pomodoro; IMC, calorias, idade, ritmo de corrida; custo de combustível e de energia; dividir conta e gorjeta.
- **Arquivos:** renomear em lote, achar duplicados por hash, comparar arquivos, inspecionar pasta (`webkitdirectory`), analisar tamanhos.
- **Imagens:** combinar imagens e folha de contatos, comparar duas imagens (deslizante e diferença), marca d'água em imagem, borda e cantos arredondados, favicon de texto, ícones de app, imagem de placeholder, sprite sheet, imagem → ASCII, simulador de daltonismo, visualizador de EXIF, extrair quadros de GIF, BMP/GIF → PNG, extrair assinatura e remover fundo branco (limiar de alfa), chroma key.
- **PDF:** visualizador; **Inspetor de PDF** (metadados, versão, fontes, anexos, dimensões, contagem de páginas, estrutura, espaço de cor) numa só ferramenta; remover metadados; **carimbar páginas** (numeração, cabeçalho/rodapé, data, Bates); achatar formulários; N páginas por folha e livreto; redimensionar e adicionar margens; comparar dois PDFs (texto); assinar com imagem desenhada; PDF → HTML (texto); modo apresentação.
- **Design:** sombra de texto, neumorfismo, neo-brutalismo, escala de espaçamento, calculadoras px↔rem, viewport, grid, proporção áurea e DPI.
- **Redes sociais / Segurança:** divisor de threads, formatador de hashtags, modelos de imagem para redes; gerador de PIN.
- **Mídia com APIs nativas:** gravador de tela, webcam e voz (`MediaRecorder`), foto pela webcam, geradores de tom, ruído, varredura, batida binaural, DTMF e metrônomo (Web Audio), inspetor de vídeo.
- **Leitura de QR Code:** via `BarcodeDetector` quando existir, com biblioteca local como alternativa.

### Onda 3C: pesadas ou em conflito com os princípios do projeto

| Lacuna | Motivo para adiar ou descartar |
|---|---|
| `remove-background`, `colorize-image`, `photo-to-sketch` | Exigem modelo de ML (dezenas de MB) empacotado localmente; viável, mas com grande impacto no tamanho. |
| `docx-to-pdf`, `pptx-to-pdf`, `html-to-pdf` | Fidelidade de layout exige motor de renderização pesado; resultados parciais seriam enganosos. |
| `html-playground`, `css-playground`, `javascript-playground` | Executam código do usuário; só com `iframe` isolado e política rígida, sem acesso à rede. |
| `http-client` | **Descartado:** precisa fazer requisições de rede, o que contraria a regra de zero chamadas externas. |

> **Decisão de 03/12/2026:** bloco 3C-1 concluído com 3 ferramentas: `web-playground` (editor HTML, CSS e JS ao vivo, com console, modelos e prévia de celular), `js-console` (JavaScript com `await` e saída formatada) e `html-to-pdf` (HTML colado ou em arquivo, com imagens e CSS embutidos pelo nome, impresso com `@page` pelo "Salvar como PDF" do navegador). O código do usuário roda num `iframe` com `sandbox="allow-scripts allow-modals"` (origem opaca, sem acesso ao site, ao armazenamento ou aos cookies) e com CSP sem rede (`default-src 'none'`, `connect-src 'none'`); o isolamento foi verificado no navegador. Total de 138 ferramentas. **Descartados por decisão do usuário:** `docx-to-pdf` e `pptx-to-pdf` (fidelidade enganosa) e `remove-background`, `colorize-image` e `photo-to-sketch` (modelos de IA pesados e com licenças restritivas). Com isso, a análise de lacunas do Jellykit está encerrada.

## 4. Lista completa das lacunas

- **Imagens (49):** `image-metadata`, `image-combine`, `contact-sheet`, `image-dimensions`, `image-compare`, `image-watermark`, `image-effects`, `duotone-generator`, `posterize-image`, `threshold-image`, `emboss-image`, `edge-detection`, `photo-to-sketch`, `halftone-generator`, `pixel-art-maker`, `colorize-image`, `vignette-effect`, `film-grain`, `sharpen-image`, `gamma-correction`, `solarize-image`, `image-color-blindness`, `image-viewer`, `batch-rotate`, `batch-crop`, `image-border`, `rounded-corners`, `screenshot-stitch-vertical`, `screenshot-stitch-horizontal`, `windows-window-frame`, `phone-mockup`, `laptop-mockup`, `bmp-to-png`, `gif-to-png`, `text-favicon`, `app-icon-generator`, `remove-background`, `remove-white-background`, `signature-extractor`, `green-screen-remover`, `add-text-to-image`, `image-to-ascii`, `sprite-sheet-generator`, `placeholder-image`, `batch-images`, `pdf-images`, `color-blindness-simulator`, `gif-frames`, `webcam-photo`
- **PDF (35):** `pdf-viewer`, `pdf-duplicate`, `pdf-reverse`, `pdf-sign`, `pdf-inspector`, `pdf-remove-metadata`, `pdf-size-analyzer`, `pdf-page-numbers`, `pdf-screenshot`, `pdf-delete-blank`, `pdf-compare`, `pdf-header-footer`, `pdf-add-date`, `pdf-bates`, `pdf-flatten`, `pdf-structure`, `pdf-page-counter`, `pdf-page-dimensions`, `pdf-version`, `pdf-fonts`, `pdf-attachments`, `pdf-color-space`, `docx-to-pdf`, `pptx-to-pdf`, `html-to-pdf`, `pdf-to-html`, `pdf-presentation`, `pdf-to-webp`, `pdf-extract-odd-even`, `pdf-change-password`, `pdf-n-up`, `pdf-booklet`, `pdf-resize`, `pdf-margins`, `pdf-interleave`
- **Dados (13):** `csv-chart`, `csv-split-column`, `csv-merge-columns`, `csv-validator`, `csv-formatter`, `percentile-calculator`, `json-flatten`, `json-unflatten`, `json-escape`, `json-unescape`, `json-to-typescript`, `csv-to-sql`, `json-to-sql`
- **Desenvolvedor (64):** `html-entities`, `html-decode`, `cron-helper`, `http-status`, `mime-lookup`, `user-agent`, `browser-info`, `keyboard-tester`, `hex-encoder`, `hex-decoder`, `binary-converter`, `ascii-converter`, `octal-converter`, `unicode-converter`, `code-point-converter`, `base32-encoder`, `rot13`, `morse-code`, `unicode-inspector`, `url-parser`, `query-string-builder`, `query-string-parser`, `utm-builder`, `http-client`, `curl-converter`, `curl-generator`, `fetch-generator`, `axios-generator`, `httpie-generator`, `http-headers-reference`, `git-commands`, `ascii-table`, `gitignore-generator`, `conventional-commit`, `git-branch-name`, `semver-calculator`, `semver-parser`, `github-url-parser`, `sql-insert-generator`, `html-formatter`, `html-minifier`, `css-formatter`, `css-minifier`, `html-playground`, `css-playground`, `javascript-playground`, `regex-escape`, `regex-splitter`, `regex-match-extractor`, `subnet-calculator`, `cidr-splitter`, `ip-range-to-cidr`, `ipv6-calculator`, `ip-converter`, `chmod-calculator`, `code-to-image`, `whitespace-visualizer`, `path-case`, `px-to-rem`, `viewport-calculator`, `grid-calculator`, `golden-ratio`, `number-base-converter`, `ssh-key-generator`
- **Texto (21):** `reverse-lines`, `extract-urls`, `extract-emails`, `find-replace`, `line-numbers`, `html-to-markdown`, `markdown-toc`, `markdown-link-extractor`, `markdown-formatter`, `duplicate-word-finder`, `repeated-phrase-finder`, `shuffle-lines`, `extract-numbers`, `extract-phone-numbers`, `fancy-text-generator`, `cursive-text-generator`, `strikethrough-text`, `upside-down-text`, `small-caps-text`, `bubble-text`, `fancy-to-plain-text`
- **Design (6):** `svg-tools`, `spacing-calculator`, `text-shadow-generator`, `neumorphism-generator`, `neo-brutalism-generator`, `dpi-calculator`
- **Arquivos (5):** `file-size-analyzer`, `batch-rename`, `duplicate-files`, `file-compare`, `folder-inspector`
- **Utilitários (62):** `ratio-calculator`, `cagr-calculator`, `loan-calculator`, `emi-calculator`, `discount-calculator`, `tip-calculator`, `time-calculator`, `date-difference`, `timezone-converter`, `resolution-calculator`, `scientific-calculator`, `simple-interest`, `sip-calculator`, `inflation-calculator`, `savings-goal`, `unit-price`, `vat-calculator`, `weighted-average`, `prime-checker`, `gcd-lcm`, `factorial-calculator`, `exponent-calculator`, `logarithm-calculator`, `modulo-calculator`, `quadratic-solver`, `fraction-calculator`, `split-bill`, `proportion-calculator`, `mortgage-calculator`, `world-clock`, `wifi-qr`, `vcard-qr`, `qr-scanner`, `barcode-generator`, `ean-barcode`, `upc-barcode`, `countdown-timer`, `duration-calculator`, `working-days`, `add-days`, `random-number`, `random-color`, `random-name`, `random-picker`, `dice-roller`, `roman-numerals`, `number-to-words`, `amount-in-words`, `stopwatch`, `timer`, `pomodoro-timer`, `bmi-calculator`, `calorie-calculator`, `age-calculator`, `fuel-cost-calculator`, `electricity-cost-calculator`, `pace-calculator`, `tone-generator`, `noise-generator`, `metronome`, `roi-calculator`, `freelance-rate-calculator`
- **Negócios (10):** `bill-generator`, `roas-calculator`, `conversion-rate`, `ctr-calculator`, `cpm-calculator`, `cpc-calculator`, `invoice-hours`, `purchase-order`, `proforma-invoice`, `credit-note`
- **Redes sociais (3):** `social-image-maker`, `hashtag-formatter`, `thread-splitter`
- **Segurança (2):** `exif-viewer`, `pin-generator`
- **Mídia (17):** `video-inspector`, `video-crop`, `video-compress`, `video-resize`, `screen-recorder`, `webcam-recorder`, `voice-recorder`, `audio-speed`, `audio-tempo`, `audio-pitch`, `reverse-audio`, `remove-silence`, `stereo-to-mono`, `audio-joiner`, `frequency-sweep`, `binaural-beats`, `dtmf-generator`

### 4.1 O que ainda falta (revisão de 03/12/2026)

Das 287 lacunas acima, **257 foram fechadas** pelas ondas 3A, 3B e 3C-1, **6 foram descartadas** e **24 continuavam em aberto**. O usuário pediu para fechá-las na ordem Texto → Utilitários → Desenvolvedor → Imagens.

> **Progresso:** bloco Texto concluído em 03/12/2026 com a ferramenta `markdown-tools` (sumário com âncoras do GitHub, extração e conferência de links, formatador e HTML → Markdown com colagem de páginas), fechando as 4 lacunas de texto. Bloco Utilitários concluído em 03/12/2026 com `proportion-tools` (regra de três simples e composta, razões e equação do 2º grau com gráfico), `hours-calculator` (banco de horas pelo ponto, somar horas, hora de saída e h:mm ↔ decimal), preço por unidade no `everyday-costs` e valor da hora de freelancer no `margin-markup-calculator`, fechando mais 6. Bloco Desenvolvedor concluído em 03/12/2026 com a nova `ssh-key-generator` (Ed25519/RSA no formato OpenSSH), o modo "Montar requisição" e a saída HTTPie no `curl-converter`, abas de escapar e dividir no `regex-tester`, links do GitHub no `url-analyzer`, conversor de IP no `subnet-calculator` e comandos Git por situação no `git-helpers`, fechando mais 8. Bloco Imagens concluído em 03/12/2026 com `image-viewer` (visualizador com zoom, apresentação e tabela de dimensões/proporção em lote com CSV/JSON), `batch-transform` (girar, espelhar e recortar várias imagens em lote com ZIP), `pixel-art-maker` (editor em grade com lápis, balde, formas, simetria, paletas e exportação PNG/SVG) e `pdf-images` (extração de imagens embutidas em PDFs na resolução original), fechando as 6 lacunas finais. Total de 147 ferramentas; todas as 24 lacunas da revisão foram fechadas.

**Em aberto (0 de 24):**

| Categoria | Lacuna | O que seria |
|---|---|---|
| Imagens | ~~`image-viewer`~~ ✅ | Visualizador de imagens com zoom, galeria e informações |
| Imagens | ~~`image-dimensions`~~ ✅ | Ler largura, altura e proporção de várias imagens de uma vez |
| Imagens | ~~`batch-rotate`~~ ✅ | Girar ou espelhar várias imagens de uma vez |
| Imagens | ~~`batch-crop`~~ ✅ | Recortar várias imagens com a mesma proporção ou área |
| Imagens | ~~`pixel-art-maker`~~ ✅ | Editor de pixel art em grade |
| Imagens | ~~`pdf-images`~~ ✅ | Extrair as imagens embutidas de um PDF |
| Desenvolvedor | ~~`github-url-parser`~~ ✅ | Separar dono, repositório, branch e caminho de links do GitHub e gerar links raw e de clone |
| Desenvolvedor | ~~`ip-converter`~~ ✅ | IPv4 em decimal, hexadecimal, binário e forma inteira |
| Desenvolvedor | ~~`ssh-key-generator`~~ ✅ | Par de chaves SSH (Ed25519/RSA) no formato OpenSSH |
| Desenvolvedor | ~~`git-commands`~~ ✅ | Referência de comandos Git por situação |
| Desenvolvedor | ~~`curl-generator`~~ ✅ | Montar um comando cURL a partir de um formulário (hoje só convertemos cURL para outras linguagens) |
| Desenvolvedor | ~~`httpie-generator`~~ ✅ | Saída em HTTPie no conversor de cURL |
| Desenvolvedor | ~~`regex-escape`~~ ✅ | Escapar texto para usar dentro de uma regex |
| Desenvolvedor | ~~`regex-splitter`~~ ✅ | Dividir texto por uma regex |
| Texto | ~~`html-to-markdown`~~ ✅ | Converter HTML em Markdown |
| Texto | ~~`markdown-toc`~~ ✅ | Gerar sumário a partir dos títulos |
| Texto | ~~`markdown-link-extractor`~~ ✅ | Listar links e imagens de um Markdown |
| Texto | ~~`markdown-formatter`~~ ✅ | Padronizar a formatação de um Markdown |
| Utilitários | ~~`ratio-calculator`~~ ✅ | Simplificar e comparar razões (16:9, 3:2…) para qualquer uso |
| Utilitários | ~~`proportion-calculator`~~ ✅ | Regra de três simples e composta |
| Utilitários | ~~`unit-price`~~ ✅ | Comparar preço por unidade, kg ou litro entre embalagens |
| Utilitários | ~~`quadratic-solver`~~ ✅ | Equação do 2º grau com Bhaskara e passo a passo |
| Utilitários | ~~`freelance-rate-calculator`~~ ✅ | Valor da hora de freelancer a partir da renda desejada, custos e dias trabalhados |
| Utilitários | ~~`time-calculator`~~ ✅ | Somar e subtrair horas no formato hh:mm (banco de horas) |

**Descartadas (6):** `http-client` (faria requisições de rede), `docx-to-pdf` e `pptx-to-pdf` (fidelidade enganosa sem um motor de layout pesado), `remove-background`, `colorize-image` e `photo-to-sketch` em versão com IA (modelos pesados e com licenças restritivas). Versões sem IA já existem: remoção de fundo por cor e esboço a lápis no Editor de Fotos.

**Fora da lista original, mas adicionadas:** `image-dither` (dithering com difusão de erro, Bayer e paletas) e macros no gasto calórico das Calculadoras de Saúde.

## 5. Metodologia e limitações

- O catálogo foi lido do `sitemap.xml` (561 URLs, incluindo páginas que não são ferramentas) e das 13 páginas de categoria, extraindo os links `/tools/<slug>/`. Resultaram **546 slugs únicos**.
- A comparação é **funcional**: considera-se coberta a função que o Local Toolkit já executa, mesmo agrupada. Ela não avalia qualidade, opções ou desempenho de cada lado.
- Algumas correspondências são parciais (por exemplo `font-inspector` ↔ `font-preview`, `csv-sort-filter` ↔ ordenação do `csv-studio`, que ainda não filtra). Elas foram contadas como cobertas e aparecem no Apêndice A para revisão.
- O catálogo do Jellykit muda com o tempo; este retrato vale para 02/12/2026.

## Apêndice A: mapeamento de cobertura

| Ferramenta do Local Toolkit | Equivalentes no Jellykit |
|---|---|
| `aspect-ratio-calculator` | `aspect-ratio` |
| `audio-inspector` | `audio-inspector` |
| `audio-trimmer` | `audio-fade`, `audio-trimmer`, `audio-volume`, `normalize-audio` |
| `audio-waveform` | `audio-spectrogram`, `audio-waveform` |
| `avif-converter` | `avif-to-jpg`, `avif-to-png` |
| `background-generator` | `background-generator`, `css-noise-generator`, `css-pattern-generator`, `mesh-gradient-generator`, `noise-texture-generator`, `pattern-generator` |
| `base64-url-tool` | `base64`, `base64-decode`, `image-to-base64`, `url-decoder`, `url-encoder` |
| `business-pdf-generator` | `expense-report`, `invoice-generator`, `packing-slip`, `quote-generator`, `receipt-generator` |
| `color-converter` | `color-tools`, `contrast-checker` |
| `css-generators` | `css-shadow`, `gradient-generator` |
| `css-ui-generators` | `border-radius`, `css-blob-generator`, `css-button-generator`, `glassmorphism-generator` |
| `csv-json-converter` | `csv-to-json`, `json-to-csv` |
| `csv-studio` | `csv-analyzer`, `csv-cleaner`, `csv-duplicates`, `csv-missing`, `csv-sort-filter`, `csv-studio` |
| `favicon-generator` | `favicon-generator`, `image-to-ico` |
| `file-encryption` | `decrypt-file`, `decrypt-text`, `encrypt-file`, `encrypt-text` |
| `file-type-checker` | `file-type-detector`, `hex-viewer` |
| `financial-math-calculator` | `average-calculator`, `compound-interest`, `percentage-calculator`, `percentage-change`, `rule-of-72`, `standard-deviation`, `statistics-calculator` |
| `font-preview` | `font-inspector` |
| `gif-maker` | `gif-maker`, `gif-maker-media`, `video-to-gif` |
| `hash-generator` | `file-hash`, `hash-generator` |
| `image-compress` | `batch-compress`, `image-compress`, `image-optimizer` |
| `image-convert` | `batch-convert`, `image-convert`, `jpg-to-png`, `jpg-to-webp`, `png-to-jpg`, `png-to-webp`, `webp-to-jpg`, `webp-to-png` |
| `image-crop` | `image-crop` |
| `image-grid-splitter` | `image-split` |
| `image-palette` | `color-extractor`, `image-palette` |
| `image-photo-editor` | `blur-image`, `grayscale-image`, `hue-shift`, `image-filters`, `image-flip`, `image-rotate`, `image-transform`, `invert-image`, `photo-editor`, `sepia-filter` |
| `image-redact` | `image-pixelate`, `image-redact` |
| `image-resize` | `batch-resize`, `image-resize` |
| `image-strip-exif` | `exif-remover`, `remove-metadata` |
| `images-to-pdf` | `images-to-pdf` |
| `json-studio` | `json-diff`, `json-path`, `json-schema`, `json-studio`, `json-viewer` |
| `json-yaml-formatter` | `json-formatter`, `json-minifier`, `json-sort-keys`, `json-validator`, `yaml-formatter`, `yaml-json` |
| `jwt-decoder` | `jwt-decoder`, `jwt-generator`, `jwt-inspect` |
| `margin-markup-calculator` | `break-even-calculator`, `commission-calculator`, `markup-calculator`, `profit-margin`, `revenue-calculator`, `salary-calculator` |
| `markdown-diff` | `markdown-diff` |
| `markdown-editor` | `markdown-editor`, `markdown-preview`, `markdown-to-html` |
| `markdown-to-pdf` | `markdown-to-pdf`, `text-to-pdf` |
| `media-converter` | `audio-converter`, `extract-audio`, `video-converter` |
| `meme-generator` | `add-caption`, `meme-generator` |
| `mock-data-generator` | `mock-csv`, `mock-data-generator`, `mock-json` |
| `og-image-maker` | `og-image-maker` |
| `palette-generator` | `palette-generator` |
| `password-generator` | `passphrase-generator`, `password-generator` |
| `pdf-compress` | `pdf-compress` |
| `pdf-crop` | `pdf-crop` |
| `pdf-merge` | `pdf-merge` |
| `pdf-organize` | `pdf-delete-pages`, `pdf-organizer`, `pdf-reorder`, `pdf-rotate` |
| `pdf-security` | `pdf-protect`, `pdf-restrict`, `pdf-unlock` |
| `pdf-split` | `pdf-extract`, `pdf-split` |
| `pdf-studio` | `pdf-annotate`, `pdf-editor`, `pdf-redact`, `pdf-studio` |
| `pdf-to-images` | `pdf-to-images`, `pdf-to-jpg`, `pdf-to-png` |
| `pdf-watermark` | `pdf-watermark` |
| `pdf-word-counter` | `pdf-to-text`, `pdf-word-counter` |
| `profile-picture-maker` | `circle-crop`, `profile-picture-maker` |
| `qr-generator` | `qr-generator` |
| `regex-tester` | `regex-library`, `regex-tester` |
| `screenshot-studio` | `browser-mockup`, `macos-window-frame`, `screenshot-studio` |
| `secret-generator` | `key-pair-generator`, `random-base64`, `random-hex`, `random-string`, `rsa-key-generator`, `secret-generator`, `totp-generator` |
| `social-line-break` | `bold-text-generator`, `caption-formatter`, `italic-text-generator`, `line-break-formatter` |
| `social-media-kit` | `extract-hashtags`, `extract-mentions`, `instagram-post-image`, `instagram-story-image`, `linkedin-banner-image`, `linkedin-post-image`, `social-character-counter`, `social-image-resizer`, `url-cleaner`, `utm-cleaner`, `x-header-image`, `x-post-image`, `youtube-banner-image`, `youtube-thumbnail-image` |
| `sql-formatter` | `sql-formatter`, `sql-in-clause`, `sql-minifier` |
| `svg-inspector` | `svg-inspector`, `svg-optimizer` |
| `svg-to-image` | `svg-to-png` |
| `text-analyzer` | `character-counter`, `line-counter`, `paragraph-counter`, `reading-time`, `sentence-counter`, `text-analyzer`, `word-counter` |
| `text-diff` | `diff-checker`, `text-diff` |
| `text-redactor` | `text-redactor` |
| `text-transforms` | `camel-case`, `case-converter`, `constant-case`, `dot-case`, `kebab-case`, `lorem-ipsum`, `lowercase`, `pascal-case`, `remove-duplicate-lines`, `remove-empty-lines`, `remove-extra-spaces`, `sentence-case`, `slug-generator`, `smart-quotes`, `snake-case`, `sort-lines`, `strip-html-tags`, `text-cleaner`, `title-case`, `trim-whitespace`, `uppercase` |
| `timestamp-converter` | `iso-8601-formatter`, `relative-time`, `timestamp-converter`, `unix-timestamp`, `week-number` |
| `tsv-csv-converter` | `csv-delimiter-converter`, `csv-to-tsv`, `tsv-to-csv` |
| `type-scale` | `clamp-generator`, `font-pairing`, `responsive-font-calculator`, `type-scale` |
| `unit-converter` | `area-converter`, `bytes-converter`, `length-converter`, `speed-converter`, `temperature-converter`, `unit-converter`, `volume-converter`, `weight-converter` |
| `universal-drop` | `file-inspector` |
| `uuid-generator` | `nanoid-generator`, `uuid-generator` |
| `video-frame-extractor` | `video-frames`, `video-thumbnails` |
| `video-trimmer` | `mute-video`, `video-rotate`, `video-speed`, `video-trim` |
| `xml-formatter` | `xml-formatter`, `xml-validator` |
| `zip-manager` | `zip-browser`, `zip-create`, `zip-tool` |
