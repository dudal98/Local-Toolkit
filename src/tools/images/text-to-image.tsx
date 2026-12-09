import { useEffect, useState } from 'react';
import { CanvasView } from '../../components/CanvasView';
import { CheckboxField, ChipGroup, ColorField, DownloadButton, Panel, RangeField, SelectField } from '../../components/ui';
import { canvasToBlob } from '../../utils/canvas';
import { downloadBlob } from '../../utils/file';
import { renderTextImage, type Align, type TextImageOptions } from '../../utils/text-image';
import { pick } from '../../i18n';

const FONTS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "'Space Grotesk', sans-serif", label: 'Space Grotesk' },
  { id: 'Arial, Helvetica, sans-serif', label: 'Arial / Helvetica' },
  { id: "Verdana, 'DejaVu Sans', sans-serif", label: 'Verdana' },
  { id: "Georgia, 'Times New Roman', serif", label: 'Georgia' },
  { id: "'Times New Roman', Times, serif", label: 'Times New Roman' },
  { id: "'Courier New', Courier, monospace", label: 'Courier (máquina de escrever)' },
  { id: "Impact, 'Arial Black', sans-serif", label: 'Impact' },
  { id: "'Comic Sans MS', 'Comic Neue', cursive", label: 'Comic Sans' },
  { id: "'Brush Script MT', 'Segoe Script', cursive", label: 'Manuscrita' },
  { id: 'system-ui, sans-serif', label: 'Fonte do sistema' },
];
const ALIGNS: ReadonlyArray<{ id: Align; label: string }> = [
  { id: 'left', label: 'Esquerda' },
  { id: 'center', label: 'Centro' },
  { id: 'right', label: 'Direita' },
];
type Format = 'image/png' | 'image/jpeg' | 'image/webp';
const FORMATS: ReadonlyArray<{ id: Format; label: string }> = [
  { id: 'image/png', label: 'PNG' },
  { id: 'image/jpeg', label: 'JPG' },
  { id: 'image/webp', label: 'WebP' },
];
const EXT: Record<Format, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

export default function TextToImage() {
  const [text, setText] = useState(() => pick('Ferramentas que trabalham\nno seu navegador.', 'Tools that work\nin your browser.'));
  const [font, setFont] = useState(FONTS[0].id);
  const [size, setSize] = useState(56);
  const [bold, setBold] = useState(true);
  const [italic, setItalic] = useState(false);
  const [lineHeight, setLineHeight] = useState(125);
  const [color, setColor] = useState('#0f0f0f');
  const [transparent, setTransparent] = useState(false);
  const [background, setBackground] = useState('#b9ff66');
  const [padding, setPadding] = useState(48);
  const [align, setAlign] = useState<Align>('center');
  const [wrap, setWrap] = useState(0);
  const [outlineWidth, setOutlineWidth] = useState(0);
  const [outlineColor, setOutlineColor] = useState('#ffffff');
  const [scale, setScale] = useState('1');
  const [format, setFormat] = useState<Format>('image/png');
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let alive = true;
    const opts: TextImageOptions = {
      text,
      font,
      size,
      bold,
      italic,
      lineHeight: lineHeight / 100,
      color,
      background: transparent && format !== 'image/jpeg' ? null : background,
      padding,
      align,
      maxWidth: wrap,
      outlineColor,
      outlineWidth,
      scale: Number(scale),
    };
    // Espera a fonte carregar para medir o texto corretamente.
    void document.fonts.load(`${bold ? 700 : 400} ${size}px ${font}`).catch(() => undefined).then(() => {
      if (alive) setCanvas(renderTextImage(opts));
    });
    return () => {
      alive = false;
    };
  }, [text, font, size, bold, italic, lineHeight, color, transparent, background, padding, align, wrap, outlineColor, outlineWidth, scale, format]);

  const download = async () => {
    if (!canvas) return;
    const blob = await canvasToBlob(canvas, format, 0.92);
    const name = text.trim().split(/\s+/).slice(0, 4).join('-').normalize('NFD').replace(/[^\w-]/g, '').toLowerCase() || 'texto';
    downloadBlob(blob, `${name}.${EXT[format]}`);
  };

  return (
    <div className="space-y-4">
      <Panel title="Texto">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          className="nb-prose w-full rounded-lg border border-ink bg-white p-3 text-base text-ink dark:bg-slate-900 dark:text-slate-100"
        />
      </Panel>

      <Panel title="Estilo">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField label="Fonte" value={font} onChange={setFont} options={FONTS} />
          <RangeField label="Tamanho" value={size} onChange={setSize} min={10} max={200} unit="px" />
          <RangeField label="Altura da linha" value={lineHeight} onChange={setLineHeight} min={80} max={250} unit="%" />
          <div className="flex items-end gap-4 pb-1">
            <CheckboxField label="Negrito" checked={bold} onChange={setBold} />
            <CheckboxField label="Itálico" checked={italic} onChange={setItalic} />
          </div>
          <ColorField label="Cor do texto" value={color} onChange={setColor} />
          <ColorField label="Fundo" value={background} onChange={setBackground} />
          <div className="flex items-end pb-1">
            <CheckboxField label="Fundo transparente (PNG/WebP)" checked={transparent} onChange={setTransparent} />
          </div>
          <RangeField label="Margem interna" value={padding} onChange={setPadding} min={0} max={200} unit="px" />
          <div className="space-y-1.5">
            <span className="nb-label block text-xs">Alinhamento</span>
            <ChipGroup value={align} onChange={setAlign} options={ALIGNS} />
          </div>
          <RangeField label="Largura máxima (0 = sem quebra)" value={wrap} onChange={setWrap} min={0} max={2000} step={20} unit="px" />
          <RangeField label="Contorno" value={outlineWidth} onChange={setOutlineWidth} min={0} max={20} unit="px" />
          {outlineWidth > 0 && <ColorField label="Cor do contorno" value={outlineColor} onChange={setOutlineColor} />}
        </div>
      </Panel>

      <Panel title={canvas ? `Prévia · ${canvas.width} × ${canvas.height} px` : 'Prévia'}>
        <CanvasView canvas={canvas} label="Prévia da imagem com o texto" />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ChipGroup value={format} onChange={setFormat} options={FORMATS} />
          <ChipGroup value={scale} onChange={setScale} options={[{ id: '1', label: '1×' }, { id: '2', label: '2× (nítida)' }, { id: '3', label: '3×' }]} />
          <DownloadButton onClick={download} disabled={!canvas}>
            Baixar imagem
          </DownloadButton>
        </div>
      </Panel>
    </div>
  );
}
