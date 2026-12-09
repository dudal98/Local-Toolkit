import { useState } from 'react';
import { ActionButton, CheckboxField, ErrorNote, NumberField, Panel, downloadTextFile } from '../../components/ui';
import { StatCard, StatGrid } from '../../components/calc-ui';
import { FolderPicker, type PickedFile } from '../../components/FolderPicker';
import { formatBytes } from '../../utils/file';
import { groupDuplicates, sizesWithCollisions, toHex, type DuplicateGroup, type HashedFile } from '../../utils/file-tools';

const MAX_HASH_BYTES = 2 * 1024 * 1024 * 1024;

export default function DuplicateFinder() {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [groups, setGroups] = useState<DuplicateGroup[] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skipEmpty, setSkipEmpty] = useState(true);
  const [minKb, setMinKb] = useState(0);

  const add = (picked: PickedFile[]) => {
    setFiles((prev) => {
      const seen = new Set(prev.map((p) => p.path));
      return [...prev, ...picked.filter((p) => !seen.has(p.path))];
    });
    setGroups(null);
  };

  const run = async () => {
    setError(null);
    setGroups(null);
    const eligible = files.filter((f) => (!skipEmpty || f.file.size > 0) && f.file.size >= minKb * 1024);
    // Só arquivos com tamanho repetido podem ser iguais: os outros nem precisam de hash.
    const candidates = sizesWithCollisions(eligible.map((f) => f.file.size));
    const toHash = eligible.filter((f) => candidates.has(f.file.size));
    const tooBig = toHash.filter((f) => f.file.size > MAX_HASH_BYTES);
    const hashed: HashedFile[] = [];
    setProgress({ done: 0, total: toHash.length });
    try {
      for (let i = 0; i < toHash.length; i++) {
        const f = toHash[i];
        if (f.file.size <= MAX_HASH_BYTES) {
          const digest = await crypto.subtle.digest('SHA-256', await f.file.arrayBuffer());
          hashed.push({ path: f.path, size: f.file.size, hash: toHex(digest) });
        }
        setProgress({ done: i + 1, total: toHash.length });
      }
      setGroups(groupDuplicates(hashed));
      if (tooBig.length) setError(`${tooBig.length} arquivo(s) acima de 2 GB ficaram de fora.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível ler os arquivos.');
    } finally {
      setProgress(null);
    }
  };

  const wasted = groups?.reduce((s, g) => s + g.wasted, 0) ?? 0;
  const dupFiles = groups?.reduce((s, g) => s + g.files.length - 1, 0) ?? 0;

  const exportCsv = () => {
    if (!groups) return;
    const rows = ['grupo,sha256,tamanho_bytes,caminho'];
    groups.forEach((g, i) => g.files.forEach((p) => rows.push(`${i + 1},${g.hash},${g.size},"${p.replace(/"/g, '""')}"`)));
    downloadTextFile(rows.join('\n'), 'duplicados.csv', 'text/csv');
  };

  return (
    <div className="space-y-4">
      <FolderPicker onFiles={add} primary="folder" label="Arraste uma ou mais pastas (ou arquivos) para procurar duplicados" />
      {files.length > 0 && (
        <Panel title={`${files.length} arquivo(s) · ${formatBytes(files.reduce((s, f) => s + f.file.size, 0))}`}>
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-44">
              <NumberField label="Ignorar menores que (KB)" value={minKb} min={0} onChange={setMinKb} />
            </div>
            <CheckboxField label="Ignorar arquivos vazios" checked={skipEmpty} onChange={setSkipEmpty} />
            <ActionButton onClick={run} disabled={!!progress}>
              {progress ? `Calculando hash ${progress.done}/${progress.total}…` : 'Procurar duplicados'}
            </ActionButton>
            <ActionButton variant="secondary" onClick={() => { setFiles([]); setGroups(null); }}>
              Limpar
            </ActionButton>
          </div>
          <p className="mt-2 text-xs text-slate-500">Compara o conteúdo com SHA-256, não o nome: arquivos com nomes diferentes e conteúdo igual são encontrados.</p>
        </Panel>
      )}
      <ErrorNote message={error} />
      {groups && (
        <Panel title="Resultado">
          <StatGrid>
            <StatCard label="Grupos de iguais" value={groups.length} />
            <StatCard label="Cópias sobrando" value={dupFiles} />
            <StatCard label="Espaço que dá para liberar" value={formatBytes(wasted)} highlight />
          </StatGrid>
          {groups.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">Nenhum arquivo duplicado.</p>
          ) : (
            <>
              <div className="mt-4 space-y-3">
                {groups.slice(0, 300).map((g, i) => (
                  <div key={g.hash} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                    <p className="text-xs text-slate-500">
                      Grupo {i + 1} · {g.files.length} cópias de {formatBytes(g.size)} · <span className="font-mono">{g.hash.slice(0, 16)}…</span>
                    </p>
                    <ul className="mt-1 space-y-0.5 font-mono text-xs">
                      {g.files.map((p, k) => (
                        <li key={p} className={k === 0 ? 'text-slate-900 dark:text-slate-100' : 'text-slate-500'}>
                          {p}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              {groups.length > 300 && <p className="mt-2 text-xs text-slate-500">Mostrando 300 de {groups.length} grupos; exporte o CSV para ver todos.</p>}
              <div className="mt-3">
                <ActionButton variant="secondary" onClick={exportCsv}>
                  Exportar lista (.csv)
                </ActionButton>
              </div>
              <p className="mt-2 text-xs text-slate-500">Nada é apagado: confira a lista e remova as cópias pelo seu gerenciador de arquivos.</p>
            </>
          )}
        </Panel>
      )}
    </div>
  );
}
