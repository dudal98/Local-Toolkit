import { useMemo, useState, type ChangeEvent } from 'react';
import { AlertCircle, Download, FileText, Plus, Trash2, Upload } from 'lucide-react';
import {
  BUSINESS_TEMPLATES,
  businessTemplateLabels,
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

export default function BusinessPdfGenerator() {
  const [template, setTemplate] = useState<BusinessTemplateId>('invoice');
  const [currency, setCurrency] = useState<BusinessCurrency>('BRL');
  const [documentNumber, setDocumentNumber] = useState('2026-001');
  const [issueDate, setIssueDate] = useState('02/12/2026');
  const [dueDate, setDueDate] = useState('17/12/2026');
  const [issuerName, setIssuerName] = useState('Minha Empresa Serviços Ltda');
  const [issuerDetails, setIssuerDetails] = useState('CNPJ: 11.222.333/0001-81\nAv. Paulista, 1000 · São Paulo/SP');
  const [clientName, setClientName] = useState('Cliente Exemplo S.A.');
  const [clientDetails, setClientDetails] = useState('contato@exemplo.com.br\nRua das Flores, 123 · Centro');
  const [items, setItems] = useState<BusinessLineItem[]>([
    { description: 'Desenvolvimento e consultoria técnica', quantity: 10, unitPrice: 180 },
    { description: 'Configuração de ambiente offline', quantity: 1, unitPrice: 450 },
  ]);
  const [discountMode, setDiscountMode] = useState<DiscountMode>('percent');
  const [discountValue, setDiscountValue] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [notes, setNotes] = useState('Pagamento via PIX ou transferência bancária. Documento gerado localmente.');

  const [logoName, setLogoName] = useState<string | null>(null);
  const [logoBytes, setLogoBytes] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totals = useMemo(
    () => computeBusinessTotals(items, discountMode, discountValue, taxPercent),
    [discountMode, discountValue, items, taxPercent],
  );

  const handleLogoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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
  const labels = businessTemplateLabels(template);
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
              className={`rounded-xl border p-3 text-left transition-colors ${
                template === tpl.id
                  ? 'border-indigo-600 bg-indigo-50/80 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/40 dark:text-indigo-200'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
              }`}
            >
              <p className="text-xs font-semibold">{tpl.title}</p>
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

          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950">
            <Upload className="h-4 w-4 text-indigo-500" />
            <div className="flex-1 text-xs">
              <label htmlFor="biz-logo" className="cursor-pointer font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                {logoName ? `Logo: ${logoName}` : 'Enviar logo opcional (PNG ou JPEG)'}
              </label>
              <input
                id="biz-logo"
                type="file"
                accept="image/png,image/jpeg"
                onChange={handleLogoChange}
                className="mt-1 block w-full text-[11px] text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-indigo-50 file:px-2 file:py-1 file:text-xs file:font-medium file:text-indigo-700 dark:file:bg-indigo-950 dark:file:text-indigo-300"
              />
            </div>
            {logoBytes && (
              <button
                type="button"
                onClick={() => {
                  setLogoBytes(null);
                  setLogoName(null);
                }}
                className="text-xs text-rose-600 hover:underline"
              >
                Remover
              </button>
            )}
          </div>

          <div>
            <label htmlFor="biz-issuer" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
            <label htmlFor="biz-issuer-det" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="biz-num" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
              <label htmlFor="biz-issue" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
            <div>
              <label htmlFor="biz-due" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
          </div>

          <div>
            <label htmlFor="biz-client" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Cliente / Destinatário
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
            <label htmlFor="biz-client-det" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
              className="grid items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-[1fr_90px_130px_110px_auto] dark:border-slate-800 dark:bg-slate-950"
            >
              <input
                type="text"
                aria-label="Descrição do item"
                value={item.description}
                onChange={(e) => updateItem(idx, { description: e.target.value })}
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="number"
                aria-label={qtyName}
                placeholder={qtyName}
                min={0}
                step="any"
                value={item.quantity}
                onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
              {!isPackingSlip && (
                <>
                  <input
                    type="number"
                    aria-label={unitName}
                    placeholder={unitName}
                    min={0}
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) })}
                    className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                  <span className="text-right font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                    {formatBusinessCurrency(item.quantity * item.unitPrice, currency)}
                  </span>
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
            {!isPackingSlip && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="biz-disc-mode" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                  <label htmlFor="biz-disc-val" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                  <label htmlFor="biz-tax" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
              <label htmlFor="biz-notes" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
            {!isPackingSlip ? (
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
