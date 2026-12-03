import { useMemo, useState } from 'react';
import { NumberField, Panel } from '../../components/ui';
import { StatCard, StatGrid, brl, num, orDash } from '../../components/calc-ui';
import { marketingMetrics } from '../../utils/finance-extra';

/** ROAS, ROI, CTR, CPC, CPM, taxa de conversão e CPA de uma campanha. */
export default function MarketingMetricsPanel() {
  const [spend, setSpend] = useState(2000);
  const [impressions, setImpressions] = useState(150000);
  const [clicks, setClicks] = useState(3000);
  const [conversions, setConversions] = useState(90);
  const [revenue, setRevenue] = useState(9000);

  const m = useMemo(() => marketingMetrics({ spend, impressions, clicks, conversions, revenue }), [spend, impressions, clicks, conversions, revenue]);
  const pct = (v: number) => `${num(v)}%`;

  return (
    <Panel title="Métricas de campanha">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <NumberField label="Investimento (R$)" value={spend} onChange={setSpend} min={0} step={0.01} />
        <NumberField label="Impressões" value={impressions} onChange={setImpressions} min={0} />
        <NumberField label="Cliques" value={clicks} onChange={setClicks} min={0} />
        <NumberField label="Conversões (vendas, cadastros)" value={conversions} onChange={setConversions} min={0} />
        <NumberField label="Receita gerada (R$)" value={revenue} onChange={setRevenue} min={0} step={0.01} />
      </div>
      <StatGrid cols={4}>
        <StatCard highlight label="ROAS (receita ÷ investimento)" value={orDash(m.roas, (v) => `${num(v)}x`)} />
        <StatCard highlight label="ROI" value={orDash(m.roi, pct)} hint="(receita − investimento) ÷ investimento" />
        <StatCard label="CTR (taxa de cliques)" value={orDash(m.ctr, pct)} />
        <StatCard label="Taxa de conversão" value={orDash(m.conversionRate, pct)} hint="conversões ÷ cliques" />
        <StatCard label="CPC (custo por clique)" value={orDash(m.cpc, brl)} />
        <StatCard label="CPM (custo por mil impressões)" value={orDash(m.cpm, brl)} />
        <StatCard label="CPA (custo por conversão)" value={orDash(m.cpa, brl)} />
      </StatGrid>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Campos zerados deixam as métricas que dependem deles como “—”.</p>
    </Panel>
  );
}
