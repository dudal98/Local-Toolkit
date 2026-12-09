import { useEffect, useRef, useState } from 'react';
import { Flag, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, NumberField, Panel } from '../../components/ui';

type View = 'stopwatch' | 'countdown' | 'pomodoro';

/** Atualiza "agora" enquanto ativo (o relógio real vem de Date.now, então não atrasa em aba de fundo). */
function useNow(active: boolean, interval = 50): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), interval);
    return () => window.clearInterval(id);
  }, [active, interval]);
  return now;
}

function formatMs(ms: number, withCenti = true): string {
  const total = Math.max(0, ms);
  const h = Math.floor(total / 3600000);
  const m = Math.floor((total % 3600000) / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const cs = Math.floor((total % 1000) / 10);
  const base = `${h ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return withCenti ? `${base}.${String(cs).padStart(2, '0')}` : base;
}

/** Bipe curto com Web Audio (sem arquivos de som). */
function beep(times = 3) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    for (let i = 0; i < times; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      osc.connect(gain);
      gain.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.35;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      osc.start(t);
      osc.stop(t + 0.3);
    }
    window.setTimeout(() => void ctx.close(), times * 400 + 200);
  } catch {
    // Sem áudio disponível: o aviso visual continua.
  }
}

/** Mostra o tempo no título da aba enquanto roda e restaura ao sair. */
function useTitle(text: string | null) {
  const original = useRef<string | null>(null);
  useEffect(() => {
    if (original.current === null) original.current = document.title;
    document.title = text ?? original.current;
  }, [text]);
  useEffect(
    () => () => {
      if (original.current !== null) document.title = original.current;
    },
    [],
  );
}

const Display = ({ children, muted = false }: { children: string; muted?: boolean }) => (
  <p className={`text-center font-mono text-6xl font-bold tabular-nums sm:text-7xl ${muted ? 'text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>{children}</p>
);

function Stopwatch() {
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [accumulated, setAccumulated] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const now = useNow(running);
  const elapsed = accumulated + (running ? Math.max(0, now - startedAt) : 0);
  useTitle(running ? `⏱ ${formatMs(elapsed, false)}` : null);

  const toggle = () => {
    if (running) {
      setAccumulated((a) => a + Date.now() - startedAt);
      setRunning(false);
    } else {
      setStartedAt(Date.now());
      setRunning(true);
    }
  };
  const reset = () => {
    setRunning(false);
    setAccumulated(0);
    setLaps([]);
  };
  const lap = () => setLaps((l) => [accumulated + Date.now() - startedAt, ...l]);
  const lapDurations = laps.map((t, i) => t - (laps[i + 1] ?? 0));
  const best = lapDurations.length > 1 ? Math.min(...lapDurations) : -1;
  const worst = lapDurations.length > 1 ? Math.max(...lapDurations) : -1;

  return (
    <Panel title="Cronômetro">
      <Display>{formatMs(elapsed)}</Display>
      <div className="mt-4 flex justify-center gap-3">
        <ActionButton icon={running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={toggle}>
          {running ? 'Pausar' : elapsed ? 'Continuar' : 'Iniciar'}
        </ActionButton>
        <ActionButton variant="secondary" icon={<Flag className="h-4 w-4" />} onClick={lap} disabled={!running}>
          Volta
        </ActionButton>
        <ActionButton variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={reset} disabled={!elapsed}>
          Zerar
        </ActionButton>
      </div>
      {laps.length > 0 && (
        <table className="mx-auto mt-4 w-full max-w-md font-mono text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="py-1 font-medium">Volta</th>
              <th className="py-1 font-medium">Tempo da volta</th>
              <th className="py-1 font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {laps.map((t, i) => (
              <tr key={laps.length - i} className={`border-t border-slate-200 dark:border-slate-700 ${lapDurations[i] === best ? 'text-emerald-600' : lapDurations[i] === worst ? 'text-rose-600' : ''}`}>
                <td className="py-1">{laps.length - i}</td>
                <td className="py-1">{formatMs(lapDurations[i])}</td>
                <td className="py-1">{formatMs(t)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

function Countdown() {
  const [h, setH] = useState(0);
  const [m, setM] = useState(5);
  const [s, setS] = useState(0);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [pausedLeft, setPausedLeft] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [sound, setSound] = useState(true);
  const running = endAt !== null;
  const now = useNow(running, 100);
  const total = (h * 3600 + m * 60 + s) * 1000;
  const left = running ? Math.max(0, endAt - now) : pausedLeft ?? total;
  useTitle(running ? `⏳ ${formatMs(left, false)}` : finished ? '⏰ Tempo esgotado!' : null);

  useEffect(() => {
    if (running && now > 0 && endAt - now <= 0) {
      setEndAt(null);
      setPausedLeft(null);
      setFinished(true);
      if (sound) beep(4);
    }
  }, [running, now, endAt, sound]);

  const start = (ms = pausedLeft ?? total) => {
    if (ms <= 0) return;
    setFinished(false);
    setEndAt(Date.now() + ms);
    setPausedLeft(null);
  };
  const pause = () => {
    if (endAt) setPausedLeft(Math.max(0, endAt - Date.now()));
    setEndAt(null);
  };
  const reset = () => {
    setEndAt(null);
    setPausedLeft(null);
    setFinished(false);
  };
  const preset = (min: number) => {
    setH(Math.floor(min / 60));
    setM(min % 60);
    setS(0);
    reset();
    start(min * 60000);
  };

  return (
    <Panel title="Contagem regressiva">
      <div className={`rounded-xl p-4 ${finished ? 'animate-pulse bg-rose-100 dark:bg-rose-950/40' : ''}`}>
        <Display muted={!running && !pausedLeft && !finished}>{finished ? '00:00' : formatMs(left, false)}</Display>
        {finished && <p className="mt-1 text-center font-semibold text-rose-600">Tempo esgotado!</p>}
      </div>
      {!running && pausedLeft === null && (
        <div className="mx-auto mt-4 grid max-w-sm grid-cols-3 gap-3">
          <NumberField label="Horas" value={h} min={0} max={99} onChange={(v) => setH(Math.max(0, Math.min(99, Math.floor(v) || 0)))} />
          <NumberField label="Minutos" value={m} min={0} max={59} onChange={(v) => setM(Math.max(0, Math.min(59, Math.floor(v) || 0)))} />
          <NumberField label="Segundos" value={s} min={0} max={59} onChange={(v) => setS(Math.max(0, Math.min(59, Math.floor(v) || 0)))} />
        </div>
      )}
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {[1, 3, 5, 10, 15, 30, 60].map((min) => (
          <button key={min} type="button" onClick={() => preset(min)} aria-pressed={h * 60 + m === min && s === 0} className={`rounded-lg px-2.5 py-1 text-xs ${h * 60 + m === min && s === 0 ? 'nb-btn nb-on bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'}`}>
            {min < 60 ? `${min} min` : '1 h'}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        {running ? (
          <ActionButton icon={<Pause className="h-4 w-4" />} onClick={pause}>
            Pausar
          </ActionButton>
        ) : (
          <ActionButton icon={<Play className="h-4 w-4" />} onClick={() => start()} disabled={(pausedLeft ?? total) <= 0}>
            {pausedLeft !== null ? 'Continuar' : 'Iniciar'}
          </ActionButton>
        )}
        <ActionButton variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={reset}>
          Zerar
        </ActionButton>
        <CheckboxField label="Tocar alarme" checked={sound} onChange={setSound} />
      </div>
    </Panel>
  );
}

type Phase = 'work' | 'short' | 'long';
const PHASE_LABEL: Record<Phase, string> = { work: 'Foco', short: 'Pausa curta', long: 'Pausa longa' };

function Pomodoro() {
  const [work, setWork] = useState(25);
  const [short, setShort] = useState(5);
  const [long, setLong] = useState(15);
  const [every, setEvery] = useState(4);
  const [autoNext, setAutoNext] = useState(true);
  const [phase, setPhase] = useState<Phase>('work');
  const [done, setDone] = useState(0);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [pausedLeft, setPausedLeft] = useState<number | null>(null);
  const running = endAt !== null;
  const now = useNow(running, 200);
  const duration = (phase === 'work' ? work : phase === 'short' ? short : long) * 60000;
  const left = running ? Math.max(0, endAt - now) : pausedLeft ?? duration;
  useTitle(running ? `${phase === 'work' ? '🍅' : '☕'} ${formatMs(left, false)} · ${PHASE_LABEL[phase]}` : null);

  const nextPhase = (completedWork: boolean): Phase => {
    if (phase !== 'work') return 'work';
    const count = done + (completedWork ? 1 : 0);
    return count % Math.max(1, every) === 0 ? 'long' : 'short';
  };
  const goTo = (p: Phase, autoStart: boolean) => {
    setPhase(p);
    setPausedLeft(null);
    const ms = (p === 'work' ? work : p === 'short' ? short : long) * 60000;
    setEndAt(autoStart ? Date.now() + ms : null);
  };

  useEffect(() => {
    if (running && now > 0 && endAt - now <= 0) {
      beep(phase === 'work' ? 3 : 2);
      const completedWork = phase === 'work';
      if (completedWork) setDone((d) => d + 1);
      goTo(nextPhase(completedWork), autoNext);
    }
    // goTo e nextPhase dependem só de estados já listados.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, now, endAt]);

  const toggle = () => {
    if (running) {
      setPausedLeft(Math.max(0, endAt - Date.now()));
      setEndAt(null);
    } else {
      setEndAt(Date.now() + (pausedLeft ?? duration));
      setPausedLeft(null);
    }
  };
  const progress = 1 - left / duration;

  return (
    <Panel title="Pomodoro">
      <div className="mb-3 flex justify-center">
        <ChipGroup value={phase} onChange={(p) => goTo(p, false)} options={(['work', 'short', 'long'] as Phase[]).map((p) => ({ id: p, label: PHASE_LABEL[p] }))} />
      </div>
      <Display>{formatMs(left, false)}</Display>
      <div className="mx-auto mt-3 h-2 max-w-md overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div className={`h-full ${phase === 'work' ? 'bg-rose-500' : 'bg-emerald-500'} transition-[width]`} style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} />
      </div>
      <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-300">
        {done} ciclo(s) de foco concluído(s) · pausa longa a cada {every}
      </p>
      <div className="mt-4 flex justify-center gap-3">
        <ActionButton icon={running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} onClick={toggle}>
          {running ? 'Pausar' : pausedLeft !== null ? 'Continuar' : 'Iniciar'}
        </ActionButton>
        <ActionButton variant="secondary" icon={<SkipForward className="h-4 w-4" />} onClick={() => goTo(nextPhase(false), running)}>
          Pular
        </ActionButton>
        <ActionButton variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => { setDone(0); goTo('work', false); }}>
          Recomeçar
        </ActionButton>
      </div>
      <div className="mt-5 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-4 dark:border-slate-700">
        <NumberField label="Foco (min)" value={work} min={1} max={180} onChange={(v) => setWork(Math.max(1, Math.floor(v) || 1))} />
        <NumberField label="Pausa curta (min)" value={short} min={1} max={60} onChange={(v) => setShort(Math.max(1, Math.floor(v) || 1))} />
        <NumberField label="Pausa longa (min)" value={long} min={1} max={120} onChange={(v) => setLong(Math.max(1, Math.floor(v) || 1))} />
        <NumberField label="Pausa longa a cada" value={every} min={1} max={12} onChange={(v) => setEvery(Math.max(1, Math.floor(v) || 1))} />
      </div>
      <div className="mt-3">
        <CheckboxField label="Começar a próxima etapa sozinho" checked={autoNext} onChange={setAutoNext} />
      </div>
    </Panel>
  );
}

export default function TimerTools() {
  const [view, setView] = useState<View>('stopwatch');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'stopwatch', label: 'Cronômetro' },
          { id: 'countdown', label: 'Timer' },
          { id: 'pomodoro', label: 'Pomodoro' },
        ]}
      />
      {/* Os três ficam montados para não perder a contagem ao trocar de aba. */}
      <div className={view === 'stopwatch' ? '' : 'hidden'}>
        <Stopwatch />
      </div>
      <div className={view === 'countdown' ? '' : 'hidden'}>
        <Countdown />
      </div>
      <div className={view === 'pomodoro' ? '' : 'hidden'}>
        <Pomodoro />
      </div>
      <p className="text-xs text-slate-500">O tempo é calculado pelo relógio do sistema, então continua certo mesmo com a aba em segundo plano. Mantenha esta página aberta para ouvir o alarme.</p>
    </div>
  );
}
