'use strict';
/*
 * Cria (se não existirem) as empresas de TESTE da loja do cliente: uma pizzaria e uma hamburgueria, pelo portal
 * (POST /api/portal/empresas, como o operador faria), contra o servidor rodando (node server.js).
 *
 *   node testes/prepara-loja-f1.js [prefixo]      (padrão: teste-f1 → teste-f1-pizza e teste-f1-burger)
 *
 * Cria uma sessão de operador administrador de poucos minutos direto no banco do SaaS (apagada no fim) e as duas
 * empresas (modo teste, cardápio modelo). Para ver outro template sem publicar: servidor com TEMA_DEV=1 e /?tema=<id>.
 * Nunca toca na pereira nem nas teste-video-*.
 */
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
try { for (const l of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { /* sem .env */ }
const { Client } = require(path.join(RAIZ, 'node_modules', 'pg'));
const PREFIXO = process.argv[2] || 'teste-f1';
if (!/^teste-/.test(PREFIXO) || /^teste-video/.test(PREFIXO)) { console.error('Use um prefixo teste-… (nunca teste-video).'); process.exit(1); }
const PORTA = +process.env.PORT || 5180;
const BASE = process.env.DATABASE_URL || 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD || '') + '@127.0.0.1:5433/pizzaria';
const comBanco = (u, b) => u.replace(/\/[^/?]*(\?|$)/, '/' + b + '$1');
const hash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

function req(host, metodo, caminho, corpo, cookie) {
  return new Promise((resolve, reject) => {
    const dados = corpo === undefined ? null : Buffer.from(JSON.stringify(corpo));
    const r = http.request({ host: '127.0.0.1', port: PORTA, path: caminho, method: metodo, headers: Object.assign({ Host: host + ':' + PORTA, Origin: 'http://' + host + ':' + PORTA }, dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {}, cookie ? { Cookie: cookie } : {}) }, (res) => {
      const partes = [];
      res.on('data', (d) => partes.push(d));
      res.on('end', () => resolve({ status: res.statusCode, texto: Buffer.concat(partes).toString() }));
    });
    r.on('error', reject);
    if (dados) r.write(dados);
    r.end();
  });
}

(async () => {
  const ctl = new Client({ connectionString: comBanco(BASE, 'saas') });
  await ctl.connect();
  const op = (await ctl.query("SELECT id FROM operadores WHERE papel = 'admin' AND ativo ORDER BY id LIMIT 1")).rows[0];
  if (!op) throw new Error('nenhum operador administrador no portal');
  const tok = crypto.randomBytes(32).toString('base64url');
  await ctl.query("INSERT INTO sessoes_saas (token_hash, tipo, usuario_id, expira) VALUES ($1, 'op', $2, now() + interval '10 minutes')", [hash(tok), op.id]);
  try {
    const lojas = [[PREFIXO + '-pizza', 'Pizzaria F1 Teste', 'pizzaria'], [PREFIXO + '-burger', 'Burger F1 Teste', 'hamburgueria']];
    for (const [slug, nome, tipo] of lojas) {
      if ((await ctl.query('SELECT 1 FROM empresas WHERE slug = $1', [slug])).rowCount) console.log('já existe: ' + slug);
      else {
        const r = await req('admin.localhost', 'POST', '/api/portal/empresas', { nome, slug, tipo, telefone: '11999990000', testeDias: 30 }, 'pp_op=' + tok);
        if (r.status !== 201) throw new Error('criar ' + slug + ': ' + r.status + ' ' + r.texto.slice(0, 300));
        console.log('criada: ' + slug);
      }
      await req(slug + '.localhost', 'GET', '/api/status'); // a loja sobe (e cria as tabelas) no primeiro acesso
      console.log('  http://' + slug + '.localhost:' + PORTA);
    }
  } finally {
    await ctl.query('DELETE FROM sessoes_saas WHERE token_hash = $1', [hash(tok)]);
    await ctl.end();
  }
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
