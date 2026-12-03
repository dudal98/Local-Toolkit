/**
 * Decodificador de GIF em TypeScript puro (GIF87a/89a): quadros, atrasos, transparência,
 * entrelaçamento e descarte (disposal). Devolve cada quadro já composto em RGBA.
 */

export interface GifFrame {
  /** Imagem completa do quadro (largura × altura lógica do GIF), RGBA. */
  rgba: Uint8ClampedArray;
  /** Atraso em milissegundos. */
  delay: number;
  disposal: number;
  rect: { x: number; y: number; width: number; height: number };
}

export interface GifInfo {
  width: number;
  height: number;
  frames: GifFrame[];
  /** 0 = repete para sempre; null = sem a extensão NETSCAPE (toca uma vez). */
  loopCount: number | null;
  totalDuration: number;
  truncated: boolean;
}

function lzwDecode(minCodeSize: number, data: Uint8Array, pixelCount: number): Uint8Array {
  const out = new Uint8Array(pixelCount);
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  let codeSize = minCodeSize + 1;
  let codeMask = (1 << codeSize) - 1;
  let next = eoi + 1;
  const prefix = new Int16Array(4096);
  const suffix = new Uint8Array(4096);
  const first = new Uint8Array(4096);
  const stack = new Uint8Array(4097);
  for (let i = 0; i < clear; i++) {
    prefix[i] = -1;
    suffix[i] = i;
    first[i] = i;
  }
  let prev = -1;
  let bits = 0;
  let datum = 0;
  let pos = 0;
  let outPos = 0;
  while (outPos < pixelCount) {
    while (bits < codeSize) {
      if (pos >= data.length) return out;
      datum |= data[pos++] << bits;
      bits += 8;
    }
    const code = datum & codeMask;
    datum >>>= codeSize;
    bits -= codeSize;
    if (code === clear) {
      codeSize = minCodeSize + 1;
      codeMask = (1 << codeSize) - 1;
      next = eoi + 1;
      prev = -1;
      continue;
    }
    if (code === eoi) break;
    if (prev === -1) {
      if (code >= clear) break;
      out[outPos++] = suffix[code];
      prev = code;
      continue;
    }
    let cur = code;
    let sp = 0;
    if (code >= next) {
      // Caso KwKwK: o código ainda não existe.
      stack[sp++] = first[prev];
      cur = prev;
    }
    while (cur >= clear) {
      stack[sp++] = suffix[cur];
      cur = prefix[cur];
      if (sp > 4096) return out;
    }
    stack[sp++] = suffix[cur];
    const firstChar = suffix[cur];
    while (sp > 0 && outPos < pixelCount) out[outPos++] = stack[--sp];
    if (next < 4096) {
      prefix[next] = prev;
      suffix[next] = firstChar;
      first[next] = first[prev];
      next++;
      if (next > codeMask && codeSize < 12) {
        codeSize++;
        codeMask = (1 << codeSize) - 1;
      }
    }
    prev = code;
  }
  return out;
}

function readSubBlocks(bytes: Uint8Array, start: number): { data: Uint8Array; end: number } {
  let p = start;
  let total = 0;
  const chunks: Uint8Array[] = [];
  while (p < bytes.length) {
    const len = bytes[p++];
    if (len === 0) break;
    chunks.push(bytes.subarray(p, p + len));
    total += len;
    p += len;
  }
  const data = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    data.set(c, o);
    o += c.length;
  }
  return { data, end: p };
}

export function isGif(bytes: Uint8Array): boolean {
  return bytes.length > 13 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38;
}

export function decodeGif(bytes: Uint8Array, maxFrames = 500): GifInfo {
  if (!isGif(bytes)) throw new Error('O arquivo não é um GIF.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint16(6, true);
  const height = view.getUint16(8, true);
  if (!width || !height || width * height > 40_000_000) throw new Error('Dimensões do GIF inválidas.');
  const flags = bytes[10];
  const bgIndex = bytes[11];
  let p = 13;
  let globalTable: Uint8Array | null = null;
  if (flags & 0x80) {
    const size = 3 * (1 << ((flags & 7) + 1));
    globalTable = bytes.subarray(p, p + size);
    p += size;
  }
  void bgIndex;
  const frames: GifFrame[] = [];
  const canvas = new Uint8ClampedArray(width * height * 4);
  let gce = { delay: 0, transparent: -1, disposal: 0 };
  let loopCount: number | null = null;
  let truncated = false;

  while (p < bytes.length) {
    const block = bytes[p++];
    if (block === 0x3b) break;
    if (block === 0x21) {
      const label = bytes[p++];
      if (label === 0xf9 && bytes[p] >= 4) {
        const packed = bytes[p + 1];
        gce = {
          disposal: (packed >> 2) & 7,
          delay: view.getUint16(p + 2, true) * 10,
          transparent: packed & 1 ? bytes[p + 4] : -1,
        };
      }
      if (label === 0xff && bytes[p] === 11) {
        const id = String.fromCharCode(...bytes.subarray(p + 1, p + 12));
        if (id === 'NETSCAPE2.0' || id === 'ANIMEXTS1.0') loopCount = view.getUint16(p + 14, true);
      }
      p = readSubBlocks(bytes, p).end;
      continue;
    }
    if (block !== 0x2c) break;
    const x = view.getUint16(p, true);
    const y = view.getUint16(p + 2, true);
    const w = view.getUint16(p + 4, true);
    const h = view.getUint16(p + 6, true);
    const f = bytes[p + 8];
    p += 9;
    let table = globalTable;
    if (f & 0x80) {
      const size = 3 * (1 << ((f & 7) + 1));
      table = bytes.subarray(p, p + size);
      p += size;
    }
    const interlaced = (f & 0x40) !== 0;
    const minCode = bytes[p++];
    const sub = readSubBlocks(bytes, p);
    p = sub.end;
    if (frames.length >= maxFrames) {
      truncated = true;
      break;
    }
    const indices = lzwDecode(minCode, sub.data, w * h);
    const before = gce.disposal === 3 ? canvas.slice() : null;
    // Linhas entrelaçadas chegam na ordem 0,8,…; 4,12,…; 2,6,…; 1,3,…
    const rowOrder: number[] = [];
    if (interlaced) {
      for (const [start, step] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let r = start; r < h; r += step) rowOrder.push(r);
    }
    if (table) {
      for (let row = 0; row < h; row++) {
        const destRow = interlaced ? rowOrder[row] : row;
        const cy = y + destRow;
        if (cy >= height) continue;
        for (let col = 0; col < w; col++) {
          const cx = x + col;
          if (cx >= width) continue;
          const idx = indices[row * w + col];
          if (idx === gce.transparent) continue;
          const o = (cy * width + cx) * 4;
          canvas[o] = table[idx * 3];
          canvas[o + 1] = table[idx * 3 + 1];
          canvas[o + 2] = table[idx * 3 + 2];
          canvas[o + 3] = 255;
        }
      }
    }
    frames.push({ rgba: canvas.slice(), delay: gce.delay, disposal: gce.disposal, rect: { x, y, width: w, height: h } });
    if (gce.disposal === 2) {
      for (let row = y; row < Math.min(height, y + h); row++) canvas.fill(0, (row * width + x) * 4, (row * width + Math.min(width, x + w)) * 4);
    } else if (gce.disposal === 3 && before) {
      canvas.set(before);
    }
    gce = { delay: 0, transparent: -1, disposal: 0 };
  }
  if (frames.length === 0) throw new Error('Nenhum quadro encontrado no GIF.');
  return { width, height, frames, loopCount, totalDuration: frames.reduce((s, f) => s + f.delay, 0), truncated };
}

/** Navegadores usam 100 ms quando o atraso é 0 ou 10 ms. */
export function effectiveDelay(delay: number): number {
  return delay <= 10 ? 100 : delay;
}
