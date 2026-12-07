'use strict';
/*
 * Cardápio de RESTAURANTE (lanchonete, marmitaria, prato do dia, porções, açaí, salgados, sucos): conferência antes de
 * publicar (o mesmo papel de confere() em cardapio.js e cardapio-lanches.js). Publicação, versões, fotos e rotas
 * continuam as de cardapio.js; muda só o formato dos dados.
 *
 * Modelo de dados (src/restaurante/modelo.json é o exemplo completo):
 *
 *   tipo: 'restaurante'
 *   versao, config, horarios, entrega        iguais aos da hamburgueria
 *   categorias: [{ id, nome, desc?, dias?, destaque? }]
 *               grupos do cardápio, na ordem do site. dias = [0..6] (0 = domingo): a categoria só aparece nesses dias
 *               (ex.: "Prato do dia"); ausente ou vazio = todos os dias. destaque = os produtos dela viram cartões
 *               grandes na seção do topo (Combos e destaques).
 *   grupos:     [{ id, nome, min, max, maxOpcao?, opcoes: [{ id, nome, desc?, preco, esgotado?, ativo? }] }]
 *               grupos de opções reaproveitáveis ("Escolha a proteína" mín 1 máx 1; "Acompanhamentos" mín 0 máx 3;
 *               "Adicionais do açaí" mín 0 máx 8, maxOpcao 3). min/max contam as unidades escolhidas no grupo;
 *               maxOpcao = quantas vezes a mesma opção entra (padrão 1). preco = acréscimo por unidade (0 = sem custo).
 *   produtos:   [{ id, nome, cat, desc?, preco, variacoes?, grupos?, foto?, ilustra?, novo?, esgotado?, ativo?, dias?,
 *                  sugestao?, canal?, precoSalao?, setor? }]
 *               variacoes = [{ id, nome, preco, esgotado? }] (tamanhos: P/M/G, 300/500 ml, marmita P/G): o cliente escolhe
 *               uma e o preço da linha passa a ser o dela (preco do produto fica como o "a partir de" do cartão).
 *               grupos = ids dos grupos de opções, na ordem em que o cliente responde. ilustra = desenho quando não há
 *               foto (src/restaurante/ilustra.js: prato, marmita, acai, salgado, pastel, suco, refri, agua, porcao,
 *               sobremesa, salada, caldo, lanche, cafe, combo); ausente = escolhido pelo nome. dias = como na categoria.
 *               sugestao = aparece no "Que tal…?" do pedido (bebidas, sobremesas).
 *   promocoes:  como as da hamburgueria (só por valor do pedido); no brinde, itemId = id de um produto.
 *
 * Itens do pedido (POST /api/pedidos, conferidos por precos-restaurante.js):
 *   { tipo: 'produto', qtd, nome, detalhe, obs, valor, produtoId, variacaoId?, opcoes: [{ grupoId, id, qtd }] }
 *   valor = total da linha ((preço do produto ou da variação + soma das opções) × qtd).
 */
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9_-]{1,60}$/;
const FOTO = (f) => typeof f === 'string' && (/^\/fotos\/[a-f0-9]{24}$/.test(f) || /^https:\/\/[^\s"'<>]{1,500}$/.test(f));
const ILUSTRAS = ['prato', 'marmita', 'acai', 'salgado', 'pastel', 'suco', 'refri', 'agua', 'porcao', 'sobremesa', 'salada', 'caldo', 'lanche', 'cafe', 'combo'];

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
  const dias = (v, n) => { if (v != null && (!Array.isArray(v) || v.some((x) => !Number.isInteger(x) || x < 0 || x > 6))) e(n + ': dias da semana inválidos'); };
  const inteiro = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return ['cardápio inválido'];
  if (d.tipo !== 'restaurante') e('Tipo do cardápio: esperado "restaurante"');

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
  categorias.forEach((x, i) => {
    if (!x || typeof x !== 'object') return;
    const n = 'Categoria "' + (x.nome || '#' + (i + 1)) + '"';
    texto(x.nome, n, 80, false); texto(x.desc, n + ' (descrição)', 300); dias(x.dias, n); sw(x.destaque, n);
  });

  const grupos = lista(d.grupos, 'Grupos de opções');
  const idsGrupos = ids(grupos, 'Grupo de opções');
  grupos.forEach((g, i) => {
    if (!g || typeof g !== 'object') return;
    const n = 'Grupo "' + (g.nome || '#' + (i + 1)) + '"';
    texto(g.nome, n + ' (nome)', 80, false);
    if (!inteiro(g.min, 0, 30)) e(n + ': mínimo de 0 a 30');
    if (!inteiro(g.max, 1, 30)) e(n + ': máximo de 1 a 30');
    else if (inteiro(g.min, 0, 30) && g.min > g.max) e(n + ': o mínimo passa do máximo');
    if (g.maxOpcao != null && !inteiro(g.maxOpcao, 1, 10)) e(n + ': vezes por opção de 1 a 10');
    const ops = Array.isArray(g.opcoes) ? g.opcoes : (e(n + ': lista de opções ausente'), []);
    if (!ops.length) e(n + ': cadastre pelo menos uma opção');
    if (ops.length > 60) e(n + ': opções demais (até 60)');
    ids(ops, n + ', opção');
    ops.forEach((o, k) => {
      if (!o || typeof o !== 'object') return;
      const no = n + ', opção "' + (o.nome || '#' + (k + 1)) + '"';
      texto(o.nome, no, 80, false); texto(o.desc, no + ' (descrição)', 200); preco(o.preco, no); sw(o.esgotado, no); sw(o.ativo, no);
    });
    // o mínimo precisa caber nas opções que existem (senão ninguém consegue pedir)
    if (inteiro(g.min, 1, 30) && ops.filter((o) => o && o.ativo !== false).length * (g.maxOpcao || 1) < g.min) e(n + ': o mínimo é maior do que as opções permitem');
  });

  const produtos = lista(d.produtos, 'Produtos');
  ids(produtos, 'Produto');
  produtos.forEach((p, i) => {
    if (!p || typeof p !== 'object') return;
    const n = 'Produto "' + (p.nome || '#' + (i + 1)) + '"';
    texto(p.nome, n + ' (nome)', 80, false); texto(p.desc, n + ' (descrição)', 600);
    if (!cats.has(p.cat)) e(n + ': categoria inexistente');
    preco(p.preco, n);
    if (p.variacoes != null) {
      if (!Array.isArray(p.variacoes)) e(n + ': variações inválidas');
      else {
        if (p.variacoes.length > 12) e(n + ': variações demais (até 12)');
        ids(p.variacoes, n + ', variação');
        p.variacoes.forEach((v, k) => { if (!v || typeof v !== 'object') return; const nv = n + ', variação "' + (v.nome || '#' + (k + 1)) + '"'; texto(v.nome, nv, 60, false); preco(v.preco, nv); sw(v.esgotado, nv); });
      }
    }
    if (p.grupos != null) {
      if (!Array.isArray(p.grupos)) e(n + ': grupos de opções inválidos');
      else {
        if (p.grupos.length > 12) e(n + ': grupos demais (até 12)');
        if (new Set(p.grupos).size !== p.grupos.length) e(n + ': o mesmo grupo de opções aparece duas vezes');
        p.grupos.forEach((id) => { if (!idsGrupos.has(id)) e(n + ': grupo de opções removido (' + id + ')'); });
      }
    }
    if (p.ilustra != null && p.ilustra !== '' && !ILUSTRAS.includes(p.ilustra)) e(n + ': desenho inválido');
    foto(p.foto, n); dias(p.dias, n); sw(p.novo, n); sw(p.esgotado, n); sw(p.ativo, n); sw(p.sugestao, n);
  });

  const hs = lista(d.horarios, 'Horários');
  const diasH = new Set(hs.map((h) => h && h.dia));
  if (hs.length !== 7 || [0, 1, 2, 3, 4, 5, 6].some((x) => !diasH.has(x))) e('Horários: precisa ter os 7 dias da semana');
  hs.forEach((h) => { if (h && h.aberto && (!HORA.test(h.abre || '') || !HORA.test(h.fecha || ''))) e('Horários: preencha abre e fecha dos dias abertos'); });

  const ent = d.entrega || {};
  const faixas = lista(ent.faixas, 'Faixas de entrega');
  faixas.forEach((f, i) => { if (!f || !(typeof f.ateKm === 'number' && f.ateKm > 0 && f.ateKm <= 200)) e('Faixa #' + (i + 1) + ': distância inválida'); else preco(f.taxa, 'Faixa até ' + f.ateKm + ' km'); });
  lista(ent.bairros, 'Regiões de reserva').forEach((b, i) => { if (!b || !(typeof b.km === 'number' && b.km >= 0 && b.km <= 200)) e('Região #' + (i + 1) + ': distância inválida'); else texto(b.nome, 'Região #' + (i + 1), 120, false); });

  const idsProd = new Set(produtos.filter((p) => p && typeof p === 'object').map((p) => p.id));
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
    if (cd.tipo !== 'valor') e(n + ': no restaurante a condição é o valor mínimo do pedido');
    preco(cd.valorMin, n + ' (valor mínimo)', true);
    if (!['desconto_pct', 'desconto_valor', 'brinde', 'frete_gratis'].includes(r.tipo)) e(n + ': recompensa inválida');
    if (r.tipo === 'desconto_pct' && !(r.valor >= 0 && r.valor <= 100)) e(n + ': percentual de 0 a 100');
    if (r.tipo === 'desconto_valor') preco(r.valor, n + ' (valor)');
    if (r.tipo === 'brinde' && !idsProd.has(r.itemId)) e(n + ': escolha o produto de brinde');
    if (rg.prioridade != null && !Number.isInteger(rg.prioridade)) e(n + ': prioridade inválida');
  });
  return erros;
}

module.exports = { confere, ILUSTRAS };
