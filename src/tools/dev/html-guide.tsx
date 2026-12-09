import { useMemo, useState } from 'react';
import { ChipGroup, CodeBlock, Panel, TextField } from '../../components/ui';
import { tx, pick } from '../../i18n';

type Category = 'todos' | 'estrutura' | 'semantica' | 'texto' | 'midia' | 'listas' | 'formularios';

interface HtmlTagRef {
  cat: Exclude<Category, 'todos'>;
  tag: string;
  title: string;
  desc: string;
  code: string;
}

const HTML_TAGS: readonly HtmlTagRef[] = [
  {
    cat: 'estrutura',
    tag: '<!DOCTYPE html>',
    title: 'Documento HTML5 completo',
    desc: 'Estrutura mínima recomendada com charset UTF-8, viewport responsivo e título.',
    code: `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Minha Página</title>
</head>
<body>
  <main><h1>Olá!</h1></main>
</body>
</html>`,
  },
  {
    cat: 'estrutura',
    tag: '<link> & <script>',
    title: 'CSS e JavaScript externos',
    desc: 'Conecta folhas de estilo no <head> e scripts com defer para não travar a renderização.',
    code: `<link rel="stylesheet" href="estilos.css" />
<script src="app.js" defer></script>`,
  },
  {
    cat: 'semantica',
    tag: '<header>, <nav>, <main>, <footer>',
    title: 'Regiões principais da página',
    desc: 'Facilitam a leitura por leitores de tela e mecanismos de busca (SEO).',
    code: `<header>
  <nav aria-label="Principal">
    <a href="#inicio">Início</a>
    <a href="#sobre">Sobre</a>
  </nav>
</header>
<main>
  <article>
    <h1>Título do artigo</h1>
    <p>Conteúdo principal.</p>
  </article>
</main>
<footer>© 2026</footer>`,
  },
  {
    cat: 'semantica',
    tag: '<section>, <aside>, <details>',
    title: 'Seções e acordeão nativo',
    desc: '<details> + <summary> criam um bloco expansível sem precisar de JavaScript.',
    code: `<section aria-labelledby="faq">
  <h2 id="faq">Perguntas frequentes</h2>
  <details>
    <summary>Funciona sem JavaScript?</summary>
    <p>Sim! O navegador cuida de abrir e fechar.</p>
  </details>
</section>`,
  },
  {
    cat: 'texto',
    tag: '<h1>–<h6>, <p>, <strong>, <em>',
    title: 'Títulos e ênfase de texto',
    desc: 'Use apenas um <h1> por página e siga a hierarquia (h2 → h3).',
    code: `<h1>Título principal</h1>
<p>Texto com <strong>importância forte</strong>, <em>ênfase</em>, <mark>destaque</mark> e <code>código</code>.</p>`,
  },
  {
    cat: 'texto',
    tag: '<a href>',
    title: 'Links e âncoras',
    desc: 'Links externos em nova aba devem usar rel="noopener noreferrer".',
    code: `<a href="/pagina" target="_blank" rel="noopener noreferrer">Abrir página</a>
<a href="mailto:contato@exemplo.com">Enviar e-mail</a>`,
  },
  {
    cat: 'midia',
    tag: '<img>, <figure>, <picture>',
    title: 'Imagens acessíveis e responsivas',
    desc: 'Sempre informe alt descritivo, width/height para evitar saltos de layout e loading="lazy".',
    code: `<figure>
  <img src="foto.webp" alt="Descrição da foto" width="800" height="450" loading="lazy" />
  <figcaption>Legenda da imagem</figcaption>
</figure>`,
  },
  {
    cat: 'midia',
    tag: '<video> & <audio>',
    title: 'Vídeo e áudio nativos',
    desc: 'Player embutido com controles nativos e múltiplas fontes.',
    code: `<video controls width="640" preload="metadata">
  <source src="video.mp4" type="video/mp4" />
</video>
<audio controls src="audio.mp3"></audio>`,
  },
  {
    cat: 'listas',
    tag: '<ul>, <ol>, <table>',
    title: 'Listas e tabelas acessíveis',
    desc: 'Use <thead>, <tbody>, <th scope="col"> e <caption> nas tabelas.',
    code: `<ul>
  <li>Item não ordenado</li>
</ul>
<table>
  <caption>Preços</caption>
  <thead>
    <tr><th scope="col">Plano</th><th scope="col">Valor</th></tr>
  </thead>
  <tbody>
    <tr><td>Básico</td><td>R$ 29</td></tr>
  </tbody>
</table>`,
  },
  {
    cat: 'formularios',
    tag: '<form>, <label>, <input>, <button>',
    title: 'Formulários acessíveis e validação nativa',
    desc: 'Associe sempre <label for="..."> ao id do campo; use type adequado (email, number, date).',
    code: `<form>
  <label for="email">E-mail</label>
  <input id="email" name="email" type="email" required placeholder="voce@exemplo.com" />

  <label for="plano">Plano</label>
  <select id="plano" name="plano">
    <option value="free">Gratuito</option>
    <option value="pro">Pro</option>
  </select>

  <button type="submit">Enviar</button>
</form>`,
  },
];

/** Exemplos em inglês, pela tag. */
const CODE_EN: Readonly<Record<string, string>> = {
  '<!DOCTYPE html>': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>My Page</title>
</head>
<body>
  <main><h1>Hello!</h1></main>
</body>
</html>`,
  '<link> & <script>': `<link rel="stylesheet" href="styles.css" />
<script src="app.js" defer></script>`,
  '<header>, <nav>, <main>, <footer>': `<header>
  <nav aria-label="Main">
    <a href="#home">Home</a>
    <a href="#about">About</a>
  </nav>
</header>
<main>
  <article>
    <h1>Article title</h1>
    <p>Main content.</p>
  </article>
</main>
<footer>© 2026</footer>`,
  '<section>, <aside>, <details>': `<section aria-labelledby="faq">
  <h2 id="faq">Frequently asked questions</h2>
  <details>
    <summary>Does it work without JavaScript?</summary>
    <p>Yes! The browser handles opening and closing.</p>
  </details>
</section>`,
  '<h1>–<h6>, <p>, <strong>, <em>': `<h1>Main heading</h1>
<p>Text with <strong>strong importance</strong>, <em>emphasis</em>, <mark>highlight</mark> and <code>code</code>.</p>`,
  '<a href>': `<a href="/page" target="_blank" rel="noopener noreferrer">Open page</a>
<a href="mailto:contact@example.com">Send email</a>`,
  '<img>, <figure>, <picture>': `<figure>
  <img src="photo.webp" alt="Photo description" width="800" height="450" loading="lazy" />
  <figcaption>Image caption</figcaption>
</figure>`,
  '<ul>, <ol>, <table>': `<ul>
  <li>Unordered item</li>
</ul>
<table>
  <caption>Prices</caption>
  <thead>
    <tr><th scope="col">Plan</th><th scope="col">Price</th></tr>
  </thead>
  <tbody>
    <tr><td>Basic</td><td>$29</td></tr>
  </tbody>
</table>`,
  '<form>, <label>, <input>, <button>': `<form>
  <label for="email">Email</label>
  <input id="email" name="email" type="email" required placeholder="you@example.com" />

  <label for="plan">Plan</label>
  <select id="plan" name="plan">
    <option value="free">Free</option>
    <option value="pro">Pro</option>
  </select>

  <button type="submit">Send</button>
</form>`,
};

export default function HtmlGuide() {
  const [cat, setCat] = useState<Category>('todos');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return HTML_TAGS.filter((t) => {
      if (cat !== 'todos' && t.cat !== cat) return false;
      if (q && !t.tag.toLowerCase().includes(q) && !t.title.toLowerCase().includes(q) && !t.desc.toLowerCase().includes(q) && !t.code.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [cat, search]);

  return (
    <div className="space-y-4">
      <Panel title="Filtrar tags HTML5">
        <div className="space-y-3">
          <TextField label="Buscar tag, atributo ou assunto" value={search} onChange={setSearch} placeholder="Ex.: form, table, details, img, meta…" />
          <ChipGroup
            value={cat}
            onChange={setCat}
            options={[
              { id: 'todos', label: 'Todas' },
              { id: 'estrutura', label: 'Estrutura' },
              { id: 'semantica', label: 'Semântica' },
              { id: 'texto', label: 'Texto & Links' },
              { id: 'midia', label: 'Imagem, Áudio & Vídeo' },
              { id: 'listas', label: 'Listas & Tabelas' },
              { id: 'formularios', label: 'Formulários' },
            ]}
          />
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        {filtered.map((item) => (
          <Panel key={item.tag} title={`${item.tag} — ${tx(item.title)}`}>
            <p className="mb-3 text-xs text-slate-600 dark:text-slate-400">{item.desc}</p>
            <CodeBlock code={pick(item.code, CODE_EN[item.tag] ?? item.code)} label="HTML" />
          </Panel>
        ))}
      </div>
    </div>
  );
}
