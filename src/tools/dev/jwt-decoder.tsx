import { useEffect, useMemo, useState } from 'react';
import { ActionButton, ChipGroup, CodeBlock, ErrorNote, Panel, SelectField, TextField } from '../../components/ui';
import { analyzeJwtClaims, createHsJwt, decodeJwt, verifyHsJwt, type KeyEncoding } from '../../utils/dev-tools';

type Mode = 'decode' | 'create';
type HsAlg = 'HS256' | 'HS384' | 'HS512';

const SAMPLE =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI0MiIsIm5hbWUiOiJBbmEgU2lsdmEiLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MTgwMDAwMDAwMH0.gbOG3wZ5AgxoLfLz0Co27yhIetbQn5eDq-G_L_Ink8k';

const WARN_STYLE = {
  error: 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300',
  warn: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
  info: 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300',
} as const;

const KEY_ENCODINGS: ReadonlyArray<{ id: KeyEncoding; label: string }> = [
  { id: 'utf8', label: 'Texto (UTF-8)' },
  { id: 'base64', label: 'Base64 / Base64URL' },
  { id: 'hex', label: 'Hexadecimal' },
];

export default function JwtDecoder() {
  const [mode, setMode] = useState<Mode>('decode');
  const [token, setToken] = useState(SAMPLE);
  const [secret, setSecret] = useState('');
  const [keyEnc, setKeyEnc] = useState<KeyEncoding>('utf8');
  const [verify, setVerify] = useState<boolean | null | undefined>(undefined);
  const [payloadText, setPayloadText] = useState('{\n  "sub": "42",\n  "name": "Ana Silva",\n  "iat": 1700000000,\n  "exp": 1800000000\n}');
  const [alg, setAlg] = useState<HsAlg>('HS256');
  const [created, setCreated] = useState('');
  const [error, setError] = useState<string | null>(null);

  const decoded = useMemo(() => {
    if (!token.trim()) return { value: null, error: null };
    try {
      return { value: decodeJwt(token), error: null };
    } catch (e) {
      return { value: null, error: e instanceof Error ? e.message : 'Token inválido.' };
    }
  }, [token]);

  const analysis = useMemo(() => (decoded.value ? analyzeJwtClaims(decoded.value) : null), [decoded.value]);

  useEffect(() => {
    let cancelled = false;
    if (!decoded.value || !secret) {
      setVerify(undefined);
      return;
    }
    verifyHsJwt(token, secret, keyEnc)
      .then((r) => !cancelled && setVerify(r.signatureValid))
      .catch(() => !cancelled && setVerify(false));
    return () => {
      cancelled = true;
    };
  }, [token, secret, keyEnc, decoded.value]);

  const create = async () => {
    setError(null);
    try {
      const payload = JSON.parse(payloadText);
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('O payload deve ser um objeto JSON.');
      if (!secret) throw new Error('Informe o segredo.');
      setCreated(await createHsJwt(payload, secret, alg, keyEnc));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar o token.');
    }
  };

  const now = Math.floor(Date.now() / 1000);

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={setMode}
        options={[
          { id: 'decode', label: 'Decodificar e verificar' },
          { id: 'create', label: 'Gerar token HS*' },
        ]}
      />
      <p className="text-xs text-slate-500 dark:text-slate-400">O token e o segredo ficam só neste navegador. Mesmo assim, evite colar tokens de produção ainda válidos.</p>

      {mode === 'decode' ? (
        <>
          <Panel title="Token">
            <textarea
              value={token}
              onChange={(e) => setToken(e.target.value)}
              rows={4}
              spellCheck={false}
              aria-label="Token JWT"
              className="w-full break-all rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </Panel>
          <ErrorNote message={decoded.error} />
          {decoded.value && analysis && (
            <>
              {analysis.warnings.length > 0 && (
                <div className="space-y-1">
                  {analysis.warnings.map((w, i) => (
                    <p key={i} className={`rounded-lg px-3 py-2 text-sm ${WARN_STYLE[w.level]}`}>
                      {w.message}
                    </p>
                  ))}
                </div>
              )}
              <div className="grid gap-4 lg:grid-cols-2">
                <CodeBlock code={JSON.stringify(decoded.value.header, null, 2)} label="Header" />
                <CodeBlock code={JSON.stringify(decoded.value.payload, null, 2)} label="Payload" />
              </div>
              <Panel title="Claims">
                <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[160px_1fr]">
                  {analysis.claims.map((c) => (
                    <div key={c.key} className="contents">
                      <dt className="font-medium text-slate-600 dark:text-slate-400">
                        {c.label} <span className="font-mono text-xs text-slate-400">({c.key})</span>
                      </dt>
                      <dd className="break-all font-mono text-xs text-slate-800 dark:text-slate-200">{c.value}</dd>
                    </div>
                  ))}
                </dl>
              </Panel>
              <Panel title="Verificar assinatura">
                <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
                  <TextField label="Segredo HMAC" value={secret} onChange={setSecret} placeholder="super-secret (segredo do exemplo)" />
                  <SelectField label="Formato do segredo" value={keyEnc} onChange={setKeyEnc} options={KEY_ENCODINGS} />
                </div>
                {verify === true && <p className="mt-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">✓ Assinatura válida ({String(decoded.value.header.alg)})</p>}
                {verify === false && <p className="mt-2 text-sm font-medium text-red-600">✗ Assinatura inválida para este segredo</p>}
                {verify === null && (
                  <p className="mt-2 text-sm text-slate-500">Algoritmo {String(decoded.value.header.alg)} usa chave pública/privada; aqui só é possível verificar HS256/384/512.</p>
                )}
              </Panel>
            </>
          )}
        </>
      ) : (
        <>
          <Panel title="Payload">
            <textarea
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              rows={8}
              spellCheck={false}
              aria-label="Payload JSON"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <ActionButton
                variant="secondary"
                onClick={() => {
                  try {
                    const p = JSON.parse(payloadText);
                    setPayloadText(JSON.stringify({ ...p, iat: now, exp: now + 3600 }, null, 2));
                  } catch {
                    setError('Payload não é um JSON válido.');
                  }
                }}
              >
                iat = agora, exp = +1 h
              </ActionButton>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <TextField label="Segredo" value={secret} onChange={setSecret} />
              <SelectField label="Formato do segredo" value={keyEnc} onChange={setKeyEnc} options={KEY_ENCODINGS} />
              <SelectField
                label="Algoritmo"
                value={alg}
                onChange={setAlg}
                options={[
                  { id: 'HS256', label: 'HS256' },
                  { id: 'HS384', label: 'HS384' },
                  { id: 'HS512', label: 'HS512' },
                ]}
              />
            </div>
            <div className="mt-3">
              <ActionButton onClick={create}>Gerar JWT</ActionButton>
            </div>
          </Panel>
          <ErrorNote message={error} />
          {created && (
            <>
              <CodeBlock code={created} label="JWT" />
              <ActionButton
                variant="secondary"
                onClick={() => {
                  setToken(created);
                  setMode('decode');
                }}
              >
                Abrir no decodificador
              </ActionButton>
            </>
          )}
        </>
      )}
    </div>
  );
}
