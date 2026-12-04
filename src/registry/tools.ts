import { lazy } from 'react';
import type { ToolCategory, ToolDefinition } from './types';
import { getLang } from '../i18n';
import { CATEGORIES_EN, TOOLS_EN } from '../i18n/registry-en';
import { IMAGES_PHASE2_TOOLS } from './slices/images-phase2';
import { PDF_PHASE2_TOOLS } from './slices/pdf-phase2';
import { MEDIA_TOOLS } from './slices/media';
import { DATA_PHASE2_TOOLS } from './slices/data-phase2';
import { DEV_PHASE2_TOOLS } from './slices/dev-phase2';
import { TEXT_TOOLS } from './slices/text';
import { DESIGN_TOOLS } from './slices/design';
import { SECURITY_TOOLS } from './slices/security';
import { FILES_TOOLS } from './slices/files';
import { UTILITIES_TOOLS } from './slices/utilities';
import { BUSINESS_TOOLS } from './slices/business';
import { SOCIAL_TOOLS } from './slices/social';

export const CATEGORIES: ToolCategory[] = [
  {
    id: 'images',
    label: 'Imagens',
    description: 'Converter, comprimir, recortar e editar; marca d’água, bordas, ícones, EXIF, GIF, remoção de fundo e dithering.',
  },
  {
    id: 'pdf',
    label: 'PDFs',
    description: 'Juntar, dividir, converter, comprimir e proteger; ler, assinar, numerar, comparar e inspecionar PDFs.',
  },
  {
    id: 'media',
    label: 'Áudio & Vídeo',
    description: 'Converter, cortar e visualizar; gravar tela, webcam e voz, gerar sons, metrônomo e inspetor de vídeo.',
  },
  {
    id: 'data',
    label: 'Dados & Formatos',
    description: 'JSON, YAML, CSV, XML, SQL, Base64, hashes e comparação de dados.',
  },
  {
    id: 'dev',
    label: 'Desenvolvedor',
    description: 'Editor HTML/CSS/JS ao vivo, console JavaScript, QR Code, UUID, JWT, Regex, cURL, cron, sub-redes e SemVer.',
  },
  {
    id: 'text',
    label: 'Texto & Escrita',
    description: 'Contadores, Markdown sanitizado com sumário, links e HTML → Markdown, formatação de texto, slugs e conversão de caixa.',
  },
  {
    id: 'design',
    label: 'Design & Tipografia',
    description: 'Cores, contraste WCAG, paletas, fontes, geradores CSS e calculadoras de rem, grid e DPI.',
  },
  {
    id: 'security',
    label: 'Segurança & Privacidade',
    description: 'Senhas e PINs seguros, chaves SSH, criptografia AES-GCM, redação de PII e geração de segredos.',
  },
  {
    id: 'files',
    label: 'Arquivos',
    description: 'Magic bytes, ZIP, renomear em lote, duplicados, comparar arquivos e analisar pastas.',
  },
  {
    id: 'utilities',
    label: 'Utilitários',
    description: 'Calculadora científica, regra de três, banco de horas, conversores, sorteios, timers, saúde, custos do dia a dia, matemática e finanças.',
  },
  {
    id: 'business',
    label: 'Negócios',
    description: 'Geradores de faturas/recibos em PDF e calculadoras de margem, markup e comissões.',
  },
  {
    id: 'social',
    label: 'Redes Sociais',
    description: 'Tamanhos de imagem, limites de caracteres, threads, hashtags e limpeza de links UTM.',
  },
];

export const TOOLS: ToolDefinition[] = [
  // Imagens
  {
    id: 'image-convert',
    name: 'Conversor de Imagens',
    description: 'Converta PNG, JPEG, WebP e SVG em lote com qualidade ajustável.',
    category: 'images',
    keywords: ['png', 'jpg', 'jpeg', 'webp', 'svg', 'converter'],
    component: lazy(() => import('../tools/images/image-convert')),
  },
  {
    id: 'image-compress',
    name: 'Compressor de Imagens',
    description: 'Reduza o tamanho de imagens com comparativo antes/depois.',
    category: 'images',
    keywords: ['comprimir', 'otimizar', 'tamanho', 'webp', 'jpeg'],
    component: lazy(() => import('../tools/images/image-compress')),
  },
  {
    id: 'image-resize',
    name: 'Redimensionador de Imagens',
    description: 'Altere largura e altura mantendo proporção ou usando presets.',
    category: 'images',
    keywords: ['resize', 'redimensionar', 'dimensao', 'pixels'],
    component: lazy(() => import('../tools/images/image-resize')),
  },
  {
    id: 'image-strip-exif',
    name: 'Remover Metadados (EXIF)',
    description: 'Gere uma cópia limpa da imagem sem dados de câmera ou GPS.',
    category: 'images',
    keywords: ['exif', 'gps', 'privacidade', 'metadados'],
    component: lazy(() => import('../tools/images/image-strip-exif')),
  },
  {
    id: 'svg-to-image',
    name: 'SVG para PNG / WebP',
    description: 'Rasterize arquivos ou código SVG em 1x, 2x ou 4x.',
    category: 'images',
    keywords: ['svg', 'png', 'webp', 'escala', 'icone'],
    component: lazy(() => import('../tools/images/svg-to-image')),
  },
  // PDFs
  {
    id: 'pdf-merge',
    name: 'Juntar PDFs',
    description: 'Combine PDFs em sequência ou intercale as páginas (frente e verso).',
    category: 'pdf',
    keywords: ['merge', 'unir', 'juntar', 'intercalar', 'frente e verso', 'pdf'],
    component: lazy(() => import('../tools/pdf/pdf-merge')),
  },
  {
    id: 'pdf-split',
    name: 'Dividir / Extrair PDF',
    description: 'Extraia intervalos de páginas (ex: 1-3, 5) ou separe todas em ZIP.',
    category: 'pdf',
    keywords: ['split', 'dividir', 'extrair', 'paginas'],
    component: lazy(() => import('../tools/pdf/pdf-split')),
  },
  {
    id: 'images-to-pdf',
    name: 'Imagens para PDF',
    description: 'Transforme PNG, JPEG e WebP em um documento PDF único.',
    category: 'pdf',
    keywords: ['imagem', 'pdf', 'jpg', 'png'],
    component: lazy(() => import('../tools/pdf/images-to-pdf')),
  },
  {
    id: 'pdf-to-images',
    name: 'PDF para Imagens',
    description: 'Renderize cada página do PDF em PNG, JPEG ou WebP para download em ZIP.',
    category: 'pdf',
    keywords: ['pdf', 'png', 'jpeg', 'webp', 'renderizar'],
    component: lazy(() => import('../tools/pdf/pdf-to-images')),
  },
  {
    id: 'pdf-organize',
    name: 'Organizar / Rotacionar PDF',
    description: 'Rotacione, remova, duplique e inverta páginas; separe ímpares e pares e tire páginas em branco.',
    category: 'pdf',
    keywords: ['rotacionar', 'remover', 'paginas', 'duplicar', 'inverter', 'impares', 'pares', 'em branco', 'pdf'],
    component: lazy(() => import('../tools/pdf/pdf-organize')),
  },
  // Texto & Dados
  {
    id: 'json-yaml-formatter',
    name: 'Formatador JSON / YAML',
    description: 'Formate, valide, minifique e converta entre JSON e YAML.',
    category: 'data',
    keywords: ['json', 'yaml', 'formatar', 'validar'],
    component: lazy(() => import('../tools/data/json-yaml-formatter')),
  },
  {
    id: 'csv-json-converter',
    name: 'Conversor CSV ↔ JSON',
    description: 'Converta planilhas CSV em JSON e vice-versa instantaneamente.',
    category: 'data',
    keywords: ['csv', 'json', 'tabela', 'dados'],
    component: lazy(() => import('../tools/data/csv-json-converter')),
  },
  {
    id: 'base64-url-tool',
    name: 'Base64 & URL Encoder',
    description: 'Codifique e decodifique texto, arquivos em Base64 e URLs.',
    category: 'data',
    keywords: ['base64', 'url', 'encode', 'decode'],
    component: lazy(() => import('../tools/data/base64-url-tool')),
  },
  {
    id: 'hash-generator',
    name: 'Gerador de Hash (Web Crypto)',
    description: 'Calcule SHA-1, SHA-256, SHA-384 e SHA-512 de textos ou arquivos.',
    category: 'data',
    keywords: ['hash', 'sha256', 'sha512', 'checksum'],
    component: lazy(() => import('../tools/data/hash-generator')),
  },
  {
    id: 'text-diff',
    name: 'Comparador de Textos (Diff)',
    description: 'Compare dois blocos de texto destacando adições e remoções.',
    category: 'data',
    keywords: ['diff', 'comparar', 'texto'],
    component: lazy(() => import('../tools/data/text-diff')),
  },
  // Design & Dev
  {
    id: 'qr-generator',
    name: 'Gerador de QR Code',
    description: 'Crie QR Codes (texto, Wi-Fi, contato) e códigos de barras EAN-13, UPC-A e Code 128 em SVG ou PNG.',
    category: 'dev',
    keywords: ['qrcode', 'qr', 'svg', 'png', 'wifi', 'vcard', 'contato', 'código de barras', 'ean-13', 'upc', 'code 128'],
    component: lazy(() => import('../tools/dev/qr-generator')),
  },
  {
    id: 'color-converter',
    name: 'Conversor de Cores & Contraste',
    description: 'Converta HEX, RGB e HSL e verifique contraste WCAG.',
    category: 'dev',
    keywords: ['cor', 'hex', 'rgb', 'hsl', 'wcag'],
    component: lazy(() => import('../tools/dev/color-converter')),
  },
  {
    id: 'css-generators',
    name: 'Gerador de Gradiente & Sombra CSS',
    description: 'Monte linear-gradient e box-shadow visualmente e copie o CSS.',
    category: 'dev',
    keywords: ['css', 'gradient', 'shadow', 'sombra'],
    component: lazy(() => import('../tools/dev/css-generators')),
  },
  {
    id: 'regex-tester',
    name: 'Testador de Regex',
    description: 'Teste expressões regulares com flags e destaque de matches, escape texto para usar numa regex e divida textos por um padrão.',
    category: 'dev',
    keywords: ['regex', 'regexp', 'match', 'escapar', 'escape', 'dividir', 'split', 'separar'],
    component: lazy(() => import('../tools/dev/regex-tester')),
  },
  ...IMAGES_PHASE2_TOOLS,
  ...PDF_PHASE2_TOOLS,
  ...MEDIA_TOOLS,
  ...DATA_PHASE2_TOOLS,
  ...DEV_PHASE2_TOOLS,
  ...TEXT_TOOLS,
  ...DESIGN_TOOLS,
  ...SECURITY_TOOLS,
  ...FILES_TOOLS,
  ...UTILITIES_TOOLS,
  ...BUSINESS_TOOLS,
  ...SOCIAL_TOOLS,
];

// Nomes e descrições seguem o idioma escolhido: o registro guarda o português e, em inglês,
// devolve a tradução. Assim menu, busca e página inicial não precisam saber de idioma.
// A busca aceita as palavras dos dois idiomas.
function localize<T extends object>(item: T, en: Partial<Record<keyof T, unknown>> | undefined): void {
  if (!en) return;
  for (const [key, value] of Object.entries(en)) {
    const pt = (item as Record<string, unknown>)[key];
    Object.defineProperty(item, key, {
      get: () => (getLang() === 'en' ? value : pt),
      enumerable: true,
      configurable: true,
    });
  }
}
for (const cat of CATEGORIES) localize(cat, CATEGORIES_EN[cat.id]);
for (const tool of TOOLS) {
  const en = TOOLS_EN[tool.id];
  if (!en) continue;
  const ptName = tool.name;
  const ptDescription = tool.description;
  const ptKeywords = tool.keywords;
  localize(tool, { name: en[0], description: en[1] });
  // Em inglês, nome e descrição em português continuam buscáveis.
  Object.defineProperty(tool, 'keywords', {
    get: () => (getLang() === 'en' ? [...ptKeywords, ptName, ptDescription] : ptKeywords),
    enumerable: true,
    configurable: true,
  });
}
