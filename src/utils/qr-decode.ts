/**
 * Decodificação de QR Code e códigos de barras no navegador. Usa o BarcodeDetector nativo quando
 * existe (Chrome, Edge, Android) e, como reserva, o jsQR empacotado no site (só QR Code).
 */

export interface DecodedCode {
  text: string;
  format: string;
  engine: 'nativo' | 'jsQR';
}

interface NativeDetector {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue: string; format: string }>>;
}
interface NativeDetectorCtor {
  new (opts?: { formats: string[] }): NativeDetector;
  getSupportedFormats(): Promise<string[]>;
}

let native: Promise<NativeDetector | null> | null = null;

function nativeDetector(): Promise<NativeDetector | null> {
  native ??= (async () => {
    const Ctor = (globalThis as unknown as { BarcodeDetector?: NativeDetectorCtor }).BarcodeDetector;
    if (!Ctor) return null;
    try {
      const formats = await Ctor.getSupportedFormats();
      return formats.includes('qr_code') ? new Ctor({ formats }) : null;
    } catch {
      return null;
    }
  })();
  return native;
}

export async function hasNativeDetector(): Promise<boolean> {
  return (await nativeDetector()) !== null;
}

export const FORMAT_LABELS: Record<string, string> = {
  qr_code: 'QR Code',
  ean_13: 'EAN-13',
  ean_8: 'EAN-8',
  upc_a: 'UPC-A',
  upc_e: 'UPC-E',
  code_128: 'Code 128',
  code_39: 'Code 39',
  code_93: 'Code 93',
  itf: 'ITF (boleto)',
  data_matrix: 'Data Matrix',
  aztec: 'Aztec',
  pdf417: 'PDF417',
  codabar: 'Codabar',
};

function scaled(source: HTMLCanvasElement, maxSide: number): HTMLCanvasElement {
  const k = Math.min(1, maxSide / Math.max(source.width, source.height));
  if (k === 1) return source;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(source.width * k));
  c.height = Math.max(1, Math.round(source.height * k));
  c.getContext('2d')!.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

/** Lê todos os códigos de um canvas. `fast` usa uma só tentativa (para a câmera ao vivo). */
export async function decodeCanvas(canvas: HTMLCanvasElement, fast = false): Promise<DecodedCode[]> {
  const det = await nativeDetector();
  if (det) {
    try {
      const found = await det.detect(canvas);
      if (found.length) return found.map((f) => ({ text: f.rawValue, format: f.format, engine: 'nativo' as const }));
    } catch {
      /* cai para o jsQR */
    }
  }
  const { default: jsQR } = await import('jsqr');
  // Fotos grandes ficam mais rápidas e, às vezes, mais legíveis reduzidas.
  const sizes = fast ? [640] : [1600, 900, 500];
  for (const side of sizes) {
    const c = scaled(canvas, side);
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const r = jsQR(img.data, c.width, c.height, { inversionAttempts: fast ? 'dontInvert' : 'attemptBoth' });
    if (r?.data) return [{ text: r.data, format: 'qr_code', engine: 'jsQR' }];
  }
  return [];
}
