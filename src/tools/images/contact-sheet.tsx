import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { ActionButton, CheckboxField, ChipGroup, CodeBlock, ColorField, DownloadButton, ErrorNote, NumberField, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob } from '../../utils/file';
import { buildSpriteCss, buildSpriteJson, computeGridLayout, fitInto } from '../../utils/image-tools';

type Mode = 'sheet' | 'sprite';

export default function ContactSheet() {
  const [mode, setMode] = useState<Mode>('sheet');
  const [images, setImages] = useState<LoadedImage[]>([]);
  const [columns, setColumns] = useState(4);
  const [cell, setCell] = useState(240);
  const [aspect, setAspect] = useState<'1' | '4:3' | '3:2' | '16:9' | 'auto'>('4:3');
  const [fit, setFit] = useState<'contain' | 'cover'>('cover');
  const [gap, setGap] = useState(12);
  const [padding, setPadding] = useState(24);
  const [bg, setBg] = useState('#ffffff');
  const [transparent, setTransparent] = useState(false);
  const [labels, setLabels] = useState(true);
  const [title, setTitle] = useState('');
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cells, setCells] = useState<Array<{ x: number; y: number; width: number; height: number }>>([]);

  const add = async (files: File[]) => {
    setError(null);
    const loaded: LoadedImage[] = [];
    for (const f of files) {
      try {
        loaded.push(await loadImageToCanvas(f));
      } catch {
        setError(`Não foi possível abrir ${f.name}.`);
      }
    }
    setImages((prev) => [...prev, ...loaded]);
  };

  const isSprite = mode === 'sprite';

  useEffect(() => {
    if (images.length === 0) {
      setCanvas(null);
      return;
    }
    try {
      // Sprite: células do tamanho da maior imagem, sem legenda e sem redimensionar.
      const cw = isSprite ? Math.max(...images.map((i) => i.width)) : cell;
      const ratio = aspect === 'auto' ? images[0].height / images[0].width : aspect === '1' ? 1 : aspect === '4:3' ? 3 / 4 : aspect === '3:2' ? 2 / 3 : 9 / 16;
      const ch = isSprite ? Math.max(...images.map((i) => i.height)) : Math.round(cell * ratio);
      const fontSize = Math.max(11, Math.round(cell / 18));
      const labelH = !isSprite && labels ? fontSize + 10 : 0;
      const titleH = !isSprite && title.trim() ? Math.round(fontSize * 2.2) : 0;
      const layout = computeGridLayout(images.length, { columns, cellWidth: cw, cellHeight: ch, gap, padding: isSprite ? 0 : padding, labelHeight: labelH });
      const c = createCanvas(layout.width, layout.height + titleH);
      const ctx = get2d(c);
      if (!(isSprite || transparent)) {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, c.width, c.height);
      }
      const textColor = (() => {
        const n = parseInt(bg.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
        const l = ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114;
        return l > 140 ? '#1e293b' : '#f1f5f9';
      })();
      if (titleH) {
        ctx.fillStyle = textColor;
        ctx.font = `700 ${Math.round(fontSize * 1.4)}px system-ui, sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.fillText(title, padding, padding / 2 + titleH / 2);
      }
      const placed = layout.cells.map((r) => ({ ...r, y: r.y + titleH }));
      images.forEach((img, i) => {
        const box = placed[i];
        ctx.save();
        if (isSprite) {
          ctx.drawImage(img.canvas, box.x, box.y);
        } else {
          ctx.beginPath();
          ctx.rect(box.x, box.y, box.width, box.height);
          ctx.clip();
          const f = fitInto(img.width, img.height, box, fit);
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img.canvas, f.dx, f.dy, f.dw, f.dh);
        }
        ctx.restore();
        if (labelH) {
          ctx.fillStyle = textColor;
          ctx.font = `${fontSize}px system-ui, sans-serif`;
          ctx.textBaseline = 'top';
          let name = img.name;
          while (name.length > 4 && ctx.measureText(name).width > box.width) name = `${name.slice(0, -2)}…`.replace(/……$/, '…');
          ctx.fillText(name, box.x, box.y + box.height + 5);
        }
      });
      // No sprite, cada recorte tem o tamanho real da imagem.
      setCells(isSprite ? placed.map((b, i) => ({ x: b.x, y: b.y, width: images[i].width, height: images[i].height })) : placed);
      setCanvas(c);
      setError(null);
    } catch (e) {
      setCanvas(null);
      setError(e instanceof Error ? e.message : 'Não foi possível montar a imagem.');
    }
  }, [images, columns, cell, aspect, fit, gap, padding, bg, transparent, labels, title, isSprite]);

  const move = (i: number, d: number) =>
    setImages((list) => {
      const next = [...list];
      const j = i + d;
      if (j < 0 || j >= next.length) return list;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const names = images.map((i) => i.name);
  const download = async (mime: 'image/png' | 'image/jpeg') => {
    if (!canvas) return;
    const blob = await canvasToBlob(canvas, mime, 0.9);
    downloadBlob(blob, isSprite ? 'sprite.png' : mime === 'image/png' ? 'folha-de-contatos.png' : 'folha-de-contatos.jpg');
  };

  return (
    <div className="space-y-4">
      <ChipGroup value={mode} onChange={setMode} options={[{ id: 'sheet', label: 'Folha de contatos / mosaico' }, { id: 'sprite', label: 'Sprite sheet (CSS e JSON)' }]} />
      <DropZone accept="image/*" label="Arraste várias imagens" hint="PNG, JPG, WebP, GIF, BMP ou SVG; a ordem pode ser ajustada depois" onFiles={add} />
      <ErrorNote message={error} />
      {images.length > 0 && (
        <>
          <Panel title={`${images.length} imagem(ns)`}>
            <div className="flex flex-wrap gap-2">
              {images.map((img, i) => (
                <div key={`${img.name}-${i}`} className="flex items-center gap-1 rounded-lg border border-slate-200 py-1 pl-2 pr-1 text-xs dark:border-slate-700">
                  <span className="max-w-40 truncate font-mono" title={img.name}>
                    {i + 1}. {img.name}
                  </span>
                  <button type="button" aria-label="Mover para trás" onClick={() => move(i, -1)} className="p-0.5 text-slate-500 hover:text-ink dark:hover:text-lime">
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" aria-label="Mover para frente" onClick={() => move(i, 1)} className="p-0.5 text-slate-500 hover:text-ink dark:hover:text-lime">
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" aria-label={`Remover ${img.name}`} onClick={() => setImages((l) => l.filter((_, k) => k !== i))} className="p-0.5 text-slate-500 hover:text-rose-600">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <NumberField label="Colunas" value={columns} min={1} max={30} onChange={setColumns} />
              <NumberField label="Espaço entre imagens (px)" value={gap} min={0} max={200} onChange={setGap} />
              {!isSprite && (
                <>
                  <NumberField label="Largura de cada célula (px)" value={cell} min={40} max={2000} onChange={setCell} />
                  <SelectField label="Proporção da célula" value={aspect} onChange={setAspect} options={[{ id: '1', label: 'Quadrada' }, { id: '4:3', label: '4:3' }, { id: '3:2', label: '3:2' }, { id: '16:9', label: '16:9' }, { id: 'auto', label: 'Igual à 1ª imagem' }]} />
                  <SelectField label="Encaixe" value={fit} onChange={setFit} options={[{ id: 'cover', label: 'Preencher (corta sobras)' }, { id: 'contain', label: 'Inteira (com bordas)' }]} />
                  <NumberField label="Margem externa (px)" value={padding} min={0} max={300} onChange={setPadding} />
                  <ColorField label="Fundo" value={bg} onChange={setBg} />
                  <TextField label="Título (opcional)" value={title} onChange={setTitle} />
                </>
              )}
            </div>
            {!isSprite && (
              <div className="mt-3 flex flex-wrap gap-4">
                <CheckboxField label="Mostrar nome do arquivo" checked={labels} onChange={setLabels} />
                <CheckboxField label="Fundo transparente" checked={transparent} onChange={setTransparent} />
              </div>
            )}
            {isSprite && <p className="mt-2 text-xs text-slate-500">No sprite as imagens ficam no tamanho original, com fundo transparente, em células do tamanho da maior imagem.</p>}
          </Panel>
          {canvas && (
            <Panel title={`Resultado · ${canvas.width} × ${canvas.height} px`}>
              <CanvasView canvas={canvas} label="Prévia da montagem" />
              <div className="mt-4 flex flex-wrap gap-2">
                <DownloadButton onClick={() => download('image/png')}>Baixar PNG</DownloadButton>
                {!isSprite && !transparent && (
                  <ActionButton variant="secondary" onClick={() => download('image/jpeg')}>
                    Baixar JPG
                  </ActionButton>
                )}
                {isSprite && (
                  <>
                    <ActionButton variant="secondary" onClick={() => downloadTextFile(buildSpriteCss(names, cells, 'sprite.png', canvas.width, canvas.height), 'sprite.css', 'text/css')}>
                      Baixar CSS
                    </ActionButton>
                    <ActionButton variant="secondary" onClick={() => downloadTextFile(buildSpriteJson(names, cells, canvas.width, canvas.height), 'sprite.json', 'application/json')}>
                      Baixar JSON
                    </ActionButton>
                  </>
                )}
              </div>
              {isSprite && (
                <div className="mt-4">
                  <CodeBlock code={buildSpriteCss(names, cells, 'sprite.png', canvas.width, canvas.height)} label="CSS" />
                </div>
              )}
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
