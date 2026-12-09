import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Link2,
  MessageSquare,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadBlob, stripExtension } from '../../utils/file';
import {
  SOCIAL_IMAGE_PRESETS,
  cleanTrackingUrlsBatch,
  computeCoverContainGeometry,
  computeSafeZoneBox,
  countGraphemes,
  countUtf16Units,
  evaluatePlatformLimits,
  extractHashtagsAndMentions,
} from '../../utils/social';
import { pick } from '../../i18n';

type SocialTab = 'resize' | 'limits' | 'utm';

export default function SocialMediaKit() {
  const [tab, setTab] = useState<SocialTab>('resize');

  // Tab 1: Image Resizer + Safe-Zone Overlay
  const [presetId, setPresetId] = useState(SOCIAL_IMAGE_PRESETS[0]!.id);
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [bgColor, setBgColor] = useState('#0f172a');
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [exportMime, setExportMime] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const [sourceImage, setSourceImage] = useState<{
    name: string;
    url: string;
    width: number;
    height: number;
  } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Tab 2: Character Limits
  const [postText, setPostText] = useState(() =>
    pick(
      'Lançamento local 100% offline! Confira em https://exemplo.com.br/ferramentas #produtividade @localtoolkit 🚀',
      'Local launch, 100% offline! Check it out at https://example.com/tools #productivity @localtoolkit 🚀',
    ),
  );

  // Tab 3: URL & UTM Cleaner
  const [urlsRaw, setUrlsRaw] = useState(() =>
    pick(
      'https://loja.local/produto?id=42&utm_source=newsletter&utm_medium=email&fbclid=xyz123#avaliacoes\nhttps://exemplo.com.br/artigo?gclid=abc&si=987&pagina=2',
      'https://shop.local/product?id=42&utm_source=newsletter&utm_medium=email&fbclid=xyz123#reviews\nhttps://example.com/article?gclid=abc&si=987&page=2',
    ),
  );
  const [keepParamsRaw, setKeepParamsRaw] = useState('');
  const [customStripRaw, setCustomStripRaw] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const activePreset = useMemo(
    () => SOCIAL_IMAGE_PRESETS.find((p) => p.id === presetId) ?? SOCIAL_IMAGE_PRESETS[0]!,
    [presetId],
  );

  useEffect(() => {
    return () => {
      for (const u of objectUrlsRef.current) {
        if (typeof URL !== 'undefined') URL.revokeObjectURL(u);
      }
      objectUrlsRef.current.clear();
      if (timerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleImageFiles = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setError(null);
    if (typeof URL === 'undefined' || typeof Image === 'undefined') return;

    const url = URL.createObjectURL(file);
    objectUrlsRef.current.add(url);
    const img = new Image();
    img.onload = () => {
      setSourceImage({
        name: file.name,
        url,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    };
    img.onerror = () => {
      setError('Não foi possível decodificar a imagem selecionada.');
    };
    img.src = url;
  };

  useEffect(() => {
    if (!sourceImage || typeof document === 'undefined' || typeof Image === 'undefined') {
      setPreviewUrl(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const canvas = previewCanvasRef.current ?? document.createElement('canvas');
      canvas.width = activePreset.width;
      canvas.height = activePreset.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const geom = computeCoverContainGeometry(
        sourceImage.width,
        sourceImage.height,
        activePreset.width,
        activePreset.height,
        fitMode,
        panX,
        panY,
      );
      ctx.drawImage(img, geom.dx, geom.dy, geom.dw, geom.dh);

      if (showSafeZone) {
        const box = computeSafeZoneBox(activePreset);
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.9)';
        ctx.lineWidth = Math.max(3, Math.round(activePreset.width / 250));
        ctx.setLineDash([14, 10]);
        ctx.strokeRect(box.x, box.y, box.width, box.height);
        ctx.restore();
      }

      setPreviewUrl(canvas.toDataURL('image/png'));
    };
    img.src = sourceImage.url;
    return () => {
      cancelled = true;
    };
  }, [activePreset, bgColor, fitMode, panX, panY, showSafeZone, sourceImage]);

  const handleExportImage = async () => {
    if (!sourceImage || typeof document === 'undefined' || typeof Image === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = activePreset.width;
      canvas.height = activePreset.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const geom = computeCoverContainGeometry(
        sourceImage.width,
        sourceImage.height,
        activePreset.width,
        activePreset.height,
        fitMode,
        panX,
        panY,
      );
      ctx.drawImage(img, geom.dx, geom.dy, geom.dw, geom.dh);

      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          const ext = exportMime === 'image/png' ? 'png' : exportMime === 'image/jpeg' ? 'jpg' : 'webp';
          downloadBlob(blob, `${stripExtension(sourceImage.name)}-${activePreset.id}.${ext}`);
        },
        exportMime,
        0.92,
      );
    };
    img.src = sourceImage.url;
  };

  const platformLimits = useMemo(() => evaluatePlatformLimits(postText), [postText]);
  const socialTokens = useMemo(() => extractHashtagsAndMentions(postText), [postText]);

  const cleanedUrls = useMemo(
    () =>
      cleanTrackingUrlsBatch(urlsRaw, {
        keepParams: keepParamsRaw.split(',').map((s) => s.trim()).filter(Boolean),
        customStripParams: customStripRaw.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    [customStripRaw, keepParamsRaw, urlsRaw],
  );

  const copyText = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div
          role="tablist"
          aria-label="Ferramentas de Redes Sociais"
          className="inline-flex flex-wrap gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'resize'}
            onClick={() => setTab('resize')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'resize' ? 'nb-btn nb-on bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Redimensionador & Safe-Zones
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'limits'}
            onClick={() => setTab('limits')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'limits' ? 'nb-btn nb-on bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Contador de Caracteres
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'utm'}
            onClick={() => setTab('utm')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'utm' ? 'nb-btn nb-on bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            Limpador de URLs & UTM
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {tab === 'resize' && (
        <div className="space-y-4">
          <DropZone
            accept="image/*"
            multiple={false}
            label="Envie uma imagem para ajustar ao formato da rede social"
            hint="Exibe zonas seguras de UI (Stories/Reels/TikTok/YouTube) e exporta sem a marcação"
            onFiles={handleImageFiles}
          />

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <label htmlFor="soc-preset" className="mb-1 block text-xs font-medium">
                  Formato da Rede Social
                </label>
                <select
                  id="soc-preset"
                  value={presetId}
                  onChange={(e) => setPresetId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {SOCIAL_IMAGE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.platformLabel} — {p.label} ({p.width}×{p.height})
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {activePreset.safeZoneNote}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="soc-fit" className="mb-1 block text-xs font-medium">Enquadramento</label>
                  <select
                    id="soc-fit"
                    value={fitMode}
                    onChange={(e) => setFitMode(e.target.value as 'cover' | 'contain')}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="cover">Preencher (Cover)</option>
                    <option value="contain">Conter (Contain)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="soc-bg" className="mb-1 block text-xs font-medium">Cor de fundo</label>
                  <input
                    id="soc-bg"
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    className="h-9 w-full cursor-pointer rounded border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="soc-px" className="mb-1 block text-xs font-medium">Deslocamento X ({panX})</label>
                  <input id="soc-px" type="range" min={-1} max={1} step={0.1} value={panX} onChange={(e) => setPanX(Number(e.target.value))} className="w-full accent-indigo-600" />
                </div>
                <div>
                  <label htmlFor="soc-py" className="mb-1 block text-xs font-medium">Deslocamento Y ({panY})</label>
                  <input id="soc-py" type="range" min={-1} max={1} step={0.1} value={panY} onChange={(e) => setPanY(Number(e.target.value))} className="w-full accent-indigo-600" />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={showSafeZone}
                  onChange={(e) => setShowSafeZone(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <span>Mostrar guia de Safe-Zone no preview</span>
              </label>

              <div className="flex gap-2 pt-2">
                <select
                  aria-label="Formato de exportação"
                  value={exportMime}
                  onChange={(e) => setExportMime(e.target.value as typeof exportMime)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="image/png">PNG</option>
                  <option value="image/jpeg">JPEG</option>
                  <option value="image/webp">WebP</option>
                </select>
                <button
                  type="button"
                  disabled={!sourceImage}
                  onClick={handleExportImage}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar {activePreset.width}×{activePreset.height}
                </button>
              </div>
            </div>

            <div className="flex min-h-[260px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-950">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={`Preview ${activePreset.label}`}
                  className="max-h-96 rounded border border-slate-300 object-contain dark:border-slate-700"
                />
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Envie uma imagem acima para visualizar o recorte e a zona segura de {activePreset.width}×{activePreset.height}.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'limits' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="soc-text" className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Texto da Publicação
              </label>
              <div className="flex gap-3 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                <span>Grafemas: <strong>{countGraphemes(postText)}</strong></span>
                <span>UTF-16: <strong>{countUtf16Units(postText)}</strong></span>
                <span>Hashtags: <strong>{socialTokens.hashtags.length}</strong></span>
                <span>Menções: <strong>{socialTokens.mentions.length}</strong></span>
              </div>
            </div>
            <textarea
              id="soc-text"
              rows={5}
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {platformLimits.map((p) => (
              <div
                key={p.id}
                className={`rounded-xl border p-3.5 ${
                  p.overLimit
                    ? 'border-rose-300 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{p.platform}</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      p.overLimit ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-600 dark:text-indigo-400'
                    }`}
                  >
                    {p.used} / {p.limit}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full transition-all ${p.overLimit ? 'bg-rose-500' : 'bg-indigo-600'}`}
                    style={{ width: `${Math.min(100, p.percentUsed)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{p.overLimit ? `Excedido em ${Math.abs(p.remaining)}` : `Restam ${p.remaining}`}</span>
                  <span>{p.unitLabel}</span>
                </div>
                {p.extraNote && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{p.extraNote}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'utm' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <label htmlFor="utm-urls" className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-100">
              URLs com parâmetros de rastreamento (uma por linha)
            </label>
            <textarea
              id="utm-urls"
              rows={4}
              value={urlsRaw}
              onChange={(e) => setUrlsRaw(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="utm-keep" className="mb-1 block text-xs font-medium">
                  Preservar parâmetros (ex: ref, id)
                </label>
                <input
                  id="utm-keep"
                  type="text"
                  value={keepParamsRaw}
                  onChange={(e) => setKeepParamsRaw(e.target.value)}
                  placeholder="ref, tag"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label htmlFor="utm-strip" className="mb-1 block text-xs font-medium">
                  Remover parâmetros extras
                </label>
                <input
                  id="utm-strip"
                  type="text"
                  value={customStripRaw}
                  onChange={(e) => setCustomStripRaw(e.target.value)}
                  placeholder="source, campaign_id"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {cleanedUrls.map((res, idx) => (
              <div
                key={`${idx}-${res.originalUrl}`}
                className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none"
              >
                {res.valid ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <code className="break-all font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        {res.cleanedUrl}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText(res.cleanedUrl, `url-${idx}`)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {copiedKey === `url-${idx}` ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedKey === `url-${idx}` ? 'Copiada!' : 'Copiar limpa'}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {res.removedParams.length > 0
                        ? `Removidos (${res.removedParams.length}): ${res.removedParams.map((p) => p.key).join(', ')}`
                        : 'Nenhum rastreador detectado nesta URL.'}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-rose-600">{res.error}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
