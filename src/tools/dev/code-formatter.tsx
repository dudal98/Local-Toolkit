import { useMemo, useState } from 'react';
import { CheckboxField, ChipGroup, CopyButton, DownloadButton, Panel, SelectField, TextField, TextFileButton, downloadTextFile } from '../../components/ui';
import { formatBytes } from '../../utils/file';
import { formatCss, formatHtml, minifyCss, minifyHtml } from '../../utils/code-format';
import { pick } from '../../i18n';

type Lang = 'html' | 'css';
type Mode = 'format' | 'minify';

const SAMPLES: Record<Lang, string> = {
  html: `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Loja</title><style>body{margin:0;font-family:sans-serif}.card{padding:16px;border-radius:8px}</style></head><body><header class="topo"><h1>Bem-vindo</h1><nav><ul><li><a href="/">Início</a></li><li><a href="/produtos">Produtos</a></li></ul></nav></header><main><p>Frete grátis acima de <strong>R$ 199</strong>.</p><!-- vitrine --><div class="card"><img src="cafe.png" alt="Café"><button type="button">Comprar</button></div></main></body></html>`,
  css: `/* Botões */ .btn,.btn-primario{display:inline-flex;align-items:center;padding:8px 16px;border-radius:8px}.btn:hover{opacity:.9}@media (max-width:600px){.btn{width:100%;padding:12px}}`,
};

const SAMPLES_EN: Record<Lang, string> = {
  html: `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Shop</title><style>body{margin:0;font-family:sans-serif}.card{padding:16px;border-radius:8px}</style></head><body><header class="top"><h1>Welcome</h1><nav><ul><li><a href="/">Home</a></li><li><a href="/products">Products</a></li></ul></nav></header><main><p>Free shipping over <strong>$199</strong>.</p><!-- showcase --><div class="card"><img src="coffee.png" alt="Coffee"><button type="button">Buy</button></div></main></body></html>`,
  css: `/* Buttons */ .btn,.btn-primary{display:inline-flex;align-items:center;padding:8px 16px;border-radius:8px}.btn:hover{opacity:.9}@media (max-width:600px){.btn{width:100%;padding:12px}}`,
};

export default function CodeFormatter() {
  const [lang, setLang] = useState<Lang>('html');
  const [mode, setMode] = useState<Mode>('format');
  const [inputs, setInputs] = useState<Record<Lang, string>>(() => pick(SAMPLES, SAMPLES_EN));
  const [indent, setIndent] = useState<'2' | '4'>('2');
  const [keepComments, setKeepComments] = useState(false);
  const input = inputs[lang];

  const output = useMemo(() => {
    if (!input.trim()) return '';
    const n = Number(indent);
    if (lang === 'css') return mode === 'format' ? formatCss(input, n) : minifyCss(input);
    return mode === 'format' ? formatHtml(input, n) : minifyHtml(input, { removeComments: !keepComments, minifyStyles: true });
  }, [input, lang, mode, indent, keepComments]);

  const inBytes = new TextEncoder().encode(input).length;
  const outBytes = new TextEncoder().encode(output).length;
  const saved = inBytes ? Math.round((1 - outBytes / inBytes) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <ChipGroup value={lang} onChange={setLang} options={[{ id: 'html', label: 'HTML' }, { id: 'css', label: 'CSS' }]} />
        <ChipGroup value={mode} onChange={setMode} options={[{ id: 'format', label: 'Formatar' }, { id: 'minify', label: 'Minificar' }]} />
      </div>
      <Panel title="Entrada">
        <TextField label={`Código ${lang.toUpperCase()}`} value={input} onChange={(v) => setInputs((p) => ({ ...p, [lang]: v }))} multiline rows={10} />
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <TextFileButton accept={lang === 'html' ? '.html,.htm,.xhtml,.svg,text/html' : '.css,text/css'} onText={(t) => setInputs((p) => ({ ...p, [lang]: t }))} />
          {mode === 'format' && (
            <div className="w-36">
              <SelectField label="Recuo" value={indent} onChange={setIndent} options={[{ id: '2', label: '2 espaços' }, { id: '4', label: '4 espaços' }]} />
            </div>
          )}
          {mode === 'minify' && lang === 'html' && <CheckboxField label="Manter comentários" checked={keepComments} onChange={setKeepComments} />}
        </div>
      </Panel>
      <Panel title="Resultado">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {formatBytes(inBytes)} → {formatBytes(outBytes)}
            {mode === 'minify' && inBytes > 0 && ` (${saved}% menor)`}
          </span>
          <CopyButton text={output} />
        </div>
        <pre className="max-h-[28rem] overflow-auto rounded-lg bg-slate-100 p-3 font-mono text-xs text-slate-800 dark:bg-slate-950 dark:text-slate-200">{output}</pre>
        <div className="mt-3">
          <DownloadButton onClick={() => downloadTextFile(output, `codigo${mode === 'minify' ? '.min' : ''}.${lang}`, lang === 'html' ? 'text/html' : 'text/css')} disabled={!output}>
            Baixar
          </DownloadButton>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {lang === 'html'
            ? 'Conteúdo de <pre>, <textarea> e <script> é preservado. Elementos curtos com só texto ficam numa linha.'
            : 'Strings, calc() e comentários /*! … */ (licenças) são preservados.'}
        </p>
      </Panel>
    </div>
  );
}
