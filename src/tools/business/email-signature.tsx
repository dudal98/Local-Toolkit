import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CodeBlock, ColorField, DownloadButton, Panel, TextField, downloadTextFile } from '../../components/ui';
import { canvasToBlob, loadImageToCanvas, squareCanvas } from '../../utils/canvas';
import { buildEmailSignatureHtml, type EmailSignatureData } from '../../utils/email-signature';
import { pick } from '../../i18n';

export default function EmailSignature() {
  const [d, setD] = useState<EmailSignatureData>({
    name: 'Ana Carolina Souza',
    role: 'Product Designer',
    company: pick('Estúdio Local', 'Local Studio'),
    email: pick('ana@exemplo.com.br', 'ana@example.com'),
    phone: pick('(11) 99999-0000', '+1 (555) 010-0000'),
    website: pick('exemplo.com.br', 'example.com'),
    linkedin: '',
    accentColor: '#0f172a',
    avatarDataUrl: undefined,
  });

  const set = <K extends keyof EmailSignatureData>(k: K, v: EmailSignatureData[K]) => setD((p) => ({ ...p, [k]: v }));
  const html = useMemo(() => buildEmailSignatureHtml(d), [d]);

  const handleAvatar = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const loaded = await loadImageToCanvas(f);
    const sq = squareCanvas(loaded.canvas, 144);
    const blob = await canvasToBlob(sq, 'image/jpeg', 0.88);
    const reader = new FileReader();
    reader.onload = () => set('avatarDataUrl', typeof reader.result === 'string' ? reader.result : undefined);
    reader.readAsDataURL(blob);
  };

  return (
    <div className="space-y-4">
      <Panel title="Seus dados">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Nome completo" value={d.name} onChange={(v) => set('name', v)} />
          <TextField label="Cargo" value={d.role} onChange={(v) => set('role', v)} />
          <TextField label="Empresa" value={d.company} onChange={(v) => set('company', v)} />
          <TextField label="E-mail" value={d.email} onChange={(v) => set('email', v)} />
          <TextField label="Telefone / WhatsApp" value={d.phone} onChange={(v) => set('phone', v)} />
          <TextField label="Site" value={d.website} onChange={(v) => set('website', v)} />
          <TextField label="LinkedIn (opcional)" value={d.linkedin} onChange={(v) => set('linkedin', v)} />
          <ColorField label="Cor de destaque" value={d.accentColor} onChange={(v) => set('accentColor', v)} />
        </div>
        <div className="mt-4">
          <DropZone accept="image/*" multiple={false} label={d.avatarDataUrl ? 'Foto carregada (clique para trocar)' : 'Foto ou logo opcional (PNG/JPG)'} onFiles={handleAvatar} />
        </div>
      </Panel>

      <Panel title="Prévia visual (como aparece no e-mail)">
        <div className="nb-prose rounded-xl border border-slate-200 bg-white p-5" dangerouslySetInnerHTML={{ __html: html }} />
        <div className="mt-4 flex flex-wrap gap-2">
          <DownloadButton onClick={() => downloadTextFile(html, 'assinatura-email.html', 'text/html')}>Baixar .html</DownloadButton>
        </div>
      </Panel>

      <Panel title="Código HTML">
        <CodeBlock code={html} label="HTML" />
      </Panel>
    </div>
  );
}
