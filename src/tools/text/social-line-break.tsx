import { useMemo, useState } from 'react';
import { CheckboxField, CopyButton, Panel, SelectField } from '../../components/ui';
import { INVISIBLE_CHARS, UNICODE_STYLES, fancyToPlain, formatSocialLineBreaks, toUnicodeStyle, type InvisibleChar, type UnicodeStyle } from '../../utils/text-tools';
import { countGraphemes } from '../../utils/social';
import { pick } from '../../i18n';

const SAMPLE = `Novidade no ar! 🚀

Agora você pode editar PDFs direto no navegador.


✅ Sem upload
✅ Sem cadastro
✅ Grátis

Link na bio 👆`;

const SAMPLE_EN = `Now live! 🚀

You can now edit PDFs right in your browser.


✅ No upload
✅ No sign-up
✅ Free

Link in bio 👆`;

/** Nome de cada estilo escrito no próprio estilo (em inglês quando o site está em inglês). */
const STYLE_NAMES_EN: Record<UnicodeStyle, string> = {
  bold: 'Bold', italic: 'Italic', boldItalic: 'Bold italic', sansBold: 'Sans bold', sans: 'Sans', monospace: 'Mono',
  script: 'Cursive', bubble: 'Bubbles', smallCaps: 'Small caps', strike: 'Strikethrough', underline: 'Underlined', upsideDown: 'Upside down',
};
const styleOptions = () =>
  pick(UNICODE_STYLES, UNICODE_STYLES.map((s) => ({ id: s.id, label: toUnicodeStyle(STYLE_NAMES_EN[s.id], s.id) })));

const LIMITS = [
  { label: 'Instagram', max: 2200 },
  { label: 'LinkedIn', max: 3000 },
  { label: 'X', max: 280 },
  { label: 'Threads', max: 500 },
];

export default function SocialLineBreak() {
  const [text, setText] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [invisible, setInvisible] = useState<InvisibleChar>('u2063');
  const [trimTrailing, setTrimTrailing] = useState(true);
  const [keepMultiple, setKeepMultiple] = useState(false);
  const [styleText, setStyleText] = useState(() => pick('Texto em destaque', 'Highlighted text'));
  const [style, setStyle] = useState<UnicodeStyle>('bold');
  const [fancy, setFancy] = useState(() => pick('𝐓𝐞𝐱𝐭𝐨 ⓑⓞⓛⓗⓐ ᴠᴇʀꜱᴀʟᴇᴛᴇ', '𝐁𝐨𝐥𝐝 ⓑⓤⓑⓑⓛⓔ ꜱᴍᴀʟʟ ᴄᴀᴘꜱ'));

  const output = useMemo(() => formatSocialLineBreaks(text, { invisible, trimTrailing, keepMultipleBlankLines: keepMultiple }), [text, invisible, trimTrailing, keepMultiple]);
  const graphemes = useMemo(() => countGraphemes(output), [output]);
  const styled = useMemo(() => toUnicodeStyle(styleText, style), [styleText, style]);
  const plain = useMemo(() => fancyToPlain(fancy), [fancy]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Sua legenda">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={14}
            aria-label="Legenda original"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </Panel>
        <Panel title="Pronta para colar">
          <div className="min-h-[300px] whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">{output}</div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <CopyButton text={output} label="Copiar legenda" />
            <span className="text-xs text-slate-500">{graphemes} caracteres</span>
          </div>
        </Panel>
      </div>

      <Panel title="Opções">
        <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
          <SelectField
            label="Caractere invisível"
            value={invisible}
            onChange={setInvisible}
            options={(Object.keys(INVISIBLE_CHARS) as InvisibleChar[]).map((id) => ({ id, label: INVISIBLE_CHARS[id].label }))}
          />
          <CheckboxField label="Remover espaços no fim das linhas" checked={trimTrailing} onChange={setTrimTrailing} />
          <CheckboxField label="Manter várias linhas em branco seguidas" checked={keepMultiple} onChange={setKeepMultiple} />
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Instagram e LinkedIn apagam linhas vazias. Cada linha em branco recebe um caractere invisível para o espaçamento aparecer como você escreveu. Se o U+2063 não funcionar em algum app, teste o Braille em branco.
        </p>
        <ul className="mt-3 flex flex-wrap gap-3 text-xs">
          {LIMITS.map((l) => (
            <li key={l.label} className={graphemes > l.max ? 'font-semibold text-red-600' : 'text-slate-500'}>
              {l.label}: {graphemes}/{l.max}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Texto estilizado (Unicode)">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <label className="block">
            <span className="nb-label mb-1 block">Texto</span>
            <input
              type="text"
              value={styleText}
              onChange={(e) => setStyleText(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>
          <SelectField label="Estilo" value={style} onChange={setStyle} options={styleOptions()} />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <span className="text-lg text-slate-900 dark:text-slate-100">{styled}</span>
          <CopyButton text={styled} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {UNICODE_STYLES.map((s) => {
            const sample = toUnicodeStyle(styleText, s.id);
            return (
              <span key={s.id} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1 text-sm dark:border-slate-700">
                <span>{sample}</span>
                <CopyButton text={sample} label="Copiar" />
              </span>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">Use com moderação: leitores de tela leem esses caracteres letra por letra e eles não aparecem em buscas.</p>
      </Panel>

      <Panel title="Texto fancy → texto simples">
        <textarea
          value={fancy}
          onChange={(e) => setFancy(e.target.value)}
          rows={3}
          aria-label="Texto estilizado para converter"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
        />
        <div className="mt-3 flex items-center gap-3">
          <span className="break-all text-base">{plain}</span>
          <CopyButton text={plain} />
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Desfaz negrito, itálico, cursiva, bolhas, versalete, tachado, sublinhado e texto de cabeça para baixo, para buscas e leitores de tela.</p>
      </Panel>
    </div>
  );
}
