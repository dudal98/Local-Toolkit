// Tabela ASCII (0–127) com a faixa Latin-1 (128–255) opcional.

const CONTROL: ReadonlyArray<[string, string]> = [
  ['NUL', 'Nulo'],
  ['SOH', 'Início de cabeçalho'],
  ['STX', 'Início de texto'],
  ['ETX', 'Fim de texto (Ctrl+C)'],
  ['EOT', 'Fim de transmissão (Ctrl+D)'],
  ['ENQ', 'Consulta'],
  ['ACK', 'Confirmação'],
  ['BEL', 'Sinal sonoro (\\a)'],
  ['BS', 'Retrocesso (\\b)'],
  ['HT', 'Tabulação horizontal (\\t)'],
  ['LF', 'Nova linha (\\n)'],
  ['VT', 'Tabulação vertical (\\v)'],
  ['FF', 'Nova página (\\f)'],
  ['CR', 'Retorno de carro (\\r)'],
  ['SO', 'Shift out'],
  ['SI', 'Shift in'],
  ['DLE', 'Escape de enlace de dados'],
  ['DC1', 'Controle de dispositivo 1 (XON)'],
  ['DC2', 'Controle de dispositivo 2'],
  ['DC3', 'Controle de dispositivo 3 (XOFF)'],
  ['DC4', 'Controle de dispositivo 4'],
  ['NAK', 'Confirmação negativa'],
  ['SYN', 'Ocioso síncrono'],
  ['ETB', 'Fim de bloco de transmissão'],
  ['CAN', 'Cancelar'],
  ['EM', 'Fim do meio'],
  ['SUB', 'Substituto (Ctrl+Z)'],
  ['ESC', 'Escape (\\e)'],
  ['FS', 'Separador de arquivo'],
  ['GS', 'Separador de grupo'],
  ['RS', 'Separador de registro'],
  ['US', 'Separador de unidade'],
];

const NAMED_ENTITIES: Record<number, string> = { 34: '&quot;', 38: '&amp;', 39: '&apos;', 60: '&lt;', 62: '&gt;', 160: '&nbsp;', 169: '&copy;', 174: '&reg;', 176: '&deg;', 171: '&laquo;', 187: '&raquo;', 183: '&middot;', 215: '&times;', 247: '&divide;' };

export interface AsciiRow {
  dec: number;
  hex: string;
  oct: string;
  bin: string;
  char: string;
  /** Nome curto (NUL, LF, SP…) ou o próprio caractere. */
  name: string;
  description: string;
  html: string;
  /** Notação ^X para caracteres de controle. */
  caret: string;
}

export function asciiRow(code: number): AsciiRow {
  const base = {
    dec: code,
    hex: code.toString(16).toUpperCase().padStart(2, '0'),
    oct: code.toString(8).padStart(3, '0'),
    bin: code.toString(2).padStart(8, '0'),
    html: NAMED_ENTITIES[code] ?? `&#${code};`,
  };
  if (code < 32) return { ...base, char: '', name: CONTROL[code][0], description: CONTROL[code][1], caret: `^${String.fromCharCode(code + 64)}` };
  if (code === 127) return { ...base, char: '', name: 'DEL', description: 'Apagar', caret: '^?' };
  if (code === 32) return { ...base, char: ' ', name: 'SP', description: 'Espaço', caret: '' };
  if (code >= 128 && code < 160) return { ...base, char: '', name: `C1-${base.hex}`, description: 'Controle C1 (no Windows-1252 vira €, ‚, ƒ…)', caret: '' };
  if (code === 160) return { ...base, char: ' ', name: 'NBSP', description: 'Espaço sem quebra', caret: '' };
  const char = String.fromCharCode(code);
  let description = 'Símbolo';
  if (/[0-9]/.test(char)) description = 'Dígito';
  else if (/[A-Z]/.test(char)) description = 'Letra maiúscula';
  else if (/[a-z]/.test(char)) description = 'Letra minúscula';
  else if (code > 160 && /\p{L}/u.test(char)) description = char === char.toUpperCase() ? 'Letra maiúscula acentuada' : 'Letra minúscula acentuada';
  return { ...base, char, name: char, description, caret: '' };
}

export function asciiTable(includeLatin1: boolean): AsciiRow[] {
  return Array.from({ length: includeLatin1 ? 256 : 128 }, (_, i) => asciiRow(i));
}

export function filterAscii(rows: readonly AsciiRow[], query: string): AsciiRow[] {
  const q = query.trim();
  if (!q) return [...rows];
  const low = q.toLowerCase();
  const exact = (r: AsciiRow) => r.char === q || String(r.dec) === q || r.hex.toLowerCase() === low.replace(/^0x/, '') || r.name.toLowerCase() === low;
  // Correspondências exatas primeiro; depois as que só batem na descrição.
  return [...rows.filter(exact), ...rows.filter((r) => !exact(r) && q.length > 2 && r.description.toLowerCase().includes(low))];
}
