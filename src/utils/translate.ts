/**
 * Tradutor offline com Opus-MT (Helsinki-NLP, licença CC-BY 4.0) rodando no navegador.
 * Dois modelos: inglês → línguas latinas e línguas latinas → inglês. Entre duas línguas
 * latinas (ex.: português → espanhol) a tradução passa pelo inglês.
 */
import { loadTransformers, progressTracker, type DownloadProgress } from './local-ai';

export const LANGUAGES = [
  { id: 'pt', label: 'Português', token: '>>pt_br<<' },
  { id: 'en', label: 'Inglês', token: '' },
  { id: 'es', label: 'Espanhol', token: '>>es<<' },
  { id: 'fr', label: 'Francês', token: '>>fr<<' },
  { id: 'it', label: 'Italiano', token: '>>it<<' },
  { id: 'ro', label: 'Romeno', token: '>>ro<<' },
  { id: 'ca', label: 'Catalão', token: '>>ca<<' },
] as const;
export type LangId = (typeof LANGUAGES)[number]['id'];

const TO_ROMANCE = 'Xenova/opus-mt-en-ROMANCE';
const TO_ENGLISH = 'Xenova/opus-mt-ROMANCE-en';
export type TranslationModel = typeof TO_ROMANCE | typeof TO_ENGLISH;

export interface Step {
  model: TranslationModel;
  /** Marcador de idioma de destino que o modelo en→latinas exige no começo do texto. */
  prefix: string;
}

/** Caminho de modelos para ir de `from` a `to`. */
export function planRoute(from: LangId, to: LangId): Step[] {
  if (from === to) return [];
  const token = (id: LangId) => LANGUAGES.find((l) => l.id === id)!.token;
  if (from === 'en') return [{ model: TO_ROMANCE, prefix: `${token(to)} ` }];
  if (to === 'en') return [{ model: TO_ENGLISH, prefix: '' }];
  return [
    { model: TO_ENGLISH, prefix: '' },
    { model: TO_ROMANCE, prefix: `${token(to)} ` },
  ];
}

/**
 * Quebra o texto em frases (cada uma com no máximo `max` caracteres).
 * Linhas em branco e quebras de linha são mantidas como separadores (não vão para a IA).
 */
export function splitText(text: string, max = 400): Array<{ text: string; sep: string }> {
  const out: Array<{ text: string; sep: string }> = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((line, li) => {
    const sep = li < lines.length - 1 ? '\n' : '';
    const trimmed = line.trim();
    if (!trimmed) {
      out.push({ text: '', sep });
      return;
    }
    const sentences = trimmed.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)\s*/g) ?? [trimmed];
    let cur = '';
    const flush = (s: string) => {
      if (s.trim()) out.push({ text: s.trim(), sep: ' ' });
    };
    for (const s of sentences) {
      if (s.length > max) {
        flush(cur);
        cur = '';
        // Frase gigante (sem pontuação): corta em vírgulas ou espaços.
        let rest = s;
        while (rest.length > max) {
          let cut = rest.lastIndexOf(', ', max);
          if (cut < max / 2) cut = rest.lastIndexOf(' ', max);
          if (cut <= 0) cut = max;
          flush(rest.slice(0, cut + 1));
          rest = rest.slice(cut + 1);
        }
        cur = rest;
      } else {
        // Uma frase por vez: juntas, o modelo às vezes "engole" frases curtas como "Olá!".
        flush(cur);
        cur = s;
      }
    }
    flush(cur);
    // O último pedaço da linha leva a quebra de linha original.
    if (out.length) out[out.length - 1].sep = sep;
  });
  return out;
}

/** Junta os pedaços traduzidos de volta, mantendo parágrafos. */
export function joinPieces(pieces: Array<{ text: string; sep: string }>): string {
  return pieces.map((p) => p.text + p.sep).join('').replace(/ +\n/g, '\n').trimEnd();
}

interface Tok {
  (text: string): { input_ids: { data: BigInt64Array; dims: number[] }; attention_mask: { data: BigInt64Array; dims: number[] } };
  get_vocab(): Map<string, number>;
  batch_decode(ids: unknown, o: { skip_special_tokens: boolean }): string[];
}
interface Translator {
  tokenizer: Tok;
  model: { generate(o: Record<string, unknown>): Promise<unknown> };
}
const loaded = new Map<string, Promise<Translator>>();

function loadModel(id: TranslationModel, onProgress?: (p: DownloadProgress) => void): Promise<Translator> {
  let p = loaded.get(id);
  if (!p) {
    p = loadTransformers()
      .then(
        (t) =>
          t.pipeline('translation', id, {
            dtype: 'q8',
            device: 'wasm',
            progress_callback: onProgress ? progressTracker(onProgress) : undefined,
          } as never) as unknown as Promise<Translator>,
      )
      .catch((e) => {
        loaded.delete(id);
        throw e;
      });
    loaded.set(id, p);
  }
  return p;
}

/**
 * Traduz um pedaço. O marcador de idioma (>>pt_br<<) é inserido direto como token: na
 * transformers.js 4 o tokenizador Marian não trata mais o marcador escrito no texto e o
 * quebra em pedaços, e aí o modelo ignora o idioma pedido.
 */
async function translatePiece(run: Translator, langToken: string, text: string, beams: number): Promise<string> {
  const t = await loadTransformers();
  const enc = run.tokenizer(text);
  let ids = enc.input_ids.data;
  if (langToken) {
    const id = run.tokenizer.get_vocab().get(langToken);
    if (id === undefined) throw new Error(`Idioma ${langToken} não suportado pelo modelo.`);
    ids = BigInt64Array.from([BigInt(id), ...ids]);
  }
  const input_ids = new t.Tensor('int64', ids, [1, ids.length]);
  const attention_mask = new t.Tensor('int64', new BigInt64Array(ids.length).fill(1n), [1, ids.length]);
  const out = await run.model.generate({ input_ids, attention_mask, num_beams: beams, max_new_tokens: 512 });
  const [decoded] = run.tokenizer.batch_decode(out, { skip_special_tokens: true });
  return decoded.replace(/>>\w+<<\s*/g, '').trim();
}

export interface TranslateOptions {
  from: LangId;
  to: LangId;
  /** Mais caprichado (busca em feixe) e mais lento. */
  careful?: boolean;
  onDownload?: (p: DownloadProgress) => void;
  /** Progresso de 0 a 1 e o texto já traduzido até agora (só no último passo). */
  onProgress?: (ratio: number, partial: string) => void;
  signal?: AbortSignal;
}

export async function translate(text: string, o: TranslateOptions): Promise<string> {
  const route = planRoute(o.from, o.to);
  if (!route.length) return text;
  let pieces = splitText(text);
  const work = pieces.filter((p) => p.text).length * route.length;
  let done = 0;
  for (let s = 0; s < route.length; s++) {
    const step = route[s];
    const run = await loadModel(step.model, o.onDownload);
    const next: typeof pieces = [];
    for (const piece of pieces) {
      if (o.signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
      if (!piece.text) {
        next.push(piece);
        continue;
      }
      const out = await translatePiece(run, step.prefix.trim(), piece.text, o.careful ? 4 : 1);
      next.push({ text: out, sep: piece.sep });
      done++;
      const last = s === route.length - 1;
      o.onProgress?.(done / work, last ? joinPieces(next) : '');
    }
    pieces = next;
  }
  return joinPieces(pieces);
}
