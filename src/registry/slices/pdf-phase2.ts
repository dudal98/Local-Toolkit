import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const PDF_PHASE2_TOOLS: ToolDefinition[] = [
  {
    id: 'pdf-watermark',
    name: 'Marca d’Água em PDF',
    description: 'Adicione texto como marca d’água (diagonal, centro, repetida ou rodapé) em todas ou algumas páginas.',
    category: 'pdf',
    keywords: ["marca d'água", 'marca d’água', 'watermark', 'confidencial', 'carimbo', 'pdf'],
    component: lazy(() => import('../../tools/pdf/pdf-watermark')),
  },
  {
    id: 'pdf-word-counter',
    name: 'Contador de Palavras em PDF',
    description: 'Conte palavras, caracteres, frases e tempo de leitura por página, e extraia o texto.',
    category: 'pdf',
    keywords: ['contar palavras', 'word count', 'caracteres', 'extrair texto', 'tempo de leitura', 'pdf'],
    component: lazy(() => import('../../tools/pdf/pdf-word-counter')),
  },
  {
    id: 'pdf-crop',
    name: 'Recortar Margens do PDF',
    description: 'Corte margens em mm ou detecte as bordas brancas automaticamente, sem perder o texto.',
    category: 'pdf',
    keywords: ['recortar', 'crop', 'margens', 'cropbox', 'aparar', 'pdf'],
    component: lazy(() => import('../../tools/pdf/pdf-crop')),
  },
  {
    id: 'scan-to-pdf',
    name: 'Digitalizar para PDF',
    description: 'Transforme fotos de documentos em PDF com realce, cinza ou preto & branco.',
    category: 'pdf',
    keywords: ['scanner', 'digitalizar', 'foto para pdf', 'documento', 'preto e branco', 'pdf'],
    component: lazy(() => import('../../tools/pdf/scan-to-pdf')),
  },
  {
    id: 'markdown-to-pdf',
    name: 'Markdown para PDF',
    description: 'Escreva em Markdown e gere um PDF com texto selecionável, tabelas e código.',
    category: 'pdf',
    keywords: ['markdown', 'md', 'converter', 'documento', 'relatório', 'pdf'],
    component: lazy(() => import('../../tools/pdf/markdown-to-pdf')),
  },
  {
    id: 'pdf-compress',
    name: 'Comprimir PDF',
    description: 'Reduza o tamanho do PDF sem perdas (QPDF WebAssembly) ou de forma forte rasterizando páginas.',
    category: 'pdf',
    keywords: ['comprimir', 'compactar', 'reduzir tamanho', 'otimizar', 'qpdf', 'pdf'],
    component: lazy(() => import('../../tools/pdf/pdf-compress')),
  },
  {
    id: 'pdf-security',
    name: 'Proteger / Desbloquear PDF',
    description: 'Adicione, troque ou remova a senha AES-256 e as permissões de PDFs que são seus.',
    category: 'pdf',
    keywords: ['senha', 'proteger', 'desbloquear', 'trocar senha', 'criptografar', 'aes-256', 'permissões', 'pdf'],
    component: lazy(() => import('../../tools/pdf/pdf-security')),
  },
  {
    id: 'pdf-studio',
    name: 'PDF Studio: Editar & Redigir',
    description: 'Adicione texto, marca-texto e coberturas, e redija dados sensíveis de forma definitiva.',
    category: 'pdf',
    keywords: ['editar pdf', 'redigir', 'tarja', 'anotar', 'marca-texto', 'censurar', 'lgpd', 'pdf'],
    component: lazy(() => import('../../tools/pdf/pdf-studio')),
  },
];
