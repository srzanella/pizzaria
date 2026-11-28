/* Gestão — Cardápio e site: sabores, categorias, bordas, massas, bebidas, promoções, entrega, horários e os ajustes
   do site (WhatsApp, pedido mínimo, modo teste...). Só administradores.
   Tudo é editado num rascunho; "Publicar" grava uma versão nova no servidor (PUT /api/cardapio, cardapio.js) e o site
   passa a mostrar na hora. O rascunho fica guardado neste navegador até publicar ou descartar, e se outra pessoa
   publicou no meio do caminho o servidor recusa (409) e a tela pergunta o que fazer. */
NAV.splice(NAV.length - 1, 0, ['Loja', [['cardapio', 'Cardápio e site']]]);
TITULOS.cardapio = 'Cardápio e site';
SO_ADMIN.add('cardapio');
ICO.cardapio = '<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M6 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2M9.5 8h6M9.5 12h6M9.5 16h3.5"/>';

// rascunho: objeto de referência fixa (o desenho da pizza lê dele)
const RASC = {};
const CD = { carregado: false, versao: 0, por: '', em: null, sujo: false, aba: 'sabores', busca: '', filtroCat: 'todas', visual: null, publicando: false, problemas: [], conflito: null, rascunhoVelho: null, versoes: null };
const ABAS_CD = [['sabores', 'Sabores'], ['categorias', 'Categorias'], ['bordas', 'Bordas e massas'], ['adicionais', 'Bebidas e acompanhamentos'], ['promocoes', 'Promoções'], ['entrega', 'Entrega'], ['horarios', 'Horários'], ['site', 'Pedidos e contato'], ['historico', 'Histórico']];
const DIAS_CD = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/* ---------- desenho da pizza (o mesmo do site: src/desenho.js) ---------- */
const DesenhoCD = (function () {
  const D = RASC;
  const sabor = (id) => (D.sabores || []).find((s) => s.id === id);
  const borda = (id) => (D.bordas || []).find((b) => b.id === id) || (D.bordas || [])[0];
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  /*@@desenho@@*/
  const urls = new Map();
  // miniatura como imagem (uma tabela com 80 sabores em SVG puro pesaria ~16 mil elementos)
  function miniUrl(s) {
    const chave = s.id + '|' + s.nome + '|' + s.ing + '|' + s.cat + '|' + JSON.stringify(s.visual || '');
    if (!urls.has(chave)) {
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '-104 -104 208 208');
      desenharPizza(svg, { sabores: [s.id], tamanho: 'grande', borda: 'sem' }, { mini: true });
      urls.set(chave, URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="-104 -104 208 208">' + svg.innerHTML + '</svg>'], { type: 'image/svg+xml' })));
    }
    return urls.get(chave);
  }
  return { ING, BASES, analiseAuto, desenharPizza, miniUrl };
})();

/* ---------- carregar, rascunho guardado, publicar ---------- */
const copia = (o) => JSON.parse(JSON.stringify(o));
function poeRascunho(d) { Object.keys(RASC).forEach((k) => delete RASC[k]); Object.assign(RASC, copia(d)); }
async function carregaCardapio() {
  const j = await api('GET', '/api/cardapio');
  CD.versao = j.versao; CD.por = j.por || ''; CD.em = j.em; CD.publicado = j.dados;
  poeRascunho(j.dados); CD.sujo = false; CD.carregado = true; CD.problemas = []; CD.conflito = null; CD.rascunhoVelho = null;
  const r = pref.get('cardapio-rascunho', null);
  if (r && r.dados) {
    if (r.versao === CD.versao) { poeRascunho(r.dados); CD.sujo = true; toast('Suas alterações ainda não publicadas foram recuperadas.'); }
    else CD.rascunhoVelho = r; // feito sobre uma versão que já mudou: pergunta antes de usar
  }
}
let guardaT = null;
function guardaRascunho() { clearTimeout(guardaT); guardaT = setTimeout(() => pref.set('cardapio-rascunho', { versao: CD.versao, dados: RASC, em: new Date().toISOString() }), 400); }
function esqueceRascunho() { clearTimeout(guardaT); pref.set('cardapio-rascunho', null); }
function marcaSujoCD() {
  if (!CD.sujo) { CD.sujo = true; desenhaBarraCD(); }
  CD.problemas = [];
  guardaRascunho();
}
window.addEventListener('beforeunload', (e) => { if (CD.sujo) { e.preventDefault(); e.returnValue = ''; } });

async function publicaCD(forcar) {
  CD.publicando = true; desenhaBarraCD();
  try {
    const r = await api('PUT', '/api/cardapio', { versao: forcar ? CD.conflito.versao : CD.versao, dados: RASC });
    CD.versao = r.versao; CD.por = r.por; CD.em = r.em; CD.publicado = copia(RASC);
    CD.sujo = false; CD.problemas = []; CD.conflito = null; CD.versoes = null; esqueceRascunho();
    toast('Publicado. O site já mostra a versão ' + r.versao + '.');
  } catch (e) {
    if (e.status === 409 && e.dados) CD.conflito = { versao: e.dados.versao, por: e.dados.por, em: e.dados.em };
    else if (e.status === 400 && e.dados && e.dados.problemas) CD.problemas = e.dados.problemas;
    else if (e.status === 401) { telaLogin('Sua sessão expirou. Entre de novo: suas alterações continuam guardadas neste navegador.'); return; }
    else toast('Não deu para publicar: ' + e.message);
  }
  CD.publicando = false;
  PAGINAS.cardapio();
}

/* ---------- página ---------- */
PAGINAS.cardapio = async () => {
  const c = $('#conteudo');
  if (!E.usuario.admin) { c.innerHTML = '<div class="alerta">Só administradores editam o cardápio. Peça a quem cuida da loja.</div>'; return; }
  if (!CD.carregado) await carregaCardapio();
  CD.aba = ABAS_CD.some(([id]) => id === E.param) ? E.param : CD.aba;
  if (CD.aba === 'historico' && !CD.versoes) CD.versoes = (await api('GET', '/api/cardapio/versoes')).versoes;
  c.innerHTML = '<div class="cd" id="cd">' + htmlAvisosCD() +
    '<nav class="cfg-abas" aria-label="Partes do cardápio">' + ABAS_CD.map(([id, n]) => '<a href="#/cardapio/' + id + '"' + (id === CD.aba ? ' aria-current="page"' : '') + '>' + esc(n) + '</a>').join('') + '</nav>' +
    '<div class="cd-corpo">' + htmlAbaCD() + '</div><div class="cd-barra" id="cdBarra"></div></div>';
  desenhaBarraCD();
  desenhaPreviaCD();
  ligaCD($('#cd'));
  // aba atual visível na faixa de abas (só na horizontal: rolar a página esconderia as abas sob o topo)
  const atual = $('.cfg-abas [aria-current]', c);
  if (atual) { const nav = atual.parentElement; if (atual.offsetLeft + atual.offsetWidth > nav.scrollLeft + nav.clientWidth || atual.offsetLeft < nav.scrollLeft) nav.scrollLeft = atual.offsetLeft - 24; }
};
const redesenhaCD = () => { if (E.rota === 'cardapio') { const y = window.scrollY; PAGINAS.cardapio().then(() => window.scrollTo(0, y)); } };

function desenhaBarraCD() {
  const b = $('#cdBarra');
  const item = $('.nav-item[data-rota="cardapio"]');
  if (item) item.classList.toggle('pendente', CD.sujo);
  if (!b) return;
  const pub = CD.versao ? 'Publicado: versão ' + CD.versao + (CD.por ? ' por ' + esc(CD.por) : '') + (CD.em ? ', ' + esc(quando(CD.em)) : '') : 'Publicado: versão de instalação (ainda sem publicações pela gestão)';
  b.classList.toggle('sujo', CD.sujo);
  b.innerHTML = '<div class="cd-estado" role="status">' + (CD.sujo ? '<b><i class="cd-ponto" aria-hidden="true"></i>Alterações não publicadas</b><span>O site continua com a versão anterior até você publicar.</span>' : '<b>Tudo publicado</b><span>' + pub + '</span>') + '</div>' +
    '<div class="cd-acoes"><a class="btn sm" href="/" target="_blank" rel="noopener">Ver o site ↗</a>' +
    (CD.sujo ? '<button type="button" class="btn sm" data-cd="descartar">Descartar</button>' : '') +
    '<button type="button" class="btn prim" data-cd="publicar"' + (!CD.sujo || CD.publicando ? ' disabled' : '') + '>' + (CD.publicando ? 'Publicando…' : 'Publicar no site') + '</button></div>';
}
function htmlAvisosCD() {
  let h = '';
  if (CD.conflito) {
    const k = CD.conflito;
    h += '<div class="alerta cd-alerta"><b>' + esc(k.por || 'Outra pessoa') + ' publicou uma versão nova' + (k.em ? ' ' + esc(quando(k.em)) : '') + ' enquanto você editava.</b> Suas alterações continuam aqui. Publicar agora substitui o que foi publicado depois que você abriu esta tela.' +
      '<div class="linha-form"><button type="button" class="btn sm perigo" data-cd="publicar-mesmo">Publicar a minha mesmo assim</button><button type="button" class="btn sm" data-cd="carregar-nova">Carregar a versão nova (perde as minhas)</button></div></div>';
  }
  if (CD.problemas.length) h += '<div class="alerta cd-alerta"><b>Corrija antes de publicar:</b><ul>' + CD.problemas.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ul></div>';
  if (CD.rascunhoVelho) {
    h += '<div class="alerta cd-alerta"><b>Há alterações suas que não foram publicadas</b> (feitas ' + esc(quando(CD.rascunhoVelho.em)) + ' sobre a versão ' + CD.rascunhoVelho.versao + '). Depois disso o cardápio mudou para a versão ' + CD.versao + '.' +
      '<div class="linha-form"><button type="button" class="btn sm" data-cd="recuperar">Recuperar as minhas alterações</button><button type="button" class="btn sm" data-cd="esquecer">Descartar</button></div></div>';
  }
  return h;
}

/* ---------- campos ---------- */
const cdInp = (path, val, attrs) => '<input class="campo" data-bind="' + path + '" value="' + esc(val == null ? '' : val) + '" ' + (attrs || '') + '>';
const cdNum = (path, val, attrs) => cdInp(path, val, 'type="number" inputmode="decimal" min="0" data-num="1" ' + (attrs || ''));
const cdSw = (path, val, rot, extra) => '<label class="cd-sw"><input type="checkbox" data-bind="' + path + '"' + (val ? ' checked' : '') + (extra || '') + '><span aria-hidden="true"></span>' + (rot ? '<b>' + rot + '</b>' : '') + '</label>';
const cdFld = (rot, campo, cls) => '<label class="fld' + (cls ? ' ' + cls : '') + '"><span>' + rot + '</span>' + campo + '</label>';
const cdSel = (path, val, opcoes) => '<select class="campo" data-bind="' + path + '">' + opcoes.map(([v, n]) => '<option value="' + esc(v) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
const cdRemover = (col, i, rot) => '<button type="button" class="btn sm perigo" data-cd="del" data-col="' + col + '" data-i="' + i + '">' + (rot || 'Remover') + '</button>';
const cdAdd = (acao, rot, col) => '<button type="button" class="btn sm" data-cd="' + acao + '"' + (col ? ' data-col="' + col + '"' : '') + '>+ ' + rot + '</button>';
const maxKmCD = () => Math.max(0, ...(RASC.entrega.faixas || []).map((f) => +f.ateKm || 0));

function htmlAbaCD() {
  const a = CD.aba, D = RASC;
  if (a === 'sabores') {
    const q = semAcento(CD.busca);
    const lista = D.sabores.map((s, i) => [s, i]).filter(([s]) => (CD.filtroCat === 'todas' || s.cat === CD.filtroCat) && (!q || semAcento(s.nome + ' ' + s.ing).includes(q)));
    const opCats = D.categorias.map((c) => [c.id, c.nome]);
    return (CD.visual != null && D.sabores[CD.visual] ? htmlVisualCD(CD.visual) : '') +
      '<section class="card"><div class="card-topo"><div><h3>Sabores</h3><p>' + D.sabores.length + ' cadastrados · preço vazio = tamanho indisponível · "Esgotado" some do pedido só hoje, mas continua no cardápio · sem foto, o site desenha a pizza pelos ingredientes</p></div>' + cdAdd('add-sabor', 'Novo sabor') + '</div>' +
      '<div class="barra"><label class="busca">' + icone('busca') + '<input id="cdBusca" placeholder="Buscar sabor ou ingrediente" value="' + esc(CD.busca) + '" aria-label="Buscar sabor"></label>' +
      '<select class="campo" id="cdFiltroCat" aria-label="Categoria"><option value="todas">Todas as categorias</option>' + D.categorias.map((c) => '<option value="' + esc(c.id) + '"' + (CD.filtroCat === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('') + '</select></div>' +
      '<div class="tab-wrap"><table class="tab cd-tab"><thead><tr><th>Foto</th><th>Nome</th><th>Categoria</th><th>Ingredientes</th><th class="n">Broto R$</th><th class="n">Grande R$</th><th>Novo</th><th>Esgotado</th><th>No cardápio</th><th></th></tr></thead><tbody>' +
      (lista.length ? lista.map(([s, i]) => '<tr' + (s.ativo === false ? ' class="cd-inativo"' : '') + '><td><label class="cd-foto" title="Trocar a foto"><img src="' + esc(s.foto || DesenhoCD.miniUrl(s)) + '" alt="" loading="lazy"><input type="file" accept="image/*" data-foto="' + i + '" hidden></label></td>' +
        '<td>' + cdInp('sabores.' + i + '.nome', s.nome, 'aria-label="Nome"') + '</td><td>' + cdSel('sabores.' + i + '.cat', s.cat, opCats) + '</td>' +
        '<td class="cd-larga">' + cdInp('sabores.' + i + '.ing', s.ing, 'aria-label="Ingredientes"') + '</td>' +
        '<td>' + cdNum('sabores.' + i + '.b', s.b, 'step="0.5" class="campo cd-preco" aria-label="Preço broto"') + '</td><td>' + cdNum('sabores.' + i + '.g', s.g, 'step="0.5" class="campo cd-preco" aria-label="Preço grande"') + '</td>' +
        '<td>' + cdSw('sabores.' + i + '.novo', s.novo) + '</td><td>' + cdSw('sabores.' + i + '.esgotado', s.esgotado) + '</td><td>' + cdSw('sabores.' + i + '.ativo', s.ativo !== false) + '</td>' +
        '<td class="cd-acoes-l"><button type="button" class="btn sm" data-cd="visual" data-i="' + i + '">' + (s.visual ? 'Desenho ✎' : 'Desenho') + '</button>' + (s.foto ? '<button type="button" class="btn sm" data-cd="tira-foto" data-i="' + i + '">Sem foto</button>' : '') + cdRemover('sabores', i) + '</td></tr>').join('')
        : '<tr><td colspan="10" class="nota">Nenhum sabor com esse filtro.</td></tr>') +
      '</tbody></table></div></section>';
  }
  if (a === 'categorias') {
    return '<section class="card"><div class="card-topo"><div><h3>Categorias</h3><p>A ordem aqui é a ordem do cardápio no site.</p></div>' + cdAdd('add', 'Nova categoria', 'categorias') + '</div><div class="cd-lista">' +
      D.categorias.map((c, i) => '<div class="cd-linha">' + cdFld('Nome', cdInp('categorias.' + i + '.nome', c.nome), 'cd-cresce') + '<span class="nota">' + D.sabores.filter((s) => s.cat === c.id).length + ' sabores</span>' +
        '<div class="cd-acoes-l"><button type="button" class="btn sm quadrado" data-cd="mover" data-col="categorias" data-i="' + i + '" data-d="-1" aria-label="Subir"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="btn sm quadrado" data-cd="mover" data-col="categorias" data-i="' + i + '" data-d="1" aria-label="Descer"' + (i < D.categorias.length - 1 ? '' : ' disabled') + '>↓</button><button type="button" class="btn sm perigo" data-cd="del-cat" data-i="' + i + '">Remover</button></div></div>').join('') + '</div></section>';
  }
  if (a === 'bordas') {
    return '<section class="card"><div class="card-topo"><div><h3>Bordas</h3><p>A cor pinta a borda no desenho da pizza.</p></div>' + cdAdd('add', 'Nova borda', 'bordas') + '</div><div class="cd-lista">' +
      D.bordas.map((b, i) => '<div class="cd-linha">' + cdFld('Nome', cdInp('bordas.' + i + '.nome', b.nome), 'cd-cresce') + cdFld('Preço R$', cdNum('bordas.' + i + '.preco', b.preco, 'step="0.5"'), 'cd-curto') +
        (b.id === 'sem' ? '<span class="nota">Opção padrão: não sai do cardápio</span>' : cdFld('Cor', '<input type="color" class="campo cd-cor" data-bind="bordas.' + i + '.cor" value="' + esc(b.cor || '#F2D27A') + '">') + cdSw('bordas.' + i + '.ativo', b.ativo !== false, 'Ativa') + '<div class="cd-acoes-l">' + cdRemover('bordas', i) + '</div>') + '</div>').join('') + '</div></section>' +
      '<section class="card"><div class="card-topo"><div><h3>Massas e fermentações</h3><p>Com uma massa só, o passo "Massa" não aparece para o cliente. Cadastre duas ou mais para ele escolher.</p></div>' + cdAdd('add', 'Nova massa', 'massas') + '</div><div class="cd-lista">' +
      D.massas.map((m, i) => '<div class="cd-linha">' + cdFld('Nome', cdInp('massas.' + i + '.nome', m.nome)) + cdFld('Descrição', cdInp('massas.' + i + '.desc', m.desc), 'cd-cresce') + cdFld('Acréscimo R$', cdNum('massas.' + i + '.preco', m.preco, 'step="0.5"'), 'cd-curto') + (D.massas.length > 1 ? '<div class="cd-acoes-l">' + cdRemover('massas', i) + '</div>' : '') + '</div>').join('') + '</div></section>';
  }
  if (a === 'adicionais') {
    return '<section class="card"><div class="card-topo"><div><h3>Bebidas e acompanhamentos</h3><p>No fechamento do pedido o cliente escolhe pelo menos um item de cada tipo ou marca "Não quero". O grupo junta itens parecidos (ex.: Refrigerantes).</p></div>' + cdAdd('add', 'Novo item', 'adicionais') + '</div>' +
      '<div class="tab-wrap"><table class="tab cd-tab"><thead><tr><th>Tipo</th><th>Grupo</th><th>Nome</th><th class="n">Preço R$</th><th>Esgotado</th><th>No cardápio</th><th></th></tr></thead><tbody>' +
      D.adicionais.map((x, i) => '<tr' + (x.ativo === false ? ' class="cd-inativo"' : '') + '><td>' + cdSel('adicionais.' + i + '.tipo', x.tipo, [['acompanhamento', 'Acompanhamento'], ['bebida', 'Bebida']]) + '</td><td>' + cdInp('adicionais.' + i + '.grupo', x.grupo, 'aria-label="Grupo"') + '</td><td class="cd-larga">' + cdInp('adicionais.' + i + '.nome', x.nome, 'aria-label="Nome"') + '</td><td>' + cdNum('adicionais.' + i + '.preco', x.preco, 'step="0.5" class="campo cd-preco" aria-label="Preço"') + '</td><td>' + cdSw('adicionais.' + i + '.esgotado', x.esgotado) + '</td><td>' + cdSw('adicionais.' + i + '.ativo', x.ativo !== false) + '</td><td class="cd-acoes-l">' + cdRemover('adicionais', i) + '</td></tr>').join('') +
      '</tbody></table></div></section>';
  }
  if (a === 'promocoes') return htmlPromosCD();
  if (a === 'entrega') {
    const e = D.entrega, c = D.config;
    return '<div class="ajustes"><section class="card"><div class="card-topo"><div><h3>Taxa por distância</h3><p>Distância de carro até a pizzaria. Acima da última faixa o site não aceita entrega (o cliente pode retirar).</p></div>' + cdAdd('add', 'Nova faixa', 'entrega.faixas') + '</div><div class="cd-lista">' +
      e.faixas.map((f, i) => '<div class="cd-linha">' + cdFld('Até (km)', cdNum('entrega.faixas.' + i + '.ateKm', f.ateKm, 'step="0.5"'), 'cd-curto') + cdFld('Taxa R$', cdNum('entrega.faixas.' + i + '.taxa', f.taxa, 'step="0.5"'), 'cd-curto') + '<div class="cd-acoes-l">' + cdRemover('entrega.faixas', i) + '</div></div>').join('') + '</div></section>' +
      '<section class="card"><h3>Tempos que o site mostra</h3><div class="fld-duplo">' + cdFld('Entrega', cdInp('config.tempoEntrega', c.tempoEntrega, 'placeholder="40 a 60 min"')) + cdFld('Retirada', cdInp('config.tempoRetirada', c.tempoRetirada, 'placeholder="20 a 30 min"')) + '</div></section></div>' +
      '<section class="card"><h3>Endereço da pizzaria</h3><p class="nota">Ponto de partida do cálculo da distância. O servidor acha o ponto exato pelo número na base do IBGE; latitude e longitude só servem se ele não achar.</p><div class="cd-linha">' + cdFld('Endereço', cdInp('config.endereco', c.endereco), 'cd-cresce') + cdFld('CEP', cdInp('config.cepLoja', c.cepLoja, 'inputmode="numeric"'), 'cd-curto') + cdFld('Latitude', cdInp('config.lojaLat', c.lojaLat, 'data-num="1" inputmode="decimal"'), 'cd-curto') + cdFld('Longitude', cdInp('config.lojaLng', c.lojaLng, 'data-num="1" inputmode="decimal"'), 'cd-curto') + '</div></section>' +
      '<section class="card"><div class="card-topo"><div><h3>Regiões de reserva</h3><p>Só quando o cálculo automático falha (serviço de mapas fora do ar): o cliente escolhe a região e a taxa vem da distância cadastrada.</p></div>' + cdAdd('add', 'Nova região', 'entrega.bairros') + '</div><div class="cd-lista">' +
      e.bairros.map((b, i) => '<div class="cd-linha">' + cdFld('Região ou bairro', cdInp('entrega.bairros.' + i + '.nome', b.nome), 'cd-cresce') + cdFld('Distância (km)', cdNum('entrega.bairros.' + i + '.km', b.km, 'step="0.1"'), 'cd-curto') + '<div class="cd-acoes-l">' + cdRemover('entrega.bairros', i) + '</div></div>').join('') + '</div></section>';
  }
  if (a === 'horarios') {
    return '<section class="card"><h3>Situação agora</h3><p class="nota">Para abrir ou fechar fora do horário (feriado, falta de gás...). Lembre de voltar para "Seguir o horário" depois.</p><div class="seg-ctrl cd-situacao" role="group" aria-label="Situação agora">' +
      [['auto', 'Seguir o horário'], ['aberto', 'Forçar aberto'], ['fechado', 'Forçar fechado']].map(([v, n]) => '<button type="button" data-cd="situacao" data-v="' + v + '" aria-pressed="' + ((D.config.statusManual || 'auto') === v) + '">' + n + '</button>').join('') + '</div></section>' +
      '<section class="card"><h3>Horário de funcionamento</h3><p class="nota">Fora do horário o site mostra "Fechado" e não envia pedidos. Fechar depois da meia-noite funciona (ex.: 18:00 às 01:00).</p><div class="cd-lista">' +
      [1, 2, 3, 4, 5, 6, 0].map((d) => { const i = D.horarios.findIndex((h) => h.dia === d); const h = D.horarios[i]; return '<div class="cd-linha cd-dia' + (h.aberto ? '' : ' fechado') + '"><b class="cd-dia-nome">' + DIAS_CD[d] + '</b>' + cdSw('horarios.' + i + '.aberto', h.aberto, h.aberto ? 'Aberto' : 'Fechado') + cdFld('Abre', '<input type="time" class="campo" data-bind="horarios.' + i + '.abre" value="' + esc(h.abre) + '"' + (h.aberto ? '' : ' disabled') + '>', 'cd-curto') + cdFld('Fecha', '<input type="time" class="campo" data-bind="horarios.' + i + '.fecha" value="' + esc(h.fecha) + '"' + (h.aberto ? '' : ' disabled') + '>', 'cd-curto') + '</div>'; }).join('') + '</div></section>';
  }
  if (a === 'site') {
    const c = D.config;
    return '<div class="ajustes"><section class="card"><h3>Pedidos</h3><div class="fld-duplo">' + cdFld('WhatsApp que recebe os pedidos (com DDD)', cdInp('config.whatsapp', c.whatsapp, 'inputmode="tel" placeholder="16999990000"')) + cdFld('Pedido mínimo R$', cdNum('config.pedidoMinimo', c.pedidoMinimo, 'step="1"')) + '</div>' +
      '<div class="fld-duplo">' + cdFld('Sabores por pizza (broto)', cdNum('config.maxSabores.broto', c.maxSabores.broto, 'min="1" max="4" step="1"')) + cdFld('Sabores por pizza (grande)', cdNum('config.maxSabores.grande', c.maxSabores.grande, 'min="1" max="4" step="1"')) + cdFld('Fatias broto', cdNum('config.fatias.broto', c.fatias.broto, 'min="2" max="16" step="1"')) + cdFld('Fatias grande', cdNum('config.fatias.grande', c.fatias.grande, 'min="2" max="16" step="1"')) + '</div></section>' +
      '<section class="card' + (c.modoTeste ? ' cd-teste' : '') + '"><h3>Modo teste</h3><p class="nota">Ligado, o site aceita pedidos mesmo fora do horário. Serve para testar; <b>desligue antes de abrir para os clientes</b>.</p>' + cdSw('config.modoTeste', c.modoTeste, c.modoTeste ? 'Ligado: aceita pedidos fora do horário' : 'Desligado') + '</section></div>' +
      '<section class="card"><h3>Contato e marca</h3><div class="fld-duplo">' + cdFld('Nome da pizzaria', cdInp('config.nome', c.nome)) + cdFld('Telefone fixo', cdInp('config.telefoneFixo', c.telefoneFixo, 'inputmode="tel"')) + cdFld('Instagram (sem @)', cdInp('config.instagram', c.instagram)) + cdFld('Fundadora', cdInp('config.fundadora', c.fundadora)) + cdFld('CEO', cdInp('config.ceo', c.ceo)) +
      c.tamanhos.map((t, i) => cdFld('Descrição do tamanho ' + esc(t.nome), cdInp('config.tamanhos.' + i + '.desc', t.desc))).join('') + '</div></section>';
  }
  if (a === 'historico') {
    const vs = CD.versoes || [];
    return '<section class="card"><div class="card-topo"><div><h3>Publicações</h3><p>Cada publicação guarda o cardápio inteiro. Voltar a uma versão publica uma cópia dela como versão nova (nada se perde).</p></div><button type="button" class="btn sm" data-cd="baixar">' + icone('baixar') + 'Baixar cópia do rascunho (JSON)</button></div>' +
      (vs.length ? '<div class="tab-wrap"><table class="tab"><thead><tr><th>Versão</th><th>Quando</th><th>Quem</th><th>Nota</th><th></th></tr></thead><tbody>' +
        vs.map((v) => '<tr><td><b>' + v.versao + '</b>' + (v.versao === CD.versao ? ' <span class="chip estatico">no site</span>' : '') + '</td><td>' + esc(quando(v.em)) + '</td><td>' + esc(v.por) + '</td><td>' + esc(v.nota || '') + '</td><td>' + (v.versao === CD.versao ? '' : '<button type="button" class="btn sm" data-cd="restaurar" data-v="' + v.versao + '">Voltar para esta</button>') + '</td></tr>').join('') +
        '</tbody></table></div>' : '<p class="nota">Ainda não há publicações pela gestão: o site usa o cardápio que veio na instalação.</p>') + '</section>';
  }
  return '';
}

function htmlVisualCD(i) {
  const s = RASC.sabores[i];
  const v = s.visual || DesenhoCD.analiseAuto(s), b = 'sabores.' + i + '.visual';
  const ING = DesenhoCD.ING;
  const opcoes = Object.keys(ING).sort((x, y) => ING[x].nome.localeCompare(ING[y].nome, 'pt')).map((k) => [k, ING[k].nome]);
  return '<section class="card cd-vis"><div class="cd-vis-prev"><svg id="cdVisPrev" viewBox="-104 -104 208 208" aria-label="Prévia do desenho"></svg></div><div class="cd-vis-campos">' +
    '<div class="card-topo"><h3>Desenho: ' + esc(s.nome) + ' <span class="chip estatico" id="cdVisModo">' + (s.visual ? 'manual' : 'automático') + '</span></h3><button type="button" class="btn sm" data-cd="vis-fechar">Fechar</button></div>' +
    '<p class="nota">' + (s.visual ? 'Este sabor usa a receita abaixo. "Voltar ao automático" faz o desenho seguir o texto de ingredientes de novo.' : 'Hoje o desenho segue o texto de ingredientes. Mudar aqui vale só para o desenho, sem mudar o texto do cardápio.') + ' A quantidade aumenta ou diminui quantas peças aparecem.</p>' +
    '<div class="cd-linha">' + cdFld('Base', cdSel(b + '.base', v.base, DesenhoCD.BASES)) + cdSw(b + '.queijo', v.queijo, 'Mussarela') + '</div>' +
    v.itens.map((it, j) => '<div class="cd-linha">' + cdFld('Ingrediente', cdSel(b + '.itens.' + j + '.k', it.k, opcoes), 'cd-cresce') + '<label class="fld cd-qtd"><span>Quantidade</span><input type="range" min="0.3" max="2" step="0.1" data-num="1" data-bind="' + b + '.itens.' + j + '.q" value="' + (it.q || 1) + '"></label><div class="cd-acoes-l"><button type="button" class="btn sm perigo" data-cd="vis-del" data-i="' + i + '" data-j="' + j + '">Tirar</button></div></div>').join('') +
    (v.itens.length ? '' : '<p class="nota">Nenhum ingrediente por cima.</p>') +
    '<div class="linha-form">' + cdAdd('vis-add', 'Ingrediente').replace('data-cd="vis-add"', 'data-cd="vis-add" data-i="' + i + '"') + (s.visual ? '<button type="button" class="btn sm" data-cd="vis-auto" data-i="' + i + '">Voltar ao automático</button>' : '') + '</div></div></section>';
}
function garanteVisualCD(i) {
  const s = RASC.sabores[i];
  if (!s.visual) { const a = DesenhoCD.analiseAuto(s); s.visual = { base: a.base, queijo: a.queijo, itens: a.itens.map((x) => ({ k: x.k, q: 1 })) }; }
  return s.visual;
}
function desenhaPreviaCD() {
  const svg = $('#cdVisPrev');
  if (svg && CD.visual != null && RASC.sabores[CD.visual]) DesenhoCD.desenharPizza(svg, { sabores: [RASC.sabores[CD.visual].id], tamanho: 'grande', borda: 'sem' });
}

function htmlPromosCD() {
  const D = RASC;
  const tipos = [['preco_fixo', 'Preço fixo (combo)'], ['desconto_pct', 'Desconto em %'], ['desconto_valor', 'Desconto em R$'], ['brinde', 'Brinde (item grátis)'], ['frete_gratis', 'Frete grátis'], ['borda_gratis', 'Borda grátis']];
  const marca = (path, lista, v, rot, numval) => '<label class="cd-marca"><input type="checkbox" data-lista="' + path + '"' + (numval ? ' data-numval="1"' : '') + ' value="' + esc(v) + '"' + (lista.includes(v) ? ' checked' : '') + '><span>' + esc(rot) + '</span></label>';
  return '<section class="card"><div class="card-topo"><div><h3>Promoções</h3><p>Cada promoção tem 4 partes: quando vale, o que o pedido precisa ter, o que o cliente ganha e as regras. O site aplica sozinho a melhor combinação para o cliente e mostra no carrinho quanto falta para ganhar.</p></div>' + cdAdd('add-promo', 'Nova promoção') + '</div></section>' +
    D.promocoes.map((p, i) => {
      const b = 'promocoes.' + i;
      const slots = p.condicao.slots.map((sl, j) => {
        const sb = b + '.condicao.slots.' + j;
        return '<div class="cd-slot"><div class="cd-linha">' + cdFld('Qtd.', cdNum(sb + '.qtd', sl.qtd, 'min="1" step="1"'), 'cd-mini') + cdFld('Tipo', cdSel(sb + '.tipo', sl.tipo, [['pizza', 'Pizza'], ['item', 'Bebida ou acompanhamento']])) +
          (sl.tipo === 'pizza' ? cdFld('Tamanho', cdSel(sb + '.tamanho', sl.tamanho, [['', 'Qualquer']].concat(D.config.tamanhos.map((t) => [t.id, t.nome])))) : '') + '<div class="cd-acoes-l">' + cdRemover(b + '.condicao.slots', j, 'Tirar') + '</div></div>' +
          (sl.tipo === 'pizza'
            ? '<span class="nota">Categorias aceitas (nenhuma = todas)</span><div class="cd-multi">' + D.categorias.map((c) => marca(sb + '.categorias', sl.categorias, c.id, c.nome)).join('') + '</div>' +
              '<details class="cd-det"><summary>Ou sabores específicos' + (sl.sabores.length ? ' (' + sl.sabores.length + ')' : '') + '</summary><div class="cd-multi">' + D.sabores.map((s) => marca(sb + '.sabores', sl.sabores, s.id, s.nome)).join('') + '</div></details>'
            : '<span class="nota">Itens aceitos (nenhum = qualquer)</span><div class="cd-multi">' + D.adicionais.map((x) => marca(sb + '.itens', sl.itens, x.id, x.nome)).join('') + '</div>') + '</div>';
      }).join('');
      return '<section class="card cd-promo' + (p.ativa ? '' : ' cd-inativo') + '"><div class="cd-linha">' + cdFld('Nome', cdInp(b + '.nome', p.nome), 'cd-cresce') + cdSw(b + '.ativa', p.ativa, p.ativa ? 'Ativa' : 'Desligada') + '<div class="cd-acoes-l">' + cdRemover('promocoes', i) + '</div></div>' +
        cdFld('Descrição para o cliente', cdInp(b + '.descricao', p.descricao)) +
        '<div class="cd-blocos"><div class="cd-bloco"><h4>1 · Quando vale</h4><div class="cd-multi cd-dias">' + DIAS_C.map((dn, d) => marca(b + '.quando.dias', p.quando.dias, d, dn, true)).join('') + '</div><span class="nota">Nenhum dia marcado = todos os dias</span>' +
        '<div class="cd-linha">' + cdFld('Das', '<input type="time" class="campo" data-bind="' + b + '.quando.horaIni" value="' + esc(p.quando.horaIni) + '">') + cdFld('Até', '<input type="time" class="campo" data-bind="' + b + '.quando.horaFim" value="' + esc(p.quando.horaFim) + '">') + '</div>' +
        '<div class="cd-linha">' + cdFld('De', '<input type="date" class="campo" data-bind="' + b + '.quando.dataIni" value="' + esc(p.quando.dataIni) + '">') + cdFld('Até', '<input type="date" class="campo" data-bind="' + b + '.quando.dataFim" value="' + esc(p.quando.dataFim) + '">') + '</div>' +
        '<div class="cd-linha">' + cdFld('Canal', cdSel(b + '.quando.canal', p.quando.canal, [['todos', 'Entrega e retirada'], ['entrega', 'Só entrega'], ['retirada', 'Só retirada']])) + cdFld('Cupom (opcional)', cdInp(b + '.quando.cupom', p.quando.cupom)) + '</div></div>' +
        '<div class="cd-bloco"><h4>2 · O pedido precisa ter</h4>' + cdSel(b + '.condicao.tipo', p.condicao.tipo, [['itens', 'Itens específicos'], ['valor', 'Valor mínimo']]) +
        (p.condicao.tipo === 'valor' ? cdFld('Valor mínimo R$', cdNum(b + '.condicao.valorMin', p.condicao.valorMin, 'step="1"')) : slots + '<div>' + cdAdd('add-slot', 'Item na condição').replace('data-cd="add-slot"', 'data-cd="add-slot" data-i="' + i + '"') + '</div>') + '</div>' +
        '<div class="cd-bloco"><h4>3 · O cliente ganha</h4>' + cdSel(b + '.recompensa.tipo', p.recompensa.tipo, tipos) +
        (['preco_fixo', 'desconto_pct', 'desconto_valor'].includes(p.recompensa.tipo) ? cdFld(p.recompensa.tipo === 'desconto_pct' ? 'Percentual' : 'Valor R$', cdNum(b + '.recompensa.valor', p.recompensa.valor, 'step="0.5"')) : '') +
        (p.recompensa.tipo === 'brinde' ? cdFld('Item de brinde', cdSel(b + '.recompensa.itemId', p.recompensa.itemId, [['', 'Escolha…']].concat(D.adicionais.map((x) => [x.id, x.nome])))) : '') + '</div>' +
        '<div class="cd-bloco"><h4>4 · Regras</h4>' + cdSw(b + '.regras.acumula', p.regras.acumula, 'Acumula com outras promoções') + '<div class="cd-linha">' + cdFld('Prioridade (1 = primeiro)', cdNum(b + '.regras.prioridade', p.regras.prioridade, 'min="1" step="1"')) + cdFld('Máx. por pedido', cdNum(b + '.regras.maxPorPedido', p.regras.maxPorPedido, 'min="1" step="1"')) + '</div></div></div></section>';
    }).join('');
}

/* ---------- edição ---------- */
function caminhoCD(path) {
  const ks = path.split('.');
  let o = RASC;
  for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  return [o, ks[ks.length - 1]];
}
function novoItemCD(col) {
  const n = Date.now().toString(36);
  if (col === 'categorias') return { id: 'cat-' + n, nome: 'Nova categoria' };
  if (col === 'bordas') return { id: 'borda-' + n, nome: 'Nova borda', preco: 0, cor: '#F2D27A' };
  if (col === 'massas') return { id: 'massa-' + n, nome: 'Nova massa', desc: '', preco: 0 };
  if (col === 'adicionais') return { id: 'item-' + n, tipo: 'bebida', grupo: 'Refrigerantes', nome: 'Novo item', preco: 0 };
  if (col === 'entrega.faixas') return { ateKm: maxKmCD() + 5, taxa: 0 };
  if (col === 'entrega.bairros') return { nome: 'Nova região', km: 1 };
  return null;
}
// foto do sabor: reduzida no navegador (até 1000 px, WebP ou JPEG) antes de ir para o servidor
async function reduzFoto(arq) {
  const img = await new Promise((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => falha(new Error('Não consegui abrir essa imagem.')); i.src = URL.createObjectURL(arq); });
  const lado = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.naturalWidth * lado); cv.height = Math.round(img.naturalHeight * lado);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  URL.revokeObjectURL(img.src);
  for (const [tipo, q] of [['image/webp', 0.82], ['image/jpeg', 0.82], ['image/jpeg', 0.65]]) {
    const blob = await new Promise((ok) => cv.toBlob(ok, tipo, q));
    if (blob && blob.type === tipo && blob.size <= 680 * 1024) {
      const b64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
      return { tipo, base64: b64 };
    }
  }
  throw new Error('A foto ficou grande demais. Tente outra imagem.');
}
function baixaJSON() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(RASC, null, 2)], { type: 'application/json' }));
  a.download = 'cardapio-' + E.hoje + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function ligaCD(box) {
  box.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-cd]');
    if (!t || t.disabled) return;
    const acao = t.dataset.cd, i = +t.dataset.i, D = RASC;
    if (acao === 'publicar') return publicaCD(false);
    if (acao === 'publicar-mesmo') return publicaCD(true);
    if (acao === 'descartar') { if (!confirm('Descartar todas as alterações não publicadas?')) return; poeRascunho(CD.publicado); CD.sujo = false; CD.problemas = []; CD.conflito = null; esqueceRascunho(); return redesenhaCD(); }
    if (acao === 'carregar-nova') { if (!confirm('Carregar a versão nova e perder as suas alterações?')) return; esqueceRascunho(); CD.carregado = false; CD.versoes = null; return redesenhaCD(); }
    if (acao === 'recuperar') { poeRascunho(CD.rascunhoVelho.dados); CD.rascunhoVelho = null; CD.sujo = true; guardaRascunho(); return redesenhaCD(); }
    if (acao === 'esquecer') { CD.rascunhoVelho = null; esqueceRascunho(); return redesenhaCD(); }
    if (acao === 'baixar') return baixaJSON();
    if (acao === 'restaurar') {
      if (CD.sujo) { toast('Publique ou descarte suas alterações antes de voltar a uma versão.'); return; }
      if (!confirm('Publicar de novo a versão ' + t.dataset.v + '? O site passa a mostrar o cardápio dela.')) return;
      t.disabled = true;
      try { await api('POST', '/api/cardapio/restaurar', { versao: +t.dataset.v, base: CD.versao }); CD.carregado = false; CD.versoes = null; toast('Pronto: o site voltou para o cardápio da versão ' + t.dataset.v + '.'); }
      catch (er) { toast(er.message); if (er.status === 409) { CD.carregado = false; CD.versoes = null; } }
      return redesenhaCD();
    }
    if (acao === 'situacao') { D.config.statusManual = t.dataset.v; marcaSujoCD(); return redesenhaCD(); }
    if (acao === 'add-sabor') {
      const cat0 = CD.filtroCat !== 'todas' ? CD.filtroCat : (D.categorias[0] || {}).id;
      D.sabores.unshift({ id: 'sabor-' + Date.now().toString(36), nome: 'Novo sabor', cat: cat0, ing: '', g: null, b: null });
      CD.busca = ''; marcaSujoCD(); redesenhaCD();
      setTimeout(() => { const c = $('[data-bind="sabores.0.nome"]'); if (c) { c.focus(); c.select(); } }, 50);
      return;
    }
    if (acao === 'add') { const [o, k] = caminhoCD(t.dataset.col); o[k].push(novoItemCD(t.dataset.col)); marcaSujoCD(); return redesenhaCD(); }
    if (acao === 'del') {
      if (t.dataset.confirma !== '1') { t.dataset.confirma = '1'; const txt0 = t.textContent; t.textContent = 'Confirmar?'; setTimeout(() => { if (t.isConnected) { t.dataset.confirma = ''; t.textContent = txt0; } }, 3000); return; }
      const [o, k] = caminhoCD(t.dataset.col); o[k].splice(i, 1);
      if (t.dataset.col === 'sabores') CD.visual = null;
      marcaSujoCD(); return redesenhaCD();
    }
    if (acao === 'del-cat') {
      const c = D.categorias[i];
      if (D.sabores.some((s) => s.cat === c.id)) { toast('Mova ou remova os sabores desta categoria primeiro.'); return; }
      D.categorias.splice(i, 1); marcaSujoCD(); return redesenhaCD();
    }
    if (acao === 'mover') {
      const [o, k] = caminhoCD(t.dataset.col); const arr = o[k]; const j = i + +t.dataset.d;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]]; marcaSujoCD(); return redesenhaCD();
    }
    if (acao === 'visual') { CD.visual = i; await PAGINAS.cardapio(); const v = $('.cd-vis'); if (v) v.scrollIntoView({ behavior: REDUZ ? 'auto' : 'smooth', block: 'start' }); return; }
    if (acao === 'vis-fechar') { CD.visual = null; return redesenhaCD(); }
    if (acao === 'vis-add') { garanteVisualCD(i).itens.push({ k: 'oregano', q: 1 }); marcaSujoCD(); return redesenhaCD(); }
    if (acao === 'vis-del') { garanteVisualCD(i).itens.splice(+t.dataset.j, 1); marcaSujoCD(); return redesenhaCD(); }
    if (acao === 'vis-auto') { delete D.sabores[i].visual; marcaSujoCD(); return redesenhaCD(); }
    if (acao === 'tira-foto') { delete D.sabores[i].foto; delete D.sabores[i].fotoId; marcaSujoCD(); return redesenhaCD(); }
    if (acao === 'add-promo') {
      D.promocoes.unshift({ id: 'promo-' + Date.now().toString(36), nome: 'Nova promoção', descricao: '', ativa: false, quando: { dias: [], horaIni: '', horaFim: '', dataIni: '', dataFim: '', canal: 'todos', cupom: '' }, condicao: { tipo: 'itens', valorMin: 0, slots: [{ qtd: 1, tipo: 'pizza', tamanho: 'grande', categorias: [], sabores: [], itens: [], padrao: [] }] }, recompensa: { tipo: 'desconto_pct', valor: 10, itemId: '' }, regras: { acumula: false, prioridade: 5, maxPorPedido: 1 } });
      marcaSujoCD(); return redesenhaCD();
    }
    if (acao === 'add-slot') { D.promocoes[i].condicao.slots.push({ qtd: 1, tipo: 'item', tamanho: '', categorias: [], sabores: [], itens: [], padrao: [] }); marcaSujoCD(); return redesenhaCD(); }
  });

  const aplica = (t, redesenha) => {
    if (t.dataset.lista) {
      const [o, k] = caminhoCD(t.dataset.lista);
      const v = t.dataset.numval ? +t.value : t.value;
      o[k] = t.checked ? o[k].concat([v]) : o[k].filter((x) => x !== v);
      if (o.padrao) o.padrao = [];
      marcaSujoCD(); return;
    }
    if (!t.dataset.bind) return;
    const mv = t.dataset.bind.match(/^sabores\.(\d+)\.visual\./);
    if (mv) garanteVisualCD(+mv[1]);
    const [o, k] = caminhoCD(t.dataset.bind);
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.num) v = t.value === '' ? null : +t.value;
    o[k] = v;
    if (k === 'tipo' && o.padrao) o.padrao = [];
    marcaSujoCD();
    if (mv) { desenhaPreviaCD(); const m = $('#cdVisModo'); if (m) m.textContent = 'manual'; }
    if (redesenha) redesenhaCD();
  };
  box.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'cdBusca') { CD.busca = t.value; const pos = t.selectionStart; PAGINAS.cardapio().then(() => { const n = $('#cdBusca'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); return; }
    if (t.type === 'checkbox' || t.tagName === 'SELECT') return;
    aplica(t, false);
  });
  box.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'cdFiltroCat') { CD.filtroCat = t.value; return redesenhaCD(); }
    if (t.dataset.foto != null) {
      const i = +t.dataset.foto, f = t.files[0];
      if (!f) return;
      try {
        toast('Enviando a foto…');
        const r = await api('POST', '/api/cardapio/fotos', await reduzFoto(f));
        RASC.sabores[i].foto = r.url; delete RASC.sabores[i].fotoId;
        marcaSujoCD(); redesenhaCD(); toast('Foto pronta. Publique para aparecer no site.');
      } catch (er) { toast(er.message); }
      return;
    }
    if (t.type === 'checkbox' || t.tagName === 'SELECT') aplica(t, true); // muda o que aparece (campos, selos, desabilitados)
  });
}
