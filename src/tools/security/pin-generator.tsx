import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { ActionButton, CheckboxField, CopyButton, ErrorNote, NumberField, Panel, TextField } from '../../components/ui';
import { StatCard, StatGrid } from '../../components/calc-ui';
import { generatePins, pinEntropyBits, pinIssues, type PinOptions } from '../../utils/social-text';
import { locale } from '../../i18n';

export default function PinGenerator() {
  const [o, setO] = useState<PinOptions>({ length: 6, count: 5, noRepeatedDigits: false, noSequences: true, avoidCommon: true, noAdjacentRepeat: false });
  const [pins, setPins] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState('');
  const set = <K extends keyof PinOptions>(k: K, v: PinOptions[K]) => setO((p) => ({ ...p, [k]: v }));

  const run = () => {
    try {
      setPins(generatePins(o));
      setError(null);
    } catch (e) {
      setPins([]);
      setError(e instanceof Error ? e.message : 'Não foi possível gerar.');
    }
  };

  const digits = check.replace(/\D/g, '');
  const issues = digits.length >= 3 ? pinIssues(digits) : [];
  const combos = o.noRepeatedDigits ? Array.from({ length: Math.min(o.length, 10) }, (_, i) => 10 - i).reduce((a, b) => a * b, 1) : 10 ** o.length;

  return (
    <div className="space-y-4">
      <Panel title="Gerar PIN">
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label="Dígitos" value={o.length} min={3} max={12} onChange={(v) => set('length', v)} />
          <NumberField label="Quantidade" value={o.count} min={1} max={500} onChange={(v) => set('count', v)} />
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <CheckboxField label="Evitar sequências (123, 987)" checked={o.noSequences} onChange={(v) => set('noSequences', v)} />
          <CheckboxField label="Evitar PINs populares (1234, 0000…)" checked={o.avoidCommon} onChange={(v) => set('avoidCommon', v)} />
          <CheckboxField label="Sem dígito repetido" checked={o.noRepeatedDigits} onChange={(v) => set('noRepeatedDigits', v)} />
          <CheckboxField label="Sem dígitos iguais lado a lado" checked={o.noAdjacentRepeat} onChange={(v) => set('noAdjacentRepeat', v)} />
        </div>
        <div className="mt-4">
          <ActionButton icon={<KeyRound className="h-4 w-4" />} onClick={run}>
            Gerar
          </ActionButton>
        </div>
        <ErrorNote message={error} />
        {pins.length > 0 && (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              {pins.map((p) => (
                <span key={p} className="inline-flex items-center gap-2 rounded-lg bg-slate-50 py-1 pl-3 pr-1 dark:bg-slate-800">
                  <span className="font-mono text-xl font-bold tracking-[0.2em] text-slate-900 dark:text-slate-100">{p}</span>
                  <CopyButton text={p} label="" />
                </span>
              ))}
            </div>
            {pins.length > 1 && (
              <div className="mt-3">
                <CopyButton text={pins.join('\n')} label="Copiar todos" />
              </div>
            )}
          </>
        )}
        <StatGrid>
          <StatCard label="Combinações possíveis" value={combos.toLocaleString(locale())} hint="antes dos filtros" />
          <StatCard label="Entropia" value={`${pinEntropyBits(o.length, o.noRepeatedDigits).toLocaleString(locale())} bits`} />
          <StatCard label="Chance de acertar em 3 tentativas" value={`1 em ${Math.round(combos / 3).toLocaleString(locale())}`} />
        </StatGrid>
        <p className="mt-3 text-xs text-slate-500">Gerado com crypto.getRandomValues. PIN protege porque o aparelho ou o banco bloqueia depois de poucas tentativas; para contas online, prefira uma senha longa.</p>
      </Panel>
      <Panel title="Seu PIN é previsível?">
        <div className="max-w-xs">
          <TextField label="Digite um PIN para testar (fica só aqui)" value={check} onChange={setCheck} />
        </div>
        {digits.length >= 3 && (
          <p className={`mt-3 text-sm ${issues.length ? 'text-rose-600' : 'text-emerald-600'}`}>{issues.length ? `Fraco: ${issues.join('; ')}.` : 'Nenhum padrão óbvio encontrado.'}</p>
        )}
      </Panel>
    </div>
  );
}
