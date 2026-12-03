import { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, CodeBlock, DownloadButton, NumberField, Panel, TextField, downloadTextFile } from '../../components/ui';
import { NANOID_ALPHABET, generateNanoId, uuidV7Timestamp, uuidVersion } from '../../utils/dev-tools';
import { generateUuidV4, generateUuidV7 } from '../../utils/security';

type Kind = 'v4' | 'v7' | 'nanoid';

const NANOID_PRESETS: ReadonlyArray<{ id: string; label: string; alphabet: string }> = [
  { id: 'default', label: 'Padrão (URL-safe)', alphabet: NANOID_ALPHABET },
  { id: 'alnum', label: 'Alfanumérico', alphabet: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' },
  { id: 'lower', label: 'Minúsculas + números', alphabet: '0123456789abcdefghijklmnopqrstuvwxyz' },
  { id: 'numbers', label: 'Só números', alphabet: '0123456789' },
  { id: 'nolook', label: 'Sem ambíguos', alphabet: '346789ABCDEFGHJKLMNPQRTUVWXYabcdefghijkmnpqrtwxyz' },
];

export default function UuidGenerator() {
  const [kind, setKind] = useState<Kind>('v4');
  const [count, setCount] = useState(5);
  const [upper, setUpper] = useState(false);
  const [hyphens, setHyphens] = useState(true);
  const [braces, setBraces] = useState(false);
  const [size, setSize] = useState(21);
  const [preset, setPreset] = useState('default');
  const [ids, setIds] = useState<string[]>([]);
  const [inspect, setInspect] = useState('');

  const generate = () => {
    const n = Math.max(1, Math.min(1000, count));
    const alphabet = NANOID_PRESETS.find((p) => p.id === preset)?.alphabet ?? NANOID_ALPHABET;
    const base = Date.now();
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      // v7: milissegundo crescente garante ordenação dentro do lote.
      out.push(kind === 'v4' ? generateUuidV4() : kind === 'v7' ? generateUuidV7(base + i) : generateNanoId(size, alphabet));
    }
    setIds(out);
  };

  // Gera no cliente (crypto.getRandomValues), não durante o SSR.
  useEffect(generate, [kind, count, size, preset]); // eslint-disable-line react-hooks/exhaustive-deps

  const formatted = useMemo(
    () =>
      ids.map((id) => {
        if (kind === 'nanoid') return id;
        let s = hyphens ? id : id.replace(/-/g, '');
        if (upper) s = s.toUpperCase();
        return braces ? `{${s}}` : s;
      }),
    [ids, kind, upper, hyphens, braces],
  );

  const info = useMemo(() => {
    const v = inspect.trim().replace(/[{}]/g, '');
    if (!v) return null;
    const normalized = /^[0-9a-f]{32}$/i.test(v) ? `${v.slice(0, 8)}-${v.slice(8, 12)}-${v.slice(12, 16)}-${v.slice(16, 20)}-${v.slice(20)}` : v;
    const version = uuidVersion(normalized);
    if (version === null) return { ok: false, text: 'Não é um UUID válido.' };
    const ts = uuidV7Timestamp(normalized);
    return { ok: true, text: `UUID versão ${version}${ts !== null ? ` · criado em ${new Date(ts).toISOString()}` : ''}` };
  }, [inspect]);

  const all = formatted.join('\n');

  return (
    <div className="space-y-4">
      <ChipGroup
        value={kind}
        onChange={setKind}
        options={[
          { id: 'v4', label: 'UUID v4 (aleatório)' },
          { id: 'v7', label: 'UUID v7 (ordenável por tempo)' },
          { id: 'nanoid', label: 'NanoID' },
        ]}
      />
      <Panel title="Opções">
        <div className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <NumberField label="Quantidade (máx. 1000)" value={count} min={1} max={1000} onChange={setCount} />
          {kind === 'nanoid' ? (
            <>
              <NumberField label="Tamanho" value={size} min={4} max={128} onChange={(v) => setSize(Math.max(4, Math.min(128, v)))} />
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Alfabeto</span>
                <select
                  value={preset}
                  onChange={(e) => setPreset(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {NANOID_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              <CheckboxField label="MAIÚSCULAS" checked={upper} onChange={setUpper} />
              <CheckboxField label="Com hífens" checked={hyphens} onChange={setHyphens} />
              <CheckboxField label="Entre chaves {}" checked={braces} onChange={setBraces} />
            </>
          )}
        </div>
        <div className="mt-3">
          <ActionButton icon={<RefreshCw className="h-4 w-4" />} onClick={generate}>
            Gerar novamente
          </ActionButton>
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          {kind === 'v7'
            ? 'UUID v7 começa com o horário em milissegundos: ótimo como chave primária, pois mantém a ordem de inserção.'
            : kind === 'nanoid'
              ? 'NanoID usa crypto.getRandomValues com descarte para evitar viés. 21 caracteres padrão ≈ mesma unicidade de um UUID v4.'
              : 'UUID v4 tem 122 bits aleatórios gerados com crypto.getRandomValues.'}
        </p>
      </Panel>

      {all && (
        <>
          <CodeBlock code={all} label={`${formatted.length} ID(s)`} />
          <DownloadButton onClick={() => downloadTextFile(all + '\n', `ids-${kind}.txt`)}>Baixar .txt</DownloadButton>
        </>
      )}

      <Panel title="Inspecionar UUID">
        <TextField label="Cole um UUID para ver a versão (e a data, se for v7)" value={inspect} onChange={setInspect} placeholder="018bcfe5-6800-7000-8000-000000000000" />
        {info && <p className={`mt-2 text-sm ${info.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>{info.text}</p>}
      </Panel>
    </div>
  );
}
