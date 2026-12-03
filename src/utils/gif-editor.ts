/**
 * Lógica pura de manipulação de quadros para o Editor de GIF.
 */

export interface EditableFrame<T = unknown> {
  id: number;
  data: T;
  width: number;
  height: number;
  delayMs: number;
  enabled: boolean;
}

/** Aplica multiplicador de velocidade aos atrasos (mínimo 20 ms, padrão de navegadores). */
export function scaleFrameDelays<T>(frames: readonly EditableFrame<T>[], speed: number): EditableFrame<T>[] {
  const s = Math.max(0.1, speed);
  return frames.map((f) => ({ ...f, delayMs: Math.max(20, Math.round(f.delayMs / s)) }));
}

export function setAllFrameDelays<T>(frames: readonly EditableFrame<T>[], delayMs: number): EditableFrame<T>[] {
  const d = Math.max(20, Math.round(delayMs));
  return frames.map((f) => ({ ...f, delayMs: d }));
}

export function reverseEditableFrames<T>(frames: readonly EditableFrame<T>[]): EditableFrame<T>[] {
  return [...frames].reverse();
}

/** Cria sequência vai-e-volta (ping-pong / boomerang) sem repetir as pontas. */
export function boomerangFrames<T>(frames: readonly EditableFrame<T>[], nextId: () => number): EditableFrame<T>[] {
  if (frames.length <= 2) return [...frames];
  const back = frames
    .slice(1, -1)
    .reverse()
    .map((f) => ({ ...f, id: nextId() }));
  return [...frames, ...back];
}

/** Mantém 1 a cada `step` quadros ativos (desativando os demais e somando o tempo perdido nos que ficam). */
export function thinFrames<T>(frames: readonly EditableFrame<T>[], step: number): EditableFrame<T>[] {
  const k = Math.max(1, Math.round(step));
  return frames.map((f, i) => ({
    ...f,
    enabled: i % k === 0,
    delayMs: i % k === 0 ? Math.max(20, Math.round(f.delayMs * k)) : f.delayMs,
  }));
}

export function moveFrame<T>(frames: readonly EditableFrame<T>[], index: number, delta: -1 | 1): EditableFrame<T>[] {
  const target = index + delta;
  if (target < 0 || target >= frames.length) return [...frames];
  const out = [...frames];
  const [item] = out.splice(index, 1);
  out.splice(target, 0, item);
  return out;
}

export function totalGifDurationMs<T>(frames: readonly EditableFrame<T>[]): number {
  return frames.reduce((acc, f) => (f.enabled ? acc + f.delayMs : acc), 0);
}
