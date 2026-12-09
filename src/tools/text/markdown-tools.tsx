import { useEffect, useMemo, useState, type ClipboardEvent } from 'react';
import { CodeArea } from '../../components/sandbox';
import { ActionButton, CheckboxField, ChipGroup, CodeBlock, DataTable, DownloadButton, Panel, SelectField, TextFileButton, downloadTextFile } from '../../components/ui';
import {
  DEFAULT_FORMAT,
  DEFAULT_HTML_TO_MD,
  DEFAULT_TOC,
  buildToc,
  extractHeadings,
  extractLinks,
  formatMarkdown,
  htmlToMarkdown,
  insertToc,
  linksToCsv,
  type FormatOptions,
  type HtmlToMdOptions,
  type LinkTarget,
  type TocOptions,
} from '../../utils/markdown-tools';
import { peekPendingNames } from '../../utils/drop-router';
import { pick } from '../../i18n';

type Mode = 'html' | 'toc' | 'links' | 'format';

const SAMPLE_MD = `# Meu projeto

Uma ferramenta [100% local](#privacidade) feita com carinho.

## Instalação
Baixe o pacote e veja o [guia completo](docs/guia.md).

### No Windows
![Captura](img/windows.png)

## Uso
* abra o arquivo
* clique em __Converter__

## Perguntas frequentes
Veja a [seção de ajuda](#ajuda).

| Recurso | Status |
|:-|:-:|
| Offline | sim |
| Sem rastreadores | sim |
`;

const SAMPLE_HTML = `<h1>Relatório</h1>
<p>Este texto veio de uma <strong>página web</strong> ou de um <em>e-mail</em>.</p>
<ul>
  <li>Item com <a href="/docs">link</a></li>
  <li>Outro item</li>
</ul>
<pre><code class="language-js">console.log("olá");</code></pre>`;

const SAMPLE_MD_EN = `# My project

A [100% local](#privacy) tool made with care.

## Installation
Download the package and see the [full guide](docs/guide.md).

### On Windows
![Screenshot](img/windows.png)

## Usage
* open the file
* click __Convert__

## FAQ
See the [help section](#help).

| Feature | Status |
|:-|:-:|
| Offline | yes |
| No trackers | yes |
`;

const SAMPLE_HTML_EN = `<h1>Report</h1>
<p>This text came from a <strong>web page</strong> or an <em>email</em>.</p>
<ul>
  <li>Item with a <a href="/docs">link</a></li>
  <li>Another item</li>
</ul>
<pre><code class="language-js">console.log("hello");</code></pre>`;

const TARGET_LABEL: Record<LinkTarget, string> = { externo: 'Externo', âncora: 'Âncora', relativo: 'Relativo', 'e-mail': 'E-mail', outro: 'Outro' };

function HtmlMode() {
  const [html, setHtml] = useState(() => pick(SAMPLE_HTML, SAMPLE_HTML_EN));
  const [o, setO] = useState<HtmlToMdOptions>(DEFAULT_HTML_TO_MD);
  const [md, setMd] = useState('');

  // DOMParser só existe no navegador: a conversão roda num efeito.
  useEffect(() => {
    setMd(html.trim() ? htmlToMarkdown(html, o) : '');
  }, [html, o]);

  // Ao colar conteúdo copiado de uma página, usa o HTML da área de transferência.
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const rich = e.clipboardData.getData('text/html');
    if (!rich) return;
    e.preventDefault();
    setHtml(rich.replace(/^[\s\S]*?<!--StartFragment-->|<!--EndFragment-->[\s\S]*$/g, ''));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="HTML">
        <div onPaste={onPaste}>
          <CodeArea label="Cole o código HTML ou um trecho copiado de uma página" value={html} onChange={setHtml} rows={16} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <TextFileButton accept=".html,.htm,text/html" label="Abrir .html" onText={(t) => setHtml(t)} />
          <SelectField label="Marcador de lista" value={o.bullet} onChange={(v) => setO({ ...o, bullet: v })} options={[{ id: '-', label: 'Hífen (-)' }, { id: '*', label: 'Asterisco (*)' }]} />
          <CheckboxField label="Tabelas" checked={o.tables} onChange={(v) => setO({ ...o, tables: v })} />
          <CheckboxField label="Imagens" checked={o.images} onChange={(v) => setO({ ...o, images: v })} />
        </div>
        <p className="mt-2 text-xs text-slate-500">Scripts, estilos e formulários são descartados. O HTML só é lido, nunca executado.</p>
      </Panel>
      <Panel title="Markdown">
        <CodeBlock code={md} label="Resultado" />
        <div className="mt-3">
          <DownloadButton onClick={() => downloadTextFile(md, 'convertido.md', 'text/markdown')} disabled={!md}>
            Baixar .md
          </DownloadButton>
        </div>
      </Panel>
    </div>
  );
}

function MarkdownInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <>
      <CodeArea label="Markdown" value={value} onChange={onChange} rows={18} />
      <div className="mt-3">
        <TextFileButton accept=".md,.markdown,.txt,text/markdown,text/plain" label="Abrir .md" onText={(t) => onChange(t)} />
      </div>
    </>
  );
}

function TocMode({ md, setMd }: { md: string; setMd: (v: string) => void }) {
  const [o, setO] = useState<TocOptions>(DEFAULT_TOC);
  const headings = useMemo(() => extractHeadings(md), [md]);
  const toc = useMemo(() => buildToc(headings, o), [headings, o]);
  const levels = [1, 2, 3, 4, 5, 6].map((n) => ({ id: String(n), label: `H${n}` }));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Documento">
        <MarkdownInput value={md} onChange={setMd} />
      </Panel>
      <Panel title={`Sumário · ${headings.length} título(s) encontrado(s)`}>
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Do nível" value={String(o.minLevel)} onChange={(v) => setO({ ...o, minLevel: Number(v), maxLevel: Math.max(o.maxLevel, Number(v)) })} options={levels} />
          <SelectField label="Até o nível" value={String(o.maxLevel)} onChange={(v) => setO({ ...o, maxLevel: Number(v), minLevel: Math.min(o.minLevel, Number(v)) })} options={levels} />
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <CheckboxField label="Com links" checked={o.links} onChange={(v) => setO({ ...o, links: v })} />
          <CheckboxField label="Numerado" checked={o.ordered} onChange={(v) => setO({ ...o, ordered: v })} />
          <CheckboxField label="Pular o título principal" checked={o.skipTitle} onChange={(v) => setO({ ...o, skipTitle: v })} />
        </div>
        <div className="mt-3">
          {toc ? <CodeBlock code={toc} label="Sumário" /> : <p className="text-sm text-slate-500">Nenhum título nesses níveis.</p>}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <ActionButton onClick={() => setMd(insertToc(md, toc))} disabled={!toc}>
            Inserir no documento
          </ActionButton>
          <DownloadButton onClick={() => downloadTextFile(insertToc(md, toc), 'documento.md', 'text/markdown')} disabled={!toc}>
            Baixar documento com sumário
          </DownloadButton>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          As âncoras seguem o padrão do GitHub. O sumário fica entre {'<!-- toc -->'} e {'<!-- tocstop -->'}: ao inserir de novo, ele é atualizado em vez de duplicado.
        </p>
      </Panel>
    </div>
  );
}

function LinksMode({ md, setMd }: { md: string; setMd: (v: string) => void }) {
  const links = useMemo(() => extractLinks(md), [md]);
  const [filter, setFilter] = useState<'all' | LinkTarget>('all');
  const shown = filter === 'all' ? links : links.filter((l) => l.target === filter);
  const broken = links.filter((l) => l.anchorOk === false);
  const unique = [...new Set(shown.map((l) => l.url))];
  const counts = links.reduce<Record<string, number>>((acc, l) => ({ ...acc, [l.target]: (acc[l.target] ?? 0) + 1 }), {});
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Documento">
        <MarkdownInput value={md} onChange={setMd} />
      </Panel>
      <Panel title={`${links.length} link(s) e imagem(ns)`}>
        <ChipGroup
          value={filter}
          onChange={setFilter}
          options={[{ id: 'all', label: `Todos (${links.length})` }, ...(Object.keys(TARGET_LABEL) as LinkTarget[]).filter((t) => counts[t]).map((t) => ({ id: t, label: `${TARGET_LABEL[t]} (${counts[t]})` }))]}
        />
        {broken.length > 0 && (
          <p className="mt-3 text-sm text-amber-700 dark:text-amber-400">
            {broken.length} âncora(s) sem título correspondente: {broken.map((l) => l.url).join(', ')}
          </p>
        )}
        <div className="mt-3">
          <DataTable
            headers={['Tipo', 'Texto', 'Endereço', 'Destino']}
            rows={shown.map((l) => [l.kind, l.text || '—', l.url, l.anchorOk === false ? 'Âncora quebrada' : TARGET_LABEL[l.target]])}
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <DownloadButton onClick={() => downloadTextFile(linksToCsv(shown), 'links.csv', 'text/csv')} disabled={!shown.length}>
            Baixar CSV
          </DownloadButton>
          <ActionButton variant="secondary" onClick={() => downloadTextFile(unique.join('\n') + '\n', 'links.txt')} disabled={!unique.length}>
            Baixar endereços únicos ({unique.length})
          </ActionButton>
        </div>
      </Panel>
    </div>
  );
}

function FormatMode({ md, setMd }: { md: string; setMd: (v: string) => void }) {
  const [o, setO] = useState<FormatOptions>(DEFAULT_FORMAT);
  const out = useMemo(() => formatMarkdown(md, o), [md, o]);
  const changed = out !== md.replace(/\r\n?/g, '\n').replace(/\n*$/, '\n');
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Original">
        <MarkdownInput value={md} onChange={setMd} />
      </Panel>
      <Panel title="Formatado">
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Marcador de lista" value={o.bullet} onChange={(v) => setO({ ...o, bullet: v })} options={[{ id: '-', label: 'Hífen (-)' }, { id: '*', label: 'Asterisco (*)' }, { id: '+', label: 'Mais (+)' }]} />
          <SelectField label="Recuo de sublistas" value={String(o.listIndent) as '2' | '4'} onChange={(v) => setO({ ...o, listIndent: v === '4' ? 4 : 2 })} options={[{ id: '2', label: '2 espaços' }, { id: '4', label: '4 espaços' }]} />
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <CheckboxField label="Títulos com #" checked={o.atxHeadings} onChange={(v) => setO({ ...o, atxHeadings: v })} />
          <CheckboxField label="Renumerar listas" checked={o.renumber} onChange={(v) => setO({ ...o, renumber: v })} />
          <CheckboxField label="Padronizar **negrito** e _itálico_" checked={o.emphasis} onChange={(v) => setO({ ...o, emphasis: v })} />
          <CheckboxField label="Alinhar tabelas" checked={o.alignTables} onChange={(v) => setO({ ...o, alignTables: v })} />
        </div>
        <div className="mt-3">
          <CodeBlock code={out} label={changed ? 'Resultado' : 'Resultado · já estava padronizado'} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <ActionButton onClick={() => setMd(out)} disabled={!changed}>
            Aplicar no original
          </ActionButton>
          <DownloadButton onClick={() => downloadTextFile(out, 'formatado.md', 'text/markdown')}>Baixar .md</DownloadButton>
        </div>
        <p className="mt-2 text-xs text-slate-500">Também tira espaços sobrando, junta linhas em branco repetidas e separa títulos, tabelas e blocos de código. O conteúdo dos blocos de código não é alterado.</p>
      </Panel>
    </div>
  );
}

export default function MarkdownTools() {
  // HTML vindo de "Solte qualquer coisa" abre direto na aba de conversão.
  const [mode, setMode] = useState<Mode>(() => (peekPendingNames().some((n) => /\.html?$/i.test(n)) ? 'html' : 'toc'));
  const [md, setMd] = useState(() => pick(SAMPLE_MD, SAMPLE_MD_EN));
  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={setMode}
        options={[
          { id: 'toc', label: 'Sumário (TOC)' },
          { id: 'links', label: 'Extrair links' },
          { id: 'format', label: 'Formatar' },
          { id: 'html', label: 'HTML → Markdown' },
        ]}
      />
      {mode === 'html' && <HtmlMode />}
      {mode === 'toc' && <TocMode md={md} setMd={setMd} />}
      {mode === 'links' && <LinksMode md={md} setMd={setMd} />}
      {mode === 'format' && <FormatMode md={md} setMd={setMd} />}
    </div>
  );
}
