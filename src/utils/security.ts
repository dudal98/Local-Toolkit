import { base64ToBytes, bufferToHex, bytesToBase64 } from './data';
import { locale } from '../i18n';

// ============================================================================
// Helpers Web Crypto / CSPRNG
// ============================================================================

function toBufferSource(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

function getCrypto(): Crypto {
  if (typeof globalThis.crypto === 'undefined') {
    throw new Error('Web Crypto API indisponível neste ambiente.');
  }
  return globalThis.crypto;
}

function getSubtle(): SubtleCrypto {
  const c = getCrypto();
  if (!c.subtle) {
    throw new Error('Web Crypto SubtleCrypto indisponível neste contexto (use HTTPS ou localhost).');
  }
  return c.subtle;
}

/** Gera bytes aleatórios via CSPRNG (`crypto.getRandomValues`). */
export function getRandomBytes(length: number): Uint8Array<ArrayBuffer> {
  if (!Number.isInteger(length) || length < 0) {
    throw new Error('Quantidade de bytes inválida.');
  }
  const out = new Uint8Array(length);
  if (length === 0) return out;
  const c = getCrypto();
  if (typeof c.getRandomValues !== 'function') {
    throw new Error('crypto.getRandomValues indisponível neste ambiente.');
  }
  c.getRandomValues(out);
  return out;
}

/**
 * Inteiro aleatório uniforme em `[0, maxExclusive)` usando rejection sampling
 * (elimina qualquer viés de módulo).
 */
export function randomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > 0x100000000) {
    throw new Error('Limite inválido para geração aleatória.');
  }
  if (maxExclusive === 1) return 0;

  const c = getCrypto();
  if (typeof c.getRandomValues !== 'function') {
    throw new Error('crypto.getRandomValues indisponível neste ambiente.');
  }

  const range = 0x100000000;
  const limit = Math.floor(range / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  while (true) {
    c.getRandomValues(buf);
    const val = buf[0]!;
    if (val < limit) {
      return val % maxExclusive;
    }
  }
}

// ============================================================================
// Password & Passphrase Generator
// ============================================================================

export const UPPERCASE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const LOWERCASE_CHARS = 'abcdefghijklmnopqrstuvwxyz';
export const NUMBER_CHARS = '0123456789';
export const SYMBOL_CHARS = '!@#$%^&*()-_=+[]{};:,.<>?/';
export const AMBIGUOUS_CHARS = '0Ool1I|';

export interface PasswordOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous?: boolean;
  excludedChars?: string;
  requireEachSelected?: boolean;
}

export type PasswordStrength = 'muito-fraca' | 'fraca' | 'razoavel' | 'forte' | 'muito-forte';

export interface CrackTimeEstimate {
  entropyBits: number;
  label: string;
  strength: PasswordStrength;
}

export interface GeneratedPasswordResult {
  password: string;
  poolSize: number;
  entropyBits: number;
  shannonEntropyBits: number;
  crackTime: CrackTimeEstimate;
}

export interface PassphraseOptions {
  wordCount: number;
  separator: '-' | ' ' | '_' | '.' | '';
  capitalize?: boolean;
  includeNumber?: boolean;
}

export interface GeneratedPassphraseResult {
  passphrase: string;
  words: string[];
  poolSize: number;
  entropyBits: number;
  shannonEntropyBits: number;
  crackTime: CrackTimeEstimate;
}

/** Lista offline curada (>= 256 palavras únicas, fáceis de digitar). */
export const OFFLINE_WORDLIST: readonly string[] = [
  'abacate', 'abelha', 'abismo', 'abraco', 'abrigo', 'acacia', 'acesso', 'acorde',
  'adaga', 'adubo', 'afeto', 'agenda', 'agil', 'agora', 'agudo', 'agua',
  'alameda', 'alarme', 'albatroz', 'alce', 'aldeia', 'alegre', 'alerta', 'alface',
  'alfinete', 'algema', 'algodao', 'alianca', 'alicate', 'alivio', 'alma', 'almoco',
  'alpaca', 'altar', 'altura', 'aluminio', 'alvorada', 'amarelo', 'ambar', 'ameixa',
  'amendoa', 'amigo', 'amizade', 'amora', 'amparo', 'ancora', 'andaime', 'andar',
  'anexo', 'anjo', 'anotar', 'antena', 'anzol', 'apagar', 'apelo', 'apice',
  'apito', 'apoio', 'aposta', 'aprender', 'aquario', 'arame', 'arara', 'arco',
  'areia', 'arena', 'argola', 'aroma', 'arquivo', 'arroz', 'arte', 'arvore',
  'asfalto', 'aspirar', 'assunto', 'astro', 'atacar', 'atalho', 'atento', 'atlas',
  'atomo', 'atraso', 'aurora', 'autor', 'avanco', 'aveia', 'avela', 'avenida',
  'aviao', 'aviso', 'azaleia', 'azeite', 'azulado', 'bacia', 'bagagem', 'baia',
  'bainha', 'bairro', 'baixo', 'balanca', 'balao', 'balde', 'baleia', 'bambu',
  'banana', 'banco', 'bandeira', 'banho', 'baralho', 'barata', 'barba', 'barco',
  'barra', 'barril', 'basalto', 'batalha', 'batata', 'bateria', 'batida', 'baunilha',
  'beber', 'beco', 'beijo', 'beira', 'beleza', 'bengala', 'berco', 'bermuda',
  'besouro', 'bexiga', 'bicho', 'bicicleta', 'bigode', 'bilhete', 'bioma', 'biscoito',
  'bloco', 'blusa', 'boato', 'bobina', 'boca', 'bode', 'boia', 'boina',
  'bola', 'bolha', 'bolo', 'bolsa', 'bomba', 'bonde', 'boneca', 'borda',
  'borboleta', 'bosque', 'bota', 'botao', 'bote', 'braco', 'brasa', 'bravo',
  'brejo', 'brilhante', 'brilho', 'brinco', 'brisa', 'broche', 'broto', 'bruxa',
  'bucho', 'bueiro', 'bufalo', 'bule', 'buraco', 'bussola', 'cabana', 'cabeca',
  'cabelo', 'cabide', 'cabo', 'cabra', 'cacau', 'cacho', 'cachorro', 'cacto',
  'cadeado', 'cadeira', 'caderno', 'cafe', 'caixa', 'caju', 'calca', 'calda',
  'calice', 'calma', 'calor', 'cama', 'camara', 'camelo', 'caminho', 'camisa',
  'campo', 'canal', 'canario', 'caneca', 'canela', 'caneta', 'canguru', 'canhao',
  'canoa', 'canto', 'capa', 'capaz', 'capela', 'capim', 'capitao', 'capote',
  'caracol', 'carvao', 'carimbo', 'carneiro', 'caro', 'carpa', 'carro', 'carta',
  'cartaz', 'carvalho', 'casa', 'casaco', 'casca', 'castelo', 'casulo', 'catarata',
  'cavalo', 'caverna', 'cebola', 'cedro', 'cegonha', 'cela', 'celeiro', 'cenoura',
  'centro', 'cerca', 'cereja', 'cervo', 'cesta', 'cetim', 'cevada', 'chacal',
  'chale', 'chama', 'chamine', 'chao', 'chapeu', 'charme', 'chave', 'chefe',
  'cheiro', 'chifre', 'chinelo', 'chispa', 'chumbo', 'chuva', 'ciclo', 'cidade',
  'cifra', 'cigarra', 'cilindro', 'cima', 'cimento', 'cinema', 'cinto', 'cinza',
  'cipreste', 'circo', 'cirurgia', 'cisne', 'citacao', 'claro', 'classe', 'clima',
  'clube', 'coala', 'cobalto', 'cobertor', 'cobra', 'cobre', 'coco', 'codigo',
  'coelho', 'cofre', 'cogumelo', 'colar', 'colcha', 'colega', 'colete', 'colher',
  'colina', 'colmeia', 'coluna', 'comando', 'combate', 'cometa', 'comida', 'compasso',
  'comum', 'concha', 'condado', 'cone', 'conforto', 'conjunto', 'conserto', 'conta',
  'contorno', 'convite', 'copa', 'copo', 'coral', 'coracao', 'corda', 'corneta',
  'coroa', 'corpo', 'correio', 'corrida', 'cortina', 'coruja', 'costa', 'cotovelo',
  'couro', 'couve', 'cozinha', 'cratera', 'cravo', 'creme', 'crescer', 'crianca',
  'cristal', 'crivo', 'cromo', 'cronica', 'crosta', 'cruz', 'cubo', 'cuidado',
  'cume', 'cupim', 'cupula', 'curva', 'cuscuz', 'custo', 'dardo', 'data',
  'debate', 'decada', 'dedal', 'dedo', 'defesa', 'degrau', 'deitar', 'delta',
  'dente', 'depois', 'desenho', 'deserto', 'desvio', 'detalhe', 'dever', 'diadema',
  'dialogo', 'diamante', 'diario', 'dica', 'dieta', 'dinamo', 'diploma', 'direito',
  'disco', 'disparo', 'divisa', 'dobro', 'doce', 'dolar', 'domino', 'dono',
  'dor', 'dourado', 'dragao', 'dreno', 'duna', 'dupla', 'duque', 'duracao',
];

export function calculateShannonEntropyBits(text: string): number {
  if (text.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const ch of text) {
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  const len = text.length;
  let perChar = 0;
  for (const count of counts.values()) {
    const p = count / len;
    perChar -= p * Math.log2(p);
  }
  return Number((perChar * len).toFixed(2));
}

export function calculatePoolEntropyBits(length: number, poolSize: number): number {
  if (length <= 0 || poolSize <= 1) return 0;
  return Number((length * Math.log2(poolSize)).toFixed(2));
}

export function estimateCrackTime(entropyBits: number, guessesPerSecond = 1e10): CrackTimeEstimate {
  if (!Number.isFinite(entropyBits) || entropyBits <= 0) {
    return { entropyBits: 0, label: 'Instantâneo', strength: 'muito-fraca' };
  }

  let strength: PasswordStrength;
  if (entropyBits < 28) strength = 'muito-fraca';
  else if (entropyBits < 45) strength = 'fraca';
  else if (entropyBits < 65) strength = 'razoavel';
  else if (entropyBits < 90) strength = 'forte';
  else strength = 'muito-forte';

  // Average search = 0.5 * 2^entropyBits guesses => log2(seconds) = entropyBits - 1 - log2(guessesPerSecond)
  const log2Seconds = entropyBits - 1 - Math.log2(Math.max(1, guessesPerSecond));

  let label: string;
  if (log2Seconds < 0) {
    label = 'Menos de 1 segundo';
  } else if (log2Seconds < 50) {
    const secs = Math.pow(2, log2Seconds);
    if (secs < 60) label = `${Math.max(1, Math.round(secs))} s`;
    else if (secs < 3600) label = `${Math.round(secs / 60)} min`;
    else if (secs < 86400) label = `${Math.round(secs / 3600)} horas`;
    else if (secs < 86400 * 30) label = `${Math.round(secs / 86400)} dias`;
    else if (secs < 86400 * 365) label = `${Math.round(secs / (86400 * 30))} meses`;
    else label = `${Math.round(secs / (86400 * 365))} anos`;
  } else {
    // 1 year ~= 3.15576e7 s (~2^24.91)
    const log10Years = (log2Seconds - Math.log2(31557600)) * Math.LOG10E;
    if (log10Years < 6) {
      label = `${Math.round(Math.pow(10, log10Years)).toLocaleString(locale())} anos`;
    } else if (log10Years < 9) {
      label = `${(Math.pow(10, log10Years - 6)).toFixed(1)} milhões de anos`;
    } else if (log10Years < 12) {
      label = `${(Math.pow(10, log10Years - 9)).toFixed(1)} bilhões de anos`;
    } else {
      label = `> 10^${Math.floor(log10Years)} anos (praticamente inquebrável)`;
    }
  }

  return {
    entropyBits: Number(entropyBits.toFixed(2)),
    label,
    strength,
  };
}

function dedupeAndFilterChars(raw: string, forbidden: Set<string>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ch of raw) {
    if (!forbidden.has(ch) && !seen.has(ch)) {
      seen.add(ch);
      out.push(ch);
    }
  }
  return out;
}

export function generatePassword(options: PasswordOptions): GeneratedPasswordResult {
  const length = Math.trunc(options.length);
  if (!Number.isFinite(length) || length < 1 || length > 256) {
    throw new Error('O comprimento da senha deve estar entre 1 e 256 caracteres.');
  }

  const forbidden = new Set<string>();
  if (options.excludeAmbiguous) {
    for (const ch of AMBIGUOUS_CHARS) forbidden.add(ch);
  }
  if (options.excludedChars) {
    for (const ch of options.excludedChars) forbidden.add(ch);
  }

  const rawClasses: string[] = [];
  if (options.uppercase) rawClasses.push(UPPERCASE_CHARS);
  if (options.lowercase) rawClasses.push(LOWERCASE_CHARS);
  if (options.numbers) rawClasses.push(NUMBER_CHARS);
  if (options.symbols) rawClasses.push(SYMBOL_CHARS);

  if (rawClasses.length === 0) {
    throw new Error('Selecione pelo menos um conjunto de caracteres.');
  }

  const activeClasses = rawClasses
    .map((cls) => dedupeAndFilterChars(cls, forbidden))
    .filter((cls) => cls.length > 0);

  const combinedPool = dedupeAndFilterChars(activeClasses.map((c) => c.join('')).join(''), forbidden);
  if (combinedPool.length === 0) {
    throw new Error('Todos os caracteres foram excluídos. Ajuste as exclusões para gerar a senha.');
  }

  const chars: string[] = [];
  const requireEach = options.requireEachSelected ?? true;
  if (requireEach && length >= activeClasses.length) {
    for (const cls of activeClasses) {
      chars.push(cls[randomInt(cls.length)]!);
    }
  }

  while (chars.length < length) {
    chars.push(combinedPool[randomInt(combinedPool.length)]!);
  }

  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }

  const password = chars.join('');
  const poolSize = combinedPool.length;
  const entropyBits = calculatePoolEntropyBits(password.length, poolSize);
  const shannonEntropyBits = calculateShannonEntropyBits(password);
  const crackTime = estimateCrackTime(entropyBits);

  return {
    password,
    poolSize,
    entropyBits,
    shannonEntropyBits,
    crackTime,
  };
}

export function generatePassphrase(options: PassphraseOptions): GeneratedPassphraseResult {
  const wordCount = Math.trunc(options.wordCount);
  if (!Number.isFinite(wordCount) || wordCount < 2 || wordCount > 24) {
    throw new Error('A passphrase deve conter entre 2 e 24 palavras.');
  }

  const words: string[] = [];
  for (let i = 0; i < wordCount; i++) {
    let w = OFFLINE_WORDLIST[randomInt(OFFLINE_WORDLIST.length)]!;
    if (options.capitalize) {
      w = w.charAt(0).toUpperCase() + w.slice(1);
    }
    words.push(w);
  }

  if (options.includeNumber) {
    const num = randomInt(1000).toString().padStart(2, '0');
    const targetIdx = randomInt(words.length);
    words[targetIdx] = `${words[targetIdx]}${num}`;
  }

  const passphrase = words.join(options.separator);
  const poolSize = OFFLINE_WORDLIST.length;
  const rawEntropy =
    wordCount * Math.log2(poolSize) + (options.includeNumber ? Math.log2(1000 * wordCount) : 0);
  const entropyBits = Number(rawEntropy.toFixed(2));
  const shannonEntropyBits = calculateShannonEntropyBits(passphrase);
  const crackTime = estimateCrackTime(entropyBits);

  return {
    passphrase,
    words,
    poolSize,
    entropyBits,
    shannonEntropyBits,
    crackTime,
  };
}

// ============================================================================
// Text Redactor (PII Detection & Masking)
// ============================================================================

export type PiiCategory =
  | 'email'
  | 'phone'
  | 'credit-card'
  | 'ipv4'
  | 'ipv6'
  | 'cpf'
  | 'cnpj'
  | 'custom';

export type RedactionMode = 'label' | 'mask' | 'partial' | 'token';

export interface PiiMatch {
  id: string;
  category: PiiCategory;
  value: string;
  start: number;
  end: number;
}

export interface PiiDetectOptions {
  categories: Record<Exclude<PiiCategory, 'custom'>, boolean>;
  requireValidChecksum?: boolean;
  customTerms?: string[];
  customRegex?: string;
  customRegexCaseInsensitive?: boolean;
}

export interface PiiDetectResult {
  matches: PiiMatch[];
  customRegexError: string | null;
  truncated: boolean;
}

export const MAX_PII_MATCHES = 5000;

export const PII_CATEGORY_LABELS: Record<PiiCategory, string> = {
  email: 'E-mail',
  phone: 'Telefone',
  'credit-card': 'Cartão de Crédito',
  ipv4: 'IPv4',
  ipv6: 'IPv6',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  custom: 'Personalizado',
};

export function isValidLuhn(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  if (/^(\d)\1+$/.test(digits)) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function isValidCpf(rawCpf: string): boolean {
  const digits = rawCpf.replace(/\D/g, '');
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += (digits.charCodeAt(i) - 48) * (10 - i);
  }
  let rem = (sum * 10) % 11;
  if (rem === 10) rem = 0;
  if (rem !== digits.charCodeAt(9) - 48) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += (digits.charCodeAt(i) - 48) * (11 - i);
  }
  rem = (sum * 10) % 11;
  if (rem === 10) rem = 0;
  return rem === digits.charCodeAt(10) - 48;
}

export function isValidCnpj(rawCnpj: string): boolean {
  const digits = rawCnpj.replace(/\D/g, '');
  if (digits.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;

  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += (digits.charCodeAt(i) - 48) * weights1[i]!;
  }
  let rem = sum % 11;
  const d1 = rem < 2 ? 0 : 11 - rem;
  if (d1 !== digits.charCodeAt(12) - 48) return false;

  sum = 0;
  for (let i = 0; i < 13; i++) {
    sum += (digits.charCodeAt(i) - 48) * weights2[i]!;
  }
  rem = sum % 11;
  const d2 = rem < 2 ? 0 : 11 - rem;
  return d2 === digits.charCodeAt(13) - 48;
}

function isValidIpv6Candidate(value: string): boolean {
  if (!value.includes(':')) return false;
  const doubleColons = value.split('::').length - 1;
  if (doubleColons > 1) return false;
  const parts = value.split(':');
  if (doubleColons === 0 && parts.length !== 8) return false;
  if (doubleColons === 1 && parts.length > 8) return false;
  for (const part of parts) {
    if (part.length > 4) return false;
    if (part.length > 0 && !/^[0-9a-fA-F]{1,4}$/.test(part)) return false;
  }
  return true;
}

const CATEGORY_PRIORITY: Record<PiiCategory, number> = {
  email: 8,
  'credit-card': 7,
  cnpj: 6,
  cpf: 5,
  ipv6: 4,
  ipv4: 3,
  phone: 2,
  custom: 1,
};

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function detectPii(text: string, options: PiiDetectOptions): PiiDetectResult {
  if (!text) {
    return { matches: [], customRegexError: null, truncated: false };
  }

  const rawCandidates: Array<{ category: PiiCategory; value: string; start: number; end: number }> = [];
  let truncated = false;
  let customRegexError: string | null = null;
  const requireChecksum = options.requireValidChecksum ?? true;

  const collectRegex = (
    regex: RegExp,
    category: PiiCategory,
    validator?: (val: string) => boolean,
  ) => {
    if (truncated) return;
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      if (m[0].length === 0) {
        regex.lastIndex += 1;
        continue;
      }
      const value = m[0];
      if (!validator || validator(value)) {
        rawCandidates.push({
          category,
          value,
          start: m.index,
          end: m.index + value.length,
        });
        if (rawCandidates.length >= MAX_PII_MATCHES * 2) {
          truncated = true;
          break;
        }
      }
    }
  };

  if (options.categories.email) {
    collectRegex(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, 'email');
  }

  if (options.categories['credit-card']) {
    collectRegex(/(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g, 'credit-card', (v) => isValidLuhn(v));
  }

  if (options.categories.cnpj) {
    collectRegex(/(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/g, 'cnpj', (v) =>
      requireChecksum ? isValidCnpj(v) : true,
    );
  }

  if (options.categories.cpf) {
    collectRegex(/(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g, 'cpf', (v) =>
      requireChecksum ? isValidCpf(v) : true,
    );
  }

  if (options.categories.ipv4) {
    collectRegex(
      /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?![\d.])/g,
      'ipv4',
    );
  }

  if (options.categories.ipv6) {
    collectRegex(
      /(?<![0-9a-fA-F:])(?:[0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}(?![0-9a-fA-F:])/g,
      'ipv6',
      isValidIpv6Candidate,
    );
  }

  if (options.categories.phone) {
    collectRegex(
      /(?<!\d)(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,3}\)|\d{2,3})[\s.-]?\d{4,5}[\s.-]?\d{4}(?!\d)/g,
      'phone',
    );
  }

  if (options.customTerms && options.customTerms.length > 0) {
    const cleanTerms = options.customTerms.map((t) => t.trim()).filter((t) => t.length > 0);
    if (cleanTerms.length > 0) {
      const pattern = cleanTerms.map(escapeRegExp).join('|');
      collectRegex(new RegExp(pattern, 'gi'), 'custom');
    }
  }

  if (options.customRegex && options.customRegex.trim().length > 0) {
    try {
      const flags = options.customRegexCaseInsensitive ? 'gi' : 'g';
      const userRegex = new RegExp(options.customRegex, flags);
      collectRegex(userRegex, 'custom');
    } catch (err: unknown) {
      customRegexError = err instanceof Error ? err.message : 'Expressão regular inválida.';
    }
  }

  // Deterministic sort: start asc, length desc, category priority desc
  rawCandidates.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return CATEGORY_PRIORITY[b.category] - CATEGORY_PRIORITY[a.category];
  });

  // Deduplicate / resolve overlaps
  const matches: PiiMatch[] = [];
  let cursor = 0;
  for (const cand of rawCandidates) {
    if (cand.start < cursor) continue;
    matches.push({
      id: `${cand.category}:${cand.start}:${cand.end}`,
      category: cand.category,
      value: cand.value,
      start: cand.start,
      end: cand.end,
    });
    cursor = cand.end;
    if (matches.length >= MAX_PII_MATCHES) {
      truncated = true;
      break;
    }
  }

  return { matches, customRegexError, truncated };
}

function maskPartialValue(category: PiiCategory, value: string): string {
  if (category === 'email') {
    const atIdx = value.indexOf('@');
    if (atIdx > 0) {
      const local = value.slice(0, atIdx);
      const domain = value.slice(atIdx);
      return `${local[0]}***${domain}`;
    }
  }
  if (category === 'credit-card') {
    const digits = value.replace(/\D/g, '');
    return `****-****-****-${digits.slice(-4)}`;
  }
  if (category === 'cpf') {
    const digits = value.replace(/\D/g, '');
    return `***.${digits.slice(3, 6)}.***-${digits.slice(-2)}`;
  }
  if (category === 'cnpj') {
    const digits = value.replace(/\D/g, '');
    return `**.${digits.slice(2, 5)}.***/****-${digits.slice(-2)}`;
  }
  if (value.length <= 4) return '*'.repeat(value.length);
  return `${value.slice(0, 2)}${'*'.repeat(Math.min(8, value.length - 4))}${value.slice(-2)}`;
}

const CATEGORY_TAGS: Record<PiiCategory, string> = {
  email: 'EMAIL',
  phone: 'TELEFONE',
  'credit-card': 'CARTAO',
  ipv4: 'IPV4',
  ipv6: 'IPV6',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  custom: 'TERMO',
};

export function applyPiiRedactions(
  text: string,
  matches: readonly PiiMatch[],
  activeIds: ReadonlySet<string>,
  mode: RedactionMode,
  customLabel = '[REDIGIDO]',
): string {
  if (!text || matches.length === 0) return text;

  const active = matches
    .filter((m) => activeIds.has(m.id))
    .slice()
    .sort((a, b) => a.start - b.start);

  if (active.length === 0) return text;

  const tokenMap = new Map<string, string>();
  const categoryCounters = new Map<PiiCategory, number>();

  let out = '';
  let lastIdx = 0;

  for (const m of active) {
    if (m.start < lastIdx) continue;
    out += text.slice(lastIdx, m.start);

    let replacement: string;
    if (mode === 'label') {
      replacement = customLabel.trim().length > 0 ? customLabel : `[${CATEGORY_TAGS[m.category]}]`;
    } else if (mode === 'mask') {
      replacement = '*'.repeat(Math.max(3, Math.min(16, m.value.length)));
    } else if (mode === 'partial') {
      replacement = maskPartialValue(m.category, m.value);
    } else {
      const key = `${m.category}:${m.value}`;
      let existing = tokenMap.get(key);
      if (!existing) {
        const nextNum = (categoryCounters.get(m.category) ?? 0) + 1;
        categoryCounters.set(m.category, nextNum);
        existing = `[${CATEGORY_TAGS[m.category]}_${nextNum}]`;
        tokenMap.set(key, existing);
      }
      replacement = existing;
    }

    out += replacement;
    lastIdx = m.end;
  }

  out += text.slice(lastIdx);
  return out;
}

// ============================================================================
// PBKDF2-SHA256 + AES-256-GCM File & Text Encryption
// ============================================================================

export const ENCRYPTION_MAGIC = 'LTKE';
export const ENCRYPTION_VERSION = 0x01;
export const ENCRYPTION_ALGORITHM_AES_GCM = 0x01;
export const ENCRYPTION_HEADER_BYTES = 38;
export const DEFAULT_PBKDF2_ITERATIONS = 310_000;
export const MIN_PBKDF2_ITERATIONS = 10_000;
export const MAX_PBKDF2_ITERATIONS = 10_000_000;

export interface EncryptedHeaderInfo {
  valid: boolean;
  version?: number;
  algorithm?: number;
  iterations?: number;
  error?: string;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const passwordBytes = new TextEncoder().encode(password);
  const baseKey = await subtle.importKey('raw', toBufferSource(passwordBytes), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toBufferSource(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

export function inspectEncryptedHeader(payload: Uint8Array): EncryptedHeaderInfo {
  if (payload.byteLength < ENCRYPTION_HEADER_BYTES + 16) {
    return {
      valid: false,
      error: 'Arquivo ou payload muito curto para ser um pacote criptografado válido (LTKE).',
    };
  }
  const magic = String.fromCharCode(payload[0]!, payload[1]!, payload[2]!, payload[3]!);
  if (magic !== ENCRYPTION_MAGIC) {
    return {
      valid: false,
      error: 'Cabeçalho inválido: este conteúdo não possui a assinatura LTKE.',
    };
  }
  const version = payload[4]!;
  if (version !== ENCRYPTION_VERSION) {
    return {
      valid: false,
      error: `Versão de formato não suportada: ${version}.`,
    };
  }
  const algorithm = payload[5]!;
  if (algorithm !== ENCRYPTION_ALGORITHM_AES_GCM) {
    return {
      valid: false,
      error: `Algoritmo criptográfico não suportado: ${algorithm}.`,
    };
  }
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const iterations = view.getUint32(6, false);
  if (iterations < MIN_PBKDF2_ITERATIONS || iterations > MAX_PBKDF2_ITERATIONS) {
    return {
      valid: false,
      error: `Contagem de iterações PBKDF2 fora do intervalo seguro (${iterations}).`,
    };
  }
  return { valid: true, version, algorithm, iterations };
}

export async function encryptBytes(
  plain: Uint8Array,
  password: string,
  iterations = DEFAULT_PBKDF2_ITERATIONS,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!password || password.length === 0) {
    throw new Error('Informe uma senha para criptografar.');
  }
  if (
    !Number.isInteger(iterations) ||
    iterations < MIN_PBKDF2_ITERATIONS ||
    iterations > MAX_PBKDF2_ITERATIONS
  ) {
    throw new Error(
      `Iterações PBKDF2 devem estar entre ${MIN_PBKDF2_ITERATIONS} e ${MAX_PBKDF2_ITERATIONS}.`,
    );
  }

  const salt = getRandomBytes(16);
  const iv = getRandomBytes(12);
  const header = new Uint8Array(ENCRYPTION_HEADER_BYTES);
  header[0] = 0x4c; // L
  header[1] = 0x54; // T
  header[2] = 0x4b; // K
  header[3] = 0x45; // E
  header[4] = ENCRYPTION_VERSION;
  header[5] = ENCRYPTION_ALGORITHM_AES_GCM;
  new DataView(header.buffer).setUint32(6, iterations, false);
  header.set(salt, 10);
  header.set(iv, 26);

  const key = await deriveAesKey(password, salt, iterations, ['encrypt']);
  const subtle = getSubtle();
  const cipherBuffer = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toBufferSource(iv),
      additionalData: toBufferSource(header),
      tagLength: 128,
    },
    key,
    toBufferSource(plain),
  );

  const cipherBytes = new Uint8Array(cipherBuffer);
  const output = new Uint8Array(ENCRYPTION_HEADER_BYTES + cipherBytes.byteLength);
  output.set(header, 0);
  output.set(cipherBytes, ENCRYPTION_HEADER_BYTES);
  return output;
}

export async function decryptBytes(
  payload: Uint8Array,
  password: string,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!password || password.length === 0) {
    throw new Error('Informe a senha para descriptografar.');
  }

  const headerInfo = inspectEncryptedHeader(payload);
  if (!headerInfo.valid || headerInfo.iterations === undefined) {
    throw new Error(headerInfo.error ?? 'Pacote criptografado inválido.');
  }

  const header = payload.subarray(0, ENCRYPTION_HEADER_BYTES);
  const salt = payload.subarray(10, 26);
  const iv = payload.subarray(26, 38);
  const ciphertext = payload.subarray(ENCRYPTION_HEADER_BYTES);

  const key = await deriveAesKey(password, salt, headerInfo.iterations, ['decrypt']);
  const subtle = getSubtle();
  try {
    const plainBuffer = await subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toBufferSource(iv),
        additionalData: toBufferSource(header),
        tagLength: 128,
      },
      key,
      toBufferSource(ciphertext),
    );
    return new Uint8Array(plainBuffer);
  } catch {
    throw new Error('Senha incorreta ou conteúdo adulterado/corrompido.');
  }
}

export async function encryptText(
  text: string,
  password: string,
  iterations = DEFAULT_PBKDF2_ITERATIONS,
): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const encrypted = await encryptBytes(bytes, password, iterations);
  return bytesToBase64(encrypted, false);
}

export async function decryptText(base64Payload: string, password: string): Promise<string> {
  const payload = base64ToBytes(base64Payload);
  const plain = await decryptBytes(payload, password);
  return new TextDecoder('utf-8', { fatal: true }).decode(plain);
}

// ============================================================================
// Secrets, API Keys, Key Pairs (PEM/JWK) & RFC 6238 TOTP
// ============================================================================

export type SecretEncoding = 'hex' | 'base64url' | 'base32' | 'ascii';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const ASCII_SECRET_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function base32Encode(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i]!;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]!;
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]!;
  }
  return output;
}

export function base32Decode(input: string): Uint8Array<ArrayBuffer> {
  const cleaned = input.toUpperCase().replace(/[\s=-]+/g, '');
  if (cleaned.length === 0) {
    throw new Error('Segredo Base32 vazio.');
  }

  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]!);
    if (idx === -1) {
      throw new Error(`Caractere inválido no segredo Base32: "${cleaned[i]}"`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function generateSecretToken(options: {
  encoding: SecretEncoding;
  byteLength: number;
  prefix?: string;
}): string {
  const byteLength = Math.trunc(options.byteLength);
  if (!Number.isInteger(byteLength) || byteLength < 4 || byteLength > 256) {
    throw new Error('O tamanho do segredo deve estar entre 4 e 256 bytes.');
  }

  let core: string;
  if (options.encoding === 'ascii') {
    const chars: string[] = [];
    for (let i = 0; i < byteLength; i++) {
      chars.push(ASCII_SECRET_CHARS[randomInt(ASCII_SECRET_CHARS.length)]!);
    }
    core = chars.join('');
  } else {
    const bytes = getRandomBytes(byteLength);
    if (options.encoding === 'hex') {
      core = bufferToHex(bytes, false);
    } else if (options.encoding === 'base64url') {
      core = bytesToBase64(bytes, true);
    } else {
      core = base32Encode(bytes);
    }
  }

  return options.prefix ? `${options.prefix}${core}` : core;
}

export function generateUuidV4(): string {
  const bytes = getRandomBytes(16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bufferToHex(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function generateUuidV7(timestampMs = Date.now()): string {
  const bytes = getRandomBytes(16);
  const ts = BigInt(Math.max(0, Math.trunc(timestampMs)));
  bytes[0] = Number((ts >> 40n) & 0xffn);
  bytes[1] = Number((ts >> 32n) & 0xffn);
  bytes[2] = Number((ts >> 24n) & 0xffn);
  bytes[3] = Number((ts >> 16n) & 0xffn);
  bytes[4] = Number((ts >> 8n) & 0xffn);
  bytes[5] = Number(ts & 0xffn);
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bufferToHex(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export type KeyPairAlgorithm =
  | 'ECDSA-P256'
  | 'ECDSA-P384'
  | 'RSA-OAEP-2048'
  | 'RSA-PSS-2048'
  | 'Ed25519';

export interface GeneratedKeyPairResult {
  algorithm: KeyPairAlgorithm;
  publicKeyPem: string;
  privateKeyPem: string;
  publicKeyJwk: string;
  privateKeyJwk: string;
}

function derToPem(der: ArrayBuffer, label: 'PUBLIC KEY' | 'PRIVATE KEY'): string {
  const b64 = bytesToBase64(new Uint8Array(der), false);
  const lines = b64.match(/.{1,64}/g) ?? [b64];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
}

export async function generateKeyPair(
  algorithm: KeyPairAlgorithm,
): Promise<GeneratedKeyPairResult> {
  const subtle = getSubtle();
  let pair: CryptoKeyPair;

  try {
    if (algorithm === 'ECDSA-P256') {
      pair = (await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
        'sign',
        'verify',
      ])) as CryptoKeyPair;
    } else if (algorithm === 'ECDSA-P384') {
      pair = (await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-384' }, true, [
        'sign',
        'verify',
      ])) as CryptoKeyPair;
    } else if (algorithm === 'RSA-OAEP-2048') {
      pair = (await subtle.generateKey(
        {
          name: 'RSA-OAEP',
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: 'SHA-256',
        },
        true,
        ['encrypt', 'decrypt'],
      )) as CryptoKeyPair;
    } else if (algorithm === 'RSA-PSS-2048') {
      pair = (await subtle.generateKey(
        {
          name: 'RSA-PSS',
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: 'SHA-256',
        },
        true,
        ['sign', 'verify'],
      )) as CryptoKeyPair;
    } else {
      pair = (await subtle.generateKey({ name: 'Ed25519' }, true, [
        'sign',
        'verify',
      ])) as CryptoKeyPair;
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'NotSupportedError') {
      throw new Error(
        `O algoritmo ${algorithm} não é suportado por este navegador/ambiente. Tente ECDSA-P256 ou RSA.`,
      );
    }
    throw err;
  }

  const [spki, pkcs8, pubJwk, privJwk] = await Promise.all([
    subtle.exportKey('spki', pair.publicKey),
    subtle.exportKey('pkcs8', pair.privateKey),
    subtle.exportKey('jwk', pair.publicKey),
    subtle.exportKey('jwk', pair.privateKey),
  ]);

  return {
    algorithm,
    publicKeyPem: derToPem(spki, 'PUBLIC KEY'),
    privateKeyPem: derToPem(pkcs8, 'PRIVATE KEY'),
    publicKeyJwk: JSON.stringify(pubJwk, null, 2),
    privateKeyJwk: JSON.stringify(privJwk, null, 2),
  };
}

export type TotpAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-512';

export interface TotpOptions {
  timestampMs?: number;
  period?: number;
  digits?: 6 | 8;
  algorithm?: TotpAlgorithm;
}

export interface TotpResult {
  code: string;
  remainingSeconds: number;
  period: number;
  counter: number;
}

async function computeHotp(
  secretBytes: Uint8Array,
  counter: number,
  digits: 6 | 8,
  algorithm: TotpAlgorithm,
): Promise<string> {
  const subtle = getSubtle();
  const counterBytes = new Uint8Array(8);
  const c = BigInt(Math.max(0, Math.trunc(counter)));
  for (let i = 7; i >= 0; i--) {
    counterBytes[i] = Number((c >> BigInt((7 - i) * 8)) & 0xffn);
  }

  const key = await subtle.importKey(
    'raw',
    toBufferSource(secretBytes),
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await subtle.sign('HMAC', key, toBufferSource(counterBytes)));
  const offset = sig[sig.length - 1]! & 0x0f;
  const binCode =
    ((sig[offset]! & 0x7f) << 24) |
    ((sig[offset + 1]! & 0xff) << 16) |
    ((sig[offset + 2]! & 0xff) << 8) |
    (sig[offset + 3]! & 0xff);
  const mod = Math.pow(10, digits);
  return (binCode % mod).toString().padStart(digits, '0');
}

export async function generateTotp(
  secretBase32: string,
  opts: TotpOptions = {},
): Promise<TotpResult> {
  const period = Math.max(5, Math.trunc(opts.period ?? 30));
  const digits = opts.digits ?? 6;
  const algorithm = opts.algorithm ?? 'SHA-1';
  const timestampMs = opts.timestampMs ?? Date.now();
  const epochSeconds = Math.floor(timestampMs / 1000);
  const counter = Math.floor(epochSeconds / period);
  const remainingSeconds = period - (epochSeconds % period);

  const secretBytes = base32Decode(secretBase32);
  const code = await computeHotp(secretBytes, counter, digits, algorithm);
  return { code, remainingSeconds, period, counter };
}

export async function verifyTotp(
  secretBase32: string,
  candidateCode: string,
  opts: TotpOptions & { window?: number } = {},
): Promise<{ valid: boolean; delta: number | null }> {
  const cleaned = candidateCode.replace(/\s+/g, '');
  const digits = opts.digits ?? 6;
  if (!new RegExp(`^\\d{${digits}}$`).test(cleaned)) {
    return { valid: false, delta: null };
  }

  const period = Math.max(5, Math.trunc(opts.period ?? 30));
  const algorithm = opts.algorithm ?? 'SHA-1';
  const timestampMs = opts.timestampMs ?? Date.now();
  const window = Math.max(0, Math.min(5, Math.trunc(opts.window ?? 1)));
  const baseCounter = Math.floor(Math.floor(timestampMs / 1000) / period);
  const secretBytes = base32Decode(secretBase32);

  for (let delta = -window; delta <= window; delta++) {
    const testCounter = baseCounter + delta;
    if (testCounter < 0) continue;
    const expected = await computeHotp(secretBytes, testCounter, digits, algorithm);
    if (expected === cleaned) {
      return { valid: true, delta };
    }
  }
  return { valid: false, delta: null };
}

export function buildOtpAuthUri(params: {
  secretBase32: string;
  accountName: string;
  issuer?: string;
  algorithm?: TotpAlgorithm;
  digits?: 6 | 8;
  period?: number;
}): string {
  const cleanSecret = params.secretBase32.toUpperCase().replace(/[\s=-]+/g, '');
  const account = params.accountName.trim() || 'usuario@local';
  const issuer = params.issuer?.trim() || 'LocalToolkit';
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const algParam = (params.algorithm ?? 'SHA-1').replace('-', '');
  const digits = params.digits ?? 6;
  const period = Math.max(5, Math.trunc(params.period ?? 30));

  return `otpauth://totp/${label}?secret=${cleanSecret}&issuer=${encodeURIComponent(
    issuer,
  )}&algorithm=${algParam}&digits=${digits}&period=${period}`;
}
