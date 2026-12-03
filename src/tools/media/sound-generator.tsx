import { useEffect, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, DownloadButton, ErrorNote, NumberField, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { downloadBlob } from '../../utils/file';
import { encodeWavPcm16 } from '../../utils/media';
import {
  BINAURAL_PRESETS,
  DTMF,
  frequencyToNote,
  midiToFrequency,
  parseNote,
  sanitizeDtmf,
  synthBinaural,
  synthDtmf,
  synthNoise,
  synthSweep,
  synthTone,
  type NoiseColor,
  type Waveform,
} from '../../utils/sound-gen';

type Mode = 'tone' | 'noise' | 'sweep' | 'binaural' | 'dtmf';

const MODES: ReadonlyArray<{ id: Mode; label: string }> = [
  { id: 'tone', label: 'Tom' },
  { id: 'noise', label: 'Ruído' },
  { id: 'sweep', label: 'Varredura' },
  { id: 'binaural', label: 'Batida binaural' },
  { id: 'dtmf', label: 'Tons de telefone (DTMF)' },
];
const WAVES: ReadonlyArray<{ id: Waveform; label: string }> = [
  { id: 'sine', label: 'Senoidal' },
  { id: 'square', label: 'Quadrada' },
  { id: 'sawtooth', label: 'Dente de serra' },
  { id: 'triangle', label: 'Triangular' },
];
const NOISES: ReadonlyArray<{ id: NoiseColor; label: string }> = [
  { id: 'white', label: 'Branco' },
  { id: 'pink', label: 'Rosa' },
  { id: 'brown', label: 'Marrom' },
];
const KEYS = ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'];
const RATE = 44100;

export default function SoundGenerator() {
  const [mode, setMode] = useState<Mode>('tone');
  const [wave, setWave] = useState<Waveform>('sine');
  const [freq, setFreq] = useState(440);
  const [note, setNote] = useState('A4');
  const [volume, setVolume] = useState(30);
  const [noise, setNoise] = useState<NoiseColor>('pink');
  const [sweep, setSweep] = useState({ from: 20, to: 20000, seconds: 10, log: true });
  const [binaural, setBinaural] = useState({ base: 200, beat: 10 });
  const [digits, setDigits] = useState('0800 123 4567');
  const [exportSeconds, setExportSeconds] = useState(10);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const nodes = useRef<{ stop: () => void; osc?: OscillatorNode[]; gain?: GainNode } | null>(null);

  const gainValue = (volume / 100) ** 2;

  const ctx = () => {
    if (!ctxRef.current) ctxRef.current = new AudioContext();
    void ctxRef.current.resume();
    return ctxRef.current;
  };

  const stop = () => {
    nodes.current?.stop();
    nodes.current = null;
    setPlaying(false);
  };

  useEffect(
    () => () => {
      nodes.current?.stop();
      void ctxRef.current?.close();
    },
    [],
  );

  // Ajustes ao vivo do tom e do volume enquanto toca.
  useEffect(() => {
    const n = nodes.current;
    const c = ctxRef.current;
    if (!n || !c) return;
    n.gain?.gain.setTargetAtTime(gainValue, c.currentTime, 0.02);
    if (mode === 'tone' && n.osc?.[0]) {
      n.osc[0].frequency.setTargetAtTime(freq, c.currentTime, 0.01);
      n.osc[0].type = wave;
    }
    if (mode === 'binaural' && n.osc?.length === 2) {
      n.osc[0].frequency.setTargetAtTime(binaural.base - binaural.beat / 2, c.currentTime, 0.05);
      n.osc[1].frequency.setTargetAtTime(binaural.base + binaural.beat / 2, c.currentTime, 0.05);
    }
  }, [freq, wave, gainValue, binaural, mode]);

  const playBuffer = (channels: Float32Array[], loop: boolean) => {
    const c = ctx();
    const buf = c.createBuffer(channels.length, channels[0].length, RATE);
    channels.forEach((ch, i) => buf.copyToChannel(ch as Float32Array<ArrayBuffer>, i));
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    const gain = c.createGain();
    gain.gain.value = gainValue;
    src.connect(gain).connect(c.destination);
    src.onended = () => {
      if (nodes.current?.gain === gain) stop();
    };
    src.start();
    nodes.current = { gain, stop: () => { src.onended = null; try { src.stop(); } catch { /* já parado */ } gain.disconnect(); } };
    setPlaying(true);
  };

  const play = () => {
    stop();
    setError(null);
    try {
      if (mode === 'tone' || mode === 'binaural') {
        const c = ctx();
        const gain = c.createGain();
        gain.gain.setValueAtTime(0, c.currentTime);
        gain.gain.linearRampToValueAtTime(gainValue, c.currentTime + 0.03);
        gain.connect(c.destination);
        const oscs: OscillatorNode[] = [];
        if (mode === 'tone') {
          const o = c.createOscillator();
          o.type = wave;
          o.frequency.value = freq;
          o.connect(gain);
          oscs.push(o);
        } else {
          const merger = c.createChannelMerger(2);
          merger.connect(gain);
          [binaural.base - binaural.beat / 2, binaural.base + binaural.beat / 2].forEach((f, i) => {
            const o = c.createOscillator();
            o.frequency.value = f;
            o.connect(merger, 0, i);
            oscs.push(o);
          });
        }
        oscs.forEach((o) => o.start());
        nodes.current = {
          gain,
          osc: oscs,
          stop: () => {
            const t = c.currentTime;
            gain.gain.cancelScheduledValues(t);
            gain.gain.setValueAtTime(gain.gain.value, t);
            gain.gain.linearRampToValueAtTime(0, t + 0.03);
            oscs.forEach((o) => o.stop(t + 0.05));
          },
        };
        setPlaying(true);
      } else if (mode === 'noise') playBuffer([synthNoise({ color: noise, duration: 6, sampleRate: RATE, volume: 1, fade: 0 })], true);
      else if (mode === 'sweep') playBuffer([synthSweep({ wave, from: sweep.from, to: sweep.to, duration: sweep.seconds, sampleRate: RATE, volume: 1, log: sweep.log })], false);
      else {
        if (!sanitizeDtmf(digits)) throw new Error('Digite números, *, #, A–D ou vírgula (pausa).');
        playBuffer([synthDtmf({ digits, toneMs: 120, gapMs: 80, sampleRate: RATE, volume: 1 })], false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível tocar o som.');
    }
  };

  const pressKey = (k: string) => {
    stop();
    playBuffer([synthDtmf({ digits: k, toneMs: 180, gapMs: 0, sampleRate: RATE, volume: 1 })], false);
  };

  const exportWav = () => {
    const v = gainValue;
    let channels: Float32Array[];
    let name: string;
    if (mode === 'tone') {
      channels = [synthTone({ wave, frequency: freq, duration: exportSeconds, sampleRate: RATE, volume: v })];
      name = `tom-${freq}hz-${wave}`;
    } else if (mode === 'noise') {
      channels = [synthNoise({ color: noise, duration: exportSeconds, sampleRate: RATE, volume: v, seed: Date.now() })];
      name = `ruido-${noise}`;
    } else if (mode === 'sweep') {
      channels = [synthSweep({ wave, from: sweep.from, to: sweep.to, duration: sweep.seconds, sampleRate: RATE, volume: v, log: sweep.log })];
      name = `varredura-${sweep.from}-${sweep.to}hz`;
    } else if (mode === 'binaural') {
      channels = synthBinaural({ base: binaural.base, beat: binaural.beat, duration: exportSeconds, sampleRate: RATE, volume: v });
      name = `binaural-${binaural.base}hz-${binaural.beat}hz`;
    } else {
      channels = [synthDtmf({ digits, toneMs: 120, gapMs: 80, sampleRate: RATE, volume: v })];
      name = `dtmf-${sanitizeDtmf(digits).replace(/[*#,]/g, '_')}`;
    }
    const wav = encodeWavPcm16(channels, RATE);
    downloadBlob(new Blob([wav as Uint8Array<ArrayBuffer>], { type: 'audio/wav' }), `${name}.wav`);
  };

  const current = frequencyToNote(freq);
  const fixedLength = mode === 'sweep' || mode === 'dtmf';

  return (
    <div className="space-y-4">
      <Panel title="Tipo de som">
        <ChipGroup value={mode} onChange={(m) => { stop(); setMode(m); }} options={MODES} />
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {mode === 'tone' && (
            <>
              <NumberField label="Frequência (Hz)" value={freq} min={1} max={22000} onChange={(v) => setFreq(Math.min(22000, Math.max(1, v)))} />
              <TextField
                label="Ou uma nota (ex.: A4, C#5)"
                value={note}
                onChange={(v) => {
                  setNote(v);
                  const m = parseNote(v);
                  if (m !== null) setFreq(Math.round(midiToFrequency(m) * 100) / 100);
                }}
              />
              <SelectField label="Forma de onda" value={wave} onChange={setWave} options={WAVES} />
              <div className="sm:col-span-3">
                <RangeField label="Ajuste fino" value={freq} min={20} max={2000} onChange={setFreq} unit=" Hz" />
                <p className="mt-1 text-xs text-slate-500">
                  Nota mais próxima: {current.name}
                  {current.octave} ({current.cents >= 0 ? '+' : ''}
                  {current.cents} cents)
                </p>
              </div>
            </>
          )}
          {mode === 'noise' && <SelectField label="Cor do ruído" value={noise} onChange={(v) => { stop(); setNoise(v); }} options={NOISES} />}
          {mode === 'noise' && <p className="text-xs text-slate-500 sm:col-span-2">Branco: chiado uniforme. Rosa: mais natural, bom para concentração. Marrom: grave, parecido com chuva forte ou cachoeira.</p>}
          {mode === 'sweep' && (
            <>
              <NumberField label="De (Hz)" value={sweep.from} min={1} max={22000} onChange={(v) => setSweep((s) => ({ ...s, from: v }))} />
              <NumberField label="Até (Hz)" value={sweep.to} min={1} max={22000} onChange={(v) => setSweep((s) => ({ ...s, to: v }))} />
              <NumberField label="Duração (s)" value={sweep.seconds} min={1} max={120} onChange={(v) => setSweep((s) => ({ ...s, seconds: v }))} />
              <SelectField label="Forma de onda" value={wave} onChange={setWave} options={WAVES} />
              <div className="flex items-end pb-1">
                <CheckboxField label="Escala logarítmica (tempo igual por oitava)" checked={sweep.log} onChange={(v) => setSweep((s) => ({ ...s, log: v }))} />
              </div>
            </>
          )}
          {mode === 'binaural' && (
            <>
              <NumberField label="Frequência base (Hz)" value={binaural.base} min={40} max={1000} onChange={(v) => setBinaural((b) => ({ ...b, base: v }))} />
              <NumberField label="Diferença / batida (Hz)" value={binaural.beat} min={0.5} max={50} step={0.5} onChange={(v) => setBinaural((b) => ({ ...b, beat: v }))} />
              <SelectField label="Faixa" value={BINAURAL_PRESETS.find((p) => p.beat === binaural.beat)?.id ?? ''} onChange={(id) => { const p = BINAURAL_PRESETS.find((x) => x.id === id); if (p) setBinaural((b) => ({ ...b, beat: p.beat })); }} options={[{ id: '', label: 'Personalizada' }, ...BINAURAL_PRESETS.map((p) => ({ id: p.id, label: p.label }))]} />
              <p className="text-xs text-slate-500 sm:col-span-3">
                Use fones de ouvido: cada ouvido recebe uma frequência e o cérebro percebe a diferença como uma pulsação. Efeitos sobre foco ou sono não têm comprovação científica sólida.
              </p>
            </>
          )}
          {mode === 'dtmf' && (
            <>
              <div className="sm:col-span-2">
                <TextField label="Sequência (vírgula = pausa)" value={digits} onChange={setDigits} />
              </div>
              <div className="grid w-48 grid-cols-4 gap-1">
                {KEYS.map((k) => (
                  <button key={k} type="button" onClick={() => pressKey(k)} title={`${DTMF[k][0]} + ${DTMF[k][1]} Hz`} className="rounded border border-slate-300 py-1.5 text-sm font-semibold hover:bg-lime dark:border-slate-600 dark:hover:text-ink">
                    {k}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </Panel>
      <Panel title="Tocar e exportar">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-64">
            <RangeField label="Volume" value={volume} min={0} max={100} unit="%" onChange={setVolume} />
          </div>
          {playing ? (
            <ActionButton variant="secondary" icon={<Square className="h-4 w-4" />} onClick={stop}>
              Parar
            </ActionButton>
          ) : (
            <ActionButton icon={<Play className="h-4 w-4" />} onClick={play}>
              Tocar
            </ActionButton>
          )}
          {!fixedLength && (
            <div className="w-36">
              <NumberField label="Duração do WAV (s)" value={exportSeconds} min={1} max={600} onChange={setExportSeconds} />
            </div>
          )}
          <DownloadButton onClick={exportWav}>Baixar WAV</DownloadButton>
        </div>
        <ErrorNote message={error} />
        <p className="mt-3 text-xs text-slate-500">Comece com volume baixo: frequências agudas e ruídos podem incomodar e, em volume alto, prejudicar a audição ou os alto-falantes.</p>
      </Panel>
    </div>
  );
}
