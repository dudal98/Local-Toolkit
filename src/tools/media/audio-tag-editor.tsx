import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, ImagePlus, Trash2, X } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, DownloadButton, ErrorNote, Panel, SelectField } from '../../components/ui';
import { downloadAsZip, downloadBlob, formatBytes } from '../../utils/file';
import {
  EMPTY_TAGS,
  ID3V1_GENRES,
  TAG_FIELDS,
  imageMime,
  mergeTags,
  readAudioTags,
  tagsFromFilename,
  writeAudioTags,
  type AudioCover,
  type AudioTagFormat,
  type AudioTags,
  type CoverChange,
  type FilenamePattern,
} from '../../utils/audio-tags';
import { t, tx } from '../../i18n';

interface Item {
  id: number;
  file: File;
  bytes: Uint8Array;
  format: AudioTagFormat;
  tags: AudioTags;
  /** Capa mostrada agora (a original ou a nova). */
  cover: AudioCover | null;
  coverChange: CoverChange;
  selected: boolean;
}

const LABELS: Record<keyof AudioTags, string> = {
  title: 'Título',
  artist: 'Artista',
  album: 'Álbum',
  albumArtist: 'Artista do álbum',
  date: 'Data de lançamento',
  track: 'Faixa nº',
  disc: 'Disco nº',
  genre: 'Gênero',
  composer: 'Compositor',
  comment: 'Comentário',
};

const PLACEHOLDERS: Partial<Record<keyof AudioTags, string>> = {
  date: 'AAAA ou AAAA-MM-DD',
  track: 'ex.: 3 ou 3/12',
  disc: 'ex.: 1 ou 1/2',
};

/** Campos que fazem sentido aplicar a vários arquivos de uma vez. */
const BULK_FIELDS: ReadonlyArray<keyof AudioTags> = ['artist', 'album', 'albumArtist', 'date', 'genre', 'disc', 'composer', 'comment'];

const GENRES = [...new Set(['MPB', 'Samba', 'Bossa Nova', 'Sertanejo', 'Forró', 'Pagode', 'Axé', 'Funk Brasileiro', 'Brega', 'Podcast', 'Audiobook', ...ID3V1_GENRES])];

const PATTERNS: ReadonlyArray<{ id: FilenamePattern; label: string }> = [
  { id: 'artist-title', label: 'Artista - Título' },
  { id: 'track-title', label: 'Nº - Título' },
  { id: 'track-artist-title', label: 'Nº - Artista - Título' },
  { id: 'title', label: 'Só o título' },
];

const inputClass =
  'w-full min-w-0 rounded border-2 border-ink bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:bg-paper dark:border-slate-100 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900';

function TagInput({ field, value, onChange, placeholder }: { field: keyof AudioTags; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className={`block ${field === 'comment' ? 'sm:col-span-2' : ''}`}>
      <span className="nb-label mb-1 block">{tx(LABELS[field])}</span>
      <input
        type="text"
        value={value}
        list={field === 'genre' ? 'audio-tag-genres' : undefined}
        placeholder={tx(placeholder ?? PLACEHOLDERS[field])}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    </label>
  );
}

function CoverThumb({ cover, size = 'h-12 w-12' }: { cover: AudioCover | null; size?: string }) {
  const url = useMemo(() => (cover ? URL.createObjectURL(new Blob([cover.data.slice()], { type: cover.mime })) : null), [cover]);
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);
  return url ? (
    <img src={url} alt={t('Capa')} className={`${size} shrink-0 rounded border-2 border-ink object-cover dark:border-slate-100`} />
  ) : (
    <span className={`${size} flex shrink-0 items-center justify-center rounded border-2 border-dashed border-slate-400 text-[10px] font-bold uppercase text-slate-400`}>
      {t('sem capa')}
    </span>
  );
}

async function pickCover(file: File): Promise<AudioCover> {
  const data = new Uint8Array(await file.arrayBuffer());
  return { mime: file.type && file.type.startsWith('image/') ? file.type : imageMime(data), data };
}

function outputName(item: Item): string {
  return item.file.name;
}

let nextId = 1;

export default function AudioTagEditor() {
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [bulk, setBulk] = useState<Partial<AudioTags>>({});
  const [bulkCover, setBulkCover] = useState<CoverChange>({ kind: 'keep' });
  const [pattern, setPattern] = useState<FilenamePattern>('artist-title');
  const [withTotal, setWithTotal] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const bulkCoverRef = useRef<HTMLInputElement>(null);
  const itemCoverRef = useRef<HTMLInputElement>(null);
  const coverTarget = useRef<number | null>(null);

  const selected = items.filter((i) => i.selected);
  const allSelected = items.length > 0 && selected.length === items.length;

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2500);
  };

  const onFiles = async (files: File[]) => {
    setBusy(true);
    const fails: string[] = [];
    const added: Item[] = [];
    for (const file of files) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const parsed = readAudioTags(bytes, file.name);
        added.push({ id: nextId++, file, bytes, format: parsed.format, tags: parsed.tags, cover: parsed.cover, coverChange: { kind: 'keep' }, selected: true });
      } catch (e) {
        fails.push(`${file.name}: ${e instanceof Error ? tx(e.message) : t('não foi possível ler')}`);
      }
    }
    setItems((prev) => [...prev, ...added]);
    if (added.length === 1 && items.length === 0) setOpen(added[0]!.id);
    setErrors(fails);
    setBusy(false);
  };

  const update = (id: number, fn: (it: Item) => Item) => setItems((prev) => prev.map((it) => (it.id === id ? fn(it) : it)));

  const applyBulk = () => {
    setItems((prev) =>
      prev.map((it) => {
        if (!it.selected) return it;
        const next = { ...it, tags: mergeTags(it.tags, bulk) };
        if (bulkCover.kind === 'set') return { ...next, cover: bulkCover.cover, coverChange: bulkCover };
        if (bulkCover.kind === 'remove') return { ...next, cover: null, coverChange: bulkCover };
        return next;
      }),
    );
    flash(t('Aplicado a {0} arquivo(s).', { 0: selected.length }));
  };

  const fillFromNames = () => {
    setItems((prev) => prev.map((it) => (it.selected ? { ...it, tags: mergeTags(it.tags, tagsFromFilename(it.file.name, pattern)) } : it)));
    flash(t('Preenchido a partir do nome de {0} arquivo(s).', { 0: selected.length }));
  };

  const numberTracks = () => {
    setItems((prev) => {
      // Sem contador externo: o React pode chamar esta função duas vezes (StrictMode).
      const order = prev.filter((x) => x.selected).map((x) => x.id);
      return prev.map((it) => {
        const n = order.indexOf(it.id) + 1;
        return n > 0 ? { ...it, tags: { ...it.tags, track: withTotal ? `${n}/${order.length}` : String(n) } } : it;
      });
    });
    flash(t('Faixas numeradas na ordem da lista.'));
  };

  const move = (id: number, dir: -1 | 1) =>
    setItems((prev) => {
      const i = prev.findIndex((x) => x.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const copy = [...prev];
      [copy[i], copy[j]] = [copy[j]!, copy[i]!];
      return copy;
    });

  const build = (it: Item) => writeAudioTags(it.bytes, it.format, it.tags, it.coverChange);
  const mime = (it: Item) => (it.format === 'flac' ? 'audio/flac' : 'audio/mpeg');

  const downloadOne = (it: Item) => {
    try {
      downloadBlob(new Blob([build(it)], { type: mime(it) }), outputName(it));
    } catch (e) {
      setErrors([`${it.file.name}: ${e instanceof Error ? tx(e.message) : t('falha ao gravar')}`]);
    }
  };

  const downloadAll = async () => {
    const list = selected.length ? selected : items;
    setBusy(true);
    try {
      if (list.length === 1) downloadOne(list[0]!);
      else await downloadAsZip(list.map((it) => ({ name: outputName(it), data: build(it) })), 'audios-com-tags.zip');
    } catch (e) {
      setErrors([e instanceof Error ? tx(e.message) : t('Falha ao gerar os arquivos.')]);
    } finally {
      setBusy(false);
    }
  };

  const onBulkCover = async (file: File | undefined) => {
    if (!file) return;
    setBulkCover({ kind: 'set', cover: await pickCover(file) });
  };

  const onItemCover = async (file: File | undefined) => {
    const id = coverTarget.current;
    if (!file || id === null) return;
    const cover = await pickCover(file);
    update(id, (it) => ({ ...it, cover, coverChange: { kind: 'set', cover } }));
  };

  return (
    <div className="space-y-6">
      <datalist id="audio-tag-genres">
        {GENRES.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      <input ref={bulkCoverRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => { void onBulkCover(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={itemCoverRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => { void onItemCover(e.target.files?.[0]); e.target.value = ''; }} />

      <DropZone accept=".mp3,.flac,audio/mpeg,audio/flac,audio/x-flac" label="Arraste arquivos MP3 ou FLAC (um ou vários) ou clique para selecionar" onFiles={(f) => void onFiles(f)} />

      {busy && <p className="text-sm font-medium">{t('Lendo os arquivos…')}</p>}
      {errors.map((e) => (
        <ErrorNote key={e} message={e} />
      ))}

      {items.length > 0 && (
        <>
          <Panel title="Editar em massa">
            <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">
              {t('Os campos preenchidos aqui substituem os dos arquivos marcados na lista; campos em branco não mudam nada.')}
            </p>
            <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {BULK_FIELDS.map((f) => (
                <TagInput key={f} field={f} value={bulk[f] ?? ''} onChange={(v) => setBulk((b) => ({ ...b, [f]: v }))} />
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="nb-label">{t('Capa')}:</span>
              {bulkCover.kind === 'set' && <CoverThumb cover={bulkCover.cover} size="h-10 w-10" />}
              <ActionButton variant="secondary" icon={<ImagePlus className="h-4 w-4" />} onClick={() => bulkCoverRef.current?.click()}>
                {bulkCover.kind === 'set' ? 'Trocar imagem' : 'Escolher imagem'}
              </ActionButton>
              <ActionButton variant="secondary" icon={<X className="h-4 w-4" />} onClick={() => setBulkCover(bulkCover.kind === 'remove' ? { kind: 'keep' } : { kind: 'remove' })}>
                {bulkCover.kind === 'remove' ? 'Não remover capa' : 'Remover capa'}
              </ActionButton>
              {bulkCover.kind === 'set' && (
                <button type="button" className="text-xs font-bold underline" onClick={() => setBulkCover({ kind: 'keep' })}>
                  {t('Manter capas atuais')}
                </button>
              )}
              {bulkCover.kind === 'remove' && <span className="text-xs font-bold text-rose-600">{t('As capas dos arquivos marcados serão removidas.')}</span>}
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <ActionButton onClick={applyBulk} disabled={selected.length === 0}>
                {t('Aplicar aos marcados ({0})', { 0: selected.length })}
              </ActionButton>
            </div>

            <div className="mt-6 grid gap-4 border-t-2 border-dashed border-slate-300 pt-5 md:grid-cols-2">
              <div className="space-y-3">
                <SelectField label="Preencher pelo nome do arquivo" value={pattern} onChange={setPattern} options={PATTERNS} />
                <ActionButton variant="secondary" onClick={fillFromNames} disabled={selected.length === 0}>
                  Preencher dos nomes
                </ActionButton>
              </div>
              <div className="space-y-3">
                <span className="nb-label block">{t('Numerar faixas')}</span>
                <CheckboxField label="Incluir o total (ex.: 3/12)" checked={withTotal} onChange={setWithTotal} />
                <ActionButton variant="secondary" onClick={numberTracks} disabled={selected.length === 0}>
                  Numerar na ordem da lista
                </ActionButton>
              </div>
            </div>
            {notice && <p className="mt-4 text-sm font-bold">✓ {notice}</p>}
          </Panel>

          <Panel title="Arquivos">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <CheckboxField label="Marcar todos" checked={allSelected} onChange={(v) => setItems((prev) => prev.map((it) => ({ ...it, selected: v })))} />
              <div className="flex flex-wrap gap-2">
                <DownloadButton onClick={() => void downloadAll()} disabled={busy}>
                  {(selected.length || items.length) > 1 ? t('Baixar {0} arquivos (ZIP)', { 0: selected.length || items.length }) : 'Baixar arquivo'}
                </DownloadButton>
                <ActionButton variant="secondary" icon={<Trash2 className="h-4 w-4" />} onClick={() => { setItems([]); setOpen(null); }}>
                  Limpar
                </ActionButton>
              </div>
            </div>
            <ul className="space-y-3">
              {items.map((it, idx) => {
                const isOpen = open === it.id;
                return (
                  <li key={it.id} className="rounded border-2 border-ink bg-white dark:border-slate-100 dark:bg-slate-900">
                    <div className="flex flex-wrap items-center gap-3 p-3">
                      <input
                        type="checkbox"
                        aria-label={t('Marcar')}
                        checked={it.selected}
                        onChange={(e) => update(it.id, (x) => ({ ...x, selected: e.target.checked }))}
                        className="h-4 w-4"
                      />
                      <CoverThumb cover={it.cover} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{it.tags.title || it.file.name}</p>
                        <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                          {[it.tags.track && `#${it.tags.track}`, it.tags.artist, it.tags.album, it.tags.date].filter(Boolean).join(' · ') || t('sem metadados')}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {it.file.name} · {it.format.toUpperCase()} · {formatBytes(it.file.size)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button type="button" aria-label={t('Subir')} disabled={idx === 0} onClick={() => move(it.id, -1)} className="nb-btn rounded bg-white p-1.5 text-ink disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200">
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button type="button" aria-label={t('Descer')} disabled={idx === items.length - 1} onClick={() => move(it.id, 1)} className="nb-btn rounded bg-white p-1.5 text-ink disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200">
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setOpen(isOpen ? null : it.id)} className="nb-btn inline-flex items-center gap-1 rounded bg-lime px-3 py-1.5 text-xs text-ink">
                          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          {t('Editar')}
                        </button>
                        <button type="button" aria-label={t('Remover da lista')} onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))} className="nb-btn rounded bg-white p-1.5 text-ink dark:bg-slate-800 dark:text-slate-200">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    {isOpen && (
                      <div className="border-t-2 border-ink p-4 dark:border-slate-100">
                        <div className="grid gap-4 lg:grid-cols-[160px_1fr]">
                          <div className="space-y-2">
                            <CoverThumb cover={it.cover} size="h-40 w-40" />
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  coverTarget.current = it.id;
                                  itemCoverRef.current?.click();
                                }}
                                className="nb-btn inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 text-xs text-ink dark:bg-slate-800 dark:text-slate-200"
                              >
                                <ImagePlus className="h-3.5 w-3.5" /> {t('Trocar capa')}
                              </button>
                              {it.cover && (
                                <button type="button" onClick={() => update(it.id, (x) => ({ ...x, cover: null, coverChange: { kind: 'remove' } }))} className="nb-btn inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 text-xs text-ink dark:bg-slate-800 dark:text-slate-200">
                                  <X className="h-3.5 w-3.5" /> {t('Remover')}
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            {TAG_FIELDS.map((f) => (
                              <TagInput key={f} field={f} value={it.tags[f]} onChange={(v) => update(it.id, (x) => ({ ...x, tags: { ...x.tags, [f]: v } }))} />
                            ))}
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2">
                          <DownloadButton onClick={() => downloadOne(it)}>Baixar este arquivo</DownloadButton>
                          <ActionButton variant="secondary" onClick={() => update(it.id, (x) => ({ ...x, tags: { ...EMPTY_TAGS } }))}>
                            Apagar todos os campos
                          </ActionButton>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>
        </>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        {t('MP3 recebe uma tag ID3v2.3 (lida pelo Windows, iPhone, Android, iTunes e carros); FLAC usa os comentários Vorbis. Só os metadados mudam: o áudio é copiado byte a byte, sem perda de qualidade, e nada sai do seu computador.')}
      </p>
    </div>
  );
}
