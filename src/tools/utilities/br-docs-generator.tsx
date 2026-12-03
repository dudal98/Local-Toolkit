import { useState } from 'react';
import { CheckCircle2, RefreshCw, AlertTriangle } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, CopyButton, NumberField, Panel, TextField } from '../../components/ui';
import {
  generateCnpj,
  generateCns,
  generateCpf,
  generateLuhnCard,
  generatePis,
  generatePlaca,
  generateRenavam,
  validateCnpj,
  validateCns,
  validateCpf,
  validateLuhn,
  validatePis,
  validatePlaca,
  validateRenavam,
} from '../../utils/br-docs';

type DocKind = 'cpf' | 'cnpj' | 'pis' | 'cns' | 'renavam' | 'placa' | 'luhn';

const KINDS: ReadonlyArray<{ id: DocKind; label: string }> = [
  { id: 'cpf', label: 'CPF' },
  { id: 'cnpj', label: 'CNPJ' },
  { id: 'pis', label: 'PIS / NIT' },
  { id: 'cns', label: 'CNS (SUS)' },
  { id: 'renavam', label: 'RENAVAM' },
  { id: 'placa', label: 'Placa' },
  { id: 'luhn', label: 'Cartão (Luhn)' },
];

export default function BrDocsGenerator() {
  const [kind, setKind] = useState<DocKind>('cpf');
  const [formatted, setFormatted] = useState(true);
  const [count, setCount] = useState(5);
  const [generated, setGenerated] = useState<string[]>(() => Array.from({ length: 5 }, () => generateCpf(true)));
  const [input, setInput] = useState('');

  const genOne = (k: DocKind, fmt: boolean): string => {
    if (k === 'cpf') return generateCpf(fmt);
    if (k === 'cnpj') return generateCnpj(fmt);
    if (k === 'pis') return generatePis(fmt);
    if (k === 'cns') return generateCns(fmt);
    if (k === 'renavam') return generateRenavam();
    if (k === 'placa') return generatePlaca(fmt);
    return generateLuhnCard('4532', 16);
  };

  const regenerate = (k = kind, fmt = formatted, n = count) => {
    const qty = Math.max(1, Math.min(50, n));
    setGenerated(Array.from({ length: qty }, () => genOne(k, fmt)));
  };

  const validate = (k: DocKind, raw: string): { valid: boolean; detail: string; formatted: string } | null => {
    if (!raw.trim()) return null;
    if (k === 'cpf') {
      const r = validateCpf(raw);
      return { valid: r.valid, formatted: r.formatted, detail: r.valid ? `CPF válido${r.region ? ` · Região fiscal: ${r.region}` : ''}` : 'CPF inválido' };
    }
    if (k === 'cnpj') {
      const r = validateCnpj(raw);
      return { valid: r.valid, formatted: r.formatted, detail: r.valid ? 'CNPJ válido' : 'CNPJ inválido' };
    }
    if (k === 'pis') {
      const r = validatePis(raw);
      return { valid: r.valid, formatted: r.formatted, detail: r.valid ? 'PIS/PASEP/NIT válido' : 'PIS/PASEP/NIT inválido' };
    }
    if (k === 'cns') {
      const r = validateCns(raw);
      return { valid: r.valid, formatted: r.formatted, detail: r.valid ? 'CNS válido' : 'CNS inválido' };
    }
    if (k === 'renavam') {
      const r = validateRenavam(raw);
      return { valid: r.valid, formatted: r.formatted, detail: r.valid ? 'RENAVAM válido' : 'RENAVAM inválido' };
    }
    if (k === 'placa') {
      const r = validatePlaca(raw);
      return { valid: r.valid, formatted: r.formatted, detail: r.valid ? `Placa válida (${r.kind})` : 'Placa inválida (use ABC1D23 ou ABC-1234)' };
    }
    const r = validateLuhn(raw);
    return { valid: r.valid, formatted: r.formatted, detail: r.valid ? `Número Luhn válido (${r.brand})` : 'Dígito verificador Luhn inválido' };
  };

  const check = validate(kind, input);

  return (
    <div className="space-y-4">
      <Panel title="Tipo de documento">
        <ChipGroup
          value={kind}
          onChange={(k) => {
            setKind(k);
            setInput('');
            regenerate(k, formatted, count);
          }}
          options={KINDS}
        />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Gerar para testes (QA)">
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-4">
              <div className="w-28">
                <NumberField label="Quantidade" value={count} min={1} max={50} onChange={(v) => setCount(Math.max(1, Math.min(50, v)))} />
              </div>
              {kind !== 'renavam' && kind !== 'luhn' && (
                <div className="pb-2">
                  <CheckboxField
                    label={kind === 'placa' ? 'Padrão Mercosul' : 'Com pontuação'}
                    checked={formatted}
                    onChange={(v) => {
                      setFormatted(v);
                      regenerate(kind, v, count);
                    }}
                  />
                </div>
              )}
              <ActionButton onClick={() => regenerate()} icon={<RefreshCw className="h-4 w-4" />}>
                Gerar novos
              </ActionButton>
            </div>

            <div className="space-y-1.5">
              {generated.map((item, i) => (
                <div key={i} className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-sm dark:border-slate-800 dark:bg-slate-950">
                  <span>{item}</span>
                  <CopyButton text={item} />
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <CopyButton text={generated.join('\n')} label="Copiar todos" />
            </div>
          </div>
        </Panel>

        <Panel title="Validar e formatar">
          <div className="space-y-3">
            <TextField label="Digite ou cole o número para validar" value={input} onChange={setInput} placeholder="Cole com ou sem pontuação" />
            {check && (
              <div
                className={`flex items-start gap-2 rounded-xl p-3 text-sm ${
                  check.valid ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : 'bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200'
                }`}
              >
                {check.valid ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />}
                <div className="space-y-1">
                  <p className="font-medium">{check.detail}</p>
                  {check.valid && (
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span>Formatado: {check.formatted}</span>
                      <CopyButton text={check.formatted} />
                    </div>
                  )}
                </div>
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tudo é calculado localmente para testes de software e conferência de dígitos verificadores.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
