import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, Download, FileLock2, Lock, Unlock } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import {
  DEFAULT_PBKDF2_ITERATIONS,
  decryptBytes,
  decryptText,
  encryptBytes,
  encryptText,
  inspectEncryptedHeader,
  type EncryptedHeaderInfo,
} from '../../utils/security';

type TargetMode = 'file' | 'text';
type OperationMode = 'encrypt' | 'decrypt';

export default function FileEncryption() {
  const [targetMode, setTargetMode] = useState<TargetMode>('file');
  const [operation, setOperation] = useState<OperationMode>('encrypt');
  const [password, setPassword] = useState('');
  const [iterations, setIterations] = useState(DEFAULT_PBKDF2_ITERATIONS);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    bytes: Uint8Array<ArrayBuffer>;
    headerInfo: EncryptedHeaderInfo | null;
  } | null>(null);
  const [textInput, setTextInput] = useState('');
  const [textOutput, setTextOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setError(null);
    setStatusMsg(null);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const headerInfo = inspectEncryptedHeader(bytes);
      setSelectedFile({ name: file.name, bytes, headerInfo });
      if (headerInfo.valid && file.name.endsWith('.ltke')) {
        setOperation('decrypt');
      }
    } catch {
      setError('Não foi possível ler o arquivo selecionado.');
    }
  };

  const handleRunFile = async () => {
    if (!selectedFile) {
      setError('Selecione um arquivo primeiro.');
      return;
    }
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      if (operation === 'encrypt') {
        const encrypted = await encryptBytes(selectedFile.bytes, password, iterations);
        const blob = new Blob([encrypted.slice()], { type: 'application/octet-stream' });
        downloadBlob(blob, `${selectedFile.name}.ltke`);
        setStatusMsg(
          `Arquivo criptografado com sucesso (${formatBytes(encrypted.byteLength)}, PBKDF2 ${iterations.toLocaleString('pt-BR')} iterações + AES-256-GCM).`,
        );
      } else {
        const decrypted = await decryptBytes(selectedFile.bytes, password);
        const outName = selectedFile.name.endsWith('.ltke')
          ? selectedFile.name.slice(0, -5) || `${stripExtension(selectedFile.name)}.bin`
          : `decifrado-${selectedFile.name}`;
        const blob = new Blob([decrypted.slice()], { type: 'application/octet-stream' });
        downloadBlob(blob, outName);
        setStatusMsg(`Arquivo descriptografado com sucesso (${formatBytes(decrypted.byteLength)}).`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha na operação criptográfica.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunText = async () => {
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      if (operation === 'encrypt') {
        const res = await encryptText(textInput, password, iterations);
        setTextOutput(res);
        setStatusMsg('Texto criptografado em Base64 (formato LTKE v1).');
      } else {
        const res = await decryptText(textInput, password);
        setTextOutput(res);
        setStatusMsg('Texto descriptografado com autenticação AES-GCM válida.');
      }
    } catch (err: unknown) {
      setTextOutput('');
      setError(err instanceof Error ? err.message : 'Falha ao processar texto.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!textOutput) return;
    try {
      await navigator.clipboard.writeText(textOutput);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError('Não foi possível copiar o resultado.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div
          role="tablist"
          aria-label="Tipo de entrada para criptografia"
          className="inline-flex flex-wrap gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={targetMode === 'file'}
            onClick={() => {
              setTargetMode('file');
              setError(null);
              setStatusMsg(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              targetMode === 'file'
                ? 'nb-btn bg-lime text-ink'
                : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            Arquivo (.ltke)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={targetMode === 'text'}
            onClick={() => {
              setTargetMode('text');
              setError(null);
              setStatusMsg(null);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              targetMode === 'text'
                ? 'nb-btn bg-lime text-ink'
                : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            Texto / Mensagem
          </button>
        </div>

        <div className="inline-flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={operation === 'encrypt'}
            onClick={() => {
              setOperation('encrypt');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              operation === 'encrypt'
                ? 'nb-btn bg-lime text-ink'
                : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            Criptografar
          </button>
          <button
            type="button"
            aria-pressed={operation === 'decrypt'}
            onClick={() => {
              setOperation('decrypt');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              operation === 'decrypt'
                ? 'nb-btn bg-lime text-ink'
                : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            <Unlock className="h-3.5 w-3.5" />
            Descriptografar
          </button>
        </div>
      </div>

      {/* Senha e parâmetros */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="enc-password"
              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Senha / Chave Secreta (PBKDF2-SHA256)
            </label>
            <input
              id="enc-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Digite uma senha forte..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {operation === 'encrypt' && (
            <div>
              <label
                htmlFor="enc-iterations"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Iterações PBKDF2
              </label>
              <select
                id="enc-iterations"
                value={iterations}
                onChange={(e) => setIterations(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value={100_000}>100.000 (Rápido)</option>
                <option value={310_000}>310.000 (Recomendado OWASP)</option>
                <option value={600_000}>600.000 (Alta resistência)</option>
              </select>
            </div>
          )}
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
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {targetMode === 'file' ? (
        <div className="space-y-3">
          <DropZone
            multiple={false}
            label={
              operation === 'encrypt'
                ? 'Arraste qualquer arquivo para criptografar com AES-256-GCM'
                : 'Arraste um arquivo .ltke para descriptografar'
            }
            onFiles={handleFiles}
          />

          {selectedFile && (
            <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <FileLock2 className="h-5 w-5 text-indigo-500" />
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatBytes(selectedFile.bytes.byteLength)}
                      {selectedFile.headerInfo?.valid
                        ? ` · Cabeçalho LTKE v${selectedFile.headerInfo.version} (${selectedFile.headerInfo.iterations?.toLocaleString('pt-BR')} iterações)`
                        : ' · Arquivo comum (não criptografado)'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRunFile}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  {busy
                    ? 'Processando...'
                    : operation === 'encrypt'
                      ? 'Criptografar e baixar .ltke'
                      : 'Descriptografar e baixar'}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="enc-text-in"
                className="text-sm font-semibold text-slate-800 dark:text-slate-100"
              >
                {operation === 'encrypt' ? 'Texto em claro' : 'Payload Base64 (LTKE)'}
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={handleRunText}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {operation === 'encrypt' ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {busy ? 'Processando...' : operation === 'encrypt' ? 'Criptografar' : 'Descriptografar'}
              </button>
            </div>
            <textarea
              id="enc-text-in"
              rows={8}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                operation === 'encrypt'
                  ? 'Digite o texto confidencial...'
                  : 'Cole o texto criptografado em Base64...'
              }
              className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Resultado</h2>
              <button
                type="button"
                disabled={!textOutput}
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado!' : 'Copiar'}
              </button>
            </div>
            <textarea
              aria-label="Resultado criptográfico"
              readOnly
              rows={8}
              value={textOutput}
              className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}
