import { useMemo, useState } from 'react';
import { Shuffle } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, CopyButton, ErrorNote, NumberField, Panel, SelectField, TextField } from '../../components/ui';
import {
  CASE_MODES,
  DEFAULT_CLEAN_OPTIONS,
  cleanText,
  convertCase,
  generateLorem,
  slugify,
  type CaseMode,
  type CleanOptions,
  type LoremUnit,
} from '../../utils/text-tools';
import {
  DEFAULT_NUMBER_LINES,
  EXTRACT_KINDS,
  extractMatches,
  findDoubledWords,
  findRepeatedPhrases,
  findRepeatedWords,
  findReplace,
  numberLines,
  reverseLines,
  shuffleLines,
  visualizeWhitespace,
  type ExtractKind,
  type NumberLinesOptions,
  type RepeatedItem,
} from '../../utils/text-extra';
import { pick } from '../../i18n';

type Tab = 'case' | 'slug' | 'clean' | 'lines' | 'replace' | 'extract' | 'repeats' | 'lorem';
type LineOp = 'reverse' | 'shuffle' | 'number' | 'whitespace';

function RepeatList({ title, items, empty }: { title: string; items: RepeatedItem[]; empty: string }) {
  return (
    <Panel title={title}>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{empty}</p>
      ) : (
        <ul className="max-h-72 space-y-1 overflow-auto text-sm">
          {items.slice(0, 100).map((it) => (
            <li key={it.text} className="flex justify-between gap-3 border-b border-slate-100 py-1 dark:border-slate-800">
              <span className="break-words">{it.text}</span>
              <span className="shrink-0 tabular-nums font-medium">{it.count}×</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const SAMPLE = 'Ação Rápida: como organizar suas tarefas em 2026';

const textareaClass =
  'w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

function Output({ value, label = 'Resultado' }: { value: string; label?: string }) {
  return (
    <Panel title={label}>
      <textarea readOnly value={value} rows={Math.min(14, Math.max(3, value.split('\n').length + 1))} aria-label={label} className={`${textareaClass} font-mono`} />
      <div className="mt-2">
        <CopyButton text={value} />
      </div>
    </Panel>
  );
}

export default function TextTransforms() {
  const [tab, setTab] = useState<Tab>('case');
  const [text, setText] = useState(() => pick(SAMPLE, 'Quick Café Tips: how to organize your tasks in 2026'));
  const [mode, setMode] = useState<CaseMode>('title');
  const [sep, setSep] = useState<'-' | '_'>('-');
  const [maxLen, setMaxLen] = useState(0);
  const [clean, setClean] = useState<CleanOptions>(DEFAULT_CLEAN_OPTIONS);
  const [unit, setUnit] = useState<LoremUnit>('paragraphs');
  const [loremCount, setLoremCount] = useState(3);
  const [seed, setSeed] = useState(1);
  const [startLorem, setStartLorem] = useState(true);

  const caseOut = useMemo(() => convertCase(text, mode), [text, mode]);
  const slugOut = useMemo(
    () =>
      text
        .split('\n')
        .map((l) => slugify(l, sep, maxLen))
        .join('\n'),
    [text, sep, maxLen],
  );
  const cleanOut = useMemo(() => cleanText(text, clean), [text, clean]);
  const lorem = useMemo(() => generateLorem(unit, loremCount, seed, startLorem), [unit, loremCount, seed, startLorem]);

  const [lineOp, setLineOp] = useState<LineOp>('reverse');
  const [shuffleSeed, setShuffleSeed] = useState(1);
  const [numOpts, setNumOpts] = useState<NumberLinesOptions>(DEFAULT_NUMBER_LINES);
  const [find, setFind] = useState('');
  const [replacement, setReplacement] = useState('');
  const [useRegex, setUseRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [extractKind, setExtractKind] = useState<ExtractKind>('urls');
  const [uniqueOnly, setUniqueOnly] = useState(true);
  const [ignoreStop, setIgnoreStop] = useState(true);
  const [phraseMin, setPhraseMin] = useState(3);

  const linesOut = useMemo(() => {
    if (lineOp === 'reverse') return reverseLines(text);
    if (lineOp === 'shuffle') return shuffleLines(text, shuffleSeed);
    if (lineOp === 'number') return numberLines(text, numOpts);
    return visualizeWhitespace(text);
  }, [text, lineOp, shuffleSeed, numOpts]);
  const replaced = useMemo(
    () => findReplace(text, find, replacement, { regex: useRegex, caseSensitive, wholeWord }),
    [text, find, replacement, useRegex, caseSensitive, wholeWord],
  );
  const extracted = useMemo(() => extractMatches(text, extractKind, uniqueOnly), [text, extractKind, uniqueOnly]);
  const repeats = useMemo(
    () =>
      tab === 'repeats'
        ? {
            words: findRepeatedWords(text, 2, ignoreStop),
            doubled: findDoubledWords(text),
            phrases: findRepeatedPhrases(text, Math.max(2, phraseMin), 10, 2),
          }
        : null,
    [tab, text, ignoreStop, phraseMin],
  );

  const toggle = (key: keyof CleanOptions) => (v: boolean) => setClean({ ...clean, [key]: v });

  return (
    <div className="space-y-4">
      <ChipGroup
        value={tab}
        onChange={setTab}
        options={[
          { id: 'case', label: 'Maiúsculas / minúsculas' },
          { id: 'slug', label: 'Slug' },
          { id: 'clean', label: 'Limpar texto' },
          { id: 'lines', label: 'Linhas' },
          { id: 'replace', label: 'Localizar e substituir' },
          { id: 'extract', label: 'Extrair' },
          { id: 'repeats', label: 'Repetições' },
          { id: 'lorem', label: 'Lorem ipsum' },
        ]}
      />

      {tab !== 'lorem' && (
        <Panel title="Texto">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} aria-label="Texto de entrada" className={textareaClass} />
        </Panel>
      )}

      {tab === 'case' && (
        <>
          <Panel title="Formato">
            <div className="flex flex-wrap gap-2">
              {CASE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  aria-pressed={mode === m.id}
                  className={`rounded-lg px-3 py-1.5 text-xs ${mode === m.id ? 'nb-btn nb-on bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </Panel>
          <Output value={caseOut} />
        </>
      )}

      {tab === 'slug' && (
        <>
          <Panel title="Opções">
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField
                label="Separador"
                value={sep}
                onChange={setSep}
                options={[
                  { id: '-', label: 'Hífen (meu-post)' },
                  { id: '_', label: 'Sublinhado (meu_post)' },
                ]}
              />
              <NumberField label="Tamanho máximo (0 = sem limite)" value={maxLen} min={0} onChange={(v) => setMaxLen(Math.max(0, v))} />
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Remove acentos e símbolos. Cada linha vira um slug, útil para gerar vários de uma vez.</p>
          </Panel>
          <Output value={slugOut} label="Slug" />
        </>
      )}

      {tab === 'clean' && (
        <>
          <Panel title="O que limpar">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <CheckboxField label="Remover espaços nas pontas das linhas" checked={clean.trimLines} onChange={toggle('trimLines')} />
              <CheckboxField label="Juntar espaços repetidos" checked={clean.collapseSpaces} onChange={toggle('collapseSpaces')} />
              <CheckboxField label="Remover linhas vazias" checked={clean.removeEmptyLines} onChange={toggle('removeEmptyLines')} />
              <CheckboxField label="Juntar tudo em uma linha" checked={clean.removeLineBreaks} onChange={toggle('removeLineBreaks')} />
              <CheckboxField label="Remover linhas duplicadas" checked={clean.removeDuplicateLines} onChange={toggle('removeDuplicateLines')} />
              <CheckboxField label="Remover acentos" checked={clean.removeDiacritics} onChange={toggle('removeDiacritics')} />
              <CheckboxField label="Aspas e travessões “tipográficos” → simples" checked={clean.smartQuotesToStraight} onChange={toggle('smartQuotesToStraight')} />
              <CheckboxField label="Remover caracteres invisíveis" checked={clean.removeInvisible} onChange={toggle('removeInvisible')} />
              <CheckboxField label="Remover tags HTML" checked={clean.stripHtml} onChange={toggle('stripHtml')} />
            </div>
            <div className="mt-3 w-60">
              <SelectField
                label="Ordenar linhas"
                value={clean.sortLines}
                onChange={(v) => setClean({ ...clean, sortLines: v })}
                options={[
                  { id: 'none', label: 'Não ordenar' },
                  { id: 'asc', label: 'A → Z' },
                  { id: 'desc', label: 'Z → A' },
                ]}
              />
            </div>
          </Panel>
          <Output value={cleanOut} />
        </>
      )}

      {tab === 'lines' && (
        <>
          <Panel title="Operação">
            <ChipGroup
              value={lineOp}
              onChange={setLineOp}
              options={[
                { id: 'reverse', label: 'Inverter ordem' },
                { id: 'shuffle', label: 'Embaralhar' },
                { id: 'number', label: 'Numerar' },
                { id: 'whitespace', label: 'Mostrar espaços' },
              ]}
            />
            {lineOp === 'shuffle' && (
              <div className="mt-3">
                <ActionButton variant="secondary" icon={<Shuffle className="h-4 w-4" />} onClick={() => setShuffleSeed((s) => s + 1)}>
                  Embaralhar de novo
                </ActionButton>
              </div>
            )}
            {lineOp === 'number' && (
              <div className="mt-3 grid gap-3 sm:grid-cols-4 sm:items-end">
                <NumberField label="Começar em" value={numOpts.start} onChange={(v) => setNumOpts({ ...numOpts, start: Math.trunc(v) || 0 })} />
                <SelectField
                  label="Separador"
                  value={numOpts.separator}
                  onChange={(v) => setNumOpts({ ...numOpts, separator: v })}
                  options={[
                    { id: '. ', label: '1. texto' },
                    { id: ') ', label: '1) texto' },
                    { id: ' - ', label: '1 - texto' },
                    { id: ': ', label: '1: texto' },
                    { id: '\t', label: '1 [tab] texto' },
                  ]}
                />
                <CheckboxField label="Zeros à esquerda" checked={numOpts.padZeros} onChange={(v) => setNumOpts({ ...numOpts, padZeros: v })} />
                <CheckboxField label="Pular linhas vazias" checked={numOpts.skipEmpty} onChange={(v) => setNumOpts({ ...numOpts, skipEmpty: v })} />
              </div>
            )}
            {lineOp === 'whitespace' && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                · espaço, → tabulação, ⍽ espaço inseparável, ↵ quebra de linha, ␍ retorno (Windows), ⟦U+…⟧ caractere invisível.
              </p>
            )}
          </Panel>
          <Output value={linesOut} />
        </>
      )}

      {tab === 'replace' && (
        <>
          <Panel title="Localizar e substituir">
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="Localizar" value={find} onChange={setFind} placeholder={useRegex ? 'ex.: (\\d+)-(\\d+)' : 'texto a encontrar'} />
              <TextField label="Substituir por" value={replacement} onChange={setReplacement} placeholder={useRegex ? 'ex.: $2-$1' : 'novo texto'} />
            </div>
            <div className="mt-3 flex flex-wrap gap-4">
              <CheckboxField label="Usar expressão regular" checked={useRegex} onChange={setUseRegex} />
              <CheckboxField label="Diferenciar maiúsculas" checked={caseSensitive} onChange={setCaseSensitive} />
              <CheckboxField label="Palavra inteira" checked={wholeWord} onChange={setWholeWord} />
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {find ? `${replaced.count} ocorrência(s) substituída(s).` : 'Digite o que procurar.'}
            </p>
          </Panel>
          <ErrorNote message={replaced.error} />
          <Output value={replaced.output} />
        </>
      )}

      {tab === 'extract' && (
        <>
          <Panel title="O que extrair">
            <ChipGroup value={extractKind} onChange={setExtractKind} options={EXTRACT_KINDS} />
            <div className="mt-3">
              <CheckboxField label="Remover repetidos" checked={uniqueOnly} onChange={setUniqueOnly} />
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{extracted.length} item(ns) encontrado(s).</p>
          </Panel>
          <Output value={extracted.join('\n')} label="Encontrados (um por linha)" />
        </>
      )}

      {tab === 'repeats' && repeats && (
        <>
          <Panel title="Opções">
            <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
              <CheckboxField label="Ignorar palavras comuns (de, a, que…)" checked={ignoreStop} onChange={setIgnoreStop} />
              <NumberField label="Frases com pelo menos N palavras" value={phraseMin} min={2} max={10} onChange={(v) => setPhraseMin(Math.max(2, Math.min(10, Math.trunc(v) || 2)))} />
            </div>
          </Panel>
          <div className="grid gap-4 lg:grid-cols-3">
            <RepeatList title="Palavras repetidas" items={repeats.words} empty="Nenhuma palavra aparece mais de uma vez." />
            <RepeatList title="Palavras dobradas" items={repeats.doubled} empty='Nenhuma repetição em sequência (como "de de").' />
            <RepeatList title="Frases repetidas" items={repeats.phrases} empty="Nenhuma frase repetida." />
          </div>
        </>
      )}

      {tab === 'lorem' && (
        <>
          <Panel title="Gerar texto de preenchimento">
            <div className="grid gap-3 sm:grid-cols-4 sm:items-end">
              <SelectField
                label="Unidade"
                value={unit}
                onChange={setUnit}
                options={[
                  { id: 'paragraphs', label: 'Parágrafos' },
                  { id: 'sentences', label: 'Frases' },
                  { id: 'words', label: 'Palavras' },
                ]}
              />
              <NumberField label="Quantidade" value={loremCount} min={1} max={500} onChange={(v) => setLoremCount(Math.max(1, Math.min(500, v)))} />
              <CheckboxField label='Começar com "Lorem ipsum"' checked={startLorem} onChange={setStartLorem} />
              <ActionButton variant="secondary" icon={<Shuffle className="h-4 w-4" />} onClick={() => setSeed((s) => s + 1)}>
                Variar
              </ActionButton>
            </div>
          </Panel>
          <Output value={lorem} label="Lorem ipsum" />
        </>
      )}
    </div>
  );
}
