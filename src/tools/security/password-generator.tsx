import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, KeyRound, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  generatePassphrase,
  generatePassword,
  type CrackTimeEstimate,
  type GeneratedPassphraseResult,
  type GeneratedPasswordResult,
  type PasswordStrength,
} from '../../utils/security';

type GeneratorMode = 'password' | 'passphrase';

const STRENGTH_BADGE: Record<PasswordStrength, { label: string; cls: string }> = {
  'muito-fraca': {
    label: 'Muito fraca',
    cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  },
  fraca: {
    label: 'Fraca',
    cls: 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
  },
  razoavel: {
    label: 'Razoável',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
  },
  forte: {
    label: 'Forte',
    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  'muito-forte': {
    label: 'Muito forte',
    cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
};

export default function PasswordGenerator() {
  const [mode, setMode] = useState<GeneratorMode>('password');
  // Password options
  const [length, setLength] = useState(18);
  const [uppercase, setUppercase] = useState(true);
  const [lowercase, setLowercase] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(false);
  const [excludedChars, setExcludedChars] = useState('');
  const [batchCount, setBatchCount] = useState(1);

  // Passphrase options
  const [wordCount, setWordCount] = useState(5);
  const [separator, setSeparator] = useState<'-' | ' ' | '_' | '.' | ''>('-');
  const [capitalize, setCapitalize] = useState(true);
  const [includeNumber, setIncludeNumber] = useState(true);

  const [passwordResults, setPasswordResults] = useState<GeneratedPasswordResult[]>([]);
  const [passphraseResults, setPassphraseResults] = useState<GeneratedPassphraseResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const regenerate = useCallback(() => {
    try {
      setError(null);
      const count = Math.max(1, Math.min(20, Math.trunc(batchCount)));
      if (mode === 'password') {
        const list: GeneratedPasswordResult[] = [];
        for (let i = 0; i < count; i++) {
          list.push(
            generatePassword({
              length,
              uppercase,
              lowercase,
              numbers,
              symbols,
              excludeAmbiguous,
              excludedChars,
              requireEachSelected: true,
            }),
          );
        }
        setPasswordResults(list);
      } else {
        const list: GeneratedPassphraseResult[] = [];
        for (let i = 0; i < count; i++) {
          list.push(
            generatePassphrase({
              wordCount,
              separator,
              capitalize,
              includeNumber,
            }),
          );
        }
        setPassphraseResults(list);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar senha.');
    }
  }, [
    batchCount,
    capitalize,
    excludeAmbiguous,
    excludedChars,
    includeNumber,
    length,
    lowercase,
    mode,
    numbers,
    separator,
    symbols,
    uppercase,
    wordCount,
  ]);

  useEffect(() => {
    regenerate();
  }, [regenerate]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(key);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopiedIdx(null), 1600);
    } catch {
      setError('Não foi possível copiar para a área de transferência.');
    }
  };

  const primaryOutput =
    mode === 'password' ? passwordResults[0]?.password ?? '' : passphraseResults[0]?.passphrase ?? '';
  const primaryCrack: CrackTimeEstimate | undefined =
    mode === 'password' ? passwordResults[0]?.crackTime : passphraseResults[0]?.crackTime;
  const primaryShannon =
    mode === 'password'
      ? passwordResults[0]?.shannonEntropyBits ?? 0
      : passphraseResults[0]?.shannonEntropyBits ?? 0;
  const primaryPool =
    mode === 'password' ? passwordResults[0]?.poolSize ?? 0 : passphraseResults[0]?.poolSize ?? 0;

  return (
    <div className="space-y-4">
      {/* Seletor de modo */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div
          role="tablist"
          aria-label="Modo do gerador de senhas"
          className="inline-flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'password'}
            onClick={() => setMode('password')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'password'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Senha Aleatória (CSPRNG)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'passphrase'}
            onClick={() => setMode('passphrase')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'passphrase'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Passphrase (Palavras)
          </button>
        </div>

        <button
          type="button"
          onClick={regenerate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Gerar nova
        </button>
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

      {/* Resultado Principal */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {mode === 'password' ? 'Senha Gerada' : 'Passphrase Gerada'}
            </h2>
          </div>
          {primaryCrack && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STRENGTH_BADGE[primaryCrack.strength].cls}`}
            >
              {STRENGTH_BADGE[primaryCrack.strength].label}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950 sm:flex-row sm:items-center sm:justify-between">
          <code className="break-all font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 sm:text-base">
            {primaryOutput || 'Gerando...'}
          </code>
          <button
            type="button"
            disabled={!primaryOutput}
            onClick={() => handleCopy(primaryOutput, 'primary')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {copiedIdx === 'primary' ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedIdx === 'primary' ? 'Copiado!' : 'Copiar'}
          </button>
        </div>

        {primaryCrack && (
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-slate-500 dark:text-slate-400">Entropia (Pool)</p>
              <p className="mt-0.5 font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {primaryCrack.entropyBits} bits
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-slate-500 dark:text-slate-400">Entropia (Shannon)</p>
              <p className="mt-0.5 font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {primaryShannon} bits
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-slate-500 dark:text-slate-400">Espaço de Busca</p>
              <p className="mt-0.5 font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {primaryPool} {mode === 'password' ? 'chars' : 'palavras'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-slate-500 dark:text-slate-400">Tempo p/ Quebra (10G/s)</p>
              <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                {primaryCrack.label}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Opções */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
          Configurações
        </h2>

        {mode === 'password' ? (
          <div className="space-y-4">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <label htmlFor="pw-length" className="font-medium text-slate-700 dark:text-slate-300">
                  Comprimento: <span className="font-semibold tabular-nums">{length}</span> caracteres
                </label>
                <span className="text-slate-500 dark:text-slate-400">4 – 128</span>
              </div>
              <input
                id="pw-length"
                type="range"
                min={4}
                max={128}
                value={length}
                onChange={(e) => setLength(Number(e.target.value))}
                className="w-full cursor-pointer accent-indigo-600"
              />
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700">
                <input
                  type="checkbox"
                  checked={uppercase}
                  onChange={(e) => setUppercase(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Maiúsculas (A-Z)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700">
                <input
                  type="checkbox"
                  checked={lowercase}
                  onChange={(e) => setLowercase(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Minúsculas (a-z)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700">
                <input
                  type="checkbox"
                  checked={numbers}
                  onChange={(e) => setNumbers(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Números (0-9)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700">
                <input
                  type="checkbox"
                  checked={symbols}
                  onChange={(e) => setSymbols(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Símbolos (!@#$...)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700">
                <input
                  type="checkbox"
                  checked={excludeAmbiguous}
                  onChange={(e) => setExcludeAmbiguous(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Evitar ambíguos (0Ool1I|)</span>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pw-exclude"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Excluir caracteres específicos
                </label>
                <input
                  id="pw-exclude"
                  type="text"
                  value={excludedChars}
                  onChange={(e) => setExcludedChars(e.target.value)}
                  placeholder="Ex: {}[]/\\"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="pw-batch"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Quantidade em lote (1–20)
                </label>
                <input
                  id="pw-batch"
                  type="number"
                  min={1}
                  max={20}
                  value={batchCount}
                  onChange={(e) => setBatchCount(Number(e.target.value) || 1)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="pp-words"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Palavras ({wordCount})
              </label>
              <input
                id="pp-words"
                type="range"
                min={3}
                max={12}
                value={wordCount}
                onChange={(e) => setWordCount(Number(e.target.value))}
                className="w-full cursor-pointer accent-indigo-600"
              />
            </div>

            <div>
              <label
                htmlFor="pp-sep"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Separador
              </label>
              <select
                id="pp-sep"
                value={separator}
                onChange={(e) => setSeparator(e.target.value as '-' | ' ' | '_' | '.' | '')}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="-">Hífen (-)</option>
                <option value=" ">Espaço ( )</option>
                <option value="_">Underscore (_)</option>
                <option value=".">Ponto (.)</option>
                <option value="">Sem separador</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="pp-batch"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Lote (1–20)
              </label>
              <input
                id="pp-batch"
                type="number"
                min={1}
                max={20}
                value={batchCount}
                onChange={(e) => setBatchCount(Number(e.target.value) || 1)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-col justify-center gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={capitalize}
                  onChange={(e) => setCapitalize(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Inicial maiúscula</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={includeNumber}
                  onChange={(e) => setIncludeNumber(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Incluir número</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Lista em Lote */}
      {((mode === 'password' && passwordResults.length > 1) ||
        (mode === 'passphrase' && passphraseResults.length > 1)) && (
        <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Lote Gerado
            </h2>
            <button
              type="button"
              onClick={() => {
                const all =
                  mode === 'password'
                    ? passwordResults.map((r) => r.password).join('\n')
                    : passphraseResults.map((r) => r.passphrase).join('\n');
                handleCopy(all, 'batch-all');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {copiedIdx === 'batch-all' ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedIdx === 'batch-all' ? 'Copiadas!' : 'Copiar todas'}
            </button>
          </div>
          <div className="space-y-1.5">
            {(mode === 'password'
              ? passwordResults.map((r) => r.password)
              : passphraseResults.map((r) => r.passphrase)
            ).map((item, idx) => (
              <div
                key={`${idx}-${item}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950"
              >
                <code className="break-all font-mono text-xs text-slate-800 dark:text-slate-200">
                  {item}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(item, `item-${idx}`)}
                  className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-xs text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
                >
                  {copiedIdx === `item-${idx}` ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <ShieldCheck className="h-4 w-4 text-emerald-500" />
        <span>
          Geração via <code className="font-mono">crypto.getRandomValues</code> com amostragem por
          rejeição (zero viés de módulo) e lista offline de palavras.
        </span>
      </div>
    </div>
  );
}
