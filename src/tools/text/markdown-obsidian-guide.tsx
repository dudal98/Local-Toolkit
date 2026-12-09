import { useMemo, useState } from 'react';
import { CheckboxField, ChipGroup, CodeBlock, CopyButton, Panel, TextField } from '../../components/ui';
import { extractWikilinks, obsidianToStandardMarkdown } from '../../utils/obsidian-md';
import { pick } from '../../i18n';

type Tab = 'guide' | 'converter';
type Group = 'todos' | 'links' | 'basico' | 'avancado';

interface Snippet {
  group: Exclude<Group, 'todos'>;
  title: string;
  desc: string;
  code: string;
}

const SNIPPETS: readonly Snippet[] = [
  { group: 'links', title: 'Link interno (Wikilink)', desc: 'Liga para outra nota do cofre pelo nome.', code: '[[Nome da Nota]]' },
  { group: 'links', title: 'Link com apelido (Alias)', desc: 'Mostra outro texto mantendo o destino.', code: '[[Nome da Nota|texto exibido]]' },
  { group: 'links', title: 'Link para título ou bloco', desc: 'Aponta direto para uma seção (#) ou bloco (^).', code: '[[Nota#Subtítulo]]\n[[Nota#^id-do-bloco]]' },
  { group: 'links', title: 'Incorporar nota ou imagem', desc: 'Exibe o conteúdo ou mídia dentro da nota atual.', code: '![[Outra Nota]]\n![[foto.png|400]]' },
  { group: 'basico', title: 'Títulos, negrito, itálico e destaque', desc: 'Formatação essencial de texto.', code: '# Título 1\n## Título 2\n**negrito** *itálico* ~~riscado~~ ==destacado==' },
  { group: 'basico', title: 'Listas e tarefas (checklists)', desc: 'Listas ordenadas, marcadores e caixas de seleção.', code: '- Item\n  - Subitem\n- [ ] Tarefa pendente\n- [x] Tarefa concluída' },
  { group: 'basico', title: 'Links externos e citações', desc: 'URLs padrão e blocos de citação.', code: '[Local Toolkit](https://dudal98.github.io/Local-Toolkit/)\n\n> Citação em bloco' },
  { group: 'avancado', title: 'Callouts (blocos de aviso)', desc: 'Caixas coloridas do Obsidian (note, tip, warning, danger, example).', code: '> [!TIP] Dica rápida\n> Use `Ctrl+O` para abrir notas.\n\n> [!WARNING] Atenção\n> Confira antes de apagar.' },
  { group: 'avancado', title: 'Tabelas', desc: 'Colunas com alinhamento à esquerda, centro ou direita.', code: '| Coluna A | Centro | Direita |\n| :--- | :---: | ---: |\n| Valor 1 | ok | R$ 100 |' },
  { group: 'avancado', title: 'Blocos de código e matemática', desc: 'Código com linguagem e fórmulas LaTeX/KaTeX.', code: '```ts\nconst ok = true;\n```\n\nInline: $E = mc^2$\n\n$$\n\\sum_{i=1}^n i = \\frac{n(n+1)}{2}\n$$' },
  { group: 'avancado', title: 'Propriedades (YAML) e notas de rodapé', desc: 'Metadados no topo da nota e referências.', code: '---\ntags: [estudo, projeto]\ndata: 2026-12-03\n---\n\nTexto com referência[^1].\n\n[^1]: Explicação no rodapé.' },
];

const SAMPLE_OBSIDIAN = `# Resumo do Projeto

Veja [[Arquitetura do Sistema|a arquitetura]] e [[Notas de Reunião#Decisões]].

![[diagrama.png|Esquema]]

> [!NOTE] Lembrete
> Converter antes de publicar no blog.`;

/** Exemplos em inglês, pelo código original. */
const CODE_EN: Readonly<Record<string, string>> = {
  '[[Nome da Nota]]': '[[Note Name]]',
  '[[Nome da Nota|texto exibido]]': '[[Note Name|displayed text]]',
  '[[Nota#Subtítulo]]\n[[Nota#^id-do-bloco]]': '[[Note#Subheading]]\n[[Note#^block-id]]',
  '![[Outra Nota]]\n![[foto.png|400]]': '![[Another Note]]\n![[photo.png|400]]',
  '# Título 1\n## Título 2\n**negrito** *itálico* ~~riscado~~ ==destacado==': '# Heading 1\n## Heading 2\n**bold** *italic* ~~strikethrough~~ ==highlighted==',
  '- Item\n  - Subitem\n- [ ] Tarefa pendente\n- [x] Tarefa concluída': '- Item\n  - Sub-item\n- [ ] Pending task\n- [x] Completed task',
  '[Local Toolkit](https://dudal98.github.io/Local-Toolkit/)\n\n> Citação em bloco': '[Local Toolkit](https://dudal98.github.io/Local-Toolkit/)\n\n> Block quote',
  '> [!TIP] Dica rápida\n> Use `Ctrl+O` para abrir notas.\n\n> [!WARNING] Atenção\n> Confira antes de apagar.': '> [!TIP] Quick tip\n> Use `Ctrl+O` to open notes.\n\n> [!WARNING] Warning\n> Double-check before deleting.',
  '| Coluna A | Centro | Direita |\n| :--- | :---: | ---: |\n| Valor 1 | ok | R$ 100 |': '| Column A | Center | Right |\n| :--- | :---: | ---: |\n| Value 1 | ok | $100 |',
  '---\ntags: [estudo, projeto]\ndata: 2026-12-03\n---\n\nTexto com referência[^1].\n\n[^1]: Explicação no rodapé.': '---\ntags: [study, project]\ndate: 2026-12-03\n---\n\nText with a reference[^1].\n\n[^1]: Explanation in the footnote.',
};

export default function MarkdownObsidianGuide() {
  const [tab, setTab] = useState<Tab>('guide');
  const [group, setGroup] = useState<Group>('todos');
  const [search, setSearch] = useState('');
  const [md, setMd] = useState(SAMPLE_OBSIDIAN);
  const [convertWikilinks, setConvertWikilinks] = useState(true);
  const [convertEmbeds, setConvertEmbeds] = useState(true);
  const [slugifyTargets, setSlugifyTargets] = useState(true);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SNIPPETS.filter((s) => {
      if (group !== 'todos' && s.group !== group) return false;
      if (q && !s.title.toLowerCase().includes(q) && !s.desc.toLowerCase().includes(q) && !s.code.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [group, search]);

  const converted = useMemo(
    () => obsidianToStandardMarkdown(md, { convertWikilinks, convertEmbeds, slugifyTargets }),
    [md, convertWikilinks, convertEmbeds, slugifyTargets],
  );
  const wikilinks = useMemo(() => extractWikilinks(md), [md]);

  return (
    <div className="space-y-4">
      <ChipGroup
        value={tab}
        onChange={setTab}
        options={[
          { id: 'guide', label: 'Guia Rápido (Obsidian & Markdown)' },
          { id: 'converter', label: `Conversor de Wikilinks (${wikilinks.length})` },
        ]}
      />

      {tab === 'guide' ? (
        <>
          <Panel title="Filtrar sintaxe">
            <div className="space-y-3">
              <TextField label="Buscar" value={search} onChange={setSearch} placeholder="Ex.: callout, tabela, link, código…" />
              <ChipGroup
                value={group}
                onChange={setGroup}
                options={[
                  { id: 'todos', label: 'Todos' },
                  { id: 'links', label: 'Links internos (Obsidian)' },
                  { id: 'basico', label: 'Sintaxe básica' },
                  { id: 'avancado', label: 'Avançado (Callouts, Tabelas, LaTeX)' },
                ]}
              />
            </div>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            {filtered.map((s) => (
              <Panel key={s.title} title={s.title}>
                <p className="mb-3 text-xs text-slate-600 dark:text-slate-400">{s.desc}</p>
                <CodeBlock code={pick(s.code, CODE_EN[s.code] ?? s.code)} label="Markdown" />
              </Panel>
            ))}
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <Panel title="Nota em Obsidian">
            <div className="space-y-3">
              <TextField label="Cole o texto com [[wikilinks]] e ![[embeds]]" value={md} onChange={setMd} multiline rows={7} />
              <div className="flex flex-wrap gap-4">
                <CheckboxField label="Converter [[wikilinks]] para [texto](arquivo.md)" checked={convertWikilinks} onChange={setConvertWikilinks} />
                <CheckboxField label="Converter ![[embeds]] para ![alt](arquivo)" checked={convertEmbeds} onChange={setConvertEmbeds} />
                <CheckboxField label="Gerar nomes de arquivo em slug (sem acentos/espaços)" checked={slugifyTargets} onChange={setSlugifyTargets} />
              </div>
            </div>
          </Panel>

          <Panel title="Markdown padrão convertido">
            <div className="mb-2 flex justify-end">
              <CopyButton text={converted} label="Copiar Markdown" />
            </div>
            <CodeBlock code={converted} label="Markdown" />
          </Panel>
        </div>
      )}
    </div>
  );
}
