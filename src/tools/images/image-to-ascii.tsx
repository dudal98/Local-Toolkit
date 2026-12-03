import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, CopyButton, ErrorNote, Panel, RangeField, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { ASCII_RAMPS, asciiToHtml, asciiToText, imageToAscii, type AsciiRamp } from '../../utils/image-tools';
import { stripExtension } from '../../utils/file';

export default function ImageToAscii() {
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [columns, setColumns] = useState(100);
  const [ramp, setRamp] = useState<AsciiRamp | 'custom'>('classic');
  const [custom, setCustom] = useState('█▓▒░ ');
  const [invert, setInvert] = useState(false);
  const [color, setColor] = useState(false);
  const [fontPx, setFontPx] = useState(8);
  const [error, setError] = useState<string | null>(null);

  const cells = useMemo(() => {
    if (!img) return null;
    const data = get2d(img.canvas).getImageData(0, 0, img.width, img.height);
    const chars = ramp === 'custom' ? custom || ' ' : ASCII_RAMPS[ramp];
    return imageToAscii(data, columns, chars, invert);
  }, [img, columns, ramp, custom, invert]);

  const text = cells ? asciiToText(cells) : '';
  const base = img ? stripExtension(img.name) : 'ascii';

  return (
    <div className="space-y-4">
      <DropZone
        accept="image/*"
        multiple={false}
        label={img ? `${img.name} · clique para trocar` : 'Arraste uma imagem'}
        onFiles={async (f) => {
          if (!f[0]) return;
          try {
            setImg(await loadImageToCanvas(f[0]));
            setError(null);
          } catch {
            setError('Não foi possível abrir a imagem.');
          }
        }}
      />
      <ErrorNote message={error} />
      {img && cells && (
        <>
          <Panel title="Ajustes">
            <div className="grid gap-3 sm:grid-cols-4">
              <RangeField label="Largura em caracteres" value={columns} min={20} max={300} onChange={setColumns} />
              <SelectField
                label="Caracteres"
                value={ramp}
                onChange={setRamp}
                options={[
                  { id: 'classic', label: 'Clássico (@%#*+=-:.)' },
                  { id: 'detailed', label: 'Detalhado (70 tons)' },
                  { id: 'blocks', label: 'Blocos (█▓▒░)' },
                  { id: 'simple', label: 'Simples (#+-.)' },
                  { id: 'custom', label: 'Personalizado' },
                ]}
              />
              {ramp === 'custom' && <TextField label="Do mais escuro ao mais claro" value={custom} onChange={setCustom} />}
              <RangeField label="Tamanho na tela" value={fontPx} min={4} max={16} unit="px" onChange={setFontPx} />
            </div>
            <div className="mt-3 flex flex-wrap gap-4">
              <CheckboxField label="Inverter (para fundo escuro)" checked={invert} onChange={setInvert} />
              <CheckboxField label="Colorido" checked={color} onChange={setColor} />
            </div>
          </Panel>
          <Panel title={`${cells[0]?.length ?? 0} × ${cells.length} caracteres`}>
            <div className={`overflow-auto rounded-lg p-3 ${invert || color ? 'bg-black text-white' : 'bg-white text-black'}`}>
              <pre className="font-mono leading-none" style={{ fontSize: fontPx }}>
                {color
                  ? cells.map((line, y) => (
                      <div key={y}>
                        {line.map((c, x) => (
                          <span key={x} style={{ color: `rgb(${c.r},${c.g},${c.b})` }}>
                            {c.ch}
                          </span>
                        ))}
                      </div>
                    ))
                  : text}
              </pre>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <CopyButton text={text} label="Copiar texto" />
              <ActionButton variant="secondary" onClick={() => downloadTextFile(text, `${base}-ascii.txt`)}>
                Baixar .txt
              </ActionButton>
              <ActionButton variant="secondary" onClick={() => downloadTextFile(asciiToHtml(cells), `${base}-ascii.html`, 'text/html')}>
                Baixar HTML colorido
              </ActionButton>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
