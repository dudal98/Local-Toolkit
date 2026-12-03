import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, Key, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  base32Encode,
  buildOtpAuthUri,
  generateKeyPair,
  generateSecretToken,
  generateTotp,
  generateUuidV4,
  generateUuidV7,
  getRandomBytes,
  verifyTotp,
  type GeneratedKeyPairResult,
  type KeyPairAlgorithm,
  type SecretEncoding,
  type TotpAlgorithm,
} from '../../utils/security';

type SecretTab = 'tokens' | 'keypair' | 'totp';

export default function SecretGenerator() {
  const [tab, setTab] = useState<SecretTab>('tokens');

  // Tokens & UUIDs
  const [encoding, setEncoding] = useState<SecretEncoding>('base64url');
  const [byteLength, setByteLength] = useState(32);
  const [prefix, setPrefix] = useState('sk_live_');
  const [tokens, setTokens] = useState<string[]>([]);
  const [uuidV4, setUuidV4] = useState('');
  const [uuidV7, setUuidV7] = useState('');

  // Key Pair
  const [kpAlg, setKpAlg] = useState<KeyPairAlgorithm>('ECDSA-P256');
  const [kpResult, setKpResult] = useState<GeneratedKeyPairResult | null>(null);
  const [kpLoading, setKpLoading] = useState(false);

  // TOTP
  const [totpSecret, setTotpSecret] = useState('');
  const [totpAccount, setTotpAccount] = useState('usuario@local');
  const [totpIssuer, setTotpIssuer] = useState('LocalToolkit');
  const [totpAlg, setTotpAlg] = useState<TotpAlgorithm>('SHA-1');
  const [totpDigits, setTotpDigits] = useState<6 | 8>(6);
  const [totpPeriod, setTotpPeriod] = useState(30);
  const [totpCode, setTotpCode] = useState('');
  const [totpRemaining, setTotpRemaining] = useState(30);
  const [verifyCandidate, setVerifyCandidate] = useState('');
  const [verifyStatus, setVerifyStatus] = useState<{ valid: boolean; delta: number | null } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const refreshTokens = useCallback(() => {
    try {
      setError(null);
      const list: string[] = [];
      for (let i = 0; i < 4; i++) {
        list.push(generateSecretToken({ encoding, byteLength, prefix }));
      }
      setTokens(list);
      setUuidV4(generateUuidV4());
      setUuidV7(generateUuidV7());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar segredos.');
    }
  }, [byteLength, encoding, prefix]);

  useEffect(() => {
    refreshTokens();
    setTotpSecret((prev) => prev || base32Encode(getRandomBytes(20)));
  }, [refreshTokens]);

  const updateTotp = useCallback(async () => {
    if (!totpSecret.trim()) return;
    try {
      const res = await generateTotp(totpSecret, {
        algorithm: totpAlg,
        digits: totpDigits,
        period: totpPeriod,
      });
      setTotpCode(res.code);
      setTotpRemaining(res.remainingSeconds);
      setError(null);
    } catch (err: unknown) {
      setTotpCode('');
      setError(err instanceof Error ? err.message : 'Segredo Base32 inválido.');
    }
  }, [totpAlg, totpDigits, totpPeriod, totpSecret]);

  useEffect(() => {
    if (tab !== 'totp') return;
    void updateTotp();
    const id = window.setInterval(() => {
      void updateTotp();
    }, 1000);
    return () => window.clearInterval(id);
  }, [tab, updateTotp]);

  const handleGenerateKeyPair = async () => {
    setKpLoading(true);
    setError(null);
    try {
      const res = await generateKeyPair(kpAlg);
      setKpResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar par de chaves.');
    } finally {
      setKpLoading(false);
    }
  };

  const handleVerifyTotp = async () => {
    try {
      const res = await verifyTotp(totpSecret, verifyCandidate, {
        algorithm: totpAlg,
        digits: totpDigits,
        period: totpPeriod,
        window: 1,
      });
      setVerifyStatus(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao validar TOTP.');
    }
  };

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setError('Não foi possível copiar.');
    }
  };

  const otpUri = totpSecret
    ? buildOtpAuthUri({
        secretBase32: totpSecret,
        accountName: totpAccount,
        issuer: totpIssuer,
        algorithm: totpAlg,
        digits: totpDigits,
        period: totpPeriod,
      })
    : '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div
          role="tablist"
          aria-label="Tipo de segredo criptográfico"
          className="inline-flex flex-wrap gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tokens'}
            onClick={() => setTab('tokens')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'tokens'
                ? 'nb-btn bg-lime text-ink'
                : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            API Keys / Tokens / UUID
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'keypair'}
            onClick={() => setTab('keypair')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'keypair'
                ? 'nb-btn bg-lime text-ink'
                : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            Pares de Chaves (PEM/JWK)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'totp'}
            onClick={() => setTab('totp')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'totp'
                ? 'nb-btn bg-lime text-ink'
                : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            TOTP (RFC 6238)
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {tab === 'tokens' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Gerador de Chaves e Tokens de API
              </h2>
              <button
                type="button"
                onClick={refreshTokens}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerar tudo
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="sec-enc" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Codificação
                </label>
                <select
                  id="sec-enc"
                  value={encoding}
                  onChange={(e) => setEncoding(e.target.value as SecretEncoding)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="base64url">Base64URL (JWT / API)</option>
                  <option value="hex">Hexadecimal</option>
                  <option value="base32">Base32 (RFC 4648)</option>
                  <option value="ascii">ASCII Alfanumérico + _-</option>
                </select>
              </div>
              <div>
                <label htmlFor="sec-bytes" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Entropia ({byteLength} bytes)
                </label>
                <input
                  id="sec-bytes"
                  type="range"
                  min={8}
                  max={64}
                  value={byteLength}
                  onChange={(e) => setByteLength(Number(e.target.value))}
                  className="w-full cursor-pointer accent-indigo-600"
                />
              </div>
              <div>
                <label htmlFor="sec-prefix" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Prefixo opcional
                </label>
                <input
                  id="sec-prefix"
                  type="text"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {tokens.map((tok, idx) => (
                <div
                  key={`${idx}-${tok}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950"
                >
                  <code className="break-all font-mono text-xs text-slate-800 dark:text-slate-200">
                    {tok}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText(tok, `tok-${idx}`)}
                    className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-xs text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400"
                  >
                    {copiedKey === `tok-${idx}` ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { label: 'UUID v4 (Aleatório)', value: uuidV4, key: 'v4' },
              { label: 'UUID v7 (Ordenável por tempo)', value: uuidV7, key: 'v7' },
            ].map((u) => (
              <div
                key={u.key}
                className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none"
              >
                <p className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {u.label}
                </p>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
                  <code className="font-mono text-xs text-slate-900 dark:text-slate-100">
                    {u.value || '—'}
                  </code>
                  <button
                    type="button"
                    disabled={!u.value}
                    onClick={() => copyText(u.value, u.key)}
                    className="text-indigo-600 dark:text-indigo-400"
                  >
                    {copiedKey === u.key ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'keypair' && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-[220px] flex-1">
              <label htmlFor="kp-alg" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Algoritmo (Web Crypto)
              </label>
              <select
                id="kp-alg"
                value={kpAlg}
                onChange={(e) => setKpAlg(e.target.value as KeyPairAlgorithm)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="ECDSA-P256">ECDSA P-256 (Assinatura)</option>
                <option value="ECDSA-P384">ECDSA P-384 (Assinatura)</option>
                <option value="RSA-OAEP-2048">RSA-OAEP 2048 SHA-256 (Criptografia)</option>
                <option value="RSA-PSS-2048">RSA-PSS 2048 SHA-256 (Assinatura)</option>
                <option value="Ed25519">Ed25519 (Assinatura moderna)</option>
              </select>
            </div>
            <button
              type="button"
              disabled={kpLoading}
              onClick={handleGenerateKeyPair}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Key className="h-3.5 w-3.5" />
              {kpLoading ? 'Gerando...' : 'Gerar Par de Chaves'}
            </button>
          </div>

          {kpResult && (
            <div className="grid gap-4 lg:grid-cols-2">
              {[
                { title: 'Chave Pública (PEM SPKI)', content: kpResult.publicKeyPem, k: 'pub-pem' },
                { title: 'Chave Privada (PEM PKCS8)', content: kpResult.privateKeyPem, k: 'priv-pem' },
                { title: 'Chave Pública (JWK)', content: kpResult.publicKeyJwk, k: 'pub-jwk' },
                { title: 'Chave Privada (JWK)', content: kpResult.privateKeyJwk, k: 'priv-jwk' },
              ].map((block) => (
                <div key={block.k} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {block.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(block.content, block.k)}
                      className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400"
                    >
                      {copiedKey === block.k ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === block.k ? 'Copiado!' : 'Copiar'}
                    </button>
                  </div>
                  <textarea
                    readOnly
                    rows={6}
                    value={block.content}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'totp' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label htmlFor="totp-secret" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Segredo Base32
                </label>
                <div className="flex gap-2">
                  <input
                    id="totp-secret"
                    type="text"
                    value={totpSecret}
                    onChange={(e) => setTotpSecret(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setTotpSecret(base32Encode(getRandomBytes(20)))}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Novo
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="totp-alg" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Algoritmo HMAC
                </label>
                <select
                  id="totp-alg"
                  value={totpAlg}
                  onChange={(e) => setTotpAlg(e.target.value as TotpAlgorithm)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="SHA-1">SHA-1 (Padrão)</option>
                  <option value="SHA-256">SHA-256</option>
                  <option value="SHA-512">SHA-512</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="totp-digits" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Dígitos
                  </label>
                  <select
                    id="totp-digits"
                    value={totpDigits}
                    onChange={(e) => setTotpDigits(Number(e.target.value) as 6 | 8)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value={6}>6</option>
                    <option value={8}>8</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="totp-period" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Período (s)
                  </label>
                  <input
                    id="totp-period"
                    type="number"
                    min={10}
                    max={120}
                    value={totpPeriod}
                    onChange={(e) => setTotpPeriod(Math.max(10, Number(e.target.value) || 30))}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
              <div>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Código TOTP Atual (expira em {totpRemaining}s)
                </p>
                <p className="mt-1 font-mono text-3xl font-bold tracking-widest tabular-nums text-indigo-700 dark:text-indigo-300">
                  {totpCode || '------'}
                </p>
              </div>

              <button
                type="button"
                disabled={!totpCode}
                onClick={() => copyText(totpCode, 'totp-code')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {copiedKey === 'totp-code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === 'totp-code' ? 'Copiado!' : 'Copiar código'}
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="totp-issuer" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Emissor (Issuer)
                </label>
                <input
                  id="totp-issuer"
                  type="text"
                  value={totpIssuer}
                  onChange={(e) => setTotpIssuer(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="totp-account" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Conta
                </label>
                <input
                  id="totp-account"
                  type="text"
                  value={totpAccount}
                  onChange={(e) => setTotpAccount(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            {otpUri && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
                <code className="truncate font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  {otpUri}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(otpUri, 'otp-uri')}
                  className="shrink-0 text-xs font-medium text-indigo-600 dark:text-indigo-400"
                >
                  {copiedKey === 'otp-uri' ? 'Copiado!' : 'Copiar URI'}
                </button>
              </div>
            )}
          </div>

          {/* Verificador TOTP */}
          <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
            <h2 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              Verificar Código TOTP (janela ±1 período)
            </h2>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={verifyCandidate}
                onChange={(e) => {
                  setVerifyCandidate(e.target.value);
                  setVerifyStatus(null);
                }}
                placeholder="Digite o código de 6 ou 8 dígitos..."
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleVerifyTotp}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Validar código
              </button>
            </div>
            {verifyStatus && (
              <div className="mt-2.5">
                {verifyStatus.valid ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <ShieldCheck className="h-4 w-4" />
                    Código válido (deslocamento de janela: {verifyStatus.delta})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    <ShieldAlert className="h-4 w-4" />
                    Código inválido para este segredo e janela temporal
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
