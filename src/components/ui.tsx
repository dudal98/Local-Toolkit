import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, Check, Copy, Download, Upload } from 'lucide-react';
import { takePendingFiles } from '../utils/drop-router';
import { t, tx } from '../i18n';

/** Peças de UI compartilhadas pelas ferramentas da Fase 2 (estilo Tailwind do app). */

export function Panel({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`nb-card p-6 ${className}`}>
      {title && (
        <h2 className="nb-tag mb-4 w-fit">{tx(title)}</h2>
      )}
      {children}
    </div>
  );
}

const inputClass =
  'w-full min-w-0 rounded border-2 border-ink bg-white px-4 py-2.5 text-[15px] font-medium text-slate-900 outline-none focus:bg-paper dark:border-slate-100 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900';

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
}) {
  return (
    <label className="block">
      <span className="nb-label mb-1 block">{tx(label)}</span>
      {multiline ? (
        <textarea
          value={value}
          rows={rows}
          placeholder={tx(placeholder)}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        />
      ) : (
        <input type="text" value={value} placeholder={tx(placeholder)} onChange={(e) => onChange(e.target.value)} className={inputClass} />
      )}
    </label>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <label className="block">
      <span className="nb-label mb-1 block">{tx(label)}</span>
      <input
        type="number"
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`${inputClass} tabular-nums`}
      />
    </label>
  );
}

export function RangeField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = '',
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}) {
  return (
    <label className="block">
      <span className="nb-label mb-1 flex justify-between">
        <span>{tx(label)}</span>
        <span className="tabular-nums text-slate-500">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-ink dark:accent-lime"
      />
    </label>
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="nb-label mb-1 block">{tx(label)}</span>
      <span className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 cursor-pointer rounded border border-slate-200 bg-transparent dark:border-slate-700"
        />
        <input type="text" value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} font-mono`} />
      </span>
    </label>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: ReadonlyArray<{ id: T; label: string }>;
}) {
  return (
    <label className="block">
      <span className="nb-label mb-1 block">{tx(label)}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className={inputClass}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {tx(o.label)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CheckboxField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-ink dark:accent-lime" />
      {tx(label)}
    </label>
  );
}

export function ChipGroup<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: ReadonlyArray<{ id: T; label: string }>;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`nb-btn rounded-lg px-3 py-1.5 text-xs ${
            value === o.id
              ? 'nb-on bg-lime text-ink'
              : 'bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
          }`}
        >
          {tx(o.label)}
        </button>
      ))}
    </div>
  );
}

export function ActionButton({
  children,
  onClick,
  disabled,
  variant = 'primary',
  icon,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`nb-btn inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${
        variant === 'primary'
          ? 'bg-lime text-ink'
          : 'bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
      }`}
    >
      {icon}
      {tx(children)}
    </button>
  );
}

export function DownloadButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <ActionButton onClick={onClick} disabled={disabled} icon={<Download className="h-4 w-4" />}>
      {children}
    </ActionButton>
  );
}

export function CopyButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Área de transferência indisponível: ignorar silenciosamente.
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="nb-btn inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? t('Copiado!') : tx(label)}
    </button>
  );
}

export function CodeBlock({ code, label }: { code: string; label?: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-ink bg-slate-50 shadow-hard dark:border-slate-700 dark:bg-slate-950 dark:shadow-hard-light">
      <div className="flex items-center justify-between bg-ink px-3 py-1.5 dark:bg-slate-900">
        <span className="text-xs font-medium text-lime">{tx(label) ?? 'CSS'}</span>
        <CopyButton text={code} />
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs text-slate-800 dark:text-slate-200">{code}</pre>
    </div>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
      <AlertCircle className="h-4 w-4 shrink-0" />
      {tx(message)}
    </p>
  );
}

export function Checkerboard({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex justify-center overflow-hidden rounded-lg border border-slate-200 p-2 dark:border-slate-800"
      style={{
        backgroundImage:
          'linear-gradient(45deg,#e2e8f0 25%,transparent 25%),linear-gradient(-45deg,#e2e8f0 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e2e8f0 75%),linear-gradient(-45deg,transparent 75%,#e2e8f0 75%)',
        backgroundSize: '16px 16px',
        backgroundPosition: '0 0,0 8px,8px -8px,-8px 0',
      }}
    >
      {children}
    </div>
  );
}

/** Botão que abre um arquivo de texto local (nada é enviado para fora do navegador). */
export function TextFileButton({ accept, onText, label = 'Abrir arquivo' }: { accept: string; onText: (text: string, name: string) => void; label?: string }) {
  // Texto ou arquivo vindo de "Solte qualquer coisa" na página inicial chega já carregado.
  useEffect(() => {
    const file = takePendingFiles(accept, false)?.[0];
    if (file) void file.text().then((t) => onText(t, file.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <label className="nb-btn inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink">
      {tx(label)}
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onText(await file.text(), file.name);
        }}
      />
    </label>
  );
}

/** Baixa um texto como arquivo local. */
export function downloadTextFile(text: string, filename: string, mime = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = tx(filename);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Tabela simples para pré-visualização de dados tabulares. */
export function DataTable({ headers, rows, maxRows = 100 }: { headers: readonly string[]; rows: readonly (readonly (string | number | boolean)[])[]; maxRows?: number }) {
  return (
    <div className="max-h-96 overflow-auto rounded-xl border border-ink shadow-hard dark:border-slate-700 dark:shadow-hard-light">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-lime text-ink dark:bg-slate-800">
          <tr>
            {headers.map((h, i) => (
              <th key={i} className="whitespace-nowrap px-2 py-1.5 font-semibold text-ink dark:text-slate-200">
                {tx(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, maxRows).map((r, ri) => (
            <tr key={ri} className="border-t border-slate-100 dark:border-slate-800">
              {headers.map((_, ci) => (
                <td key={ci} className="max-w-xs truncate px-2 py-1 text-slate-700 dark:text-slate-300">
                  {String(r[ci] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > maxRows && <p className="p-2 text-xs text-slate-500">{t('Mostrando {n} de {total} linhas.', { n: maxRows, total: rows.length })}</p>}
    </div>
  );
}

/** Estilos de leitura para HTML gerado a partir de Markdown (sem plugin de tipografia). */
export const MARKDOWN_PROSE =
  'nb-md text-sm leading-relaxed text-slate-800 dark:text-slate-200 [&_h1]:mb-3 [&_h1]:mt-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:mt-3 [&_h3]:text-lg [&_h3]:font-semibold [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-0.5 [&_a]:text-ink [&_a]:underline [&_a]:decoration-lime [&_a]:decoration-2 dark:[&_a]:text-lime [&_blockquote]:my-2 [&_blockquote]:border-l-4 [&_blockquote]:border-lime [&_blockquote]:pl-3 [&_blockquote]:text-slate-600 [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs dark:[&_code]:bg-slate-800 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-slate-100 [&_pre]:p-3 dark:[&_pre]:bg-slate-800 [&_table]:my-2 [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-50 [&_th]:px-2 [&_th]:py-1 dark:[&_th]:bg-slate-800 [&_hr]:my-4 [&_img]:max-w-full [&_ins]:bg-emerald-100 [&_ins]:no-underline dark:[&_ins]:bg-emerald-900/50 [&_del]:bg-red-100 dark:[&_del]:bg-red-900/50';

/** Botão padrão para escolher arquivo(s) num formulário (no lugar do campo nativo do navegador). */
export function FileButton({
  label,
  accept,
  multiple = false,
  onFiles,
  button = 'Escolher arquivo',
  shown,
}: {
  label?: string;
  accept?: string;
  multiple?: boolean;
  onFiles: (files: FileList) => void;
  button?: string;
  /** Nome a mostrar quando quem usa controla o arquivo (null = nenhum). */
  shown?: string | null;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState('');
  const names = shown === undefined ? picked : (shown ?? '');
  return (
    <div>
      {label && <span className="nb-label mb-1 block">{tx(label)}</span>}
      <div className="flex flex-wrap items-center gap-3">
        <ActionButton variant="secondary" icon={<Upload className="h-4 w-4" />} onClick={() => ref.current?.click()}>
          {button}
        </ActionButton>
        <span className="min-w-0 truncate text-xs text-slate-600 dark:text-slate-300">{names || t('Nenhum arquivo escolhido')}</span>
      </div>
      <input
        ref={ref}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const list = e.target.files;
          if (list && list.length) {
            setPicked(Array.from(list).map((f) => f.name).join(', '));
            onFiles(list);
          }
          e.target.value = '';
        }}
      />
    </div>
  );
}
