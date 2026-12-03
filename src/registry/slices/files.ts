import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const FILES_TOOLS: ToolDefinition[] = [
  {
    id: 'file-type-checker',
    name: 'Inspetor de Tipo (Magic Bytes)',
    description:
      'Identifique o formato real pelos magic bytes, visualize hex dump e detecte extensões falsas.',
    category: 'files',
    keywords: ['magic bytes', 'hex', 'mime', 'extensao', 'assinatura', 'arquivo'],
    component: lazy(() => import('../../tools/files/file-type-checker')),
  },
  {
    id: 'universal-drop',
    name: 'Drop Universal & Roteador',
    description:
      'Solte qualquer arquivo para inspeção instantânea, SHA-256, preview e recomendação de ferramentas.',
    category: 'files',
    keywords: ['drop', 'universal', 'rotear', 'preview', 'sha256', 'inspecionar'],
    component: lazy(() => import('../../tools/files/universal-drop')),
  },
  {
    id: 'zip-manager',
    name: 'Gerenciador ZIP (Criar & Extrair)',
    description:
      'Crie pacotes .zip, inspecione taxas de compressão e extraia com proteção contra Zip-Slip.',
    category: 'files',
    keywords: ['zip', 'compactar', 'extrair', 'descompactar', 'zip-slip', 'arquivo'],
    component: lazy(() => import('../../tools/files/zip-manager')),
  },
];
