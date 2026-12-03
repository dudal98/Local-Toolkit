import { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, CodeBlock, CopyButton, DownloadButton, ErrorNote, NumberField, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { generateBulkCodes, maskToSegments, type CodeSegment, type SegmentKind } from '../../utils/bulk-codes';

type Mode = 'builder' | 'mask';

const KIND_OPTIONS: ReadonlyArray<{ id: SegmentKind; label: string }> = [
  { id: 'upper', label: 'Letras maiúsculas (A–Z)' },
  { id: 'lower', label: 'Letras minúsculas (a–z)' },
  { id: 'digit', label: 'Números aleatórios (0–9)' },
  { id: 'alnum', label: 'Alfanumérico (A–Z, 0–9)' },
  { id: 'hex', label: 'Hexadecimal (0–F)' },
  { id: 'fixed', label: 'Texto fixo' },
  { id: 'seq', label: 'Sequência numérica (001, 002…)' },
  { id: 'custom', label: 'Lista de caracteres' },
];

export default function BulkCodeGenerator() {
  const [mode, setMode] = useState<Mode>('builder');
  const nextId = useRef(10);
  const [segments, setSegments] = useState<CodeSegment[]>([
    { id: 1, kind: 'upper', count: 2, value: '' },
    { id: 2, kind: 'digit', count: 6, value: '' },
  ]);
  const [mask, setMask] = useState('AA######');
  const [quantity, setQuantity] = useState(20);
  const [unique, setUnique] = useState(true);
  const [avoidAmbiguous, setAvoidAmbiguous] = useState(false);
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [seed, setSeed] = useState(1);

  const activeSegments = useMemo(() => (mode === 'builder' ? segments : maskToSegments(mask)), [mode, segments, mask]);

  const result = useMemo(
    () => {
      void seed;
      return generateBulkCodes(activeSegments, { quantity, unique, avoidAmbiguous, prefix, suffix });
    },
    [activeSegments, quantity, unique, avoidAmbiguous, prefix, suffix, seed],
  );

  const updateSeg = (id: number, patch: Partial<CodeSegment>) => {
    setSegments((p) => p.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const moveSeg = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= segments.length) return;
    setSegments((p) => {
      const next = [...p];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const text = result.codes.join('\n');
  const csv = ['codigo', ...result.codes].join('\n');

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={setMode}
        options={[
          { id: 'builder', label: 'Montar por blocos' },
          { id: 'mask', label: 'Máscara rápida (ex.: AA######)' },
        ]}
      />

      {mode === 'builder' ? (
        <Panel title="Blocos do código (na ordem em que aparecem)">
          <div className="space-y-2.5">
            {segments.map((seg, idx) => (
              <div key={seg.id} className="grid items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950 sm:grid-cols-[1fr_140px_auto]">
                <SelectField label={`Bloco #${idx + 1}`} value={seg.kind} onChange={(k) => updateSeg(seg.id, { kind: k })} options={KIND_OPTIONS} />

                {seg.kind === 'fixed' || seg.kind === 'custom' ? (
                  <TextField
                    label={seg.kind === 'fixed' ? 'Texto' : 'Caracteres permitidos'}
                    value={seg.value}
                    onChange={(v) => updateSeg(seg.id, { value: v })}
                    placeholder={seg.kind === 'fixed' ? 'Ex.: BR-' : 'Ex.: ABC123'}
                  />
                ) : (
                  <NumberField
                    label={seg.kind === 'seq' ? 'Dígitos (zeros)' : 'Quantidade'}
                    value={seg.count}
                    min={1}
                    max={64}
                    onChange={(v) => updateSeg(seg.id, { count: Math.max(1, Math.min(64, v)) })}
                  />
                )}

                <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                  {seg.kind === 'custom' && (
                    <div className="w-24">
                      <NumberField label="Tam." value={seg.count} min={1} max={64} onChange={(v) => updateSeg(seg.id, { count: Math.max(1, Math.min(64, v)) })} />
                    </div>
                  )}
                  {seg.kind === 'seq' && (
                    <div className="w-24">
                      <NumberField label="Início" value={seg.start ?? 1} min={0} onChange={(v) => updateSeg(seg.id, { start: Math.max(0, v) })} />
                    </div>
                  )}
                  <button type="button" onClick={() => moveSeg(idx, -1)} disabled={idx === 0} aria-label="Subir" className="rounded-lg border border-slate-300 p-2 disabled:opacity-30 dark:border-slate-700">
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => moveSeg(idx, 1)} disabled={idx === segments.length - 1} aria-label="Descer" className="rounded-lg border border-slate-300 p-2 disabled:opacity-30 dark:border-slate-700">
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSegments((p) => (p.length > 1 ? p.filter((x) => x.id !== seg.id) : p))}
                    disabled={segments.length <= 1}
                    aria-label="Remover bloco"
                    className="rounded-lg border border-red-300 p-2 text-red-600 disabled:opacity-30 dark:border-red-900"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}

            <div className="flex flex-wrap gap-2 pt-1">
              <ActionButton
                variant="secondary"
                onClick={() => setSegments((p) => [...p, { id: nextId.current++, kind: 'digit', count: 4, value: '' }])}
                icon={<Plus className="h-4 w-4" />}
              >
                Adicionar bloco
              </ActionButton>
              <ActionButton
                variant="secondary"
                onClick={() =>
                  setSegments([
                    { id: nextId.current++, kind: 'upper', count: 2, value: '' },
                    { id: nextId.current++, kind: 'digit', count: 6, value: '' },
                  ])
                }
              >
                Exemplo: 2 Letras + 6 Números
              </ActionButton>
            </div>
          </div>
        </Panel>
      ) : (
        <Panel title="Máscara do código">
          <div className="space-y-2">
            <TextField label="Padrão" value={mask} onChange={setMask} placeholder="AA######" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <code>A</code> = maiúscula · <code>a</code> = minúscula · <code>#</code> ou <code>9</code> = número · <code>*</code> = alfanumérico · <code>X</code> = hex · <code>{'{TEXTO}'}</code> = texto fixo (ex.: <code>{'{VIP}-AA####'}</code>).
            </p>
          </div>
        </Panel>
      )}

      <Panel title="Quantidade e opções">
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberField label="Quantidade de códigos (até 10.000)" value={quantity} min={1} max={10000} onChange={(v) => setQuantity(Math.max(1, Math.min(10000, v)))} />
          <TextField label="Prefixo em todos (opcional)" value={prefix} onChange={setPrefix} placeholder="Ex.: BR-" />
          <TextField label="Sufixo em todos (opcional)" value={suffix} onChange={setSuffix} placeholder="Ex.: -26" />
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <CheckboxField label="Garantir códigos únicos (sem repetição)" checked={unique} onChange={setUnique} />
          <CheckboxField label="Evitar caracteres parecidos (0/O, 1/I/l)" checked={avoidAmbiguous} onChange={setAvoidAmbiguous} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <ActionButton onClick={() => setSeed((s) => s + 1)} icon={<RefreshCw className="h-4 w-4" />}>
            Gerar novamente
          </ActionButton>
          <CopyButton text={text} label="Copiar todos" />
          <DownloadButton onClick={() => downloadTextFile(text, 'codigos.txt', 'text/plain')}>Baixar TXT</DownloadButton>
          <DownloadButton onClick={() => downloadTextFile(csv, 'codigos.csv', 'text/csv')}>Baixar CSV</DownloadButton>
          <DownloadButton onClick={() => downloadTextFile(JSON.stringify(result.codes, null, 2), 'codigos.json', 'application/json')}>Baixar JSON</DownloadButton>
        </div>
      </Panel>

      {result.truncated && (
        <ErrorNote message={`Não há combinações únicas suficientes para gerar ${quantity} códigos com esse padrão; gerados ${result.codes.length}.`} />
      )}

      <Panel title={`Códigos gerados (${result.codes.length})`}>
        <CodeBlock code={text} label="Lista" />
      </Panel>
    </div>
  );
}
