import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const DEV_PHASE2_TOOLS: ToolDefinition[] = [
  {
    id: 'uuid-generator',
    name: 'Gerador de UUID',
    description: 'Gere UUID v4, UUID v7 ordenável por tempo ou NanoID, em lote, e inspecione UUIDs.',
    category: 'dev',
    keywords: ["uuid", "guid", "v4", "v7", "nanoid", "id", "identificador"],
    component: lazy(() => import('../../tools/dev/uuid-generator')),
  },
  {
    id: 'jwt-decoder',
    name: 'Decodificador de JWT',
    description: 'Decodifique tokens JWT, confira expiração e claims e verifique assinaturas HS256/384/512.',
    category: 'dev',
    keywords: ["jwt", "token", "decodificar", "claims", "hs256", "bearer", "assinatura"],
    component: lazy(() => import('../../tools/dev/jwt-decoder')),
  },
  {
    id: 'hmac-generator',
    name: 'Gerador de HMAC',
    description: 'Calcule HMAC-SHA256/384/512 em hex e Base64 e confira assinaturas de webhooks.',
    category: 'dev',
    keywords: ["hmac", "sha256", "assinatura", "webhook", "hash", "segredo"],
    component: lazy(() => import('../../tools/dev/hmac-generator')),
  },
  {
    id: 'encoders',
    name: 'Codificadores',
    description: 'Entidades HTML, hex, binário, octal, Base32, ROT13, Morse, pontos de código Unicode e conversão entre bases numéricas.',
    category: 'dev',
    keywords: ['html entities', 'entidades', 'hex', 'hexadecimal', 'binario', 'octal', 'ascii', 'base32', 'rot13', 'rot47', 'morse', 'unicode', 'code point', 'base numerica', 'decodificar'],
    component: lazy(() => import('../../tools/dev/encoders')),
  },
  {
    id: 'timestamp-converter',
    name: 'Conversor de Timestamp Unix',
    description: 'Converta timestamps Unix e calcule diferença entre datas, dias úteis com feriados, somar dias, duração e relógio mundial.',
    category: 'dev',
    keywords: ["timestamp", "unix", "epoch", "data", "iso 8601", "fuso horário", "diferença entre datas", "dias úteis", "feriados", "somar dias", "duração", "relógio mundial"],
    component: lazy(() => import('../../tools/dev/timestamp-converter')),
  },
  {
    id: 'svg-inspector',
    name: 'Inspetor & Otimizador de SVG',
    description: 'Visualize SVG com segurança, veja viewBox e elementos, otimize e exporte como Data URI ou JSX.',
    category: 'dev',
    keywords: ["svg", "otimizar", "viewbox", "data uri", "jsx", "ícone", "vetor"],
    component: lazy(() => import('../../tools/dev/svg-inspector')),
  },
];
