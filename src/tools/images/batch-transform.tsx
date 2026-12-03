import { useEffect, useMemo, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, NumberField, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas } from '../../utils/canvas';
import { downloadAsZip, downloadBlob, stripExtension } from '../../utils/file';
import { CROP_ASPECT_PRESETS } from '../../utils/image-edit';
import type { Anchor } from '../../utils/image-tools';
import { batchCropRect, describeOps, effectiveAngle, rotatedCanvasSize, uniqueName, type CropSpec, type RotateSpec, type RotateWhen } from '../../utils/image-batch';

interface Item {
  id: number;
  file: File;
  width: number;
  height: number;
  thumb: HTMLCanvasElement;
}

interface Settings {
  angleMode: '0' | '90' | '180' | '270' | 'free';
  freeAngle: number;
  when: RotateWhen;
  expand: boolean;
  transparent: boolean;
  background: string;
  flipH: boolean;
  flipV: boolean;
  cropMode: CropSpec['mode'];
  aspect: string;
  ratioW: number;
  ratioH: number;
  anchor: Anchor;
  margins: { top: number; right: number; bottom: number; left: number };
  marginUnit: 'px' | '%';
  sizeW: number;
  sizeH: number;
  sizeUnit: 'px' | '%';
}

type OutFormat = 'original' | 'image/png' | 'image/jpeg' | 'image/webp';

const ANCHORS: Anchor[] = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];
const ANCHOR_LABEL: Record<Anchor, string> = { tl: 'superior esquerda', tc: 'superior centro', tr: 'superior direita', ml: 'meio esquerda', mc: 'centro', mr: 'meio direita', bl: 'inferior esquerda', bc: 'inferior centro', br: 'inferior direita' };
const THUMB = 260;
const ASPECTS = CROP_ASPECT_PRESETS.filter((p) => p.ratioW > 0);

function AnchorPicker({ value, onChange }: { value: Anchor; onChange: (a: Anchor) => void }) {
  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Manter a parte</span>
      <div className="grid w-28 grid-cols-3 gap-1">
        {ANCHORS.map((a) => (
          <button
            key={a}
            type="button"
            aria-label={`Manter ${ANCHOR_LABEL[a]}`}
            aria-pressed={value === a}
            onClick={() => onChange(a)}
            className={`h-8 rounded border ${value === a ? 'nb-btn bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'}`}
          />
        ))}
      </div>
    </div>
  );
}

function rotateSpec(s: Settings): RotateSpec {
  return { angle: s.angleMode === 'free' ? s.freeAngle : Number(s.angleMode), when: s.when, expand: s.expand };
}

function cropSpec(s: Settings): CropSpec {
  if (s.cropMode === 'aspect') return { mode: 'aspect', ratioW: s.ratioW, ratioH: s.ratioH, anchor: s.anchor };
  if (s.cropMode === 'margins') return { mode: 'margins', ...s.margins, unit: s.marginUnit };
  if (s.cropMode === 'size') return { mode: 'size', width: s.sizeW, height: s.sizeH, anchor: s.anchor, unit: s.sizeUnit };
  return { mode: 'none' };
}

/**
 * Desenha o resultado. `source` pode ser a miniatura ou a imagem inteira: as contas são feitas
 * nas dimensões reais (W×H) e o canvas final sai multiplicado por `scale`.
 */
function renderResult(source: CanvasImageSource, W: number, H: number, s: Settings, scale: number, fillForJpeg: boolean) {
  const rot = rotateSpec(s);
  const angle = effectiveAngle(W, H, rot);
  const size = rotatedCanvasSize(W, H, angle, rot.expand);
  const crop = batchCropRect(size.width, size.height, cropSpec(s));
  const out = createCanvas(Math.max(1, crop.width * scale), Math.max(1, crop.height * scale));
  const ctx = get2d(out);
  ctx.imageSmoothingQuality = 'high';
  if (!s.transparent || fillForJpeg) {
    ctx.fillStyle = s.transparent ? '#ffffff' : s.background;
    ctx.fillRect(0, 0, out.width, out.height);
  }
  ctx.scale(out.width / crop.width, out.height / crop.height);
  ctx.translate(-crop.x, -crop.y);
  ctx.translate(size.width / 2, size.height / 2);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.scale(s.flipH ? -1 : 1, s.flipV ? -1 : 1);
  ctx.drawImage(source, -W / 2, -H / 2, W, H);
  return { canvas: out, width: crop.width, height: crop.height };
}

function makeThumb(full: HTMLCanvasElement): HTMLCanvasElement {
  const k = Math.min(1, THUMB / Math.max(full.width, full.height));
  const t = createCanvas(Math.max(1, full.width * k), Math.max(1, full.height * k));
  const ctx = get2d(t);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(full, 0, 0, t.width, t.height);
  return t;
}

function Thumb({ canvas, label }: { canvas: HTMLCanvasElement; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    canvas.className = 'max-h-40 max-w-full';
    ref.current.replaceChildren(canvas);
  }, [canvas]);
  return (
    <figure className="flex flex-col items-center gap-1">
      <div
        ref={ref}
        role="img"
        aria-label={label}
        className="flex h-44 w-full items-center justify-center rounded-lg border border-slate-200 p-1 dark:border-slate-800"
        style={{ backgroundImage: 'linear-gradient(45deg,#e2e8f0 25%,transparent 25%),linear-gradient(-45deg,#e2e8f0 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e2e8f0 75%),linear-gradient(-45deg,transparent 75%,#e2e8f0 75%)', backgroundSize: '12px 12px', backgroundPosition: '0 0,0 6px,6px -6px,-6px 0' }}
      />
      <figcaption className="w-full truncate text-center text-xs text-slate-600 dark:text-slate-400">{label}</figcaption>
    </figure>
  );
}

export default function BatchTransform() {
  const [items, setItems] = useState<Item[]>([]);
  const [s, setS] = useState<Settings>({
    angleMode: '90',
    freeAngle: 0,
    when: 'all',
    expand: true,
    transparent: true,
    background: '#ffffff',
    flipH: false,
    flipV: false,
    cropMode: 'none',
    aspect: '1:1',
    ratioW: 1,
    ratioH: 1,
    anchor: 'mc',
    margins: { top: 0, right: 0, bottom: 0, left: 0 },
    marginUnit: 'px',
    sizeW: 1080,
    sizeH: 1080,
    sizeUnit: 'px',
  });
  const [format, setFormat] = useState<OutFormat>('original');
  const [quality, setQuality] = useState(0.92);
  const [suffix, setSuffix] = useState('-editada');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(1);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }));

  const add = async (files: File[]) => {
    setError(null);
    const loaded: Item[] = [];
    const failed: string[] = [];
    for (const [i, f] of files.entries()) {
      setBusy(`Abrindo ${i + 1} de ${files.length}…`);
      try {
        const full = await loadImageToCanvas(f);
        loaded.push({ id: nextId.current++, file: f, width: full.width, height: full.height, thumb: makeThumb(full.canvas) });
        full.canvas.width = 0; // libera a memória da imagem inteira; ela é decodificada de novo ao exportar
      } catch {
        failed.push(f.name);
      }
    }
    setBusy(null);
    if (failed.length) setError(`Não foi possível abrir: ${failed.join(', ')}`);
    setItems((p) => [...p, ...loaded]);
  };

  const previews = useMemo(
    () =>
      items.slice(0, 48).map((it) => {
        try {
          const r = renderResult(it.thumb, it.width, it.height, s, it.thumb.width / it.width, false);
          return { id: it.id, canvas: r.canvas, label: `${it.file.name} · ${it.width}×${it.height} → ${r.width}×${r.height}` };
        } catch {
          return null;
        }
      }),
    [items, s],
  );

  const mimeFor = (name: string): 'image/png' | 'image/jpeg' | 'image/webp' => {
    if (format !== 'original') return format;
    if (/\.jpe?g$/i.test(name)) return 'image/jpeg';
    if (/\.webp$/i.test(name)) return 'image/webp';
    return 'image/png';
  };
  const extFor = (mime: string) => (mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png');

  const download = async () => {
    setError(null);
    try {
      const out: Array<{ name: string; data: Blob }> = [];
      const used = new Set<string>();
      for (const [i, it] of items.entries()) {
        setBusy(`Processando ${i + 1} de ${items.length}…`);
        const full = await loadImageToCanvas(it.file);
        const mime = mimeFor(it.file.name);
        const r = renderResult(full.canvas, full.width, full.height, s, 1, mime === 'image/jpeg');
        full.canvas.width = 0;
        out.push({ name: uniqueName(`${stripExtension(it.file.name)}${suffix}`, extFor(mime), used), data: await canvasToBlob(r.canvas, mime, quality) });
        r.canvas.width = 0;
      }
      setBusy('Gerando arquivo…');
      if (out.length === 1) downloadBlob(out[0].data, out[0].name);
      else await downloadAsZip(out, 'imagens-editadas.zip');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao processar as imagens.');
    } finally {
      setBusy(null);
    }
  };

  const ops = describeOps(rotateSpec(s), s.flipH, s.flipV, cropSpec(s));
  const isFree = s.angleMode === 'free' && s.freeAngle % 90 !== 0;

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" label="Arraste várias imagens para girar, espelhar ou recortar de uma vez" hint="Tudo é feito no seu navegador; o lote sai em ZIP" onFiles={add} />
      <ErrorNote message={error} />
      {busy && <p className="text-sm text-slate-500">{busy}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Girar e espelhar">
          <ChipGroup
            value={s.angleMode}
            onChange={(v) => set('angleMode', v)}
            options={[
              { id: '0', label: 'Não girar' },
              { id: '90', label: '90° horário' },
              { id: '180', label: '180°' },
              { id: '270', label: '90° anti-horário' },
              { id: 'free', label: 'Ângulo livre' },
            ]}
          />
          {s.angleMode === 'free' && (
            <div className="mt-3 space-y-3">
              <RangeField label="Ângulo (horário)" value={s.freeAngle} min={-180} max={180} step={0.5} unit="°" onChange={(v) => set('freeAngle', v)} />
              <CheckboxField label="Aumentar a tela para não cortar os cantos" checked={s.expand} onChange={(v) => set('expand', v)} />
            </div>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Girar quais imagens"
              value={s.when}
              onChange={(v) => set('when', v)}
              options={[
                { id: 'all', label: 'Todas' },
                { id: 'portrait', label: 'Só as em retrato (em pé)' },
                { id: 'landscape', label: 'Só as em paisagem (deitadas)' },
              ]}
            />
            {isFree && (
              <div className="space-y-2">
                <CheckboxField label="Fundo transparente nos cantos" checked={s.transparent} onChange={(v) => set('transparent', v)} />
                {!s.transparent && <ColorField label="Cor do fundo" value={s.background} onChange={(v) => set('background', v)} />}
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-4">
            <CheckboxField label="Espelhar na horizontal (←→)" checked={s.flipH} onChange={(v) => set('flipH', v)} />
            <CheckboxField label="Espelhar na vertical (↑↓)" checked={s.flipV} onChange={(v) => set('flipV', v)} />
          </div>
        </Panel>

        <Panel title="Recortar">
          <ChipGroup
            value={s.cropMode}
            onChange={(v) => set('cropMode', v)}
            options={[
              { id: 'none', label: 'Sem recorte' },
              { id: 'aspect', label: 'Proporção' },
              { id: 'margins', label: 'Cortar margens' },
              { id: 'size', label: 'Tamanho fixo' },
            ]}
          />
          {s.cropMode === 'aspect' && (
            <div className="mt-3 space-y-3">
              <ChipGroup
                value={s.aspect}
                onChange={(id) => {
                  const p = ASPECTS.find((a) => a.id === id);
                  setS((prev) => ({ ...prev, aspect: id, ...(p ? { ratioW: p.ratioW, ratioH: p.ratioH } : {}) }));
                }}
                options={[...ASPECTS.map((p) => ({ id: p.id, label: p.label })), { id: 'custom', label: 'Outra' }]}
              />
              <div className="flex flex-wrap items-end gap-4">
                {s.aspect === 'custom' && (
                  <div className="grid w-48 grid-cols-2 gap-2">
                    <NumberField label="Largura" value={s.ratioW} min={1} onChange={(v) => set('ratioW', v)} />
                    <NumberField label="Altura" value={s.ratioH} min={1} onChange={(v) => set('ratioH', v)} />
                  </div>
                )}
                <AnchorPicker value={s.anchor} onChange={(a) => set('anchor', a)} />
              </div>
              <p className="text-xs text-slate-500">Cada imagem recebe o maior recorte possível na proporção escolhida.</p>
            </div>
          )}
          {s.cropMode === 'margins' && (
            <div className="mt-3 grid gap-3 sm:grid-cols-5">
              {(['top', 'right', 'bottom', 'left'] as const).map((k) => (
                <NumberField key={k} label={{ top: 'Em cima', right: 'Direita', bottom: 'Embaixo', left: 'Esquerda' }[k]} value={s.margins[k]} min={0} onChange={(v) => set('margins', { ...s.margins, [k]: v })} />
              ))}
              <SelectField label="Unidade" value={s.marginUnit} onChange={(v) => set('marginUnit', v)} options={[{ id: 'px', label: 'pixels' }, { id: '%', label: '%' }]} />
            </div>
          )}
          {s.cropMode === 'size' && (
            <div className="mt-3 flex flex-wrap items-end gap-4">
              <div className="grid w-72 grid-cols-3 gap-2">
                <NumberField label="Largura" value={s.sizeW} min={1} onChange={(v) => set('sizeW', v)} />
                <NumberField label="Altura" value={s.sizeH} min={1} onChange={(v) => set('sizeH', v)} />
                <SelectField label="Unidade" value={s.sizeUnit} onChange={(v) => set('sizeUnit', v)} options={[{ id: 'px', label: 'px' }, { id: '%', label: '%' }]} />
              </div>
              <AnchorPicker value={s.anchor} onChange={(a) => set('anchor', a)} />
              <p className="w-full text-xs text-slate-500">Imagens menores que a área pedida ficam inteiras naquele lado.</p>
            </div>
          )}
        </Panel>
      </div>

      {items.length > 0 && (
        <>
          <Panel title={`Prévia (${items.length} ${items.length === 1 ? 'imagem' : 'imagens'})`}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {previews.map((p) => p && <Thumb key={p.id} canvas={p.canvas} label={p.label} />)}
            </div>
            {items.length > previews.length && <p className="mt-2 text-xs text-slate-500">Mostrando {previews.length} de {items.length}; todas entram no download.</p>}
          </Panel>
          <Panel title="Baixar">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-52">
                <SelectField
                  label="Formato"
                  value={format}
                  onChange={setFormat}
                  options={[
                    { id: 'original', label: 'Mesmo do original' },
                    { id: 'image/png', label: 'PNG' },
                    { id: 'image/jpeg', label: 'JPG' },
                    { id: 'image/webp', label: 'WebP' },
                  ]}
                />
              </div>
              <div className="w-44">
                <RangeField label="Qualidade (JPG/WebP)" value={quality} min={0.5} max={1} step={0.01} onChange={setQuality} />
              </div>
              <div className="w-40">
                <TextField label="Sufixo do nome" value={suffix} onChange={setSuffix} />
              </div>
              <DownloadButton onClick={download} disabled={!!busy}>
                {items.length > 1 ? `Baixar ${items.length} imagens (.zip)` : 'Baixar imagem'}
              </DownloadButton>
              <ActionButton variant="secondary" onClick={() => setItems([])} icon={<Trash2 className="h-4 w-4" />}>
                Limpar
              </ActionButton>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Operações: {ops}. A orientação gravada pela câmera (EXIF) já é aplicada antes, então fotos de celular saem na posição certa e sem esse dado.
            </p>
          </Panel>
        </>
      )}
    </div>
  );
}
