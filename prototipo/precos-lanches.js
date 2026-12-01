'use strict';
/*
 * Confere o pedido do site de HAMBURGUERIA com o cardápio publicado: preço de cada linha (lanche + adicionais,
 * combo + adicionais, bebida/acompanhamento), promoções por valor, taxa de entrega e total. Mesmo contrato de
 * precos.js (pizzaria): criaPrecosLanches(D).confere(v, agora, lojaGeo) → { ok, motivos[], oficial, pagaMenos }.
 *
 * A conta é a mesma do site (src/lanches/lanches.js: precoLinha, calcularPromos, taxaPara). Se mudar a regra de
 * preço ou de promoção lá, mude aqui também.
 *
 * Regras:
 *   lanche  = preço do lanche + soma dos adicionais (preço × quantidade); tirar ingrediente não muda o preço
 *   combo   = preço fechado do combo + soma dos adicionais do lanche escolhido
 *   item    = preço da bebida ou do acompanhamento
 * Lanche, combo, adicional ou item esgotado (ou fora do cardápio) vira motivo: o pedido entra, mas a gestão mostra o
 * aviso. Se o cliente pagaria MENOS do que a conta do cardápio (pagaMenos), o pedido é gravado com os valores
 * "oficial"; se paga o mesmo ou mais, os valores seguem como o cliente viu (igual à pizzaria).
 */
const { kmReta, momento } = require('./precos');

const cent = (v) => Math.round((+v || 0) * 100) / 100;
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const hm = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
const brl = (v) => 'R$ ' + cent(v).toFixed(2).replace('.', ',');
const CORTE_MIN = 5 * 60;
const minPromo = (s) => { const m = hm(s); return m < CORTE_MIN ? m + 1440 : m; };
const PONTOS = ['mal', 'ponto', 'bem', ''];

function criaPrecosLanches(D) {
  D = D || {};
  const lanches = D.lanches || [], adicionais = D.adicionais || [], combos = D.combos || [], itens = D.itens || [], ingredientes = D.ingredientes || [];
  const promocoes = D.promocoes || [];
  const lanche = (id) => lanches.find((x) => x.id === id);
  const adicional = (id) => adicionais.find((x) => x.id === id);
  const combo = (id) => combos.find((x) => x.id === id);
  const item = (id) => itens.find((x) => x.id === id);
  const ingrediente = (id) => ingredientes.find((x) => x.id === id);
  const fora = (x) => !x || x.ativo === false;
  const listaAd = (i) => (Array.isArray(i.adicionais) ? i.adicionais : []).filter((a) => a && typeof a === 'object');

  // adicionais da linha: todos precisam existir e ser aceitos pelo lanche
  function somaAdicionais(l, ads, motivos, rot) {
    let s = 0, ok = true;
    ads.forEach((a) => {
      const ad = adicional(a.id), q = Math.max(0, Math.floor(+a.qtd || 0));
      if (!ad || ad.preco == null) { ok = false; return; }
      if (l && Array.isArray(l.adicionais) && !l.adicionais.includes(ad.id)) { if (motivos) motivos.push('Adicional que o lanche não aceita: ' + ad.nome + ' em ' + rot); }
      if (motivos && q > (ad.max || 1)) motivos.push('Adicional acima do máximo: ' + q + 'x ' + ad.nome + ' em ' + rot);
      if (motivos && (ad.esgotado || ad.ativo === false)) motivos.push('Adicional ' + (ad.esgotado ? 'esgotado' : 'fora do cardápio') + ': ' + ad.nome);
      s += (ad.preco || 0) * q;
    });
    return { s, ok };
  }
  // ingrediente tirado que o lanche não deixa tirar: só aviso (a cozinha decide)
  function confereTira(l, tira, motivos, rot) {
    if (!l || !Array.isArray(tira)) return;
    tira.forEach((id) => {
      const x = (l.ingredientes || []).find((y) => y && y.id === id);
      if (!x || !x.tira) motivos.push('Pedido sem "' + ((ingrediente(id) || {}).nome || id) + '", que não sai do ' + rot);
    });
  }

  // preço unitário de cada linha (null = não dá para conferir) e os avisos dela
  function linha(i, motivos) {
    const rot = i.nome || 'lanche';
    if (i.tipo === 'lanche') {
      const l = lanche(i.lancheId);
      if (!l || l.preco == null) { motivos.push('Lanche fora do cardápio: ' + rot + (i.detalhe ? ' (' + i.detalhe + ')' : '')); return null; }
      if (l.esgotado || l.ativo === false) motivos.push('Lanche ' + (l.esgotado ? 'esgotado' : 'fora do cardápio') + ': ' + l.nome);
      confereTira(l, i.tira, motivos, l.nome);
      const ad = somaAdicionais(l, listaAd(i), motivos, l.nome);
      if (!ad.ok) { motivos.push('Adicional fora do cardápio em ' + l.nome); return null; }
      return l.preco + ad.s;
    }
    if (i.tipo === 'combo') {
      const k = combo(i.comboId);
      if (!k || k.preco == null) { motivos.push('Combo fora do cardápio: ' + rot + (i.detalhe ? ' (' + i.detalhe + ')' : '')); return null; }
      if (k.esgotado || k.ativo === false) motivos.push('Combo ' + (k.esgotado ? 'esgotado' : 'fora do cardápio') + ': ' + k.nome);
      const l = lanche(i.lancheId);
      if (!l || !(k.lanches || []).includes(l.id)) motivos.push('Lanche que não faz parte do ' + k.nome + ': ' + ((l && l.nome) || i.lancheId || '?'));
      else if (l.esgotado || l.ativo === false) motivos.push('Lanche ' + (l.esgotado ? 'esgotado' : 'fora do cardápio') + ': ' + l.nome + ' (' + k.nome + ')');
      [['acompanhamentoId', 'acompanhamentos', 'Acompanhamento'], ['bebidaId', 'bebidas', 'Bebida']].forEach(([campo, lista, nome]) => {
        const it = item(i[campo]);
        if (!it || !(k[lista] || []).includes(it.id)) motivos.push(nome + ' que não faz parte do ' + k.nome + ': ' + ((it && it.nome) || i[campo] || 'nenhum'));
        else if (it.esgotado || it.ativo === false) motivos.push(nome + ' ' + (it.esgotado ? 'esgotado' : 'fora do cardápio') + ': ' + it.nome + ' (' + k.nome + ')');
      });
      confereTira(l, i.tira, motivos, (l && l.nome) || k.nome);
      const ad = somaAdicionais(l, listaAd(i), motivos, k.nome);
      if (!ad.ok) { motivos.push('Adicional fora do cardápio em ' + k.nome); return null; }
      return k.preco + ad.s;
    }
    const it = item(i.itemId);
    if (!it || it.preco == null) { motivos.push('Item fora do cardápio: ' + rot); return null; }
    if (it.esgotado || it.ativo === false) motivos.push('Item ' + (it.esgotado ? 'esgotado' : 'fora do cardápio') + ': ' + it.nome);
    return it.preco;
  }

  /* ---- promoções por valor: cópia fiel de src/lanches/lanches.js ---- */
  function quandoOk(q, ctx, ag) {
    if (q.dias && q.dias.length && !q.dias.includes(ag.dia)) return false;
    if (q.horaIni && ag.min < minPromo(q.horaIni)) return false;
    if (q.horaFim && ag.min > minPromo(q.horaFim)) return false;
    if (q.dataIni && ag.hoje < q.dataIni) return false;
    if (q.dataFim && ag.hoje > q.dataFim) return false;
    if (q.canal && q.canal !== 'todos' && ctx.modo !== q.canal) return false;
    if (q.cupom && norm(ctx.cupom).toUpperCase() !== norm(q.cupom).toUpperCase()) return false;
    return true;
  }
  function beneficio(p, ctx) {
    const r = p.recompensa || {};
    switch (r.tipo) {
      case 'desconto_pct': return Math.round(ctx.sub * r.valor) / 100;
      case 'desconto_valor': return Math.min(r.valor, ctx.sub);
      case 'frete_gratis': return ctx.modo === 'entrega' ? ctx.taxa || 0 : 0;
      case 'brinde': return (item(r.itemId) || { preco: 0 }).preco;
    }
    return 0;
  }
  function calcularPromos(sub, ctx, ag) {
    ctx = Object.assign({ sub }, ctx);
    const aplic = [], usadas = new Set();
    const elegiveis = promocoes.filter((p) => p.ativa && p.condicao && p.condicao.tipo === 'valor' && quandoOk(p.quando || {}, ctx, ag));
    let naoAcum = null;
    for (let guarda = 0; guarda < 20; guarda++) {
      let melhor = null;
      elegiveis.forEach((p) => {
        const rg = p.regras || {};
        if (usadas.has(p.id) || sub < (p.condicao.valorMin || 0)) return;
        if (!rg.acumula && naoAcum) return; // duas que não acumulam não entram juntas (como na pizzaria)
        const ben = beneficio(p, ctx);
        if (ben <= 0) return;
        if (!melhor || ben > melhor.ben || (ben === melhor.ben && (rg.prioridade || 9) < ((melhor.p.regras || {}).prioridade || 9))) melhor = { p, ben };
      });
      if (!melhor) break;
      const r = melhor.p.recompensa;
      aplic.push({ id: melhor.p.id, nome: melhor.p.nome, tipo: r.tipo, valor: melhor.ben, brinde: r.tipo === 'brinde' ? r.itemId : null });
      usadas.add(melhor.p.id);
      if (!(melhor.p.regras || {}).acumula) naoAcum = melhor.p.id;
    }
    const desconto = aplic.filter((a) => !a.brinde && a.tipo !== 'frete_gratis').reduce((s, a) => s + a.valor, 0);
    const freteGratis = aplic.some((a) => a.tipo === 'frete_gratis');
    return { aplic, sub, desconto, freteGratis };
  }
  function taxaPara(km) {
    const f = ((D.entrega && D.entrega.faixas) || []).slice().sort((a, b) => a.ateKm - b.ateKm).find((x) => km <= x.ateKm);
    return f ? f.taxa : null;
  }

  // v = pedido já validado; agora = Date.now() do servidor; lojaGeo = onde fica a loja
  function confere(v, agora, lojaGeo) {
    const motivos = [];
    const linhas = (v.itens || []).map((i) => {
      const qtd = Math.max(1, Math.floor(+i.qtd || 1));
      if (i.ponto != null && !PONTOS.includes(i.ponto)) motivos.push('Ponto da carne inválido em ' + (i.nome || 'lanche'));
      const p = linha(i, motivos);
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
      taxa = kmBase == null ? null : taxaPara(kmBase);
      if (kmBase != null && taxa == null) motivos.push('Endereço fora da área de entrega (' + String(kmBase).replace('.', ',') + ' km)');
      if (taxa == null) taxa = v.taxa; // sem como conferir: fica a do site
    } else taxa = 0;

    // promoções: o melhor desconto possível entre os momentos aceitos (relógio do cliente ±15 min)
    let melhor = null;
    const brindesPossiveis = new Set();
    let freteGratisPossivel = false;
    for (const dt of [-15, 0, 15]) {
      const r = calcularPromos(sub, { modo: v.modo, taxa: v.modo === 'entrega' ? taxa : null, cupom: v.cupom }, momento(agora + dt * 60e3));
      r.aplic.filter((a) => a.brinde).forEach((a) => brindesPossiveis.add(norm((item(a.brinde) || {}).nome || a.brinde)));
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
      promocoes: usaPromoSite ? v.promocoes : melhor.aplic.map((a) => ({ nome: a.nome, valor: cent(a.valor), brinde: a.brinde ? (item(a.brinde) || {}).nome || '' : '', tipo: a.tipo }))
    };
    return { ok: !motivos.length, motivos: Array.from(new Set(motivos)).slice(0, 12), oficial, pagaMenos };
  }

  return { confere, taxaPara, calcularPromos, momento };
}

module.exports = criaPrecosLanches;
