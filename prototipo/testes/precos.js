'use strict';
/*
 * Teste da conta da pizza (sem servidor): tamanhos da loja, preço por tamanho e a regra do meio a meio.
 *
 *   node testes/precos.js
 *
 * Confere src/tamanhos.js (a conta única do site, do garçom, da gestão e do servidor) contra uma conta de referência
 * escrita aqui à parte, e o precos.js (confere do servidor) com pedidos montados como o site monta:
 *  - as três regras (maior, média, proporcional) com 1 a 4 sabores e o arredondamento em centavos;
 *  - loja com 4 tamanhos (broto, média, grande, família), máximo de sabores por tamanho, tamanho que não existe;
 *  - cardápio antigo (b = broto, g = grande; src/data.json, o da instalação) igual à conta de antes, e a migração
 *    (normaliza) sem mudar nenhum preço;
 *  - promoção por tamanho; preço do salão por tamanho e no formato antigo { g, b };
 *  - a mesma conta carregada como no navegador (window.PPPizza) e como no Node (require).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..');
const PIZZA = require(path.join(RAIZ, 'src', 'tamanhos.js'));
const criaPrecos = require(path.join(RAIZ, 'precos.js'));

let falhas = 0, passos = 0;
const ok = (cond, msg, extra) => { passos++; if (cond) console.log('  ✓ ' + msg); else { falhas++; console.log('  ✗ ' + msg + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 400) : '')); } };
const copia = (o) => JSON.parse(JSON.stringify(o));
let semente = 7;
const rnd = () => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; };
const escolhe = (l) => l[Math.floor(rnd() * l.length)];

// conta de referência (independente da de src/tamanhos.js): centavos inteiros, arredondamento "meio para cima"
function referencia(vals, regra) {
  const c = vals.map((v) => Math.round(v * 100));
  if (!c.length) return 0;
  if (regra === 'media') return Math.round(c.reduce((a, b) => a + b, 0) / c.length) / 100;
  if (regra === 'proporcional') return c.map((x) => Math.round(x / c.length)).reduce((a, b) => a + b, 0) / 100;
  return Math.max(...c) / 100;
}

// pedido como o validaPedido do servidor devolve, com os valores que o site calculou
function pedido(D, itens, extra) {
  const P = criaPrecos(D);
  const sub = Math.round(itens.reduce((s, i) => s + i.valor, 0) * 100) / 100;
  const v = Object.assign({ modo: 'retirada', itens, subtotal: sub, desconto: 0, taxa: 0, freteGratis: false, total: sub, promocoes: [], cupom: '', km: null, geo: null }, extra || {});
  return { v, P };
}
const AGORA = Date.parse('2026-12-09T22:00:00Z'); // quarta, 19h em Brasília

/* ------------------------------------------------------------------ */
console.log('1. Regras do meio a meio (valorSabores)');
const casos = [
  [[40, 50], { maior: 50, media: 45, proporcional: 45 }],
  [[35.95, 42.9], { maior: 42.9, media: 39.43, proporcional: 39.43 }],
  [[10.01, 10.01, 10.01], { maior: 10.01, media: 10.01, proporcional: 10.02 }],
  [[40, 45, 59.9], { maior: 59.9, media: 48.3, proporcional: 48.3 }],
  [[39.9, 44.9, 49.9, 62.5], { maior: 62.5, media: 49.3, proporcional: 49.32 }], // quartos de .,5 centavo: cada um arredonda,
  [[33.33, 33.33, 33.34, 10], { maior: 33.34, media: 27.5, proporcional: 27.5 }],
  [[49.9], { maior: 49.9, media: 49.9, proporcional: 49.9 }]
];
for (const [vals, esp] of casos) for (const r of ['maior', 'media', 'proporcional']) ok(PIZZA.valorSabores(vals, r) === esp[r], r + ' de ' + vals.join(' + ') + ' = ' + esp[r], PIZZA.valorSabores(vals, r));
for (let k = 0; k < 400; k++) {
  const n = 1 + Math.floor(rnd() * 4), vals = Array.from({ length: n }, () => Math.round((20 + rnd() * 80) * 100) / 100), r = escolhe(['maior', 'media', 'proporcional']);
  if (PIZZA.valorSabores(vals, r) !== referencia(vals, r)) { ok(false, 'sorteio ' + r + ' ' + vals.join(' + '), [PIZZA.valorSabores(vals, r), referencia(vals, r)]); break; }
  if (k === 399) ok(true, '400 combinações sorteadas (1 a 4 sabores, as três regras) iguais à conta de referência');
}
ok(PIZZA.regra({ config: {} }) === 'maior' && PIZZA.regra({ config: { regraMeio: 'xyz' } }) === 'maior', 'sem regra (ou regra estranha) = maior, como sempre foi');

/* ------------------------------------------------------------------ */
console.log('\n2. Cardápio antigo (b/g): igual à conta de antes');
const ANTIGO = JSON.parse(fs.readFileSync(path.join(RAIZ, 'src', 'data.json'), 'utf8'));
{
  const P = criaPrecos(ANTIGO);
  const sab = ANTIGO.sabores.filter((s) => s.ativo !== false);
  const contaVelha = (p) => { // a conta que existia em precos.js e app.js antes dos tamanhos configuráveis
    const vals = p.sabores.map((id) => { const s = ANTIGO.sabores.find((x) => x.id === id); return s ? (p.tamanho === 'broto' ? s.b : s.g) : null; }).filter((v) => v != null);
    if (!vals.length) return 0;
    return Math.max(...vals) + ((ANTIGO.bordas.find((b) => b.id === p.borda) || ANTIGO.bordas[0]).preco || 0) + ((ANTIGO.massas.find((m) => m.id === p.massa) || ANTIGO.massas[0]).preco || 0);
  };
  let dif = 0, n = 0;
  for (let k = 0; k < 600; k++) {
    const tamanho = escolhe(['broto', 'grande']);
    const ss = sab.filter((s) => (tamanho === 'broto' ? s.b : s.g) != null);
    const p = { tamanho, sabores: rnd() < 0.5 ? [escolhe(ss).id] : [escolhe(ss).id, escolhe(ss).id], borda: escolhe(ANTIGO.bordas).id, massa: escolhe(ANTIGO.massas).id };
    n++;
    if (Math.abs(P.precoPizza(p) - contaVelha(p)) > 0.001) dif++;
  }
  ok(dif === 0, n + ' pizzas sorteadas do cardápio da instalação: mesmo preço da conta antiga', dif);
  ok(PIZZA.tamanhos(ANTIGO).map((t) => t.id + ':' + t.maxSabores + ':' + t.fatias).join() === 'broto:2:4,grande:2:8', 'tamanhos lidos do formato antigo (maxSabores e fatias soltos na config)', PIZZA.tamanhos(ANTIGO));
  ok(PIZZA.escala(ANTIGO, 'broto') === 0.8 && PIZZA.escala(ANTIGO, 'grande') === 1, 'desenho: broto 0,8 e grande 1, como antes');
  const s = ANTIGO.sabores.find((x) => x.b != null && x.g != null);
  const { v, P: P2 } = pedido(ANTIGO, [{ qtd: 2, tipo: 'pizza', nome: 'Pizza Grande', tamanho: 'grande', sabores: [s.id], borda: 'sem', massa: ANTIGO.massas[0].id, valor: s.g * 2 }]);
  const c = P2.confere(v, AGORA, null);
  ok(c.oficial.subtotal === Math.round(s.g * 2 * 100) / 100 && !c.motivos.some((m) => /Preço|fora do cardápio/.test(m)), 'pedido do cardápio antigo conferido sem aviso de preço', c.motivos);
  const N = PIZZA.normaliza(copia(ANTIGO));
  let mud = 0;
  for (const x of ANTIGO.sabores) for (const t of ['broto', 'grande']) if (PIZZA.precoSabor(x, t) !== PIZZA.precoSabor(N.sabores.find((y) => y.id === x.id), t)) mud++;
  ok(mud === 0, 'migração (normaliza): nenhum preço muda', mud);
  ok(N.sabores.every((x) => x.precos && 'broto' in x.precos && 'grande' in x.precos && x.b === x.precos.broto && x.g === x.precos.grande), 'migração: precos por tamanho, com b e g espelhados');
  ok(JSON.stringify(PIZZA.normaliza(copia(N))) === JSON.stringify(N), 'migração é idempotente');
  ok(require(path.join(RAIZ, 'cardapio.js')).confere(N).length === 0 && require(path.join(RAIZ, 'cardapio.js')).confere(ANTIGO).length === 0, 'validação do cardápio aceita o antigo e o migrado');
}

/* ------------------------------------------------------------------ */
console.log('\n3. Loja com 4 tamanhos');
const NOVO = PIZZA.normaliza(copia(ANTIGO));
NOVO.config.tamanhos = [
  { id: 'broto', nome: 'Broto', desc: '25 cm', cm: 25, fatias: 4, maxSabores: 1, ordem: 0 },
  { id: 'media', nome: 'Média', desc: '30 cm', cm: 30, fatias: 6, maxSabores: 2, ordem: 1 },
  { id: 'grande', nome: 'Grande', desc: '35 cm', cm: 35, fatias: 8, maxSabores: 3, ordem: 2 },
  { id: 'familia', nome: 'Família', desc: '40 cm', cm: 40, fatias: 12, maxSabores: 4, ordem: 3 }
];
NOVO.sabores.forEach((s, k) => { if (s.precos.grande != null) { s.precos.media = Math.round((s.precos.grande - 8.05) * 100) / 100; s.precos.familia = k % 7 === 0 ? null : Math.round((s.precos.grande + 12.95) * 100) / 100; } });
PIZZA.normaliza(NOVO);
ok(require(path.join(RAIZ, 'cardapio.js')).confere(NOVO).length === 0, 'validação aceita o cardápio de 4 tamanhos', require(path.join(RAIZ, 'cardapio.js')).confere(NOVO));
ok(PIZZA.tamanhos(NOVO).map((t) => t.id).join() === 'broto,media,grande,familia' && PIZZA.maxSabores(NOVO, 'familia') === 4 && PIZZA.fatias(NOVO, 'media') === 6, 'tamanhos, máximos e fatias');
ok(PIZZA.escala(NOVO, 'broto') === 0.8 && PIZZA.escala(NOVO, 'familia') === 1 && PIZZA.escala(NOVO, 'media') > 0.8 && PIZZA.escala(NOVO, 'grande') < 1, 'escala do desenho cresce com os centímetros');
const salgados = NOVO.sabores.filter((s) => s.ativo !== false && !s.esgotado && s.precos.familia != null && s.precos.broto != null);
for (const regra of ['maior', 'media', 'proporcional']) {
  NOVO.config.regraMeio = regra;
  const P = criaPrecos(NOVO);
  let ruins = 0, n = 0;
  const itens = [];
  for (let k = 0; k < 120; k++) {
    const t = escolhe(PIZZA.tamanhos(NOVO));
    const sabs = Array.from({ length: 1 + Math.floor(rnd() * t.maxSabores) }, () => escolhe(salgados).id);
    const b = escolhe(NOVO.bordas), m = escolhe(NOVO.massas);
    const esperado = Math.round((referencia(sabs.map((id) => NOVO.sabores.find((s) => s.id === id).precos[t.id]), regra) + (b.preco || 0) + (m.preco || 0)) * 100) / 100;
    const p = { tamanho: t.id, sabores: sabs, borda: b.id, massa: m.id };
    n++;
    if (P.precoPizza(p) !== esperado) { ruins++; if (ruins < 3) console.log('    ', regra, p, P.precoPizza(p), esperado); }
    if (k < 6) itens.push({ qtd: 1 + (k % 2), tipo: 'pizza', nome: 'Pizza ' + t.nome, tamanho: t.id, sabores: sabs, borda: b.id, massa: m.id, valor: Math.round(esperado * (1 + (k % 2)) * 100) / 100 });
  }
  ok(ruins === 0, regra + ': ' + n + ' pizzas sorteadas (1 a 4 sabores, 4 tamanhos) iguais à conta de referência', ruins);
  const { v } = pedido(NOVO, itens);
  const c = P.confere(v, AGORA, null);
  ok(!c.motivos.some((x) => /Preço|fora do cardápio|máximo|Total do site/.test(x)) && !c.pagaMenos && Math.abs(c.oficial.subtotal - v.subtotal) < 0.001, regra + ': pedido do site conferido pelo servidor sem aviso (' + itens.length + ' linhas, subtotal ' + v.subtotal.toFixed(2) + ')', c.motivos);
}
NOVO.config.regraMeio = 'media';
{
  const P = criaPrecos(NOVO);
  const [a, b2] = salgados.slice(0, 2);
  const certo = referencia([a.precos.media, b2.precos.media], 'media');
  let { v } = pedido(NOVO, [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Média', tamanho: 'media', sabores: [a.id, b2.id], borda: 'sem', massa: NOVO.massas[0].id, valor: Math.max(a.precos.media, b2.precos.media) - 5 }]);
  let c = P.confere(v, AGORA, null);
  ok(c.pagaMenos && c.motivos.some((x) => /^Preço de Pizza Média/.test(x)) && Math.abs(c.oficial.total - certo) < 0.001, 'preço menor que a regra (média): aviso e vale a conta do servidor (' + certo.toFixed(2) + ')', c);
  ({ v } = pedido(NOVO, [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Gigante', tamanho: 'gigante', sabores: [a.id], borda: 'sem', valor: 10 }]));
  c = P.confere(v, AGORA, null);
  ok(c.motivos.some((x) => /^Tamanho fora do cardápio \(gigante\)/.test(x)), 'tamanho que a loja não tem: aviso', c.motivos);
  ({ v } = pedido(NOVO, [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Média', tamanho: 'media', sabores: [a.id, b2.id, salgados[2].id], borda: 'sem', valor: 60 }]));
  c = P.confere(v, AGORA, null);
  ok(c.motivos.some((x) => /acima do máximo do tamanho \(2\)/.test(x)), 'média com 3 sabores (máximo 2): aviso', c.motivos);
  ({ v } = pedido(NOVO, [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Broto', tamanho: 'broto', sabores: [a.id, b2.id], borda: 'sem', valor: 60 }]));
  c = P.confere(v, AGORA, null);
  ok(c.motivos.some((x) => /acima do máximo do tamanho \(1\)/.test(x)), 'broto com 2 sabores (máximo 1): aviso', c.motivos);
  const semFamilia = NOVO.sabores.find((s) => s.precos.grande != null && s.precos.familia == null && s.ativo !== false && !s.esgotado);
  ({ v } = pedido(NOVO, [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Família', tamanho: 'familia', sabores: [semFamilia.id], borda: 'sem', valor: 80 }]));
  c = P.confere(v, AGORA, null);
  ok(c.motivos.some((x) => /^Pizza com sabor ou tamanho fora do cardápio/.test(x)), 'sabor sem preço no tamanho: aviso', c.motivos);
}

/* ------------------------------------------------------------------ */
console.log('\n4. Promoção por tamanho');
{
  const D = copia(NOVO);
  D.promocoes = [{ id: 'fam10', nome: 'Família 10%', ativa: true, quando: { dias: [], horaIni: '', horaFim: '', dataIni: '', dataFim: '', canal: 'todos', cupom: '' }, condicao: { tipo: 'itens', valorMin: 0, slots: [{ qtd: 1, tipo: 'pizza', tamanho: 'familia', categorias: [], sabores: [], itens: [] }] }, recompensa: { tipo: 'desconto_pct', valor: 10 }, regras: { acumula: false, prioridade: 1, maxPorPedido: 1 } }];
  ok(require(path.join(RAIZ, 'cardapio.js')).confere(D).length === 0, 'promoção com o tamanho novo é aceita na validação');
  const P = criaPrecos(D);
  const [a, b2] = salgados;
  const pf = P.precoPizza({ tamanho: 'familia', sabores: [a.id, b2.id], borda: 'sem', massa: D.massas[0].id });
  const pm = P.precoPizza({ tamanho: 'media', sabores: [a.id], borda: 'sem', massa: D.massas[0].id });
  const desc = Math.round(pf * 10) / 100;
  const sub = Math.round((pf + pm) * 100) / 100;
  const { v } = pedido(D, [
    { qtd: 1, tipo: 'pizza', nome: 'Pizza Família', tamanho: 'familia', sabores: [a.id, b2.id], borda: 'sem', massa: D.massas[0].id, valor: pf },
    { qtd: 1, tipo: 'pizza', nome: 'Pizza Média', tamanho: 'media', sabores: [a.id], borda: 'sem', massa: D.massas[0].id, valor: pm }
  ], { desconto: desc, total: Math.round((sub - desc) * 100) / 100, promocoes: [{ nome: 'Família 10%', valor: desc }] });
  const c = P.confere(v, AGORA, null);
  ok(c.ok && Math.abs(c.oficial.desconto - desc) < 0.001, 'desconto da família (10% de ' + pf.toFixed(2) + ') aceito; a média fica fora', c);
  const { v: v2 } = pedido(D, [{ qtd: 1, tipo: 'pizza', nome: 'Pizza Média', tamanho: 'media', sabores: [a.id], borda: 'sem', massa: D.massas[0].id, valor: pm }], { desconto: Math.round(pm * 10) / 100, total: pm - Math.round(pm * 10) / 100 });
  const c2 = P.confere(v2, AGORA, null);
  ok(c2.motivos.some((x) => /^Desconto do site/.test(x)), 'a mesma promoção numa média: o servidor não aceita o desconto', c2.motivos);
  const D2 = copia(D); D2.config.tamanhos = D2.config.tamanhos.filter((t) => t.id !== 'familia');
  ok(require(path.join(RAIZ, 'cardapio.js')).confere(D2).some((x) => /tamanho que não existe mais/.test(x)), 'tirar o tamanho que uma promoção usa: a validação avisa');
}

/* ------------------------------------------------------------------ */
console.log('\n5. Salão');
{
  const D = copia(NOVO);
  const [a, b2] = salgados;
  const sa = D.sabores.find((s) => s.id === a.id), sb = D.sabores.find((s) => s.id === b2.id);
  sa.precoSalao = { media: 70, familia: 95.5 };
  sb.precoSalao = { g: 66.6 }; // formato antigo: { g, b }
  const salao = Object.assign({}, D, { sabores: D.sabores.map((s) => PIZZA.saborNoSalao(s, D)) }); // como o loja.js (paraCanal)
  ok(PIZZA.precoSabor(salao.sabores.find((s) => s.id === a.id), 'media') === 70 && PIZZA.precoSabor(salao.sabores.find((s) => s.id === a.id), 'grande') === a.precos.grande, 'preço do salão por tamanho; sem preço no salão = o do delivery');
  ok(PIZZA.precoSabor(salao.sabores.find((s) => s.id === b2.id), 'grande') === 66.6 && PIZZA.precoSabor(salao.sabores.find((s) => s.id === b2.id), 'media') === b2.precos.media, 'preço do salão no formato antigo { g } vale para o grande');
  const P = criaPrecos(salao);
  ok(P.precoPizza({ tamanho: 'media', sabores: [a.id, b2.id], borda: 'sem', massa: D.massas[0].id }) === referencia([70, b2.precos.media], 'media') + (D.massas[0].preco || 0), 'meio a meio no salão: regra média com o preço do salão');
  const D3 = PIZZA.normaliza(copia(D));
  ok(D3.sabores.find((s) => s.id === b2.id).precoSalao.grande === 66.6 && require(path.join(RAIZ, 'cardapio.js')).confere(D3).length === 0, 'migração leva o { g } do salão para { grande }');
}

/* ------------------------------------------------------------------ */
console.log('\n6. A mesma conta no navegador e no servidor');
{
  const janela = {};
  vm.runInNewContext(fs.readFileSync(path.join(RAIZ, 'src', 'tamanhos.js'), 'utf8'), { window: janela });
  const B = janela.PPPizza;
  ok(B && typeof B.precoPizza === 'function', 'src/tamanhos.js carregado como no navegador (window.PPPizza)');
  let dif = 0;
  for (const regra of ['maior', 'media', 'proporcional']) {
    NOVO.config.regraMeio = regra;
    const sabor = (id) => NOVO.sabores.find((s) => s.id === id);
    for (let k = 0; k < 100; k++) {
      const t = escolhe(PIZZA.tamanhos(NOVO));
      const p = { tamanho: t.id, sabores: Array.from({ length: 1 + Math.floor(rnd() * t.maxSabores) }, () => escolhe(salgados).id) };
      if (B.precoPizza(NOVO, p, sabor, 3.5) !== PIZZA.precoPizza(NOVO, p, sabor, 3.5)) dif++;
    }
  }
  ok(dif === 0, '300 pizzas: navegador e servidor dão o mesmo centavo', dif);
  const usa = (f, re) => re.test(fs.readFileSync(path.join(RAIZ, f), 'utf8'));
  ok(usa('src/app.js', /PPPizza\.precoPizza\(D, p, sabor/) && !usa('src/app.js', /tam === 'broto' \? s\.b : s\.g/), 'site (app.js) usa a conta única');
  ok(usa('src/garcom/garcom.js', /PPPizza\.precoPizza\(D, l,/) && !usa('src/garcom/garcom.js', /=== 'broto' \? s\.b : s\.g/), 'garçom usa a conta única');
  ok(usa('precos.js', /PIZZA\.precoPizza\(D, p, sabor/), 'servidor (precos.js) usa a conta única');
  ok(usa('src/gestao/cardapio.js', /PPPizza\.normaliza\(RASC\)/) && usa('src/gestao/cardapio.js', /PPPizza\.valorSabores/), 'gestão usa a conta única (migração e exemplo da regra)');
}

console.log('\n' + (falhas ? falhas + ' falha(s) em ' + passos + ' verificações' : 'Tudo certo: ' + passos + ' verificações'));
process.exit(falhas ? 1 : 0);
