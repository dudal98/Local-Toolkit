/**
 * Calculadora de churrasco: quanto comprar de cada carne para um grupo de pessoas.
 *
 * Referência usada em guias de açougue: cada adulto come cerca de 400 g (homem) ou 300 g
 * (mulher) de carne pronta, e cada criança cerca de 150 g. Cortes com osso ou que perdem muito
 * peso no fogo precisam de mais carne crua: o fator `buyFactor` diz quanto comprar para cada
 * 1 kg que vai de fato para o prato.
 */

export type MeatId = 'bovina' | 'costela' | 'suina' | 'costelinha' | 'linguica' | 'frango' | 'coracao' | 'cordeiro' | 'peixe';

export interface MeatType {
  id: MeatId;
  label: string;
  hint: string;
  /** Quanto comprar (cru) para cada 1 kg de carne comida. */
  buyFactor: number;
}

export const MEATS: readonly MeatType[] = [
  { id: 'bovina', label: 'Carne bovina sem osso', hint: 'picanha, alcatra, fraldinha, maminha', buyFactor: 1 },
  { id: 'costela', label: 'Costela bovina', hint: 'com osso', buyFactor: 1.6 },
  { id: 'suina', label: 'Carne suína sem osso', hint: 'lombo, pernil, barriga', buyFactor: 1 },
  { id: 'costelinha', label: 'Costelinha suína', hint: 'com osso', buyFactor: 1.4 },
  { id: 'linguica', label: 'Linguiça', hint: 'toscana, cuiabana', buyFactor: 1 },
  { id: 'frango', label: 'Frango', hint: 'coxa, sobrecoxa, asa (com osso)', buyFactor: 1.3 },
  { id: 'coracao', label: 'Coração de frango', hint: '', buyFactor: 1 },
  { id: 'cordeiro', label: 'Cordeiro', hint: 'paleta, costela, pernil', buyFactor: 1.4 },
  { id: 'peixe', label: 'Peixe', hint: 'postas ou filé', buyFactor: 1.1 },
];

export const GRAMS_PER_PERSON = { men: 400, women: 300, kids: 150 } as const;

export type Appetite = 'leve' | 'normal' | 'alto';
export const APPETITE_FACTOR: Record<Appetite, number> = { leve: 0.8, normal: 1, alto: 1.25 };

export interface MeatChoice {
  id: MeatId;
  /** Parte da carne total (qualquer escala; é proporcional à soma das partes). */
  share: number;
  /** Preço do kg em reais; 0 = não informado. */
  pricePerKg: number;
}

export interface MeatInput {
  men: number;
  women: number;
  kids: number;
  appetite: Appetite;
  meats: readonly MeatChoice[];
}

export interface MeatLine {
  id: MeatId;
  label: string;
  /** Fração da carne total (0 a 1). */
  fraction: number;
  /** Kg a comprar, arredondado para cima em 100 g. */
  buyKg: number;
  /** Custo em reais, ou null sem preço. */
  cost: number | null;
}

export interface MeatResult {
  people: number;
  /** Carne pronta que o grupo deve comer (kg). */
  eatenKg: number;
  /** Total a comprar (kg), soma das linhas. */
  buyKg: number;
  /** Carvão sugerido (kg): cerca de 1 kg por kg de carne. */
  charcoalKg: number;
  lines: MeatLine[];
  /** Custo total, ou null se nenhuma carne tem preço. */
  cost: number | null;
  /** True quando só parte das carnes tem preço (o custo fica incompleto). */
  costPartial: boolean;
}

const ceilTenth = (kg: number) => Math.ceil(Math.round(kg * 1000) / 100) / 10;

export function calcMeat(input: MeatInput): MeatResult {
  const { men, women, kids } = input;
  for (const n of [men, women, kids]) {
    if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) throw new Error('Informe números inteiros de pessoas (zero ou mais).');
  }
  const people = men + women + kids;
  if (people === 0) throw new Error('Informe quantas pessoas vão comer.');
  const chosen = input.meats.filter((m) => m.share > 0);
  if (chosen.length === 0) throw new Error('Escolha pelo menos um tipo de carne com parte maior que zero.');
  if (input.meats.some((m) => !Number.isFinite(m.share) || m.share < 0 || !Number.isFinite(m.pricePerKg) || m.pricePerKg < 0)) {
    throw new Error('As partes e os preços não podem ser negativos.');
  }

  const grams = (men * GRAMS_PER_PERSON.men + women * GRAMS_PER_PERSON.women + kids * GRAMS_PER_PERSON.kids) * APPETITE_FACTOR[input.appetite];
  const eatenKg = grams / 1000;
  const totalShare = chosen.reduce((s, m) => s + m.share, 0);

  const lines: MeatLine[] = chosen.map((m) => {
    const type = MEATS.find((t) => t.id === m.id);
    if (!type) throw new Error(`Carne desconhecida: ${m.id}`);
    const fraction = m.share / totalShare;
    const buyKg = ceilTenth(eatenKg * fraction * type.buyFactor);
    return { id: m.id, label: type.label, fraction, buyKg, cost: m.pricePerKg > 0 ? buyKg * m.pricePerKg : null };
  });

  const buyKg = Math.round(lines.reduce((s, l) => s + l.buyKg, 0) * 10) / 10;
  const priced = lines.filter((l) => l.cost !== null);
  const cost = priced.length ? priced.reduce((s, l) => s + (l.cost ?? 0), 0) : null;
  return {
    people,
    eatenKg,
    buyKg,
    charcoalKg: Math.max(3, Math.ceil(buyKg)),
    lines,
    cost,
    costPartial: priced.length > 0 && priced.length < lines.length,
  };
}

/** Lista de compras em texto, para copiar e mandar no grupo. */
export function shoppingList(r: MeatResult): string {
  const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const rows = r.lines.map((l) => `- ${l.label}: ${fmt(l.buyKg)} kg`);
  return [`Churrasco para ${r.people} pessoa(s)`, ...rows, `Total de carne: ${fmt(r.buyKg)} kg`, `Carvão: ${r.charcoalKg} kg`].join('\n');
}
