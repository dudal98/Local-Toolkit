import { useMemo, useState } from 'react';
import { ChipGroup, CodeBlock, DownloadButton, ErrorNote, Panel, SelectField, TextFileButton, downloadTextFile } from '../../components/ui';
import { formatXml, minifyXml, validateXml } from '../../utils/data-studio';
import { pick } from '../../i18n';

type Mode = 'format' | 'minify';

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<catalogo><!-- produtos --><produto id="1" ativo="true"><nome>Caderno</nome><preco moeda="BRL">19.90</preco></produto><produto id="2"><nome>Caneta</nome><preco moeda="BRL">3.50</preco><tags/></produto></catalogo>`;

const SAMPLE_EN = `<?xml version="1.0" encoding="UTF-8"?>
<catalog><!-- products --><product id="1" active="true"><name>Notebook</name><price currency="USD">19.90</price></product><product id="2"><name>Pen</name><price currency="USD">3.50</price><tags/></product></catalog>`;

export default function XmlFormatter() {
  const [input, setInput] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [mode, setMode] = useState<Mode>('format');
  const [indent, setIndent] = useState<'2' | '4'>('2');

  const validation = useMemo(() => validateXml(input), [input]);
  const output = useMemo(() => {
    if (!validation.valid) return '';
    return mode === 'format' ? formatXml(input, Number(indent)) : minifyXml(input);
  }, [input, mode, indent, validation.valid]);

  return (
    <div className="space-y-4">
      <Panel title="XML">
        <div className="mb-2 flex items-center gap-2">
          <TextFileButton accept=".xml,.svg,.xsd,.rss,.plist,text/xml,application/xml" onText={(t) => setInput(t)} />
          {validation.valid && (
            <span className="text-xs text-emerald-600 dark:text-emerald-400">
              ✓ Bem formado · {validation.elements} elemento(s) · profundidade {validation.maxDepth}
            </span>
          )}
        </div>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={10}
          spellCheck={false}
          aria-label="XML de entrada"
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </Panel>
      {!validation.valid && input.trim() && <ErrorNote message={`${validation.error}${validation.line ? ` (linha ${validation.line})` : ''}`} />}

      <Panel title="Saída">
        <div className="grid gap-3 sm:grid-cols-[auto_160px] sm:items-end">
          <ChipGroup
            value={mode}
            onChange={setMode}
            options={[
              { id: 'format', label: 'Formatar' },
              { id: 'minify', label: 'Minificar' },
            ]}
          />
          {mode === 'format' && (
            <SelectField
              label="Indentação"
              value={indent}
              onChange={setIndent}
              options={[
                { id: '2', label: '2 espaços' },
                { id: '4', label: '4 espaços' },
              ]}
            />
          )}
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">A validação verifica boa formação (tags balanceadas, raiz única, atributos entre aspas). Não valida contra XSD/DTD.</p>
      </Panel>

      {output && (
        <>
          <CodeBlock code={output} label="XML" />
          <DownloadButton onClick={() => downloadTextFile(output, mode === 'format' ? 'formatado.xml' : 'minificado.xml', 'application/xml')}>Baixar .xml</DownloadButton>
        </>
      )}
    </div>
  );
}
