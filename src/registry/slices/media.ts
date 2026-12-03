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
    description: 'Corte trechos, mude velocidade, andamento e tom, inverta, converta para mono, remova silêncios e ajuste o volume.',
    category: 'media',
    keywords: ['cortar áudio', 'trim', 'fade', 'volume', 'normalizar', 'toque', 'velocidade', 'tempo', 'tom', 'pitch', 'inverter', 'reverso', 'mono', 'silêncio', 'mp3', 'wav'],
    component: lazy(() => import('../../tools/media/audio-trimmer')),
  },
  {
    id: 'audio-joiner',
    name: 'Juntar Áudios',
    description: 'Junte vários áudios em um só, na ordem que quiser, com silêncio ou crossfade entre eles.',
    category: 'media',
    keywords: ['juntar áudio', 'unir', 'mesclar', 'concatenar', 'crossfade', 'merge', 'mp3', 'wav'],
    component: lazy(() => import('../../tools/media/audio-joiner')),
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
    description: 'Corte, recorte (16:9, 9:16, 1:1), reduza a resolução, comprima, gire, mude a velocidade e remova o áudio.',
    category: 'media',
    keywords: ['cortar vídeo', 'trim', 'recortar', 'crop', 'redimensionar', 'comprimir', 'reduzir tamanho', 'girar', 'velocidade', 'mudo', 'mp4', 'vídeo'],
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
