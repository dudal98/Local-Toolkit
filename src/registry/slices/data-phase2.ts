import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const DATA_PHASE2_TOOLS: ToolDefinition[] = [
  {
    id: 'csv-studio',
    name: 'CSV Studio',
    description: 'Visualize, analise, limpe, valide, filtre, divida e junte colunas, gere SQL, tabelas Markdown e gráficos a partir de CSV.',
    category: 'data',
    keywords: ["csv", "planilha", "limpar", "duplicados", "analisar", "colunas", "excel", "validar", "filtrar", "dividir coluna", "juntar colunas", "sql", "insert", "markdown", "gráfico", "chart"],
    component: lazy(() => import('../../tools/data/csv-studio')),
  },
  {
    id: 'tsv-csv-converter',
    name: 'Conversor TSV ↔ CSV',
    description: 'Converta entre vírgula, ponto e vírgula, tabulação e barra vertical preservando aspas.',
    category: 'data',
    keywords: ["tsv", "csv", "delimitador", "tabulação", "ponto e vírgula", "excel", "converter"],
    component: lazy(() => import('../../tools/data/tsv-csv-converter')),
  },
  {
    id: 'json-studio',
    name: 'JSON Studio',
    description: 'Formate e valide JSON, gere JSON Schema, TypeScript e SQL, compare, consulte caminhos, achate e escape strings.',
    category: 'data',
    keywords: ["json", "schema", "diff", "comparar", "formatar", "validar", "jsonpath", "flatten", "achatar", "escape", "typescript", "interface", "sql", "insert"],
    component: lazy(() => import('../../tools/data/json-studio')),
  },
  {
    id: 'xml-formatter',
    name: 'Formatador de XML',
    description: 'Formate, minifique e valide a boa formação de XML com indicação da linha do erro.',
    category: 'data',
    keywords: ["xml", "formatar", "validar", "minificar", "indentar", "nfe"],
    component: lazy(() => import('../../tools/data/xml-formatter')),
  },
  {
    id: 'sql-formatter',
    name: 'Formatador de SQL',
    description: 'Formate e minifique SQL e gere cláusulas IN a partir de listas, com aspas escapadas.',
    category: 'data',
    keywords: ["sql", "formatar", "minificar", "in", "query", "banco de dados"],
    component: lazy(() => import('../../tools/data/sql-formatter')),
  },
  {
    id: 'mock-data-generator',
    name: 'Gerador de Dados Fictícios',
    description: 'Gere dados de teste em pt-BR (nomes, e-mails, CPF e CNPJ válidos) em JSON, CSV ou SQL.',
    category: 'data',
    keywords: ["mock", "dados de teste", "fake", "cpf", "cnpj", "seed", "fixture"],
    component: lazy(() => import('../../tools/data/mock-data-generator')),
  },
  {
    id: 'geo-viewer',
    name: 'Visualizador & Conversor GeoJSON / GPX / KML',
    description: 'Veja o traçado em SVG offline, calcule distância (km) e elevação e converta entre GeoJSON, GPX e CSV.',
    category: 'data',
    keywords: ['geojson', 'gpx', 'kml', 'mapa', 'gps', 'trilha', 'distância', 'haversine'],
    component: lazy(() => import('../../tools/data/geo-viewer')),
  },
];
