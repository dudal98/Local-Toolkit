import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const TEXT_TOOLS: ToolDefinition[] = [
  {
    id: 'text-analyzer',
    name: 'Contador de Palavras & Analisador',
    description: 'Conte palavras, caracteres e frases, veja tempo de leitura, legibilidade e limites de redes.',
    category: 'text',
    keywords: ["contar palavras", "caracteres", "legibilidade", "tempo de leitura", "word count", "contador"],
    component: lazy(() => import('../../tools/text/text-analyzer')),
  },
  {
    id: 'markdown-editor',
    name: 'Editor de Markdown',
    description: 'Escreva Markdown com pré-visualização sanitizada ao vivo e exporte em .md ou .html.',
    category: 'text',
    keywords: ["markdown", "md", "editor", "html", "pré-visualização", "readme"],
    component: lazy(() => import('../../tools/text/markdown-editor')),
  },
  {
    id: 'markdown-diff',
    name: 'Comparador de Markdown',
    description: 'Compare duas versões de um Markdown com revisão renderizada, lado a lado ou patch.',
    category: 'text',
    keywords: ["markdown", "diff", "comparar", "revisão", "versões", "alterações"],
    component: lazy(() => import('../../tools/text/markdown-diff')),
  },
  {
    id: 'social-line-break',
    name: 'Quebra de Linha para Redes Sociais',
    description: 'Mantenha as linhas em branco nas legendas do Instagram e LinkedIn, crie texto estilizado em Unicode (negrito, cursiva, bolhas…) e converta de volta para texto simples.',
    category: 'text',
    keywords: ["instagram", "linkedin", "legenda", "quebra de linha", "espaço invisível", "negrito", "cursiva", "fancy text", "tachado", "versalete", "de cabeça para baixo"],
    component: lazy(() => import('../../tools/text/social-line-break')),
  },
  {
    id: 'text-transforms',
    name: 'Transformar Texto',
    description: 'Converta maiúsculas e minúsculas, gere slugs, limpe, numere, inverta e embaralhe linhas, localize e substitua (com regex), extraia URLs, e-mails e telefones, ache repetições e crie lorem ipsum.',
    category: 'text',
    keywords: ["maiúsculas", "minúsculas", "slug", "camelcase", "limpar texto", "lorem ipsum", "caixa", "localizar", "substituir", "regex", "extrair", "email", "url", "telefone", "numerar linhas", "embaralhar", "inverter linhas", "repetidas", "espaços"],
    component: lazy(() => import('../../tools/text/text-transforms')),
  },
  {
    id: 'markdown-tools',
    name: 'Ferramentas de Markdown',
    description: 'Gere sumário com âncoras, extraia e confira links, padronize a formatação e converta HTML em Markdown.',
    category: 'text',
    keywords: ['markdown', 'md', 'sumário', 'toc', 'índice', 'links', 'âncoras', 'formatar', 'html para markdown', 'readme'],
    component: lazy(() => import('../../tools/text/markdown-tools')),
  },
  {
    id: 'markdown-obsidian-guide',
    name: 'Guia Markdown & Obsidian + Wikilinks',
    description: 'Cola rápida de sintaxe Obsidian (links internos, callouts, tabelas, LaTeX) e conversor de [[wikilinks]] para Markdown.',
    category: 'text',
    keywords: ['obsidian', 'markdown', 'wikilink', 'callout', 'guia', 'sintaxe', 'notas'],
    component: lazy(() => import('../../tools/text/markdown-obsidian-guide')),
  },
];
