/**
 * HEIC/HEIF (fotos do iPhone) decodificadas no próprio navegador com libheif em
 * WebAssembly, empacotado junto do site: a foto nunca sai do dispositivo.
 */
const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);

/** Reconhece HEIC pelo conteúdo (caixa "ftyp" + marca), não só pela extensão. */
export function isHeifBytes(head: Uint8Array): boolean {
  if (head.length < 12) return false;
  const text = String.fromCharCode(...head.slice(0, 12));
  return text.slice(4, 8) === 'ftyp' && HEIF_BRANDS.has(text.slice(8, 12));
}

export async function isHeifFile(file: File): Promise<boolean> {
  if (/\.(heic|heif)$/i.test(file.name) || /image\/hei[cf]/.test(file.type)) return true;
  return isHeifBytes(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
}

type LibHeif = import('libheif-js/libheif-wasm/libheif-bundle.mjs').LibHeif;
let libPromise: Promise<LibHeif> | null = null;

function loadLib(): Promise<LibHeif> {
  libPromise ??= import('libheif-js/libheif-wasm/libheif-bundle.mjs').then(
    ({ default: factory }) =>
      new Promise<LibHeif>((resolve) => {
        // Com o WASM embutido, a inicialização pode terminar antes de `factory` retornar.
        let ready = false;
        let lib: LibHeif | null = null;
        lib = factory({
          onRuntimeInitialized: () => {
            ready = true;
            if (lib) resolve(lib);
          },
        });
        if (ready) resolve(lib);
      }),
  );
  return libPromise;
}

/** Decodifica a imagem principal (ou todas, com `all`), a principal primeiro. */
export async function decodeHeif(buffer: ArrayBuffer, all = false): Promise<ImageData[]> {
  const lib = await loadLib();
  const images = new lib.HeifDecoder().decode(new Uint8Array(buffer));
  if (!images.length) throw new Error('Arquivo HEIC inválido ou não suportado.');
  const ordered = [...images].sort((a, b) => Number(b.is_primary()) - Number(a.is_primary()));
  const out: ImageData[] = [];
  for (const img of all ? ordered : ordered.slice(0, 1)) {
    const width = img.get_width();
    const height = img.get_height();
    const target = new ImageData(width, height);
    const result = await new Promise<ImageData | null>((resolve) => img.display(target, resolve));
    img.free();
    if (!result) throw new Error('Não foi possível decodificar a imagem HEIC.');
    out.push(result);
  }
  return out;
}
