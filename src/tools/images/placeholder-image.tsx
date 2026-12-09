import { useEffect, useState } from 'react';
import { ActionButton, ColorField, CopyButton, DownloadButton, NumberField, Panel, SelectField, TextField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d } from '../../utils/canvas';
import { downloadAsZip, downloadBlob } from '../../utils/file';
import { autoFontSize, buildPlaceholderSvg, parseSizeList, placeholderLabel, type PlaceholderOptions } from '../../utils/image-tools';

type Format = 'png' | 'jpeg' | 'webp' | 'svg';

const PRESETS = [
  [1200, 630, 'Open Graph'],
  [1080, 1080, 'Post quadrado'],
  [1080, 1920, 'Stories'],
  [1920, 1080, 'Full HD'],
  [800, 600, '4:3'],
  [300, 250, 'Banner médio'],
  [728, 90, 'Leaderboard'],
  [150, 150, 'Avatar'],
] as const;

async function renderRaster(o: PlaceholderOptions, format: Exclude<Format, 'svg'>): Promise<Blob> {
  const c = createCanvas(o.width, o.height);
  const ctx = get2d(c);
  ctx.fillStyle = o.background;
  ctx.fillRect(0, 0, o.width, o.height);
  const label = placeholderLabel(o);
  const size = o.fontSize > 0 ? o.fontSize : autoFontSize(o.width, o.height, label);
  ctx.fillStyle = o.foreground;
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, o.width / 2, o.height / 2);
  return canvasToBlob(c, `image/${format}` as 'image/png', 0.9);
}

function fileName(o: PlaceholderOptions, format: Format): string {
  return `placeholder-${o.width}x${o.height}.${format === 'jpeg' ? 'jpg' : format}`;
}

export default function PlaceholderImage() {
  const [o, setO] = useState<PlaceholderOptions>({ width: 1200, height: 630, background: '#cbd5e1', foreground: '#334155', text: '', fontSize: 0 });
  const [format, setFormat] = useState<Format>('png');
  const [batch, setBatch] = useState('1200x630\n1080x1080\n300x250');
  const [busy, setBusy] = useState(false);
  const [svgUri, setSvgUri] = useState('');
  const set = <K extends keyof PlaceholderOptions>(k: K, v: PlaceholderOptions[K]) => setO((p) => ({ ...p, [k]: v }));
  const valid = o.width >= 1 && o.height >= 1 && o.width <= 8192 && o.height <= 8192;
  const svg = valid ? buildPlaceholderSvg(o) : '';

  useEffect(() => {
    setSvgUri(svg ? `data:image/svg+xml,${encodeURIComponent(svg)}` : '');
  }, [svg]);

  const one = async (opts: PlaceholderOptions) => (format === 'svg' ? new Blob([buildPlaceholderSvg(opts)], { type: 'image/svg+xml' }) : renderRaster(opts, format));

  const downloadOne = async () => downloadBlob(await one(o), fileName(o, format));
  const sizes = parseSizeList(batch);
  const downloadBatch = async () => {
    setBusy(true);
    try {
      const items = [];
      for (const s of sizes) {
        const opts = { ...o, ...s };
        items.push({ name: fileName(opts, format), data: await one(opts) });
      }
      await downloadAsZip(items, 'placeholders.zip');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Panel title="Imagem">
        <div className="mb-3 flex flex-wrap gap-2">
          {PRESETS.map(([w, h, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={o.width === w && o.height === h}
              onClick={() => setO((p) => ({ ...p, width: w, height: h }))}
              className={`rounded-lg px-2.5 py-1 text-xs ${
                o.width === w && o.height === h
                  ? 'nb-btn nb-on bg-lime text-ink'
                  : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
              }`}
            >
              {label} <span className="opacity-60">{w}×{h}</span>
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <NumberField label="Largura (px)" value={o.width} min={1} max={8192} onChange={(v) => set('width', v)} />
          <NumberField label="Altura (px)" value={o.height} min={1} max={8192} onChange={(v) => set('height', v)} />
          <ColorField label="Fundo" value={o.background} onChange={(v) => set('background', v)} />
          <ColorField label="Texto" value={o.foreground} onChange={(v) => set('foreground', v)} />
          <TextField label="Texto (vazio = medidas; {w} e {h} viram números)" value={o.text} onChange={(v) => set('text', v)} />
          <NumberField label="Tamanho da fonte (0 = automático)" value={o.fontSize} min={0} onChange={(v) => set('fontSize', v)} />
          <SelectField label="Formato" value={format} onChange={setFormat} options={[{ id: 'png', label: 'PNG' }, { id: 'jpeg', label: 'JPG' }, { id: 'webp', label: 'WebP' }, { id: 'svg', label: 'SVG' }]} />
        </div>
      </Panel>
      {valid && svgUri && (
        <Panel title={`Prévia · ${o.width} × ${o.height}`}>
          <img src={svgUri} alt={`Placeholder ${o.width} por ${o.height}`} className="mx-auto max-h-80 max-w-full rounded border border-slate-200 dark:border-slate-700" />
          <div className="mt-4 flex flex-wrap gap-2">
            <DownloadButton onClick={downloadOne}>Baixar {format === 'jpeg' ? 'JPG' : format.toUpperCase()}</DownloadButton>
            <CopyButton text={svgUri} label="Copiar data URI (SVG)" />
            <CopyButton text={svg} label="Copiar SVG" />
          </div>
          <p className="mt-2 text-xs text-slate-500">O data URI funciona direto em &lt;img src&gt; ou CSS, sem arquivo e sem serviço externo.</p>
        </Panel>
      )}
      <Panel title="Vários tamanhos de uma vez">
        <TextField label={`Tamanhos (um por linha, ex.: 1200x630) · ${sizes.length} válido(s)`} value={batch} onChange={setBatch} multiline rows={4} />
        <div className="mt-3">
          <ActionButton onClick={downloadBatch} disabled={busy || sizes.length === 0}>
            {busy ? 'Gerando…' : `Baixar ${sizes.length} imagens (.zip)`}
          </ActionButton>
        </div>
      </Panel>
    </div>
  );
}
