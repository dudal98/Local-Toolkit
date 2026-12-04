/**
 * Idiomas do site (português e inglês).
 *
 * Os textos ficam escritos em português no código. `t('Texto em português')` devolve a tradução
 * quando o inglês está escolhido, ou o próprio texto se ainda não houver tradução (nada quebra).
 * Os componentes comuns (Panel, campos, botões, avisos de erro, área de arquivos…) já passam
 * seus textos pelo `t`, então as ferramentas só precisam marcar o texto solto.
 *
 * O dicionário inglês fica num arquivo separado (`./en`), baixado só por quem escolhe inglês.
 * A escolha fica só neste navegador (localStorage). Trocar de idioma redesenha o site inteiro
 * (veja `main.tsx`), por isso `t` é uma função comum, sem hook.
 */
export type Lang = 'pt' | 'en';
export type Dict = Readonly<Record<string, string>>;
export type Vars = Readonly<Record<string, string | number>>;

export const LANGS: ReadonlyArray<{ id: Lang; label: string; name: string }> = [
  { id: 'pt', label: 'PT', name: 'Português' },
  { id: 'en', label: 'EN', name: 'English' },
];

const STORAGE_KEY = 'local-toolkit:lang';

function detect(): Lang {
  if (import.meta.env.MODE === 'test') return 'pt';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'pt' || saved === 'en') return saved;
  } catch {
    /* sem acesso ao armazenamento: segue pelo idioma do navegador */
  }
  const langs = typeof navigator !== 'undefined' ? (navigator.languages?.length ? navigator.languages : [navigator.language]) : [];
  if (!langs.length) return 'pt';
  return langs.some((l) => /^pt\b/i.test(l ?? '')) ? 'pt' : 'en';
}

let current: Lang = typeof window === 'undefined' ? 'pt' : detect();
let en: Record<string, string> = {};
let enLoaded: Promise<void> | null = null;
const listeners = new Set<(lang: Lang) => void>();

/** Baixa o dicionário inglês (uma vez só). */
export function loadEnglish(): Promise<void> {
  if (!enLoaded) {
    enLoaded = import('./en')
      .then((m) => {
        en = { ...m.default, ...en };
      })
      .catch((e) => {
        enLoaded = null;
        throw e;
      });
  }
  return enLoaded;
}

/** Garante que o dicionário do idioma atual está pronto (chamado antes de desenhar o site). */
export function ready(): Promise<void> {
  return current === 'en' ? loadEnglish().catch(() => undefined) : Promise.resolve();
}

export function getLang(): Lang {
  return current;
}

export async function setLang(lang: Lang): Promise<void> {
  if (lang === current) return;
  if (lang === 'en') await loadEnglish().catch(() => undefined);
  current = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* só não fica salvo */
  }
  applyDocumentLang();
  listeners.forEach((fn) => fn(lang));
}

export function onLangChange(fn: (lang: Lang) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Atualiza o atributo lang da página (leitores de tela, tradutor do navegador, hifenização). */
export function applyDocumentLang(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = current === 'en' ? 'en' : 'pt-BR';
  document.title = current === 'en' ? 'Local Toolkit — 100% Client-Side Tools' : 'Local Toolkit — Ferramentas 100% Client-Side';
}

/** Troca {nome} pelo valor correspondente. */
export function interpolate(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Traduz um texto escrito em português (ou devolve o próprio texto se não houver tradução). */
export function t(pt: string, vars?: Vars): string {
  return interpolate(current === 'en' ? (en[pt] ?? pt) : pt, vars);
}

/** Igual a `t`, mas aceita qualquer coisa: só traduz se for texto (útil em props de componentes). */
export function tx<T>(value: T): T {
  return (typeof value === 'string' && current === 'en' ? (en[value] ?? value) : value) as T;
}

/** Escolhe entre duas versões prontas (útil para textos longos ou com marcação). */
export function pick<T>(pt: T, en2: T): T {
  return current === 'en' ? en2 : pt;
}

/** Formata números e datas no padrão do idioma escolhido. */
export function locale(): string {
  return current === 'en' ? 'en-US' : 'pt-BR';
}

/** Dicionário inglês carregado (vazio até `loadEnglish`). */
export function englishDict(): Dict {
  return en;
}

/** Só para testes: injeta traduções sem baixar o dicionário. */
export function __setEnglishForTests(dict: Dict): void {
  en = { ...en, ...dict };
}
