// Tabelas de consulta: códigos de status HTTP, cabeçalhos e tipos MIME.

export interface HttpStatus {
  code: number;
  name: string;
  description: string;
}

export const HTTP_STATUS: readonly HttpStatus[] = [
  { code: 100, name: 'Continue', description: 'O servidor recebeu os cabeçalhos; o cliente pode enviar o corpo.' },
  { code: 101, name: 'Switching Protocols', description: 'O servidor aceitou trocar de protocolo (ex.: para WebSocket).' },
  { code: 103, name: 'Early Hints', description: 'Dicas antecipadas (cabeçalhos Link) enquanto a resposta final é preparada.' },
  { code: 200, name: 'OK', description: 'Deu certo. O corpo traz o resultado.' },
  { code: 201, name: 'Created', description: 'Recurso criado. O cabeçalho Location costuma apontar para ele.' },
  { code: 202, name: 'Accepted', description: 'Pedido aceito para processamento posterior (assíncrono).' },
  { code: 203, name: 'Non-Authoritative Information', description: 'Resposta modificada por um proxy intermediário.' },
  { code: 204, name: 'No Content', description: 'Deu certo e não há corpo na resposta.' },
  { code: 205, name: 'Reset Content', description: 'Deu certo; o cliente deve limpar o formulário ou a visão.' },
  { code: 206, name: 'Partial Content', description: 'Parte do recurso, em resposta a um cabeçalho Range (downloads retomáveis, vídeo).' },
  { code: 207, name: 'Multi-Status', description: 'WebDAV: vários status em um corpo XML.' },
  { code: 300, name: 'Multiple Choices', description: 'Há mais de uma representação possível do recurso.' },
  { code: 301, name: 'Moved Permanently', description: 'Mudou de endereço para sempre. Buscadores transferem a relevância.' },
  { code: 302, name: 'Found', description: 'Redirecionamento temporário. Navegadores costumam trocar POST por GET.' },
  { code: 303, name: 'See Other', description: 'Veja outro endereço com GET (padrão depois de enviar um formulário).' },
  { code: 304, name: 'Not Modified', description: 'O cache do cliente ainda vale (resposta a If-None-Match ou If-Modified-Since).' },
  { code: 307, name: 'Temporary Redirect', description: 'Redirecionamento temporário mantendo o método e o corpo.' },
  { code: 308, name: 'Permanent Redirect', description: 'Redirecionamento permanente mantendo o método e o corpo.' },
  { code: 400, name: 'Bad Request', description: 'Pedido malformado: JSON inválido, parâmetro faltando, sintaxe errada.' },
  { code: 401, name: 'Unauthorized', description: 'Falta autenticação ou o token é inválido. Na prática significa "não autenticado".' },
  { code: 402, name: 'Payment Required', description: 'Reservado; algumas APIs usam para falta de pagamento ou de créditos.' },
  { code: 403, name: 'Forbidden', description: 'Autenticado, mas sem permissão para esse recurso.' },
  { code: 404, name: 'Not Found', description: 'Recurso não encontrado (ou escondido de propósito).' },
  { code: 405, name: 'Method Not Allowed', description: 'O método (GET, POST…) não é aceito nesse endereço. Veja o cabeçalho Allow.' },
  { code: 406, name: 'Not Acceptable', description: 'Não há representação que atenda ao Accept do cliente.' },
  { code: 407, name: 'Proxy Authentication Required', description: 'O proxy exige autenticação.' },
  { code: 408, name: 'Request Timeout', description: 'O cliente demorou demais para enviar o pedido.' },
  { code: 409, name: 'Conflict', description: 'Conflito com o estado atual (ex.: versão desatualizada, registro duplicado).' },
  { code: 410, name: 'Gone', description: 'Removido para sempre, sem novo endereço.' },
  { code: 411, name: 'Length Required', description: 'Falta o cabeçalho Content-Length.' },
  { code: 412, name: 'Precondition Failed', description: 'Uma condição (If-Match, If-Unmodified-Since) não foi atendida.' },
  { code: 413, name: 'Content Too Large', description: 'Corpo maior do que o servidor aceita (upload grande demais).' },
  { code: 414, name: 'URI Too Long', description: 'Endereço longo demais (muitos parâmetros na query).' },
  { code: 415, name: 'Unsupported Media Type', description: 'Content-Type não suportado (ex.: mandou XML onde se espera JSON).' },
  { code: 416, name: 'Range Not Satisfiable', description: 'O intervalo pedido em Range está fora do arquivo.' },
  { code: 417, name: 'Expectation Failed', description: 'O servidor não atende ao cabeçalho Expect.' },
  { code: 418, name: "I'm a teapot", description: 'Piada do RFC 2324; algumas APIs usam para recusar pedidos de bots.' },
  { code: 421, name: 'Misdirected Request', description: 'O pedido chegou a um servidor que não responde por esse domínio.' },
  { code: 422, name: 'Unprocessable Content', description: 'Sintaxe certa, mas dados inválidos (erros de validação).' },
  { code: 423, name: 'Locked', description: 'WebDAV: recurso bloqueado.' },
  { code: 425, name: 'Too Early', description: 'O servidor não quer processar um pedido que pode ser repetido (TLS early data).' },
  { code: 426, name: 'Upgrade Required', description: 'É preciso trocar de protocolo (veja o cabeçalho Upgrade).' },
  { code: 428, name: 'Precondition Required', description: 'O servidor exige pedidos condicionais (If-Match) para evitar sobrescrita.' },
  { code: 429, name: 'Too Many Requests', description: 'Limite de requisições atingido. Veja Retry-After.' },
  { code: 431, name: 'Request Header Fields Too Large', description: 'Cabeçalhos grandes demais (cookies acumulados são a causa comum).' },
  { code: 451, name: 'Unavailable For Legal Reasons', description: 'Bloqueado por motivo legal.' },
  { code: 500, name: 'Internal Server Error', description: 'Erro inesperado no servidor.' },
  { code: 501, name: 'Not Implemented', description: 'O servidor não suporta a funcionalidade pedida.' },
  { code: 502, name: 'Bad Gateway', description: 'O proxy ou gateway recebeu resposta inválida do servidor de trás.' },
  { code: 503, name: 'Service Unavailable', description: 'Servidor sobrecarregado ou em manutenção. Pode vir com Retry-After.' },
  { code: 504, name: 'Gateway Timeout', description: 'O servidor de trás não respondeu a tempo para o proxy.' },
  { code: 505, name: 'HTTP Version Not Supported', description: 'Versão do HTTP não suportada.' },
  { code: 507, name: 'Insufficient Storage', description: 'WebDAV: sem espaço para guardar o recurso.' },
  { code: 508, name: 'Loop Detected', description: 'WebDAV: laço infinito detectado.' },
  { code: 511, name: 'Network Authentication Required', description: 'É preciso se autenticar na rede (portal cativo de Wi-Fi).' },
];

export const STATUS_CLASSES: Record<number, string> = {
  1: '1xx Informativo',
  2: '2xx Sucesso',
  3: '3xx Redirecionamento',
  4: '4xx Erro do cliente',
  5: '5xx Erro do servidor',
};

export interface HttpHeader {
  name: string;
  kind: 'pedido' | 'resposta' | 'ambos';
  description: string;
  example: string;
}

export const HTTP_HEADERS: readonly HttpHeader[] = [
  { name: 'Accept', kind: 'pedido', description: 'Tipos de conteúdo que o cliente aceita.', example: 'application/json, text/plain;q=0.9' },
  { name: 'Accept-Encoding', kind: 'pedido', description: 'Compressões aceitas.', example: 'gzip, deflate, br, zstd' },
  { name: 'Accept-Language', kind: 'pedido', description: 'Idiomas preferidos.', example: 'pt-BR,pt;q=0.9,en;q=0.8' },
  { name: 'Authorization', kind: 'pedido', description: 'Credenciais de acesso.', example: 'Bearer eyJhbGciOi…' },
  { name: 'Cookie', kind: 'pedido', description: 'Cookies guardados para o domínio.', example: 'sessao=abc123; tema=escuro' },
  { name: 'Host', kind: 'pedido', description: 'Domínio (e porta) do servidor pedido.', example: 'api.exemplo.com' },
  { name: 'If-Match', kind: 'pedido', description: 'Só executa se o ETag bater (evita sobrescrever alterações).', example: '"33a64df5"' },
  { name: 'If-None-Match', kind: 'pedido', description: 'Revalida o cache pelo ETag; resposta 304 se não mudou.', example: '"33a64df5"' },
  { name: 'If-Modified-Since', kind: 'pedido', description: 'Revalida o cache pela data.', example: 'Wed, 02 Dec 2026 10:00:00 GMT' },
  { name: 'Origin', kind: 'pedido', description: 'Origem da página que fez o pedido (usado no CORS).', example: 'https://app.exemplo.com' },
  { name: 'Range', kind: 'pedido', description: 'Pede só um trecho do recurso.', example: 'bytes=0-1023' },
  { name: 'Referer', kind: 'pedido', description: 'Página de onde o pedido saiu (com a grafia errada histórica).', example: 'https://exemplo.com/produtos' },
  { name: 'User-Agent', kind: 'pedido', description: 'Identifica navegador, sistema e versão.', example: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) …' },
  { name: 'Idempotency-Key', kind: 'pedido', description: 'Chave para o servidor não repetir uma operação (pagamentos).', example: '6f1c2a90-…' },
  { name: 'Sec-Fetch-Site', kind: 'pedido', description: 'Relação entre a origem do pedido e o destino (same-origin, cross-site…).', example: 'same-origin' },
  { name: 'Access-Control-Allow-Origin', kind: 'resposta', description: 'CORS: quais origens podem ler a resposta.', example: 'https://app.exemplo.com' },
  { name: 'Access-Control-Allow-Methods', kind: 'resposta', description: 'CORS: métodos permitidos no preflight.', example: 'GET, POST, PUT' },
  { name: 'Access-Control-Allow-Headers', kind: 'resposta', description: 'CORS: cabeçalhos permitidos no preflight.', example: 'Content-Type, Authorization' },
  { name: 'Access-Control-Allow-Credentials', kind: 'resposta', description: 'CORS: permite enviar cookies; exige origem explícita.', example: 'true' },
  { name: 'Access-Control-Max-Age', kind: 'resposta', description: 'CORS: por quantos segundos guardar o preflight.', example: '600' },
  { name: 'Age', kind: 'resposta', description: 'Há quantos segundos a resposta está num cache.', example: '120' },
  { name: 'Allow', kind: 'resposta', description: 'Métodos aceitos pelo recurso (acompanha o 405).', example: 'GET, HEAD' },
  { name: 'Content-Disposition', kind: 'resposta', description: 'Exibir no navegador ou baixar, e com que nome.', example: 'attachment; filename="relatorio.pdf"' },
  { name: 'Content-Security-Policy', kind: 'resposta', description: 'De onde a página pode carregar scripts, estilos e imagens.', example: "default-src 'self'; img-src 'self' data:" },
  { name: 'ETag', kind: 'resposta', description: 'Identificador da versão do recurso, para cache e concorrência.', example: '"33a64df5"' },
  { name: 'Expires', kind: 'resposta', description: 'Data em que a resposta deixa de valer (antigo; prefira Cache-Control).', example: 'Thu, 03 Dec 2026 10:00:00 GMT' },
  { name: 'Last-Modified', kind: 'resposta', description: 'Data da última alteração do recurso.', example: 'Wed, 02 Dec 2026 09:00:00 GMT' },
  { name: 'Location', kind: 'resposta', description: 'Endereço do redirecionamento ou do recurso criado (201).', example: '/pedidos/42' },
  { name: 'Retry-After', kind: 'resposta', description: 'Quando tentar de novo (segundos ou data), com 429 e 503.', example: '30' },
  { name: 'Server', kind: 'resposta', description: 'Software do servidor.', example: 'nginx' },
  { name: 'Set-Cookie', kind: 'resposta', description: 'Grava um cookie no cliente.', example: 'sessao=abc; Path=/; HttpOnly; Secure; SameSite=Lax' },
  { name: 'Strict-Transport-Security', kind: 'resposta', description: 'HSTS: obriga HTTPS por um período.', example: 'max-age=31536000; includeSubDomains' },
  { name: 'Vary', kind: 'resposta', description: 'Cabeçalhos do pedido que mudam a resposta (importante para cache).', example: 'Accept-Encoding, Origin' },
  { name: 'WWW-Authenticate', kind: 'resposta', description: 'Como se autenticar (acompanha o 401).', example: 'Bearer realm="api"' },
  { name: 'X-Content-Type-Options', kind: 'resposta', description: 'Impede o navegador de adivinhar o tipo do conteúdo.', example: 'nosniff' },
  { name: 'X-Frame-Options', kind: 'resposta', description: 'Controla se a página pode aparecer em iframe (prefira CSP frame-ancestors).', example: 'DENY' },
  { name: 'Referrer-Policy', kind: 'resposta', description: 'Quanto do endereço vai no Referer dos próximos pedidos.', example: 'strict-origin-when-cross-origin' },
  { name: 'Permissions-Policy', kind: 'resposta', description: 'Liga ou desliga recursos como câmera e geolocalização.', example: 'camera=(), geolocation=(self)' },
  { name: 'Cache-Control', kind: 'ambos', description: 'Regras de cache: por quanto tempo e por quem guardar.', example: 'public, max-age=3600' },
  { name: 'Connection', kind: 'ambos', description: 'Manter a conexão aberta ou fechar (HTTP/1.1).', example: 'keep-alive' },
  { name: 'Content-Encoding', kind: 'ambos', description: 'Compressão aplicada ao corpo.', example: 'br' },
  { name: 'Content-Length', kind: 'ambos', description: 'Tamanho do corpo em bytes.', example: '3495' },
  { name: 'Content-Type', kind: 'ambos', description: 'Tipo do conteúdo do corpo.', example: 'application/json; charset=utf-8' },
  { name: 'Date', kind: 'ambos', description: 'Data e hora em que a mensagem foi gerada.', example: 'Wed, 02 Dec 2026 10:00:00 GMT' },
  { name: 'Transfer-Encoding', kind: 'ambos', description: 'Envio em partes, sem saber o tamanho antes (HTTP/1.1).', example: 'chunked' },
  { name: 'Upgrade', kind: 'ambos', description: 'Pede ou confirma troca de protocolo.', example: 'websocket' },
];

export interface MimeType {
  ext: string;
  mime: string;
  description: string;
}

export const MIME_TYPES: readonly MimeType[] = [
  { ext: 'html', mime: 'text/html', description: 'Página HTML' },
  { ext: 'css', mime: 'text/css', description: 'Folha de estilos' },
  { ext: 'js', mime: 'text/javascript', description: 'JavaScript (o padrão atual; application/javascript é antigo)' },
  { ext: 'mjs', mime: 'text/javascript', description: 'Módulo JavaScript' },
  { ext: 'json', mime: 'application/json', description: 'JSON' },
  { ext: 'jsonld', mime: 'application/ld+json', description: 'JSON-LD (dados estruturados)' },
  { ext: 'xml', mime: 'application/xml', description: 'XML' },
  { ext: 'txt', mime: 'text/plain', description: 'Texto simples' },
  { ext: 'csv', mime: 'text/csv', description: 'Valores separados por vírgula' },
  { ext: 'tsv', mime: 'text/tab-separated-values', description: 'Valores separados por tabulação' },
  { ext: 'md', mime: 'text/markdown', description: 'Markdown' },
  { ext: 'ics', mime: 'text/calendar', description: 'Evento de calendário' },
  { ext: 'vcf', mime: 'text/vcard', description: 'Cartão de contato' },
  { ext: 'yaml', mime: 'application/yaml', description: 'YAML' },
  { ext: 'wasm', mime: 'application/wasm', description: 'WebAssembly' },
  { ext: 'webmanifest', mime: 'application/manifest+json', description: 'Manifesto de PWA' },
  { ext: 'pdf', mime: 'application/pdf', description: 'Documento PDF' },
  { ext: 'rtf', mime: 'application/rtf', description: 'Rich Text' },
  { ext: 'doc', mime: 'application/msword', description: 'Word 97–2003' },
  { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', description: 'Word' },
  { ext: 'xls', mime: 'application/vnd.ms-excel', description: 'Excel 97–2003' },
  { ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', description: 'Excel' },
  { ext: 'ppt', mime: 'application/vnd.ms-powerpoint', description: 'PowerPoint 97–2003' },
  { ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', description: 'PowerPoint' },
  { ext: 'odt', mime: 'application/vnd.oasis.opendocument.text', description: 'Texto OpenDocument' },
  { ext: 'ods', mime: 'application/vnd.oasis.opendocument.spreadsheet', description: 'Planilha OpenDocument' },
  { ext: 'epub', mime: 'application/epub+zip', description: 'Livro digital EPUB' },
  { ext: 'zip', mime: 'application/zip', description: 'Arquivo ZIP' },
  { ext: 'gz', mime: 'application/gzip', description: 'Gzip' },
  { ext: 'tar', mime: 'application/x-tar', description: 'Tar' },
  { ext: '7z', mime: 'application/x-7z-compressed', description: '7-Zip' },
  { ext: 'rar', mime: 'application/vnd.rar', description: 'RAR' },
  { ext: 'bin', mime: 'application/octet-stream', description: 'Binário genérico (força download)' },
  { ext: 'exe', mime: 'application/vnd.microsoft.portable-executable', description: 'Executável Windows' },
  { ext: 'apk', mime: 'application/vnd.android.package-archive', description: 'Aplicativo Android' },
  { ext: 'jpg', mime: 'image/jpeg', description: 'Imagem JPEG' },
  { ext: 'jpeg', mime: 'image/jpeg', description: 'Imagem JPEG' },
  { ext: 'png', mime: 'image/png', description: 'Imagem PNG' },
  { ext: 'gif', mime: 'image/gif', description: 'Imagem GIF' },
  { ext: 'webp', mime: 'image/webp', description: 'Imagem WebP' },
  { ext: 'avif', mime: 'image/avif', description: 'Imagem AVIF' },
  { ext: 'svg', mime: 'image/svg+xml', description: 'Imagem vetorial SVG' },
  { ext: 'ico', mime: 'image/vnd.microsoft.icon', description: 'Ícone (favicon)' },
  { ext: 'bmp', mime: 'image/bmp', description: 'Bitmap' },
  { ext: 'tif', mime: 'image/tiff', description: 'Imagem TIFF' },
  { ext: 'tiff', mime: 'image/tiff', description: 'Imagem TIFF' },
  { ext: 'heic', mime: 'image/heic', description: 'Foto HEIC (iPhone)' },
  { ext: 'mp3', mime: 'audio/mpeg', description: 'Áudio MP3' },
  { ext: 'wav', mime: 'audio/wav', description: 'Áudio WAV' },
  { ext: 'ogg', mime: 'audio/ogg', description: 'Áudio Ogg' },
  { ext: 'oga', mime: 'audio/ogg', description: 'Áudio Ogg' },
  { ext: 'opus', mime: 'audio/opus', description: 'Áudio Opus' },
  { ext: 'm4a', mime: 'audio/mp4', description: 'Áudio AAC/M4A' },
  { ext: 'aac', mime: 'audio/aac', description: 'Áudio AAC' },
  { ext: 'flac', mime: 'audio/flac', description: 'Áudio FLAC' },
  { ext: 'weba', mime: 'audio/webm', description: 'Áudio WebM' },
  { ext: 'mid', mime: 'audio/midi', description: 'MIDI' },
  { ext: 'mp4', mime: 'video/mp4', description: 'Vídeo MP4' },
  { ext: 'webm', mime: 'video/webm', description: 'Vídeo WebM' },
  { ext: 'mov', mime: 'video/quicktime', description: 'Vídeo QuickTime' },
  { ext: 'mkv', mime: 'video/x-matroska', description: 'Vídeo Matroska' },
  { ext: 'avi', mime: 'video/x-msvideo', description: 'Vídeo AVI' },
  { ext: 'ogv', mime: 'video/ogg', description: 'Vídeo Ogg' },
  { ext: 'ts', mime: 'video/mp2t', description: 'MPEG transport stream (vídeo; não é TypeScript)' },
  { ext: 'm3u8', mime: 'application/vnd.apple.mpegurl', description: 'Lista de reprodução HLS' },
  { ext: 'woff', mime: 'font/woff', description: 'Fonte WOFF' },
  { ext: 'woff2', mime: 'font/woff2', description: 'Fonte WOFF2' },
  { ext: 'ttf', mime: 'font/ttf', description: 'Fonte TrueType' },
  { ext: 'otf', mime: 'font/otf', description: 'Fonte OpenType' },
];

/** Procura por extensão (com ou sem ponto) ou por parte do MIME. */
export function searchMime(query: string): MimeType[] {
  const q = query.trim().toLowerCase().replace(/^\./, '');
  if (!q) return [...MIME_TYPES];
  const exact = MIME_TYPES.filter((m) => m.ext === q);
  const rest = MIME_TYPES.filter((m) => m.ext !== q && (m.ext.includes(q) || m.mime.includes(q) || m.description.toLowerCase().includes(q)));
  return [...exact, ...rest];
}

export function searchStatus(query: string): HttpStatus[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...HTTP_STATUS];
  if (/^[1-5](xx)?$/.test(q)) return HTTP_STATUS.filter((s) => String(s.code)[0] === q[0]);
  return HTTP_STATUS.filter((s) => String(s.code).startsWith(q) || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q));
}

export function searchHeaders(query: string): HttpHeader[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...HTTP_HEADERS];
  return HTTP_HEADERS.filter((h) => h.name.toLowerCase().includes(q) || h.description.toLowerCase().includes(q));
}
