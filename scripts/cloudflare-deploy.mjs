/**
 * Publica o site na Cloudflare (Pages + R2), sem passar pelo GitHub.
 *
 * A Cloudflare não aceita arquivos acima de 25 MB no Pages. Por isso:
 *  - os modelos de IA (pasta ai/) e os motores WASM grandes vão para um bucket R2 público;
 *  - o resto do site vai para o Cloudflare Pages.
 *
 * Uso (depois de `npx wrangler login`):
 *   BIG_FILES_URL=https://pub-xxxx.r2.dev npm run deploy:cloudflare
 *
 * Variáveis opcionais: CF_PAGES_PROJECT (padrão local-toolkit) e CF_R2_BUCKET (padrão local-toolkit-arquivos).
 * O GitHub Pages continua com o build normal (sem BIG_FILES_URL), que não é afetado por este script.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

const BIG_FILES_URL = process.env.BIG_FILES_URL;
const PROJECT = process.env.CF_PAGES_PROJECT || 'local-toolkit';
const BUCKET = process.env.CF_R2_BUCKET || 'local-toolkit-arquivos';
const LIMIT = 25 * 1024 * 1024;
const UPLOADED_LOG = 'node_modules/.cache/local-toolkit-r2-uploaded.json';

if (!BIG_FILES_URL) {
  console.error('Defina BIG_FILES_URL com o endereço público do bucket R2 (ex.: https://pub-xxxx.r2.dev).');
  process.exit(1);
}

const isWin = process.platform === 'win32';
function run(cmd, args, env = {}) {
  execFileSync(isWin ? `${cmd}.cmd` : cmd, args, { stdio: 'inherit', env: { ...process.env, ...env }, shell: isWin });
}

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

/** Arquivos que vão para o R2: tudo em ai/ e os dois motores WASM grandes. */
function goesToR2(rel) {
  return rel.startsWith('ai/') || /^assets\/(ort-wasm-simd-threaded\.asyncify|ffmpeg-core)-[^/]+\.wasm$/.test(rel);
}

const TYPES = { '.wasm': 'application/wasm', '.json': 'application/json', '.onnx': 'application/octet-stream' };
const typeOf = (p) => TYPES[p.slice(p.lastIndexOf('.'))] ?? 'application/octet-stream';

// 1. Build apontando os arquivos grandes para o R2.
console.log('\n▶ Build para a Cloudflare');
run('npm', ['run', 'build'], { VITE_BIG_FILES_URL: BIG_FILES_URL, PAGES_BASE: '/' });

// 2. Separa o que vai para o R2.
console.log('\n▶ Separando os arquivos grandes');
rmSync('dist-r2', { recursive: true, force: true });
for (const file of walk('dist')) {
  const rel = relative('dist', file).split(sep).join('/');
  if (!goesToR2(rel)) continue;
  const dest = join('dist-r2', rel);
  mkdirSync(dirname(dest), { recursive: true });
  renameSync(file, dest);
}
const tooBig = walk('dist').filter((f) => statSync(f).size > LIMIT);
if (tooBig.length) {
  console.error('Ainda há arquivos acima de 25 MB no site:', tooBig);
  process.exit(1);
}

// 3. Envia ao R2 só o que mudou desde o último envio.
console.log(`\n▶ Enviando arquivos grandes para o R2 (${BUCKET})`);
const uploaded = existsSync(UPLOADED_LOG) ? JSON.parse(readFileSync(UPLOADED_LOG, 'utf8')) : {};
for (const file of walk('dist-r2')) {
  const key = relative('dist-r2', file).split(sep).join('/');
  const size = statSync(file).size;
  if (uploaded[`${BUCKET}/${key}`] === size) continue;
  console.log(`  ${key} (${(size / 1048576).toFixed(1)} MB)`);
  run('npx', ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${key}`, '--file', file, '--content-type', typeOf(file), '--remote']);
  uploaded[`${BUCKET}/${key}`] = size;
  mkdirSync(dirname(UPLOADED_LOG), { recursive: true });
  writeFileSync(UPLOADED_LOG, JSON.stringify(uploaded, null, 1));
}

// 4. Publica o site no Pages.
console.log(`\n▶ Publicando o site no Cloudflare Pages (${PROJECT})`);
run('npx', ['wrangler', 'pages', 'deploy', 'dist', '--project-name', PROJECT, '--branch', 'main', '--commit-dirty=true']);
