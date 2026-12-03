import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const BUSINESS_TOOLS: ToolDefinition[] = [
  {
    id: 'business-pdf-generator',
    name: 'Gerador de Documentos PDF (Fatura & Recibo)',
    description:
      'Gere faturas, recibos, orçamentos, pedidos de compra, faturas proforma, notas de crédito, faturas por horas, romaneios e relatórios de despesas em PDF.',
    category: 'business',
    keywords: ['fatura', 'invoice', 'recibo', 'orcamento', 'pedido de compra', 'proforma', 'nota de crédito', 'horas', 'romaneio', 'despesas', 'pdf'],
    component: lazy(() => import('../../tools/business/business-pdf-generator')),
  },
  {
    id: 'margin-markup-calculator',
    name: 'Calculadora de Margem, Markup & Negócios',
    description:
      'Calcule margem de lucro, markup, ponto de equilíbrio, projeção de receita, comissão, salário, valor da hora de freelancer e métricas de marketing (ROAS, CTR, CPC, CPM).',
    category: 'business',
    keywords: ['margem', 'markup', 'lucro', 'comissao', 'salario', 'receita', 'breakeven', 'roas', 'roi', 'ctr', 'cpc', 'cpm', 'conversão', 'marketing', 'freelancer', 'freela', 'valor da hora', 'orçamento'],
    component: lazy(() => import('../../tools/business/margin-markup-calculator')),
  },
  {
    id: 'email-signature',
    name: 'Gerador de Assinatura de E-mail HTML',
    description: 'Crie assinaturas profissionais em HTML com foto/logo, links e cor de destaque para colar no Gmail ou Outlook.',
    category: 'business',
    keywords: ['assinatura', 'email', 'html', 'gmail', 'outlook', 'contato', 'negócios'],
    component: lazy(() => import('../../tools/business/email-signature')),
  },
  {
    id: 'mail-merge',
    name: 'Mala Direta (CSV → E-mails)',
    description: 'Gere mensagens personalizadas a partir de um CSV e um modelo com {{variáveis}}, com links mailto: e exportação.',
    category: 'business',
    keywords: ['mala direta', 'mail merge', 'csv', 'email', 'template', 'mailto', 'modelo'],
    component: lazy(() => import('../../tools/business/mail-merge')),
  },
];
