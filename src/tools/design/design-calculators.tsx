import { useState } from 'react';
import { ChipGroup, CodeBlock, ErrorNote, NumberField, Panel, SelectField } from '../../components/ui';
import { StatCard, StatGrid, num } from '../../components/calc-ui';
import { buildFluidClamp } from '../../utils/design';
import {
  computeGrid,
  goldenRatio,
  pixelsForPrint,
  PRINT_SIZES,
  printSize,
  pxToRem,
  pxToViewport,
  REM_TABLE_PX,
  remToPx,
  screenPpi,
  spacingScale,
  spacingToCss,
  viewportToPx,
} from '../../utils/design-calc';

type View = 'rem' | 'viewport' | 'grid' | 'spacing' | 'golden' | 'dpi';

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : 'Valores inválidos.' };
  }
}

function RemView() {
  const [root, setRoot] = useState(16);
  const [px, setPx] = useState(24);
  const [rem, setRem] = useState(1.5);
  const r = attempt(() => pxToRem(px, root));
  return (
    <Panel title="px ↔ rem / em">
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField label="Fonte raiz (px)" value={root} min={1} onChange={setRoot} />
        <NumberField label="Pixels" value={px} step={0.5} onChange={(v) => { setPx(v); if (root > 0) setRem(pxToRem(v, root)); }} />
        <NumberField label="rem" value={rem} step={0.0625} onChange={(v) => { setRem(v); setPx(remToPx(v, root)); }} />
      </div>
      <ErrorNote message={r.error} />
      <div className="mt-4 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {REM_TABLE_PX.map((p) => (
          <button key={p} type="button" onClick={() => { setPx(p); setRem(pxToRem(p, root || 16)); }} className="rounded-md bg-slate-50 px-2 py-1.5 text-left font-mono text-xs hover:bg-lime hover:text-ink dark:bg-slate-800">
            {p}px = {num(root > 0 ? pxToRem(p, root) : 0, 4)}rem
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">rem é relativo à fonte da raiz (html); em é relativo à fonte do elemento pai. Com a raiz padrão do navegador, 1rem = 16px.</p>
    </Panel>
  );
}

function ViewportView() {
  const [vw, setVw] = useState(1440);
  const [vh, setVh] = useState(900);
  const [px, setPx] = useState(64);
  const [minPx, setMinPx] = useState(32);
  const [maxPx, setMaxPx] = useState(64);
  const [minVp, setMinVp] = useState(375);
  const [maxVp, setMaxVp] = useState(1440);
  const r = attempt(() => ({ w: pxToViewport(px, vw), h: pxToViewport(px, vh) }));
  return (
    <>
      <Panel title="px ↔ vw / vh">
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberField label="Largura do layout (px)" value={vw} min={1} onChange={setVw} />
          <NumberField label="Altura do layout (px)" value={vh} min={1} onChange={setVh} />
          <NumberField label="Medida (px)" value={px} onChange={setPx} />
        </div>
        <ErrorNote message={r.error} />
        {r.value && (
          <StatGrid cols={4}>
            <StatCard label="Em vw" value={`${num(r.value.w, 4)}vw`} highlight />
            <StatCard label="Em vh" value={`${num(r.value.h, 4)}vh`} />
            <StatCard label="1vw neste layout" value={`${num(viewportToPx(1, vw), 2)}px`} />
            <StatCard label="1vh neste layout" value={`${num(viewportToPx(1, vh), 2)}px`} />
          </StatGrid>
        )}
      </Panel>
      <Panel title="Tamanho fluido com clamp()">
        <div className="grid gap-3 sm:grid-cols-4">
          <NumberField label="Mínimo (px)" value={minPx} onChange={setMinPx} />
          <NumberField label="Máximo (px)" value={maxPx} onChange={setMaxPx} />
          <NumberField label="A partir da tela (px)" value={minVp} onChange={setMinVp} />
          <NumberField label="Até a tela (px)" value={maxVp} onChange={setMaxVp} />
        </div>
        <div className="mt-4">
          <CodeBlock code={`font-size: ${buildFluidClamp(minPx, maxPx, minVp, maxVp)};`} label="CSS" />
        </div>
      </Panel>
    </>
  );
}

function GridView() {
  const [container, setContainer] = useState(1200);
  const [columns, setColumns] = useState(12);
  const [gutter, setGutter] = useState(24);
  const [margin, setMargin] = useState(0);
  const r = attempt(() => computeGrid(container, columns, gutter, margin));
  return (
    <Panel title="Grid de colunas">
      <div className="grid gap-3 sm:grid-cols-4">
        <NumberField label="Container (px)" value={container} min={100} onChange={setContainer} />
        <NumberField label="Colunas" value={columns} min={1} max={24} onChange={setColumns} />
        <NumberField label="Calha / gap (px)" value={gutter} min={0} onChange={setGutter} />
        <NumberField label="Margem lateral (px)" value={margin} min={0} onChange={setMargin} />
      </div>
      <ErrorNote message={r.error} />
      {r.value && (
        <>
          <div className="mt-4 flex h-16 overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800" style={{ gap: `${(gutter / container) * 100}%`, paddingInline: `${(margin / container) * 100}%` }}>
            {Array.from({ length: columns }, (_, i) => (
              <div key={i} className="flex-1 bg-lime/70" />
            ))}
          </div>
          <StatGrid>
            <StatCard label="Largura de cada coluna" value={`${num(r.value.columnWidth, 2)}px`} highlight />
            <StatCard label="Área útil" value={`${container - margin * 2}px`} />
            <StatCard label="Total de calhas" value={`${gutter * (columns - 1)}px`} />
          </StatGrid>
          <div className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {r.value.spans.map((s) => (
              <div key={s.cols} className="rounded-md bg-slate-50 px-2 py-1.5 font-mono text-xs dark:bg-slate-800">
                {s.cols} col = {num(s.width, 2)}px ({num(s.percent, 2)}%)
              </div>
            ))}
          </div>
          <div className="mt-4">
            <CodeBlock code={r.value.css} label="CSS" />
          </div>
        </>
      )}
    </Panel>
  );
}

function SpacingView() {
  const [base, setBase] = useState(8);
  const [mode, setMode] = useState<'linear' | 'ratio'>('linear');
  const [ratio, setRatio] = useState(1.5);
  const scale = spacingScale(base, mode, ratio, 12);
  return (
    <Panel title="Escala de espaçamento">
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField label="Base (px)" value={base} min={1} onChange={setBase} />
        <SelectField<'linear' | 'ratio'> label="Tipo" value={mode} onChange={setMode} options={[{ id: 'linear', label: 'Linear (múltiplos da base: 4/8 pt)' }, { id: 'ratio', label: 'Geométrica (razão)' }]} />
        {mode === 'ratio' && <NumberField label="Razão" value={ratio} min={1.05} step={0.05} onChange={setRatio} />}
      </div>
      <div className="mt-4 space-y-1.5">
        {scale.map((s) => (
          <div key={s.name} className="flex items-center gap-3 text-xs">
            <span className="w-10 font-mono">{s.name}</span>
            <div className="h-4 rounded bg-ink dark:bg-lime" style={{ width: Math.min(s.px, 600) }} />
            <span className="font-mono text-slate-500">
              {num(s.px, 2)}px · {num(s.rem, 4)}rem
            </span>
          </div>
        ))}
      </div>
      <div className="mt-4">
        <CodeBlock code={spacingToCss(scale)} label="Variáveis CSS" />
      </div>
    </Panel>
  );
}

function GoldenView() {
  const [value, setValue] = useState(960);
  const g = goldenRatio(value);
  return (
    <Panel title="Proporção áurea (φ ≈ 1,618)">
      <div className="max-w-xs">
        <NumberField label="Medida" value={value} min={0} onChange={setValue} />
      </div>
      <StatGrid>
        <StatCard label="Maior (× φ)" value={num(g.larger, 2)} />
        <StatCard label="Menor (÷ φ)" value={num(g.smaller, 2)} highlight />
        <StatCard label="Divisão áurea da medida" value={`${num(value / 1.618033988749895, 2)} + ${num(value - value / 1.618033988749895, 2)}`} />
      </StatGrid>
      <div className="mt-4 flex h-24 overflow-hidden rounded-lg">
        <div className="flex items-center justify-center bg-ink text-xs text-white dark:bg-lime dark:text-ink" style={{ width: '61.8%' }}>
          61,8%
        </div>
        <div className="flex flex-1 items-center justify-center bg-slate-200 text-xs dark:bg-slate-700">38,2%</div>
      </div>
      <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">Sequência (÷φ³ … ×φ³): {g.sequence.map((v) => num(v, 2)).join(' · ')}</p>
      <p className="mt-1 text-xs text-slate-500">Útil para largura de conteúdo × barra lateral, tamanhos de fonte e proporções de cartões.</p>
    </Panel>
  );
}

function DpiView() {
  const [w, setW] = useState(4000);
  const [h, setH] = useState(3000);
  const [dpi, setDpi] = useState(300);
  const [sizeIdx, setSizeIdx] = useState('0');
  const [sw, setSw] = useState(1920);
  const [sh, setSh] = useState(1080);
  const [diag, setDiag] = useState(24);
  const p = attempt(() => printSize(w, h, dpi));
  const target = PRINT_SIZES[Number(sizeIdx)];
  const need = pixelsForPrint(target.w, target.h, dpi);
  const s = attempt(() => screenPpi(sw, sh, diag));
  return (
    <>
      <Panel title="Impressão: pixels × DPI">
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberField label="Largura (px)" value={w} min={1} onChange={setW} />
          <NumberField label="Altura (px)" value={h} min={1} onChange={setH} />
          <NumberField label="DPI" value={dpi} min={1} onChange={setDpi} />
        </div>
        <ErrorNote message={p.error} />
        {p.value && (
          <StatGrid>
            <StatCard label="Tamanho impresso" value={`${num(p.value.widthCm, 1)} × ${num(p.value.heightCm, 1)} cm`} highlight />
            <StatCard label="Em polegadas" value={`${num(p.value.widthIn, 2)} × ${num(p.value.heightIn, 2)} in`} />
            <StatCard label="Megapixels" value={num((w * h) / 1e6, 1)} />
          </StatGrid>
        )}
        <div className="mt-4 grid items-end gap-3 sm:grid-cols-2">
          <SelectField label="Quantos pixels preciso para…" value={sizeIdx} onChange={setSizeIdx} options={PRINT_SIZES.map((x, i) => ({ id: String(i), label: x.label }))} />
          <p className="pb-2 text-sm">
            <strong>
              {need.width} × {need.height} px
            </strong>{' '}
            ({num(need.megapixels, 1)} MP) a {dpi} DPI {w >= need.width && h >= need.height ? '· sua imagem atende ✓' : w >= need.height && h >= need.width ? '· atende girando a imagem ✓' : '· sua imagem é menor'}
          </p>
        </div>
        <p className="mt-2 text-xs text-slate-500">300 DPI é o padrão para fotos e impressos vistos de perto; 150 DPI serve para cartazes vistos de longe.</p>
      </Panel>
      <Panel title="Densidade da tela (PPI)">
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberField label="Resolução horizontal" value={sw} min={1} onChange={setSw} />
          <NumberField label="Resolução vertical" value={sh} min={1} onChange={setSh} />
          <NumberField label="Diagonal (polegadas)" value={diag} min={1} step={0.1} onChange={setDiag} />
        </div>
        <ErrorNote message={s.error} />
        {s.value && (
          <StatGrid>
            <StatCard label="PPI" value={num(s.value.ppi, 1)} highlight />
            <StatCard label="Tamanho do pixel" value={`${num(s.value.dotPitchMm, 3)} mm`} />
            <StatCard label="Área visível" value={`${num(s.value.widthCm, 1)} × ${num(s.value.heightCm, 1)} cm`} />
          </StatGrid>
        )}
      </Panel>
    </>
  );
}

export default function DesignCalculators() {
  const [view, setView] = useState<View>('rem');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'rem', label: 'px ↔ rem' },
          { id: 'viewport', label: 'Viewport e clamp()' },
          { id: 'grid', label: 'Grid' },
          { id: 'spacing', label: 'Espaçamento' },
          { id: 'golden', label: 'Proporção áurea' },
          { id: 'dpi', label: 'DPI e PPI' },
        ]}
      />
      {view === 'rem' && <RemView />}
      {view === 'viewport' && <ViewportView />}
      {view === 'grid' && <GridView />}
      {view === 'spacing' && <SpacingView />}
      {view === 'golden' && <GoldenView />}
      {view === 'dpi' && <DpiView />}
    </div>
  );
}
