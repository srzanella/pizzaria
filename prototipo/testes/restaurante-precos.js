'use strict';
/*
 * Testes do tipo RESTAURANTE sem servidor: conferência de preço (precos-restaurante.js) e conferência do cardápio antes
 * de publicar (cardapio-restaurante.js), com o cardápio modelo (src/restaurante/modelo.json).
 *
 *   node testes/restaurante-precos.js
 */
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const criaPrecos = require(path.join(RAIZ, 'precos-restaurante.js'));
const { confere: confereCardapio } = require(path.join(RAIZ, 'cardapio-restaurante.js'));
const TIPOS = require(path.join(RAIZ, 'tipos.js'));
const MODELO = require(path.join(RAIZ, 'src', 'restaurante', 'modelo.json'));

let falhas = 0, passos = 0;
const ok = (cond, msg, extra) => { passos++; if (cond) console.log('  ✓ ' + msg); else { falhas++; console.log('  ✗ ' + msg + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 400) : '')); } };
const copia = (o) => JSON.parse(JSON.stringify(o));
const cent = (v) => Math.round(v * 100) / 100;

// pedido de retirada (sem taxa) com os itens dados; total = soma dos valores, sem desconto
const pedido = (itens, extra) => {
  const sub = cent(itens.reduce((t, i) => t + i.valor, 0));
  return Object.assign({ modo: 'retirada', itens, subtotal: sub, desconto: 0, taxa: 0, total: sub, promocoes: [], freteGratis: false, cupom: '' }, extra || {});
};
const item = (produtoId, valor, extra) => Object.assign({ tipo: 'produto', qtd: 1, nome: produtoId, detalhe: '', obs: '', valor, produtoId, opcoes: [] }, extra || {});
const op = (grupoId, id, qtd) => ({ grupoId, id, qtd: qtd || 1 });
// uma terça-feira, 13h em Brasília (o prato do dia de terça é dia-frango-molho; dias = [2])
const TERCA = Date.parse('2026-12-08T16:00:00Z');

console.log('1. Conferência do cardápio (publicar)');
ok(confereCardapio(copia(MODELO)).length === 0, 'o modelo passa na conferência', confereCardapio(copia(MODELO)));
ok(TIPOS.confere(copia(MODELO)).length === 0, 'tipos.js escolhe a conferência do restaurante');
let d = copia(MODELO); d.tipo = 'hamburgueria';
ok(confereCardapio(d).some((m) => /Tipo do cardápio/.test(m)), 'recusa cardápio de outro tipo');
d = copia(MODELO); d.grupos[0].min = 3; d.grupos[0].max = 1;
ok(confereCardapio(d).length > 0, 'recusa grupo com mínimo maior que o máximo', confereCardapio(d));
d = copia(MODELO); d.produtos[0].grupos = ['grupo-que-nao-existe'];
ok(confereCardapio(d).length > 0, 'recusa produto com grupo que não existe');
d = copia(MODELO); d.produtos[1].id = d.produtos[0].id;
ok(confereCardapio(d).length > 0, 'recusa id de produto repetido');
d = copia(MODELO); d.produtos[0].cat = 'categoria-fantasma';
ok(confereCardapio(d).length > 0, 'recusa produto em categoria que não existe');
d = copia(MODELO); d.grupos[2].opcoes[0].preco = -1;
ok(confereCardapio(d).length > 0, 'recusa preço negativo de opção');
d = copia(MODELO); d.produtos[0].variacoes[0].preco = 'abc';
ok(confereCardapio(d).length > 0, 'recusa preço de variação inválido');
d = copia(MODELO); d.grupos[1].opcoes = [];
ok(confereCardapio(d).length > 0, 'recusa grupo sem opções');
d = copia(MODELO); d.categorias[0].dias = [7];
ok(confereCardapio(d).length > 0, 'recusa dia da semana inválido');
d = copia(MODELO); d.produtos[0].foto = 'javascript:alert(1)';
ok(confereCardapio(d).length > 0, 'recusa foto com endereço estranho');

const P = criaPrecos(copia(MODELO));
const conf = (itens, extra, agora) => P.confere(pedido(itens, extra), agora || TERCA, null);

console.log('\n2. Preço: produto simples e variação');
let r = conf([item('marmita-fit', 22.9)]);
ok(r.ok && !r.pagaMenos, 'produto sem opções no preço certo', r.motivos);
r = conf([item('marmita', 23.9, { variacaoId: 'g', opcoes: [op('g-proteina', 'bife'), op('g-acomp', 'arroz'), op('g-acomp', 'feijao')] })]);
ok(r.ok, 'marmita G (variação) com o mínimo de cada grupo', r.motivos);
r = conf([item('marmita', 18.9, { variacaoId: 'g', opcoes: [op('g-proteina', 'bife'), op('g-acomp', 'arroz'), op('g-acomp', 'feijao')] })]);
ok(!r.ok && r.pagaMenos && r.oficial.itens[0].valor === 23.9, 'variação G com preço da P: paga menos, vale o oficial', r);
r = conf([item('marmita', 18.9, { opcoes: [op('g-proteina', 'bife'), op('g-acomp', 'arroz'), op('g-acomp', 'feijao')] })]);
ok(r.motivos.some((m) => /Tamanho inválido/.test(m)) && r.oficial.itens[0].valor === 23.9, 'sem variação: conta pela maior', r.motivos);
r = conf([item('marmita-fit', 22.9, { variacaoId: 'g' })]);
ok(r.motivos.some((m) => /Tamanho que/.test(m)), 'variação num produto que não tem', r.motivos);
r = conf([item('marmita-fit', 45.8, { qtd: 2 })]);
ok(r.ok && r.oficial.subtotal === 45.8, 'quantidade multiplica a linha', r.motivos);

console.log('\n3. Preço: opções pagas e máximo por opção');
r = conf([item('marmita', 32.9, { variacaoId: 'p', opcoes: [op('g-proteina', 'picanha'), op('g-acomp', 'arroz'), op('g-acomp', 'fritas'), op('g-salada', 'salada-mista')] })]);
ok(r.ok, 'picanha (+7), fritas (+3) e salada (+4) somam no preço', r.motivos);
r = conf([item('marmita', 18.9, { variacaoId: 'p', opcoes: [op('g-proteina', 'picanha'), op('g-acomp', 'arroz'), op('g-acomp', 'fritas')] })]);
ok(r.pagaMenos && r.oficial.itens[0].valor === 28.9, 'opção paga sem cobrar: vale o oficial', r);
r = conf([item('acai-copo', 22.9, { variacaoId: '300', opcoes: [op('g-acai-pagos', 'morango', 2)] })]);
ok(r.ok, 'até 2 unidades da mesma opção (maxOpcao 2)', r.motivos);
r = conf([item('acai-copo', 25.9, { variacaoId: '300', opcoes: [op('g-acai-pagos', 'morango', 3)] })]);
ok(r.motivos.some((m) => /acima do máximo/.test(m)), '3 unidades com maxOpcao 2: aviso', r.motivos);

console.log('\n4. Mínimo e máximo dos grupos');
r = conf([item('marmita', 18.9, { variacaoId: 'p', opcoes: [op('g-acomp', 'arroz'), op('g-acomp', 'feijao')] })]);
ok(r.motivos.some((m) => /Faltou escolher/.test(m)), 'sem a proteína obrigatória (mín 1): aviso', r.motivos);
r = conf([item('marmita', 18.9, { variacaoId: 'p', opcoes: [op('g-proteina', 'bife'), op('g-acomp', 'arroz')] })]);
ok(r.motivos.some((m) => /Faltou escolher/.test(m)), 'só 1 acompanhamento (mín 2): aviso', r.motivos);
r = conf([item('marmita', 18.9, { variacaoId: 'p', opcoes: [op('g-proteina', 'bife'), op('g-proteina', 'frango'), op('g-acomp', 'arroz'), op('g-acomp', 'feijao')] })]);
ok(r.motivos.some((m) => /Opções demais/.test(m)), '2 proteínas (máx 1): aviso', r.motivos);
r = conf([item('marmita', 18.9, { variacaoId: 'p', opcoes: [op('g-proteina', 'bife'), op('g-acomp', 'arroz'), op('g-acomp', 'feijao'), op('g-acomp', 'farofa'), op('g-acomp', 'pure'), op('g-acomp', 'macarrao')] })]);
ok(r.motivos.some((m) => /Opções demais/.test(m)), '5 acompanhamentos (máx 4): aviso', r.motivos);

console.log('\n5. Fraude e itens fora do cardápio');
r = conf([item('marmita-fit', 22.9, { opcoes: [op('g-acai-pagos', 'nutella')] })]);
ok(r.motivos.some((m) => /grupo que/.test(m)) && r.oficial.itens[0].valor === 27.9, 'opção de grupo que o produto não tem: aviso e cobra', r);
r = conf([item('marmita-fit', 22.9, { opcoes: [op('g-acai-pagos', 'diamante')] })]);
ok(r.motivos.some((m) => /Opção fora do cardápio/.test(m)), 'opção inventada: aviso', r.motivos);
r = conf([item('produto-fantasma', 1)]);
ok(r.motivos.some((m) => /Produto fora do cardápio/.test(m)), 'produto inventado: aviso', r.motivos);
r = conf([item('marmita-fit', 22.9)], { total: 10 });
ok(r.pagaMenos && r.oficial.total === 22.9, 'total adulterado: paga menos, vale o oficial', r.oficial);
r = conf([item('marmita-fit', 22.9)], { desconto: 5, total: 17.9 });
ok(r.motivos.some((m) => /Desconto do site/.test(m)) && r.oficial.desconto === 0, 'desconto sem promoção: zerado', r.motivos);
r = conf([item('marmita-fit', 50)]);
ok(r.ok && !r.pagaMenos, 'pagar a mais não é fraude (fica como o cliente viu)', r.motivos);
d = copia(MODELO); d.grupos.find((g) => g.id === 'g-proteina').opcoes.find((o) => o.id === 'bife').esgotado = true;
r = criaPrecos(d).confere(pedido([item('marmita', 18.9, { variacaoId: 'p', opcoes: [op('g-proteina', 'bife'), op('g-acomp', 'arroz'), op('g-acomp', 'feijao')] })]), TERCA, null);
ok(r.motivos.some((m) => /esgotada/.test(m)), 'opção esgotada: aviso', r.motivos);
r = conf([item('marmita-fit', 22.9, { tipo: 'item', itemId: 'marmita-fit', produtoId: undefined })]);
ok(r.ok, 'item simples do garçom (tipo item) é conferido como produto', r.motivos);

console.log('\n6. Prato do dia');
r = conf([item('dia-frango-molho', 19.9, { variacaoId: 'p' })]);
ok(r.ok, 'prato de terça numa terça', r.motivos);
r = conf([item('dia-bife', 19.9, { variacaoId: 'p' })]);
ok(r.motivos.some((m) => /Fora do dia/.test(m)), 'prato de segunda numa terça: aviso', r.motivos);
r = conf([item('dia-bife', 19.9, { variacaoId: 'p' })], null, Date.parse('2026-12-08T07:30:00Z')); // terça 4h30 = ainda segunda
ok(r.ok, 'antes das 5h ainda vale o dia anterior', r.motivos);

console.log('\n7. Entrega e promoção');
r = P.confere(pedido([item('marmita-fit', 22.9)], { modo: 'entrega', km: 2, taxa: 4, total: 26.9 }), TERCA, null);
ok(r.ok && r.oficial.taxa === 4, 'taxa da faixa de 3 km', r.motivos);
r = P.confere(pedido([item('marmita-fit', 22.9)], { modo: 'entrega', km: 8, taxa: 4, total: 26.9 }), TERCA, null);
ok(!r.ok && r.oficial.taxa === 11, 'taxa menor que a da tabela: vale a tabela', r.motivos);
r = conf([item('marmita-fit', 45.8, { qtd: 2 })], { cupom: 'BEMVINDO', desconto: 4.58, total: 41.22 });
ok(r.ok && r.oficial.desconto === 4.58, 'cupom BEMVINDO (10% acima de R$ 40)', r.motivos);

console.log('\n' + (falhas ? '✗ ' + falhas + ' de ' + passos + ' falharam' : '✓ ' + passos + ' conferências ok'));
process.exit(falhas ? 1 : 0);
