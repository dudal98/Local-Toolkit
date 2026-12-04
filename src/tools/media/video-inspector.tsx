import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { StatCard, StatGrid, ValueRows } from '../../components/calc-ui';
import { DataTable, ErrorNote, Panel, downloadTextFile } from '../../components/ui';
import { formatBytes, stripExtension } from '../../utils/file';
import { formatTimecode } from '../../utils/media';
import { captureVideoFrame, loadVideoElement, seekVideo } from '../../utils/media-browser';
import { aspectRatio, detectContainer, readMp4Structure, resolutionLabel, type ContainerKind, type Mp4Info } from '../../utils/video-info';
import { locale } from '../../i18n';

interface ElementInfo {
  duration: number;
  width: number;
  height: number;
  thumb: string | null;
  playable: boolean;
}

const CONTAINER_LABEL: Record<ContainerKind, string> = {
  mp4: 'MP4 / MOV (ISO BMFF)',
  webm: 'WebM / Matroska (MKV)',
  avi: 'AVI',
  'mpeg-ts': 'MPEG-TS',
  unknown: 'Desconhecido',
};

const KIND_LABEL = { video: 'Vídeo', audio: 'Áudio', text: 'Legenda', other: 'Outro' } as const;

const CODEC_PROBE: Record<string, string> = {
  mp4a: 'mp4a.40.2',
  Opus: 'opus',
  fLaC: 'flac',
  hvc1: 'hvc1.1.6.L93.B0',
  hev1: 'hev1.1.6.L93.B0',
  av01: 'av01.0.04M.08',
  vp09: 'vp09.00.10.08',
};

/** O navegador consegue tocar este codec? Usa o mesmo teste que os players de vídeo. */
function canPlay(codec: string, kind: string): string {
  if (typeof document === 'undefined' || !codec) return '—';
  const el = document.createElement(kind === 'audio' ? 'audio' : 'video');
  // canPlayType precisa do perfil completo; sem ele, usamos o perfil mais comum de cada codec.
  const full = CODEC_PROBE[codec] ?? codec;
  const mime = kind === 'audio' ? `audio/mp4; codecs="${full}"` : `video/mp4; codecs="${full}"`;
  const r = el.canPlayType(mime);
  return r === 'probably' ? 'Sim' : r === 'maybe' ? 'Provavelmente' : 'Não';
}

export default function VideoInspector() {
  const [file, setFile] = useState<File | null>(null);
  const [container, setContainer] = useState<ContainerKind>('unknown');
  const [mp4, setMp4] = useState<Mp4Info | null>(null);
  const [el, setEl] = useState<ElementInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => void (el?.thumb && URL.revokeObjectURL(el.thumb)), [el]);

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFile(f);
    setMp4(null);
    setEl(null);
    setError(null);
    setBusy(true);
    try {
      const head = new Uint8Array(await f.slice(0, 512).arrayBuffer());
      const kind = detectContainer(head);
      setContainer(kind);
      if (kind === 'mp4') {
        try {
          setMp4(await readMp4Structure(f));
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Não foi possível ler a estrutura do MP4.');
        }
      }
      // Dimensões, duração e miniatura pelo próprio player do navegador.
      try {
        const { video, url } = await loadVideoElement(f);
        try {
          const duration = Number.isFinite(video.duration) ? video.duration : 0;
          if (!video.videoWidth) {
            setEl({ duration, width: 0, height: 0, thumb: null, playable: true });
            return;
          }
          await seekVideo(video, Math.min(duration * 0.1, 5));
          const frame = captureVideoFrame(video, Math.min(640, video.videoWidth), Math.round((Math.min(640, video.videoWidth) / video.videoWidth) * video.videoHeight));
          const blob = await new Promise<Blob | null>((r) => frame.toBlob(r, 'image/jpeg', 0.85));
          setEl({ duration, width: video.videoWidth, height: video.videoHeight, thumb: blob ? URL.createObjectURL(blob) : null, playable: true });
        } finally {
          URL.revokeObjectURL(url);
        }
      } catch {
        setEl({ duration: 0, width: 0, height: 0, thumb: null, playable: false });
      }
    } finally {
      setBusy(false);
    }
  };

  const video = mp4?.tracks.find((t) => t.kind === 'video');
  const width = video?.width || el?.width || 0;
  const height = video?.height || el?.height || 0;
  const duration = mp4?.durationSec || el?.duration || 0;
  const bitrate = file && duration ? Math.round((file.size * 8) / duration / 1000) : 0;

  const report = () => {
    if (!file) return;
    downloadTextFile(
      JSON.stringify({ arquivo: file.name, bytes: file.size, tipo: file.type, conteiner: container, duracaoSegundos: duration, largura: width, altura: height, bitrateKbps: bitrate, reproduzivelNoNavegador: el?.playable ?? null, mp4 }, null, 2),
      `${stripExtension(file.name)}-info.json`,
      'application/json',
    );
  };

  return (
    <div className="space-y-4">
      <DropZone accept="video/*,.mkv,.mov,.avi,.ts,.m4v" multiple={false} label={file ? `${file.name} · clique para trocar` : 'Arraste um vídeo para inspecionar'} hint="Lê só os cabeçalhos: funciona com arquivos grandes" onFiles={load} />
      <ErrorNote message={error} />
      {busy && <p className="text-sm text-slate-500">Analisando…</p>}
      {file && !busy && (
        <>
          <StatGrid cols={4}>
            <StatCard label="Duração" value={duration ? formatTimecode(duration) : '—'} highlight />
            <StatCard label="Resolução" value={width ? `${width}×${height}` : '—'} hint={width ? `${resolutionLabel(width, height)} · ${aspectRatio(width, height)}` : undefined} />
            <StatCard label="Quadros por segundo" value={video?.fps ?? '—'} />
            <StatCard label="Bitrate médio" value={bitrate ? `${bitrate.toLocaleString(locale())} kbps` : '—'} hint={formatBytes(file.size)} />
          </StatGrid>
          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <Panel title="Arquivo">
              <ValueRows
                rows={[
                  ['Nome', file.name],
                  ['Tamanho', formatBytes(file.size)],
                  ['Tipo informado', file.type || '—'],
                  ['Contêiner', CONTAINER_LABEL[container]],
                  ...(mp4
                    ? ([
                        ['Marca (brand)', [mp4.brand, ...mp4.compatibleBrands.filter((b) => b !== mp4.brand)].join(', ')],
                        ['Criado em', mp4.created ? mp4.created.toLocaleString(locale()) : '—'],
                        ['Início rápido (fast start)', mp4.fastStart ? 'Sim: começa a tocar enquanto baixa' : 'Não: o índice está no fim do arquivo'],
                        ['Estrutura', mp4.topLevel.join(' → ')],
                      ] as Array<[string, string]>)
                    : []),
                  ['Toca neste navegador', el?.playable ? 'Sim' : 'Não'],
                ]}
              />
            </Panel>
            <Panel title="Miniatura">{el?.thumb ? <img src={el.thumb} alt="Quadro do vídeo" className="w-full rounded" /> : <p className="text-sm text-slate-500">Sem prévia: o navegador não decodifica este vídeo.</p>}</Panel>
          </div>
          {mp4 && mp4.tracks.length > 0 && (
            <Panel title={`Faixas (${mp4.tracks.length})`}>
              <DataTable
                headers={['#', 'Tipo', 'Codec', 'Detalhes', 'Idioma', 'Bitrate', 'Toca aqui?']}
                rows={mp4.tracks.map((t) => [
                  t.id,
                  KIND_LABEL[t.kind],
                  `${t.codecLabel}${t.codec && t.codec !== t.codecLabel ? ` (${t.codec})` : ''}`,
                  t.kind === 'video' ? `${t.width}×${t.height}${t.fps ? ` · ${t.fps} fps` : ''}` : t.kind === 'audio' ? `${t.sampleRate ? `${(t.sampleRate / 1000).toLocaleString(locale())} kHz` : ''}${t.channels ? ` · ${t.channels === 1 ? 'mono' : t.channels === 2 ? 'estéreo' : `${t.channels} canais`}` : ''}` : '—',
                  t.language || '—',
                  t.bitrateKbps ? `${t.bitrateKbps.toLocaleString(locale())} kbps` : '—',
                  t.kind === 'video' || t.kind === 'audio' ? canPlay(t.codec, t.kind) : '—',
                ])}
              />
            </Panel>
          )}
          {container !== 'mp4' && <p className="text-sm text-slate-500">Detalhes de codec por faixa estão disponíveis para MP4 e MOV. Para outros formatos, mostramos o que o navegador consegue ler.</p>}
          <button type="button" className="text-sm underline" onClick={report}>
            Baixar relatório em JSON
          </button>
        </>
      )}
    </div>
  );
}
