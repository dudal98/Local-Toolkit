import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { ChipGroup, CodeBlock, ColorField, DownloadButton, ErrorNote, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { canvasToPngBytes, createCanvas, get2d, loadImageToCanvas, roundRectPath, type LoadedImage } from '../../utils/canvas';
import { downloadAsZip } from '../../utils/file';
import { FAVICON_HTML_SNIPPET, buildWebManifest, encodeIco } from '../../utils/image-edit';
import { APP_ICON_TARGETS, buildIosContentsJson, iconText } from '../../utils/image-tools';

type Source = 'text' | 'image';
type Shape = 'square' | 'rounded' | 'circle' | 'squircle';

interface Design {
  text: string;
  font: string;
  weight: string;
  textColor: string;
  bg: string;
  bg2: string;
  gradient: boolean;
  shape: Shape;
  scalePct: number;
}

const FONTS = [
  { id: 'system-ui, sans-serif', label: 'Sem serifa' },
  { id: 'Georgia, serif', label: 'Com serifa' },
  { id: 'ui-monospace, monospace', label: 'Monoespaçada' },
  { id: 'ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif', label: 'Arredondada' },
];

/** Desenha o ícone-mestre em 1024 px; os demais tamanhos saem dele. `full` ignora a forma (iOS e maskable exigem quadrado cheio). */
function drawMaster(source: Source, d: Design, img: LoadedImage | null, full: boolean): HTMLCanvasElement {
  const S = 1024;
  const c = createCanvas(S, S);
  const ctx = get2d(c);
  ctx.save();
  const shape: Shape = full ? 'square' : d.shape;
  if (shape === 'circle') {
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
  } else if (shape === 'rounded') roundRectPath(ctx, 0, 0, S, S, S * 0.18);
  else if (shape === 'squircle') roundRectPath(ctx, 0, 0, S, S, S * 0.32);
  else {
    ctx.beginPath();
    ctx.rect(0, 0, S, S);
  }
  ctx.clip();
  if (d.gradient) {
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, d.bg);
    g.addColorStop(1, d.bg2);
    ctx.fillStyle = g;
  } else ctx.fillStyle = d.bg;
  ctx.fillRect(0, 0, S, S);
  // Área segura do ícone maskable: 80% central.
  const inner = S * (d.scalePct / 100) * (full ? 0.8 : 1);
  if (source === 'image' && img) {
    const scale = Math.min(inner / img.width, inner / img.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img.canvas, (S - img.width * scale) / 2, (S - img.height * scale) / 2, img.width * scale, img.height * scale);
  } else {
    const t = iconText(d.text, 3) || '?';
    ctx.fillStyle = d.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = inner * (t.length > 2 ? 0.5 : t.length === 2 ? 0.62 : 0.8);
    ctx.font = `${d.weight} ${size}px ${d.font}`;
    while (ctx.measureText(t).width > inner && size > 20) {
      size *= 0.92;
      ctx.font = `${d.weight} ${size}px ${d.font}`;
    }
    const m = ctx.measureText(t);
    // Centraliza pela caixa real do desenho, não pela linha de base.
    const offset = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(t, S / 2, S / 2 + offset);
  }
  ctx.restore();
  return c;
}

function resize(master: HTMLCanvasElement, size: number): HTMLCanvasElement {
  // Reduz em etapas para não serrilhar os tamanhos pequenos.
  let cur = master;
  while (cur.width / 2 >= size) {
    const half = createCanvas(cur.width / 2, cur.height / 2);
    const ctx = get2d(half);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cur, 0, 0, half.width, half.height);
    cur = half;
  }
  const out = createCanvas(size, size);
  const ctx = get2d(out);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur, 0, 0, size, size);
  return out;
}

export default function AppIconGenerator() {
  const [source, setSource] = useState<Source>('text');
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [name, setName] = useState('Meu App');
  const [d, setD] = useState<Design>({ text: 'LT', font: FONTS[0].id, weight: '800', textColor: '#ffffff', bg: '#4f46e5', bg2: '#ec4899', gradient: true, shape: 'rounded', scalePct: 80 });
  const [master, setMaster] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Design>(k: K, v: Design[K]) => setD((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (source === 'image' && !img) return setMaster(null);
    try {
      setMaster(drawMaster(source, d, img, false));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao desenhar.');
    }
  }, [source, d, img]);

  const download = async () => {
    setBusy(true);
    try {
      const shaped = drawMaster(source, d, img, false);
      const full = drawMaster(source, d, img, true);
      const files: Array<{ name: string; data: Uint8Array | string }> = [];
      for (const t of APP_ICON_TARGETS) {
        // iOS e maskable precisam do quadrado cheio; o sistema aplica a máscara.
        const base = t.group === 'ios' || t.file.includes('maskable') ? full : shaped;
        files.push({ name: t.file, data: await canvasToPngBytes(resize(base, t.size)) });
      }
      const icoEntries = [];
      for (const s of [16, 32, 48]) icoEntries.push({ width: s, height: s, png: await canvasToPngBytes(resize(shaped, s)) });
      files.push({ name: 'favicon.ico', data: encodeIco(icoEntries) });
      const manifest = JSON.parse(buildWebManifest(name, d.bg));
      manifest.icons.push({ src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' });
      files.push({ name: 'site.webmanifest', data: JSON.stringify(manifest, null, 2) });
      files.push({ name: 'ios/Contents.json', data: buildIosContentsJson() });
      files.push({ name: 'LEIA-ME.txt', data: `Cole no <head> do site:\n\n${FAVICON_HTML_SNIPPET.replace('/icon-180.png', '/apple-touch-icon.png').replace('/icon-32.png', '/favicon-32.png')}\n\nPasta ios/: arraste para AppIcon.appiconset no Xcode.\nPasta android/: copie para app/src/main/res.\n` });
      await downloadAsZip(files, 'icones-do-app.zip');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar os ícones.');
    } finally {
      setBusy(false);
    }
  };

  const previews = master ? [16, 32, 64, 128].map((s) => ({ s, url: resize(master, s).toDataURL() })) : [];

  return (
    <div className="space-y-4">
      <ChipGroup value={source} onChange={setSource} options={[{ id: 'text', label: 'Letras ou emoji' }, { id: 'image', label: 'A partir de uma imagem' }]} />
      <Panel>
        <div className="grid gap-3 sm:grid-cols-4">
          {source === 'text' ? (
            <>
              <TextField label="Texto (até 3 caracteres ou 1 emoji)" value={d.text} onChange={(v) => set('text', v)} />
              <ColorField label="Cor do texto" value={d.textColor} onChange={(v) => set('textColor', v)} />
              <SelectField label="Fonte" value={d.font} onChange={(v) => set('font', v)} options={FONTS} />
              <SelectField label="Peso" value={d.weight} onChange={(v) => set('weight', v)} options={[{ id: '400', label: 'Normal' }, { id: '600', label: 'Seminegrito' }, { id: '800', label: 'Negrito' }]} />
            </>
          ) : (
            <div className="sm:col-span-4">
              <DropZone accept="image/*" multiple={false} label={img ? `Imagem: ${img.name}` : 'Arraste o logo (ideal: quadrado, 1024 px, fundo transparente)'} onFiles={async (f) => f[0] && setImg(await loadImageToCanvas(f[0]))} />
            </div>
          )}
          <ColorField label="Fundo" value={d.bg} onChange={(v) => set('bg', v)} />
          <ColorField label="Segunda cor (degradê)" value={d.bg2} onChange={(v) => set('bg2', v)} />
          <SelectField<'on' | 'off'> label="Degradê" value={d.gradient ? 'on' : 'off'} onChange={(v) => set('gradient', v === 'on')} options={[{ id: 'on', label: 'Sim' }, { id: 'off', label: 'Cor sólida' }]} />
          <SelectField label="Forma (favicon, Android, PWA)" value={d.shape} onChange={(v) => set('shape', v)} options={[{ id: 'rounded', label: 'Cantos arredondados' }, { id: 'squircle', label: 'Bem arredondado' }, { id: 'circle', label: 'Círculo' }, { id: 'square', label: 'Quadrado' }]} />
          <RangeField label="Tamanho do conteúdo" value={d.scalePct} min={30} max={100} unit="%" onChange={(v) => set('scalePct', v)} />
          <TextField label="Nome do app (manifest)" value={name} onChange={setName} />
        </div>
      </Panel>
      <ErrorNote message={error} />
      {master && (
        <Panel title="Prévia">
          <div className="flex flex-wrap items-end gap-6">
            <div className="w-40">
              <CanvasView canvas={master} maxHeight={160} label="Ícone em 1024 px" />
            </div>
            {previews.map((p) => (
              <figure key={p.s} className="text-center">
                <img src={p.url} width={p.s} height={p.s} alt={`Ícone ${p.s} px`} style={{ imageRendering: p.s <= 32 ? 'pixelated' : 'auto' }} />
                <figcaption className="mt-1 text-xs text-slate-500">{p.s}px</figcaption>
              </figure>
            ))}
          </div>
          <div className="mt-4">
            <DownloadButton onClick={download} disabled={busy}>
              {busy ? 'Gerando…' : `Baixar pacote (${APP_ICON_TARGETS.length + 4} arquivos, .zip)`}
            </DownloadButton>
          </div>
          <p className="mt-2 text-xs text-slate-500">Inclui favicon.ico (16/32/48), apple-touch-icon, ícones do iOS com Contents.json, mipmaps do Android, ícones de PWA (com versão maskable) e site.webmanifest.</p>
          <div className="mt-4">
            <CodeBlock code={FAVICON_HTML_SNIPPET.replace('/icon-180.png', '/apple-touch-icon.png').replace('/icon-32.png', '/favicon-32.png')} label="HTML" />
          </div>
        </Panel>
      )}
    </div>
  );
}
