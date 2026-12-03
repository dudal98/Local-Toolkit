import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { ActionButton, CheckboxField, CodeBlock, CopyButton, DownloadButton, NumberField, Panel, SelectField, downloadTextFile } from '../../components/ui';
import { generateHexCodes, type HexGenOptions } from '../../utils/hex-gen';

export default function HexGenerator() {
  const [opts, setOpts] = useState<HexGenOptions>({
    bytes: 16,
    count: 10,
    uppercase: false,
    prefix0x: false,
    separator: '',
  });
  const [codes, setCodes] = useState<string[]>(() => generateHexCodes({ bytes: 16, count: 10, uppercase: false, prefix0x: false, separator: '' }));

  const update = <K extends keyof HexGenOptions>(k: K, v: HexGenOptions[K]) => {
    const next = { ...opts, [k]: v };
    setOpts(next);
    setCodes(generateHexCodes(next));
  };

  const text = codes.join('\n');

  return (
    <div className="space-y-4">
      <Panel title="Configuração (CSPRNG)">
        <div className="grid gap-3 sm:grid-cols-4">
          <SelectField
            label="Tamanho"
            value={String(opts.bytes)}
            onChange={(v) => update('bytes', Number(v))}
            options={[
              { id: '4', label: '32 bits (8 chars hex)' },
              { id: '8', label: '64 bits (16 chars hex)' },
              { id: '16', label: '128 bits (32 chars hex)' },
              { id: '20', label: '160 bits (40 chars hex)' },
              { id: '32', label: '256 bits (64 chars hex)' },
              { id: '64', label: '512 bits (128 chars hex)' },
            ]}
          />
          <NumberField label="Quantidade" value={opts.count} min={1} max={200} onChange={(v) => update('count', Math.max(1, Math.min(200, v)))} />
          <SelectField
            label="Separador"
            value={opts.separator}
            onChange={(v) => update('separator', v as HexGenOptions['separator'])}
            options={[
              { id: '', label: 'Nenhum (contínuo)' },
              { id: ':', label: 'Dois pontos (:)' },
              { id: '-', label: 'Hífen (-)' },
              { id: ' ', label: 'Espaço' },
            ]}
          />
          <div className="flex flex-col justify-end gap-2 pb-1">
            <CheckboxField label="Maiúsculas (A–F)" checked={opts.uppercase} onChange={(v) => update('uppercase', v)} />
            {opts.separator === '' && <CheckboxField label="Prefixo 0x" checked={opts.prefix0x} onChange={(v) => update('prefix0x', v)} />}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <ActionButton onClick={() => setCodes(generateHexCodes(opts))} icon={<RefreshCw className="h-4 w-4" />}>
            Gerar novos
          </ActionButton>
          <CopyButton text={text} label="Copiar todos" />
          <DownloadButton onClick={() => downloadTextFile(text, 'codigos-hex.txt', 'text/plain')}>Baixar TXT</DownloadButton>
          <DownloadButton onClick={() => downloadTextFile(JSON.stringify(codes, null, 2), 'codigos-hex.json', 'application/json')}>Baixar JSON</DownloadButton>
        </div>
      </Panel>

      <Panel title={`Códigos gerados (${codes.length})`}>
        <CodeBlock code={text} label="HEX" />
      </Panel>
    </div>
  );
}
