import { useEffect, useMemo, useState } from 'react';
import { toDataURL as qrToDataURL, toString as qrToString } from 'qrcode';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, ColorField, DownloadButton, ErrorNote, NumberField, Panel, SelectField, TextField } from '../../components/ui';
import { createCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { parseCsvTable } from '../../utils/csv-ops';
import { downloadAsZip, downloadBlob } from '../../utils/file';
import { pick } from '../../i18n';

interface BulkItem {
  filename: string;
  content: string;
}

function parseBulkLines(raw: string): BulkItem[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  // Se parecer CSV com 2+ colunas, usa col 0 como nome e col 1 como conteúdo.
  if (lines[0].includes(',') || lines[0].includes(';')) {
    const table = parseCsvTable(raw);
    const hasHeader = table.headers.length >= 2 && /nome|name|titulo|id/i.test(table.headers[0]);
    const rows = hasHeader ? table.rows : [table.headers, ...table.rows];
    if (rows.every((r) => r.length >= 2 && r[1].trim() !== '')) {
      return rows.map((r, i) => ({
        filename: (r[0] || `qr-${i + 1}`).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 50) || `qr-${i + 1}`,
        content: r[1].trim(),
      }));
    }
  }

  return lines.map((line, i) => ({
    filename: `qr-${String(i + 1).padStart(3, '0')}`,
    content: line,
  }));
}

async function renderQrPngBlob(
  content: string,
  opts: { size: number; margin: number; fg: string; bg: string; ecl: 'L' | 'M' | 'Q' | 'H'; logo: LoadedImage | null },
): Promise<Blob> {
  const dataUrl = await qrToDataURL(content, {
    width: opts.size,
    margin: opts.margin,
    color: { dark: opts.fg, light: opts.bg },
    errorCorrectionLevel: opts.logo ? 'H' : opts.ecl,
  });

  if (!opts.logo) {
    const bin = atob(dataUrl.split(',')[1] ?? '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: 'image/png' });
  }

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Falha ao desenhar QR.'));
    img.src = dataUrl;
  });

  const canvas = createCanvas(opts.size, opts.size);
  const ctx = get2d(canvas);
  ctx.drawImage(img, 0, 0, opts.size, opts.size);

  const logoSize = Math.round(opts.size * 0.22);
  const pad = Math.round(logoSize * 0.12);
  const box = logoSize + pad * 2;
  const bx = Math.round((opts.size - box) / 2);
  ctx.fillStyle = opts.bg;
  ctx.fillRect(bx, bx, box, box);
  ctx.drawImage(opts.logo.canvas, bx + pad, bx + pad, logoSize, logoSize);

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar PNG.'))), 'image/png');
  });
}

const SAMPLE = `site,https://dudal98.github.io/Local-Toolkit/
contato,mailto:contato@exemplo.com
wifi,WIFI:T:WPA;S:MinhaRede;P:12345678;;`;

const SAMPLE_EN = `site,https://dudal98.github.io/Local-Toolkit/
contact,mailto:contact@example.com
wifi,WIFI:T:WPA;S:MyNetwork;P:12345678;;`;

export default function BulkQrGenerator() {
  const [raw, setRaw] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [format, setFormat] = useState<'png' | 'svg'>('png');
  const [size, setSize] = useState(400);
  const [margin, setMargin] = useState(2);
  const [fg, setFg] = useState('#0f172a');
  const [bg, setBg] = useState('#ffffff');
  const [ecl, setEcl] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [logo, setLogo] = useState<LoadedImage | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(() => parseBulkLines(raw), [raw]);

  useEffect(() => {
    if (!items[0]) {
      setPreviewUrl('');
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const blob = await renderQrPngBlob(items[0].content, { size: 280, margin, fg, bg, ecl, logo });
        const url = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      } catch {
        // Ignora prévia inválida
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [items, margin, fg, bg, ecl, logo]);

  const downloadAll = async () => {
    if (items.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const used = new Set<string>();
      const out: Array<{ name: string; data: Blob | string }> = [];

      for (const it of items) {
        let name = it.filename;
        let n = 2;
        while (used.has(name.toLowerCase())) name = `${it.filename}_${n++}`;
        used.add(name.toLowerCase());

        if (format === 'svg') {
          const svg = await qrToString(it.content, {
            type: 'svg',
            width: size,
            margin,
            color: { dark: fg, light: bg },
            errorCorrectionLevel: logo ? 'H' : ecl,
          });
          out.push({ name: `${name}.svg`, data: svg });
        } else {
          const blob = await renderQrPngBlob(it.content, { size, margin, fg, bg, ecl, logo });
          out.push({ name: `${name}.png`, data: blob });
        }
      }

      if (out.length === 1) {
        const data = out[0].data;
        downloadBlob(typeof data === 'string' ? new Blob([data], { type: 'image/svg+xml' }) : data, out[0].name);
      } else {
        await downloadAsZip(out, 'qrcodes-em-lote.zip');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar QR Codes.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`Lista de conteúdos (${items.length})`}>
          <div className="space-y-3">
            <DropZone accept=".txt,.csv" multiple={false} label="Importar .txt ou .csv (nome,conteudo)" onFiles={async (f) => f[0] && setRaw(await f[0].text())} />
            <TextField label="Um item por linha ou nome,conteudo" value={raw} onChange={setRaw} multiline rows={7} />
          </div>
        </Panel>

        <Panel title="Estilo e logo">
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <ColorField label="Cor dos módulos" value={fg} onChange={setFg} />
              <ColorField label="Cor do fundo" value={bg} onChange={setBg} />
              <NumberField label="Tamanho (px)" value={size} min={128} max={1600} step={32} onChange={(v) => setSize(Math.max(128, Math.min(1600, v)))} />
              <NumberField label="Margem (módulos)" value={margin} min={0} max={10} onChange={(v) => setMargin(Math.max(0, Math.min(10, v)))} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <span className="nb-label mb-1 block">Formato</span>
                <ChipGroup value={format} onChange={setFormat} options={[{ id: 'png', label: 'PNG (aceita logo)' }, { id: 'svg', label: 'SVG vetorial' }]} />
              </div>
              <SelectField
                label="Correção de erro"
                value={logo ? 'H' : ecl}
                onChange={setEcl}
                options={[
                  { id: 'L', label: 'L (7%)' },
                  { id: 'M', label: 'M (15%)' },
                  { id: 'Q', label: 'Q (25%)' },
                  { id: 'H', label: 'H (30%)' },
                ]}
              />
            </div>

            {format === 'png' && (
              <div className="flex flex-wrap items-center gap-2">
                <DropZone accept="image/*" multiple={false} label={logo ? `Logo: ${logo.name}` : 'Logo central opcional (PNG/JPG)'} onFiles={async (f) => f[0] && setLogo(await loadImageToCanvas(f[0]))} />
                {logo && (
                  <ActionButton variant="secondary" onClick={() => setLogo(null)}>
                    Remover logo
                  </ActionButton>
                )}
              </div>
            )}
          </div>
        </Panel>
      </div>

      <ErrorNote message={error} />

      {items.length > 0 && (
        <Panel title="Prévia do primeiro item e download">
          <div className="flex flex-wrap items-center gap-6">
            {previewUrl && <img src={previewUrl} alt="Prévia do QR Code" className="h-44 w-44 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800" />}
            <div className="space-y-2">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Pronto para gerar <strong>{items.length}</strong> QR Code(s) em <strong>{format.toUpperCase()}</strong>.
              </p>
              <DownloadButton onClick={downloadAll} disabled={busy}>
                {busy ? 'Gerando ZIP…' : items.length === 1 ? `Baixar ${format.toUpperCase()}` : `Baixar ${items.length} QR Codes (.zip)`}
              </DownloadButton>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
