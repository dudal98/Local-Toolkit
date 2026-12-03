import { useState } from 'react';
import { ActionButton, CheckboxField, ChipGroup, SelectField, TextField } from '../../components/ui';
import { EMPTY_VCARD, buildVCard, buildWifiPayload, type VCardPayload, type WifiAuth } from '../../utils/qr-payloads';

type Preset = 'none' | 'wifi' | 'vcard';

/** Formulários que montam o texto do QR Code para Wi-Fi e cartão de contato. */
export default function QrPresetForms({ onText }: { onText: (text: string) => void }) {
  const [preset, setPreset] = useState<Preset>('none');
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const [auth, setAuth] = useState<WifiAuth>('WPA');
  const [hidden, setHidden] = useState(false);
  const [card, setCard] = useState<VCardPayload>(EMPTY_VCARD);
  const set = (k: keyof VCardPayload) => (v: string) => setCard((c) => ({ ...c, [k]: v }));

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Montar conteúdo:</span>
        <ChipGroup
          value={preset}
          onChange={setPreset}
          options={[
            { id: 'none', label: 'Texto livre' },
            { id: 'wifi', label: 'Rede Wi-Fi' },
            { id: 'vcard', label: 'Contato (vCard)' },
          ]}
        />
      </div>

      {preset === 'wifi' && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField label="Nome da rede (SSID)" value={ssid} onChange={setSsid} />
            <SelectField
              label="Segurança"
              value={auth}
              onChange={setAuth}
              options={[
                { id: 'WPA', label: 'WPA/WPA2/WPA3' },
                { id: 'WEP', label: 'WEP' },
                { id: 'nopass', label: 'Sem senha' },
              ]}
            />
            {auth !== 'nopass' && <TextField label="Senha da rede" value={password} onChange={setPassword} />}
          </div>
          <CheckboxField label="Rede oculta" checked={hidden} onChange={setHidden} />
          <ActionButton onClick={() => onText(buildWifiPayload({ ssid, password, auth, hidden }))} disabled={!ssid.trim()}>
            Usar no QR Code
          </ActionButton>
          <p className="text-xs text-slate-500 dark:text-slate-400">Ao ler o código, o celular oferece entrar na rede sem digitar a senha.</p>
        </div>
      )}

      {preset === 'vcard' && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <TextField label="Nome" value={card.firstName} onChange={set('firstName')} />
            <TextField label="Sobrenome" value={card.lastName} onChange={set('lastName')} />
            <TextField label="Empresa" value={card.organization} onChange={set('organization')} />
            <TextField label="Cargo" value={card.title} onChange={set('title')} />
            <TextField label="Telefone" value={card.phone} onChange={set('phone')} placeholder="+55 11 99999-0000" />
            <TextField label="E-mail" value={card.email} onChange={set('email')} />
            <TextField label="Site" value={card.website} onChange={set('website')} />
            <TextField label="Endereço" value={card.street} onChange={set('street')} />
            <TextField label="Cidade" value={card.city} onChange={set('city')} />
            <TextField label="Estado" value={card.region} onChange={set('region')} />
            <TextField label="CEP" value={card.postalCode} onChange={set('postalCode')} />
            <TextField label="País" value={card.country} onChange={set('country')} />
          </div>
          <TextField label="Observação" value={card.note} onChange={set('note')} />
          <ActionButton onClick={() => onText(buildVCard(card))} disabled={!card.firstName.trim() && !card.lastName.trim() && !card.organization.trim()}>
            Usar no QR Code
          </ActionButton>
          <p className="text-xs text-slate-500 dark:text-slate-400">Ao ler o código, o celular oferece salvar o contato. Muitos campos deixam o QR Code mais denso.</p>
        </div>
      )}
    </div>
  );
}
