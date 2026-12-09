import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { ActionButton, ChipGroup, CodeBlock, ColorField, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { cssDeclarationsToStyle } from '../../utils/design';
import {
  buildBrutalActiveCss,
  buildBrutalCss,
  buildNeumorphismCss,
  buildTextShadow,
  TEXT_SHADOW_PRESETS,
  type BrutalOptions,
  type NeumorphismOptions,
  type NeuShape,
  type TextShadowLayer,
} from '../../utils/design-calc';
import { pick } from '../../i18n';

type Tab = 'text' | 'neu' | 'brutal';

function TextShadowTab() {
  const [text, setText] = useState(() => pick('Sombra de texto', 'Text shadow'));
  const [layers, setLayers] = useState<TextShadowLayer[]>(TEXT_SHADOW_PRESETS[0].layers);
  const [color, setColor] = useState('#1e293b');
  const [bg, setBg] = useState('#f1f5f9');
  const [size, setSize] = useState(56);
  const shadow = buildTextShadow(layers);
  const update = (i: number, patch: Partial<TextShadowLayer>) => setLayers((l) => l.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  return (
    <>
      <div className="flex min-h-48 items-center justify-center rounded-xl p-6 text-center" style={{ background: bg }}>
        <p style={{ color, fontSize: size, fontWeight: 800, textShadow: shadow, lineHeight: 1.1 }}>{text || ' '}</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {TEXT_SHADOW_PRESETS.map((p) => (
          <button key={p.id} type="button" onClick={() => setLayers(p.layers)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs hover:bg-lime hover:text-ink dark:border-slate-600">
            {p.label}
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <TextField label="Texto" value={text} onChange={setText} />
        <ColorField label="Cor do texto" value={color} onChange={setColor} />
        <ColorField label="Fundo" value={bg} onChange={setBg} />
        <RangeField label="Tamanho" value={size} min={16} max={120} unit="px" onChange={setSize} />
      </div>
      <div className="mt-4 space-y-3">
        {layers.map((l, i) => (
          <div key={i} className="grid items-end gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_1fr_1fr_1.3fr_1fr_auto] dark:border-slate-700">
            <RangeField label={`Camada ${i + 1} · X`} value={l.x} min={-40} max={40} unit="px" onChange={(v) => update(i, { x: v })} />
            <RangeField label="Y" value={l.y} min={-40} max={40} unit="px" onChange={(v) => update(i, { y: v })} />
            <RangeField label="Desfoque" value={l.blur} min={0} max={60} unit="px" onChange={(v) => update(i, { blur: v })} />
            <ColorField label="Cor" value={l.color} onChange={(v) => update(i, { color: v })} />
            <RangeField label="Opacidade" value={l.opacity} min={0} max={1} step={0.05} onChange={(v) => update(i, { opacity: v })} />
            <button type="button" aria-label={`Remover camada ${i + 1}`} onClick={() => setLayers((x) => x.filter((_, k) => k !== i))} className="mb-1 rounded p-1.5 text-slate-500 hover:text-rose-600">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        <ActionButton variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setLayers((l) => [...l, { x: 2, y: 2, blur: 4, color: '#000000', opacity: 0.4 }])} disabled={layers.length >= 8}>
          Adicionar camada
        </ActionButton>
      </div>
      <div className="mt-4">
        <CodeBlock code={`text-shadow: ${shadow};`} label="CSS" />
      </div>
    </>
  );
}

function NeumorphismTab() {
  const [o, setO] = useState<NeumorphismOptions>({ color: '#e0e5ec', size: 200, radius: 40, distance: 16, blur: 32, intensity: 0.15, shape: 'flat', light: 0 });
  const set = <K extends keyof NeumorphismOptions>(k: K, v: NeumorphismOptions[K]) => setO((p) => ({ ...p, [k]: v }));
  const css = buildNeumorphismCss(o);
  return (
    <>
      <div className="flex h-80 items-center justify-center rounded-xl" style={{ background: o.color }}>
        <div style={{ width: o.size, height: o.size, ...cssDeclarationsToStyle(css) }} />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <ColorField label="Cor (fundo e elemento)" value={o.color} onChange={(v) => set('color', v)} />
        <RangeField label="Tamanho" value={o.size} min={60} max={280} unit="px" onChange={(v) => set('size', v)} />
        <RangeField label="Arredondamento" value={o.radius} min={0} max={140} unit="px" onChange={(v) => set('radius', v)} />
        <RangeField label="Distância" value={o.distance} min={2} max={50} unit="px" onChange={(v) => set('distance', v)} />
        <RangeField label="Desfoque" value={o.blur} min={0} max={100} unit="px" onChange={(v) => set('blur', v)} />
        <RangeField label="Intensidade" value={o.intensity} min={0.02} max={0.5} step={0.01} onChange={(v) => set('intensity', v)} />
        <SelectField<NeuShape>
          label="Forma"
          value={o.shape}
          onChange={(v) => set('shape', v)}
          options={[
            { id: 'flat', label: 'Plana' },
            { id: 'concave', label: 'Côncava' },
            { id: 'convex', label: 'Convexa' },
            { id: 'pressed', label: 'Pressionada' },
          ]}
        />
        <SelectField<'0' | '1' | '2' | '3'>
          label="Luz vindo de"
          value={String(o.light) as '0' | '1' | '2' | '3'}
          onChange={(v) => set('light', Number(v) as NeumorphismOptions['light'])}
          options={[
            { id: '0', label: 'Cima, esquerda' },
            { id: '1', label: 'Cima, direita' },
            { id: '2', label: 'Baixo, direita' },
            { id: '3', label: 'Baixo, esquerda' },
          ]}
        />
      </div>
      <div className="mt-4">
        <CodeBlock code={css} label="CSS" />
      </div>
      <p className="mt-2 text-xs text-slate-500">Neumorfismo tem pouco contraste: use em elementos decorativos ou junto de bordas e textos que passem no WCAG.</p>
    </>
  );
}

function BrutalTab() {
  const [o, setO] = useState<BrutalOptions>({ background: '#fde047', border: '#000000', borderWidth: 3, shadowX: 6, shadowY: 6, shadowColor: '#000000', radius: 8 });
  const [label, setLabel] = useState(() => pick('Clique aqui', 'Click here'));
  const [pressed, setPressed] = useState(false);
  const set = <K extends keyof BrutalOptions>(k: K, v: BrutalOptions[K]) => setO((p) => ({ ...p, [k]: v }));
  const css = buildBrutalCss(o);
  const active = buildBrutalActiveCss(o);
  const style = { ...cssDeclarationsToStyle(css), ...(pressed ? cssDeclarationsToStyle(active) : {}) };
  return (
    <>
      <div className="flex h-72 flex-wrap items-center justify-center gap-8 rounded-xl bg-[#fffbeb] p-6">
        <button
          type="button"
          onMouseDown={() => setPressed(true)}
          onMouseUp={() => setPressed(false)}
          onMouseLeave={() => setPressed(false)}
          className="px-6 py-3 text-lg font-bold text-black transition-transform duration-75"
          style={style}
        >
          {label}
        </button>
        <div className="w-56 p-4 text-left text-black" style={cssDeclarationsToStyle(css)}>
          <p className="text-lg font-black">Cartão</p>
          <p className="text-sm">Bordas grossas, sombra dura e cores chapadas.</p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <TextField label="Texto do botão" value={label} onChange={setLabel} />
        <ColorField label="Fundo" value={o.background} onChange={(v) => set('background', v)} />
        <ColorField label="Borda" value={o.border} onChange={(v) => set('border', v)} />
        <ColorField label="Sombra" value={o.shadowColor} onChange={(v) => set('shadowColor', v)} />
        <RangeField label="Espessura da borda" value={o.borderWidth} min={0} max={10} unit="px" onChange={(v) => set('borderWidth', v)} />
        <RangeField label="Sombra X" value={o.shadowX} min={-20} max={20} unit="px" onChange={(v) => set('shadowX', v)} />
        <RangeField label="Sombra Y" value={o.shadowY} min={-20} max={20} unit="px" onChange={(v) => set('shadowY', v)} />
        <RangeField label="Arredondamento" value={o.radius} min={0} max={40} unit="px" onChange={(v) => set('radius', v)} />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <CodeBlock code={`.brutal {\n${css.split('\n').map((l) => `  ${l}`).join('\n')}\n  transition: transform 75ms, box-shadow 75ms;\n}`} label="CSS" />
        <CodeBlock code={`.brutal:active {\n${active.split('\n').map((l) => `  ${l}`).join('\n')}\n}`} label="Ao clicar" />
      </div>
    </>
  );
}

export default function CssEffects() {
  const [tab, setTab] = useState<Tab>('text');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={tab}
        onChange={setTab}
        options={[
          { id: 'text', label: 'Sombra de texto' },
          { id: 'neu', label: 'Neumorfismo' },
          { id: 'brutal', label: 'Neo-brutalismo' },
        ]}
      />
      <Panel>
        {tab === 'text' && <TextShadowTab />}
        {tab === 'neu' && <NeumorphismTab />}
        {tab === 'brutal' && <BrutalTab />}
      </Panel>
    </div>
  );
}
