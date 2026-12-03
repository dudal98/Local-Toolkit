import { useMemo, useState } from 'react';
import { ChipGroup, CodeBlock, ErrorNote, Panel, TextField } from '../../components/ui';
import { curlToAxios, curlToFetch, curlToPython, parseCurl, type CurlRequest } from '../../utils/web-dev';

type Target = 'fetch' | 'axios' | 'python';

const SAMPLE = `curl -X POST 'https://api.exemplo.com/v1/pedidos' \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer SEU_TOKEN' \\
  -d '{"cliente": "Ana", "itens": [{"sku": "CAFE-500", "qtd": 2}], "presente": false}'`;

const GENERATORS: Record<Target, { label: string; code: string; run: (r: CurlRequest) => string }> = {
  fetch: { label: 'JavaScript (fetch)', code: 'JavaScript', run: curlToFetch },
  axios: { label: 'JavaScript (axios)', code: 'JavaScript', run: curlToAxios },
  python: { label: 'Python (requests)', code: 'Python', run: curlToPython },
};

export default function CurlConverter() {
  const [command, setCommand] = useState(SAMPLE);
  const [target, setTarget] = useState<Target>('fetch');
  const parsed = useMemo(() => {
    try {
      return { req: parseCurl(command), error: null };
    } catch (e) {
      return { req: null, error: e instanceof Error ? e.message : 'Comando inválido.' };
    }
  }, [command]);
  const code = parsed.req ? GENERATORS[target].run(parsed.req) : '';

  return (
    <div className="space-y-4">
      <Panel title="Comando cURL">
        <TextField label="Cole o comando (aceita quebras de linha com \ ou ^)" value={command} onChange={setCommand} multiline rows={6} />
        <p className="mt-2 text-xs text-slate-500">Só converte o texto: nenhuma requisição é feita.</p>
      </Panel>
      <ErrorNote message={command.trim() ? parsed.error : null} />
      {parsed.req && (
        <>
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
          <Panel title="Código">
            <div className="mb-3">
              <ChipGroup value={target} onChange={setTarget} options={(Object.keys(GENERATORS) as Target[]).map((id) => ({ id, label: GENERATORS[id].label }))} />
            </div>
            <CodeBlock code={code} label={GENERATORS[target].code} />
          </Panel>
        </>
      )}
    </div>
  );
}
