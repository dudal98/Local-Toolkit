import { useMemo, useState } from 'react';
import { CheckboxField, ChipGroup, CodeBlock, Panel, TextField, TextFileButton } from '../../components/ui';
import { compareEnvs, envToDockerArgs, envToJson, parseEnv, toEnvExample } from '../../utils/env-tools';
import { pick } from '../../i18n';

type Tab = 'inspect' | 'compare' | 'export';

const SAMPLE_ENV = `# Configuração local
PORT=3000
NODE_ENV=development
DATABASE_URL=postgres://user:senha123@localhost:5432/app
JWT_SECRET=super-segredo-local
EMPTY_VAR=`;

const SAMPLE_EXAMPLE = `PORT=3000
NODE_ENV=production
DATABASE_URL=
JWT_SECRET=
REDIS_URL=`;

const SAMPLE_ENV_EN = `# Local settings
PORT=3000
NODE_ENV=development
DATABASE_URL=postgres://user:password123@localhost:5432/app
JWT_SECRET=super-local-secret
EMPTY_VAR=`;

export default function EnvInspector() {
  const [tab, setTab] = useState<Tab>('inspect');
  const [envText, setEnvText] = useState(() => pick(SAMPLE_ENV, SAMPLE_ENV_EN));
  const [exampleText, setExampleText] = useState(SAMPLE_EXAMPLE);
  const [maskAll, setMaskAll] = useState(false);

  const parsed = useMemo(() => parseEnv(envText), [envText]);
  const parsedEx = useMemo(() => parseEnv(exampleText), [exampleText]);
  const diff = useMemo(() => compareEnvs(parsed, parsedEx), [parsed, parsedEx]);

  return (
    <div className="space-y-4">
      <ChipGroup
        value={tab}
        onChange={setTab}
        options={[
          { id: 'inspect', label: `Inspecionar (${parsed.entries.length})` },
          { id: 'compare', label: 'Comparar com .env.example' },
          { id: 'export', label: 'Gerar .env.example / JSON / Docker' },
        ]}
      />

      <div className={`grid gap-4 ${tab === 'compare' ? 'lg:grid-cols-2' : ''}`}>
        <Panel title=".env">
          <div className="mb-2 flex justify-end">
            <TextFileButton accept=".env,.txt" label="Abrir .env" onText={setEnvText} />
          </div>
          <TextField label="Variáveis (.env)" value={envText} onChange={setEnvText} multiline rows={8} />
        </Panel>

        {tab === 'compare' && (
          <Panel title=".env.example">
            <div className="mb-2 flex justify-end">
              <TextFileButton accept=".env,.example,.txt" label="Abrir .env.example" onText={setExampleText} />
            </div>
            <TextField label="Modelo (.env.example)" value={exampleText} onChange={setExampleText} multiline rows={8} />
          </Panel>
        )}
      </div>

      {tab === 'inspect' && (
        <Panel title="Análise">
          <div className="space-y-3">
            {parsed.issues.length > 0 ? (
              <ul className="space-y-1 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                {parsed.issues.map((it, i) => (
                  <li key={i}>
                    Linha {it.line}: {it.message}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                Nenhuma chave duplicada ou erro de sintaxe encontrado.
              </p>
            )}
            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-lime text-ink">
                  <tr>
                    <th className="px-3 py-1.5">Linha</th>
                    <th className="px-3 py-1.5">Chave</th>
                    <th className="px-3 py-1.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.entries.map((e, i) => (
                    <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-1.5 tabular-nums text-slate-500">{e.line}</td>
                      <td className="px-3 py-1.5 font-mono font-medium">{e.key}</td>
                      <td className="px-3 py-1.5">
                        {e.duplicate ? (
                          <span className="text-amber-600">Duplicada</span>
                        ) : e.empty ? (
                          <span className="text-slate-400">Vazia</span>
                        ) : (
                          <span className="text-emerald-600">Preenchida ({e.value.length} chars)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>
      )}

      {tab === 'compare' && (
        <Panel title="Diferenças encontradas">
          <div className="grid gap-4 sm:grid-cols-3 text-sm">
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-900/50 dark:bg-red-950/30">
              <p className="font-semibold text-red-800 dark:text-red-300">Faltando no .env ({diff.missingInMain.length})</p>
              <ul className="mt-2 space-y-1 font-mono text-xs">
                {diff.missingInMain.length ? diff.missingInMain.map((k) => <li key={k}>{k}</li>) : <li className="text-slate-500">Nenhuma</li>}
              </ul>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/30">
              <p className="font-semibold text-amber-800 dark:text-amber-300">Vazias no .env ({diff.emptyInMain.length})</p>
              <ul className="mt-2 space-y-1 font-mono text-xs">
                {diff.emptyInMain.length ? diff.emptyInMain.map((k) => <li key={k}>{k}</li>) : <li className="text-slate-500">Nenhuma</li>}
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="font-semibold text-slate-800 dark:text-slate-200">Extras no .env ({diff.extraInMain.length})</p>
              <ul className="mt-2 space-y-1 font-mono text-xs">
                {diff.extraInMain.length ? diff.extraInMain.map((k) => <li key={k}>{k}</li>) : <li className="text-slate-500">Nenhuma</li>}
              </ul>
            </div>
          </div>
        </Panel>
      )}

      {tab === 'export' && (
        <div className="space-y-4">
          <Panel title=".env.example seguro">
            <div className="mb-3">
              <CheckboxField label="Limpar todos os valores (não apenas segredos)" checked={maskAll} onChange={setMaskAll} />
            </div>
            <CodeBlock code={toEnvExample(parsed, maskAll)} label=".env.example" />
          </Panel>
          <Panel title="JSON e Docker">
            <div className="grid gap-4 lg:grid-cols-2">
              <CodeBlock code={envToJson(parsed)} label="JSON" />
              <CodeBlock code={envToDockerArgs(parsed)} label="Flags Docker (-e)" />
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
