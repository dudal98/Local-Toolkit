import { describe, expect, it } from 'vitest';
import {
  boomerangFrames,
  moveFrame,
  reverseEditableFrames,
  scaleFrameDelays,
  setAllFrameDelays,
  thinFrames,
  totalGifDurationMs,
  type EditableFrame,
} from './gif-editor';

const sample = (): EditableFrame<string>[] => [
  { id: 1, data: 'A', width: 10, height: 10, delayMs: 100, enabled: true },
  { id: 2, data: 'B', width: 10, height: 10, delayMs: 100, enabled: true },
  { id: 3, data: 'C', width: 10, height: 10, delayMs: 100, enabled: true },
  { id: 4, data: 'D', width: 10, height: 10, delayMs: 100, enabled: true },
];

describe('gif-editor', () => {
  it('ajusta velocidade e atraso fixo respeitando o mínimo de 20 ms', () => {
    const fast = scaleFrameDelays(sample(), 2);
    expect(fast.every((f) => f.delayMs === 50)).toBe(true);
    expect(scaleFrameDelays(sample(), 10)[0].delayMs).toBe(20);
    expect(setAllFrameDelays(sample(), 250)[0].delayMs).toBe(250);
  });

  it('inverte, cria boomerang, reduz quadros e reordena', () => {
    expect(reverseEditableFrames(sample()).map((f) => f.data)).toEqual(['D', 'C', 'B', 'A']);

    let next = 10;
    const boom = boomerangFrames(sample(), () => next++);
    expect(boom.map((f) => f.data)).toEqual(['A', 'B', 'C', 'D', 'C', 'B']);

    const thinned = thinFrames(sample(), 2);
    expect(thinned.map((f) => f.enabled)).toEqual([true, false, true, false]);
    expect(thinned[0].delayMs).toBe(200);
    expect(totalGifDurationMs(thinned)).toBe(400);

    expect(moveFrame(sample(), 0, 1).map((f) => f.data)).toEqual(['B', 'A', 'C', 'D']);
  });
});
