import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Languages, Loader2, X } from 'lucide-react';
import { ActionButton, CheckboxField, CopyButton, ErrorNote, Panel, SelectField, TextFileButton, downloadTextFile } from '../../components/ui';
import { LANGUAGES, planRoute, translate, type LangId } from '../../utils/translate';
import { formatBytes } from '../../utils/file';

const PREFS_KEY = 'local-toolkit:offline-translator';

function loadPrefs(): { from: LangId; to: LangId } {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '');
    const ok = (v: unknown): v is LangId => LANGUAGES.some((l) => l.id === v);
    if (ok(p.from) && ok(p.to)) return p;
  } catch {
    /* sem preferências salvas */
  }
  return { from: 'en', to: 'pt' };
}

export default function OfflineTranslator() {
  const [from, setFrom] = useState<LangId>(() => loadPrefs().from);
  const [to, setTo] = useState<LangId>(() => loadPrefs().to);
  const [source, setSource] = useState('');
  const [output, setOutput] = useState('');
  const [careful, setCareful] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ from, to }));
  }, [from, to]);
  useEffect(() => () => abort.current?.abort(), []);

  const route = planRoute(from, to);
  const viaEnglish = route.length === 2;

  const swap = () => {
    setFrom(to);
    setTo(from);
    if (output) {
      setSource(output);
      setOutput('');
    }
  };

  const run = async () => {
    if (!source.trim() || !route.length) return;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setError(null);
    setOutput('');
    setProgress(0);
    setElapsed(null);
    setBusy('Preparando a IA…');
    const t0 = performance.now();
    try {
      const text = await translate(source, {
        from,
        to,
        careful,
        signal: ctrl.signal,
        onDownload: (p) =>
          setBusy(p.ratio < 1 ? `Baixando o modelo de tradução (só na primeira vez): ${Math.round(p.ratio * 100)}% de ${formatBytes(p.totalBytes)}` : 'Traduzindo…'),
        onProgress: (ratio, partial) => {
          setProgress(ratio);
          setBusy(viaEnglish && !partial ? 'Traduzindo (passo 1 de 2: para o inglês)…' : 'Traduzindo…');
          if (partial) setOutput(partial);
        },
      });
      setOutput(text);
      setElapsed((performance.now() - t0) / 1000);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        setError(e instanceof Error ? `A IA não conseguiu traduzir: ${e.message}` : 'A IA não conseguiu traduzir o texto.');
      }
    } finally {
      setBusy(null);
      if (abort.current === ctrl) abort.current = null;
    }
  };

  const langOptions = LANGUAGES.map((l) => ({ id: l.id, label: l.label }));
  const label = (id: LangId) => LANGUAGES.find((l) => l.id === id)!.label;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[160px] flex-1">
          <SelectField label="De" value={from} onChange={setFrom} options={langOptions} />
        </div>
        <ActionButton variant="secondary" icon={<ArrowLeftRight className="h-4 w-4" />} onClick={swap} disabled={!!busy}>
          Inverter
        </ActionButton>
        <div className="min-w-[160px] flex-1">
          <SelectField label="Para" value={to} onChange={setTo} options={langOptions} />
        </div>
      </div>
      {viaEnglish && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          De {label(from).toLowerCase()} para {label(to).toLowerCase()} a tradução passa pelo inglês (dois passos), então demora o dobro e pode perder um pouco de nuance.
        </p>
      )}
      {from === to && <p className="text-xs text-amber-700 dark:text-amber-400">Escolha idiomas diferentes.</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`Texto em ${label(from).toLowerCase()}`}>
          <textarea
            value={source}
            onChange={(e) => setSource(e.target.value)}
            rows={12}
            placeholder="Cole ou digite o texto aqui…"
            aria-label="Texto original"
            className="w-full resize-y rounded border-2 border-black bg-white p-2 text-sm dark:border-slate-600 dark:bg-slate-900"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>{source.length.toLocaleString('pt-BR')} caracteres</span>
            <TextFileButton accept=".txt,.md,.srt,.vtt,text/plain" onText={(t) => setSource(t)} label="Abrir .txt" />
          </div>
        </Panel>
        <Panel title={`Tradução em ${label(to).toLowerCase()}${elapsed ? ` · ${elapsed.toFixed(1)} s` : ''}`}>
          <textarea
            value={output}
            readOnly
            rows={12}
            placeholder="A tradução aparece aqui."
            aria-label="Tradução"
            className="w-full resize-y rounded border-2 border-black bg-slate-50 p-2 text-sm dark:border-slate-600 dark:bg-slate-800"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <CopyButton text={output} />
            <ActionButton variant="secondary" onClick={() => downloadTextFile(output, `traducao-${to}.txt`)} disabled={!output}>
              Baixar .txt
            </ActionButton>
          </div>
        </Panel>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <ActionButton icon={<Languages className="h-4 w-4" />} onClick={run} disabled={!!busy || !source.trim() || from === to}>
          Traduzir
        </ActionButton>
        {busy && (
          <ActionButton variant="secondary" icon={<X className="h-4 w-4" />} onClick={() => abort.current?.abort()}>
            Cancelar
          </ActionButton>
        )}
        <CheckboxField label="Modo caprichado (melhor, porém ~3× mais lento)" checked={careful} onChange={setCareful} />
      </div>
      {busy && (
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin" /> {busy}
          </p>
          <div className="h-2 overflow-hidden rounded bg-slate-200 dark:bg-slate-700">
            <div className="h-full bg-indigo-500 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        </div>
      )}
      <ErrorNote message={error} />

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Tradução feita por IA no seu navegador: o texto não sai do seu computador. Na primeira vez são baixados ~113 MB por modelo (um para traduzir do inglês, outro para
        o inglês), que ficam guardados e depois funcionam até sem internet. Modelos Opus-MT de Helsinki-NLP (Universidade de Helsinque), licença CC-BY 4.0. A qualidade
        é boa para entender textos, mas revise antes de publicar.
      </p>
    </div>
  );
}
