// Monta textos padronizados para QR Codes (Wi-Fi e cartão de contato).

export type WifiAuth = 'WPA' | 'WEP' | 'nopass';

export interface WifiPayload {
  ssid: string;
  password: string;
  auth: WifiAuth;
  hidden: boolean;
}

/** No formato WIFI: os caracteres \ ; , : e " precisam de barra invertida. */
const escapeWifi = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');

export function buildWifiPayload(w: WifiPayload): string {
  const parts = [`T:${w.auth}`, `S:${escapeWifi(w.ssid)}`];
  if (w.auth !== 'nopass') parts.push(`P:${escapeWifi(w.password)}`);
  if (w.hidden) parts.push('H:true');
  return `WIFI:${parts.join(';')};;`;
}

export interface VCardPayload {
  firstName: string;
  lastName: string;
  organization: string;
  title: string;
  phone: string;
  email: string;
  website: string;
  street: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  note: string;
}

export const EMPTY_VCARD: VCardPayload = {
  firstName: '',
  lastName: '',
  organization: '',
  title: '',
  phone: '',
  email: '',
  website: '',
  street: '',
  city: '',
  region: '',
  postalCode: '',
  country: '',
  note: '',
};

/** vCard 3.0: escapa \ , ; e quebras de linha. */
const escapeVCard = (s: string) => s.trim().replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');

export function buildVCard(c: VCardPayload): string {
  const fullName = [c.firstName, c.lastName].map((s) => s.trim()).filter(Boolean).join(' ');
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${escapeVCard(c.lastName)};${escapeVCard(c.firstName)};;;`, `FN:${escapeVCard(fullName || c.organization)}`];
  if (c.organization.trim()) lines.push(`ORG:${escapeVCard(c.organization)}`);
  if (c.title.trim()) lines.push(`TITLE:${escapeVCard(c.title)}`);
  if (c.phone.trim()) lines.push(`TEL;TYPE=CELL:${c.phone.trim().replace(/[^\d+()\- ]/g, '')}`);
  if (c.email.trim()) lines.push(`EMAIL:${escapeVCard(c.email)}`);
  if (c.website.trim()) lines.push(`URL:${escapeVCard(c.website)}`);
  const adr = [c.street, c.city, c.region, c.postalCode, c.country];
  if (adr.some((s) => s.trim())) lines.push(`ADR;TYPE=WORK:;;${adr.map(escapeVCard).join(';')}`);
  if (c.note.trim()) lines.push(`NOTE:${escapeVCard(c.note)}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}
