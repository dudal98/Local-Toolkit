import { useEffect, useState } from 'react';
import { ChipGroup, CopyButton, ErrorNote, Panel, RangeField, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { ASCII_FONTS, frameAscii, loadAsciiFont, renderAscii, type Layout } from '../../utils/ascii-art';

type Frame = 'none' | 'box' | 'comment-js' | 'comment-hash';

const LAYOUTS: ReadonlyArray<{ id: Layout; label: string }> = [
  { id: 'default', label: 'Normal' },
  { id: 'fitted', label: 'Juntinho' },
  { id: 'full', label: 'Espaçado' },
];
const FRAMES: ReadonlyArray<{ id: Frame; label: string }> = [
  { id: 'none', label: 'Sem moldura' },
  { id: 'box', label: 'Caixa' },
  { id: 'comment-js', label: 'Comentário /* */' },
  { id: 'comment-hash', label: 'Comentário #' },
];

export default function AsciiArtText() {
  const [text, setText] = useState('Local Toolkit');
  const [font, setFont] = useState('Standard');
  const [layout, setLayout] = useState<Layout>('default');
  const [width, setWidth] = useState(0);
  const [frame, setFrame] = useState<Frame>('none');
  const [art, setArt] = useState('');
  const [gallery, setGallery] = useState(false);
  const [samples, setSamples] = useState<Array<{ id: string; label: string; art: string }>>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadAsciiFont(font)
      .then(() => {
        if (alive) {
          setArt(frameAscii(renderAscii(text, font, { layout, width }), frame));
          setError(null);
        }
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : 'Falha ao desenhar.'));
    return () => {
      alive = false;
    };
  }, [text, font, layout, width, frame]);

  // Galeria: o mesmo texto em todas as fontes, para escolher olhando.
  useEffect(() => {
    if (!gallery) return;
    let alive = true;
    const sample = text.split('\n')[0].slice(0, 16) || 'Abc';
    void Promise.all(ASCII_FONTS.map((f) => loadAsciiFont(f.id))).then(() => {
      if (alive) setSamples(ASCII_FONTS.map((f) => ({ id: f.id, label: f.label, art: renderAscii(sample, f.id, { layout: 'default', width: 0 }) })));
    });
    return () => {
      alive = false;
    };
  }, [gallery, text]);

  return (
    <div className="space-y-4">
      <Panel title="Texto">
        <TextField label="Escreva (Enter cria outra linha)" value={text} onChange={setText} multiline rows={2} />
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">As fontes de letreiro só têm letras sem acento: “ação” vira “acao”.</p>
      </Panel>

      <Panel title="Fonte e layout">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField label="Fonte" value={font} onChange={setFont} options={ASCII_FONTS.map((f) => ({ id: f.id, label: f.label }))} />
          <div className="space-y-1.5">
            <span className="nb-label block text-xs">Espaço entre letras</span>
            <ChipGroup value={layout} onChange={setLayout} options={LAYOUTS} />
          </div>
          <RangeField label="Quebrar em (colunas, 0 = não)" value={width} onChange={setWidth} min={0} max={200} step={10} />
          <div className="space-y-1.5">
            <span className="nb-label block text-xs">Moldura</span>
            <ChipGroup value={frame} onChange={setFrame} options={FRAMES} />
          </div>
        </div>
      </Panel>

      <Panel title="Resultado">
        <ErrorNote message={error} />
        <pre className="nb-prose max-h-[520px] overflow-auto rounded-lg border border-ink bg-white p-4 font-mono text-[13px] leading-[1.15] text-ink dark:bg-slate-950 dark:text-slate-100">{art}</pre>
        <div className="mt-3 flex flex-wrap gap-2">
          <CopyButton text={art} />
          <button
            type="button"
            onClick={() => downloadTextFile(art, 'ascii-art.txt')}
            className="nb-btn rounded-lg bg-white px-2.5 py-1 text-xs text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink"
          >
            Baixar .txt
          </button>
          <button
            type="button"
            onClick={() => setGallery((g) => !g)}
            aria-pressed={gallery}
            className={`nb-btn rounded-lg px-2.5 py-1 text-xs ${gallery ? 'nb-on bg-lime text-ink' : 'bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'}`}
          >
            Ver todas as fontes
          </button>
        </div>
      </Panel>

      {gallery && (
        <Panel title="Todas as fontes">
          <div className="grid gap-3 lg:grid-cols-2">
            {samples.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setFont(s.id)}
                aria-pressed={font === s.id}
                className={`nb-btn rounded-lg p-3 text-left ${font === s.id ? 'nb-on bg-lime text-ink' : 'bg-white hover:bg-lime-soft dark:bg-slate-900 dark:hover:bg-slate-800'}`}
              >
                <span className={`text-xs font-bold ${font === s.id ? 'text-ink' : 'text-slate-600 dark:text-slate-300'}`}>{s.label}</span>
                <pre className={`nb-prose mt-1 overflow-hidden font-mono text-[10px] leading-[1.1] ${font === s.id ? 'text-ink' : 'text-ink dark:text-slate-100'}`}>{s.art}</pre>
              </button>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
