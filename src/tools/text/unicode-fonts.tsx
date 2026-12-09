import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, CopyButton, Panel } from '../../components/ui';
import { FONT_STYLES, toPlainText, zalgo, type ZalgoLevel } from '../../utils/unicode-fonts';
import { pick } from '../../i18n';

type Mode = 'styles' | 'zalgo' | 'plain';

const MODES: ReadonlyArray<{ id: Mode; label: string }> = [
  { id: 'styles', label: 'Letras estilizadas' },
  { id: 'zalgo', label: 'Zalgo (glitch)' },
  { id: 'plain', label: 'Voltar ao normal' },
];
const LEVELS: ReadonlyArray<{ id: string; label: string }> = [
  { id: '1', label: 'Leve' },
  { id: '2', label: 'Médio' },
  { id: '3', label: 'Caótico' },
];

const fieldClass =
  'nb-prose w-full rounded-lg border border-ink bg-white p-3 text-base text-ink dark:bg-slate-900 dark:text-slate-100';

export default function UnicodeFonts() {
  const [mode, setMode] = useState<Mode>('styles');
  const [text, setText] = useState(() => pick('Ferramentas no seu navegador 2026', 'Tools in your browser 2026'));
  const [level, setLevel] = useState<ZalgoLevel>(2);
  const [parts, setParts] = useState({ up: true, mid: true, down: true });
  const [seed, setSeed] = useState(0);
  const [upsideDown, setUpsideDown] = useState(false);

  // `seed` só serve para sortear de novo ao clicar em "Gerar outro".
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const glitched = useMemo(() => zalgo(text, level, parts), [text, level, parts, seed]);
  const plain = useMemo(() => toPlainText(text, upsideDown), [text, upsideDown]);

  return (
    <div className="space-y-4">
      <ChipGroup value={mode} onChange={setMode} options={MODES} />

      <Panel title={mode === 'plain' ? 'Cole o texto estilizado' : 'Seu texto'}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className={fieldClass} />
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          São caracteres Unicode, não fontes: funcionam em bios, legendas e nomes de perfil. Leitores de tela podem ler letra por letra, então use com moderação.
        </p>
      </Panel>

      {mode === 'styles' && (
        <Panel title={`${FONT_STYLES.length} estilos`}>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {FONT_STYLES.map((s) => {
              const out = s.convert(text);
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="w-44 shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400">{s.label}</span>
                  <span className="nb-prose min-w-0 flex-1 break-words text-lg text-ink dark:text-slate-100">{out}</span>
                  <CopyButton text={out} />
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      {mode === 'zalgo' && (
        <Panel title="Zalgo">
          <div className="flex flex-wrap items-center gap-4">
            <ChipGroup value={String(level)} onChange={(v) => setLevel(Number(v) as ZalgoLevel)} options={LEVELS} />
            <CheckboxField label="Acima" checked={parts.up} onChange={(up) => setParts((p) => ({ ...p, up }))} />
            <CheckboxField label="No meio" checked={parts.mid} onChange={(mid) => setParts((p) => ({ ...p, mid }))} />
            <CheckboxField label="Abaixo" checked={parts.down} onChange={(down) => setParts((p) => ({ ...p, down }))} />
          </div>
          <div className="nb-prose mt-4 min-h-[120px] overflow-hidden break-words px-2 py-10 text-2xl leading-loose text-ink dark:text-slate-100">{glitched}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            <CopyButton text={glitched} />
            <ActionButton variant="secondary" icon={<RefreshCw className="h-4 w-4" />} onClick={() => setSeed((n) => n + 1)}>
              Gerar outro
            </ActionButton>
          </div>
        </Panel>
      )}

      {mode === 'plain' && (
        <Panel title="Texto comum">
          <CheckboxField label="O texto está de cabeça para baixo" checked={upsideDown} onChange={setUpsideDown} />
          <div className="nb-prose mt-3 min-h-[60px] break-words rounded-lg border border-ink bg-slate-50 p-3 text-base text-ink dark:bg-slate-950 dark:text-slate-100">{plain}</div>
          <div className="mt-3">
            <CopyButton text={plain} />
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Desfaz negrito, itálico, cursiva, gótico, letras circuladas, largas, versalete, riscado, sublinhado e zalgo. Os acentos normais (á, ç, ã) são mantidos.
          </p>
        </Panel>
      )}
    </div>
  );
}
