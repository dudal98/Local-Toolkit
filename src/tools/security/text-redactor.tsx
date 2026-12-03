import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, Download, EyeOff, Trash2 } from 'lucide-react';
import { downloadBlob } from '../../utils/file';
import {
  PII_CATEGORY_LABELS,
  applyPiiRedactions,
  detectPii,
  type PiiCategory,
  type RedactionMode,
} from '../../utils/security';

const SAMPLE_TEXT = `Relatório de Atendimento:
Cliente: Ana Paula (CPF: 529.982.247-25)
E-mail: ana.paula@exemplo.com.br | Contato: (11) 98765-4321
Empresa: Tech Local Ltda (CNPJ: 11.222.333/0001-81)
IP de acesso: 192.168.10.42 | IPv6: 2001:0db8:85a3::8a2e:0370:7334
Cartão teste (Luhn): 4532 0151 1283 0366`;

type BuiltinCategory = Exclude<PiiCategory, 'custom'>;

const BUILTIN_CATEGORIES: BuiltinCategory[] = [
  'email',
  'cpf',
  'cnpj',
  'phone',
  'credit-card',
  'ipv4',
  'ipv6',
];

export default function TextRedactor() {
  const [inputText, setInputText] = useState(SAMPLE_TEXT);
  const [categories, setCategories] = useState<Record<BuiltinCategory, boolean>>({
    email: true,
    phone: true,
    'credit-card': true,
    ipv4: true,
    ipv6: true,
    cpf: true,
    cnpj: true,
  });
  const [requireValidChecksum, setRequireValidChecksum] = useState(true);
  const [customTermsRaw, setCustomTermsRaw] = useState('');
  const [customRegex, setCustomRegex] = useState('');
  const [customRegexCaseInsensitive, setCustomRegexCaseInsensitive] = useState(true);
  const [mode, setMode] = useState<RedactionMode>('token');
  const [customLabel, setCustomLabel] = useState('[REDIGIDO]');
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const customTerms = useMemo(
    () =>
      customTermsRaw
        .split(/\r?\n|,/)
        .map((t) => t.trim())
        .filter(Boolean),
    [customTermsRaw],
  );

  const detection = useMemo(
    () =>
      detectPii(inputText, {
        categories,
        requireValidChecksum,
        customTerms,
        customRegex,
        customRegexCaseInsensitive,
      }),
    [
      categories,
      customRegex,
      customRegexCaseInsensitive,
      customTerms,
      inputText,
      requireValidChecksum,
    ],
  );

  const activeIds = useMemo(() => {
    const set = new Set<string>();
    for (const m of detection.matches) {
      if (!excludedIds.has(m.id)) set.add(m.id);
    }
    return set;
  }, [detection.matches, excludedIds]);

  const redactedText = useMemo(
    () => applyPiiRedactions(inputText, detection.matches, activeIds, mode, customLabel),
    [activeIds, customLabel, detection.matches, inputText, mode],
  );

  const countsByCategory = useMemo(() => {
    const map = new Map<PiiCategory, number>();
    for (const m of detection.matches) {
      map.set(m.category, (map.get(m.category) ?? 0) + 1);
    }
    return map;
  }, [detection.matches]);

  const toggleMatch = (id: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(redactedText);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-4">
      {/* Categorias & Estilo */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Detectores de Dados Sensíveis (PII)
          </h2>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={requireValidChecksum}
              onChange={(e) => setRequireValidChecksum(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Validar dígitos verificadores (CPF/CNPJ/Luhn)
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {BUILTIN_CATEGORIES.map((cat) => {
            const active = categories[cat];
            const count = countsByCategory.get(cat) ?? 0;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setCategories((prev) => ({ ...prev, [cat]: !prev[cat] }))}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <span>{PII_CATEGORY_LABELS[cat]}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[11px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="pii-mode"
              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Estilo de Redação
            </label>
            <select
              id="pii-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as RedactionMode)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="token">Token determinístico ([EMAIL_1], [CPF_1])</option>
              <option value="partial">Mascaramento parcial (m***@dominio, ****-0366)</option>
              <option value="mask">Asteriscos (********)</option>
              <option value="label">Rótulo fixo ([REDIGIDO])</option>
            </select>
          </div>

          {mode === 'label' && (
            <div>
              <label
                htmlFor="pii-label"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Texto do rótulo
              </label>
              <input
                id="pii-label"
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="pii-terms"
              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Termos personalizados (separados por vírgula/linha)
            </label>
            <input
              id="pii-terms"
              type="text"
              value={customTermsRaw}
              onChange={(e) => setCustomTermsRaw(e.target.value)}
              placeholder="Ex: Projeto Alpha, Senha123"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="pii-regex"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Regex personalizada
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={customRegexCaseInsensitive}
                  onChange={(e) => setCustomRegexCaseInsensitive(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                />
                flag i
              </label>
            </div>
            <input
              id="pii-regex"
              type="text"
              value={customRegex}
              onChange={(e) => setCustomRegex(e.target.value)}
              placeholder="Ex: CHAVE-[A-Z0-9]{8}"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        {detection.customRegexError && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Erro na regex personalizada: {detection.customRegexError}</span>
          </div>
        )}
      </div>

      {/* Entrada e Saída lado a lado */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="mb-2 flex items-center justify-between">
            <label
              htmlFor="pii-input"
              className="text-sm font-semibold text-slate-800 dark:text-slate-100"
            >
              Texto Original
            </label>
            <button
              type="button"
              onClick={() => {
                setInputText('');
                setExcludedIds(new Set());
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpar
            </button>
          </div>
          <textarea
            id="pii-input"
            rows={10}
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              setExcludedIds(new Set());
            }}
            placeholder="Cole logs, e-mails, contratos ou textos com dados sensíveis..."
            className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <EyeOff className="h-4 w-4 text-indigo-500" />
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Texto Redigido ({activeIds.size}/{detection.matches.length} itens)
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!redactedText}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado!' : 'Copiar'}
              </button>
              <button
                type="button"
                disabled={!redactedText}
                onClick={() =>
                  downloadBlob(
                    new Blob([redactedText], { type: 'text/plain;charset=utf-8' }),
                    'texto-redigido.txt',
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar .txt
              </button>
            </div>
          </div>

          <textarea
            aria-label="Texto redigido"
            readOnly
            rows={10}
            value={redactedText}
            className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Ocorrências detectadas */}
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <h2 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          Ocorrências Detectadas ({detection.matches.length})
        </h2>
        {detection.matches.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Nenhum dado sensível detectado com os filtros atuais.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {detection.matches.map((m) => {
              const checked = !excludedIds.has(m.id);
              return (
                <label
                  key={m.id}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                    checked
                      ? 'border-indigo-200 bg-indigo-50/70 text-slate-800 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-slate-200'
                      : 'border-slate-200 bg-slate-50 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-950'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleMatch(m.id)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    {PII_CATEGORY_LABELS[m.category]}
                  </span>
                  <code className="font-mono">{m.value}</code>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
