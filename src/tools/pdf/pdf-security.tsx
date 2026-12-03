import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Unlock } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, usePdfFile } from '../../components/pdf-shared';
import { ActionButton, CheckboxField, ChipGroup, ErrorNote, Panel, SelectField } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { formatPdfError, pdfBytesToBlob } from '../../utils/pdf';
import { isPdfEncrypted } from '../../utils/pdf-edit';
import { buildQpdfDecryptArgs, buildQpdfEncryptArgs, runQpdfCommand, type QpdfModifyLevel, type QpdfPrintLevel } from '../../utils/pdf-wasm';

type Mode = 'protect' | 'unlock' | 'change';

function PasswordInput({ label, value, onChange, autoComplete }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <span className="flex gap-2">
        <input
          type={visible ? 'text' : 'password'}
          value={value}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
        <button type="button" aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'} onClick={() => setVisible((v) => !v)} className="rounded-lg border border-slate-200 px-2 text-slate-600 dark:border-slate-700 dark:text-slate-300">
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </span>
    </label>
  );
}

/** Senha de proprietário aleatória quando o usuário não informa uma. */
function randomOwnerPassword(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export default function PdfSecurity() {
  const { pdf, error, setError, load } = usePdfFile();
  const [mode, setMode] = useState<Mode>('protect');
  const [userPassword, setUserPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [print, setPrint] = useState<QpdfPrintLevel>('full');
  const [modify, setModify] = useState<QpdfModifyLevel>('none');
  const [extract, setExtract] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const onFiles = async (files: File[]) => {
    setDone(null);
    await load(files);
  };

  // PDF protegido carregado: o caminho mais provável é desbloquear.
  const pdfIsLocked = pdf?.encrypted ?? false;
  const [lastAutoMode, setLastAutoMode] = useState<File | null>(null);
  if (pdf && pdf.file !== lastAutoMode) {
    setLastAutoMode(pdf.file);
    setMode(pdfIsLocked ? 'unlock' : 'protect');
  }

  const run = async () => {
    if (!pdf) return;
    setError(null);
    setDone(null);
    setBusy(true);
    try {
      if (mode === 'protect' || mode === 'change') {
        if (mode === 'protect' && pdf.encrypted) throw new Error('Este PDF já está protegido. Use "Trocar senha" ou desbloqueie-o primeiro.');
        if (mode === 'change' && !pdf.encrypted) throw new Error('Este PDF não está protegido. Use "Proteger com senha".');
        if (!userPassword && !ownerPassword && print === 'full' && modify === 'all' && extract) {
          throw new Error('Defina uma senha de abertura ou restrinja alguma permissão.');
        }
        if (userPassword !== confirm) throw new Error('A confirmação da senha não confere.');
        let source = pdf.bytes;
        if (mode === 'change') {
          // Primeiro remove a proteção antiga com a senha atual; depois cifra de novo.
          source = await runQpdfCommand(pdf.bytes, (i, o) => buildQpdfDecryptArgs(i, o, unlockPassword || undefined));
          if (await isPdfEncrypted(source)) throw new Error('Não foi possível remover a proteção atual. Confira a senha atual.');
        }
        const out = await runQpdfCommand(source, (i, o) =>
          buildQpdfEncryptArgs(i, o, { userPassword: userPassword || undefined, ownerPassword: ownerPassword || randomOwnerPassword(), bits: 256, print, modify, extract }),
        );
        const suffix = mode === 'change' ? 'nova-senha' : 'protegido';
        downloadBlob(pdfBytesToBlob(out), `${stripExtension(pdf.file.name)}-${suffix}.pdf`);
        setDone(mode === 'change' ? 'Senha trocada. O PDF agora usa AES-256 com a nova senha; guarde-a, não há como recuperá-la.' : 'PDF protegido com AES-256. Guarde a senha: não há como recuperá-la.');
      } else {
        if (!pdf.encrypted) throw new Error('Este PDF não está protegido.');
        const out = await runQpdfCommand(pdf.bytes, (i, o) => buildQpdfDecryptArgs(i, o, unlockPassword || undefined));
        if (await isPdfEncrypted(out)) throw new Error('Não foi possível remover a proteção.');
        downloadBlob(pdfBytesToBlob(out), `${stripExtension(pdf.file.name)}-desbloqueado.pdf`);
        setDone('Proteção removida.');
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      setError(/código 2/.test(message) ? 'Senha incorreta ou PDF danificado.' : formatPdfError(e, 'Falha ao processar o PDF.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para proteger ou desbloquear" onFiles={onFiles} />
      <ErrorNote message={error} />
      {pdf && <PdfFileInfo pdf={pdf} />}

      <Panel>
        <ChipGroup
          value={mode}
          onChange={setMode}
          options={[
            { id: 'protect', label: 'Proteger com senha' },
            { id: 'unlock', label: 'Remover senha' },
            { id: 'change', label: 'Trocar senha' },
          ]}
        />
      </Panel>

      {mode !== 'unlock' ? (
        <Panel title={mode === 'change' ? 'Trocar senha (AES-256)' : 'Proteção (AES-256)'}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-3">
              {mode === 'change' && (
                <PasswordInput label="Senha atual (vazio se só houver restrições)" value={unlockPassword} onChange={setUnlockPassword} autoComplete="current-password" />
              )}
              <PasswordInput label={mode === 'change' ? 'Nova senha para abrir (opcional)' : 'Senha para abrir (opcional)'} value={userPassword} onChange={setUserPassword} autoComplete="new-password" />
              <PasswordInput label="Confirmar senha" value={confirm} onChange={setConfirm} autoComplete="new-password" />
              <PasswordInput label="Senha de proprietário (opcional; gerada se vazia)" value={ownerPassword} onChange={setOwnerPassword} autoComplete="new-password" />
            </div>
            <div className="space-y-3">
              <SelectField
                label="Impressão"
                value={print}
                onChange={setPrint}
                options={[
                  { id: 'full', label: 'Permitida' },
                  { id: 'low', label: 'Baixa resolução' },
                  { id: 'none', label: 'Bloqueada' },
                ]}
              />
              <SelectField
                label="Edição"
                value={modify}
                onChange={setModify}
                options={[
                  { id: 'none', label: 'Bloqueada' },
                  { id: 'assembly', label: 'Só organizar páginas' },
                  { id: 'form', label: 'Preencher formulários' },
                  { id: 'annotate', label: 'Comentar e formulários' },
                  { id: 'all', label: 'Permitida' },
                ]}
              />
              <CheckboxField label="Permitir copiar texto e imagens" checked={extract} onChange={setExtract} />
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Restrições de permissão dependem do leitor de PDF respeitá-las; só a senha de abertura impede de fato o acesso ao conteúdo.
          </p>
          <div className="mt-4">
            <ActionButton icon={mode === 'change' ? <KeyRound className="h-4 w-4" /> : <Lock className="h-4 w-4" />} onClick={run} disabled={!pdf || busy}>
              {busy ? 'Processando…' : mode === 'change' ? 'Trocar senha e baixar' : 'Proteger e baixar'}
            </ActionButton>
          </div>
        </Panel>
      ) : (
        <Panel title="Desbloquear">
          <div className="max-w-sm">
            <PasswordInput label="Senha do PDF (vazio se só houver restrições)" value={unlockPassword} onChange={setUnlockPassword} autoComplete="current-password" />
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Use apenas em documentos seus ou que você tem autorização para desbloquear.</p>
          <div className="mt-4">
            <ActionButton icon={<Unlock className="h-4 w-4" />} onClick={run} disabled={!pdf || busy}>
              {busy ? 'Desbloqueando…' : 'Remover senha e baixar'}
            </ActionButton>
          </div>
        </Panel>
      )}

      {done && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">{done}</p>}
    </div>
  );
}
