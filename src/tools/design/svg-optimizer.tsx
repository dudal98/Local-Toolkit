import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CheckboxField, Checkerboard, CodeBlock, CopyButton, DownloadButton, ErrorNote, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { formatBytes } from '../../utils/file';
import { sanitizeSvgMarkup } from '../../utils/image';
import { DEFAULT_SVG_OPTIMIZE, optimizeSvg, svgToDataUri, type SvgOptimizeOptions } from '../../utils/svg-optimize';

const SAMPLE_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Exportado pelo editor -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 120.000 120.000" width="120" height="120">
  <metadata>Criado manualmente</metadata>
  <g></g>
  <circle cx="60.000" cy="60.000" r="48.12345" fill="#8fd13f" stroke="#0f172a" stroke-width="4.000" />
  <path d="M 38.1234 62.5678 L 54.000 78.000 L 84.9876 44.1234" fill="none" stroke="#0f172a" stroke-width="6.00" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

export default function SvgOptimizer() {
  const [input, setInput] = useState(SAMPLE_SVG);
  const [filename, setFilename] = useState('icone.svg');
  const [opts, setOpts] = useState<SvgOptimizeOptions>(DEFAULT_SVG_OPTIMIZE);
  const [error, setError] = useState<string | null>(null);

  const setOpt = <K extends keyof SvgOptimizeOptions>(k: K, v: SvgOptimizeOptions[K]) => setOpts((p) => ({ ...p, [k]: v }));

  const result = useMemo(() => (input.trim() ? optimizeSvg(input, opts) : null), [input, opts]);
  const preview = useMemo(() => {
    if (!result?.svg) return null;
    const san = sanitizeSvgMarkup(result.svg);
    return san.valid ? san.svg : null;
  }, [result]);

  const dataUri = useMemo(() => (result?.svg ? svgToDataUri(result.svg) : ''), [result]);

  const handleFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    try {
      setInput(await f.text());
      setFilename(f.name.replace(/\.svg$/i, '') + '-otimizado.svg');
    } catch {
      setError('Não foi possível ler o arquivo SVG.');
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept=".svg,image/svg+xml" multiple={false} label="Arraste um arquivo .svg ou cole o código abaixo" onFiles={handleFiles} />
      <ErrorNote message={error} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="SVG original">
          <TextField label="Código SVG" value={input} onChange={setInput} multiline rows={10} />
        </Panel>

        <Panel title="Opções de otimização">
          <div className="space-y-3">
            <CheckboxField label="Remover comentários (<!-- ... -->)" checked={opts.removeComments} onChange={(v) => setOpt('removeComments', v)} />
            <CheckboxField label="Remover <?xml>, DOCTYPE, <metadata>, <title> e <desc>" checked={opts.removeMetadata} onChange={(v) => setOpt('removeMetadata', v)} />
            <CheckboxField label="Remover atributos de editores (Inkscape, Sketch, data-name)" checked={opts.removeEditorAttrs} onChange={(v) => setOpt('removeEditorAttrs', v)} />
            <CheckboxField label="Remover grupos vazios (<g></g>, <defs></defs>)" checked={opts.removeEmptyGroups} onChange={(v) => setOpt('removeEmptyGroups', v)} />
            <CheckboxField label="Comprimir espaços e quebras de linha" checked={opts.collapseWhitespace} onChange={(v) => setOpt('collapseWhitespace', v)} />
            <div className="flex flex-wrap items-end gap-4 pt-1">
              <CheckboxField label="Arredondar números decimais" checked={opts.roundNumbers} onChange={(v) => setOpt('roundNumbers', v)} />
              {opts.roundNumbers && (
                <div className="w-36">
                  <SelectField
                    label="Casas decimais"
                    value={String(opts.precision)}
                    onChange={(v) => setOpt('precision', Number(v))}
                    options={[
                      { id: '0', label: '0 casas' },
                      { id: '1', label: '1 casa' },
                      { id: '2', label: '2 casas' },
                      { id: '3', label: '3 casas' },
                      { id: '4', label: '4 casas' },
                    ]}
                  />
                </div>
              )}
            </div>
          </div>
        </Panel>
      </div>

      {result && (
        <>
          <Panel title="Resultado e prévia">
            <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
              <div>
                <Checkerboard>
                  {preview ? (
                    <div className="flex h-44 w-full items-center justify-center">
                      <img src={svgToDataUri(preview)} alt="Prévia do SVG" className="max-h-full max-w-full" />
                    </div>
                  ) : (
                    <span className="py-16 text-xs text-slate-500">Prévia indisponível</span>
                  )}
                </Checkerboard>
              </div>
              <div className="min-w-0 space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">Antes: {formatBytes(result.beforeBytes)}</span>
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">Depois: {formatBytes(result.afterBytes)}</span>
                  <span className="rounded-lg bg-lime px-2.5 py-1 font-medium text-ink">Economia: {result.savedPercent}%</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <DownloadButton onClick={() => downloadTextFile(result.svg, filename, 'image/svg+xml')}>Baixar SVG otimizado</DownloadButton>
                  <CopyButton text={dataUri} label="Copiar Data URI" />
                </div>
                <CodeBlock code={result.svg} label="SVG otimizado" />
              </div>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
