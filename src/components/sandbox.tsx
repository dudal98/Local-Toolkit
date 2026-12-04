import { useEffect, useRef, type KeyboardEvent } from 'react';
import { SANDBOX_ATTR, type ConsoleMessage } from '../utils/playground';
import { tx } from '../i18n';

/**
 * iframe isolado: origem opaca (sem allow-same-origin) e, dentro do documento, CSP sem rede.
 * Só aceita mensagens que vêm do próprio iframe.
 */
export function SandboxFrame({
  srcDoc,
  title,
  onMessage,
  frameRef,
  className = '',
  style,
}: {
  srcDoc: string;
  title: string;
  onMessage?: (m: ConsoleMessage) => void;
  frameRef?: React.MutableRefObject<HTMLIFrameElement | null>;
  className?: string;
  style?: React.CSSProperties;
}) {
  const own = useRef<HTMLIFrameElement | null>(null);
  const handler = useRef(onMessage);
  handler.current = onMessage;

  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (!own.current || e.source !== own.current.contentWindow) return;
      const d = e.data as ConsoleMessage | null;
      if (d && d.__lt === 1 && typeof d.text === 'string') handler.current?.(d);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, []);

  return (
    <iframe
      ref={(el) => {
        own.current = el;
        if (frameRef) frameRef.current = el;
      }}
      title={title}
      sandbox={SANDBOX_ATTR}
      srcDoc={srcDoc}
      referrerPolicy="no-referrer"
      className={className}
      style={style}
    />
  );
}

/** Área de código: fonte monoespaçada, Tab insere dois espaços e Ctrl/⌘+Enter executa. */
export function CodeArea({ value, onChange, label, onRun, rows = 14, placeholder }: { value: string; onChange: (v: string) => void; label: string; onRun?: () => void; rows?: number; placeholder?: string }) {
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && onRun) {
      e.preventDefault();
      onRun();
      return;
    }
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const el = e.currentTarget;
      const { selectionStart: a, selectionEnd: b } = el;
      const next = value.slice(0, a) + '  ' + value.slice(b);
      onChange(next);
      requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2));
    }
  };
  const lines = value.split('\n').length;
  return (
    <label className="block">
      <span className="mb-1 flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
        {label}
        <span className="font-normal text-slate-400">{lines} linha(s)</span>
      </span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKey}
        rows={rows}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder={placeholder}
        className="w-full resize-y rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-[13px] leading-relaxed text-slate-900 focus:border-ink focus:outline-none dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-lime"
      />
    </label>
  );
}

const LEVEL_STYLE: Record<string, string> = {
  log: 'text-slate-800 dark:text-slate-200',
  info: 'text-sky-700 dark:text-sky-300',
  debug: 'text-slate-500',
  warn: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
  error: 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300',
  result: 'text-slate-400',
};

/** Lista de mensagens do console. */
export function ConsoleView({ messages, empty = 'Nada no console ainda.' }: { messages: readonly ConsoleMessage[]; empty?: string }) {
  // Rola só a caixa do console (scrollIntoView rolaria a página inteira).
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [messages.length]);
  return (
    <div ref={box} className="max-h-72 min-h-24 overflow-auto rounded-lg border border-slate-200 bg-white font-mono text-xs dark:border-slate-700 dark:bg-slate-950" role="log" aria-live="polite">
      {messages.length === 0 && <p className="p-3 text-slate-400">{tx(empty)}</p>}
      {messages.map((m, i) => (
        <div key={i} className={`flex gap-3 border-b border-slate-100 px-3 py-1.5 last:border-0 dark:border-slate-800 ${LEVEL_STYLE[m.level] ?? ''}`}>
          <span className="w-12 shrink-0 text-right tabular-nums text-slate-400">{m.level === 'result' ? '' : `${m.t} ms`}</span>
          <pre className="min-w-0 flex-1 whitespace-pre-wrap break-words">{m.level === 'result' ? '— fim da execução —' : m.text}</pre>
        </div>
      ))}
    </div>
  );
}
