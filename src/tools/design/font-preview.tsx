import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ChipGroup, CodeBlock, ColorField, ErrorNote, Panel, RangeField, TextField } from '../../components/ui';
import { formatBytes, stripExtension } from '../../utils/file';
import { FONT_PAIRINGS, FONT_SAMPLE_TEXTS, detectFontFormat, type FontFormat } from '../../utils/design';

interface LoadedFont {
  id: string;
  family: string;
  fileName: string;
  size: number;
  format: FontFormat;
  face: FontFace;
}

const SYSTEM_FONTS = [
  ...FONT_PAIRINGS.map((p) => ({ id: `sys-${p.id}`, label: `Sistema: ${p.label}`, stack: p.heading })),
];

const FORMAT_KEYWORD: Record<FontFormat, string> = { ttf: 'truetype', otf: 'opentype', woff: 'woff', woff2: 'woff2' };

export default function FontPreview() {
  const [fonts, setFonts] = useState<LoadedFont[]>([]);
  const [text, setText] = useState<string>(FONT_SAMPLE_TEXTS[0]);
  const [size, setSize] = useState(40);
  const [weight, setWeight] = useState('400');
  const [italic, setItalic] = useState(false);
  const [color, setColor] = useState('#0f172a');
  const [background, setBackground] = useState('#ffffff');
  const [error, setError] = useState<string | null>(null);

  const fontsRef = useRef<LoadedFont[]>([]);
  fontsRef.current = fonts;

  // Remove do documento as fontes carregadas ao sair da ferramenta.
  useEffect(() => () => {
    fontsRef.current.forEach((f) => document.fonts.delete(f.face));
  }, []);

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    setError(null);
    for (const file of Array.from(files)) {
      try {
        const buffer = await file.arrayBuffer();
        const format = detectFontFormat(new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength)));
        if (!format) throw new Error(`${file.name}: não é uma fonte TTF, OTF, WOFF ou WOFF2.`);
        const family = `ltk-${stripExtension(file.name).replace(/[^\w-]/g, '')}-${Math.random().toString(36).slice(2, 7)}`;
        const face = new FontFace(family, buffer);
        await face.load();
        document.fonts.add(face);
        setFonts((prev) => [...prev, { id: family, family, fileName: file.name, size: file.size, format, face }]);
      } catch (e) {
        setError(e instanceof Error ? e.message : `Falha ao carregar ${file.name}.`);
      }
    }
  };

  const remove = (font: LoadedFont) => {
    document.fonts.delete(font.face);
    setFonts((prev) => prev.filter((f) => f.id !== font.id));
  };

  const rows = [
    ...fonts.map((f) => ({ id: f.id, label: f.fileName, meta: `${f.format.toUpperCase()} · ${formatBytes(f.size)}`, stack: `'${f.family}'`, font: f })),
    ...SYSTEM_FONTS.map((s) => ({ id: s.id, label: s.label, meta: 'fonte do sistema', stack: s.stack, font: null })),
  ];

  const first = fonts[0];
  const fontFaceCss = first
    ? `@font-face {\n  font-family: '${stripExtension(first.fileName)}';\n  src: url('/fonts/${first.fileName}') format('${FORMAT_KEYWORD[first.format]}');\n  font-display: swap;\n}`
    : '';

  return (
    <div className="space-y-4">
      <Panel title="Suas fontes (ficam só neste navegador)">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Adicionar arquivos .ttf, .otf, .woff ou .woff2</span>
          <input type="file" multiple accept=".ttf,.otf,.woff,.woff2,font/*" onChange={(e) => addFiles(e.target.files)} className="block w-full text-xs text-slate-600 dark:text-slate-300" />
        </label>
        <ErrorNote message={error} />
      </Panel>

      <Panel title="Texto de exemplo">
        <div className="space-y-3">
          <ChipGroup value={text} onChange={setText} options={FONT_SAMPLE_TEXTS.map((t) => ({ id: t, label: t.slice(0, 22) + '…' }))} />
          <TextField label="Texto" value={text} onChange={setText} multiline rows={2} />
          <div className="grid gap-3 sm:grid-cols-4">
            <RangeField label="Tamanho" value={size} onChange={setSize} min={10} max={120} unit="px" />
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Peso</span>
              <select value={weight} onChange={(e) => setWeight(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                {['100', '300', '400', '500', '600', '700', '900'].map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </label>
            <ColorField label="Texto" value={color} onChange={setColor} />
            <ColorField label="Fundo" value={background} onChange={setBackground} />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={italic} onChange={(e) => setItalic(e.target.checked)} className="accent-indigo-600" />
            Itálico
          </label>
        </div>
      </Panel>

      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.id} className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 bg-slate-50 px-4 py-2 text-xs dark:bg-slate-900">
              <span className="font-medium text-slate-700 dark:text-slate-200">{row.label}</span>
              <span className="flex items-center gap-2 text-slate-500">
                {row.meta}
                {row.font && (
                  <button type="button" aria-label={`Remover ${row.label}`} onClick={() => remove(row.font!)} className="rounded p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700">
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            </div>
            <p
              className="break-words px-4 py-4 leading-snug"
              style={{ fontFamily: row.stack, fontSize: size, fontWeight: Number(weight), fontStyle: italic ? 'italic' : 'normal', color, background }}
            >
              {text || ' '}
            </p>
          </div>
        ))}
      </div>

      {fontFaceCss && <CodeBlock label="@font-face (hospede o arquivo no seu site)" code={fontFaceCss} />}
    </div>
  );
}
