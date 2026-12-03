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
  {
    id: 'batch-rename',
    name: 'Renomear em Lote',
    description: 'Renomeie vários arquivos com localizar e substituir, numeração, modelos e caixa; baixe em ZIP ou como script.',
    category: 'files',
    keywords: ['renomear', 'lote', 'batch rename', 'numerar', 'arquivos', 'nomes'],
    component: lazy(() => import('../../tools/files/batch-rename')),
  },
  {
    id: 'duplicate-finder',
    name: 'Arquivos Duplicados',
    description: 'Encontre arquivos com conteúdo idêntico em pastas inteiras pelo SHA-256 e veja quanto espaço dá para liberar.',
    category: 'files',
    keywords: ['duplicados', 'duplicate', 'hash', 'sha256', 'espaço', 'pasta', 'limpeza'],
    component: lazy(() => import('../../tools/files/duplicate-finder')),
  },
  {
    id: 'file-compare',
    name: 'Comparar Arquivos',
    description: 'Compare dois arquivos byte a byte, com SHA-256, primeira diferença e visão hexadecimal lado a lado.',
    category: 'files',
    keywords: ['comparar', 'diff', 'binário', 'hex', 'iguais', 'sha256', 'checksum'],
    component: lazy(() => import('../../tools/files/file-compare')),
  },
  {
    id: 'folder-inspector',
    name: 'Inspetor de Pasta & Tamanhos',
    description: 'Veja o que ocupa espaço numa pasta: por tipo, por subpasta, maiores arquivos, árvore e inventário em CSV.',
    category: 'files',
    keywords: ['pasta', 'tamanho', 'espaço', 'disco', 'inventário', 'árvore', 'webkitdirectory'],
    component: lazy(() => import('../../tools/files/folder-inspector')),
  },
];
