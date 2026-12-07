'use strict';
/*
 * Ponta a ponta dos tamanhos da pizza e da regra do meio a meio, contra o servidor rodando (node server.js):
 *
 *   node testes/pizza-tamanhos-api.js [empresa] [--manter]   (padrão: teste-f2-tamanhos; nunca a de produção)
 *
 * Cria a empresa de teste pelo portal se ela não existir (sessão de operador gravada direto no banco de controle).
 * Depois: pedido com o cardápio modelo (formato antigo b/g) conferido sem aviso; publica pela gestão um cardápio com
 * 4 tamanhos (broto, média, grande, família) e a regra "média", com preço de salão por tamanho; confere que o site e
 * o garçom recebem a conta única (PPPizza) e a configuração; pedidos do site certos (sem aviso), com preço menor
 * (vale a conta do servidor), tamanho inexistente e sabores demais (avisos); e a mesa do salão (QR) com o preço do
 * salão pela regra média, recusando sabores acima do máximo. No fim volta o cardápio que a empresa tinha e apaga as
 * mesas e sessões que criou.
 */
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
try { for (const l of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { /* sem .env */ }
const { Client } = require(path.join(RAIZ, 'node_modules', 'pg'));
const PIZZA = require(path.join(RAIZ, 'src', 'tamanhos.js'));
const SLUG = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'teste-f2-tamanhos';
const MANTER = process.argv.includes('--manter'); // deixa o cardápio de 4 tamanhos publicado (para ver no navegador)
if (SLUG === 'pereira' || !SLUG.startsWith('teste')) { console.error('Use uma empresa de teste (teste-...).'); process.exit(1); }
const PORTA = +process.env.PORT || 5180;
const BASE = process.env.DATABASE_URL || 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD || '') + '@127.0.0.1:5433/pizzaria';
const comBanco = (u, b) => u.replace(/\/[^/?]*(\?|$)/, '/' + b + '$1');

let falhas = 0, passos = 0;
const ok = (cond, msg, extra) => { passos++; if (cond) console.log('  ✓ ' + msg); else { falhas++; console.log('  ✗ ' + msg + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 500) : '')); } };
function req(metodo, caminho, corpo, cookie, host) {
  host = host || SLUG + '.localhost';
  return new Promise((resolve, reject) => {
    const dados = corpo === undefined ? null : Buffer.from(JSON.stringify(corpo));
    const r = http.request({ host: '127.0.0.1', port: PORTA, path: caminho, method: metodo, headers: Object.assign({ Host: host + ':' + PORTA, Origin: 'http://' + host + ':' + PORTA, 'X-Forwarded-For': '10.9.' + (1 + Math.floor(Math.random() * 250)) + '.' + (1 + Math.floor(Math.random() * 250)) }, dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {}, cookie ? { Cookie: cookie } : {}) }, (res) => {
      const partes = [];
      res.on('data', (d) => partes.push(d));
      res.on('end', () => { const t = Buffer.concat(partes).toString(); let j = null; try { j = JSON.parse(t); } catch (e) { /* html */ } resolve({ status: res.statusCode, json: j, texto: t }); });
    });
    r.on('error', reject);
    if (dados) r.write(dados);
    r.end();
  });
}
const token = () => crypto.randomBytes(12).toString('hex');
const codigo = () => '#F' + crypto.randomBytes(2).toString('hex').toUpperCase();
const cent = (v) => Math.round(v * 100) / 100;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const ctl = new Client({ connectionString: comBanco(BASE, 'saas') });
  await ctl.connect();
  let emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [SLUG])).rows[0];
  if (!emp) {
    console.log('Criando a empresa ' + SLUG + ' pelo portal');
    const op = (await ctl.query("SELECT * FROM operadores WHERE ativo AND papel = 'admin' ORDER BY id LIMIT 1")).rows[0];
    if (!op) throw new Error('nenhum operador administrador no banco de controle');
    const t = crypto.randomBytes(32).toString('base64url');
    await ctl.query("INSERT INTO sessoes_saas (token_hash, tipo, usuario_id, expira) VALUES ($1, 'op', $2, now() + interval '10 minutes')", [crypto.createHash('sha256').update(t).digest('hex'), op.id]);
    const r = await req('POST', '/api/portal/empresas', { nome: 'Teste F2 Tamanhos', slug: SLUG, tipo: 'pizzaria', telefone: '11999999999', testeDias: 30 }, 'pp_op=' + t, 'admin.localhost');
    await ctl.query('DELETE FROM sessoes_saas WHERE token_hash = $1', [crypto.createHash('sha256').update(t).digest('hex')]);
    if (r.status !== 201) throw new Error('não criou a empresa: ' + r.status + ' ' + r.texto.slice(0, 300));
    emp = (await ctl.query('SELECT * FROM empresas WHERE slug = $1', [SLUG])).rows[0];
  }
  await req('GET', '/api/status');
  const db = new Client({ connectionString: emp.banco_url || comBanco(BASE, emp.banco) });
  await db.connect();
  const admin = (await db.query('SELECT * FROM equipe WHERE admin AND ativo ORDER BY id LIMIT 1')).rows[0];
  const tAdm = crypto.randomBytes(32).toString('base64url');
  await db.query("INSERT INTO sessoes (token, usuario, nome, admin, expira) VALUES ($1, $2, 'Teste F2', true, now() + interval '1 hour')", [tAdm, String(admin.id)]);
  const A = 'pp_sess=' + tAdm;
  const mesasCriadas = [];
  let original = null;
  const buscaPedido = async (cod) => (await db.query('SELECT dados, total FROM pedidos WHERE codigo = $1 ORDER BY id DESC LIMIT 1', [cod])).rows[0];
  const pedeSite = async (D, itens, extra) => {
    const sub = cent(itens.reduce((s, i) => s + i.valor, 0));
    const cod = codigo();
    const r = await req('POST', '/api/pedidos', Object.assign({ token: token(), codigo: cod, modo: 'retirada', cliente: { nome: 'Cliente Teste F2', fone: '11988887777' }, pagamento: { forma: 'pix' }, itens, subtotal: sub, desconto: 0, taxa: 0, total: sub }, extra || {}));
    return { r, p: r.status < 300 ? await buscaPedido(cod) : null, sub };
  };
  try {
    console.log('Empresa: ' + SLUG + ' (' + emp.tipo + ')');
    let r = await req('GET', '/api/cardapio', undefined, A);
    if (r.status !== 200) throw new Error('GET /api/cardapio: ' + r.status);
    original = { versao: r.json.versao, dados: r.json.dados };

    console.log('\n1. Cardápio no formato antigo (b/g)');
    const velho = JSON.parse(JSON.stringify(original.dados));
    velho.sabores.forEach((s) => { const p = s.precos || {}; if (s.b == null && p.broto != null) s.b = p.broto; if (s.g == null && p.grande != null) s.g = p.grande; delete s.precos; delete s.precoSalao; });
    delete velho.config.regraMeio;
    velho.config.tamanhos = [{ id: 'broto', nome: 'Broto', desc: '25 cm · 4 fatias' }, { id: 'grande', nome: 'Grande', desc: '8 fatias' }];
    velho.config.maxSabores = { broto: 2, grande: 2 }; velho.config.fatias = { broto: 4, grande: 8 };
    velho.config.pedidoMinimo = 0;
    velho.promocoes = [];
    r = await req('PUT', '/api/cardapio', { versao: original.versao, dados: velho }, A);
    ok(r.status === 200, 'publica o cardápio só com b/g (como os antigos)', r.json);
    let versao = r.json && r.json.versao;
    const ativos = velho.sabores.filter((s) => s.ativo !== false && !s.esgotado && s.b != null && s.g != null);
    const [s1, s2, s3, s4] = ativos;
    const borda0 = velho.bordas[0].id, massa0 = velho.massas[0].id;
    let res = await pedeSite(velho, [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Grande', detalhe: '½ ' + s1.nome + ' + ½ ' + s2.nome, tamanho: 'grande', sabores: [s1.id, s2.id], borda: borda0, massa: massa0, valor: Math.max(s1.g, s2.g) }]);
    ok(res.r.status === 201 && res.p && !res.p.dados.conferencia, 'meio a meio grande pelo mais caro: sem aviso (' + Math.max(s1.g, s2.g).toFixed(2) + ')', res.p && res.p.dados.conferencia);

    console.log('\n2. Publica 4 tamanhos, regra média e preço de salão por tamanho (pela gestão)');
    const novo = PIZZA.normaliza(JSON.parse(JSON.stringify(velho)));
    novo.config.tamanhos = [
      { id: 'broto', nome: 'Broto', desc: '25 cm · 4 fatias', cm: 25, fatias: 4, maxSabores: 1, ordem: 0 },
      { id: 'media', nome: 'Média', desc: '30 cm · 6 fatias', cm: 30, fatias: 6, maxSabores: 2, ordem: 1 },
      { id: 'grande', nome: 'Grande', desc: '35 cm · 8 fatias', cm: 35, fatias: 8, maxSabores: 3, ordem: 2 },
      { id: 'familia', nome: 'Família', desc: '40 cm · 12 fatias', cm: 40, fatias: 12, maxSabores: 4, ordem: 3 }
    ];
    novo.config.regraMeio = 'media';
    novo.sabores.forEach((s) => { if (s.precos.grande != null) { s.precos.media = cent(s.precos.grande - 7.95); s.precos.familia = cent(s.precos.grande + 14.45); } });
    novo.sabores.find((s) => s.id === s1.id).precoSalao = { media: cent(s1.g - 2.1) };
    PIZZA.normaliza(novo);
    r = await req('PUT', '/api/cardapio', { versao, dados: novo }, A);
    ok(r.status === 200, 'publicado', r.json);
    versao = r.json && r.json.versao;
    r = await req('PUT', '/api/cardapio', { versao, dados: Object.assign({}, novo, { config: Object.assign({}, novo.config, { regraMeio: 'mais-barato' }) }) }, A);
    ok(r.status === 400 && /meio a meio/i.test(JSON.stringify(r.json)), 'regra inválida: a publicação é recusada', r.json);
    await espera(300);
    r = await req('GET', '/');
    const pp = JSON.parse((r.texto.match(/<script type="application\/json" id="pp-data">([\s\S]*?)<\/script>/) || [])[1] || '{}');
    ok(r.status === 200 && r.texto.includes('PPPizza') && pp.config && pp.config.regraMeio === 'media' && pp.config.tamanhos.length === 4, 'o site recebe a conta única e os 4 tamanhos com a regra', pp.config && pp.config.tamanhos);
    r = await req('GET', '/garcom');
    ok(r.status === 200 && r.texto.includes('raiz.PPPizza'), 'a página do garçom traz a conta única');
    r = await req('GET', '/gestao');
    ok(r.status === 200 && r.texto.includes('raiz.PPPizza') && r.texto.includes('htmlTamanhosCD'), 'a gestão traz a conta única e o cadastro de tamanhos');

    console.log('\n3. Pedidos do site');
    const D = pp;
    const sab = (id) => D.sabores.find((s) => s.id === id);
    const preco = (t, ids, extra) => PIZZA.precoPizza(D, { tamanho: t, sabores: ids }, sab, extra || 0);
    const pm = preco('media', [s1.id, s2.id]);
    ok(pm === cent(Math.round(((Math.round(sab(s1.id).precos.media * 100) + Math.round(sab(s2.id).precos.media * 100)) / 2)) / 100), 'média meio a meio = média dos dois sabores (' + pm.toFixed(2) + ')');
    const pf = preco('familia', [s1.id, s2.id, s3.id, s4.id]);
    const pg = preco('grande', [s1.id, s2.id, s3.id]);
    res = await pedeSite(D, [
      { qtd: 1, tipo: 'pizza', nome: 'Pizza Média', tamanho: 'media', sabores: [s1.id, s2.id], borda: borda0, massa: massa0, valor: pm },
      { qtd: 2, tipo: 'pizza', nome: 'Pizza Família', tamanho: 'familia', sabores: [s1.id, s2.id, s3.id, s4.id], borda: borda0, massa: massa0, valor: cent(pf * 2) },
      { qtd: 1, tipo: 'pizza', nome: 'Pizza Grande', tamanho: 'grande', sabores: [s1.id, s2.id, s3.id], borda: borda0, massa: massa0, valor: pg }
    ]);
    ok(res.r.status === 201 && res.p && !res.p.dados.conferencia && Math.abs(+res.p.total - res.sub) < 0.001, 'média 2 sabores + 2 família 4 sabores + grande 3 sabores: o servidor fecha no mesmo centavo (' + res.sub.toFixed(2) + ')', res.p && res.p.dados.conferencia);
    res = await pedeSite(D, [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Média', tamanho: 'media', sabores: [s1.id, s2.id], borda: borda0, massa: massa0, valor: cent(pm - 3) }]);
    ok(res.p && res.p.dados.conferencia && res.p.dados.conferencia.valeOServidor && Math.abs(+res.p.total - pm) < 0.001, 'site cobrando menos que a regra: aviso e vale a conta do servidor (' + pm.toFixed(2) + ')', res.p && res.p.dados.conferencia);
    res = await pedeSite(D, [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Gigante', tamanho: 'gigante', sabores: [s1.id], borda: borda0, massa: massa0, valor: 10 }]);
    ok(res.p && res.p.dados.conferencia && res.p.dados.conferencia.motivos.some((m) => /Tamanho fora do cardápio/.test(m)), 'tamanho que a loja não tem: aviso na gestão', res.p && res.p.dados.conferencia);
    res = await pedeSite(D, [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Média', tamanho: 'media', sabores: [s1.id, s2.id, s3.id], borda: borda0, massa: massa0, valor: preco('media', [s1.id, s2.id, s3.id]) }]);
    ok(res.p && res.p.dados.conferencia && res.p.dados.conferencia.motivos.some((m) => /acima do máximo do tamanho \(2\)/.test(m)), 'média com 3 sabores (máximo 2): aviso na gestão', res.p && res.p.dados.conferencia);

    console.log('\n4. Salão (mesa pelo QR)');
    await ctl.query(`INSERT INTO empresa_adicionais (empresa_id, codigo, situacao, faixa, teste_ate, teve_teste, pedido_em, pedido_por)
      VALUES ($1, 'salao', 'teste', 1, (now() + interval '30 days')::date, true, now(), 'pizza-tamanhos-api.js')
      ON CONFLICT (empresa_id, codigo) DO UPDATE SET situacao = 'teste', teste_ate = (now() + interval '30 days')::date`, [emp.id]);
    await ctl.query("SELECT pg_notify('saas_eventos', '{\"k\":\"empresas\"}')");
    await espera(800);
    const numero = 'F2-' + crypto.randomBytes(2).toString('hex');
    r = await req('POST', '/api/salao/mesas', { numero }, A);
    ok(r.status === 201 || r.status === 200, 'mesa criada', r.json);
    const mesa = (await db.query('SELECT * FROM mesas WHERE numero = $1', [numero])).rows[0];
    if (mesa) mesasCriadas.push(mesa.id);
    r = await req('GET', '/api/salao/cardapio', undefined, A);
    const DS = r.json && r.json.dados;
    ok(DS && PIZZA.precoSabor(DS.sabores.find((s) => s.id === s1.id), 'media') === cent(s1.g - 2.1) && PIZZA.precoSabor(DS.sabores.find((s) => s.id === s2.id), 'media') === sab(s2.id).precos.media, 'cardápio do salão: preço de salão na média; sem preço de salão = o do delivery');
    const psal = PIZZA.precoPizza(DS, { tamanho: 'media', sabores: [s1.id, s2.id] }, (id) => DS.sabores.find((s) => s.id === id), 0);
    r = await req('POST', '/api/mesa/' + mesa.token + '/pedidos', { token: token(), codigo: codigo(), itens: [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Média', tamanho: 'media', sabores: [s1.id, s2.id], borda: borda0, massa: massa0, valor: 1 }], total: 1 });
    const conta = r.json && r.json.estado && r.json.estado.conta;
    ok(r.status === 201 && conta && Math.abs(conta.subtotal - psal) < 0.001, 'meio a meio média na mesa: conta do servidor pela regra média com o preço do salão (' + psal.toFixed(2) + ')', r.json);
    r = await req('POST', '/api/mesa/' + mesa.token + '/pedidos', { token: token(), codigo: codigo(), itens: [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Média', tamanho: 'media', sabores: [s1.id, s2.id, s3.id], borda: borda0, massa: massa0, valor: 1 }], total: 1 });
    ok(r.status === 409 && /máximo/.test(r.texto), 'mesa: 3 sabores na média é recusado', r.status + ' ' + r.texto.slice(0, 200));
    r = await req('POST', '/api/mesa/' + mesa.token + '/pedidos', { token: token(), codigo: codigo(), itens: [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Gigante', tamanho: 'gigante', sabores: [s1.id], borda: borda0, massa: massa0, valor: 1 }], total: 1 });
    ok(r.status === 409, 'mesa: tamanho inexistente é recusado', r.status);
  } finally {
    // volta o cardápio que a empresa tinha (vira uma versão nova) e apaga o que o teste criou
    if (original && !MANTER) {
      const v = (await req('GET', '/api/cardapio', undefined, A)).json;
      const r = await req('PUT', '/api/cardapio', { versao: v.versao, dados: original.dados, nota: 'volta do teste pizza-tamanhos-api' }, A);
      console.log('\n(cardápio original de volta: ' + r.status + ')');
    }
    for (const id of mesasCriadas) {
      await db.query('DELETE FROM pedidos WHERE mesa_conta_id IN (SELECT id FROM contas_mesa WHERE mesa_id = $1)', [id]).catch(() => {});
      await db.query('DELETE FROM contas_mesa WHERE mesa_id = $1', [id]).catch(() => {});
      await db.query('DELETE FROM mesas WHERE id = $1', [id]).catch(() => {});
    }
    await db.query("DELETE FROM pedidos WHERE dados->'cliente'->>'nome' = 'Cliente Teste F2'").catch(() => {});
    await db.query('DELETE FROM sessoes WHERE token = $1', [tAdm]);
    await db.end(); await ctl.end();
  }
  console.log('\n' + (falhas ? falhas + ' falha(s) em ' + passos + ' verificações' : 'Tudo certo: ' + passos + ' verificações'));
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
