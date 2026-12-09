import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { ActionButton, ChipGroup, Panel, TextField } from '../../components/ui';
import { ValueRows } from '../../components/calc-ui';
import { parseUserAgent } from '../../utils/user-agent';
import { pick } from '../../i18n';

type View = 'info' | 'ua' | 'keyboard';

interface KeyRecord {
  key: string;
  code: string;
  keyCode: number;
  location: number;
  modifiers: string;
  repeat: boolean;
}

const LOCATIONS = ['Padrão', 'Esquerda', 'Direita', 'Teclado numérico'];

function useViewport() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio });
  const [v, setV] = useState(read);
  useEffect(() => {
    const on = () => setV(read());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return v;
}

function InfoView() {
  const vp = useViewport();
  const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: { platform?: string; mobile?: boolean } };
  const ua = parseUserAgent(navigator.userAgent);
  const media = (q: string) => (window.matchMedia?.(q).matches ? 'sim' : 'não');
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const rows: Array<[string, string]> = [
    ['Navegador', `${ua.browser} ${ua.browserVersion}`.trim()],
    ['Motor', ua.engine],
    ['Sistema', `${ua.os} ${ua.osVersion}`.trim()],
    ['Tipo de aparelho', nav.userAgentData?.mobile ? 'Celular' : ua.device],
    ['Idiomas', navigator.languages?.join(', ') ?? navigator.language],
    ['Fuso horário', `${tz} (UTC${-new Date().getTimezoneOffset() >= 0 ? '+' : '−'}${Math.abs(new Date().getTimezoneOffset() / 60)})`],
    ['Tela', `${screen.width} × ${screen.height} px (${pick('área útil', 'usable area')} ${screen.availWidth} × ${screen.availHeight})`],
    ['Janela', `${vp.w} × ${vp.h} px`],
    ['Densidade de pixels', `${vp.dpr}× (${Math.round(screen.width * vp.dpr)} × ${Math.round(screen.height * vp.dpr)} ${pick('pixels físicos', 'physical pixels')})`],
    ['Profundidade de cor', `${screen.colorDepth} bits`],
    ['Núcleos de CPU (lógicos)', String(navigator.hardwareConcurrency ?? '—')],
    ['Memória (aprox.)', nav.deviceMemory ? `${nav.deviceMemory} ${pick('GB ou mais', 'GB or more')}` : 'não informado'],
    ['Toque', navigator.maxTouchPoints > 0 ? pick(`sim (${navigator.maxTouchPoints} pontos)`, `yes (${navigator.maxTouchPoints} points)`) : 'não'],
    ['Tema escuro preferido', media('(prefers-color-scheme: dark)')],
    ['Reduzir animações', media('(prefers-reduced-motion: reduce)')],
    ['Cookies habilitados', navigator.cookieEnabled ? 'sim' : 'não'],
    ['Online', navigator.onLine ? 'sim' : 'não'],
    ['WebAssembly', typeof WebAssembly === 'object' ? 'sim' : 'não'],
    ['Service Worker', 'serviceWorker' in navigator ? 'sim' : 'não'],
    ['WebGL', (() => {
      try {
        return document.createElement('canvas').getContext('webgl2') ? 'WebGL 2' : document.createElement('canvas').getContext('webgl') ? 'WebGL 1' : 'não';
      } catch {
        return 'não';
      }
    })()],
  ];
  return (
    <Panel title="Este navegador">
      <ValueRows rows={rows} labelWidth="w-52" />
      <p className="mt-3 text-xs text-slate-500">Tudo é lido localmente pelas APIs do navegador; nada sai deste computador.</p>
    </Panel>
  );
}

function UaView() {
  const [ua, setUa] = useState(navigator.userAgent);
  const info = useMemo(() => parseUserAgent(ua), [ua]);
  return (
    <Panel title="Analisar User-Agent">
      <TextField label="User-Agent (já vem o deste navegador)" value={ua} onChange={setUa} multiline rows={3} />
      <div className="mt-2">
        <ActionButton variant="secondary" onClick={() => setUa(navigator.userAgent)}>
          Usar o deste navegador
        </ActionButton>
      </div>
      <div className="mt-4">
        <ValueRows
          rows={[
            ['Navegador', info.browser],
            ['Versão', info.browserVersion],
            ['Motor', info.engine],
            ['Sistema', info.os],
            ['Versão do sistema', info.osVersion],
            ['Aparelho', info.device],
          ]}
        />
      </div>
      <p className="mt-3 text-xs text-slate-500">O User-Agent pode ser alterado e alguns navegadores (Brave, por exemplo) se apresentam como Chrome. Windows 11 aparece como "Windows NT 10.0".</p>
    </Panel>
  );
}

function KeyboardView() {
  const [last, setLast] = useState<KeyRecord | null>(null);
  const [history, setHistory] = useState<KeyRecord[]>([]);
  const [pressed, setPressed] = useState<Set<string>>(new Set());
  const onDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') e.preventDefault();
    const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta'].filter(Boolean).join(' + ');
    const rec: KeyRecord = { key: e.key, code: e.code, keyCode: e.keyCode, location: e.location, modifiers: mods, repeat: e.repeat };
    setLast(rec);
    setPressed((p) => new Set(p).add(e.code));
    if (!e.repeat) setHistory((h) => [rec, ...h].slice(0, 12));
  };
  const onUp = (e: KeyboardEvent<HTMLDivElement>) =>
    setPressed((p) => {
      const n = new Set(p);
      n.delete(e.code);
      return n;
    });
  return (
    <Panel title="Teste de teclado">
      <div
        tabIndex={0}
        onKeyDown={onDown}
        onKeyUp={onUp}
        onBlur={() => setPressed(new Set())}
        className="flex min-h-[9rem] cursor-text flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 p-4 text-center outline-none focus:border-ink dark:border-slate-600 dark:focus:border-lime"
      >
        {last ? (
          <>
            <span className="font-mono text-4xl font-bold text-slate-900 dark:text-slate-100">{last.key === ' ' ? 'Espaço' : last.key}</span>
            <span className="mt-1 text-xs text-slate-500">{last.modifiers || 'sem modificadores'}</span>
          </>
        ) : (
          <span className="text-sm text-slate-500">Clique aqui e pressione teclas. Funciona offline e não envia nada.</span>
        )}
      </div>
      {last && (
        <div className="mt-4">
          <ValueRows
            rows={[
              ['event.key', JSON.stringify(last.key)],
              ['event.code', last.code],
              ['event.keyCode (antigo)', String(last.keyCode)],
              ['Posição', LOCATIONS[last.location] ?? String(last.location)],
              ['Teclas presas agora', [...pressed].join(', ')],
            ]}
          />
        </div>
      )}
      {history.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {history.map((h, i) => (
            <kbd key={i} className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-xs dark:border-slate-600 dark:bg-slate-800">
              {h.modifiers && !['Control', 'Alt', 'Shift', 'Meta'].includes(h.key) ? `${h.modifiers} + ` : ''}
              {h.key === ' ' ? 'Espaço' : h.key}
            </kbd>
          ))}
        </div>
      )}
    </Panel>
  );
}

export default function BrowserInfo() {
  const [view, setView] = useState<View>('info');
  // window e navigator só existem no cliente: as visões montam depois do primeiro efeito.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return <p className="text-sm text-slate-500">Lendo dados do navegador…</p>;
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'info', label: 'Navegador e tela' },
          { id: 'ua', label: 'User-Agent' },
          { id: 'keyboard', label: 'Teste de teclado' },
        ]}
      />
      {view === 'info' && <InfoView />}
      {view === 'ua' && <UaView />}
      {view === 'keyboard' && <KeyboardView />}
    </div>
  );
}
