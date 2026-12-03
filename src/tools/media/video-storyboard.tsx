import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { ActionButton, CheckboxField, DownloadButton, ErrorNote, NumberField, Panel, SelectField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { computeGridLayout } from '../../utils/image-tools';
import { formatVideoTimestamp, storyboardTimestamps } from '../../utils/video-tools';

export default function VideoStoryboard() {
  const [file, setFile] = useState<File | null>(null);
  const [cols, setCols] = useState(3);
  const [rows, setRows] = useState(3);
  const [tileWidth, setTileWidth] = useState(360);
  const [showTime, setShowTime] = useState(true);
  const [format, setFormat] = useState<'png' | 'jpeg'>('jpeg');
  const [busy, setBusy] = useState(false);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    const url = URL.createObjectURL(file);
    try {
      const video = document.createElement('video');
      video.preload = 'auto';
      video.muted = true;
      video.playsInline = true;
      video.src = url;

      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error('Não foi possível ler este vídeo no navegador.'));
      });

      const vw = video.videoWidth || 640;
      const vh = video.videoHeight || 360;
      const tileH = Math.max(1, Math.round((tileWidth * vh) / vw));
      const count = cols * rows;
      const times = storyboardTimestamps(video.duration, count);
      const layout = computeGridLayout(times.length, { columns: cols, cellWidth: tileWidth, cellHeight: tileH, gap: 10, padding: 16, labelHeight: 0 });
      const out = createCanvas(layout.width, layout.height);
      const ctx = get2d(out);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, out.width, out.height);

      for (let i = 0; i < times.length; i++) {
        const t = times[i];
        await new Promise<void>((resolve) => {
          const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked);
            resolve();
          };
          video.addEventListener('seeked', onSeeked);
          video.currentTime = t;
        });

        const cell = layout.cells[i];
        ctx.drawImage(video, cell.x, cell.y, cell.width, cell.height);

        if (showTime) {
          const label = formatVideoTimestamp(t);
          ctx.font = '600 13px ui-monospace, monospace';
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.fillRect(cell.x + 6, cell.y + cell.height - 26, tw + 12, 20);
          ctx.fillStyle = '#f8fafc';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, cell.x + 12, cell.y + cell.height - 16);
        }
      }

      setCanvas(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar o storyboard.');
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  };

  const download = async () => {
    if (!canvas || !file) return;
    const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    downloadBlob(await canvasToBlob(canvas, mime, 0.92), `${stripExtension(file.name)}-storyboard.${format === 'jpeg' ? 'jpg' : 'png'}`);
  };

  return (
    <div className="space-y-4">
      <DropZone accept="video/*" multiple={false} label={file ? `Vídeo: ${file.name}` : 'Arraste um vídeo para gerar a folha de contatos (storyboard)'} onFiles={(f) => f[0] && setFile(f[0])} />
      <ErrorNote message={error} />

      <Panel title="Grade">
        <div className="grid gap-3 sm:grid-cols-4">
          <NumberField label="Colunas" value={cols} min={1} max={8} onChange={(v) => setCols(Math.max(1, Math.min(8, v)))} />
          <NumberField label="Linhas" value={rows} min={1} max={10} onChange={(v) => setRows(Math.max(1, Math.min(10, v)))} />
          <NumberField label="Largura de cada quadro (px)" value={tileWidth} min={120} max={800} step={20} onChange={(v) => setTileWidth(Math.max(120, Math.min(800, v)))} />
          <SelectField label="Formato" value={format} onChange={setFormat} options={[{ id: 'jpeg', label: 'JPG' }, { id: 'png', label: 'PNG' }]} />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <CheckboxField label="Estampar tempo (mm:ss) em cada quadro" checked={showTime} onChange={setShowTime} />
          <ActionButton onClick={generate} disabled={!file || busy}>
            {busy ? 'Capturando quadros…' : 'Gerar storyboard'}
          </ActionButton>
        </div>
      </Panel>

      {canvas && (
        <Panel title="Storyboard gerado">
          <CanvasView canvas={canvas} checker={false} label="Grade de quadros do vídeo" />
          <div className="mt-4">
            <DownloadButton onClick={download}>Baixar imagem</DownloadButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
