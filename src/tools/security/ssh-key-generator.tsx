import { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { ActionButton, ChipGroup, CodeBlock, CopyButton, DownloadButton, ErrorNote, Panel, TextField, downloadTextFile } from '../../components/ui';
import { defaultKeyFile, generateSshKey, supportsEd25519, type SshKeyPair, type SshKeyType } from '../../utils/ssh-keys';

export default function SshKeyGenerator() {
  const [type, setType] = useState<SshKeyType>('ed25519');
  const [comment, setComment] = useState('meu-usuario@meu-computador');
  const [file, setFile] = useState('id_ed25519');
  const [ed, setEd] = useState<boolean | null>(null);
  const [key, setKey] = useState<SshKeyPair | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void supportsEd25519().then((ok) => {
      setEd(ok);
      if (!ok) {
        setType('rsa-4096');
        setFile('id_rsa');
      }
    });
  }, []);

  const pickType = (t: SshKeyType) => {
    setType(t);
    setFile(defaultKeyFile(t));
    setKey(null);
  };

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      setKey(await generateSshKey(type, comment.trim().replace(/\s+/g, '_')));
    } catch {
      setError('Não foi possível gerar a chave neste navegador.');
    } finally {
      setBusy(false);
    }
  };

  const name = file.trim() || defaultKeyFile(type);

  return (
    <div className="space-y-4">
      <Panel title="Nova chave">
        <ChipGroup
          value={type}
          onChange={pickType}
          options={[
            { id: 'ed25519', label: `Ed25519 (recomendada)${ed === false ? ' · indisponível aqui' : ''}` },
            { id: 'rsa-4096', label: 'RSA 4096' },
            { id: 'rsa-3072', label: 'RSA 3072' },
          ]}
        />
        {ed === false && type === 'ed25519' && <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">Este navegador ainda não gera Ed25519. Atualize-o ou use RSA 4096.</p>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <TextField label="Comentário (identifica a chave, ex.: e-mail ou máquina)" value={comment} onChange={setComment} />
          <TextField label="Nome do arquivo" value={file} onChange={setFile} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ActionButton icon={<KeyRound className="h-4 w-4" />} onClick={() => void generate()} disabled={busy || (type === 'ed25519' && ed === false)}>
            {busy ? 'Gerando…' : key ? 'Gerar outra' : 'Gerar chave'}
          </ActionButton>
          <span className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" /> Gerada com a criptografia do navegador; a chave privada nunca sai daqui.
          </span>
        </div>
        <ErrorNote message={error} />
      </Panel>

      {key && (
        <>
          <Panel title="Chave pública · pode compartilhar">
            <CodeBlock code={key.publicKey.trim()} label={`${name}.pub`} />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <DownloadButton onClick={() => downloadTextFile(key.publicKey, `${name}.pub`)}>Baixar {name}.pub</DownloadButton>
              <span className="font-mono text-xs text-slate-600 dark:text-slate-300">{key.fingerprint}</span>
              <CopyButton text={key.fingerprint} label="Copiar impressão digital" />
            </div>
            <p className="mt-2 text-xs text-slate-500">Cole esta linha no GitHub/GitLab (Configurações → SSH keys) ou no arquivo ~/.ssh/authorized_keys do servidor.</p>
          </Panel>
          <Panel title="Chave privada · guarde em segredo">
            <CodeBlock code={key.privateKey.trim()} label={name} />
            <div className="mt-3">
              <DownloadButton onClick={() => downloadTextFile(key.privateKey, name)}>Baixar {name}</DownloadButton>
            </div>
            <div className="mt-3 space-y-2 text-sm text-slate-700 dark:text-slate-300">
              <p>
                A chave sai <strong>sem senha</strong>. Para proteger com uma senha, depois de salvar rode:
              </p>
              <CodeBlock code={`ssh-keygen -p -f ~/.ssh/${name}`} label="Terminal" />
              <p>No Linux e no macOS, ajuste a permissão do arquivo (o SSH recusa chaves abertas para outros usuários):</p>
              <CodeBlock code={`mv ~/Downloads/${name} ~/Downloads/${name}.pub ~/.ssh/\nchmod 600 ~/.ssh/${name}`} label="Terminal" />
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
