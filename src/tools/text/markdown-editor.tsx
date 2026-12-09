import { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { Bold, Code, Heading2, Italic, Link2, List, ListOrdered, Quote, Table } from 'lucide-react';
import { ChipGroup, CopyButton, DownloadButton, MARKDOWN_PROSE, Panel, TextFileButton, downloadTextFile } from '../../components/ui';
import { computeTextStats, formatMinutes } from '../../utils/text-tools';
import { pick } from '../../i18n';

type Layout = 'split' | 'editor' | 'preview';

const SAMPLE = `# Notas da reunião

**Data:** 15/01/2026 · _Equipe de produto_

## Decisões
- Lançar a versão 2.0 em **março**
- Manter tudo \`offline\` e sem rastreadores
- [x] Revisar textos
- [ ] Atualizar capturas de tela

## Próximos passos
1. Ana: revisar o roteiro
2. Bruno: preparar a demo

> O HTML da pré-visualização passa pelo DOMPurify: \`<script>\` e \`onerror\` são removidos.

| Item | Responsável | Prazo |
|------|-------------|-------|
| Roteiro | Ana | 20/01 |
| Demo | Bruno | 25/01 |
`;

const SAMPLE_EN = `# Meeting notes

**Date:** 01/15/2026 · _Product team_

## Decisions
- Ship version 2.0 in **March**
- Keep everything \`offline\` and tracker-free
- [x] Review copy
- [ ] Update screenshots

## Next steps
1. Ana: review the script
2. Bruno: prepare the demo

> The preview HTML goes through DOMPurify: \`<script>\` and \`onerror\` are removed.

| Item | Owner | Due |
|------|-------|-----|
| Script | Ana | 01/20 |
| Demo | Bruno | 01/25 |
`;

const STORAGE_KEY = 'local-toolkit:markdown-editor';

/** Converte Markdown em HTML e sanitiza com DOMPurify antes de qualquer renderização. */
function renderSafeHtml(md: string): string {
  if (typeof window === 'undefined' || !DOMPurify.isSupported) return '';
  const raw = marked.parse(md, { async: false, gfm: true, breaks: false });
  return DOMPurify.sanitize(raw, { USE_PROFILES: { html: true }, FORBID_TAGS: ['style', 'form', 'iframe'], FORBID_ATTR: ['style'] });
}

function wrapHtmlDocument(body: string, title: string): string {
  const esc = title.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc}</title>
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.6;color:#1e293b}
code{background:#f1f5f9;padding:.1em .3em;border-radius:4px}pre{background:#f1f5f9;padding:1rem;overflow:auto;border-radius:8px}pre code{background:none;padding:0}
li:has(>input[type=checkbox]){list-style:none;margin-left:-1.25rem}li>input[type=checkbox]{margin:0 .4rem 0 0}table{border-collapse:collapse}td,th{border:1px solid #cbd5e1;padding:.3rem .6rem}blockquote{border-left:4px solid #cbd5e1;margin:0;padding-left:1rem;color:#475569}
</style>
</head>
<body>
${body}
</body>
</html>
`;
}

export default function MarkdownEditor() {
  const [md, setMd] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [layout, setLayout] = useState<Layout>('split');
  const [safeHtml, setSafeHtml] = useState('');
  const [restored, setRestored] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // Rascunho salvo apenas no localStorage deste navegador.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      // O exemplo sem alterações segue o idioma escolhido.
      if (saved && saved !== SAMPLE && saved !== SAMPLE_EN) setMd(saved);
    } catch {
      // localStorage indisponível (modo privado): seguir com o exemplo.
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    const id = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, md);
      } catch {
        // ignorar
      }
    }, 400);
    return () => window.clearTimeout(id);
  }, [md, restored]);

  useEffect(() => {
    setSafeHtml(renderSafeHtml(md));
  }, [md]);

  const stats = useMemo(() => computeTextStats(md, 0), [md]);
  const title = /^#\s+(.+)$/m.exec(md)?.[1]?.trim() || 'documento';
  const fileBase = title.normalize('NFD').replace(/[\u0300-\u036F]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'documento';

  const insert = (before: string, after = '', placeholder = 'texto') => {
    const el = areaRef.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const selected = md.slice(s, e) || placeholder;
    const next = md.slice(0, s) + before + selected + after + md.slice(e);
    setMd(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + before.length, s + before.length + selected.length);
    });
  };

  const linePrefix = (prefix: string) => {
    const el = areaRef.current;
    if (!el) return;
    const s = md.lastIndexOf('\n', el.selectionStart - 1) + 1;
    setMd(md.slice(0, s) + prefix + md.slice(s));
    requestAnimationFrame(() => el.focus());
  };

  const tools = [
    { icon: Bold, label: 'Negrito', run: () => insert('**', '**') },
    { icon: Italic, label: 'Itálico', run: () => insert('_', '_') },
    { icon: Heading2, label: 'Título', run: () => linePrefix('## ') },
    { icon: List, label: 'Lista', run: () => linePrefix('- ') },
    { icon: ListOrdered, label: 'Lista numerada', run: () => linePrefix('1. ') },
    { icon: Quote, label: 'Citação', run: () => linePrefix('> ') },
    { icon: Code, label: 'Código', run: () => insert('`', '`', 'codigo') },
    { icon: Link2, label: 'Link', run: () => insert('[', '](endereco-do-link)', 'texto do link') },
    { icon: Table, label: 'Tabela', run: () => insert('\n| Coluna A | Coluna B |\n|---|---|\n| ', ' | valor |\n', 'valor') },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChipGroup
          value={layout}
          onChange={setLayout}
          options={[
            { id: 'split', label: 'Lado a lado' },
            { id: 'editor', label: 'Só editor' },
            { id: 'preview', label: 'Só visualização' },
          ]}
        />
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {stats.words} palavras · {stats.characters} caracteres · leitura {formatMinutes(stats.readingMinutes)}
        </span>
      </div>

      <div className={`grid gap-4 ${layout === 'split' ? 'lg:grid-cols-2' : ''}`}>
        {layout !== 'preview' && (
          <Panel title="Markdown">
            <div className="mb-2 flex flex-wrap items-center gap-1">
              {tools.map(({ icon: Icon, label, run }) => (
                <button
                  key={label}
                  type="button"
                  title={label}
                  aria-label={label}
                  onClick={run}
                  className="nb-btn bg-white p-1.5 text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink"
                >
                  <Icon className="h-4 w-4" />
                </button>
              ))}
              <span className="ml-auto">
                <TextFileButton accept=".md,.markdown,.txt,text/markdown" onText={(t) => setMd(t)} />
              </span>
            </div>
            <textarea
              ref={areaRef}
              value={md}
              onChange={(e) => setMd(e.target.value)}
              rows={22}
              spellCheck
              aria-label="Editor de Markdown"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </Panel>
        )}
        {layout !== 'editor' && (
          <Panel title="Visualização">
            <div className={`min-h-[300px] ${MARKDOWN_PROSE}`} dangerouslySetInnerHTML={{ __html: safeHtml }} />
          </Panel>
        )}
      </div>

      <Panel title="Exportar">
        <div className="flex flex-wrap gap-2">
          <DownloadButton onClick={() => downloadTextFile(md, `${fileBase}.md`, 'text/markdown')}>Baixar .md</DownloadButton>
          <DownloadButton onClick={() => downloadTextFile(wrapHtmlDocument(safeHtml, title), `${fileBase}.html`, 'text/html')}>Baixar .html</DownloadButton>
          <CopyButton text={safeHtml} label="Copiar HTML" />
          <CopyButton text={md} label="Copiar Markdown" />
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">O rascunho fica salvo só neste navegador. Para gerar PDF, use a ferramenta Markdown para PDF.</p>
      </Panel>
    </div>
  );
}
