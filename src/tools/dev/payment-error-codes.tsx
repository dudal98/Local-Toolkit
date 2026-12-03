import { useMemo, useState } from 'react';
import { ChipGroup, CopyButton, Panel, TextField } from '../../components/ui';
import { filterPaymentErrors, type ErrorCategory, type GatewayProvider } from '../../utils/payment-errors';

const PROVIDER_LABEL: Record<GatewayProvider, string> = {
  'mercado-pago': 'Mercado Pago',
  pagbank: 'PagBank / PagSeguro',
};

const CAT_LABEL: Record<ErrorCategory, string> = {
  recusa: 'Recusa do cartão',
  dados: 'Dados inválidos',
  antifraude: 'Antifraude / Segurança',
  recorrencia: 'Recorrência & Status',
  api: 'Erro de API',
};

export default function PaymentErrorCodes() {
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState<'all' | GatewayProvider>('all');
  const [category, setCategory] = useState<'all' | ErrorCategory>('all');

  const items = useMemo(() => filterPaymentErrors(query, provider, category), [query, provider, category]);

  return (
    <div className="space-y-4">
      <Panel title="Buscar código ou motivo">
        <div className="space-y-3">
          <TextField
            label="Pesquisar por código (ex.: 20001, cc_rejected_high_risk, 10002) ou descrição"
            value={query}
            onChange={setQuery}
            placeholder="Ex.: insufficient, 20001, PAYMENT_METHOD_CHANGE, CVV…"
          />
          <div className="flex flex-wrap gap-4">
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Gateway</span>
              <ChipGroup
                value={provider}
                onChange={setProvider}
                options={[
                  { id: 'all', label: 'Todos' },
                  { id: 'mercado-pago', label: 'Mercado Pago' },
                  { id: 'pagbank', label: 'PagBank / PagSeguro' },
                ]}
              />
            </div>
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Categoria</span>
              <ChipGroup
                value={category}
                onChange={setCategory}
                options={[
                  { id: 'all', label: 'Todas' },
                  { id: 'recusa', label: 'Recusa' },
                  { id: 'dados', label: 'Dados' },
                  { id: 'antifraude', label: 'Antifraude' },
                  { id: 'recorrencia', label: 'Recorrência & Status' },
                  { id: 'api', label: 'API' },
                ]}
              />
            </div>
          </div>
        </div>
      </Panel>

      <p className="text-xs text-slate-500 dark:text-slate-400">Mostrando {items.length} código(s)</p>

      <div className="space-y-3">
        {items.map((e) => (
          <Panel key={`${e.provider}-${e.code}`}>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded bg-ink px-2 py-0.5 font-mono text-xs font-semibold text-lime">{e.code}</code>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {PROVIDER_LABEL[e.provider]}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                    {CAT_LABEL[e.category]}
                  </span>
                </div>
                <CopyButton text={e.code} label="Copiar código" />
              </div>

              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{e.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">{e.meaning}</p>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
                <span>
                  <strong className="text-slate-700 dark:text-slate-300">Mensagem sugerida ao cliente:</strong> {e.userMessage}
                </span>
                <CopyButton text={e.userMessage} label="Copiar mensagem" />
              </div>
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
}
