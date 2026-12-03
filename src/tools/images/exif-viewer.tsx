import { useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CopyButton, ErrorNote, Panel, downloadTextFile } from '../../components/ui';
import { ValueRows } from '../../components/calc-ui';
import { formatBytes, stripExtension } from '../../utils/file';
import { readExif, type ExifReport } from '../../utils/exif';

interface Loaded {
  file: File;
  report: ExifReport;
  preview: string;
}

const IFD_LABEL: Record<string, string> = { IFD0: 'Imagem', EXIF: 'Câmera (EXIF)', GPS: 'GPS', IFD1: 'Miniatura', Interop: 'Interoperabilidade', PNG: 'Texto do PNG' };

export default function ExifViewer() {
  const [items, setItems] = useState<Loaded[]>([]);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const add = async (files: File[]) => {
    const out: Loaded[] = [];
    for (const file of files) {
      try {
        // Lê no máximo 64 MB: os metadados ficam no começo (JPEG) ou em blocos de texto (PNG).
        const bytes = new Uint8Array(await file.slice(0, Math.min(file.size, 64 * 1024 * 1024)).arrayBuffer());
        out.push({ file, report: readExif(bytes), preview: URL.createObjectURL(file) });
      } catch {
        setError(`Não foi possível ler ${file.name}.`);
      }
    }
    setActive(items.length);
    setItems((p) => [...p, ...out]);
  };

  const cur = items[active];
  const r = cur?.report;
  const groups = r ? [...new Set(r.tags.map((t) => t.ifd))] : [];

  return (
    <div className="space-y-4">
      <DropZone accept="image/jpeg,image/png,image/webp,image/tiff,.jpg,.jpeg,.png,.webp,.tif,.tiff,.heic" label="Arraste fotos para ver os metadados" hint="JPEG, PNG, WebP e TIFF; nada sai do seu computador" onFiles={add} />
      <ErrorNote message={error} />
      {items.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {items.map((it, i) => (
            <button key={i} type="button" onClick={() => setActive(i)} className={`rounded-lg border px-2.5 py-1 text-xs ${i === active ? 'nb-btn nb-on bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'}`}>
              {it.file.name}
            </button>
          ))}
        </div>
      )}
      {cur && r && (
        <>
          <Panel>
            <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
              <img src={cur.preview} alt={cur.file.name} className="max-h-48 w-full rounded object-contain" />
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{cur.file.name}</p>
                <p className="text-xs text-slate-500">
                  {formatBytes(cur.file.size)} · {r.format.toUpperCase()} · {r.tags.length} campo(s) de metadados{r.hasThumbnail ? ' · tem miniatura embutida' : ''}
                </p>
                <div className="mt-3">{r.summary.length ? <ValueRows rows={r.summary} /> : <p className="text-sm text-slate-600 dark:text-slate-300">Nenhum metadado EXIF encontrado.</p>}</div>
              </div>
            </div>
          </Panel>
          <Panel>
            {r.privacy.length ? (
              <div className="flex gap-3 text-sm">
                <ShieldAlert className="h-5 w-5 shrink-0 text-amber-500" />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Esta foto revela:</p>
                  <ul className="mt-1 list-disc pl-5 text-slate-700 dark:text-slate-300">
                    {r.privacy.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-slate-500">Antes de publicar, use a ferramenta Remover EXIF para limpar esses dados.</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 text-sm text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-5 w-5" /> Nada que identifique local, aparelho ou autor.
              </div>
            )}
            {r.gps && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="font-mono">
                  {r.gps.latitude}, {r.gps.longitude}
                </span>
                <CopyButton text={`${r.gps.latitude}, ${r.gps.longitude}`} label="Copiar coordenadas" />
              </div>
            )}
          </Panel>
          {r.tags.length > 0 && (
            <Panel title="Todos os campos">
              {groups.map((g) => (
                <div key={g} className="mb-4">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{IFD_LABEL[g] ?? g}</p>
                  <table className="w-full text-left text-xs">
                    <tbody>
                      {r.tags
                        .filter((t) => t.ifd === g)
                        .map((t, i) => (
                          <tr key={`${t.id}-${i}`} className="border-t border-slate-100 dark:border-slate-800">
                            <td className="w-56 py-1 pr-3 font-mono text-slate-500">{t.name}</td>
                            <td className="break-all py-1 text-slate-800 dark:text-slate-200">{t.display}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ))}
              <ActionButton
                variant="secondary"
                onClick={() =>
                  downloadTextFile(
                    JSON.stringify({ arquivo: cur.file.name, formato: r.format, gps: r.gps, campos: r.tags.map((t) => ({ grupo: t.ifd, nome: t.name, valor: t.value, exibicao: t.display })) }, null, 2),
                    `${stripExtension(cur.file.name)}-metadados.json`,
                    'application/json',
                  )
                }
              >
                Exportar JSON
              </ActionButton>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
