import { useMemo, useState } from 'react';
import { ChipGroup, DownloadButton, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d } from '../../utils/canvas';
import { CHART_PALETTES, buildChartSvg, parseChartCsv, type ChartType } from '../../utils/chart-svg';
import { downloadBlob } from '../../utils/file';
import { pick } from '../../i18n';

const SAMPLE_DATA = `Mês,Vendas
Jan,120
Fev,185
Mar,150
Abr,240
Mai,310
Jun,275`;

const SAMPLE_DATA_EN = `Month,Sales
Jan,120
Feb,185
Mar,150
Apr,240
May,310
Jun,275`;

export default function ChartMaker() {
  const [raw, setRaw] = useState(() => pick(SAMPLE_DATA, SAMPLE_DATA_EN));
  const [type, setType] = useState<ChartType>('bar');
  const [title, setTitle] = useState(() => pick('Vendas por mês', 'Sales by month'));
  const [paletteId, setPaletteId] = useState('vibrant');

  const series = useMemo(() => parseChartCsv(raw), [raw]);
  const svg = useMemo(() => buildChartSvg(series, { type, title, palette: CHART_PALETTES[paletteId] ?? CHART_PALETTES.vibrant }), [series, type, title, paletteId]);

  const downloadPng = async () => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Falha ao rasterizar SVG.'));
        img.src = url;
      });
      const canvas = createCanvas(1360, 760);
      get2d(canvas).drawImage(img, 0, 0, 1360, 760);
      downloadBlob(await canvasToBlob(canvas, 'image/png'), 'grafico.png');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Dados (rótulo, valor)">
          <TextField label="Cole os dados em CSV ou separados por ponto e vírgula" value={raw} onChange={setRaw} multiline rows={8} />
        </Panel>
        <Panel title="Aparência">
          <div className="space-y-3">
            <div>
              <span className="nb-label mb-1 block">Tipo de gráfico</span>
              <ChipGroup
                value={type}
                onChange={setType}
                options={[
                  { id: 'bar', label: 'Barras' },
                  { id: 'line', label: 'Linhas' },
                  { id: 'area', label: 'Área' },
                  { id: 'pie', label: 'Pizza' },
                ]}
              />
            </div>
            <TextField label="Título do gráfico" value={title} onChange={setTitle} />
            <SelectField
              label="Paleta de cores"
              value={paletteId}
              onChange={setPaletteId}
              options={[
                { id: 'vibrant', label: 'Vibrante' },
                { id: 'lime', label: 'Local Toolkit (Lima & Tinta)' },
                { id: 'ocean', label: 'Oceano' },
                { id: 'warm', label: 'Cores quentes' },
              ]}
            />
          </div>
        </Panel>
      </div>

      <Panel title={`Prévia (${series.labels.length} itens)`}>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="mt-4 flex flex-wrap gap-2">
          <DownloadButton onClick={() => downloadTextFile(svg, 'grafico.svg', 'image/svg+xml')}>Baixar SVG</DownloadButton>
          <DownloadButton onClick={downloadPng}>Baixar PNG (2×)</DownloadButton>
        </div>
      </Panel>
    </div>
  );
}
