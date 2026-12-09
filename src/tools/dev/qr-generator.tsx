import { useEffect, useMemo, useState } from 'react';
import { toDataURL as qrToDataURL } from 'qrcode';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Download,
  QrCode,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  DEFAULT_QR_OPTIONS,
  QR_ERROR_CORRECTION_LEVELS,
  generateQrSvg,
  getContrastRatio,
  getRelativeLuminance,
  parseHexColor,
  rgbToHex,
  validateQrOptions,
  type QrErrorCorrectionLevel,
} from '../../utils/dev';
import { downloadBlob } from '../../utils/file';
import { ChipGroup } from '../../components/ui';
import BarcodeView from './barcode-view';
import QrPresetForms from './qr-presets';
import { pick } from '../../i18n';

const ECL_LABELS: Record<QrErrorCorrectionLevel, string> = {
  L: 'L (7%)',
  M: 'M (15%)',
  Q: 'Q (25%)',
  H: 'H (30%)',
};

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function QrView() {
  const [text, setText] = useState(() => pick('https://exemplo.com.br', 'https://example.com'));
  const [ecl, setEcl] = useState<QrErrorCorrectionLevel>(DEFAULT_QR_OPTIONS.errorCorrectionLevel);
  const [size, setSize] = useState<number>(DEFAULT_QR_OPTIONS.width);
  const [margin, setMargin] = useState<number>(DEFAULT_QR_OPTIONS.margin);
  const [darkColor, setDarkColor] = useState<string>(DEFAULT_QR_OPTIONS.darkColor);
  const [lightColor, setLightColor] = useState<string>(DEFAULT_QR_OPTIONS.lightColor);
  const [darkDraft, setDarkDraft] = useState<string>(DEFAULT_QR_OPTIONS.darkColor);
  const [lightDraft, setLightDraft] = useState<string>(DEFAULT_QR_OPTIONS.lightColor);

  const [svg, setSvg] = useState<string>('');
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isExportingPng, setIsExportingPng] = useState<boolean>(false);
  const [copiedSvg, setCopiedSvg] = useState<boolean>(false);

  const byteCount = useMemo(() => new TextEncoder().encode(text).length, [text]);

  const contrastWarning = useMemo(() => {
    const fg = parseHexColor(darkColor);
    const bg = parseHexColor(lightColor);
    if (!fg || !bg) return false;
    const ratio = getContrastRatio(fg, bg);
    const fgLum = getRelativeLuminance(fg);
    const bgLum = getRelativeLuminance(bg);
    return ratio < 3.0 || fgLum >= bgLum;
  }, [darkColor, lightColor]);

  useEffect(() => {
    setActionError(null);
    if (!text.trim()) {
      setSvg('');
      setGenerationError(null);
      setIsGenerating(false);
      return;
    }

    let cancelled = false;
    setIsGenerating(true);

    generateQrSvg(text, {
      errorCorrectionLevel: ecl,
      width: size,
      margin,
      darkColor,
      lightColor,
    })
      .then((result) => {
        if (cancelled) return;
        setSvg(result);
        setGenerationError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setSvg('');
        setGenerationError(err instanceof Error ? err.message : 'Erro ao gerar QR Code.');
      })
      .finally(() => {
        if (!cancelled) {
          setIsGenerating(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [text, ecl, size, margin, darkColor, lightColor]);

  const handleDarkHexChange = (value: string) => {
    setDarkDraft(value);
    const parsed = parseHexColor(value);
    if (parsed) {
      setDarkColor(rgbToHex(parsed));
    }
  };

  const handleLightHexChange = (value: string) => {
    setLightDraft(value);
    const parsed = parseHexColor(value);
    if (parsed) {
      setLightColor(rgbToHex(parsed));
    }
  };

  const handleResetColors = () => {
    setDarkColor(DEFAULT_QR_OPTIONS.darkColor);
    setLightColor(DEFAULT_QR_OPTIONS.lightColor);
    setDarkDraft(DEFAULT_QR_OPTIONS.darkColor);
    setLightDraft(DEFAULT_QR_OPTIONS.lightColor);
  };

  const handleDownloadSvg = () => {
    if (!svg) return;
    setActionError(null);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(blob, 'qrcode.svg');
  };

  const handleDownloadPng = async () => {
    setActionError(null);
    const validation = validateQrOptions(text, {
      errorCorrectionLevel: ecl,
      width: size,
      margin,
      darkColor,
      lightColor,
    });
    if (!validation.valid) {
      setActionError(validation.error);
      return;
    }

    setIsExportingPng(true);
    try {
      const { normalized } = validation;
      const dataUrl = await qrToDataURL(text, {
        type: 'image/png' as const,
        errorCorrectionLevel: normalized.errorCorrectionLevel,
        width: normalized.width,
        margin: normalized.margin,
        color: {
          dark: normalized.darkColor,
          light: normalized.lightColor,
        },
      });
      const blob = dataUrlToBlob(dataUrl);
      downloadBlob(blob, 'qrcode.png');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Falha ao exportar PNG.');
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleCopySvg = async () => {
    if (!svg) return;
    setActionError(null);
    try {
      await navigator.clipboard.writeText(svg);
      setCopiedSvg(true);
      window.setTimeout(() => setCopiedSvg(false), 2000);
    } catch {
      setActionError('Não foi possível copiar o código SVG para a área de transferência.');
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Controles */}
      <div className="space-y-5 rounded-2xl border border-ink bg-white p-5 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none lg:col-span-7">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="qr-text-input"
              className="text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Conteúdo do QR Code
            </label>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {byteCount} {byteCount === 1 ? 'byte' : 'bytes'} UTF-8
            </span>
          </div>
          <textarea
            id="qr-text-input"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Digite um texto, URL, código Wi-Fi ou identificador..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">Exemplos:</span>
            <button
              type="button"
              onClick={() => setText(pick('https://exemplo.com.br', 'https://example.com'))}
              className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              URL exemplo
            </button>
            <button
              type="button"
              onClick={() => setText('WIFI:T:WPA;S:MinhaRede;P:SenhaSegura123;;')}
              className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Wi-Fi
            </button>
            <button
              type="button"
              onClick={() => setText('')}
              className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Limpar
            </button>
          </div>
        </div>

        <QrPresetForms onText={setText} />

        {/* Correção de erro */}
        <div className="space-y-2">
          <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">
            Nível de correção de erro
          </span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {QR_ERROR_CORRECTION_LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={ecl === level}
                onClick={() => setEcl(level)}
                className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  ecl === level
                    ? 'nb-btn nb-on bg-lime text-ink'
                    : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
                }`}
              >
                {ECL_LABELS[level]}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Níveis maiores aumentam a resistência a danos na leitura, porém reduzem a capacidade
            máxima de caracteres.
          </p>
        </div>

        {/* Tamanho e Margem */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="qr-size-range" className="font-medium text-slate-700 dark:text-slate-200">
                Tamanho da imagem
              </label>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {size} × {size} px
              </span>
            </div>
            <input
              id="qr-size-range"
              type="range"
              min={128}
              max={1024}
              step={16}
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="qr-margin-range" className="font-medium text-slate-700 dark:text-slate-200">
                Margem silenciosa
              </label>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {margin} {margin === 1 ? 'módulo' : 'módulos'}
              </span>
            </div>
            <input
              id="qr-margin-range"
              type="range"
              min={0}
              max={12}
              step={1}
              value={margin}
              onChange={(e) => setMargin(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>
        </div>

        {/* Cores */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Cores</span>
            <button
              type="button"
              onClick={handleResetColors}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Resetar cores
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="qr-fg-hex"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cor dos módulos
              </label>
              <div className="flex items-center gap-2">
                <input
                  aria-label="Seletor de cor dos módulos"
                  type="color"
                  value={darkColor}
                  onChange={(e) => {
                    setDarkColor(e.target.value);
                    setDarkDraft(e.target.value);
                  }}
                  className="h-9 w-11 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
                />
                <input
                  id="qr-fg-hex"
                  type="text"
                  value={darkDraft}
                  onChange={(e) => handleDarkHexChange(e.target.value)}
                  onBlur={() => setDarkDraft(darkColor)}
                  placeholder="#000000"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="qr-bg-hex"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cor de fundo
              </label>
              <div className="flex items-center gap-2">
                <input
                  aria-label="Seletor de cor de fundo"
                  type="color"
                  value={lightColor}
                  onChange={(e) => {
                    setLightColor(e.target.value);
                    setLightDraft(e.target.value);
                  }}
                  className="h-9 w-11 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
                />
                <input
                  id="qr-bg-hex"
                  type="text"
                  value={lightDraft}
                  onChange={(e) => handleLightHexChange(e.target.value)}
                  onBlur={() => setLightDraft(lightColor)}
                  placeholder="#ffffff"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {contrastWarning ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Contraste baixo ou cores invertidas podem dificultar a leitura em alguns leitores de
                QR Code.
              </span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Pré-visualização e Exportação */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-ink bg-white p-5 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none lg:col-span-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Pré-visualização
            </h2>
            {isGenerating ? (
              <span className="text-xs text-slate-500 dark:text-slate-400">Gerando...</span>
            ) : null}
          </div>

          <div className="flex min-h-[280px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
            {!text.trim() ? (
              <div className="flex flex-col items-center gap-2 text-center text-slate-400 dark:text-slate-500">
                <QrCode className="h-10 w-10" />
                <p className="text-sm">Digite um conteúdo para gerar o QR Code</p>
              </div>
            ) : generationError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{generationError}</span>
              </div>
            ) : svg ? (
              <div
                className="max-w-full overflow-hidden rounded-lg bg-white p-2 shadow-sm dark:bg-slate-900 [&>svg]:block [&>svg]:h-auto [&>svg]:max-w-full"
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            ) : null}
          </div>
        </div>

        <div className="space-y-2.5">
          {actionError ? (
            <div
              role="alert"
              className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                aria-label="Fechar aviso"
                onClick={() => setActionError(null)}
                className="rounded p-0.5 text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            <button
              type="button"
              disabled={!svg || Boolean(generationError) || isGenerating}
              onClick={handleDownloadSvg}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar SVG
            </button>
            <button
              type="button"
              disabled={!svg || Boolean(generationError) || isGenerating || isExportingPng}
              onClick={handleDownloadPng}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {isExportingPng ? 'Exportando...' : 'Baixar PNG'}
            </button>
            <button
              type="button"
              disabled={!svg || Boolean(generationError) || isGenerating}
              onClick={handleCopySvg}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedSvg ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  SVG copiado!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar SVG
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function QrGenerator() {
  const [mode, setMode] = useState<'qr' | 'barcode'>('qr');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={setMode}
        options={[
          { id: 'qr', label: 'QR Code' },
          { id: 'barcode', label: 'Código de barras (EAN-13, UPC-A, Code 128)' },
        ]}
      />
      {mode === 'qr' ? <QrView /> : <BarcodeView />}
    </div>
  );
}
