import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { ActionButton, ChipGroup, CopyButton, ErrorNote, Panel, TextField } from '../../components/ui';
import { ValueRows } from '../../components/calc-ui';
import { GithubResult } from './dev-extra-panels';
import { analyzeAddress, buildUtmLink, EMPTY_UTM, replaceQuery, stripTracking, type UtmFields } from '../../utils/web-dev';
import { pick } from '../../i18n';

type View = 'analyze' | 'utm' | 'clean' | 'github';

const GITHUB_SAMPLE = 'github.com/vitejs/vite/blob/main/packages/vite/package.json#L5-L12';
const SAMPLE = 'https://loja.exemplo.com:8443/produtos/caf%C3%A9?cor=azul&tamanho=G&utm_source=instagram#avaliacoes';

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : 'Endereço inválido.' };
  }
}

function AnalyzeView({ address, setAddress }: { address: string; setAddress: (v: string) => void }) {
  const parsed = useMemo(() => attempt(() => analyzeAddress(address)), [address]);
  const parts = parsed.value;
  const setParams = (params: Array<[string, string]>) => {
    const r = attempt(() => replaceQuery(address, params));
    if (r.value) setAddress(r.value);
  };
  return (
    <>
      <ErrorNote message={address.trim() ? parsed.error : null} />
      {parts && (
        <>
          <Panel title="Partes do endereço">
            <ValueRows
              rows={[
                ['Protocolo', parts.protocol],
                ['Usuário', parts.username],
                ['Senha', parts.password],
                ['Domínio', parts.hostname],
                ['Porta', parts.port ? parts.port : parts.effectivePort ? `${parts.effectivePort} (padrão)` : ''],
                ['Origem', parts.origin],
                ['Caminho', parts.pathname],
                ['Query string', parts.search],
                ['Fragmento (#)', parts.hash],
                ['Endereço normalizado', parts.href],
              ]}
            />
            {parts.segments.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1 text-xs">
                <span className="mr-1 font-medium text-slate-500">Segmentos:</span>
                {parts.segments.map((s, i) => (
                  <code key={i} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono dark:bg-slate-800">
                    {s}
                  </code>
                ))}
              </div>
            )}
          </Panel>
          <Panel title={`Parâmetros (${parts.params.length})`}>
            <p className="mb-3 text-xs text-slate-500">Os valores aparecem decodificados. Edite aqui e o endereço acima é atualizado.</p>
            <div className="space-y-2">
              {parts.params.map(([k, v], i) => (
                <div key={i} className="grid grid-cols-[1fr_2fr_auto] items-end gap-2">
                  <TextField label={i === 0 ? 'Nome' : ''} value={k} onChange={(nk) => setParams(parts.params.map((p, j) => (j === i ? [nk, p[1]] : p)))} />
                  <TextField label={i === 0 ? 'Valor' : ''} value={v} onChange={(nv) => setParams(parts.params.map((p, j) => (j === i ? [p[0], nv] : p)))} />
                  <button type="button" aria-label={`Remover parâmetro ${k}`} onClick={() => setParams(parts.params.filter((_, j) => j !== i))} className="mb-1 rounded p-1.5 text-slate-500 hover:text-rose-600">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-3">
              <ActionButton variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setParams([...parts.params, [`param${parts.params.length + 1}`, '']])}>
                Adicionar parâmetro
              </ActionButton>
            </div>
          </Panel>
        </>
      )}
    </>
  );
}

const UTM_FIELDS: ReadonlyArray<{ key: keyof UtmFields; label: string; hint: string }> = [
  { key: 'source', label: 'Origem (utm_source) *', hint: 'instagram, google, newsletter' },
  { key: 'medium', label: 'Mídia (utm_medium) *', hint: 'social, cpc, email' },
  { key: 'campaign', label: 'Campanha (utm_campaign) *', hint: 'black-friday-2026' },
  { key: 'term', label: 'Termo (utm_term)', hint: 'palavra-chave paga' },
  { key: 'content', label: 'Conteúdo (utm_content)', hint: 'banner-topo, link-rodape' },
  { key: 'id', label: 'ID da campanha (utm_id)', hint: 'opcional' },
];

function UtmView({ address }: { address: string }) {
  const [utm, setUtm] = useState<UtmFields>({ ...EMPTY_UTM, source: 'instagram', medium: 'social', campaign: 'lancamento' });
  const result = useMemo(() => attempt(() => buildUtmLink(address, utm)), [address, utm]);
  const missing = !utm.source.trim() || !utm.medium.trim() || !utm.campaign.trim();
  return (
    <Panel title="Gerador de link UTM">
      <div className="grid gap-3 sm:grid-cols-3">
        {UTM_FIELDS.map((f) => (
          <TextField key={f.key} label={f.label} value={utm[f.key]} placeholder={f.hint} onChange={(v) => setUtm((p) => ({ ...p, [f.key]: v }))} />
        ))}
      </div>
      <ErrorNote message={address.trim() ? result.error : null} />
      {result.value && (
        <div className="mt-4 space-y-2">
          <div className="flex items-start gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-slate-100 p-3 font-mono text-xs dark:bg-slate-800">{result.value}</code>
            <CopyButton text={result.value} />
          </div>
          {missing && <p className="text-xs text-amber-600">Origem, mídia e campanha são os três campos que as ferramentas de análise esperam.</p>}
          <p className="text-xs text-slate-500">Use letras minúsculas e hífens nos valores para os relatórios não separarem “Instagram” de “instagram”.</p>
        </div>
      )}
    </Panel>
  );
}

function CleanView({ address }: { address: string }) {
  const r = useMemo(() => attempt(() => stripTracking(address)), [address]);
  return (
    <Panel title="Remover rastreadores">
      <p className="mb-3 text-xs text-slate-500">Tira utm_*, fbclid, gclid, msclkid, igshid e outros parâmetros de rastreamento, mantendo os que fazem a página funcionar.</p>
      <ErrorNote message={address.trim() ? r.error : null} />
      {r.value && (
        <>
          <div className="flex items-start gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-slate-100 p-3 font-mono text-xs dark:bg-slate-800">{r.value.href}</code>
            <CopyButton text={r.value.href} />
          </div>
          <p className="mt-2 text-xs text-slate-500">{r.value.removed.length ? `Removidos: ${r.value.removed.join(', ')}.` : 'Nenhum parâmetro de rastreamento encontrado.'}</p>
        </>
      )}
    </Panel>
  );
}

export default function UrlAnalyzer() {
  const [view, setView] = useState<View>('analyze');
  const [address, setAddress] = useState(() => pick(SAMPLE, 'https://shop.example.com:8443/products/caf%C3%A9?color=blue&size=L&utm_source=instagram#reviews'));
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={(v) => {
          setView(v);
          if (v === 'github' && !/github(usercontent)?\.com/i.test(address)) setAddress(GITHUB_SAMPLE);
        }}
        options={[
          { id: 'analyze', label: 'Analisar e editar' },
          { id: 'utm', label: 'Gerar link UTM' },
          { id: 'clean', label: 'Limpar rastreadores' },
          { id: 'github', label: 'Link do GitHub' },
        ]}
      />
      <Panel>
        <TextField label="Endereço (sem protocolo, assume https)" value={address} onChange={setAddress} multiline rows={2} />
      </Panel>
      {view === 'analyze' && <AnalyzeView address={address} setAddress={setAddress} />}
      {view === 'utm' && <UtmView address={address} />}
      {view === 'clean' && <CleanView address={address} />}
      {view === 'github' && <GithubResult input={address} />}
    </div>
  );
}
