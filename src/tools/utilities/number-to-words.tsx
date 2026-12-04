import { useState } from 'react';
import { CheckboxField, ChipGroup, CopyButton, ErrorNote, Panel, TextField } from '../../components/ui';
import { capitalize, integerToWords, moneyToWords, ordinalToWords, parseMoneyToCents, type Gender } from '../../utils/extenso';
import { locale } from '../../i18n';

type Mode = 'money' | 'cardinal' | 'ordinal';

export default function NumberToWords() {
  const [mode, setMode] = useState<Mode>('money');
  const [input, setInput] = useState('1.234,56');
  const [gender, setGender] = useState<Gender>('m');
  const [upper, setUpper] = useState(false);
  const [cap, setCap] = useState(true);

  let text = '';
  let error: string | null = null;
  let formatted = '';
  try {
    if (input.trim()) {
      if (mode === 'money') {
        const cents = parseMoneyToCents(input);
        text = moneyToWords(cents);
        formatted = (Number(cents) / 100).toLocaleString(locale(), { style: 'currency', currency: 'BRL' });
      } else {
        const clean = input.trim().replace(/\./g, '').replace(/\s/g, '');
        if (!/^-?\d+$/.test(clean)) throw new Error(mode === 'ordinal' ? 'Use um inteiro de 1 a 9999.' : 'Use um número inteiro (sem centavos).');
        text = mode === 'ordinal' ? ordinalToWords(Number(clean), gender) : integerToWords(BigInt(clean), gender);
        formatted = BigInt(clean).toLocaleString(locale()) + (mode === 'ordinal' ? (gender === 'f' ? 'ª' : 'º') : '');
      }
    }
  } catch (e) {
    error = e instanceof Error ? e.message : 'Valor inválido.';
  }
  const shown = upper ? text.toUpperCase() : cap ? capitalize(text) : text;
  const cheque = mode === 'money' && text ? `${formatted} (${shown})` : '';

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={setMode}
        options={[
          { id: 'money', label: 'Valor em reais' },
          { id: 'cardinal', label: 'Número' },
          { id: 'ordinal', label: 'Ordinal (1º, 2º…)' },
        ]}
      />
      <Panel>
        <div className="max-w-sm">
          <TextField label={mode === 'money' ? 'Valor (1.234,56 ou R$ 10)' : mode === 'ordinal' ? 'Posição (1 a 9999)' : 'Número inteiro (até 999 quatrilhões)'} value={input} onChange={setInput} />
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          {mode !== 'money' && <CheckboxField label="Feminino (duas, duzentas, primeira)" checked={gender === 'f'} onChange={(v) => setGender(v ? 'f' : 'm')} />}
          <CheckboxField label="Primeira letra maiúscula" checked={cap} onChange={setCap} />
          <CheckboxField label="TUDO EM MAIÚSCULAS" checked={upper} onChange={setUpper} />
        </div>
      </Panel>
      <ErrorNote message={error} />
      {text && (
        <Panel title="Por extenso">
          <div className="flex items-start gap-3">
            <p className="flex-1 text-lg font-medium text-slate-900 dark:text-slate-100">{shown}</p>
            <CopyButton text={shown} />
          </div>
          {cheque && (
            <div className="mt-4 flex items-start gap-3 border-t border-slate-200 pt-3 dark:border-slate-700">
              <div className="flex-1">
                <p className="text-xs font-medium text-slate-500">Para contratos, recibos e cheques</p>
                <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">{cheque}</p>
              </div>
              <CopyButton text={cheque} />
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
