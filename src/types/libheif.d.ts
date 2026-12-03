declare module 'libheif-js/libheif-wasm/libheif-bundle.mjs' {
  export interface HeifImage {
    get_width(): number;
    get_height(): number;
    is_primary(): boolean;
    display(target: ImageData, callback: (result: ImageData | null) => void): void;
    free(): void;
  }
  export interface HeifDecoder {
    decode(data: Uint8Array | ArrayBuffer): HeifImage[];
  }
  export interface LibHeif {
    HeifDecoder: new () => HeifDecoder;
  }
  export default function libheif(options?: { onRuntimeInitialized?: () => void }): LibHeif;
}
