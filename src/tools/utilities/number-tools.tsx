import { useMemo, useState } from 'react';
import { ChipGroup, CopyButton, ErrorNote, NumberField, Panel, TextField } from '../../components/ui';
import { ValueRows } from '../../components/calc-ui';
import { combinationsBig, divisors, factorialBig, formatFactors, fromRoman, gcdLcm, isPrime, nextPrime, primeFactors, primesUpTo, toRoman } from '../../utils/math-tools';
import { locale } from '../../i18n';

type View = 'primes' | 'gcd' | 'factorial' | 'roman';

const fmt = (n: number | bigint) => n.toLocaleString(locale());

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : 'Valor inválido.' };
  }
}

function PrimesView() {
  const [n, setN] = useState(360);
  const [limit, setLimit] = useState(100);
  const ok = Number.isSafeInteger(n) && n >= 1 && n <= 1e15;
  const factors = ok ? primeFactors(n) : [];
  const divs = ok && n <= 1e12 ? divisors(n) : [];
  const list = useMemo(() => primesUpTo(Math.min(limit, 100000)), [limit]);
  return (
    <>
      <Panel title="Analisar um número">
        <div className="max-w-xs">
          <NumberField label="Número inteiro (até 10¹⁵)" value={n} min={1} onChange={setN} />
        </div>
        {!ok ? (
          <ErrorNote message="Use um inteiro entre 1 e 1.000.000.000.000.000." />
        ) : (
          <div className="mt-4">
            <ValueRows
              rows={[
                ['É primo?', n < 2 ? 'Não (1 não é primo nem composto)' : isPrime(n) ? 'Sim' : 'Não'],
                ['Fatoração', n < 2 ? '' : formatFactors(factors)],
                ['Próximo primo', fmt(nextPrime(n))],
                ['Quantidade de divisores', divs.length ? fmt(divs.length) : ''],
                ['Divisores', divs.length > 200 ? `${divs.slice(0, 200).join(', ')}…` : divs.join(', ')],
                ['Par ou ímpar', n % 2 === 0 ? 'Par' : 'Ímpar'],
              ]}
            />
          </div>
        )}
      </Panel>
      <Panel title="Primos até N">
        <div className="max-w-xs">
          <NumberField label="Limite (até 100.000)" value={limit} min={2} max={100000} onChange={setLimit} />
        </div>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs text-slate-500">{fmt(list.length)} primo(s)</span>
          <CopyButton text={list.join(', ')} />
        </div>
        <p className="mt-2 max-h-48 overflow-auto rounded-lg bg-slate-100 p-3 font-mono text-xs leading-relaxed dark:bg-slate-800">{list.join(', ')}</p>
      </Panel>
    </>
  );
}

function GcdView() {
  const [text, setText] = useState('12, 18, 30');
  const values = text
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map(Number);
  const r = attempt(() => {
    if (values.some((v) => !Number.isInteger(v))) throw new Error('Use só números inteiros, separados por vírgula ou espaço.');
    return gcdLcm(values);
  });
  return (
    <Panel title="MDC e MMC">
      <TextField label="Números (separados por vírgula ou espaço)" value={text} onChange={setText} />
      <ErrorNote message={r.error} />
      {r.value && (
        <div className="mt-4">
          <ValueRows
            rows={[
              ['MDC (maior divisor comum)', fmt(r.value.gcd)],
              ['MMC (menor múltiplo comum)', fmt(r.value.lcm)],
              ...values.filter((v) => v > 1 && v <= 1e12).slice(0, 8).map((v) => [`Fatoração de ${fmt(v)}`, formatFactors(primeFactors(v))] as [string, string]),
            ]}
            labelWidth="w-56"
          />
        </div>
      )}
    </Panel>
  );
}

function FactorialView() {
  const [n, setN] = useState(20);
  const [cn, setCn] = useState(60);
  const [ck, setCk] = useState(6);
  const f = attempt(() => factorialBig(n));
  const digits = f.value?.toString() ?? '';
  const comb = attempt(() => combinationsBig(cn, ck));
  const perm = attempt(() => combinationsBig(cn, ck, true));
  return (
    <>
      <Panel title="Fatorial (n!)">
        <div className="max-w-xs">
          <NumberField label="n (até 5000)" value={n} min={0} max={5000} onChange={setN} />
        </div>
        <ErrorNote message={f.error} />
        {f.value !== null && (
          <>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                {n}! tem {fmt(digits.length)} algarismo(s)
              </span>
              <CopyButton text={digits} />
            </div>
            <p className="mt-2 max-h-40 overflow-auto break-all rounded-lg bg-slate-100 p-3 font-mono text-xs dark:bg-slate-800">{digits.length <= 30 ? fmt(f.value) : digits}</p>
          </>
        )}
      </Panel>
      <Panel title="Combinações e arranjos">
        <div className="grid max-w-md gap-3 sm:grid-cols-2">
          <NumberField label="Total de elementos (n)" value={cn} min={0} onChange={setCn} />
          <NumberField label="Escolhidos (k)" value={ck} min={0} onChange={setCk} />
        </div>
        <ErrorNote message={comb.error} />
        {comb.value !== null && perm.value !== null && (
          <div className="mt-4">
            <ValueRows
              rows={[
                ['Combinações C(n,k) (ordem não importa)', fmt(comb.value)],
                ['Arranjos A(n,k) (ordem importa)', fmt(perm.value)],
                ['Chance de acertar 1 combinação', comb.value > 0n ? `1 em ${fmt(comb.value)}` : ''],
              ]}
              labelWidth="w-72"
            />
          </div>
        )}
        <p className="mt-2 text-xs text-slate-500">Exemplo: na Mega-Sena (60 números, 6 escolhidos) há 50.063.860 combinações.</p>
      </Panel>
    </>
  );
}

function RomanView() {
  const [arabic, setArabic] = useState(2026);
  const [roman, setRoman] = useState('MCMXCIV');
  const a = attempt(() => toRoman(arabic));
  const r = attempt(() => fromRoman(roman));
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Panel title="Número → romano">
        <NumberField label="Número (1 a 3999)" value={arabic} min={1} max={3999} onChange={setArabic} />
        <ErrorNote message={a.error} />
        {a.value && (
          <div className="mt-3 flex items-center gap-2">
            <span className="font-mono text-2xl font-bold tracking-wider">{a.value}</span>
            <CopyButton text={a.value} />
          </div>
        )}
      </Panel>
      <Panel title="Romano → número">
        <TextField label="Número romano" value={roman} onChange={setRoman} />
        <ErrorNote message={roman.trim() ? r.error : null} />
        {r.value !== null && <p className="mt-3 font-mono text-2xl font-bold">{r.value}</p>}
      </Panel>
    </div>
  );
}

export default function NumberTools() {
  const [view, setView] = useState<View>('primes');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'primes', label: 'Primos e divisores' },
          { id: 'gcd', label: 'MDC e MMC' },
          { id: 'factorial', label: 'Fatorial e combinações' },
          { id: 'roman', label: 'Números romanos' },
        ]}
      />
      {view === 'primes' && <PrimesView />}
      {view === 'gcd' && <GcdView />}
      {view === 'factorial' && <FactorialView />}
      {view === 'roman' && <RomanView />}
    </div>
  );
}
