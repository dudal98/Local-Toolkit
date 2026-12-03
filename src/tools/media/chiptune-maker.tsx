import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Play, Square, Trash2 } from 'lucide-react';
import {
  ActionButton,
  CheckboxField,
  ChipGroup,
  DownloadButton,
  ErrorNote,
  Panel,
  RangeField,
  TextField,
  TextFileButton,
  downloadTextFile,
} from '../../components/ui';
import { downloadBlob } from '../../utils/file';
import { loopToWav, useLoopPlayer } from '../../utils/use-loop-player';
import {
  CHANNELS,
  DRUMS,
  STEP_OPTIONS,
  demoSong,
  noteLabel,
  parseSong,
  renderPreview,
  renderSong,
  resizeSong,
  serializeSong,
  songSeconds,
  stepSeconds,
  type Cell,
  type ChannelId,
  type ChannelState,
  type Duty,
  type Envelope,
  type Song,
} from '../../utils/chiptune';

const ROWS = 25; // duas oitavas
const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);
const DEFAULT_BASE: Record<ChannelId, number> = { pulse1: 60, pulse2: 55, triangle: 36, noise: 0 };

const DUTIES: ReadonlyArray<{ id: string; label: string }> = [
  { id: '0.125', label: '12,5% (fino)' },
  { id: '0.25', label: '25% (anasalado)' },
  { id: '0.5', label: '50% (quadrado)' },
];
const ENVELOPES: ReadonlyArray<{ id: Envelope; label: string }> = [
  { id: 'short', label: 'Curta (staccato)' },
  { id: 'long', label: 'Longa (une notas iguais)' },
];
const DEMOS: ReadonlyArray<{ id: 'adventure' | 'dungeon' | 'empty'; label: string }> = [
  { id: 'adventure', label: 'Exemplo: Aventura' },
  { id: 'dungeon', label: 'Exemplo: Masmorra' },
  { id: 'empty', label: 'Em branco' },
];
const LOOPS: ReadonlyArray<{ id: string; label: string }> = [
  { id: '1', label: '1 volta' },
  { id: '2', label: '2 voltas' },
  { id: '4', label: '4 voltas' },
  { id: '8', label: '8 voltas' },
];

const slugify = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'musica-8bit';

export default function ChiptuneMaker() {
  const [song, setSong] = useState<Song>(() => demoSong('adventure'));
  const [active, setActive] = useState<ChannelId>('pulse1');
  const [bases, setBases] = useState(DEFAULT_BASE);
  const [loops, setLoops] = useState('2');
  const [error, setError] = useState<string | null>(null);

  const paintRef = useRef<'add' | 'erase' | null>(null);
  const songRef = useRef(song);
  songRef.current = song;

  const channel = song.channels[active];
  const isNoise = active === 'noise';
  const base = bases[active];
  const rows: Cell[] = isNoise ? DRUMS.map((d) => d.id) : Array.from({ length: ROWS }, (_, i) => base + ROWS - 1 - i);

  const { playing, playhead, play, stop, preview: playSound } = useLoopPlayer(song, renderSong, (s) => ({
    seconds: songSeconds(s),
    stepSeconds: stepSeconds(s.bpm),
    steps: s.steps,
  }));

  // Pintar arrastando termina ao soltar o botão do mouse em qualquer lugar.
  useEffect(() => {
    const endPaint = () => (paintRef.current = null);
    window.addEventListener('pointerup', endPaint);
    return () => window.removeEventListener('pointerup', endPaint);
  }, []);

  const updateChannel = (patch: Partial<ChannelState>, id: ChannelId = active) =>
    setSong((s) => ({ ...s, channels: { ...s.channels, [id]: { ...s.channels[id], ...patch } } }));

  const preview = (cell: Exclude<Cell, null>) =>
    playSound((rate) => renderPreview(active, cell, songRef.current.channels[active], rate));

  const applyCell = (step: number, cell: Exclude<Cell, null>, mode: 'add' | 'erase') => {
    setSong((s) => {
      const ch = s.channels[active];
      const current = ch.notes[step];
      const next = mode === 'add' ? cell : current === cell ? null : current;
      if (next === current) return s;
      const notes = [...ch.notes];
      notes[step] = next;
      return { ...s, channels: { ...s.channels, [active]: { ...ch, notes } } };
    });
  };

  const onCellDown = (step: number, cell: Exclude<Cell, null>) => {
    const mode = channel.notes[step] === cell ? 'erase' : 'add';
    paintRef.current = mode;
    applyCell(step, cell, mode);
    if (mode === 'add') preview(cell);
  };

  const exportWav = () => downloadBlob(loopToWav(renderSong(song, 44100), Number(loops), 44100), `${slugify(song.title)}.wav`);

  const loadProject = (text: string) => {
    try {
      stop();
      setSong(parseSong(text));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir o projeto.');
    }
  };

  const cellLabel = (cell: Cell) =>
    typeof cell === 'string' ? DRUMS.find((d) => d.id === cell)?.label ?? cell : typeof cell === 'number' ? noteLabel(cell) : '';

  return (
    <div className="space-y-4">
      <Panel title="Música">
        <div className="grid gap-4 md:grid-cols-[2fr_2fr_1fr]">
          <TextField label="Nome" value={song.title} onChange={(title) => setSong((s) => ({ ...s, title }))} />
          <RangeField label="Andamento" value={song.bpm} onChange={(bpm) => setSong((s) => ({ ...s, bpm }))} min={60} max={240} unit=" BPM" />
          <div className="space-y-1.5">
            <span className="nb-label block text-xs">Passos</span>
            <ChipGroup
              value={String(song.steps)}
              onChange={(v) => setSong((s) => resizeSong(s, Number(v)))}
              options={STEP_OPTIONS.map((n) => ({ id: String(n), label: String(n) }))}
            />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <ActionButton
            onClick={() => (playing ? stop() : play())}
            icon={playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          >
            {playing ? 'Parar' : 'Tocar'}
          </ActionButton>
          {DEMOS.map((d) => (
            <ActionButton key={d.id} variant="secondary" onClick={() => { setSong(demoSong(d.id)); setBases(DEFAULT_BASE); }}>
              {d.label}
            </ActionButton>
          ))}
          <span className="text-xs text-slate-500 dark:text-slate-400">Espaço toca e para. Clique ou arraste na grade para desenhar notas.</span>
        </div>
      </Panel>

      <Panel title="Canal">
        <ChipGroup value={active} onChange={setActive} options={CHANNELS.map((c) => ({ id: c.id, label: c.label }))} />
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <RangeField label="Volume" value={Math.round(channel.volume * 100)} onChange={(v) => updateChannel({ volume: v / 100 })} min={0} max={100} unit="%" />
          {(active === 'pulse1' || active === 'pulse2') && (
            <div className="space-y-1.5">
              <span className="nb-label block text-xs">Timbre (largura do pulso)</span>
              <ChipGroup value={String(channel.duty)} onChange={(v) => updateChannel({ duty: Number(v) as Duty })} options={DUTIES} />
            </div>
          )}
          {!isNoise && (
            <div className="space-y-1.5">
              <span className="nb-label block text-xs">Duração da nota</span>
              <ChipGroup value={channel.envelope} onChange={(envelope) => updateChannel({ envelope })} options={ENVELOPES} />
            </div>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <CheckboxField label="Mudo" checked={channel.muted} onChange={(muted) => updateChannel({ muted })} />
          {!isNoise && (
            <>
              <ActionButton variant="secondary" icon={<ChevronDown className="h-4 w-4" />} onClick={() => setBases((b) => ({ ...b, [active]: Math.max(24, b[active] - 12) }))}>
                Oitava abaixo
              </ActionButton>
              <ActionButton variant="secondary" icon={<ChevronUp className="h-4 w-4" />} onClick={() => setBases((b) => ({ ...b, [active]: Math.min(72, b[active] + 12) }))}>
                Oitava acima
              </ActionButton>
            </>
          )}
          <ActionButton variant="secondary" icon={<Trash2 className="h-4 w-4" />} onClick={() => updateChannel({ notes: Array<Cell>(song.steps).fill(null) })}>
            Limpar canal
          </ActionButton>
        </div>

        <div className="mt-4 overflow-x-auto rounded border border-ink bg-white p-2 dark:bg-slate-900" style={{ touchAction: 'none' }}>
          <div className="inline-grid select-none gap-px" style={{ gridTemplateColumns: `4.5rem repeat(${song.steps}, 1.25rem)` }}>
            {rows.map((cell) => {
              const black = typeof cell === 'number' && BLACK_KEYS.has(((cell % 12) + 12) % 12);
              const label = cellLabel(cell);
              return [
                <div
                  key={`l-${label}`}
                  className={`sticky left-0 z-10 flex h-5 items-center pr-1 text-[10px] font-bold ${black ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400' : 'bg-white text-ink dark:bg-slate-900 dark:text-slate-100'}`}
                >
                  {label}
                </div>,
                ...Array.from({ length: song.steps }, (_, step) => {
                  const on = channel.notes[step] === cell;
                  const beat = step % 4 === 0;
                  return (
                    <button
                      key={`${label}-${step}`}
                      type="button"
                      aria-label={`${label}, passo ${step + 1}${on ? ' (ligado)' : ''}`}
                      aria-pressed={on}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
                        onCellDown(step, cell as Exclude<Cell, null>);
                      }}
                      onPointerEnter={() => paintRef.current && applyCell(step, cell as Exclude<Cell, null>, paintRef.current)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onCellDown(step, cell as Exclude<Cell, null>);
                        }
                      }}
                      className={`h-5 w-5 rounded-[2px] ${beat ? 'border-l-2 border-l-ink/40 dark:border-l-slate-500' : ''} ${
                        on ? 'shadow-[inset_0_0_0_2px_#0f0f0f]' : black ? 'bg-slate-200 dark:bg-slate-800' : 'bg-slate-100 dark:bg-slate-950'
                      } ${playhead === step && !on ? 'brightness-90 dark:brightness-150' : ''}`}
                      style={on ? { backgroundColor: CHANNELS.find((c) => c.id === active)?.color } : undefined}
                    />
                  );
                }),
              ];
            })}
            {/* Linha do tempo com o passo tocando */}
            <div className="sticky left-0 z-10 bg-white dark:bg-slate-900" />
            {Array.from({ length: song.steps }, (_, step) => (
              <div key={`t-${step}`} className={`h-2 rounded-[2px] ${playhead === step ? 'bg-ink dark:bg-slate-100' : ''}`} />
            ))}
          </div>
        </div>

        {/* Visão geral dos quatro canais: clique para trocar */}
        <div className="mt-3 space-y-1">
          {CHANNELS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActive(c.id)}
              aria-label={`Editar ${c.label}`}
              className={`flex w-full items-center gap-2 rounded px-1 py-0.5 text-left ${active === c.id ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
            >
              <span className="w-36 shrink-0 truncate text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                {c.label}
                {song.channels[c.id].muted ? ' (mudo)' : ''}
              </span>
              <span className="grid flex-1 gap-px" style={{ gridTemplateColumns: `repeat(${song.steps}, minmax(0, 1fr))` }}>
                {song.channels[c.id].notes.map((n, i) => (
                  <span
                    key={i}
                    className={`h-2.5 rounded-[1px] ${n === null ? 'bg-slate-100 dark:bg-slate-900' : ''} ${playhead === i ? 'outline outline-1 outline-ink dark:outline-slate-100' : ''}`}
                    style={n !== null ? { backgroundColor: c.color, opacity: song.channels[c.id].muted ? 0.35 : 1 } : undefined}
                  />
                ))}
              </span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel title="Exportar e salvar">
        <div className="flex flex-wrap items-center gap-3">
          <ChipGroup value={loops} onChange={setLoops} options={LOOPS} />
          <DownloadButton onClick={exportWav}>Baixar WAV</DownloadButton>
          <ActionButton variant="secondary" onClick={() => downloadTextFile(serializeSong(song), `${slugify(song.title)}.chiptune.json`, 'application/json')}>
            Salvar projeto (.json)
          </ActionButton>
          <TextFileButton accept=".json,application/json" label="Abrir projeto" onText={loadProject} />
        </div>
        <ErrorNote message={error} />
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          O som é sintetizado no seu navegador (ondas de pulso, triangular e ruído, como nos consoles antigos). O projeto fica num arquivo no seu computador: nada é enviado.
          Duração de uma volta: {songSeconds(song).toFixed(1)} s.
        </p>
      </Panel>
    </div>
  );
}
