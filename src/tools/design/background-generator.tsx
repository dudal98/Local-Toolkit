import { useMemo, useState } from 'react';
import { ChipGroup, CodeBlock, ColorField, DownloadButton, Panel, RangeField } from '../../components/ui';
import { downloadBlob } from '../../utils/file';
import {
  buildBackgroundCss,
  buildNoiseSvg,
  cssDeclarationsToStyle,
  type BackgroundOptions,
  type BackgroundPattern,
} from '../../utils/design';

const PATTERNS: ReadonlyArray<{ id: BackgroundPattern; label: string }> = [
  { id: 'mesh', label: 'Mesh gradient' },
  { id: 'dots', label: 'Pontos' },
  { id: 'grid', label: 'Grade' },
  { id: 'stripes', label: 'Listras' },
  { id: 'solid', label: 'Sólido' },
];

export default function BackgroundGenerator() {
  const [o, setO] = useState<BackgroundOptions>({
    pattern: 'mesh',
    base: '#0f172a',
    accent: '#6366f1',
    accent2: '#14b8a6',
    size: 24,
    noise: 0.15,
  });
  const set = <K extends keyof BackgroundOptions>(k: K, v: BackgroundOptions[K]) => setO((p) => ({ ...p, [k]: v }));
  const css = useMemo(() => buildBackgroundCss(o), [o]);
  const style = useMemo(() => cssDeclarationsToStyle(css), [css]);

  const downloadNoise = () => {
    const svg = buildNoiseSvg({ baseFrequency: 0.8, octaves: 4, opacity: Math.max(0.05, o.noise) });
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'noise.svg');
  };

  return (
    <div className="space-y-4">
      <div className="h-72 rounded-xl border border-slate-200 shadow-inner dark:border-slate-800" style={style} aria-label="Pré-visualização do fundo" />

      <Panel title="Padrão">
        <ChipGroup value={o.pattern} onChange={(v) => set('pattern', v)} options={PATTERNS} />
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <ColorField label="Fundo" value={o.base} onChange={(v) => set('base', v)} />
          {o.pattern !== 'solid' && <ColorField label="Destaque" value={o.accent} onChange={(v) => set('accent', v)} />}
          {o.pattern === 'mesh' && <ColorField label="Destaque 2" value={o.accent2} onChange={(v) => set('accent2', v)} />}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {(o.pattern === 'dots' || o.pattern === 'grid' || o.pattern === 'stripes') && (
            <RangeField label="Espaçamento" value={o.size} onChange={(v) => set('size', v)} min={8} max={96} unit="px" />
          )}
          <RangeField label="Ruído / granulado" value={Math.round(o.noise * 100)} onChange={(v) => set('noise', v / 100)} min={0} max={60} unit="%" />
        </div>
      </Panel>

      <CodeBlock label="CSS" code={css} />
      <DownloadButton onClick={downloadNoise}>Baixar textura de ruído (.svg)</DownloadButton>
    </div>
  );
}
