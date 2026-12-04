import { Component, Fragment, Suspense, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, Home as HomeIcon, RotateCcw, Star } from 'lucide-react';
import { Layout } from './components/Layout';
import { CATEGORY_COLORS, ToolIcon } from './components/ToolIcon';
import { Home } from './pages/Home';
import { CATEGORIES, TOOLS } from './registry/tools';
import { clearPendingFiles } from './utils/drop-router';
import { hashForTool, toolIdFromHash } from './utils/tool-route';
import { addRecent, toggleFavorite, useToolPrefs } from './utils/tool-prefs';
import { t } from './i18n';

const TOOL_IDS = new Set(TOOLS.map((t) => t.id));
const idFromLocation = () => (typeof window === 'undefined' ? null : toolIdFromHash(window.location.hash, TOOL_IDS));

interface ToolErrorBoundaryProps {
  resetKey: string;
  onBackHome: () => void;
  children: ReactNode;
}

interface ToolErrorBoundaryState {
  error: Error | null;
  retryCount: number;
}

class ToolErrorBoundary extends Component<ToolErrorBoundaryProps, ToolErrorBoundaryState> {
  state: ToolErrorBoundaryState = {
    error: null,
    retryCount: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<ToolErrorBoundaryState> {
    return { error };
  }

  componentDidUpdate(prevProps: ToolErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && (this.state.error !== null || this.state.retryCount !== 0)) {
      this.setState({ error: null, retryCount: 0 });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Erro ao executar ferramenta:', error, info);
  }

  private handleRetry = (): void => {
    this.setState((prev) => ({ error: null, retryCount: prev.retryCount + 1 }));
  };

  private handleBackHome = (): void => {
    this.setState({ error: null, retryCount: 0 });
    this.props.onBackHome();
  };

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div
          role="alert"
          className="rounded-2xl border border-ink bg-rose-50 p-6 shadow-hard dark:shadow-none text-slate-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-slate-100"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="space-y-3">
              <div>
                <h2 className="text-base font-semibold text-rose-900 dark:text-rose-200">
                  {t('Ocorreu um erro ao carregar ou executar esta ferramenta.')}
                </h2>
                {this.state.error.message ? (
                  <p className="mt-1 rounded-md bg-white/80 px-3 py-2 font-mono text-xs text-rose-800 dark:bg-slate-900/80 dark:text-rose-300">
                    {this.state.error.message}
                  </p>
                ) : null}
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                  {t('Nenhum dado saiu do seu navegador.')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={this.handleRetry}
                  className="nb-btn inline-flex items-center gap-1.5 bg-lime px-3.5 py-2 text-xs text-ink"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t('Tentar novamente')}
                </button>
                <button
                  type="button"
                  onClick={this.handleBackHome}
                  className="nb-btn inline-flex items-center gap-1.5 bg-white px-3.5 py-2 text-xs text-ink hover:bg-lime dark:bg-slate-900 dark:text-slate-200 dark:hover:text-ink"
                >
                  <HomeIcon className="h-3.5 w-3.5" />
                  {t('Voltar para o início')}
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <Fragment key={`${this.props.resetKey}-${this.state.retryCount}`}>
        {this.props.children}
      </Fragment>
    );
  }
}

export default function App() {
  // A ferramenta aberta vem do endereço (#/id): recarregar mantém a ferramenta e o link pode ser compartilhado.
  const [activeToolId, setActiveToolId] = useState<string | null>(idFromLocation);
  const { favorites } = useToolPrefs();

  // Botões voltar/avançar do navegador e links colados com #/id.
  useEffect(() => {
    const sync = () => setActiveToolId(idFromLocation());
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  // Cada troca de ferramenta vira uma entrada no histórico e entra nas recentes (só neste navegador).
  useEffect(() => {
    if (idFromLocation() !== activeToolId) {
      const url = `${window.location.pathname}${window.location.search}${hashForTool(activeToolId)}`;
      window.history.pushState(null, '', url);
    }
    if (activeToolId) addRecent(activeToolId);
  }, [activeToolId]);
  const activeTool = TOOLS.find((t) => t.id === activeToolId) ?? null;
  const activeCategory = activeTool
    ? CATEGORIES.find((c) => c.id === activeTool.category) ?? null
    : null;

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
  }, [activeToolId]);

  // Arquivo guardado para a ferramenta aberta pela página inicial vale só para ela:
  // ao trocar de ferramenta ou voltar ao início, a fila é descartada.
  const previousTool = useRef<string | null>(null);
  useEffect(() => {
    if (previousTool.current !== null) clearPendingFiles();
    previousTool.current = activeToolId;
  }, [activeToolId]);

  // Ferramentas (como o Drop Universal) podem pedir para abrir outra ferramenta.
  useEffect(() => {
    const onSelect = (e: Event) => {
      const id = (e as CustomEvent<{ toolId?: string }>).detail?.toolId;
      if (id && TOOLS.some((t) => t.id === id)) setActiveToolId(id);
    };
    window.addEventListener('local-toolkit:select-tool', onSelect);
    return () => window.removeEventListener('local-toolkit:select-tool', onSelect);
  }, []);

  return (
    <Layout activeToolId={activeToolId} onSelectTool={setActiveToolId}>
      {activeTool ? (
        <div className="space-y-6">
          <div className="nb-card flex flex-col gap-3 p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveToolId(null)}
                className="nb-btn inline-flex w-fit items-center gap-1.5 rounded-lg bg-white px-3 py-1 text-xs text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-100 dark:hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t('Voltar para todas as ferramentas')}
              </button>
              {activeCategory ? (
                <span
                  style={{ backgroundColor: CATEGORY_COLORS[activeCategory.id] }}
                  className="rounded-lg border-2 border-ink px-2.5 py-0.5 text-[11px] font-bold text-ink dark:border-slate-100"
                >
                  {activeCategory.label}
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => toggleFavorite(activeTool.id)}
                aria-pressed={favorites.includes(activeTool.id)}
                className={`nb-btn ml-auto inline-flex items-center gap-1.5 px-3 py-1 text-xs ${
                  favorites.includes(activeTool.id)
                    ? 'bg-lime text-ink'
                    : 'bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-100 dark:hover:text-ink'
                }`}
              >
                <Star className="h-3.5 w-3.5" strokeWidth={2.5} fill={favorites.includes(activeTool.id) ? 'currentColor' : 'none'} />
                {favorites.includes(activeTool.id) ? t('Favorita') : t('Favoritar')}
              </button>
            </div>
            <h1 className="flex items-center gap-4 text-[clamp(28px,4vw,44px)]">
              <ToolIcon id={activeTool.id} category={activeTool.category} size="lg" />
              <span>{activeTool.name}</span>
            </h1>
            <p className="max-w-3xl text-sm text-slate-700 dark:text-slate-300">{activeTool.description}</p>
          </div>
          <ToolErrorBoundary resetKey={activeTool.id} onBackHome={() => setActiveToolId(null)}>
            <Suspense
              fallback={
                <div className="rounded-2xl border-2 border-dashed border-ink bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                  {t('Carregando ferramenta...')}
                </div>
              }
            >
              <activeTool.component />
            </Suspense>
          </ToolErrorBoundary>
        </div>
      ) : (
        <Home onSelectTool={setActiveToolId} />
      )}
    </Layout>
  );
}
