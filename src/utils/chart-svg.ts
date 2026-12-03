/**
 * Gerador de gráficos vetoriais (Barras, Linhas, Área e Pizza) em SVG puro.
 */

export type ChartType = 'bar' | 'line' | 'area' | 'pie';

export interface ChartSeries {
  labels: string[];
  values: number[];
}

export const CHART_PALETTES: Record<string, readonly string[]> = {
  vibrant: ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#e11d48', '#0891b2', '#ca8a04'],
  lime: ['#8fd13f', '#0f172a', '#22c55e', '#475569', '#84cc16', '#334155'],
  ocean: ['#0284c7', '#0ea5e9', '#38bdf8', '#0369a1', '#075985', '#7dd3fc'],
  warm: ['#dc2626', '#ea580c', '#d97706', '#ca8a04', '#f97316', '#ef4444'],
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function parseChartCsv(text: string): ChartSeries {
  const labels: string[] = [];
  const values: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const sep = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',';
    const parts = line.split(sep).map((s) => s.trim());
    if (parts.length < 2) continue;
    const num = Number(parts[1].replace(',', '.'));
    if (!Number.isFinite(num)) continue; // Pula cabeçalho textual
    labels.push(parts[0]);
    values.push(num);
  }
  return { labels, values };
}

export function buildChartSvg(
  series: ChartSeries,
  opts: { type: ChartType; title: string; palette: readonly string[] },
): string {
  const W = 680;
  const H = 380;
  const colors = opts.palette.length ? opts.palette : CHART_PALETTES.vibrant;
  const { labels, values } = series;

  if (labels.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#ffffff"/></svg>`;
  }

  const titleEl = opts.title.trim()
    ? `<text x="${W / 2}" y="28" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#0f172a">${esc(opts.title.trim())}</text>`
    : '';

  if (opts.type === 'pie') {
    const total = values.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    const cx = 210;
    const cy = 205;
    const r = 130;
    let angle = -Math.PI / 2;
    const slices: string[] = [];
    const legend: string[] = [];

    for (let i = 0; i < values.length; i++) {
      const v = Math.max(0, values[i]);
      const frac = v / total;
      const next = angle + frac * Math.PI * 2;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      const x2 = cx + r * Math.cos(next);
      const y2 = cy + r * Math.sin(next);
      const large = frac > 0.5 ? 1 : 0;
      const color = colors[i % colors.length];
      if (frac >= 0.9999) {
        slices.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`);
      } else {
        slices.push(`<path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${color}" stroke="#ffffff" stroke-width="2"/>`);
      }
      const ly = 72 + i * 24;
      if (ly < H - 16) {
        legend.push(`<rect x="390" y="${ly}" width="14" height="14" rx="3" fill="${color}"/>`);
        legend.push(`<text x="412" y="${ly + 11}" font-family="system-ui, sans-serif" font-size="12" fill="#334155">${esc(labels[i])} (${Math.round(frac * 100)}%)</text>`);
      }
      angle = next;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#ffffff"/>${titleEl}${slices.join('')}${legend.join('')}</svg>`;
  }

  const m = { top: opts.title.trim() ? 52 : 28, right: 28, bottom: 56, left: 64 };
  const pw = W - m.left - m.right;
  const ph = H - m.top - m.bottom;
  const maxVal = Math.max(1, ...values);
  const gridLines: string[] = [];

  for (let i = 0; i <= 4; i++) {
    const y = m.top + (ph * i) / 4;
    const val = Math.round(maxVal * (1 - i / 4) * 100) / 100;
    gridLines.push(`<line x1="${m.left}" y1="${y}" x2="${W - m.right}" y2="${y}" stroke="#e2e8f0" stroke-width="1"/>`);
    gridLines.push(`<text x="${m.left - 8}" y="${y + 4}" text-anchor="end" font-family="system-ui, sans-serif" font-size="11" fill="#64748b">${val}</text>`);
  }

  const shapes: string[] = [];
  if (opts.type === 'bar') {
    const step = pw / values.length;
    const bw = Math.max(8, step * 0.62);
    for (let i = 0; i < values.length; i++) {
      const h = (Math.max(0, values[i]) / maxVal) * ph;
      const x = m.left + i * step + (step - bw) / 2;
      const y = m.top + ph - h;
      const color = colors[i % colors.length];
      shapes.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${color}"/>`);
      shapes.push(`<text x="${(x + bw / 2).toFixed(1)}" y="${H - m.bottom + 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#334155">${esc(labels[i])}</text>`);
    }
  } else {
    const pts = values.map((v, i) => {
      const x = values.length === 1 ? m.left + pw / 2 : m.left + (i * pw) / (values.length - 1);
      const y = m.top + ph - (Math.max(0, v) / maxVal) * ph;
      return { x, y };
    });
    const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const mainColor = colors[0];
    if (opts.type === 'area' && pts.length > 0) {
      const areaD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${m.top + ph} L${pts[0].x.toFixed(1)},${m.top + ph} Z`;
      shapes.push(`<path d="${areaD}" fill="${mainColor}" fill-opacity="0.22"/>`);
    }
    shapes.push(`<path d="${lineD}" fill="none" stroke="${mainColor}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`);
    for (let i = 0; i < pts.length; i++) {
      shapes.push(`<circle cx="${pts[i].x.toFixed(1)}" cy="${pts[i].y.toFixed(1)}" r="4.5" fill="${mainColor}" stroke="#ffffff" stroke-width="1.5"/>`);
      shapes.push(`<text x="${pts[i].x.toFixed(1)}" y="${H - m.bottom + 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#334155">${esc(labels[i])}</text>`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#ffffff"/>${titleEl}${gridLines.join('')}${shapes.join('')}</svg>`;
}
