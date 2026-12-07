'use strict';
/*
 * O que cada empresa pode usar: os recursos do plano (o do grupo, quando a empresa está num grupo) e os módulos
 * adicionais (Salão e Rodízio), ligados pelo portal. Uma conta só, usada pelo portal (saas.js), pela frente
 * (server.js) e pela loja (loja.js), para que o limite que o portal mostra seja o mesmo que a loja confere.
 *
 *   recursos = { plano, semPlano, appEntregador, dominioProprio, grupo, maxEntregadores,
 *                salao:   { ligado, situacao, teste, testeAte, mesas, faixa, pedidoEm },
 *                rodizio: { ligado, situacao, teste, testeAte, pedidoEm } }
 *
 * Situações de um adicional na empresa: pedido (o lojista pediu, sem teste), teste (até testeAte), ativo
 * (contratado) e desligado. "ligado" = ativo, ou teste dentro do prazo. O Rodízio só liga com o Salão ligado e só
 * em pizzaria. mesas = null quer dizer sem limite.
 */

// empresa sem plano: os limites do plano mais simples (nada fica liberado por falta de cadastro)
const SEM_PLANO = Object.freeze({ appEntregador: false, dominioProprio: false, grupo: false, maxEntregadores: 3 });
const ADICIONAIS_INICIAIS = [
  {
    codigo: 'salao', nome: 'Salão', ordem: 1, requer: null, tipos: ['pizzaria', 'hamburgueria', 'restaurante'], testeDias: 30, preco: 0,
    descricao: 'Pedidos na mesa pelo QR Code e pelo tablet, página do garçom, mapa de mesas, conta com taxa de serviço e relatórios do salão.',
    faixas: [{ mesas: 15, preco: 59.9 }, { mesas: 40, preco: 89.9 }, { mesas: 0, preco: 129.9 }]
  },
  {
    codigo: 'rodizio', nome: 'Rodízio', ordem: 2, requer: 'salao', tipos: ['pizzaria'], testeDias: 30, preco: 49.9,
    descricao: 'Rodízio de pizza: preço por pessoa (adulto e criança), sabores pedidos pela mesa e a cozinha vendo os pedidos agrupados.',
    faixas: []
  }
];
const CODIGOS = ADICIONAIS_INICIAIS.map((a) => a.codigo);

const dia = (d) => (d ? String(d).slice(0, 10) : null);
const num = (v, pad) => (Number.isFinite(+v) ? +v : pad);

// faixa contratada → quantas mesas (null = sem limite)
function mesasDaFaixa(ad, i) {
  const f = ad && Array.isArray(ad.faixas) ? ad.faixas[Math.max(0, Math.min(ad.faixas.length - 1, +i || 0))] : null;
  return f && +f.mesas > 0 ? +f.mesas : null;
}
function precoDoAdicional(ad, faixa) {
  if (ad && Array.isArray(ad.faixas) && ad.faixas.length) {
    const f = ad.faixas[Math.max(0, Math.min(ad.faixas.length - 1, +faixa || 0))];
    return Math.round(num(f && f.preco, 0) * 100) / 100;
  }
  return Math.round(num(ad && ad.preco, 0) * 100) / 100;
}

/*
 * e: { tipo }   plano: { codigo, recursos } ou null   catalogo: Map codigo → adicional   estados: [{ codigo, situacao, faixa,
 * teste_ate, pedido_em }]   hoje: 'AAAA-MM-DD'
 */
function calcula(e, plano, catalogo, estados, hoje) {
  const r = plano && plano.recursos && typeof plano.recursos === 'object' ? plano.recursos : null;
  const base = r ? {
    appEntregador: !!r.appEntregador, dominioProprio: !!r.dominioProprio, grupo: !!r.grupo,
    maxEntregadores: Math.max(0, Math.round(num(r.maxEntregadores, SEM_PLANO.maxEntregadores)))
  } : Object.assign({}, SEM_PLANO);
  const out = Object.assign({ plano: plano ? plano.codigo : null, semPlano: !plano }, base);
  const porCodigo = new Map((estados || []).map((x) => [x.codigo, x]));
  for (const cod of CODIGOS) {
    const ad = catalogo && catalogo.get(cod);
    const x = porCodigo.get(cod);
    const situacao = x ? x.situacao : 'nenhum';
    const testeAte = x ? dia(x.teste_ate) : null;
    const teste = situacao === 'teste' && !!testeAte && testeAte >= hoje;
    let ligado = !!ad && ad.ativo !== false && (situacao === 'ativo' || teste);
    if (ad && Array.isArray(ad.tipos) && ad.tipos.length && !ad.tipos.includes(e.tipo || 'pizzaria')) ligado = false;
    out[cod] = { ligado, situacao, teste, testeAte, pedidoEm: x && x.pedido_em ? x.pedido_em : null, faixa: x ? +x.faixa || 0 : 0 };
    if (cod === 'salao') out[cod].mesas = mesasDaFaixa(ad, x ? x.faixa : 0);
  }
  // o que depende de outro módulo (Rodízio precisa do Salão)
  for (const cod of CODIGOS) {
    const ad = catalogo && catalogo.get(cod);
    if (ad && ad.requer && out[cod].ligado && !(out[ad.requer] && out[ad.requer].ligado)) out[cod].ligado = false;
  }
  return out;
}

module.exports = { calcula, SEM_PLANO, ADICIONAIS_INICIAIS, CODIGOS, mesasDaFaixa, precoDoAdicional };
