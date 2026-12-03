import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const DESIGN_TOOLS: ToolDefinition[] = [
  {
    id: 'font-preview',
    name: 'Prévia de Fontes',
    description: 'Teste arquivos TTF, OTF, WOFF e WOFF2 locais lado a lado com fontes do sistema.',
    category: 'design',
    keywords: ['fonte', 'font', 'tipografia', 'ttf', 'otf', 'woff', 'woff2', 'fontface'],
    component: lazy(() => import('../../tools/design/font-preview')),
  },
  {
    id: 'type-scale',
    name: 'Escala Tipográfica & clamp()',
    description: 'Gere escalas modulares fluidas com clamp() e pares de fontes do sistema.',
    category: 'design',
    keywords: ['escala tipográfica', 'type scale', 'clamp', 'fluid', 'font size', 'par de fontes'],
    component: lazy(() => import('../../tools/design/type-scale')),
  },
  {
    id: 'palette-generator',
    name: 'Gerador de Paletas',
    description: 'Crie harmonias de cores e escalas 50–950 com verificação de contraste WCAG.',
    category: 'design',
    keywords: ['paleta', 'cores', 'harmonia', 'complementar', 'wcag', 'contraste', 'tons'],
    component: lazy(() => import('../../tools/design/palette-generator')),
  },
  {
    id: 'background-generator',
    name: 'Fundos & Ruído CSS',
    description: 'Gere mesh gradients, pontos, grades e listras com textura de ruído em CSS puro.',
    category: 'design',
    keywords: ['fundo', 'background', 'mesh gradient', 'noise', 'ruído', 'granulado', 'padrão'],
    component: lazy(() => import('../../tools/design/background-generator')),
  },
  {
    id: 'css-ui-generators',
    name: 'Geradores de UI em CSS',
    description: 'Glassmorphism, border-radius orgânico, blobs SVG e botões com CSS pronto para copiar.',
    category: 'design',
    keywords: ['glassmorphism', 'border radius', 'blob', 'botão', 'css', 'gerador', 'ui'],
    component: lazy(() => import('../../tools/design/css-ui-generators')),
  },
  {
    id: 'css-effects',
    name: 'Sombra de Texto, Neumorfismo & Neo-brutalismo',
    description: 'Gere text-shadow em camadas, cartões neumórficos e botões neo-brutalistas com prévia e CSS pronto.',
    category: 'design',
    keywords: ['text-shadow', 'sombra', 'neumorfismo', 'neumorphism', 'neo-brutalismo', 'brutalism', 'css'],
    component: lazy(() => import('../../tools/design/css-effects')),
  },
  {
    id: 'design-calculators',
    name: 'Calculadoras de Design (rem, Grid, DPI)',
    description: 'Converta px, rem, vw e vh, gere clamp(), calcule grids, escalas de espaçamento, proporção áurea, DPI e PPI.',
    category: 'design',
    keywords: ['px', 'rem', 'viewport', 'vw', 'grid', 'dpi', 'ppi', 'proporção áurea', 'espaçamento'],
    component: lazy(() => import('../../tools/design/design-calculators')),
  },
  {
    id: 'svg-optimizer',
    name: 'Otimizador de SVG',
    description: 'Reduza o tamanho de arquivos SVG removendo comentários, metadados de editores, grupos vazios e arredondando coordenadas.',
    category: 'design',
    keywords: ['svg', 'otimizar', 'minificar', 'svgo', 'comprimir', 'data uri', 'vetor'],
    component: lazy(() => import('../../tools/design/svg-optimizer')),
  },
];
