import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  FileArchive,
  FileText,
  Hash,
  Image as ImageIcon,
  Sparkles,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import type { ToolCategory } from '../../registry/types';
import { computeHash, isWebCryptoAvailable } from '../../utils/data';
import { formatBytes } from '../../utils/file';
import {
  classifyFileForRouting,
  inspectZip,
  recommendToolsForFile,
  type ToolMetadata,
  type UniversalFileClassification,
  type ZipInspectionResult,
} from '../../utils/files';
import { setPendingFiles } from '../../utils/drop-router';

interface UniversalDropProps {
  onSelectTool?: (id: string) => void;
}

const FALLBACK_TOOLS: ToolMetadata[] = [
  { id: 'image-convert', name: 'Conversor de Imagens', description: 'Converta PNG, JPEG, WebP e SVG.', category: 'images', keywords: ['png', 'jpg', 'webp', 'svg'] },
  { id: 'image-compress', name: 'Compressor de Imagens', description: 'Reduza tamanho de imagens.', category: 'images', keywords: ['comprimir', 'jpg', 'webp'] },
  { id: 'pdf-merge', name: 'Juntar PDFs', description: 'Combine arquivos PDF.', category: 'pdf', keywords: ['pdf'] },
  { id: 'pdf-split', name: 'Dividir / Extrair PDF', description: 'Separe páginas de um PDF.', category: 'pdf', keywords: ['pdf'] },
  { id: 'zip-manager', name: 'Gerenciador ZIP', description: 'Crie, inspecione e extraia arquivos ZIP.', category: 'files', keywords: ['zip'] },
  { id: 'file-type-checker', name: 'Inspetor de Tipo de Arquivo', description: 'Verifique magic bytes e hex.', category: 'files', keywords: ['magic', 'mime'] },
  { id: 'hash-generator', name: 'Gerador de Hash (Web Crypto)', description: 'SHA-1, SHA-256, SHA-384, SHA-512.', category: 'data', keywords: ['hash', 'sha256'] },
  { id: 'json-yaml-formatter', name: 'Formatador JSON / YAML', description: 'Formate e valide JSON/YAML.', category: 'data', keywords: ['json', 'yaml'] },
  { id: 'csv-json-converter', name: 'Conversor CSV ↔ JSON', description: 'Converta CSV e JSON.', category: 'data', keywords: ['csv', 'json'] },
];

export default function UniversalDrop({ onSelectTool }: UniversalDropProps = {}) {
  const [toolsCatalog, setToolsCatalog] = useState<ToolMetadata[]>(FALLBACK_TOOLS);
  const [categoriesMap, setCategoriesMap] = useState<Map<string, string>>(new Map());
  const [classification, setClassification] = useState<UniversalFileClassification | null>(null);
  const [sha256, setSha256] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<{ url: string; width?: number; height?: number } | null>(null);
  const [textSnippet, setTextSnippet] = useState<string | null>(null);
  const [zipSummary, setZipSummary] = useState<ZipInspectionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const objectUrlsRef = useRef<Set<string>>(new Set());
  const fileRef = useRef<File | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    import('../../registry/tools')
      .then((mod) => {
        if (!active) return;
        setToolsCatalog(
          mod.TOOLS.map((t) => ({
            id: t.id,
            name: t.name,
            description: t.description,
            category: t.category,
            keywords: t.keywords,
          })),
        );
        const catMap = new Map<string, string>();
        for (const c of mod.CATEGORIES as ToolCategory[]) {
          catMap.set(c.id, c.label);
        }
        setCategoriesMap(catMap);
      })
      .catch(() => {
        // Keeps fallback metadata if registry import fails
      });
    return () => {
      active = false;
      for (const u of objectUrlsRef.current) {
        if (typeof URL !== 'undefined') URL.revokeObjectURL(u);
      }
      objectUrlsRef.current.clear();
      if (timerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const clearPreviews = () => {
    for (const u of objectUrlsRef.current) {
      if (typeof URL !== 'undefined') URL.revokeObjectURL(u);
    }
    objectUrlsRef.current.clear();
    setImagePreview(null);
    setTextSnippet(null);
    setZipSummary(null);
    setSha256(null);
  };

  const handleFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    fileRef.current = file;
    setError(null);
    clearPreviews();

    try {
      const fullBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(fullBuf);
      const cls = classifyFileForRouting(bytes, file.name, file.type);
      setClassification(cls);

      if (isWebCryptoAvailable()) {
        computeHash(fullBuf, 'SHA-256')
          .then((h) => setSha256(h))
          .catch(() => setSha256(null));
      }

      if (cls.signature.kind === 'image' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const blob = new Blob([bytes.slice()], { type: cls.signature.mime });
        const url = URL.createObjectURL(blob);
        objectUrlsRef.current.add(url);
        setImagePreview({ url });
      } else if (cls.signature.kind === 'text') {
        const slice = bytes.subarray(0, Math.min(bytes.byteLength, 4096));
        setTextSnippet(new TextDecoder('utf-8', { fatal: false }).decode(slice));
      } else if (cls.signature.id === 'zip' || cls.signature.id === 'docx' || cls.signature.id === 'xlsx' || cls.signature.id === 'pptx') {
        inspectZip(bytes)
          .then((z) => setZipSummary(z))
          .catch(() => setZipSummary(null));
      }
    } catch {
      setError('Não foi possível analisar o arquivo selecionado.');
    }
  };

  const recommendations = useMemo(() => {
    if (!classification) return [];
    return recommendToolsForFile(classification, toolsCatalog);
  }, [classification, toolsCatalog]);

  const handleSelectRecommended = (toolId: string) => {
    // A ferramenta escolhida abre já com o arquivo carregado, quando aceita esse tipo.
    if (fileRef.current) setPendingFiles([fileRef.current]);
    onSelectTool?.(toolId);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('local-toolkit:select-tool', { detail: { toolId } }));
    }
  };

  const copyNameForSearch = async (value: string, key: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      <DropZone
        multiple={false}
        label="Solte qualquer arquivo aqui para inspeção rápida e recomendação de ferramentas"
        hint="Detecta magic bytes, calcula SHA-256, gera preview instantâneo e lista as melhores ferramentas do catálogo"
        onFiles={handleFiles}
      />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {classification && (
        <div className="space-y-4">
          {/* Resumo + Preview rápido */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {classification.filename}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {formatBytes(classification.byteLength)} · {classification.signature.label} (
                  <code className="font-mono">{classification.signature.mime}</code>)
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  classification.mismatch.severity === 'ok'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                }`}
              >
                {classification.mismatch.status === 'match'
                  ? 'Extensão verificada'
                  : 'Verificar extensão/MIME'}
              </span>
            </div>

            {sha256 && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex min-w-0 items-center gap-2">
                  <Hash className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  <code className="truncate font-mono text-xs text-slate-700 dark:text-slate-300">
                    SHA-256: {sha256}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => copyNameForSearch(sha256, 'sha256')}
                  className="shrink-0 text-xs font-medium text-indigo-600 dark:text-indigo-400"
                >
                  {copiedKey === 'sha256' ? 'Copiado!' : 'Copiar'}
                </button>
              </div>
            )}

            {imagePreview && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <ImageIcon className="h-3.5 w-3.5 text-indigo-500" />
                  <span>
                    Pré-visualização rápida
                    {imagePreview.width && imagePreview.height
                      ? ` (${imagePreview.width} × ${imagePreview.height} px)`
                      : ''}
                  </span>
                </div>
                <img
                  src={imagePreview.url}
                  alt={classification.filename}
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    setImagePreview((prev) =>
                      prev ? { ...prev, width: img.naturalWidth, height: img.naturalHeight } : prev,
                    );
                  }}
                  className="max-h-56 rounded border border-slate-200 object-contain dark:border-slate-700"
                />
              </div>
            )}

            {textSnippet !== null && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <FileText className="h-3.5 w-3.5 text-indigo-500" />
                  <span>Trecho inicial (UTF-8)</span>
                </div>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] text-slate-800 dark:text-slate-200">
                  {textSnippet}
                </pre>
              </div>
            )}

            {zipSummary && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <FileArchive className="h-3.5 w-3.5 text-indigo-500" />
                  <span>
                    Conteúdo do contêiner ({zipSummary.totalFiles} arquivo(s),{' '}
                    {formatBytes(zipSummary.totalUncompressedSize)})
                  </span>
                </div>
                <ul className="max-h-36 space-y-1 overflow-auto font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  {zipSummary.entries.slice(0, 12).map((entry) => (
                    <li key={entry.rawName} className="truncate">
                      {entry.dir ? '📁 ' : '📄 '}
                      {entry.safeName}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Ferramentas Recomendadas */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Ferramentas Recomendadas ({recommendations.length})
                </h2>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                O arquivo já vai carregado para a ferramenta escolhida
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {recommendations.map(({ tool, reason }) => {
                const catLabel = categoriesMap.get(tool.category) ?? tool.category;
                const isCopied = copiedKey === tool.id;
                return (
                  <div
                    key={tool.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div>
                      <span className="inline-block rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {catLabel}
                      </span>
                      <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {tool.name}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {tool.description}
                      </p>
                      <p className="mt-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                        {reason}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectRecommended(tool.id)}
                      className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          Abrindo…
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Abrir ferramenta
                          <ArrowRight className="h-3 w-3" />
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
