import { useState } from 'react';
import { CheckboxField, ChipGroup, CopyButton, ErrorNote, NumberField, Panel, SelectField, TextField, downloadTextFile, ActionButton } from '../../components/ui';
import { formatHashtags, measure, splitThread, suggestHashtags, THREAD_PLATFORMS, type HashtagCase, type HashtagOptions, type NumberingStyle } from '../../utils/social-text';
import { locale, pick, tx } from '../../i18n';

type View = 'thread' | 'hashtags';

const SAMPLE =
  'Passei o ano testando ferramentas que rodam 100% no navegador, sem enviar nada para servidor nenhum. Aprendi algumas coisas.\n\nPrimeiro: quase tudo dá para fazer localmente. Comprimir imagem, juntar PDF, converter vídeo, gerar QR Code. O navegador moderno é um computador inteiro.\n\nSegundo: privacidade vira padrão, não opção. Se o arquivo nunca sai da máquina, não existe vazamento, termo de uso ou "lemos seus dados para melhorar o serviço".\n\nTerceiro: funciona offline. No avião, no metrô, na roça. Isso muda a forma como você confia na ferramenta.';

const SAMPLE_EN =
  'I spent the year testing tools that run 100% in the browser, without sending anything to any server. I learned a few things.\n\nFirst: almost everything can be done locally. Compressing images, merging PDFs, converting video, making QR Codes. A modern browser is a whole computer.\n\nSecond: privacy becomes the default, not an option. If the file never leaves your machine, there is no leak, no terms of use and no "we read your data to improve the service".\n\nThird: it works offline. On a plane, on the subway, in the countryside. That changes how much you trust the tool.';

function ThreadView() {
  const [text, setText] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [platform, setPlatform] = useState('x');
  const [custom, setCustom] = useState(280);
  const [numbering, setNumbering] = useState<NumberingStyle>('slash');
  const [blank, setBlank] = useState(true);
  const [marker, setMarker] = useState('---');
  const p = THREAD_PLATFORMS.find((x) => x.id === platform);
  const limit = p ? p.limit : custom;
  const weighted = p?.weighted ?? false;
  let parts: string[] = [];
  let error: string | null = null;
  try {
    parts = splitThread(text, { limit, weighted, numbering, respectBlankLines: blank, breakMarker: marker });
  } catch (e) {
    error = e instanceof Error ? e.message : 'Não foi possível dividir.';
  }
  return (
    <>
      <Panel title="Texto">
        <TextField label={`Texto completo · ${measure(text, weighted).toLocaleString(locale())} caracteres`} value={text} onChange={setText} multiline rows={9} />
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <SelectField label="Rede" value={platform} onChange={setPlatform} options={[...THREAD_PLATFORMS.map((x) => ({ id: x.id, label: `${tx(x.label)} (${x.limit})` })), { id: 'custom', label: 'Limite personalizado' }]} />
          {platform === 'custom' && <NumberField label="Limite de caracteres" value={custom} min={20} onChange={setCustom} />}
          <SelectField<NumberingStyle>
            label="Numeração"
            value={numbering}
            onChange={setNumbering}
            options={[
              { id: 'slash', label: 'No fim (1/5)' },
              { id: 'slash-top', label: 'No início (1/5)' },
              { id: 'emoji', label: 'Emoji (1️⃣)' },
              { id: 'none', label: 'Sem numeração' },
            ]}
          />
          <TextField label="Marcador de quebra manual" value={marker} onChange={setMarker} />
        </div>
        <div className="mt-3">
          <CheckboxField label="Linha em branco começa um novo post" checked={blank} onChange={setBlank} />
        </div>
      </Panel>
      <ErrorNote message={error} />
      {parts.length > 0 && (
        <Panel title={`${parts.length} post(s)`}>
          <div className="space-y-3">
            {parts.map((part, i) => {
              const len = measure(part, weighted);
              return (
                <div key={i} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                  <p className="whitespace-pre-wrap text-sm text-slate-900 dark:text-slate-100">{part}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className={`text-xs tabular-nums ${len > limit ? 'text-rose-600' : 'text-slate-500'}`}>
                      {len}/{limit}
                    </span>
                    <CopyButton text={part} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex gap-2">
            <CopyButton text={parts.join('\n\n')} label="Copiar todos" />
            <ActionButton variant="secondary" onClick={() => downloadTextFile(parts.join('\n\n---\n\n'), 'thread.txt')}>
              Baixar .txt
            </ActionButton>
          </div>
          {weighted && <p className="mt-2 text-xs text-slate-500">No X, links contam 23 caracteres e emojis e letras CJK contam 2, como no próprio app.</p>}
        </Panel>
      )}
    </>
  );
}

function HashtagView() {
  const [input, setInput] = useState(() => pick('marketing digital\nempreendedorismo\nPequenas empresas\nSão Paulo\nmarketing digital', 'digital marketing\nentrepreneurship\nSmall businesses\nNew York\ndigital marketing'));
  const [o, setO] = useState<HashtagOptions>({ style: 'pascal', removeAccents: true, dedupe: true, max: 30, separator: 'space' });
  const [source, setSource] = useState('');
  const set = <K extends keyof HashtagOptions>(k: K, v: HashtagOptions[K]) => setO((p) => ({ ...p, [k]: v }));
  const r = formatHashtags(input, o);
  const suggested = source.trim() ? suggestHashtags(source, 12) : [];
  return (
    <>
      <Panel title="Palavras ou expressões">
        <TextField label="Uma por linha ou separadas por vírgula" value={input} onChange={setInput} multiline rows={6} />
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <SelectField<HashtagCase>
            label="Estilo"
            value={o.style}
            onChange={(v) => set('style', v)}
            options={[
              { id: 'pascal', label: '#MarketingDigital (mais acessível)' },
              { id: 'camel', label: '#marketingDigital' },
              { id: 'lower', label: '#marketingdigital' },
              { id: 'keep', label: 'Manter como escrito' },
            ]}
          />
          <NumberField label="Máximo (0 = sem limite)" value={o.max} min={0} onChange={(v) => set('max', v)} />
          <SelectField<HashtagOptions['separator']> label="Separar por" value={o.separator} onChange={(v) => set('separator', v)} options={[{ id: 'space', label: 'Espaço' }, { id: 'newline', label: 'Uma por linha' }, { id: 'comma', label: 'Vírgula' }]} />
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <CheckboxField label="Remover acentos" checked={o.removeAccents} onChange={(v) => set('removeAccents', v)} />
          <CheckboxField label="Remover repetidas" checked={o.dedupe} onChange={(v) => set('dedupe', v)} />
        </div>
      </Panel>
      <Panel title={`${r.tags.length} hashtag(s)${r.dropped ? ` · ${r.dropped} cortada(s) pelo limite` : ''}`}>
        <div className="flex items-start gap-3">
          <p className="flex-1 whitespace-pre-wrap break-words font-medium text-slate-900 dark:text-slate-100">{r.text || '—'}</p>
          <CopyButton text={r.text} />
        </div>
        <p className="mt-3 text-xs text-slate-500">Limites: Instagram aceita até 30 hashtags por post; no LinkedIn e no X, de 3 a 5 costumam funcionar melhor. Maiúscula em cada palavra ajuda leitores de tela.</p>
      </Panel>
      <Panel title="Sugerir a partir de um texto">
        <TextField label="Cole a legenda ou o artigo" value={source} onChange={setSource} multiline rows={4} />
        {suggested.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {suggested.map((t) => (
              <button key={t} type="button" onClick={() => setInput((v) => `${v}\n${t.slice(1)}`)} className="rounded-full border border-slate-300 px-2.5 py-1 text-xs hover:bg-lime hover:text-ink dark:border-slate-600">
                + {t}
              </button>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

export default function ThreadHashtags() {
  const [view, setView] = useState<View>('thread');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'thread', label: 'Dividir em thread' },
          { id: 'hashtags', label: 'Hashtags' },
        ]}
      />
      {view === 'thread' ? <ThreadView /> : <HashtagView />}
    </div>
  );
}
