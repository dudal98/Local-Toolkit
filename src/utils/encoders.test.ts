import { describe, expect, it } from 'vitest';
import {
  NAMED_ENTITIES,
  convertNumberBase,
  decodeBase32,
  decodeHtmlEntities,
  decodeMorse,
  encodeBase32,
  encodeHtmlEntities,
  encodeMorse,
  fromCodePoints,
  radixToText,
  rot13,
  rot47,
  textToRadix,
  toCodePoints,
} from './encoders';

describe('entidades HTML', () => {
  it('tabela Latin-1 completa e alinhada', () => {
    expect(NAMED_ENTITIES.nbsp).toBe(0xa0);
    expect(NAMED_ENTITIES.aacute).toBe(0xe1);
    expect(NAMED_ENTITIES.yuml).toBe(0xff);
    expect(NAMED_ENTITIES.Ccedil).toBe(0xc7);
  });
  it('codifica nos três modos e decodifica de volta', () => {
    const t = `<a href="x">Ação & 'café' ☕</a>`;
    expect(encodeHtmlEntities(t, 'basic')).toBe('&lt;a href=&quot;x&quot;&gt;Ação &amp; &#39;café&#39; ☕&lt;/a&gt;');
    expect(encodeHtmlEntities('ação ☕', 'named')).toBe('a&ccedil;&atilde;o &#x2615;');
    expect(encodeHtmlEntities('á', 'numeric')).toBe('&#xE1;');
    for (const mode of ['basic', 'named', 'numeric'] as const) expect(decodeHtmlEntities(encodeHtmlEntities(t, mode))).toBe(t);
  });
  it('decodificação deixa entidades desconhecidas ou inválidas intactas', () => {
    expect(decodeHtmlEntities('&foo; &#xD800; &#65; &hellip;')).toBe('&foo; &#xD800; A …');
  });
});

describe('bytes', () => {
  it('hex, binário, octal e decimal com UTF-8', () => {
    expect(textToRadix('Hé', 16)).toBe('48 C3 A9');
    expect(textToRadix('A', 2)).toBe('01000001');
    expect(textToRadix('A', 8)).toBe('101');
    expect(textToRadix('Hi', 10, ',')).toBe('72,105');
  });
  it('decodifica com ou sem separadores e prefixos', () => {
    expect(radixToText('48 C3 A9', 16)).toBe('Hé');
    expect(radixToText('48c3a9', 16)).toBe('Hé');
    expect(radixToText('0x48 0x69', 16)).toBe('Hi');
    expect(radixToText('\\x48\\x69', 16)).toBe('Hi');
    expect(radixToText('0100100001101001', 2)).toBe('Hi');
    expect(radixToText('72, 105', 10)).toBe('Hi');
  });
  it('erros claros', () => {
    expect(() => radixToText('GG', 16)).toThrow(/não é um valor válido/);
    expect(() => radixToText('300', 10)).toThrow(/passa de 255/);
    expect(() => radixToText('FF', 16)).toThrow(/UTF-8/);
  });
});

describe('Base32, ROT e Morse', () => {
  it('Base32 segue os vetores da RFC 4648', () => {
    const vectors: [string, string][] = [['', ''], ['f', 'MY======'], ['fo', 'MZXQ===='], ['foo', 'MZXW6==='], ['foob', 'MZXW6YQ='], ['fooba', 'MZXW6YTB'], ['foobar', 'MZXW6YTBOI======']];
    for (const [plain, b32] of vectors) {
      expect(encodeBase32(plain)).toBe(b32);
      expect(decodeBase32(b32)).toBe(plain);
    }
    expect(decodeBase32('mzxw 6ytb')).toBe('fooba');
    expect(() => decodeBase32('MZ1')).toThrow(/inválido/);
  });
  it('ROT13 e ROT47 são simétricos', () => {
    expect(rot13('Hello, World!')).toBe('Uryyb, Jbeyq!');
    expect(rot13(rot13('Ação abc'))).toBe('Ação abc');
    expect(rot47('Hello 123')).toBe('w6==@ `ab');
    expect(rot47(rot47('Hello 123!'))).toBe('Hello 123!');
  });
  it('Morse ida e volta, com acentos e desconhecidos', () => {
    expect(encodeMorse('SOS ajuda').output).toBe('... --- ... / .- .--- ..- -.. .-');
    expect(encodeMorse('Ação').output).toBe('.- -.-. .- ---');
    expect(encodeMorse('a#').unknown).toEqual(['#']);
    expect(decodeMorse('... --- ... / .- .--- ..- -.. .-')).toBe('SOS AJUDA');
    expect(decodeMorse('•••')).toBe('S');
  });
});

describe('pontos de código', () => {
  it('formata em todos os formatos', () => {
    expect(toCodePoints('á😀')).toBe('U+00E1 U+1F600');
    expect(toCodePoints('á', 'js')).toBe('\\u{E1}');
    expect(toCodePoints('á', 'html')).toBe('&#xE1;');
    expect(toCodePoints('á', 'decimal')).toBe('225');
  });
  it('lê vários formatos, inclusive pares substitutos', () => {
    expect(fromCodePoints('U+00E1 U+1F600')).toBe('á😀');
    expect(fromCodePoints('\\uD83D\\uDE00')).toBe('😀');
    expect(fromCodePoints('&#x41;&#66;0x43 68')).toBe('ABCD');
    expect(() => fromCodePoints('U+110000')).toThrow();
  });
});

describe('bases numéricas', () => {
  it('converte entre bases, com negativos e números enormes', () => {
    expect(convertNumberBase('255', 10, 16)).toBe('FF');
    expect(convertNumberBase('0xff', 16, 2)).toBe('11111111');
    expect(convertNumberBase('-10', 10, 2)).toBe('-1010');
    expect(convertNumberBase('zz', 36, 10)).toBe('1295');
    expect(convertNumberBase('18446744073709551616', 10, 16)).toBe('10000000000000000');
    expect(() => convertNumberBase('12', 2, 10)).toThrow(/dígito válido/);
  });
});
