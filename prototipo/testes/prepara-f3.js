'use strict';
/*
 * Cria (se ainda não existem) as duas empresas de TESTE do pedido agendado, das avaliações e da fidelidade, pelo
 * portal (como o operador faria): uma pizzaria e uma hamburgueria. Tira o modo teste e gera uma sessão de
 * administrador de 12 h em cada uma (para abrir a gestão no navegador: document.cookie = "pp_sess=...").
 *
 *   node testes/prepara-f3.js            (servidor ligado: PORT do .env ou 5180)
 *
 * Empresas: teste-f3-pizza e teste-f3-burger. Nunca mexe em outra.
 */
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
try { for (const l of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { /* sem .env */ }
const { Client } = require(path.join(RAIZ, 'node_modules', 'pg'));
const PORTA = +process.env.PORT || 5180;
const BASE = process.env.DATABASE_URL || 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD || '') + '@127.0.0.1:5433/pizzaria';
const comBanco = (u, b) => u.replace(/\/[^/?]*(\?|$)/, '/' + b + '$1');
const EMPRESAS = [{ slug: 'teste-f3-pizza', nome: 'Teste F3 Pizzaria', tipo: 'pizzaria' }, { slug: 'teste-f3-burger', nome: 'Teste F3 Burger', tipo: 'hamburgueria' }];

function req(host, metodo, caminho, corpo, cookie) {
  return new Promise((resolve, reject) => {
    const dados = corpo === undefined ? null : Buffer.from(JSON.stringify(corpo));
    const r = http.request({ host: '127.0.0.1', port: PORTA, path: caminho, method: metodo, headers: Object.assign({ Host: host + ':' + PORTA, Origin: 'http://' + host + ':' + PORTA }, dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {}, cookie ? { Cookie: cookie } : {}) }, (res) => {
      const partes = [];
      res.on('data', (d) => partes.push(d));
      res.on('end', () => { const t = Buffer.concat(partes).toString(); let j = null; try { j = JSON.parse(t); } catch (e) { /* html */ } resolve({ status: res.statusCode, json: j }); });
    });
    r.on('error', reject);
    if (dados) r.write(dados);
    r.end();
  });
}

async function prepara() {
  const ctl = new Client({ connectionString: comBanco(BASE, 'saas') });
  await ctl.connect();
  const saida = [];
  try {
    for (const e of EMPRESAS) {
      let emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [e.slug])).rows[0];
      if (!emp) {
        const op = (await ctl.query("SELECT id FROM operadores WHERE papel = 'admin' AND ativo ORDER BY id LIMIT 1")).rows[0];
        if (!op) throw new Error('nenhum operador administrador no portal');
        const t = crypto.randomBytes(32).toString('base64url');
        await ctl.query("INSERT INTO sessoes_saas (token_hash, tipo, usuario_id, expira) VALUES ($1, 'op', $2, now() + interval '10 minutes')", [crypto.createHash('sha256').update(t).digest('hex'), op.id]);
        const r = await req('admin.localhost', 'POST', '/api/portal/empresas', { nome: e.nome, slug: e.slug, tipo: e.tipo, telefone: '16999990000', testeDias: 30, obs: 'Frente 3: agendado, avaliações e fidelidade (testes/prepara-f3.js)' }, 'pp_op=' + t);
        await ctl.query('DELETE FROM sessoes_saas WHERE token_hash = $1', [crypto.createHash('sha256').update(t).digest('hex')]);
        if (r.status !== 201) throw new Error('criar ' + e.slug + ': ' + r.status + ' ' + JSON.stringify(r.json));
        emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [e.slug])).rows[0];
      }
      await req(e.slug + '.localhost', 'GET', '/api/status'); // a loja sobe e cria as tabelas
      const db = new Client({ connectionString: emp.banco_url || comBanco(BASE, emp.banco) });
      await db.connect();
      try {
        // loja de verdade (sem modo teste): o site segue o horário de funcionamento
        const loja = (await db.query("SELECT valor FROM config WHERE chave = 'loja'")).rows[0];
        await db.query("INSERT INTO config (chave, valor) VALUES ('loja', $1::jsonb) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor", [JSON.stringify(Object.assign({}, loja && loja.valor, { modoTeste: false }))]);
        const admin = (await db.query('SELECT * FROM equipe WHERE admin AND ativo ORDER BY id LIMIT 1')).rows[0];
        const t = crypto.randomBytes(32).toString('base64url');
        await db.query("INSERT INTO sessoes (token, usuario, nome, admin, expira) VALUES ($1, $2, $3, true, now() + interval '12 hours')", [t, String(admin.id), admin.nome || 'Admin']);
        saida.push({ empresa: e.slug, tipo: emp.tipo, site: 'http://' + e.slug + '.localhost:' + PORTA, gestao: 'http://' + e.slug + '.localhost:' + PORTA + '/gestao', cookieAdmin: 'pp_sess=' + t });
      } finally { await db.end(); }
    }
  } finally { await ctl.end(); }
  return saida;
}
module.exports = { prepara, EMPRESAS };
if (require.main === module) prepara().then((s) => console.log(JSON.stringify(s, null, 2))).catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
