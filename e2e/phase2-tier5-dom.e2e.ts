// @vitest-environment jsdom
/**
 * Phase 2 — Tier 5: verificação em tempo de execução, com DOM real (jsdom), de que o HTML
 * renderizado por markdown-editor, markdown-diff e svg-inspector passa pelo DOMPurify e
 * nenhum payload XSS chega ao documento nem executa.
 */
import { act, createElement, type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import MarkdownEditor from '../src/tools/text/markdown-editor';
import MarkdownDiff from '../src/tools/text/markdown-diff';
import SvgInspector from '../src/tools/dev/svg-inspector';

declare global {
  // eslint-disable-next-line no-var
  var __xss: number | undefined;
  // eslint-disable-next-line no-var
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const PAYLOADS = [
  '<script>window.__xss = 1</script>',
  '<img src="x" onerror="window.__xss = 2">',
  '[clique](javascript:window.__xss=3)',
  '<a href="javascript:window.__xss=4">link</a>',
  '<iframe src="javascript:window.__xss=5"></iframe>',
  '<svg><script>window.__xss=6</script></svg>',
  '<details open ontoggle="window.__xss=7">x</details>',
  '<form action="javascript:window.__xss=8"><button>ok</button></form>',
  '<div style="background:url(javascript:window.__xss=9)">estilo</div>',
  '<math><mtext><table><mglyph><style><img src=x onerror="window.__xss=10">',
].join('\n\n');

let container: HTMLDivElement;
let root: Root;

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

async function mount(component: ComponentType) {
  await act(async () => {
    root.render(createElement(component));
  });
  await wait(50);
}

async function typeInto(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  await act(async () => {
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await wait(300);
}

function assertNoActiveContent(html: string) {
  const probe = document.createElement('div');
  probe.innerHTML = html;
  expect(probe.querySelector('script, iframe, object, embed, form, style')).toBeNull();
  for (const el of Array.from(probe.querySelectorAll('*'))) {
    for (const attr of Array.from(el.attributes)) {
      expect(attr.name.startsWith('on'), `atributo ${attr.name} em <${el.tagName}>`).toBe(false);
      expect(/^\s*javascript:/i.test(attr.value), `${attr.name}=${attr.value}`).toBe(false);
      expect(attr.name).not.toBe('style');
    }
  }
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.__xss = undefined;
  window.localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('Phase 2 Tier 5 — DOMPurify em tempo de execução (jsdom)', () => {
  it('T5-DOM-01: markdown-editor renderiza Markdown legítimo e neutraliza 10 vetores de XSS', async () => {
    await mount(MarkdownEditor);
    const textarea = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Editor de Markdown"]')!;
    expect(textarea).not.toBeNull();
    await typeInto(textarea, `# Título seguro\n\n- item **forte**\n\n${PAYLOADS}`);

    const preview = Array.from(container.querySelectorAll('h2')).find((h) => h.textContent === 'Visualização')!.parentElement!;
    const html = preview.innerHTML;
    expect(html).toContain('<h1>Título seguro</h1>');
    expect(html).toContain('<strong>forte</strong>');
    assertNoActiveContent(html);
    await wait(50);
    expect(globalThis.__xss).toBeUndefined();
  });

  it('T5-DOM-02: rascunho malicioso salvo no localStorage também é sanitizado ao reabrir', async () => {
    window.localStorage.setItem('local-toolkit:markdown-editor', PAYLOADS);
    await mount(MarkdownEditor);
    await wait(100);
    const preview = Array.from(container.querySelectorAll('h2')).find((h) => h.textContent === 'Visualização')!.parentElement!;
    expect(preview.textContent).toContain('estilo');
    assertNoActiveContent(preview.innerHTML);
    expect(globalThis.__xss).toBeUndefined();
  });

  it('T5-DOM-03: markdown-diff sanitiza a revisão renderizada mantendo <ins>/<del>', async () => {
    await mount(MarkdownDiff);
    const [oldArea, newArea] = Array.from(container.querySelectorAll<HTMLTextAreaElement>('textarea'));
    await typeInto(oldArea, '# Doc\n\ntexto antigo');
    await typeInto(newArea, `# Doc\n\ntexto novo\n\n${PAYLOADS}`);
    await wait(300);
    const panel = Array.from(container.querySelectorAll('h2')).find((h) => h.textContent?.startsWith('Revisão'))!.parentElement!;
    const html = panel.innerHTML;
    expect(html).toMatch(/<ins>[^<]*novo/);
    expect(html).toMatch(/<del>[^<]*antigo/);
    assertNoActiveContent(html);
    // O texto dos payloads aparece escapado (como texto), nunca como elemento.
    expect(panel.textContent).toContain('<script>');
    expect(globalThis.__xss).toBeUndefined();
  });

  it('T5-DOM-04: svg-inspector remove script, eventos, foreignObject e links javascript: do SVG', async () => {
    await mount(SvgInspector);
    const textarea = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Código SVG"]')!;
    const ns = 'http:' + '//www.w3.org/2000/svg';
    const evil = `<svg xmlns="${ns}" viewBox="0 0 10 10" onload="window.__xss=1">
      <script>window.__xss=2</script>
      <foreignObject><iframe src="javascript:window.__xss=3"></iframe></foreignObject>
      <a href="javascript:window.__xss=4"><rect width="10" height="10" onclick="window.__xss=5"/></a>
      <animate attributeName="href" to="javascript:window.__xss=6"/>
      <circle cx="5" cy="5" r="4" fill="red"/>
    </svg>`;
    await typeInto(textarea, evil);
    await wait(100);

    const img = container.querySelector<HTMLImageElement>('img[alt="Pré-visualização do SVG"]')!;
    expect(img).not.toBeNull();
    expect(img.src.startsWith('data:image/svg+xml;base64,')).toBe(true);
    const shown = Buffer.from(img.src.split(',')[1], 'base64').toString('utf8');
    expect(shown).toContain('<circle');
    expect(shown).not.toMatch(/<script|foreignObject|onload|onclick|javascript:/i);

    // O código otimizado exportado também sai limpo, e o aviso do original aparece.
    const code = container.querySelector('pre')!.textContent!;
    expect(code).toContain('viewBox="0 0 10 10"');
    expect(code).not.toMatch(/<script|onload|onclick|javascript:/i);
    expect(container.textContent).toContain('Eles foram removidos na versão sanitizada');
    expect(globalThis.__xss).toBeUndefined();
  });
});
