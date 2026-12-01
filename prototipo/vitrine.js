'use strict';
/*
 * Página do produto e vitrine (fase 5: vender o visual).
 *
 *  - conheca.DOMINIO_BASE: a página do produto (dist/produto.html, montada pelo build-produto.js a partir de
 *    src/produto/) com o nome, a frase, o contato e os planos do portal. /_produto/<arquivo> serve as peças dela
 *    (arte desenhada sob demanda, imagem de compartilhamento) e /api/produto/aovivo, o quadro "ao vivo" da gestão
 *    (pedidos do simulador e números dos últimos 30 dias da pizzaria vitrine).
 *  - Empresas vitrine (uma pizzaria e uma hamburgueria, escolhidas no portal → Vitrine), também em produção:
 *      /_vitrine?tema=<id>&fotos=<modo>  o site com aquele template, para os iframes da página do produto
 *                                        (frame-ancestors liberado só para ela), com a faixa "Demonstração";
 *      /_vitrine/acompanhar              o acompanhamento de um pedido do simulador;
 *      /_demo                            a gestão só para olhar (sessão de 2 h; toda escrita responde 403);
 *      o próprio endereço da empresa     o site, também como demonstração.
 *    Pedidos e contas de cliente ficam desligados nelas: quem testa digita nome, telefone e endereço, e a gestão
 *    de demonstração é aberta a qualquer pessoa; aceitar o pedido mostraria esses dados a estranhos (e mandaria
 *    mensagem para um WhatsApp que ninguém atende). No lugar do WhatsApp, um aviso mostra a mensagem que a loja
 *    receberia; o "ao vivo" vem do simulador.
 *  - Simulador: enquanto alguém olha, chega um pedido de demonstração a cada ~45 s e anda pelas etapas (preparo,
 *    forno, saiu ou pronto, concluído). Limite por dia e por vez, limpeza diária (e o histórico de 90 dias refeito
 *    para a janela andar), trava no banco de controle (várias instâncias) e nunca mexe em empresa que não é vitrine,
 *    nem na empresa nº 1, nem em vitrine que tenha pedido de verdade.
 *
 * Configuração: tabela config do banco de controle, chave "vitrine" (portal → Vitrine, só administradores):
 *   { produto, frase, whatsapp, email, pizzaria: <id>, hamburgueria: <id>, simulador: true|false }
 * Variáveis: PRODUTO_NOME (nome do produto quando o portal não tem um).
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { gerarDemo } = require('./demo.js');

const MODOS_FOTO = ['detalhe', 'cartao', 'desligado'];
const PADRAO = { produto: '', frase: '', whatsapp: '', email: '', pizzaria: null, hamburgueria: null, simulador: true };
const NEUTRO = 'Delivery próprio'; // sem nome de produto (nem no portal, nem em PRODUTO_NOME)
const TRAVA_SIM = 727200; // advisory lock do simulador, no banco de controle
// (diaMax é trava contra descontrole: com a página aberta o dia todo, um a cada ~45 s dá uns 1.000)
const SIM = { cada: 15e3, novoMin: 38e3, novoVar: 16e3, ativosMax: 8, diaMax: 1200, olhandoMs: 150e3 };
// etapas de um pedido simulado: [status, segundos mínimos, máximos] (bem mais rápido que a vida real, para quem olha)
const ETAPAS = {
  entrega: [['preparo', 30, 50], ['forno', 60, 90], ['saiu', 70, 100], ['concluido', 80, 140]],
  retirada: [['preparo', 30, 50], ['forno', 60, 90], ['pronto', 70, 100], ['concluido', 40, 80]]
};
const EQUIPE = ['Carla', 'Júnior'];
const ENTREGADORES = ['João', 'Marcos', 'Felipe', 'Rafa'];
const COLUNAS = ['id', 'token', 'codigo', 'dia', 'criadoEm', 'atualizadoEm', 'canal', 'status', 'modo', 'total', 'demo', 'contaId', 'entregadorId'];

const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsonNaPagina = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
const iso = (t) => new Date(t).toISOString();
const escolhe = (l) => l[Math.floor(Math.random() * l.length)];
const somaDias = (dia, n) => { const d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dadosDoPedido = (p) => { const d = Object.assign({}, p); COLUNAS.forEach((k) => delete d[k]); return JSON.stringify(d); };
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
// mesma chave do loja.js: telefone (DDD + 8 últimos dígitos) ou o nome
function chaveCliente(nome, fone) {
  let d = String(fone || '').replace(/\D/g, '');
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  if (d.length >= 10) return d.slice(0, 2) + d.slice(-8);
  return 'nome:' + semAcento(nome);
}
const tokenNovo = () => crypto.randomBytes(24).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 22).padEnd(22, 'x');
const codigoNovo = () => '#' + crypto.randomBytes(4).readUInt32BE(0).toString(36).toUpperCase().slice(-5).padStart(5, '0');
// duração de cada etapa (ms): sempre a mesma para o mesmo pedido, qualquer que seja a instância que calcula
function etapasDe(token, modo) {
  const h = crypto.createHash('sha256').update(String(token)).digest();
  return (ETAPAS[modo] || ETAPAS.entrega).map(([st, a, b], i) => [st, Math.round((a + (b - a) * (h[i] / 255)) * 1000)]);
}
const zap = (n) => { const d = String(n || '').replace(/\D/g, ''); return d.length === 10 || d.length === 11 ? '55' + d : /^55\d{10,11}$/.test(d) ? d : ''; };

// pedidos de lanche para o simulador, enquanto o gerador de demonstração (demo.js) só fizer pizza
const NOMES = ['Ana', 'Bruno', 'Camila', 'Carlos', 'Daniela', 'Diego', 'Fernanda', 'Gabriel', 'Helena', 'Igor', 'Juliana', 'Lucas', 'Mariana', 'Pedro', 'Rafaela', 'Thiago', 'Vanessa', 'Beatriz', 'Caio', 'Larissa', 'Otávio', 'Yasmin'];
const SOBRENOMES = ['Silva', 'Santos', 'Oliveira', 'Souza', 'Lima', 'Costa', 'Almeida', 'Rocha', 'Dias', 'Martins', 'Barbosa', 'Freitas'];
const BAIRROS = [['Centro', 2.1], ['Vila Tibério', 3.4], ['Jardim Paulista', 4.2], ['Campos Elísios', 2.8], ['Ipiranga', 5.1], ['Higienópolis', 3.9], ['Jardim Sumaré', 6.3], ['Ribeirânia', 7.2], ['Jardim Irajá', 5.6]];
const RUAS = ['Rua São Paulo', 'Avenida Nove de Julho', 'Rua Garibaldi', 'Rua Tibiriçá', 'Rua Lafaiete', 'Avenida Independência', 'Rua Duque de Caxias'];
function pedidosDeLanche(d) {
  const r2 = (v) => Math.round(v * 100) / 100;
  const lanches = (d.lanches || []).filter((l) => l && +l.preco > 0 && l.ativo !== false && !l.esgotado);
  if (!lanches.length) return [];
  const combos = (d.combos || []).filter((c) => c && +c.preco > 0 && c.ativo !== false);
  const bebidas = (d.itens || []).filter((i) => i && i.tipo === 'bebida' && +i.preco > 0 && i.ativo !== false);
  const porcoes = (d.itens || []).filter((i) => i && i.tipo === 'acompanhamento' && +i.preco > 0 && i.ativo !== false);
  const faixas = ((d.entrega || {}).faixas || [{ ateKm: 3, taxa: 5 }, { ateKm: 10, taxa: 8 }]).slice().sort((a, b) => a.ateKm - b.ateKm);
  const lista = [];
  for (let k = 0; k < 48; k++) {
    const itens = [];
    if (combos.length && Math.random() < 0.35) {
      const c = escolhe(combos);
      const l = lanches.find((x) => (c.lanches || []).includes(x.id)) || escolhe(lanches);
      itens.push({ qtd: 1, tipo: 'combo', nome: c.nome, detalhe: l.nome, obs: '', valor: +c.preco, comboId: c.id, lancheId: l.id });
    }
    for (let n = Math.random() < 0.6 ? 1 : 2; n > 0; n--) {
      const l = escolhe(lanches), q = Math.random() < 0.18 ? 2 : 1;
      const igual = itens.find((x) => x.tipo === 'lanche' && x.lancheId === l.id);
      if (igual) { igual.qtd += q; igual.valor = r2(igual.valor + +l.preco * q); continue; }
      itens.push({ qtd: q, tipo: 'lanche', nome: l.nome, detalhe: Math.random() < 0.3 ? 'ao ponto' : '', obs: Math.random() < 0.1 ? 'sem cebola' : '', valor: r2(+l.preco * q), lancheId: l.id });
    }
    if (porcoes.length && Math.random() < 0.4) { const x = escolhe(porcoes); itens.push({ qtd: 1, tipo: 'item', nome: x.nome, detalhe: '', obs: '', valor: +x.preco }); }
    if (bebidas.length && Math.random() < 0.6) { const x = escolhe(bebidas), q = Math.random() < 0.25 ? 2 : 1; itens.push({ qtd: q, tipo: 'item', nome: x.nome, detalhe: '', obs: '', valor: r2(+x.preco * q) }); }
    const subtotal = r2(itens.reduce((s, x) => s + x.valor, 0));
    const modo = Math.random() < 0.75 ? 'entrega' : 'retirada';
    const b = escolhe(BAIRROS), km = modo === 'entrega' ? b[1] : null;
    const taxa = modo === 'entrega' ? +((faixas.find((f) => km <= f.ateKm) || faixas[faixas.length - 1] || { taxa: 0 }).taxa || 0) : 0;
    const forma = escolhe(['pix', 'pix', 'credito', 'debito', 'dinheiro']);
    const total = r2(subtotal + taxa);
    lista.push({
      canal: 'site', modo, cliente: { nome: escolhe(NOMES) + ' ' + escolhe(SOBRENOMES), fone: '(16) 9' + (1000 + Math.floor(Math.random() * 9000)) + '-' + (1000 + Math.floor(Math.random() * 9000)) },
      endereco: modo === 'entrega' ? { cep: '', rua: escolhe(RUAS), numero: String(10 + Math.floor(Math.random() * 2400)), compl: '', bairro: b[0], cidade: 'Ribeirão Preto/SP', ref: '' } : null,
      km, geo: null, itens, promocoes: [], subtotal, desconto: 0, taxa, freteGratis: false, total,
      pagamento: { forma, trocoPara: forma === 'dinheiro' ? Math.ceil(total / 50) * 50 : null, semTroco: false }, obs: ''
    });
  }
  return lista;
}
// a vitrine fica sempre aberta: o histórico e os pedidos do simulador saem de um cardápio aberto todo dia
const todoDiaAberto = (d) => Object.assign({}, d, { horarios: [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, aberto: true, abre: '18:00', fecha: '23:30' })) });
// a lista serve para o tipo de cozinha? (o gerador de demonstração pode ainda não saber fazer lanche)
const listaServe = (lista, tipo) => Array.isArray(lista) && lista.length > 0 && lista.some((p) => (p.itens || []).some((i) => (tipo === 'hamburgueria' ? i.tipo === 'lanche' || i.tipo === 'combo' : i.tipo === 'pizza')));

module.exports = function criaVitrine(V) {
  // V: { pool, um, todos, erro, json, lerCorpo, cookies, ipDe, seguro, limite, paginaSimples, saas, temas, obtemLoja,
  //      publica(obj), dist, dominioBase, portaPublica }
  const { um, todos, erro, json, lerCorpo, saas } = V;
  const ENV_PRODUTO = String(process.env.PRODUTO_NOME || '').trim();
  const porta = V.portaPublica && V.portaPublica !== 80 && V.portaPublica !== 443 ? ':' + V.portaPublica : '';
  const local = V.dominioBase === 'localhost';
  const origemProduto = () => (local ? 'http://conheca.localhost' + porta : 'https://conheca.' + V.dominioBase);

  /* ======================= configuração (banco de controle, chave "vitrine") ======================= */
  let cfg = Object.assign({}, PADRAO), cfgVersao = 0, planos = [], testeDias = 14;
  async function carrega() {
    const [l, pl, cob] = await Promise.all([
      um("SELECT valor FROM config WHERE chave = 'vitrine'"),
      todos('SELECT id, codigo, nome, descricao, preco, por_loja, recursos, ordem FROM planos WHERE ativo ORDER BY ordem, id'),
      um("SELECT valor FROM config WHERE chave = 'cobranca'")
    ]);
    const novo = Object.assign({}, PADRAO, l ? l.valor : {});
    const td = cob && cob.valor && Number.isFinite(+cob.valor.testeDias) ? +cob.valor.testeDias : 14;
    if (JSON.stringify(novo) !== JSON.stringify(cfg) || JSON.stringify(pl) !== JSON.stringify(planos) || td !== testeDias) { cfg = novo; planos = pl; testeDias = td; cfgVersao++; }
  }
  const recarrega = () => carrega().catch((e) => console.error('vitrine (configuração):', e.message));
  setTimeout(recarrega, 1500).unref();
  setInterval(recarrega, 15e3).unref(); // outras instâncias veem a mudança do portal em até 15 s

  const nomeProduto = () => String(cfg.produto || ENV_PRODUTO || '').trim();
  // empresa vitrine de um tipo (ou null): precisa existir, ser do tipo, estar ativa e não ser a empresa nº 1
  function vitrineDe(tipo) {
    const id = cfg[tipo];
    const e = id ? saas.empresa(id) : null;
    return e && e.tipo === tipo && e.situacao === 'ativa' && !e.legado && !e.padrao ? e : null;
  }
  const ehVitrine = (e) => {
    if (!e) return false;
    const a = vitrineDe('pizzaria'), b = vitrineDe('hamburgueria');
    return (!!a && a.id === e.id) || (!!b && b.id === e.id);
  };

  /* ======================= quem está olhando (o simulador só cria pedido com alguém vendo) ======================= */
  const olhadas = new Map(), gravadas = new Map(), instancias = new Map();
  function olhando(e, loja) {
    const agora = Date.now();
    olhadas.set(e.id, agora);
    if (loja) instancias.set(e.id, loja);
    if (!loja || agora - (gravadas.get(e.id) || 0) < 20e3) return;
    gravadas.set(e.id, agora);
    loja.gravaConfig('vitrine-olhada', iso(agora)).catch(() => {}); // vale para a instância que roda o simulador
  }
  async function alguemOlhando(e, loja) {
    if (Date.now() - (olhadas.get(e.id) || 0) < SIM.olhandoMs) return true;
    const t = await loja.lerConfig('vitrine-olhada', null);
    return !!t && Date.now() - Date.parse(t) < SIM.olhandoMs;
  }
  // gestão de demonstração aberta (eventos ao vivo) e acompanhamento aberto contam como alguém olhando
  setInterval(() => {
    for (const [id, inst] of instancias) {
      const e = saas.empresa(id);
      if (!e || !ehVitrine(e)) { instancias.delete(id); continue; }
      try { if (inst.conexoes() > 0) olhando(e, inst); } catch (er) { instancias.delete(id); }
    }
  }, 20e3).unref();

  /* ======================= site da vitrine: template pedido, faixa e aviso no lugar do WhatsApp ======================= */
  // a vitrine fica sempre aberta e aceitando montar pedido (o envio é que vira aviso)
  function ajustaDados(html) {
    return html.replace(/(<script type="application\/json" id="pp-data">)([\s\S]*?)(<\/script>)/, (m0, a, atual, b) => {
      try {
        const d = JSON.parse(atual);
        d.config = Object.assign({}, d.config, { modoTeste: true, statusManual: 'aberto' });
        return a + jsonNaPagina(d) + b;
      } catch (e) { return m0; }
    });
  }
  // fragmentos que o build-produto.js gera em dist/produto (faixa e aviso da vitrine; faixa da gestão de demonstração)
  const cacheFrag = new Map();
  let fragVersao = 0;
  function fragmento(nome, reserva) {
    const arq = path.join(V.dist, 'produto', nome);
    let st;
    try { st = fs.statSync(arq); } catch (e) { return reserva; }
    const c = cacheFrag.get(nome);
    if (c && c.mtime === st.mtimeMs) return c.txt;
    const txt = fs.readFileSync(arq, 'utf8');
    cacheFrag.set(nome, { mtime: st.mtimeMs, txt });
    fragVersao++;
    return txt;
  }
  const blocoVitrine = () => fragmento('vitrine-faixa.html', '<div role="note" style="position:fixed;left:10px;bottom:10px;z-index:2147480000;pointer-events:none;padding:6px 11px;border-radius:999px;background:#1E1B16;color:#FBF4E6;font:800 11px system-ui;letter-spacing:.09em;text-transform:uppercase">Demonstração</div>')
    .replace("'%%ORIGEM%%'", () => JSON.stringify(origemProduto()))
    .replace(/%%PRODUTO%%/g, () => escHtml(origemProduto() + '/'));
  const cacheVit = new Map();
  function guarda(chave, html) {
    const buf = Buffer.from(html);
    const c = { buf, gz: zlib.gzipSync(buf, { level: 8 }), etag: '"v' + crypto.createHash('sha1').update(buf).digest('base64url').slice(0, 20) + '"' };
    cacheVit.set(chave, c);
    if (cacheVit.size > 80) cacheVit.delete(cacheVit.keys().next().value);
    return c;
  }
  function envia(req, res, c, extras) {
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const h = Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', Vary: 'Accept-Encoding', ETag: c.etag }, extras || {});
    if (req.headers['if-none-match'] === c.etag) { res.writeHead(304, h); return res.end(); }
    h['Content-Length'] = gz ? c.gz.length : c.buf.length;
    if (gz) h['Content-Encoding'] = 'gzip';
    res.writeHead(200, h);
    res.end(req.method === 'HEAD' ? undefined : gz ? c.gz : c.buf);
  }
  function enviaVitrine(req, res, url, e, loja) {
    const cat = V.temas.catalogo();
    const pedido = url.searchParams.get('tema');
    const tema = pedido && cat.temas.some((t) => t.id === pedido) ? pedido : null;
    const fotos = MODOS_FOTO.includes(url.searchParams.get('fotos')) ? url.searchParams.get('fotos') : null;
    const atual = loja.siteAtual().dados || {};
    const dados = tema || fotos ? Object.assign({}, atual, { tema: tema || atual.tema || 'forno-tradicional', secoes: atual.secoes || [] }, fotos ? { fotos } : {}) : undefined;
    const bloco = blocoVitrine(), cabeca = fragmento('vitrine-guarda.html', '');
    const chave = e.id + '|' + (tema || '') + '|' + (fotos || '') + '|' + loja.versaoPaginas('site') + '|' + origemProduto() + '|' + fragVersao;
    let c = cacheVit.get(chave);
    if (!c) {
      let html = ajustaDados(loja.htmlPagina('site', dados));
      html = html.replace('</head>', () => '<meta name="robots" content="noindex">\n</head>');
      // a guarda (foco e rolagem automáticos só dentro do iframe) entra antes de qualquer script do site
      const ch = html.indexOf('<meta charset="utf-8">');
      if (cabeca) html = ch >= 0 ? html.slice(0, ch + 22) + cabeca + html.slice(ch + 22) : html.replace('<head>', () => '<head>' + cabeca);
      const i = html.lastIndexOf('</body>');
      html = i >= 0 ? html.slice(0, i) + bloco + html.slice(i) : html + bloco;
      c = guarda(chave, html);
    }
    olhando(e, loja);
    return envia(req, res, c, {
      'Cache-Control': 'public, max-age=60, stale-while-revalidate=600',
      'Content-Security-Policy': "frame-ancestors 'self' " + origemProduto(),
      'X-Robots-Tag': 'noindex'
    });
  }

  /* ======================= gestão de demonstração (só para olhar) ======================= */
  const faixaGestao = () => fragmento('demo-faixa.html', '<div role="note" style="position:fixed;left:12px;bottom:12px;z-index:60;padding:8px 14px;border-radius:999px;background:#1E1B16;color:#F3C969;font:800 12px system-ui">Demonstração: só para olhar</div>').replace(/%%PRODUTO%%/g, () => escHtml(origemProduto() + '/'));
  function enviaGestaoDemo(req, res, e, loja) {
    const faixa = faixaGestao();
    const chave = 'gestao|' + e.id + '|' + loja.versaoPaginas('gestao') + '|' + origemProduto() + '|' + fragVersao;
    let c = cacheVit.get(chave);
    if (!c) {
      let html = loja.htmlPagina('gestao');
      html = html.replace('</head>', () => '<meta name="robots" content="noindex">\n</head>');
      const i = html.lastIndexOf('</body>');
      html = i >= 0 ? html.slice(0, i) + faixa + html.slice(i) : html + faixa;
      c = guarda(chave, html);
    }
    return envia(req, res, c, { 'Cache-Control': 'no-store', 'X-Frame-Options': 'SAMEORIGIN', 'X-Robots-Tag': 'noindex' });
  }
  const sessaoDemo = async (req, loja) => { const s = await loja.sessaoDe(req); return s && s.usuario === 'demo' ? s : null; };

  /* ======================= rotas no endereço de uma empresa ======================= */
  // devolve true quando respondeu; empresa que não é vitrine só passa por aqui em /_vitrine e /_demo (404)
  async function rotaEmpresa(req, res, url, e, loja) {
    const p = url.pathname, m = req.method;
    const especial = p === '/_vitrine' || p === '/_vitrine/acompanhar' || p === '/_demo';
    const vit = ehVitrine(e);
    if (!vit) {
      if (!especial) return false;
      V.paginaSimples(res, 404, 'Endereço não encontrado', 'Esta página não existe.');
      return true;
    }
    instancias.set(e.id, loja);
    const leitura = m === 'GET' || m === 'HEAD';
    if (leitura && (p === '/_vitrine' || p === '/' || p === '/index.html')) { enviaVitrine(req, res, url, e, loja); return true; }
    if (leitura && p === '/_vitrine/acompanhar') {
      // o pedido do simulador mais adiantado que ainda está andando (de preferência na rua)
      const l = await loja.um("SELECT token FROM pedidos WHERE demo AND dados->>'simulado' = 'true' AND dia = $1 AND status NOT IN ('concluido', 'cancelado') ORDER BY CASE status WHEN 'saiu' THEN 0 WHEN 'forno' THEN 1 WHEN 'pronto' THEN 2 WHEN 'preparo' THEN 3 ELSE 4 END, id DESC LIMIT 1", [loja.diaOperacional()]);
      const tema = url.searchParams.get('tema');
      const q = tema && V.temas.catalogo().temas.some((t) => t.id === tema) ? '?tema=' + encodeURIComponent(tema) : '';
      olhando(e, loja);
      res.writeHead(302, { Location: '/_vitrine' + q + (l ? '#acompanhar/' + l.token : ''), 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
      res.end();
      return true;
    }
    if (leitura && p === '/_demo') {
      if (!(await V.limite('demo:' + V.ipDe(req), 40, 3600))) { V.paginaSimples(res, 429, 'Calma aí', 'Muitas demonstrações abertas daqui. Tente de novo daqui a pouco.'); return true; }
      const s = await loja.criaSessao({ usuario: 'demo', nome: 'Demonstração', admin: true, horas: 2 });
      olhando(e, loja);
      res.writeHead(302, { Location: '/gestao#/aovivo', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Set-Cookie': 'pp_sess=' + s.token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + s.horas * 3600 + (V.seguro(req) ? '; Secure' : '') });
      res.end();
      return true;
    }
    if (leitura && (p === '/gestao' || p === '/gestao/')) {
      if (!(await sessaoDemo(req, loja))) return false; // a equipe (suporte, "entrar como") vê a gestão normal
      olhando(e, loja);
      enviaGestaoDemo(req, res, e, loja);
      return true;
    }
    if (p.startsWith('/api/')) {
      if (leitura) { if (p === '/api/pedidos' || p === '/api/eventos' || p === '/api/analise') olhando(e, loja); return false; }
      // site da vitrine: pedido e conta de cliente desligados (a equipe, com sessão, lança normalmente; a demonstração
      // só olha, e quem barra é o loja.js)
      if (p === '/api/pedidos' && !(await loja.sessaoDe(req))) throw erro(403, 'Demonstração: esta loja é de exemplo e os pedidos não são enviados.');
      if ((p === '/api/conta' || p.startsWith('/api/conta/')) && p !== '/api/conta/sair') throw erro(403, 'Demonstração: aqui as contas de cliente ficam desligadas.');
    }
    return false;
  }

  /* ======================= simulador ======================= */
  const modelos = new Map(); // empresa → { chave, lista } (pedidos de onde saem os itens, o cliente e o endereço)
  function modelosDe(e, loja, hoje) {
    const d = loja.dadosSite();
    const chave = hoje + '|' + loja.cardapio.versao();
    const m = modelos.get(e.id);
    if (m && m.chave === chave) return m.lista;
    let lista = null;
    try { lista = gerarDemo(todoDiaAberto(d), { hoje, dias: 7, lojaGeo: { lat: -21.1229, lng: -47.8267 } }); } catch (er) { lista = null; }
    if (!listaServe(lista, e.tipo)) lista = e.tipo === 'hamburgueria' ? pedidosDeLanche(d) : [];
    modelos.set(e.id, { chave, lista });
    return lista;
  }
  // aplica as etapas cujo horário já passou (devolve true se mudou)
  function avancaNoTempo(p, agora) {
    const et = etapasDe(p.token, p.modo);
    let i = et.findIndex(([st]) => st === p.status) + 1;
    let t = Date.parse((p.historico[p.historico.length - 1] || {}).em || p.criadoEm);
    let mudou = false;
    while (i < et.length && t + et[i][1] <= agora) {
      t += et[i][1];
      const st = et[i][0];
      p.status = st;
      p.historico = p.historico.concat({ status: st, em: iso(t), por: escolhe(EQUIPE) });
      p.atualizadoEm = iso(t);
      if (st === 'preparo') p.previsao = iso(t + et.slice(i + 1).reduce((s, x) => s + x[1], 0) + 30e3);
      if (st === 'saiu') p.entregador = escolhe(ENTREGADORES);
      if (st === 'concluido') p.pago = true;
      i++; mudou = true;
    }
    return mudou;
  }
  function pedidoSimulado(base, hoje, atraso) {
    const t0 = Date.now() - (atraso || 0);
    const canal = Math.random() < 0.82 ? 'site' : (['whatsapp', 'telefone'].includes(base.canal) ? base.canal : 'whatsapp');
    const modo = base.modo === 'retirada' ? 'retirada' : 'entrega';
    const p = {
      token: tokenNovo(), codigo: codigoNovo(), dia: hoje, criadoEm: iso(t0), atualizadoEm: iso(t0), canal, modo, status: 'novo', total: +base.total || 0,
      cliente: base.cliente || { nome: 'Cliente', fone: '' }, endereco: modo === 'entrega' ? base.endereco || null : null,
      km: modo === 'entrega' ? (base.km == null ? null : base.km) : null, geo: modo === 'entrega' ? base.geo || null : null,
      itens: base.itens || [], promocoes: base.promocoes || [], subtotal: +base.subtotal || 0, desconto: +base.desconto || 0, taxa: modo === 'entrega' ? +base.taxa || 0 : 0, freteGratis: !!base.freteGratis,
      pagamento: base.pagamento || { forma: 'pix', trocoPara: null, semTroco: false }, obs: base.obs || '', cupom: '',
      historico: [{ status: 'novo', em: iso(t0), por: canal === 'site' ? 'cliente' : escolhe(EQUIPE) }],
      origem: '', pago: false, entregador: '', obsInterna: '', motivo: '', previsao: null, demo: true, simulado: true
    };
    avancaNoTempo(p, Date.now()); // começo do quadro: os que "chegaram antes" já entram andando
    return p;
  }
  async function insere(c, lista) {
    for (let i = 0; i < lista.length; i += 400) {
      const lote = lista.slice(i, i + 400), vals = [], ps = [];
      lote.forEach((x, k) => {
        const b = k * 11;
        ps.push('(' + Array.from({ length: 11 }, (_, j) => '$' + (b + j + 1) + (j === 10 ? '::jsonb' : '')).join(',') + ', true)');
        vals.push(x.token, x.codigo, x.dia, x.criadoEm, x.atualizadoEm, x.canal, x.status, x.modo, x.total, chaveCliente(x.cliente && x.cliente.nome, x.cliente && x.cliente.fone), dadosDoPedido(x));
      });
      await c.query('INSERT INTO pedidos (token, codigo, dia, criado_em, atualizado_em, canal, status, modo, total, cliente_chave, dados, demo) VALUES ' + ps.join(',') + ' ON CONFLICT (token) DO NOTHING', vals);
    }
  }
  // uma vez por dia: some com os pedidos simulados dos dias anteriores e refaz o histórico de 90 dias (Análises e
  // Clientes continuam com cara de loja movimentada; a janela anda com os dias)
  const diaFeito = new Map();
  async function manutencaoDiaria(e, loja, hoje) {
    if (diaFeito.get(e.id) === hoje) return;
    if ((await loja.lerConfig('vitrine-dia', null)) !== hoje) {
      await loja.pool.query("DELETE FROM pedidos WHERE demo AND dados->>'simulado' = 'true' AND dia < $1", [hoje]);
      const h = await loja.um("SELECT COUNT(*) AS n, MAX(dia) AS ult FROM pedidos WHERE demo AND COALESCE(dados->>'simulado', '') <> 'true'");
      if (!h.n || String(h.ult) < somaDias(hoje, -1)) {
        let lista = null;
        try { lista = gerarDemo(todoDiaAberto(loja.dadosSite()), { hoje, dias: 90, lojaGeo: (await loja.lerConfig('lojaGeo', null)) || { lat: -21.1229, lng: -47.8267 } }); } catch (er) { lista = null; }
        if (listaServe(lista, e.tipo)) {
          const c = await loja.pool.connect();
          try {
            await c.query('BEGIN');
            await c.query("DELETE FROM pedidos WHERE demo AND COALESCE(dados->>'simulado', '') <> 'true'");
            await insere(c, lista);
            await c.query('COMMIT');
            console.log('[vitrine ' + e.slug + '] histórico de demonstração refeito: ' + lista.length + ' pedidos');
          } catch (er) { await c.query('ROLLBACK').catch(() => {}); throw er; } finally { c.release(); }
        }
      }
      await loja.gravaConfig('vitrine-dia', hoje);
    }
    diaFeito.set(e.id, hoje);
  }
  const avisados = new Set();
  async function simulaEmpresa(e) {
    const loja = await V.obtemLoja(e);
    instancias.set(e.id, loja);
    // segurança: vitrine com pedido de verdade não é tocada (alguém escolheu a empresa errada no portal)
    if ((await loja.um('SELECT EXISTS (SELECT 1 FROM pedidos WHERE NOT demo) AS tem')).tem) {
      if (!avisados.has(e.id)) { avisados.add(e.id); console.error('[vitrine ' + e.slug + '] tem pedidos de verdade: o simulador não mexe nela.'); }
      return;
    }
    avisados.delete(e.id);
    const hoje = loja.diaOperacional();
    await manutencaoDiaria(e, loja, hoje);
    // 1) os pedidos andam (sempre, para nenhum ficar parado)
    const ativos = await loja.todos("SELECT * FROM pedidos WHERE demo AND dados->>'simulado' = 'true' AND status NOT IN ('concluido', 'cancelado') ORDER BY id LIMIT 60");
    const agora = Date.now();
    for (const l of ativos) {
      const p = Object.assign({}, l.dados, { token: l.token, status: l.status, modo: l.modo, criadoEm: l.criado_em });
      if (!Array.isArray(p.historico) || !p.historico.length) p.historico = [{ status: l.status, em: l.criado_em, por: 'cliente' }];
      if (!avancaNoTempo(p, agora)) continue;
      const r = await loja.um('UPDATE pedidos SET status = $1, atualizado_em = $2, dados = $3::jsonb WHERE id = $4 AND status = $5 RETURNING id', [p.status, p.atualizadoEm, dadosDoPedido(p), l.id, l.status]);
      if (r) V.publica({ e: e.id, id: l.id, tipo: 'atualizado' });
    }
    // 2) chega pedido novo, só com alguém olhando e dentro dos limites
    if (!(await alguemOlhando(e, loja))) return;
    const st = await loja.um("SELECT COUNT(*) FILTER (WHERE status NOT IN ('concluido', 'cancelado')) AS ativos, COUNT(*) AS hoje, MAX(criado_em) AS ultimo FROM pedidos WHERE demo AND dados->>'simulado' = 'true' AND dia = $1", [hoje]);
    if (+st.hoje >= SIM.diaMax || +st.ativos >= SIM.ativosMax) return;
    const espera = SIM.novoMin + (crypto.createHash('md5').update(String(st.ultimo)).digest()[0] / 255) * SIM.novoVar;
    if (+st.ativos > 0 && st.ultimo && agora - Date.parse(st.ultimo) < espera) return;
    const lista = modelosDe(e, loja, hoje);
    if (!lista.length) return;
    // quadro vazio: chegam três de uma vez, em etapas diferentes (quem abre a gestão já vê movimento)
    const atrasos = +st.ativos === 0 ? [200e3, 95e3, 0] : [0];
    for (const a of atrasos) {
      const p = pedidoSimulado(escolhe(lista), hoje, a);
      const l = await loja.um('INSERT INTO pedidos (token, codigo, dia, criado_em, atualizado_em, canal, status, modo, total, cliente_chave, dados, demo) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, true) ON CONFLICT (token) DO NOTHING RETURNING id',
        [p.token, p.codigo, p.dia, p.criadoEm, p.atualizadoEm, p.canal, p.status, p.modo, p.total, chaveCliente(p.cliente.nome, p.cliente.fone), dadosDoPedido(p)]);
      if (l) V.publica({ e: e.id, id: l.id, tipo: 'novo' });
    }
  }
  let simulando = false;
  async function simula() {
    if (simulando || !cfg.simulador) return;
    const alvos = [vitrineDe('pizzaria'), vitrineDe('hamburgueria')].filter(Boolean);
    if (!alvos.length) return;
    simulando = true;
    let c = null, travou = false;
    try {
      c = await V.pool.connect();
      travou = (await c.query('SELECT pg_try_advisory_lock($1) AS ok', [TRAVA_SIM])).rows[0].ok;
      if (!travou) return; // outra instância está simulando
      for (const e of alvos) { try { await simulaEmpresa(e); } catch (er) { console.error('[vitrine ' + e.slug + '] simulador:', er.message); } }
    } catch (er) { console.error('vitrine (simulador):', er.message); }
    finally {
      if (c) { if (travou) await c.query('SELECT pg_advisory_unlock($1)', [TRAVA_SIM]).catch(() => {}); c.release(); }
      simulando = false;
    }
  }
  setTimeout(() => { simula(); setInterval(simula, SIM.cada).unref(); }, 8e3).unref();

  /* ======================= página do produto (conheca.DOMINIO_BASE) ======================= */
  const empresaPublica = (e) => (e ? { nome: e.nome, site: saas.siteUrlDe(e).replace(/\/+$/, '') } : null);
  function dadosProduto() {
    const cat = V.temas.catalogo();
    return {
      nome: nomeProduto(), neutro: NEUTRO, frase: cfg.frase || '', whatsapp: zap(cfg.whatsapp), email: cfg.email || '', teste: testeDias,
      vitrine: { pizzaria: empresaPublica(vitrineDe('pizzaria')), hamburgueria: empresaPublica(vitrineDe('hamburgueria')) },
      catalogo: { familias: cat.familias || [], temas: (cat.temas || []).map((t) => ({ id: t.id, familia: t.familia, nome: t.nome, descricao: t.descricao, cores: t.cores, escuro: !!t.escuro })) },
      planos: planos.map((p) => ({ nome: p.nome, descricao: p.descricao, preco: +p.preco || 0, porLoja: !!p.por_loja, recursos: p.recursos || {} })),
      origem: origemProduto()
    };
  }
  const brl = (v) => 'R$ ' + (Math.round(v * 100) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  function htmlPlanos(lista) {
    if (!lista.length) return '<p class="planos-vazio">Fale com a gente: montamos o plano do tamanho da sua casa.</p>';
    return lista.map((p, i) => {
      const r = p.recursos || {};
      const itens = ['Site de pedidos com o seu template', 'Pedido pronto no WhatsApp da loja', 'Gestão ao vivo, clientes e relatórios', 'Cardápio editável e acompanhamento do pedido']
        .concat(r.appEntregador ? ['App do entregador com mapa ao vivo'] : [])
        .concat(r.dominioProprio ? ['Domínio próprio (www.sualoja.com.br)'] : [])
        .concat(r.grupo ? ['Painel do grupo e uma fatura só'] : [])
        .concat(+r.maxEntregadores > 0 ? ['Até ' + r.maxEntregadores + ' entregadores'] : []);
      const preco = p.preco > 0 ? '<span class="plano-preco"><b>' + escHtml(brl(p.preco)) + '</b><small>/mês' + (p.porLoja ? ' por loja' : '') + '</small></span>' : '<span class="plano-preco"><b>Sob consulta</b></span>';
      return '<article class="plano revela" style="--i:' + i + '"><h3>' + escHtml(p.nome) + '</h3>' + preco + (p.descricao ? '<p>' + escHtml(p.descricao) + '</p>' : '') +
        '<ul>' + itens.map((t) => '<li>' + escHtml(t) + '</li>').join('') + '</ul><a class="btn btn-plano" data-zap-plano="' + escHtml(p.nome) + '" href="#contato">Quero o ' + escHtml(p.nome) + '</a></article>';
    }).join('');
  }
  function faqDe(teste) {
    let l = [];
    try { l = JSON.parse(fs.readFileSync(path.join(V.dist, 'produto', 'faq.json'), 'utf8')); } catch (e) { l = []; }
    return l.map((x) => ({ p: x.p, r: String(x.r).replace(/\s*\[\[teste:([^\]]*)\]\]/g, (m0, t) => (teste > 0 ? ' ' + t.replace('{n}', teste) : '')) }));
  }
  const destaque = (t) => escHtml(t).replace(/\*([^*]{1,80})\*/g, '<em>$1</em>');
  let cacheProduto = null;
  function enviaProduto(req, res) {
    const arq = path.join(V.dist, 'produto.html');
    let st;
    try { st = fs.statSync(arq); } catch (e) { return V.paginaSimples(res, 503, 'Página em preparo', 'A página do produto ainda não foi gerada (node build.js).'); }
    const d = dadosProduto();
    const chave = st.mtimeMs + '|' + crypto.createHash('sha1').update(JSON.stringify(d)).digest('hex');
    if (!cacheProduto || cacheProduto.chave !== chave) {
      const nome = d.nome || d.neutro;
      const titulo = (d.nome ? d.nome + ' · ' : '') + 'Site de pedidos e gestão para pizzarias e hamburguerias';
      const descricao = 'Site de pedidos com o cardápio desenhado, 20 templates, pedido pronto no WhatsApp, gestão ao vivo e app do entregador. Para pizzarias e hamburguerias, sem comissão por pedido.';
      const canon = d.origem + '/';
      const faq = faqDe(d.teste);
      const ogImg = (fs.readdirSync(path.join(V.dist, 'produto')).find((f) => /^og\.[a-f0-9]{10}\.(jpg|png)$/.test(f)) || '');
      const ld = [{ '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: nome, applicationCategory: 'BusinessApplication', operatingSystem: 'Web', description: descricao, url: canon, offers: d.planos.filter((p) => p.preco > 0).map((p) => ({ '@type': 'Offer', name: p.nome, price: p.preco.toFixed(2), priceCurrency: 'BRL' })) }];
      if (faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((x) => ({ '@type': 'Question', name: x.p, acceptedAnswer: { '@type': 'Answer', text: x.r } })) });
      const head = '<title>' + escHtml(titulo) + '</title><meta name="description" content="' + escHtml(descricao) + '"><link rel="canonical" href="' + escHtml(canon) + '">' +
        '<meta property="og:type" content="website"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="' + escHtml(nome) + '"><meta property="og:title" content="' + escHtml(titulo) + '"><meta property="og:description" content="' + escHtml(descricao) + '"><meta property="og:url" content="' + escHtml(canon) + '">' +
        (ogImg ? '<meta property="og:image" content="' + escHtml(d.origem + '/_produto/' + ogImg) + '"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Pizza meio a meio e lanche desenhados, com a frase: seu delivery com a cara da sua casa">' : '') +
        '<meta name="twitter:card" content="' + (ogImg ? 'summary_large_image' : 'summary') + '"><meta name="twitter:title" content="' + escHtml(titulo) + '"><meta name="twitter:description" content="' + escHtml(descricao) + '">' +
        '<script type="application/ld+json">' + jsonNaPagina(ld.length > 1 ? ld : ld[0]) + '</script>';
      const blocos = {
        head,
        marca: escHtml(nome),
        h1: destaque(d.frase || 'Seu delivery com *a cara da sua casa.*'),
        teste: d.teste > 0 ? escHtml(d.teste + ' dias de teste grátis · sem comissão por pedido') : 'Sem comissão por pedido',
        testep: d.teste > 0 ? escHtml('Comece com ' + d.teste + ' dias de teste grátis. ') : '',
        planos: htmlPlanos(d.planos),
        faq: faq.map((x, i) => '<details class="faq-item revela" style="--i:' + (i % 4) + '"><summary><span>' + escHtml(x.p) + '</span><i aria-hidden="true"></i></summary><div class="faq-r"><p>' + escHtml(x.r) + '</p></div></details>').join(''),
        ano: String(new Date().getFullYear()),
        dados: jsonNaPagina(d)
      };
      const html = fs.readFileSync(arq, 'utf8').replace(/<!--pp:([a-z0-9]+)-->/g, (m0, k) => (k in blocos ? blocos[k] : ''));
      const buf = Buffer.from(html);
      cacheProduto = { chave, buf, gz: zlib.gzipSync(buf, { level: 9 }), etag: '"p' + crypto.createHash('sha1').update(buf).digest('base64url').slice(0, 20) + '"' };
    }
    return envia(req, res, cacheProduto, { 'Cache-Control': 'no-cache', 'X-Frame-Options': 'SAMEORIGIN' });
  }
  const TIPOS = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', json: 'application/json; charset=utf-8' };
  const cacheArq = new Map();
  function enviaPeca(req, res, nome) {
    const mt = nome.match(/^[a-z0-9-]+\.[a-f0-9]{10}\.(js|css|jpg|png|webp|svg)$/);
    if (!mt) return V.paginaSimples(res, 404, 'Não encontrado', 'Arquivo não encontrado.');
    let c = cacheArq.get(nome);
    if (!c) {
      let buf;
      try { buf = fs.readFileSync(path.join(V.dist, 'produto', nome)); } catch (e) { return V.paginaSimples(res, 404, 'Não encontrado', 'Arquivo não encontrado.'); }
      c = { buf, gz: /^(js|css|svg)$/.test(mt[1]) ? zlib.gzipSync(buf, { level: 9 }) : null };
      cacheArq.set(nome, c);
    }
    const gz = c.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    res.writeHead(200, Object.assign({ 'Content-Type': TIPOS[mt[1]], 'Content-Length': gz ? c.gz.length : c.buf.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*', Vary: 'Accept-Encoding' }, gz ? { 'Content-Encoding': 'gzip' } : {}));
    res.end(req.method === 'HEAD' ? undefined : gz ? c.gz : c.buf);
  }
  // o quadro "ao vivo" da página do produto: pedidos do simulador e os números de 30 dias da pizzaria vitrine
  let cacheAoVivo = { em: 0, dados: null }, cacheResumo = { em: 0, chave: '', dados: null };
  async function aoVivo() {
    const e = vitrineDe('pizzaria') || vitrineDe('hamburgueria');
    if (!e) return { loja: null, pedidos: [], resumo: null };
    const loja = await V.obtemLoja(e);
    olhando(e, loja);
    const hb = vitrineDe('hamburgueria');
    if (hb && hb !== e) V.obtemLoja(hb).then((l) => olhando(hb, l)).catch(() => {});
    if (Date.now() - cacheAoVivo.em < 2500 && cacheAoVivo.dados) return cacheAoVivo.dados;
    const hoje = loja.diaOperacional();
    const ls = await loja.todos("SELECT id, codigo, status, modo, total, criado_em, atualizado_em, dados->'cliente'->>'nome' AS nome, dados->'itens' AS itens, dados->'endereco'->>'bairro' AS bairro, dados->>'entregador' AS entregador FROM pedidos WHERE demo AND dados->>'simulado' = 'true' AND dia = $1 AND (status NOT IN ('concluido', 'cancelado') OR atualizado_em > now() - interval '75 seconds') ORDER BY id DESC LIMIT 14", [hoje]);
    const pedidos = ls.map((l) => ({
      id: l.id, codigo: l.codigo, status: l.status, modo: l.modo, total: +l.total, desde: l.criado_em, mudou: l.atualizado_em, nome: String(l.nome || '').split(/\s+/)[0] || 'Cliente', bairro: l.bairro || '', entregador: l.entregador || '',
      itens: (Array.isArray(l.itens) ? l.itens : []).slice(0, 3).map((i) => (i.qtd > 1 ? i.qtd + '× ' : '') + (i.tipo === 'pizza' ? (i.tamanho === 'broto' ? 'Broto ' : 'Pizza ') + String(i.detalhe || '').replace(/ · borda .*/, '') : i.nome)).join(' · ')
    }));
    // números dos últimos 30 dias (até ontem): refeitos a cada 10 min
    const ontem = somaDias(hoje, -1), de = somaDias(hoje, -30);
    if (Date.now() - cacheResumo.em > 600e3 || cacheResumo.chave !== e.id + '|' + hoje) {
      const [dias, top] = await Promise.all([
        loja.todos("SELECT dia, COUNT(*) FILTER (WHERE status <> 'cancelado') AS pedidos, COALESCE(SUM(total) FILTER (WHERE status <> 'cancelado'), 0) AS vendas FROM pedidos WHERE dia BETWEEN $1 AND $2 GROUP BY dia ORDER BY dia", [de, ontem]),
        e.tipo === 'pizzaria'
          ? loja.todos("SELECT s.sabor AS id, COUNT(*) AS n FROM pedidos p CROSS JOIN LATERAL jsonb_array_elements(p.dados->'itens') it CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(it->'sabores') = 'array' THEN it->'sabores' ELSE '[]'::jsonb END) s(sabor) WHERE p.dia BETWEEN $1 AND $2 AND p.status <> 'cancelado' GROUP BY s.sabor ORDER BY n DESC LIMIT 5", [de, ontem])
          : loja.todos("SELECT it->>'nome' AS id, SUM(COALESCE((it->>'qtd')::int, 1)) AS n FROM pedidos p CROSS JOIN LATERAL jsonb_array_elements(p.dados->'itens') it WHERE p.dia BETWEEN $1 AND $2 AND p.status <> 'cancelado' AND it->>'tipo' IN ('lanche', 'combo') GROUP BY 1 ORDER BY n DESC LIMIT 5", [de, ontem])
      ]);
      const sab = new Map((loja.dadosSite().sabores || []).map((s) => [s.id, s.nome]));
      const ped = dias.reduce((s, x) => s + +x.pedidos, 0), ven = dias.reduce((s, x) => s + +x.vendas, 0);
      const mapa = new Map(dias.map((x) => [String(x.dia), [+x.pedidos, Math.round(+x.vendas)]]));
      const serie = [];
      for (let k = 29; k >= 0; k--) { const dd = somaDias(ontem, -k); serie.push([dd].concat(mapa.get(dd) || [0, 0])); }
      cacheResumo = { em: Date.now(), chave: e.id + '|' + hoje, dados: ped ? { pedidos: ped, vendas: Math.round(ven), ticket: Math.round((ven / ped) * 100) / 100, dias: serie, top: top.map((x) => [sab.get(x.id) || x.id, +x.n]) } : null };
    }
    cacheAoVivo = { em: Date.now(), dados: { loja: (loja.marcaAtual().nome || e.nome), tipo: e.tipo, agora: new Date().toISOString(), pedidos, resumo: cacheResumo.dados } };
    return cacheAoVivo.dados;
  }
  async function rotaProduto(req, res, url) {
    const p = url.pathname, m = req.method;
    if (m !== 'GET' && m !== 'HEAD') throw erro(405, 'só leitura');
    if (p === '/' || p === '/index.html') return enviaProduto(req, res);
    if (p.startsWith('/_produto/')) return enviaPeca(req, res, p.slice(10));
    if (p === '/api/produto/aovivo') return json(res, 200, await aoVivo(), { 'Cache-Control': 'no-store' });
    if (p === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }); return res.end('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ' + origemProduto() + '/sitemap.xml\n'); }
    if (p === '/sitemap.xml') { res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }); return res.end('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + escHtml(origemProduto() + '/') + '</loc><changefreq>weekly</changefreq></url></urlset>\n'); }
    if (p === '/favicon.ico') { res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' }); return res.end(); }
    return V.paginaSimples(res, 404, 'Página não encontrada', 'Volte para o começo: ' + origemProduto().replace(/^https?:\/\//, ''));
  }

  /* ======================= portal → Vitrine (só administradores) ======================= */
  const temPedidoDeVerdade = async (e) => !!(await (await V.obtemLoja(e)).um('SELECT EXISTS (SELECT 1 FROM pedidos WHERE NOT demo) AS tem')).tem;
  async function visaoPortal() {
    const es = saas.listaEmpresas().filter((e) => !e.legado && !e.padrao && e.situacao !== 'cancelada').sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
    const opcao = (e) => ({ id: e.id, nome: e.nome, slug: e.slug, site: saas.siteUrlDe(e) });
    const estado = {};
    for (const tipo of ['pizzaria', 'hamburgueria']) {
      const e = vitrineDe(tipo);
      if (!e) { estado[tipo] = null; continue; }
      try {
        const loja = await V.obtemLoja(e);
        const r = await loja.um("SELECT COUNT(*) FILTER (WHERE dados->>'simulado' = 'true' AND dia = $1) AS hoje, COUNT(*) FILTER (WHERE dados->>'simulado' = 'true' AND status NOT IN ('concluido', 'cancelado')) AS andando, COUNT(*) FILTER (WHERE COALESCE(dados->>'simulado', '') <> 'true') AS historico, BOOL_OR(NOT demo) AS real FROM pedidos", [loja.diaOperacional()]);
        estado[tipo] = { id: e.id, nome: e.nome, site: saas.siteUrlDe(e), hoje: +r.hoje || 0, andando: +r.andando || 0, historico: +r.historico || 0, real: !!r.real };
      } catch (er) { estado[tipo] = { id: e.id, nome: e.nome, site: saas.siteUrlDe(e), erro: 'sem conexão com o banco da loja' }; }
    }
    return {
      config: Object.assign({}, PADRAO, cfg), produtoAmbiente: ENV_PRODUTO, paginaProduto: origemProduto() + '/',
      opcoes: { pizzaria: es.filter((e) => e.tipo === 'pizzaria').map(opcao), hamburgueria: es.filter((e) => e.tipo === 'hamburgueria').map(opcao) },
      estado
    };
  }
  async function rotaPortal(req, res, url, op) {
    if (req.method === 'GET') return json(res, 200, await visaoPortal());
    if (req.method !== 'PUT') throw erro(405, 'use GET ou PUT');
    const b = await lerCorpo(req, 8192);
    const txt = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
    const novo = Object.assign({}, PADRAO, cfg);
    if (b.produto !== undefined) novo.produto = txt(b.produto, 60);
    if (b.frase !== undefined) novo.frase = txt(b.frase, 160);
    if (b.whatsapp !== undefined) {
      const w = String(b.whatsapp || '').replace(/\D/g, '');
      if (w && !zap(w)) throw erro(400, 'WhatsApp comercial inválido: use o DDD e o número, como (16) 99999-9999.');
      novo.whatsapp = w;
    }
    if (b.email !== undefined) {
      const m = txt(b.email, 120).toLowerCase();
      if (m && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)) throw erro(400, 'Email comercial inválido.');
      novo.email = m;
    }
    for (const tipo of ['pizzaria', 'hamburgueria']) {
      if (b[tipo] === undefined) continue;
      if (!b[tipo]) { novo[tipo] = null; continue; }
      const e = saas.empresa(+b[tipo]);
      if (!e || e.tipo !== tipo) throw erro(400, 'Escolha uma ' + tipo + ' para a vitrine.');
      if (e.legado || e.padrao) throw erro(400, e.nome + ' é a empresa nº 1: a vitrine precisa ser uma empresa só de demonstração.');
      if (e.situacao === 'cancelada') throw erro(400, e.nome + ' está cancelada.');
      if (await temPedidoDeVerdade(e)) throw erro(400, e.nome + ' tem pedidos de verdade. A vitrine precisa ser uma empresa só de demonstração: crie uma nova em Empresas.');
      novo[tipo] = e.id;
    }
    if (b.simulador !== undefined) novo.simulador = !!b.simulador;
    await V.pool.query("INSERT INTO config (chave, valor) VALUES ('vitrine', $1::jsonb) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor", [JSON.stringify(novo)]);
    saas.registra('operador:' + op.login, 'vitrine.config', null, { produto: novo.produto, pizzaria: novo.pizzaria, hamburgueria: novo.hamburgueria, simulador: novo.simulador });
    await carrega();
    diaFeito.clear(); // vitrine nova: a manutenção do dia (histórico) roda já no próximo giro
    setTimeout(simula, 500).unref();
    return json(res, 200, await visaoPortal());
  }

  return { rotaProduto, rotaEmpresa, rotaPortal, ehVitrine, origemProduto, recarrega };
};
