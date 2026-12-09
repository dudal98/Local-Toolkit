import { useMemo, useState } from 'react';
import { AlertCircle, Download, FileText, Plus, Trash2 } from 'lucide-react';
import { FileButton } from '../../components/ui';
import {
  BUSINESS_TEMPLATES,
  businessTemplateLabels,
  effectiveBusinessItems,
  type BusinessExtraField,
  computeBusinessTotals,
  formatBusinessCurrency,
  generateBusinessPdf,
  type BusinessCurrency,
  type BusinessLineItem,
  type BusinessTemplateId,
  type DiscountMode,
} from '../../utils/business';
import { downloadBlob } from '../../utils/file';
import { pdfBytesToBlob } from '../../utils/pdf';
import { pick } from '../../i18n';

export default function BusinessPdfGenerator() {
  const [template, setTemplate] = useState<BusinessTemplateId>('invoice');
  const [currency, setCurrency] = useState<BusinessCurrency>('BRL');
  const [documentNumber, setDocumentNumber] = useState('2026-001');
  const [issueDate, setIssueDate] = useState('02/12/2026');
  const [dueDate, setDueDate] = useState('17/12/2026');
  const [issuerName, setIssuerName] = useState(() => pick('Minha Empresa Serviços Ltda', 'My Company Services LLC'));
  const [issuerDetails, setIssuerDetails] = useState(() => pick('CNPJ: 11.222.333/0001-81\nAv. Paulista, 1000 · São Paulo/SP', 'Tax ID: 12-3456789\n1000 Main Street · New York, NY'));
  const [clientName, setClientName] = useState(() => pick('Cliente Exemplo S.A.', 'Example Client Inc.'));
  const [clientDetails, setClientDetails] = useState(() => pick('contato@exemplo.com.br\nRua das Flores, 123 · Centro', 'contact@example.com\n123 Flower Street · Downtown'));
  const [items, setItems] = useState<BusinessLineItem[]>([
    { description: pick('Desenvolvimento e consultoria técnica', 'Development and technical consulting'), quantity: 10, unitPrice: 180 },
    { description: pick('Configuração de ambiente offline', 'Offline environment setup'), quantity: 1, unitPrice: 450 },
  ]);
  const [discountMode, setDiscountMode] = useState<DiscountMode>('percent');
  const [discountValue, setDiscountValue] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [notes, setNotes] = useState(() => pick('Pagamento via PIX ou transferência bancária.', 'Payment by bank transfer.'));

  const [extra, setExtra] = useState<Partial<Record<BusinessExtraField, string>>>({});
  const [advance, setAdvance] = useState(0);
  const setField = (k: BusinessExtraField, v: string) => setExtra((p) => ({ ...p, [k]: v }));

  const [logoName, setLogoName] = useState<string | null>(null);
  const [logoBytes, setLogoBytes] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const labels = businessTemplateLabels(template);
  const totals = useMemo(
    () =>
      labels.discountAndTax
        ? computeBusinessTotals(effectiveBusinessItems(template, items), discountMode, discountValue, taxPercent)
        : computeBusinessTotals(effectiveBusinessItems(template, items), 'fixed', 0, 0),
    [discountMode, discountValue, items, taxPercent, template, labels.discountAndTax],
  );

  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      setLogoBytes(new Uint8Array(buf));
      setLogoName(file.name);
    } catch {
      setError('Não foi possível ler a imagem da logo.');
    }
  };

  const addItem = () => {
    setItems((prev) => [...prev, { description: 'Novo item / serviço', quantity: 1, unitPrice: 100 }]);
  };

  const updateItem = (idx: number, patch: Partial<BusinessLineItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const removeItem = (idx: number) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleGeneratePdf = async () => {
    setBusy(true);
    setError(null);
    try {
      const pdfBytes = await generateBusinessPdf({
        template,
        currency,
        documentNumber,
        issueDate,
        dueDate,
        issuerName,
        issuerDetails,
        clientName,
        clientDetails,
        items,
        discountMode,
        discountValue,
        taxPercent,
        notes,
        logoBytes,
        extra,
        advance,
      });
      const blob = pdfBytesToBlob(pdfBytes);
      downloadBlob(blob, `${template}-${documentNumber || 'documento'}.pdf`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar documento PDF.');
    } finally {
      setBusy(false);
    }
  };

  const isPackingSlip = template === 'packing-slip';
  const isExpense = template === 'expense-report';
  const MULTILINE: ReadonlySet<BusinessExtraField> = new Set(['shipTo', 'paymentInfo', 'reason']);
  const PARTY_NAMES: Record<string, string> = {
    'RECEBIDO DE': 'Recebido de',
    FORNECEDOR: 'Fornecedor',
    'COLABORADOR / CENTRO DE CUSTO': 'Colaborador / centro de custo',
    'CREDITADO A': 'Creditado a',
    DESTINATÁRIO: 'Destinatário',
  };
  const partyName = PARTY_NAMES[labels.partyLabel] ?? 'Cliente / Destinatário';
  const qtyName = labels.qtyLabel === 'HORAS' ? 'Horas' : 'Quantidade';
  const unitName = labels.unitLabel === 'VALOR/HORA' ? 'Valor da hora' : 'Valor unitário';

  return (
    <div className="space-y-4">
      {/* Seleção de Modelo e Moeda */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Modelo do Documento
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="biz-currency" className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Moeda:
            </label>
            <select
              id="biz-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as BusinessCurrency)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="BRL">BRL (R$)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
            </select>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {BUSINESS_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              aria-pressed={template === tpl.id}
              onClick={() => setTemplate(tpl.id)}
              className={`rounded-lg p-3 text-left before:!hidden ${template === tpl.id ? 'nb-btn nb-on bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'}`}
            >
              <p className="text-xs font-semibold">{template === tpl.id && '✓ '}{tpl.title}</p>
              <p className="mt-1 text-[11px] opacity-80">{tpl.description}</p>
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Metadados + Logo + Partes */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Dados do Emissor & Logotipo
          </h2>

          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1">
              <FileButton label="Logo opcional (PNG ou JPEG)" accept="image/png,image/jpeg" button="Escolher logo" shown={logoName} onFiles={(f) => void handleLogoFile(f[0])} />
            </div>
            {logoBytes && (
              <button
                type="button"
                onClick={() => {
                  setLogoBytes(null);
                  setLogoName(null);
                }}
                className="text-xs font-bold text-rose-600 underline"
              >
                Remover logo
              </button>
            )}
          </div>

          <div>
            <label htmlFor="biz-issuer" className="nb-label mb-1 block">
              Nome / Razão Social
            </label>
            <input
              id="biz-issuer"
              type="text"
              value={issuerName}
              onChange={(e) => setIssuerName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label htmlFor="biz-issuer-det" className="nb-label mb-1 block">
              CNPJ / Endereço / Contato
            </label>
            <textarea
              id="biz-issuer-det"
              rows={2}
              value={issuerDetails}
              onChange={(e) => setIssuerDetails(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Cliente & Numeração
          </h2>

          <div className={`grid gap-2 ${labels.dueLabel ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <div>
              <label htmlFor="biz-num" className="nb-label mb-1 block">
                Número
              </label>
              <input
                id="biz-num"
                type="text"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label htmlFor="biz-issue" className="nb-label mb-1 block">
                Emissão
              </label>
              <input
                id="biz-issue"
                type="text"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            {labels.dueLabel && (
            <div>
              <label htmlFor="biz-due" className="nb-label mb-1 block">
                {labels.dueLabel}
              </label>
              <input
                id="biz-due"
                type="text"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            )}
          </div>

          <div>
            <label htmlFor="biz-client" className="nb-label mb-1 block">
              {partyName}
            </label>
            <input
              id="biz-client"
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label htmlFor="biz-client-det" className="nb-label mb-1 block">
              Detalhes do Cliente
            </label>
            <textarea
              id="biz-client-det"
              rows={2}
              value={clientDetails}
              onChange={(e) => setClientDetails(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>
      </div>

      {labels.fields.length > 0 && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Detalhes do documento</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {labels.fields.map((k) => (
              <div key={k} className={MULTILINE.has(k) ? 'sm:col-span-2' : ''}>
                <label htmlFor={`biz-extra-${k}`} className="nb-label mb-1 block">
                  {labels.fieldLabels[k]}
                </label>
                {MULTILINE.has(k) ? (
                  <textarea
                    id={`biz-extra-${k}`}
                    rows={2}
                    value={extra[k] ?? ''}
                    onChange={(e) => setField(k, e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                ) : (
                  <input
                    id={`biz-extra-${k}`}
                    type="text"
                    value={extra[k] ?? ''}
                    onChange={(e) => setField(k, e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                )}
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">Só os campos preenchidos aparecem no PDF.</p>
        </div>
      )}

      {/* Itens */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {template === 'hourly-invoice' ? 'Serviços e horas' : 'Itens do Documento'} ({items.length})
          </h2>
          <button
            type="button"
            onClick={addItem}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar item
          </button>
        </div>

        <div className="space-y-2">
          {items.map((item, idx) => (
            <div
              key={idx}
              className={`grid items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950 ${isExpense ? 'sm:grid-cols-[90px_minmax(0,1fr)_120px_110px_auto]' : 'sm:grid-cols-[minmax(0,1fr)_90px_130px_110px_auto]'}`}
            >
              {isExpense && (
                <input
                  type="text"
                  aria-label="Data da despesa"
                  placeholder="Data"
                  value={item.date ?? ''}
                  onChange={(e) => updateItem(idx, { date: e.target.value })}
                  className="min-w-0 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              )}
              <input
                type="text"
                aria-label="Descrição do item"
                value={item.description}
                onChange={(e) => updateItem(idx, { description: e.target.value })}
                className="min-w-0 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              {isExpense ? (
                <input
                  type="text"
                  aria-label="Categoria"
                  placeholder="Categoria"
                  value={item.category ?? ''}
                  onChange={(e) => updateItem(idx, { category: e.target.value })}
                  className="min-w-0 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              ) : (
              <input
                type="number"
                aria-label={qtyName}
                placeholder={qtyName}
                min={0}
                step="any"
                value={item.quantity}
                onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                className="min-w-0 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
              )}
              {!isPackingSlip && (
                <>
                  <input
                    type="number"
                    aria-label={isExpense ? 'Valor' : unitName}
                    placeholder={isExpense ? 'Valor' : unitName}
                    min={0}
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) })}
                    className="min-w-0 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                  {!isExpense && (
                    <span className="text-right font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                      {formatBusinessCurrency(item.quantity * item.unitPrice, currency)}
                    </span>
                  )}
                </>
              )}
              <button
                type="button"
                aria-label="Remover item"
                onClick={() => removeItem(idx)}
                className="inline-flex items-center justify-center rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        {/* Desconto, Imposto, Totais & Gerar PDF */}
        <div className="mt-4 grid gap-4 border-t border-slate-200 pt-4 lg:grid-cols-2 dark:border-slate-800">
          <div className="space-y-3">
            {isExpense && (
              <div className="max-w-xs">
                <label htmlFor="biz-advance" className="nb-label mb-1 block">
                  Adiantamento recebido
                </label>
                <input
                  id="biz-advance"
                  type="number"
                  min={0}
                  step="0.01"
                  value={advance}
                  onChange={(e) => setAdvance(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}
            {labels.discountAndTax && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="biz-disc-mode" className="nb-label mb-1 block">
                    Desconto
                  </label>
                  <select
                    id="biz-disc-mode"
                    value={discountMode}
                    onChange={(e) => setDiscountMode(e.target.value as DiscountMode)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="percent">% Percentual</option>
                    <option value="fixed">Valor fixo</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="biz-disc-val" className="nb-label mb-1 block">
                    Valor Desconto
                  </label>
                  <input
                    id="biz-disc-val"
                    type="number"
                    min={0}
                    step="0.01"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label htmlFor="biz-tax" className="nb-label mb-1 block">
                    Imposto (%)
                  </label>
                  <input
                    id="biz-tax"
                    type="number"
                    min={0}
                    step="0.1"
                    value={taxPercent}
                    onChange={(e) => setTaxPercent(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="biz-notes" className="nb-label mb-1 block">
                Observações
              </label>
              <textarea
                id="biz-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            {isExpense ? (
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Total de despesas</span>
                  <span className="tabular-nums">{formatBusinessCurrency(totals.total, currency)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Adiantamento</span>
                  <span className="tabular-nums">-{formatBusinessCurrency(advance > 0 ? advance : 0, currency)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-indigo-700 dark:border-slate-800 dark:text-indigo-300">
                  <span>{totals.total - (advance > 0 ? advance : 0) < 0 ? 'A devolver' : 'A reembolsar'}</span>
                  <span className="tabular-nums">{formatBusinessCurrency(Math.abs(totals.total - (advance > 0 ? advance : 0)), currency)}</span>
                </div>
              </div>
            ) : !isPackingSlip ? (
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatBusinessCurrency(totals.subtotal, currency)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Desconto</span>
                  <span className="tabular-nums">-{formatBusinessCurrency(totals.discountAmount, currency)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Impostos ({taxPercent}%)</span>
                  <span className="tabular-nums">{formatBusinessCurrency(totals.taxAmount, currency)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-indigo-700 dark:border-slate-800 dark:text-indigo-300">
                  <span>Total</span>
                  <span className="tabular-nums">{formatBusinessCurrency(totals.total, currency)}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Romaneio de envio exibe apenas descrições e quantidades (sem valores financeiros).
              </p>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleGeneratePdf}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {busy ? 'Gerando PDF...' : 'Gerar e Baixar PDF (A4)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
