import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const SOCIAL_TOOLS: ToolDefinition[] = [
  {
    id: 'social-media-kit',
    name: 'Kit para Redes Sociais',
    description:
      'Redimensione imagens com guias de safe-zone, conte caracteres por rede e limpe UTMs de URLs.',
    category: 'social',
    keywords: ['social', 'instagram', 'youtube', 'tiktok', 'utm', 'safe zone', 'caracteres'],
    component: lazy(() => import('../../tools/social/social-media-kit')),
  },
];
