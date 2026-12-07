'use strict';
/*
 * Teste de ponta a ponta dos módulos Salão e Rodízio (salao.js), contra o servidor rodando (node server.js).
 *
 *   node testes/salao-api.js [empresa]      (padrão: teste — nunca use a empresa de produção)
 *
 * Cria sessões de teste direto no banco da empresa (admin e garçom), pede o teste grátis dos módulos pela gestão,
 * cadastra mesas, faz pedidos pela mesa (QR), pelo garçom, abre rodízio, pede fatias, fecha a conta e confere os
 * totais, os limites (mesas da faixa, garçom fora da gestão, módulo desligado) e o relatório. No fim apaga o que criou.
 */
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
try { for (const l of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { /* sem .env */ }
const { Client } = require(path.join(RAIZ, 'node_modules', 'pg'));
const SLUG = process.argv[2] || 'teste';
if (SLUG === 'pereira') { console.error('Não rode o teste na empresa de produção.'); process.exit(1); }
const PORTA = +process.env.PORT || 5180;
const BASE = process.env.DATABASE_URL || 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD || '') + '@127.0.0.1:5433/pizzaria';
const comBanco = (u, b) => u.replace(/\/[^/?]*(\?|$)/, '/' + b + '$1');

let falhas = 0, passos = 0;
const ok = (cond, msg, extra) => { passos++; if (cond) console.log('  ✓ ' + msg); else { falhas++; console.log('  ✗ ' + msg + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 400) : '')); } };

function req(metodo, caminho, corpo, cookie) {
  return new Promise((resolve, reject) => {
    const dados = corpo === undefined ? null : Buffer.from(JSON.stringify(corpo));
    const r = http.request({ host: '127.0.0.1', port: PORTA, path: caminho, method: metodo, headers: Object.assign({ Host: SLUG + '.localhost:' + PORTA, Origin: 'http://' + SLUG + '.localhost:' + PORTA }, dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {}, cookie ? { Cookie: cookie } : {}) }, (res) => {
      const partes = [];
      res.on('data', (d) => partes.push(d));
      res.on('end', () => { const t = Buffer.concat(partes).toString(); let j = null; try { j = JSON.parse(t); } catch (e) { /* html */ } resolve({ status: res.statusCode, json: j, texto: t, headers: res.headers }); });
    });
    r.on('error', reject);
    if (dados) r.write(dados);
    r.end();
  });
}
const token = () => crypto.randomBytes(12).toString('hex');
const codigo = () => '#T' + crypto.randomBytes(2).toString('hex').toUpperCase();

(async () => {
  const ctl = new Client({ connectionString: comBanco(BASE, 'saas') });
  await ctl.connect();
  const emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [SLUG])).rows[0];
  if (!emp) throw new Error('empresa ' + SLUG + ' não existe');
  const db = new Client({ connectionString: emp.banco_url || comBanco(BASE, emp.banco) });
  await db.connect();
  // estado anterior dos módulos (o teste devolve como estava)
  const antes = (await ctl.query('SELECT * FROM empresa_adicionais WHERE empresa_id = $1', [emp.id])).rows;
  await ctl.query('DELETE FROM empresa_adicionais WHERE empresa_id = $1', [emp.id]);
  await ctl.query("SELECT pg_notify('saas_eventos', '{\"k\":\"empresas\"}')").catch(() => {});

  await req('GET', '/api/status'); // a loja sobe (e atualiza o esquema do banco) no primeiro acesso
  const admin = (await db.query('SELECT * FROM equipe WHERE admin AND ativo ORDER BY id LIMIT 1')).rows[0];
  const tAdm = crypto.randomBytes(32).toString('base64url'), tGar = crypto.randomBytes(32).toString('base64url');
  await db.query("INSERT INTO sessoes (token, usuario, nome, admin, expira) VALUES ($1, $2, 'Teste Admin', true, now() + interval '1 hour')", [tAdm, String(admin.id)]);
  const gar = (await db.query("INSERT INTO equipe (login, nome, admin, senha_hash, papel) VALUES ('garcom-teste-' || floor(random()*1e6)::text, 'Garçom Teste', false, 'x', 'garcom') RETURNING *")).rows[0];
  await db.query("INSERT INTO sessoes (token, usuario, nome, admin, expira, papel) VALUES ($1, $2, 'Garçom Teste', false, now() + interval '1 hour', 'garcom')", [tGar, String(gar.id)]);
  const A = 'pp_sess=' + tAdm, G = 'pp_sess=' + tGar;
  const mesasCriadas = [];
  try {
    console.log('Empresa: ' + SLUG + ' (' + emp.tipo + ')');
    console.log('\n1. Módulo desligado');
    let r = await req('GET', '/api/eu', undefined, A);
    ok(r.status === 200 && r.json.modulos && r.json.modulos.salao === false, 'gestão vê o Salão desligado', r.json && r.json.modulos);
    r = await req('POST', '/api/salao/mesas', { numero: '1' }, A);
    ok(r.status === 403, 'sem o módulo, não cadastra mesa', r.status);

    console.log('\n2. Pedido de ativação pela gestão (teste grátis)');
    r = await req('POST', '/api/assinatura/adicionais/rodizio', {}, A);
    ok(r.status >= 400, 'Rodízio sem o Salão: recusado', r.status);
    r = await req('POST', '/api/assinatura/adicionais/salao', { obs: 'teste automático' }, A);
    ok(r.status === 200 && r.json.estado && r.json.estado.situacao === 'teste', 'Salão entra em teste', r.json);
    if (emp.tipo === 'pizzaria') {
      r = await req('POST', '/api/assinatura/adicionais/rodizio', {}, A);
      ok(r.status === 200 && r.json.estado && r.json.estado.situacao === 'teste', 'Rodízio entra em teste', r.json);
    }
    r = await req('GET', '/api/eu', undefined, A);
    ok(r.json.modulos.salao === true, 'gestão vê o Salão ligado', r.json.modulos);

    console.log('\n3. Garçom');
    r = await req('GET', '/api/pedidos', undefined, G);
    ok(r.status === 403, 'garçom não abre os pedidos da gestão', r.status);
    r = await req('GET', '/api/salao', undefined, G);
    ok(r.status === 200 && r.json.eu.papel === 'garcom', 'garçom abre o mapa do salão', r.status);
    r = await req('POST', '/api/salao/mesas', { numero: 'X' }, G);
    ok(r.status === 403, 'garçom não cadastra mesa', r.status);

    console.log('\n4. Configuração e mesas');
    r = await req('PUT', '/api/salao/config', { taxaPct: 10, pinTablet: '1234', rodizio: { maxPendentes: 2, precos: [{ dias: [0, 1, 2, 3, 4, 5, 6], turno: 'todos', valor: 79.9 }], criancas: [{ ate: 5, pct: 0 }, { ate: 10, pct: 50 }] } }, A);
    ok(r.status === 200 && r.json.config.taxaPct === 10 && r.json.config.pinTablet === true, 'configuração gravada (PIN não volta)', r.json);
    const ini = 900 + Math.floor(Math.random() * 90);
    r = await req('POST', '/api/salao/mesas', { quantidade: 3, inicio: ini, area: 'Teste', lugares: 4 }, A);
    ok(r.status === 201 && r.json.mesas.length === 3, '3 mesas criadas', r.json);
    for (const x of (r.json && r.json.mesas) || []) mesasCriadas.push(x.id);
    const [m1, m2, m3] = r.json.mesas;
    r = await req('POST', '/api/salao/mesas', { numero: String(ini) }, A);
    ok(r.status === 409, 'número repetido recusado', r.status);

    console.log('\n5. Cliente pela mesa (QR)');
    r = await req('GET', '/m/' + m1.token);
    ok(r.status === 200 && r.texto.includes('id="pp-mesa"') && r.texto.includes('noindex'), 'página da mesa com o modo mesa', r.status);
    r = await req('GET', '/api/mesa/' + m1.token);
    ok(r.status === 200 && r.json.mesa.numero === m1.numero && !r.json.conta, 'mesa livre', r.json);
    r = await req('GET', '/api/mesa/naoexiste123');
    ok(r.status === 404, 'código de mesa errado: 404', r.status);
    const card = (await req('GET', '/api/salao/cardapio', undefined, G)).json.dados;
    let itens;
    if (emp.tipo === 'pizzaria') {
      const s = card.sabores.find((x) => x.ativo !== false && !x.esgotado && x.g != null);
      const beb = card.adicionais.find((x) => x.tipo === 'bebida' && x.ativo !== false && !x.esgotado);
      itens = [{ qtd: 1, tipo: 'pizza', nome: 'Pizza ' + s.nome, tamanho: 'grande', sabores: [s.id], borda: 'sem', valor: 1 }];
      if (beb) itens.push({ qtd: 2, tipo: 'item', nome: beb.nome, itemId: beb.id, valor: 1 });
    } else if (emp.tipo === 'restaurante') { // produto sem opções obrigatórias + uma bebida (vai para o bar se o setor for bar)
      const livre = (x) => x.ativo !== false && !x.esgotado && x.preco != null && !(x.variacoes || []).length && !(x.grupos || []).some((g) => ((card.grupos || []).find((y) => y.id === g) || {}).min > 0) && !(x.dias || []).length;
      const l = card.produtos.find((x) => livre(x) && x.setor !== 'bar');
      const beb = card.produtos.find((x) => livre(x) && x.setor === 'bar');
      itens = [{ qtd: 1, tipo: 'produto', nome: l.nome, produtoId: l.id, opcoes: [], valor: 1 }];
      if (beb) itens.push({ qtd: 2, tipo: 'produto', nome: beb.nome, produtoId: beb.id, opcoes: [], valor: 1 });
    } else {
      const l = card.lanches.find((x) => x.ativo !== false && !x.esgotado);
      const beb = (card.itens || []).find((x) => x.tipo === 'bebida' && x.ativo !== false && !x.esgotado);
      itens = [{ qtd: 1, tipo: 'lanche', nome: l.nome, lancheId: l.id, valor: 1 }];
      if (beb) itens.push({ qtd: 2, tipo: 'item', nome: beb.nome, itemId: beb.id, valor: 1 });
    }
    const tk = token();
    r = await req('POST', '/api/mesa/' + m1.token + '/pedidos', { token: tk, codigo: codigo(), itens, apelido: 'Ana', total: 2 }, undefined);
    ok(r.status === 201 && r.json.estado.conta, 'primeira rodada abre a conta', r.json);
    const conta = r.json.estado && r.json.estado.conta;
    ok(conta && conta.subtotal > 2, 'preço da conta é o do servidor (o cliente mandou R$ 2)', conta && conta.subtotal);
    if (itens.length > 1) ok(conta && conta.pedidos.length === 2 && conta.pedidos.some((p) => p.setor === 'bar'), 'bebida vai num pedido do bar', conta && conta.pedidos.map((p) => p.setor));
    r = await req('POST', '/api/mesa/' + m1.token + '/pedidos', { token: tk, codigo: codigo(), itens, total: 2 });
    ok(r.status === 200, 'toque repetido não duplica a rodada', r.status);
    r = await req('POST', '/api/mesa/' + m1.token + '/chamar', { tipo: 'garcom' });
    ok(r.status === 200, 'mesa chama o garçom', r.status);
    r = await req('POST', '/api/mesa/' + m2.token + '/pedidos', { token: token(), codigo: codigo(), itens: [{ qtd: 1, tipo: 'item', nome: 'Inventado', itemId: 'nao-existe', valor: 0 }] });
    ok(r.status === 409 || r.status === 400, 'item fora do cardápio do salão: recusado', r.status);

    console.log('\n6. Garçom atende, lança e serve');
    r = await req('GET', '/api/salao', undefined, G);
    const vm1 = r.json.mesas.find((x) => x.id === m1.id);
    ok(vm1.conta && vm1.conta.chamado === 'garcom' && vm1.conta.peloCliente, 'mapa mostra a mesa aberta pelo cliente e o chamado', vm1.conta);
    r = await req('POST', '/api/salao/contas/' + conta.id + '/atender', {}, G);
    ok(r.status === 200, 'chamado atendido', r.status);
    r = await req('POST', '/api/salao/contas/' + conta.id + '/pedidos', { token: token(), codigo: codigo(), itens: itens.slice(0, 1), total: 1 }, G);
    ok(r.status === 201 && r.json.pedidos[0].canal === 'garcom', 'garçom lança uma rodada', r.json);
    const pid = r.json.pedidos[0].id;
    r = await req('POST', '/api/salao/pedidos/' + pid, { status: 'pronto' }, A);
    ok(r.status === 200 && r.json.pedido.status === 'pronto', 'cozinha marca pronto', r.json);
    r = await req('POST', '/api/salao/pedidos/' + pid, { status: 'concluido' }, G);
    ok(r.status === 200 && r.json.pedido.status === 'concluido', 'garçom marca servido', r.json);
    r = await req('PATCH', '/api/pedidos/' + pid, { status: 'saiu' }, A);
    ok(r.status === 400, 'pedido de mesa não "sai para entrega"', r.status);

    if (emp.tipo === 'pizzaria') {
      console.log('\n7. Rodízio');
      r = await req('POST', '/api/salao/mesas/' + m2.id + '/abrir', { pessoas: 3, rodizio: { adultos: 2, criancas: [4, 8] } }, G);
      ok(r.status === 201 && r.json.conta.rodizio && Math.abs(r.json.conta.rodizio.valor - (79.9 * 2 + 79.9 * 0.5)) < 0.02, 'rodízio: 2 adultos + criança grátis + criança 50%', r.json && r.json.conta && r.json.conta.rodizio);
      const c2 = r.json.conta;
      const est = (await req('GET', '/api/mesa/' + m2.token)).json;
      ok(est.rodizio && est.rodizio.sabores.length > 0, 'mesa vê os sabores do rodízio', est.rodizio && est.rodizio.sabores.length);
      const sab = est.rodizio.sabores.filter((x) => !x.esgotado);
      r = await req('POST', '/api/mesa/' + m2.token + '/rodizio', { sabor: sab[0].id });
      ok(r.status === 201, 'mesa pede a 1ª fatia', r.json);
      r = await req('POST', '/api/mesa/' + m2.token + '/rodizio', { sabor: sab[1 % sab.length].id });
      ok(r.status === 201, 'mesa pede a 2ª fatia', r.status);
      r = await req('POST', '/api/mesa/' + m2.token + '/rodizio', { sabor: sab[0].id });
      ok(r.status === 409, 'limite de fatias aguardando', r.json);
      r = await req('GET', '/api/salao/rodizio/fila', undefined, A);
      ok(r.status === 200 && r.json.fila.some((g) => g.sabor === sab[0].id && g.mesas.includes(m2.numero)), 'cozinha vê a fila agrupada por sabor', r.json);
      r = await req('POST', '/api/salao/rodizio/pronto', { sabor: sab[0].id }, A);
      ok(r.status === 200 && r.json.prontas >= 1, 'sabor pronto para servir', r.json);
      r = await req('POST', '/api/salao/contas/' + c2.id + '/rodizio', { adultos: 3, criancas: [4, 8] }, G);
      ok(r.status === 200 && Math.abs(r.json.conta.rodizio.valor - (79.9 * 3 + 79.9 * 0.5)) < 0.02, 'mudou o número de pessoas: cobrança refeita', r.json.conta && r.json.conta.rodizio);

      console.log('\n7b. Rodízio passando nas mesas');
      const modeloAntes = (await req('GET', '/api/salao/config', undefined, A)).json.config.rodizio.modelo;
      r = await req('PUT', '/api/salao/config', { rodizio: { modelo: 'nada' } }, A);
      ok(r.status === 400, 'modelo de rodízio inválido é recusado', r.status);
      r = await req('PUT', '/api/salao/config', { rodizio: { modelo: 'ambos', rotacao: [] } }, G);
      ok(r.status === 403, 'garçom não muda o modelo do rodízio', r.status);
      r = await req('PUT', '/api/salao/config', { rodizio: { modelo: 'ambos', rotacao: [] } }, A);
      ok(r.status === 200 && r.json.config.rodizio.modelo === 'ambos', 'loja passa a usar os dois modelos', r.json && r.json.config.rodizio.modelo);
      r = await req('GET', '/api/mesa/' + m2.token);
      ok(r.json.conta.rodizio.sinal === 'sim' && r.json.rodizio.modelo === 'ambos' && Array.isArray(r.json.rodizio.passando) && r.json.rodizio.doces.length > 0, 'mesa começa em "pode trazer" e vê os doces e o que está passando', r.json.conta && r.json.conta.rodizio);
      r = await req('POST', '/api/mesa/' + m2.token + '/sinal', { sinal: 'talvez' });
      ok(r.status === 400, 'sinal inválido é recusado', r.status);
      r = await req('POST', '/api/mesa/' + m2.token + '/sinal', { sinal: 'doce' });
      ok(r.status === 200 && r.json.estado.conta.rodizio.sinal === 'doce', 'mesa marca "só doce"', r.json);
      r = await req('POST', '/api/mesa/' + m3.token + '/sinal', { sinal: 'pausa' });
      ok(r.status === 409, 'mesa sem rodízio não tem sinal', r.status);
      r = await req('GET', '/api/salao/rodizio/forno', undefined, A);
      ok(r.status === 200 && r.json.sinais.doce.includes(m2.numero), 'forno vê a mesa em "só doce"', r.json && r.json.sinais);
      if (r.json.passando.some((f) => f.doce)) ok(!r.json.sugestao.some((x) => /só doce/.test(x.motivo)), 'doce passou há pouco (outra rodada do teste): não sugere outro', r.json.sugestao);
      else ok(r.json.sugestao.some((x) => x.doce && /doce/.test(x.motivo)), 'forno sugere um doce para a mesa', r.json.sugestao);
      const doce = r.json.sugestao.find((x) => x.doce) || { sabor: r.json.doces[0] };
      r = await req('POST', '/api/salao/rodizio/fornada', { sabor: doce.sabor }, A);
      ok(r.status === 200 && r.json.doce === true, 'saiu do forno: fornada de doce registrada', r.json);
      r = await req('GET', '/api/salao/rodizio/forno', undefined, A);
      ok(r.json.passando[0] && r.json.passando[0].sabor === doce.sabor && !r.json.sugestao.some((x) => /só doce/.test(x.motivo)), 'doce passando: não sugere outro doce em seguida', { passando: r.json.passando, sug: r.json.sugestao });
      r = await req('POST', '/api/salao/contas/' + c2.id + '/sinal', { sinal: 'pausa' }, G);
      ok(r.status === 200 && r.json.conta.rodizio.sinal === 'pausa', 'garçom põe a mesa em pausa', r.json && r.json.conta && r.json.conta.rodizio);
      r = await req('GET', '/api/salao', undefined, G);
      ok(r.json.mesas.find((x) => x.id === m2.id).conta.sinal === 'pausa', 'mapa do garçom mostra o sinal', r.json.mesas.find((x) => x.id === m2.id).conta);
      r = await req('POST', '/api/salao/rodizio/fornada', { sabor: 'nao-existe' }, A);
      ok(r.status === 404, 'fornada de sabor que não existe: 404', r.status);
      await req('PUT', '/api/salao/config', { rodizio: { modelo: modeloAntes } }, A);
      // juntar a mesa 3 na 2
      await req('POST', '/api/salao/mesas/' + m3.id + '/abrir', { pessoas: 2 }, G);
      const c3 = (await req('GET', '/api/salao', undefined, G)).json.mesas.find((x) => x.id === m3.id).conta;
      r = await req('POST', '/api/salao/contas/' + c2.id + '/juntar', { contaId: c3.id }, G);
      ok(r.status === 200, 'juntou a mesa ' + m3.numero + ' na ' + m2.numero, r.json);
      r = await req('GET', '/api/salao/contas/' + c2.id, undefined, G);
      const tot2 = r.json.conta.total;
      r = await req('POST', '/api/salao/contas/' + c2.id + '/fechar', { pagamentos: [{ forma: 'credito', valor: tot2 }], mesmoAssim: true }, G);
      ok(r.status === 200 && r.json.conta.situacao === 'fechada', 'conta do rodízio fechada', r.json);
      ok(r.json.conta && r.json.conta.pedidos.filter((p) => p.rodizio).every((p) => ['concluido', 'cancelado'].includes(p.status)), 'fatias que não chegaram foram canceladas no fechamento', r.json.conta && r.json.conta.pedidos.map((p) => p.status));
    }

    console.log('\n8. Taxa de serviço e fechamento');
    r = await req('GET', '/api/salao/contas/' + conta.id, undefined, G);
    const c1 = r.json.conta;
    ok(Math.abs(c1.taxa - Math.round(c1.subtotal * 10) / 100) < 0.011 && Math.abs(c1.total - (c1.subtotal + c1.taxa)) < 0.011, 'taxa de 10% na conta', { sub: c1.subtotal, taxa: c1.taxa, total: c1.total });
    r = await req('POST', '/api/salao/contas/' + conta.id + '/taxa', { semTaxa: true }, G);
    ok(r.status === 200 && r.json.conta.taxa === 0 && r.json.conta.semTaxaPor === 'Garçom Teste', 'cliente recusou a taxa: tirada (fica quem tirou)', r.json.conta && { taxa: r.json.conta.taxa, por: r.json.conta.semTaxaPor });
    r = await req('POST', '/api/salao/contas/' + conta.id + '/fechar', { pagamentos: [{ forma: 'pix', valor: 1 }] }, G);
    ok(r.status === 409 || r.status === 400, 'não fecha faltando dinheiro (ou com pedido na cozinha)', r.json);
    r = await req('POST', '/api/salao/contas/' + conta.id + '/fechar', { desconto: 5, pagamentos: [{ forma: 'pix', valor: 9999 }], mesmoAssim: true }, G);
    ok(r.status === 403, 'garçom não dá desconto', r.status);
    r = await req('POST', '/api/salao/contas/' + conta.id + '/fechar', { pagamentos: [{ forma: 'dinheiro', valor: c1.subtotal + 10 }], mesmoAssim: true }, G);
    ok(r.status === 200 && Math.abs(r.json.troco - 10) < 0.011, 'fechada com troco de R$ 10', r.json && { troco: r.json.troco, total: r.json.conta && r.json.conta.total });
    r = await req('POST', '/api/salao/contas/' + conta.id + '/fechar', { pagamentos: [{ forma: 'pix', valor: 999 }] }, G);
    ok(r.status === 409, 'conta fechada não fecha de novo', r.status);
    r = await req('GET', '/api/mesa/' + m1.token);
    ok(r.json && !r.json.conta, 'mesa livre de novo', r.json && r.json.conta);

    console.log('\n9. Relatório');
    const hoje = (await req('GET', '/api/salao', undefined, A)).json.dia;
    r = await req('GET', '/api/salao/relatorio?de=' + hoje + '&ate=' + hoje, undefined, A);
    ok(r.status === 200 && r.json.contas >= 1 && r.json.semTaxa >= 1, 'relatório do dia com as contas fechadas', r.json && { contas: r.json.contas, vendas: r.json.vendas, taxa: r.json.taxa, semTaxa: r.json.semTaxa });
    if (emp.tipo === 'pizzaria') ok(r.json.rodizio.fornadas >= 1 && r.json.rodizio.fornadasPorSabor.length >= 1 && r.json.rodizio.mesasSoDoce >= 1 && r.json.rodizio.mesasPausa >= 1, 'relatório: pizzas que saíram do forno e mesas em pausa / só doce', r.json.rodizio);

    console.log('\n10. Tablet');
    r = await req('POST', '/api/salao/mesas/' + m1.id + '/tablet', {}, A);
    ok(r.status === 200 && /^\d{6}$/.test(r.json.codigo), 'código de pareamento de 6 números', r.json);
    const cod = r.json.codigo;
    r = await req('POST', '/api/tablet/parear', { codigo: cod });
    const ck = String((r.headers['set-cookie'] || [])[0] || '').split(';')[0];
    ok(r.status === 200 && ck.startsWith('pp_tablet='), 'tablet pareado (cookie)', r.json);
    r = await req('GET', '/api/tablet/eu', undefined, ck);
    ok(r.json && r.json.mesa && r.json.mesa.token === m1.token && r.json.pin === true, 'tablet sabe a mesa e que tem PIN', r.json);
    r = await req('POST', '/api/tablet/parear', { codigo: cod });
    ok(r.status === 400, 'código não serve duas vezes', r.status);
    r = await req('POST', '/api/tablet/pin', { pin: '0000' }, ck);
    ok(r.status === 403, 'PIN errado recusado', r.status);
    r = await req('POST', '/api/tablet/pin', { pin: '1234' }, ck);
    ok(r.status === 200, 'PIN certo libera a saída', r.status);

    console.log('\n11. Limite de mesas da faixa e módulo desligado');
    await ctl.query("UPDATE empresa_adicionais SET faixa = 0 WHERE empresa_id = $1 AND codigo = 'salao'", [emp.id]);
    await ctl.query("UPDATE adicionais SET faixas = jsonb_set(faixas, '{0,mesas}', '2'::jsonb) WHERE codigo = 'salao'");
    await ctl.query("SELECT pg_notify('saas_eventos', '{\"k\":\"empresas\"}')").catch(() => {});
    await new Promise((ok2) => setTimeout(ok2, 1500));
    const ativas = (await db.query('SELECT COUNT(*)::int AS n FROM mesas WHERE ativo')).rows[0].n;
    r = await req('POST', '/api/salao/mesas', { numero: 'L' + ini }, A);
    ok(ativas >= 2 ? r.status === 403 : true, 'faixa de 2 mesas: não cadastra a ' + (ativas + 1) + 'ª', r.status);
    await ctl.query("UPDATE adicionais SET faixas = jsonb_set(faixas, '{0,mesas}', '15'::jsonb) WHERE codigo = 'salao'");
    await ctl.query("UPDATE empresa_adicionais SET situacao = 'desligado' WHERE empresa_id = $1", [emp.id]);
    await ctl.query("SELECT pg_notify('saas_eventos', '{\"k\":\"empresas\"}')").catch(() => {});
    await new Promise((ok2) => setTimeout(ok2, 1500));
    r = await req('GET', '/api/mesa/' + m1.token);
    ok(r.json && r.json.indisponivel, 'módulo desligado: a mesa só mostra o cardápio', r.json);
    r = await req('POST', '/api/mesa/' + m1.token + '/pedidos', { token: token(), codigo: codigo(), itens });
    ok(r.status === 403, 'módulo desligado: pedido pela mesa recusado', r.status);
    r = await req('GET', '/api/salao', undefined, G);
    ok(r.status === 200 && r.json.ligado === false, 'o mapa ainda abre (para fechar contas abertas)', r.status);
  } finally {
    // limpeza: pedidos, contas e mesas do teste; sessões e o garçom; módulos como estavam
    if (mesasCriadas.length) {
      const contas = (await db.query('SELECT id FROM contas_mesa WHERE mesa_id = ANY($1)', [mesasCriadas])).rows.map((x) => x.id);
      if (contas.length) { await db.query('DELETE FROM pedidos WHERE mesa_conta_id = ANY($1)', [contas]); await db.query('DELETE FROM contas_mesa WHERE id = ANY($1)', [contas]); }
      await db.query('DELETE FROM mesas WHERE id = ANY($1)', [mesasCriadas]);
      await db.query("DELETE FROM config WHERE chave LIKE 'chamado-mesa-%'");
    }
    await db.query('DELETE FROM sessoes WHERE token = ANY($1)', [[tAdm, tGar]]);
    await db.query('DELETE FROM equipe WHERE id = $1', [gar.id]);
    await ctl.query('DELETE FROM empresa_adicionais WHERE empresa_id = $1', [emp.id]);
    for (const x of antes) await ctl.query('INSERT INTO empresa_adicionais SELECT * FROM json_populate_record(NULL::empresa_adicionais, $1)', [JSON.stringify(x)]);
    await ctl.query("SELECT pg_notify('saas_eventos', '{\"k\":\"empresas\"}')").catch(() => {});
    await db.end(); await ctl.end();
  }
  console.log('\n' + (passos - falhas) + '/' + passos + ' ok' + (falhas ? ' — ' + falhas + ' falha(s)' : ''));
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error('ERRO:', e.stack || e.message); process.exit(2); });
