import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const BUSINESS_TOOLS: ToolDefinition[] = [
  {
    id: 'business-pdf-generator',
    name: 'Gerador de Documentos PDF (Fatura & Recibo)',
    description:
      'Gere faturas, recibos, orçamentos, romaneios e relatórios de despesas em PDF A4 offline.',
    category: 'business',
    keywords: ['fatura', 'invoice', 'recibo', 'orcamento', 'romaneio', 'despesas', 'pdf'],
    component: lazy(() => import('../../tools/business/business-pdf-generator')),
  },
  {
    id: 'margin-markup-calculator',
    name: 'Calculadora de Margem, Markup & Negócios',
    description:
      'Calcule margem de lucro, markup, ponto de equilíbrio, projeção de receita, comissão e salário.',
    category: 'business',
    keywords: ['margem', 'markup', 'lucro', 'comissao', 'salario', 'receita', 'breakeven'],
    component: lazy(() => import('../../tools/business/margin-markup-calculator')),
  },
];
