import { lazy } from 'react';
import type { ToolDefinition } from '../types';

export const UTILITIES_TOOLS: ToolDefinition[] = [
  {
    id: 'unit-converter',
    name: 'Conversor de Unidades (8 Categorias)',
    description:
      'Converta comprimento, massa, temperatura, dados (SI vs IEC), velocidade, tempo, área e volume.',
    category: 'utilities',
    keywords: ['unidades', 'converter', 'temperatura', 'kelvin', 'mib', 'mb', 'metro', 'kg'],
    component: lazy(() => import('../../tools/utilities/unit-converter')),
  },
  {
    id: 'aspect-ratio-calculator',
    name: 'Calculadora de Proporção (Aspect Ratio)',
    description:
      'Simplifique proporções, redimensione com trava, calcule megapixels e copie CSS aspect-ratio.',
    category: 'utilities',
    keywords: ['aspect ratio', 'proporcao', '16:9', 'resolucao', 'megapixels', 'css'],
    component: lazy(() => import('../../tools/utilities/aspect-ratio-calculator')),
  },
  {
    id: 'financial-math-calculator',
    name: 'Calculadoras Financeiras & Estatística',
    description:
      'Juros simples e compostos, financiamento Price e SAC, inflação, meta de poupança, CAGR, desconto e impostos, percentil, média ponderada e ponto de equilíbrio.',
    category: 'utilities',
    keywords: ['juros', 'compostos', 'juros simples', 'financiamento', 'price', 'sac', 'amortização', 'inflação', 'poupança', 'cagr', 'desconto', 'imposto', 'percentil', 'média ponderada', 'regra 72', 'porcentagem', 'estatistica', 'media', 'mediana'],
    component: lazy(() => import('../../tools/utilities/financial-math-calculator')),
  },
  {
    id: 'scientific-calculator',
    name: 'Calculadora Científica & Frações',
    description: 'Calcule expressões com trigonometria, logaritmos, potências e fatorial, com histórico, e some, subtraia, multiplique e divida frações.',
    category: 'utilities',
    keywords: ["calculadora","científica","expressão","seno","cosseno","logaritmo","raiz","potência","fração","frações","número misto"],
    component: lazy(() => import('../../tools/utilities/scientific-calculator')),
  },
  {
    id: 'number-tools',
    name: 'Primos, MDC/MMC, Fatorial & Romanos',
    description: 'Verifique primos e fatore números, calcule MDC e MMC, fatorial, combinações e converta números romanos.',
    category: 'utilities',
    keywords: ["primo","números primos","fatoração","mdc","mmc","divisores","fatorial","combinação","arranjo","romanos","algarismos romanos"],
    component: lazy(() => import('../../tools/utilities/number-tools')),
  },
  {
    id: 'number-to-words',
    name: 'Valor por Extenso',
    description: 'Escreva valores em reais e números por extenso, como em cheques, contratos e recibos, com ordinais e feminino.',
    category: 'utilities',
    keywords: ["extenso","valor por extenso","reais","cheque","recibo","contrato","número","ordinal","escrever número"],
    component: lazy(() => import('../../tools/utilities/number-to-words')),
  },
  {
    id: 'random-picker',
    name: 'Sorteador',
    description: 'Sorteie números, nomes de uma lista e times, role dados, jogue cara ou coroa e gere cores, com gerador criptográfico.',
    category: 'utilities',
    keywords: ["sorteio","sortear","aleatório","rifa","amigo secreto","times","dados","cara ou coroa","roleta","nomes"],
    component: lazy(() => import('../../tools/utilities/random-picker')),
  },
  {
    id: 'timer-tools',
    name: 'Cronômetro, Timer & Pomodoro',
    description: 'Cronômetro com voltas, contagem regressiva com alarme e Pomodoro com ciclos de foco e pausa.',
    category: 'utilities',
    keywords: ["cronômetro","timer","temporizador","contagem regressiva","alarme","pomodoro","foco","stopwatch"],
    component: lazy(() => import('../../tools/utilities/timer-tools')),
  },
  {
    id: 'health-calculators',
    name: 'IMC, Calorias, Idade & Corrida',
    description: 'Calcule IMC, gasto calórico diário com macros (proteína, carboidrato e gordura), idade exata com próximo aniversário e ritmo de corrida com previsão de provas.',
    category: 'utilities',
    keywords: ["imc","peso","calorias","metabolismo","tmb","macros","proteína","carboidrato","dieta","idade","aniversário","pace","ritmo","corrida","maratona"],
    component: lazy(() => import('../../tools/utilities/health-calculators')),
  },
  {
    id: 'everyday-costs',
    name: 'Combustível, Energia, Conta & Preço por Unidade',
    description: 'Calcule o custo de viagens, etanol ou gasolina, o gasto de energia dos aparelhos, divida a conta com serviço e descubra qual embalagem compensa.',
    category: 'utilities',
    keywords: ["combustível","gasolina","etanol","viagem","energia","kwh","conta de luz","dividir conta","gorjeta","rachar","preço por unidade","preço por kg","embalagem","promoção","mercado"],
    component: lazy(() => import('../../tools/utilities/everyday-costs')),
  },
  {
    id: 'proportion-tools',
    name: 'Regra de Três, Razões & Equação do 2º Grau',
    description: 'Resolva regra de três simples e composta, simplifique e escale razões e calcule equações do 2º grau com Bhaskara, gráfico e passo a passo.',
    category: 'utilities',
    keywords: ['regra de três', 'regra de 3', 'proporção', 'razão', 'simplificar razão', 'bhaskara', 'equação do segundo grau', 'delta', 'raízes', 'parábola', 'matemática'],
    component: lazy(() => import('../../tools/utilities/proportion-tools')),
  },
  {
    id: 'hours-calculator',
    name: 'Calculadora de Horas & Banco de Horas',
    description: 'Some e subtraia horas, controle o banco de horas pelas marcações de ponto, descubra a hora de saída e converta h:mm em horas decimais.',
    category: 'utilities',
    keywords: ['horas', 'banco de horas', 'ponto', 'jornada', 'somar horas', 'hora extra', 'hora de saída', 'horas decimais', 'calculadora de horas'],
    component: lazy(() => import('../../tools/utilities/hours-calculator')),
  },
];
