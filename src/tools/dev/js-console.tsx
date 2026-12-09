import { useRef, useState } from 'react';
import { Play, ShieldCheck, Square } from 'lucide-react';
import { CodeArea, ConsoleView, SandboxFrame } from '../../components/sandbox';
import { ActionButton, CopyButton, Panel, SelectField } from '../../components/ui';
import { consoleExamples, buildConsoleDoc, type ConsoleMessage } from '../../utils/playground';

export default function JsConsole() {
  const EXAMPLES = consoleExamples();
  const [code, setCode] = useState(EXAMPLES[0].code);
  const [example, setExample] = useState(EXAMPLES[0].id);
  const [doc, setDoc] = useState('');
  const [logs, setLogs] = useState<ConsoleMessage[]>([]);
  const [running, setRunning] = useState(false);
  const runs = useRef(0);
  const startedAt = useRef(0);
  const [elapsed, setElapsed] = useState<number | null>(null);

  const run = () => {
    runs.current += 1;
    setLogs([]);
    setElapsed(null);
    setRunning(true);
    startedAt.current = performance.now();
    setDoc(buildConsoleDoc(code) + `\n<!-- execução ${runs.current} -->`);
  };

  // Trocar o documento destrói o iframe anterior, encerrando timers e promessas pendentes.
  const stop = () => {
    setDoc('<!DOCTYPE html><title>parado</title>');
    setRunning(false);
  };

  const onMessage = (m: ConsoleMessage) => {
    if (m.level === 'result') {
      setRunning(false);
      setElapsed(Math.round(performance.now() - startedAt.current));
    }
    setLogs((l) => [...l.slice(-499), m]);
  };

  return (
    <div className="space-y-4">
      <Panel>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div className="w-48">
            <SelectField
              label="Exemplo"
              value={example}
              onChange={(id) => {
                setExample(id);
                const ex = EXAMPLES.find((e) => e.id === id);
                if (ex) setCode(ex.code);
              }}
              options={EXAMPLES.map((e) => ({ id: e.id, label: e.label }))}
            />
          </div>
          <ActionButton icon={<Play className="h-4 w-4" />} onClick={run}>
            Executar
          </ActionButton>
          {running && (
            <ActionButton variant="secondary" icon={<Square className="h-4 w-4" />} onClick={stop}>
              Parar
            </ActionButton>
          )}
          <CopyButton text={code} label="Copiar código" />
          <span className="flex-1" />
          <span className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" /> Isolado e sem internet
          </span>
        </div>
        <CodeArea label="JavaScript (await liberado)" value={code} onChange={setCode} onRun={run} rows={14} />
        <p className="mt-2 text-xs text-slate-500">
          Ctrl+Enter executa. O código roda num ambiente isolado, sem acesso a este site nem à internet. Um laço infinito pode travar a aba: nesse caso, recarregue a página.
        </p>
      </Panel>
      <Panel title={`Saída${elapsed !== null ? ` · ${elapsed} ms` : running ? ' · executando…' : ''}`}>
        <ConsoleView messages={logs} empty="Clique em Executar para ver o resultado." />
        <button type="button" onClick={() => setLogs([])} className="mt-2 text-sm underline">
          Limpar saída
        </button>
      </Panel>
      {doc && <SandboxFrame srcDoc={doc} title="Ambiente de execução" onMessage={onMessage} className="hidden" />}
    </div>
  );
}
