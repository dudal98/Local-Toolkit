import { useMemo, useState } from 'react';
import { CheckboxField, ChipGroup, CodeBlock, NumberField, Panel, SelectField, TextField } from '../../components/ui';
import { buildInClause, formatSql, minifySql } from '../../utils/data-studio';
import { pick } from '../../i18n';

type Mode = 'format' | 'minify' | 'in';

const SAMPLE_SQL =
  "select u.id, u.nome, count(p.id) as total from usuarios u left join pedidos p on p.usuario_id = u.id where u.ativo = 1 and u.cidade in ('São Paulo', 'Recife') group by u.id, u.nome having count(p.id) > 2 order by total desc limit 10;";

const SAMPLE_LIST = "Ana\nO'Reilly\nBob\nAna";

const SAMPLE_SQL_EN =
  "select u.id, u.name, count(o.id) as total from users u left join orders o on o.user_id = u.id where u.active = 1 and u.city in ('New York', 'Boston') group by u.id, u.name having count(o.id) > 2 order by total desc limit 10;";

export default function SqlFormatter() {
  const [mode, setMode] = useState<Mode>('format');
  const [sql, setSql] = useState(() => pick(SAMPLE_SQL, SAMPLE_SQL_EN));
  const [uppercase, setUppercase] = useState(true);
  const [indent, setIndent] = useState<'2' | '4'>('2');
  const [list, setList] = useState(SAMPLE_LIST);
  const [quote, setQuote] = useState<'auto' | 'single' | 'none'>('auto');
  const [dedupe, setDedupe] = useState(true);
  const [column, setColumn] = useState(() => pick('nome', 'name'));
  const [chunk, setChunk] = useState(1000);

  const output = useMemo(() => {
    if (mode === 'format') return formatSql(sql, { uppercase, indent: Number(indent) });
    if (mode === 'minify') return minifySql(sql);
    return buildInClause(list, { quote, dedupe, column: column.trim() || undefined, chunkSize: chunk });
  }, [mode, sql, uppercase, indent, list, quote, dedupe, column, chunk]);

  const count = useMemo(() => {
    const items = list.split(/[\n,;\t]+/).map((s) => s.trim()).filter(Boolean);
    return { total: items.length, unique: new Set(items).size };
  }, [list]);

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={setMode}
        options={[
          { id: 'format', label: 'Formatar SQL' },
          { id: 'minify', label: 'Minificar SQL' },
          { id: 'in', label: 'Gerar cláusula IN' },
        ]}
      />

      {mode !== 'in' ? (
        <Panel title="SQL">
          <textarea
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            rows={8}
            spellCheck={false}
            aria-label="SQL de entrada"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          {mode === 'format' && (
            <div className="mt-3 grid gap-3 sm:grid-cols-[160px_auto] sm:items-end">
              <SelectField
                label="Indentação"
                value={indent}
                onChange={setIndent}
                options={[
                  { id: '2', label: '2 espaços' },
                  { id: '4', label: '4 espaços' },
                ]}
              />
              <CheckboxField label="Palavras-chave em MAIÚSCULAS" checked={uppercase} onChange={setUppercase} />
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Formatação genérica (funciona bem com PostgreSQL, MySQL, SQL Server e SQLite). Strings e comentários são preservados.</p>
        </Panel>
      ) : (
        <Panel title="Lista de valores">
          <textarea
            value={list}
            onChange={(e) => setList(e.target.value)}
            rows={8}
            spellCheck={false}
            aria-label="Valores, um por linha"
            placeholder="Um valor por linha (ou separados por vírgula / ponto e vírgula)"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {count.total} valor(es) · {count.unique} único(s)
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-4 sm:items-end">
            <TextField label="Coluna (opcional)" value={column} onChange={setColumn} />
            <SelectField
              label="Aspas"
              value={quote}
              onChange={setQuote}
              options={[
                { id: 'auto', label: 'Automático' },
                { id: 'single', label: "Sempre ('texto')" },
                { id: 'none', label: 'Nunca (números)' },
              ]}
            />
            <NumberField label="Máx. itens por IN" value={chunk} min={1} onChange={setChunk} />
            <CheckboxField label="Remover duplicados" checked={dedupe} onChange={setDedupe} />
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Aspas simples são escapadas (O&apos;Reilly → &apos;O&apos;&apos;Reilly&apos;). O Oracle limita IN a 1000 itens; listas maiores viram blocos unidos com OR.</p>
        </Panel>
      )}

      {output && <CodeBlock code={output} label="SQL" />}
    </div>
  );
}
