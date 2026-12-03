/**
 * Helpers de mídia para o navegador: decodificação via Web Audio, execução isolada
 * de comandos FFmpeg (WASM local) e captura de quadros de vídeo.
 */
import { loadFFmpeg, terminateFFmpeg, toUint8Array } from './ffmpeg';
import { safeMediaExtension } from './media';

export interface DecodedAudio {
  channels: Float32Array[];
  sampleRate: number;
  duration: number;
}

/** Decodifica qualquer formato que o navegador suporte (MP3, WAV, OGG, AAC, FLAC…). */
export async function decodeAudioFile(file: Blob): Promise<DecodedAudio> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error('Este navegador não suporta Web Audio.');
  const ctx = new Ctx();
  try {
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    return {
      channels: Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i).slice()),
      sampleRate: buffer.sampleRate,
      duration: buffer.duration,
    };
  } catch {
    throw new Error('Não foi possível decodificar o áudio. Tente o Conversor de Mídia para converter para WAV/MP3.');
  } finally {
    void ctx.close();
  }
}

let ffmpegJob = 0;

/**
 * Grava a entrada no FS virtual, executa o FFmpeg e devolve o arquivo de saída.
 * `buildArgs` recebe os nomes de entrada e saída gerados.
 */
export async function runFfmpegJob(
  input: File | Blob,
  inputName: string,
  outputExt: string,
  buildArgs: (inPath: string, outPath: string) => string[],
  onProgress?: (ratio: number) => void,
): Promise<Uint8Array> {
  const progressHandler = ({ progress }: { progress: number }) => onProgress?.(Math.max(0, Math.min(1, progress)));
  const ffmpeg = await loadFFmpeg();
  const id = ++ffmpegJob;
  const inPath = `in-${id}.${safeMediaExtension(inputName)}`;
  const outPath = `out-${id}.${outputExt}`;
  ffmpeg.on('progress', progressHandler);
  const logs: string[] = [];
  const logHandler = ({ message }: { message: string }) => {
    logs.push(message);
    if (logs.length > 40) logs.shift();
  };
  ffmpeg.on('log', logHandler);
  let failed = false;
  try {
    await ffmpeg.writeFile(inPath, await toUint8Array(input));
    const code = await ffmpeg.exec(buildArgs(inPath, outPath));
    if (code !== 0) {
      const hint = logs.filter((l) => /error|invalid|not found|unknown/i.test(l)).slice(-2).join(' · ');
      throw new Error(`O FFmpeg não conseguiu processar o arquivo${hint ? `: ${hint}` : '.'}`);
    }
    const data = await ffmpeg.readFile(outPath);
    if (typeof data === 'string') throw new Error('Saída inesperada do FFmpeg.');
    return data;
  } catch (err) {
    // Depois de uma falha o WebAssembly pode ficar num estado inválido; recarrega na próxima vez.
    failed = true;
    throw err;
  } finally {
    ffmpeg.off('progress', progressHandler);
    ffmpeg.off('log', logHandler);
    if (failed) {
      // Encerrar o worker já descarta os arquivos; um worker travado talvez nem responda.
      await terminateFFmpeg().catch(() => undefined);
    } else {
      await ffmpeg.deleteFile(inPath).catch(() => undefined);
      await ffmpeg.deleteFile(outPath).catch(() => undefined);
    }
  }
}

/** Cria um <video> pronto para leitura de metadados e busca de quadros. */
export function loadVideoElement(file: Blob): Promise<{ video: HTMLVideoElement; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => resolve({ video, url });
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Formato de vídeo não suportado pelo navegador. Converta para MP4/WebM com o Conversor de Mídia.'));
    };
    video.src = url;
  });
}

export function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const target = Math.max(0, Math.min(time, Math.max(0, video.duration - 0.001)));
    if (Math.abs(video.currentTime - target) < 0.0005 && video.readyState >= 2) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => cleanup(new Error('Tempo esgotado ao buscar o quadro.')), 10_000);
    const onSeeked = () => cleanup();
    const onError = () => cleanup(new Error('Falha ao buscar o quadro do vídeo.'));
    function cleanup(err?: Error) {
      window.clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      if (err) reject(err);
      else resolve();
    }
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onError);
    video.currentTime = target;
  });
}

/** Desenha o quadro atual do vídeo em um canvas (opcionalmente reduzido). */
export function captureVideoFrame(video: HTMLVideoElement, width = video.videoWidth, height = video.videoHeight): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function bytesToBlob(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytes.slice()], { type });
}

/**
 * Como runFfmpegJob, mas com vários arquivos de entrada (vídeo + áudio, imagens de
 * legenda, listas do concat…). Os nomes são os usados no FS virtual do FFmpeg.
 */
export async function runFfmpegFiles(
  inputs: ReadonlyArray<{ name: string; data: Blob | Uint8Array | string }>,
  outputName: string,
  args: string[],
  onProgress?: (ratio: number) => void,
): Promise<Uint8Array> {
  const progressHandler = ({ progress }: { progress: number }) => onProgress?.(Math.max(0, Math.min(1, progress)));
  const ffmpeg = await loadFFmpeg();
  const logs: string[] = [];
  const logHandler = ({ message }: { message: string }) => {
    logs.push(message);
    if (logs.length > 40) logs.shift();
  };
  ffmpeg.on('progress', progressHandler);
  ffmpeg.on('log', logHandler);
  let failed = false;
  try {
    for (const input of inputs) {
      await ffmpeg.writeFile(input.name, typeof input.data === 'string' ? input.data : await toUint8Array(input.data));
    }
    const code = await ffmpeg.exec(args);
    if (code !== 0) {
      const hint = logs.filter((l) => /error|invalid|not found|unknown/i.test(l)).slice(-2).join(' · ');
      throw new Error(`O FFmpeg não conseguiu processar o arquivo${hint ? `: ${hint}` : '.'}`);
    }
    const data = await ffmpeg.readFile(outputName);
    if (typeof data === 'string') throw new Error('Saída inesperada do FFmpeg.');
    return data;
  } catch (err) {
    failed = true;
    throw err;
  } finally {
    ffmpeg.off('progress', progressHandler);
    ffmpeg.off('log', logHandler);
    if (failed) await terminateFFmpeg().catch(() => undefined);
    else for (const name of [...inputs.map((i) => i.name), outputName]) await ffmpeg.deleteFile(name).catch(() => undefined);
  }
}
