import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  FileText,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import {
  base64ToBytes,
  bytesToBase64,
  decodeBase64Utf8,
  decodeUrlValue,
  encodeBase64Utf8,
  encodeUrlValue,
  stripDataUrlPrefix,
  type UrlEncodeMode,
} from '../../utils/data';
import { locale, pick } from '../../i18n';

type ActiveTab = 'base64-text' | 'base64-file' | 'url';
type Operation = 'encode' | 'decode';

const SAMPLE_BASE64_TEXT_PT = 'Olá, Local Toolkit! 🚀 Codificação UTF-8 & ação.';
const SAMPLE_URL_PT = `${'https'}://exemplo.local/busca?q=olá mundo&filtro=café+expresso&tag=pt-BR`;

interface LoadedBinaryFile {
  name: string;
  size: number;
  mime: string;
  bytes: Uint8Array<ArrayBuffer>;
}

export default function Base64UrlTool() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('base64-text');
  const [operation, setOperation] = useState<Operation>('encode');
  const [urlSafeBase64, setUrlSafeBase64] = useState<boolean>(false);
  const [includeDataUrl, setIncludeDataUrl] = useState<boolean>(false);
  const [urlMode, setUrlMode] = useState<UrlEncodeMode>('component');
  const [textInput, setTextInput] = useState<string>('');
  const [fileInputBase64, setFileInputBase64] = useState<string>('');
  const [decodeFilename, setDecodeFilename] = useState<string>('arquivo-decodificado.bin');
  const [loadedFile, setLoadedFile] = useState<LoadedBinaryFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const textResult = useMemo<{
    idle: boolean;
    ok: boolean;
    output: string;
    error?: string;
  }>(() => {
    if (activeTab === 'base64-file') {
      return { idle: true, ok: false, output: '' };
    }
    if (textInput.length === 0) {
      return { idle: true, ok: false, output: '' };
    }
    try {
      if (activeTab === 'base64-text') {
        const output =
          operation === 'encode'
            ? encodeBase64Utf8(textInput, urlSafeBase64)
            : decodeBase64Utf8(textInput);
        return { idle: false, ok: true, output };
      }
      const output =
        operation === 'encode'
          ? encodeUrlValue(textInput, urlMode)
          : decodeUrlValue(textInput, urlMode);
      return { idle: false, ok: true, output };
    } catch (err: unknown) {
      return {
        idle: false,
        ok: false,
        output: '',
        error: err instanceof Error ? err.message : 'Falha ao processar entrada.',
      };
    }
  }, [activeTab, operation, textInput, urlMode, urlSafeBase64]);

  const encodedFileBase64 = useMemo<string>(() => {
    if (!loadedFile) return '';
    const raw = bytesToBase64(loadedFile.bytes, urlSafeBase64 && !includeDataUrl);
    if (includeDataUrl) {
      const mime = loadedFile.mime || 'application/octet-stream';
      return `data:${mime};base64,${raw}`;
    }
    return raw;
  }, [includeDataUrl, loadedFile, urlSafeBase64]);

  const decodedFileResult = useMemo<{
    idle: boolean;
    ok: boolean;
    bytes: Uint8Array<ArrayBuffer> | null;
    mimeType?: string;
    error?: string;
  }>(() => {
    if (fileInputBase64.trim() === '') {
      return { idle: true, ok: false, bytes: null };
    }
    try {
      const { base64, mimeType } = stripDataUrlPrefix(fileInputBase64);
      const bytes = base64ToBytes(base64);
      return { idle: false, ok: true, bytes, mimeType };
    } catch (err: unknown) {
      return {
        idle: false,
        ok: false,
        bytes: null,
        error: err instanceof Error ? err.message : 'Base64 inválido.',
      };
    }
  }, [fileInputBase64]);

  const triggerCopy = async (content: string) => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setFileError('Não foi possível copiar para a área de transferência.');
    }
  };

  const handleFileUpload = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setFileError(null);
    try {
      const buffer = await file.arrayBuffer();
      setLoadedFile({
        name: file.name,
        size: file.size,
        mime: file.type || 'application/octet-stream',
        bytes: new Uint8Array(buffer),
      });
    } catch (err: unknown) {
      setFileError(err instanceof Error ? err.message : 'Erro ao ler arquivo.');
    }
  };

  const handleSwapText = () => {
    if (!textResult.ok || !textResult.output) return;
    setTextInput(textResult.output);
    setOperation((prev) => (prev === 'encode' ? 'decode' : 'encode'));
  };

  const handleDownloadTextOutput = () => {
    if (!textResult.ok || !textResult.output) return;
    const suffix = activeTab === 'url' ? 'url' : 'base64';
    downloadBlob(
      new Blob([textResult.output], { type: 'text/plain;charset=utf-8' }),
      `${suffix}-${operation}.txt`,
    );
  };

  const handleDownloadEncodedFileTxt = () => {
    if (!encodedFileBase64 || !loadedFile) return;
    const baseName = stripExtension(loadedFile.name);
    downloadBlob(
      new Blob([encodedFileBase64], { type: 'text/plain;charset=utf-8' }),
      `${baseName}.base64.txt`,
    );
  };

  const handleDownloadDecodedBinary = () => {
    if (!decodedFileResult.ok || !decodedFileResult.bytes) return;
    const filename = decodeFilename.trim() || 'arquivo-decodificado.bin';
    const blob = new Blob([decodedFileResult.bytes], {
      type: decodedFileResult.mimeType ?? 'application/octet-stream',
    });
    downloadBlob(blob, filename);
  };

  const handleLoadSample = () => {
    const SAMPLE_BASE64_TEXT = pick(SAMPLE_BASE64_TEXT_PT, 'Hello, Local Toolkit! 🚀 UTF-8 encoding & café.');
    const SAMPLE_URL = pick(SAMPLE_URL_PT, `${'https'}://example.local/search?q=hello world&filter=café+latte&tag=en-US`);
    setFileError(null);
    if (activeTab === 'base64-text') {
      setTextInput(
        operation === 'encode' ? SAMPLE_BASE64_TEXT : encodeBase64Utf8(SAMPLE_BASE64_TEXT, urlSafeBase64),
      );
    } else if (activeTab === 'url') {
      setTextInput(operation === 'encode' ? SAMPLE_URL : encodeUrlValue(SAMPLE_URL, urlMode));
    } else {
      setOperation('decode');
      setFileInputBase64('data:text/plain;base64,T2zDoSwgTG9jYWwgVG9vbGtpdCEg8J+agA==');
      setDecodeFilename(pick('exemplo.txt', 'example.txt'));
    }
  };

  const handleClear = () => {
    setFileError(null);
    if (activeTab === 'base64-file') {
      setLoadedFile(null);
      setFileInputBase64('');
    } else {
      setTextInput('');
    }
  };

  return (
    <div className="space-y-4">
      {/* Barra superior de abas e operação */}
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Modo de codificação"
              className="inline-flex flex-wrap gap-2"
            >
              {[
                { id: 'base64-text' as const, label: 'Base64 Texto' },
                { id: 'base64-file' as const, label: 'Base64 Arquivo' },
                { id: 'url' as const, label: 'URL Encoder' },
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setFileError(null);
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'nb-btn nb-on bg-lime text-ink'
                        : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Operação"
                className="inline-flex flex-wrap gap-2"
              >
                <button
                  type="button"
                  aria-pressed={operation === 'encode'}
                  onClick={() => setOperation('encode')}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    operation === 'encode'
                      ? 'nb-btn nb-on bg-lime text-ink'
                      : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
                  }`}
                >
                  Codificar
                </button>
                <button
                  type="button"
                  aria-pressed={operation === 'decode'}
                  onClick={() => setOperation('decode')}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    operation === 'decode'
                      ? 'nb-btn nb-on bg-lime text-ink'
                      : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
                  }`}
                >
                  Decodificar
                </button>
              </div>

              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                Carregar exemplo
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpar
              </button>
            </div>
          </div>

          {/* Opções específicas da aba */}
          <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
            {activeTab === 'base64-text' && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={urlSafeBase64}
                  onChange={(e) => setUrlSafeBase64(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Base64 URL-safe (- / _ sem =)
              </label>
            )}

            {activeTab === 'base64-file' && operation === 'encode' && (
              <>
                <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeDataUrl}
                    onChange={(e) => setIncludeDataUrl(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Incluir prefixo data:...;base64,
                </label>
                {!includeDataUrl && (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={urlSafeBase64}
                      onChange={(e) => setUrlSafeBase64(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Base64 URL-safe (- / _ sem =)
                  </label>
                )}
              </>
            )}

            {activeTab === 'url' && (
              <div className="flex items-center gap-2">
                <label htmlFor="url-encode-mode" className="font-medium text-slate-600 dark:text-slate-300">
                  Modo:
                </label>
                <select
                  id="url-encode-mode"
                  value={urlMode}
                  onChange={(e) => setUrlMode(e.target.value as UrlEncodeMode)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="component">Componente (encodeURIComponent)</option>
                  <option value="full">URL completa (encodeURI)</option>
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      {fileError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{fileError}</span>
        </div>
      )}

      {/* Conteúdo por aba */}
      {activeTab === 'base64-file' ? (
        operation === 'encode' ? (
          <div className="space-y-4">
            <DropZone
              multiple={false}
              label="Arraste qualquer arquivo para converter em Base64 localmente"
              onFiles={handleFileUpload}
            />

            {loadedFile && (
              <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm">
                    <FileText className="h-4 w-4 text-indigo-500" />
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {loadedFile.name}
                    </span>
                    <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      ({formatBytes(loadedFile.size)} · {encodedFileBase64.length.toLocaleString(locale())} chars)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => triggerCopy(encodedFileBase64)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copiado!' : 'Copiar'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadEncodedFileTxt}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-indigo-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar .txt
                    </button>
                  </div>
                </div>
                <textarea
                  aria-label="Arquivo codificado em Base64"
                  value={encodedFileBase64}
                  readOnly
                  spellCheck={false}
                  rows={10}
                  className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
            <div>
              <label
                htmlFor="base64-file-decode-input"
                className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-100"
              >
                Cole o Base64 ou Data URL (data:...;base64,...)
              </label>
              <textarea
                id="base64-file-decode-input"
                value={fileInputBase64}
                onChange={(e) => setFileInputBase64(e.target.value)}
                spellCheck={false}
                rows={8}
                placeholder="Ex: data:image/png;base64,iVBORw0KGgo... ou somente o conteúdo Base64"
                className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {!decodedFileResult.idle && !decodedFileResult.ok && decodedFileResult.error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{decodedFileResult.error}</span>
              </div>
            )}

            <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label
                    htmlFor="decode-filename"
                    className="nb-label mb-1 block"
                  >
                    Nome do arquivo de saída
                  </label>
                  <input
                    id="decode-filename"
                    type="text"
                    value={decodeFilename}
                    onChange={(e) => setDecodeFilename(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                {decodedFileResult.ok && decodedFileResult.bytes && (
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-medium tabular-nums">
                      {formatBytes(decodedFileResult.bytes.byteLength)}
                    </span>
                    {decodedFileResult.mimeType ? (
                      <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 font-mono dark:bg-slate-800">
                        {decodedFileResult.mimeType}
                      </span>
                    ) : null}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleDownloadDecodedBinary}
                disabled={!decodedFileResult.ok || !decodedFileResult.bytes}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar arquivo decodificado
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-4">
          {!textResult.idle && !textResult.ok && textResult.error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{textResult.error}</span>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
              <div className="mb-2 flex items-center justify-between gap-2">
                <label
                  htmlFor="base64-url-input"
                  className="text-sm font-semibold text-slate-800 dark:text-slate-100"
                >
                  Entrada
                </label>
                <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {textInput.length} caracteres
                </span>
              </div>
              <textarea
                id="base64-url-input"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                spellCheck={false}
                rows={12}
                placeholder={
                  activeTab === 'base64-text'
                    ? operation === 'encode'
                      ? 'Digite ou cole o texto UTF-8 para codificar em Base64...'
                      : 'Cole a string Base64 para decodificar em texto UTF-8...'
                    : operation === 'encode'
                      ? 'Digite ou cole o texto ou URL para codificar...'
                      : 'Cole a URL codificada (%XX) para decodificar...'
                }
                className="w-full flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
              />
            </div>

            <div className="flex flex-col rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="base64-url-output"
                  className="text-sm font-semibold text-slate-800 dark:text-slate-100"
                >
                  Saída
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSwapText}
                    disabled={!textResult.ok || !textResult.output}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Inverter
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerCopy(textResult.output)}
                    disabled={!textResult.ok || !textResult.output}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copiado!' : 'Copiar'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTextOutput}
                    disabled={!textResult.ok || !textResult.output}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Baixar .txt
                  </button>
                </div>
              </div>
              <textarea
                id="base64-url-output"
                value={textResult.output}
                readOnly
                spellCheck={false}
                rows={12}
                placeholder="O resultado aparecerá aqui..."
                className="w-full flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
