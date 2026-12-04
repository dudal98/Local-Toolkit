import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, CodeBlock, DownloadButton, ErrorNote, Panel, TextField } from '../../components/ui';
import { canvasToBlob, get2d, loadImageToCanvas, pixelsToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { embedStegoMessage, extractStegoMessage, maxStegoBytes } from '../../utils/steganography';
import { locale } from '../../i18n';

type Mode = 'hide' | 'extract';

export default function ImageSteganography() {
  const [mode, setMode] = useState<Mode>('hide');
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [message, setMessage] = useState('');
  const [password, setPassword] = useState('');
  const [extracted, setExtracted] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (files: File[]) => {
    setError(null);
    setExtracted(null);
    try {
      setImg(await loadImageToCanvas(files[0]));
    } catch {
      setError('Não foi possível abrir a imagem.');
    }
  };

  const hideAndDownload = async () => {
    if (!img) return;
    if (!message) {
      setError('Digite a mensagem que deseja ocultar.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const px = get2d(img.canvas).getImageData(0, 0, img.width, img.height);
      const out = await embedStegoMessage(px, message, password);
      const canvas = pixelsToCanvas(out.data, out.width, out.height);
      // Sempre salva em PNG (sem perda), pois JPEG destruiria os bits LSB.
      const blob = await canvasToBlob(canvas, 'image/png');
      downloadBlob(blob, `${stripExtension(img.name)}-oculta.png`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao ocultar a mensagem.');
    } finally {
      setBusy(false);
    }
  };

  const extract = async () => {
    if (!img) return;
    setBusy(true);
    setError(null);
    setExtracted(null);
    try {
      const px = get2d(img.canvas).getImageData(0, 0, img.width, img.height);
      setExtracted(await extractStegoMessage(px, password));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao extrair mensagem.');
    } finally {
      setBusy(false);
    }
  };

  const cap = img ? maxStegoBytes(img.width, img.height) : 0;

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
          setExtracted(null);
        }}
        options={[
          { id: 'hide', label: 'Ocultar mensagem em PNG' },
          { id: 'extract', label: 'Extrair mensagem de PNG' },
        ]}
      />

      <DropZone accept="image/*" multiple={false} label={img ? `Imagem: ${img.name} (${img.width}×${img.height} · capacidade ~${cap.toLocaleString(locale())} bytes)` : 'Arraste uma imagem (a saída é sempre PNG sem perda)'} onFiles={handleFile} />
      <ErrorNote message={error} />

      <Panel title={mode === 'hide' ? 'Mensagem secreta' : 'Extração'}>
        <div className="space-y-3">
          {mode === 'hide' && (
            <TextField label="Mensagem para ocultar" value={message} onChange={setMessage} multiline rows={4} placeholder="Digite o texto secreto..." />
          )}
          <TextField label="Senha opcional (criptografa com AES-256-GCM)" value={password} onChange={setPassword} placeholder="Deixe vazio se não quiser senha" />
          <div className="flex flex-wrap items-center gap-3">
            {mode === 'hide' ? (
              <DownloadButton onClick={hideAndDownload} disabled={!img || busy}>
                {busy ? 'Gerando PNG…' : 'Ocultar e baixar PNG'}
              </DownloadButton>
            ) : (
              <ActionButton onClick={extract} disabled={!img || busy}>
                {busy ? 'Lendo pixels…' : 'Extrair mensagem'}
              </ActionButton>
            )}
            <span className="text-xs text-slate-500">Envie o arquivo PNG sem compressão (como documento, não como foto reduzida).</span>
          </div>
        </div>
      </Panel>

      {extracted !== null && (
        <Panel title="Mensagem extraída">
          <CodeBlock code={extracted} label="Texto" />
        </Panel>
      )}
    </div>
  );
}
