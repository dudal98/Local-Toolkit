import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { StatCard, StatGrid, ValueRows } from '../../components/calc-ui';
import { DataTable, ErrorNote, Panel, downloadTextFile } from '../../components/ui';
import { formatBytes, stripExtension } from '../../utils/file';
import { formatPdfError } from '../../utils/pdf';
import { compactPageList, inspectPdf, ptToMm, type PdfInspection } from '../../utils/pdf-tools';

export default function PdfInspector() {
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<PdfInspection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async (files: File[]) => {
    const f = files.find((x) => /\.pdf$/i.test(x.name) || x.type === 'application/pdf');
    if (!f) return setError('Selecione um arquivo PDF.');
    setFile(f);
    setInfo(null);
    setError(null);
    setBusy(true);
    try {
      setInfo(await inspectPdf(new Uint8Array(await f.arrayBuffer())));
    } catch (e) {
      setError(formatPdfError(e, 'Não foi possível analisar este PDF.'));
    } finally {
      setBusy(false);
    }
  };

  const total = info ? info.sizeBreakdown.reduce((s, x) => s + x.bytes, 0) : 0;
  const yes = (b: boolean) => (b ? 'Sim' : 'Não');

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para inspecionar" hint="Fontes, imagens, tamanhos de página, anexos e o que ocupa espaço" onFiles={load} />
      <ErrorNote message={error} />
      {busy && <p className="text-sm text-slate-500">Analisando…</p>}
      {info && file && (
        <>
          <StatGrid cols={4}>
            <StatCard label="Páginas" value={info.pageCount} highlight />
            <StatCard label="Tamanho do arquivo" value={formatBytes(file.size)} />
            <StatCard label="Versão do PDF" value={info.version} />
            <StatCard label="Objetos" value={info.objectCount} />
          </StatGrid>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Documento">
              <ValueRows
                rows={[
                  ...info.metadata,
                  ['Protegido por senha', yes(info.encrypted)],
                  ['Otimizado para web', yes(info.linearized)],
                  ['Acessível (tagged)', yes(info.tagged)],
                  ['Sumário (marcadores)', yes(info.hasOutlines)],
                  ['Campos de formulário', String(info.formFields)],
                  ['Contém JavaScript', info.hasJavaScript ? 'Sim (atenção)' : 'Não'],
                  ['Metadados XMP', yes(info.hasXmp)],
                  ['Páginas giradas', String(info.rotatedPages)],
                ]}
              />
            </Panel>
            <Panel title="O que ocupa espaço">
              {total === 0 ? (
                <p className="text-sm text-slate-500">Sem fluxos de dados para medir.</p>
              ) : (
                <div className="space-y-2">
                  {info.sizeBreakdown
                    .filter((x) => x.bytes > 0)
                    .map((x) => (
                      <div key={x.label}>
                        <div className="flex justify-between text-sm">
                          <span>{x.label}</span>
                          <span className="tabular-nums">
                            {formatBytes(x.bytes)} · {Math.round((x.bytes / total) * 100)}%
                          </span>
                        </div>
                        <div className="h-2 rounded bg-slate-200 dark:bg-slate-700">
                          <div className="h-2 rounded bg-ink dark:bg-lime" style={{ width: `${(x.bytes / total) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                  <p className="pt-1 text-xs text-slate-500">Imagens grandes costumam ser o motivo de PDFs pesados: use “Comprimir PDF”.</p>
                </div>
              )}
            </Panel>
          </div>
          <Panel title="Tamanhos de página">
            <DataTable
              headers={['Formato', 'Pontos', 'Milímetros', 'Páginas']}
              rows={info.pageSizes.map((s) => [s.name ?? 'Personalizado', `${s.width.toFixed(0)} × ${s.height.toFixed(0)}`, `${ptToMm(s.width).toFixed(0)} × ${ptToMm(s.height).toFixed(0)} mm`, compactPageList(s.pages)])}
            />
          </Panel>
          <Panel title={`Fontes (${info.fonts.length})`}>
            {info.fonts.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhuma fonte: o PDF provavelmente é só imagem (escaneado).</p>
            ) : (
              <DataTable headers={['Fonte', 'Tipo', 'Incorporada', 'Subconjunto']} rows={info.fonts.map((f) => [f.name, f.type, yes(f.embedded), yes(f.subset)])} />
            )}
          </Panel>
          <Panel title={`Imagens (${info.images.length})`}>
            {info.images.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhuma imagem.</p>
            ) : (
              <DataTable headers={['Dimensões', 'Cor', 'Bits', 'Compressão', 'Tamanho']} rows={info.images.map((i) => [`${i.width} × ${i.height}`, i.colorSpace, i.bits, i.filter || '—', formatBytes(i.bytes)])} />
            )}
          </Panel>
          {info.attachments.length > 0 && (
            <Panel title={`Anexos (${info.attachments.length})`}>
              <DataTable headers={['Arquivo', 'Tamanho', 'Descrição']} rows={info.attachments.map((a) => [a.name, a.size == null ? '—' : formatBytes(a.size), a.description || '—'])} />
            </Panel>
          )}
          {info.colorSpaces.length > 0 && <p className="text-sm text-slate-600 dark:text-slate-300">Espaços de cor: {info.colorSpaces.join(', ')}</p>}
          <button type="button" className="text-sm underline" onClick={() => downloadTextFile(JSON.stringify({ arquivo: file.name, bytes: file.size, ...info }, null, 2), `${stripExtension(file.name)}-relatorio.json`, 'application/json')}>
            Baixar relatório em JSON
          </button>
        </>
      )}
    </div>
  );
}
