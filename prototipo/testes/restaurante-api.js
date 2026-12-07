'use strict';
/*
 * Teste de ponta a ponta do tipo RESTAURANTE, contra o servidor rodando (PORT=5185 node server.js):
 *   1. portal: cria a empresa teste-f5-rest como restaurante (ou reaproveita, se já existe) e confere os tipos;
 *   2. site: a página do restaurante, o cardápio público e os 20 templates;
 *   3. gestão: lê e publica o cardápio (modelo com um preço mudado), recusa cardápio quebrado;
 *   4. pedido do site com variação e grupos de opções; pedido com preço adulterado vale a conta do servidor;
 *      a gestão vê os itens com o detalhe (o que o quadro, a comanda e a impressão mostram);
 *   5. módulos: Salão liberado, Rodízio recusado;
 *   6. troca de tipo: teste-f5-troca vai de pizzaria para restaurante e volta;
 *   7. vitrine: o portal oferece a empresa restaurante.
 *
 *   PORT=5185 node testes/restaurante-api.js
 *
 * Nunca mexe em pereira nem em teste-video-*. Sessões de teste entram direto no banco e são apagadas no fim.
 */
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
try { for (const l of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { /* sem .env */ }
const { Client } = require(path.join(RAIZ, 'node_modules', 'pg'));
const PORTA = +process.env.PORT || 5185;
const BASE = process.env.DATABASE_URL || 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD || '') + '@127.0.0.1:5433/pizzaria';
const comBanco = (u, b) => u.replace(/\/[^/?]*(\?|$)/, '/' + b + '$1');
const SLUG = 'teste-f5-rest', SLUG_TROCA = 'teste-f5-troca';
const hash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

let falhas = 0, passos = 0;
const ok = (cond, msg, extra) => { passos++; if (cond) console.log('  ✓ ' + msg); else { falhas++; console.log('  ✗ ' + msg + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 500) : '')); } };

function req(host, metodo, caminho, corpo, cookie) {
  return new Promise((resolve, reject) => {
    const dados = corpo === undefined ? null : Buffer.from(JSON.stringify(corpo));
    const h = { Host: host + ':' + PORTA, Origin: 'http://' + host + ':' + PORTA };
    if (dados) Object.assign(h, { 'Content-Type': 'application/json', 'Content-Length': dados.length });
    if (cookie) h.Cookie = cookie;
    const r = http.request({ host: '127.0.0.1', port: PORTA, path: caminho, method: metodo, headers: h }, (res) => {
      const partes = [];
      res.on('data', (d) => partes.push(d));
      res.on('end', () => { const t = Buffer.concat(partes).toString(); let j = null; try { j = JSON.parse(t); } catch (e) { /* html */ } resolve({ status: res.statusCode, json: j, texto: t }); });
    });
    r.on('error', reject);
    if (dados) r.write(dados);
    r.end();
  });
}
const portal = (m, c, b, ck) => req('admin.localhost', m, c, b, ck);
const loja = (slug) => (m, c, b, ck) => req(slug + '.localhost', m, c, b, ck);
const token = () => crypto.randomBytes(12).toString('hex');
const codigo = () => '#F' + crypto.randomBytes(2).toString('hex').toUpperCase();

(async () => {
  const ctl = new Client({ connectionString: comBanco(BASE, 'saas') });
  await ctl.connect();
  const op = (await ctl.query("SELECT * FROM operadores WHERE papel = 'admin' AND ativo ORDER BY id LIMIT 1")).rows[0];
  const tOp = crypto.randomBytes(32).toString('base64url');
  await ctl.query("INSERT INTO sessoes_saas (token_hash, tipo, usuario_id, expira) VALUES ($1, 'op', $2, now() + interval '1 hour')", [hash(tOp), op.id]);
  const OP = 'pp_op=' + tOp;
  try {
    console.log('1. Portal: empresa restaurante');
    let emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [SLUG])).rows[0];
    if (!emp) {
      const r = await portal('POST', '/api/portal/empresas', { nome: 'Teste F5 Restaurante', slug: SLUG, tipo: 'restaurante', telefone: '11988887777', adminLogin: 'admin', testeDias: 30 }, OP);
      ok(r.status === 201 && r.json.empresa.tipo === 'restaurante', 'cria a empresa como restaurante', r.json);
      emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [SLUG])).rows[0];
    } else console.log('  (já existia: reaproveitada)');
    ok(emp && emp.tipo === 'restaurante', 'empresa gravada com tipo restaurante', emp && emp.tipo);
    let r = await portal('GET', '/api/portal/empresas', undefined, OP);
    ok(r.status === 200 && r.json.empresas.some((e) => e.slug === SLUG && e.tipo === 'restaurante'), 'portal lista a empresa como restaurante');

    console.log('\n2. Site');
    const L = loja(SLUG);
    r = await L('GET', '/');
    ok(r.status === 200 && r.texto.includes('pp-restaurante-css') && !r.texto.includes('heroSeloT">Lanches montados'), 'página do restaurante (sem textos de lanche)', r.status);
    ok(/"tipo":"restaurante"/.test(r.texto), 'a página leva o cardápio do restaurante');
    r = await L('GET', '/api/cardapio/publico');
    ok(r.status === 200 && r.json.dados.tipo === 'restaurante' && r.json.dados.grupos.length > 5, 'cardápio público com grupos de opções');
    const temas = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dist', 'temas', 'catalogo.json'), 'utf8')).temas || [];
    ok(temas.length >= 20, '20 templates no catálogo', temas.length);

    console.log('\n3. Gestão: cardápio');
    const db = new Client({ connectionString: emp.banco_url || comBanco(BASE, emp.banco) });
    await db.connect();
    const admin = (await db.query('SELECT * FROM equipe WHERE admin AND ativo ORDER BY id LIMIT 1')).rows[0];
    const tAdm = crypto.randomBytes(32).toString('base64url');
    await db.query("INSERT INTO sessoes (token, usuario, nome, admin, expira) VALUES ($1, $2, 'Teste F5', true, now() + interval '1 hour')", [tAdm, String(admin.id)]);
    const A = 'pp_sess=' + tAdm;
    try {
      r = await L('GET', '/gestao', undefined, A);
      ok(r.status === 200 && r.texto.includes('paginaCardapioRestaurante') && r.texto.includes('MODELO_RESTAURANTE'), 'gestão leva o editor do restaurante');
      r = await L('GET', '/api/cardapio', undefined, A);
      ok(r.status === 200 && r.json.dados.tipo === 'restaurante', 'gestão lê o cardápio do restaurante');
      const D = r.json.dados;
      const marmita = D.produtos.find((p) => p.id === 'marmita');
      marmita.variacoes.find((v) => v.id === 'p').preco = 19.5; // preço novo, para ver a conferência usar o publicado
      D.config.modoTeste = false;
      D.config.statusManual = 'aberto'; // aberta a qualquer hora (o teste do salão roda depois deste, em qualquer horário)
      r = await L('PUT', '/api/cardapio', { versao: r.json.versao, dados: D }, A);
      ok(r.status === 200 && r.json.versao > 0, 'publica o cardápio pela gestão', r.json);
      const quebrado = JSON.parse(JSON.stringify(D)); quebrado.grupos[0].min = 5;
      const r2 = await L('PUT', '/api/cardapio', { versao: r.json.versao, dados: quebrado }, A);
      ok(r2.status >= 400, 'recusa publicar grupo com mínimo maior que o máximo', r2.status);

      console.log('\n4. Pedido com grupos de opções');
      const itens = [
        { tipo: 'produto', qtd: 2, nome: 'Marmita', detalhe: 'Pequena · Picanha · Arroz · Fritas', obs: 'sem cebola', valor: 2 * (19.5 + 7 + 3), produtoId: 'marmita', variacaoId: 'p', opcoes: [{ grupoId: 'g-proteina', id: 'picanha', qtd: 1 }, { grupoId: 'g-acomp', id: 'arroz', qtd: 1 }, { grupoId: 'g-acomp', id: 'fritas', qtd: 1 }] },
        { tipo: 'produto', qtd: 1, nome: 'Açaí no copo', detalhe: '500 ml · Granola · 2x Morango', obs: '', valor: 22.9 + 6, produtoId: 'acai-copo', variacaoId: '500', opcoes: [{ grupoId: 'g-acai-gratis', id: 'granola', qtd: 1 }, { grupoId: 'g-acai-pagos', id: 'morango', qtd: 2 }] },
        { tipo: 'produto', qtd: 1, nome: 'Água', detalhe: 'Sem gás', obs: '', valor: 4, produtoId: 'agua', variacaoId: 'sem', opcoes: [] }
      ];
      const sub = Math.round(itens.reduce((t, i) => t + i.valor, 0) * 100) / 100;
      const ped = { token: token(), codigo: codigo(), modo: 'retirada', cliente: { nome: 'Cliente Teste F5', fone: '11977776666' }, itens, subtotal: sub, desconto: 0, taxa: 0, total: sub, pagamento: { forma: 'pix' }, promocoes: [] };
      r = await L('POST', '/api/pedidos', ped);
      ok(r.status === 200 || r.status === 201, 'pedido do site aceito', r.json);
      r = await L('GET', '/api/pedidos', undefined, A);
      let p = r.json && r.json.pedidos.find((x) => x.codigo === ped.codigo);
      ok(p && !p.conferencia && Math.abs(p.total - sub) < 0.01, 'preço confere (sem aviso), total ' + sub, p && { total: p.total, conferencia: p.conferencia });
      ok(p && p.itens[0].tipo === 'produto' && p.itens[0].detalhe.includes('Picanha') && p.itens[0].opcoes.length === 3, 'gestão vê o item com detalhe e opções (quadro, comanda e impressão)', p && p.itens[0]);
      // adulterado: picanha de graça e sem acompanhamento suficiente
      const fraude = JSON.parse(JSON.stringify(ped)); fraude.token = token(); fraude.codigo = codigo();
      fraude.itens = [{ tipo: 'produto', qtd: 1, nome: 'Marmita', detalhe: 'Pequena · Picanha', obs: '', valor: 19.5, produtoId: 'marmita', variacaoId: 'p', opcoes: [{ grupoId: 'g-proteina', id: 'picanha', qtd: 1 }, { grupoId: 'g-acomp', id: 'arroz', qtd: 1 }] }];
      fraude.subtotal = fraude.total = 19.5;
      r = await L('POST', '/api/pedidos', fraude);
      ok(r.status === 200 || r.status === 201, 'pedido adulterado entra (com aviso)', r.status);
      r = await L('GET', '/api/pedidos', undefined, A);
      p = r.json.pedidos.find((x) => x.codigo === fraude.codigo);
      ok(p && p.conferencia && p.conferencia.valeOServidor && Math.abs(p.total - 26.5) < 0.01, 'vale a conta do servidor (R$ 26,50) e a gestão vê os motivos', p && p.conferencia);
      ok(p && p.conferencia.motivos.some((m) => /Faltou escolher/.test(m)), 'aviso do mínimo de acompanhamentos', p && p.conferencia.motivos);

      console.log('\n5. Módulos');
      r = await L('POST', '/api/assinatura/adicionais/salao', { obs: 'teste f5' }, A);
      ok(r.status === 200 || (r.json && /já/.test(r.json.erro || '')), 'Salão liberado para restaurante', r.json);
      r = await L('POST', '/api/assinatura/adicionais/rodizio', {}, A);
      ok(r.status >= 400, 'Rodízio recusado para restaurante', r.status);
    } finally {
      await db.query('DELETE FROM sessoes WHERE token = $1', [tAdm]).catch(() => {});
      await db.end();
    }

    console.log('\n6. Troca de tipo');
    let tr = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [SLUG_TROCA])).rows[0];
    if (!tr) {
      r = await portal('POST', '/api/portal/empresas', { nome: 'Teste F5 Troca', slug: SLUG_TROCA, tipo: 'pizzaria', telefone: '11966665555' }, OP);
      ok(r.status === 201, 'cria empresa de pizzaria para trocar', r.json);
      tr = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [SLUG_TROCA])).rows[0];
    }
    if (tr.tipo !== 'pizzaria') await portal('POST', '/api/portal/empresas/' + tr.id + '/tipo', { tipo: 'pizzaria' }, OP);
    r = await portal('POST', '/api/portal/empresas/' + tr.id + '/tipo', { tipo: 'restaurante' }, OP);
    ok(r.status === 200 && r.json.empresa.tipo === 'restaurante', 'pizzaria vira restaurante', r.json);
    r = await loja(SLUG_TROCA)('GET', '/api/cardapio/publico');
    ok(r.status === 200 && r.json.dados.tipo === 'restaurante' && r.json.dados.config.whatsapp === '11966665555', 'cardápio vira o modelo de restaurante, com o WhatsApp da loja', r.json && r.json.dados && r.json.dados.config);
    r = await portal('POST', '/api/portal/empresas/' + tr.id + '/tipo', { tipo: 'pizzaria' }, OP);
    ok(r.status === 200 && r.json.empresa.tipo === 'pizzaria', 'e volta a pizzaria', r.json);
    r = await loja(SLUG_TROCA)('GET', '/api/cardapio/publico');
    ok(r.status === 200 && !r.json.dados.tipo || r.json.dados.tipo === 'pizzaria', 'cardápio de pizzaria de novo');

    console.log('\n7. Vitrine');
    r = await portal('GET', '/api/portal/vitrine', undefined, OP);
    ok(r.status === 200 && r.json.opcoes && Array.isArray(r.json.opcoes.restaurante) && r.json.opcoes.restaurante.some((e) => +e.id === +emp.id), 'vitrine oferece a empresa restaurante', r.json && r.json.opcoes && { restaurante: r.json.opcoes.restaurante, emp: emp.id });
  } finally {
    await ctl.query('DELETE FROM sessoes_saas WHERE token_hash = $1', [hash(tOp)]).catch(() => {});
    await ctl.end();
  }
  console.log('\n' + (falhas ? '✗ ' + falhas + ' de ' + passos + ' falharam' : '✓ ' + passos + ' conferências ok'));
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
