import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Maximize, Minus, Pause, Play, Plus, RotateCw, Trash2, X } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, CopyButton, DataTable, ErrorNote, Panel, SelectField, downloadTextFile } from '../../components/ui';
import { formatBytes } from '../../utils/file';
import { parseSvgDimensions, sanitizeSvgMarkup } from '../../utils/image';
import {
  FORMAT_LABELS,
  dimensionsToCsv,
  dimensionsToJson,
  displaySize,
  megapixels,
  orientationOf,
  printSizeCm,
  readImageHeader,
  summarizeDimensions,
  type DimensionRow,
  type ImageHeaderInfo,
} from '../../utils/image-info';
import { aspectRatio } from '../../utils/video-info';
import { locale } from '../../i18n';

interface ViewerItem {
  id: number;
  file: File;
  url: string;
  info: ImageHeaderInfo | null;
  /** Dimensões como o navegador exibe (já com a orientação aplicada). */
  width: number;
  height: number;
}

type View = 'gallery' | 'table';
type Sort = 'added' | 'name' | 'size' | 'pixels' | 'width' | 'height';
type Bg = 'checker' | 'dark' | 'light';

const SORTS: ReadonlyArray<{ id: Sort; label: string }> = [
  { id: 'added', label: 'Ordem em que foram adicionadas' },
  { id: 'name', label: 'Nome' },
  { id: 'size', label: 'Tamanho do arquivo' },
  { id: 'pixels', label: 'Resolução (megapixels)' },
  { id: 'width', label: 'Largura' },
  { id: 'height', label: 'Altura' },
];

const isImageFile = (f: File) => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|ico|avif|heic|heif|tiff?|svg)$/i.test(f.name);

async function readItem(file: File, id: number): Promise<ViewerItem> {
  const url = URL.createObjectURL(file);
  if (/svg/i.test(file.type) || /\.svg$/i.test(file.name)) {
    const sanitized = sanitizeSvgMarkup(await file.text());
    const dims = sanitized.valid ? parseSvgDimensions(sanitized.svg) : null;
    const w = dims?.valid ? Math.round(dims.width) : 0;
    const h = dims?.valid ? Math.round(dims.height) : 0;
    return { id, file, url, info: w ? { format: 'svg', width: w, height: h } : null, width: w, height: h };
  }
  // GIF precisa do arquivo inteiro para contar quadros; nos demais o cabeçalho basta.
  const slice = /gif/i.test(file.type) || /\.gif$/i.test(file.name) ? file : file.slice(0, 1 << 20);
  const info = readImageHeader(new Uint8Array(await slice.arrayBuffer()));
  if (info) {
    const d = displaySize(info);
    return { id, file, url, info, width: d.width, height: d.height };
  }
  // Formato que o leitor de cabeçalho não conhece: pergunta ao navegador.
  const size = await new Promise<{ w: number; h: number }>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve({ w: 0, h: 0 });
    img.src = url;
  });
  return { id, file, url, info: null, width: size.w, height: size.h };
}

const formatLabel = (it: ViewerItem) => (it.info ? FORMAT_LABELS[it.info.format] : it.file.type.replace('image/', '').toUpperCase() || '?');

function sortItems(items: readonly ViewerItem[], sort: Sort): ViewerItem[] {
  const list = [...items];
  const by: Record<Sort, (a: ViewerItem, b: ViewerItem) => number> = {
    added: (a, b) => a.id - b.id,
    name: (a, b) => a.file.name.localeCompare(b.file.name, 'pt-BR', { numeric: true }),
    size: (a, b) => b.file.size - a.file.size,
    pixels: (a, b) => b.width * b.height - a.width * a.height,
    width: (a, b) => b.width - a.width,
    height: (a, b) => b.height - a.height,
  };
  return list.sort(by[sort]);
}

function InfoList({ item }: { item: ViewerItem }) {
  const { info, width, height, file } = item;
  const rows: Array<[string, string]> = [
    ['Arquivo', file.name],
    ['Formato', formatLabel(item)],
    ['Tamanho', `${formatBytes(file.size)} (${file.size.toLocaleString(locale())} bytes)`],
    ['Dimensões', width ? `${width} × ${height} px` : 'desconhecidas'],
  ];
  if (width) {
    rows.push(['Proporção', aspectRatio(width, height)], ['Megapixels', `${megapixels(width, height)} MP`], ['Orientação', orientationOf(width, height)]);
  }
  if (info?.orientation && info.orientation !== 1) rows.push(['Gravada como', `${info.width} × ${info.height} px (girada pelo EXIF, orientação ${info.orientation})`]);
  if (info?.bitDepth) rows.push(['Profundidade', `${info.bitDepth} bits${info.format === 'bmp' || info.format === 'ico' ? ' por pixel' : info.format === 'gif' ? ' (paleta)' : ' por canal'}`]);
  if (info?.hasAlpha !== undefined) rows.push(['Transparência', info.hasAlpha ? 'sim' : 'não']);
  if (info?.animated) rows.push(['Animação', info.frames ? `sim, ${info.frames} quadros` : 'sim']);
  if (info?.icoImages) rows.push(['Imagens no .ico', String(info.icoImages)]);
  if (info?.dpi) rows.push(['Resolução gravada', `${info.dpi} DPI`]);
  if (width) {
    const p = printSizeCm(width, height, 300);
    rows.push(['Impressão a 300 DPI', `${p.width.toLocaleString(locale())} × ${p.height.toLocaleString(locale())} cm`]);
  }
  if (file.lastModified) rows.push(['Modificado em', new Date(file.lastModified).toLocaleString(locale())]);
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-slate-500 dark:text-slate-400">{k}</dt>
          <dd className="break-all text-slate-900 dark:text-slate-100">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const BG_STYLE: Record<Bg, CSSProperties> = {
  checker: {
    backgroundImage:
      'linear-gradient(45deg,#e2e8f0 25%,transparent 25%),linear-gradient(-45deg,#e2e8f0 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e2e8f0 75%),linear-gradient(-45deg,transparent 75%,#e2e8f0 75%)',
    backgroundSize: '16px 16px',
    backgroundPosition: '0 0,0 8px,8px -8px,-8px 0',
    backgroundColor: '#fff',
  },
  dark: { backgroundColor: '#0f172a' },
  light: { backgroundColor: '#ffffff' },
};

function Stage({ item, onPrev, onNext }: { item: ViewerItem; onPrev: () => void; onNext: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [fitScale, setFitScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [bg, setBg] = useState<Bg>('checker');
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  // Ao trocar de imagem, volta a caber na tela.
  useEffect(() => {
    setZoom('fit');
    setPan({ x: 0, y: 0 });
    setRotation(0);
  }, [item.id]);

  const measure = useCallback(() => {
    const el = host.current;
    if (!el || !item.width) return;
    const rotated = rotation % 180 !== 0;
    const w = rotated ? item.height : item.width;
    const h = rotated ? item.width : item.height;
    setFitScale(Math.min(1, (el.clientWidth - 16) / w, (el.clientHeight - 16) / h));
  }, [item, rotation]);

  useEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (host.current) ro.observe(host.current);
    return () => ro.disconnect();
  }, [measure]);

  const scale = zoom === 'fit' ? fitScale : zoom;
  const setScale = (s: number) => setZoom(Math.min(32, Math.max(0.02, s)));

  // O onWheel do React é passivo e não deixa impedir a rolagem da página: usa o evento nativo.
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const onWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      setZoom(Math.min(32, Math.max(0.02, scaleRef.current * (e.deltaY < 0 ? 1.15 : 1 / 1.15))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setPan({ x: drag.current.px + e.clientX - drag.current.x, y: drag.current.py + e.clientY - drag.current.y });
  };

  const fullscreen = () => {
    const el = host.current?.parentElement;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  const btn = 'inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg border border-ink bg-white px-2 text-xs font-medium text-ink hover:bg-lime dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink';

  return (
    <div className="flex flex-col gap-2 bg-white dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={btn} onClick={onPrev} aria-label="Imagem anterior">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button type="button" className={btn} onClick={onNext} aria-label="Próxima imagem">
          <ChevronRight className="h-4 w-4" />
        </button>
        <span className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-700" />
        <button type="button" className={btn} onClick={() => setScale(scale / 1.25)} aria-label="Diminuir zoom">
          <Minus className="h-4 w-4" />
        </button>
        <span className="w-14 text-center text-xs tabular-nums text-slate-600 dark:text-slate-300">{Math.round(scale * 100)}%</span>
        <button type="button" className={btn} onClick={() => setScale(scale * 1.25)} aria-label="Aumentar zoom">
          <Plus className="h-4 w-4" />
        </button>
        <button type="button" className={btn} onClick={() => { setZoom('fit'); setPan({ x: 0, y: 0 }); }}>
          Caber
        </button>
        <button type="button" className={btn} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>
          100%
        </button>
        <button type="button" className={btn} onClick={() => setRotation((r) => (r + 90) % 360)} aria-label="Girar a visualização">
          <RotateCw className="h-4 w-4" />
        </button>
        <button type="button" className={btn} onClick={fullscreen} aria-label="Tela cheia">
          <Maximize className="h-4 w-4" />
        </button>
        <span className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-700" />
        <ChipGroup value={bg} onChange={setBg} options={[{ id: 'checker', label: 'Xadrez' }, { id: 'light', label: 'Claro' }, { id: 'dark', label: 'Escuro' }]} />
      </div>
      <div
        ref={host}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => (drag.current = null)}
        onDoubleClick={() => (zoom === 'fit' ? setZoom(1) : (setZoom('fit'), setPan({ x: 0, y: 0 })))}
        className="relative flex h-[60vh] min-h-72 cursor-grab touch-none items-center justify-center overflow-hidden rounded-lg border border-slate-200 active:cursor-grabbing dark:border-slate-800"
        style={BG_STYLE[bg]}
      >
        <img
          src={item.url}
          alt={item.file.name}
          draggable={false}
          className="max-w-none select-none"
          style={{
            width: item.width ? item.width * scale : undefined,
            height: item.height ? item.height * scale : undefined,
            transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg)`,
            imageRendering: scale >= 3 ? 'pixelated' : 'auto',
          }}
        />
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">Role o mouse para dar zoom, arraste para mover e clique duas vezes para alternar entre caber e 100%. Setas ← → trocam de imagem.</p>
    </div>
  );
}

export default function ImageViewer() {
  const [items, setItems] = useState<ViewerItem[]>([]);
  const [current, setCurrent] = useState(0);
  const [view, setView] = useState<View>('gallery');
  const [sort, setSort] = useState<Sort>('added');
  const [playing, setPlaying] = useState(false);
  const [interval, setIntervalSec] = useState('3');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const nextId = useRef(1);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => () => itemsRef.current.forEach((it) => URL.revokeObjectURL(it.url)), []);

  const sorted = useMemo(() => sortItems(items, sort), [items, sort]);
  const item = sorted[Math.min(current, sorted.length - 1)];

  const add = async (files: File[]) => {
    setError(null);
    const images = files.filter(isImageFile);
    if (images.length < files.length) setError(`${files.length - images.length} arquivo(s) ignorado(s) por não serem imagens.`);
    setLoading(true);
    try {
      const loaded: ViewerItem[] = [];
      for (const f of images) loaded.push(await readItem(f, nextId.current++));
      setItems((p) => [...p, ...loaded]);
    } finally {
      setLoading(false);
    }
  };

  const go = useCallback((delta: number) => setCurrent((c) => (sorted.length ? (c + delta + sorted.length) % sorted.length : 0)), [sorted.length]);

  const remove = (id: number) => {
    setItems((p) => {
      const it = p.find((x) => x.id === id);
      if (it) URL.revokeObjectURL(it.url);
      return p.filter((x) => x.id !== id);
    });
    setCurrent((c) => Math.max(0, Math.min(c, items.length - 2)));
  };

  const clear = () => {
    items.forEach((it) => URL.revokeObjectURL(it.url));
    setItems([]);
    setCurrent(0);
    setPlaying(false);
  };

  useEffect(() => {
    if (view !== 'gallery' || items.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /input|textarea|select/i.test(t.tagName)) return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, items.length, go]);

  useEffect(() => {
    if (!playing || sorted.length < 2) return;
    const t = window.setInterval(() => go(1), Number(interval) * 1000);
    return () => window.clearInterval(t);
  }, [playing, interval, sorted.length, go]);

  const rows: DimensionRow[] = useMemo(
    () =>
      sorted.map((it) => ({
        name: it.file.name,
        format: formatLabel(it),
        width: it.width,
        height: it.height,
        ratio: aspectRatio(it.width, it.height),
        megapixels: megapixels(it.width, it.height),
        orientation: orientationOf(it.width, it.height),
        bytes: it.file.size,
      })),
    [sorted],
  );
  const summary = useMemo(() => summarizeDimensions(rows), [rows]);
  const sizeList = rows.map((r) => `${r.name}\t${r.width}×${r.height}`).join('\n');

  return (
    <div className="space-y-4">
      <DropZone accept="image/*,.svg,.ico,.heic,.heif,.avif,.tif,.tiff" label="Arraste uma ou várias imagens" hint="Tudo fica no seu navegador; as imagens não são enviadas para lugar nenhum" onFiles={add} />
      <ErrorNote message={error} />
      {loading && <p className="text-sm text-slate-500">Lendo imagens…</p>}
      {items.length > 0 && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <ChipGroup value={view} onChange={setView} options={[{ id: 'gallery', label: 'Visualizador' }, { id: 'table', label: `Dimensões (${items.length})` }]} />
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-64">
                <SelectField label="Ordenar por" value={sort} onChange={(v) => { setSort(v); setCurrent(0); }} options={SORTS} />
              </div>
              <ActionButton variant="secondary" onClick={clear} icon={<Trash2 className="h-4 w-4" />}>
                Limpar
              </ActionButton>
            </div>
          </div>

          {view === 'gallery' && item && (
            <>
              <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
                <Panel title={`${Math.min(current, sorted.length - 1) + 1} de ${sorted.length}`}>
                  <Stage item={item} onPrev={() => go(-1)} onNext={() => go(1)} />
                </Panel>
                <Panel title="Informações">
                  <InfoList item={item} />
                  <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <ActionButton variant="secondary" onClick={() => setPlaying((p) => !p)} disabled={sorted.length < 2} icon={playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}>
                      {playing ? 'Pausar' : 'Apresentação'}
                    </ActionButton>
                    <div className="w-28">
                      <SelectField label="Intervalo" value={interval} onChange={setIntervalSec} options={['1', '2', '3', '5', '10'].map((s) => ({ id: s, label: `${s} s` }))} />
                    </div>
                  </div>
                </Panel>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {sorted.map((it, i) => (
                  <div key={it.id} className="group relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setCurrent(i)}
                      aria-label={`Ver ${it.file.name}`}
                      className={`block h-20 w-20 overflow-hidden rounded-lg border-2 bg-slate-100 dark:bg-slate-800 ${it.id === item.id ? 'border-ink dark:border-lime' : 'border-transparent hover:border-slate-400'}`}
                    >
                      <img src={it.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(it.id)}
                      aria-label={`Remover ${it.file.name}`}
                      className="absolute right-1 top-1 hidden rounded-full bg-ink/80 p-0.5 text-white group-hover:block"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {view === 'table' && summary && (
            <>
              <Panel title="Resumo">
                <div className="grid gap-3 text-sm sm:grid-cols-4">
                  <p>
                    <span className="block text-xs text-slate-500">Imagens</span>
                    {summary.count}
                  </p>
                  <p>
                    <span className="block text-xs text-slate-500">Largura</span>
                    {summary.minWidth === summary.maxWidth ? `${summary.minWidth} px` : `${summary.minWidth} a ${summary.maxWidth} px`}
                  </p>
                  <p>
                    <span className="block text-xs text-slate-500">Altura</span>
                    {summary.minHeight === summary.maxHeight ? `${summary.minHeight} px` : `${summary.minHeight} a ${summary.maxHeight} px`}
                  </p>
                  <p>
                    <span className="block text-xs text-slate-500">Orientação</span>
                    {summary.byOrientation.paisagem} paisagem · {summary.byOrientation.retrato} retrato · {summary.byOrientation.quadrada} quadrada(s)
                  </p>
                </div>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                  {summary.sameSize ? 'Todas têm o mesmo tamanho.' : `Proporções: ${summary.ratios.slice(0, 6).map((r) => `${r.ratio} (${r.count})`).join(', ')}${summary.ratios.length > 6 ? '…' : ''}`}
                </p>
              </Panel>
              <Panel title="Dimensões de cada imagem">
                <DataTable
                  headers={['Arquivo', 'Formato', 'Largura', 'Altura', 'Proporção', 'MP', 'Orientação', 'Tamanho']}
                  rows={rows.map((r) => [r.name, r.format, r.width, r.height, r.ratio, r.megapixels, r.orientation, formatBytes(r.bytes)])}
                  maxRows={1000}
                />
                <div className="mt-4 flex flex-wrap gap-2">
                  <ActionButton onClick={() => downloadTextFile('\ufeff' + dimensionsToCsv(rows), 'dimensoes-imagens.csv', 'text/csv')}>Baixar CSV</ActionButton>
                  <ActionButton variant="secondary" onClick={() => downloadTextFile(dimensionsToJson(rows), 'dimensoes-imagens.json', 'application/json')}>
                    Baixar JSON
                  </ActionButton>
                  <CopyButton text={sizeList} label="Copiar lista (nome e tamanho)" />
                </div>
              </Panel>
            </>
          )}
        </>
      )}
    </div>
  );
}
