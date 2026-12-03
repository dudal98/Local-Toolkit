import { useEffect, useState } from 'react';
import { CopyButton, ErrorNote, Panel, SelectField, TextField } from '../../components/ui';
import { signHmac, verifyHmac, type HmacAlgorithm, type HmacResult, type KeyEncoding } from '../../utils/dev-tools';

const ALGS: ReadonlyArray<{ id: HmacAlgorithm; label: string }> = [
  { id: 'SHA-256', label: 'HMAC-SHA256' },
  { id: 'SHA-384', label: 'HMAC-SHA384' },
  { id: 'SHA-512', label: 'HMAC-SHA512' },
  { id: 'SHA-1', label: 'HMAC-SHA1 (legado)' },
];

export default function HmacGenerator() {
  const [message, setMessage] = useState('what do ya want for nothing?');
  const [key, setKey] = useState('Jefe');
  const [keyEnc, setKeyEnc] = useState<KeyEncoding>('utf8');
  const [alg, setAlg] = useState<HmacAlgorithm>('SHA-256');
  const [result, setResult] = useState<HmacResult | null>(null);
  const [expected, setExpected] = useState('');
  const [match, setMatch] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    signHmac(alg, key, message, keyEnc)
      .then((r) => !cancelled && setResult(r))
      .catch((e) => {
        if (cancelled) return;
        setResult(null);
        setError(e instanceof Error ? e.message : 'Falha ao calcular o HMAC.');
      });
    return () => {
      cancelled = true;
    };
  }, [alg, key, message, keyEnc]);

  useEffect(() => {
    let cancelled = false;
    if (!expected.trim()) {
      setMatch(null);
      return;
    }
    verifyHmac(alg, key, message, expected, keyEnc)
      .then((ok) => !cancelled && setMatch(ok))
      .catch(() => !cancelled && setMatch(false));
    return () => {
      cancelled = true;
    };
  }, [alg, key, message, keyEnc, expected]);

  const rows: Array<[string, string]> = result
    ? [
        ['Hex', result.hex],
        ['Base64', result.base64],
        ['Base64URL', result.base64url],
      ]
    : [];

  return (
    <div className="space-y-4">
      <Panel title="Entrada">
        <TextField label="Mensagem" value={message} onChange={setMessage} multiline rows={5} />
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <TextField label="Chave secreta" value={key} onChange={setKey} />
          <SelectField
            label="Formato da chave"
            value={keyEnc}
            onChange={setKeyEnc}
            options={[
              { id: 'utf8', label: 'Texto (UTF-8)' },
              { id: 'hex', label: 'Hexadecimal' },
              { id: 'base64', label: 'Base64' },
            ]}
          />
          <SelectField label="Algoritmo" value={alg} onChange={setAlg} options={ALGS} />
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Calculado com WebCrypto no navegador. Útil para conferir assinaturas de webhooks (Stripe, GitHub, Mercado Pago…).</p>
      </Panel>
      <ErrorNote message={error} />

      {result && (
        <Panel title="Assinatura">
          <div className="space-y-2">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-start gap-2">
                <span className="w-24 shrink-0 pt-1 text-xs font-medium text-slate-500">{label}</span>
                <code className="flex-1 break-all rounded bg-slate-50 px-2 py-1 font-mono text-xs text-slate-800 dark:bg-slate-950 dark:text-slate-200">{value}</code>
                <CopyButton text={value} />
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel title="Comparar com assinatura recebida">
        <TextField label="Assinatura esperada (hex ou Base64)" value={expected} onChange={setExpected} placeholder="cole aqui o valor do cabeçalho do webhook" />
        {match === true && <p className="mt-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">✓ Confere (comparação em tempo constante)</p>}
        {match === false && <p className="mt-2 text-sm font-medium text-red-600">✗ Não confere</p>}
      </Panel>
    </div>
  );
}
