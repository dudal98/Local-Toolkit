import { useMemo, useRef, useState } from 'react';
import { Check, Copy, Layers, Plus, Trash2 } from 'lucide-react';
import {
  buildBoxShadowCss,
  buildGradientCss,
  parseHexColor,
  rgbToHex,
  type BoxShadowLayer,
  type GradientStop,
  type GradientType,
  type RadialShape,
} from '../../utils/dev';

type GeneratorTab = 'gradient' | 'shadow';

interface GradientPreset {
  id: string;
  label: string;
  type: GradientType;
  angle: number;
  stops: Array<{ color: string; position: number }>;
}

const GRADIENT_PRESETS: readonly GradientPreset[] = [
  {
    id: 'indigo-pink',
    label: 'Índigo → Rosa',
    type: 'linear',
    angle: 135,
    stops: [
      { color: '#6366f1', position: 0 },
      { color: '#ec4899', position: 100 },
    ],
  },
  {
    id: 'sunset',
    label: 'Pôr do sol',
    type: 'linear',
    angle: 120,
    stops: [
      { color: '#f97316', position: 0 },
      { color: '#ef4444', position: 50 },
      { color: '#a855f7', position: 100 },
    ],
  },
  {
    id: 'ocean',
    label: 'Oceano',
    type: 'linear',
    angle: 90,
    stops: [
      { color: '#06b6d4', position: 0 },
      { color: '#3b82f6', position: 100 },
    ],
  },
  {
    id: 'emerald',
    label: 'Esmeralda',
    type: 'radial',
    angle: 135,
    stops: [
      { color: '#34d399', position: 0 },
      { color: '#059669', position: 65 },
      { color: '#064e3b', position: 100 },
    ],
  },
];

const RADIAL_POSITIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'center', label: 'Centro' },
  { value: 'top', label: 'Topo' },
  { value: 'bottom', label: 'Base' },
  { value: 'left', label: 'Esquerda' },
  { value: 'right', label: 'Direita' },
  { value: 'top left', label: 'Superior esquerdo' },
  { value: 'top right', label: 'Superior direito' },
];

export default function CssGenerators() {
  const nextIdRef = useRef(10);
  const makeId = (prefix: string): string => {
    nextIdRef.current += 1;
    return `${prefix}-${nextIdRef.current}`;
  };

  const [tab, setTab] = useState<GeneratorTab>('gradient');
  const [copiedCss, setCopiedCss] = useState(false);

  // Estado do Gradiente CSS
  const [gradientType, setGradientType] = useState<GradientType>('linear');
  const [angle, setAngle] = useState<number>(135);
  const [radialShape, setRadialShape] = useState<RadialShape>('circle');
  const [radialPosition, setRadialPosition] = useState<string>('center');
  const [stops, setStops] = useState<GradientStop[]>([
    { id: 'stop-1', color: '#6366f1', position: 0 },
    { id: 'stop-2', color: '#ec4899', position: 100 },
  ]);

  // Estado do Box Shadow
  const [layers, setLayers] = useState<BoxShadowLayer[]>([
    {
      id: 'layer-1',
      offsetX: 0,
      offsetY: 14,
      blur: 28,
      spread: -6,
      color: '#0f172a',
      opacity: 0.22,
      inset: false,
    },
  ]);
  const [stageBg, setStageBg] = useState('#f1f5f9');
  const [cardBg, setCardBg] = useState('#ffffff');

  const gradientValue = useMemo(
    () =>
      buildGradientCss({
        type: gradientType,
        angle,
        radialShape,
        radialPosition,
        stops,
      }),
    [gradientType, angle, radialShape, radialPosition, stops],
  );

  const shadowValue = useMemo(() => buildBoxShadowCss(layers), [layers]);

  const cssSnippet =
    tab === 'gradient' ? `background: ${gradientValue};` : `box-shadow: ${shadowValue};`;

  const handleCopyCss = async () => {
    try {
      await navigator.clipboard.writeText(cssSnippet);
      setCopiedCss(true);
      window.setTimeout(() => setCopiedCss(false), 2000);
    } catch {
      // Silencioso caso clipboard não esteja disponível
    }
  };

  const handleUpdateStop = (id: string, patch: Partial<Omit<GradientStop, 'id'>>) => {
    setStops((prev) => prev.map((stop) => (stop.id === id ? { ...stop, ...patch } : stop)));
  };

  const handleAddStop = () => {
    if (stops.length >= 8) return;
    setStops((prev) => [...prev, { id: makeId('stop'), color: '#10b981', position: 50 }]);
  };

  const handleRemoveStop = (id: string) => {
    if (stops.length <= 2) return;
    setStops((prev) => prev.filter((stop) => stop.id !== id));
  };

  const handleApplyPreset = (preset: GradientPreset) => {
    setGradientType(preset.type);
    setAngle(preset.angle);
    setStops(
      preset.stops.map((s) => ({
        id: makeId('stop'),
        color: s.color,
        position: s.position,
      })),
    );
  };

  const handleUpdateLayer = (id: string, patch: Partial<Omit<BoxShadowLayer, 'id'>>) => {
    setLayers((prev) => prev.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)));
  };

  const handleAddLayer = () => {
    if (layers.length >= 6) return;
    setLayers((prev) => [
      ...prev,
      {
        id: makeId('layer'),
        offsetX: 0,
        offsetY: 4,
        blur: 12,
        spread: 0,
        color: '#6366f1',
        opacity: 0.18,
        inset: false,
      },
    ]);
  };

  const handleDuplicateLayer = (layer: BoxShadowLayer) => {
    if (layers.length >= 6) return;
    setLayers((prev) => [...prev, { ...layer, id: makeId('layer') }]);
  };

  const handleRemoveLayer = (id: string) => {
    if (layers.length <= 1) return;
    setLayers((prev) => prev.filter((layer) => layer.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Abas */}
      <div
        role="tablist"
        aria-label="Tipo de gerador CSS"
        className="inline-flex rounded-2xl border border-ink bg-white p-1 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'gradient'}
          onClick={() => setTab('gradient')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'gradient'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          Gradiente CSS
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'shadow'}
          onClick={() => setTab('shadow')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'shadow'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          Box Shadow
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Painel de controles */}
        <div className="space-y-5 rounded-2xl border border-ink bg-white p-5 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none lg:col-span-6">
          {tab === 'gradient' ? (
            <>
              <div className="space-y-2">
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Tipo de gradiente
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={gradientType === 'linear'}
                    onClick={() => setGradientType('linear')}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      gradientType === 'linear'
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    Linear
                  </button>
                  <button
                    type="button"
                    aria-pressed={gradientType === 'radial'}
                    onClick={() => setGradientType('radial')}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                      gradientType === 'radial'
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    Radial
                  </button>
                </div>
              </div>

              {gradientType === 'linear' ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <label
                      htmlFor="gradient-angle"
                      className="font-medium text-slate-700 dark:text-slate-200"
                    >
                      Ângulo
                    </label>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {angle}°
                    </span>
                  </div>
                  <input
                    id="gradient-angle"
                    type="range"
                    min={0}
                    max={360}
                    value={angle}
                    onChange={(e) => setAngle(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="radial-shape"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Forma
                    </label>
                    <select
                      id="radial-shape"
                      value={radialShape}
                      onChange={(e) => setRadialShape(e.target.value as RadialShape)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="circle">Círculo (circle)</option>
                      <option value="ellipse">Elipse (ellipse)</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="radial-position"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Posição
                    </label>
                    <select
                      id="radial-position"
                      value={radialPosition}
                      onChange={(e) => setRadialPosition(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {RADIAL_POSITIONS.map((pos) => (
                        <option key={pos.value} value={pos.value}>
                          {pos.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Paradas de cor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Paradas de cor ({stops.length})
                  </span>
                  <button
                    type="button"
                    disabled={stops.length >= 8}
                    onClick={handleAddStop}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar cor
                  </button>
                </div>

                <div className="space-y-2">
                  {stops.map((stop, idx) => (
                    <div
                      key={stop.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <input
                        aria-label={`Cor da parada ${idx + 1}`}
                        type="color"
                        value={
                          parseHexColor(stop.color)
                            ? rgbToHex(parseHexColor(stop.color)!)
                            : '#000000'
                        }
                        onChange={(e) => handleUpdateStop(stop.id, { color: e.target.value })}
                        className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
                      />
                      <input
                        aria-label={`HEX da parada ${idx + 1}`}
                        type="text"
                        value={stop.color}
                        onChange={(e) => handleUpdateStop(stop.id, { color: e.target.value })}
                        onBlur={() => {
                          const parsed = parseHexColor(stop.color);
                          handleUpdateStop(stop.id, {
                            color: parsed ? rgbToHex(parsed) : '#000000',
                          });
                        }}
                        className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                      <input
                        aria-label={`Posição da parada ${idx + 1}`}
                        type="range"
                        min={0}
                        max={100}
                        value={stop.position}
                        onChange={(e) =>
                          handleUpdateStop(stop.id, { position: Number(e.target.value) })
                        }
                        className="min-w-[80px] flex-1 accent-indigo-600"
                      />
                      <span className="w-10 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                        {stop.position}%
                      </span>
                      <button
                        type="button"
                        disabled={stops.length <= 2}
                        onClick={() => handleRemoveStop(stop.id)}
                        aria-label={`Remover parada ${idx + 1}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Presets */}
              <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Predefinições rápidas
                </span>
                <div className="flex flex-wrap gap-2">
                  {GRADIENT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Camadas de sombra ({layers.length})
                </span>
                <button
                  type="button"
                  disabled={layers.length >= 6}
                  onClick={handleAddLayer}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar camada
                </button>
              </div>

              <div className="space-y-4">
                {layers.map((layer, idx) => (
                  <div
                    key={layer.id}
                    className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Camada {idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={layers.length >= 6}
                          onClick={() => handleDuplicateLayer(layer)}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-200 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Layers className="h-3.5 w-3.5" />
                          Duplicar
                        </button>
                        <button
                          type="button"
                          disabled={layers.length <= 1}
                          onClick={() => handleRemoveLayer(layer.id)}
                          aria-label={`Remover camada ${idx + 1}`}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                          <span>Deslocamento X</span>
                          <span className="font-mono">{layer.offsetX}px</span>
                        </div>
                        <input
                          aria-label={`Deslocamento X camada ${idx + 1}`}
                          type="range"
                          min={-64}
                          max={64}
                          value={layer.offsetX}
                          onChange={(e) =>
                            handleUpdateLayer(layer.id, { offsetX: Number(e.target.value) })
                          }
                          className="w-full accent-indigo-600"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                          <span>Deslocamento Y</span>
                          <span className="font-mono">{layer.offsetY}px</span>
                        </div>
                        <input
                          aria-label={`Deslocamento Y camada ${idx + 1}`}
                          type="range"
                          min={-64}
                          max={64}
                          value={layer.offsetY}
                          onChange={(e) =>
                            handleUpdateLayer(layer.id, { offsetY: Number(e.target.value) })
                          }
                          className="w-full accent-indigo-600"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                          <span>Desfoque (Blur)</span>
                          <span className="font-mono">{layer.blur}px</span>
                        </div>
                        <input
                          aria-label={`Desfoque camada ${idx + 1}`}
                          type="range"
                          min={0}
                          max={100}
                          value={layer.blur}
                          onChange={(e) =>
                            handleUpdateLayer(layer.id, { blur: Math.max(0, Number(e.target.value)) })
                          }
                          className="w-full accent-indigo-600"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                          <span>Expansão (Spread)</span>
                          <span className="font-mono">{layer.spread}px</span>
                        </div>
                        <input
                          aria-label={`Expansão camada ${idx + 1}`}
                          type="range"
                          min={-40}
                          max={40}
                          value={layer.spread}
                          onChange={(e) =>
                            handleUpdateLayer(layer.id, { spread: Number(e.target.value) })
                          }
                          className="w-full accent-indigo-600"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2">
                        <input
                          aria-label={`Cor camada ${idx + 1}`}
                          type="color"
                          value={layer.color}
                          onChange={(e) => handleUpdateLayer(layer.id, { color: e.target.value })}
                          className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
                        />
                        <div className="w-28 space-y-0.5">
                          <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>Opacidade</span>
                            <span className="font-mono">{Math.round(layer.opacity * 100)}%</span>
                          </div>
                          <input
                            aria-label={`Opacidade camada ${idx + 1}`}
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={layer.opacity}
                            onChange={(e) =>
                              handleUpdateLayer(layer.id, { opacity: Number(e.target.value) })
                            }
                            className="w-full accent-indigo-600"
                          />
                        </div>
                      </div>

                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={layer.inset}
                          onChange={(e) => handleUpdateLayer(layer.id, { inset: e.target.checked })}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        Sombra interna (inset)
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              {/* Cores do palco de pré-visualização */}
              <div className="flex flex-wrap items-center gap-4 border-t border-slate-200 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                <label className="flex items-center gap-2">
                  <span>Fundo do palco</span>
                  <input
                    type="color"
                    value={stageBg}
                    onChange={(e) => setStageBg(e.target.value)}
                    className="h-7 w-9 cursor-pointer rounded border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span>Cor do cartão</span>
                  <input
                    type="color"
                    value={cardBg}
                    onChange={(e) => setCardBg(e.target.value)}
                    className="h-7 w-9 cursor-pointer rounded border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
                  />
                </label>
              </div>
            </>
          )}
        </div>

        {/* Pré-visualização e CSS gerado */}
        <div className="flex flex-col gap-4 rounded-2xl border border-ink bg-white p-5 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none lg:col-span-6">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Pré-visualização ao vivo
          </h2>

          {tab === 'gradient' ? (
            <div
              className="h-64 w-full rounded-xl border border-slate-200 shadow-inner dark:border-slate-700"
              style={{ background: gradientValue }}
            />
          ) : (
            <div
              className="flex h-64 w-full items-center justify-center rounded-xl border border-slate-200 p-8 dark:border-slate-700"
              style={{ backgroundColor: stageBg }}
            >
              <div
                className="flex h-32 w-48 items-center justify-center rounded-xl text-xs font-medium text-slate-500"
                style={{ backgroundColor: cardBg, boxShadow: shadowValue }}
              >
                Elemento de teste
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                CSS Gerado
              </span>
              <button
                type="button"
                onClick={handleCopyCss}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                {copiedCss ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar CSS
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
              <code>{cssSnippet}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
