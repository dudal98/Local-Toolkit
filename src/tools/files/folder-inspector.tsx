import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Folder } from 'lucide-react';
import { ActionButton, ChipGroup, Panel, downloadTextFile } from '../../components/ui';
import { StatCard, StatGrid } from '../../components/calc-ui';
import { FolderPicker, type PickedFile } from '../../components/FolderPicker';
import { formatBytes } from '../../utils/file';
import { analyzeFolder, buildTree, entriesToCsv, type FolderEntry, type TreeNode } from '../../utils/file-tools';
import { locale } from '../../i18n';

type View = 'ext' | 'folders' | 'largest' | 'tree';

const BAR_COLORS = ['bg-ink dark:bg-lime', 'bg-sky-500', 'bg-emerald-500', 'bg-amber-500', 'bg-rose-500', 'bg-violet-500', 'bg-teal-500', 'bg-orange-500'];

function Bar({ label, size, count, total, i }: { label: string; size: number; count: number; total: number; i: number }) {
  const pct = total ? (size / total) * 100 : 0;
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm">
      <span className="truncate font-mono text-xs" title={label}>
        {label}
      </span>
      <div className="h-3 overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
        <div className={`h-full ${BAR_COLORS[i % BAR_COLORS.length]}`} style={{ width: `${Math.max(pct, 0.5)}%` }} />
      </div>
      <span className="w-48 text-right text-xs tabular-nums text-slate-600 dark:text-slate-300">
        {formatBytes(size)} · {pct.toFixed(1).replace('.', ',')}% · {count.toLocaleString(locale())} arq.
      </span>
    </div>
  );
}

function TreeView({ node, depth, total }: { node: TreeNode; depth: number; total: number }) {
  const [open, setOpen] = useState(depth < 1);
  const children = [...node.children.values()].sort((a, b) => b.size - a.size);
  const isDir = children.length > 0;
  return (
    <li>
      <button type="button" onClick={() => setOpen((o) => !o)} disabled={!isDir} className="flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800" style={{ paddingLeft: depth * 14 + 4 }}>
        {isDir ? open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" /> : <span className="w-3" />}
        {isDir && <Folder className="h-3.5 w-3.5 text-amber-500" />}
        <span className="flex-1 truncate font-mono">{node.name}</span>
        <span className="tabular-nums text-slate-500">
          {formatBytes(node.size)}
          {isDir ? ` · ${node.files}` : ''} · {total ? ((node.size / total) * 100).toFixed(1).replace('.', ',') : 0}%
        </span>
      </button>
      {isDir && open && (
        <ul>
          {children.slice(0, 200).map((c) => (
            <TreeView key={c.name} node={c} depth={depth + 1} total={total} />
          ))}
          {children.length > 200 && <li className="pl-8 text-xs text-slate-500">e mais {children.length - 200} itens…</li>}
        </ul>
      )}
    </li>
  );
}

export default function FolderInspector() {
  const [entries, setEntries] = useState<FolderEntry[]>([]);
  const [view, setView] = useState<View>('ext');

  const add = (picked: PickedFile[]) => {
    setEntries((prev) => {
      const seen = new Set(prev.map((e) => e.path));
      return [...prev, ...picked.filter((p) => !seen.has(p.path)).map((p) => ({ path: p.path, size: p.file.size, lastModified: p.file.lastModified }))];
    });
  };

  const report = useMemo(() => (entries.length ? analyzeFolder(entries, 50) : null), [entries]);
  const tree = useMemo(() => (entries.length ? buildTree(entries) : null), [entries]);
  const date = (t?: number) => (t ? new Date(t).toLocaleString(locale()) : '—');

  return (
    <div className="space-y-4">
      <FolderPicker onFiles={add} primary="folder" label="Arraste uma pasta para ver o que ocupa espaço ou clique para escolher" />
      {report && tree && (
        <>
          <StatGrid cols={4}>
            <StatCard label="Arquivos" value={report.totalFiles.toLocaleString(locale())} />
            <StatCard label="Tamanho total" value={formatBytes(report.totalSize)} highlight />
            <StatCard label="Pastas" value={report.folders.toLocaleString(locale())} />
            <StatCard label="Tipos de arquivo" value={report.byExtension.length} />
          </StatGrid>
          <Panel>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <ChipGroup
                value={view}
                onChange={setView}
                options={[
                  { id: 'ext', label: 'Por tipo' },
                  { id: 'folders', label: 'Por pasta' },
                  { id: 'largest', label: 'Maiores arquivos' },
                  { id: 'tree', label: 'Árvore' },
                ]}
              />
              <div className="flex gap-2">
                <ActionButton variant="secondary" onClick={() => downloadTextFile(entriesToCsv(entries), 'inventario-pasta.csv', 'text/csv')}>
                  Exportar inventário (.csv)
                </ActionButton>
                <ActionButton variant="secondary" onClick={() => setEntries([])}>
                  Limpar
                </ActionButton>
              </div>
            </div>
            {view === 'ext' && (
              <div className="space-y-1.5">
                {report.byExtension.slice(0, 40).map((e, i) => (
                  <Bar key={e.ext} label={e.ext === '(sem extensão)' ? e.ext : `.${e.ext}`} size={e.size} count={e.count} total={report.totalSize} i={i} />
                ))}
              </div>
            )}
            {view === 'folders' && (
              <div className="space-y-1.5">
                {report.byFolder.slice(0, 40).map((f, i) => (
                  <Bar key={f.folder} label={f.folder} size={f.size} count={f.count} total={report.totalSize} i={i} />
                ))}
              </div>
            )}
            {view === 'largest' && (
              <ol className="space-y-1 text-xs">
                {report.largest.map((e) => (
                  <li key={e.path} className="flex gap-3 border-b border-slate-100 pb-1 dark:border-slate-800">
                    <span className="w-20 shrink-0 text-right tabular-nums font-semibold">{formatBytes(e.size)}</span>
                    <span className="truncate font-mono text-slate-600 dark:text-slate-300" title={e.path}>
                      {e.path}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {view === 'tree' && (
              <ul className="max-h-[32rem] overflow-auto">
                {[...tree.children.values()].map((c) => (
                  <TreeView key={c.name} node={c} depth={0} total={report.totalSize} />
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Detalhes">
            <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-300">
              <li>Mais recente: <span className="font-mono text-xs">{report.newest?.path ?? '—'}</span> ({date(report.newest?.lastModified)})</li>
              <li>Mais antigo: <span className="font-mono text-xs">{report.oldest?.path ?? '—'}</span> ({date(report.oldest?.lastModified)})</li>
              <li>Arquivos ou pastas ocultos (começam com ponto): {report.hidden}</li>
              <li>
                Arquivos vazios (0 bytes): {report.emptyFiles.length}
                {report.emptyFiles.length > 0 && <span className="ml-1 font-mono text-xs text-slate-500">{report.emptyFiles.slice(0, 5).join(', ')}{report.emptyFiles.length > 5 ? '…' : ''}</span>}
              </li>
            </ul>
            <p className="mt-3 text-xs text-slate-500">Pastas vazias não aparecem: o navegador só entrega os arquivos.</p>
          </Panel>
        </>
      )}
    </div>
  );
}
