import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  Download,
  FileArchive,
  FolderOpen,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import {
  createZip,
  extractZipEntries,
  inspectZip,
  type ZipInspectionResult,
} from '../../utils/files';

type ZipTab = 'inspect' | 'create';

interface StagedItem {
  id: string;
  path: string;
  size: number;
  file: File;
}

export default function ZipManager() {
  const [tab, setTab] = useState<ZipTab>('inspect');

  // Inspect / Extract state
  const [zipFilename, setZipFilename] = useState('');
  const [zipBytes, setZipBytes] = useState<Uint8Array | null>(null);
  const [inspection, setInspection] = useState<ZipInspectionResult | null>(null);
  const [selectedEntries, setSelectedEntries] = useState<Set<string>>(new Set());

  // Create state
  const [stagedItems, setStagedItems] = useState<StagedItem[]>([]);
  const [compressionLevel, setCompressionLevel] = useState(6);
  const [outputZipName, setOutputZipName] = useState('pacote-local.zip');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleInspectFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const res = await inspectZip(bytes);
      setZipFilename(file.name);
      setZipBytes(bytes);
      setInspection(res);
      setSelectedEntries(
        new Set(res.entries.filter((e) => !e.dir && !e.unsafe).map((e) => e.rawName)),
      );
    } catch {
      setError('O arquivo selecionado não é um ZIP válido ou está corrompido.');
      setInspection(null);
    } finally {
      setBusy(false);
    }
  };

  const handleExtractSelected = async (onlyRawName?: string) => {
    if (!zipBytes || !inspection) return;
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const targetSet = onlyRawName ? new Set([onlyRawName]) : selectedEntries;
      const { extracted, skippedUnsafe } = await extractZipEntries(zipBytes, targetSet);

      if (extracted.length === 0) {
        setError(
          skippedUnsafe.length > 0
            ? `Extração bloqueada por segurança (Zip-Slip): ${skippedUnsafe.join(', ')}`
            : 'Nenhum arquivo seguro selecionado para extração.',
        );
        return;
      }

      if (extracted.length === 1) {
        const entry = extracted[0]!;
        const basename = entry.safePath.split('/').pop() || 'arquivo';
        downloadBlob(new Blob([entry.data.slice()], { type: 'application/octet-stream' }), basename);
        setStatusMsg(`Extraído "${entry.safePath}" (${formatBytes(entry.size)}).`);
      } else {
        const cleanBytes = await createZip(
          extracted.map((e) => ({ path: e.safePath, data: e.data })),
          compressionLevel,
        );
        downloadBlob(
          new Blob([cleanBytes.slice()], { type: 'application/zip' }),
          `${stripExtension(zipFilename || 'arquivo')}-extraido-limpo.zip`,
        );
        setStatusMsg(
          `${extracted.length} arquivo(s) extraído(s) com segurança.${
            skippedUnsafe.length > 0
              ? ` ${skippedUnsafe.length} entrada(s) insegura(s) ignorada(s).`
              : ''
          }`,
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao extrair arquivos do ZIP.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddFilesToCreate = (files: File[]) => {
    setError(null);
    setStatusMsg(null);
    const additions: StagedItem[] = files.map((file, idx) => {
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      const path = rel && rel.trim().length > 0 ? rel : file.name;
      return {
        id: `${Date.now()}-${idx}-${path}`,
        path,
        size: file.size,
        file,
      };
    });
    setStagedItems((prev) => [...prev, ...additions]);
  };

  const handleBuildZip = async () => {
    if (stagedItems.length === 0) {
      setError('Adicione ao menos um arquivo para gerar o ZIP.');
      return;
    }
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const items = await Promise.all(
        stagedItems.map(async (item) => ({
          path: item.path,
          data: new Uint8Array(await item.file.arrayBuffer()),
        })),
      );
      const bytes = await createZip(items, compressionLevel);
      const finalName = outputZipName.trim().endsWith('.zip')
        ? outputZipName.trim()
        : `${outputZipName.trim() || 'pacote-local'}.zip`;
      downloadBlob(new Blob([bytes.slice()], { type: 'application/zip' }), finalName);
      setStatusMsg(
        `ZIP gerado com ${items.length} arquivo(s) (${formatBytes(bytes.byteLength)}, nível ${compressionLevel}).`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao compactar arquivos.');
    } finally {
      setBusy(false);
    }
  };

  const toggleEntry = (rawName: string) => {
    setSelectedEntries((prev) => {
      const next = new Set(prev);
      if (next.has(rawName)) next.delete(rawName);
      else next.add(rawName);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* Seletor de abas */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div
          role="tablist"
          aria-label="Modo do gerenciador ZIP"
          className="inline-flex flex-wrap gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'inspect'}
            onClick={() => {
              setTab('inspect');
              setError(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'inspect'
                ? 'nb-btn bg-lime text-ink'
                : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            Inspecionar & Extrair ZIP
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'create'}
            onClick={() => {
              setTab('create');
              setError(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'create'
                ? 'nb-btn bg-lime text-ink'
                : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            Criar Novo ZIP
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          <FileArchive className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {tab === 'inspect' ? (
        <div className="space-y-4">
          <DropZone
            accept=".zip,application/zip"
            multiple={false}
            label="Arraste um arquivo .zip para inspecionar e extrair"
            hint="Verifica caminhos maliciosos (Zip-Slip ../) e exibe taxas de compressão"
            onFiles={handleInspectFiles}
          />

          {inspection && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {zipFilename}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {inspection.totalFiles} arquivo(s) · Original:{' '}
                    {formatBytes(inspection.totalUncompressedSize)} · Comprimido:{' '}
                    {formatBytes(inspection.totalCompressedSize)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy || selectedEntries.size === 0}
                  onClick={() => handleExtractSelected()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Extrair selecionados ({selectedEntries.size})
                </button>
              </div>

              {inspection.unsafeCount > 0 && (
                <div
                  role="alert"
                  className="mb-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {inspection.unsafeCount} entrada(s) suspeita(s) de Zip-Slip (travessia de
                    diretório) bloqueadas automaticamente para extração.
                  </span>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2 pr-2">Sel.</th>
                      <th className="py-2 pr-3">Caminho</th>
                      <th className="py-2 pr-3 text-right">Original</th>
                      <th className="py-2 pr-3 text-right">Comprimido</th>
                      <th className="py-2 pr-3 text-right">Redução</th>
                      <th className="py-2 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {inspection.entries.map((entry) => (
                      <tr key={entry.rawName}>
                        <td className="py-2 pr-2">
                          {!entry.dir && !entry.unsafe && (
                            <input
                              type="checkbox"
                              checked={selectedEntries.has(entry.rawName)}
                              onChange={() => toggleEntry(entry.rawName)}
                              aria-label={`Selecionar ${entry.safeName}`}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                          )}
                        </td>
                        <td className="py-2 pr-3 font-mono">
                          <div className="flex items-center gap-1.5">
                            {entry.unsafe && (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                            )}
                            {entry.dir && (
                              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                            )}
                            <span
                              className={
                                entry.unsafe
                                  ? 'text-rose-600 line-through dark:text-rose-400'
                                  : 'text-slate-800 dark:text-slate-200'
                              }
                            >
                              {entry.rawName}
                            </span>
                          </div>
                          {entry.unsafe && entry.unsafeReason && (
                            <p className="text-[11px] text-rose-600 dark:text-rose-400">
                              Bloqueado: {entry.unsafeReason}
                            </p>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-400">
                          {entry.dir ? '—' : formatBytes(entry.uncompressedSize)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-400">
                          {entry.dir ? '—' : formatBytes(entry.compressedSize)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-400">
                          {entry.dir ? '—' : `${entry.compressionRatio}%`}
                        </td>
                        <td className="py-2 text-right">
                          {!entry.dir && !entry.unsafe && (
                            <button
                              type="button"
                              onClick={() => handleExtractSelected(entry.rawName)}
                              className="rounded px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
                            >
                              Baixar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <DropZone
            multiple
            label="Arraste vários arquivos para empacotar em um arquivo .zip"
            hint="Preserva caminhos relativos quando enviados em pasta"
            onFiles={handleAddFilesToCreate}
          />

          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="zip-out-name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nome do arquivo .zip
                </label>
                <input
                  id="zip-out-name"
                  type="text"
                  value={outputZipName}
                  onChange={(e) => setOutputZipName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="zip-level" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nível de compressão ({compressionLevel})
                </label>
                <input
                  id="zip-level"
                  type="range"
                  min={0}
                  max={9}
                  value={compressionLevel}
                  onChange={(e) => setCompressionLevel(Number(e.target.value))}
                  className="w-full cursor-pointer accent-indigo-600"
                />
              </div>
              <div className="flex items-end justify-end gap-2">
                <button
                  type="button"
                  disabled={stagedItems.length === 0}
                  onClick={() => setStagedItems([])}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Limpar
                </button>
                <button
                  type="button"
                  disabled={busy || stagedItems.length === 0}
                  onClick={handleBuildZip}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Archive className="h-3.5 w-3.5" />
                  {busy ? 'Gerando...' : 'Gerar e baixar ZIP'}
                </button>
              </div>
            </div>

            {stagedItems.length > 0 && (
              <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {stagedItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <input
                      type="text"
                      aria-label="Caminho no ZIP"
                      value={item.path}
                      onChange={(e) =>
                        setStagedItems((prev) =>
                          prev.map((p) => (p.id === item.id ? { ...p, path: e.target.value } : p)),
                        )
                      }
                      className="flex-1 rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-slate-800 focus:border-indigo-400 focus:bg-slate-50 dark:text-slate-200 dark:focus:bg-slate-800"
                    />
                    <span className="shrink-0 tabular-nums text-slate-500">
                      {formatBytes(item.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setStagedItems((prev) => prev.filter((p) => p.id !== item.id))}
                      className="text-rose-600 hover:underline"
                    >
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
