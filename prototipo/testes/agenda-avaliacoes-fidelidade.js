'use strict';
/*
 * Teste de ponta a ponta do pedido agendado (agenda.js), das avaliações (avaliacoes.js) e da fidelidade
 * (fidelidade.js), contra o servidor rodando (node server.js), nas duas empresas de teste da Frente 3.
 *
 *   node testes/agenda-avaliacoes-fidelidade.js [empresa...]   (padrão: teste-f3-pizza e teste-f3-burger)
 *
 * Cria as empresas se faltarem (testes/prepara-f3.js), uma conta de cliente e sessões direto no banco, faz pedidos
 * pelo "site" (sem sessão da equipe), muda o status pela gestão e confere: horários do agendamento recusados e
 * aceitos, a liberação; avaliação só depois de concluído, uma por pedido, ocultar com motivo, mínimo para mostrar;
 * cashback creditado ao concluir, uso no checkout conferido pelo servidor, estorno no cancelamento, tentativas de
 * fraude (saldo a mais, saldo sem conta, promoção inventada), ajuste manual e cartão de selos. No fim apaga o que
 * criou e devolve as configurações como estavam.
 */
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
try { for (const l of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { /* sem .env */ }
const { Client } = require(path.join(RAIZ, 'node_modules', 'pg'));
const { prepara, EMPRESAS } = require('./prepara-f3.js');
const PORTA = +process.env.PORT || 5180;
const BASE = process.env.DATABASE_URL || 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD || '') + '@127.0.0.1:5433/pizzaria';
const comBanco = (u, b) => u.replace(/\/[^/?]*(\?|$)/, '/' + b + '$1');
const SLUGS = process.argv.slice(2).length ? process.argv.slice(2) : EMPRESAS.map((e) => e.slug);
if (SLUGS.includes('pereira')) { console.error('Não rode o teste na empresa de produção.'); process.exit(1); }

let falhas = 0, passos = 0;
const ok = (cond, msg, extra) => { passos++; if (cond) console.log('  ✓ ' + msg); else { falhas++; console.log('  ✗ ' + msg + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 400) : '')); } };
const perto = (a, b) => Math.abs(+a - +b) < 0.011;
const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

function req(slug, metodo, caminho, corpo, cookie) {
  return new Promise((resolve, reject) => {
    const dados = corpo === undefined ? null : Buffer.from(JSON.stringify(corpo));
    const host = slug + '.localhost:' + PORTA;
    const r = http.request({ host: '127.0.0.1', port: PORTA, path: caminho, method: metodo, headers: Object.assign({ Host: host, Origin: 'http://' + host }, dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {}, cookie ? { Cookie: cookie } : {}) }, (res) => {
      const partes = [];
      res.on('data', (d) => partes.push(d));
      res.on('end', () => { const t = Buffer.concat(partes).toString(); let j = null; try { j = JSON.parse(t); } catch (e) { /* html */ } resolve({ status: res.statusCode, json: j }); });
    });
    r.on('error', reject);
    if (dados) r.write(dados);
    r.end();
  });
}

async function testaEmpresa(slug, adminCookie) {
  const ctl = new Client({ connectionString: comBanco(BASE, 'saas') });
  await ctl.connect();
  const emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [slug])).rows[0];
  await ctl.end();
  if (!emp) throw new Error('empresa ' + slug + ' não existe');
  const db = new Client({ connectionString: emp.banco_url || comBanco(BASE, emp.banco) });
  await db.connect();
  const R = (m, c, b, ck) => req(slug, m, c, b, ck);
  const A = adminCookie;
  const tokens = [], clientes = [];
  const cfgAntes = {};
  for (const k of ['agenda', 'avaliacoes', 'fidelidade']) cfgAntes[k] = ((await db.query('SELECT valor FROM config WHERE chave = $1', [k])).rows[0] || {}).valor;
  await db.query("DELETE FROM limites WHERE chave LIKE 'pedido:%' OR chave LIKE 'aval:%'"); // só nesta empresa de teste

  // cliente com conta no site (sessão direto no banco: cookie pp_conta, no banco só o hash)
  const email = 'teste-f3-' + crypto.randomBytes(4).toString('hex') + '@exemplo.test';
  const conta = (await db.query("INSERT INTO contas (email, nome, fone) VALUES ($1, 'Cliente Teste F3', '') RETURNING *", [email])).rows[0];
  const tConta = crypto.randomBytes(32).toString('base64url');
  await db.query("INSERT INTO sessoes_contas (token_hash, conta_id, expira) VALUES ($1, $2, now() + interval '1 hour')", [hash(tConta), conta.id]);
  const C = 'pp_conta=' + tConta;
  clientes.push('conta:' + conta.id);
  const foneSelos = '(16) 9' + String(Math.floor(1e7 + Math.random() * 9e7)).slice(0, 8);
  const chaveSelos = '16' + foneSelos.replace(/\D/g, '').slice(-8);
  clientes.push(chaveSelos);

  // um pedido de retirada com um item fora do cardápio (o servidor aceita o preço do item, mas confere o total)
  const pedido = (valor, extra) => {
    const token = crypto.randomBytes(12).toString('hex');
    tokens.push(token);
    return Object.assign({ token, codigo: '#F3' + crypto.randomBytes(2).toString('hex').toUpperCase(), modo: 'retirada',
      itens: [{ qtd: 1, tipo: 'item', nome: 'Item de teste F3', valor }], cliente: { nome: 'Cliente Teste', fone: '(16) 99999-0001' },
      subtotal: valor, desconto: 0, taxa: 0, total: valor, pagamento: { forma: 'pix' }, promocoes: [] }, extra || {});
  };
  const doBanco = async (token) => { const l = (await db.query('SELECT id, status, total, dia::text AS dia, dados, conta_id FROM pedidos WHERE token = $1', [token])).rows[0]; return l && Object.assign({}, l.dados, { id: l.id, status: l.status, total: +l.total, dia: l.dia, contaId: l.conta_id }); };
  const status = (id, st, motivo) => R('PATCH', '/api/pedidos/' + id, { status: st, motivo }, A);
  const saldoConta = async () => (await R('GET', '/api/fidelidade', undefined, C)).json;

  try {
    console.log('\n══ ' + slug + ' (' + emp.tipo + ')');

    /* ---------------- 1. pedido agendado ---------------- */
    console.log('\n1. Pedido agendado');
    let r = await R('PATCH', '/api/ajustes/agenda', { ligado: false }, A);
    ok(r.status === 200 && r.json.config.ligado === false, 'gestão desliga o agendamento');
    let p = pedido(40, { agendadoPara: '2030-01-01T19:00' });
    r = await R('POST', '/api/pedidos', p);
    ok(r.status === 400, 'agendamento desligado: pedido agendado recusado', r);
    r = await R('PATCH', '/api/ajustes/agenda', { ligado: true, diasMax: 3, antecedenciaMin: 60, intervaloMin: 30, preparoMin: 40, comLojaFechada: true }, C);
    ok(r.status === 401 || r.status === 403, 'cliente não muda a configuração', r.status);
    r = await R('PATCH', '/api/ajustes/agenda', { ligado: true, diasMax: 3, antecedenciaMin: 60, intervaloMin: 30, preparoMin: 40, comLojaFechada: true }, A);
    ok(r.status === 200 && r.json.config.ligado && r.json.config.diasMax === 3, 'gestão liga o agendamento (3 dias, 60 min de antecedência)', r.json);
    const ag = (await R('GET', '/api/agenda')).json;
    const slots = (ag.dias || []).flatMap((d) => d.horas);
    ok(ag.ligado && slots.length > 0, 'site recebe dias e horários livres (' + (ag.dias || []).length + ' dias, ' + slots.length + ' horários)', ag);
    const tSlot = (v) => Date.parse(v + ':00-03:00');
    ok(slots.every((s) => tSlot(s.v) >= Date.now() + 59 * 60e3), 'nenhum horário antes da antecedência mínima');
    const slot = slots[slots.length - 1];
    r = await R('POST', '/api/pedidos', pedido(40, { agendadoPara: 'amanhã às 8' }));
    ok(r.status === 400, 'horário em formato inválido: recusado', r.status);
    r = await R('POST', '/api/pedidos', pedido(40, { agendadoPara: slot.v.slice(0, 14) + '17' }));
    ok(r.status === 400, 'horário fora da grade (:17): recusado', r.status);
    r = await R('POST', '/api/pedidos', pedido(40, { agendadoPara: '2020-01-01T19:00' }));
    ok(r.status === 400, 'horário no passado: recusado', r.status);
    const longe = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10) + 'T19:00';
    r = await R('POST', '/api/pedidos', pedido(40, { agendadoPara: longe }));
    ok(r.status === 400, 'além dos dias permitidos: recusado', r.status);
    if (slots.length) {
      const pa = pedido(40, { agendadoPara: slot.v });
      r = await R('POST', '/api/pedidos', pa);
      ok(r.status === 201, 'horário livre: pedido agendado aceito (' + slot.v + ')', r);
      const g = await doBanco(pa.token);
      ok(g && Date.parse(g.agendadoPara) === tSlot(slot.v), 'servidor grava agendadoPara', g && g.agendadoPara);
      ok(g && Date.parse(g.liberaEm) === tSlot(slot.v) - 40 * 60e3, 'vai para a cozinha 40 min antes (liberaEm)', g && g.liberaEm);
      const diaSlot = (ag.dias.find((d) => d.horas.some((h) => h.v === slot.v)) || {}).data;
      ok(g && g.dia === diaSlot, 'pedido fica no dia do expediente do horário (' + diaSlot + ')', g && g.dia);
      r = await R('GET', '/api/agenda/pedidos', undefined, A);
      ok(r.status === 200 && r.json.pedidos.some((x) => x.token === pa.token), 'gestão lista o agendado');
      r = await R('GET', '/api/agenda/pedidos');
      ok(r.status === 401, 'lista de agendados exige sessão da equipe', r.status);
      r = await R('GET', '/api/acompanhar/' + pa.token);
      ok(r.status === 200 && r.json.agendadoPara === g.agendadoPara, 'acompanhamento do cliente mostra o horário', r.json && r.json.agendadoPara);
      r = await R('POST', '/api/agenda/pedidos/' + g.id + '/liberar', {}, A);
      ok(r.status === 200 && Date.parse(r.json.liberaEm) <= Date.now() + 1000, 'gestão libera o agendado para a cozinha antes da hora', r.json && r.json.liberaEm);
      await status(g.id, 'cancelado', 'teste');
    }
    // a equipe pode lançar agendado para qualquer horário futuro, nunca no passado
    r = await R('POST', '/api/pedidos', Object.assign(pedido(40, { agendadoPara: '2020-01-01T19:00' }), { canal: 'telefone' }), A);
    ok(r.status === 400, 'equipe: agendado no passado recusado', r.status);
    const pe = Object.assign(pedido(40, { agendadoPara: new Date(Date.now() + 5 * 3600e3 - 3 * 3600e3).toISOString().slice(0, 16) }), { canal: 'telefone' });
    r = await R('POST', '/api/pedidos', pe, A);
    ok(r.status === 201 && r.json.agendadoPara, 'equipe: agendado para daqui a 5 h aceito', r.status);
    if (r.json && r.json.id) await status(r.json.id, 'cancelado', 'teste');

    /* ---------------- 2. avaliações ---------------- */
    console.log('\n2. Avaliações');
    await R('PATCH', '/api/ajustes/avaliacoes', { ligado: true, moderacao: 'auto', minimoNota: 5 }, A);
    const pv = pedido(40);
    r = await R('POST', '/api/pedidos', pv);
    ok(r.status === 201, 'pedido para avaliar criado');
    const gv = await doBanco(pv.token);
    r = await R('GET', '/api/avaliacoes/pedido/' + pv.token);
    ok(r.status === 200 && r.json.pode === false, 'antes de concluir: não pode avaliar', r.json);
    r = await R('POST', '/api/avaliacoes/pedido/' + pv.token, { nota: 5 });
    ok(r.status === 400, 'antes de concluir: avaliação recusada', r.status);
    await status(gv.id, 'concluido');
    r = await R('GET', '/api/avaliacoes/pedido/' + pv.token);
    ok(r.json && r.json.pode === true, 'concluído: pode avaliar');
    r = await R('POST', '/api/avaliacoes/pedido/' + pv.token, { nota: 9 });
    ok(r.status === 400, 'nota fora de 1 a 5: recusada', r.status);
    r = await R('POST', '/api/avaliacoes/pedido/' + 'x'.repeat(24), { nota: 5 });
    ok(r.status === 404, 'token inexistente: 404', r.status);
    r = await R('POST', '/api/avaliacoes/pedido/' + pv.token, { nota: 4, comentario: 'Chegou quentinho (teste F3)' });
    ok(r.status === 201 && r.json.publicada, 'avaliação 4★ com comentário gravada e publicada', r);
    r = await R('POST', '/api/avaliacoes/pedido/' + pv.token, { nota: 1, comentario: 'de novo' });
    ok(r.status === 409, 'segunda avaliação do mesmo pedido: 409', r.status);
    r = await R('GET', '/api/avaliacoes/pedido/' + pv.token);
    ok(r.json && r.json.pode === false && r.json.feita && r.json.feita.nota === 4, 'acompanhamento mostra a avaliação feita');
    const aval = (await db.query('SELECT * FROM avaliacoes WHERE pedido_id = $1', [gv.id])).rows[0];
    let pub = (await R('GET', '/api/avaliacoes')).json;
    const total = pub.total;
    await R('PATCH', '/api/ajustes/avaliacoes', { minimoNota: total + 1 }, A);
    pub = (await R('GET', '/api/avaliacoes')).json;
    ok(pub.mostrar === false && pub.media === null && !pub.ultimas.length, 'abaixo do mínimo configurado (' + (total + 1) + '): site não mostra a nota', pub);
    await R('PATCH', '/api/ajustes/avaliacoes', { minimoNota: total }, A);
    pub = (await R('GET', '/api/avaliacoes')).json;
    ok(pub.mostrar === true && pub.media >= 1 && pub.ultimas.some((u) => u.comentario === 'Chegou quentinho (teste F3)'), 'no mínimo (' + total + '): site mostra média e a avaliação', pub);
    ok(pub.ultimas.every((u) => !('clienteChave' in u) && !('cliente_chave' in u)), 'site não expõe a chave do cliente');
    r = await R('PATCH', '/api/avaliacoes/' + aval.id, { estado: 'oculta' }, A);
    ok(r.status === 400, 'ocultar sem motivo: recusado', r.status);
    r = await R('PATCH', '/api/avaliacoes/' + aval.id, { estado: 'oculta', motivo: 'teste de moderação' }, C);
    ok(r.status === 401, 'cliente não modera', r.status);
    r = await R('PATCH', '/api/avaliacoes/' + aval.id, { estado: 'oculta', motivo: 'teste de moderação' }, A);
    ok(r.status === 200 && r.json.estado === 'oculta' && r.json.motivo && r.json.moderadaPor, 'gestão oculta com motivo (fica registrado quem)', r.json);
    pub = (await R('GET', '/api/avaliacoes')).json;
    ok(pub.total === total - 1 && !pub.ultimas.some((u) => u.comentario === 'Chegou quentinho (teste F3)'), 'oculta some do site', pub.total);
    r = await R('PATCH', '/api/avaliacoes/' + aval.id, { estado: 'publicada', resposta: 'Obrigado! (teste)' }, A);
    ok(r.status === 200 && r.json.estado === 'publicada' && r.json.resposta && r.json.respondidaEm, 'gestão volta a mostrar e responde', r.json);
    pub = (await R('GET', '/api/avaliacoes')).json;
    ok(pub.ultimas.some((u) => u.resposta === 'Obrigado! (teste)'), 'resposta da loja aparece no site');
    r = await R('GET', '/api/avaliacoes/gestao', undefined, A);
    ok(r.status === 200 && r.json.avaliacoes.some((a) => String(a.id) === String(aval.id) && a.resposta) && r.json.resumo.distribuicao.length === 5, 'gestão: lista, média e distribuição do período', r.json && { ids: r.json.avaliacoes.map((a) => a.id), aval: aval.id });
    r = await R('GET', '/api/avaliacoes/gestao');
    ok(r.status === 401, 'lista da gestão exige sessão', r.status);

    /* ---------------- 3. fidelidade ---------------- */
    console.log('\n3. Fidelidade (cashback 10%)');
    r = await R('PATCH', '/api/ajustes/fidelidade', { ligado: true, tipo: 'cashback', pct: 10, validadeDias: 30 }, A);
    ok(r.status === 200 && r.json.config.ligado && r.json.config.pct === 10, 'gestão liga o cashback de 10%', r.json);
    let s = await saldoConta();
    ok(s.conta === true && s.saldo === 0, 'conta nova começa com saldo zero', s);
    const p1 = pedido(100);
    r = await R('POST', '/api/pedidos', p1, C);
    ok(r.status === 201 && r.json.conta === true, 'pedido de R$ 100 com a conta');
    const g1 = await doBanco(p1.token);
    await status(g1.id, 'preparo');
    s = await saldoConta();
    ok(s.saldo === 0, 'antes de concluir: sem crédito', s.saldo);
    await status(g1.id, 'concluido');
    s = await saldoConta();
    ok(perto(s.saldo, 10) && s.proximaExpira, 'concluído: R$ 10,00 de cashback, com validade', s);
    await status(g1.id, 'pronto'); await status(g1.id, 'concluido');
    s = await saldoConta();
    ok(perto(s.saldo, 10), 'concluir de novo não credita duas vezes', s.saldo);

    // fraude 1: pede desconto do saldo sem estar na conta
    const f1 = pedido(100, { fidelidade: { valor: 10 }, total: 90, promocoes: [{ nome: 'Saldo de fidelidade', valor: 10, tipo: 'fidelidade' }] });
    r = await R('POST', '/api/pedidos', f1);
    let gf = await doBanco(f1.token);
    ok(r.status === 201 && perto(gf.total, 100) && !gf.fidelidade, 'sem conta: o desconto do saldo não vale (total R$ 100)', gf && gf.total);
    ok(gf.conferencia && gf.conferencia.valeOServidor && gf.conferencia.motivos.some((x) => /fidelidade/i.test(x)), 'a gestão vê o aviso na conferência', gf && gf.conferencia);
    ok(!(gf.promocoes || []).some((x) => x.tipo === 'fidelidade'), 'a "promoção" de fidelidade mandada pelo site é descartada');
    // fraude 2: promoção de fidelidade inventada, sem o campo fidelidade
    const f2 = pedido(100, { total: 70, promocoes: [{ nome: 'Saldo de fidelidade', valor: 30, tipo: 'fidelidade' }] });
    r = await R('POST', '/api/pedidos', f2, C);
    gf = await doBanco(f2.token);
    ok(perto(gf.total, 100) && !gf.fidelidade, 'total menor sem saldo de verdade: vale o do cardápio (R$ 100)', gf && gf.total);
    await status(gf.id, 'cancelado', 'teste');
    // fraude 3: pede mais saldo do que tem (R$ 50 com R$ 10)
    const f3 = pedido(100, { fidelidade: { valor: 50 }, total: 50 });
    r = await R('POST', '/api/pedidos', f3, C);
    gf = await doBanco(f3.token);
    ok(perto(gf.total, 90) && gf.fidelidade && perto(gf.fidelidade.valor, 10), 'pediu R$ 50 com R$ 10 de saldo: só R$ 10 de desconto (total R$ 90)', gf && { total: gf.total, f: gf.fidelidade });
    ok(gf.conferencia && gf.conferencia.motivos.some((x) => /maior que o dispon/.test(x)), 'conferência registra o pedido a mais');
    s = await saldoConta();
    ok(perto(s.saldo, 0), 'saldo usado: R$ 0,00', s.saldo);
    r = await R('POST', '/api/pedidos', f3, C);
    s = await saldoConta();
    ok(r.status === 200 && perto(s.saldo, 0), 'o mesmo pedido reenviado não usa o saldo duas vezes', s.saldo);
    await status(gf.id, 'cancelado', 'teste');
    s = await saldoConta();
    ok(perto(s.saldo, 10) && s.movimentos.some((x) => x.tipo === 'devolucao'), 'cancelado: o saldo usado volta (R$ 10)', s);

    // uso normal: R$ 5 de R$ 10
    const p2 = pedido(100, { fidelidade: { valor: 5 }, total: 95 });
    r = await R('POST', '/api/pedidos', p2, C);
    const g2 = await doBanco(p2.token);
    ok(perto(g2.total, 95) && !(g2.conferencia && (g2.conferencia.valeOServidor || g2.conferencia.motivos.some((x) => /fidelidade/i.test(x)))), 'usa R$ 5 do saldo: total R$ 95, sem aviso de saldo na conferência', g2 && { total: g2.total, c: g2.conferencia });
    ok((g2.promocoes || []).some((x) => x.tipo === 'fidelidade' && perto(x.valor, 5)), 'o desconto aparece no pedido (para a comanda e a mensagem)');
    await status(g2.id, 'concluido');
    s = await saldoConta();
    ok(perto(s.saldo, 14.5), 'concluído: +R$ 9,50 (10% de R$ 95, sem o saldo usado) → R$ 14,50', s.saldo);
    // estorno: o primeiro pedido (R$ 10 de crédito, metade já usada) é cancelado depois de concluído
    await status(g1.id, 'cancelado', 'teste de estorno');
    s = await saldoConta();
    ok(perto(s.saldo, 4.5) && s.movimentos.some((x) => x.tipo === 'estorno' && perto(x.valor, -10)), 'cancelado depois de concluído: o crédito sai (R$ 14,50 → R$ 4,50)', s);

    // ajuste manual pela gestão
    r = await R('POST', '/api/fidelidade/ajuste', { cliente: 'conta:' + conta.id, valor: 20 }, A);
    ok(r.status === 400, 'ajuste sem motivo: recusado', r.status);
    r = await R('POST', '/api/fidelidade/ajuste', { cliente: 'conta:' + conta.id, valor: 20, motivo: 'teste' }, C);
    ok(r.status === 401, 'cliente não se dá saldo', r.status);
    r = await R('POST', '/api/fidelidade/ajuste', { cliente: 'conta:' + conta.id, valor: 20, motivo: 'compensação (teste)' }, A);
    ok(r.status === 200 && perto(r.json.saldo, 24.5), 'gestão dá R$ 20 com motivo → R$ 24,50', r.json);
    r = await R('POST', '/api/fidelidade/ajuste', { cliente: 'conta:' + conta.id, valor: -100, motivo: 'teste' }, A);
    ok(r.status === 400, 'tirar mais que o saldo: recusado', r.status);
    r = await R('GET', '/api/fidelidade/cliente/' + encodeURIComponent('conta:' + conta.id), undefined, A);
    ok(r.status === 200 && r.json.movimentos.some((x) => x.tipo === 'ajuste' && x.motivo === 'compensação (teste)' && x.por), 'extrato da gestão mostra o ajuste, o motivo e quem fez');
    r = await R('GET', '/api/fidelidade/saldos', undefined, A);
    ok(r.status === 200 && r.json.clientes.some((x) => x.cliente === 'conta:' + conta.id && perto(x.saldo, 24.5)), 'gestão: lista de saldos');

    console.log('\n4. Fidelidade (cartão de selos: 2 pedidos de R$ 30 → R$ 15)');
    await R('PATCH', '/api/ajustes/fidelidade', { tipo: 'selos', selosN: 2, selosMinimo: 30, premioValor: 15 }, A);
    const ps = [];
    for (const v of [20, 35, 35]) {
      const x = pedido(v, { cliente: { nome: 'Cliente Selos', fone: foneSelos } });
      await R('POST', '/api/pedidos', x);
      const g = await doBanco(x.token);
      await status(g.id, 'concluido');
      ps.push(g);
    }
    r = await R('GET', '/api/fidelidade/cliente/' + chaveSelos, undefined, A);
    ok(r.status === 200 && r.json.movimentos.filter((x) => x.tipo === 'selo').length === 2, 'pedido abaixo do mínimo não ganha selo; 2 selos pelo telefone', r.json);
    ok(perto(r.json.saldo, 15) && r.json.selos === 0 && r.json.movimentos.some((x) => x.tipo === 'premio'), 'cartão completo: prêmio de R$ 15 e cartão zerado', r.json && { saldo: r.json.saldo, selos: r.json.selos });
    await status(ps[2].id, 'cancelado', 'teste');
    r = await R('GET', '/api/fidelidade/cliente/' + chaveSelos, undefined, A);
    ok(r.json.movimentos.some((x) => x.tipo === 'selo' && x.desfeito), 'cancelado depois: o selo é desfeito');
    // o saldo do telefone só vale na conta com o celular confirmado pela loja
    await db.query('UPDATE contas SET fone = $2, fone_chave = $3 WHERE id = $1', [conta.id, foneSelos, chaveSelos]);
    s = await saldoConta();
    ok(perto(s.saldo, 24.5), 'conta com o mesmo celular, sem a loja confirmar: não soma o saldo do telefone', s.saldo);
    await db.query('UPDATE contas SET historico_chave = fone_chave WHERE id = $1', [conta.id]);
    s = await saldoConta();
    ok(perto(s.saldo, 39.5) && s.celularConfirmado, 'celular confirmado pela loja: soma o saldo do telefone (R$ 39,50)', s.saldo);
  } finally {
    // limpeza: pedidos, avaliações (cascata), movimentos, conta; configurações como estavam
    try {
      await db.query('DELETE FROM fidelidade_mov WHERE cliente = ANY($1) OR pedido_token = ANY($2)', [clientes, tokens]);
      await db.query('DELETE FROM pedidos WHERE token = ANY($1)', [tokens]);
      await db.query('DELETE FROM sessoes_contas WHERE conta_id = $1', [conta.id]);
      await db.query('DELETE FROM contas WHERE id = $1', [conta.id]);
      for (const k of Object.keys(cfgAntes)) {
        if (cfgAntes[k] === undefined) await db.query('DELETE FROM config WHERE chave = $1', [k]);
        else await db.query('UPDATE config SET valor = $2::jsonb WHERE chave = $1', [k, JSON.stringify(cfgAntes[k])]);
      }
      await R('PATCH', '/api/ajustes/avaliacoes', {}, A); // o servidor esquece o resumo guardado
    } catch (e) { console.log('  (limpeza: ' + e.message + ')'); }
    await db.end();
  }
}

(async () => {
  const sessoes = await prepara();
  for (const slug of SLUGS) {
    const s = sessoes.find((x) => x.empresa === slug);
    if (!s) { console.log('empresa ' + slug + ' não é de teste da Frente 3'); falhas++; continue; }
    await testaEmpresa(slug, s.cookieAdmin);
  }
  console.log('\n' + (passos - falhas) + '/' + passos + ' passos ok' + (falhas ? ' · ' + falhas + ' FALHA(S)' : ''));
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error('ERRO:', e.stack || e.message); process.exit(1); });
