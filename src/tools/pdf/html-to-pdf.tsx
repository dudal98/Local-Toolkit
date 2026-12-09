import { useMemo, useRef, useState } from 'react';
import { FileDown } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { CodeArea, SandboxFrame } from '../../components/sandbox';
import { ActionButton, CheckboxField, ChipGroup, ErrorNote, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { stripExtension } from '../../utils/file';
import { PRINT_SIZES, buildPrintDoc, inlineAssets, type AssetFile, type PrintOptions } from '../../utils/playground';
import { pick } from '../../i18n';

type Source = 'paste' | 'files';

const SAMPLE = `<h1>Relatório mensal</h1>
<p>Este documento foi gerado a partir de HTML, direto no navegador.</p>
<table>
  <thead><tr><th>Item</th><th>Valor</th></tr></thead>
  <tbody>
    <tr><td>Receitas</td><td>R$ 12.400,00</td></tr>
    <tr><td>Despesas</td><td>R$ 8.150,00</td></tr>
  </tbody>
</table>
<style>
  body { font-family: system-ui, sans-serif; color: #1e293b; }
  h1 { border-bottom: 3px solid #b9ff66; padding-bottom: 4px; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; }
  th { background: #f1f5f9; }
  h1, h2 { break-after: avoid; }
  tr { break-inside: avoid; }
</style>`;

const SAMPLE_EN = SAMPLE.replace('Relatório mensal', 'Monthly report')
  .replace('Este documento foi gerado a partir de HTML, direto no navegador.', 'This document was generated from HTML, right in the browser.')
  .replace('<th>Valor</th>', '<th>Amount</th>')
  .replace('Receitas</td><td>R$ 12.400,00', 'Revenue</td><td>$12,400.00')
  .replace('Despesas</td><td>R$ 8.150,00', 'Expenses</td><td>$8,150.00');

const readAs = (f: File, how: 'text' | 'dataUrl') =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    if (how === 'text') r.readAsText(f);
    else r.readAsDataURL(f);
  });

export default function HtmlToPdf() {
  const [source, setSource] = useState<Source>('paste');
  const [code, setCode] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [fileHtml, setFileHtml] = useState<{ name: string; html: string; assets: AssetFile[] } | null>(null);
  const [o, setO] = useState<PrintOptions>({ size: 'A4', landscape: false, marginMm: 15, background: true, runScripts: false, title: 'documento' });
  const [error, setError] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [nonce] = useState(() => Math.random().toString(36).slice(2) + Date.now().toString(36));
  const set = <K extends keyof PrintOptions>(k: K, v: PrintOptions[K]) => setO((p) => ({ ...p, [k]: v }));

  const loadFiles = async (files: File[]) => {
    setError(null);
    const html = files.find((f) => /\.html?$/i.test(f.name) || f.type === 'text/html');
    if (!html) {
      setError('Inclua um arquivo .html (junto com as imagens e o CSS que ele usa, se houver).');
      return;
    }
    const assets: AssetFile[] = [];
    for (const f of files) {
      if (f === html) continue;
      if (/\.css$/i.test(f.name)) assets.push({ name: f.name, text: await readAs(f, 'text') });
      else assets.push({ name: f.name, dataUrl: await readAs(f, 'dataUrl') });
    }
    setFileHtml({ name: html.name, html: await readAs(html, 'text'), assets });
    set('title', stripExtension(html.name));
  };

  const prepared = useMemo(() => {
    if (source === 'paste') return inlineAssets(code, []);
    return fileHtml ? inlineAssets(fileHtml.html, fileHtml.assets) : null;
  }, [source, code, fileHtml]);

  const doc = useMemo(() => (prepared ? buildPrintDoc(prepared.html, o, nonce) : ''), [prepared, o, nonce]);

  const print = () => {
    // O pedido vai para dentro do iframe isolado, que chama a impressão do próprio documento.
    frame.current?.contentWindow?.postMessage('__lt_print', '*');
  };

  return (
    <div className="space-y-4">
      <Panel title="Conteúdo">
        <ChipGroup value={source} onChange={setSource} options={[{ id: 'paste', label: 'Colar código HTML' }, { id: 'files', label: 'Enviar arquivo .html' }]} />
        <div className="mt-3">
          {source === 'paste' ? (
            <CodeArea label="HTML (pode incluir <style>)" value={code} onChange={setCode} rows={12} />
          ) : (
            <DropZone accept=".html,.htm,.css,image/*,.woff,.woff2,.ttf,.otf" label={fileHtml ? `${fileHtml.name} + ${fileHtml.assets.length} arquivo(s) · clique para trocar` : 'Arraste o .html junto com as imagens e o CSS dele'} hint="Imagens, CSS e fontes são embutidos pelo nome do arquivo" onFiles={(f) => void loadFiles(f)} />
          )}
        </div>
        {prepared && (prepared.missing.length > 0 || prepared.external > 0) && (
          <div className="mt-3 space-y-1 text-sm text-amber-700 dark:text-amber-400">
            {prepared.missing.length > 0 && <p>Arquivos citados no HTML que não foram enviados: {prepared.missing.join(', ')}.</p>}
            {prepared.external > 0 && <p>{prepared.external} recurso(s) da internet (imagens, CSS ou fontes) não serão carregados: o Local Toolkit não faz conexões externas. Baixe e envie esses arquivos junto.</p>}
          </div>
        )}
        <ErrorNote message={error} />
      </Panel>
      <Panel title="Página">
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField label="Tamanho do papel" value={o.size} onChange={(v) => set('size', v)} options={PRINT_SIZES.map((s) => ({ id: s.id, label: s.label }))} />
          <SelectField label="Orientação" value={o.landscape ? 'l' : 'p'} onChange={(v) => set('landscape', v === 'l')} options={[{ id: 'p', label: 'Retrato' }, { id: 'l', label: 'Paisagem' }]} />
          <RangeField label="Margens" value={o.marginMm} min={0} max={40} unit=" mm" onChange={(v) => set('marginMm', v)} />
          <TextField label="Nome do arquivo" value={o.title} onChange={(v) => set('title', v)} />
          <div className="flex flex-col justify-end gap-2 pb-1 sm:col-span-2">
            <CheckboxField label="Imprimir cores e imagens de fundo" checked={o.background} onChange={(v) => set('background', v)} />
            <CheckboxField label="Executar scripts do HTML (gráficos e conteúdo gerado por JavaScript)" checked={o.runScripts} onChange={(v) => set('runScripts', v)} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ActionButton icon={<FileDown className="h-4 w-4" />} onClick={print} disabled={!doc}>
            Gerar PDF
          </ActionButton>
          <span className="text-xs text-slate-500">Na janela que abrir, escolha “Salvar como PDF” como destino. Para tirar data e endereço do topo, desmarque “Cabeçalhos e rodapés”.</span>
        </div>
      </Panel>
      {doc && (
        <Panel title="Prévia">
          <SandboxFrame srcDoc={doc} title="Prévia do PDF" frameRef={frame} className="h-[70vh] w-full rounded-lg border border-slate-200 dark:border-slate-700" />
        </Panel>
      )}
    </div>
  );
}
