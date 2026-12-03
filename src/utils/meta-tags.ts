/**
 * Gerador de Meta Tags HTML (SEO, Open Graph e Twitter Cards) com escape seguro.
 */

export interface MetaTagsInput {
  title: string;
  description: string;
  url: string;
  siteName: string;
  imageUrl: string;
  author: string;
  robots: 'index, follow' | 'noindex, nofollow' | 'index, nofollow';
  twitterCard: 'summary_large_image' | 'summary';
  themeColor: string;
  locale: string;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildMetaTagsHtml(m: MetaTagsInput): string {
  const lines: string[] = [];
  if (m.title.trim()) lines.push(`<title>${esc(m.title.trim())}</title>`);
  if (m.description.trim()) lines.push(`<meta name="description" content="${esc(m.description.trim())}" />`);
  if (m.author.trim()) lines.push(`<meta name="author" content="${esc(m.author.trim())}" />`);
  lines.push(`<meta name="robots" content="${m.robots}" />`);
  if (m.themeColor) lines.push(`<meta name="theme-color" content="${esc(m.themeColor)}" />`);
  if (m.url.trim()) lines.push(`<link rel="canonical" href="${esc(m.url.trim())}" />`);

  lines.push('');
  lines.push('<!-- Open Graph (Facebook, WhatsApp, LinkedIn) -->');
  lines.push('<meta property="og:type" content="website" />');
  if (m.locale) lines.push(`<meta property="og:locale" content="${esc(m.locale)}" />`);
  if (m.siteName.trim()) lines.push(`<meta property="og:site_name" content="${esc(m.siteName.trim())}" />`);
  if (m.url.trim()) lines.push(`<meta property="og:url" content="${esc(m.url.trim())}" />`);
  if (m.title.trim()) lines.push(`<meta property="og:title" content="${esc(m.title.trim())}" />`);
  if (m.description.trim()) lines.push(`<meta property="og:description" content="${esc(m.description.trim())}" />`);
  if (m.imageUrl.trim()) lines.push(`<meta property="og:image" content="${esc(m.imageUrl.trim())}" />`);

  lines.push('');
  lines.push('<!-- Twitter / X -->');
  lines.push(`<meta name="twitter:card" content="${m.twitterCard}" />`);
  if (m.title.trim()) lines.push(`<meta name="twitter:title" content="${esc(m.title.trim())}" />`);
  if (m.description.trim()) lines.push(`<meta name="twitter:description" content="${esc(m.description.trim())}" />`);
  if (m.imageUrl.trim()) lines.push(`<meta name="twitter:image" content="${esc(m.imageUrl.trim())}" />`);

  return lines.join('\n');
}
