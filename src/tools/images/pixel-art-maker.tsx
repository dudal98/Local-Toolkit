import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Circle,
  Eraser,
  FlipHorizontal,
  FlipVertical,
  Minus,
  PaintBucket,
  Pencil,
  Pipette,
  Plus,
  Redo2,
  RotateCw,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, ChipGroup, ColorField, CopyButton, DownloadButton, ErrorNote, NumberField, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { canvasToBlob, get2d, loadImageToCanvas, pixelsToCanvas } from '../../utils/canvas';
import { paletteFromHex, parsePaletteText } from '../../utils/dither';
import { downloadBlob } from '../../utils/file';
import {
  PIXEL_PALETTES,
  TRANSPARENT,
  brushPoints,
  createGrid,
  deserializeGrid,
  ellipsePoints,
  flipGrid,
  floodFill,
  getCell,
  gridToPixels,
  gridToSvg,
  hexToPacked,
  linePoints,
  mirrorPoints,
  packedToHex,
  paint,
  pixelsToGrid,
  rectPoints,
  resizeGrid,
  rotateGrid90,
  serializeGrid,
  shiftGrid,
  usedColors,
  type Grid,
  type Point,
  type Symmetry,
} from '../../utils/pixel-art';

type Tool = 'pencil' | 'eraser' | 'fill' | 'picker' | 'line' | 'rect' | 'ellipse';

const TOOLS: ReadonlyArray<{ id: Tool; label: string; icon: typeof Pencil }> = [
  { id: 'pencil', label: 'Lápis', icon: Pencil },
  { id: 'eraser', label: 'Borracha', icon: Eraser },
  { id: 'fill', label: 'Balde', icon: PaintBucket },
  { id: 'picker', label: 'Conta-gotas', icon: Pipette },
  { id: 'line', label: 'Linha', icon: Minus },
  { id: 'rect', label: 'Retângulo', icon: Square },
  { id: 'ellipse', label: 'Elipse', icon: Circle },
];

const SIZE_PRESETS = [8, 16, 24, 32, 48, 64];
const DRAFT_KEY = 'local-toolkit:pixel-art-draft';
const CUSTOM_PALETTE_KEY = 'local-toolkit:pixel-art-custom-palette';
const DEFAULT_CUSTOM_PALETTE = ['#000000', '#ffffff', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c'];

function loadCustomPalette(): string[] {
  try {
    const saved = window.localStorage.getItem(CUSTOM_PALETTE_KEY);
    if (saved) {
      const parsed = parsePaletteText(saved);
      if (parsed.length) return parsed;
    }
  } catch {
    // Ignorar se localStorage estiver bloqueado.
  }
  return DEFAULT_CUSTOM_PALETTE;
}

function loadInitialGrid(): Grid {
  try {
    const saved = window.localStorage.getItem(DRAFT_KEY);
    if (saved) return deserializeGrid(saved);
  } catch {
    // Sem localStorage ou rascunho inválido: começar com grade limpa.
  }
  return createGrid(16, 16);
}

function previewPoints(tool: Tool, a: Point, b: Point, brushSize: number, filled: boolean): Point[] {
  if (tool === 'line') {
    const pts = linePoints(a.x, a.y, b.x, b.y);
    return brushSize > 1 ? pts.flatMap((p) => brushPoints(p.x, p.y, brushSize)) : pts;
  }
  if (tool === 'rect') return rectPoints(a.x, a.y, b.x, b.y, filled);
  if (tool === 'ellipse') return ellipsePoints(a.x, a.y, b.x, b.y, filled);
  return [];
}

export default function PixelArtMaker() {
  const [grid, setGrid] = useState<Grid>(loadInitialGrid);
  const [history, setHistory] = useState<Grid[]>([]);
  const [redoStack, setRedoStack] = useState<Grid[]>([]);
  const [tool, setTool] = useState<Tool>('pencil');
  const [color, setColor] = useState<string>('#000000');
  const [brushSize, setBrushSize] = useState(1);
  const [filledShape, setFilledShape] = useState(false);
  const [contiguousFill, setContiguousFill] = useState(true);
  const [symmetry, setSymmetry] = useState<Symmetry>('none');
  const [showGrid, setShowGrid] = useState(true);
  const [paletteId, setPaletteId] = useState(PIXEL_PALETTES[0].id);
  const [customColors, setCustomColors] = useState<string[]>(loadCustomPalette);
  const [customInput, setCustomInput] = useState(() => loadCustomPalette().join(' '));
  const [customW, setCustomW] = useState(grid.width);
  const [customH, setCustomH] = useState(grid.height);
  const [centerResize, setCenterResize] = useState(true);
  const [exportScale, setExportScale] = useState('16');
  const [snapImportPalette, setSnapImportPalette] = useState(true);
  const [hoverCell, setHoverCell] = useState<Point | null>(null);
  const [shapePreview, setShapePreview] = useState<{ start: Point; end: Point } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokeStartGrid = useRef<Grid | null>(null);
  const lastCell = useRef<Point | null>(null);
  const activeColorRef = useRef<number>(hexToPacked(color));
  activeColorRef.current = hexToPacked(color);

  // Salva rascunho e paleta customizada localmente.
  useEffect(() => {
    try {
      window.localStorage.setItem(DRAFT_KEY, serializeGrid(grid));
    } catch {
      // Ignorar se armazenamento estiver cheio ou bloqueado.
    }
  }, [grid]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_PALETTE_KEY, customColors.join(' '));
    } catch {
      // Ignorar se armazenamento estiver bloqueado.
    }
  }, [customColors]);

  const pushHistory = useCallback((prev: Grid) => {
    setHistory((h) => [...h.slice(-49), prev]);
    setRedoStack([]);
  }, []);

  const commitGrid = useCallback(
    (next: Grid) => {
      pushHistory(grid);
      setGrid(next);
    },
    [grid, pushHistory],
  );

  const undo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setRedoStack((r) => [...r, grid]);
      setGrid(prev);
      setCustomW(prev.width);
      setCustomH(prev.height);
      return h.slice(0, -1);
    });
  }, [grid]);

  const redo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setHistory((h) => [...h, grid]);
      setGrid(next);
      setCustomW(next.width);
      setCustomH(next.height);
      return r.slice(0, -1);
    });
  }, [grid]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /input|textarea|select/i.test(t.tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  // Tamanho visual de cada célula em pixels CSS/canvas.
  const cellPx = useMemo(() => Math.max(4, Math.min(28, Math.floor(512 / Math.max(grid.width, grid.height)))), [grid.width, grid.height]);

  // Renderiza a grade no canvas interativo.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = grid.width * cellPx;
    const h = grid.height * cellPx;
    canvas.width = w;
    canvas.height = h;
    const ctx = get2d(canvas);

    // Fundo xadrez para transparência.
    const check = Math.max(4, Math.floor(cellPx / 2));
    for (let y = 0; y < h; y += check) {
      for (let x = 0; x < w; x += check) {
        ctx.fillStyle = ((x / check + y / check) & 1) === 0 ? '#f1f5f9' : '#e2e8f0';
        ctx.fillRect(x, y, check, check);
      }
    }

    // Células pintadas.
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const c = grid.cells[y * grid.width + x];
        if (c === TRANSPARENT) continue;
        ctx.fillStyle = packedToHex(c);
        ctx.fillRect(x * cellPx, y * cellPx, cellPx, cellPx);
      }
    }

    // Prévia de formas (linha, retângulo, elipse).
    if (shapePreview) {
      const pts = mirrorPoints(previewPoints(tool, shapePreview.start, shapePreview.end, brushSize, filledShape), grid.width, grid.height, symmetry);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.7;
      for (const p of pts) {
        if (p.x >= 0 && p.y >= 0 && p.x < grid.width && p.y < grid.height) {
          ctx.fillRect(p.x * cellPx, p.y * cellPx, cellPx, cellPx);
        }
      }
      ctx.globalAlpha = 1;
    }

    // Linhas da grade.
    if (showGrid && cellPx >= 6) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < grid.width; x++) {
        ctx.moveTo(x * cellPx + 0.5, 0);
        ctx.lineTo(x * cellPx + 0.5, h);
      }
      for (let y = 1; y < grid.height; y++) {
        ctx.moveTo(0, y * cellPx + 0.5);
        ctx.lineTo(w, y * cellPx + 0.5);
      }
      ctx.stroke();
    }

    // Guias de simetria.
    if (symmetry !== 'none') {
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      if (symmetry === 'x' || symmetry === 'xy') {
        ctx.moveTo(w / 2, 0);
        ctx.lineTo(w / 2, h);
      }
      if (symmetry === 'y' || symmetry === 'xy') {
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Destaque da célula sob o cursor.
    if (hoverCell && !shapePreview) {
      const pts = tool === 'pencil' || tool === 'eraser' ? brushPoints(hoverCell.x, hoverCell.y, brushSize) : [hoverCell];
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      for (const p of pts) {
        if (p.x >= 0 && p.y >= 0 && p.x < grid.width && p.y < grid.height) {
          ctx.strokeRect(p.x * cellPx + 1, p.y * cellPx + 1, cellPx - 2, cellPx - 2);
        }
      }
    }
  }, [grid, cellPx, showGrid, symmetry, hoverCell, shapePreview, tool, brushSize, filledShape, color]);

  const pointerCell = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const box = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(grid.width - 1, Math.floor(((e.clientX - box.left) / box.width) * grid.width)));
    const y = Math.max(0, Math.min(grid.height - 1, Math.floor(((e.clientY - box.top) / box.height) * grid.height)));
    return { x, y };
  };

  const applyBrushStroke = (g: Grid, from: Point, to: Point, paintColor: number): Grid => {
    const line = linePoints(from.x, from.y, to.x, to.y);
    const pts = line.flatMap((p) => brushPoints(p.x, p.y, brushSize));
    return paint(g, mirrorPoints(pts, g.width, g.height, symmetry), paintColor);
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    canvasRef.current?.setPointerCapture(e.pointerId);
    const cell = pointerCell(e);
    setHoverCell(cell);

    // Botão direito apaga rapidamente.
    if (e.button === 2 || tool === 'eraser') {
      strokeStartGrid.current = grid;
      lastCell.current = cell;
      setGrid((g) => applyBrushStroke(g, cell, cell, TRANSPARENT));
      return;
    }

    if (tool === 'picker') {
      const c = getCell(grid, cell.x, cell.y);
      if (c !== TRANSPARENT) setColor(packedToHex(c));
      return;
    }

    if (tool === 'fill') {
      commitGrid(floodFill(grid, cell.x, cell.y, activeColorRef.current, contiguousFill));
      return;
    }

    if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
      setShapePreview({ start: cell, end: cell });
      return;
    }

    // Lápis
    strokeStartGrid.current = grid;
    lastCell.current = cell;
    setGrid((g) => applyBrushStroke(g, cell, cell, activeColorRef.current));
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const cell = pointerCell(e);
    setHoverCell(cell);

    if (shapePreview) {
      setShapePreview((s) => (s ? { ...s, end: cell } : null));
      return;
    }

    if (lastCell.current && strokeStartGrid.current) {
      const isRight = (e.buttons & 2) !== 0;
      const c = isRight || tool === 'eraser' ? TRANSPARENT : activeColorRef.current;
      const from = lastCell.current;
      lastCell.current = cell;
      setGrid((g) => applyBrushStroke(g, from, cell, c));
    }
  };

  const onPointerUp = () => {
    if (shapePreview) {
      const pts = mirrorPoints(previewPoints(tool, shapePreview.start, shapePreview.end, brushSize, filledShape), grid.width, grid.height, symmetry);
      commitGrid(paint(grid, pts, activeColorRef.current));
      setShapePreview(null);
      return;
    }
    if (strokeStartGrid.current) {
      const prev = strokeStartGrid.current;
      strokeStartGrid.current = null;
      lastCell.current = null;
      // Só registra no histórico se algo mudou.
      if (prev.cells.some((v, i) => v !== grid.cells[i])) {
        pushHistory(prev);
      }
    }
  };

  const activePaletteColors = useMemo(
    () => (paletteId === 'custom' ? (customColors.length ? customColors : ['#000000']) : (PIXEL_PALETTES.find((p) => p.id === paletteId) ?? PIXEL_PALETTES[0]).colors),
    [paletteId, customColors],
  );
  const drawingColors = useMemo(() => usedColors(grid).slice(0, 16).map(packedToHex), [grid]);
  const svgCode = useMemo(() => gridToSvg(grid, Number(exportScale)), [grid, exportScale]);

  const addColorToCustom = (hex: string) => {
    const norm = hex.toLowerCase();
    setPaletteId('custom');
    setCustomColors((prev) => {
      if (prev.includes(norm)) return prev;
      const next = [...prev, norm];
      setCustomInput(next.join(' '));
      return next;
    });
  };

  const removeCustomColor = (hex: string) => {
    setCustomColors((prev) => {
      const next = prev.filter((c) => c !== hex);
      setCustomInput(next.join(' '));
      return next;
    });
  };

  const applyResize = (w: number, h: number) => {
    setCustomW(w);
    setCustomH(h);
    commitGrid(resizeGrid(grid, w, h, centerResize));
  };

  const importFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    try {
      if (/\.json$/i.test(f.name) || f.type === 'application/json') {
        const imported = deserializeGrid(await f.text());
        commitGrid(imported);
        setCustomW(imported.width);
        setCustomH(imported.height);
        return;
      }
      const loaded = await loadImageToCanvas(f);
      const ctx = get2d(loaded.canvas);
      const imgData = ctx.getImageData(0, 0, loaded.width, loaded.height);
      const pal = snapImportPalette ? paletteFromHex(activePaletteColors) : undefined;
      commitGrid(pixelsToGrid(imgData, grid.width, grid.height, pal));
      loaded.canvas.width = 0;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível importar o arquivo.');
    }
  };

  const downloadPng = async () => {
    const scale = Number(exportScale);
    const px = gridToPixels(grid, scale);
    const canvas = pixelsToCanvas(px.data, px.width, px.height);
    downloadBlob(await canvasToBlob(canvas, 'image/png'), `pixel-art-${grid.width}x${grid.height}.png`);
  };

  return (
    <div className="space-y-4">
      <ErrorNote message={error} />
      <div className="grid gap-4 lg:grid-cols-[260px_1fr_280px]">
        {/* Barra esquerda: ferramentas e cor */}
        <Panel title="Ferramentas">
          <div className="grid grid-cols-2 gap-1.5">
            {TOOLS.map((t) => {
              const Icon = t.icon;
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  aria-pressed={active}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    active ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink' : 'border-slate-300 bg-white text-slate-800 hover:bg-lime dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="mt-4 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
            <ColorField label="Cor atual" value={color} onChange={setColor} />
            {(tool === 'pencil' || tool === 'eraser' || tool === 'line') && (
              <div>
                <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Espessura</span>
                <ChipGroup value={String(brushSize)} onChange={(v) => setBrushSize(Number(v))} options={['1', '2', '3', '4'].map((n) => ({ id: n, label: `${n} px` }))} />
              </div>
            )}
            {(tool === 'rect' || tool === 'ellipse') && <CheckboxField label="Preencher forma" checked={filledShape} onChange={setFilledShape} />}
            {tool === 'fill' && <CheckboxField label="Só área conectada" checked={contiguousFill} onChange={setContiguousFill} />}
            <SelectField
              label="Simetria"
              value={symmetry}
              onChange={setSymmetry}
              options={[
                { id: 'none', label: 'Sem espelho' },
                { id: 'x', label: 'Horizontal (↔)' },
                { id: 'y', label: 'Vertical (↕)' },
                { id: 'xy', label: 'Quatro lados (✛)' },
              ]}
            />
            <CheckboxField label="Mostrar grade" checked={showGrid} onChange={setShowGrid} />
          </div>

          <div className="mt-4 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={undo}
                disabled={history.length === 0}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-ink bg-white px-2.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-lime disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink"
              >
                <Undo2 className="h-3.5 w-3.5 shrink-0" />
                Desfazer
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={redoStack.length === 0}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-ink bg-white px-2.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-lime disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink"
              >
                <Redo2 className="h-3.5 w-3.5 shrink-0" />
                Refazer
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => commitGrid(flipGrid(grid, 'h'))} title="Espelhar horizontal" aria-label="Espelhar horizontal" className="rounded-lg border border-slate-300 p-2 hover:bg-lime dark:border-slate-700">
                <FlipHorizontal className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => commitGrid(flipGrid(grid, 'v'))} title="Espelhar vertical" aria-label="Espelhar vertical" className="rounded-lg border border-slate-300 p-2 hover:bg-lime dark:border-slate-700">
                <FlipVertical className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => commitGrid(rotateGrid90(grid))} title="Girar 90°" aria-label="Girar 90°" className="rounded-lg border border-slate-300 p-2 hover:bg-lime dark:border-slate-700">
                <RotateCw className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => commitGrid(shiftGrid(grid, -1, 0))} title="Mover para esquerda" aria-label="Mover para esquerda" className="rounded-lg border border-slate-300 p-2 hover:bg-lime dark:border-slate-700">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => commitGrid(shiftGrid(grid, 1, 0))} title="Mover para direita" aria-label="Mover para direita" className="rounded-lg border border-slate-300 p-2 hover:bg-lime dark:border-slate-700">
                <ArrowRight className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => commitGrid(shiftGrid(grid, 0, -1))} title="Mover para cima" aria-label="Mover para cima" className="rounded-lg border border-slate-300 p-2 hover:bg-lime dark:border-slate-700">
                <ArrowUp className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => commitGrid(shiftGrid(grid, 0, 1))} title="Mover para baixo" aria-label="Mover para baixo" className="rounded-lg border border-slate-300 p-2 hover:bg-lime dark:border-slate-700">
                <ArrowDown className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => commitGrid(createGrid(grid.width, grid.height))} title="Limpar tudo" aria-label="Limpar tudo" className="rounded-lg border border-red-300 p-2 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </Panel>

        {/* Centro: área de desenho */}
        <Panel title={`Tela (${grid.width} × ${grid.height})${hoverCell ? ` · x:${hoverCell.x + 1} y:${hoverCell.y + 1}` : ''}`}>
          <div className="flex flex-col items-center justify-center overflow-auto">
            <canvas
              ref={canvasRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={() => {
                setHoverCell(null);
                onPointerUp();
              }}
              onContextMenu={(e) => e.preventDefault()}
              className="max-w-full cursor-crosshair touch-none rounded border border-slate-300 dark:border-slate-700"
              style={{ imageRendering: 'pixelated' }}
            />
          </div>
          <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">Clique esquerdo pinta · clique direito apaga · Ctrl+Z desfaz · o rascunho fica salvo só no seu navegador.</p>
        </Panel>

        {/* Direita: paleta, tamanho e exportação */}
        <div className="space-y-4">
          <Panel title="Paleta">
            <SelectField
              label="Paleta"
              value={paletteId}
              onChange={setPaletteId}
              options={[...PIXEL_PALETTES.map((p) => ({ id: p.id, label: p.label })), { id: 'custom', label: 'Paleta customizada' }]}
            />
            <div className="mt-3 grid grid-cols-8 gap-1">
              {activePaletteColors.map((c) => (
                <div key={c} className="group relative">
                  <button
                    type="button"
                    aria-label={`Cor ${c}`}
                    onClick={() => setColor(c)}
                    className={`block h-7 w-full rounded border ${color.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-ink ring-offset-1 dark:ring-lime' : 'border-slate-300 dark:border-slate-700'}`}
                    style={{ backgroundColor: c }}
                  />
                  {paletteId === 'custom' && (
                    <button
                      type="button"
                      aria-label={`Remover ${c}`}
                      onClick={() => removeCustomColor(c)}
                      className="absolute -right-1 -top-1 hidden h-3.5 w-3.5 items-center justify-center rounded-full bg-ink text-white group-hover:flex dark:bg-lime dark:text-ink"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => addColorToCustom(color)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-lime dark:border-slate-700 dark:text-slate-200 dark:hover:text-ink"
              >
                <Plus className="h-3.5 w-3.5" />
                Salvar cor na customizada
              </button>
            </div>
            {paletteId === 'custom' && (
              <div className="mt-3 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                <TextField
                  label="Cores em hex (ex.: #ff004d #ffa300)"
                  value={customInput}
                  onChange={(v) => {
                    setCustomInput(v);
                    const parsed = parsePaletteText(v);
                    if (parsed.length) setCustomColors(parsed);
                  }}
                  placeholder="#000000 #ffffff #ff004d"
                />
              </div>
            )}
            {drawingColors.length > 0 && (
              <div className="mt-3 border-t border-slate-200 pt-2 dark:border-slate-800">
                <span className="mb-1 block text-xs text-slate-500">Cores no desenho</span>
                <div className="flex flex-wrap gap-1">
                  {drawingColors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Usar ${c}`}
                      onClick={() => setColor(c)}
                      className="h-5 w-5 rounded border border-slate-300 dark:border-slate-700"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            )}
          </Panel>

          <Panel title="Tamanho da grade">
            <div className="flex flex-wrap gap-1.5">
              {SIZE_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => applyResize(n, n)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    grid.width === n && grid.height === n ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink' : 'border-slate-300 hover:bg-lime dark:border-slate-700'
                  }`}
                >
                  {n}×{n}
                </button>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <NumberField label="Largura" value={customW} min={1} max={128} onChange={setCustomW} />
              <NumberField label="Altura" value={customH} min={1} max={128} onChange={setCustomH} />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <CheckboxField label="Centralizar" checked={centerResize} onChange={setCenterResize} />
              <ActionButton variant="secondary" onClick={() => applyResize(customW, customH)}>
                Aplicar
              </ActionButton>
            </div>
          </Panel>

          <Panel title="Exportar e importar">
            <SelectField
              label="Ampliação do arquivo"
              value={exportScale}
              onChange={setExportScale}
              options={[
                { id: '1', label: `1× (${grid.width}×${grid.height} px)` },
                { id: '4', label: `4× (${grid.width * 4}×${grid.height * 4} px)` },
                { id: '8', label: `8× (${grid.width * 8}×${grid.height * 8} px)` },
                { id: '16', label: `16× (${grid.width * 16}×${grid.height * 16} px)` },
                { id: '32', label: `32× (${grid.width * 32}×${grid.height * 32} px)` },
              ]}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <DownloadButton onClick={downloadPng}>Baixar PNG</DownloadButton>
              <ActionButton variant="secondary" onClick={() => downloadTextFile(svgCode, `pixel-art-${grid.width}x${grid.height}.svg`, 'image/svg+xml')}>
                SVG
              </ActionButton>
              <CopyButton text={svgCode} label="Copiar SVG" />
              <ActionButton variant="secondary" onClick={() => downloadTextFile(serializeGrid(grid), `pixel-art-${grid.width}x${grid.height}.json`, 'application/json')}>
                Salvar projeto
              </ActionButton>
            </div>
            <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <CheckboxField label="Ajustar imagem à paleta" checked={snapImportPalette} onChange={setSnapImportPalette} />
              <DropZone accept="image/*,.json" multiple={false} label="Importar imagem ou .json" hint="Converte fotos para a grade atual" onFiles={importFiles} />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
