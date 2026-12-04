import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ChipGroup, CodeBlock, DownloadButton, ErrorNote, Panel, TextField, downloadTextFile } from '../../components/ui';
import { computeGeoStats, parseGeoInput, toGeoCsv, toGeoJson, toGpx } from '../../utils/geo';
import { locale } from '../../i18n';

const SAMPLE_GEOJSON = JSON.stringify(
  {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Parque Ibirapuera (volta)' },
        geometry: {
          type: 'LineString',
          coordinates: [
            [-46.6576, -23.5874, 760],
            [-46.6608, -23.5842, 765],
            [-46.6552, -23.5825, 762],
            [-46.6531, -23.5878, 758],
            [-46.6576, -23.5874, 760],
          ],
        },
      },
    ],
  },
  null,
  2,
);

type OutFmt = 'geojson' | 'gpx' | 'csv';

export default function GeoViewer() {
  const [input, setInput] = useState(SAMPLE_GEOJSON);
  const [outFmt, setOutFmt] = useState<OutFmt>('gpx');
  const [fileError, setFileError] = useState<string | null>(null);

  const parsed = useMemo(() => {
    if (!input.trim()) return { data: null, error: null as string | null };
    try {
      return { data: parseGeoInput(input), error: null as string | null };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Dados geográficos inválidos.' };
    }
  }, [input]);

  const stats = useMemo(() => (parsed.data ? computeGeoStats(parsed.data) : null), [parsed.data]);

  const output = useMemo(() => {
    if (!parsed.data) return '';
    if (outFmt === 'geojson') return toGeoJson(parsed.data);
    if (outFmt === 'gpx') return toGpx(parsed.data);
    return toGeoCsv(parsed.data);
  }, [parsed.data, outFmt]);

  const handleFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFileError(null);
    try {
      setInput(await f.text());
    } catch {
      setFileError('Não foi possível ler o arquivo.');
    }
  };

  // Projeção simples equiretangular para desenhar o traçado em SVG offline.
  const svgPaths = useMemo(() => {
    if (!parsed.data || !stats?.bbox) return null;
    const { minLat, maxLat, minLon, maxLon } = stats.bbox;
    const W = 500;
    const H = 260;
    const pad = 20;
    const spanLon = maxLon - minLon || 0.001;
    const spanLat = maxLat - minLat || 0.001;
    const proj = (lat: number, lon: number) => ({
      x: pad + ((lon - minLon) / spanLon) * (W - pad * 2),
      y: H - pad - ((lat - minLat) / spanLat) * (H - pad * 2),
    });
    return {
      W,
      H,
      lines: parsed.data.tracks.map((t) =>
        t.points
          .map((p, i) => {
            const { x, y } = proj(p.lat, p.lon);
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' '),
      ),
      dots: parsed.data.waypoints.map((w) => proj(w.lat, w.lon)),
    };
  }, [parsed.data, stats]);

  return (
    <div className="space-y-4">
      <DropZone accept=".geojson,.json,.gpx,.kml" multiple={false} label="Arraste um arquivo GeoJSON, GPX ou KML" onFiles={handleFiles} />
      <ErrorNote message={fileError ?? parsed.error} />

      <Panel title="Entrada (GeoJSON, GPX ou KML)">
        <TextField label="Conteúdo" value={input} onChange={setInput} multiline rows={7} />
      </Panel>

      {stats && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Traçado (offline)">
              {svgPaths && (
                <svg viewBox={`0 0 ${svgPaths.W} ${svgPaths.H}`} className="h-64 w-full rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-800">
                  {svgPaths.lines.map((d, i) => (
                    <path key={i} d={d} fill="none" stroke="#8fd13f" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  ))}
                  {svgPaths.dots.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r="4.5" fill="#f97316" stroke="#ffffff" strokeWidth="1.5" />
                  ))}
                </svg>
              )}
            </Panel>

            <Panel title="Métricas">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                  <dt className="text-xs text-slate-500">Distância total</dt>
                  <dd className="font-semibold tabular-nums">{stats.distanceKm.toLocaleString(locale())} km</dd>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                  <dt className="text-xs text-slate-500">Trilhas / Pontos</dt>
                  <dd className="font-semibold tabular-nums">
                    {stats.trackCount} trilha(s) · {stats.totalPoints} pts
                  </dd>
                </div>
                {stats.elevationGainM !== null && (
                  <>
                    <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                      <dt className="text-xs text-slate-500">Ganho de elevação</dt>
                      <dd className="font-semibold tabular-nums">+{stats.elevationGainM} m</dd>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                      <dt className="text-xs text-slate-500">Altitude mín / máx</dt>
                      <dd className="font-semibold tabular-nums">
                        {stats.minEleM} m / {stats.maxEleM} m
                      </dd>
                    </div>
                  </>
                )}
              </dl>
            </Panel>
          </div>

          <Panel title="Converter para">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ChipGroup
                  value={outFmt}
                  onChange={setOutFmt}
                  options={[
                    { id: 'geojson', label: 'GeoJSON' },
                    { id: 'gpx', label: 'GPX' },
                    { id: 'csv', label: 'CSV' },
                  ]}
                />
                <DownloadButton onClick={() => downloadTextFile(output, `mapa.${outFmt}`, outFmt === 'csv' ? 'text/csv' : 'text/plain')}>
                  Baixar .{outFmt}
                </DownloadButton>
              </div>
              <CodeBlock code={output} label={outFmt.toUpperCase()} />
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
