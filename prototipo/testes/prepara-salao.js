'use strict';
/*
 * Deixa uma empresa de TESTE pronta para ver as telas do Salão no navegador (desenvolvimento):
 *   node testes/prepara-salao.js [empresa]          (padrão: teste; nunca a de produção)
 *
 * Liga o Salão e o Rodízio (teste de 30 dias), grava a configuração (taxa 10%, rodízio R$ 79,90), cria 8 mesas se
 * não houver, e cria sessões de 12 h: uma de administrador e uma de garçom (usuário "garcom-demo"). Mostra os
 * endereços e os cookies para colar no navegador (document.cookie = "pp_sess=...").
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
try { for (const l of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { /* sem .env */ }
const { Client } = require(path.join(RAIZ, 'node_modules', 'pg'));
const SLUG = process.argv[2] || 'teste';
if (SLUG === 'pereira') { console.error('Não use a empresa de produção.'); process.exit(1); }
const PORTA = +process.env.PORT || 5180;
const BASE = process.env.DATABASE_URL || 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD || '') + '@127.0.0.1:5433/pizzaria';
const comBanco = (u, b) => u.replace(/\/[^/?]*(\?|$)/, '/' + b + '$1');
const token = () => crypto.randomBytes(9).toString('base64url');

(async () => {
  const ctl = new Client({ connectionString: comBanco(BASE, 'saas') });
  await ctl.connect();
  const emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [SLUG])).rows[0];
  if (!emp) throw new Error('empresa ' + SLUG + ' não existe');
  // a loja sobe (e cria as tabelas) no primeiro acesso
  await fetch('http://127.0.0.1:' + PORTA + '/api/status', { headers: { Host: SLUG + '.localhost:' + PORTA } }).catch(() => {});
  const codigos = emp.tipo === 'pizzaria' ? ['salao', 'rodizio'] : ['salao'];
  for (const c of codigos) {
    await ctl.query(`INSERT INTO empresa_adicionais (empresa_id, codigo, situacao, faixa, teste_ate, teve_teste, pedido_em, pedido_por)
      VALUES ($1, $2, 'teste', 1, (now() + interval '30 days')::date, true, now(), 'prepara-salao.js')
      ON CONFLICT (empresa_id, codigo) DO UPDATE SET situacao = 'teste', teste_ate = (now() + interval '30 days')::date`, [emp.id, c]);
  }
  await ctl.query("SELECT pg_notify('saas_eventos', '{\"k\":\"empresas\"}')");
  const db = new Client({ connectionString: emp.banco_url || comBanco(BASE, emp.banco) });
  await db.connect();
  const cfg = { taxaPct: 10, pinTablet: crypto.createHash('sha256').update('pin:1234').digest('hex'), rodizio: { maxPendentes: 2, corteAlmoco: '16:00', precos: [{ dias: [1, 2, 3, 4], turno: 'todos', valor: 69.9 }, { dias: [0, 5, 6], turno: 'todos', valor: 79.9 }], criancas: [{ ate: 5, pct: 0 }, { ate: 10, pct: 50 }], sabores: [] } };
  await db.query("INSERT INTO config (chave, valor) VALUES ('salao', $1::jsonb) ON CONFLICT (chave) DO NOTHING", [JSON.stringify(cfg)]);
  if (!(await db.query('SELECT 1 FROM mesas WHERE ativo LIMIT 1')).rowCount) {
    for (let i = 1; i <= 8; i++) await db.query('INSERT INTO mesas (numero, area, lugares, token, ordem) VALUES ($1, $2, $3, $4, $5)', [String(i), i <= 5 ? 'Salão' : 'Varanda', i % 3 === 0 ? 6 : 4, token(), i]);
  }
  const admin = (await db.query('SELECT * FROM equipe WHERE admin AND ativo ORDER BY id LIMIT 1')).rows[0];
  let gar = (await db.query("SELECT * FROM equipe WHERE login = 'garcom-demo'")).rows[0];
  if (!gar) gar = (await db.query("INSERT INTO equipe (login, nome, admin, senha_hash, papel) VALUES ('garcom-demo', 'Carlos (garçom)', false, 'sem-senha', 'garcom') RETURNING *")).rows[0];
  const tA = crypto.randomBytes(32).toString('base64url'), tG = crypto.randomBytes(32).toString('base64url');
  await db.query("INSERT INTO sessoes (token, usuario, nome, admin, expira) VALUES ($1, $2, $3, true, now() + interval '12 hours')", [tA, String(admin.id), admin.nome]);
  await db.query("INSERT INTO sessoes (token, usuario, nome, admin, expira, papel) VALUES ($1, $2, $3, false, now() + interval '12 hours', 'garcom')", [tG, String(gar.id), gar.nome]);
  const mesas = (await db.query('SELECT numero, token FROM mesas WHERE ativo ORDER BY ordem, id LIMIT 3')).rows;
  const u = 'http://' + SLUG + '.localhost:' + PORTA;
  console.log(JSON.stringify({
    empresa: SLUG, tipo: emp.tipo, gestao: u + '/gestao', garcom: u + '/garcom', tablet: u + '/tablet', pinTablet: '1234',
    mesas: mesas.map((m) => ({ numero: m.numero, url: u + '/m/' + m.token })),
    cookieAdmin: 'pp_sess=' + tA, cookieGarcom: 'pp_sess=' + tG
  }, null, 2));
  await db.end(); await ctl.end();
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
