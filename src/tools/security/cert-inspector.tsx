import { useEffect, useState } from 'react';
import { ShieldCheck, ShieldAlert } from 'lucide-react';
import { CopyButton, ErrorNote, Panel, TextField, TextFileButton } from '../../components/ui';
import { extractPemBlocks, parsePemBlock, type ParsedCert } from '../../utils/x509';
import { locale } from '../../i18n';

function formatDn(dn?: Record<string, string>): string {
  if (!dn) return '—';
  const entries = Object.entries(dn);
  return entries.length ? entries.map(([k, v]) => `${k}=${v}`).join(', ') : '—';
}

export default function CertInspector() {
  const [pem, setPem] = useState('');
  const [certs, setCerts] = useState<ParsedCert[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pem.trim()) {
      setCerts([]);
      setError(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const blocks = extractPemBlocks(pem);
        if (blocks.length === 0) {
          if (!cancelled) {
            setCerts([]);
            setError('Nenhum bloco PEM encontrado (esperado -----BEGIN CERTIFICATE----- ou -----BEGIN CERTIFICATE REQUEST-----).');
          }
          return;
        }
        const parsed = await Promise.all(blocks.map((b) => parsePemBlock(b.label, b.der)));
        if (!cancelled) {
          setCerts(parsed);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setCerts([]);
          setError(e instanceof Error ? e.message : 'Não foi possível decodificar o certificado.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pem]);

  const now = Date.now();

  return (
    <div className="space-y-4">
      <Panel title="Certificado PEM / CRT ou CSR">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Cole um ou vários blocos PEM (cadeia completa) ou abra um arquivo .pem / .crt / .csr</span>
            <TextFileButton accept=".pem,.crt,.cer,.csr,.txt" label="Abrir arquivo PEM" onText={(t) => setPem(t)} />
          </div>
          <TextField
            label="Conteúdo PEM"
            value={pem}
            onChange={setPem}
            multiline
            rows={7}
            placeholder={'-----BEGIN CERTIFICATE-----\nMII...\n-----END CERTIFICATE-----'}
          />
        </div>
      </Panel>

      <ErrorNote message={error} />

      {certs.map((c, idx) => {
        const expired = c.notAfter ? c.notAfter.getTime() < now : false;
        const notYet = c.notBefore ? c.notBefore.getTime() > now : false;
        const daysLeft = c.notAfter ? Math.ceil((c.notAfter.getTime() - now) / 86_400_000) : null;

        return (
          <Panel key={idx} title={`${c.kind === 'CSR' ? 'CSR (Requisição)' : `Certificado #${idx + 1}`} · v${c.version}`}>
            <div className="space-y-4">
              {c.kind === 'CERTIFICATE' && c.notAfter && (
                <div
                  className={`flex items-center gap-2 rounded-xl p-3 text-sm ${
                    expired || notYet
                      ? 'bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200'
                      : 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                  }`}
                >
                  {expired || notYet ? <ShieldAlert className="h-5 w-5 shrink-0 text-red-600" /> : <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />}
                  <span>
                    {expired
                      ? `Expirado em ${c.notAfter.toLocaleDateString(locale())}`
                      : notYet
                        ? `Ainda não válido (inicia em ${c.notBefore?.toLocaleDateString(locale())})`
                        : `Válido até ${c.notAfter.toLocaleDateString(locale())} (${daysLeft} dias restantes)`}
                  </span>
                </div>
              )}

              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-slate-500">Titular (Subject)</dt>
                <dd className="break-all font-medium text-slate-900 dark:text-slate-100">{formatDn(c.subject)}</dd>

                {c.issuer && (
                  <>
                    <dt className="text-slate-500">Emissor (Issuer)</dt>
                    <dd className="break-all text-slate-800 dark:text-slate-200">{formatDn(c.issuer)}</dd>
                  </>
                )}

                {c.serialHex && (
                  <>
                    <dt className="text-slate-500">Número de série</dt>
                    <dd className="break-all font-mono text-xs text-slate-800 dark:text-slate-200">{c.serialHex}</dd>
                  </>
                )}

                <dt className="text-slate-500">Chave pública</dt>
                <dd className="text-slate-800 dark:text-slate-200">
                  {c.publicKeyAlgorithm}
                  {c.publicKeyBits ? ` (${c.publicKeyBits} bits)` : ''}
                </dd>

                <dt className="text-slate-500">Assinatura</dt>
                <dd className="text-slate-800 dark:text-slate-200">{c.signatureAlgorithm}</dd>

                {c.notBefore && c.notAfter && (
                  <>
                    <dt className="text-slate-500">Validade</dt>
                    <dd className="text-slate-800 dark:text-slate-200">
                      {c.notBefore.toLocaleString(locale())} até {c.notAfter.toLocaleString(locale())}
                    </dd>
                  </>
                )}

                {c.isCa !== undefined && (
                  <>
                    <dt className="text-slate-500">Autoridade (CA)</dt>
                    <dd className="text-slate-800 dark:text-slate-200">{c.isCa ? 'Sim (CA)' : 'Não (folha / servidor)'}</dd>
                  </>
                )}

                {c.sans.length > 0 && (
                  <>
                    <dt className="text-slate-500">Nomes alternativos (SANs)</dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {c.sans.map((san, i) => (
                        <span key={i} className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                          {san}
                        </span>
                      ))}
                    </dd>
                  </>
                )}

                {c.sha256Fingerprint && (
                  <>
                    <dt className="text-slate-500">SHA-256</dt>
                    <dd className="flex flex-wrap items-center gap-2 break-all font-mono text-xs text-slate-800 dark:text-slate-200">
                      <span>{c.sha256Fingerprint}</span>
                      <CopyButton text={c.sha256Fingerprint} />
                    </dd>
                  </>
                )}
              </dl>
            </div>
          </Panel>
        );
      })}
    </div>
  );
}
