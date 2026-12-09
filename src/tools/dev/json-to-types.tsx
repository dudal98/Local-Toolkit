import { useMemo, useState } from 'react';
import { ChipGroup, CodeBlock, ErrorNote, Panel, TextField } from '../../components/ui';
import { generateTypesFromJson, type TargetLang } from '../../utils/json-types';
import { pick } from '../../i18n';

const SAMPLE_JSON = JSON.stringify(
  {
    id: 1,
    nome: 'Maria Silva',
    ativo: true,
    saldo: 1540.5,
    tags: ['vip', 'mensal'],
    endereco: {
      cidade: 'São Paulo',
      uf: 'SP',
    },
  },
  null,
  2,
);

const SAMPLE_JSON_EN = JSON.stringify(
  {
    id: 1,
    name: 'Maria Silva',
    active: true,
    balance: 1540.5,
    tags: ['vip', 'monthly'],
    address: {
      city: 'New York',
      state: 'NY',
    },
  },
  null,
  2,
);

const LANGS: ReadonlyArray<{ id: TargetLang; label: string }> = [
  { id: 'ts', label: 'TypeScript' },
  { id: 'zod', label: 'Zod' },
  { id: 'python', label: 'Python (dataclass)' },
  { id: 'go', label: 'Go (struct)' },
  { id: 'sql', label: 'SQL (CREATE TABLE)' },
];

export default function JsonToTypes() {
  const [json, setJson] = useState(() => pick(SAMPLE_JSON, SAMPLE_JSON_EN));
  const [rootName, setRootName] = useState(() => pick('Usuario', 'User'));
  const [lang, setLang] = useState<TargetLang>('ts');

  const result = useMemo(() => {
    if (!json.trim()) return { code: '', error: null as string | null };
    try {
      return { code: generateTypesFromJson(json, rootName, lang), error: null as string | null };
    } catch (e) {
      return { code: '', error: e instanceof Error ? e.message : 'JSON inválido.' };
    }
  }, [json, rootName, lang]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="JSON de entrada">
          <div className="space-y-3">
            <TextField label="Nome do tipo / tabela raiz" value={rootName} onChange={setRootName} placeholder="Usuario" />
            <TextField label="Cole o JSON" value={json} onChange={setJson} multiline rows={12} />
          </div>
        </Panel>

        <Panel title="Linguagem / Formato">
          <div className="space-y-3">
            <ChipGroup value={lang} onChange={setLang} options={LANGS} />
            <ErrorNote message={result.error} />
            {result.code && <CodeBlock code={result.code} label={LANGS.find((l) => l.id === lang)?.label} />}
          </div>
        </Panel>
      </div>
    </div>
  );
}
