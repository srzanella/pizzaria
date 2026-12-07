'use strict';
/*
 * Confere o pedido do site de RESTAURANTE com o cardápio publicado: preço de cada linha (produto ou variação + opções
 * dos grupos), mínimo e máximo de cada grupo, opção e produto esgotados, prato do dia fora do dia, promoções por valor,
 * taxa de entrega e total. Mesmo contrato de precos.js e precos-lanches.js:
 *   criaPrecosRestaurante(D).confere(v, agora, lojaGeo) → { ok, motivos[], oficial, pagaMenos }
 *
 * A conta é a mesma do site (src/restaurante/restaurante.js: precoLinha, calcularPromos, taxaPara). Mudou a regra lá,
 * mude aqui também.
 *
 * Regras:
 *   linha = (preço da variação escolhida, ou do produto se ele não tem variações) + Σ (preço da opção × unidades)
 *   Grupo com menos que o mínimo ou mais que o máximo, opção de outro grupo, opção acima das vezes permitidas,
 *   variação que não existe, produto/opção esgotado ou fora do dia: viram motivos (o pedido entra e a gestão mostra o
 *   aviso). Variação inválida conta pela MAIOR variação do produto, para o erro nunca baratear o pedido.
 *   Se o cliente pagaria MENOS do que a conta do cardápio (pagaMenos), o pedido é gravado com os valores "oficial";
 *   se paga o mesmo ou mais, os valores seguem como o cliente viu (igual à pizzaria e à hamburgueria).
 * Também aceita { tipo: 'item', itemId } (garçom e mesas antigas): é o produto itemId sem opções.
 */
const { kmReta, momento } = require('./precos');
const criaPrecosLanches = require('./precos-lanches');

const cent = (v) => Math.round((+v || 0) * 100) / 100;
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const brl = (v) => 'R$ ' + cent(v).toFixed(2).replace('.', ',');

function criaPrecosRestaurante(D) {
  D = D || {};
  const produtos = D.produtos || [], grupos = D.grupos || [], categorias = D.categorias || [];
  const produto = (id) => produtos.find((x) => x && x.id === id);
  const grupo = (id) => grupos.find((x) => x && x.id === id);
  const categoria = (id) => categorias.find((x) => x && x.id === id);
  const fora = (x) => !x || x.ativo === false;
  // promoções e taxa: a mesma conta da hamburgueria (só por valor); o brinde é um produto
  const base = criaPrecosLanches({ promocoes: D.promocoes || [], entrega: D.entrega, config: D.config, itens: produtos });
  const noDia = (x, dia) => !x || !Array.isArray(x.dias) || !x.dias.length || x.dias.includes(dia);

  // preço unitário de uma linha (null = não dá para conferir) e os avisos dela
  function linha(i, motivos, dias) {
    const rot = i.nome || 'produto';
    const p = produto(i.tipo === 'item' ? i.itemId || i.produtoId : i.produtoId);
    if (!p || p.preco == null) { motivos.push('Produto fora do cardápio: ' + rot + (i.detalhe ? ' (' + i.detalhe + ')' : '')); return null; }
    if (p.esgotado || fora(p)) motivos.push('Produto ' + (p.esgotado ? 'esgotado' : 'fora do cardápio') + ': ' + p.nome);
    const cat = categoria(p.cat);
    if (!dias.some((d) => noDia(p, d) && noDia(cat, d))) motivos.push('Fora do dia: ' + p.nome + ' não está no cardápio de hoje');
    // tamanho/variação
    const vars = Array.isArray(p.variacoes) ? p.variacoes.filter((v) => v && v.preco != null) : [];
    let unit = +p.preco || 0;
    if (vars.length) {
      const v = vars.find((x) => x.id === i.variacaoId);
      if (!v) { motivos.push('Tamanho inválido em ' + p.nome + ': ' + (i.variacaoId || 'nenhum')); unit = Math.max(...vars.map((x) => +x.preco || 0)); }
      else { unit = +v.preco || 0; if (v.esgotado) motivos.push('Tamanho esgotado: ' + p.nome + ' ' + v.nome); }
    } else if (i.variacaoId) motivos.push('Tamanho que ' + p.nome + ' não tem: ' + i.variacaoId);
    // opções dos grupos
    const doProduto = Array.isArray(p.grupos) ? p.grupos : [];
    const contagem = new Map();
    for (const o of Array.isArray(i.opcoes) ? i.opcoes : []) {
      if (!o || typeof o !== 'object') continue;
      const q = Math.max(0, Math.floor(+o.qtd || 0));
      if (!q) continue;
      const g = grupo(o.grupoId), op = g && (g.opcoes || []).find((x) => x && x.id === o.id);
      if (!op) { motivos.push('Opção fora do cardápio em ' + p.nome + ': ' + (o.id || '?')); continue; }
      if (!doProduto.includes(g.id)) motivos.push('Opção de um grupo que ' + p.nome + ' não tem: ' + op.nome + ' (' + g.nome + ')');
      if (q > (g.maxOpcao || 1)) motivos.push('Opção acima do máximo: ' + q + 'x ' + op.nome + ' em ' + p.nome);
      if (op.esgotado || fora(op)) motivos.push('Opção ' + (op.esgotado ? 'esgotada' : 'fora do cardápio') + ': ' + op.nome + ' (' + p.nome + ')');
      contagem.set(g.id, (contagem.get(g.id) || 0) + q);
      unit += (+op.preco || 0) * q;
    }
    for (const gid of doProduto) {
      const g = grupo(gid);
      if (!g) continue;
      const n = contagem.get(gid) || 0;
      if (n < (g.min || 0)) motivos.push('Faltou escolher em ' + p.nome + ': ' + g.nome + ' (mínimo ' + g.min + ', veio ' + n + ')');
      if (n > (g.max || 0)) motivos.push('Opções demais em ' + p.nome + ': ' + g.nome + ' (máximo ' + g.max + ', veio ' + n + ')');
    }
    return unit;
  }

  // v = pedido já validado (loja.js validaPedido); agora = Date.now() do servidor; lojaGeo = onde fica a loja
  function confere(v, agora, lojaGeo) {
    const motivos = [];
    const t = agora || Date.now();
    // dia da loja (até as 5h ainda é a noite anterior), aceitando o relógio do cliente ±15 min como nas promoções
    const dias = Array.from(new Set([-15, 0, 15].map((dt) => momento(t + dt * 60e3).dia)));
    const linhas = (v.itens || []).map((i) => {
      const qtd = Math.max(1, Math.floor(+i.qtd || 1));
      const p = linha(i, motivos, dias);
      const unit = p == null ? cent((+i.valor || 0) / qtd) : p; // fora do cardápio: não dá para conferir o preço
      return { i, unit, valor: cent(unit * qtd) };
    });
    const sub = cent(linhas.reduce((s, l) => s + l.valor, 0));

    // taxa: pela distância informada, mas nunca menos do que a linha reta até a loja
    let taxa = null, kmBase = v.km;
    if (v.modo === 'entrega') {
      if (v.geo && lojaGeo && Number.isFinite(+lojaGeo.lat)) {
        const reta = kmReta(lojaGeo, v.geo);
        if (kmBase == null || kmBase < reta * 0.9 - 0.2) { motivos.push('Distância informada (' + (kmBase == null ? 'nenhuma' : String(kmBase).replace('.', ',') + ' km') + ') menor que a linha reta até a loja (' + reta.toFixed(1).replace('.', ',') + ' km)'); kmBase = Math.round(reta * 10) / 10; }
      }
      taxa = kmBase == null ? null : base.taxaPara(kmBase);
      if (kmBase != null && taxa == null) motivos.push('Endereço fora da área de entrega (' + String(kmBase).replace('.', ',') + ' km)');
      if (taxa == null) taxa = v.taxa; // sem como conferir: fica a do site
    } else taxa = 0;

    // promoções: o melhor desconto possível entre os momentos aceitos (relógio do cliente ±15 min)
    let melhor = null;
    const brindesPossiveis = new Set();
    let freteGratisPossivel = false;
    for (const dt of [-15, 0, 15]) {
      const r = base.calcularPromos(sub, { modo: v.modo, taxa: v.modo === 'entrega' ? taxa : null, cupom: v.cupom }, momento(t + dt * 60e3));
      r.aplic.filter((a) => a.brinde).forEach((a) => brindesPossiveis.add(norm((produto(a.brinde) || {}).nome || a.brinde)));
      if (r.freteGratis) freteGratisPossivel = true;
      if (!melhor || r.desconto > melhor.desconto + 1e-9 || (dt === 0 && Math.abs(r.desconto - melhor.desconto) < 1e-9)) melhor = r;
    }
    if (v.freteGratis && !freteGratisPossivel) motivos.push('Frete grátis sem promoção que dê frete grátis');
    for (const p of v.promocoes || []) if (p && p.brinde && !brindesPossiveis.has(norm(p.brinde))) motivos.push('Brinde sem promoção válida: ' + p.brinde);
    const minimo = (D.config && D.config.pedidoMinimo) || 0;
    if (sub < minimo) motivos.push('Abaixo do pedido mínimo (' + brl(minimo) + ')');

    const descontoOk = (+v.desconto || 0) <= cent(melhor.desconto) + 0.01;
    const freteOk = !v.freteGratis || freteGratisPossivel;
    const usaPromoSite = descontoOk && freteOk;
    const desconto = usaPromoSite ? +v.desconto || 0 : cent(melhor.desconto);
    const freteGratis = usaPromoSite ? !!v.freteGratis : melhor.freteGratis;
    const taxaFinal = v.modo === 'entrega' && !freteGratis ? cent(taxa) : 0;
    const total = cent(Math.max(0, sub - desconto) + taxaFinal);
    if (!descontoOk) motivos.push('Desconto do site (' + brl(v.desconto) + ') maior que o das promoções válidas (' + brl(melhor.desconto) + ')');
    linhas.forEach(({ i, valor }) => { if ((+i.valor || 0) < valor - 0.01) motivos.push('Preço de ' + (i.nome || 'item') + (i.detalhe ? ' (' + i.detalhe + ')' : '') + ': site ' + brl(i.valor) + ', cardápio ' + brl(valor)); });
    if (v.modo === 'entrega' && !freteGratis && (+v.taxa || 0) < taxaFinal - 0.01) motivos.push('Taxa de entrega: site ' + brl(v.taxa) + ', tabela ' + brl(taxaFinal));
    const pagaMenos = (+v.total || 0) < total - 0.01;
    if (pagaMenos && !motivos.length) motivos.push('Total do site (' + brl(v.total) + ') menor que a conta do cardápio (' + brl(total) + ')');

    const oficial = {
      itens: (v.itens || []).map((i, k) => Object.assign({}, i, { valor: linhas[k].valor })),
      subtotal: sub, desconto: cent(desconto), taxa: taxaFinal, freteGratis, total,
      promocoes: usaPromoSite ? v.promocoes : melhor.aplic.map((a) => ({ nome: a.nome, valor: cent(a.valor), brinde: a.brinde ? (produto(a.brinde) || {}).nome || '' : '', tipo: a.tipo }))
    };
    return { ok: !motivos.length, motivos: Array.from(new Set(motivos)).slice(0, 12), oficial, pagaMenos };
  }

  return { confere, taxaPara: base.taxaPara, calcularPromos: base.calcularPromos, momento };
}

module.exports = criaPrecosRestaurante;
