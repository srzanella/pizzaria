'use strict';
/*
 * "Sabores mais pedidos" do montador (loja.js → pp-data.maisPedidos), contra o servidor rodando:
 *   node testes/mais-pedidos.js poe [empresa]     grava 12 pedidos de teste (pizzas de 3 sabores) na empresa
 *   (reinicie o servidor: o ranking é refeito no máximo a cada hora)
 *   node testes/mais-pedidos.js confere [empresa] confere a ordem no pp-data da página e apaga os pedidos de teste
 * Padrão: teste-f1-pizza (nunca a pereira).
 */
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
try { for (const l of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { /* sem .env */ }
const { Client } = require(path.join(RAIZ, 'node_modules', 'pg'));
const [ACAO = 'poe', SLUG = 'teste-f1-pizza'] = process.argv.slice(2);
if (SLUG === 'pereira') { console.error('Não use a empresa de produção.'); process.exit(1); }
const PORTA = +process.env.PORT || 5180;
const BASE = process.env.DATABASE_URL || 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD || '') + '@127.0.0.1:5433/pizzaria';
const comBanco = (u, b) => u.replace(/\/[^/?]*(\?|$)/, '/' + b + '$1');
const pagina = () => new Promise((ok, falha) => http.get({ host: '127.0.0.1', port: PORTA, path: '/', headers: { Host: SLUG + '.localhost:' + PORTA } }, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => ok(b)); }).on('error', falha));

(async () => {
  const ctl = new Client({ connectionString: comBanco(BASE, 'saas') });
  await ctl.connect();
  const emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [SLUG])).rows[0];
  await ctl.end();
  if (!emp) throw new Error('empresa ' + SLUG + ' não existe');
  const db = new Client({ connectionString: emp.banco_url || comBanco(BASE, emp.banco) });
  await db.connect();
  if (ACAO === 'poe') {
    // portuguesa 6 pizzas, calabresa 4 + meia, mussarela meia: a ordem esperada é portuguesa, calabresa, mussarela
    const itens = [[['portuguesa'], 6], [['calabresa-especial'], 4], [['calabresa-especial', 'mussarela'], 1]];
    let n = 0;
    for (const [sabores, qtd] of itens) for (let i = 0; i < qtd; i++) {
      const dados = { itens: [{ tipo: 'pizza', qtd: 1, sabores, tamanho: 'grande' }], teste: 'mais-pedidos' };
      await db.query("INSERT INTO pedidos (token, codigo, dia, criado_em, atualizado_em, canal, status, modo, total, cliente_chave, dados) VALUES ($1, '#MP', current_date, now(), now(), 'site', 'concluido', 'retirada', 50, 'teste-mais-pedidos', $2::jsonb)", [crypto.randomBytes(12).toString('hex'), JSON.stringify(dados)]);
      n++;
    }
    console.log(n + ' pedidos de teste gravados. Reinicie o servidor e rode: node testes/mais-pedidos.js confere ' + SLUG);
  } else {
    await pagina(); // a primeira visita dispara o ranking
    await new Promise((r) => setTimeout(r, 800));
    const html = await pagina();
    const m = html.match(/<script type="application\/json" id="pp-data">([\s\S]*?)<\/script>/);
    const lista = m ? JSON.parse(m[1]).maisPedidos : null;
    const ok = Array.isArray(lista) && lista[0] === 'portuguesa' && lista[1] === 'calabresa-especial' && lista[2] === 'mussarela';
    console.log((ok ? '✓' : '✗') + ' maisPedidos = ' + JSON.stringify(lista));
    const r = await db.query("DELETE FROM pedidos WHERE cliente_chave = 'teste-mais-pedidos'");
    console.log(r.rowCount + ' pedidos de teste apagados');
    if (!ok) process.exitCode = 1;
  }
  await db.end();
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
