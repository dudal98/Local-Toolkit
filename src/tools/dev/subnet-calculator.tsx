import { useMemo, useState } from 'react';
import { ChipGroup, CopyButton, ErrorNote, Panel, RangeField, TextField } from '../../components/ui';
import { ValueRows } from '../../components/calc-ui';
import { IpConverterPanel } from './dev-extra-panels';
import { ipv4InCidr, parseCidr4, parseCidr6, rangeToCidrs, splitSubnet4, subnet4, subnet6 } from '../../utils/netcalc';
import { locale } from '../../i18n';

type View = 'subnet' | 'split' | 'range' | 'contains' | 'convert';

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : 'Entrada inválida.' };
  }
}

const n = (v: number) => v.toLocaleString(locale());

function SubnetView() {
  const [input, setInput] = useState('192.168.10.77/24');
  const isV6 = input.includes(':');
  const r = useMemo(
    () =>
      attempt(() => {
        if (isV6) {
          const { ip, prefix } = parseCidr6(input);
          return { v6: subnet6(ip, prefix), v4: null };
        }
        const { ip, prefix } = parseCidr4(input);
        return { v4: subnet4(ip, prefix), v6: null };
      }),
    [input, isV6],
  );
  return (
    <>
      <Panel title="Endereço">
        <TextField label="IPv4 com /prefixo ou máscara (10.0.0.1/24, 10.0.0.1 255.255.255.0) ou IPv6 (2001:db8::1/64)" value={input} onChange={setInput} />
        <div className="mt-3 flex flex-wrap gap-2">
          {['192.168.0.1/24', '10.20.30.40/20', '172.16.5.4 255.255.255.192', '100.64.1.1/10', '2001:db8:abcd:12::1/64', 'fe80::1/10'].map((ex) => (
            <button key={ex} type="button" onClick={() => setInput(ex)} className="rounded-lg border border-slate-300 px-2 py-0.5 font-mono text-xs text-slate-700 hover:bg-lime hover:text-ink dark:border-slate-600 dark:text-slate-200">
              {ex}
            </button>
          ))}
        </div>
      </Panel>
      <ErrorNote message={input.trim() ? r.error : null} />
      {r.value?.v4 && (
        <Panel title={`Rede /${r.value.v4.prefix} · ${r.value.v4.kind}`}>
          <ValueRows
            rows={[
              ['Endereço de rede', `${r.value.v4.network}/${r.value.v4.prefix}`],
              ['Broadcast', r.value.v4.broadcast],
              ['Máscara', r.value.v4.mask],
              ['Wildcard (ACL)', r.value.v4.wildcard],
              ['Primeiro host', r.value.v4.firstHost],
              ['Último host', r.value.v4.lastHost],
              ['Endereços no bloco', n(r.value.v4.totalAddresses)],
              ['Hosts utilizáveis', n(r.value.v4.usableHosts)],
              ['Classe (histórica)', r.value.v4.ipClass],
              ['IP em binário', r.value.v4.binaryAddress],
              ['Máscara em binário', r.value.v4.binaryMask],
              ['DNS reverso', r.value.v4.reverseZone],
            ]}
          />
          {r.value.v4.prefix >= 31 && <p className="mt-2 text-xs text-slate-500">Em /31 (enlaces ponto a ponto, RFC 3021) e /32 todos os endereços são usáveis.</p>}
        </Panel>
      )}
      {r.value?.v6 && (
        <Panel title={`Rede /${r.value.v6.prefix} · ${r.value.v6.kind}`}>
          <ValueRows
            rows={[
              ['Forma curta', r.value.v6.compressed],
              ['Forma completa', r.value.v6.expanded],
              ['Rede', r.value.v6.network],
              ['Primeiro endereço', r.value.v6.rangeStartExpanded],
              ['Último endereço', r.value.v6.rangeEndExpanded],
              ['Endereços', `${r.value.v6.totalPower} = ${r.value.v6.totalAddresses}`],
              ['DNS reverso', r.value.v6.reverseZone],
            ]}
          />
        </Panel>
      )}
    </>
  );
}

function SplitView() {
  const [input, setInput] = useState('10.0.0.0/22');
  const parsed = useMemo(() => attempt(() => parseCidr4(input)), [input]);
  const base = parsed.value?.prefix ?? 24;
  const [newPrefix, setNewPrefix] = useState(24);
  const target = Math.max(base, Math.min(32, newPrefix));
  const r = useMemo(() => (parsed.value ? attempt(() => splitSubnet4(parsed.value!.ip, parsed.value!.prefix, target)) : null), [parsed.value, target]);
  const hostsEach = target >= 31 ? 2 ** (32 - target) : 2 ** (32 - target) - 2;
  return (
    <Panel title="Dividir rede IPv4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Rede (CIDR)" value={input} onChange={setInput} />
        <RangeField label="Prefixo das sub-redes" value={target} onChange={setNewPrefix} min={base} max={32} unit={` (/${target})`} />
      </div>
      <ErrorNote message={input.trim() ? parsed.error ?? r?.error ?? null : null} />
      {r?.value && (
        <>
          <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">
            {n(r.value.count)} sub-rede(s) /{target} com {n(hostsEach)} host(s) utilizável(is) cada.
            {r.value.count > r.value.subnets.length && ` Mostrando as primeiras ${r.value.subnets.length}.`}
          </p>
          <div className="mt-2 flex items-start gap-2">
            <pre className="max-h-80 flex-1 overflow-auto rounded-lg bg-slate-100 p-3 font-mono text-xs dark:bg-slate-800">{r.value.subnets.join('\n')}</pre>
            <CopyButton text={r.value.subnets.join('\n')} />
          </div>
        </>
      )}
    </Panel>
  );
}

function RangeView() {
  const [start, setStart] = useState('10.0.0.5');
  const [end, setEnd] = useState('10.0.0.20');
  const r = useMemo(() => attempt(() => rangeToCidrs(start, end)), [start, end]);
  return (
    <Panel title="Intervalo → blocos CIDR">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="IP inicial" value={start} onChange={setStart} />
        <TextField label="IP final" value={end} onChange={setEnd} />
      </div>
      <ErrorNote message={r.error} />
      {r.value && (
        <div className="mt-3 flex items-start gap-2">
          <pre className="max-h-80 flex-1 overflow-auto rounded-lg bg-slate-100 p-3 font-mono text-xs dark:bg-slate-800">{r.value.join('\n')}</pre>
          <CopyButton text={r.value.join('\n')} />
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500">A menor lista de blocos que cobre exatamente o intervalo, útil para regras de firewall.</p>
    </Panel>
  );
}

function ContainsView() {
  const [ip, setIp] = useState('172.20.1.15');
  const [cidrs, setCidrs] = useState('10.0.0.0/8\n172.16.0.0/12\n192.168.0.0/16');
  const rows = useMemo(
    () =>
      cidrs
        .split('\n')
        .map((c) => c.trim())
        .filter(Boolean)
        .map((c) => ({ cidr: c, ...attempt(() => ipv4InCidr(ip, c)) })),
    [ip, cidrs],
  );
  return (
    <Panel title="O IP pertence a qual rede?">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="IPv4" value={ip} onChange={setIp} />
        <TextField label="Redes (uma por linha)" value={cidrs} onChange={setCidrs} multiline rows={4} />
      </div>
      <ul className="mt-3 space-y-1 text-sm">
        {rows.map((r, i) => (
          <li key={i} className="flex items-center gap-2">
            <code className="w-48 font-mono text-xs">{r.cidr}</code>
            {r.error ? <span className="text-xs text-rose-600">{r.error}</span> : r.value ? <span className="text-xs font-semibold text-emerald-600">pertence</span> : <span className="text-xs text-slate-500">não pertence</span>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export default function SubnetCalculator() {
  const [view, setView] = useState<View>('subnet');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'subnet', label: 'Sub-rede (IPv4/IPv6)' },
          { id: 'split', label: 'Dividir rede' },
          { id: 'range', label: 'Intervalo → CIDR' },
          { id: 'contains', label: 'IP pertence?' },
          { id: 'convert', label: 'Converter IP' },
        ]}
      />
      {view === 'subnet' && <SubnetView />}
      {view === 'split' && <SplitView />}
      {view === 'range' && <RangeView />}
      {view === 'contains' && <ContainsView />}
      {view === 'convert' && <IpConverterPanel />}
    </div>
  );
}
