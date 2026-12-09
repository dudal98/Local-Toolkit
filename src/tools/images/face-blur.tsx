import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, pointerToCanvas, type LoadedImage } from '../../utils/canvas';
import { detectFaces, growBox, type Region } from '../../utils/face-detect';
import { downloadBlob, stripExtension } from '../../utils/file';

const MAX_SIDE = 4096;

type Effect = 'blur' | 'pixelate' | 'solid' | 'emoji';
const EFFECTS: ReadonlyArray<{ id: Effect; label: string }> = [
  { id: 'blur', label: 'Desfocar' },
  { id: 'pixelate', label: 'Pixelizar' },
  { id: 'solid', label: 'Tarja preta' },
  { id: 'emoji', label: 'Emoji' },
];
const EMOJIS = ['🙂', '😎', '🤐', '🐱', '⭐'];

interface Face extends Region {
  on: boolean;
  manual?: boolean;
}

interface Options {
  effect: Effect;
  strength: number;
  oval: boolean;
  grow: number;
  emoji: string;
}

function shapePath(ctx: CanvasRenderingContext2D, r: Region, oval: boolean) {
  ctx.beginPath();
  if (oval) ctx.ellipse(r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2, 0, 0, Math.PI * 2);
  else ctx.rect(r.x, r.y, r.width, r.height);
}

/** Aplica o efeito em todos os rostos marcados. */
function render(img: LoadedImage, faces: readonly Face[], o: Options): HTMLCanvasElement {
  const out = createCanvas(img.width, img.height);
  const ctx = get2d(out);
  ctx.drawImage(img.canvas, 0, 0);
  for (const f of faces) {
    if (!f.on) continue;
    const r = growBox(f, o.grow / 100, img.width, img.height);
    const size = Math.max(r.width, r.height);
    ctx.save();
    if (o.effect === 'emoji') {
      ctx.font = `${Math.round(size * 1.05)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.emoji, r.x + r.width / 2, r.y + r.height / 2 + size * 0.05);
      ctx.restore();
      continue;
    }
    shapePath(ctx, r, o.oval);
    ctx.clip();
    if (o.effect === 'solid') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(r.x, r.y, r.width, r.height);
    } else if (o.effect === 'pixelate') {
      const blocks = Math.max(3, Math.round(16 - (o.strength / 100) * 12));
      const tmp = createCanvas(blocks, Math.max(1, Math.round((blocks * r.height) / r.width)));
      get2d(tmp).drawImage(img.canvas, r.x, r.y, r.width, r.height, 0, 0, tmp.width, tmp.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, r.x, r.y, r.width, r.height);
    } else {
      // Desfoca uma área maior que o rosto, para a borda do desfoque não puxar cor de fora.
      const pad = Math.ceil(size * 0.3);
      const tmp = createCanvas(r.width + pad * 2, r.height + pad * 2);
      const t = get2d(tmp);
      t.filter = `blur(${Math.max(2, (size * o.strength) / 400)}px)`;
      t.drawImage(img.canvas, r.x - pad, r.y - pad, tmp.width, tmp.height, 0, 0, tmp.width, tmp.height);
      ctx.drawImage(tmp, r.x - pad, r.y - pad);
    }
    ctx.restore();
  }
  return out;
}

export default function FaceBlur() {
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [faces, setFaces] = useState<Face[]>([]);
  const [sensitivity, setSensitivity] = useState(70);
  const [o, setO] = useState<Options>({ effect: 'blur', strength: 60, oval: true, grow: 30, emoji: EMOJIS[0] });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detected, setDetected] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<Region | null>(null);

  const set = <K extends keyof Options>(k: K, v: Options[K]) => setO((p) => ({ ...p, [k]: v }));

  const runDetect = async (target: LoadedImage, sens: number) => {
    setBusy('Procurando rostos…');
    setError(null);
    try {
      // Sensibilidade alta = limite de confiança mais baixo (acha mais rostos, inclusive falsos).
      const threshold = 0.95 - (sens / 100) * 0.45;
      const boxes = await detectFaces(target.canvas, threshold, (d, t) => t > 1 && setBusy(`Procurando rostos… parte ${d} de ${t}`));
      setFaces((prev) => [...boxes.map((b) => ({ x: b.x, y: b.y, width: b.width, height: b.height, on: true })), ...prev.filter((f) => f.manual)]);
      setDetected(true);
    } catch (e) {
      setError(e instanceof Error ? `Não foi possível procurar rostos: ${e.message}` : 'Não foi possível procurar rostos.');
    } finally {
      setBusy(null);
    }
  };

  const load = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    setFaces([]);
    setDetected(false);
    try {
      let loaded = await loadImageToCanvas(f);
      const scale = Math.min(1, MAX_SIDE / Math.max(loaded.width, loaded.height));
      if (scale < 1) {
        const c = createCanvas(loaded.width * scale, loaded.height * scale);
        get2d(c).drawImage(loaded.canvas, 0, 0, c.width, c.height);
        loaded = { ...loaded, canvas: c, width: c.width, height: c.height };
      }
      setImg(loaded);
      void runDetect(loaded, sensitivity);
    } catch {
      setError('Não foi possível abrir a imagem.');
    }
  };

  // Prévia: resultado + contorno de cada rosto (verde = vai esconder, tracejado = deixar à mostra).
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !img) return;
    const result = render(img, faces, o);
    c.width = img.width;
    c.height = img.height;
    const ctx = get2d(c);
    ctx.drawImage(result, 0, 0);
    const lw = Math.max(2, Math.round(Math.max(img.width, img.height) / 400));
    const drawBox = (r: Region, on: boolean) => {
      ctx.save();
      ctx.lineWidth = lw;
      ctx.setLineDash(on ? [] : [lw * 3, lw * 2]);
      ctx.strokeStyle = on ? '#b9ff66' : '#ffffff';
      ctx.shadowColor = '#000';
      ctx.shadowBlur = lw;
      ctx.strokeRect(r.x, r.y, r.width, r.height);
      ctx.restore();
    };
    faces.forEach((f) => drawBox(growBox(f, o.grow / 100, img.width, img.height), f.on));
    if (draft) drawBox(draft, true);
  }, [img, faces, o, draft]);

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c || !img) return;
    const p = pointerToCanvas(c, e.clientX, e.clientY);
    const hit = faces.findIndex((f) => {
      const r = growBox(f, o.grow / 100, img.width, img.height);
      return p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
    });
    if (hit >= 0) {
      setFaces((l) => l.map((f, i) => (i === hit ? { ...f, on: !f.on } : f)));
      return;
    }
    c.setPointerCapture(e.pointerId);
    dragRef.current = p;
  };

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const start = dragRef.current;
    const c = canvasRef.current;
    if (!start || !c) return;
    const p = pointerToCanvas(c, e.clientX, e.clientY);
    setDraft({ x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), width: Math.abs(p.x - start.x), height: Math.abs(p.y - start.y) });
  };

  const onUp = () => {
    if (draft && img && draft.width > 8 && draft.height > 8) {
      // A caixa desenhada já é a área final: desconta o aumento automático.
      const g = o.grow / 100;
      const w = draft.width / (1 + g);
      const h = draft.height / (1 + g);
      setFaces((l) => [...l, { x: draft.x + (draft.width - w) / 2, y: draft.y + (draft.height - h) / 2, width: w, height: h, on: true, manual: true }]);
    }
    dragRef.current = null;
    setDraft(null);
  };

  const download = async (mime: 'image/png' | 'image/jpeg') => {
    if (!img) return;
    const out = render(img, faces, o);
    downloadBlob(await canvasToBlob(out, mime, 0.92), `${stripExtension(img.name)}-rostos-ocultos.${mime === 'image/png' ? 'png' : 'jpg'}`);
  };

  const active = faces.filter((f) => f.on).length;

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label={img ? `${img.name} · clique para trocar` : 'Arraste uma foto com pessoas'} onFiles={(f) => load(f[0])} />
      <ErrorNote message={error} />

      {img && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Panel title={detected ? `${faces.length} rosto(s) · ${active} escondido(s)` : 'Foto'}>
            <div className="flex justify-center rounded border border-ink bg-slate-100 p-2 dark:bg-slate-950">
              <canvas
                ref={canvasRef}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                className="max-h-[70vh] max-w-full cursor-crosshair touch-none"
                aria-label="Foto com os rostos marcados. Clique num rosto para mostrar ou esconder; arraste numa área vazia para marcar outro."
              />
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {busy ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> {busy}
                </span>
              ) : (
                'Clique num rosto para deixá-lo à mostra (tracejado) ou esconder de novo. Arraste numa área vazia para marcar um rosto que a IA não achou.'
              )}
            </p>
          </Panel>

          <div className="space-y-4">
            <Panel title="Efeito">
              <div className="space-y-3">
                <ChipGroup value={o.effect} onChange={(v) => set('effect', v)} options={EFFECTS} />
                {o.effect === 'emoji' ? (
                  <div className="flex gap-2">
                    {EMOJIS.map((e) => (
                      <button key={e} type="button" onClick={() => set('emoji', e)} aria-pressed={o.emoji === e} className={`nb-btn rounded px-2 py-1 text-xl ${o.emoji === e ? 'nb-on bg-lime' : 'bg-white hover:bg-lime dark:bg-slate-800'}`}>
                        {e}
                      </button>
                    ))}
                  </div>
                ) : (
                  <>
                    {o.effect !== 'solid' && <RangeField label="Intensidade" value={o.strength} onChange={(v) => set('strength', v)} min={10} max={100} unit="%" />}
                    <ChipGroup value={o.oval ? 'oval' : 'rect'} onChange={(v) => set('oval', v === 'oval')} options={[{ id: 'oval', label: 'Oval' }, { id: 'rect', label: 'Retângulo' }]} />
                  </>
                )}
                <RangeField label="Área em volta do rosto" value={o.grow} onChange={(v) => set('grow', v)} min={0} max={100} unit="%" />
              </div>
            </Panel>
            <Panel title="Detecção">
              <RangeField label="Sensibilidade" value={sensitivity} onChange={setSensitivity} min={0} max={100} unit="%" />
              <div className="mt-3 flex flex-wrap gap-2">
                <ActionButton variant="secondary" onClick={() => runDetect(img, sensitivity)} disabled={!!busy}>
                  Procurar de novo
                </ActionButton>
                <ActionButton variant="secondary" onClick={() => setFaces((l) => l.map((f) => ({ ...f, on: true })))}>
                  Esconder todos
                </ActionButton>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Mais sensível acha rostos pequenos ou de perfil, mas pode marcar coisas que não são rostos.</p>
            </Panel>
            <Panel title="Baixar">
              <div className="flex flex-wrap gap-2">
                <DownloadButton onClick={() => download('image/jpeg')}>JPG</DownloadButton>
                <DownloadButton onClick={() => download('image/png')}>PNG</DownloadButton>
              </div>
            </Panel>
          </div>
        </div>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        A detecção usa o UltraFace (1,6 MB), uma IA que roda no seu navegador: a foto não sai do seu computador. Confira o resultado antes de publicar: rostos muito
        pequenos, cobertos ou de costas podem passar.
      </p>
    </div>
  );
}
