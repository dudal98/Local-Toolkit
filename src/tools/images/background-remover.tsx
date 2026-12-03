import { useEffect, useState, type MouseEvent } from 'react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, pixelsToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { hexToRgb } from '../../utils/pixel-filters';
import { extractInk, keyOutColor, opaqueBounds } from '../../utils/image-tools';
import { rgbToHex } from '../../utils/dev';

type Mode = 'white' | 'signature' | 'chroma';

const MAX_SIDE = 4096;

export default function BackgroundRemover() {
  const [mode, setMode] = useState<Mode>('white');
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [threshold, setThreshold] = useState(235);
  const [softness, setSoftness] = useState(25);
  const [recolor, setRecolor] = useState(true);
  const [ink, setInk] = useState('#1d3f9e');
  const [key, setKey] = useState('#00b140');
  const [tolerance, setTolerance] = useState(60);
  const [keySoft, setKeySoft] = useState(30);
  const [despill, setDespill] = useState(true);
  const [crop, setCrop] = useState(true);
  const [margin, setMargin] = useState(8);
  const [result, setResult] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (!img) return;
    setPreview(img.canvas.toDataURL('image/png'));
  }, [img]);

  useEffect(() => {
    if (!img) return setResult(null);
    const data = get2d(img.canvas).getImageData(0, 0, img.width, img.height);
    let out;
    if (mode === 'chroma') {
      const [r, g, b] = hexToRgb(key);
      out = keyOutColor(data, { color: [r, g, b], tolerance, softness: keySoft, despill });
    } else {
      const inkRgb = mode === 'signature' && recolor ? hexToRgb(ink) : null;
      out = extractInk(data, { threshold, softness, inkColor: inkRgb });
    }
    const full = pixelsToCanvas(out.data, img.width, img.height);
    const bounds = crop ? opaqueBounds(out, 8, margin) : null;
    if (crop && !bounds) {
      setError('Tudo ficou transparente: diminua o limite ou a tolerância.');
      setResult(full);
      return;
    }
    setError(null);
    if (bounds && (bounds.width !== img.width || bounds.height !== img.height)) {
      const c = createCanvas(bounds.width, bounds.height);
      get2d(c).drawImage(full, bounds.x, bounds.y, bounds.width, bounds.height, 0, 0, bounds.width, bounds.height);
      setResult(c);
    } else setResult(full);
  }, [img, mode, threshold, softness, recolor, ink, key, tolerance, keySoft, despill, crop, margin]);

  const pick = (e: MouseEvent<HTMLImageElement>) => {
    if (!img) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * img.width);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * img.height);
    const d = get2d(img.canvas).getImageData(x, y, 1, 1).data;
    setKey(rgbToHex({ r: d[0], g: d[1], b: d[2] }));
  };

  const load = async (f: File | undefined) => {
    if (!f) return;
    try {
      let loaded = await loadImageToCanvas(f);
      const scale = Math.min(1, MAX_SIDE / Math.max(loaded.width, loaded.height));
      if (scale < 1) {
        const c = createCanvas(loaded.width * scale, loaded.height * scale);
        get2d(c).drawImage(loaded.canvas, 0, 0, c.width, c.height);
        loaded = { ...loaded, canvas: c, width: c.width, height: c.height };
      }
      setImg(loaded);
      setError(null);
    } catch {
      setError('Não foi possível abrir a imagem.');
    }
  };

  const changeMode = (m: Mode) => {
    setMode(m);
    if (m === 'signature') {
      setThreshold(200);
      setSoftness(40);
    } else if (m === 'white') {
      setThreshold(235);
      setSoftness(25);
    }
  };

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={changeMode}
        options={[
          { id: 'white', label: 'Remover fundo branco' },
          { id: 'signature', label: 'Extrair assinatura' },
          { id: 'chroma', label: 'Chroma key (fundo verde/azul)' },
        ]}
      />
      <DropZone
        accept="image/*"
        multiple={false}
        label={img ? `${img.name} · clique para trocar` : mode === 'signature' ? 'Arraste a foto ou o scan da assinatura em papel branco' : mode === 'chroma' ? 'Arraste uma imagem com fundo de cor uniforme' : 'Arraste um logo ou imagem com fundo branco'}
        onFiles={(f) => load(f[0])}
      />
      <ErrorNote message={error} />
      {img && (
        <>
          <Panel title="Ajustes">
            <div className="grid gap-3 sm:grid-cols-4">
              {mode === 'chroma' ? (
                <>
                  <ColorField label="Cor do fundo (ou clique na imagem)" value={key} onChange={setKey} />
                  <RangeField label="Tolerância" value={tolerance} min={0} max={200} onChange={setTolerance} />
                  <RangeField label="Suavidade da borda" value={keySoft} min={0} max={120} onChange={setKeySoft} />
                  <div className="flex items-end pb-1">
                    <CheckboxField label="Tirar o reflexo verde/azul das bordas" checked={despill} onChange={setDespill} />
                  </div>
                </>
              ) : (
                <>
                  <RangeField label="Claro a partir de (some)" value={threshold} min={100} max={254} onChange={setThreshold} />
                  <RangeField label="Suavidade" value={softness} min={0} max={100} onChange={setSoftness} />
                  {mode === 'signature' && (
                    <>
                      <ColorField label="Cor da tinta" value={ink} onChange={setInk} />
                      <div className="flex items-end pb-1">
                        <CheckboxField label="Recolorir a tinta (cor uniforme)" checked={recolor} onChange={setRecolor} />
                      </div>
                    </>
                  )}
                </>
              )}
              <div className="flex items-end pb-1">
                <CheckboxField label="Cortar as sobras transparentes" checked={crop} onChange={setCrop} />
              </div>
              {crop && <RangeField label="Margem" value={margin} min={0} max={100} unit="px" onChange={setMargin} />}
            </div>
            {mode === 'signature' && (
              <div className="mt-3 flex gap-2">
                {[['#1d3f9e', 'Azul caneta'], ['#000000', 'Preto'], ['#0f172a', 'Grafite']].map(([c, l]) => (
                  <button key={c} type="button" onClick={() => setInk(c)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs hover:bg-lime hover:text-ink dark:border-slate-600">
                    <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: c }} />
                    {l}
                  </button>
                ))}
              </div>
            )}
          </Panel>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={mode === 'chroma' ? 'Original (clique para escolher a cor)' : 'Original'}>
              {preview && <img src={preview} alt="Original" onClick={mode === 'chroma' ? pick : undefined} className={`mx-auto max-h-[420px] max-w-full ${mode === 'chroma' ? 'cursor-crosshair' : ''}`} />}
            </Panel>
            <Panel title={result ? `Resultado · ${result.width} × ${result.height} px` : 'Resultado'}>
              <CanvasView canvas={result} maxHeight={420} label="Imagem sem fundo" />
              {result && (
                <div className="mt-3">
                  <DownloadButton onClick={async () => downloadBlob(await canvasToBlob(result), `${stripExtension(img.name)}-sem-fundo.png`)}>Baixar PNG transparente</DownloadButton>
                </div>
              )}
            </Panel>
          </div>
          <p className="text-xs text-slate-500">Funciona por cor, não por inteligência artificial: ideal para logos, assinaturas, documentos e fundos de estúdio. Fotos com fundo variado não ficam boas.</p>
        </>
      )}
    </div>
  );
}
