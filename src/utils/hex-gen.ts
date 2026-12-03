/**
 * Gerador criptográfico de códigos hexadecimais em lote (CSPRNG).
 */

export interface HexGenOptions {
  bytes: number;
  count: number;
  uppercase: boolean;
  prefix0x: boolean;
  separator: '' | ':' | '-' | ' ';
}

export function generateHexCodes(o: HexGenOptions): string[] {
  const bytes = Math.max(1, Math.min(256, Math.round(o.bytes)));
  const count = Math.max(1, Math.min(200, Math.round(o.count)));
  const out: string[] = [];

  for (let i = 0; i < count; i++) {
    const buf = new Uint8Array(bytes);
    crypto.getRandomValues(buf);
    const parts = Array.from(buf, (b) => b.toString(16).padStart(2, '0'));
    let hex = parts.join(o.separator);
    if (o.uppercase) hex = hex.toUpperCase();
    if (o.prefix0x && o.separator === '') hex = `0x${hex}`;
    out.push(hex);
  }
  return out;
}
