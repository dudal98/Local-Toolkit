import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const UTILITIES_TOOLS: ToolDefinition[] = [
  {
    id: 'unit-converter',
    name: 'Conversor de Unidades (8 Categorias)',
    description:
      'Converta comprimento, massa, temperatura, dados (SI vs IEC), velocidade, tempo, área e volume.',
    category: 'utilities',
    keywords: ['unidades', 'converter', 'temperatura', 'kelvin', 'mib', 'mb', 'metro', 'kg'],
    component: lazy(() => import('../../tools/utilities/unit-converter')),
  },
  {
    id: 'aspect-ratio-calculator',
    name: 'Calculadora de Proporção (Aspect Ratio)',
    description:
      'Simplifique proporções, redimensione com trava, calcule megapixels e copie CSS aspect-ratio.',
    category: 'utilities',
    keywords: ['aspect ratio', 'proporcao', '16:9', 'resolucao', 'megapixels', 'css'],
    component: lazy(() => import('../../tools/utilities/aspect-ratio-calculator')),
  },
  {
    id: 'financial-math-calculator',
    name: 'Calculadoras Financeiras & Estatística',
    description:
      'Juros simples e compostos, financiamento Price e SAC, inflação, meta de poupança, CAGR, desconto e impostos, percentil, média ponderada e ponto de equilíbrio.',
    category: 'utilities',
    keywords: ['juros', 'compostos', 'juros simples', 'financiamento', 'price', 'sac', 'amortização', 'inflação', 'poupança', 'cagr', 'desconto', 'imposto', 'percentil', 'média ponderada', 'regra 72', 'porcentagem', 'estatistica', 'media', 'mediana'],
    component: lazy(() => import('../../tools/utilities/financial-math-calculator')),
  },
];
