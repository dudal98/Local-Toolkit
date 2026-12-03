import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  sortObjectKeys,
  validateJson,
  validateYaml,
  formatJson,
  minifyJson,
  jsonToYaml,
  yamlToJson,
  formatYaml,
  detectCsvDelimiter,
  parseCsv,
  csvToJson,
  jsonToCsv,
  stripDataUrlPrefix,
  bytesToBase64,
  base64ToBytes,
  encodeBase64Utf8,
  decodeBase64Utf8,
  encodeUrlValue,
  decodeUrlValue,
  bufferToHex,
  isWebCryptoAvailable,
  computeHash,
  computeAllHashes,
  compareChecksums,
  findMatchingAlgorithm,
  summarizeDiff,
  computeTextDiff,
  formatUnifiedPatch,
} from './data';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ============================================================================
// JSON & YAML
// ============================================================================

describe('JSON & YAML helpers', () => {
  it('formatJson formats with 2 and 4 spaces and preserves array order when sortKeys is true', () => {
    const raw = '{"z":1,"a":{"d":4,"c":3},"arr":[{"b":2,"a":1},3]}';
    expect(formatJson(raw, 2)).toBe(
      '{\n  "z": 1,\n  "a": {\n    "d": 4,\n    "c": 3\n  },\n  "arr": [\n    {\n      "b": 2,\n      "a": 1\n    },\n    3\n  ]\n}',
    );

    const formatted4 = formatJson(raw, 4, true);
    expect(formatted4).toContain('    "a": {');
    const parsed = JSON.parse(formatted4) as { arr: Array<Record<string, number> | number> };
    expect(Object.keys(parsed)).toEqual(['a', 'arr', 'z']);
    expect(Object.keys(parsed.arr[0] as Record<string, number>)).toEqual(['a', 'b']);
    expect(parsed.arr[1]).toBe(3);
  });

  it('formatJson throws on empty or invalid JSON', () => {
    expect(() => formatJson('   ')).toThrow('Entrada JSON vazia.');
    expect(() => formatJson('{invalid}')).toThrow();
  });

  it('minifyJson removes whitespace and supports sortKeys', () => {
    expect(minifyJson('{\n  "b": 2,\n  "a": 1\n}', true)).toBe('{"a":1,"b":2}');
    expect(() => minifyJson('')).toThrow('Entrada JSON vazia.');
    expect(() => minifyJson('{bad')).toThrow();
  });

  it('validateJson reports valid JSON and extracts 1-indexed line/column for invalid JSON', () => {
    expect(validateJson('{"ok": true}')).toEqual({ valid: true, format: 'json' });
    expect(validateJson('   ')).toEqual({
      valid: false,
      format: 'json',
      error: 'Entrada JSON vazia.',
    });

    const invalid = validateJson('{\n  "a": 1,\n}');
    expect(invalid.valid).toBe(false);
    expect(invalid.format).toBe('json');
    expect(invalid.error).toBeTruthy();
    expect(invalid.line).toBe(3);
    expect(invalid.column).toBe(1);
  });

  it('jsonToYaml and yamlToJson round-trip nested objects, arrays, primitives, and long lines without wrapping', () => {
    const longText = 'palavra '.repeat(25).trim();
    const obj = {
      zKey: true,
      aKey: 42,
      nested: { items: ['um', 'dois'], texto: longText },
    };

    const yaml = jsonToYaml(JSON.stringify(obj), 2, true);
    expect(yaml).not.toContain('\n  texto: >');
    expect(yaml).toContain(longText);
    expect(yaml.indexOf('aKey:')).toBeLessThan(yaml.indexOf('nested:'));

    const roundTrip = yamlToJson(yaml, { indent: 2 });
    expect(JSON.parse(roundTrip)).toEqual(sortObjectKeys(obj));
  });

  it('validateYaml and yamlToJson handle syntax errors with 1-indexed coordinates and multi-doc YAML', () => {
    const badYaml = 'a: [1, 2\nb: 3';
    const res = validateYaml(badYaml);
    expect(res.valid).toBe(false);
    expect(res.format).toBe('yaml');
    expect(res.line).toBeGreaterThanOrEqual(1);
    expect(res.column).toBeGreaterThanOrEqual(1);
    expect(res.error).toBeTruthy();

    const multiDoc = 'a: 1\n---\nb: 2';
    expect(validateYaml(multiDoc, false).valid).toBe(false);
    expect(validateYaml(multiDoc, true)).toEqual({ valid: true, format: 'yaml' });
    expect(() => yamlToJson(multiDoc, { allowMultiDoc: false })).toThrow(/múltiplos documentos/i);
    expect(JSON.parse(yamlToJson(multiDoc, { allowMultiDoc: true }))).toEqual([{ a: 1 }, { b: 2 }]);

    expect(validateYaml('  \n ')).toEqual({
      valid: false,
      format: 'yaml',
      error: 'Entrada YAML vazia.',
    });
    expect(() => yamlToJson('')).toThrow('Entrada YAML vazia.');
  });

  it('formatYaml normalizes indentation, sorts keys, and supports multi-doc', () => {
    const formatted = formatYaml('b: 2\na:\n    z: 1\n    x: 0', { indent: 2, sortKeys: true });
    expect(formatted).toBe('a:\n  x: 0\n  z: 1\nb: 2');

    const multiFormatted = formatYaml('b: 1\na: 2\n---\nd: 3\nc: 4', {
      allowMultiDoc: true,
      sortKeys: true,
    });
    expect(multiFormatted).toBe('a: 2\nb: 1\n---\nc: 4\nd: 3');
  });

  it('preserves __proto__ key without prototype mutation when sorting JSON keys', () => {
    const raw = '{"__proto__":{"polluted":true},"b":1,"a":2}';
    const formatted = formatJson(raw, 2, true);
    const parsed = JSON.parse(formatted) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual(['__proto__', 'a', 'b']);
    expect(parsed['__proto__']).toEqual({ polluted: true });
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('handles circular YAML anchors cleanly without RangeError/TypeError and allows shared acyclic anchors', () => {
    const circularYaml = 'a: &ref\n  self: *ref';
    for (const sortKeys of [false, true]) {
      try {
        yamlToJson(circularYaml, { sortKeys });
        expect.unreachable('Expected yamlToJson to throw on circular YAML');
      } catch (err: unknown) {
        expect(err).toBeInstanceOf(Error);
        expect(err).not.toBeInstanceOf(RangeError);
        expect(err).not.toBeInstanceOf(TypeError);
        expect((err as Error).message).toMatch(/circular/i);
      }

      try {
        formatYaml(circularYaml, { sortKeys });
        expect.unreachable('Expected formatYaml to throw on circular YAML');
      } catch (err: unknown) {
        expect(err).toBeInstanceOf(Error);
        expect(err).not.toBeInstanceOf(RangeError);
        expect((err as Error).message).toMatch(/circular/i);
      }
    }

    const cyclicObj: Record<string, unknown> = {};
    cyclicObj.self = cyclicObj;
    expect(() => sortObjectKeys(cyclicObj)).toThrow(/circular/i);

    const sharedAcyclicYaml = 'shared: &ref\n  z: 2\n  a: 1\nx: *ref\ny: *ref';
    const converted = JSON.parse(yamlToJson(sharedAcyclicYaml, { sortKeys: true })) as Record<
      string,
      unknown
    >;
    expect(converted).toEqual({
      shared: { a: 1, z: 2 },
      x: { a: 1, z: 2 },
      y: { a: 1, z: 2 },
    });
  });
});

// ============================================================================
// CSV <-> JSON (RFC-4180)
// ============================================================================

describe('RFC-4180 CSV helpers', () => {
  it('detectCsvDelimiter identifies comma, semicolon, and tab outside quotes', () => {
    expect(detectCsvDelimiter('nome;idade;cidade\nAna;30;SP\n')).toBe(';');
    expect(detectCsvDelimiter('nome\tidade\tcidade\nAna\t30\tSP\n')).toBe('\t');
    expect(detectCsvDelimiter('"a;b",c,d\n"1;2",3,4\n')).toBe(',');
    expect(detectCsvDelimiter('')).toBe(',');
  });

  it('parseCsv handles CRLF, LF, trailing newline, quoted commas, newlines, and escaped quotes', () => {
    const csv =
      '\uFEFFnome,observacao,nota\r\n' +
      '"Silva, João","Linha 1\nLinha 2","Ele disse ""olá"""\r\n' +
      'Maria,Simples,10\n';

    const rows = parseCsv(csv);
    expect(rows).toEqual([
      ['nome', 'observacao', 'nota'],
      ['Silva, João', 'Linha 1\nLinha 2', 'Ele disse "olá"'],
      ['Maria', 'Simples', '10'],
    ]);
  });

  it('parseCsv supports custom delimiters, empty input, and rejects malformed quotes or delimiters', () => {
    expect(parseCsv('')).toEqual([]);
    expect(parseCsv('a;b\n1;2', { delimiter: ';' })).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parseCsv('a\tb\n1\t2', { delimiter: '\t' })).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(() => parseCsv('a,"unclosed')).toThrow(/aspas não fechadas/i);
    expect(() => parseCsv('a,foo"bar')).toThrow(/aspas inesperadas/i);
    expect(() => parseCsv('"hello"world,b')).toThrow(/após aspas de fechamento/i);
    expect(() => parseCsv('"hello" ,b')).toThrow(/após aspas de fechamento/i);
    expect(() => parseCsv('a,b', { delimiter: '"' })).toThrow(/Delimitador CSV inválido/i);

    expect(parseCsv('""')).toEqual([['']]);
    expect(parseCsv('a\n""')).toEqual([['a'], ['']]);
    expect(parseCsv('""""')).toEqual([['"']]);
  });

  it('csvToJson handles header deduplication, jagged rows, and hasHeader: false', () => {
    const csv = 'nome,nome,idade\nAna,Silva\nBruno,Costa,28,extra';
    const res = csvToJson(csv, { hasHeader: true, indent: 2 });
    expect(res.headers).toEqual(['nome', 'nome_2', 'idade', 'col_4']);
    expect(res.rowCount).toBe(2);
    expect(res.records).toEqual([
      { nome: 'Ana', nome_2: 'Silva', idade: '', col_4: '' },
      { nome: 'Bruno', nome_2: 'Costa', idade: '28', col_4: 'extra' },
    ]);
    expect(JSON.parse(res.json)).toEqual(res.records);

    const noHeader = csvToJson('1,2\n3,4,5', { hasHeader: false });
    expect(noHeader.headers).toEqual(['col_1', 'col_2', 'col_3']);
    expect(noHeader.records).toEqual([
      { col_1: '1', col_2: '2', col_3: '' },
      { col_1: '3', col_2: '4', col_3: '5' },
    ]);

    expect(csvToJson('')).toEqual({ json: '[]', records: [], headers: [], rowCount: 0 });
  });

  it('jsonToCsv converts heterogeneous object arrays, escapes special chars, and rejects invalid roots', () => {
    const json = JSON.stringify([
      { nome: 'Ana, M.', obs: 'Disse "oi"\nTudo bem?', vazio: null },
      { nome: 'João', extra: 42 },
    ]);

    const csv = jsonToCsv(json);
    expect(csv).toBe(
      'nome,obs,vazio,extra\n"Ana, M.","Disse ""oi""\nTudo bem?",,\nJoão,,,42',
    );
    expect(jsonToCsv('[]')).toBe('');
    expect(() => jsonToCsv('{"a":1}')).toThrow(/array de objetos/i);
    expect(() => jsonToCsv('[1, 2]')).toThrow(/devem ser objetos/i);
  });

  it('preserves __proto__ column in csvToJson and avoids prototype leakage in jsonToCsv', () => {
    const csvRes = csvToJson('__proto__,a\nval1,val2');
    expect(Object.keys(csvRes.records[0])).toEqual(['__proto__', 'a']);
    expect(csvRes.records[0]['__proto__']).toBe('val1');
    expect(csvRes.records[0].a).toBe('val2');
    expect(JSON.parse(csvRes.json)).toEqual([{ ['__proto__']: 'val1', a: 'val2' }]);

    const heterogeneous = JSON.parse('[{"__proto__":"custom"},{"a":1}]') as unknown[];
    const csvOut = jsonToCsv(heterogeneous);
    expect(csvOut).toBe('__proto__,a\ncustom,\n,1');
    expect(csvOut).not.toContain('{}');
  });
});

// ============================================================================
// Base64 & URL
// ============================================================================

describe('UTF-8 Base64 & URL helpers', () => {
  it('encodes and decodes ASCII, empty strings, accented pt-BR text, and emojis', () => {
    expect(encodeBase64Utf8('')).toBe('');
    expect(decodeBase64Utf8('')).toBe('');
    expect(encodeBase64Utf8('hello')).toBe('aGVsbG8=');
    expect(decodeBase64Utf8('aGVsbG8=')).toBe('hello');

    const utf8 = 'Olá, mundo! 🚀 café — Ação';
    const b64 = encodeBase64Utf8(utf8);
    expect(decodeBase64Utf8(b64)).toBe(utf8);

    const urlSafe = encodeBase64Utf8('?a=1&b=ç 🚀', true);
    expect(urlSafe).not.toMatch(/[+/=]/);
    expect(decodeBase64Utf8(urlSafe)).toBe('?a=1&b=ç 🚀');
  });

  it('handles large binary payloads (200,000 bytes) without call stack overflow', () => {
    const payload = new Uint8Array(200_000);
    for (let i = 0; i < payload.length; i++) {
      payload[i] = i % 251;
    }
    const encoded = bytesToBase64(payload);
    const decoded = base64ToBytes(encoded);
    expect(decoded.byteLength).toBe(200_000);
    expect(decoded[0]).toBe(0);
    expect(decoded[199_999]).toBe(199_999 % 251);
  });

  it('strips data URL prefixes and rejects malformed Base64 or invalid UTF-8 bytes', () => {
    const stripped = stripDataUrlPrefix('data:text/plain;charset=utf-8;base64,SGVsbG8=');
    expect(stripped).toEqual({ base64: 'SGVsbG8=', mimeType: 'text/plain' });
    expect(decodeBase64Utf8('data:text/plain;base64,SGVsbG8=')).toBe('Hello');

    expect(() => base64ToBytes('abcde')).toThrow(/Base64 inválido/i); // length 4k + 1
    expect(() => base64ToBytes('ab!d')).toThrow(/Base64 inválido/i);
    expect(() => base64ToBytes('YW=J')).toThrow(/Base64 inválido/i);
    expect(() => base64ToBytes('===')).toThrow(/Base64 inválido/i);

    const invalidUtf8 = bytesToBase64(new Uint8Array([0xff, 0xfe]));
    expect(() => decodeBase64Utf8(invalidUtf8)).toThrow(/UTF-8 válido/i);
  });

  it('stripDataUrlPrefix rejects malformed multi-parameter data URLs in linear time (no ReDoS)', () => {
    const malformed1 = `data:text/plain${';a'.repeat(100)}!`;
    const malformed2 = `data:text/plain;${';'.repeat(100)}`;

    const start = performance.now();
    expect(stripDataUrlPrefix(malformed1)).toEqual({ base64: malformed1 });
    expect(stripDataUrlPrefix(malformed2)).toEqual({ base64: malformed2 });
    const elapsedMs = performance.now() - start;

    expect(elapsedMs).toBeLessThan(50);
    expect(stripDataUrlPrefix('data:;base64,SGVsbG8=')).toEqual({
      base64: 'SGVsbG8=',
      mimeType: undefined,
    });
  });

  it('encodes and decodes URLs in component and full modes and catches malformed %XX', () => {
    const scheme = 'https';
    const sample = `${scheme}://a.com/q?x=1 2&y=ç`;
    expect(encodeUrlValue(sample, 'component')).toBe(
      `${scheme}%3A%2F%2Fa.com%2Fq%3Fx%3D1%202%26y%3D%C3%A7`,
    );
    expect(encodeUrlValue(sample, 'full')).toBe(`${scheme}://a.com/q?x=1%202&y=%C3%A7`);

    expect(decodeUrlValue(encodeUrlValue(sample, 'component'), 'component')).toBe(sample);
    expect(decodeUrlValue(encodeUrlValue(sample, 'full'), 'full')).toBe(sample);

    expect(() => decodeUrlValue('%E0%A4%A', 'component')).toThrow(/malformada/i);
    expect(() => decodeUrlValue('%ZZ', 'full')).toThrow(/malformada/i);
  });
});

// ============================================================================
// Web Crypto Hashing
// ============================================================================

describe('Web Crypto hashing helpers', () => {
  it('bufferToHex formats ArrayBuffer and Uint8Array in lower and upper case', () => {
    const arr = new Uint8Array([0x00, 0x0f, 0xa5, 0xff]);
    expect(bufferToHex(arr)).toBe('000fa5ff');
    expect(bufferToHex(arr.buffer, true)).toBe('000FA5FF');
  });

  it('computeHash matches known SHA-1 and SHA-256 test vectors across input types and subviews', async () => {
    expect(isWebCryptoAvailable()).toBe(true);
    expect(await computeHash('', 'SHA-1')).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709');
    expect(await computeHash('', 'SHA-256')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );

    const expectedAbc = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
    expect(await computeHash('abc', 'SHA-256')).toBe(expectedAbc);
    expect(await computeHash('abc', 'SHA-256', true)).toBe(expectedAbc.toUpperCase());

    const padded = new TextEncoder().encode('XabcY');
    const subview = padded.subarray(1, 4);
    expect(await computeHash(subview, 'SHA-256')).toBe(expectedAbc);
    expect(await computeHash(new TextEncoder().encode('abc').buffer, 'SHA-256')).toBe(expectedAbc);
  });

  it('computeAllHashes returns all 4 algorithms and compareChecksums / findMatchingAlgorithm work', async () => {
    const hashes = await computeAllHashes('abc');
    expect(hashes['SHA-1']).toHaveLength(40);
    expect(hashes['SHA-256']).toHaveLength(64);
    expect(hashes['SHA-384']).toHaveLength(96);
    expect(hashes['SHA-512']).toHaveLength(128);

    expect(compareChecksums(hashes['SHA-256'], `  ${hashes['SHA-256'].toUpperCase()}  `)).toBe(true);
    expect(compareChecksums(hashes['SHA-256'], '0000')).toBe(false);
    expect(findMatchingAlgorithm(` ${hashes['SHA-512'].toUpperCase()} `, hashes)).toBe('SHA-512');
    expect(findMatchingAlgorithm('deadbeef', hashes)).toBeNull();
  });

  it('throws gracefully when crypto.subtle is unavailable', async () => {
    vi.stubGlobal('crypto', undefined);
    expect(isWebCryptoAvailable()).toBe(false);
    await expect(computeHash('abc', 'SHA-256')).rejects.toThrow(/Web Crypto API/i);
    await expect(computeAllHashes('abc')).rejects.toThrow(/Web Crypto API/i);
  });
});

// ============================================================================
// Text Diff
// ============================================================================

describe('Text diff helpers', () => {
  it('computes line diffs with ignoreCase and ignoreWhitespace', () => {
    const res = computeTextDiff('linha 1\nlinha 2\n', 'linha 1\nlinha 3\n', 'lines');
    expect(res.truncated).toBe(false);
    expect(res.summary).toEqual({ additions: 1, removals: 1, unchanged: 1 });

    const ignored = computeTextDiff('Olá\n  mundo\n', 'olá\nmundo\n', 'lines', {
      ignoreCase: true,
      ignoreWhitespace: true,
    });
    expect(ignored.summary.additions).toBe(0);
    expect(ignored.summary.removals).toBe(0);
  });

  it('computes word diffs respecting ignoreWhitespace true vs false and char diffs', () => {
    const wordsIgnored = computeTextDiff('hello  world', 'hello world', 'words', {
      ignoreWhitespace: true,
    });
    expect(wordsIgnored.summary).toEqual({ additions: 0, removals: 0, unchanged: 2 });

    const wordsStrict = computeTextDiff('hello  world', 'hello world', 'words', {
      ignoreWhitespace: false,
    });
    expect(wordsStrict.summary.additions).toBeGreaterThan(0);
    expect(wordsStrict.summary.removals).toBeGreaterThan(0);

    const charsDiff = computeTextDiff('Hello', 'hello', 'chars', { ignoreCase: true });
    expect(charsDiff.summary).toEqual({ additions: 0, removals: 0, unchanged: 5 });
  });

  it('guards against undefined return when maxEditLength is exceeded and formats unified patches', () => {
    const truncated = computeTextDiff('abcdef', 'uvwxyz', 'chars', { maxEditLength: 2 });
    expect(truncated).toEqual({
      changes: [],
      truncated: true,
      summary: { additions: 0, removals: 0, unchanged: 0 },
    });

    const summary = summarizeDiff([
      { value: 'a\n', added: false, removed: false, count: 1 },
      { value: 'b\n', added: false, removed: true, count: 1 },
      { value: 'c\nd\n', added: true, removed: false, count: 2 },
    ]);
    expect(summary).toEqual({ additions: 2, removals: 1, unchanged: 1 });

    const patch = formatUnifiedPatch('a\nb\n', 'a\nc\n', 'antes.txt', 'depois.txt');
    expect(patch).toContain('--- antes.txt');
    expect(patch).toContain('+++ depois.txt');
    expect(patch).toContain('-b');
    expect(patch).toContain('+c');
  });
});
