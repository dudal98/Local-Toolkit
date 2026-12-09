/**
 * Entrega os arquivos grandes do site na Cloudflare, guardados no R2.
 *
 * O site em si (pasta dist) é servido como arquivo estático, sem passar por aqui.
 * Este código só roda quando o arquivo pedido não existe lá.
 */
const isBig = (key) => key.startsWith('ai/') || /^assets\/[^/]+\.wasm$/.test(key);

export default {
  async fetch(request, env) {
    const key = decodeURIComponent(new URL(request.url).pathname.slice(1));
    if (!isBig(key) || (request.method !== 'GET' && request.method !== 'HEAD')) return new Response('Não encontrado', { status: 404 });
    const object = request.method === 'HEAD' ? await env.FILES.head(key) : await env.FILES.get(key);
    if (!object) return new Response('Não encontrado', { status: 404 });
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set('etag', object.httpEtag);
    headers.set('content-length', String(object.size));
    // Os de assets/ têm a versão no nome; os modelos raramente mudam.
    headers.set('cache-control', key.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=604800');
    return new Response('body' in object ? object.body : null, { headers });
  },
};
