import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, CopyButton, ErrorNote, Panel, downloadTextFile } from '../../components/ui';
import { stripExtension } from '../../utils/file';
import { ocrStatusLabel, recognizeImage, type OcrLang, type OcrProgress } from '../../utils/ocr';

const LANGS: ReadonlyArray<{ id: OcrLang; label: string }> = [
  { id: 'por', label: 'Português' },
  { id: 'eng', label: 'Inglês' },
  { id: 'por+eng', label: 'Português + Inglês' },
];

export default function ImageOcr() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [lang, setLang] = useState<OcrLang>('por');
  const [progress, setProgress] = useState<OcrProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [text, setText] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pick = (files: File[]) => {
    const img = files.find((f) => f.type.startsWith('image/')) ?? files[0];
    if (!img) return;
    setFile(img);
    setText('');
    setConfidence(null);
    setError(null);
  };

  const run = async () => {
    if (!file) return;
    setRunning(true);
    setError(null);
    setProgress({ status: 'loading tesseract core', progress: 0 });
    try {
      const result = await recognizeImage(file, lang, setProgress);
      setText(result.text);
      setConfidence(result.confidence);
      if (!result.text) setError('Nenhum texto encontrado. Tente uma imagem mais nítida ou outro idioma.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao reconhecer o texto.');
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="image/png,image/jpeg,image/webp,image/bmp,image/gif" multiple={false} label="Arraste uma foto, print ou página escaneada" onFiles={pick} />

      <Panel title="Idioma do texto">
        <ChipGroup value={lang} onChange={(v) => { setLang(v); setText(''); setConfidence(null); }} options={LANGS} />
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          O OCR (Tesseract em WebAssembly) e os idiomas vêm junto do site: a primeira leitura carrega cerca de 5 MB e depois funciona até sem internet.
          A imagem e o texto não saem do seu navegador.
        </p>
      </Panel>

      {file && (
        <Panel title={file.name}>
          <div className="grid gap-4 lg:grid-cols-2">
            {preview && (
              <img src={preview} alt="Imagem enviada" className="max-h-[420px] w-full rounded-lg border border-ink bg-white object-contain dark:bg-slate-900" />
            )}
            <div className="flex min-h-[220px] flex-col gap-3">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={running ? '' : 'O texto reconhecido aparece aqui e pode ser editado.'}
                className="min-h-[220px] flex-1 rounded-lg border border-ink bg-white p-3 font-mono text-sm text-ink dark:bg-slate-900 dark:text-slate-100"
              />
              {progress && (
                <div className="space-y-1" aria-live="polite">
                  <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>{ocrStatusLabel(progress.status)}</span>
                    <span className="tabular-nums">{Math.round(progress.progress * 100)}%</span>
                  </div>
                  <div className="h-3 overflow-hidden rounded border border-ink bg-white dark:bg-slate-900">
                    <div className="h-full bg-lime transition-[width]" style={{ width: `${Math.round(progress.progress * 100)}%` }} />
                  </div>
                </div>
              )}
              {confidence !== null && text && (
                <p className="text-xs text-slate-500 dark:text-slate-400">Confiança média: {Math.round(confidence)}%</p>
              )}
            </div>
          </div>
          <ErrorNote message={error} />
          <div className="mt-4 flex flex-wrap gap-2">
            <ActionButton onClick={run} disabled={running}>
              {running ? 'Lendo…' : 'Extrair texto'}
            </ActionButton>
            {text && <CopyButton text={text} label="Copiar texto" />}
            {text && (
              <ActionButton variant="secondary" onClick={() => downloadTextFile(text, `${stripExtension(file.name)}.txt`)}>
                Baixar .txt
              </ActionButton>
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}
