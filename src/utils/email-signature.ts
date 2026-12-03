/**
 * Gerador de assinatura de e-mail em HTML compatível com Gmail, Outlook e Apple Mail.
 */

export interface EmailSignatureData {
  name: string;
  role: string;
  company: string;
  email: string;
  phone: string;
  website: string;
  linkedin: string;
  accentColor: string;
  avatarDataUrl?: string;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function safeHref(url: string): string {
  const t = url.trim();
  if (!t) return '';
  if (/^(https?:|mailto:|tel:)/i.test(t)) return esc(t);
  return esc(`https://${t}`);
}

export function buildEmailSignatureHtml(d: EmailSignatureData): string {
  const color = /^#[0-9a-f]{3,6}$/i.test(d.accentColor) ? d.accentColor : '#0f172a';
  const contacts: string[] = [];

  if (d.email.trim()) {
    contacts.push(`<a href="mailto:${esc(d.email.trim())}" style="color:${color};text-decoration:none;">${esc(d.email.trim())}</a>`);
  }
  if (d.phone.trim()) {
    const tel = d.phone.replace(/[^\d+]/g, '');
    contacts.push(`<a href="tel:${esc(tel)}" style="color:#334155;text-decoration:none;">${esc(d.phone.trim())}</a>`);
  }
  if (d.website.trim()) {
    contacts.push(`<a href="${safeHref(d.website)}" style="color:${color};text-decoration:none;">${esc(d.website.trim().replace(/^https?:\/\//i, ''))}</a>`);
  }
  if (d.linkedin.trim()) {
    contacts.push(`<a href="${safeHref(d.linkedin)}" style="color:#334155;text-decoration:none;">LinkedIn</a>`);
  }

  const avatarCell = d.avatarDataUrl
    ? `<td style="padding-right:14px;vertical-align:top;"><img src="${esc(d.avatarDataUrl)}" alt="${esc(d.name)}" width="72" height="72" style="border-radius:50%;display:block;object-fit:cover;" /></td>`
    : '';

  return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.45;color:#0f172a;">
  <tr>
    ${avatarCell}
    <td style="border-left:3px solid ${color};padding-left:14px;vertical-align:top;">
      <div style="font-size:16px;font-weight:700;color:#0f172a;">${esc(d.name || 'Seu Nome')}</div>
      ${d.role || d.company ? `<div style="font-size:13px;color:#475569;margin-bottom:6px;">${[d.role, d.company].filter(Boolean).map(esc).join(' · ')}</div>` : ''}
      ${contacts.length ? `<div style="font-size:12px;color:#334155;">${contacts.join(' &nbsp;|&nbsp; ')}</div>` : ''}
    </td>
  </tr>
</table>`;
}
