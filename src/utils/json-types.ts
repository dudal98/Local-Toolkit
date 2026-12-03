/**
 * Gerador de tipos e schemas (TypeScript, Zod, Python, Go, SQL) a partir de JSON.
 */

export type TargetLang = 'ts' | 'zod' | 'python' | 'go' | 'sql';

type Inferred =
  | { kind: 'null' }
  | { kind: 'boolean' }
  | { kind: 'int' }
  | { kind: 'float' }
  | { kind: 'string' }
  | { kind: 'array'; elem: Inferred }
  | { kind: 'object'; fields: Record<string, { type: Inferred; optional: boolean }> }
  | { kind: 'unknown' };

const toPascal = (s: string) =>
  s
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('') || 'Item';

const toSnake = (s: string) =>
  s
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase() || 'campo';

function infer(val: unknown): Inferred {
  if (val === null) return { kind: 'null' };
  if (typeof val === 'boolean') return { kind: 'boolean' };
  if (typeof val === 'number') return Number.isInteger(val) ? { kind: 'int' } : { kind: 'float' };
  if (typeof val === 'string') return { kind: 'string' };
  if (Array.isArray(val)) {
    if (val.length === 0) return { kind: 'array', elem: { kind: 'unknown' } };
    return { kind: 'array', elem: val.map(infer).reduce(mergeTypes) };
  }
  if (typeof val === 'object') {
    const fields: Record<string, { type: Inferred; optional: boolean }> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      fields[k] = { type: infer(v), optional: v === null };
    }
    return { kind: 'object', fields };
  }
  return { kind: 'unknown' };
}

function mergeTypes(a: Inferred, b: Inferred): Inferred {
  if (a.kind === 'null') return b;
  if (b.kind === 'null') return a;
  if (a.kind === 'int' && b.kind === 'float') return { kind: 'float' };
  if (a.kind === 'float' && b.kind === 'int') return { kind: 'float' };
  if (a.kind === 'array' && b.kind === 'array') return { kind: 'array', elem: mergeTypes(a.elem, b.elem) };
  if (a.kind === 'object' && b.kind === 'object') {
    const keys = new Set([...Object.keys(a.fields), ...Object.keys(b.fields)]);
    const fields: Record<string, { type: Inferred; optional: boolean }> = {};
    for (const k of keys) {
      const fa = a.fields[k];
      const fb = b.fields[k];
      if (fa && fb) fields[k] = { type: mergeTypes(fa.type, fb.type), optional: fa.optional || fb.optional };
      else if (fa) fields[k] = { type: fa.type, optional: true };
      else if (fb) fields[k] = { type: fb.type, optional: true };
    }
    return { kind: 'object', fields };
  }
  if (a.kind === b.kind) return a;
  return { kind: 'unknown' };
}

export function generateTypesFromJson(jsonText: string, rootName: string, lang: TargetLang): string {
  const parsed = JSON.parse(jsonText);
  const rootType = infer(parsed);
  const baseName = toPascal(rootName) || 'Root';

  const objects: Array<{ name: string; fields: Record<string, { type: Inferred; optional: boolean }> }> = [];
  const collectObjects = (t: Inferred, hint: string): string => {
    if (t.kind === 'object') {
      const name = toPascal(hint);
      objects.push({ name, fields: t.fields });
      return name;
    }
    if (t.kind === 'array' && t.elem.kind === 'object') {
      return collectObjects(t.elem, `${hint}Item`);
    }
    return hint;
  };

  if (rootType.kind === 'object') collectObjects(rootType, baseName);
  else if (rootType.kind === 'array' && rootType.elem.kind === 'object') collectObjects(rootType.elem, baseName);
  else if (lang !== 'sql') {
    const tsLeaf = (t: Inferred): string =>
      t.kind === 'int' || t.kind === 'float' ? 'number' : t.kind === 'array' ? `${tsLeaf(t.elem)}[]` : t.kind === 'null' ? 'null' : t.kind;
    return `export type ${baseName} = ${tsLeaf(rootType)};`;
  }

  // Coletar sub-objetos aninhados na ordem.
  const emitted = new Set<string>();
  const ordered: typeof objects = [];
  const walk = (name: string, fields: Record<string, { type: Inferred; optional: boolean }>) => {
    if (emitted.has(name)) return;
    emitted.add(name);
    for (const [k, f] of Object.entries(fields)) {
      if (f.type.kind === 'object') walk(toPascal(k), f.type.fields);
      else if (f.type.kind === 'array' && f.type.elem.kind === 'object') walk(toPascal(`${k}Item`), f.type.elem.fields);
    }
    ordered.push({ name, fields });
  };
  for (const o of objects) walk(o.name, o.fields);

  if (lang === 'ts') {
    const mapTs = (t: Inferred, k: string): string => {
      if (t.kind === 'boolean') return 'boolean';
      if (t.kind === 'int' || t.kind === 'float') return 'number';
      if (t.kind === 'string') return 'string';
      if (t.kind === 'null') return 'null';
      if (t.kind === 'array') return `${mapTs(t.elem, `${k}Item`)}[]`;
      if (t.kind === 'object') return toPascal(k);
      return 'unknown';
    };
    return ordered
      .map(
        (o) =>
          `export interface ${o.name} {\n${Object.entries(o.fields)
            .map(([k, f]) => `  ${/^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}${f.optional ? '?' : ''}: ${mapTs(f.type, k)};`)
            .join('\n')}\n}`,
      )
      .join('\n\n');
  }

  if (lang === 'zod') {
    const mapZod = (t: Inferred, k: string): string => {
      if (t.kind === 'boolean') return 'z.boolean()';
      if (t.kind === 'int') return 'z.number().int()';
      if (t.kind === 'float') return 'z.number()';
      if (t.kind === 'string') return 'z.string()';
      if (t.kind === 'null') return 'z.null()';
      if (t.kind === 'array') return `z.array(${mapZod(t.elem, `${k}Item`)})`;
      if (t.kind === 'object') return `${toPascal(k)}Schema`;
      return 'z.unknown()';
    };
    const body = ordered
      .map(
        (o) =>
          `export const ${o.name}Schema = z.object({\n${Object.entries(o.fields)
            .map(([k, f]) => `  ${/^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${mapZod(f.type, k)}${f.optional ? '.optional()' : ''},`)
            .join('\n')}\n});`,
      )
      .join('\n\n');
    return `import { z } from 'zod';\n\n${body}`;
  }

  if (lang === 'python') {
    const mapPy = (t: Inferred, k: string): string => {
      if (t.kind === 'boolean') return 'bool';
      if (t.kind === 'int') return 'int';
      if (t.kind === 'float') return 'float';
      if (t.kind === 'string') return 'str';
      if (t.kind === 'array') return `list[${mapPy(t.elem, `${k}Item`)}]`;
      if (t.kind === 'object') return toPascal(k);
      return 'Any';
    };
    const body = ordered
      .map(
        (o) =>
          `@dataclass\nclass ${o.name}:\n${
            Object.entries(o.fields)
              .map(([k, f]) => `    ${toSnake(k)}: ${f.optional ? `Optional[${mapPy(f.type, k)}] = None` : mapPy(f.type, k)}`)
              .join('\n') || '    pass'
          }`,
      )
      .join('\n\n');
    return `from dataclasses import dataclass\nfrom typing import Any, Optional\n\n${body}`;
  }

  if (lang === 'go') {
    const mapGo = (t: Inferred, k: string): string => {
      if (t.kind === 'boolean') return 'bool';
      if (t.kind === 'int') return 'int64';
      if (t.kind === 'float') return 'float64';
      if (t.kind === 'string') return 'string';
      if (t.kind === 'array') return `[]${mapGo(t.elem, `${k}Item`)}`;
      if (t.kind === 'object') return toPascal(k);
      return 'any';
    };
    return ordered
      .map(
        (o) =>
          `type ${o.name} struct {\n${Object.entries(o.fields)
            .map(([k, f]) => `\t${toPascal(k)} ${mapGo(f.type, k)} \`json:"${k}${f.optional ? ',omitempty' : ''}"\``)
            .join('\n')}\n}`,
      )
      .join('\n\n');
  }

  // SQL CREATE TABLE
  const mapSql = (t: Inferred): string => {
    if (t.kind === 'boolean') return 'BOOLEAN';
    if (t.kind === 'int') return 'INTEGER';
    if (t.kind === 'float') return 'NUMERIC';
    if (t.kind === 'string') return 'TEXT';
    return 'JSONB';
  };
  return ordered
    .map(
      (o) =>
        `CREATE TABLE ${toSnake(o.name)} (\n${Object.entries(o.fields)
          .map(([k, f]) => `  ${toSnake(k)} ${mapSql(f.type)}${f.optional ? '' : ' NOT NULL'}`)
          .join(',\n')}\n);`,
    )
    .join('\n\n');
}
