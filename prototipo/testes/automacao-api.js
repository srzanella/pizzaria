'use strict';
/*
 * Teste de ponta a ponta da Automação (Frente 4): pagamento online na conta Mercado Pago da loja (pagamentos.js), aviso
 * automático de status pelo WhatsApp (whatsapp.js) e a cobrança do SaaS pelo Mercado Pago (saas.js, mercadopago.js),
 * tudo contra APIs SIMULADAS que este script sobe (nunca as de verdade).
 *
 *   1. ligue o servidor apontando para as APIs simuladas:
 *        PORT=5184 MP_API_URL=http://127.0.0.1:5194 WHATSAPP_API_URL=http://127.0.0.1:5195 WHATSAPP_ESPERA_MS=200 node server.js
 *   2. node testes/automacao-api.js            (cria, se faltar, as empresas teste-f4-pizza e teste-f4-lanche)
 *
 *   node testes/automacao-api.js --simulados   só sobe as duas APIs simuladas e fica rodando, para testar no navegador:
 *        o Pix gerado é aprovado sozinho depois de 10 s (o simulado chama o webhook da loja com a assinatura certa).
 *
 * Variáveis: PORT (5184), MP_SIMULADO (5194), ZAP_SIMULADO (5195). Nunca mexe na Pereira nem nas teste-video-*.
 * A configuração do Mercado Pago do SaaS (banco de controle) é trocada por alguns segundos e devolvida como estava.
 */
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
try { for (const l of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { /* sem .env */ }
const { Client } = require(path.join(RAIZ, 'node_modules', 'pg'));
const MP = require(path.join(RAIZ, 'mercadopago.js'));
const PORTA = +process.env.PORT || 5184;
const PORTA_MP = +process.env.MP_SIMULADO || 5194, PORTA_ZAP = +process.env.ZAP_SIMULADO || 5195;
const BASE = process.env.DATABASE_URL || 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD || '') + '@127.0.0.1:5433/pizzaria';
const comBanco = (u, b) => u.replace(/\/[^/?]*(\?|$)/, '/' + b + '$1');
const SEGREDO_MP = 'segredo-webhook-teste-f4', TOKEN_MP = 'TEST-' + 'f4teste0123456789abcdef'.repeat(2);
const APP_SECRET = 'abcdef0123456789abcdef0123456789', TOKEN_ZAP = 'EAAGteste' + 'f4'.repeat(20), PHONE_ID = '1098765432';
const EMPRESAS = [{ slug: 'teste-f4-pizza', nome: 'Teste F4 Pizzaria', tipo: 'pizzaria' }, { slug: 'teste-f4-lanche', nome: 'Teste F4 Lanches', tipo: 'hamburgueria' }];

let falhas = 0, passos = 0;
const ok = (cond, msg, extra) => { passos++; if (cond) console.log('  ✓ ' + msg); else { falhas++; console.log('  ✗ ' + msg + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 500) : '')); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function ate(fn, ms = 8000) { const fim = Date.now() + ms; let v; while (Date.now() < fim) { v = await fn(); if (v) return v; await espera(150); } return v; }

function req(host, metodo, caminho, corpo, extra) {
  return new Promise((resolve, reject) => {
    const dados = corpo === undefined ? null : Buffer.isBuffer(corpo) ? corpo : Buffer.from(JSON.stringify(corpo));
    const r = http.request({ host: '127.0.0.1', port: PORTA, path: caminho, method: metodo, headers: Object.assign({ Host: host + ':' + PORTA, Origin: 'http://' + host + ':' + PORTA }, dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {}, extra || {}) }, (res) => {
      const partes = [];
      res.on('data', (d) => partes.push(d));
      res.on('end', () => { const t = Buffer.concat(partes).toString(); let j = null; try { j = JSON.parse(t); } catch (e) { /* html */ } resolve({ status: res.statusCode, json: j, texto: t, headers: res.headers }); });
    });
    r.on('error', reject);
    if (dados) r.write(dados);
    r.end();
  });
}

/* ======================= APIs simuladas ======================= */
const SIM = { mp: [], zap: [], pagamentos: new Map(), n: 1e6 + Math.floor(Math.random() * 9e8), zapFalha: false, autoAprova: false };
function lerJson(rq) { return new Promise((ok2) => { const p = []; rq.on('data', (d) => p.push(d)); rq.on('end', () => { try { ok2(JSON.parse(Buffer.concat(p).toString() || '{}')); } catch (e) { ok2({}); } }); }); }
const responde = (rs, st, j) => { rs.writeHead(st, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify(j)); };
function sobeMp() {
  return new Promise((ok2) => {
    const s = http.createServer(async (rq, rs) => {
      const corpo = rq.method === 'POST' ? await lerJson(rq) : null;
      const auth = String(rq.headers.authorization || '');
      SIM.mp.push({ met: rq.method, url: rq.url, corpo, auth, idem: rq.headers['x-idempotency-key'] });
      if (!/^Bearer (TEST|APP_USR)-/.test(auth)) return responde(rs, 401, { message: 'invalid access token' });
      if (rq.url === '/users/me') return responde(rs, 200, { id: 99001, nickname: 'LOJA_SIMULADA', email: 'loja@simulado.test' });
      if (rq.url === '/checkout/preferences' && rq.method === 'POST') { const id = 'pref-' + (++SIM.n); return responde(rs, 201, { id, init_point: 'https://mp.simulado/checkout/' + id }); }
      if (rq.url === '/v1/payments' && rq.method === 'POST') {
        const id = ++SIM.n;
        const pg = { id, status: 'pending', status_detail: 'pending_waiting_transfer', transaction_amount: corpo.transaction_amount, payment_method_id: 'pix', payment_type_id: 'bank_transfer', external_reference: corpo.external_reference, payer: corpo.payer, date_created: new Date().toISOString() };
        SIM.pagamentos.set(String(id), pg);
        if (SIM.autoAprova) setTimeout(() => aprovaEAvisa(String(id), corpo.notification_url).catch((e) => console.error('simulado:', e.message)), 10000);
        return responde(rs, 201, Object.assign({}, pg, { point_of_interaction: { transaction_data: { qr_code: '00020126580014br.gov.bcb.pix0136simulado-' + id + '5204000053039865802BR6304ABCD', qr_code_base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', ticket_url: 'https://mp.simulado/pix/' + id } } }));
      }
      const m = rq.url.match(/^\/v1\/payments\/(\d+)$/);
      if (m && rq.method === 'GET') { const pg = SIM.pagamentos.get(m[1]); return pg ? responde(rs, 200, pg) : responde(rs, 404, { message: 'not found' }); }
      responde(rs, 404, { message: 'rota simulada não existe' });
    });
    s.listen(PORTA_MP, '127.0.0.1', () => ok2(s));
  });
}
function sobeZap() {
  return new Promise((ok2) => {
    const s = http.createServer(async (rq, rs) => {
      const corpo = rq.method === 'POST' ? await lerJson(rq) : null;
      SIM.zap.push({ met: rq.method, url: rq.url, corpo, auth: rq.headers.authorization });
      if (!/^\/v\d+\.\d\/\d+\/messages$/.test(rq.url)) return responde(rs, 404, { error: { message: 'rota simulada não existe' } });
      if (SIM.zapFalha) return responde(rs, 500, { error: { message: 'falha simulada da Meta', code: 131000 } });
      responde(rs, 200, { messaging_product: 'whatsapp', contacts: [{ input: corpo.to, wa_id: corpo.to }], messages: [{ id: 'wamid.SIM' + (++SIM.n) }] });
    });
    s.listen(PORTA_ZAP, '127.0.0.1', () => ok2(s));
  });
}
// o Mercado Pago avisa a loja: POST no notification_url com o x-signature calculado com a assinatura secreta
async function avisaMp(host, id, segredo, tipo) {
  const reqId = crypto.randomUUID();
  const sig = segredo === null ? 'ts=1,v1=' + '0'.repeat(64) : MP.assina(segredo || SEGREDO_MP, String(id), reqId);
  return req(host, 'POST', '/api/pagamentos/mp/webhook?data.id=' + id + '&type=' + (tipo || 'payment'), { action: 'payment.updated', type: 'payment', data: { id: String(id) } }, { 'x-signature': sig, 'x-request-id': reqId });
}
async function aprovaEAvisa(id, url) {
  const pg = SIM.pagamentos.get(id);
  if (!pg) return;
  Object.assign(pg, { status: 'approved', status_detail: 'accredited', date_approved: new Date().toISOString() });
  // *.localhost nem sempre resolve no Node: vai direto ao servidor local com o Host da loja
  const u = new URL(url), reqId = crypto.randomUUID();
  const r = await req(u.hostname, 'POST', u.pathname + (u.search ? u.search + '&' : '?') + 'data.id=' + id + '&type=payment', { type: 'payment', data: { id } }, { 'x-signature': MP.assina(SEGREDO_MP, id, reqId), 'x-request-id': reqId });
  console.log('simulado: Pix', id, 'aprovado →', url, r.status);
}
function novoPagamento(o) { const id = String(++SIM.n); SIM.pagamentos.set(id, Object.assign({ id: +id, status: 'approved', status_detail: 'accredited', payment_method_id: 'pix', payment_type_id: 'bank_transfer', date_approved: new Date().toISOString() }, o)); return id; }
const zapAssina = (bruto, segredo) => 'sha256=' + crypto.createHmac('sha256', segredo || APP_SECRET).update(bruto).digest('hex');
async function zapWebhook(host, corpo, segredo) { const b = Buffer.from(JSON.stringify(corpo)); return req(host, 'POST', '/api/whatsapp/webhook', b, { 'X-Hub-Signature-256': zapAssina(b, segredo) }); }

/* ======================= empresas e sessões ======================= */
const ctl = new Client({ connectionString: comBanco(BASE, 'saas') });
const sessoesOp = [];
async function sessaoPortal() {
  const op = (await ctl.query("SELECT id FROM operadores WHERE papel = 'admin' AND ativo ORDER BY id LIMIT 1")).rows[0];
  const t = crypto.randomBytes(32).toString('base64url');
  await ctl.query("INSERT INTO sessoes_saas (token_hash, tipo, usuario_id, expira) VALUES ($1, 'op', $2, now() + interval '30 minutes')", [crypto.createHash('sha256').update(t).digest('hex'), op.id]);
  sessoesOp.push(t);
  return 'pp_op=' + t;
}
async function garanteEmpresa(e, cookieOp) {
  let emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [e.slug])).rows[0];
  if (!emp) {
    const r = await req('admin.localhost', 'POST', '/api/portal/empresas', { nome: e.nome, slug: e.slug, tipo: e.tipo, telefone: '17999990000', responsavel: 'Teste F4', testeDias: 30, endereco: 'Rua do Teste, 100 - Centro - Ribeirão Preto/SP' }, { Cookie: cookieOp });
    if (r.status !== 201) throw new Error('não criou ' + e.slug + ': ' + r.texto.slice(0, 200));
    emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [e.slug])).rows[0];
    console.log('  (empresa ' + e.slug + ' criada)');
  }
  const host = e.slug + '.localhost';
  await req(host, 'GET', '/api/status');
  const db = new Client({ connectionString: emp.banco_url || comBanco(BASE, emp.banco) });
  await db.connect();
  const admin = (await db.query('SELECT * FROM equipe WHERE admin AND ativo ORDER BY id LIMIT 1')).rows[0];
  const t = crypto.randomBytes(32).toString('base64url');
  await db.query("INSERT INTO sessoes (token, usuario, nome, admin, expira) VALUES ($1, $2, 'Teste F4', true, now() + interval '1 hour')", [t, String(admin.id)]);
  await db.query("DELETE FROM limites WHERE chave LIKE 'pedido:%' OR chave LIKE 'pagar:%'"); // o teste faz muitos pedidos seguidos
  return { emp, db, host, A: { Cookie: 'pp_sess=' + t }, sessao: t, tipo: e.tipo };
}
const tok = () => crypto.randomBytes(12).toString('hex');
const cod = () => '#F' + crypto.randomBytes(2).toString('hex').toUpperCase();
async function pedido(L, o) {
  o = o || {};
  const corpo = {
    token: tok(), codigo: cod(), modo: o.modo || 'retirada', cliente: { nome: o.nome || 'Maria Teste', fone: o.fone || '(17) 98888-1234' },
    itens: [{ qtd: 1, tipo: 'item', nome: 'Refrigerante teste', valor: 10 }], subtotal: 10, desconto: 0, taxa: 0, total: 10,
    pagamento: { forma: o.forma || 'online' }, obs: ''
  };
  const r = await req(L.host, 'POST', '/api/pedidos', corpo, o.interno ? L.A : undefined);
  if (r.status !== 201) throw new Error('pedido não entrou: ' + r.status + ' ' + r.texto.slice(0, 200));
  const l = (await L.db.query('SELECT id, total, status, canal, dados FROM pedidos WHERE token = $1', [corpo.token])).rows[0];
  return { token: corpo.token, codigo: corpo.codigo, id: +l.id, total: +l.total, nome: corpo.cliente.nome, fone: corpo.cliente.fone };
}
const dadosDe = async (L, id) => (await L.db.query('SELECT status, dados FROM pedidos WHERE id = $1', [id])).rows[0];

/* ======================= pagamento online ======================= */
async function testaPagamentos(L, completo) {
  console.log('\nPagamento online · ' + L.host + ' (' + L.tipo + ')');
  await L.db.query("DELETE FROM config WHERE chave = 'mercadoPago'"); // começa do zero a cada rodada
  let r = await req(L.host, 'GET', '/api/pagar/info');
  ok(r.status === 200 && r.json.online === false, 'desligado: o site não oferece pagar agora', r.json);
  r = await req(L.host, 'PATCH', '/api/ajustes/pagamentos', { ativo: true, token: 'abc' }, L.A);
  ok(r.status === 400, 'token com cara errada é recusado', r.status);
  r = await req(L.host, 'PATCH', '/api/ajustes/pagamentos', { ativo: true, token: TOKEN_MP, segredo: SEGREDO_MP, pix: true, cartao: true, prazoMin: 15, aoVencer: 'entrega' }, L.A);
  ok(r.status === 200 && r.json.ativo && r.json.temToken && r.json.temSegredo && r.json.teste, 'loja conecta a conta (token de teste)', r.json);
  ok(!r.texto.includes(TOKEN_MP) && !r.texto.includes(SEGREDO_MP), 'a resposta nunca devolve o token nem a assinatura');
  const guardado = (await L.db.query("SELECT valor FROM config WHERE chave = 'mercadoPago'")).rows[0].valor;
  ok(/^v1\./.test(guardado.token) && !JSON.stringify(guardado).includes(TOKEN_MP), 'token cifrado no banco da loja');
  r = await req(L.host, 'POST', '/api/ajustes/pagamentos/testar', {}, L.A);
  ok(r.json && r.json.ok && r.json.conta.apelido === 'LOJA_SIMULADA', 'testar conexão confere a conta na API', r.json);
  r = await req(L.host, 'GET', '/api/pagar/info');
  ok(r.json.online && r.json.pix && r.json.cartao, 'site oferece Pix e cartão', r.json);

  const a = await pedido(L);
  r = await req(L.host, 'GET', '/api/acompanhar/' + a.token);
  ok(r.json.pagamento && r.json.pagamento.estado === 'aguardando' && !r.json.pagamento.pago, 'acompanhamento mostra "aguardando pagamento"', r.json.pagamento);
  SIM.mp.length = 0;
  r = await req(L.host, 'POST', '/api/pagar/' + a.token + '/pix', {});
  const chamadaPix = SIM.mp.find((x) => x.url === '/v1/payments');
  ok(r.status === 200 && r.json.qr && r.json.qr.copia && r.json.qr.imagem, 'Pix gerado com QR e copia-e-cola', r.json);
  ok(chamadaPix && chamadaPix.corpo.transaction_amount === a.total && chamadaPix.corpo.external_reference === 'pedido:' + a.token && /\/api\/pagamentos\/mp\/webhook$/.test(chamadaPix.corpo.notification_url) && chamadaPix.auth === 'Bearer ' + TOKEN_MP, 'Pix criado na conta DA LOJA, com o total do pedido', chamadaPix && chamadaPix.corpo);
  const pixId = chamadaPix && String(SIM.pagamentos.size ? Array.from(SIM.pagamentos.keys()).pop() : '');
  r = await req(L.host, 'POST', '/api/pagar/' + a.token + '/pix', {});
  ok(r.status === 200 && SIM.mp.filter((x) => x.url === '/v1/payments').length === 1, 'pedir o Pix de novo devolve o mesmo QR');
  r = await req(L.host, 'POST', '/api/pagar/' + a.token + '/cartao', {});
  const pref = SIM.mp.find((x) => x.url === '/checkout/preferences');
  ok(r.status === 200 && /^https:\/\/mp\.simulado\/checkout\//.test(r.json.link), 'cartão: link do Checkout Pro', r.json);
  ok(pref && pref.corpo.items[0].unit_price === a.total && pref.corpo.back_urls.success.endsWith('/p/' + a.token) && pref.corpo.external_reference === 'pedido:' + a.token, 'preferência com o valor e a volta pelo link curto', pref && pref.corpo);

  // assinatura inválida
  SIM.pagamentos.get(pixId).status = 'approved';
  SIM.pagamentos.get(pixId).date_approved = new Date().toISOString();
  r = await avisaMp(L.host, pixId, null);
  ok(r.status === 401, 'webhook com assinatura inválida: 401', r.status);
  r = await avisaMp(L.host, pixId, 'outro-segredo');
  ok(r.status === 401, 'webhook assinado com outro segredo: 401', r.status);
  let d = await dadosDe(L, a.id);
  ok(!d.dados.pago, 'pedido continua não pago');
  // valor divergente
  const div = novoPagamento({ transaction_amount: a.total + 5, external_reference: 'pedido:' + a.token });
  r = await avisaMp(L.host, div);
  d = await dadosDe(L, a.id);
  ok(r.status === 200 && r.json.resultado === 'divergente' && !d.dados.pago && d.dados.pagamentoOnline.estado === 'divergente' && /não bate/.test(d.dados.pagamentoOnline.alerta), 'valor divergente: não marca pago e avisa a equipe', d.dados.pagamentoOnline);
  // aprovado
  r = await avisaMp(L.host, pixId);
  d = await dadosDe(L, a.id);
  ok(r.status === 200 && d.dados.pago === true && d.dados.pagamentoOnline.estado === 'pago' && d.dados.pagamentoOnline.metodo === 'pix' && d.dados.pagamentoOnline.mpId === pixId, 'aprovado: pedido pago online (Pix)', d.dados.pagamentoOnline);
  r = await avisaMp(L.host, pixId);
  ok(r.status === 200, 'aviso repetido não quebra nada');
  r = await req(L.host, 'GET', '/api/acompanhar/' + a.token);
  ok(r.json.pagamento && r.json.pagamento.pago && r.json.pagamento.estado === 'pago', 'cliente vê "pagamento confirmado"', r.json.pagamento);
  r = await req(L.host, 'GET', '/api/pagamentos', undefined, L.A);
  ok(r.status === 200 && r.json.pagamentos.some((x) => x.mpId === pixId && x.status === 'approved' && x.confere) && r.json.pagamentos.some((x) => x.mpId === div && !x.confere), 'transações registradas (a divergente marcada)', r.json.pagamentos && r.json.pagamentos.slice(0, 3));
  r = await req(L.host, 'GET', '/api/pedidos/' + a.id, undefined, L.A);
  ok(r.json.pago && r.json.pagamentoOnline.estado === 'pago', 'gestão recebe o pedido como pago online');
  r = await req(L.host, 'POST', '/api/pagar/' + a.token + '/pix', {});
  ok(r.status === 200 && r.json.pago, 'pedido pago não gera outro Pix');
  if (!completo) return;

  // recusado
  const b = await pedido(L);
  const rec = novoPagamento({ status: 'rejected', status_detail: 'cc_rejected_insufficient_amount', payment_method_id: 'visa', payment_type_id: 'credit_card', transaction_amount: b.total, external_reference: 'pedido:' + b.token });
  r = await avisaMp(L.host, rec);
  d = await dadosDe(L, b.id);
  ok(r.status === 200 && !d.dados.pago && d.dados.pagamentoOnline.estado === 'recusado', 'cartão recusado: continua aguardando outra tentativa', d.dados.pagamentoOnline);
  r = await req(L.host, 'POST', '/api/pagar/' + b.token + '/pix', {});
  ok(r.status === 200 && r.json.qr, 'depois de recusado, o cliente tenta com Pix');
  const cartaoOk = novoPagamento({ payment_method_id: 'master', payment_type_id: 'credit_card', transaction_amount: b.total, external_reference: 'pedido:' + b.token });
  await avisaMp(L.host, cartaoOk);
  d = await dadosDe(L, b.id);
  ok(d.dados.pago && d.dados.pagamentoOnline.metodo === 'cartao', 'aprovado no cartão');
  // estorno
  SIM.pagamentos.get(cartaoOk).status = 'refunded';
  await avisaMp(L.host, cartaoOk);
  d = await dadosDe(L, b.id);
  ok(!d.dados.pago && d.dados.pagamentoOnline.estado === 'estornado', 'estorno tira o "pago"', d.dados.pagamentoOnline);

  // prazo: vira "pagar na entrega"
  const c = await pedido(L);
  await L.db.query("UPDATE pedidos SET criado_em = criado_em - interval '40 minutes' WHERE id = $1", [c.id]);
  r = await req(L.host, 'POST', '/api/ajustes/pagamentos/vencer', {}, L.A);
  d = await dadosDe(L, c.id);
  ok(r.json && r.json.vencidos >= 1 && d.dados.pagamentoOnline.estado === 'vencido' && d.status === 'novo', 'sem pagamento no prazo: segue como "pagar na entrega"', { r: r.json, po: d.dados.pagamentoOnline, st: d.status });
  r = await req(L.host, 'POST', '/api/pagar/' + c.token + '/pix', {});
  ok(r.status === 409, 'prazo vencido: não gera mais Pix', r.status);
  r = await req(L.host, 'GET', '/api/acompanhar/' + c.token);
  ok(r.json.pagamento.estado === 'vencido', 'cliente vê "pague na entrega"');
  // prazo: cancela
  await req(L.host, 'PATCH', '/api/ajustes/pagamentos', { aoVencer: 'cancelar' }, L.A);
  const e = await pedido(L);
  await L.db.query("UPDATE pedidos SET criado_em = criado_em - interval '40 minutes' WHERE id = $1", [e.id]);
  await req(L.host, 'POST', '/api/ajustes/pagamentos/vencer', {}, L.A);
  d = await ate(async () => { const x = await dadosDe(L, e.id); return x.status === 'cancelado' ? x : null; }, 4000) || await dadosDe(L, e.id);
  ok(d.status === 'cancelado' && /pagamento online/.test(d.dados.motivo), 'configurado para cancelar: pedido cancelado com o motivo', { st: d.status, motivo: d.dados.motivo });
  // pago depois de cancelado
  const tarde = novoPagamento({ transaction_amount: e.total, external_reference: 'pedido:' + e.token });
  await avisaMp(L.host, tarde);
  d = await dadosDe(L, e.id);
  ok(d.dados.pago && /devolva/.test(d.dados.pagamentoOnline.alerta || ''), 'pagou depois de cancelado: fica pago, com aviso para devolver', d.dados.pagamentoOnline);
  // pedido "na entrega" não é mexido pelo prazo
  const f = await pedido(L, { forma: 'dinheiro' });
  await L.db.query("UPDATE pedidos SET criado_em = criado_em - interval '40 minutes' WHERE id = $1", [f.id]);
  await req(L.host, 'POST', '/api/ajustes/pagamentos/vencer', {}, L.A);
  d = await dadosDe(L, f.id);
  ok(d.status === 'novo' && !d.dados.pagamentoOnline, 'pedido em dinheiro não entra no prazo do online');
  r = await req(L.host, 'GET', '/api/acompanhar/' + f.token);
  ok(r.json.pagamento === undefined, 'acompanhamento de pedido na entrega não tem bloco de pagamento');
  // desligado
  await req(L.host, 'PATCH', '/api/ajustes/pagamentos', { ativo: false, aoVencer: 'entrega' }, L.A);
  const g = await pedido(L);
  r = await req(L.host, 'POST', '/api/pagar/' + g.token + '/pix', {});
  ok(r.status === 409, 'desligado: não cobra pelo site', r.status);
  r = await avisaMp(L.host, pixId);
  ok(r.status === 200 && r.json.ignorado, 'desligado: webhook ignorado', r.json);
  await req(L.host, 'PATCH', '/api/ajustes/pagamentos', { ativo: true }, L.A);
}

/* ======================= WhatsApp ======================= */
async function testaZap(L) {
  console.log('\nAviso automático no WhatsApp · ' + L.host + ' (' + L.tipo + ')');
  await L.db.query("DELETE FROM config WHERE chave = 'whatsappApi'");
  let r = await req(L.host, 'GET', '/api/ajustes/whatsapp', undefined, L.A);
  ok(r.status === 200 && r.json.modo === 'desligado', 'começa desligado', r.json);
  const p0 = await pedido(L, { forma: 'pix' });
  await req(L.host, 'PATCH', '/api/pedidos/' + p0.id, { status: 'preparo' }, L.A);
  await espera(400);
  let d = await dadosDe(L, p0.id);
  ok(!d.dados.avisosZap, 'desligado: nenhum aviso automático (fica o botão manual)');

  r = await req(L.host, 'PATCH', '/api/ajustes/whatsapp', { modo: 'ligado' }, L.A);
  ok(r.status === 400, 'não liga de verdade sem token, ID e App Secret', r.status);
  r = await req(L.host, 'PATCH', '/api/ajustes/whatsapp', { modo: 'simulado', appSecret: APP_SECRET, phoneId: PHONE_ID }, L.A);
  ok(r.status === 200 && r.json.modo === 'simulado' && r.json.verifyToken && r.json.temAppSecret && !r.texto.includes(APP_SECRET), 'modo simulado, com token de verificação gerado', r.json);
  const verify = r.json.verifyToken;
  SIM.zap.length = 0;
  const p1 = await pedido(L, { forma: 'pix' });
  await req(L.host, 'PATCH', '/api/pedidos/' + p1.id, { status: 'preparo' }, L.A);
  d = await ate(async () => { const x = await dadosDe(L, p1.id); return x.dados.avisosZap ? x : null; });
  ok(d && d.dados.avisosZap[0].etapa === 'preparo' && d.dados.avisosZap[0].estado === 'simulado' && SIM.zap.length === 0, 'simulado: registra "avisado" sem chamar a Meta', d && d.dados.avisosZap);

  r = await req(L.host, 'PATCH', '/api/ajustes/whatsapp', { modo: 'ligado', token: TOKEN_ZAP, versao: 'v21.0' }, L.A);
  ok(r.status === 200 && r.json.modo === 'ligado' && r.json.completo && !r.texto.includes(TOKEN_ZAP), 'ligado com as credenciais (simuladas)', r.json);
  const guard = (await L.db.query("SELECT valor FROM config WHERE chave = 'whatsappApi'")).rows[0].valor;
  ok(/^v1\./.test(guard.token) && /^v1\./.test(guard.appSecret), 'token e App Secret cifrados no banco');

  // envio por etapa
  SIM.zap.length = 0;
  const p2 = await pedido(L, { modo: 'entrega', forma: 'dinheiro', nome: 'Joana Silva', fone: '(17) 99777-5544' });
  await req(L.host, 'PATCH', '/api/pedidos/' + p2.id, { status: 'preparo', previsaoMin: 40 }, L.A);
  d = await ate(async () => { const x = await dadosDe(L, p2.id); return (x.dados.avisosZap || []).some((a) => a.etapa === 'preparo') ? x : null; });
  let env = SIM.zap[0];
  const prm = env && env.corpo.template.components[0].parameters.map((x) => x.text);
  ok(env && env.url === '/v21.0/' + PHONE_ID + '/messages' && env.auth === 'Bearer ' + TOKEN_ZAP && env.corpo.to === '5517997775544' && env.corpo.template.name === 'pedido_confirmado' && env.corpo.template.language.code === 'pt_BR', 'confirmado: template pedido_confirmado para o celular do cliente', env);
  ok(prm && prm[0] === 'Joana' && prm[1] === p2.codigo && /^até \d\d:\d\d$/.test(prm[2]), 'variáveis: nome, código e previsão', prm);
  ok(env && env.corpo.template.components[1] && env.corpo.template.components[1].sub_type === 'url' && env.corpo.template.components[1].parameters[0].text === p2.token, 'botão com o token do pedido (/p/<token>)');
  ok(d && d.dados.avisosZap.find((a) => a.etapa === 'preparo').estado === 'enviado', 'cartão marcado "avisado"');
  await req(L.host, 'PATCH', '/api/pedidos/' + p2.id, { status: 'forno' }, L.A);
  await req(L.host, 'PATCH', '/api/pedidos/' + p2.id, { status: 'preparo' }, L.A);
  await req(L.host, 'PATCH', '/api/pedidos/' + p2.id, { status: 'saiu', entregador: 'Carlos' }, L.A);
  d = await ate(async () => { const x = await dadosDe(L, p2.id); return (x.dados.avisosZap || []).some((a) => a.etapa === 'saiu') ? x : null; });
  env = SIM.zap.filter((x) => x.corpo.template.name === 'pedido_saiu_entrega')[0];
  ok(env && env.corpo.template.components[0].parameters[2].text === 'Quem leva é Carlos.', 'saiu: pedido_saiu_entrega com o entregador', env && env.corpo.template.components);
  ok(SIM.zap.filter((x) => x.corpo.template.name === 'pedido_confirmado').length === 1, 'voltar para preparo não manda o mesmo aviso de novo');
  ok(SIM.zap.every((x) => !/forno/.test(x.corpo.template.name)), '"no forno" não avisa (não está nas etapas)');
  const wamid = (await L.db.query("SELECT wamid FROM whatsapp_avisos WHERE pedido_id = $1 AND etapa = 'saiu'", [p2.id])).rows[0].wamid;
  // pronto para retirada e cancelado
  const p3 = await pedido(L, { forma: 'pix' });
  await req(L.host, 'PATCH', '/api/pedidos/' + p3.id, { status: 'pronto' }, L.A);
  await ate(async () => SIM.zap.some((x) => x.corpo.template.name === 'pedido_pronto_retirada'));
  env = SIM.zap.find((x) => x.corpo.template.name === 'pedido_pronto_retirada');
  ok(env && env.corpo.template.components.length === 1, 'pronto: pedido_pronto_retirada (sem botão)', env && env.corpo.template);
  const p4 = await pedido(L, { forma: 'pix' });
  await req(L.host, 'PATCH', '/api/pedidos/' + p4.id, { status: 'cancelado', motivo: '' }, L.A);
  await ate(async () => SIM.zap.some((x) => x.corpo.template.name === 'pedido_cancelado'));
  env = SIM.zap.find((x) => x.corpo.template.name === 'pedido_cancelado');
  ok(env && env.corpo.template.components[0].parameters[2].text === 'não informado', 'cancelado sem motivo: variável nunca vazia', env && env.corpo.template.components);
  // balcão (a equipe lançou): não avisa
  const n0 = SIM.zap.length;
  const pb = await pedido(L, { interno: true, forma: 'dinheiro' });
  await L.db.query("UPDATE pedidos SET canal = 'balcao' WHERE id = $1", [pb.id]);
  await req(L.host, 'PATCH', '/api/pedidos/' + pb.id, { status: 'pronto' }, L.A);
  await espera(500);
  ok(SIM.zap.length === n0, 'pedido de balcão: sem aviso automático (fica o botão)');
  // falha e volta ao manual
  SIM.zapFalha = true;
  const n1 = SIM.zap.length;
  const p5 = await pedido(L, { forma: 'pix' });
  await req(L.host, 'PATCH', '/api/pedidos/' + p5.id, { status: 'preparo' }, L.A);
  d = await ate(async () => { const x = await dadosDe(L, p5.id); return (x.dados.avisosZap || []).some((a) => a.estado === 'falhou') ? x : null; });
  ok(d && SIM.zap.length - n1 === 2 && /falha simulada/.test(d.dados.avisosZap[0].erro), 'Meta falhou: tentou de novo uma vez e marcou "falhou" (o botão manual volta)', d && d.dados.avisosZap);
  SIM.zapFalha = false;

  // webhook
  r = await req(L.host, 'GET', '/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=' + encodeURIComponent(verify) + '&hub.challenge=desafio123');
  ok(r.status === 200 && r.texto === 'desafio123', 'verificação do webhook devolve o challenge');
  r = await req(L.host, 'GET', '/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=x');
  ok(r.status === 403, 'token de verificação errado: 403');
  const statusCorpo = (st) => ({ object: 'whatsapp_business_account', entry: [{ id: '1', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: PHONE_ID }, statuses: [{ id: wamid, status: st, timestamp: String(Math.floor(Date.now() / 1000)), recipient_id: '5517997775544' }] } }] }] });
  r = await zapWebhook(L.host, statusCorpo('read'), 'segredo-errado-00000000');
  ok(r.status === 401, 'webhook com assinatura inválida: 401', r.status);
  r = await req(L.host, 'POST', '/api/whatsapp/webhook', statusCorpo('read'));
  ok(r.status === 401, 'webhook sem assinatura: 401', r.status);
  d = await dadosDe(L, p2.id);
  ok(d.dados.avisosZap.find((a) => a.etapa === 'saiu').estado === 'enviado', 'nada mudou com a assinatura inválida');
  r = await zapWebhook(L.host, statusCorpo('delivered'));
  ok(r.status === 200, 'webhook assinado: 200');
  await zapWebhook(L.host, statusCorpo('read'));
  await zapWebhook(L.host, statusCorpo('delivered')); // chega fora de ordem: não volta atrás
  d = await dadosDe(L, p2.id);
  ok(d.dados.avisosZap.find((a) => a.etapa === 'saiu').estado === 'lido', 'status entregue → lido (sem voltar atrás)', d.dados.avisosZap);
  const p6 = await pedido(L, { forma: 'pix', fone: '(17) 99123-4567' });
  r = await zapWebhook(L.host, { object: 'whatsapp_business_account', entry: [{ changes: [{ value: { metadata: { phone_number_id: PHONE_ID }, messages: [{ from: '5517991234567', id: 'wamid.in1', type: 'text', text: { body: '🍕 NOVO PEDIDO\nPedido ' + p6.codigo + '\n📍 Acompanhe o pedido: http://' + L.host + '/#acompanhar/' + p6.token } }] } }] }] });
  d = await dadosDe(L, p6.id);
  ok(r.status === 200 && d.dados.zapRecebido && d.dados.zapRecebido.de === '…4567', 'mensagem do pedido chegou: "WhatsApp ✓" no cartão', d.dados.zapRecebido);
  const p7 = await pedido(L, { forma: 'pix', fone: '(17) 99555-0001' });
  await zapWebhook(L.host, { entry: [{ changes: [{ value: { metadata: { phone_number_id: PHONE_ID }, messages: [{ from: '5517995550001', id: 'wamid.in2', type: 'text', text: { body: 'Oi, é o pedido ' + p7.codigo } }] } }] }] });
  d = await dadosDe(L, p7.id);
  ok(!!d.dados.zapRecebido, 'só com o código e o mesmo telefone também liga ao pedido');
  // link curto
  r = await req(L.host, 'GET', '/p/' + p2.token);
  ok(r.status === 302 && r.headers.location === '/#acompanhar/' + p2.token, 'link curto /p/<token> leva ao acompanhamento', r.headers.location);
  r = await req(L.host, 'POST', '/api/ajustes/whatsapp/testar', { fone: '17999990000' }, L.A);
  ok(r.json && r.json.ok && r.json.id, 'mensagem de teste da gestão sai pela API', r.json);
  // deixa no simulado para quem abrir a gestão no navegador
  await req(L.host, 'PATCH', '/api/ajustes/whatsapp', { modo: 'simulado' }, L.A);
}

/* ======================= cobrança do SaaS (o que já existia) ======================= */
async function testaSaas(L, cookieOp) {
  console.log('\nCobrança do SaaS pelo Mercado Pago (portal)');
  const antes = (await ctl.query("SELECT valor FROM config WHERE chave = 'mercadopago'")).rows[0];
  const cob = await req('admin.localhost', 'GET', '/api/portal/cobranca', undefined, { Cookie: cookieOp });
  const faturas = [];
  try {
    const c = cob.json.cobranca;
    let r = await req('admin.localhost', 'PUT', '/api/portal/cobranca', Object.assign({}, c, { mercadoPago: { ativo: true, token: TOKEN_MP, segredo: 'segredo-saas-f4' } }), { Cookie: cookieOp });
    ok(r.status === 200 && r.json.mercadoPago.ativo && r.json.mercadoPago.temSegredo, 'portal liga o Mercado Pago do SaaS', r.json && r.json.mercadoPago);
    r = await req('admin.localhost', 'POST', '/api/portal/faturas', { empresaId: L.emp.id, valor: 123.45, vencimento: new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10), descricao: 'Teste F4 (automação)' }, { Cookie: cookieOp });
    const f = r.json && r.json.fatura;
    if (f) faturas.push(f.id);
    ok(r.status === 201 && f, 'fatura avulsa criada', r.json);
    SIM.mp.length = 0;
    r = await req('admin.localhost', 'POST', '/api/portal/faturas/' + f.id + '/link', {}, { Cookie: cookieOp });
    const pr = SIM.mp.find((x) => x.url === '/checkout/preferences');
    ok(r.status === 200 && /mp\.simulado/.test(r.json.link) && pr && pr.corpo.external_reference === 'fatura:' + f.id && /\/_saas\/mp\/webhook$/.test(pr.corpo.notification_url), 'link de pagamento da fatura (Checkout Pro)', pr && pr.corpo);
    const pg = novoPagamento({ transaction_amount: 123.45, external_reference: 'fatura:' + f.id, payment_method_id: 'pix' });
    const reqId = crypto.randomUUID();
    r = await req('admin.localhost', 'POST', '/_saas/mp/webhook?data.id=' + pg + '&type=payment', { type: 'payment', data: { id: pg } }, { 'x-signature': MP.assina('outro', pg, reqId), 'x-request-id': reqId });
    ok(r.status === 401, 'webhook do SaaS com assinatura inválida: 401', r.status);
    r = await req('admin.localhost', 'POST', '/_saas/mp/webhook?data.id=' + pg + '&type=payment', { type: 'payment', data: { id: pg } }, { 'x-signature': MP.assina('segredo-saas-f4', pg, reqId), 'x-request-id': reqId });
    const fx = (await ctl.query('SELECT situacao FROM faturas WHERE id = $1', [f.id])).rows[0];
    ok(r.status === 200 && fx.situacao === 'paga', 'webhook assinado: fatura paga', { st: r.status, fx });
    // valor diferente não dá baixa
    r = await req('admin.localhost', 'POST', '/api/portal/faturas', { empresaId: L.emp.id, valor: 50, vencimento: new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10), descricao: 'Teste F4 (valor diferente)' }, { Cookie: cookieOp });
    const f2 = r.json.fatura; faturas.push(f2.id);
    const pg2 = novoPagamento({ transaction_amount: 49, external_reference: 'fatura:' + f2.id });
    const reqId2 = crypto.randomUUID();
    await req('admin.localhost', 'POST', '/_saas/mp/webhook?data.id=' + pg2 + '&type=payment', {}, { 'x-signature': MP.assina('segredo-saas-f4', pg2, reqId2), 'x-request-id': reqId2 });
    const fx2 = (await ctl.query('SELECT situacao FROM faturas WHERE id = $1', [f2.id])).rows[0];
    ok(fx2.situacao === 'aberta', 'fatura com valor diferente continua aberta');
  } finally {
    if (antes) await ctl.query("UPDATE config SET valor = $1::jsonb WHERE chave = 'mercadopago'", [JSON.stringify(antes.valor)]);
    else await ctl.query("DELETE FROM config WHERE chave = 'mercadopago'");
    if (faturas.length) await ctl.query('DELETE FROM faturas WHERE id = ANY($1)', [faturas]).catch(() => {});
    console.log('  (configuração do Mercado Pago do SaaS devolvida como estava)');
  }
}

/* ======================= páginas ======================= */
async function testaPaginas(L) {
  const r = await req(L.host, 'GET', '/');
  ok(r.status === 200 && r.texto.includes('window.PagarPP') && r.texto.includes('ac-pagar'), 'site (' + L.tipo + ') traz o "Pagar agora"');
  const g = await req(L.host, 'GET', '/gestao');
  ok(g.status === 200 && g.texto.includes('aoReceberAutomacao') && g.texto.includes('kiosk-printing'), 'gestão traz a automação e o guia de impressão');
}

(async () => {
  const sMp = await sobeMp(), sZap = await sobeZap();
  if (process.argv.includes('--simulados')) {
    SIM.autoAprova = true;
    console.log('APIs simuladas: Mercado Pago em http://127.0.0.1:' + PORTA_MP + ' · WhatsApp em http://127.0.0.1:' + PORTA_ZAP + ' (Ctrl+C para parar).');
    console.log('Ligue o servidor com MP_API_URL=http://127.0.0.1:' + PORTA_MP + ' WHATSAPP_API_URL=http://127.0.0.1:' + PORTA_ZAP + '. O Pix é aprovado sozinho em 10 s.');
    setInterval(() => { for (const z of SIM.zap.splice(0)) console.log('simulado WhatsApp:', z.corpo && z.corpo.template && z.corpo.template.name, '→', z.corpo && z.corpo.to); }, 1000);
    return;
  }
  await ctl.connect();
  const L = [];
  try {
    const cookieOp = await sessaoPortal();
    for (const e of EMPRESAS) L.push(await garanteEmpresa(e, cookieOp));
    await testaPagamentos(L[0], true);
    await testaPagamentos(L[1], false);
    await testaZap(L[1]);
    await testaZap(L[0]);
    await testaSaas(L[0], cookieOp);
    console.log('\nPáginas');
    for (const x of L) await testaPaginas(x);
  } catch (e) { falhas++; console.error('\nERRO: ' + (e.stack || e.message)); }
  finally {
    for (const x of L) { await x.db.query('DELETE FROM sessoes WHERE token = $1', [x.sessao]).catch(() => {}); await x.db.end().catch(() => {}); }
    for (const t of sessoesOp) await ctl.query('DELETE FROM sessoes_saas WHERE token_hash = $1', [crypto.createHash('sha256').update(t).digest('hex')]).catch(() => {});
    await ctl.end().catch(() => {});
    sMp.close(); sZap.close();
  }
  console.log('\n' + (falhas ? falhas + ' de ' + passos + ' verificações falharam.' : 'Tudo certo: ' + passos + ' verificações.'));
  process.exit(falhas ? 1 : 0);
})();
