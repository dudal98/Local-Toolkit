import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUpRight, Lock } from 'lucide-react';
import { CATEGORIES, TOOLS } from '../registry/tools';
import { DropAnything } from '../components/DropAnything';
import { CategoryIcon, ToolIcon } from '../components/ToolIcon';
import type { ToolCategoryId, ToolDefinition } from '../registry/types';

interface HomeProps {
  onSelectTool: (id: string) => void;
}

export function Home({ onSelectTool }: HomeProps) {
  const [selectedCategory, setSelectedCategory] = useState<ToolCategoryId | 'all'>('all');

  const toolsByCategory = useMemo(() => {
    const grouped: Partial<Record<ToolCategoryId, ToolDefinition[]>> = {};
    for (const cat of CATEGORIES) {
      grouped[cat.id] = [];
    }
    for (const tool of TOOLS) {
      const bucket = grouped[tool.category];
      if (bucket) {
        bucket.push(tool);
      } else {
        grouped[tool.category] = [tool];
      }
    }
    return grouped;
  }, []);

  const visibleCategories = useMemo(() => {
    if (selectedCategory === 'all') {
      return CATEGORIES.filter((cat) => (toolsByCategory[cat.id]?.length ?? 0) > 0);
    }
    return CATEGORIES.filter((cat) => cat.id === selectedCategory);
  }, [selectedCategory, toolsByCategory]);

  const scrollToTools = () => {
    document.getElementById('ferramentas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const chipClass = (active: boolean, disabled = false) =>
    `nb-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${
      active
        ? 'bg-ink text-white dark:bg-lime dark:text-ink'
        : disabled
          ? 'cursor-not-allowed bg-slate-50 text-slate-400 opacity-60 dark:bg-slate-900/50 dark:text-slate-600'
          : 'bg-white text-ink hover:bg-lime dark:bg-slate-900 dark:text-slate-200 dark:hover:text-ink'
    }`;

  return (
    <div className="space-y-14">
      {/* Hero */}
      <section className="grid items-center gap-8 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-6">
          <div className="inline-flex -rotate-1 items-center gap-1.5 rounded-lg border-2 border-ink bg-lime px-3 py-1 text-xs font-bold text-ink shadow-hard-sm dark:border-slate-50 dark:shadow-hard-light-sm">
            <Lock className="h-3.5 w-3.5" />
            100% Client-Side · Funciona Offline
          </div>
          <h1 className="text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            Local{' '}
            <span className="inline-block rotate-1 rounded-xl border-[3px] border-ink bg-lime px-3 text-ink shadow-hard dark:border-slate-50 dark:shadow-hard-light">
              Toolkit
            </span>
            <span className="mt-4 block text-2xl font-medium text-slate-600 dark:text-slate-300 sm:text-3xl">
              ferramentas que trabalham no seu navegador, não na nuvem.
            </span>
          </h1>
          <p className="max-w-xl text-base text-slate-700 dark:text-slate-300">
            Suíte pessoal com {TOOLS.length} utilitários para imagens, PDFs, mídia, dados,
            desenvolvimento, texto, design, segurança e mais. Todos os arquivos são processados em
            memória no seu navegador — nada sai do seu dispositivo.
          </p>
          <button
            type="button"
            onClick={scrollToTools}
            className="nb-btn inline-flex items-center gap-2 rounded-xl bg-ink px-6 py-3.5 text-base text-white dark:bg-lime dark:text-ink"
          >
            Explorar ferramentas
            <ArrowDown className="h-4 w-4" />
          </button>
        </div>
        <HeroArt />
      </section>

      <DropAnything onSelectTool={onSelectTool} />

      {/* Faixa de números (no lugar da faixa de logotipos do template) */}
      <section aria-label="Resumo" className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { value: String(TOOLS.length), label: 'ferramentas', color: '#B9FF66' },
          { value: String(CATEGORIES.length), label: 'categorias', color: '#B7A6F2' },
          { value: '0', label: 'uploads', color: '#F07A68' },
          { value: '100%', label: 'offline', color: '#FFD966' },
        ].map((s) => (
          <div key={s.label} style={{ backgroundColor: s.color }} className="flex items-baseline gap-2 rounded-xl border-2 border-ink px-4 py-3 text-ink shadow-hard-sm dark:border-slate-50 dark:shadow-hard-light-sm">
            <span className="text-3xl font-bold tabular-nums">{s.value}</span>
            <span className="text-sm font-medium">{s.label}</span>
          </div>
        ))}
      </section>

      <section id="ferramentas" className="scroll-mt-20 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-8">
          <h2 className="pz-tag w-fit text-3xl sm:text-4xl">Ferramentas</h2>
          <p className="max-w-xl text-sm text-slate-700 dark:text-slate-300">
            Escolha uma categoria para filtrar, ou use a busca da barra lateral (Ctrl K).
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por categoria">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            aria-pressed={selectedCategory === 'all'}
            className={chipClass(selectedCategory === 'all')}
          >
            <span>Todas</span>
            <span className="opacity-80">({TOOLS.length})</span>
          </button>

          {CATEGORIES.map((category) => {
            const count = toolsByCategory[category.id]?.length ?? 0;
            const active = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                disabled={count === 0}
                onClick={() => setSelectedCategory(category.id)}
                aria-pressed={active}
                className={chipClass(active, count === 0)}
              >
                <span>{category.label}</span>
                <span className="opacity-70">({count})</span>
              </button>
            );
          })}
        </div>
      </section>

      {visibleCategories.map((category) => {
        const items = toolsByCategory[category.id] ?? [];
        return (
          <section key={category.id} className="space-y-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-8">
              <h2 className="flex shrink-0 items-center gap-3 text-2xl sm:text-3xl">
                <CategoryIcon category={category.id} size="lg" />
                {category.label}
              </h2>
              <p className="max-w-xl text-sm text-slate-700 dark:text-slate-300">
                {category.description}
                <span className="ml-2 whitespace-nowrap text-xs font-medium text-slate-500 dark:text-slate-400">
                  · {items.length} {items.length === 1 ? 'ferramenta' : 'ferramentas'}
                </span>
              </p>
            </div>
            {items.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
                Nenhuma ferramenta disponível nesta categoria no momento.
              </p>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((tool, index) => (
                  <ToolCard key={tool.id} tool={tool} index={index} onSelect={onSelectTool} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function ToolCard({ tool, index, onSelect }: { tool: ToolDefinition; index: number; onSelect: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(tool.id)}
      className="nb-card nb-press group flex min-h-[11rem] min-w-0 flex-col items-start gap-3 p-5 text-left transition-[transform,box-shadow] duration-100"
    >
      <span className="flex w-full items-center justify-between gap-3">
        <ToolIcon id={tool.id} category={tool.category} size="lg" />
        <span className="flex items-center gap-2">
          <span className="font-mono text-sm font-bold text-slate-400 dark:text-slate-500">{String(index + 1).padStart(2, '0')}</span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink bg-white text-ink transition-transform group-hover:rotate-45 group-hover:bg-lime dark:border-slate-50 dark:bg-slate-800 dark:text-slate-50 dark:group-hover:text-ink">
            <ArrowUpRight className="h-4 w-4" strokeWidth={2.5} />
          </span>
        </span>
      </span>
      <span className="block w-full break-words text-lg font-bold leading-tight text-ink dark:text-slate-50">{tool.name}</span>
      <span className="block text-sm text-slate-700 dark:text-slate-300">{tool.description}</span>
    </button>
  );
}

/** Ilustração decorativa inline (sem arquivos externos): órbitas, estrela e cadeado. */
function HeroArt() {
  return (
    <div aria-hidden="true" className="relative mx-auto hidden aspect-square w-full max-w-sm md:block">
      <svg viewBox="0 0 400 400" className="h-full w-full text-ink dark:text-slate-100">
        <ellipse cx="200" cy="200" rx="170" ry="70" fill="none" stroke="currentColor" strokeWidth="2" transform="rotate(-25 200 200)" />
        <ellipse cx="200" cy="200" rx="150" ry="55" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="6 8" transform="rotate(20 200 200)" />
        <circle cx="200" cy="200" r="92" fill="#B9FF66" stroke="#191A23" strokeWidth="3" />
        <rect x="160" y="190" width="80" height="62" rx="12" fill="#191A23" />
        <path d="M174 190v-18a26 26 0 0 1 52 0v18" fill="none" stroke="#191A23" strokeWidth="10" strokeLinecap="round" />
        <circle cx="200" cy="216" r="8" fill="#B9FF66" />
        <rect x="197" y="218" width="6" height="18" rx="3" fill="#B9FF66" />
        <path d="M70 70c2 18 7 27 16 31l20 3-20 3c-9 4-14 13-16 31-2-18-7-27-16-31l-20-3 20-3c9-4 14-13 16-31Z" fill="currentColor" />
        <path d="M330 290c1.5 13 5 20 12 23l15 2-15 2c-7 3-10.5 10-12 23-1.5-13-5-20-12-23l-15-2 15-2c7-3 10.5-10 12-23Z" fill="#B9FF66" stroke="#191A23" strokeWidth="2" />
        <circle cx="338" cy="96" r="22" fill="#191A23" />
        <path d="M329 96l6 6 12-12" fill="none" stroke="#B9FF66" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="62" cy="300" r="18" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="62" cy="300" r="6" fill="currentColor" />
      </svg>
    </div>
  );
}
