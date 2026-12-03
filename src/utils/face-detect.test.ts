import { describe, expect, it } from 'vitest';
import { decodeFaces, growBox, iou, nms, planRegions } from './face-detect';

describe('desfocar rostos: detecção', () => {
  it('decodifica caixas acima do limite, na escala da região', () => {
    const scores = [0.9, 0.1, 0.2, 0.8];
    const boxes = [0, 0, 1, 1, 0.5, 0.5, 0.75, 1];
    expect(decodeFaces(scores, boxes, { x: 100, y: 0, width: 400, height: 200 }, 0.7)).toEqual([{ x: 300, y: 100, width: 100, height: 100, score: 0.8 }]);
  });
  it('nms fica com a melhor entre caixas sobrepostas', () => {
    const a = { x: 0, y: 0, width: 10, height: 10, score: 0.9 };
    const b = { x: 1, y: 1, width: 10, height: 10, score: 0.8 };
    const c = { x: 50, y: 50, width: 10, height: 10, score: 0.75 };
    expect(nms([b, a, c])).toEqual([a, c]);
    expect(iou(a, c)).toBe(0);
  });
  it('foto pequena usa só a imagem inteira; foto grande ganha pedaços que cobrem tudo', () => {
    expect(planRegions(640, 480)).toHaveLength(1);
    const big = planRegions(4000, 3000);
    expect(big.length).toBeGreaterThan(4);
    const tiles = big.slice(1);
    expect(Math.max(...tiles.map((t) => t.x + t.width))).toBe(4000);
    expect(Math.max(...tiles.map((t) => t.y + t.height))).toBe(3000);
  });
  it('aumenta a caixa sem sair da imagem', () => {
    expect(growBox({ x: 10, y: 10, width: 20, height: 20 }, 0.5, 100, 100)).toEqual({ x: 5, y: 5, width: 30, height: 30 });
    expect(growBox({ x: 0, y: 0, width: 20, height: 20 }, 1, 25, 25)).toEqual({ x: 0, y: 0, width: 25, height: 25 });
  });
});
