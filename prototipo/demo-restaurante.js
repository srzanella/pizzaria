'use strict';
/*
 * Pedidos de demonstração do RESTAURANTE (gestão de exemplo, vitrine): aproveita o gerador da hamburgueria (clientes,
 * bairros, horários, linha do tempo, entregadores) com os produtos no lugar dos lanches e as sugestões (bebidas,
 * sobremesas) no lugar das bebidas avulsas, e depois troca cada linha por um produto do jeito que o site manda: a
 * variação, as opções de cada grupo (respeitando mínimo e máximo) e o preço conferido por precos-restaurante.js.
 *
 *   gerarDemoRestaurante(site, op, gerarDemoLanches) → pedidos prontos para gravar (iguais aos do demo.js)
 */
function gerarDemoRestaurante(site, op, gerarDemoLanches) {
  let semente = 20261206 >>> 0;
  const r = () => { semente = (semente + 0x6D2B79F5) >>> 0; let t = semente; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const ativo = (x) => x && x.ativo !== false && !x.esgotado;
  const prods = (site.produtos || []).filter((p) => ativo(p) && +p.preco > 0);
  if (!prods.length) return [];
  const grupo = (id) => (site.grupos || []).find((g) => g && g.id === id);
  const principais = prods.filter((p) => !p.sugestao), extras = prods.filter((p) => p.sugestao);
  const falso = Object.assign({}, site, {
    tipo: 'hamburgueria', ingredientes: [], adicionais: [], combos: [],
    lanches: (principais.length ? principais : prods).map((p) => ({ id: p.id, nome: p.nome, cat: p.cat, preco: +p.preco, ingredientes: [], novo: !!p.novo })),
    itens: extras.map((p) => ({ id: p.id, nome: p.nome, tipo: 'bebida', preco: +p.preco }))
  });
  const minusc = (s) => String(s || '').charAt(0).toLowerCase() + String(s || '').slice(1);
  // uma linha do pedido como o site monta (src/restaurante/restaurante.js: itemParaServidor)
  function linha(p, qtd) {
    const vars = (p.variacoes || []).filter((v) => v && !v.esgotado && v.preco != null);
    const v = vars.length ? vars[Math.floor(r() * vars.length)] : null;
    let unit = v ? +v.preco : +p.preco;
    const opcoes = [], partes = v ? [v.nome] : [];
    for (const gid of p.grupos || []) {
      const g = grupo(gid);
      if (!g) continue;
      const ops = (g.opcoes || []).filter(ativo);
      if (!ops.length) continue;
      const alvo = Math.min(g.max, Math.max(g.min || 0, (g.min || 0) + (r() < 0.45 ? Math.floor(r() * (g.max - (g.min || 0) + 1)) : 0)));
      const escolhidas = ops.slice().sort(() => r() - 0.5).slice(0, alvo);
      escolhidas.forEach((o) => { opcoes.push({ grupoId: g.id, id: o.id, qtd: 1 }); unit += +o.preco || 0; });
      if (escolhidas.length) partes.push((g.min > 0 && g.max === 1 ? '' : g.nome + ': ') + escolhidas.map((o) => minusc(o.nome)).join(', '));
    }
    return { qtd, tipo: 'produto', nome: p.nome, detalhe: partes.join(' · '), obs: '', valor: Math.round(unit * qtd * 100) / 100, produtoId: p.id, variacaoId: v ? v.id : undefined, opcoes };
  }
  const porId = new Map(prods.map((p) => [p.id, p]));
  const lista = gerarDemoLanches(falso, op);
  for (const ped of lista) {
    ped.itens = (ped.itens || []).map((i) => { const p = porId.get(i.lancheId || i.itemId); return p ? linha(p, i.qtd || 1) : i; });
    const sub = Math.round(ped.itens.reduce((s, x) => s + (+x.valor || 0), 0) * 100) / 100;
    ped.subtotal = sub;
    ped.desconto = Math.min(ped.desconto || 0, sub);
    ped.total = Math.round((sub - ped.desconto + (ped.taxa || 0)) * 100) / 100;
    if (ped.pagamento && ped.pagamento.trocoPara) ped.pagamento.trocoPara = Math.ceil(ped.total / 50) * 50;
  }
  return lista;
}

module.exports = { gerarDemoRestaurante };
