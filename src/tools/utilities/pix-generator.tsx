import { useEffect, useMemo, useState } from 'react';
import { toDataURL as qrToDataURL, toString as qrToString } from 'qrcode';
import { ChipGroup, CopyButton, DownloadButton, ErrorNote, NumberField, Panel, TextField, downloadTextFile } from '../../components/ui';
import { downloadBlob } from '../../utils/file';
import { buildPixPayload, validatePixInput, type PixKeyType } from '../../utils/pix';

const KEY_TYPES: ReadonlyArray<{ id: PixKeyType; label: string }> = [
  { id: 'cpf', label: 'CPF' },
  { id: 'cnpj', label: 'CNPJ' },
  { id: 'email', label: 'E-mail' },
  { id: 'phone', label: 'Telefone' },
  { id: 'evp', label: 'Chave aleatória' },
];

const PLACEHOLDERS: Record<PixKeyType, string> = {
  cpf: '000.000.000-00',
  cnpj: '00.000.000/0001-00',
  email: 'voce@exemplo.com.br',
  phone: '(11) 99999-9999',
  evp: '123e4567-e89b-12d3-a456-426614174000',
};

export default function PixGenerator() {
  const [keyType, setKeyType] = useState<PixKeyType>('email');
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('Sao Paulo');
  const [hasAmount, setHasAmount] = useState(false);
  const [amount, setAmount] = useState(50);
  const [txid, setTxid] = useState('***');
  const [description, setDescription] = useState('');
  const [svg, setSvg] = useState('');
  const [pngUrl, setPngUrl] = useState('');

  const validationError = useMemo(
    () => (key.trim() ? validatePixInput({ key, keyType, name, city, amount: hasAmount ? amount : undefined, txid, description }) : null),
    [key, keyType, name, city, hasAmount, amount, txid, description],
  );

  const payload = useMemo(() => {
    if (!key.trim() || validationError) return '';
    return buildPixPayload({
      key,
      keyType,
      name,
      city,
      amount: hasAmount ? amount : undefined,
      txid,
      description,
    });
  }, [key, keyType, name, city, hasAmount, amount, txid, description, validationError]);

  useEffect(() => {
    if (!payload) {
      setSvg('');
      setPngUrl('');
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const [svgStr, dataUrl] = await Promise.all([
          qrToString(payload, { type: 'svg', margin: 2, width: 280, errorCorrectionLevel: 'M' }),
          qrToDataURL(payload, { margin: 2, width: 512, errorCorrectionLevel: 'M' }),
        ]);
        if (!cancelled) {
          setSvg(svgStr);
          setPngUrl(dataUrl);
        }
      } catch {
        if (!cancelled) {
          setSvg('');
          setPngUrl('');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [payload]);

  const downloadPng = () => {
    if (!pngUrl) return;
    const base64 = pngUrl.split(',')[1] ?? '';
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    downloadBlob(new Blob([bytes], { type: 'image/png' }), 'pix-qrcode.png');
  };

  return (
    <div className="space-y-4">
      <Panel title="Dados do Pix">
        <div className="space-y-4">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Tipo de chave</span>
            <ChipGroup value={keyType} onChange={setKeyType} options={KEY_TYPES} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Chave Pix" value={key} onChange={setKey} placeholder={PLACEHOLDERS[keyType]} />
            <TextField label="Nome do recebedor (até 25 caracteres)" value={name} onChange={setName} placeholder="Ex.: Maria Silva" />
            <TextField label="Cidade (até 15 caracteres)" value={city} onChange={setCity} placeholder="Ex.: Sao Paulo" />
            <TextField label="Identificador (txid, opcional)" value={txid} onChange={setTxid} placeholder="***" />
            <div className="space-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={hasAmount} onChange={(e) => setHasAmount(e.target.checked)} className="h-4 w-4 accent-ink dark:accent-lime" />
                Definir valor fixo (R$)
              </label>
              {hasAmount && <NumberField label="Valor (R$)" value={amount} min={0.01} step={0.01} onChange={setAmount} />}
            </div>
            <TextField label="Descrição / mensagem (opcional)" value={description} onChange={setDescription} placeholder="Ex.: Pedido 123" />
          </div>
        </div>
      </Panel>

      <ErrorNote message={validationError} />

      {payload && (
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <Panel title="QR Code Pix">
            <div className="flex flex-col items-center gap-3">
              {pngUrl && <img src={pngUrl} alt="QR Code Pix" className="h-60 w-60 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800" />}
              <div className="flex flex-wrap justify-center gap-2">
                <DownloadButton onClick={downloadPng} disabled={!pngUrl}>
                  Baixar PNG
                </DownloadButton>
                <DownloadButton onClick={() => downloadTextFile(svg, 'pix-qrcode.svg', 'image/svg+xml')} disabled={!svg}>
                  SVG
                </DownloadButton>
              </div>
            </div>
          </Panel>

          <Panel title="Pix Copia e Cola (BR Code)" className="min-w-0">
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-ink bg-slate-50 dark:border-slate-700 dark:bg-slate-950">
                <div className="flex items-center justify-between bg-ink px-3 py-1.5 dark:bg-slate-900">
                  <span className="text-xs font-medium text-lime">Payload EMV (campo 63 com CRC16-CCITT)</span>
                  <CopyButton text={payload} />
                </div>
                <pre className="whitespace-pre-wrap break-all p-3 font-mono text-xs text-slate-800 dark:text-slate-200">{payload}</pre>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Gerado 100% localmente — sua chave não sai do navegador.</span>
                <CopyButton text={payload} label="Copiar código Pix" />
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
