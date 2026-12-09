import { useMemo, useState } from 'react';
import { CodeBlock, ColorField, Panel, SelectField, TextField } from '../../components/ui';
import { buildMetaTagsHtml, type MetaTagsInput } from '../../utils/meta-tags';
import { pick } from '../../i18n';

export default function MetaTagsGenerator() {
  const [m, setM] = useState<MetaTagsInput>({
    title: pick('Local Toolkit — Ferramentas 100% no navegador', 'Local Toolkit — 100% in-browser tools'),
    description: pick('Mais de 150 utilitários offline para imagens, PDFs, áudio, vídeo, dados e desenvolvimento.', 'Over 150 offline utilities for images, PDFs, audio, video, data and development.'),
    url: '',
    siteName: 'Local Toolkit',
    imageUrl: '',
    author: '',
    robots: 'index, follow',
    twitterCard: 'summary_large_image',
    themeColor: '#8fd13f',
    locale: 'pt_BR',
  });

  const set = <K extends keyof MetaTagsInput>(k: K, v: MetaTagsInput[K]) => setM((p) => ({ ...p, [k]: v }));
  const html = useMemo(() => buildMetaTagsHtml(m), [m]);

  const domain = useMemo(() => {
    try {
      return new URL(m.url).hostname;
    } catch {
      return m.url || pick('exemplo.com.br', 'example.com');
    }
  }, [m.url]);

  return (
    <div className="space-y-4">
      <Panel title="Informações da página">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <TextField label={`Título (${m.title.length}/60 recomendados)`} value={m.title} onChange={(v) => set('title', v)} />
          </div>
          <TextField label="Nome do site (og:site_name)" value={m.siteName} onChange={(v) => set('siteName', v)} />
          <div className="sm:col-span-2">
            <TextField label={`Descrição (${m.description.length}/160 recomendados)`} value={m.description} onChange={(v) => set('description', v)} multiline rows={2} />
          </div>
          <TextField label="URL canônica" value={m.url} onChange={(v) => set('url', v)} placeholder={pick('https://exemplo.com.br/', 'https://example.com/')} />
          <TextField label="URL da imagem (Open Graph 1200×630)" value={m.imageUrl} onChange={(v) => set('imageUrl', v)} placeholder={pick('https://exemplo.com.br/og-image.png', 'https://example.com/og-image.png')} />
          <SelectField
            label="Indexação (robots)"
            value={m.robots}
            onChange={(v) => set('robots', v)}
            options={[
              { id: 'index, follow', label: 'Indexar e seguir links (index, follow)' },
              { id: 'index, nofollow', label: 'Indexar sem seguir (index, nofollow)' },
              { id: 'noindex, nofollow', label: 'Não indexar (noindex, nofollow)' },
            ]}
          />
          <SelectField
            label="Formato no X / Twitter"
            value={m.twitterCard}
            onChange={(v) => set('twitterCard', v)}
            options={[
              { id: 'summary_large_image', label: 'Imagem grande (summary_large_image)' },
              { id: 'summary', label: 'Cartão compacto (summary)' },
            ]}
          />
          <ColorField label="Cor do tema (theme-color)" value={m.themeColor} onChange={(v) => set('themeColor', v)} />
          <TextField label="Autor (opcional)" value={m.author} onChange={(v) => set('author', v)} />
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Prévia no Google">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs text-slate-600 dark:text-slate-400">{m.url || pick('seu-site.com.br', 'your-site.com')}</p>
            <p className="mt-0.5 text-lg font-medium text-blue-700 dark:text-blue-400">{m.title || 'Título da página'}</p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{m.description || 'Descrição exibida nos resultados de busca.'}</p>
          </div>
        </Panel>

        <Panel title="Prévia ao compartilhar (WhatsApp / LinkedIn / X)">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex h-28 items-center justify-center bg-slate-200 text-xs text-slate-500 dark:bg-slate-800">
              {m.imageUrl ? `Imagem: ${m.imageUrl}` : 'Sem imagem configurada'}
            </div>
            <div className="p-3">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">{domain}</p>
              <p className="font-semibold text-slate-900 dark:text-slate-100">{m.title || 'Título do link'}</p>
              <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{m.description}</p>
            </div>
          </div>
        </Panel>
      </div>

      <Panel title="Código HTML (<head>)">
        <CodeBlock code={html} label="HTML" />
      </Panel>
    </div>
  );
}
