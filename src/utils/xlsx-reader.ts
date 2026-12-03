/**
 * Leitor e gerador de planilhas .xlsx (OpenXML) em TypeScript puro usando JSZip.
 */
import JSZip from 'jszip';

export interface XlsxSheet {
  name: string;
  rows: string[][];
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function colIndexToLetters(idx: number): string {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function parseSharedStrings(xml: string): string[] {
  const out: string[] = [];
  for (const si of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const parts: string[] = [];
    for (const t of si[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) {
      parts.push(unescapeXml(t[1]));
    }
    out.push(parts.join(''));
  }
  return out;
}

function parseSheetXml(xml: string, sharedStrings: readonly string[]): string[][] {
  const rowsMap = new Map<number, Map<number, string>>();
  let maxCol = 0;
  let maxRow = -1;

  for (const rowMatch of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rAttr = /\br="(\d+)"/.exec(rowMatch[1]);
    const fallbackRow = maxRow + 1;
    const rowIdx = rAttr ? Number(rAttr[1]) - 1 : fallbackRow;
    if (rowIdx > maxRow) maxRow = rowIdx;

    let rowMap = rowsMap.get(rowIdx);
    if (!rowMap) {
      rowMap = new Map<number, string>();
      rowsMap.set(rowIdx, rowMap);
    }

    let nextCol = 0;
    for (const cMatch of rowMatch[2].matchAll(/<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cMatch[1];
      const body = cMatch[2] ?? '';
      const refMatch = /\br="([A-Z]+)\d+"/.exec(attrs);
      const colIdx = refMatch ? colLettersToIndex(refMatch[1]) : nextCol;
      nextCol = colIdx + 1;
      if (colIdx > maxCol) maxCol = colIdx;

      const typeMatch = /\bt="([^"]+)"/.exec(attrs);
      const type = typeMatch?.[1] ?? 'n';

      let val = '';
      if (type === 'inlineStr') {
        const parts = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1]));
        val = parts.join('');
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);
        const raw = vMatch ? unescapeXml(vMatch[1]) : '';
        if (type === 's') val = sharedStrings[Number(raw)] ?? '';
        else if (type === 'b') val = raw === '1' ? 'TRUE' : 'FALSE';
        else val = raw;
      }
      rowMap.set(colIdx, val);
    }
  }

  if (maxRow < 0) return [];
  const rows: string[][] = [];
  for (let r = 0; r <= maxRow; r++) {
    const rowMap = rowsMap.get(r);
    const arr: string[] = [];
    for (let c = 0; c <= maxCol; c++) {
      arr.push(rowMap?.get(c) ?? '');
    }
    rows.push(arr);
  }
  return rows;
}

/** Lê todas as abas de um arquivo .xlsx em memória. */
export async function readXlsxBytes(bytes: Uint8Array): Promise<XlsxSheet[]> {
  const zip = await JSZip.loadAsync(bytes);
  const ssFile = zip.file('xl/sharedStrings.xml');
  const sharedStrings = ssFile ? parseSharedStrings(await ssFile.async('string')) : [];

  const wbFile = zip.file('xl/workbook.xml');
  const relsFile = zip.file('xl/_rels/workbook.xml.rels');

  const relTargets = new Map<string, string>();
  if (relsFile) {
    const relXml = await relsFile.async('string');
    for (const m of relXml.matchAll(/<Relationship\b([^>]+)\/?>/g)) {
      const id = /\bId="([^"]+)"/.exec(m[1])?.[1];
      const target = /\bTarget="([^"]+)"/.exec(m[1])?.[1];
      if (id && target) {
        relTargets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^xl\//, '')}`);
      }
    }
  }

  const sheets: XlsxSheet[] = [];
  if (wbFile) {
    const wbXml = await wbFile.async('string');
    for (const m of wbXml.matchAll(/<sheet\b([^>]+)\/?>/g)) {
      const name = unescapeXml(/\bname="([^"]+)"/.exec(m[1])?.[1] ?? `Planilha ${sheets.length + 1}`);
      const rId = /\br:id="([^"]+)"/.exec(m[1])?.[1];
      const path = (rId && relTargets.get(rId)) || `xl/worksheets/sheet${sheets.length + 1}.xml`;
      const sheetFile = zip.file(path);
      if (sheetFile) {
        sheets.push({ name, rows: parseSheetXml(await sheetFile.async('string'), sharedStrings) });
      }
    }
  }

  if (sheets.length === 0) {
    const sheetFiles = Object.keys(zip.files)
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort();
    for (let i = 0; i < sheetFiles.length; i++) {
      const f = zip.file(sheetFiles[i]);
      if (f) sheets.push({ name: `Planilha ${i + 1}`, rows: parseSheetXml(await f.async('string'), sharedStrings) });
    }
  }

  if (sheets.length === 0) throw new Error('Nenhuma planilha encontrada no arquivo .xlsx.');
  return sheets;
}

export function sheetToCsv(rows: readonly (readonly string[])[], sep = ','): string {
  return rows
    .map((r) =>
      r
        .map((cell) => {
          const s = cell ?? '';
          return /[",;\n\r]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(sep),
    )
    .join('\r\n');
}

export function sheetToJson(rows: readonly (readonly string[])[]): string {
  if (rows.length === 0) return '[]';
  const headers = rows[0].map((h, i) => h.trim() || `col_${i + 1}`);
  const objs = rows.slice(1).map((r) => {
    const o: Record<string, string> = {};
    for (let i = 0; i < headers.length; i++) o[headers[i]] = r[i] ?? '';
    return o;
  });
  return JSON.stringify(objs, null, 2);
}

/** Gera um arquivo .xlsx válido a partir de uma matriz de linhas. */
export async function buildXlsxBytes(rows: readonly (readonly string[])[], sheetName = 'Dados'): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '</Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>',
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '</Relationships>',
  );
  zip.file(
    'xl/workbook.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets><sheet name="${escapeXml(sheetName.slice(0, 31) || 'Dados')}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  );

  const xmlRows = rows
    .map((row, rIdx) => {
      const cells = row
        .map((val, cIdx) => {
          const ref = `${colIndexToLetters(cIdx)}${rIdx + 1}`;
          const trimmed = (val ?? '').trim();
          if (trimmed !== '' && /^-?\d+(\.\d+)?$/.test(trimmed)) {
            return `<c r="${ref}"><v>${trimmed}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val ?? '')}</t></is></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}">${cells}</row>`;
    })
    .join('');

  zip.file(
    'xl/worksheets/sheet1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${xmlRows}</sheetData></worksheet>`,
  );

  return zip.generateAsync({ type: 'uint8array' });
}
