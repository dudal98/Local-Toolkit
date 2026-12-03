import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { detectAudioSegments, encodeWavSegment, type AudioSegment } from '../../utils/audio-split';
import { downloadAsZip, downloadBlob, stripExtension } from '../../utils/file';
import { formatVideoTimestamp } from '../../utils/video-tools';

export default function AudioSilenceSplitter() {
  const [file, setFile] = useState<File | null>(null);
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [thresholdDb, setThresholdDb] = useState(-38);
  const [minSilenceMs, setMinSilenceMs] = useState(600);
  const [minSegmentMs, setMinSegmentMs] = useState(400);
  const [paddingMs, setPaddingMs] = useState(80);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAudio = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    try {
      const ctx = new AudioContext();
      try {
        const decoded = await ctx.decodeAudioData(await f.arrayBuffer());
        setFile(f);
        setBuffer(decoded);
      } finally {
        await ctx.close();
      }
    } catch {
      setFile(null);
      setBuffer(null);
      setError('Não foi possível decodificar este arquivo de áudio no navegador.');
    } finally {
      setBusy(false);
    }
  };

  const segments: AudioSegment[] = useMemo(() => {
    if (!buffer) return [];
    // Mixdown rápido para mono para detectar silêncio.
    const ch0 = buffer.getChannelData(0);
    const mono = new Float32Array(ch0.length);
    if (buffer.numberOfChannels === 1) {
      mono.set(ch0);
    } else {
      const ch1 = buffer.getChannelData(1);
      for (let i = 0; i < ch0.length; i++) mono[i] = (ch0[i] + ch1[i]) * 0.5;
    }
    return detectAudioSegments(mono, buffer.sampleRate, { thresholdDb, minSilenceMs, minSegmentMs, paddingMs });
  }, [buffer, thresholdDb, minSilenceMs, minSegmentMs, paddingMs]);

  const channels = useMemo(() => {
    if (!buffer) return [];
    return Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  }, [buffer]);

  const downloadOne = (seg: AudioSegment, idx: number) => {
    if (!buffer || !file) return;
    const wav = encodeWavSegment(channels, buffer.sampleRate, seg.startSample, seg.endSample);
    downloadBlob(new Blob([wav.slice()], { type: 'audio/wav' }), `${stripExtension(file.name)}-parte-${String(idx + 1).padStart(2, '0')}.wav`);
  };

  const downloadAll = async () => {
    if (!buffer || !file || segments.length === 0) return;
    const base = stripExtension(file.name);
    const items = segments.map((seg, idx) => ({
      name: `${base}-parte-${String(idx + 1).padStart(2, '0')}.wav`,
      data: encodeWavSegment(channels, buffer.sampleRate, seg.startSample, seg.endSample),
    }));
    await downloadAsZip(items, `${base}-fatiado.zip`);
  };

  return (
    <div className="space-y-4">
      <DropZone accept="audio/*" multiple={false} label={file ? `Áudio: ${file.name} (${formatVideoTimestamp(buffer?.duration ?? 0)})` : 'Arraste um áudio longo (MP3, WAV, M4A, OGG…) para fatiar por silêncio'} onFiles={loadAudio} />
      <ErrorNote message={error} />
      {busy && <p className="text-sm text-slate-500">Decodificando áudio…</p>}

      <Panel title="Sensibilidade do silêncio">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <RangeField label="Limiar de silêncio" value={thresholdDb} min={-65} max={-15} unit=" dB" onChange={setThresholdDb} />
          <RangeField label="Silêncio mínimo para cortar" value={minSilenceMs} min={150} max={3000} step={50} unit=" ms" onChange={setMinSilenceMs} />
          <RangeField label="Duração mínima da faixa" value={minSegmentMs} min={100} max={5000} step={50} unit=" ms" onChange={setMinSegmentMs} />
          <RangeField label="Margem nas pontas" value={paddingMs} min={0} max={400} step={20} unit=" ms" onChange={setPaddingMs} />
        </div>
      </Panel>

      {buffer && (
        <Panel title={`Faixas detectadas (${segments.length})`}>
          {segments.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma faixa detectada com esse limiar. Tente diminuir o limiar (ex.: -45 dB).</p>
          ) : (
            <div className="space-y-3">
              <div className="max-h-72 space-y-1.5 overflow-y-auto">
                {segments.map((seg, i) => (
                  <div key={i} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
                    <span>
                      <strong>Parte {i + 1}</strong> · {formatVideoTimestamp(seg.startSec)} → {formatVideoTimestamp(seg.endSec)} ({(seg.endSec - seg.startSec).toFixed(1)} s)
                    </span>
                    <ActionButton variant="secondary" onClick={() => downloadOne(seg, i)}>
                      Baixar WAV
                    </ActionButton>
                  </div>
                ))}
              </div>
              <DownloadButton onClick={downloadAll}>Baixar todas as {segments.length} faixas (.zip)</DownloadButton>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
