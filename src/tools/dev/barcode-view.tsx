import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { ActionButton, CheckboxField, ColorField, ErrorNote, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { barcodeSvg, encodeBarcode, type BarcodeFormat } from '../../utils/barcode';
import { downloadBlob } from '../../utils/file';

const EXAMPLES: Record<BarcodeFormat, string> = {
  ean13: '789123456789',
  upca: '03600029145',
  code128: 'PEDIDO-2026-0042',
};

const HINTS: Record<BarcodeFormat, string> = {
  ean13: 'Produtos no varejo. Digite 12 dígitos e o verificador é calculado, ou 13 para conferir.',
  upca: 'Padrão dos EUA e Canadá. Digite 11 dígitos, ou 12 para conferir o verificador.',
  code128: 'Letras sem acento, números e símbolos. Bom para etiquetas internas, pedidos e logística.',
};

function svgToPngBlob(svg: string, scale: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas indisponível.'));
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar o PNG.'))), 'image/png');
    };
    img.onerror = () => reject(new Error('Falha ao desenhar o código.'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

export default function BarcodeView() {
  const [format, setFormat] = useState<BarcodeFormat>('ean13');
  const [value, setValue] = useState(EXAMPLES.ean13);
  const [moduleWidth, setModuleWidth] = useState(2);
  const [height, setHeight] = useState(80);
  const [showText, setShowText] = useState(true);
  const [dark, setDark] = useState('#000000');
  const [light, setLight] = useState('#ffffff');
  const [error, setError] = useState<string | null>(null);

  const result = useMemo(() => encodeBarcode(format, value), [format, value]);
  const svg = useMemo(() => (result.valid ? barcodeSvg(result, { moduleWidth, height, showText, dark, light }) : ''), [result, moduleWidth, height, showText, dark, light]);
  const name = `codigo-${format}-${(result.valid ? result.text : 'barras').replace(/[^\w-]+/g, '_').slice(0, 40)}`;

  const changeFormat = (f: BarcodeFormat) => {
    setFormat(f);
    setValue(EXAMPLES[f]);
  };

  const downloadPng = async () => {
    setError(null);
    try {
      downloadBlob(await svgToPngBlob(svg, 2), `${name}.png`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar o PNG.');
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Código de barras">
        <div className="space-y-3">
          <SelectField
            label="Formato"
            value={format}
            onChange={changeFormat}
            options={[
              { id: 'ean13', label: 'EAN-13' },
              { id: 'upca', label: 'UPC-A' },
              { id: 'code128', label: 'Code 128' },
            ]}
          />
          <TextField label="Conteúdo" value={value} onChange={setValue} />
          <p className="text-xs text-slate-500 dark:text-slate-400">{HINTS[format]}</p>
          <RangeField label="Largura da barra fina" value={moduleWidth} onChange={setModuleWidth} min={1} max={6} unit=" px" />
          <RangeField label="Altura" value={height} onChange={setHeight} min={30} max={200} unit=" px" />
          <CheckboxField label="Mostrar o texto embaixo" checked={showText} onChange={setShowText} />
          <div className="grid gap-3 sm:grid-cols-2">
            <ColorField label="Barras" value={dark} onChange={setDark} />
            <ColorField label="Fundo" value={light} onChange={setLight} />
          </div>
        </div>
      </Panel>
      <Panel title="Prévia">
        {result.valid ? (
          <div className="space-y-3">
            <div className="flex justify-center overflow-auto rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700">
              <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt={`Código de barras ${result.text}`} />
            </div>
            {format !== 'code128' && <p className="text-xs text-slate-500 dark:text-slate-400">Número completo, com dígito verificador: {result.text}</p>}
            <div className="flex flex-wrap gap-2">
              <ActionButton icon={<Download className="h-4 w-4" />} onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`)}>
                Baixar SVG
              </ActionButton>
              <ActionButton variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => void downloadPng()}>
                Baixar PNG
              </ActionButton>
            </div>
          </div>
        ) : (
          <ErrorNote message={result.error} />
        )}
        <ErrorNote message={error} />
      </Panel>
    </div>
  );
}
