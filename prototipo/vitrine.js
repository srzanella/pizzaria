'use strict';
/*
 * Página do produto e vitrine (fase 5: vender o visual).
 *
 *  - conheca.DOMINIO_BASE: a página do produto (dist/produto.html, montada pelo build-produto.js a partir de
 *    src/produto/) com o nome, a frase, o contato e os planos do portal. /_produto/<arquivo> serve as peças dela
 *    (arte desenhada sob demanda, fontes, imagem de compartilhamento).
 *    POST /api/produto/interesse recebe o formulário de contato (a página abre o WhatsApp comercial com a mensagem
 *    pronta e manda os mesmos dados para cá): fica na tabela interessados, que o portal lista (rotaInteressados).
 *    POST /api/produto/evento recebe a medição da página (só contadores por dia, tabela produto_eventos), que o
 *    portal → Resultados mostra (rotaMedicao).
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
 *   { produto, frase, whatsapp, email, pizzaria: <id>, hamburgueria: <id>, simulador: true|false,
 *     destaque: <código do plano recomendado> ('' = o do meio, '-' = nenhum) }
 * Sem WhatsApp no portal, vale o comercial padrão (ZAP_PADRAO): a página nunca fica sem botão.
 * Variáveis: PRODUTO_NOME (nome do produto quando o portal não tem um).
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { gerarDemo } = require('./demo.js');

const MODOS_FOTO = ['detalhe', 'cartao', 'desligado'];
const PADRAO = { produto: '', frase: '', whatsapp: '', email: '', pizzaria: null, hamburgueria: null, restaurante: null, simulador: true, destaque: '' };
const ZAP_PADRAO = '17992301855'; // WhatsApp comercial informado em 04/12/2026; o portal → Vitrine troca
const SITUACOES = ['novo', 'conversando', 'cliente', 'descartado']; // interessados: em que pé está a conversa
const TIPOS_LOJA = ['pizzaria', 'hamburgueria', 'as duas'];
const NEUTRO = 'Forni'; // o nome do produto quando nem o portal nem o PRODUTO_NOME dizem outro
const TRAVA_SIM = 727200; // advisory lock do simulador, no banco de controle
// (diaMax é trava contra descontrole: com a página aberta o dia todo, um a cada ~45 s dá uns 1.000)
const SIM = { cada: 15e3, novoMin: 38e3, novoVar: 16e3, ativosMax: 8, diaMax: 1200, olhandoMs: 150e3 };
// etapas de um pedido simulado: [status, segundos mínimos, máximos] (bem mais rápido que a vida real, para quem olha)
const ETAPAS = {
  entrega: [['preparo', 30, 50], ['forno', 60, 90], ['saiu', 70, 100], ['concluido', 80, 140]],
  retirada: [['preparo', 30, 50], ['forno', 60, 90], ['pronto', 70, 100], ['concluido', 40, 80]],
  mesa: [['preparo', 15, 30], ['forno', 45, 75], ['pronto', 50, 80], ['concluido', 25, 60]] // salão: concluido = servido
};
const GARCONS = ['Carlos', 'Bia'];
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
const listaServe = (lista, tipo) => Array.isArray(lista) && lista.length > 0 && lista.some((p) => (p.itens || []).some((i) => (tipo === 'hamburgueria' ? i.tipo === 'lanche' || i.tipo === 'combo' : tipo === 'restaurante' ? i.tipo === 'produto' : i.tipo === 'pizza')));

module.exports = function criaVitrine(V) {
  // V: { pool, um, todos, erro, json, lerCorpo, cookies, ipDe, seguro, limite, paginaSimples, saas, temas, obtemLoja,
  //      publica(obj), dist, dominioBase, portaPublica }
  const { um, todos, erro, json, lerCorpo, saas } = V;
  const ENV_PRODUTO = String(process.env.PRODUTO_NOME || '').trim();
  const porta = V.portaPublica && V.portaPublica !== 80 && V.portaPublica !== 443 ? ':' + V.portaPublica : '';
  const local = V.dominioBase === 'localhost';
  const origemProduto = () => (local ? 'http://conheca.localhost' + porta : 'https://conheca.' + V.dominioBase);

  /* ======================= configuração (banco de controle, chave "vitrine") ======================= */
  let cfg = Object.assign({}, PADRAO), cfgVersao = 0, planos = [], testeDias = 14, adicionais = [];
  async function carrega() {
    const [l, pl, cob, ads] = await Promise.all([
      um("SELECT valor FROM config WHERE chave = 'vitrine'"),
      todos('SELECT id, codigo, nome, descricao, preco, por_loja, recursos, ordem FROM planos WHERE ativo ORDER BY ordem, id'),
      um("SELECT valor FROM config WHERE chave = 'cobranca'"),
      todos('SELECT codigo, nome, descricao, preco, faixas, requer FROM adicionais WHERE ativo ORDER BY ordem, codigo').catch(() => [])
    ]);
    const novo = Object.assign({}, PADRAO, l ? l.valor : {});
    const td = cob && cob.valor && Number.isFinite(+cob.valor.testeDias) ? +cob.valor.testeDias : 14;
    if (JSON.stringify(novo) !== JSON.stringify(cfg) || JSON.stringify(pl) !== JSON.stringify(planos) || td !== testeDias || JSON.stringify(ads) !== JSON.stringify(adicionais)) { cfg = novo; planos = pl; testeDias = td; adicionais = ads; cfgVersao++; }
  }
  const recarrega = () => carrega().catch((e) => console.error('vitrine (configuração):', e.message));
  setTimeout(recarrega, 1500).unref();
  setInterval(recarrega, 15e3).unref(); // outras instâncias veem a mudança do portal em até 15 s

  const nomeProduto = () => String(cfg.produto || ENV_PRODUTO || NEUTRO).trim();
  // empresa vitrine de um tipo (ou null): precisa existir, ser do tipo, estar ativa e não ser a empresa nº 1
  function vitrineDe(tipo) {
    const id = cfg[tipo];
    const e = id ? saas.empresa(id) : null;
    return e && e.tipo === tipo && e.situacao === 'ativa' && !e.legado && !e.padrao ? e : null;
  }
  const ehVitrine = (e) => {
    if (!e) return false;
    return ['pizzaria', 'hamburgueria', 'restaurante'].some((t) => { const v = vitrineDe(t); return !!v && v.id === e.id; });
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
        // o modo teste mostraria as etiquetas "exemplo" / "preço exemplo" do cardápio modelo: na vitrine, nada disso
        const semExemplo = (v) => { if (Array.isArray(v)) v.forEach(semExemplo); else if (v && typeof v === 'object') { delete v.exemplo; Object.values(v).forEach(semExemplo); } };
        semExemplo(d);
        if (d.entrega && Array.isArray(d.entrega.bairros)) { const reais = d.entrega.bairros.filter((x) => !/exemplo/i.test((x && x.nome) || '')); const NOMES = ['Centro', 'Jardim América', 'Vila Nova', 'Alto da Boa Vista', 'Parque das Flores'];
          d.entrega.bairros = reais.length ? reais : d.entrega.bairros.map((x, i) => Object.assign({}, x, { nome: NOMES[i % NOMES.length] })); }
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
      if (p.startsWith('/api/mesa/') || p.startsWith('/api/tablet/')) throw erro(403, 'Demonstração: esta loja é de exemplo e os pedidos da mesa não são enviados.');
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
    const vendo = await alguemOlhando(e, loja);
    await simulaSalao(e, loja, hoje, vendo).catch((er) => console.error('[vitrine ' + e.slug + '] salão:', er.message));
    if (!vendo) return;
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
  /* ---- salão da vitrine: só quando o portal liga o módulo Salão na empresa vitrine (Portal → Adicionais) ----
   * Mesas abrindo (às vezes pelo cliente, pelo QR), rodadas andando pela cozinha até "servido", chamados do garçom,
   * rodízio na pizzaria (quando o Rodízio também está ligado) e contas fechando com a taxa de serviço. Tudo marcado
   * como demonstração (demo) e apagado no dia seguinte. */
  const rodadaDe = (base, D) => {
    const itens = (base.itens || []).filter((i) => i && i.tipo !== 'combo').slice(0, 3).map((i) => Object.assign({}, i));
    const beb = ((D.adicionais || []).concat(D.itens || [])).filter((x) => x && x.tipo === 'bebida' && +x.preco > 0 && x.ativo !== false);
    if (beb.length && Math.random() < 0.7) { const b = escolhe(beb), q = 1 + Math.floor(Math.random() * 3); itens.push({ qtd: q, tipo: 'item', nome: b.nome, detalhe: '', obs: '', valor: Math.round(+b.preco * q * 100) / 100, itemId: b.id }); }
    return itens;
  };
  const r2 = (v) => Math.round((+v || 0) * 100) / 100;
  async function insereMesa(e, loja, mesa, conta, itens, extra, hoje, t0) {
    const sub = r2(itens.reduce((t, i) => t + (+i.valor || 0), 0));
    const p = Object.assign({ token: tokenNovo(), codigo: codigoNovo(), dia: hoje, criadoEm: iso(t0), atualizadoEm: iso(t0), canal: conta.pelo_cliente ? 'mesa' : 'garcom', modo: 'mesa', status: 'preparo', total: sub,
      cliente: { nome: 'Mesa ' + mesa.numero, fone: '' }, endereco: null, itens, promocoes: [], subtotal: sub, desconto: 0, taxa: 0, freteGratis: false, pagamento: {}, obs: '', cupom: '',
      historico: [{ status: 'novo', em: iso(t0), por: conta.pelo_cliente ? 'cliente' : conta.garcom }, { status: 'preparo', em: iso(t0), por: conta.pelo_cliente ? 'cliente' : conta.garcom }],
      origem: '', pago: false, entregador: '', obsInterna: '', motivo: '', previsao: null, demo: true, simuladoSalao: true, setor: 'cozinha',
      mesa: { id: mesa.id, numero: mesa.numero, contaId: conta.id } }, extra || {});
    const l = await loja.um("INSERT INTO pedidos (token, codigo, dia, criado_em, atualizado_em, canal, status, modo, total, cliente_chave, dados, demo, mesa_conta_id) VALUES ($1, $2, $3, $4, $4, $5, $6, 'mesa', $7, $8, $9::jsonb, true, $10) RETURNING id",
      [p.token, p.codigo, hoje, p.criadoEm, p.canal, p.status, p.total, 'mesa:' + mesa.id, dadosDoPedido(p), conta.id]);
    if (l && p.status !== 'concluido') V.publica({ e: e.id, id: l.id, tipo: 'novo' });
    return l && l.id;
  }
  async function simulaSalao(e, loja, hoje, vendo) {
    const rec = loja.recursos ? loja.recursos() : null;
    if (!rec || !rec.salao || !rec.salao.ligado) return;
    const avisa = (o) => V.publica(Object.assign({ e: e.id }, o));
    const agora = Date.now();
    // o dia anterior some (pedidos primeiro: eles apontam para a conta)
    await loja.pool.query("DELETE FROM pedidos WHERE demo AND dados ? 'simuladoSalao' AND dia < $1", [hoje]);
    await loja.pool.query('DELETE FROM contas_mesa c WHERE demo AND dia < $1 AND NOT EXISTS (SELECT 1 FROM pedidos p WHERE p.mesa_conta_id = c.id)', [hoje]);
    if (!(await loja.um('SELECT 1 FROM mesas LIMIT 1'))) {
      for (let i = 1; i <= 12; i++) await loja.pool.query('INSERT INTO mesas (numero, area, lugares, token, ordem) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING', [String(i), i <= 8 ? 'Salão' : 'Varanda', i % 3 ? 4 : 6, crypto.randomBytes(9).toString('base64url'), i]);
    }
    // 1) as rodadas andam: preparo → forno → pronto → servido
    const ativos = await loja.todos("SELECT * FROM pedidos WHERE demo AND dados ? 'simuladoSalao' AND status NOT IN ('concluido', 'cancelado') ORDER BY id LIMIT 80");
    const mudaram = new Set();
    for (const l of ativos) {
      const p = Object.assign({}, l.dados, { token: l.token, status: l.status, modo: 'mesa', criadoEm: l.criado_em });
      if (!avancaNoTempo(p, agora)) continue;
      const r = await loja.um('UPDATE pedidos SET status = $1, atualizado_em = $2, dados = $3::jsonb WHERE id = $4 AND status = $5 RETURNING id', [p.status, p.atualizadoEm, dadosDoPedido(Object.assign(p, { modo: undefined })), l.id, l.status]);
      if (r) { avisa({ id: l.id, tipo: 'atualizado' }); if (p.mesa) mudaram.add(p.mesa.id); }
    }
    // 2) contas abertas: chamado, mais uma rodada, fatia do rodízio, fechar
    const contas = await loja.todos("SELECT c.*, m.numero FROM contas_mesa c JOIN mesas m ON m.id = c.mesa_id WHERE c.demo AND c.situacao = 'aberta' ORDER BY c.id");
    const D = loja.dadosSalao ? loja.dadosSalao() : loja.dadosSite();
    const lista = modelosDe(e, loja, hoje);
    for (const c of contas) {
      const idade = agora - Date.parse(c.aberta_em);
      const h = crypto.createHash('md5').update('c' + c.id).digest();
      const vida = (6 + h[0] / 255 * 6) * 60e3; // cada mesa fica de 6 a 12 min (bem mais rápido que a vida real)
      const mesa = { id: c.mesa_id, numero: c.numero };
      if (c.chamado && agora - Date.parse(c.chamado_em) > 70e3 && c.chamado !== 'conta') { await loja.pool.query('UPDATE contas_mesa SET chamado = NULL, chamado_em = NULL WHERE id = $1', [c.id]); mudaram.add(c.mesa_id); }
      if (idade > vida) {
        const pend = await loja.um("SELECT COUNT(*)::int AS n FROM pedidos WHERE mesa_conta_id = $1 AND status IN ('preparo', 'forno', 'pronto') AND NOT (dados ? 'rodizio')", [c.id]);
        if (pend.n) continue;
        if (c.chamado !== 'conta') { await loja.pool.query("UPDATE contas_mesa SET chamado = 'conta', chamado_em = now() WHERE id = $1", [c.id]); mudaram.add(c.mesa_id); continue; }
        if (agora - Date.parse(c.chamado_em) < 50e3) continue;
        const t = await loja.um("SELECT COALESCE(SUM(total), 0) AS sub FROM pedidos WHERE mesa_conta_id = $1 AND status <> 'cancelado'", [c.id]);
        const semTaxa = h[1] < 25;
        const sub = r2(t.sub), taxa = semTaxa ? 0 : r2(sub * (+c.taxa_pct || 10) / 100), total = r2(sub + taxa);
        const formas = ['credito', 'debito', 'pix', 'dinheiro'];
        const pags = h[2] < 70 ? [{ forma: formas[h[3] % 2], valor: r2(total / 2) }, { forma: 'pix', valor: r2(total - r2(total / 2)) }] : [{ forma: formas[h[3] % 4], valor: total }];
        await loja.pool.query("UPDATE pedidos SET status = CASE WHEN dados ? 'rodizio' AND status <> 'concluido' THEN 'cancelado' ELSE 'concluido' END, dados = dados || '{\"pago\": true}'::jsonb WHERE mesa_conta_id = $1 AND status <> 'cancelado'", [c.id]);
        await loja.pool.query("UPDATE contas_mesa SET situacao = 'fechada', fechada_em = now(), fechada_por = $2, subtotal = $3, taxa = $4, total = $5, pagamentos = $6::jsonb, sem_taxa = $7, sem_taxa_por = $8, chamado = NULL, chamado_em = NULL, impressa_em = now() WHERE id = $1",
          [c.id, c.garcom || GARCONS[0], sub, taxa, total, JSON.stringify(pags), semTaxa, semTaxa ? c.garcom || GARCONS[0] : '']);
        mudaram.add(c.mesa_id);
        continue;
      }
      if (!vendo) continue;
      if (c.rodizio && Math.random() < 0.35) { // fatia do rodízio (no máximo 2 aguardando)
        const pend = await loja.um("SELECT COUNT(*)::int AS n FROM pedidos WHERE mesa_conta_id = $1 AND dados ? 'rodizio' AND status IN ('preparo', 'forno')", [c.id]);
        const sab = (D.sabores || []).filter((x) => x.ativo !== false && !x.esgotado);
        if (pend.n < 2 && sab.length) { const s1 = escolhe(sab.slice(0, 12)); await insereMesa(e, loja, mesa, c, [{ qtd: 1, tipo: 'rodizio', nome: 'Rodízio: ' + s1.nome, detalhe: '', obs: '', valor: 0, sabores: [s1.id] }], { rodizio: true }, hoje, agora); mudaram.add(c.mesa_id); }
      } else if (!c.rodizio && lista.length && idade > 2.5 * 60e3 && Math.random() < 0.06) {
        const n = await loja.um('SELECT COUNT(*)::int AS n FROM pedidos WHERE mesa_conta_id = $1', [c.id]);
        if (n.n < 3) { await insereMesa(e, loja, mesa, c, rodadaDe(escolhe(lista), D), {}, hoje, agora); mudaram.add(c.mesa_id); }
      } else if (!c.chamado && Math.random() < 0.03) {
        await loja.pool.query("UPDATE contas_mesa SET chamado = 'garcom', chamado_em = now() WHERE id = $1", [c.id]);
        mudaram.add(c.mesa_id);
      }
    }
    // 3) mesa nova, com alguém olhando: de 4 a 7 ocupadas
    if (vendo && contas.length < 4 + (Math.floor(agora / 600e3) % 4) && lista.length && Math.random() < 0.45) {
      const livre = await loja.um("SELECT m.* FROM mesas m WHERE m.ativo AND NOT EXISTS (SELECT 1 FROM contas_mesa c WHERE c.mesa_id = m.id AND c.situacao = 'aberta') ORDER BY random() LIMIT 1");
      if (livre) {
        const pelo = Math.random() < 0.55, garcom = escolhe(GARCONS);
        const rodizio = e.tipo === 'pizzaria' && rec.rodizio && rec.rodizio.ligado && Math.random() < 0.3;
        const pessoas = 2 + Math.floor(Math.random() * 4);
        const t0 = agora - Math.floor(Math.random() * 60e3);
        const c = await loja.um("INSERT INTO contas_mesa (mesa_id, dia, aberta_em, aberta_por, pelo_cliente, garcom, pessoas, taxa_pct, demo, historico) VALUES ($1, $2, $3, $4, $5, $6, $7, 10, true, '[]'::jsonb) ON CONFLICT DO NOTHING RETURNING *",
          [livre.id, hoje, iso(t0), pelo ? 'cliente' : garcom, pelo && !rodizio, pelo && !rodizio ? '' : garcom, pessoas]);
        if (c) {
          const mesa = { id: livre.id, numero: livre.numero };
          if (rodizio) {
            const adultos = Math.max(1, pessoas - (Math.random() < 0.4 ? 1 : 0)), criancas = pessoas - adultos ? [7] : [];
            const valor = r2(79.9 * adultos + 79.9 * 0.5 * criancas.length);
            await loja.pool.query('UPDATE contas_mesa SET rodizio = $2::jsonb WHERE id = $1', [c.id, JSON.stringify({ adultos, criancas, valor, precoAdulto: 79.9, turno: 'jantar', por: garcom, em: iso(t0) })]);
            const linhas = [{ qtd: adultos, tipo: 'item', nome: 'Rodízio adulto', detalhe: 'jantar', obs: '', valor: r2(79.9 * adultos), itemId: 'rodizio-adulto' }].concat(criancas.length ? [{ qtd: 1, tipo: 'item', nome: 'Rodízio criança até 10 anos', detalhe: '50% do adulto', obs: '', valor: r2(79.9 * 0.5), itemId: 'rodizio-crianca-10' }] : []);
            await insereMesa(e, loja, mesa, c, linhas, { status: 'concluido', cobrancaRodizio: true, setor: 'nenhum', canal: 'garcom', historico: [{ status: 'concluido', em: iso(t0), por: garcom }] }, hoje, t0);
          } else await insereMesa(e, loja, mesa, c, rodadaDe(escolhe(lista), D), {}, hoje, t0);
          mudaram.add(livre.id);
        }
      }
    }
    // 4) rodízio passando nas mesas: a vitrine usa os dois modelos; as mesas mudam o sinal e o forno solta pizzas
    if (e.tipo === 'pizzaria' && rec.rodizio && rec.rodizio.ligado) await simulaPassando(e, loja, hoje, vendo, contas, D, mudaram, avisa);
    for (const id of mudaram) avisa({ k: 'salao', mesa: id, tipo: 'mudou' });
  }
  async function simulaPassando(e, loja, hoje, vendo, contas, D, mudaram, avisa) {
    await loja.pool.query(`INSERT INTO config (chave, valor) VALUES ('salao', '{"rodizio":{"modelo":"ambos"}}'::jsonb)
      ON CONFLICT (chave) DO UPDATE SET valor = jsonb_set(config.valor, '{rodizio}', COALESCE(config.valor->'rodizio', '{}'::jsonb) || '{"modelo":"ambos"}'::jsonb)
      WHERE NOT COALESCE(config.valor->'rodizio' ? 'modelo', false)`);
    await loja.pool.query('DELETE FROM rodizio_fornadas WHERE dia < $1', [hoje]).catch(() => {});
    if (!vendo) return;
    const agora = new Date().toISOString();
    for (const c of contas.filter((x) => x.rodizio && x.situacao === 'aberta')) {
      if (Math.random() > 0.06) continue;
      const r = Object.assign({}, c.rodizio), atual = r.sinal || 'sim';
      const novo = atual === 'sim' ? escolhe(['pausa', 'doce']) : atual === 'pausa' ? escolhe(['sim', 'doce']) : 'pausa';
      r.sinal = novo; r.sinalEm = agora; r.sinais = (r.sinais || [{ s: 'sim', em: r.em || c.aberta_em, por: '' }]).concat({ s: novo, em: agora, por: 'cliente' });
      await loja.pool.query('UPDATE contas_mesa SET rodizio = $2::jsonb WHERE id = $1', [c.id, JSON.stringify(r)]);
      mudaram.add(c.mesa_id);
    }
    if (!contas.some((x) => x.rodizio) || Math.random() > 0.4) return;
    const ult = await loja.um('SELECT em FROM rodizio_fornadas ORDER BY id DESC LIMIT 1').catch(() => null);
    if (ult && Date.now() - Date.parse(ult.em) < 50e3) return; // uma pizza a cada minuto, mais ou menos
    const cats = new Set((D.categorias || []).filter((x) => /doce/i.test(x.id + ' ' + x.nome)).map((x) => x.id));
    const sab = (D.sabores || []).filter((x) => x.ativo !== false && !x.esgotado);
    const querDoce = contas.some((x) => x.rodizio && x.rodizio.sinal === 'doce') && Math.random() < 0.5;
    const l = sab.filter((x) => (cats.has(x.cat) || /doce/i.test(x.cat || '')) === querDoce).slice(0, 14);
    if (!l.length) return;
    const s = escolhe(l);
    await loja.pool.query('INSERT INTO rodizio_fornadas (dia, sabor, nome, doce, pedidos, mesas, por) VALUES ($1, $2, $3, $4, 0, \'\', $5)', [hoje, s.id, s.nome, querDoce, 'Cozinha']);
    avisa({ k: 'salao', tipo: 'fornada', sabor: s.id, nome: s.nome, doce: querDoce, mesas: '' });
  }

  let simulando = false;
  async function simula() {
    if (simulando || !cfg.simulador) return;
    const alvos = [vitrineDe('pizzaria'), vitrineDe('hamburgueria'), vitrineDe('restaurante')].filter(Boolean);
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
  // o plano recomendado: o escolhido no portal; sem escolha, o do meio (com 3 ou mais); '-' = nenhum
  const codigoDestaque = () => (cfg.destaque === '-' ? '' : cfg.destaque && planos.some((p) => p.codigo === cfg.destaque) ? cfg.destaque : planos.length >= 3 ? planos[1].codigo : '');
  function dadosProduto() {
    const cat = V.temas.catalogo(), dq = codigoDestaque();
    return {
      nome: nomeProduto(), neutro: NEUTRO, frase: cfg.frase || '', whatsapp: zap(cfg.whatsapp) || zap(ZAP_PADRAO), email: cfg.email || '', teste: testeDias,
      vitrine: { pizzaria: empresaPublica(vitrineDe('pizzaria')), hamburgueria: empresaPublica(vitrineDe('hamburgueria')), restaurante: empresaPublica(vitrineDe('restaurante')) },
      catalogo: { familias: cat.familias || [], temas: (cat.temas || []).map((t) => ({ id: t.id, familia: t.familia, nome: t.nome, descricao: t.descricao, cores: t.cores, escuro: !!t.escuro })) },
      planos: planos.map((p) => ({ codigo: p.codigo, nome: p.nome, descricao: p.descricao, preco: +p.preco || 0, porLoja: !!p.por_loja, recursos: p.recursos || {}, destaque: p.codigo === dq })),
      adicionais: adicionais.map((a) => ({ codigo: a.codigo, nome: a.nome, descricao: a.descricao, preco: +a.preco || 0, requer: a.requer || '', faixas: (Array.isArray(a.faixas) ? a.faixas : []).map((f) => ({ mesas: +f.mesas || 0, preco: +f.preco || 0 })) })),
      origem: origemProduto()
    };
  }
  const brl = (v) => 'R$ ' + (Math.round(v * 100) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  function htmlPlanos(lista, teste) {
    if (!lista.length) return '<p class="planos-vazio">Fale com a gente: montamos o plano do tamanho da sua casa.</p>';
    return lista.map((p, i) => {
      const r = p.recursos || {};
      const itens = ['Site de pedidos com o seu template', 'Pedido pronto no WhatsApp da loja', 'Gestão ao vivo, clientes e relatórios', 'Cardápio editável e acompanhamento do pedido']
        .concat(r.appEntregador ? ['App do entregador com mapa ao vivo'] : [])
        .concat(r.dominioProprio ? ['Domínio próprio (www.sualoja.com.br)'] : [])
        .concat(r.grupo ? ['Painel do grupo e uma fatura só'] : [])
        .concat(+r.maxEntregadores > 0 ? ['Até ' + r.maxEntregadores + ' entregadores'] : [])
        .concat(['Suporte de gente pelo WhatsApp, todo dia das 10h às 23h']);
      const preco = p.preco > 0 ? '<span class="plano-preco"><b>' + escHtml(brl(p.preco)) + '</b><small>/mês' + (p.porLoja ? ' por loja' : '') + '</small></span>' : '<span class="plano-preco"><b>Sob consulta</b></span>';
      // o botão leva ao formulário do fim da página com o plano já escolhido (produto.js)
      return '<article class="plano revela' + (p.destaque ? ' destaque' : '') + '" style="--i:' + i + '">' + (p.destaque ? '<span class="plano-tag">Recomendado</span>' : '') +
        '<h3>' + escHtml(p.nome) + '</h3>' + preco + (teste > 0 ? '<span class="plano-gratis">' + teste + ' dias grátis para testar</span>' : '') + (p.descricao ? '<p>' + escHtml(p.descricao) + '</p>' : '') +
        '<ul>' + itens.map((t) => '<li>' + escHtml(t) + '</li>').join('') + '</ul><a class="btn btn-plano" data-plano="' + escHtml(p.nome) + '" data-mede="plano-' + escHtml(p.codigo) + '" href="#contato">' + (teste > 0 ? 'Testar o ' : 'Quero o ') + escHtml(p.nome) + '</a></article>';
    }).join('');
  }
  // os adicionais (Salão, Rodízio): somam ao plano; o Salão tem faixas por número de mesas
  function htmlAdicionais(lista) {
    const com = lista.filter((a) => a.preco > 0 || a.faixas.some((f) => f.preco > 0));
    if (!com.length) return '';
    const nomeDe = (c) => (lista.find((a) => a.codigo === c) || {}).nome || c;
    return '<div class="adicionais revela"><h3>Adicionais <small>somam à mensalidade do plano, sem fidelidade</small></h3><div class="adicionais-grade">' + com.map((a) => {
      const precos = a.faixas.length
        ? '<ul class="ad-faixas">' + a.faixas.map((f, i) => '<li><span>' + escHtml(f.mesas > 0 ? (i > 0 && a.faixas[i - 1].mesas > 0 ? 'De ' + (a.faixas[i - 1].mesas + 1) + ' a ' + f.mesas + ' mesas' : 'Até ' + f.mesas + ' mesas') : 'Mais de ' + ((a.faixas[i - 1] || {}).mesas || 0) + ' mesas') + '</span><b>' + escHtml(brl(f.preco)) + '<small>/mês</small></b></li>').join('') + '</ul>'
        : '<p class="ad-preco"><b>' + escHtml(brl(a.preco)) + '</b><small>/mês</small></p>';
      return '<article class="adicional"><h4>' + escHtml(a.nome) + (a.requer ? ' <small>com o ' + escHtml(nomeDe(a.requer)) + '</small>' : '') + '</h4>' + (a.descricao ? '<p>' + escHtml(a.descricao) + '</p>' : '') + precos + '</article>';
    }).join('') + '</div></div>';
  }
  // a partir de quanto (primeira dobra): o menor plano com preço
  const aPartir = (lista) => { const v = lista.filter((p) => p.preco > 0).map((p) => p.preco); return v.length ? Math.min(...v) : 0; };
  function faqDe(teste) {
    let l = [];
    try { l = JSON.parse(fs.readFileSync(path.join(V.dist, 'produto', 'faq.json'), 'utf8')); } catch (e) { l = []; }
    return l.map((x) => ({ p: x.p, r: String(x.r).replace(/\s*\[\[teste:([^\]]*)\]\]/g, (m0, t) => (teste > 0 ? ' ' + t.replace('{n}', teste) : '')) }));
  }
  const destaque = (t) => escHtml(t).replace(/\*([^*]{1,80})\*/g, '<em>$1</em>');
  // o título da primeira dobra: uma frase por linha ("Seu forno. Sua marca. Seu lucro.")
  const destaqueH1 = (t) => { const fr = String(t).match(/[^.!?]+[.!?]+\*?|[^.!?]+$/g) || [t]; return fr.length > 1 && fr.length <= 4 && fr.every((f) => (f.match(/\*/g) || []).length % 2 === 0) ? fr.map((f) => '<span class="lin">' + destaque(f.trim()) + '</span>').join(' ') : destaque(t); };
  const FRASE_PADRAO = 'Seu forno. Sua marca. *Seu lucro.*';
  let cacheProduto = null;
  function enviaProduto(req, res) {
    const arq = path.join(V.dist, 'produto.html');
    let st;
    try { st = fs.statSync(arq); } catch (e) { return V.paginaSimples(res, 503, 'Página em preparo', 'A página do produto ainda não foi gerada (node build.js).'); }
    const d = dadosProduto();
    const chave = st.mtimeMs + '|' + crypto.createHash('sha1').update(JSON.stringify(d)).digest('hex');
    if (!cacheProduto || cacheProduto.chave !== chave) {
      const nome = d.nome || d.neutro;
      const titulo = (d.nome ? d.nome + ' · ' : '') + 'Seu forno. Sua marca. Seu lucro. Delivery próprio sem comissão';
      const descricao = 'Site de pedidos com a sua marca, 20 templates, pedido pronto no WhatsApp, gestão ao vivo e app do entregador. Para pizzarias, hamburguerias e restaurantes: mensalidade fixa, sem comissão e sem fidelidade.';
      const canon = d.origem + '/';
      const faq = faqDe(d.teste);
      const ogImg = (fs.readdirSync(path.join(V.dist, 'produto')).find((f) => /^og\.[a-f0-9]{10}\.(jpg|png)$/.test(f)) || '');
      const ld = [{ '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: nome, applicationCategory: 'BusinessApplication', operatingSystem: 'Web', description: descricao, url: canon, offers: d.planos.filter((p) => p.preco > 0).map((p) => ({ '@type': 'Offer', name: p.nome, price: p.preco.toFixed(2), priceCurrency: 'BRL' })) }];
      if (faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((x) => ({ '@type': 'Question', name: x.p, acceptedAnswer: { '@type': 'Answer', text: x.r } })) });
      const head = '<title>' + escHtml(titulo) + '</title><meta name="description" content="' + escHtml(descricao) + '"><link rel="canonical" href="' + escHtml(canon) + '">' +
        '<meta property="og:type" content="website"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="' + escHtml(nome) + '"><meta property="og:title" content="' + escHtml(titulo) + '"><meta property="og:description" content="' + escHtml(descricao) + '"><meta property="og:url" content="' + escHtml(canon) + '">' +
        (ogImg ? '<meta property="og:image" content="' + escHtml(d.origem + '/_produto/' + ogImg) + '"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="' + escHtml('Logo da Forni, pizza meio a meio e lanche desenhados no anel da marca, selo 0% de comissão e a frase: ' + String(d.frase || FRASE_PADRAO).replace(/\*/g, '')) + '">' : '') +
        '<meta name="twitter:card" content="' + (ogImg ? 'summary_large_image' : 'summary') + '"><meta name="twitter:title" content="' + escHtml(titulo) + '"><meta name="twitter:description" content="' + escHtml(descricao) + '">' +
        '<script type="application/ld+json">' + jsonNaPagina(ld.length > 1 ? ld : ld[0]) + '</script>';
      const blocos = {
        head,
        marca: escHtml(nome),
        h1: destaqueH1(d.frase || FRASE_PADRAO),
        teste: d.teste > 0 ? escHtml(d.teste + ' dias de teste grátis · sem comissão por pedido') : 'Sem comissão por pedido',
        // o botão principal (topo e primeira dobra): o teste grátis do portal, quando houver
        testar: d.teste > 0 ? escHtml('Testar ' + d.teste + ' dias grátis') : 'Quero para a minha loja',
        testartopo: d.teste > 0 ? 'Testar grátis' : 'Contratar',
        testep: d.teste > 0 ? escHtml('Comece com ' + d.teste + ' dias de teste grátis. ') : '',
        passoteste: d.teste > 0 ? '<li><b>' + escHtml(d.teste + ' dias grátis') + '</b><span>para testar com a loja no ar antes de pagar</span></li>' : '',
        planos: htmlPlanos(d.planos, d.teste),
        adicionais: htmlAdicionais(d.adicionais),
        apartir: aPartir(d.planos) > 0 ? 'Planos a partir de <b>' + escHtml(brl(aPartir(d.planos))) + '</b>/mês' : 'Mensalidade fixa',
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
  const TIPOS = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', json: 'application/json; charset=utf-8', woff2: 'font/woff2' };
  const cacheArq = new Map();
  function enviaPeca(req, res, nome) {
    const mt = nome.match(/^[a-z0-9-]+\.[a-f0-9]{10}\.(js|css|jpg|png|webp|svg|woff2)$/);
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
  /* ======================= interessados (o formulário de contato da página) ======================= */
  const limpa = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  async function recebeInteresse(req, res) {
    // só da própria página (outro site não usa o formulário como caixa de correio)
    const org = String(req.headers.origin || '');
    if (org && org !== origemProduto()) throw erro(403, 'origem não permitida');
    const b = await lerCorpo(req, 4096);
    if (b.site) return json(res, 200, { ok: true }); // campo escondido preenchido: robô; responde como se fosse normal
    const nome = limpa(b.nome, 80), loja = limpa(b.loja, 80), cidade = limpa(b.cidade, 80);
    const fone = zap(String(b.whatsapp || '').replace(/\D/g, '').replace(/^0+/, ''));
    if (nome.length < 2) throw erro(400, 'Diga o seu nome.');
    if (!loja) throw erro(400, 'Diga o nome da loja.');
    if (!fone) throw erro(400, 'Coloque o WhatsApp com o DDD, como (16) 99999-9999.');
    const tipo = TIPOS_LOJA.includes(b.tipo) ? b.tipo : '';
    const plano = planos.some((p) => p.nome === b.plano) ? b.plano : '';
    const detalhe = {};
    if (b.conta && Number.isFinite(+b.conta.vendas) && Number.isFinite(+b.conta.taxa)) detalhe.conta = { vendas: Math.round(Math.min(1e8, Math.max(0, +b.conta.vendas))), taxa: Math.round(Math.min(100, Math.max(0, +b.conta.taxa)) * 10) / 10 };
    // calculadora nova: ticket médio e cupons bancados pela loja (opcionais)
    if (detalhe.conta && Number.isFinite(+b.conta.ticket) && +b.conta.ticket > 0) detalhe.conta.ticket = Math.round(Math.min(1e4, +b.conta.ticket));
    if (detalhe.conta && Number.isFinite(+b.conta.cupons) && +b.conta.cupons > 0) detalhe.conta.cupons = Math.round(Math.min(1e7, +b.conta.cupons));
    const utm = limpa(b.utm, 200);
    if (utm) detalhe.origem = utm;
    const ip = V.ipDe(req);
    if (!(await V.limite('interesse:' + ip, 6, 3600)) || !(await V.limite('interesse:*', 300, 3600))) throw erro(429, 'Muitos envios seguidos. Chame a gente direto no WhatsApp.');
    // o mesmo WhatsApp de novo no mesmo dia: atualiza a ficha em vez de duplicar
    const ja = await um("SELECT id FROM interessados WHERE whatsapp = $1 AND criado_em > now() - interval '1 day' ORDER BY id DESC LIMIT 1", [fone]);
    if (ja) await V.pool.query('UPDATE interessados SET nome = $2, loja = $3, cidade = $4, tipo = $5, plano = $6, detalhe = detalhe || $7::jsonb, atualizado_em = now() WHERE id = $1', [ja.id, nome, loja, cidade, tipo, plano, JSON.stringify(detalhe)]);
    else await V.pool.query('INSERT INTO interessados (nome, loja, cidade, tipo, whatsapp, plano, detalhe) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)', [nome, loja, cidade, tipo, fone, plano, JSON.stringify(detalhe)]);
    return json(res, 200, { ok: true });
  }
  /* ======================= medição da página (só contadores por dia: sem cookie e sem nada de quem visitou) ======================= */
  // A página manda, uma vez por visita (aba), o nome de cada coisa que aconteceu: visita, celular ou computador, de
  // onde veio (utm_source ou o site que mandou o link), as seções que apareceram (viu:), as que a pessoa mexeu (usou:),
  // os botões (clique:) e o formulário (form:). Aqui cada nome só soma 1 no contador do dia (horário de Brasília).
  // Nome fora da lista é ignorado; o IP só passa pelo limite de envios (o mesmo do formulário) e não fica na medição.
  const SECOES = ['comissao', 'templates', 'experimente', 'desenho', 'gestao', 'entrega', 'salao', 'planos', 'duvidas', 'contato'];
  const CLIQUES = ['testar-topo', 'testar-heroi', 'testar-barra', 'montar-heroi', 'conta-btn', 'tema-abrir', 'monte-abrir', 'demo-gestao', 'demo-lanche', 'zap-topo', 'zap-barra', 'zap-contato', 'zap-pronto', 'zap-rodape'];
  const EVENTO = new RegExp('^(?:visita|cel|pc|form:(?:comecou|erro|enviou)|(?:viu|usou):(?:' + SECOES.join('|') + ')|usou:inicio|clique:(?:' + CLIQUES.join('|') + '|plano-[a-z0-9_-]{1,40})|origem:[a-z0-9][a-z0-9._-]{0,39})$');
  const ROBO = /bot\b|crawl|spider|slurp|headless|lighthouse|pagespeed|prerender/i;
  const ORIGENS_DIA = 40; // de onde veio: até 40 nomes por dia; o resto soma em "origem:outros"
  const diaSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const leTexto = (req, max) => new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    req.on('data', (c) => { tam += c.length; if (tam > max) { falha(erro(413, 'conteúdo grande demais')); req.destroy(); } else partes.push(c); });
    req.on('end', () => ok(Buffer.concat(partes).toString('utf8')));
    req.on('error', falha);
  });
  async function recebeEvento(req, res) {
    const fim = () => { res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); };
    const org = String(req.headers.origin || '');
    if (org && org !== origemProduto()) throw erro(403, 'origem não permitida');
    if (ROBO.test(String(req.headers['user-agent'] || ''))) return fim();
    // vem do sendBeacon (texto puro, para o navegador não precisar pedir permissão antes): {"e": ["visita", ...]}
    let lista;
    try { lista = JSON.parse(await leTexto(req, 2048)).e; } catch (e) { if (e.status) throw e; throw erro(400, 'corpo inválido'); }
    if (!Array.isArray(lista)) throw erro(400, 'corpo inválido');
    const codigos = new Set(planos.map((p) => String(p.codigo)));
    let ev = Array.from(new Set(lista.filter((k) => typeof k === 'string' && EVENTO.test(k) && (!k.startsWith('clique:plano-') || codigos.has(k.slice(13)))))).slice(0, 40);
    const origens = ev.filter((k) => k.startsWith('origem:'));
    if (origens.length > 1) ev = ev.filter((k) => !k.startsWith('origem:') || k === origens[0]);
    if (!ev.length) return fim();
    const ip = V.ipDe(req);
    if (!(await V.limite('evento:' + ip, 120, 3600)) || !(await V.limite('evento:*', 30000, 3600))) return fim(); // passou do limite: não conta, sem erro
    const dia = diaSP();
    const io = ev.findIndex((k) => k.startsWith('origem:'));
    if (io >= 0 && ev[io] !== 'origem:direto') {
      const r = await um("SELECT EXISTS (SELECT 1 FROM produto_eventos WHERE dia = $1 AND evento = $2) AS ja, (SELECT COUNT(*) FROM produto_eventos WHERE dia = $1 AND evento LIKE 'origem:%') AS n", [dia, ev[io]]);
      if (!r.ja && +r.n >= ORIGENS_DIA) ev[io] = 'origem:outros';
    }
    await V.pool.query('INSERT INTO produto_eventos (dia, evento, n) SELECT $1::date, e, 1 FROM unnest($2::text[]) AS e ON CONFLICT (dia, evento) DO UPDATE SET n = produto_eventos.n + 1', [dia, Array.from(new Set(ev))]);
    return fim();
  }
  // portal → Resultados (só administradores): os contadores do período, os do período anterior (para comparar) e as
  // visitas e os envios dia a dia
  async function rotaMedicao(req, res, url) {
    if (req.method !== 'GET') throw erro(405, 'use GET');
    const dias = [7, 30, 90].includes(+url.searchParams.get('dias')) ? +url.searchParams.get('dias') : 30;
    const ate = diaSP(), de = somaDias(ate, -(dias - 1)), antesDe = somaDias(de, -dias), antesAte = somaDias(de, -1);
    const [tot, ant, ser, ints, primeiro] = await Promise.all([
      todos('SELECT evento, SUM(n)::int AS n FROM produto_eventos WHERE dia BETWEEN $1 AND $2 GROUP BY evento', [de, ate]),
      todos('SELECT evento, SUM(n)::int AS n FROM produto_eventos WHERE dia BETWEEN $1 AND $2 GROUP BY evento', [antesDe, antesAte]),
      todos("SELECT dia::text AS dia, evento, n FROM produto_eventos WHERE dia BETWEEN $1 AND $2 AND evento IN ('visita', 'form:enviou')", [de, ate]),
      um("SELECT COUNT(*)::int AS n, (COUNT(*) FILTER (WHERE criado_em < ($2::date)::timestamp AT TIME ZONE 'America/Sao_Paulo'))::int AS antes FROM interessados WHERE criado_em >= ($1::date)::timestamp AT TIME ZONE 'America/Sao_Paulo'", [antesDe, de]),
      um('SELECT MIN(dia)::text AS dia FROM produto_eventos')
    ]);
    const mapa = new Map(ser.map((x) => [x.dia + '|' + x.evento, +x.n]));
    const serie = [];
    for (let k = 0; k < dias; k++) { const d = somaDias(de, k); serie.push([d, mapa.get(d + '|visita') || 0, mapa.get(d + '|form:enviou') || 0]); }
    const obj = (l) => Object.fromEntries(l.map((x) => [x.evento, +x.n]));
    return json(res, 200, {
      dias, de, ate, desde: primeiro && primeiro.dia, pagina: origemProduto() + '/', totais: obj(tot), anterior: obj(ant), serie,
      interessados: { periodo: ints.n - ints.antes, anterior: ints.antes },
      planos: planos.map((p) => ({ codigo: p.codigo, nome: p.nome })), secoes: SECOES, cliques: CLIQUES
    }, { 'Cache-Control': 'no-store' });
  }
  // portal → Interessados (só administradores): a lista, a situação de cada um e apagar (pedido do próprio interessado)
  async function rotaInteressados(req, res, url, op) {
    const p = url.pathname, m = req.method;
    if (p === '/api/portal/interessados' && m === 'GET') {
      const l = await todos('SELECT id, criado_em, nome, loja, cidade, tipo, whatsapp, plano, detalhe, situacao, nota, atualizado_em FROM interessados ORDER BY criado_em DESC LIMIT 500');
      return json(res, 200, { interessados: l, situacoes: SITUACOES });
    }
    const mt = p.match(/^\/api\/portal\/interessados\/(\d{1,18})$/);
    if (!mt) throw erro(404, 'rota não encontrada');
    const id = +mt[1];
    if (m === 'PATCH') {
      const b = await lerCorpo(req, 4096);
      const sit = b.situacao !== undefined ? (SITUACOES.includes(b.situacao) ? b.situacao : null) : undefined;
      if (sit === null) throw erro(400, 'situação inválida');
      const r = await um('UPDATE interessados SET situacao = COALESCE($2, situacao), nota = COALESCE($3, nota), atualizado_em = now() WHERE id = $1 RETURNING id, situacao, nota', [id, sit || null, b.nota !== undefined ? limpa(b.nota, 500) : null]);
      if (!r) throw erro(404, 'interessado não encontrado');
      saas.registra('operador:' + op.login, 'interessado.muda', null, { id, situacao: r.situacao });
      return json(res, 200, r);
    }
    if (m === 'DELETE') {
      const r = await um('DELETE FROM interessados WHERE id = $1 RETURNING id', [id]);
      if (!r) throw erro(404, 'interessado não encontrado');
      saas.registra('operador:' + op.login, 'interessado.apaga', null, { id });
      return json(res, 200, { ok: true });
    }
    throw erro(405, 'use GET, PATCH ou DELETE');
  }

  // Termos de uso e Política de privacidade (gerados no build em dist/produto/<nome>.html; aqui entram o WhatsApp
  // comercial, o endereço da página e o ano)
  const cacheLegal = new Map();
  function enviaLegal(req, res, nome) {
    const arq = path.join(V.dist, 'produto', nome + '.html');
    let st;
    try { st = fs.statSync(arq); } catch (e) { return V.paginaSimples(res, 503, 'Página em preparo', 'Esta página ainda não foi gerada (node build.js).'); }
    const w = zap(cfg.whatsapp) || zap(ZAP_PADRAO) || '';
    const chave = st.mtimeMs + '|' + w + '|' + origemProduto();
    let c = cacheLegal.get(nome);
    if (!c || c.chave !== chave) {
      const d = w.replace(/^55/, '');
      const fone = d.length > 10 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7) : d;
      const blocos = { zap: escHtml(fone || 'pelo WhatsApp comercial'), zapurl: escHtml(w ? 'https://wa.me/' + w : origemProduto() + '/#contato'), origem: escHtml(origemProduto()), ano: String(new Date().getFullYear()) };
      const buf = Buffer.from(fs.readFileSync(arq, 'utf8').replace(/<!--pp:([a-z0-9]+)-->/g, (m0, k) => (k in blocos ? blocos[k] : '')));
      c = { chave, buf, gz: zlib.gzipSync(buf, { level: 9 }), etag: '"l' + crypto.createHash('sha1').update(buf).digest('base64url').slice(0, 20) + '"' };
      cacheLegal.set(nome, c);
    }
    return envia(req, res, c, { 'Cache-Control': 'no-cache', 'X-Frame-Options': 'SAMEORIGIN' });
  }

  async function rotaProduto(req, res, url) {
    const p = url.pathname, m = req.method;
    if (p === '/api/produto/interesse') { if (m !== 'POST') throw erro(405, 'use POST'); return recebeInteresse(req, res); }
    if (p === '/api/produto/evento') { if (m !== 'POST') throw erro(405, 'use POST'); return recebeEvento(req, res); }
    if (m !== 'GET' && m !== 'HEAD') throw erro(405, 'só leitura');
    if (p === '/' || p === '/index.html') return enviaProduto(req, res);
    if (p === '/termos' || p === '/privacidade') return enviaLegal(req, res, p.slice(1));
    if (p.startsWith('/_produto/')) return enviaPeca(req, res, p.slice(10));
    if (p === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }); return res.end('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ' + origemProduto() + '/sitemap.xml\n'); }
    if (p === '/sitemap.xml') { res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }); return res.end('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + escHtml(origemProduto() + '/') + '</loc><changefreq>weekly</changefreq></url>' + ['termos', 'privacidade'].map((n) => '<url><loc>' + escHtml(origemProduto() + '/' + n) + '</loc><changefreq>monthly</changefreq></url>').join('') + '</urlset>\n'); }
    if (p === '/favicon.ico') { const u = V.forni && V.forni.url('favicon.ico'); res.writeHead(u ? 302 : 204, Object.assign({ 'Cache-Control': 'public, max-age=86400' }, u ? { Location: u } : {})); return res.end(); }
    return V.paginaSimples(res, 404, 'Página não encontrada', 'Volte para o começo: ' + origemProduto().replace(/^https?:\/\//, ''));
  }

  /* ======================= portal → Vitrine (só administradores) ======================= */
  const temPedidoDeVerdade = async (e) => !!(await (await V.obtemLoja(e)).um('SELECT EXISTS (SELECT 1 FROM pedidos WHERE NOT demo) AS tem')).tem;
  async function visaoPortal() {
    const es = saas.listaEmpresas().filter((e) => !e.legado && !e.padrao && e.situacao !== 'cancelada').sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
    const opcao = (e) => ({ id: e.id, nome: e.nome, slug: e.slug, site: saas.siteUrlDe(e) });
    const estado = {};
    for (const tipo of ['pizzaria', 'hamburgueria', 'restaurante']) {
      const e = vitrineDe(tipo);
      if (!e) { estado[tipo] = null; continue; }
      try {
        const loja = await V.obtemLoja(e);
        const r = await loja.um("SELECT COUNT(*) FILTER (WHERE dados->>'simulado' = 'true' AND dia = $1) AS hoje, COUNT(*) FILTER (WHERE dados->>'simulado' = 'true' AND status NOT IN ('concluido', 'cancelado')) AS andando, COUNT(*) FILTER (WHERE COALESCE(dados->>'simulado', '') <> 'true') AS historico, BOOL_OR(NOT demo) AS real FROM pedidos", [loja.diaOperacional()]);
        estado[tipo] = { id: e.id, nome: e.nome, site: saas.siteUrlDe(e), hoje: +r.hoje || 0, andando: +r.andando || 0, historico: +r.historico || 0, real: !!r.real };
      } catch (er) { estado[tipo] = { id: e.id, nome: e.nome, site: saas.siteUrlDe(e), erro: 'sem conexão com o banco da loja' }; }
    }
    return {
      config: Object.assign({}, PADRAO, cfg), produtoAmbiente: ENV_PRODUTO, paginaProduto: origemProduto() + '/', whatsappPadrao: ZAP_PADRAO,
      planos: planos.map((p) => ({ codigo: p.codigo, nome: p.nome })), destaqueAgora: codigoDestaque(),
      opcoes: { pizzaria: es.filter((e) => e.tipo === 'pizzaria').map(opcao), hamburgueria: es.filter((e) => e.tipo === 'hamburgueria').map(opcao), restaurante: es.filter((e) => e.tipo === 'restaurante').map(opcao) },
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
    for (const tipo of ['pizzaria', 'hamburgueria', 'restaurante']) {
      if (b[tipo] === undefined) continue;
      if (!b[tipo]) { novo[tipo] = null; continue; }
      const e = saas.empresa(+b[tipo]);
      if (!e || e.tipo !== tipo) throw erro(400, 'Escolha ' + (tipo === 'restaurante' ? 'um ' : 'uma ') + tipo + ' para a vitrine.');
      if (e.legado || e.padrao) throw erro(400, e.nome + ' é a empresa nº 1: a vitrine precisa ser uma empresa só de demonstração.');
      if (e.situacao === 'cancelada') throw erro(400, e.nome + ' está cancelada.');
      if (await temPedidoDeVerdade(e)) throw erro(400, e.nome + ' tem pedidos de verdade. A vitrine precisa ser uma empresa só de demonstração: crie uma nova em Empresas.');
      novo[tipo] = e.id;
    }
    if (b.simulador !== undefined) novo.simulador = !!b.simulador;
    if (b.destaque !== undefined) novo.destaque = b.destaque === '-' ? '-' : planos.some((p) => p.codigo === b.destaque) ? b.destaque : '';
    await V.pool.query("INSERT INTO config (chave, valor) VALUES ('vitrine', $1::jsonb) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor", [JSON.stringify(novo)]);
    saas.registra('operador:' + op.login, 'vitrine.config', null, { produto: novo.produto, pizzaria: novo.pizzaria, hamburgueria: novo.hamburgueria, restaurante: novo.restaurante, simulador: novo.simulador });
    await carrega();
    diaFeito.clear(); // vitrine nova: a manutenção do dia (histórico) roda já no próximo giro
    setTimeout(simula, 500).unref();
    return json(res, 200, await visaoPortal());
  }

  return { rotaProduto, rotaEmpresa, rotaPortal, rotaInteressados, rotaMedicao, ehVitrine, origemProduto, recarrega };
};
