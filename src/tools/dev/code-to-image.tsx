import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy } from 'lucide-react';
import { ActionButton, CheckboxField, DownloadButton, ErrorNote, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { downloadBlob } from '../../utils/file';
import { CODE_LANGUAGES, CODE_THEMES, tokenize, tokenLines, type CodeLanguage, type CodeTheme, type Token } from '../../utils/highlight';
import { pick } from '../../i18n';

const SAMPLE = `// Soma os itens do carrinho com desconto
export function totalCarrinho(itens, cupom = null) {
  const subtotal = itens.reduce((s, i) => s + i.preco * i.qtd, 0);
  if (!cupom) return subtotal;
  return Math.max(0, subtotal * (1 - cupom.percentual / 100));
}`;

const SAMPLE_EN = `// Adds up the cart items with a discount
export function cartTotal(items, coupon = null) {
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  if (!coupon) return subtotal;
  return Math.max(0, subtotal * (1 - coupon.percent / 100));
}`;

const BACKGROUNDS: ReadonlyArray<{ id: string; label: string; stops: string[] | null }> = [
  { id: 'lime', label: 'Limão', stops: ['#b9ff66', '#2dd4bf'] },
  { id: 'sunset', label: 'Pôr do sol', stops: ['#f97316', '#db2777'] },
  { id: 'ocean', label: 'Oceano', stops: ['#0ea5e9', '#6366f1'] },
  { id: 'graphite', label: 'Grafite', stops: ['#475569', '#0f172a'] },
  { id: 'none', label: 'Transparente', stops: null },
];

const FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';

interface DrawOptions {
  lines: Token[][];
  theme: CodeTheme;
  background: (typeof BACKGROUNDS)[number];
  fontSize: number;
  padding: number;
  chrome: boolean;
  lineNumbers: boolean;
  title: string;
  scale: number;
}

function draw(canvas: HTMLCanvasElement, o: DrawOptions) {
  const ctx = canvas.getContext('2d')!;
  const font = `${o.fontSize}px ${FONT}`;
  ctx.font = font;
  const lineHeight = Math.round(o.fontSize * 1.6);
  const inner = Math.round(o.fontSize * 1.6);
  const chromeH = o.chrome ? Math.round(o.fontSize * 2.6) : 0;
  const gutter = o.lineNumbers ? ctx.measureText(String(o.lines.length)).width + o.fontSize * 1.5 : 0;
  const textWidth = Math.max(...o.lines.map((l) => ctx.measureText(l.map((t) => t.text).join('')).width), 0);
  const winW = Math.max(o.fontSize * 22, Math.ceil(inner * 2 + gutter + textWidth));
  const winH = chromeH + inner * 2 + lineHeight * o.lines.length;
  const W = winW + o.padding * 2;
  const H = winH + o.padding * 2;
  canvas.width = Math.round(W * o.scale);
  canvas.height = Math.round(H * o.scale);
  ctx.setTransform(o.scale, 0, 0, o.scale, 0, 0);
  ctx.clearRect(0, 0, W, H);

  if (o.background.stops) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, o.background.stops[0]);
    g.addColorStop(1, o.background.stops[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  const radius = Math.round(o.fontSize * 0.8);
  ctx.save();
  if (o.background.stops) {
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 18;
  }
  ctx.beginPath();
  ctx.roundRect(o.padding, o.padding, winW, winH, radius);
  ctx.fillStyle = o.theme.background;
  ctx.fill();
  ctx.restore();

  if (o.chrome) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(o.padding, o.padding, winW, chromeH, [radius, radius, 0, 0]);
    ctx.fillStyle = o.theme.window;
    ctx.fill();
    ctx.restore();
    const cy = o.padding + chromeH / 2;
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
      ctx.beginPath();
      ctx.arc(o.padding + inner + i * o.fontSize * 1.3, cy, o.fontSize * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    });
    if (o.title.trim()) {
      ctx.font = `${Math.round(o.fontSize * 0.85)}px ${FONT}`;
      ctx.fillStyle = o.theme.lineNumber;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.title.trim(), o.padding + winW / 2, cy);
      ctx.textAlign = 'left';
    }
  }

  ctx.font = font;
  ctx.textBaseline = 'middle';
  const top = o.padding + chromeH + inner;
  o.lines.forEach((line, idx) => {
    const y = top + idx * lineHeight + lineHeight / 2;
    let x = o.padding + inner;
    if (o.lineNumbers) {
      ctx.fillStyle = o.theme.lineNumber;
      ctx.textAlign = 'right';
      // Alinhado à direita no fim da coluna de números, antes do respiro.
      ctx.fillText(String(idx + 1), x + gutter - o.fontSize * 1.5, y);
      ctx.textAlign = 'left';
      x += gutter;
    }
    for (const t of line) {
      ctx.fillStyle = o.theme.colors[t.type];
      ctx.fillText(t.text, x, y);
      x += ctx.measureText(t.text).width;
    }
  });
}

export default function CodeToImage() {
  const [code, setCode] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [lang, setLang] = useState<CodeLanguage>('javascript');
  const [themeId, setThemeId] = useState('positivus');
  const [bgId, setBgId] = useState('lime');
  const [fontSize, setFontSize] = useState(16);
  const [padding, setPadding] = useState(56);
  const [tabSize, setTabSize] = useState<'2' | '4'>('2');
  const [chrome, setChrome] = useState(true);
  const [lineNumbers, setLineNumbers] = useState(false);
  const [title, setTitle] = useState(() => pick('carrinho.js', 'cart.js'));
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const lines = useMemo(() => {
    const clean = code.replace(/\t/g, ' '.repeat(Number(tabSize))).replace(/\s+$/, '');
    return tokenLines(tokenize(clean, lang));
  }, [code, lang, tabSize]);
  const theme = CODE_THEMES.find((t) => t.id === themeId) ?? CODE_THEMES[0];
  const background = BACKGROUNDS.find((b) => b.id === bgId) ?? BACKGROUNDS[0];
  const options = { lines, theme, background, fontSize, padding, chrome, lineNumbers, title };

  useEffect(() => {
    if (canvasRef.current) draw(canvasRef.current, { ...options, scale: 1 });
  });

  const render = (scale: number) =>
    new Promise<Blob>((resolve, reject) => {
      const c = document.createElement('canvas');
      draw(c, { ...options, scale });
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível gerar a imagem.'))), 'image/png');
    });

  const download = async () => {
    setError(null);
    try {
      const name = (title.trim() || 'codigo').replace(/[^\w.-]+/g, '-');
      downloadBlob(await render(2), `${name}.png`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar a imagem.');
    }
  };

  const copy = async () => {
    setError(null);
    try {
      if (typeof ClipboardItem === 'undefined') throw new Error('Este navegador não permite copiar imagens; use o botão de baixar.');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': render(2) })]);
      setMessage('Imagem copiada.');
      window.setTimeout(() => setMessage(null), 1800);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível copiar.');
    }
  };

  return (
    <div className="space-y-4">
      <Panel title="Código">
        <TextField label="Cole o código" value={code} onChange={setCode} multiline rows={8} />
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <SelectField label="Linguagem" value={lang} onChange={setLang} options={CODE_LANGUAGES} />
          <SelectField label="Tema" value={themeId} onChange={setThemeId} options={CODE_THEMES.map((t) => ({ id: t.id, label: t.label }))} />
          <SelectField label="Fundo" value={bgId} onChange={setBgId} options={BACKGROUNDS.map((b) => ({ id: b.id, label: b.label }))} />
          <TextField label="Título da janela" value={title} onChange={setTitle} />
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <RangeField label="Tamanho da fonte" value={fontSize} onChange={setFontSize} min={11} max={28} unit=" px" />
          <RangeField label="Margem" value={padding} onChange={setPadding} min={0} max={128} step={4} unit=" px" />
          <SelectField label="Tabulação" value={tabSize} onChange={setTabSize} options={[{ id: '2', label: '2 espaços' }, { id: '4', label: '4 espaços' }]} />
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <CheckboxField label="Moldura de janela" checked={chrome} onChange={setChrome} />
          <CheckboxField label="Números de linha" checked={lineNumbers} onChange={setLineNumbers} />
        </div>
      </Panel>
      <Panel title="Prévia">
        <div className="overflow-auto rounded-lg bg-[repeating-conic-gradient(#e2e8f0_0%_25%,transparent_0%_50%)] bg-[length:16px_16px] p-2">
          <canvas ref={canvasRef} className="mx-auto block h-auto max-w-full" />
        </div>
        <ErrorNote message={error} />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <DownloadButton onClick={download}>Baixar PNG (2×)</DownloadButton>
          <ActionButton variant="secondary" icon={<Copy className="h-4 w-4" />} onClick={copy}>
            Copiar imagem
          </ActionButton>
          {message && <span className="text-xs font-medium text-emerald-600">{message}</span>}
        </div>
      </Panel>
    </div>
  );
}
