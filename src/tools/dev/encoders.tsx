import { useMemo, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, CopyButton, ErrorNote, Panel, SelectField, TextField } from '../../components/ui';
import {
  BYTE_RADIXES,
  CODE_POINT_FORMATS,
  convertNumberBase,
  decodeBase32,
  decodeHtmlEntities,
  decodeMorse,
  encodeBase32,
  encodeHtmlEntities,
  encodeMorse,
  fromCodePoints,
  radixToText,
  rot13,
  rot47,
  textToRadix,
  toCodePoints,
  type ByteRadix,
  type CodePointFormat,
  type HtmlEncodeMode,
} from '../../utils/encoders';
import { pick } from '../../i18n';

type Mode = 'html' | 'bytes' | 'base32' | 'rot' | 'morse' | 'codepoints' | 'numbase';
type Direction = 'encode' | 'decode';

const MODES: ReadonlyArray<{ id: Mode; label: string }> = [
  { id: 'html', label: 'Entidades HTML' },
  { id: 'bytes', label: 'Hex / Binário / Octal' },
  { id: 'base32', label: 'Base32' },
  { id: 'rot', label: 'ROT13 / ROT47' },
  { id: 'morse', label: 'Código Morse' },
  { id: 'codepoints', label: 'Pontos de código Unicode' },
  { id: 'numbase', label: 'Bases numéricas' },
];

const SAMPLE = 'Olá, mundo! <b>Ação</b> & café ☕';
const BASES = [2, 8, 10, 16, 32, 36].map((b) => ({ id: String(b), label: `Base ${b}` }));

const textareaClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100';

export default function Encoders() {
  const [mode, setMode] = useState<Mode>('html');
  const [direction, setDirection] = useState<Direction>('encode');
  const [input, setInput] = useState(() => pick(SAMPLE, 'Hello, world! <b>Café</b> & crème ☕'));
  const [htmlMode, setHtmlMode] = useState<HtmlEncodeMode>('named');
  const [radix, setRadix] = useState<ByteRadix>(16);
  const [separator, setSeparator] = useState(' ');
  const [uppercase, setUppercase] = useState(true);
  const [rot, setRot] = useState<'13' | '47'>('13');
  const [cpFormat, setCpFormat] = useState<CodePointFormat>('uplus');
  const [numValue, setNumValue] = useState('255');
  const [fromBase, setFromBase] = useState('10');

  const result = useMemo<{ output: string; error: string | null; note?: string }>(() => {
    if (mode === 'numbase') return { output: '', error: null };
    try {
      const enc = direction === 'encode';
      switch (mode) {
        case 'html':
          return { output: enc ? encodeHtmlEntities(input, htmlMode) : decodeHtmlEntities(input), error: null };
        case 'bytes':
          return { output: enc ? textToRadix(input, radix, separator, uppercase) : radixToText(input, radix), error: null };
        case 'base32':
          return { output: enc ? encodeBase32(input) : decodeBase32(input), error: null };
        case 'rot':
          return { output: rot === '13' ? rot13(input) : rot47(input), error: null };
        case 'morse': {
          if (!enc) return { output: decodeMorse(input), error: null };
          const m = encodeMorse(input);
          return { output: m.output, error: null, note: m.unknown.length ? `Sem equivalente em Morse (viraram "?"): ${m.unknown.join(' ')}` : undefined };
        }
        case 'codepoints':
          return { output: enc ? toCodePoints(input, cpFormat) : fromCodePoints(input), error: null };
      }
    } catch (e) {
      return { output: '', error: e instanceof Error ? e.message : 'Entrada inválida.' };
    }
  }, [mode, direction, input, htmlMode, radix, separator, uppercase, rot, cpFormat]);

  const numbers = useMemo(() => {
    if (mode !== 'numbase') return { rows: [] as { base: number; value: string }[], error: null as string | null };
    try {
      return {
        rows: [2, 8, 10, 16, 32, 36].map((b) => ({ base: b, value: convertNumberBase(numValue, Number(fromBase), b) })),
        error: null,
      };
    } catch (e) {
      return { rows: [], error: e instanceof Error ? e.message : 'Número inválido.' };
    }
  }, [mode, numValue, fromBase]);

  const symmetric = mode === 'rot';
  const swap = () => {
    if (result.output) setInput(result.output);
    setDirection((d) => (d === 'encode' ? 'decode' : 'encode'));
  };

  return (
    <div className="space-y-4">
      <Panel title="Codificação">
        <ChipGroup value={mode} onChange={setMode} options={MODES} />
      </Panel>

      {mode === 'numbase' ? (
        <>
          <Panel title="Número">
            <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
              <TextField label="Valor (inteiro, sem limite de tamanho)" value={numValue} onChange={setNumValue} />
              <SelectField label="Está na base" value={fromBase} onChange={setFromBase} options={BASES} />
            </div>
          </Panel>
          <ErrorNote message={numbers.error} />
          {numbers.rows.length > 0 && (
            <Panel title="Em outras bases">
              <ul className="space-y-2">
                {numbers.rows.map((r) => (
                  <li key={r.base} className="flex flex-wrap items-center gap-3">
                    <span className="w-20 shrink-0 text-sm font-medium">Base {r.base}</span>
                    <code className="min-w-0 flex-1 break-all rounded-lg bg-slate-50 px-2 py-1 font-mono text-sm dark:bg-slate-800">{r.value}</code>
                    <CopyButton text={r.value} />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      ) : (
        <>
          <Panel title="Opções">
            <div className="flex flex-wrap items-end gap-3">
              {!symmetric && (
                <ChipGroup
                  value={direction}
                  onChange={setDirection}
                  options={[
                    { id: 'encode', label: 'Codificar' },
                    { id: 'decode', label: 'Decodificar' },
                  ]}
                />
              )}
              {!symmetric && (
                <ActionButton variant="secondary" icon={<ArrowLeftRight className="h-4 w-4" />} onClick={swap}>
                  Inverter
                </ActionButton>
              )}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {mode === 'html' && direction === 'encode' && (
                <SelectField
                  label="O que codificar"
                  value={htmlMode}
                  onChange={setHtmlMode}
                  options={[
                    { id: 'basic', label: 'Só & < > " \' (seguro para HTML)' },
                    { id: 'named', label: 'Também acentos, com nomes (&aacute;)' },
                    { id: 'numeric', label: 'Também acentos, numérico (&#xE1;)' },
                  ]}
                />
              )}
              {mode === 'bytes' && (
                <>
                  <SelectField label="Base" value={String(radix)} onChange={(v) => setRadix(Number(v) as ByteRadix)} options={BYTE_RADIXES.map((r) => ({ id: String(r.id), label: r.label }))} />
                  {direction === 'encode' && (
                    <SelectField
                      label="Separador"
                      value={separator}
                      onChange={setSeparator}
                      options={[
                        { id: ' ', label: 'Espaço' },
                        { id: '', label: 'Nenhum' },
                        { id: ', ', label: 'Vírgula' },
                        { id: '\n', label: 'Quebra de linha' },
                      ]}
                    />
                  )}
                  {direction === 'encode' && radix === 16 && <CheckboxField label="Letras maiúsculas" checked={uppercase} onChange={setUppercase} />}
                </>
              )}
              {mode === 'rot' && (
                <SelectField
                  label="Variante"
                  value={rot}
                  onChange={setRot}
                  options={[
                    { id: '13', label: 'ROT13 (só letras)' },
                    { id: '47', label: 'ROT47 (letras, números e símbolos)' },
                  ]}
                />
              )}
              {mode === 'codepoints' && direction === 'encode' && <SelectField label="Formato" value={cpFormat} onChange={setCpFormat} options={CODE_POINT_FORMATS} />}
            </div>
            {symmetric && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">ROT13 e ROT47 são simétricos: aplicar de novo devolve o texto original.</p>}
            {mode === 'morse' && direction === 'decode' && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Separe letras com espaço e palavras com " / ".</p>
            )}
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Entrada">
              <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={8} spellCheck={false} aria-label="Texto de entrada" className={textareaClass} />
            </Panel>
            <Panel title="Resultado">
              <textarea readOnly value={result.output} rows={8} aria-label="Resultado" className={textareaClass} />
              <div className="mt-2">
                <CopyButton text={result.output} />
              </div>
            </Panel>
          </div>
          <ErrorNote message={result.error} />
          {result.note && <p className="text-sm text-amber-700 dark:text-amber-400">{result.note}</p>}
        </>
      )}
    </div>
  );
}
