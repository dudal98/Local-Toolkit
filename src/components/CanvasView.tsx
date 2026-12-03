import { useEffect, useRef } from 'react';
import { Checkerboard } from './ui';

/** Mostra um canvas já desenhado, reduzido para caber na largura disponível. */
export function CanvasView({ canvas, checker = true, maxHeight = 520, label }: { canvas: HTMLCanvasElement | null; checker?: boolean; maxHeight?: number; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current;
    if (!host || !canvas) return;
    canvas.style.maxWidth = '100%';
    canvas.style.maxHeight = `${maxHeight}px`;
    canvas.style.height = 'auto';
    canvas.style.width = 'auto';
    canvas.setAttribute('role', 'img');
    if (label) canvas.setAttribute('aria-label', label);
    host.replaceChildren(canvas);
    return () => {
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
  }, [canvas, maxHeight, label]);
  if (!canvas) return null;
  const inner = <div ref={ref} className="flex max-w-full justify-center" />;
  return checker ? <Checkerboard>{inner}</Checkerboard> : inner;
}
