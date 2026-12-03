import { describe, it, expect } from 'vitest';
import { formatBytes, stripExtension } from './file';

describe('formatBytes', () => {
  it('returns "0 B" for zero and negative values', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(-0)).toBe('0 B');
    expect(formatBytes(-1)).toBe('0 B');
    expect(formatBytes(-2048)).toBe('0 B');
  });

  it('formats byte values under 1 KB without decimals', () => {
    expect(formatBytes(1)).toBe('1 B');
    expect(formatBytes(9)).toBe('9 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1023)).toBe('1023 B');
  });

  it('formats KB values with 1 decimal below 10 and 0 decimals from 10 upward', () => {
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(10239)).toBe('10.0 KB');
    expect(formatBytes(10240)).toBe('10 KB');
    expect(formatBytes(1024 * 1024 - 1)).toBe('1024 KB');
  });

  it('formats MB and GB boundaries and clamps TB-scale values to GB', () => {
    expect(formatBytes(1024 ** 2)).toBe('1.0 MB');
    expect(formatBytes(5.5 * 1024 ** 2)).toBe('5.5 MB');
    expect(formatBytes(10 * 1024 ** 2)).toBe('10 MB');

    expect(formatBytes(1024 ** 3)).toBe('1.0 GB');
    expect(formatBytes(2.5 * 1024 ** 3)).toBe('2.5 GB');
    expect(formatBytes(10 * 1024 ** 3)).toBe('10 GB');
    expect(formatBytes(1024 ** 4)).toBe('1024 GB');
  });
});

describe('stripExtension', () => {
  it('strips a single extension', () => {
    expect(stripExtension('photo.png')).toBe('photo');
    expect(stripExtension('document.pdf')).toBe('document');
  });

  it('strips only the final extension on multi-dot filenames', () => {
    expect(stripExtension('archive.tar.gz')).toBe('archive.tar');
    expect(stripExtension('my.backup.2026.json')).toBe('my.backup.2026');
  });

  it('returns filenames without extensions and empty strings unchanged', () => {
    expect(stripExtension('README')).toBe('README');
    expect(stripExtension('')).toBe('');
  });

  it('preserves leading-dot hidden filenames and handles secondary extensions', () => {
    expect(stripExtension('.gitignore')).toBe('.gitignore');
    expect(stripExtension('.env')).toBe('.env');
    expect(stripExtension('.env.local')).toBe('.env');
  });

  it('handles trailing dots and path-like strings', () => {
    expect(stripExtension('file.')).toBe('file');
    expect(stripExtension('folder/sub/image.webp')).toBe('folder/sub/image');
  });
});
