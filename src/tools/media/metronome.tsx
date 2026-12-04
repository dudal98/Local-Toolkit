import { useEffect, useRef, useState } from 'react';
import { Minus, Play, Plus, Square } from 'lucide-react';
import { ActionButton, CheckboxField, Panel, RangeField, SelectField } from '../../components/ui';
import { barPattern, bpmFromTaps, clickInterval, tempoMarking, type ClickKind } from '../../utils/sound-gen';

const SUBDIVISIONS = [
  { id: '1', label: 'Semínimas (1 por tempo)' },
  { id: '2', label: 'Colcheias (2 por tempo)' },
  { id: '3', label: 'Tercinas (3 por tempo)' },
  { id: '4', label: 'Semicolcheias (4 por tempo)' },
];
const PITCH: Record<ClickKind, number> = { accent: 1600, beat: 1000, sub: 700 };
const LOOKAHEAD = 0.12;

export default function Metronome() {
  const [bpm, setBpm] = useState(100);
  const [beats, setBeats] = useState(4);
  const [sub, setSub] = useState('1');
  const [accent, setAccent] = useState(true);
  const [volume, setVolume] = useState(70);
  const [running, setRunning] = useState(false);
  const [current, setCurrent] = useState(-1);
  const [taps, setTaps] = useState<number[]>([]);
  const ctxRef = useRef<AudioContext | null>(null);
  const settings = useRef({ bpm, beats, sub: Number(sub), accent, volume });
  settings.current = { bpm, beats, sub: Number(sub), accent, volume };

  useEffect(() => {
    if (!running) return;
    if (!ctxRef.current) ctxRef.current = new AudioContext();
    const c = ctxRef.current;
    void c.resume();
    let next = c.currentTime + 0.08;
    let step = 0;
    const visual: Array<{ t: number; beat: number }> = [];
    let raf = 0;

    const click = (t: number, kind: ClickKind) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = PITCH[kind];
      const peak = (settings.current.volume / 100) ** 2 * (kind === 'sub' ? 0.5 : 1);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.06);
    };

    // Agenda os cliques com antecedência no relógio do áudio: preciso mesmo com a aba ocupada.
    const timer = window.setInterval(() => {
      const s = settings.current;
      const pattern = barPattern(s.beats, s.sub, s.accent);
      while (next < c.currentTime + LOOKAHEAD) {
        const i = step % pattern.length;
        click(next, pattern[i]);
        if (i % s.sub === 0) visual.push({ t: next, beat: i / s.sub });
        next += clickInterval(s.bpm, s.sub);
        step = (i + 1) % pattern.length;
      }
    }, 25);

    const draw = () => {
      while (visual.length && visual[0].t <= c.currentTime) setCurrent(visual.shift()!.beat);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(raf);
      setCurrent(-1);
    };
  }, [running]);

  useEffect(() => () => void ctxRef.current?.close(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === ' ') {
        e.preventDefault();
        setRunning((r) => !r);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const tap = () => {
    const now = performance.now();
    const list = [...taps.filter((t) => now - t < 4000), now].slice(-9);
    setTaps(list);
    const b = bpmFromTaps(list);
    if (b) setBpm(Math.min(300, Math.max(20, b)));
  };

  const change = (d: number) => setBpm((b) => Math.min(300, Math.max(20, b + d)));

  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex flex-col items-center gap-4 py-4">
          <div className="flex items-center gap-4">
            <button type="button" aria-label="Diminuir BPM" onClick={() => change(-1)} className="rounded-full border border-ink p-2 hover:bg-lime dark:border-slate-600 dark:hover:text-ink">
              <Minus className="h-5 w-5" />
            </button>
            <div className="text-center">
              <div className="text-6xl font-bold tabular-nums text-ink dark:text-slate-100">{bpm}</div>
              <div className="text-sm text-slate-500">
                BPM · {tempoMarking(bpm)}
              </div>
            </div>
            <button type="button" aria-label="Aumentar BPM" onClick={() => change(1)} className="rounded-full border border-ink p-2 hover:bg-lime dark:border-slate-600 dark:hover:text-ink">
              <Plus className="h-5 w-5" />
            </button>
          </div>
          <div className="flex gap-2" aria-hidden="true">
            {Array.from({ length: beats }, (_, i) => (
              <span key={i} className={`h-5 w-5 rounded-full border-2 transition-colors ${current === i ? (i === 0 && accent ? 'border-ink bg-ink dark:border-lime dark:bg-lime' : 'border-lime bg-lime') : 'border-slate-300 dark:border-slate-600'}`} />
            ))}
          </div>
          <div className="w-full max-w-md">
            <RangeField label="Andamento" value={bpm} min={20} max={300} onChange={setBpm} unit=" BPM" />
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {running ? (
              <ActionButton variant="secondary" icon={<Square className="h-4 w-4" />} onClick={() => setRunning(false)}>
                Parar
              </ActionButton>
            ) : (
              <ActionButton icon={<Play className="h-4 w-4" />} onClick={() => setRunning(true)}>
                Iniciar
              </ActionButton>
            )}
            <ActionButton variant="secondary" onClick={tap}>
              Tap tempo (toque no ritmo)
            </ActionButton>
          </div>
          <p className="text-xs text-slate-500">Atalho: barra de espaço inicia e para.</p>
        </div>
      </Panel>
      <Panel title="Compasso">
        <div className="grid gap-3 sm:grid-cols-4">
          <SelectField label="Tempos por compasso" value={String(beats)} onChange={(v) => setBeats(Number(v))} options={Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1), label: `${i + 1}/4` }))} />
          <SelectField label="Subdivisão" value={sub} onChange={setSub} options={SUBDIVISIONS} />
          <RangeField label="Volume" value={volume} min={0} max={100} unit="%" onChange={setVolume} />
          <div className="flex items-end pb-1">
            <CheckboxField label="Acentuar o 1º tempo" checked={accent} onChange={setAccent} />
          </div>
        </div>
      </Panel>
    </div>
  );
}
