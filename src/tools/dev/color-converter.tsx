import { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy } from 'lucide-react';
import {
  evaluateWcagContrast,
  formatHsl,
  formatRgb,
  hslToRgb,
  parseHexColor,
  parseHslInput,
  parseRgbInput,
  rgbToHex,
  rgbToHsl,
  type HslColor,
  type RgbColor,
} from '../../utils/dev';

type CopyTarget = 'hex' | 'rgb' | 'hsl' | null;

export default function ColorConverter() {
  const initialRgb: RgbColor = { r: 99, g: 102, b: 241 }; // #6366f1
  const [color, setColor] = useState<RgbColor>(initialRgb);
  const [hslState, setHslState] = useState<HslColor>(() => rgbToHsl(initialRgb));

  const [hexDraft, setHexDraft] = useState<string>(() => rgbToHex(initialRgb));
  const [rgbDraft, setRgbDraft] = useState<string>(() => formatRgb(initialRgb));
  const [hslDraft, setHslDraft] = useState<string>(() => formatHsl(rgbToHsl(initialRgb)));

  const [hexError, setHexError] = useState<string | null>(null);
  const [rgbError, setRgbError] = useState<string | null>(null);
  const [hslError, setHslError] = useState<string | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<CopyTarget>(null);

  // Verificador WCAG 2.1
  const [fgColor, setFgColor] = useState<RgbColor>({ r: 30, g: 41, b: 59 }); // #1e293b
  const [bgColor, setBgColor] = useState<RgbColor>({ r: 255, g: 255, b: 255 }); // #ffffff
  const [fgDraft, setFgDraft] = useState<string>('#1e293b');
  const [bgDraft, setBgDraft] = useState<string>('#ffffff');
  const [fgError, setFgError] = useState<string | null>(null);
  const [bgError, setBgError] = useState<string | null>(null);

  const canonicalHex = useMemo(() => rgbToHex(color), [color]);
  const canonicalRgb = useMemo(() => formatRgb(color), [color]);
  const canonicalHsl = useMemo(() => formatHsl(hslState), [hslState]);

  const fgHex = useMemo(() => rgbToHex(fgColor), [fgColor]);
  const bgHex = useMemo(() => rgbToHex(bgColor), [bgColor]);
  const contrast = useMemo(() => evaluateWcagContrast(fgColor, bgColor), [fgColor, bgColor]);

  const syncFromRgb = (
    nextRgb: RgbColor,
    source: 'picker' | 'hex' | 'rgb' | 'hsl' | 'slider',
    explicitHsl?: HslColor,
  ) => {
    const nextHsl = explicitHsl ?? rgbToHsl(nextRgb);
    setColor(nextRgb);
    setHslState(nextHsl);

    if (source !== 'hex') {
      setHexDraft(rgbToHex(nextRgb));
      setHexError(null);
    }
    if (source !== 'rgb') {
      setRgbDraft(formatRgb(nextRgb));
      setRgbError(null);
    }
    if (source !== 'hsl') {
      setHslDraft(formatHsl(nextHsl));
      setHslError(null);
    }
  };

  const handleHexChange = (value: string) => {
    setHexDraft(value);
    const parsed = parseHexColor(value);
    if (parsed) {
      setHexError(null);
      syncFromRgb(parsed, 'hex');
    } else {
      setHexError('Formato HEX inválido (ex: #6366f1 ou #63f)');
    }
  };

  const handleRgbChange = (value: string) => {
    setRgbDraft(value);
    const parsed = parseRgbInput(value);
    if (parsed) {
      setRgbError(null);
      syncFromRgb(parsed, 'rgb');
    } else {
      setRgbError('Formato RGB inválido (ex: rgb(99, 102, 241) ou 99, 102, 241)');
    }
  };

  const handleHslChange = (value: string) => {
    setHslDraft(value);
    const parsed = parseHslInput(value);
    if (parsed) {
      setHslError(null);
      const nextRgb = hslToRgb(parsed);
      syncFromRgb(nextRgb, 'hsl', parsed);
    } else {
      setHslError('Formato HSL inválido (ex: hsl(239, 84%, 67%))');
    }
  };

  const handleSliderChange = (channel: keyof HslColor, value: number) => {
    const nextHsl: HslColor = {
      ...hslState,
      [channel]: value,
    };
    const nextRgb = hslToRgb(nextHsl);
    syncFromRgb(nextRgb, 'slider', nextHsl);
  };

  const handleCopy = async (target: Exclude<CopyTarget, null>, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 2000);
    } catch {
      // Silencioso caso clipboard não esteja disponível
    }
  };

  const handleFgHexChange = (value: string) => {
    setFgDraft(value);
    const parsed = parseHexColor(value);
    if (parsed) {
      setFgColor(parsed);
      setFgError(null);
    } else {
      setFgError('HEX inválido');
    }
  };

  const handleBgHexChange = (value: string) => {
    setBgDraft(value);
    const parsed = parseHexColor(value);
    if (parsed) {
      setBgColor(parsed);
      setBgError(null);
    } else {
      setBgError('HEX inválido');
    }
  };

  const handleSwapContrastColors = () => {
    setFgColor(bgColor);
    setBgColor(fgColor);
    setFgDraft(bgHex);
    setBgDraft(fgHex);
    setFgError(null);
    setBgError(null);
  };

  const contrastBadges = [
    { label: 'AA Normal (≥ 4.5:1)', passed: contrast.aaNormal },
    { label: 'AA Grande (≥ 3.0:1)', passed: contrast.aaLarge },
    { label: 'AAA Normal (≥ 7.0:1)', passed: contrast.aaaNormal },
    { label: 'AAA Grande (≥ 4.5:1)', passed: contrast.aaaLarge },
  ];

  return (
    <div className="space-y-6">
      {/* Conversor HEX / RGB / HSL */}
      <section className="rounded-2xl border border-ink bg-white p-5 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">
            Conversor de Cores
          </h2>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {canonicalHex} · {canonicalRgb}
          </span>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Amostra e seletor nativo */}
          <div className="flex flex-col gap-3 lg:col-span-4">
            <div
              className="flex h-36 w-full items-end justify-between rounded-xl border border-slate-200 p-3 shadow-inner dark:border-slate-700"
              style={{ backgroundColor: canonicalHex }}
            >
              <span className="rounded-md bg-white/90 px-2 py-1 font-mono text-xs font-semibold text-slate-900 shadow-sm dark:bg-slate-900/90 dark:text-slate-100">
                {canonicalHex}
              </span>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <span className="font-medium">Seletor visual</span>
              <input
                aria-label="Seletor de cor principal"
                type="color"
                value={canonicalHex}
                onChange={(e) => {
                  const parsed = parseHexColor(e.target.value);
                  if (parsed) syncFromRgb(parsed, 'picker');
                }}
                className="h-7 w-12 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </label>
          </div>

          {/* Campos HEX, RGB, HSL + Sliders */}
          <div className="space-y-4 lg:col-span-8">
            <div className="grid gap-3">
              {/* HEX */}
              <div className="space-y-1">
                <label
                  htmlFor="color-hex-input"
                  className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  HEX
                </label>
                <div className="flex gap-2">
                  <input
                    id="color-hex-input"
                    type="text"
                    value={hexDraft}
                    onChange={(e) => handleHexChange(e.target.value)}
                    onBlur={() => {
                      if (hexError) {
                        setHexDraft(canonicalHex);
                        setHexError(null);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy('hex', canonicalHex)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {copiedTarget === 'hex' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
                {hexError ? (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{hexError}</p>
                ) : null}
              </div>

              {/* RGB */}
              <div className="space-y-1">
                <label
                  htmlFor="color-rgb-input"
                  className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  RGB
                </label>
                <div className="flex gap-2">
                  <input
                    id="color-rgb-input"
                    type="text"
                    value={rgbDraft}
                    onChange={(e) => handleRgbChange(e.target.value)}
                    onBlur={() => {
                      if (rgbError) {
                        setRgbDraft(canonicalRgb);
                        setRgbError(null);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy('rgb', canonicalRgb)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {copiedTarget === 'rgb' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
                {rgbError ? (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{rgbError}</p>
                ) : null}
              </div>

              {/* HSL */}
              <div className="space-y-1">
                <label
                  htmlFor="color-hsl-input"
                  className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  HSL
                </label>
                <div className="flex gap-2">
                  <input
                    id="color-hsl-input"
                    type="text"
                    value={hslDraft}
                    onChange={(e) => handleHslChange(e.target.value)}
                    onBlur={() => {
                      if (hslError) {
                        setHslDraft(canonicalHsl);
                        setHslError(null);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy('hsl', canonicalHsl)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {copiedTarget === 'hsl' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
                {hslError ? (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{hslError}</p>
                ) : null}
              </div>
            </div>

            {/* Sliders H / S / L */}
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60 sm:grid-cols-3">
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                  <label htmlFor="hsl-h-slider">Matiz (H)</label>
                  <span className="font-mono">{hslState.h}°</span>
                </div>
                <input
                  id="hsl-h-slider"
                  type="range"
                  min={0}
                  max={359}
                  value={hslState.h}
                  onChange={(e) => handleSliderChange('h', Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                  <label htmlFor="hsl-s-slider">Saturação (S)</label>
                  <span className="font-mono">{hslState.s}%</span>
                </div>
                <input
                  id="hsl-s-slider"
                  type="range"
                  min={0}
                  max={100}
                  value={hslState.s}
                  onChange={(e) => handleSliderChange('s', Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                  <label htmlFor="hsl-l-slider">Luminosidade (L)</label>
                  <span className="font-mono">{hslState.l}%</span>
                </div>
                <input
                  id="hsl-l-slider"
                  type="range"
                  min={0}
                  max={100}
                  value={hslState.l}
                  onChange={(e) => handleSliderChange('l', Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Verificador de Contraste WCAG 2.1 */}
      <section className="rounded-2xl border border-ink bg-white p-5 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">
              Verificador de Contraste WCAG 2.1
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Avalie a legibilidade entre cor do texto e cor de fundo nos níveis AA e AAA.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSwapContrastColors}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Inverter cores
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            {/* Cor do texto */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="wcag-fg-hex"
                  className="text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  Cor do texto (Foreground)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setFgColor(color);
                    setFgDraft(canonicalHex);
                    setFgError(null);
                  }}
                  className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Usar cor acima
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  aria-label="Seletor de cor do texto"
                  type="color"
                  value={fgHex}
                  onChange={(e) => {
                    const parsed = parseHexColor(e.target.value);
                    if (parsed) {
                      setFgColor(parsed);
                      setFgDraft(rgbToHex(parsed));
                      setFgError(null);
                    }
                  }}
                  className="h-9 w-11 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
                />
                <input
                  id="wcag-fg-hex"
                  type="text"
                  value={fgDraft}
                  onChange={(e) => handleFgHexChange(e.target.value)}
                  onBlur={() => {
                    if (fgError) {
                      setFgDraft(fgHex);
                      setFgError(null);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              {fgError ? <p className="text-xs text-rose-600 dark:text-rose-400">{fgError}</p> : null}
            </div>

            {/* Cor de fundo */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="wcag-bg-hex"
                  className="text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  Cor de fundo (Background)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setBgColor(color);
                    setBgDraft(canonicalHex);
                    setBgError(null);
                  }}
                  className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Usar cor acima
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  aria-label="Seletor de cor de fundo do contraste"
                  type="color"
                  value={bgHex}
                  onChange={(e) => {
                    const parsed = parseHexColor(e.target.value);
                    if (parsed) {
                      setBgColor(parsed);
                      setBgDraft(rgbToHex(parsed));
                      setBgError(null);
                    }
                  }}
                  className="h-9 w-11 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
                />
                <input
                  id="wcag-bg-hex"
                  type="text"
                  value={bgDraft}
                  onChange={(e) => handleBgHexChange(e.target.value)}
                  onBlur={() => {
                    if (bgError) {
                      setBgDraft(bgHex);
                      setBgError(null);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              {bgError ? <p className="text-xs text-rose-600 dark:text-rose-400">{bgError}</p> : null}
            </div>
          </div>

          {/* Resultado e Amostra */}
          <div className="space-y-4 lg:col-span-7">
            <div
              className="rounded-xl border border-slate-200 p-5 dark:border-slate-700"
              style={{ color: fgHex, backgroundColor: bgHex }}
            >
              <p className="text-2xl font-bold">Texto grande em destaque (24px negrito)</p>
              <p className="mt-2 text-base">
                Texto normal de leitura (16px). Exemplo de parágrafo para validar nitidez e conforto
                visual diretamente no navegador.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div>
                <span className="block text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Razão de contraste
                </span>
                <span className="font-mono text-3xl font-bold text-slate-900 dark:text-slate-100">
                  {contrast.ratioFormatted}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {contrastBadges.map((badge) => (
                  <div
                    key={badge.label}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                      badge.passed
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
                    }`}
                  >
                    <span>{badge.label}</span>
                    <span className="font-semibold">
                      {badge.passed ? 'Aprovado' : 'Reprovado'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
