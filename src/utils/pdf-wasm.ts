import qpdfWasmUrl from '@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url';

export const QPDF_WASM_URL: string = qpdfWasmUrl;

export interface QpdfFS {
  mkdir(path: string): void;
  writeFile(path: string, data: Uint8Array | string): void;
  readFile(path: string): Uint8Array;
  unlink(path: string): void;
}

export interface QpdfModuleInstance {
  callMain(args: string[]): number;
  FS: QpdfFS;
}

export type QpdfPrintLevel = 'none' | 'low' | 'full';
export type QpdfModifyLevel = 'none' | 'assembly' | 'form' | 'annotate' | 'all';

export interface PdfEncryptOptions {
  userPassword?: string;
  ownerPassword: string;
  bits?: 128 | 256;
  print?: QpdfPrintLevel;
  modify?: QpdfModifyLevel;
  extract?: boolean;
}

export interface PdfCompressOptions {
  objectStreams?: 'generate' | 'preserve' | 'disable';
  recompressFlate?: boolean;
  compressionLevel?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
}

/** Pure, Node-testable config builder for QPDF WASM locateFile. */
export function getQpdfModuleConfig(): { locateFile: (path: string, prefix: string) => string } {
  return {
    locateFile: (file: string) => (file.endsWith('.wasm') ? QPDF_WASM_URL : file),
  };
}

/** Pure, Node-testable QPDF CLI argument builders (QPDF 12.2.0). */
export function buildQpdfEncryptArgs(inputPath: string, outputPath: string, opts: PdfEncryptOptions): string[] {
  const bits = opts.bits ?? 256;
  const args: string[] = [inputPath, '--encrypt'];
  if (opts.userPassword) args.push(`--user-password=${opts.userPassword}`);
  if (opts.ownerPassword) args.push(`--owner-password=${opts.ownerPassword}`);
  args.push(`--bits=${bits}`);
  if (opts.print) args.push(`--print=${opts.print}`);
  if (opts.modify) args.push(`--modify=${opts.modify}`);
  if (opts.extract !== undefined) args.push(`--extract=${opts.extract ? 'y' : 'n'}`);
  args.push('--', outputPath);
  return args;
}

export function buildQpdfDecryptArgs(inputPath: string, outputPath: string, password?: string): string[] {
  const args: string[] = [];
  if (password) args.push(`--password=${password}`);
  args.push('--decrypt', inputPath, outputPath);
  return args;
}

export function buildQpdfCompressArgs(inputPath: string, outputPath: string, opts: PdfCompressOptions = {}): string[] {
  const args: string[] = [
    inputPath,
    '--stream-data=compress',
    `--object-streams=${opts.objectStreams ?? 'generate'}`,
  ];
  if (opts.recompressFlate !== false) {
    args.push('--recompress-flate', `--compression-level=${opts.compressionLevel ?? 9}`);
  }
  args.push(outputPath);
  return args;
}

let qpdfPromise: Promise<QpdfModuleInstance> | null = null;

/** Carrega e inicializa o módulo QPDF WASM sob demanda no navegador (SSR-safe). */
export async function loadQpdfWasm(): Promise<QpdfModuleInstance> {
  if (typeof window === 'undefined' || typeof WebAssembly === 'undefined') {
    throw new Error('QPDF WASM requer um ambiente de navegador com suporte a WebAssembly.');
  }

  if (!qpdfPromise) {
    qpdfPromise = (async () => {
      const mod = await import('@neslinesli93/qpdf-wasm');
      const createQpdf = mod.default as unknown as (opts: {
        locateFile: (file: string, prefix: string) => string;
      }) => Promise<QpdfModuleInstance>;
      return createQpdf(getQpdfModuleConfig());
    })().catch((err) => {
      qpdfPromise = null;
      throw err;
    });
  }

  return qpdfPromise;
}

let jobCounter = 0;

/** Executa um comando QPDF em arquivos isolados no MEMFS e limpa ao finalizar. */
export async function runQpdfCommand(
  inputBytes: Uint8Array,
  buildArgs: (inputPath: string, outputPath: string) => string[],
): Promise<Uint8Array> {
  const qpdf = await loadQpdfWasm();
  const id = ++jobCounter;
  const inPath = `/in-${id}.pdf`;
  const outPath = `/out-${id}.pdf`;

  qpdf.FS.writeFile(inPath, inputBytes);
  try {
    const args = buildArgs(inPath, outPath);
    const exitCode = qpdf.callMain(args);
    // QPDF exit codes: 0 = success, 3 = success with warnings, 2 = error
    if (exitCode !== 0 && exitCode !== 3) {
      throw new Error(`Falha ao processar PDF no QPDF (código ${exitCode}). Verifique a senha ou integridade do arquivo.`);
    }
    return new Uint8Array(qpdf.FS.readFile(outPath));
  } finally {
    try { qpdf.FS.unlink(inPath); } catch { /* ignore */ }
    try { qpdf.FS.unlink(outPath); } catch { /* ignore */ }
  }
}
