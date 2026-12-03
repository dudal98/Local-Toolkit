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
  {
    id: 'thread-hashtags',
    name: 'Divisor de Threads & Hashtags',
    description: 'Divida textos longos em posts numerados para X, Threads, Bluesky e Mastodon e formate hashtags.',
    category: 'social',
    keywords: ['thread', 'fio', 'twitter', 'x', 'threads', 'bluesky', 'hashtag', 'dividir'],
    component: lazy(() => import('../../tools/social/thread-hashtags')),
  },
];
