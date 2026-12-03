import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, DownloadButton, ErrorNote, NumberField, Panel, RangeField } from '../../components/ui';
import { createCanvas, get2d, loadImageToCanvas } from '../../utils/canvas';
import { downloadBlob, formatBytes } from '../../utils/file';
import { clampRange, encodeGif, fitGifSize, formatTimecode, intervalTimes, type GifFrameInput } from '../../utils/media';
import { bytesToBlob, captureVideoFrame, loadVideoElement, seekVideo } from '../../utils/media-browser';
import { computeCoverContainGeometry } from '../../utils/social';

type Source = 'video' | 'images';
const MAX_FRAMES = 300;

export default function GifMaker() {
  const [source, setSource] = useState<Source>('video');
  const [video, setVideo] = useState<{ file: File; duration: number; width: number; height: number } | null>(null);
  const [images, setImages] = useState<HTMLCanvasElement[]>([]);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(3);
  const [fps, setFps] = useState(10);
  const [width, setWidth] = useState(480);
  const [frameDelay, setFrameDelay] = useState(500);
  const [colors, setColors] = useState(128);
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);

  const onFiles = async (files: File[]) => {
    setError(null);
    setResult(null);
    try {
      if (source === 'video') {
        const { video: el, url } = await loadVideoElement(files[0]);
        URL.revokeObjectURL(url);
        setVideo({ file: files[0], duration: el.duration, width: el.videoWidth, height: el.videoHeight });
        setStart(0);
        setEnd(Math.min(3, el.duration));
      } else {
        const loaded: HTMLCanvasElement[] = [];
        for (const f of files) loaded.push((await loadImageToCanvas(f)).canvas);
        setImages((prev) => [...prev, ...loaded]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir o arquivo.');
    }
  };

  const toFrame = (src: CanvasImageSource, srcW: number, srcH: number, size: { width: number; height: number }, delayMs: number): GifFrameInput => {
    const canvas = createCanvas(size.width, size.height);
    const ctx = get2d(canvas);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size.width, size.height);
    const g = computeCoverContainGeometry(srcW, srcH, size.width, size.height, 'contain');
    ctx.drawImage(src, g.dx, g.dy, g.dw, g.dh);
    return { rgba: ctx.getImageData(0, 0, size.width, size.height).data, width: size.width, height: size.height, delayMs };
  };

  const build = async () => {
    setError(null);
    setResult(null);
    try {
      const frames: GifFrameInput[] = [];
      if (source === 'video' && video) {
        const range = clampRange(start, end, video.duration);
        if (!range.valid) throw new Error('Intervalo inválido.');
        const times = intervalTimes(range.start, range.end, 1 / fps, MAX_FRAMES);
        const size = fitGifSize(video.width, video.height, width);
        const { video: el, url } = await loadVideoElement(video.file);
        try {
          for (let i = 0; i < times.length; i++) {
            setBusy(`Capturando quadro ${i + 1}/${times.length}…`);
            await seekVideo(el, times[i]);
            frames.push(toFrame(captureVideoFrame(el, size.width, size.height), size.width, size.height, size, 1000 / fps));
          }
        } finally {
          URL.revokeObjectURL(url);
        }
      } else {
        if (images.length === 0) throw new Error('Adicione imagens.');
        const first = images[0];
        const size = fitGifSize(first.width, first.height, width);
        images.forEach((img) => frames.push(toFrame(img, img.width, img.height, size, frameDelay)));
      }
      setBusy('Codificando GIF…');
      // Deixa a UI atualizar antes da codificação síncrona.
      await new Promise((r) => setTimeout(r, 30));
      const bytes = encodeGif(frames, colors);
      const blob = bytesToBlob(bytes, 'image/gif');
      setResult({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar o GIF.');
    } finally {
      setBusy(null);
    }
  };

  const estimatedFrames = source === 'video' ? Math.min(MAX_FRAMES, Math.ceil(Math.max(0, end - start) * fps)) : images.length;

  return (
    <div className="space-y-4">
      <Panel>
        <ChipGroup
          value={source}
          onChange={(v) => {
            setSource(v);
            setResult(null);
          }}
          options={[
            { id: 'video', label: 'A partir de vídeo' },
            { id: 'images', label: 'A partir de imagens' },
          ]}
        />
      </Panel>
      <DropZone
        accept={source === 'video' ? 'video/*' : 'image/*'}
        multiple={source === 'images'}
        label={source === 'video' ? 'Arraste um vídeo curto' : 'Arraste as imagens na ordem desejada'}
        onFiles={onFiles}
      />
      <ErrorNote message={error} />

      <Panel title="Configuração">
        <div className="grid gap-4 sm:grid-cols-3">
          {source === 'video' ? (
            <>
              <NumberField label={`Início (s) de ${video ? formatTimecode(video.duration) : '—'}`} value={start} min={0} step={0.1} onChange={setStart} />
              <NumberField label="Fim (s)" value={end} min={0} step={0.1} onChange={setEnd} />
              <RangeField label="Quadros por segundo" value={fps} onChange={setFps} min={2} max={25} />
            </>
          ) : (
            <RangeField label="Tempo por quadro" value={frameDelay} onChange={setFrameDelay} min={50} max={3000} step={50} unit=" ms" />
          )}
          <RangeField label="Largura máxima" value={width} onChange={setWidth} min={120} max={960} step={10} unit=" px" />
          <RangeField label="Cores" value={colors} onChange={setColors} min={16} max={256} step={16} />
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          {estimatedFrames} quadro(s) estimado(s) (máx. {MAX_FRAMES}). Menos quadros, largura e cores geram GIFs menores.
        </p>
        {source === 'images' && images.length > 0 && (
          <div className="mt-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            {images.length} imagem(ns) carregada(s)
            <ActionButton variant="secondary" onClick={() => setImages([])}>
              Limpar
            </ActionButton>
          </div>
        )}
        <div className="mt-4">
          <ActionButton onClick={build} disabled={!!busy || (source === 'video' ? !video : images.length === 0)}>
            {busy ?? 'Gerar GIF'}
          </ActionButton>
        </div>
      </Panel>

      {result && (
        <Panel title={`Resultado · ${formatBytes(result.blob.size)}`}>
          <img src={result.url} alt="GIF gerado" className="mx-auto max-h-96 rounded" />
          <div className="mt-4">
            <DownloadButton onClick={() => downloadBlob(result.blob, 'animacao.gif')}>Baixar GIF</DownloadButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
