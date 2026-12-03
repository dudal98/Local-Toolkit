import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlignLeft,
  Briefcase,
  ChevronDown,
  ChevronRight,
  Code2,
  Database,
  FileText,
  Film,
  FolderOpen,
  Home,
  Image as ImageIcon,
  Lock,
  Menu,
  Moon,
  Palette,
  Search,
  Share2,
  ShieldCheck,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { CATEGORIES, TOOLS } from '../registry/tools';
import { VersionBadge } from './VersionBadge';
import type { ToolCategoryId } from '../registry/types';

interface LayoutProps {
  activeToolId: string | null;
  onSelectTool: (id: string | null) => void;
  children: ReactNode;
}

const CATEGORY_ICONS: Record<ToolCategoryId, typeof ImageIcon> = {
  images: ImageIcon,
  pdf: FileText,
  media: Film,
  data: Database,
  dev: Code2,
  text: AlignLeft,
  design: Palette,
  security: ShieldCheck,
  files: FolderOpen,
  utilities: Wrench,
  business: Briefcase,
  social: Share2,
};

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
  const [expandedCats, setExpandedCats] = useState<Partial<Record<ToolCategoryId, boolean>>>(() => ({
    [activeCategory ?? 'images']: true,
  }));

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
    const q = query.trim().toLowerCase();
    if (!q) return TOOLS;
    return TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.keywords.some((k) => k.toLowerCase().includes(q)),
    );
  }, [query]);

  const isSearching = query.trim().length > 0;

  return (
    <div className="flex min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {sidebarOpen ? (
        <button
          type="button"
          aria-label="Fechar menu"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-ink/40 backdrop-blur-sm lg:hidden"
        />
      ) : null}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-ink bg-white transition-transform dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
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
            className="flex items-center gap-2 text-xl font-bold tracking-tight text-ink dark:text-white"
          >
            <BrandMark />
            <span>Local Toolkit</span>
          </button>
          <VersionBadge className="mr-auto ml-2" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Fechar menu"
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
              placeholder="Buscar ferramenta..."
              aria-label="Buscar ferramenta"
              className="w-full rounded-lg border border-ink bg-white py-2 pl-9 pr-16 text-sm outline-none placeholder:text-slate-400 focus:shadow-hard-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              Ctrl K
            </kbd>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-4 pb-4">
          <button
            type="button"
            onClick={() => {
              onSelectTool(null);
              setSidebarOpen(false);
            }}
            className={`mb-4 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              activeToolId === null
                ? 'bg-ink text-white dark:bg-lime dark:text-ink'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Home className="h-4 w-4" />
            Início ({TOOLS.length} ferramentas)
          </button>

          {filteredTools.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-slate-500">Nenhuma ferramenta encontrada.</p>
          ) : (
            CATEGORIES.map((cat) => {
              const catTools = filteredTools.filter((t) => t.category === cat.id);
              if (catTools.length === 0) return null;
              const Icon = CATEGORY_ICONS[cat.id];
              const isExpanded = isSearching || Boolean(expandedCats[cat.id]);
              return (
                <div key={cat.id} className="mb-2">
                  <button
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    aria-expanded={isExpanded}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm font-medium text-ink hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-lime text-ink">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate">{cat.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <span>{catTools.length}</span>
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </button>
                  {isExpanded ? (
                    <ul className="ml-5 mt-1 space-y-0.5 border-l border-slate-200 pl-2 dark:border-slate-700">
                      {catTools.map((tool) => (
                        <li key={tool.id}>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectTool(tool.id);
                              setSidebarOpen(false);
                            }}
                            className={`w-full rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ${
                              activeToolId === tool.id
                                ? 'bg-lime font-medium text-ink'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-ink dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                            }`}
                          >
                            {tool.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              );
            })
          )}
        </nav>

        <div className="p-4">
          <div className="flex items-center gap-2 rounded-xl bg-ink px-3 py-2.5 text-xs font-medium text-white dark:border dark:border-slate-700">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-lime text-ink">
              <Lock className="h-3.5 w-3.5" />
            </span>
            100% Local · 0 Uploads
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-ink p-1.5 text-ink hover:bg-lime dark:border-slate-700 dark:text-slate-200 dark:hover:text-ink lg:hidden"
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden truncate text-sm text-slate-600 dark:text-slate-400 sm:inline">
              Processamento exclusivamente no navegador · Sem servidor ou telemetria
            </span>
            <span className="text-sm font-medium sm:hidden">Local Toolkit</span>
            <VersionBadge className="shrink-0 lg:hidden" />
          </div>
          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            className="ml-3 inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-ink px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:bg-lime dark:border-slate-600 dark:text-slate-100 dark:hover:border-lime dark:hover:text-ink"
            aria-label="Alternar tema"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span className="hidden sm:inline">{dark ? 'Tema claro' : 'Tema escuro'}</span>
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-10 lg:py-10">{children}</main>

        <footer className="mx-4 mb-4 rounded-t-3xl bg-ink px-6 py-6 text-sm text-slate-300 lg:mx-10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2 font-bold text-white">
              <BrandMark light />
              Local Toolkit
            </span>
            <span>
              <span className="pz-tag mr-2 text-xs font-medium">Privado</span>
              Seus arquivos nunca saem deste dispositivo.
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
