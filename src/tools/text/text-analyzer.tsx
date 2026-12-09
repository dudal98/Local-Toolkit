import { useMemo, useState } from 'react';
import { Panel, TextFileButton } from '../../components/ui';
import { TEXT_LIMITS, computeReadability, computeTextStats, formatMinutes } from '../../utils/text-tools';
import { locale, pick } from '../../i18n';

const SAMPLE =
  'O Local Toolkit reúne ferramentas que funcionam inteiramente no navegador. Nenhum arquivo é enviado para servidores, então seus documentos continuam privados.\n\nCole aqui o seu texto para contar palavras, caracteres, frases e parágrafos, estimar o tempo de leitura e avaliar a legibilidade.';

const SAMPLE_EN =
  'Local Toolkit brings together tools that run entirely in your browser. No file is sent to any server, so your documents stay private.\n\nPaste your text here to count words, characters, sentences and paragraphs, estimate reading time and check readability.';

export default function TextAnalyzer() {
  const [text, setText] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const stats = useMemo(() => computeTextStats(text, 12), [text]);
  const read = useMemo(() => computeReadability(text), [text]);
  const lines = text ? text.split('\n').length : 0;
  const bytes = useMemo(() => new TextEncoder().encode(text).length, [text]);
  const avgWord = stats.words ? stats.charactersNoSpaces / stats.words : 0;
  const maxCount = stats.topWords[0]?.count ?? 1;

  const cards: Array<[string, string | number]> = [
    ['Palavras', stats.words],
    ['Caracteres', stats.characters],
    ['Sem espaços', stats.charactersNoSpaces],
    ['Frases', stats.sentences],
    ['Parágrafos', stats.paragraphs],
    ['Linhas', lines],
    ['Leitura', stats.words ? formatMinutes(stats.readingMinutes) : '—'],
    ['Fala', stats.words ? formatMinutes(stats.speakingMinutes) : '—'],
  ];

  const readColor = read.score >= 50 ? 'bg-emerald-500' : read.score >= 25 ? 'bg-amber-500' : 'bg-red-500';

  return (
    <div className="space-y-4">
      <Panel title="Texto">
        <div className="mb-2 flex items-center justify-between gap-2">
          <TextFileButton accept=".txt,.md,.csv,.html,text/*" onText={(t) => setText(t)} />
          <button type="button" onClick={() => setText('')} className="text-xs text-slate-500 hover:text-red-600">
            Limpar
          </button>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          aria-label="Texto para analisar"
          placeholder="Cole ou digite o texto…"
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </Panel>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-ink bg-white p-3 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
            <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
            <div className="text-xl font-semibold text-slate-900 dark:text-slate-100">{typeof value === 'number' ? value.toLocaleString(locale()) : value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Legibilidade (Flesch adaptado ao português)">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">{stats.words ? read.score : '—'}</span>
            <span className="text-sm text-slate-600 dark:text-slate-300">{stats.words ? read.level : ''}</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className={`h-full ${readColor}`} style={{ width: `${read.score}%` }} />
          </div>
          <ul className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-400">
            <li>{read.wordsPerSentence} palavras por frase (ideal: até ~20)</li>
            <li>{read.syllablesPerWord} sílabas por palavra</li>
            <li>{read.longWords} palavra(s) longas (4+ sílabas)</li>
            <li>{avgWord.toFixed(1)} caracteres por palavra · {bytes.toLocaleString(locale())} bytes em UTF-8</li>
          </ul>
          <p className="mt-2 text-xs text-slate-500">75–100 muito fácil · 50–75 fácil · 25–50 difícil · 0–25 muito difícil. É uma estimativa: a contagem de sílabas é aproximada.</p>
        </Panel>

        <Panel title="Palavras mais frequentes">
          {stats.topWords.length === 0 ? (
            <p className="text-sm text-slate-500">—</p>
          ) : (
            <ul className="space-y-1">
              {stats.topWords.map((w) => (
                <li key={w.word} className="flex items-center gap-2 text-xs">
                  <span className="w-28 truncate text-slate-700 dark:text-slate-300">{w.word}</span>
                  <div className="h-2 flex-1 rounded bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded bg-indigo-500" style={{ width: `${(w.count / maxCount) * 100}%` }} />
                  </div>
                  <span className="w-6 text-right text-slate-500">{w.count}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-500">Ignora palavras comuns (artigos, preposições) e com menos de 3 letras.</p>
        </Panel>
      </div>

      <Panel title="Limites de caracteres">
        <ul className="grid gap-2 sm:grid-cols-2">
          {TEXT_LIMITS.map((l) => {
            const ratio = stats.characters / l.max;
            const over = stats.characters > l.max;
            return (
              <li key={l.id} className="text-xs">
                <div className="mb-0.5 flex justify-between">
                  <span className="text-slate-700 dark:text-slate-300">{l.label}</span>
                  <span className={over ? 'font-semibold text-red-600' : 'text-slate-500'}>
                    {stats.characters}/{l.max}
                    {over ? ` (+${stats.characters - l.max})` : ''}
                  </span>
                </div>
                <div className="h-1.5 rounded bg-slate-100 dark:bg-slate-800">
                  <div className={`h-full rounded ${over ? 'bg-red-500' : ratio > 0.9 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
