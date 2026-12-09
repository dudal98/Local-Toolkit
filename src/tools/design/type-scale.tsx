import { useMemo, useState } from 'react';
import { ChipGroup, CodeBlock, NumberField, Panel, RangeField, SelectField } from '../../components/ui';
import { FONT_PAIRINGS, TYPE_SCALE_RATIOS, buildFluidClamp, buildTypeScale, typeScaleToCss } from '../../utils/design';
import { tx } from '../../i18n';

type PairingId = (typeof FONT_PAIRINGS)[number]['id'];

export default function TypeScale() {
  const [baseSize, setBaseSize] = useState(18);
  const [ratioId, setRatioId] = useState<string>('major-third');
  const [customRatio, setCustomRatio] = useState(1.25);
  const [stepsUp, setStepsUp] = useState(5);
  const [stepsDown, setStepsDown] = useState(2);
  const [minFactor, setMinFactor] = useState(0.75);
  const [minViewport, setMinViewport] = useState(360);
  const [maxViewport, setMaxViewport] = useState(1280);
  const [pairing, setPairing] = useState<PairingId>('editorial');
  const [sample, setSample] = useState('Tipografia que respira');

  const ratio = ratioId === 'custom' ? customRatio : TYPE_SCALE_RATIOS.find((r) => r.id === ratioId)?.value ?? 1.25;
  const steps = useMemo(
    () =>
      buildTypeScale({
        baseSize,
        ratio,
        stepsUp: Math.max(0, Math.min(8, stepsUp)),
        stepsDown: Math.max(0, Math.min(3, stepsDown)),
        minScaleFactor: minFactor,
        minViewport,
        maxViewport,
      }),
    [baseSize, ratio, stepsUp, stepsDown, minFactor, minViewport, maxViewport],
  );
  const fonts = FONT_PAIRINGS.find((p) => p.id === pairing) ?? FONT_PAIRINGS[0];
  const css = `${typeScaleToCss(steps)}\n\nbody {\n  font-family: ${fonts.body};\n  font-size: var(--text-base);\n}\n\nh1, h2, h3 {\n  font-family: ${fonts.heading};\n}`;

  return (
    <div className="space-y-4">
      <Panel title="Escala">
        <div className="grid gap-4 md:grid-cols-3">
          <NumberField label="Tamanho base (px, telas grandes)" value={baseSize} min={10} max={32} onChange={setBaseSize} />
          <SelectField
            label="Proporção"
            value={ratioId}
            onChange={setRatioId}
            options={[...TYPE_SCALE_RATIOS.map((r) => ({ id: r.id, label: `${tx(r.label)} (${r.value})` })), { id: 'custom', label: 'Personalizada' }]}
          />
          {ratioId === 'custom' ? (
            <NumberField label="Proporção personalizada" value={customRatio} min={1.01} max={2} step={0.01} onChange={setCustomRatio} />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Passos acima" value={stepsUp} min={0} max={8} onChange={setStepsUp} />
              <NumberField label="Passos abaixo" value={stepsDown} min={0} max={3} onChange={setStepsDown} />
            </div>
          )}
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <RangeField label="Redução em telas pequenas" value={Math.round((1 - minFactor) * 100)} onChange={(v) => setMinFactor(1 - v / 100)} min={0} max={50} unit="%" />
          <NumberField label="Viewport mínimo (px)" value={minViewport} min={240} max={maxViewport - 1} onChange={setMinViewport} />
          <NumberField label="Viewport máximo (px)" value={maxViewport} min={minViewport + 1} max={2560} onChange={setMaxViewport} />
        </div>
      </Panel>

      <Panel title="Par de fontes (pilhas do sistema, sem download)">
        <ChipGroup value={pairing} onChange={setPairing} options={FONT_PAIRINGS.map((p) => ({ id: p.id, label: p.label }))} />
        <input
          type="text"
          value={sample}
          onChange={(e) => setSample(e.target.value)}
          className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </Panel>

      <Panel title="Pré-visualização (redimensione a janela para ver o clamp())">
        <div className="space-y-3 overflow-x-auto">
          {steps.map((s) => (
            <div key={s.step} className="flex items-baseline gap-4 border-b border-slate-100 pb-2 dark:border-slate-800">
              <span className="w-28 shrink-0 font-mono text-xs text-slate-500">
                {s.name}
                <br />
                {s.minPx}→{s.maxPx}px
              </span>
              <span
                className="truncate text-slate-900 dark:text-slate-100"
                style={{ fontSize: s.clamp, fontFamily: s.step > 0 ? fonts.heading : fonts.body, lineHeight: 1.15 }}
              >
                {sample}
              </span>
            </div>
          ))}
        </div>
      </Panel>

      <CodeBlock label="CSS (variáveis fluidas)" code={css} />
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Exemplo isolado: {baseSize}px → {Math.round(baseSize * 1.5)}px = <code>{buildFluidClamp(baseSize, Math.round(baseSize * 1.5), minViewport, maxViewport)}</code>
      </p>
    </div>
  );
}
