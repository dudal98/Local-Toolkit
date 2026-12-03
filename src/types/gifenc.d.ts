declare module 'gifenc' {
  export type PaletteFormat = 'rgb565' | 'rgb444' | 'rgba4444';
  export type RGBColor = [number, number, number];
  export type RGBAColor = [number, number, number, number];
  export type PaletteColor = RGBColor | RGBAColor;
  export type Palette = PaletteColor[];

  export interface QuantizeOptions {
    format?: PaletteFormat;
    clearAlpha?: boolean;
    clearAlphaColor?: number;
    clearAlphaThreshold?: number;
    oneBitAlpha?: boolean | number;
    useSqrt?: boolean;
  }

  export interface PrequantizeOptions {
    roundRGB?: number;
    roundAlpha?: number;
    oneBitAlpha?: boolean | number | null;
  }

  export interface WriteFrameOptions {
    transparent?: boolean;
    transparentIndex?: number;
    delay?: number;
    palette?: Palette | null;
    repeat?: number;
    colorDepth?: number;
    dispose?: number;
    first?: boolean;
  }

  export interface GifStream {
    readonly buffer: ArrayBufferLike;
    reset(): void;
    bytesView(): Uint8Array;
    bytes(): Uint8Array;
    writeByte(byte: number): void;
    writeBytes(data: ArrayLike<number>, offset?: number, byteLength?: number): void;
    writeBytesView(data: Uint8Array, offset?: number, byteLength?: number): void;
  }

  export interface GifEncoderInstance {
    reset(): void;
    finish(): void;
    bytes(): Uint8Array;
    bytesView(): Uint8Array;
    readonly buffer: ArrayBufferLike;
    readonly stream: GifStream;
    writeHeader(): void;
    writeFrame(index: Uint8Array, width: number, height: number, opts?: WriteFrameOptions): void;
  }

  export function GIFEncoder(opt?: { initialCapacity?: number; auto?: boolean }): GifEncoderInstance;
  export function quantize(rgba: Uint8Array | Uint8ClampedArray, maxColors: number, opts?: QuantizeOptions): Palette;
  export function prequantize(rgba: Uint8Array | Uint8ClampedArray, opts?: PrequantizeOptions): void;
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: Palette, format?: PaletteFormat): Uint8Array;
  export function nearestColorIndex(
    colors: PaletteColor[],
    pixel: PaletteColor,
    distanceFn?: (a: PaletteColor, b: PaletteColor) => number,
  ): number;
  export function nearestColor(
    colors: PaletteColor[],
    pixel: PaletteColor,
    distanceFn?: (a: PaletteColor, b: PaletteColor) => number,
  ): PaletteColor;
  export function nearestColorIndexWithDistance(
    colors: PaletteColor[],
    pixel: PaletteColor,
    distanceFn?: (a: PaletteColor, b: PaletteColor) => number,
  ): [number, number];
  export function snapColorsToPalette(palette: Palette, knownColors: PaletteColor[], threshold?: number): void;

  export default GIFEncoder;
}
