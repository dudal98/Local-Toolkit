/**
 * Fase 3 (onda 3A-3): geometria de mockups de aparelho e de capturas juntadas.
 * Só cálculos (sem canvas), para o Screenshot Studio desenhar e os testes conferirem.
 */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type DeviceKind = 'phone' | 'laptop';

export interface DeviceLayout {
  /** Tamanho do aparelho, sem margem externa. */
  width: number;
  height: number;
  /** Corpo (carcaça) do aparelho. */
  body: Box;
  bodyRadius: number;
  /** Área da tela onde a captura é desenhada (já com a proporção da imagem). */
  screen: Box;
  screenRadius: number;
  /** Base do notebook (trapézio desenhado a partir desta caixa). */
  base?: Box;
  /** Entalhe da câmera no celular. */
  notch?: Box;
}

/**
 * Celular: borda proporcional à largura da tela e cantos bem arredondados.
 * Notebook: tampa com borda fina e uma base mais larga que a tela.
 */
export function computeDeviceLayout(kind: DeviceKind, imgW: number, imgH: number): DeviceLayout {
  if (kind === 'phone') {
    const bezel = Math.round(imgW * 0.045) + 6;
    const body = { x: 0, y: 0, width: imgW + bezel * 2, height: imgH + bezel * 2 };
    const notchW = Math.round(imgW * 0.3);
    const notchH = Math.max(8, Math.round(bezel * 0.9));
    return {
      width: body.width,
      height: body.height,
      body,
      bodyRadius: Math.round(body.width * 0.13),
      screen: { x: bezel, y: bezel, width: imgW, height: imgH },
      screenRadius: Math.round(body.width * 0.13) - bezel,
      notch: { x: Math.round((body.width - notchW) / 2), y: bezel, width: notchW, height: notchH },
    };
  }
  const bezel = Math.round(imgW * 0.03) + 4;
  const top = bezel + Math.round(bezel * 0.4);
  const lid = { x: 0, y: 0, width: imgW + bezel * 2, height: imgH + bezel + top };
  const overhang = Math.round(lid.width * 0.08);
  const baseH = Math.max(10, Math.round(lid.width * 0.035));
  const width = lid.width + overhang * 2;
  return {
    width,
    height: lid.height + baseH,
    body: { ...lid, x: overhang },
    bodyRadius: Math.round(bezel * 1.2),
    screen: { x: overhang + bezel, y: top, width: imgW, height: imgH },
    screenRadius: 2,
    base: { x: 0, y: lid.height, width, height: baseH },
  };
}

export type StitchDirection = 'vertical' | 'horizontal';
export type StitchAlign = 'start' | 'center' | 'end';

export interface StitchOptions {
  direction: StitchDirection;
  gap: number;
  padding: number;
  align: StitchAlign;
  /** Redimensiona todas para a mesma largura (vertical) ou altura (horizontal). */
  matchSize: boolean;
}

export interface StitchLayout {
  width: number;
  height: number;
  rects: Box[];
}

/** Posiciona várias imagens lado a lado ou empilhadas. */
export function computeStitchLayout(sizes: ReadonlyArray<{ width: number; height: number }>, o: StitchOptions): StitchLayout {
  if (sizes.length === 0) return { width: 0, height: 0, rects: [] };
  const gap = Math.max(0, Math.round(o.gap));
  const pad = Math.max(0, Math.round(o.padding));
  const vertical = o.direction === 'vertical';
  // Tamanho de referência no eixo cruzado: o maior entre as imagens.
  const cross = Math.max(...sizes.map((s) => (vertical ? s.width : s.height)));
  const scaled = sizes.map((s) => {
    if (!o.matchSize) return { width: s.width, height: s.height };
    const f = cross / (vertical ? s.width : s.height);
    return { width: Math.round(s.width * f), height: Math.round(s.height * f) };
  });
  const rects: Box[] = [];
  let cursor = pad;
  for (const s of scaled) {
    const free = cross - (vertical ? s.width : s.height);
    const offset = o.align === 'start' ? 0 : o.align === 'end' ? free : Math.round(free / 2);
    rects.push(vertical ? { x: pad + offset, y: cursor, width: s.width, height: s.height } : { x: cursor, y: pad + offset, width: s.width, height: s.height });
    cursor += (vertical ? s.height : s.width) + gap;
  }
  const along = cursor - gap + pad;
  return vertical ? { width: cross + pad * 2, height: along, rects } : { width: along, height: cross + pad * 2, rects };
}
