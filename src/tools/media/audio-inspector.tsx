import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ErrorNote, Panel } from '../../components/ui';
import { formatBytes } from '../../utils/file';
import { detectFileType } from '../../utils/files';
import { computeAudioStats, formatTimecode, parseWavHeader, type AudioStats, type WavInfo } from '../../utils/media';
import { decodeAudioFile } from '../../utils/media-browser';
import { locale } from '../../i18n';

interface Report {
  file: File;
  container: string;
  wav: WavInfo | null;
  duration: number;
  sampleRate: number;
  channels: number;
  bitrateKbps: number;
  stats: AudioStats;
}

function fmtDb(v: number): string {
  return Number.isFinite(v) ? `${v.toFixed(1)} dBFS` : '−∞ dBFS';
}

export default function AudioInspector() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onFiles = async (files: File[]) => {
    const file = files[0];
    setError(null);
    setLoading(true);
    try {
      const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
      const wav = parseWavHeader(new Uint8Array(await file.slice(0, Math.min(file.size, 1 << 20)).arrayBuffer()));
      const signature = detectFileType(head, file.name);
      const decoded = await decodeAudioFile(file);
      setReport({
        file,
        container: signature.label || 'desconhecido',
        wav,
        duration: decoded.duration,
        sampleRate: decoded.sampleRate,
        channels: decoded.channels.length,
        bitrateKbps: decoded.duration > 0 ? (file.size * 8) / decoded.duration / 1000 : 0,
        stats: computeAudioStats(decoded.channels),
      });
    } catch (e) {
      setReport(null);
      setError(e instanceof Error ? e.message : 'Falha ao analisar o áudio.');
    } finally {
      setLoading(false);
    }
  };

  const rows: Array<[string, string]> = report
    ? [
        ['Arquivo', report.file.name],
        ['Tamanho', formatBytes(report.file.size)],
        ['Formato (assinatura)', report.container],
        ['Duração', formatTimecode(report.duration)],
        ['Taxa de amostragem (decodificada)', `${report.sampleRate.toLocaleString(locale())} Hz`],
        ['Canais', report.channels === 1 ? '1 (mono)' : report.channels === 2 ? '2 (estéreo)' : String(report.channels)],
        ['Bitrate médio', `${Math.round(report.bitrateKbps)} kbps`],
        ...(report.wav
          ? ([
              ['WAV: codificação', report.wav.formatName],
              ['WAV: taxa original', `${report.wav.sampleRate.toLocaleString(locale())} Hz`],
              ['WAV: profundidade', `${report.wav.bitsPerSample} bits`],
              ['WAV: chunks', report.wav.chunks.join(', ')],
            ] as Array<[string, string]>)
          : []),
      ]
    : [];

  const level = report
    ? [
        ['Pico', fmtDb(report.stats.peakDbfs), report.stats.peakDbfs > -0.3 ? 'warn' : 'ok'],
        ['RMS (volume médio)', fmtDb(report.stats.rmsDbfs), 'ok'],
        ['Fator de crista', `${report.stats.crestDb.toFixed(1)} dB`, report.stats.crestDb < 6 ? 'warn' : 'ok'],
        ['Amostras saturadas', report.stats.clippedSamples.toLocaleString(locale()), report.stats.clippedSamples > 0 ? 'warn' : 'ok'],
        ['Offset DC', report.stats.dcOffset.toFixed(5), Math.abs(report.stats.dcOffset) > 0.01 ? 'warn' : 'ok'],
        ['Silêncio (< −60 dB)', `${report.stats.silencePercent.toFixed(1)}%`, 'ok'],
      ]
    : [];

  return (
    <div className="space-y-4">
      <DropZone accept="audio/*,video/*" multiple={false} label="Arraste um áudio para inspecionar" onFiles={onFiles} />
      <ErrorNote message={error} />
      {loading && <p className="text-sm text-slate-500">Analisando…</p>}

      {report && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Metadados técnicos">
            <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-1.5">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="text-right font-medium text-slate-900 dark:text-slate-100">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel title="Níveis">
            <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {level.map(([k, v, s]) => (
                <div key={k} className="flex justify-between gap-4 py-1.5">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className={`text-right font-medium tabular-nums ${s === 'warn' ? 'text-amber-600' : 'text-slate-900 dark:text-slate-100'}`}>{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Valores em amarelo indicam possível saturação, compressão excessiva ou offset DC. Para ajustar o volume use o Cortador de Áudio.
            </p>
          </Panel>
        </div>
      )}
    </div>
  );
}
