import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, ShieldCheck } from 'lucide-react';
import { CodeArea, ConsoleView, SandboxFrame } from '../../components/sandbox';
import { ActionButton, CheckboxField, ChipGroup, DownloadButton, Panel, SelectField, downloadTextFile } from '../../components/ui';
import { playgroundTemplates, buildPlaygroundDoc, buildStandaloneHtml, type ConsoleMessage } from '../../utils/playground';

type Tab = 'html' | 'css' | 'js';
type Device = 'full' | 'tablet' | 'phone';

const DRAFT_KEY = 'local-toolkit:editor-web';
const DEVICE_WIDTH: Record<Device, string> = { full: '100%', tablet: '768px', phone: '375px' };

/** Rascunho igual ao exemplo inicial (em qualquer idioma) não é trabalho do usuário. */
const isStarterHtml = (html: string) => html.includes('<h1>Olá, mundo!</h1>') || html.includes('<h1>Hello, world!</h1>');

export default function WebPlayground() {
  const TEMPLATES = playgroundTemplates();
  const start = TEMPLATES.find((t) => t.id === 'hello')!;
  const [code, setCode] = useState({ html: start.html, css: start.css, js: start.js });
  const [tab, setTab] = useState<Tab>('html');
  const [auto, setAuto] = useState(true);
  const [device, setDevice] = useState<Device>('full');
  const [template, setTemplate] = useState('hello');
  const [doc, setDoc] = useState('');
  const [logs, setLogs] = useState<ConsoleMessage[]>([]);
  const runs = useRef(0);
  const loaded = useRef(false);

  // Rascunho salvo só neste navegador.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const d = JSON.parse(saved) as { html?: string; css?: string; js?: string };
        // O exemplo inicial sem alterações segue o idioma escolhido.
        if (typeof d.html === 'string' && !isStarterHtml(d.html)) setCode({ html: d.html, css: d.css ?? '', js: d.js ?? '' });
      }
    } catch {
      /* sem rascunho */
    }
    loaded.current = true;
  }, []);

  const run = useCallback(() => {
    runs.current += 1;
    setLogs([]);
    // O comentário com o número da execução força o iframe a recarregar mesmo sem mudanças.
    setDoc(buildPlaygroundDoc(code).doc + `\n<!-- execução ${runs.current} -->`);
  }, [code]);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(code));
    } catch {
      /* armazenamento cheio ou bloqueado */
    }
    if (!auto) return;
    const t = window.setTimeout(run, 700);
    return () => window.clearTimeout(t);
  }, [code, auto, run]);

  useEffect(() => {
    if (!doc) run();
    // Primeira execução ao abrir.
  }, [doc, run]);

  const pickTemplate = (id: string) => {
    const t = TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    setTemplate(id);
    setCode({ html: t.html, css: t.css, js: t.js });
  };

  const errors = useMemo(() => logs.filter((l) => l.level === 'error').length, [logs]);
  const set = (k: Tab) => (v: string) => setCode((c) => ({ ...c, [k]: v }));
  const labels: Record<Tab, string> = { html: 'HTML (conteúdo do <body>)', css: 'CSS', js: 'JavaScript' };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56">
          <SelectField label="Modelo" value={template} onChange={pickTemplate} options={TEMPLATES.map((t) => ({ id: t.id, label: t.label }))} />
        </div>
        <ActionButton icon={<Play className="h-4 w-4" />} onClick={run}>
          Executar
        </ActionButton>
        <div className="pb-1">
          <CheckboxField label="Atualizar enquanto digito" checked={auto} onChange={setAuto} />
        </div>
        <span className="flex-1" />
        <DownloadButton onClick={() => downloadTextFile(buildStandaloneHtml({ ...code, title: 'Meu projeto' }), 'meu-projeto.html', 'text/html')}>Baixar .html</DownloadButton>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel>
          <ChipGroup
            value={tab}
            onChange={setTab}
            options={[
              { id: 'html', label: `HTML${code.html ? '' : ' (vazio)'}` },
              { id: 'css', label: `CSS${code.css ? '' : ' (vazio)'}` },
              { id: 'js', label: `JS${code.js ? '' : ' (vazio)'}` },
            ]}
          />
          <div className="mt-3">
            <CodeArea key={tab} label={labels[tab]} value={code[tab]} onChange={set(tab)} onRun={run} rows={20} />
          </div>
          <p className="mt-2 text-xs text-slate-500">Ctrl+Enter executa. Tab indenta. O rascunho fica salvo só neste navegador.</p>
        </Panel>
        <Panel>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <ChipGroup value={device} onChange={setDevice} options={[{ id: 'full', label: 'Inteira' }, { id: 'tablet', label: 'Tablet' }, { id: 'phone', label: 'Celular' }]} />
            <span className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400" title="O código roda isolado, sem acesso à internet nem a este site">
              <ShieldCheck className="h-4 w-4" /> Isolado e sem internet
            </span>
          </div>
          <div className="overflow-auto rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-950">
            <SandboxFrame srcDoc={doc} title="Prévia do código" onMessage={(m) => setLogs((l) => [...l.slice(-199), m])} className="mx-auto block h-[460px] bg-white" style={{ width: DEVICE_WIDTH[device] }} />
          </div>
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>
                Console {errors > 0 && <span className="ml-1 rounded bg-red-600 px-1.5 text-white">{errors} erro(s)</span>}
              </span>
              <button type="button" onClick={() => setLogs([])} className="font-normal underline">
                Limpar
              </button>
            </div>
            <ConsoleView messages={logs} empty="Use console.log() no JavaScript para ver mensagens aqui." />
          </div>
        </Panel>
      </div>
    </div>
  );
}
