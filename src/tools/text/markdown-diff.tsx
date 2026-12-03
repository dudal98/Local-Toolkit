import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { diffLines, diffWords, type Change } from 'diff';
import { ArrowLeftRight } from 'lucide-react';
import { ActionButton, ChipGroup, CodeBlock, DownloadButton, MARKDOWN_PROSE, Panel, TextFileButton, downloadTextFile } from '../../components/ui';
import { formatUnifiedPatch } from '../../utils/data';

type View = 'rendered' | 'source' | 'side' | 'patch';

const OLD = `# Guia de instalação

O app funciona **offline** no navegador.

## Requisitos
- Navegador moderno
- 200 MB livres

Veja a [documentação](#docs) para detalhes.`;

const NEW = `# Guia de instalação

O app funciona **100% offline** no navegador, sem servidores.

## Requisitos
- Navegador moderno (Chrome, Firefox, Edge ou Safari)
- 300 MB livres
- WebAssembly habilitado

Veja a [documentação](#docs) para detalhes.`;

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * Diferença renderizada: marca palavras adicionadas/removidas no próprio Markdown com <ins>/<del>
 * (escapando o texto original), converte com marked e sanitiza com DOMPurify.
 */
function renderRedline(oldMd: string, newMd: string): string {
  if (typeof window === 'undefined' || !DOMPurify.isSupported) return '';
  const lines = diffLines(oldMd, newMd);
  let merged = '';
  for (let i = 0; i < lines.length; i++) {
    const part = lines[i];
    const next = lines[i + 1];
    if (part.removed && next?.added) {
      // Linha alterada: diferença por palavra preservando a estrutura Markdown da versão nova.
      const prefix = /^(\s*(?:#{1,6}\s|[-*+]\s|\d+\.\s|>\s)?)/.exec(next.value)?.[1] ?? '';
      const oldBody = part.value.startsWith(prefix) ? part.value.slice(prefix.length) : part.value;
      const words = diffWords(oldBody, next.value.slice(prefix.length));
      merged += prefix + words.map((w) => (w.added ? `<ins>${escapeHtml(w.value)}</ins>` : w.removed ? `<del>${escapeHtml(w.value)}</del>` : w.value)).join('');
      i++;
    } else if (part.added) {
      merged += part.value.replace(/^(\s*(?:#{1,6}\s|[-*+]\s|\d+\.\s|>\s)?)(.+)$/gm, (_, p: string, body: string) => `${p}<ins>${escapeHtml(body)}</ins>`);
    } else if (part.removed) {
      merged += part.value.replace(/^(\s*(?:#{1,6}\s|[-*+]\s|\d+\.\s|>\s)?)(.+)$/gm, (_, p: string, body: string) => `${p}<del>${escapeHtml(body)}</del>`);
    } else merged += part.value;
  }
  const raw = marked.parse(merged, { async: false, gfm: true });
  return DOMPurify.sanitize(raw, { USE_PROFILES: { html: true }, ADD_TAGS: ['ins', 'del'], FORBID_ATTR: ['style'] });
}

function renderSafe(md: string): string {
  if (typeof window === 'undefined' || !DOMPurify.isSupported) return '';
  return DOMPurify.sanitize(marked.parse(md, { async: false, gfm: true }), { USE_PROFILES: { html: true }, FORBID_ATTR: ['style'] });
}

function lineCount(changes: Change[], kind: 'added' | 'removed'): number {
  return changes.filter((c) => c[kind]).reduce((acc, c) => acc + (c.count ?? 1), 0);
}

export default function MarkdownDiff() {
  const [oldMd, setOldMd] = useState(OLD);
  const [newMd, setNewMd] = useState(NEW);
  const [view, setView] = useState<View>('rendered');
  const [html, setHtml] = useState({ redline: '', left: '', right: '' });

  useEffect(() => {
    const id = window.setTimeout(() => {
      setHtml({ redline: renderRedline(oldMd, newMd), left: renderSafe(oldMd), right: renderSafe(newMd) });
    }, 150);
    return () => window.clearTimeout(id);
  }, [oldMd, newMd]);

  const changes = useMemo(() => diffLines(oldMd, newMd), [oldMd, newMd]);
  const patch = useMemo(() => (view === 'patch' ? formatUnifiedPatch(oldMd, newMd, 'original.md', 'revisado.md') : ''), [view, oldMd, newMd]);
  const added = lineCount(changes, 'added');
  const removed = lineCount(changes, 'removed');

  const editor = (label: string, value: string, set: (v: string) => void) => (
    <Panel title={label}>
      <div className="mb-2">
        <TextFileButton accept=".md,.markdown,.txt" onText={(t) => set(t)} />
      </div>
      <textarea
        value={value}
        onChange={(e) => set(e.target.value)}
        rows={12}
        spellCheck={false}
        aria-label={label}
        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
      />
    </Panel>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {editor('Versão original', oldMd, setOldMd)}
        {editor('Versão revisada', newMd, setNewMd)}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <ChipGroup
          value={view}
          onChange={setView}
          options={[
            { id: 'rendered', label: 'Revisão renderizada' },
            { id: 'side', label: 'Lado a lado' },
            { id: 'source', label: 'Diff do código' },
            { id: 'patch', label: 'Patch (.diff)' },
          ]}
        />
        <ActionButton
          variant="secondary"
          icon={<ArrowLeftRight className="h-4 w-4" />}
          onClick={() => {
            setOldMd(newMd);
            setNewMd(oldMd);
          }}
        >
          Inverter
        </ActionButton>
        <span className="text-xs">
          <span className="text-emerald-600">+{added} linha(s)</span> · <span className="text-red-600">−{removed} linha(s)</span>
        </span>
      </div>

      {view === 'rendered' && (
        <Panel title="Revisão (adições em verde, remoções riscadas)">
          <div className={MARKDOWN_PROSE} dangerouslySetInnerHTML={{ __html: html.redline }} />
        </Panel>
      )}
      {view === 'side' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Original">
            <div className={MARKDOWN_PROSE} dangerouslySetInnerHTML={{ __html: html.left }} />
          </Panel>
          <Panel title="Revisada">
            <div className={MARKDOWN_PROSE} dangerouslySetInnerHTML={{ __html: html.right }} />
          </Panel>
        </div>
      )}
      {view === 'source' && (
        <Panel title="Diff por linha">
          <pre className="overflow-x-auto font-mono text-xs">
            {changes.map((c, i) =>
              c.value
                .replace(/\n$/, '')
                .split('\n')
                .map((line, j) => (
                  <div
                    key={`${i}-${j}`}
                    className={c.added ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : c.removed ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300' : 'text-slate-600 dark:text-slate-400'}
                  >
                    {c.added ? '+ ' : c.removed ? '− ' : '  '}
                    {line}
                  </div>
                )),
            )}
          </pre>
        </Panel>
      )}
      {view === 'patch' && (
        <>
          <CodeBlock code={patch} label="Unified diff" />
          <DownloadButton onClick={() => downloadTextFile(patch, 'alteracoes.diff', 'text/x-diff')}>Baixar .diff</DownloadButton>
        </>
      )}
    </div>
  );
}
