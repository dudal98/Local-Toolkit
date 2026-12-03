import { useEffect, useMemo, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { ActionButton, CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, pixelsToCanvas, type LoadedImage } from '../../utils/canvas';
import { adjustMask, applyMask, maskBounds, segmentForeground } from '../../utils/ai-background';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';

const MAX_SIDE = 4096;

type Backdrop = 'none' | 'color' | 'blur';
const BACKDROPS: ReadonlyArray<{ id: Backdrop; label: string }> = [
  { id: 'none', label: 'Transparente' },
  { id: 'color', label: 'Cor' },
  { id: 'blur', label: 'Fundo desfocado' },
];

export default function AiBackgroundRemover() {
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [mask, setMask] = useState<Uint8ClampedArray | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shift, setShift] = useState(0);
  const [hardness, setHardness] = useState(15);
  const [backdrop, setBackdrop] = useState<Backdrop>('none');
  const [color, setColor] = useState('#ffffff');
  const [blur, setBlur] = useState(12);
  const [crop, setCrop] = useState(false);
  const [margin, setMargin] = useState(24);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    setPreview(img ? img.canvas.toDataURL('image/jpeg', 0.85) : '');
  }, [img]);

  const load = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    setMask(null);
    try {
      let loaded = await loadImageToCanvas(f);
      const scale = Math.min(1, MAX_SIDE / Math.max(loaded.width, loaded.height));
      if (scale < 1) {
        const c = createCanvas(loaded.width * scale, loaded.height * scale);
        get2d(c).drawImage(loaded.canvas, 0, 0, c.width, c.height);
        loaded = { ...loaded, canvas: c, width: c.width, height: c.height };
      }
      setImg(loaded);
      void run(loaded);
    } catch {
      setError('Não foi possível abrir a imagem.');
    }
  };

  const run = async (target: LoadedImage) => {
    setBusy('Preparando a IA…');
    try {
      const m = await segmentForeground(target.canvas, (p) =>
        setBusy(p.ratio < 1 ? `Baixando o modelo de IA (só na primeira vez): ${Math.round(p.ratio * 100)}% de ${formatBytes(p.totalBytes)}` : 'Analisando a foto…'),
      );
      setMask(m);
    } catch (e) {
      setError(e instanceof Error ? `A IA não conseguiu processar: ${e.message}` : 'A IA não conseguiu processar a imagem.');
    } finally {
      setBusy(null);
    }
  };

  const result = useMemo(() => {
    if (!img || !mask) return null;
    const adjusted = adjustMask(mask, { shift, hardness });
    const rgba = get2d(img.canvas).getImageData(0, 0, img.width, img.height).data;
    const fg = pixelsToCanvas(applyMask(rgba, adjusted), img.width, img.height);
    const full = createCanvas(img.width, img.height);
    const ctx = get2d(full);
    if (backdrop === 'color') {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, full.width, full.height);
    } else if (backdrop === 'blur') {
      const r = Math.round((blur / 1000) * Math.max(img.width, img.height));
      ctx.filter = `blur(${r}px)`;
      // Desenha maior que a tela para a borda do desfoque não ficar transparente.
      ctx.drawImage(img.canvas, -r * 2, -r * 2, img.width + r * 4, img.height + r * 4);
      ctx.filter = 'none';
    }
    ctx.drawImage(fg, 0, 0);
    const box = crop ? maskBounds(adjusted, img.width, img.height, Math.round((margin / 1000) * Math.max(img.width, img.height))) : null;
    if (!box) return full;
    const c = createCanvas(box.width, box.height);
    get2d(c).drawImage(full, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
    return c;
  }, [img, mask, shift, hardness, backdrop, color, blur, crop, margin]);

  const download = async (mime: 'image/png' | 'image/jpeg') => {
    if (!result || !img) return;
    downloadBlob(await canvasToBlob(result, mime, 0.92), `${stripExtension(img.name)}-sem-fundo.${mime === 'image/png' ? 'png' : 'jpg'}`);
  };

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label={img ? `${img.name} · clique para trocar` : 'Arraste uma foto de pessoa (retrato, selfie, foto de perfil)'} onFiles={(f) => load(f[0])} />
      <ErrorNote message={error} />
      {busy && (
        <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" /> {busy}
        </p>
      )}

      {img && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Original">{preview && <img src={preview} alt="Original" className="mx-auto max-h-[420px] max-w-full" />}</Panel>
          <Panel title={result ? `Resultado · ${result.width} × ${result.height} px` : 'Resultado'}>
            {result ? (
              <CanvasView canvas={result} maxHeight={420} checker={backdrop === 'none'} label="Foto sem fundo" />
            ) : (
              <div className="flex h-40 items-center justify-center text-sm text-slate-500">{busy ? 'Processando…' : 'Aguardando a foto.'}</div>
            )}
          </Panel>
        </div>
      )}

      {mask && (
        <Panel title="Ajustes">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <RangeField label="Recorte (− guarda mais, + tira mais)" value={shift} onChange={setShift} min={-50} max={50} />
            <RangeField label="Borda dura" value={hardness} onChange={setHardness} min={0} max={100} unit="%" />
            <div className="space-y-1.5">
              <span className="nb-label block text-xs">Fundo</span>
              <ChipGroup value={backdrop} onChange={setBackdrop} options={BACKDROPS} />
            </div>
            {backdrop === 'color' && <ColorField label="Cor do fundo" value={color} onChange={setColor} />}
            {backdrop === 'blur' && <RangeField label="Desfoque" value={blur} onChange={setBlur} min={2} max={40} />}
            <div className="flex items-end pb-1">
              <CheckboxField label="Cortar em volta da pessoa" checked={crop} onChange={setCrop} />
            </div>
            {crop && <RangeField label="Margem" value={margin} onChange={setMargin} min={0} max={200} />}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <DownloadButton onClick={() => download('image/png')}>Baixar PNG{backdrop === 'none' ? ' transparente' : ''}</DownloadButton>
            {backdrop !== 'none' && <DownloadButton onClick={() => download('image/jpeg')}>Baixar JPG</DownloadButton>}
            <ActionButton variant="secondary" icon={<Sparkles className="h-4 w-4" />} onClick={() => img && run(img)} disabled={!!busy}>
              Processar de novo
            </ActionButton>
          </div>
        </Panel>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        A IA (modelo MODNet, ~26 MB) é baixada do próprio site uma vez e roda no seu navegador: a foto não sai do seu computador. Funciona melhor com pessoas; para logos e
        fundos lisos, use o Removedor de Fundo por cor.
      </p>
    </div>
  );
}
