/**
 * OCR com Tesseract rodando no navegador. O worker, o motor WASM e os idiomas
 * são servidos pelo próprio site (pasta `ocr/`, montada pelo vite.config.ts):
 * a imagem e o texto nunca saem do dispositivo.
 */
export type OcrLang = 'por' | 'eng' | 'por+eng';

export interface OcrProgress {
  status: string;
  progress: number;
}

const STATUS_PT: Record<string, string> = {
  'loading tesseract core': 'Carregando o motor de OCR',
  'initializing tesseract': 'Iniciando o OCR',
  'initialized tesseract': 'OCR pronto',
  'loading language traineddata': 'Carregando o idioma',
  'loaded language traineddata': 'Idioma carregado',
  'initializing api': 'Preparando',
  'initialized api': 'Preparado',
  'recognizing text': 'Reconhecendo o texto',
};

export function ocrStatusLabel(status: string): string {
  return STATUS_PT[status] ?? status;
}

/** Junta linhas quebradas no meio de frases e limpa espaços sobrando. */
export function tidyOcrText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function recognizeImage(
  image: HTMLCanvasElement | Blob,
  lang: OcrLang,
  onProgress?: (p: OcrProgress) => void,
): Promise<{ text: string; confidence: number }> {
  const { createWorker, OEM } = await import('tesseract.js');
  const base = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.href).href;
  const worker = await createWorker(lang, OEM.LSTM_ONLY, {
    workerPath: `${base}worker.min.js`,
    corePath: base,
    langPath: base,
    workerBlobURL: false,
    gzip: true,
    cacheMethod: 'none',
    logger: (m: { status: string; progress: number }) => onProgress?.({ status: m.status, progress: m.progress }),
  });
  try {
    const { data } = await worker.recognize(image);
    return { text: tidyOcrText(data.text), confidence: data.confidence };
  } finally {
    await worker.terminate();
  }
}
