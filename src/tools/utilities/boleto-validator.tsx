import { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { CopyButton, DownloadButton, Panel, TextField, downloadTextFile } from '../../components/ui';
import { itf25Svg, parseBoleto } from '../../utils/boleto';
import { locale } from '../../i18n';

const SAMPLE_BOLETO = '00190.00009 02759.299004 00000.001170 1 13560000015000';

export default function BoletoValidator() {
  const [input, setInput] = useState('');

  const result = useMemo(() => (input.trim() ? parseBoleto(input) : null), [input]);
  const barcodeSvg = useMemo(() => (result?.codigoBarras ? itf25Svg(result.codigoBarras) : ''), [result]);

  const formatMoney = (centavos: number | null) =>
    centavos === null
      ? 'Não definido no código'
      : (centavos / 100).toLocaleString(locale(), { style: 'currency', currency: 'BRL' });

  return (
    <div className="space-y-4">
      <Panel title="Linha digitável ou código de barras">
        <div className="space-y-3">
          <TextField
            label="Cole os 47 dígitos (boleto bancário), 48 dígitos (arrecadação/conta) ou 44 dígitos (código de barras)"
            value={input}
            onChange={setInput}
            placeholder={SAMPLE_BOLETO}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setInput(SAMPLE_BOLETO)}
              className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-lime dark:border-slate-700 dark:text-slate-300 dark:hover:text-ink"
            >
              Usar exemplo
            </button>
            {input && (
              <button
                type="button"
                onClick={() => setInput('')}
                className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
              >
                Limpar
              </button>
            )}
          </div>
        </div>
      </Panel>

      {result && (
        <>
          <Panel title="Validação e detalhes">
            <div className="space-y-4">
              <div
                className={`flex items-start gap-2.5 rounded-xl p-3 text-sm ${
                  result.valid
                    ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200'
                }`}
              >
                {result.valid ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />}
                <div>
                  <p className="font-semibold">{result.valid ? 'Boleto válido (todos os dígitos verificadores conferem)' : 'Boleto com erro de digitação ou dígito verificador'}</p>
                  {result.erros.length > 0 && (
                    <ul className="mt-1 list-disc pl-5 text-xs">
                      {result.erros.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {result.codigoBarras && (
                <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <dt className="text-xs text-slate-500">Tipo / Instituição</dt>
                    <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{result.banco}</dd>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <dt className="text-xs text-slate-500">Valor</dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-slate-900 dark:text-slate-100">{formatMoney(result.valorCentavos)}</dd>
                  </div>
                  {result.kind === 'bancario' && (
                    <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                      <dt className="text-xs text-slate-500">Vencimento</dt>
                      <dd className="mt-0.5 font-medium tabular-nums text-slate-900 dark:text-slate-100">{result.vencimento ?? 'À vista / sem data'}</dd>
                      {result.vencimentoNota && <dd className="text-xs text-slate-500">{result.vencimentoNota}</dd>}
                    </div>
                  )}
                  <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <dt className="text-xs text-slate-500">Moeda</dt>
                    <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{result.moeda}</dd>
                  </div>
                </dl>
              )}

              {result.codigoBarras && (
                <div className="space-y-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-slate-700 dark:text-slate-300">Linha formatada: {result.linhaFormatada}</span>
                    <CopyButton text={result.linhaDigitavel} label="Copiar só dígitos" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-slate-700 dark:text-slate-300">Código de barras (44): {result.codigoBarras}</span>
                    <CopyButton text={result.codigoBarras} label="Copiar código de barras" />
                  </div>
                </div>
              )}
            </div>
          </Panel>

          {barcodeSvg && (
            <Panel title="Código de barras (ITF-25)">
              <div className="flex flex-col items-center gap-3">
                <div className="max-w-full overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800" dangerouslySetInnerHTML={{ __html: barcodeSvg }} />
                <DownloadButton onClick={() => downloadTextFile(barcodeSvg, 'boleto-itf25.svg', 'image/svg+xml')}>
                  Baixar SVG do código de barras
                </DownloadButton>
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
