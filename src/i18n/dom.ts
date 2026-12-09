/**
 * Tradução da página já desenhada.
 *
 * As telas das ferramentas continuam escritas em português no código. Quando o inglês está
 * escolhido, este observador troca cada texto visível (e os atributos placeholder, title,
 * aria-label e alt) pela tradução do dicionário assim que ele aparece ou muda.
 * Textos do usuário não são tocados: campos de texto, blocos de código, prévias de Markdown,
 * áreas editáveis e qualquer coisa marcada com `data-no-translate` ficam como estão.
 *
 * Chaves com marcadores, como '{n} arquivos', também valem para textos com números ou nomes
 * no lugar do marcador ('12 arquivos' → '12 files').
 */
import { interpolate, type Dict } from './index';

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'] as const;
const SKIP = 'textarea, pre, code, kbd, samp, script, style, [contenteditable=""], [contenteditable="true"], [data-no-translate], .nb-md';

/** Acento do português ou palavra de ligação: sinal de que o trecho é texto, não número ou nome de arquivo. */
const PT_WORDS = /[ãõçáéíóúâêôàÃÕÇÁÉÍÓÚÂÊÔÀ]|(?:^|\s)(?:de|do|da|dos|das|em|no|na|nos|nas|para|com|por|um|uma|ao|à|e|o|a|os|as)(?:\s|$)/i;

interface Pattern {
  re: RegExp;
  names: string[];
  en: string;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Monta as expressões para as chaves que têm marcadores {nome}. */
function buildPatterns(dict: Dict): Pattern[] {
  const out: Pattern[] = [];
  for (const [pt, en] of Object.entries(dict)) {
    if (!pt.includes('{')) continue;
    const names: string[] = [];
    const parts = pt.split(/\{(\w+)\}/g);
    if (parts.length < 3) continue;
    let src = '';
    parts.forEach((p, i) => {
      if (i % 2) {
        names.push(p);
        src += '(.+?)';
      } else src += escapeRe(p);
    });
    // Precisa de algum texto fixo além dos marcadores, senão casaria com qualquer coisa.
    if (!parts.some((p, i) => i % 2 === 0 && /\p{L}/u.test(p))) continue;
    out.push({ re: new RegExp(`^${src}$`, 'su'), names, en });
  }
  // As mais específicas (mais texto fixo) primeiro.
  return out.sort((a, b) => b.re.source.length - a.re.source.length);
}

export function createTranslator(dict: Dict): (text: string) => string | null {
  const patterns = buildPatterns(dict);
  const cache = new Map<string, string | null>();
  return (text: string) => {
    const key = text.replace(/\s+/g, ' ').trim();
    if (!key || !/\p{L}/u.test(key)) return null;
    let hit = cache.get(key);
    if (hit === undefined) {
      // Textos com quebra de linha (dicas de campo) são procurados também como estão.
      hit = dict[key] ?? dict[text.trim()] ?? null;
      if (hit === null) {
        for (const p of patterns) {
          const m = p.re.exec(key);
          if (!m) continue;
          const vars: Record<string, string> = {};
          let ok = true;
          p.names.forEach((n, i) => {
            const v = m[i + 1];
            // O valor do marcador também pode ser um texto do dicionário ("Formato: Imagem").
            if (dict[v] !== undefined) vars[n] = dict[v];
            // Português solto no lugar do marcador: é outro texto, não este modelo
            // ("Dia do mês" não é "Dia {0}"). Melhor deixar inteiro do que traduzir pela metade.
            else if (PT_WORDS.test(v)) ok = false;
            else vars[n] = v;
          });
          if (!ok) continue;
          hit = interpolate(p.en, vars);
          break;
        }
      }
      if (cache.size > 5000) cache.clear();
      cache.set(key, hit);
    }
    if (hit === null || hit === key) return null;
    // Mantém os espaços das pontas (separam o texto do número ou do negrito ao lado).
    const lead = /^\s*/.exec(text)![0];
    const trail = /\s*$/.exec(text)![0];
    return lead + hit + trail;
  };
}

function skipped(el: Element | null): boolean {
  return !!el?.closest(SKIP);
}

/** Começa a traduzir a página (e tudo que for aparecendo depois). Devolve a função que para. */
export function startDomTranslation(dict: Dict, root: Node = document.body): () => void {
  const tr = createTranslator(dict);
  const done = new WeakMap<Node, string>();

  const textNode = (n: Text) => {
    const v = n.nodeValue ?? '';
    if (done.get(n) === v) return;
    if (skipped(n.parentElement)) return;
    const out = tr(v);
    if (out !== null) {
      done.set(n, out);
      n.nodeValue = out;
    } else done.set(n, v);
  };

  const attrs = (el: Element) => {
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (!v) continue;
      const out = tr(v);
      if (out !== null) el.setAttribute(a, out);
    }
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      textNode(node as Text);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (el.matches(SKIP)) {
      // Campos e código não têm texto traduzível, mas os rótulos acessíveis deles sim.
      attrs(el);
      return;
    }
    attrs(el);
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: (n) => {
        if (n.nodeType === Node.ELEMENT_NODE && (n as Element).matches(SKIP)) {
          // O conteúdo fica como está, mas placeholder e rótulos acessíveis do campo são traduzidos.
          attrs(n as Element);
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n: Node | null = w.nextNode();
    while (n) {
      if (n.nodeType === Node.TEXT_NODE) textNode(n as Text);
      else attrs(n as Element);
      n = w.nextNode();
    }
  };

  walk(root);
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') textNode(m.target as Text);
      else if (m.type === 'attributes') attrs(m.target as Element);
      else m.addedNodes.forEach(walk);
    }
  });
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  return () => mo.disconnect();
}
