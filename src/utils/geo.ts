/**
 * Parser, métricas geodésicas (Haversine, elevação, bbox) e conversor entre
 * GeoJSON, GPX, KML e CSV em TypeScript puro.
 */

export interface GeoPoint {
  lat: number;
  lon: number;
  ele?: number;
  name?: string;
}

export interface GeoTrack {
  name?: string;
  closed?: boolean;
  points: GeoPoint[];
}

export interface GeoData {
  tracks: GeoTrack[];
  waypoints: GeoPoint[];
}

export interface GeoStats {
  trackCount: number;
  waypointCount: number;
  totalPoints: number;
  distanceKm: number;
  elevationGainM: number | null;
  minEleM: number | null;
  maxEleM: number | null;
  bbox: { minLat: number; maxLat: number; minLon: number; maxLon: number } | null;
}

const R_EARTH_KM = 6371;
const toRad = (deg: number) => (deg * Math.PI) / 180;

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLon / 2);
  const h = s1 * s1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * s2 * s2;
  return 2 * R_EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function parseGeoInput(raw: string): GeoData {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('Cole ou abra um arquivo GeoJSON, GPX ou KML.');

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return parseGeoJson(trimmed);
  }
  if (/<gpx[\s>]/i.test(trimmed)) {
    return parseGpx(trimmed);
  }
  if (/<kml[\s>]/i.test(trimmed)) {
    return parseKml(trimmed);
  }
  throw new Error('Formato não reconhecido (esperado GeoJSON, GPX ou KML).');
}

function coordToPoint(c: unknown, name?: string): GeoPoint | null {
  if (!Array.isArray(c) || c.length < 2) return null;
  const lon = Number(c[0]);
  const lat = Number(c[1]);
  const ele = c.length >= 3 && Number.isFinite(Number(c[2])) ? Number(c[2]) : undefined;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon, ele, name };
}

export function parseGeoJson(text: string): GeoData {
  const obj = JSON.parse(text) as {
    type?: string;
    features?: Array<{ geometry?: { type?: string; coordinates?: unknown }; properties?: { name?: string } }>;
    geometry?: { type?: string; coordinates?: unknown };
    coordinates?: unknown;
    properties?: { name?: string };
  };

  const tracks: GeoTrack[] = [];
  const waypoints: GeoPoint[] = [];

  const handleGeom = (geom: { type?: string; coordinates?: unknown } | undefined, name?: string) => {
    if (!geom) return;
    if (geom.type === 'Point') {
      const pt = coordToPoint(geom.coordinates, name);
      if (pt) waypoints.push(pt);
    } else if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
      const pts = geom.coordinates.map((c) => coordToPoint(c)).filter((p): p is GeoPoint => !!p);
      if (pts.length) tracks.push({ name, points: pts });
    } else if (geom.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
      for (const line of geom.coordinates) {
        if (Array.isArray(line)) {
          const pts = line.map((c) => coordToPoint(c)).filter((p): p is GeoPoint => !!p);
          if (pts.length) tracks.push({ name, points: pts });
        }
      }
    } else if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      const outer = geom.coordinates[0];
      if (Array.isArray(outer)) {
        const pts = outer.map((c) => coordToPoint(c)).filter((p): p is GeoPoint => !!p);
        if (pts.length) tracks.push({ name, closed: true, points: pts });
      }
    }
  };

  if (obj.type === 'FeatureCollection' && Array.isArray(obj.features)) {
    for (const f of obj.features) handleGeom(f.geometry, f.properties?.name);
  } else if (obj.type === 'Feature') {
    handleGeom(obj.geometry, obj.properties?.name);
  } else {
    handleGeom(obj);
  }

  return { tracks, waypoints };
}

function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`${name}=["']([^"']+)["']`, 'i').exec(tag);
  return m?.[1];
}

function innerTag(block: string, tag: string): string | undefined {
  const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(block);
  return m?.[1]?.trim();
}

export function parseGpx(xml: string): GeoData {
  const tracks: GeoTrack[] = [];
  const waypoints: GeoPoint[] = [];

  for (const m of xml.matchAll(/<wpt\b([^>]*)>([\s\S]*?)<\/wpt>/gi)) {
    const lat = Number(attr(m[1], 'lat'));
    const lon = Number(attr(m[1], 'lon'));
    const eleStr = innerTag(m[2], 'ele');
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      waypoints.push({ lat, lon, ele: eleStr ? Number(eleStr) : undefined, name: innerTag(m[2], 'name') });
    }
  }

  for (const seg of xml.matchAll(/<(trkseg|rte)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const pts: GeoPoint[] = [];
    for (const pt of seg[2].matchAll(/<(trkpt|rtept)\b([^>]*)(?:\/>|>([\s\S]*?)<\/\1>)/gi)) {
      const lat = Number(attr(pt[2], 'lat'));
      const lon = Number(attr(pt[2], 'lon'));
      const eleStr = pt[3] ? innerTag(pt[3], 'ele') : undefined;
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        pts.push({ lat, lon, ele: eleStr !== undefined ? Number(eleStr) : undefined });
      }
    }
    if (pts.length) tracks.push({ points: pts });
  }

  return { tracks, waypoints };
}

export function parseKml(xml: string): GeoData {
  const tracks: GeoTrack[] = [];
  const waypoints: GeoPoint[] = [];

  for (const pm of xml.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi)) {
    const body = pm[1];
    const name = innerTag(body, 'name');
    const coordsRaw = innerTag(body, 'coordinates');
    if (!coordsRaw) continue;
    const pts = coordsRaw
      .trim()
      .split(/\s+/)
      .map((token): GeoPoint | null => {
        const [lon, lat, ele] = token.split(',').map(Number);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        return { lat, lon, ele: Number.isFinite(ele) ? ele : undefined, name };
      })
      .filter((p): p is GeoPoint => !!p);

    if (pts.length === 1 && /<Point\b/i.test(body)) waypoints.push(pts[0]);
    else if (pts.length) tracks.push({ name, closed: /<Polygon\b/i.test(body), points: pts });
  }

  return { tracks, waypoints };
}

export function computeGeoStats(data: GeoData): GeoStats {
  let distanceKm = 0;
  let elevationGainM = 0;
  let hasEle = false;
  let minEle = Infinity;
  let maxEle = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  let totalPoints = data.waypoints.length;

  const visit = (p: GeoPoint) => {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
    if (p.ele !== undefined && Number.isFinite(p.ele)) {
      hasEle = true;
      if (p.ele < minEle) minEle = p.ele;
      if (p.ele > maxEle) maxEle = p.ele;
    }
  };

  for (const w of data.waypoints) visit(w);

  for (const tr of data.tracks) {
    totalPoints += tr.points.length;
    for (let i = 0; i < tr.points.length; i++) {
      const cur = tr.points[i];
      visit(cur);
      if (i > 0) {
        const prev = tr.points[i - 1];
        distanceKm += haversineKm(prev, cur);
        if (cur.ele !== undefined && prev.ele !== undefined && cur.ele > prev.ele) {
          elevationGainM += cur.ele - prev.ele;
        }
      }
    }
  }

  return {
    trackCount: data.tracks.length,
    waypointCount: data.waypoints.length,
    totalPoints,
    distanceKm: Math.round(distanceKm * 100) / 100,
    elevationGainM: hasEle ? Math.round(elevationGainM) : null,
    minEleM: hasEle ? Math.round(minEle) : null,
    maxEleM: hasEle ? Math.round(maxEle) : null,
    bbox: Number.isFinite(minLat) ? { minLat, maxLat, minLon, maxLon } : null,
  };
}

export function toGeoJson(data: GeoData): string {
  const features = [
    ...data.waypoints.map((w) => ({
      type: 'Feature',
      properties: w.name ? { name: w.name } : {},
      geometry: { type: 'Point', coordinates: w.ele !== undefined ? [w.lon, w.lat, w.ele] : [w.lon, w.lat] },
    })),
    ...data.tracks.map((t) => ({
      type: 'Feature',
      properties: t.name ? { name: t.name } : {},
      geometry: {
        type: 'LineString',
        coordinates: t.points.map((p) => (p.ele !== undefined ? [p.lon, p.lat, p.ele] : [p.lon, p.lat])),
      },
    })),
  ];
  return JSON.stringify({ type: 'FeatureCollection', features }, null, 2);
}

export function toGpx(data: GeoData): string {
  const wpts = data.waypoints
    .map((w) => `  <wpt lat="${w.lat}" lon="${w.lon}">${w.ele !== undefined ? `<ele>${w.ele}</ele>` : ''}${w.name ? `<name>${w.name}</name>` : ''}</wpt>`)
    .join('\n');
  const trks = data.tracks
    .map(
      (t) =>
        `  <trk>${t.name ? `<name>${t.name}</name>` : ''}<trkseg>\n${t.points
          .map((p) => `    <trkpt lat="${p.lat}" lon="${p.lon}">${p.ele !== undefined ? `<ele>${p.ele}</ele>` : ''}</trkpt>`)
          .join('\n')}\n  </trkseg></trk>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Local Toolkit">\n${[wpts, trks].filter(Boolean).join('\n')}\n</gpx>\n`;
}

export function toGeoCsv(data: GeoData): string {
  const rows = ['tipo,nome,lat,lon,elevacao'];
  for (const w of data.waypoints) rows.push(`ponto,"${(w.name ?? '').replace(/"/g, '""')}",${w.lat},${w.lon},${w.ele ?? ''}`);
  for (const t of data.tracks) {
    for (const p of t.points) rows.push(`trilha,"${(t.name ?? '').replace(/"/g, '""')}",${p.lat},${p.lon},${p.ele ?? ''}`);
  }
  return rows.join('\n');
}
