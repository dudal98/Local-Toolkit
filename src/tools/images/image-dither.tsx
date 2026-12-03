import { useEffect, useMemo, useRef, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CheckboxField, ChipGroup, DownloadButton, ErrorNote, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, pixelsToCanvas, type LoadedImage } from '../../utils/canvas';
import {
  DEFAULT_PREPROCESS,
  DITHER_ALGORITHMS,
  PALETTE_PRESETS,
  countColors,
  ditherPixels,
  isDiffusion,
  medianCutPalette,
  paletteFromHex,
  parsePaletteText,
  preprocess,
  rgbToHex,
  type DitherAlgorithm,
  type Preprocess,
  type Rgb,
} from '../../utils/dither';
import { downloadBlob, stripExtension } from '../../utils/file';

type PaletteMode = 'preset' | 'auto' | 'custom';

export default function ImageDither() {
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(600);
  const [pixel, setPixel] = useState(2);
  const [algorithm, setAlgorithm] = useState<DitherAlgorithm>('floyd-steinberg');
  const [strength, setStrength] = useState(100);
  const [serpentine, setSerpentine] = useState(true);
  const [threshold, setThreshold] = useState(128);
  const [mode, setMode] = useState<PaletteMode>('preset');
  const [preset, setPreset] = useState('bw');
  const [autoCount, setAutoCount] = useState(8);
  const [custom, setCustom] = useState('#1b1b3a #693668 #e84855 #f9dc5c #efefef');
  const [pre, setPre] = useState<Preprocess>(DEFAULT_PREPROCESS);
  const [showOriginal, setShowOriginal] = useState(false);
  const [result, setResult] = useState<{ canvas: HTMLCanvasElement; grid: [number, number]; colors: number; palette: Rgb[] } | null>(null);
  const view = useRef<HTMLCanvasElement | null>(null);
  const setP = <K extends keyof Preprocess>(k: K, v: Preprocess[K]) => setPre((p) => ({ ...p, [k]: v }));

  const fixedPalette = useMemo(() => {
    if (mode === 'preset') return paletteFromHex(PALETTE_PRESETS.find((p) => p.id === preset)?.colors ?? ['#000', '#fff']);
    if (mode === 'custom') {
      const list = parsePaletteText(custom);
      return paletteFromHex(list.length ? list : ['#000000', '#ffffff']);
    }
    return null;
  }, [mode, preset, custom]);

  // Processa fora da renderização (Canvas só existe no navegador) e com pequena espera para os controles deslizantes.
  useEffect(() => {
    if (!img) return;
    const t = window.setTimeout(() => {
      try {
        const outW = Math.min(width, img.width * 4);
        const outH = Math.max(1, Math.round((img.height / img.width) * outW));
        const gw = Math.max(1, Math.round(outW / pixel));
        const gh = Math.max(1, Math.round(outH / pixel));
        // Reduz com suavização (média dos pixels) antes de pontilhar.
        const small = createCanvas(gw, gh);
        const sctx = get2d(small);
        sctx.imageSmoothingQuality = 'high';
        sctx.drawImage(img.canvas, 0, 0, gw, gh);
        const adjusted = preprocess(sctx.getImageData(0, 0, gw, gh), pre);
        const palette = fixedPalette ?? medianCutPalette(adjusted, autoCount);
        const out = ditherPixels(adjusted, { algorithm, palette, strength: strength / 100, serpentine, threshold, seed: 42 });
        const dithered = pixelsToCanvas(out.data, gw, gh);
        const big = createCanvas(gw * pixel, gh * pixel);
        const bctx = get2d(big);
        bctx.imageSmoothingEnabled = false;
        bctx.drawImage(dithered, 0, 0, big.width, big.height);
        setResult({ canvas: big, grid: [gw, gh], colors: countColors(out), palette });
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Não foi possível processar a imagem.');
      }
    }, 120);
    return () => window.clearTimeout(t);
  }, [img, width, pixel, algorithm, strength, serpentine, threshold, fixedPalette, autoCount, pre]);

  useEffect(() => {
    const c = view.current;
    if (!c || !result || !img) return;
    const src = showOriginal ? img.canvas : result.canvas;
    c.width = result.canvas.width;
    c.height = result.canvas.height;
    const ctx = get2d(c);
    ctx.imageSmoothingEnabled = showOriginal;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(src, 0, 0, c.width, c.height);
  }, [result, showOriginal, img]);

  const download = async () => {
    if (!result || !img) return;
    downloadBlob(await canvasToBlob(result.canvas, 'image/png'), `${stripExtension(img.name)}-dithering.png`);
  };

  const twoColors = (fixedPalette?.length ?? autoCount) === 2;

  return (
    <div className="space-y-4">
      <DropZone
        accept="image/*"
        multiple={false}
        label={img ? `${img.name} · clique para trocar` : 'Arraste uma imagem'}
        hint="A imagem é processada só no seu navegador"
        onFiles={async (f) => {
          if (!f[0]) return;
          try {
            const loaded = await loadImageToCanvas(f[0]);
            setImg(loaded);
            setWidth(Math.min(loaded.width, 800));
            setError(null);
          } catch {
            setError('Não foi possível abrir a imagem.');
          }
        }}
      />
      <ErrorNote message={error} />
      {img && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className="space-y-4">
            <Panel title="Efeito">
              <div className="space-y-3">
                <SelectField label="Padrão" value={algorithm} onChange={setAlgorithm} options={DITHER_ALGORITHMS.map((a) => ({ id: a.id, label: `${a.label} · ${a.group}` }))} />
                <RangeField label="Largura final" value={width} min={64} max={Math.max(64, Math.min(2400, img.width * 4))} step={8} unit=" px" onChange={setWidth} />
                <RangeField label="Tamanho do pixel" value={pixel} min={1} max={16} unit=" px" onChange={setPixel} />
                {algorithm === 'threshold' ? (
                  twoColors ? <RangeField label="Limiar" value={threshold} min={0} max={255} onChange={setThreshold} /> : <p className="text-xs text-slate-500">Com mais de 2 cores, cada pixel vira a cor mais próxima.</p>
                ) : (
                  <RangeField label="Intensidade" value={strength} min={0} max={100} unit="%" onChange={setStrength} />
                )}
                {isDiffusion(algorithm) && <CheckboxField label="Varredura em zigue-zague (menos listras)" checked={serpentine} onChange={setSerpentine} />}
              </div>
            </Panel>
            <Panel title="Cores">
              <ChipGroup
                value={mode}
                onChange={setMode}
                options={[
                  { id: 'preset', label: 'Paletas prontas' },
                  { id: 'auto', label: 'Da própria imagem' },
                  { id: 'custom', label: 'Personalizada' },
                ]}
              />
              <div className="mt-3 space-y-3">
                {mode === 'preset' && <SelectField label="Paleta" value={preset} onChange={setPreset} options={PALETTE_PRESETS.map((p) => ({ id: p.id, label: p.label }))} />}
                {mode === 'auto' && <RangeField label="Quantidade de cores" value={autoCount} min={2} max={32} onChange={setAutoCount} />}
                {mode === 'custom' && <TextField label="Cores em hexadecimal (separadas por espaço)" value={custom} onChange={setCustom} />}
                {result && (
                  <div className="flex flex-wrap gap-1" aria-label="Cores usadas">
                    {result.palette.map((c, i) => (
                      <span key={i} title={rgbToHex(c)} className="h-6 w-6 rounded border border-slate-300 dark:border-slate-600" style={{ background: rgbToHex(c) }} />
                    ))}
                  </div>
                )}
              </div>
            </Panel>
            <Panel title="Ajustes antes do efeito">
              <div className="space-y-3">
                <RangeField label="Brilho" value={pre.brightness} min={-100} max={100} onChange={(v) => setP('brightness', v)} />
                <RangeField label="Contraste" value={pre.contrast} min={-100} max={100} onChange={(v) => setP('contrast', v)} />
                <RangeField label="Gama" value={pre.gamma} min={0.2} max={3} step={0.1} onChange={(v) => setP('gamma', v)} />
                <div className="flex flex-wrap gap-4">
                  <CheckboxField label="Tons de cinza" checked={pre.grayscale} onChange={(v) => setP('grayscale', v)} />
                  <CheckboxField label="Inverter" checked={pre.invert} onChange={(v) => setP('invert', v)} />
                </div>
                <button type="button" onClick={() => setPre(DEFAULT_PREPROCESS)} className="text-xs underline">
                  Restaurar ajustes
                </button>
              </div>
            </Panel>
          </div>
          <Panel title={result ? `${result.canvas.width} × ${result.canvas.height} px · grade ${result.grid[0]} × ${result.grid[1]} · ${result.colors} cor(es)` : 'Processando…'}>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <DownloadButton onClick={() => void download()} disabled={!result}>
                Baixar PNG
              </DownloadButton>
              <CheckboxField label="Mostrar original" checked={showOriginal} onChange={setShowOriginal} />
            </div>
            <div className="overflow-auto rounded-lg border border-slate-200 bg-slate-100 p-2 dark:border-slate-700 dark:bg-slate-950">
              <canvas ref={view} className="mx-auto block max-w-full" style={{ imageRendering: 'pixelated' }} />
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
