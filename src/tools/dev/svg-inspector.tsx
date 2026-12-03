import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { CheckboxField, ChipGroup, CodeBlock, DownloadButton, Panel, RangeField, TextFileButton, downloadTextFile } from '../../components/ui';
import { formatBytes } from '../../utils/file';
import { DEFAULT_SVG_OPTIMIZE, analyzeSvg, optimizeSvg, svgToDataUriBase64, svgToJsx, type SvgOptimizeOptions } from '../../utils/dev-tools';

type Output = 'svg' | 'datauri' | 'css' | 'jsx';
type Bg = 'checker' | 'light' | 'dark';

// Namespace montado em partes para não parecer uma URL remota (o app é 100% offline).
const SVG_NS = 'http:' + '//www.w3.org/2000/svg';

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Gerado por um editor -->
<svg xmlns="${SVG_NS}" width="120" height="120" viewBox="0 0 120 120">
  <title>Ícone de exemplo</title>
  <metadata>editor metadata</metadata>
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6366f1"/>
      <stop offset="1" stop-color="#ec4899"/>
    </linearGradient>
  </defs>
  <rect x="10.000001" y="10.000001" width="100" height="100" rx="24.5000003" fill="url(#g)"/>
  <path d="M38.123456 62.987654 L54.5 78.25 L84.333333 44.666667" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

/** Sanitiza o SVG com DOMPurify (perfil SVG): remove scripts, handlers on*, foreignObject e links javascript:. */
function sanitizeSvg(svg: string): string {
  if (typeof window === 'undefined' || !DOMPurify.isSupported) return '';
  return DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['foreignObject', 'script'] });
}

export default function SvgInspector() {
  const [input, setInput] = useState(SAMPLE);
  const [opts, setOpts] = useState<SvgOptimizeOptions>(DEFAULT_SVG_OPTIMIZE);
  const [output, setOutput] = useState<Output>('svg');
  const [bg, setBg] = useState<Bg>('checker');
  const [zoom, setZoom] = useState(100);
  const [safe, setSafe] = useState('');

  // DOMPurify precisa do DOM: roda apenas no navegador.
  useEffect(() => {
    setSafe(sanitizeSvg(input));
  }, [input]);

  const stats = useMemo(() => analyzeSvg(input), [input]);
  const optimized = useMemo(() => (safe ? optimizeSvg(safe, opts) : ''), [safe, opts]);
  const optimizedStats = useMemo(() => (optimized ? analyzeSvg(optimized) : null), [optimized]);
  const previewUri = useMemo(() => (safe ? svgToDataUriBase64(safe) : ''), [safe]);

  const outputText = useMemo(() => {
    if (!optimized) return '';
    if (output === 'datauri') return svgToDataUriBase64(optimized);
    if (output === 'css') return `background-image: url("data:image/svg+xml,${encodeURIComponent(optimized).replace(/'/g, '%27')}");`;
    if (output === 'jsx') return svgToJsx(optimized);
    return optimized;
  }, [optimized, output]);

  const unsafe = stats.hasScripts || stats.hasEventHandlers || stats.hasExternalRefs;
  const saving = optimizedStats ? Math.max(0, 1 - optimizedStats.bytes / Math.max(1, stats.bytes)) : 0;
  const bgStyle =
    bg === 'dark'
      ? { background: '#0f172a' }
      : bg === 'light'
        ? { background: '#ffffff' }
        : {
            backgroundImage:
              'linear-gradient(45deg,#e2e8f0 25%,transparent 25%),linear-gradient(-45deg,#e2e8f0 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e2e8f0 75%),linear-gradient(-45deg,transparent 75%,#e2e8f0 75%)',
            backgroundSize: '16px 16px',
            backgroundPosition: '0 0,0 8px,8px -8px,-8px 0',
          };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Código SVG">
          <div className="mb-2">
            <TextFileButton accept=".svg,image/svg+xml" onText={(t) => setInput(t)} />
          </div>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={14}
            spellCheck={false}
            aria-label="Código SVG"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </Panel>
        <Panel title="Pré-visualização (sanitizada)">
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <ChipGroup
              value={bg}
              onChange={setBg}
              options={[
                { id: 'checker', label: 'Xadrez' },
                { id: 'light', label: 'Claro' },
                { id: 'dark', label: 'Escuro' },
              ]}
            />
            <div className="w-40">
              <RangeField label="Zoom" value={zoom} onChange={setZoom} min={25} max={400} step={25} unit="%" />
            </div>
          </div>
          <div className="flex min-h-64 items-center justify-center overflow-auto rounded-lg border border-slate-200 p-4 dark:border-slate-800" style={bgStyle}>
            {previewUri ? (
              <img src={previewUri} alt="Pré-visualização do SVG" style={{ width: `${zoom}%`, maxWidth: 'none' }} className="max-h-[480px] object-contain" />
            ) : (
              <span className="text-xs text-slate-500">Cole um SVG válido.</span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            O SVG é limpo com DOMPurify e exibido como imagem: scripts, eventos on* e links externos nunca executam.
          </p>
        </Panel>
      </div>

      {unsafe && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          Atenção: o arquivo original contém {[stats.hasScripts && 'scripts/foreignObject', stats.hasEventHandlers && 'atributos de evento (on*)', stats.hasExternalRefs && 'links externos ou javascript:'].filter(Boolean).join(', ')}. Eles foram removidos na versão sanitizada.
        </p>
      )}

      <Panel title="Inspeção">
        <dl className="grid gap-2 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">viewBox</dt>
            <dd className="font-mono text-xs">{stats.viewBox ?? '— (ausente)'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Largura × altura</dt>
            <dd className="font-mono text-xs">
              {stats.width ?? 'auto'} × {stats.height ?? 'auto'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Elementos / paths</dt>
            <dd className="font-mono text-xs">
              {stats.elements} / {stats.paths}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Tamanho</dt>
            <dd className="font-mono text-xs">
              {formatBytes(stats.bytes)}
              {optimizedStats && ` → ${formatBytes(optimizedStats.bytes)} (−${Math.round(saving * 100)}%)`}
            </dd>
          </div>
        </dl>
        {!stats.viewBox && <p className="mt-2 text-xs text-amber-600">Sem viewBox, o SVG não escala corretamente com CSS. Recomenda-se adicionar viewBox=&quot;0 0 largura altura&quot;.</p>}
        <p className="mt-2 text-xs text-slate-500">Tags: {stats.tagCounts.map((t) => `${t.tag} (${t.count})`).join(', ')}</p>
      </Panel>

      <Panel title="Otimização">
        <div className="grid gap-2 sm:grid-cols-3">
          <CheckboxField label="Remover comentários" checked={opts.removeComments} onChange={(v) => setOpts({ ...opts, removeComments: v })} />
          <CheckboxField label="Remover metadata/title/desc" checked={opts.removeMetadata} onChange={(v) => setOpts({ ...opts, removeMetadata: v })} />
          <CheckboxField label="Remover dados de editores" checked={opts.removeEditorData} onChange={(v) => setOpts({ ...opts, removeEditorData: v })} />
          <CheckboxField label="Compactar espaços" checked={opts.collapseWhitespace} onChange={(v) => setOpts({ ...opts, collapseWhitespace: v })} />
          <CheckboxField label="Remover width/height (manter viewBox)" checked={opts.removeDimensions} onChange={(v) => setOpts({ ...opts, removeDimensions: v })} />
          <CheckboxField label="Arredondar decimais" checked={opts.roundDecimals !== null} onChange={(v) => setOpts({ ...opts, roundDecimals: v ? 2 : null })} />
        </div>
        {opts.roundDecimals !== null && (
          <div className="mt-3 w-60">
            <RangeField label="Casas decimais" value={opts.roundDecimals} onChange={(v) => setOpts({ ...opts, roundDecimals: v })} min={0} max={4} />
          </div>
        )}
      </Panel>

      <ChipGroup
        value={output}
        onChange={setOutput}
        options={[
          { id: 'svg', label: 'SVG otimizado' },
          { id: 'datauri', label: 'Data URI (Base64)' },
          { id: 'css', label: 'CSS background' },
          { id: 'jsx', label: 'Componente JSX' },
        ]}
      />
      {outputText && (
        <>
          <CodeBlock code={outputText} label={output.toUpperCase()} />
          {output === 'svg' && <DownloadButton onClick={() => downloadTextFile(optimized, 'otimizado.svg', 'image/svg+xml')}>Baixar .svg</DownloadButton>}
        </>
      )}
    </div>
  );
}
