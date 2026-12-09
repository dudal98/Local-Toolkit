import { useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, CodeBlock, ErrorNote, Panel, SelectField, TextField } from '../../components/ui';
import { curlToAxios, curlToFetch, curlToPython, parseCurl, type CurlRequest } from '../../utils/web-dev';
import { EMPTY_DRAFT, draftToRequest, requestToCurl, requestToHttpie, type AuthKind, type BodyKind, type RequestDraft } from '../../utils/request-builder';
import { pick } from '../../i18n';

type Target = 'curl' | 'httpie' | 'fetch' | 'axios' | 'python';
type Mode = 'convert' | 'build';

const SAMPLE = `curl -X POST 'https://api.exemplo.com/v1/pedidos' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer SEU_TOKEN' \\
  -d '{"cliente": "Ana", "itens": [{"sku": "CAFE-500", "qtd": 2}], "presente": false}'`;

const SAMPLE_EN = `curl -X POST 'https://api.example.com/v1/orders' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer YOUR_TOKEN' \\
  -d '{"customer": "Ana", "items": [{"sku": "COFFEE-500", "qty": 2}], "gift": false}'`;

const GENERATORS: Record<Target, { label: string; code: string; run: (r: CurlRequest) => string }> = {
  curl: { label: 'cURL', code: 'Terminal', run: (r) => requestToCurl(r) },
  httpie: { label: 'HTTPie', code: 'Terminal', run: requestToHttpie },
  fetch: { label: 'JavaScript (fetch)', code: 'JavaScript', run: curlToFetch },
  axios: { label: 'JavaScript (axios)', code: 'JavaScript', run: curlToAxios },
  python: { label: 'Python (requests)', code: 'Python', run: curlToPython },
};

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

function PairList({ label, rows, onChange, keyLabel, valueLabel, hint }: { label: string; rows: Array<[string, string]>; onChange: (r: Array<[string, string]>) => void; keyLabel: string; valueLabel: string; hint?: string }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-slate-700 dark:text-slate-300">{label}</p>
      <div className="space-y-2">
        {rows.map(([k, v], i) => (
          <div key={i} className="grid grid-cols-[1fr_1.5fr_auto] items-end gap-2">
            <TextField label={keyLabel} value={k} onChange={(x) => onChange(rows.map((r, j) => (j === i ? [x, r[1]] : r)))} />
            <TextField label={valueLabel} value={v} onChange={(x) => onChange(rows.map((r, j) => (j === i ? [r[0], x] : r)))} />
            <button type="button" aria-label={`Remover ${k || 'linha'}`} onClick={() => onChange(rows.filter((_, j) => j !== i))} className="mb-1 rounded p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-3">
        <ActionButton variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => onChange([...rows, ['', '']])}>
          Adicionar
        </ActionButton>
        {hint && <span className="text-xs text-slate-500">{hint}</span>}
      </div>
    </div>
  );
}

function Builder({ onRequest }: { onRequest: (r: { req: CurlRequest | null; error: string | null }) => void }) {
  const [d, setD] = useState<RequestDraft>({
    ...EMPTY_DRAFT,
    method: 'POST',
    address: 'https://api.exemplo.com/v1/pedidos',
    headers: [['Accept', 'application/json']],
    auth: 'bearer',
    token: 'SEU_TOKEN',
    bodyKind: 'json',
    body: '{\n  "cliente": "Ana",\n  "qtd": 2\n}',
    fields: [['nome', 'Ana']],
  });
  const set = <K extends keyof RequestDraft>(k: K, v: RequestDraft[K]) => setD((p) => ({ ...p, [k]: v }));
  useEffect(() => {
    try {
      onRequest({ req: draftToRequest(d), error: null });
    } catch (e) {
      onRequest({ req: null, error: e instanceof Error ? e.message : 'Requisição inválida.' });
    }
  }, [d, onRequest]);
  return (
    <Panel title="Requisição">
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
        <SelectField label="Método" value={d.method} onChange={(v) => set('method', v)} options={METHODS.map((m) => ({ id: m, label: m }))} />
        <TextField label="Endereço" value={d.address} onChange={(v) => set('address', v)} />
      </div>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <PairList label="Parâmetros da query string" rows={d.query} onChange={(v) => set('query', v)} keyLabel="Nome" valueLabel="Valor" />
        <PairList label="Cabeçalhos" rows={d.headers} onChange={(v) => set('headers', v)} keyLabel="Cabeçalho" valueLabel="Valor" />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <SelectField<AuthKind>
          label="Autenticação"
          value={d.auth}
          onChange={(v) => set('auth', v)}
          options={[
            { id: 'none', label: 'Nenhuma' },
            { id: 'bearer', label: 'Bearer token' },
            { id: 'basic', label: 'Usuário e senha (Basic)' },
          ]}
        />
        {d.auth === 'bearer' && <TextField label="Token" value={d.token} onChange={(v) => set('token', v)} />}
        {d.auth === 'basic' && (
          <>
            <TextField label="Usuário" value={d.user} onChange={(v) => set('user', v)} />
            <TextField label="Senha" value={d.password} onChange={(v) => set('password', v)} />
          </>
        )}
      </div>
      <div className="mt-4">
        <p className="mb-1 text-xs font-medium text-slate-700 dark:text-slate-300">Corpo</p>
        <ChipGroup<BodyKind>
          value={d.bodyKind}
          onChange={(v) => set('bodyKind', v)}
          options={[
            { id: 'none', label: 'Sem corpo' },
            { id: 'json', label: 'JSON' },
            { id: 'form', label: 'Formulário' },
            { id: 'multipart', label: 'Multipart (arquivos)' },
            { id: 'raw', label: 'Texto cru' },
          ]}
        />
        <div className="mt-3">
          {(d.bodyKind === 'json' || d.bodyKind === 'raw') && <TextField label={d.bodyKind === 'json' ? 'JSON' : 'Conteúdo'} value={d.body} onChange={(v) => set('body', v)} multiline rows={6} />}
          {d.bodyKind === 'raw' && (
            <div className="mt-2 max-w-xs">
              <TextField label="Content-Type" value={d.rawType} onChange={(v) => set('rawType', v)} />
            </div>
          )}
          {(d.bodyKind === 'form' || d.bodyKind === 'multipart') && (
            <PairList label="Campos" rows={d.fields} onChange={(v) => set('fields', v)} keyLabel="Campo" valueLabel="Valor" hint={d.bodyKind === 'multipart' ? 'Para enviar um arquivo, comece o valor com @ (ex.: @foto.jpg).' : undefined} />
          )}
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">Só monta o comando: nenhuma requisição é feita a partir desta página.</p>
    </Panel>
  );
}

export default function CurlConverter() {
  const [mode, setMode] = useState<Mode>('convert');
  const [command, setCommand] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [target, setTarget] = useState<Target>('fetch');
  const [oneLine, setOneLine] = useState(false);
  const [built, setBuilt] = useState<{ req: CurlRequest | null; error: string | null }>({ req: null, error: null });
  const parsed = useMemo(() => {
    try {
      return { req: parseCurl(command), error: null };
    } catch (e) {
      return { req: null, error: e instanceof Error ? e.message : 'Comando inválido.' };
    }
  }, [command]);
  const current = mode === 'convert' ? parsed : built;
  const targets = (Object.keys(GENERATORS) as Target[]).filter((t) => mode === 'build' || t !== 'curl');
  const activeTarget = targets.includes(target) ? target : targets[0];
  const code = current.req ? (activeTarget === 'curl' ? requestToCurl(current.req, { multiline: !oneLine }) : GENERATORS[activeTarget].run(current.req)) : '';

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={(m) => {
          setMode(m);
          if (m === 'build') setTarget('curl');
        }}
        options={[
          { id: 'convert', label: 'Converter um cURL' },
          { id: 'build', label: 'Montar requisição' },
        ]}
      />
      {mode === 'convert' ? (
        <>
          <Panel title="Comando cURL">
            <TextField label="Cole o comando (aceita quebras de linha com \ ou ^)" value={command} onChange={setCommand} multiline rows={6} />
            <p className="mt-2 text-xs text-slate-500">Só converte o texto: nenhuma requisição é feita.</p>
          </Panel>
          <ErrorNote message={command.trim() ? parsed.error : null} />
          {parsed.req && (
            <Panel title="Requisição">
              <div className="space-y-1 text-sm">
                <p>
                  <span className="mr-2 rounded bg-ink px-1.5 py-0.5 font-mono text-xs text-lime">{parsed.req.method}</span>
                  <code className="break-all font-mono text-xs">{parsed.req.address}</code>
                </p>
                {parsed.req.headers.length > 0 && (
                  <ul className="mt-2 space-y-0.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {parsed.req.headers.map(([k, v], i) => (
                      <li key={i} className="break-all">
                        <span className="font-semibold">{k}:</span> {v}
                      </li>
                    ))}
                  </ul>
                )}
                {parsed.req.form.length > 0 && <p className="text-xs text-slate-500">Formulário multipart com {parsed.req.form.length} campo(s).</p>}
              </div>
              {parsed.req.notes.length > 0 && (
                <ul className="mt-3 list-disc space-y-0.5 pl-5 text-xs text-amber-700 dark:text-amber-400">
                  {parsed.req.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </>
      ) : (
        <>
          <Builder onRequest={setBuilt} />
          <ErrorNote message={built.error} />
        </>
      )}
      {current.req && (
        <Panel title="Código">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <ChipGroup value={activeTarget} onChange={setTarget} options={targets.map((id) => ({ id, label: GENERATORS[id].label }))} />
            {activeTarget === 'curl' && <CheckboxField label="Uma linha só" checked={oneLine} onChange={setOneLine} />}
          </div>
          <CodeBlock code={code} label={GENERATORS[activeTarget].code} />
          {activeTarget === 'httpie' && <p className="mt-2 text-xs text-slate-500">HTTPie envia JSON por padrão: campo=texto e campo:=valor JSON (números, listas, verdadeiro/falso).</p>}
        </Panel>
      )}
    </div>
  );
}
