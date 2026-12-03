import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { Play, Square, Trash2 } from 'lucide-react';
import { ActionButton, ChipGroup, DownloadButton, ErrorNote, Panel, RangeField, TextField, TextFileButton, downloadTextFile } from '../../components/ui';
import { downloadBlob } from '../../utils/file';
import {
  KITS,
  PRESETS,
  STEP_COUNTS,
  TRACKS,
  beatSeconds,
  createBeat,
  parseBeat,
  presetBeat,
  renderBeat,
  renderHit,
  resizeBeat,
  serializeBeat,
  stepSeconds,
  type Beat,
  type Hit,
  type KitId,
  type TrackId,
  type TrackState,
} from '../../utils/drum-machine';
import { loopToWav, useLoopPlayer } from '../../utils/use-loop-player';

const LOOPS: ReadonlyArray<{ id: string; label: string }> = [
  { id: '1', label: '1 volta' },
  { id: '4', label: '4 voltas' },
  { id: '8', label: '8 voltas' },
  { id: '16', label: '16 voltas' },
];

const slugify = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'beat';

const smallBtn = (on: boolean) =>
  `nb-btn h-6 w-6 rounded text-[10px] font-bold ${on ? 'bg-ink text-white dark:bg-slate-100 dark:text-ink' : 'bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'}`;

export default function BeatMaker() {
  const [beat, setBeat] = useState<Beat>(() => presetBeat('boombap'));
  const [loops, setLoops] = useState('4');
  const [error, setError] = useState<string | null>(null);
  const paintRef = useRef<Hit | null>(null);

  const { playing, playhead, play, stop, preview } = useLoopPlayer(beat, renderBeat, (b) => ({
    seconds: beatSeconds(b),
    stepSeconds: stepSeconds(b.bpm),
    steps: b.steps,
  }));

  useEffect(() => {
    const end = () => (paintRef.current = null);
    window.addEventListener('pointerup', end);
    return () => window.removeEventListener('pointerup', end);
  }, []);

  const updateTrack = (id: TrackId, patch: Partial<TrackState>) =>
    setBeat((b) => ({ ...b, tracks: { ...b.tracks, [id]: { ...b.tracks[id], ...patch } } }));

  const setHit = (id: TrackId, step: number, hit: Hit) =>
    setBeat((b) => {
      const t = b.tracks[id];
      if (t.steps[step] === hit) return b;
      const steps = [...t.steps];
      steps[step] = hit;
      return { ...b, tracks: { ...b.tracks, [id]: { ...t, steps } } };
    });

  const hear = (id: TrackId) => preview((rate) => renderHit(id, beat.kit, rate));

  /** Clique liga/desliga; Shift+clique ou botão direito alterna o acento. Arrastar pinta. */
  const onCellDown = (e: PointerEvent<HTMLButtonElement>, id: TrackId, step: number) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    const current = beat.tracks[id].steps[step];
    const accent = e.shiftKey || e.button === 2;
    const next: Hit = accent ? (current === 2 ? 1 : 2) : current ? 0 : 1;
    paintRef.current = next;
    setHit(id, step, next);
    if (next) hear(id);
  };

  const exportWav = () => downloadBlob(loopToWav(renderBeat(beat, 44100), Number(loops), 44100), `${slugify(beat.title)}.wav`);

  const loadProject = (text: string) => {
    try {
      stop();
      setBeat(parseBeat(text));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir o projeto.');
    }
  };

  const clearAll = () => {
    const empty = createBeat(beat.steps, beat.bpm);
    setBeat({ ...empty, title: beat.title, swing: beat.swing, kit: beat.kit });
  };

  return (
    <div className="space-y-4">
      <Panel title="Beat">
        <div className="grid gap-4 md:grid-cols-3">
          <TextField label="Nome" value={beat.title} onChange={(title) => setBeat((b) => ({ ...b, title }))} />
          <RangeField label="Andamento" value={beat.bpm} onChange={(bpm) => setBeat((b) => ({ ...b, bpm }))} min={50} max={220} unit=" BPM" />
          <RangeField label="Swing (balanço)" value={beat.swing} onChange={(swing) => setBeat((b) => ({ ...b, swing }))} min={0} max={60} unit="%" />
          <div className="space-y-1.5">
            <span className="nb-label block text-xs">Kit de sons</span>
            <ChipGroup value={beat.kit} onChange={(kit: KitId) => setBeat((b) => ({ ...b, kit }))} options={KITS} />
          </div>
          <div className="space-y-1.5">
            <span className="nb-label block text-xs">Passos</span>
            <ChipGroup
              value={String(beat.steps)}
              onChange={(v) => setBeat((b) => resizeBeat(b, Number(v)))}
              options={STEP_COUNTS.map((n) => ({ id: String(n), label: `${n} (${n / 16} compasso${n > 16 ? 's' : ''})` }))}
            />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <ActionButton onClick={() => (playing ? stop() : play())} icon={playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}>
            {playing ? 'Parar' : 'Tocar'}
          </ActionButton>
          <ActionButton variant="secondary" icon={<Trash2 className="h-4 w-4" />} onClick={clearAll}>
            Limpar tudo
          </ActionButton>
          <span className="text-xs text-slate-500 dark:text-slate-400">Espaço toca e para.</span>
        </div>
        <div className="mt-4">
          <span className="nb-label block text-xs">Ritmos de exemplo</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <ActionButton key={p.id} variant="secondary" onClick={() => setBeat(presetBeat(p.id))}>
                {p.label}
              </ActionButton>
            ))}
          </div>
        </div>
      </Panel>

      <Panel title="Sequenciador">
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          Clique (ou arraste) para ligar e desligar. <strong>Shift + clique</strong> ou botão direito marca um acento (batida mais forte). Clique no nome para ouvir o som.
        </p>
        <div className="overflow-x-auto rounded border border-ink bg-white p-2 dark:bg-slate-900" style={{ touchAction: 'none' }} onContextMenu={(e: MouseEvent) => e.preventDefault()}>
          <div className="inline-grid select-none items-center gap-1" style={{ gridTemplateColumns: `8.5rem 3.5rem 4.5rem repeat(${beat.steps}, 1.6rem)` }}>
            {TRACKS.map((track) => {
              const t = beat.tracks[track.id];
              return [
                <button
                  key={`n-${track.id}`}
                  type="button"
                  onClick={() => hear(track.id)}
                  className="sticky left-0 z-10 flex h-7 items-center gap-1.5 truncate bg-white pr-1 text-left text-xs font-bold text-ink dark:bg-slate-900 dark:text-slate-100"
                  title="Ouvir"
                >
                  <span className="h-3 w-3 shrink-0 rounded-sm border border-ink" style={{ backgroundColor: track.color }} />
                  {track.label}
                </button>,
                <div key={`ms-${track.id}`} className="flex gap-1">
                  <button type="button" aria-pressed={t.muted} aria-label={`Mudo: ${track.label}`} title="Mudo" onClick={() => updateTrack(track.id, { muted: !t.muted })} className={smallBtn(t.muted)}>
                    M
                  </button>
                  <button type="button" aria-pressed={t.solo} aria-label={`Solo: ${track.label}`} title="Solo" onClick={() => updateTrack(track.id, { solo: !t.solo })} className={smallBtn(t.solo)}>
                    S
                  </button>
                </div>,
                <input
                  key={`v-${track.id}`}
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(t.volume * 100)}
                  onChange={(e) => updateTrack(track.id, { volume: Number(e.target.value) / 100 })}
                  aria-label={`Volume: ${track.label}`}
                  className="w-16 accent-[#0f0f0f] dark:accent-[#f7f4dc]"
                />,
                ...t.steps.map((hit, step) => (
                  <button
                    key={`${track.id}-${step}`}
                    type="button"
                    aria-label={`${track.label}, passo ${step + 1}${hit === 2 ? ' (acento)' : hit ? ' (ligado)' : ''}`}
                    aria-pressed={hit > 0}
                    onPointerDown={(e) => onCellDown(e, track.id, step)}
                    onPointerEnter={() => paintRef.current !== null && setHit(track.id, step, paintRef.current)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setHit(track.id, step, e.shiftKey ? (hit === 2 ? 1 : 2) : hit ? 0 : 1);
                      }
                    }}
                    className={`h-7 w-[1.6rem] rounded-[3px] ${step % 4 === 0 ? 'ml-0.5' : ''} ${
                      hit === 2 ? 'shadow-[inset_0_0_0_3px_#0f0f0f]' : hit ? 'shadow-[inset_0_0_0_1px_#0f0f0f]' : Math.floor(step / 4) % 2 ? 'bg-slate-100 dark:bg-slate-800' : 'bg-slate-200 dark:bg-slate-950'
                    } ${playhead === step ? 'brightness-75 dark:brightness-150' : ''} ${t.muted && !hit ? 'opacity-40' : ''}`}
                    style={hit ? { backgroundColor: track.color, opacity: t.muted ? 0.4 : hit === 1 ? 0.6 : 1 } : undefined}
                  />
                )),
              ];
            })}
            <div className="sticky left-0 z-10 bg-white dark:bg-slate-900" />
            <div />
            <div />
            {Array.from({ length: beat.steps }, (_, step) => (
              <div key={`p-${step}`} className={`h-1.5 rounded-sm ${playhead === step ? 'bg-ink dark:bg-slate-100' : ''}`} />
            ))}
          </div>
        </div>
      </Panel>

      <Panel title="Exportar e salvar">
        <div className="flex flex-wrap items-center gap-3">
          <ChipGroup value={loops} onChange={setLoops} options={LOOPS} />
          <DownloadButton onClick={exportWav}>Baixar WAV</DownloadButton>
          <ActionButton variant="secondary" onClick={() => downloadTextFile(serializeBeat(beat), `${slugify(beat.title)}.beat.json`, 'application/json')}>
            Salvar projeto (.json)
          </ActionButton>
          <TextFileButton accept=".json,application/json" label="Abrir projeto" onText={loadProject} />
        </div>
        <ErrorNote message={error} />
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          Todos os sons são sintetizados no seu navegador, sem amostras baixadas. O projeto fica num arquivo no seu computador. Uma volta dura {beatSeconds(beat).toFixed(2)} s.
        </p>
      </Panel>
    </div>
  );
}
