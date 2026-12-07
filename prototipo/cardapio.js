'use strict';
/*
 * Cardápio publicado: sabores, preços, bordas, massas, bebidas, promoções, entrega, horários e os ajustes do site.
 * Fica no banco (tabela cardapio_versoes), editado na gestão (Cardápio). Cada publicação é uma versão nova, com
 * quem publicou e quando; dá para voltar a uma versão anterior (vira uma versão nova, o histórico não se perde).
 * Enquanto ninguém publicou pela gestão, vale o cardápio embutido na página (src/data.json, via build.js).
 *
 * Várias instâncias: a publicação avisa as outras pelo LISTEN/NOTIFY do Postgres ({ k: 'cardapio' }); cada uma
 * relê a versão e passa a entregar a página nova. Duas pessoas editando ao mesmo tempo: quem publicar por último
 * com a versão desatualizada recebe 409 e vê quem publicou antes (não sobrescreve sem saber).
 *
 * Fotos dos sabores: enviadas pela gestão (já reduzidas no navegador), guardadas na tabela fotos e servidas em
 * /fotos/<id> com cache longo (o id muda a cada foto nova).
 */
const crypto = require('crypto');
const PIZZA = require('./src/tamanhos.js');

const ESQUEMA = `
  CREATE TABLE IF NOT EXISTS cardapio_versoes (
    versao INT PRIMARY KEY,
    dados JSONB NOT NULL,
    por TEXT NOT NULL DEFAULT '',
    nota TEXT NOT NULL DEFAULT '',
    em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS fotos (
    id TEXT PRIMARY KEY,
    tipo TEXT NOT NULL,
    dados BYTEA NOT NULL,
    por TEXT NOT NULL DEFAULT '',
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
`;
const MAX_JSON = 900 * 1024;       // o cardápio de hoje tem ~25 KB
const MAX_FOTO = 700 * 1024;       // a gestão reduz para ~1200 px em WebP/JPEG antes de enviar
const GUARDA_VERSOES = 200;
const TIPOS_FOTO = { 'image/webp': [0x52, 0x49, 0x46, 0x46], 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47] };
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9_-]{1,60}$/;
const COR = /^(#[0-9A-Fa-f]{3,8})?$/;

/** Confere a estrutura antes de publicar. Devolve a lista de problemas (vazia = pode publicar). */
function confere(d) { const a = confereModelo(d); return a.length >= 12 ? a : a.concat(confereSalao(d)).slice(0, 12); }
// módulo Salão (salao.js): em cada item, onde ele aparece (canal), o preço no salão e o setor que prepara
const LISTAS_SALAO = ['sabores', 'bordas', 'massas', 'adicionais', 'lanches', 'combos', 'itens', 'produtos'];
function confereSalao(d) {
  const erros = [];
  if (!d || typeof d !== 'object') return erros;
  const ok = (v) => v == null || v === '' || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10000);
  for (const k of LISTAS_SALAO) for (const x of Array.isArray(d[k]) ? d[k] : []) {
    if (!x || typeof x !== 'object') continue;
    const n = '"' + (x.nome || x.id || '?') + '"';
    if (x.canal != null && !['todos', 'delivery', 'salao'].includes(x.canal)) erros.push(n + ': onde aparece inválido (todos, delivery ou salao)');
    if (x.setor != null && x.setor !== '' && !['cozinha', 'bar'].includes(x.setor)) erros.push(n + ': setor inválido (cozinha ou bar)');
    const ps = x.precoSalao;
    if (ps != null && ps !== '' && (k === 'sabores' ? !(typeof ps === 'object' && !Array.isArray(ps) && Object.values(ps).every(ok)) : !ok(ps))) erros.push(n + ': preço no salão inválido');
  }
  return erros;
}
function confereModelo(d) {
  // hamburgueria: outro modelo de cardápio (lanches, adicionais, combos), conferido em cardapio-lanches.js
  // (restaurante: produtos, grupos de opções e variações, conferidos em cardapio-restaurante.js; o registro é o tipos.js)
  const outro = require('./tipos.js').confere(d);
  if (outro) return outro;
  const erros = [];
  const e = (m) => { if (erros.length < 12) erros.push(m); };
  const lista = (v, nome) => { if (!Array.isArray(v)) { e(nome + ': lista ausente'); return []; } return v; };
  const texto = (v, nome, max = 400, vazio = true) => { if (v == null && vazio) return; if (typeof v !== 'string' || v.length > max || (!vazio && !v.trim())) e(nome + ': texto inválido'); };
  const preco = (v, nome, nulo) => { if (v == null && nulo) return; if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 10000) e(nome + ': preço inválido'); };
  const ids = (arr, nome) => { const vistos = new Set(); arr.forEach((x, i) => { if (!x || typeof x !== 'object') { e(nome + ' #' + (i + 1) + ': item inválido'); return; } if (!ID.test(String(x.id))) e(nome + ' #' + (i + 1) + ': id inválido'); else if (vistos.has(x.id)) e(nome + ': id repetido (' + x.id + ')'); vistos.add(x.id); }); return vistos; };
  if (!d || typeof d !== 'object' || Array.isArray(d)) return ['cardápio inválido'];

  const c = d.config;
  if (!c || typeof c !== 'object') e('config ausente');
  else {
    texto(c.nome, 'Nome da pizzaria', 120, false);
    if (!/^\d{10,13}$/.test(String(c.whatsapp || ''))) e('WhatsApp que recebe os pedidos: use só números, com DDD');
    texto(c.endereco, 'Endereço da pizzaria', 300);
    ['telefoneFixo', 'instagram', 'tempoEntrega', 'tempoRetirada', 'fundadora', 'ceo', 'cepLoja'].forEach((k) => texto(c[k], k, 200));
    preco(c.pedidoMinimo, 'Pedido mínimo', true);
    ['lojaLat', 'lojaLng'].forEach((k) => { if (c[k] != null && c[k] !== '' && !(typeof c[k] === 'number' && Math.abs(c[k]) <= 180)) e(k + ': coordenada inválida'); });
    if (!['auto', 'aberto', 'fechado'].includes(c.statusManual || 'auto')) e('Situação agora: valor inválido');
    // tamanhos (src/tamanhos.js): de 1 a 8, id único; máximo de sabores e fatias no tamanho ou, no formato antigo,
    // em config.maxSabores e config.fatias
    const tams = lista(c.tamanhos, 'Tamanhos'), vistosT = new Set();
    if (!tams.length) e('Tamanhos: cadastre pelo menos um');
    if (tams.length > 8) e('Tamanhos: no máximo 8');
    tams.forEach((t, i) => {
      if (!t || !ID.test(String(t.id)) || t.id === 'b' || t.id === 'g') { e('Tamanho #' + (i + 1) + ': inválido'); return; }
      if (vistosT.has(t.id)) e('Tamanhos: id repetido (' + t.id + ')');
      vistosT.add(t.id);
      const nt = 'Tamanho "' + (t.nome || t.id) + '"';
      texto(t.nome, nt + ' (nome)', 30, false); texto(t.desc, nt + ' (descrição)', 200);
      const ms = t.maxSabores != null ? t.maxSabores : c.maxSabores && c.maxSabores[t.id], f = t.fatias != null ? t.fatias : c.fatias && c.fatias[t.id];
      if (!(Number.isInteger(ms) && ms >= 1 && ms <= 4)) e(nt + ': sabores por pizza de 1 a 4');
      if (!(Number.isInteger(f) && f >= 2 && f <= 16)) e(nt + ': fatias de 2 a 16');
      if (t.cm != null && t.cm !== '' && !(typeof t.cm === 'number' && t.cm >= 10 && t.cm <= 80)) e(nt + ': centímetros de 10 a 80');
    });
    if (c.regraMeio != null && !PIZZA.REGRAS.some((r) => r.id === c.regraMeio)) e('Regra do meio a meio inválida (maior, media ou proporcional)');
  }

  const categorias = lista(d.categorias, 'Categorias');
  const cats = ids(categorias, 'Categoria');
  categorias.forEach((x, i) => texto(x && x.nome, 'Categoria #' + (i + 1), 80, false));
  const sabores = lista(d.sabores, 'Sabores');
  const idsSabores = ids(sabores, 'Sabor');
  sabores.forEach((s, i) => {
    if (!s || typeof s !== 'object') return;
    const n = 'Sabor "' + (s.nome || '#' + (i + 1)) + '"';
    texto(s.nome, n + ' (nome)', 80, false); texto(s.ing, n + ' (ingredientes)', 600);
    if (!cats.has(s.cat)) e(n + ': categoria inexistente');
    preco(s.b, n + ' (broto)', true); preco(s.g, n + ' (grande)', true);
    if (s.precos != null && (typeof s.precos !== 'object' || Array.isArray(s.precos))) e(n + ': preços por tamanho inválidos');
    else if (s.precos) Object.keys(s.precos).forEach((k) => preco(s.precos[k], n + ' (' + k + ')', true));
    if (s.foto != null && s.foto !== '' && !(typeof s.foto === 'string' && (/^\/fotos\/[a-f0-9]{24}$/.test(s.foto) || /^https:\/\/[^\s"'<>]{1,500}$/.test(s.foto)))) e(n + ': foto inválida');
  });
  const bordas = lista(d.bordas, 'Bordas');
  const idsBordas = ids(bordas, 'Borda');
  if (!idsBordas.has('sem')) e('Bordas: a opção "sem borda" (id sem) não pode sair');
  bordas.forEach((b, i) => { if (!b) return; texto(b.nome, 'Borda #' + (i + 1), 80, false); preco(b.preco, 'Borda "' + b.nome + '"'); if (!COR.test(b.cor || '')) e('Borda "' + b.nome + '": cor inválida'); });
  const massas = lista(d.massas, 'Massas');
  ids(massas, 'Massa');
  if (!massas.length) e('Massas: cadastre pelo menos uma');
  massas.forEach((m, i) => { if (!m) return; texto(m.nome, 'Massa #' + (i + 1), 80, false); texto(m.desc, 'Massa (descrição)', 200); preco(m.preco, 'Massa "' + m.nome + '"'); });
  const adicionais = lista(d.adicionais, 'Acompanhamentos e bebidas');
  const idsItens = ids(adicionais, 'Item');
  adicionais.forEach((x, i) => { if (!x) return; if (!['acompanhamento', 'bebida'].includes(x.tipo)) e('Item #' + (i + 1) + ': tipo inválido'); texto(x.nome, 'Item #' + (i + 1), 80, false); texto(x.grupo, 'Item (grupo)', 80); preco(x.preco, 'Item "' + x.nome + '"'); });

  const hs = lista(d.horarios, 'Horários');
  const dias = new Set(hs.map((h) => h && h.dia));
  if (hs.length !== 7 || [0, 1, 2, 3, 4, 5, 6].some((x) => !dias.has(x))) e('Horários: precisa ter os 7 dias da semana');
  hs.forEach((h) => { if (h && h.aberto && (!HORA.test(h.abre || '') || !HORA.test(h.fecha || ''))) e('Horários: preencha abre e fecha dos dias abertos'); });

  const ent = d.entrega || {};
  const faixas = lista(ent.faixas, 'Faixas de entrega');
  faixas.forEach((f, i) => { if (!f || !(typeof f.ateKm === 'number' && f.ateKm > 0 && f.ateKm <= 200)) e('Faixa #' + (i + 1) + ': distância inválida'); else preco(f.taxa, 'Faixa até ' + f.ateKm + ' km'); });
  lista(ent.bairros, 'Regiões de reserva').forEach((b, i) => { if (!b || !(typeof b.km === 'number' && b.km >= 0 && b.km <= 200)) e('Região #' + (i + 1) + ': distância inválida'); else texto(b.nome, 'Região #' + (i + 1), 120, false); });

  const promos = lista(d.promocoes, 'Promoções');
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
    if (!['itens', 'valor'].includes(cd.tipo)) e(n + ': condição inválida');
    (Array.isArray(cd.slots) ? cd.slots : []).forEach((sl) => {
      if (!sl || !Number.isInteger(sl.qtd) || sl.qtd < 1 || sl.qtd > 20) e(n + ': quantidade inválida na condição');
      else (sl.sabores || []).forEach((id) => { if (!idsSabores.has(id)) e(n + ': sabor removido na condição (' + id + ')'); });
      if (sl) (sl.itens || []).forEach((id) => { if (!idsItens.has(id)) e(n + ': item removido na condição (' + id + ')'); });
      if (sl && sl.tipo === 'pizza' && sl.tamanho && c && Array.isArray(c.tamanhos) && !c.tamanhos.some((t) => t && t.id === sl.tamanho)) e(n + ': tamanho que não existe mais na condição (' + sl.tamanho + ')');
    });
    if (!['preco_fixo', 'desconto_pct', 'desconto_valor', 'brinde', 'frete_gratis', 'borda_gratis'].includes(r.tipo)) e(n + ': recompensa inválida');
    if (r.tipo === 'desconto_pct' && !(r.valor >= 0 && r.valor <= 100)) e(n + ': percentual de 0 a 100');
    if (['preco_fixo', 'desconto_valor'].includes(r.tipo)) preco(r.valor, n + ' (valor)');
    if (r.tipo === 'brinde' && !idsItens.has(r.itemId)) e(n + ': escolha o item de brinde');
    if (rg.prioridade != null && !Number.isInteger(rg.prioridade)) e(n + ': prioridade inválida');
  });
  return erros;
}

module.exports = function criaCardapio(ctx) {
  const { pool, um, todos, erro, json, jsonZ, lerCorpo, exigeAdmin, publicaEvento, dadosArquivo, aoMudar } = ctx;
  let atual = { versao: 0, dados: null, por: '', em: null };

  async function recarrega() {
    const l = await um('SELECT versao, dados, por, em FROM cardapio_versoes ORDER BY versao DESC LIMIT 1');
    if ((l ? l.versao : 0) === atual.versao) return;
    atual = l ? { versao: l.versao, dados: l.dados, por: l.por, em: l.em } : { versao: 0, dados: null, por: '', em: null }; // sem versões: volta ao da página
    try { aoMudar && aoMudar(); } catch (e) { console.error('cardápio:', e.message); }
  }
  // o que vale agora: a última versão publicada na gestão ou, sem nenhuma, o cardápio embutido na página
  const dados = () => atual.dados || dadosArquivo();
  const versao = () => atual.versao;

  async function publica(base, novo, s, nota) {
    const c = await pool.connect();
    let v;
    try {
      await c.query('BEGIN');
      await c.query('SELECT pg_advisory_xact_lock(727002)');
      const ult = (await c.query('SELECT versao, por, em FROM cardapio_versoes ORDER BY versao DESC LIMIT 1')).rows[0];
      const agora = ult ? ult.versao : 0;
      if (base !== agora) {
        const e = erro(409, (ult ? ult.por || 'Outra pessoa' : 'Outra pessoa') + ' publicou uma versão mais nova enquanto você editava.');
        e.extra = { versao: agora, por: ult && ult.por, em: ult && ult.em };
        throw e;
      }
      // acima também da versão embutida na página (data.json): senão a primeira publicação teria o mesmo número e as
      // páginas abertas não perceberiam a troca
      v = Math.max(agora, Number(dadosArquivo().versao) || 0) + 1;
      novo.versao = v;
      await c.query('INSERT INTO cardapio_versoes (versao, dados, por, nota) VALUES ($1, $2::jsonb, $3, $4)', [v, JSON.stringify(novo), s.nome || s.usuario, nota || '']);
      await c.query('DELETE FROM cardapio_versoes WHERE versao <= $1', [v - GUARDA_VERSOES]);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
    finally { c.release(); }
    await recarrega();
    publicaEvento({ k: 'cardapio', v });
    return v;
  }

  function limpa(d) {
    const novo = JSON.parse(JSON.stringify(d)); // cópia sem protótipos estranhos
    delete novo.usuarios; // usuários da equipe ficam na tabela equipe, nunca na página pública
    return novo;
  }

  async function rota(req, res, url) {
    const p = url.pathname, m = req.method;
    // públicas: a página do site pergunta a versão (barato) e, se mudou, baixa o cardápio novo
    if (m === 'GET' && p === '/api/cardapio/versao') return json(res, 200, { versao: dados().versao || 0 });
    if (m === 'GET' && p === '/api/cardapio/publico') { const d = Object.assign({}, dados()); delete d.usuarios; return jsonZ(req, res, 200, { dados: d }); }
    if (m === 'GET' && p === '/api/cardapio') {
      await exigeAdmin(req);
      return json(res, 200, { versao: atual.versao, por: atual.por, em: atual.em, dados: dados() });
    }
    if (m === 'PUT' && p === '/api/cardapio') {
      const s = await exigeAdmin(req);
      const b = await lerCorpo(req, MAX_JSON);
      const novo = limpa(b.dados);
      const problemas = confere(novo);
      if (problemas.length) { const e = erro(400, problemas[0]); e.extra = { problemas }; throw e; }
      const v = await publica(Number.isInteger(b.versao) ? b.versao : -1, novo, s, String(b.nota || '').slice(0, 200));
      return json(res, 200, { versao: v, por: atual.por, em: atual.em });
    }
    if (m === 'GET' && p === '/api/cardapio/versoes') {
      await exigeAdmin(req);
      return json(res, 200, { versoes: await todos('SELECT versao, por, nota, em FROM cardapio_versoes ORDER BY versao DESC LIMIT 30') });
    }
    if (m === 'POST' && p === '/api/cardapio/restaurar') {
      const s = await exigeAdmin(req);
      const b = await lerCorpo(req, 1024);
      const l = await um('SELECT dados FROM cardapio_versoes WHERE versao = $1', [+b.versao || 0]);
      if (!l) throw erro(404, 'versão não encontrada');
      const tipoDe = require('./tipos.js').doCardapio;
      if (tipoDe(l.dados) !== tipoDe(dados())) throw erro(409, 'Essa versão é de ' + tipoDe(l.dados) + ' e a loja agora é ' + tipoDe(dados()) + ': não dá para voltar para ela.');
      const v = await publica(Number.isInteger(b.base) ? b.base : -1, limpa(l.dados), s, 'volta à versão ' + b.versao);
      return json(res, 200, { versao: v, dados: dados() });
    }
    if (m === 'POST' && p === '/api/cardapio/fotos') {
      const s = await exigeAdmin(req);
      const b = await lerCorpo(req, Math.ceil(MAX_FOTO * 1.4) + 1024);
      const assinatura = TIPOS_FOTO[b.tipo];
      const buf = Buffer.from(String(b.base64 || ''), 'base64');
      if (!assinatura || !buf.length || buf.length > MAX_FOTO || assinatura.some((x, i) => buf[i] !== x)) throw erro(400, 'Envie uma imagem WebP, JPEG ou PNG de até 700 KB.');
      const id = crypto.randomBytes(12).toString('hex');
      await pool.query('INSERT INTO fotos (id, tipo, dados, por) VALUES ($1, $2, $3, $4)', [id, b.tipo, buf, s.nome || s.usuario]);
      return json(res, 200, { url: '/fotos/' + id });
    }
    throw erro(404, 'rota não encontrada');
  }

  // /fotos/<id>: pública (o site mostra), imutável (cada foto nova tem outro id)
  async function foto(req, res, id) {
    const l = /^[a-f0-9]{24}$/.test(id) ? await um('SELECT tipo, dados FROM fotos WHERE id = $1', [id]) : null;
    if (!l) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Foto não encontrada'); }
    res.writeHead(200, { 'Content-Type': l.tipo, 'Content-Length': l.dados.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" });
    res.end(req.method === 'HEAD' ? undefined : l.dados);
  }

  // publicação feita pelo próprio sistema (cardápio modelo de uma empresa nova)
  const publicaInterno = (d, por, nota) => publica(atual.versao, limpa(d), { nome: por }, nota);
  return { rota, foto, recarrega, dados, versao, confere, publicaInterno };
};
module.exports.ESQUEMA = ESQUEMA;
module.exports.confere = confere;
