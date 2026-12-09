'use strict';
/*
 * Teste de ponta a ponta do módulo Marketing (marketing.js), contra o servidor rodando (node server.js), nas
 * empresas de teste da Frente 3 (testes/prepara-f3.js). Nunca roda na Pereira.
 *
 *   node testes/marketing-api.js [empresa...]   (padrão: teste-f3-pizza e teste-f3-burger)
 *
 * Confere: acesso só de administrador; campanha com cupom pessoal (um por cliente) e quem pediu para sair fora;
 * cupom de outro telefone recusado; pedido com cupom conferido pelo servidor (desconto a mais vira o válido, uso
 * único, volta no cancelamento); resultado da campanha; carrinho guardado, lembrado e recuperado; aniversariantes;
 * indique um amigo (só cliente novo, crédito de fidelidade para os dois ao concluir); cupom avulso. No fim apaga o
 * que criou e devolve as configurações como estavam.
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

const novoFone = () => { const n = String(Math.floor(1e7 + Math.random() * 9e7)).slice(0, 8); return { fone: '(16) 9' + n.slice(0, 4) + '-' + n.slice(4), chave: '16' + n }; };

async function testaEmpresa(slug, A) {
  const ctl = new Client({ connectionString: comBanco(BASE, 'saas') });
  await ctl.connect();
  const emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [slug])).rows[0];
  await ctl.end();
  if (!emp) throw new Error('empresa ' + slug + ' não existe');
  const db = new Client({ connectionString: emp.banco_url || comBanco(BASE, emp.banco) });
  await db.connect();
  const R = (m, c, b, ck) => req(slug, m, c, b, ck);
  const tokens = [], chaves = [], campanhas = [];
  const cfgAntes = {};
  for (const k of ['marketing', 'fidelidade']) cfgAntes[k] = ((await db.query('SELECT valor FROM config WHERE chave = $1', [k])).rows[0] || {}).valor;
  await db.query("DELETE FROM limites WHERE chave LIKE 'pedido:%' OR chave LIKE 'cupom:%' OR chave LIKE 'carrinho:%'");

  const F1 = novoFone(), F2 = novoFone(), F3 = novoFone(), F4 = novoFone();
  chaves.push(F1.chave, F2.chave, F3.chave, F4.chave);
  const email = 'teste-mk-' + crypto.randomBytes(4).toString('hex') + '@exemplo.test';
  const FC = novoFone();
  chaves.push(FC.chave);
  const conta = (await db.query("INSERT INTO contas (email, nome, fone, fone_chave) VALUES ($1, 'Indicador Teste', $2, $3) RETURNING *", [email, FC.fone, FC.chave])).rows[0];
  const tConta = crypto.randomBytes(32).toString('base64url');
  await db.query("INSERT INTO sessoes_contas (token_hash, conta_id, expira) VALUES ($1, $2, now() + interval '1 hour')", [hash(tConta), conta.id]);
  const C = 'pp_conta=' + tConta;

  const pedido = (valor, fone, extra) => {
    const token = crypto.randomBytes(12).toString('hex');
    tokens.push(token);
    return Object.assign({ token, codigo: '#MK' + crypto.randomBytes(2).toString('hex').toUpperCase(), modo: 'retirada',
      itens: [{ qtd: 1, tipo: 'item', nome: 'Item de teste MK', valor }], cliente: { nome: 'Cliente MK', fone },
      subtotal: valor, desconto: 0, taxa: 0, total: valor, pagamento: { forma: 'pix' }, promocoes: [] }, extra || {});
  };
  const comCupom = (valor, fone, codigo, desc) => pedido(valor, fone, { cupom: codigo, total: valor - desc, promocoes: [{ nome: 'Cupom ' + codigo, valor: desc, brinde: '', tipo: 'cupom-pessoal' }] });
  const doBanco = async (token) => { const l = (await db.query('SELECT id, status, total, dados FROM pedidos WHERE token = $1', [token])).rows[0]; return l && Object.assign({}, l.dados, { id: l.id, status: l.status, total: +l.total }); };
  const status = (id, st) => R('PATCH', '/api/pedidos/' + id, { status: st, motivo: 'teste' }, A);

  try {
    console.log('\n══ ' + slug + ' (' + emp.tipo + ')');

    /* 1. acesso e configuração */
    console.log('\n1. Acesso e configuração');
    let r = await R('GET', '/api/marketing/config');
    ok(r.status === 401 || r.status === 403, 'sem sessão: configuração recusada', r.status);
    r = await R('GET', '/api/marketing/campanhas', undefined, C);
    ok(r.status === 401 || r.status === 403, 'cliente do site não vê campanhas', r.status);
    r = await R('PATCH', '/api/marketing/config', { carrinho: { ligado: true }, indicacao: { ligado: true, valorIndicador: 7, valorAmigo: 5 }, google: { url: 'https://g.page/r/teste/review' }, metaMensal: 30000 }, A);
    ok(r.status === 200 && r.json.config.indicacao.ligado && r.json.config.indicacao.valorIndicador === 7 && r.json.config.metaMensal === 30000, 'admin grava a configuração', r.json);
    r = await R('PATCH', '/api/ajustes/fidelidade', { ligado: true, tipo: 'cashback', pct: 5, validadeDias: 30 }, A);
    ok(r.status === 200, 'fidelidade ligada (para o crédito da indicação)', r.status);
    r = await R('GET', '/api/marketing/publico');
    ok(r.status === 200 && r.json.cupons && r.json.carrinho && r.json.google && r.json.indicacao.ligado && r.json.indicacao.valorAmigo === 5, 'site recebe o público (cupom, carrinho, Google, indicação)', r.json);

    /* 2. campanha com cupom pessoal */
    console.log('\n2. Campanha e cupom pessoal');
    r = await R('POST', '/api/pedidos', pedido(30, F1.fone));
    ok(r.status === 201, 'cliente 1 já pediu antes', r.status);
    r = await R('POST', '/api/pedidos', pedido(30, F2.fone));
    ok(r.status === 201, 'cliente 2 já pediu antes', r.status);
    r = await R('POST', '/api/marketing/optout', { cliente: F2.chave }, A);
    ok(r.status === 200 && r.json.saiu, 'cliente 2 pediu para sair (SAIR)', r.json);
    r = await R('GET', '/api/marketing/optout', undefined, A);
    ok(r.json && r.json.clientes.includes(F2.chave), 'lista de quem saiu tem o cliente 2');
    r = await R('POST', '/api/marketing/campanhas', { nome: 'Volta MK', publico: 'teste', mensagem: 'Oi {nome}, use {cupom}. Responda SAIR para não receber.', clientes: [F1.chave, F2.chave, '123'], cupom: { tipo: 'pct', valor: 10, minimo: 20, dias: 7, prefixo: 'VOLTA' } }, A);
    ok(r.status === 201 && r.json.envios === 1 && r.json.fora === 1, 'campanha criada: 1 envio, 1 fora (saiu)', r.json);
    const campId = r.json && r.json.id;
    if (campId) campanhas.push(campId);
    r = await R('GET', '/api/marketing/campanhas/' + campId, undefined, A);
    const env = r.json && r.json.envios[0];
    ok(env && env.cliente === F1.chave && /^VOLTA-[A-Z0-9]{4}$/.test(env.cupom), 'envio do cliente 1 com cupom pessoal (' + (env && env.cupom) + ')', r.json);
    const cod = env && env.cupom;
    r = await R('POST', '/api/marketing/campanhas', { nome: 'Vazia', mensagem: 'x', clientes: [F2.chave] }, A);
    ok(r.status === 400, 'campanha só com quem saiu: recusada', r.status);
    r = await R('PATCH', '/api/marketing/envios/' + env.id, { enviado: true }, A);
    ok(r.status === 200 && r.json.enviado, 'envio marcado como enviado');

    console.log('\n3. Cupom no site');
    r = await R('GET', '/api/marketing/cupom?codigo=' + cod);
    ok(r.status === 409, 'sem telefone: pede o WhatsApp', r.status);
    r = await R('GET', '/api/marketing/cupom?codigo=' + cod + '&fone=' + encodeURIComponent(F3.fone));
    ok(r.status === 403, 'telefone de outro cliente: recusado', r.status);
    r = await R('GET', '/api/marketing/cupom?codigo=NAOEXISTE-0000&fone=' + encodeURIComponent(F1.fone));
    ok(r.status === 404, 'código inexistente: 404', r.status);
    r = await R('GET', '/api/marketing/cupom?codigo=' + cod.toLowerCase() + '&fone=' + encodeURIComponent(F1.fone));
    ok(r.status === 200 && r.json.tipo === 'pct' && r.json.valor === 10 && r.json.minimo === 20, 'dono do cupom: válido (código em minúsculas aceito)', r.json);

    // fraude: pede R$ 20 de desconto num cupom de 10% sobre R$ 50 → o servidor dá R$ 5
    let p = comCupom(50, F1.fone, cod, 20);
    r = await R('POST', '/api/pedidos', p);
    let g = await doBanco(p.token);
    ok(r.status === 201 && g && perto(g.total, 45) && g.cupomPessoal && perto(g.cupomPessoal.valor, 5), 'desconto a mais: servidor aplica só os 10% (total R$ 45)', g && { total: g.total, cupom: g.cupomPessoal });
    ok(g && g.conferencia && g.conferencia.motivos.some((x) => /Cupom pessoal/.test(x)), 'conferência registra o motivo', g && g.conferencia);
    const p1 = g;
    r = await R('GET', '/api/marketing/cupom?codigo=' + cod + '&fone=' + encodeURIComponent(F1.fone));
    ok(r.status === 410, 'depois de usado: cupom já usado', r.status);
    p = comCupom(50, F1.fone, cod, 5);
    r = await R('POST', '/api/pedidos', p);
    g = await doBanco(p.token);
    ok(r.status === 201 && g && perto(g.total, 50) && !g.cupomPessoal, 'segundo uso: sem desconto (total R$ 50)', g && g.total);
    if (g) await status(g.id, 'cancelado');
    if (p1) await status(p1.id, 'cancelado');
    r = await R('GET', '/api/marketing/cupom?codigo=' + cod + '&fone=' + encodeURIComponent(F1.fone));
    ok(r.status === 200, 'pedido cancelado: o cupom volta a valer', r.status);
    p = comCupom(15, F1.fone, cod, 1.5);
    r = await R('POST', '/api/pedidos', p);
    g = await doBanco(p.token);
    ok(r.status === 201 && g && perto(g.total, 15) && !g.cupomPessoal, 'abaixo do mínimo (R$ 20): sem desconto', g && g.total);
    p = comCupom(40, F1.fone, cod, 4);
    r = await R('POST', '/api/pedidos', p);
    g = await doBanco(p.token);
    ok(r.status === 201 && g && perto(g.total, 36) && !(g.conferencia && g.conferencia.motivos.some((x) => /Cupom pessoal/.test(x))), 'uso certo: R$ 40 − 10% = R$ 36, sem divergência', g && { total: g.total, cf: g.conferencia });
    r = await R('GET', '/api/marketing/campanhas', undefined, A);
    const c1 = r.json && r.json.campanhas.find((x) => x.id === campId);
    ok(c1 && c1.voltaram === 1 && c1.cuponsUsados === 1 && perto(c1.desconto, 4) && c1.pedidos >= 2, 'resultado: voltou 1, cupom usado 1, R$ 4 de desconto', c1);
    ok(c1 && c1.contatados === 1 && c1.indice === 1 && c1.indiceAntes === 1 && c1.ganho === 0 && c1.medindo, 'lista: índice 100%, antes 100% (já tinha pedido), ganho 0, medindo', c1);

    // índice de sucesso: período escolhido, curva dia a dia, base de comparação
    r = await R('GET', '/api/marketing/campanhas/' + campId + '/sucesso?dias=7', undefined, A);
    let s = r.json;
    ok(r.status === 200 && s.dias === 7 && s.contatados === 1 && s.voltaram === 1 && s.indice === 1 && s.antes === 1 && s.curva.length === 7, 'índice em 7 dias: 1 de 1, curva de 7 pontos', s && { dias: s.dias, c: s.contatados, v: s.voltaram, n: s.curva && s.curva.length });
    ok(s && s.curva[0].depois === 1 && s.medianaDias < 1 && perto(s.desconto, 4) && s.retorno > 1 && !s.semMarcacao, 'voltou no mesmo dia; retorno por R$ 1 de desconto calculado', s && { med: s.medianaDias, ret: s.retorno });
    r = await R('GET', '/api/marketing/campanhas/' + campId + '/sucesso?dias=500', undefined, A);
    ok(r.status === 200 && r.json.dias === 90, 'período acima de 90 dias é limitado a 90', r.json && r.json.dias);
    r = await R('GET', '/api/marketing/campanhas/' + campId + '/sucesso');
    ok(r.status === 401 || r.status === 403, 'índice exige sessão de administrador', r.status);
    // campanha para quem nunca pediu: não marcada → conta todos desde a criação; sem compra → índice 0
    r = await R('POST', '/api/marketing/campanhas', { nome: 'Sem retorno', mensagem: 'x', clientes: [F4.chave] }, A);
    const c2 = r.json && r.json.id;
    if (c2) campanhas.push(c2);
    // F4 ainda não pediu: o contato vem do carrinho guardado
    if (r.status !== 201) {
      await R('POST', '/api/marketing/carrinho', { fone: F4.fone, nome: 'Amigo MK', itens: [{ qtd: 1, nome: 'Pizza' }], total: 40 });
      r = await R('POST', '/api/marketing/campanhas', { nome: 'Sem retorno', mensagem: 'x', clientes: [F4.chave] }, A);
      if (r.json && r.json.id) campanhas.push(r.json.id);
    }
    const c2id = campanhas[campanhas.length - 1];
    r = await R('GET', '/api/marketing/campanhas/' + c2id + '/sucesso?dias=14', undefined, A);
    s = r.json;
    ok(r.status === 200 && s.semMarcacao && s.contatados === 1 && s.voltaram === 0 && s.indice === 0 && s.medianaDias === null, 'sem envio marcado: conta desde a criação; ninguém comprou → índice 0', s && { sm: s.semMarcacao, c: s.contatados, v: s.voltaram });
    await db.query('DELETE FROM mk_carrinhos WHERE cliente = $1', [F4.chave]);

    /* 4. carrinho */
    console.log('\n4. Carrinho');
    r = await R('POST', '/api/marketing/carrinho', { fone: F3.fone, nome: 'Carrinho MK', itens: [{ qtd: 2, nome: 'Calabresa' }], total: 89.9 });
    ok(r.status === 200, 'site guarda o carrinho ao digitar o telefone');
    r = await R('POST', '/api/marketing/carrinho', { fone: '123', itens: [{ qtd: 1, nome: 'x' }] });
    ok(r.status === 400, 'telefone inválido: recusado', r.status);
    r = await R('GET', '/api/marketing/carrinhos', undefined, A);
    let car = r.json && r.json.carrinhos.find((x) => x.cliente === F3.chave);
    ok(car && perto(car.total, 89.9) && car.itens[0].qtd === 2 && !car.lembrado, 'gestão vê o carrinho abandonado', car);
    r = await R('PATCH', '/api/marketing/carrinhos/' + F3.chave, {}, A);
    ok(r.status === 200 && r.json.lembrado, 'lembrete marcado');
    p = pedido(60, F3.fone);
    r = await R('POST', '/api/pedidos', p);
    const rec = (await db.query('SELECT * FROM mk_recuperados WHERE pedido_token = $1', [p.token])).rows[0];
    ok(r.status === 201 && rec && perto(rec.total, 60), 'pedido depois do lembrete: carrinho recuperado (R$ 60)', rec);
    r = await R('GET', '/api/marketing/carrinhos', undefined, A);
    ok(!r.json.carrinhos.some((x) => x.cliente === F3.chave) && r.json.recuperados.n >= 1, 'carrinho sai da lista e conta como recuperado');
    r = await R('GET', '/api/marketing/resumo', undefined, A);
    ok(r.status === 200 && r.json.recuperados.n >= 1, 'painel mostra os recuperados', r.json && r.json.recuperados);

    /* 5. aniversariantes */
    console.log('\n5. Aniversariantes');
    r = await R('PATCH', '/api/clientes/' + F1.chave, { nascimento: '25/12' }, A);
    ok(r.status === 200, 'gestão grava o aniversário na ficha (25/12)', r.status);
    r = await R('PATCH', '/api/clientes/' + F1.chave, { nascimento: '31/02' }, A);
    ok(r.status === 400, 'data impossível: recusada', r.status);
    r = await R('PATCH', '/api/conta', { nascimento: '1990-12-26' }, C);
    ok(r.status === 200, 'cliente grava o aniversário na conta', r.status);
    r = await R('GET', '/api/marketing/aniversariantes?hoje=2026-12-24&dias=3', undefined, A);
    const an1 = r.json && r.json.clientes.find((x) => x.cliente === F1.chave), an2 = r.json && r.json.clientes.find((x) => x.cliente === FC.chave);
    ok(an1 && an1.emDias === 1 && an1.nascimento === '12-25', 'cliente 1: aniversário amanhã', an1);
    ok(an2 && an2.emDias === 2, 'conta: aniversário em 2 dias', r.json);
    r = await R('GET', '/api/marketing/aniversariantes?hoje=2026-06-01&dias=7', undefined, A);
    ok(!r.json.clientes.some((x) => x.cliente === F1.chave), 'fora da janela: não aparece');

    /* 6. indique um amigo */
    console.log('\n6. Indique um amigo');
    r = await R('GET', '/api/marketing/indicacao');
    ok(r.status === 200 && r.json.ligado && r.json.conta === false, 'sem conta: pede para entrar', r.json);
    r = await R('GET', '/api/marketing/indicacao', undefined, C);
    const codInd = r.json && r.json.codigo;
    ok(r.status === 200 && /^[A-Z0-9]{6}$/.test(codInd || '') && /\?ind=/.test(r.json.link), 'conta recebe código e link (' + codInd + ')', r.json);
    r = await R('GET', '/api/marketing/indicacao', undefined, C);
    ok(r.json && r.json.codigo === codInd, 'o código é sempre o mesmo');
    p = pedido(30, F1.fone, { indicacao: codInd });
    r = await R('POST', '/api/pedidos', p);
    ok(r.status === 201 && !(await db.query('SELECT 1 FROM mk_indicacoes WHERE pedido_token = $1', [p.token])).rows[0], 'cliente que já pediu: indicação não vale');
    p = pedido(30, FC.fone, { indicacao: codInd });
    r = await R('POST', '/api/pedidos', p, C);
    ok(r.status === 201 && !(await db.query('SELECT 1 FROM mk_indicacoes WHERE pedido_token = $1', [p.token])).rows[0], 'indicar a si mesmo: não vale');
    p = pedido(30, F4.fone, { indicacao: codInd.toLowerCase() });
    r = await R('POST', '/api/pedidos', p);
    let ind = (await db.query('SELECT * FROM mk_indicacoes WHERE pedido_token = $1', [p.token])).rows[0];
    ok(r.status === 201 && ind && ind.estado === 'pendente' && ind.indicador === 'conta:' + conta.id, 'amigo novo: indicação pendente', ind);
    g = await doBanco(p.token);
    r = await status(g.id, 'concluido');
    ind = (await db.query('SELECT * FROM mk_indicacoes WHERE pedido_token = $1', [p.token])).rows[0];
    const movs = (await db.query("SELECT cliente, valor FROM fidelidade_mov WHERE por = 'indicação' AND pedido_codigo = $1", [p.codigo])).rows;
    ok(ind && ind.estado === 'premiada', 'pedido do amigo concluído: indicação premiada', ind && ind.estado);
    ok(movs.some((x) => x.cliente === 'conta:' + conta.id && perto(x.valor, 7)) && movs.some((x) => x.cliente === F4.chave && perto(x.valor, 5)), 'crédito: R$ 7 para quem indicou e R$ 5 para o amigo', movs);
    r = await R('GET', '/api/marketing/indicacoes', undefined, A);
    ok(r.json && r.json.indicacoes.some((x) => x.pedido === p.codigo && x.indicador === 'Indicador Teste'), 'gestão lista a indicação');
    await status(g.id, 'concluido'); // de novo: não premia duas vezes
    ok((await db.query("SELECT COUNT(*)::int AS n FROM fidelidade_mov WHERE por = 'indicação' AND pedido_codigo = $1", [p.codigo])).rows[0].n === 2, 'não premia duas vezes');

    /* 7. cupom avulso e conta que recusou ofertas */
    console.log('\n7. Cupom avulso e ofertas');
    r = await R('POST', '/api/marketing/cupons', { cliente: F4.chave, tipo: 'valor', valor: 15, dias: 3, prefixo: 'NIVER' }, A);
    ok(r.status === 201 && /^NIVER-/.test(r.json.codigo) && /R\$\s?15/.test(r.json.texto), 'cupom avulso para o cliente (' + (r.json && r.json.codigo) + ')', r.json);
    r = await R('POST', '/api/marketing/cupons', { cliente: F4.chave, tipo: 'pct', valor: 95 }, A);
    ok(r.status === 400, 'desconto acima de 90%: recusado', r.status);
    await db.query('UPDATE contas SET ofertas = false, ofertas_em = now() WHERE id = $1', [conta.id]);
    r = await R('POST', '/api/marketing/campanhas', { nome: 'Conta recusou', mensagem: 'x', clientes: [FC.chave, F4.chave] }, A);
    ok(r.status === 201 && r.json.envios === 1 && r.json.fora === 1, 'conta que desmarcou "aceita promoções" fica fora', r.json);
    if (r.json && r.json.id) campanhas.push(r.json.id);
    r = await R('DELETE', '/api/marketing/campanhas/' + campanhas[campanhas.length - 1], undefined, A);
    ok(r.status === 200, 'campanha apagada');
    if (r.status === 200) campanhas.pop();
  } finally {
    try {
      await db.query('DELETE FROM mk_cupons WHERE cliente = ANY($1)', [chaves]);
      await db.query('DELETE FROM mk_campanhas WHERE id = ANY($1)', [campanhas]);
      await db.query('DELETE FROM mk_envios WHERE cliente = ANY($1)', [chaves]);
      await db.query('DELETE FROM mk_optout WHERE cliente = ANY($1)', [chaves]);
      await db.query('DELETE FROM mk_carrinhos WHERE cliente = ANY($1)', [chaves]);
      await db.query('DELETE FROM mk_recuperados WHERE pedido_token = ANY($1)', [tokens]);
      await db.query('DELETE FROM mk_indicacoes WHERE pedido_token = ANY($1)', [tokens]);
      await db.query('DELETE FROM mk_indicadores WHERE cliente = $1', ['conta:' + conta.id]);
      await db.query('DELETE FROM fidelidade_mov WHERE cliente = ANY($1) OR pedido_token = ANY($2)', [chaves.concat('conta:' + conta.id), tokens]);
      await db.query('DELETE FROM pedidos WHERE token = ANY($1)', [tokens]);
      await db.query('DELETE FROM clientes WHERE chave = ANY($1)', [chaves]);
      await db.query('DELETE FROM sessoes_contas WHERE conta_id = $1', [conta.id]);
      await db.query('DELETE FROM contas WHERE id = $1', [conta.id]);
      for (const k of Object.keys(cfgAntes)) {
        if (cfgAntes[k] === undefined) await db.query('DELETE FROM config WHERE chave = $1', [k]);
        else await db.query('UPDATE config SET valor = $2::jsonb WHERE chave = $1', [k, JSON.stringify(cfgAntes[k])]);
      }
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
