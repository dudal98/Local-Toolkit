import { useMemo, useState } from 'react';
import { Shuffle } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, CodeBlock, ColorField, DownloadButton, Panel, RangeField } from '../../components/ui';
import { downloadBlob } from '../../utils/file';
import {
  buildBlobPath,
  buildBlobSvg,
  buildButtonCss,
  buildFancyRadius,
  buildGlassCss,
  cssDeclarationsToStyle,
  type ButtonOptions,
  type GlassOptions,
} from '../../utils/design';

type Tab = 'glass' | 'radius' | 'blob' | 'button';

const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: 'glass', label: 'Glassmorphism' },
  { id: 'radius', label: 'Border radius' },
  { id: 'blob', label: 'Blob SVG' },
  { id: 'button', label: 'Botão' },
];

function GlassTab() {
  const [o, setO] = useState<GlassOptions>({ color: '#ffffff', opacity: 0.18, blur: 14, saturation: 160, borderOpacity: 0.35, radius: 20 });
  const set = <K extends keyof GlassOptions>(k: K, v: GlassOptions[K]) => setO((p) => ({ ...p, [k]: v }));
  const css = buildGlassCss(o);
  return (
    <>
      <div
        className="relative flex h-64 items-center justify-center overflow-hidden rounded-xl"
        style={{ background: 'linear-gradient(135deg,#6366f1,#ec4899 55%,#f59e0b)' }}
      >
        <div className="absolute left-10 top-8 h-28 w-28 rounded-full bg-cyan-300" />
        <div className="absolute bottom-6 right-16 h-36 w-36 rounded-full bg-emerald-400" />
        <div className="relative w-64 p-6 text-white" style={cssDeclarationsToStyle(css)}>
          <p className="text-lg font-semibold">Cartão de vidro</p>
          <p className="text-sm opacity-90">backdrop-filter em ação</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <ColorField label="Cor" value={o.color} onChange={(v) => set('color', v)} />
        <RangeField label="Transparência" value={Math.round(o.opacity * 100)} onChange={(v) => set('opacity', v / 100)} min={0} max={100} unit="%" />
        <RangeField label="Desfoque" value={o.blur} onChange={(v) => set('blur', v)} min={0} max={40} unit="px" />
        <RangeField label="Saturação" value={o.saturation} onChange={(v) => set('saturation', v)} min={100} max={250} unit="%" />
        <RangeField label="Borda" value={Math.round(o.borderOpacity * 100)} onChange={(v) => set('borderOpacity', v / 100)} min={0} max={100} unit="%" />
        <RangeField label="Cantos" value={o.radius} onChange={(v) => set('radius', v)} min={0} max={48} unit="px" />
      </div>
      <CodeBlock code={css} />
    </>
  );
}

const RADIUS_LABELS = ['Sup. esq. (h)', 'Sup. dir. (h)', 'Inf. dir. (h)', 'Inf. esq. (h)', 'Sup. esq. (v)', 'Sup. dir. (v)', 'Inf. dir. (v)', 'Inf. esq. (v)'];
type Radius8 = [number, number, number, number, number, number, number, number];

function RadiusTab() {
  const [values, setValues] = useState<Radius8>([30, 70, 70, 30, 30, 30, 70, 70]);
  const radius = buildFancyRadius(values);
  const shuffle = () => {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    setValues(Array.from(bytes, (b) => 15 + Math.round((b / 255) * 70)) as Radius8);
  };
  return (
    <>
      <div className="flex h-64 items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-950">
        <div className="h-48 w-48 bg-gradient-to-br from-indigo-500 to-fuchsia-500" style={{ borderRadius: radius }} />
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        {values.map((v, i) => (
          <RangeField
            key={RADIUS_LABELS[i]}
            label={RADIUS_LABELS[i]}
            value={v}
            min={0}
            max={100}
            unit="%"
            onChange={(n) => setValues((prev) => prev.map((p, j) => (j === i ? n : p)) as Radius8)}
          />
        ))}
      </div>
      <ActionButton variant="secondary" icon={<Shuffle className="h-4 w-4" />} onClick={shuffle}>
        Forma aleatória
      </ActionButton>
      <CodeBlock code={`border-radius: ${radius};`} />
    </>
  );
}

function BlobTab() {
  const [seed, setSeed] = useState(7);
  const [points, setPoints] = useState(6);
  const [randomness, setRandomness] = useState(35);
  const [fill, setFill] = useState('#6366f1');
  const path = useMemo(() => buildBlobPath(seed, points, randomness / 100), [seed, points, randomness]);
  const svg = buildBlobSvg(path, fill);
  return (
    <>
      <div className="flex h-64 items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-950">
        <svg viewBox="0 0 200 200" className="h-56 w-56" aria-label="Blob gerado">
          <path d={path} fill={fill} />
        </svg>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <RangeField label="Pontos" value={points} onChange={setPoints} min={3} max={12} />
        <RangeField label="Irregularidade" value={randomness} onChange={setRandomness} min={0} max={80} unit="%" />
        <ColorField label="Cor" value={fill} onChange={setFill} />
      </div>
      <div className="flex flex-wrap gap-2">
        <ActionButton variant="secondary" icon={<Shuffle className="h-4 w-4" />} onClick={() => setSeed((s) => s + 1)}>
          Nova forma
        </ActionButton>
        <DownloadButton onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `blob-${seed}.svg`)}>Baixar SVG</DownloadButton>
      </div>
      <CodeBlock label="SVG" code={svg} />
    </>
  );
}

function ButtonTab() {
  const [o, setO] = useState<ButtonOptions>({ background: '#4f46e5', radius: 10, paddingX: 22, paddingY: 12, fontSize: 16, shadow: true, variant: 'solid' });
  const set = <K extends keyof ButtonOptions>(k: K, v: ButtonOptions[K]) => setO((p) => ({ ...p, [k]: v }));
  const css = buildButtonCss(o);
  return (
    <>
      <div className="flex h-40 items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-950">
        <button type="button" style={cssDeclarationsToStyle(css)}>
          Começar agora
        </button>
      </div>
      <ChipGroup
        value={o.variant}
        onChange={(v) => set('variant', v)}
        options={[
          { id: 'solid', label: 'Sólido' },
          { id: 'outline', label: 'Contorno' },
          { id: 'soft', label: 'Suave' },
        ]}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <ColorField label="Cor" value={o.background} onChange={(v) => set('background', v)} />
        <RangeField label="Cantos" value={o.radius} onChange={(v) => set('radius', v)} min={0} max={40} unit="px" />
        <RangeField label="Fonte" value={o.fontSize} onChange={(v) => set('fontSize', v)} min={12} max={24} unit="px" />
        <RangeField label="Padding horizontal" value={o.paddingX} onChange={(v) => set('paddingX', v)} min={8} max={48} unit="px" />
        <RangeField label="Padding vertical" value={o.paddingY} onChange={(v) => set('paddingY', v)} min={4} max={24} unit="px" />
        <CheckboxField label="Sombra colorida" checked={o.shadow} onChange={(v) => set('shadow', v)} />
      </div>
      <CodeBlock code={css} />
    </>
  );
}

export default function CssUiGenerators() {
  const [tab, setTab] = useState<Tab>('glass');
  return (
    <div className="space-y-4">
      <Panel>
        <ChipGroup value={tab} onChange={setTab} options={TABS} />
      </Panel>
      <Panel>
        <div className="space-y-4">
          {tab === 'glass' && <GlassTab />}
          {tab === 'radius' && <RadiusTab />}
          {tab === 'blob' && <BlobTab />}
          {tab === 'button' && <ButtonTab />}
        </div>
      </Panel>
    </div>
  );
}
