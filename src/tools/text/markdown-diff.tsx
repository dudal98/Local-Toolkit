import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { diffLines, diffWords, type Change } from 'diff';
import { ArrowLeftRight } from 'lucide-react';
import { ActionButton, ChipGroup, CodeBlock, DownloadButton, MARKDOWN_PROSE, Panel, TextFileButton, downloadTextFile } from '../../components/ui';
import { formatUnifiedPatch } from '../../utils/data';
import { pick } from '../../i18n';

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

const OLD_EN = `# Installation guide

The app works **offline** in the browser.

## Requirements
- Modern browser
- 200 MB free

See the [documentation](#docs) for details.`;

const NEW_EN = `# Installation guide

The app works **100% offline** in the browser, with no servers.

## Requirements
- Modern browser (Chrome, Firefox, Edge or Safari)
- 300 MB free
- WebAssembly enabled

See the [documentation](#docs) for details.`;

/** Início estrutural de uma linha: título, citação, marcador de lista e caixa de tarefa ([ ] / [x]). */
const LINE_PREFIX = /^(\s*(?:#{1,6}\s|>\s|(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?)?)/;

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * Diferença renderizada: marca palavras adicionadas/removidas no próprio Markdown com <ins>/<del>
 * (escapando o texto original), converte com marked e sanitiza com DOMPurify.
 */
function renderRedline(oldMd: string, newMd: string): string {
  if (typeof window === 'undefined' || !DOMPurify.isSupported) return '';
  const lines = diffLines(oldMd, newMd);
  let merged = '';
  const prefixOf = (line: string) => LINE_PREFIX.exec(line)?.[1] ?? '';
  const markLines = (value: string, tag: 'ins' | 'del') =>
    value.replace(/^.+$/gm, (line) => {
      const p = prefixOf(line);
      const body = line.slice(p.length);
      return body ? `${p}<${tag}>${escapeHtml(body)}</${tag}>` : p;
    });
  for (let i = 0; i < lines.length; i++) {
    const part = lines[i];
    const next = lines[i + 1];
    if (part.removed && next?.added) {
      // Linha alterada: diferença por palavra preservando a estrutura Markdown da versão nova
      // (marcador de lista, título, citação e caixa de tarefa ficam fora das marcações).
      // Um bloco pode ter várias linhas: compara linha a linha para cada uma manter o seu início.
      const oldLines = part.value.replace(/\n$/, '').split('\n');
      const newLines = next.value.replace(/\n$/, '').split('\n');
      const out: string[] = [];
      for (let k = 0; k < Math.max(oldLines.length, newLines.length); k++) {
        const o = oldLines[k];
        const n = newLines[k];
        if (n === undefined) {
          out.push(markLines(o, 'del'));
          continue;
        }
        if (o === undefined) {
          out.push(markLines(n, 'ins'));
          continue;
        }
        const prefix = prefixOf(n);
        const words = diffWords(o.slice(prefixOf(o).length), n.slice(prefix.length));
        out.push(prefix + words.map((w) => (w.added ? `<ins>${escapeHtml(w.value)}</ins>` : w.removed ? `<del>${escapeHtml(w.value)}</del>` : w.value)).join(''));
      }
      merged += out.join('\n') + (next.value.endsWith('\n') ? '\n' : '');
      i++;
    } else if (part.added) {
      merged += markLines(part.value, 'ins');
    } else if (part.removed) {
      merged += markLines(part.value, 'del');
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
  const [oldMd, setOldMd] = useState(() => pick(OLD, OLD_EN));
  const [newMd, setNewMd] = useState(() => pick(NEW, NEW_EN));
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
