import { useEffect, useMemo, useRef, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ChipGroup, DownloadButton, ErrorNote, NumberField, Panel } from '../../components/ui';
import { canvasToBlob, cropCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadAsZip, stripExtension } from '../../utils/file';
import { computeGridTiles } from '../../utils/image-edit';

const GRID_PRESETS = [
  { id: '1x3', label: 'Carrossel 1×3', rows: 1, cols: 3 },
  { id: '2x2', label: '2×2', rows: 2, cols: 2 },
  { id: '3x3', label: 'Grade 3×3', rows: 3, cols: 3 },
  { id: '2x3', label: '2×3', rows: 2, cols: 3 },
  { id: 'custom', label: 'Personalizado', rows: 0, cols: 0 },
] as const;

export default function ImageGridSplitter() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [preset, setPreset] = useState<string>('3x3');
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const tiles = useMemo(() => (image ? computeGridTiles(image.width, image.height, rows, cols) : []), [image, rows, cols]);

  const handleFiles = async (files: File[]) => {
    setError(null);
    try {
      setImage(await loadImageToCanvas(files[0]));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir a imagem.');
    }
  };

  const choosePreset = (id: string) => {
    setPreset(id);
    const p = GRID_PRESETS.find((g) => g.id === id);
    if (p && p.rows > 0) {
      setRows(p.rows);
      setCols(p.cols);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = get2d(canvas);
    ctx.drawImage(image.canvas, 0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(2, image.width / 300);
    ctx.font = `bold ${Math.max(14, Math.round(image.width / 30))}px system-ui, sans-serif`;
    tiles.forEach((t, i) => {
      ctx.strokeRect(t.x, t.y, t.width, t.height);
      ctx.fillStyle = 'rgba(15,23,42,0.7)';
      ctx.fillText(String(i + 1), t.x + 10, t.y + ctx.lineWidth * 12);
    });
  }, [image, tiles]);

  const download = async () => {
    if (!image || tiles.length === 0) return;
    setBusy(true);
    try {
      const files = [];
      for (const t of tiles) {
        files.push({ name: t.name, data: await canvasToBlob(cropCanvas(image.canvas, t), 'image/png') });
      }
      await downloadAsZip(files, `${stripExtension(image.name)}-grade-${rows}x${cols}.zip`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao dividir a imagem.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label="Arraste uma imagem para dividir em grade" onFiles={handleFiles} />
      <ErrorNote message={error} />
      <Panel title="Layout">
        <ChipGroup value={preset} onChange={choosePreset} options={GRID_PRESETS.map((g) => ({ id: g.id, label: g.label }))} />
        <div className="mt-3 grid max-w-xs grid-cols-2 gap-3">
          <NumberField label="Linhas" value={rows} min={1} max={20} onChange={(v) => { setPreset('custom'); setRows(Math.max(1, Math.min(20, v || 1))); }} />
          <NumberField label="Colunas" value={cols} min={1} max={20} onChange={(v) => { setPreset('custom'); setCols(Math.max(1, Math.min(20, v || 1))); }} />
        </div>
      </Panel>

      {image && (
        <Panel title={`${tiles.length} partes (ordem de postagem numerada)`}>
          <canvas ref={canvasRef} className="mx-auto block max-h-[60vh] max-w-full rounded" />
          <div className="mt-4">
            <DownloadButton onClick={download} disabled={busy || tiles.length === 0}>
              {busy ? 'Gerando…' : `Baixar ${tiles.length} partes (.zip)`}
            </DownloadButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
