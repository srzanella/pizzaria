'use strict';
/*
 * Cardápio de HAMBURGUERIA: conferência antes de publicar (o mesmo papel de confere() em cardapio.js, que é o da
 * pizzaria). Publicação, versões, fotos e rotas continuam as de cardapio.js; muda só o formato dos dados.
 *
 * Modelo de dados (src/lanches/modelo.json é o exemplo completo):
 *
 *   tipo: 'hamburgueria'
 *   versao, config, horarios, entrega        iguais aos da pizzaria (config sem tamanhos, sabores e fatias)
 *   categorias:   [{ id, nome }]             grupos de lanches no cardápio, na ordem do site
 *   ingredientes: [{ id, nome, desenho, cor?, gergelim?, aceitaPonto? }]
 *                 desenho = camada do desenho (src/lanches/desenho-lanche.js, TIPOS_LANCHE): pao, carne, frango,
 *                 veggie, costela, queijo, cremoso, bacon, presunto, ovo, alface, tomate, cebola, caramelizada,
 *                 crispy, picles, jalapeno, cogumelo, abacaxi, molho. cor (#RRGGBB) troca a cor padrão (cheddar x
 *                 prato, barbecue x maionese, brioche x australiano). gergelim: só pão. aceitaPonto: carne que o
 *                 cliente escolhe o ponto (mal passada, ao ponto, bem passada).
 *   lanches:      [{ id, nome, cat, desc, preco, pao, ingredientes: [{ id, tira }], adicionais?, foto?, novo?,
 *                    esgotado?, ativo? }]
 *                 pao = id de um ingrediente com desenho "pao". ingredientes de cima para baixo (o mesmo id pode
 *                 repetir: duas carnes, duas fatias); tira = o cliente pode pedir sem. adicionais = ids dos
 *                 adicionais aceitos (ausente = todos). Com algum ingrediente aceitaPonto, o site pergunta o ponto.
 *   adicionais:   [{ id, nome, preco, ing?, max, esgotado?, ativo? }]
 *                 extras pagos por lanche (bacon, ovo, queijo...), de 1 até max unidades. ing = ingrediente que
 *                 entra no desenho (opcional).
 *   combos:       [{ id, nome, desc, preco, lanches: [id], acompanhamentos: [itemId], bebidas: [itemId], foto?,
 *                    novo?, esgotado?, ativo? }]
 *                 preço fechado: o cliente escolhe um lanche, um acompanhamento e uma bebida das listas e
 *                 personaliza o lanche (os adicionais são cobrados à parte, como no lanche avulso).
 *   itens:        [{ id, tipo: 'bebida'|'acompanhamento', grupo, nome, desc?, preco, foto?, esgotado?, ativo? }]
 *                 bebidas e acompanhamentos vendidos avulsos (e usados nos combos).
 *   promocoes:    [{ id, nome, descricao, ativa, quando, condicao: { tipo: 'valor', valorMin }, recompensa, regras }]
 *                 como as da pizzaria, mas só por valor do pedido (os combos fazem o papel das promoções por
 *                 itens). recompensa.tipo: desconto_pct, desconto_valor, frete_gratis ou brinde (itemId).
 *
 * Itens do pedido (POST /api/pedidos, conferidos por precos-lanches.js):
 *   { tipo: 'lanche', qtd, nome, detalhe, obs, valor, lancheId, tira: [idIngrediente], adicionais: [{ id, qtd }], ponto }
 *   { tipo: 'combo', qtd, nome, detalhe, obs, valor, comboId, lancheId, tira, adicionais, ponto, acompanhamentoId, bebidaId }
 *   { tipo: 'item', qtd, nome, valor, itemId }
 *   ponto: 'mal' | 'ponto' | 'bem' | ''. valor = total da linha (preço unitário × qtd).
 */
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9_-]{1,60}$/;
const COR = /^#[0-9A-Fa-f]{3}([0-9A-Fa-f]{3})?$/;
const FOTO = (f) => typeof f === 'string' && (/^\/fotos\/[a-f0-9]{24}$/.test(f) || /^https:\/\/[^\s"'<>]{1,500}$/.test(f));
const DESENHOS = ['pao', 'carne', 'frango', 'veggie', 'costela', 'queijo', 'cremoso', 'bacon', 'presunto', 'ovo', 'alface', 'tomate', 'cebola', 'caramelizada', 'crispy', 'picles', 'jalapeno', 'cogumelo', 'abacaxi', 'molho'];

/** Confere a estrutura antes de publicar. Devolve a lista de problemas (vazia = pode publicar). */
function confere(d) {
  const erros = [];
  const e = (m) => { if (erros.length < 12) erros.push(m); };
  const lista = (v, nome) => { if (!Array.isArray(v)) { e(nome + ': lista ausente'); return []; } return v; };
  const texto = (v, nome, max = 400, vazio = true) => { if (v == null && vazio) return; if (typeof v !== 'string' || v.length > max || (!vazio && !v.trim())) e(nome + ': texto inválido'); };
  const preco = (v, nome, nulo) => { if (v == null && nulo) return; if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 10000) e(nome + ': preço inválido'); };
  const ids = (arr, nome) => { const vistos = new Set(); arr.forEach((x, i) => { if (!x || typeof x !== 'object') { e(nome + ' #' + (i + 1) + ': item inválido'); return; } if (!ID.test(String(x.id))) e(nome + ' #' + (i + 1) + ': id inválido'); else if (vistos.has(x.id)) e(nome + ': id repetido (' + x.id + ')'); vistos.add(x.id); }); return vistos; };
  const foto = (f, n) => { if (f != null && f !== '' && !FOTO(f)) e(n + ': foto inválida'); };
  const sw = (v, n) => { if (v != null && typeof v !== 'boolean') e(n + ': valor inválido'); };
  if (!d || typeof d !== 'object' || Array.isArray(d)) return ['cardápio inválido'];
  if (d.tipo !== 'hamburgueria') e('Tipo do cardápio: esperado "hamburgueria"');

  const c = d.config;
  if (!c || typeof c !== 'object') e('config ausente');
  else {
    texto(c.nome, 'Nome da loja', 120, false);
    if (!/^\d{10,13}$/.test(String(c.whatsapp || ''))) e('WhatsApp que recebe os pedidos: use só números, com DDD');
    texto(c.endereco, 'Endereço da loja', 300);
    ['telefoneFixo', 'instagram', 'tempoEntrega', 'tempoRetirada', 'cepLoja'].forEach((k) => texto(c[k], k, 200));
    preco(c.pedidoMinimo, 'Pedido mínimo', true);
    ['lojaLat', 'lojaLng'].forEach((k) => { if (c[k] != null && c[k] !== '' && !(typeof c[k] === 'number' && Math.abs(c[k]) <= 180)) e(k + ': coordenada inválida'); });
    if (!['auto', 'aberto', 'fechado'].includes(c.statusManual || 'auto')) e('Situação agora: valor inválido');
  }

  const categorias = lista(d.categorias, 'Categorias');
  const cats = ids(categorias, 'Categoria');
  categorias.forEach((x, i) => texto(x && x.nome, 'Categoria #' + (i + 1), 80, false));

  const ingredientes = lista(d.ingredientes, 'Ingredientes');
  const idsIng = ids(ingredientes, 'Ingrediente');
  const ingPor = new Map(ingredientes.filter((x) => x && typeof x === 'object').map((x) => [x.id, x]));
  ingredientes.forEach((g, i) => {
    if (!g || typeof g !== 'object') return;
    const n = 'Ingrediente "' + (g.nome || '#' + (i + 1)) + '"';
    texto(g.nome, n + ' (nome)', 80, false);
    if (!DESENHOS.includes(g.desenho)) e(n + ': escolha o desenho');
    if (g.cor != null && g.cor !== '' && !COR.test(g.cor)) e(n + ': cor inválida');
    sw(g.gergelim, n + ' (gergelim)'); sw(g.aceitaPonto, n + ' (ponto da carne)');
  });

  const adicionais = lista(d.adicionais, 'Adicionais');
  const idsAd = ids(adicionais, 'Adicional');
  adicionais.forEach((a, i) => {
    if (!a || typeof a !== 'object') return;
    const n = 'Adicional "' + (a.nome || '#' + (i + 1)) + '"';
    texto(a.nome, n + ' (nome)', 80, false);
    preco(a.preco, n);
    if (a.ing != null && a.ing !== '' && !idsIng.has(a.ing)) e(n + ': ingrediente do desenho inexistente');
    if (!(Number.isInteger(a.max) && a.max >= 1 && a.max <= 10)) e(n + ': máximo por lanche de 1 a 10');
    sw(a.esgotado, n); sw(a.ativo, n);
  });

  const itens = lista(d.itens, 'Bebidas e acompanhamentos');
  const idsItens = ids(itens, 'Item');
  const itemPor = new Map(itens.filter((x) => x && typeof x === 'object').map((x) => [x.id, x]));
  itens.forEach((x, i) => {
    if (!x || typeof x !== 'object') return;
    const n = 'Item "' + (x.nome || '#' + (i + 1)) + '"';
    if (!['acompanhamento', 'bebida'].includes(x.tipo)) e(n + ': tipo inválido');
    texto(x.nome, n + ' (nome)', 80, false); texto(x.grupo, n + ' (grupo)', 80); texto(x.desc, n + ' (descrição)', 300);
    preco(x.preco, n); foto(x.foto, n); sw(x.esgotado, n); sw(x.ativo, n);
  });

  const lanches = lista(d.lanches, 'Lanches');
  const idsLanches = ids(lanches, 'Lanche');
  lanches.forEach((l, i) => {
    if (!l || typeof l !== 'object') return;
    const n = 'Lanche "' + (l.nome || '#' + (i + 1)) + '"';
    texto(l.nome, n + ' (nome)', 80, false); texto(l.desc, n + ' (descrição)', 600);
    if (!cats.has(l.cat)) e(n + ': categoria inexistente');
    preco(l.preco, n);
    const pao = ingPor.get(l.pao);
    if (!pao || pao.desenho !== 'pao') e(n + ': escolha o pão');
    const ings = Array.isArray(l.ingredientes) ? l.ingredientes : (e(n + ': lista de ingredientes ausente'), []);
    if (ings.length > 24) e(n + ': ingredientes demais (até 24)');
    ings.forEach((x) => {
      if (!x || typeof x !== 'object' || !idsIng.has(x.id)) e(n + ': ingrediente removido (' + (x && x.id) + ')');
      else if ((ingPor.get(x.id) || {}).desenho === 'pao') e(n + ': o pão vai no campo "Pão", não na lista de ingredientes');
      else sw(x.tira, n + ' (tira)');
    });
    if (l.adicionais != null) {
      if (!Array.isArray(l.adicionais)) e(n + ': adicionais aceitos inválidos');
      else l.adicionais.forEach((id) => { if (!idsAd.has(id)) e(n + ': adicional removido (' + id + ')'); });
    }
    foto(l.foto, n); sw(l.novo, n); sw(l.esgotado, n); sw(l.ativo, n);
  });

  const combos = lista(d.combos, 'Combos');
  ids(combos, 'Combo');
  combos.forEach((k, i) => {
    if (!k || typeof k !== 'object') return;
    const n = 'Combo "' + (k.nome || '#' + (i + 1)) + '"';
    texto(k.nome, n + ' (nome)', 80, false); texto(k.desc, n + ' (descrição)', 600);
    preco(k.preco, n);
    const ls = Array.isArray(k.lanches) ? k.lanches : [];
    if (!ls.length) e(n + ': escolha pelo menos um lanche');
    ls.forEach((id) => { if (!idsLanches.has(id)) e(n + ': lanche removido (' + id + ')'); });
    [['acompanhamentos', 'acompanhamento'], ['bebidas', 'bebida']].forEach(([campo, tipo]) => {
      const l2 = Array.isArray(k[campo]) ? k[campo] : [];
      if (!l2.length) e(n + ': escolha pelo menos um ' + tipo);
      l2.forEach((id) => { const it = itemPor.get(id); if (!it) e(n + ': ' + tipo + ' removido (' + id + ')'); else if (it.tipo !== tipo) e(n + ': "' + it.nome + '" não é ' + tipo); });
    });
    foto(k.foto, n); sw(k.novo, n); sw(k.esgotado, n); sw(k.ativo, n);
  });

  const hs = lista(d.horarios, 'Horários');
  const dias = new Set(hs.map((h) => h && h.dia));
  if (hs.length !== 7 || [0, 1, 2, 3, 4, 5, 6].some((x) => !dias.has(x))) e('Horários: precisa ter os 7 dias da semana');
  hs.forEach((h) => { if (h && h.aberto && (!HORA.test(h.abre || '') || !HORA.test(h.fecha || ''))) e('Horários: preencha abre e fecha dos dias abertos'); });

  const ent = d.entrega || {};
  const faixas = lista(ent.faixas, 'Faixas de entrega');
  faixas.forEach((f, i) => { if (!f || !(typeof f.ateKm === 'number' && f.ateKm > 0 && f.ateKm <= 200)) e('Faixa #' + (i + 1) + ': distância inválida'); else preco(f.taxa, 'Faixa até ' + f.ateKm + ' km'); });
  lista(ent.bairros, 'Regiões de reserva').forEach((b, i) => { if (!b || !(typeof b.km === 'number' && b.km >= 0 && b.km <= 200)) e('Região #' + (i + 1) + ': distância inválida'); else texto(b.nome, 'Região #' + (i + 1), 120, false); });

  const promos = d.promocoes == null ? [] : lista(d.promocoes, 'Promoções');
  ids(promos, 'Promoção');
  promos.forEach((p, i) => {
    if (!p) return;
    const n = 'Promoção "' + (p.nome || '#' + (i + 1)) + '"';
    texto(p.nome, n, 120, false); texto(p.descricao, n + ' (descrição)', 400);
    const q = p.quando || {}, cd = p.condicao || {}, r = p.recompensa || {}, rg = p.regras || {};
    if (!Array.isArray(q.dias) || q.dias.some((x) => !Number.isInteger(x) || x < 0 || x > 6)) e(n + ': dias inválidos');
    ['horaIni', 'horaFim'].forEach((k) => { if (q[k] && !HORA.test(q[k])) e(n + ': horário inválido'); });
    ['dataIni', 'dataFim'].forEach((k) => { if (q[k] && !DATA.test(q[k])) e(n + ': data inválida'); });
    if (!['todos', 'entrega', 'retirada'].includes(q.canal || 'todos')) e(n + ': canal inválido');
    texto(q.cupom, n + ' (cupom)', 40);
    if (cd.tipo !== 'valor') e(n + ': na hamburgueria a condição é o valor mínimo do pedido');
    preco(cd.valorMin, n + ' (valor mínimo)', true);
    if (!['desconto_pct', 'desconto_valor', 'brinde', 'frete_gratis'].includes(r.tipo)) e(n + ': recompensa inválida');
    if (r.tipo === 'desconto_pct' && !(r.valor >= 0 && r.valor <= 100)) e(n + ': percentual de 0 a 100');
    if (r.tipo === 'desconto_valor') preco(r.valor, n + ' (valor)');
    if (r.tipo === 'brinde' && !idsItens.has(r.itemId)) e(n + ': escolha o item de brinde');
    if (rg.prioridade != null && !Number.isInteger(rg.prioridade)) e(n + ': prioridade inválida');
  });
  return erros;
}

module.exports = { confere, DESENHOS };
