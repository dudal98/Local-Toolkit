import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ActionButton, CheckboxField, DownloadButton, ErrorNote, NumberField, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { FolderPicker, type PickedFile } from '../../components/FolderPicker';
import { downloadAsZip, formatBytes } from '../../utils/file';
import { DEFAULT_RENAME_RULES, planRenames, type NameCase, type RenameRules } from '../../utils/file-tools';

type SortMode = 'added' | 'name' | 'date' | 'size';

export default function BatchRename() {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [rules, setRules] = useState<RenameRules>(DEFAULT_RENAME_RULES);
  const [sort, setSort] = useState<SortMode>('added');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof RenameRules>(k: K, v: RenameRules[K]) => setRules((r) => ({ ...r, [k]: v }));

  const ordered = useMemo(() => {
    const list = [...files];
    if (sort === 'name') list.sort((a, b) => a.file.name.localeCompare(b.file.name, 'pt-BR', { numeric: true }));
    if (sort === 'date') list.sort((a, b) => a.file.lastModified - b.file.lastModified);
    if (sort === 'size') list.sort((a, b) => a.file.size - b.file.size);
    return list;
  }, [files, sort]);

  let plan: ReturnType<typeof planRenames> = [];
  let error: string | null = null;
  try {
    plan = planRenames(ordered.map((f) => f.file.name), rules);
  } catch (e) {
    error = e instanceof Error ? `Expressão regular inválida: ${e.message}` : 'Regra inválida.';
  }
  const changed = plan.filter((p) => p.changed).length;
  const conflicts = plan.filter((p) => p.conflict).length;
  const totalSize = files.reduce((s, f) => s + f.file.size, 0);

  const download = async () => {
    setBusy(true);
    try {
      await downloadAsZip(ordered.map((f, i) => ({ name: plan[i].renamed, data: f.file })), 'arquivos-renomeados.zip');
    } finally {
      setBusy(false);
    }
  };

  const script = () => {
    const lines = plan.filter((p) => p.changed).map((p) => `Rename-Item -LiteralPath '${p.original.replace(/'/g, "''")}' -NewName '${p.renamed.replace(/'/g, "''")}'`);
    downloadTextFile(`# Rode este script dentro da pasta dos arquivos (PowerShell)\n${lines.join('\n')}\n`, 'renomear.ps1');
  };

  return (
    <div className="space-y-4">
      <FolderPicker onFiles={(f) => setFiles((prev) => [...prev, ...f])} />
      {files.length > 0 && (
        <>
          <Panel title="Regras">
            <div className="grid gap-3 sm:grid-cols-4">
              <TextField label="Localizar" value={rules.find} onChange={(v) => set('find', v)} placeholder="IMG_" />
              <TextField label="Substituir por" value={rules.replace} onChange={(v) => set('replace', v)} />
              <TextField label="Prefixo" value={rules.prefix} onChange={(v) => set('prefix', v)} />
              <TextField label="Sufixo" value={rules.suffix} onChange={(v) => set('suffix', v)} />
            </div>
            <div className="mt-3 flex flex-wrap gap-4">
              <CheckboxField label="Usar expressão regular" checked={rules.useRegex} onChange={(v) => set('useRegex', v)} />
              <CheckboxField label="Diferenciar maiúsculas" checked={rules.caseSensitive} onChange={(v) => set('caseSensitive', v)} />
              <CheckboxField label="Remover acentos" checked={rules.removeAccents} onChange={(v) => set('removeAccents', v)} />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <SelectField<NameCase>
                label="Maiúsculas e minúsculas"
                value={rules.nameCase}
                onChange={(v) => set('nameCase', v)}
                options={[
                  { id: 'keep', label: 'Manter' },
                  { id: 'lower', label: 'minúsculas' },
                  { id: 'upper', label: 'MAIÚSCULAS' },
                  { id: 'title', label: 'Primeira Letra Maiúscula' },
                  { id: 'slug', label: 'slug-com-hifens' },
                  { id: 'snake', label: 'snake_case' },
                ]}
              />
              <SelectField<RenameRules['extension']>
                label="Extensão"
                value={rules.extension}
                onChange={(v) => set('extension', v)}
                options={[
                  { id: 'keep', label: 'Manter' },
                  { id: 'lower', label: 'minúsculas (.jpg)' },
                  { id: 'upper', label: 'MAIÚSCULAS (.JPG)' },
                  { id: 'custom', label: 'Trocar por…' },
                ]}
              />
              {rules.extension === 'custom' && <TextField label="Nova extensão" value={rules.customExtension} onChange={(v) => set('customExtension', v)} placeholder="txt" />}
              <SelectField<SortMode>
                label="Ordem (define a numeração)"
                value={sort}
                onChange={setSort}
                options={[
                  { id: 'added', label: 'Ordem em que entraram' },
                  { id: 'name', label: 'Nome' },
                  { id: 'date', label: 'Data de modificação' },
                  { id: 'size', label: 'Tamanho' },
                ]}
              />
            </div>
            <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-700">
              <CheckboxField label="Numerar" checked={rules.numbering} onChange={(v) => set('numbering', v)} />
              <div className="mt-3 grid gap-3 sm:grid-cols-5">
                <TextField label="Modelo do nome (opcional)" value={rules.template} onChange={(v) => set('template', v)} placeholder="viagem_{n}" />
                <NumberField label="Começar em" value={rules.start} onChange={(v) => set('start', v)} />
                <NumberField label="Passo" value={rules.step} min={1} onChange={(v) => set('step', v)} />
                <NumberField label="Dígitos" value={rules.padding} min={1} max={8} onChange={(v) => set('padding', v)} />
                <SelectField<'before' | 'after'> label="Posição do número" value={rules.numberPosition} onChange={(v) => set('numberPosition', v)} options={[{ id: 'after', label: 'Depois do nome' }, { id: 'before', label: 'Antes do nome' }]} />
              </div>
              <p className="mt-2 text-xs text-slate-500">No modelo, use {'{n}'} para o número, {'{nome}'} para o nome atual e {'{ext}'} para a extensão. O modelo substitui a numeração automática.</p>
            </div>
            <div className="mt-3">
              <ActionButton variant="secondary" onClick={() => setRules(DEFAULT_RENAME_RULES)}>
                Limpar regras
              </ActionButton>
            </div>
          </Panel>
          <ErrorNote message={error} />
          <Panel title={`Prévia · ${files.length} arquivo(s), ${formatBytes(totalSize)} · ${changed} mudam${conflicts ? ` · ${conflicts} nome(s) repetido(s) ganharam (2), (3)…` : ''}`}>
            <div className="max-h-96 overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500 dark:bg-slate-800">
                  <tr>
                    <th className="px-3 py-2">Nome atual</th>
                    <th className="px-3 py-2">Novo nome</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {plan.map((p, i) => (
                    <tr key={`${ordered[i].path}-${i}`} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-1.5 font-mono text-xs text-slate-500">{p.original}</td>
                      <td className={`px-3 py-1.5 font-mono text-xs ${p.conflict ? 'text-amber-600' : p.changed ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-500'}`}>{p.renamed}</td>
                      <td>
                        <button type="button" aria-label={`Remover ${p.original}`} onClick={() => setFiles((f) => f.filter((x) => x !== ordered[i]))} className="p-1 text-slate-400 hover:text-rose-600">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <DownloadButton onClick={download} disabled={busy || !!error}>
                {busy ? 'Gerando ZIP…' : 'Baixar renomeados (.zip)'}
              </DownloadButton>
              <ActionButton variant="secondary" onClick={script} disabled={!!error || changed === 0}>
                Script para renomear no lugar (.ps1)
              </ActionButton>
              <ActionButton variant="secondary" onClick={() => setFiles([])}>
                Limpar lista
              </ActionButton>
            </div>
            <p className="mt-2 text-xs text-slate-500">O navegador não pode renomear os arquivos no seu disco. Baixe as cópias renomeadas em ZIP ou um script do PowerShell que renomeia os originais na pasta.</p>
          </Panel>
        </>
      )}
    </div>
  );
}
