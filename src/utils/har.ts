/**
 * Analisador offline de arquivos .har (HTTP Archive) exportados do DevTools.
 */

export interface HarEntrySummary {
  index: number;
  method: string;
  url: string;
  host: string;
  path: string;
  status: number;
  mime: string;
  timeMs: number;
  sizeBytes: number;
  headers: Array<{ name: string; value: string }>;
  requestHeaders: Array<{ name: string; value: string }>;
  postText?: string;
}

export interface HarReport {
  totalRequests: number;
  totalBytes: number;
  totalTimeMs: number;
  errorCount: number;
  byStatus: Record<string, number>;
  entries: HarEntrySummary[];
}

export function parseHar(jsonText: string): HarReport {
  const data = JSON.parse(jsonText) as {
    log?: {
      entries?: Array<{
        time?: number;
        request?: {
          method?: string;
          url?: string;
          headers?: Array<{ name: string; value: string }>;
          postData?: { text?: string };
        };
        response?: {
          status?: number;
          headers?: Array<{ name: string; value: string }>;
          content?: { size?: number; mimeType?: string };
          bodySize?: number;
        };
      }>;
    };
  };

  const rawEntries = data?.log?.entries;
  if (!Array.isArray(rawEntries)) throw new Error('Arquivo .har inválido (campo log.entries ausente).');

  let totalBytes = 0;
  let totalTimeMs = 0;
  let errorCount = 0;
  const byStatus: Record<string, number> = {};

  const entries: HarEntrySummary[] = rawEntries.map((e, index) => {
    const url = e.request?.url ?? '';
    let host = '';
    let path = url;
    try {
      const u = new URL(url);
      host = u.host;
      path = u.pathname + u.search;
    } catch {
      // Mantém url original
    }

    const status = e.response?.status ?? 0;
    const group = status >= 500 ? '5xx' : status >= 400 ? '4xx' : status >= 300 ? '3xx' : status >= 200 ? '2xx' : 'Outro';
    byStatus[group] = (byStatus[group] ?? 0) + 1;
    if (status >= 400 || status === 0) errorCount++;

    const sizeBytes = Math.max(0, e.response?.content?.size ?? e.response?.bodySize ?? 0);
    const timeMs = Math.max(0, Math.round(e.time ?? 0));
    totalBytes += sizeBytes;
    totalTimeMs += timeMs;

    return {
      index: index + 1,
      method: e.request?.method ?? 'GET',
      url,
      host,
      path,
      status,
      mime: (e.response?.content?.mimeType ?? '').split(';')[0] || '—',
      timeMs,
      sizeBytes,
      headers: e.response?.headers ?? [],
      requestHeaders: e.request?.headers ?? [],
      postText: e.request?.postData?.text,
    };
  });

  return {
    totalRequests: entries.length,
    totalBytes,
    totalTimeMs,
    errorCount,
    byStatus,
    entries,
  };
}
