import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { BUILD_INFO } from '../utils/build-info';
import { locale, t } from '../i18n';

const SEEN_KEY = 'local-toolkit:versao-vista';

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(locale(), { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Selo com a versão do site; ao clicar, mostra as novidades de cada atualização. */
export function VersionBadge({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [unseen, setUnseen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { version, changelog } = BUILD_INFO;

  useEffect(() => {
    try {
      setUnseen(changelog.length > 0 && localStorage.getItem(SEEN_KEY) !== version);
    } catch {
      /* armazenamento indisponível */
    }
  }, [version, changelog.length]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const show = () => {
    setOpen(true);
    setUnseen(false);
    try {
      localStorage.setItem(SEEN_KEY, version);
    } catch {
      /* armazenamento indisponível */
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        title={t('Ver novidades desta versão')}
        aria-label={t('Versão {version}: ver novidades', { version })}
        // Portal no body: a barra lateral usa transform, o que prenderia o "fixed" dentro dela.
        className={`relative rounded border-2 border-ink px-2 py-0.5 text-xs font-bold tabular-nums text-ink transition-colors hover:bg-lime dark:border-slate-100 dark:text-slate-200 dark:hover:border-lime dark:hover:text-ink ${className}`}
      >
        {version}
        {unseen && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-lime ring-2 ring-white dark:ring-slate-900" aria-hidden="true" />}
      </button>
      {open &&
        createPortal(
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="novidades-titulo" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl border border-ink bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
              <div>
                <h2 id="novidades-titulo" className="text-lg font-bold text-ink dark:text-slate-100">
                  {t('Novidades')}
                </h2>
                <p className="text-xs text-slate-500">
                  {t('Versão atual {version}', { version })}
                  {BUILD_INFO.commit && ` · commit ${BUILD_INFO.commit}`}
                </p>
              </div>
              <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label={t('Fechar novidades')} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="max-h-[70vh] space-y-4 overflow-y-auto px-5 py-4">
              {changelog.length === 0 && <li className="text-sm text-slate-500">{t('Histórico indisponível nesta cópia.')}</li>}
              {changelog.map((e, i) => (
                <li key={e.hash} className="border-l-2 border-slate-200 pl-3 dark:border-slate-700">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {i === 0 && <span className="rounded bg-lime px-1.5 py-0.5 font-semibold text-ink">{t('Atual')}</span>}
                    <span>{formatDate(e.date)}</span>
                    <code>{e.hash}</code>
                  </div>
                  <p className="mt-1 font-semibold text-ink dark:text-slate-100">{e.title}</p>
                  {e.details.map((d, j) => (
                    <p key={j} className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      {d}
                    </p>
                  ))}
                </li>
              ))}
            </ol>
          </div>
        </div>,
          document.body,
        )}
    </>
  );
}
