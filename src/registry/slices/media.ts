import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const MEDIA_TOOLS: ToolDefinition[] = [
  {
    id: 'video-frame-extractor',
    name: 'Extrator de Quadros de Vídeo',
    description: 'Capture quadros de um vídeo em PNG/JPG: o atual, N espaçados ou a cada X segundos.',
    category: 'media',
    keywords: ['frame', 'quadro', 'thumbnail', 'capturar', 'screenshot de vídeo', 'vídeo'],
    component: lazy(() => import('../../tools/media/video-frame-extractor')),
  },
  {
    id: 'audio-waveform',
    name: 'Forma de Onda & Espectrograma',
    description: 'Visualize a forma de onda ou o espectrograma de um áudio e exporte como PNG.',
    category: 'media',
    keywords: ['waveform', 'forma de onda', 'espectrograma', 'spectrogram', 'áudio', 'visualizar'],
    component: lazy(() => import('../../tools/media/audio-waveform')),
  },
  {
    id: 'audio-inspector',
    name: 'Inspetor de Áudio',
    description: 'Veja formato, taxa de amostragem, canais, bitrate, pico, RMS e saturação de um áudio.',
    category: 'media',
    keywords: ['metadados', 'inspecionar', 'sample rate', 'bitrate', 'pico', 'rms', 'clipping', 'wav'],
    component: lazy(() => import('../../tools/media/audio-inspector')),
  },
  {
    id: 'audio-trimmer',
    name: 'Cortador de Áudio',
    description: 'Corte trechos, aplique fade in/out, ajuste o volume e exporte em MP3 ou WAV.',
    category: 'media',
    keywords: ['cortar áudio', 'trim', 'fade', 'volume', 'normalizar', 'toque', 'mp3', 'wav'],
    component: lazy(() => import('../../tools/media/audio-trimmer')),
  },
  {
    id: 'media-converter',
    name: 'Conversor de Áudio & Vídeo',
    description: 'Converta entre MP3, WAV, OGG, M4A, FLAC, MP4, WebM e GIF com FFmpeg local.',
    category: 'media',
    keywords: ['converter', 'ffmpeg', 'mp3', 'mp4', 'webm', 'wav', 'extrair áudio', 'flac'],
    component: lazy(() => import('../../tools/media/media-converter')),
  },
  {
    id: 'video-trimmer',
    name: 'Cortador de Vídeo',
    description: 'Corte, gire, acelere ou desacelere vídeos e remova o áudio, tudo no navegador.',
    category: 'media',
    keywords: ['cortar vídeo', 'trim', 'girar', 'velocidade', 'mudo', 'mp4', 'vídeo'],
    component: lazy(() => import('../../tools/media/video-trimmer')),
  },
  {
    id: 'gif-maker',
    name: 'Criador de GIF',
    description: 'Crie GIFs animados a partir de um trecho de vídeo ou de uma sequência de imagens.',
    category: 'media',
    keywords: ['gif', 'animação', 'vídeo para gif', 'imagens para gif', 'meme'],
    component: lazy(() => import('../../tools/media/gif-maker')),
  },
];
