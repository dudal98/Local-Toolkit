import { useCallback, useEffect, useRef, useState } from 'react';
import { encodeWavPcm16 } from './media';

export interface LoopTiming {
  /** Duração de uma volta, em segundos. */
  seconds: number;
  /** Duração de um passo, em segundos. */
  stepSeconds: number;
  steps: number;
}

function toBuffer(ctx: AudioContext, samples: Float32Array): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.max(1, samples.length), ctx.sampleRate);
  buffer.getChannelData(0).set(samples);
  return buffer;
}

/** Repete a volta `times` vezes e devolve o WAV pronto para baixar. */
export function loopToWav(one: Float32Array, times: number, sampleRate: number): Blob {
  const all = new Float32Array(one.length * times);
  for (let i = 0; i < times; i++) all.set(one, i * one.length);
  return new Blob([encodeWavPcm16([all], sampleRate) as Uint8Array<ArrayBuffer>], { type: 'audio/wav' });
}

/**
 * Toca um padrão em laço no navegador. Ao editar enquanto toca, o som é refeito sem
 * perder a posição no compasso. Espaço toca e para (fora de campos de texto e botões).
 */
export function useLoopPlayer<T>(value: T, render: (value: T, sampleRate: number) => Float32Array, timing: (value: T) => LoopTiming) {
  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(-1);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const startRef = useRef(0);
  const durRef = useRef(0);
  const rafRef = useRef(0);
  const latest = useRef({ value, render, timing });
  latest.current = { value, render, timing };

  const getCtx = useCallback(() => {
    ctxRef.current ??= new AudioContext();
    if (ctxRef.current.state === 'suspended') void ctxRef.current.resume();
    return ctxRef.current;
  }, []);

  const startLoop = useCallback(
    (keepPosition: boolean) => {
      const ctx = getCtx();
      const { value: v, render: r, timing: t } = latest.current;
      const dur = t(v).seconds;
      let offset = 0;
      if (keepPosition && sourceRef.current && durRef.current > 0) {
        offset = (((ctx.currentTime - startRef.current) % durRef.current) / durRef.current) * dur;
      }
      sourceRef.current?.stop();
      const src = ctx.createBufferSource();
      src.buffer = toBuffer(ctx, r(v, ctx.sampleRate));
      src.loop = true;
      src.connect(ctx.destination);
      src.start(0, offset);
      sourceRef.current = src;
      startRef.current = ctx.currentTime - offset;
      durRef.current = dur;
    },
    [getCtx],
  );

  const stop = useCallback(() => {
    sourceRef.current?.stop();
    sourceRef.current = null;
    cancelAnimationFrame(rafRef.current);
    setPlaying(false);
    setPlayhead(-1);
  }, []);

  const play = useCallback(() => {
    startLoop(false);
    setPlaying(true);
    const tick = () => {
      const ctx = ctxRef.current;
      if (ctx && durRef.current > 0) {
        const t = latest.current.timing(latest.current.value);
        const pos = (ctx.currentTime - startRef.current) % durRef.current;
        setPlayhead(Math.floor(pos / t.stepSeconds) % t.steps);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [startLoop]);

  const toggle = useCallback(() => (sourceRef.current ? stop() : play()), [play, stop]);

  // Editar enquanto toca: refaz o som sem perder o compasso.
  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => startLoop(true), 90);
    return () => window.clearTimeout(t);
  }, [value, playing, startLoop]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.code !== 'Space' || el?.closest('input, textarea, select, button, [contenteditable]')) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);

  useEffect(
    () => () => {
      sourceRef.current?.stop();
      cancelAnimationFrame(rafRef.current);
      void ctxRef.current?.close();
    },
    [],
  );

  /** Toca um som curto (ex.: ao clicar numa nota). Não toca por cima do laço. */
  const preview = useCallback(
    (make: (sampleRate: number) => Float32Array) => {
      if (sourceRef.current) return;
      const ctx = getCtx();
      const src = ctx.createBufferSource();
      src.buffer = toBuffer(ctx, make(ctx.sampleRate));
      src.connect(ctx.destination);
      src.start();
    },
    [getCtx],
  );

  return { playing, playhead, play, stop, toggle, preview };
}
