import { useMemo, useState } from 'react';
import { Shuffle } from 'lucide-react';
import { ActionButton, ChipGroup, CodeBlock, ColorField, CopyButton, Panel } from '../../components/ui';
import {
  HARMONY_MODES,
  bestTextColor,
  colorsToCssVars,
  contrastAgainst,
  generateHarmony,
  generateShades,
  type HarmonyMode,
} from '../../utils/design';
import { hslToHex, parseHexColor } from '../../utils/dev';

function randomBaseColor(): string {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  return hslToHex({ h: (bytes[0] / 255) * 360, s: 55 + (bytes[1] / 255) * 35, l: 45 + (bytes[2] / 255) * 15 });
}

function ContrastBadge({ hex, bg, label }: { hex: string; bg: string; label: string }) {
  const res = contrastAgainst(hex, bg);
  if (!res) return null;
  const level = res.aaaNormal ? 'AAA' : res.aaNormal ? 'AA' : res.aaLarge ? 'AA grande' : 'Falha';
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
        res.aaNormal ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
      }`}
      title={`Contraste sobre ${label}`}
    >
      {label} {res.ratioFormatted} {level}
    </span>
  );
}

export default function PaletteGenerator() {
  const [base, setBase] = useState('#6366f1');
  const [mode, setMode] = useState<HarmonyMode>('analogous');
  const valid = parseHexColor(base) !== null;

  const harmony = useMemo(() => (valid ? generateHarmony(base, mode) : []), [base, mode, valid]);
  const shades = useMemo(() => (valid ? generateShades(base) : []), [base, valid]);

  const css = [
    colorsToCssVars('harmony', harmony.map((hex, i) => ({ name: i + 1, hex }))),
    colorsToCssVars('primary', shades.map((s) => ({ name: s.step, hex: s.hex }))),
  ].join('\n\n');

  return (
    <div className="space-y-4">
      <Panel title="Cor base">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-64">
            <ColorField label="HEX" value={base} onChange={setBase} />
          </div>
          <ActionButton variant="secondary" icon={<Shuffle className="h-4 w-4" />} onClick={() => setBase(randomBaseColor())}>
            Aleatória
          </ActionButton>
        </div>
        {!valid && <p className="mt-2 text-xs text-red-600">Informe uma cor HEX válida, ex.: #6366f1.</p>}
        <div className="mt-4">
          <ChipGroup value={mode} onChange={setMode} options={HARMONY_MODES} />
        </div>
      </Panel>

      {valid && (
        <>
          <Panel title="Harmonia">
            <div className="grid gap-2 sm:grid-cols-5">
              {harmony.map((hex) => (
                <div key={hex} className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="flex h-24 items-end p-2 font-mono text-sm font-semibold" style={{ background: hex, color: bestTextColor(hex) }}>
                    {hex}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 p-2">
                    <ContrastBadge hex={hex} bg="#ffffff" label="branco" />
                    <ContrastBadge hex={hex} bg="#000000" label="preto" />
                    <CopyButton text={hex} label="HEX" />
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Escala de tons (50–950)">
            <div className="grid grid-cols-11 overflow-hidden rounded-lg">
              {shades.map((s) => (
                <button
                  key={s.step}
                  type="button"
                  title={`Copiar ${s.hex}`}
                  onClick={() => navigator.clipboard?.writeText(s.hex).catch(() => undefined)}
                  className="flex h-20 flex-col items-center justify-end pb-1 text-[10px] font-semibold"
                  style={{ background: s.hex, color: bestTextColor(s.hex) }}
                >
                  <span>{s.step}</span>
                  <span className="hidden font-mono sm:block">{s.hex}</span>
                </button>
              ))}
            </div>
          </Panel>

          <CodeBlock label="Variáveis CSS" code={css} />
        </>
      )}
    </div>
  );
}
