import { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, Check, Copy } from 'lucide-react';
import {
  REGEX_FLAGS,
  REGEX_PRESETS,
  executeRegex,
  normalizeRegexFlags,
  type RegexFlag,
  type RegexPreset,
} from '../../utils/dev';
import { ChipGroup } from '../../components/ui';
import { RegexEscapePanel, RegexSplitPanel } from './dev-extra-panels';

const FLAG_DESCRIPTIONS: Record<RegexFlag, string> = {
  g: 'Global: encontra todas as ocorrências',
  i: 'Insensitive: ignora maiúsculas e minúsculas',
  m: 'Multiline: ^ e $ correspondem ao início/fim de cada linha',
  s: 'DotAll: o ponto (.) também corresponde a quebras de linha',
  u: 'Unicode: trata pares substitutos e propriedades Unicode',
  y: 'Sticky: busca apenas a partir do índice atual (lastIndex)',
};

function MatchTester() {
  const defaultPreset = REGEX_PRESETS[0];
  const [pattern, setPattern] = useState<string>(defaultPreset.pattern);
  const [flags, setFlags] = useState<string>(defaultPreset.flags);
  const [text, setText] = useState<string>(defaultPreset.sampleText);
  const [copiedLiteral, setCopiedLiteral] = useState<boolean>(false);

  const normalizedFlags = useMemo(() => normalizeRegexFlags(flags), [flags]);

  const result = useMemo(
    () => executeRegex(pattern, normalizedFlags, text),
    [pattern, normalizedFlags, text],
  );

  const toggleFlag = (flag: RegexFlag) => {
    setFlags((prev) => {
      const has = prev.includes(flag);
      const next = has ? prev.replace(flag, '') : `${prev}${flag}`;
      return normalizeRegexFlags(next);
    });
  };

  const applyPreset = (preset: RegexPreset) => {
    setPattern(preset.pattern);
    setFlags(normalizeRegexFlags(preset.flags));
    setText(preset.sampleText);
  };

  const handleCopyLiteral = async () => {
    try {
      await navigator.clipboard.writeText(`/${pattern}/${normalizedFlags}`);
      setCopiedLiteral(true);
      window.setTimeout(() => setCopiedLiteral(false), 2000);
    } catch {
      // Silencioso caso clipboard não esteja disponível
    }
  };

  return (
    <div className="space-y-6">
      {/* Padrão, Flags e Modelos */}
      <section className="space-y-4 rounded-2xl border border-ink bg-white p-5 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="regex-pattern-input"
            className="text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Expressão regular
          </label>
          <button
            type="button"
            onClick={handleCopyLiteral}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {copiedLiteral ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                Literal copiado!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copiar literal
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-[240px] flex-1 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-indigo-500 dark:border-slate-700 dark:bg-slate-800">
            <span className="select-none font-mono text-sm text-slate-400">/</span>
            <input
              id="regex-pattern-input"
              type="text"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="Digite sua expressão regular..."
              spellCheck={false}
              className="w-full bg-transparent px-1.5 font-mono text-sm text-slate-900 outline-none dark:text-slate-100"
            />
            <span className="select-none font-mono text-sm text-slate-400">
              /{normalizedFlags}
            </span>
          </div>

          <div className="flex items-center gap-1" role="group" aria-label="Flags da expressão regular">
            {REGEX_FLAGS.map((flag) => {
              const active = normalizedFlags.includes(flag);
              return (
                <button
                  key={flag}
                  type="button"
                  aria-pressed={active}
                  title={FLAG_DESCRIPTIONS[flag]}
                  onClick={() => toggleFlag(flag)}
                  className={`h-9 w-9 rounded-lg border font-mono text-xs font-semibold transition-colors ${
                    active
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {flag}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          {REGEX_FLAGS.filter((f) => normalizedFlags.includes(f)).map((f) => (
            <span key={f}>
              <code className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                {f}
              </code>
              : {FLAG_DESCRIPTIONS[f]}
            </span>
          ))}
          {normalizedFlags.length === 0 ? <span>Nenhuma flag ativa (apenas primeira ocorrência).</span> : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Modelos:</span>
          {REGEX_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {!result.valid && result.error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Erro de sintaxe na expressão regular:{' '}
              <code className="font-mono font-semibold">{result.error}</code>
            </span>
          </div>
        ) : null}
      </section>

      {/* Texto de teste + Destaque */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-2 rounded-2xl border border-ink bg-white p-5 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="flex items-center justify-between">
            <label
              htmlFor="regex-test-text"
              className="text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Texto de teste
            </label>
            <button
              type="button"
              onClick={() => setText('')}
              className="text-xs font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
            >
              Limpar
            </button>
          </div>
          <textarea
            id="regex-test-text"
            rows={8}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Cole ou digite o texto para testar sua expressão regular..."
            spellCheck={false}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="space-y-2 rounded-2xl border border-ink bg-white p-5 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Resultado destacado
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                result.matches.length > 0
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {result.matches.length === 0
                ? 'Nenhuma ocorrência'
                : `${result.matches.length} ${
                    result.matches.length === 1 ? 'ocorrência' : 'ocorrências'
                  }`}
            </span>
          </div>

          {result.truncated ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Exibindo as primeiras {result.maxMatches} ocorrências para manter a responsividade do
                navegador.
              </span>
            </div>
          ) : null}

          <div className="min-h-[196px] whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-sm leading-relaxed text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            {text.length === 0 && result.matches.length === 0 ? (
              <span className="text-slate-400 dark:text-slate-500">
                Nenhum texto informado para destacar.
              </span>
            ) : (
              result.segments.map((seg, idx) => {
                if (!seg.isMatch) {
                  return <span key={idx}>{seg.text}</span>;
                }
                if (seg.text === '') {
                  return (
                    <span
                      key={idx}
                      title="Ocorrência de comprimento zero"
                      className="mx-0.5 inline-block h-4 w-0.5 align-middle bg-rose-500"
                    />
                  );
                }
                const even = (seg.matchIndex ?? 0) % 2 === 0;
                return (
                  <mark
                    key={idx}
                    className={`rounded px-0.5 ${
                      even
                        ? 'bg-indigo-200/80 text-indigo-950 dark:bg-indigo-500/35 dark:text-indigo-100'
                        : 'bg-amber-200/80 text-amber-950 dark:bg-amber-500/35 dark:text-amber-100'
                    }`}
                  >
                    {seg.text}
                  </mark>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Inspetor de Ocorrências e Grupos de Captura */}
      <section className="space-y-3 rounded-2xl border border-ink bg-white p-5 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          Ocorrências e grupos de captura
        </h2>

        {result.matches.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Nenhuma correspondência encontrada para os parâmetros atuais.
          </p>
        ) : (
          <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
            {result.matches.map((item, idx) => {
              const namedEntries = Object.entries(item.groups);
              return (
                <div
                  key={`${item.index}-${item.end}-${idx}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                        #{idx + 1}
                      </span>
                      {item.match === '' ? (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-xs italic text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                          (vazio)
                        </span>
                      ) : (
                        <code className="break-all rounded bg-white px-2 py-0.5 font-mono text-xs text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100">
                          {item.match}
                        </code>
                      )}
                    </div>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      pos. {item.index}–{item.end}
                    </span>
                  </div>

                  {item.captures.length > 0 || namedEntries.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-2 border-t border-slate-200 pt-2 dark:border-slate-800">
                      {item.captures.map((cap, capIdx) => (
                        <span
                          key={capIdx}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                            ${capIdx + 1}
                          </span>
                          {cap === undefined ? (
                            <span className="italic text-slate-400">(não capturado)</span>
                          ) : (
                            <span className="text-slate-800 dark:text-slate-200">{cap}</span>
                          )}
                        </span>
                      ))}

                      {namedEntries.map(([name, val]) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-xs dark:border-emerald-900/60 dark:bg-emerald-950/40"
                        >
                          <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                            {name}:
                          </span>
                          {val === undefined ? (
                            <span className="italic text-slate-400">(não capturado)</span>
                          ) : (
                            <span className="text-slate-800 dark:text-slate-200">{val}</span>
                          )}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

type View = 'test' | 'escape' | 'split';

export default function RegexTester() {
  const [view, setView] = useState<View>('test');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'test', label: 'Testar padrão' },
          { id: 'escape', label: 'Escapar texto' },
          { id: 'split', label: 'Dividir texto' },
        ]}
      />
      {view === 'test' && <MatchTester />}
      {view === 'escape' && <RegexEscapePanel />}
      {view === 'split' && <RegexSplitPanel />}
    </div>
  );
}
