import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowRight, Clock, Home, Lock, Menu, Moon, Search, Star, Sun, X } from 'lucide-react';
import { CATEGORIES, TOOLS } from '../registry/tools';
import { VersionBadge } from './VersionBadge';
import { CategoryIcon, ToolIcon } from './ToolIcon';
import type { ToolCategoryId, ToolDefinition } from '../registry/types';
import { matchesSearch } from '../utils/search';
import { clearRecents, useToolPrefs } from '../utils/tool-prefs';
import { t } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';

interface LayoutProps {
  activeToolId: string | null;
  onSelectTool: (id: string | null) => void;
  children: ReactNode;
}

export function Layout({ activeToolId, onSelectTool, children }: LayoutProps) {
  const [query, setQuery] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dark, setDark] = useState(() =>
    typeof localStorage !== 'undefined' ? localStorage.getItem('lt-theme') === 'dark' : false,
  );
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeCategory = useMemo(
    () => TOOLS.find((t) => t.id === activeToolId)?.category ?? null,
    [activeToolId],
  );
  // Todas as categorias começam fechadas; só abre a da ferramenta ativa (ex.: link direto).
  const [expandedCats, setExpandedCats] = useState<Partial<Record<ToolCategoryId, boolean>>>(() =>
    activeCategory ? { [activeCategory]: true } : {},
  );

  useEffect(() => {
    if (activeCategory) {
      setExpandedCats((prev) => (prev[activeCategory] ? prev : { ...prev, [activeCategory]: true }));
    }
  }, [activeCategory]);

  const toggleCategory = (id: ToolCategoryId) => {
    setExpandedCats((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('lt-theme', dark ? 'dark' : 'light');
    }
  }, [dark]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSidebarOpen(true);
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const filteredTools = useMemo(() => {
    if (!query.trim()) return TOOLS;
    return TOOLS.filter((t) => matchesSearch(t, query));
  }, [query]);

  const { favorites, recents } = useToolPrefs();
  const byId = useMemo(() => new Map(TOOLS.map((t) => [t.id, t])), []);
  const favoriteTools = favorites.map((id) => byId.get(id)).filter((t): t is ToolDefinition => Boolean(t));
  const recentTools = recents.map((id) => byId.get(id)).filter((t): t is ToolDefinition => Boolean(t));

  const toolLink = (tool: ToolDefinition) => (
    <li key={tool.id}>
      <button
        type="button"
        onClick={() => {
          onSelectTool(tool.id);
          setSidebarOpen(false);
        }}
        className={`flex w-full items-center gap-2 rounded-lg border-2 px-2 py-1 text-left text-sm transition-colors ${
          activeToolId === tool.id
            ? 'border-ink bg-lime font-bold text-ink shadow-hard-sm dark:border-slate-100 dark:shadow-hard-light-sm'
            : 'border-transparent text-slate-700 hover:border-ink hover:bg-white hover:text-ink dark:text-slate-300 dark:hover:border-slate-100 dark:hover:bg-slate-800 dark:hover:text-slate-100'
        }`}
      >
        <ToolIcon id={tool.id} category={tool.category} size="sm" />
        <span className="truncate">{tool.name}</span>
      </button>
    </li>
  );

  const isSearching = query.trim().length > 0;

  return (
    <div className="flex min-h-screen bg-paper text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {sidebarOpen ? (
        <button
          type="button"
          aria-label={t('Fechar menu')}
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-ink/40 backdrop-blur-sm lg:hidden"
        />
      ) : null}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[293px] flex-col border-r-2 border-ink bg-white transition-transform dark:border-slate-100 dark:bg-slate-900 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 pb-3 pt-5">
          <button
            type="button"
            onClick={() => {
              onSelectTool(null);
              setSidebarOpen(false);
            }}
            className="flex items-center gap-2 text-lg font-bold uppercase tracking-[-0.02em] text-ink dark:text-slate-100"
          >
            <BrandMark />
            <span>Local Toolkit</span>
          </button>
          <VersionBadge className="mr-auto ml-2" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            aria-label={t('Fechar menu')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Buscar ferramenta...')}
              aria-label={t('Buscar ferramenta')}
              className="w-full rounded-lg border-2 border-ink bg-white py-2 pl-9 pr-16 text-sm shadow-hard-sm outline-none placeholder:text-slate-400 focus:bg-lime/20 dark:border-slate-100 dark:bg-slate-800 dark:shadow-hard-light-sm"
            />
            <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-md border border-ink bg-slate-100 dark:border-slate-500 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              Ctrl K
            </kbd>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-4 pb-4 [scrollbar-gutter:stable]">
          <button
            type="button"
            onClick={() => {
              onSelectTool(null);
              setSidebarOpen(false);
            }}
            className={`nb-btn mb-4 flex w-full items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm ${
              activeToolId === null
                ? 'nb-on bg-lime text-ink'
                : 'bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-100 dark:hover:text-ink'
            }`}
          >
            <Home className="h-4 w-4" />
            {t('Início ({n} ferramentas)', { n: TOOLS.length })}
          </button>

          {!isSearching && favoriteTools.length > 0 ? (
            <section aria-label={t('Favoritas')} className="mb-4">
              <h2 className="nb-label mb-1 flex items-center gap-1.5 px-2 normal-case">
                <Star className="h-3.5 w-3.5" strokeWidth={2.5} />
                <span className="uppercase">{t('Favoritas')}</span>
              </h2>
              <ul className="space-y-0.5">{favoriteTools.map(toolLink)}</ul>
            </section>
          ) : null}

          {!isSearching && recentTools.length > 0 ? (
            <section aria-label={t('Recentes')} className="mb-4">
              <div className="mb-1 flex items-center justify-between px-2">
                <h2 className="nb-label flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" strokeWidth={2.5} />
                  {t('Recentes')}
                </h2>
                <button
                  type="button"
                  onClick={clearRecents}
                  className="text-[11px] font-bold text-slate-500 underline-offset-2 hover:underline dark:text-slate-400"
                >
                  {t('Limpar')}
                </button>
              </div>
              <ul className="space-y-0.5">{recentTools.map(toolLink)}</ul>
            </section>
          ) : null}

          {filteredTools.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-slate-500">{t('Nenhuma ferramenta encontrada.')}</p>
          ) : (
            CATEGORIES.map((cat) => {
              const catTools = filteredTools.filter((t) => t.category === cat.id);
              if (catTools.length === 0) return null;
              const isExpanded = isSearching || Boolean(expandedCats[cat.id]);
              return (
                <div key={cat.id} className="mb-2">
                  <button
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    aria-expanded={isExpanded}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm font-bold text-ink hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <CategoryIcon category={cat.id} />
                      <span className="truncate">{cat.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <span>{catTools.length}</span>
                      {isExpanded ? (
                        <ArrowDown className="h-3.5 w-3.5" strokeWidth={3} />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={3} />
                      )}
                    </span>
                  </button>
                  {isExpanded ? (
                    <ul className="ml-5 mt-1 space-y-0.5 border-l-2 border-ink pl-2 dark:border-slate-500">
                      {catTools.map(toolLink)}
                    </ul>
                  ) : null}
                </div>
              );
            })
          )}
        </nav>

        <div className="p-4">
          <div className="flex items-center gap-2 rounded-xl border-2 border-ink bg-ink px-3 py-2.5 text-xs font-bold text-slate-100 shadow-hard-sm dark:border-slate-100 dark:shadow-hard-light-sm">
            <span className="flex h-6 w-6 items-center justify-center rounded-md border-2 border-slate-100 bg-lime text-ink">
              <Lock className="h-3.5 w-3.5" />
            </span>
            100% Local · 0 Uploads
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between min-h-[60px] border-b-2 border-ink bg-white px-4 py-2 dark:border-slate-100 dark:bg-slate-950 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="nb-btn rounded-lg bg-white p-1.5 text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink lg:hidden"
              aria-label={t('Abrir menu')}
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden truncate text-sm text-slate-600 dark:text-slate-400 sm:inline">
              {t('Processamento exclusivamente no navegador · Sem servidor ou telemetria')}
            </span>
            <span className="text-sm font-medium sm:hidden">Local Toolkit</span>
            <VersionBadge className="shrink-0 lg:hidden" />
          </div>
          <div className="ml-3 flex shrink-0 items-center gap-2">
          <LanguageSwitcher />
          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            className="nb-btn inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-white px-3 py-1.5 text-sm text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-100 dark:hover:text-ink"
            aria-label={t('Alternar tema')}
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span className="hidden sm:inline">{dark ? t('Tema claro') : t('Tema escuro')}</span>
          </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-10 lg:py-10">{children}</main>

        <footer className="mx-4 mb-4 rounded-2xl border-2 border-ink bg-ink px-6 py-6 shadow-hard dark:border-slate-100 dark:shadow-hard-light text-sm text-slate-300 lg:mx-10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2 font-bold text-white">
              <BrandMark light />
              Local Toolkit
            </span>
            <span>
              <span className="pz-tag mr-2 text-xs font-medium">{t('Privado')}</span>
              {t('Seus arquivos nunca saem deste dispositivo.')}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

/** Marca em estrela de quatro pontas, no espírito do logotipo Positivus. */
function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-6 w-6 ${light ? 'text-lime' : 'text-ink dark:text-lime'}`}>
      <path
        fill="currentColor"
        d="M12 0c.6 5.9 2.2 9.5 5.1 10.8L24 12l-6.9 1.2C14.2 14.5 12.6 18.1 12 24c-.6-5.9-2.2-9.5-5.1-10.8L0 12l6.9-1.2C9.8 9.5 11.4 5.9 12 0Z"
      />
    </svg>
  );
}
