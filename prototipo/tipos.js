'use strict';
/*
 * Tipos de loja do SaaS: pizzaria, hamburgueria e restaurante (lanchonete, marmitaria, prato do dia, porções, açaí).
 * Um registro só, para o servidor (server.js, saas.js, loja.js, cardapio.js, vitrine.js) não repetir o binário
 * "pizzaria ou hamburgueria" em cada canto. O que cada tipo tem de próprio:
 *
 *   pagina    arquivo do site em dist/ (gerado pelo build.js)
 *   confere   validação do cardápio antes de publicar (cardapio.js, cardapio-lanches.js, cardapio-restaurante.js)
 *   precos    conferência de preço do pedido no servidor (precos.js, precos-lanches.js, precos-restaurante.js), todas
 *             com o mesmo contrato: cria(D).confere(v, agora, lojaGeo) → { ok, motivos, oficial, pagaMenos }
 *   forno     como a etapa "forno" do pedido aparece para o cliente e para a equipe
 *
 * O site e a gestão (navegador) leem o tipo do pp-empresa; lá o teste continua sendo pelo nome do tipo.
 */
const TIPOS = {
  pizzaria: { id: 'pizzaria', nome: 'Pizzaria', plural: 'pizzarias', pagina: 'index.html', forno: 'no forno', fornoAcao: 'está no forno' },
  hamburgueria: { id: 'hamburgueria', nome: 'Hamburgueria', plural: 'hamburguerias', pagina: 'lanches.html', forno: 'na chapa', fornoAcao: 'está na chapa' },
  restaurante: { id: 'restaurante', nome: 'Restaurante', plural: 'restaurantes', pagina: 'restaurante.html', forno: 'finalizando', fornoAcao: 'está sendo finalizado' }
};
const LISTA = Object.keys(TIPOS);

// tipo conhecido ou o padrão (pizzaria): o que vem do portal, do banco ou do cardápio passa por aqui
const valido = (t, padrao) => (Object.prototype.hasOwnProperty.call(TIPOS, t) ? t : padrao === undefined ? 'pizzaria' : padrao);
// o tipo de um cardápio publicado (o campo "tipo" dele; sem campo, é o da pizzaria, que veio antes do SaaS)
const doCardapio = (d) => valido(d && d.tipo);
const nome = (t) => TIPOS[valido(t)].nome;
const plural = (t) => TIPOS[valido(t)].plural;

function confere(d) {
  const t = doCardapio(d);
  if (t === 'hamburgueria') return require('./cardapio-lanches.js').confere(d);
  if (t === 'restaurante') return require('./cardapio-restaurante.js').confere(d);
  return null; // pizzaria: o próprio cardapio.js confere
}
// conta dos preços do cardápio publicado (cada tipo tem a sua; o contrato é o mesmo)
function precos(d) {
  const t = doCardapio(d);
  if (t === 'hamburgueria') return require('./precos-lanches.js')(d);
  if (t === 'restaurante') return require('./precos-restaurante.js')(d);
  return require('./precos.js')(d);
}

module.exports = { TIPOS, LISTA, valido, doCardapio, nome, plural, confere, precos };
