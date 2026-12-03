// Sorteios com o gerador criptográfico do navegador (sem viés de módulo).
import { randomInt } from './security';

/** Inteiro uniforme em [min, max]. */
export function randomBetween(min: number, max: number): number {
  if (!Number.isInteger(min) || !Number.isInteger(max)) throw new Error('Use números inteiros.');
  if (max < min) throw new Error('O máximo deve ser maior ou igual ao mínimo.');
  const span = max - min + 1;
  if (span > 0x100000000) throw new Error('Intervalo grande demais (máx. 4,29 bilhões de valores).');
  return min + randomInt(span);
}

export function drawNumbers(min: number, max: number, count: number, unique: boolean): number[] {
  if (!Number.isInteger(count) || count < 1) throw new Error('Quantidade deve ser pelo menos 1.');
  if (count > 10000) throw new Error('No máximo 10.000 números por vez.');
  const span = max - min + 1;
  if (unique && count > span) throw new Error(`Sem repetição só cabem ${span} números nesse intervalo.`);
  if (!unique) return Array.from({ length: count }, () => randomBetween(min, max));
  if (span <= 100000) {
    // Embaralha só o começo de um vetor com todo o intervalo (Fisher–Yates parcial).
    const pool = Array.from({ length: span }, (_, i) => min + i);
    for (let i = 0; i < count; i++) {
      const j = i + randomInt(span - i);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, count);
  }
  const seen = new Set<number>();
  while (seen.size < count) seen.add(randomBetween(min, max));
  return [...seen];
}

export function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pickItems<T>(items: readonly T[], count: number): T[] {
  if (!items.length) throw new Error('A lista está vazia.');
  if (count > items.length) throw new Error(`A lista só tem ${items.length} item(ns).`);
  return shuffle(items).slice(0, count);
}

/** Divide em `teams` grupos do tamanho mais parecido possível. */
export function splitTeams<T>(items: readonly T[], teams: number): T[][] {
  if (!Number.isInteger(teams) || teams < 2) throw new Error('Use pelo menos 2 grupos.');
  if (teams > items.length) throw new Error('Há mais grupos do que pessoas.');
  const out: T[][] = Array.from({ length: teams }, () => []);
  shuffle(items).forEach((item, i) => out[i % teams].push(item));
  return out;
}

export interface DiceRoll {
  notation: string;
  rolls: number[];
  modifier: number;
  total: number;
}

/** Rola dados na notação NdM+K (ex.: 2d6, d20, 4d6-1). */
export function rollDice(notation: string): DiceRoll {
  const m = /^\s*(\d*)\s*d\s*(\d+)\s*(?:([+-])\s*(\d+))?\s*$/i.exec(notation);
  if (!m) throw new Error('Use a notação NdM, como 2d6, d20 ou 3d8+2.');
  const n = m[1] ? Number(m[1]) : 1;
  const sides = Number(m[2]);
  if (n < 1 || n > 100) throw new Error('De 1 a 100 dados por vez.');
  if (sides < 2 || sides > 1000) throw new Error('Dados de 2 a 1000 lados.');
  const modifier = m[3] ? (m[3] === '-' ? -1 : 1) * Number(m[4]) : 0;
  const rolls = Array.from({ length: n }, () => 1 + randomInt(sides));
  return { notation: `${n}d${sides}${modifier ? (modifier > 0 ? `+${modifier}` : modifier) : ''}`, rolls, modifier, total: rolls.reduce((s, r) => s + r, 0) + modifier };
}

export function flipCoins(count: number): Array<'Cara' | 'Coroa'> {
  return Array.from({ length: Math.min(Math.max(1, count), 1000) }, () => (randomInt(2) ? 'Cara' : 'Coroa'));
}

export function randomColor(): string {
  return `#${randomInt(0x1000000).toString(16).padStart(6, '0')}`;
}

/** Separa uma lista colada: uma por linha, ou por vírgula/ponto e vírgula se estiver tudo numa linha. */
export function parseList(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const source = lines.length === 1 && /[,;]/.test(lines[0]) ? lines[0].split(/[,;]/) : lines;
  return source.map((s) => s.trim()).filter(Boolean);
}
