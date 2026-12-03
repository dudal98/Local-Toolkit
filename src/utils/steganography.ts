/**
 * Esteganografia LSB em imagens RGBA (PNG): oculta e extrai texto nos bits menos
 * significativos dos canais RGB, com criptografia opcional AES-256-GCM (PBKDF2).
 */
import type { PixelBuffer } from './image-edit';

const MAGIC = new Uint8Array([0x4c, 0x54, 0x53, 0x31]); // "LTS1"

/** Capacidade máxima em bytes que cabe nos canais RGB da imagem. */
export function maxStegoBytes(width: number, height: number): number {
  const totalBits = width * height * 3;
  // 4 bytes magic + 1 byte flags + 4 bytes length = 9 bytes de cabeçalho
  return Math.max(0, Math.floor(totalBits / 8) - 9);
}

async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt.slice(), iterations: 100_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encodePayload(message: string, password?: string): Promise<Uint8Array> {
  const plain = new TextEncoder().encode(message);
  let flags = 0;
  let body = plain;

  if (password && password.length > 0) {
    flags = 1;
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(password, salt);
    const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
    body = new Uint8Array(16 + 12 + cipher.length);
    body.set(salt, 0);
    body.set(iv, 16);
    body.set(cipher, 28);
  }

  const out = new Uint8Array(9 + body.length);
  out.set(MAGIC, 0);
  out[4] = flags;
  new DataView(out.buffer).setUint32(5, body.length, false);
  out.set(body, 9);
  return out;
}

async function decodePayload(packet: Uint8Array, password?: string): Promise<string> {
  const flags = packet[4];
  const body = packet.subarray(9);
  if (flags === 0) return new TextDecoder().decode(body);

  if (!password) throw new Error('Esta mensagem está protegida por senha. Informe a senha para decifrar.');
  if (body.length < 28) throw new Error('Dados criptografados corrompidos.');
  const salt = body.subarray(0, 16);
  const iv = body.subarray(16, 28);
  const cipher = body.subarray(28);
  const key = await deriveAesKey(password, salt);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv.slice() }, key, cipher.slice());
    return new TextDecoder().decode(plain);
  } catch {
    throw new Error('Senha incorreta ou imagem alterada.');
  }
}

/** Oculta a mensagem nos bits LSB dos canais RGB de uma cópia da imagem. */
export async function embedStegoMessage(src: PixelBuffer, message: string, password?: string): Promise<PixelBuffer> {
  const packet = await encodePayload(message, password);
  const maxBytes = Math.floor((src.width * src.height * 3) / 8);
  if (packet.length > maxBytes) {
    throw new Error(`Mensagem muito grande para esta imagem (máximo ${maxStegoBytes(src.width, src.height)} bytes).`);
  }

  const out = new Uint8ClampedArray(src.data);
  let bitIdx = 0;
  const totalBits = packet.length * 8;

  for (let p = 0; p < out.length && bitIdx < totalBits; p += 4) {
    // Garante alfa >= 255 apenas se fosse 0 (para que o canvas PNG não pré-multiplique RGB para 0).
    if (out[p + 3] === 0) out[p + 3] = 255;
    for (let c = 0; c < 3 && bitIdx < totalBits; c++) {
      const byte = packet[bitIdx >> 3];
      const bit = (byte >> (7 - (bitIdx & 7))) & 1;
      out[p + c] = (out[p + c] & 0xfe) | bit;
      bitIdx++;
    }
  }

  return { data: out, width: src.width, height: src.height };
}

/** Extrai a mensagem oculta dos bits LSB de uma imagem PNG. */
export async function extractStegoMessage(src: PixelBuffer, password?: string): Promise<string> {
  const bytesCap = Math.floor((src.width * src.height * 3) / 8);
  if (bytesCap < 9) throw new Error('Imagem pequena demais para conter mensagem.');

  const readBytes = (count: number): Uint8Array => {
    const out = new Uint8Array(count);
    let bitIdx = 0;
    const totalBits = count * 8;
    for (let p = 0; p < src.data.length && bitIdx < totalBits; p += 4) {
      for (let c = 0; c < 3 && bitIdx < totalBits; c++) {
        const bit = src.data[p + c] & 1;
        out[bitIdx >> 3] = (out[bitIdx >> 3] << 1) | bit;
        bitIdx++;
      }
    }
    return out;
  };

  const header = readBytes(9);
  for (let i = 0; i < 4; i++) {
    if (header[i] !== MAGIC[i]) throw new Error('Nenhuma mensagem oculta encontrada nesta imagem.');
  }

  const len = new DataView(header.buffer).getUint32(5, false);
  if (9 + len > bytesCap) throw new Error('Cabeçalho inválido ou imagem truncada.');

  const packet = readBytes(9 + len);
  return decodePayload(packet, password);
}
