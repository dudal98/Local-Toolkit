import { Languages } from 'lucide-react';
import { LANGS, getLang, setLang, t } from '../i18n';

/** Seletor de idioma (PT / EN) do topo do site. A escolha fica só neste navegador. */
export function LanguageSwitcher() {
  const lang = getLang();
  return (
    <div
      role="group"
      data-no-translate
      aria-label={t('Idioma')}
      className="nb-btn inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-white p-0.5 text-sm text-ink dark:bg-slate-800 dark:text-slate-100"
    >
      <Languages className="mx-1.5 hidden h-4 w-4 sm:block" aria-hidden="true" />
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id === 'en' ? 'en' : 'pt-BR'}
          aria-pressed={lang === l.id}
          title={l.name}
          onClick={() => setLang(l.id)}
          className={`rounded-md px-2 py-1 text-xs font-bold transition-colors ${
            lang === l.id ? 'bg-lime text-ink' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
          }`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
