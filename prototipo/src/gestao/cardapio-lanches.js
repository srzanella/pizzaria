/* Gestão — Cardápio da HAMBURGUERIA: lanches (com o desenho em camadas e a lista de ingredientes que o cliente pode
   tirar), categorias, ingredientes e o desenho de cada um, adicionais pagos, combos, bebidas e acompanhamentos,
   promoções por valor, entrega, horários e os ajustes do pedido. Só administradores.
   Mesmo funcionamento do editor da pizzaria (cardapio.js): tudo num rascunho guardado neste navegador; "Publicar"
   grava uma versão nova (PUT /api/cardapio), o servidor confere com cardapio-lanches.js e recusa com 409 se outra
   pessoa publicou no meio do caminho. Formato dos dados: topo de cardapio-lanches.js (raiz do protótipo).
   Contrato: concatenado no mesmo escopo dos outros arquivos da gestão; PAGINAS.cardapio chama
   paginaCardapioLanches() quando EMPRESA.tipo é "hamburgueria". O build troca o marcador @@desenho-lanche@@ pelo
   src/lanches/desenho-lanche.js. Nomes com CL/cl para não colidir com cardapio.js (pizzaria). */

// rascunho: objeto de referência fixa
const RASC_L = {};
const CL = { carregado: false, versao: 0, por: '', em: null, publicado: null, sujo: false, aba: 'lanches', busca: '', filtroCat: 'todas', montando: null, publicando: false, problemas: [], conflito: null, rascunhoVelho: null, versoes: null, outroTipo: false };
const ABAS_CL = [['lanches', 'Lanches'], ['categorias', 'Categorias'], ['ingredientes', 'Ingredientes e desenho'], ['adicionais', 'Adicionais'], ['combos', 'Combos'], ['itens', 'Bebidas e acompanhamentos'], ['promocoes', 'Promoções'], ['entrega', 'Entrega'], ['horarios', 'Horários'], ['site', 'Pedidos e marca'], ['historico', 'Histórico']];
const DIAS_CL = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const DIAS_CL_C = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const CHAVE_RASC_L = 'cardapio-lanches-rascunho';

/* ---------- desenho do lanche (o mesmo do site: src/lanches/desenho-lanche.js) ---------- */
const DesenhoCL = (function () {
  /*@@desenho-lanche@@*/
  const urls = new Map();
  // miniatura como imagem (uma tabela com dezenas de lanches em SVG puro pesaria demais)
  function miniUrl(camadas) {
    const k = camadas.map((c) => c.chave + c.k + c.cor + (c.gergelim ? 1 : 0)).join('|');
    if (!urls.has(k)) urls.set(k, URL.createObjectURL(new Blob([svgMiniLanche(camadas)], { type: 'image/svg+xml' })));
    return urls.get(k);
  }
  return { TIPOS_LANCHE, camadasDoLanche, desenhaLanche, miniUrl };
})();
const tiposCL = () => Object.keys(DesenhoCL.TIPOS_LANCHE).map((k) => [k, DesenhoCL.TIPOS_LANCHE[k].nome]);
const miniLancheCL = (l) => (l.foto ? l.foto : DesenhoCL.miniUrl(DesenhoCL.camadasDoLanche(RASC_L, l)));
// prévia de um ingrediente sozinho entre os pães (ou o próprio pão)
const miniIngCL = (g) => DesenhoCL.miniUrl(DesenhoCL.camadasDoLanche(RASC_L, g.desenho === 'pao' ? { pao: g.id, ingredientes: [] } : { pao: (RASC_L.ingredientes.find((x) => x.desenho === 'pao') || {}).id, ingredientes: [{ id: g.id }] }));

/* ---------- carregar, rascunho guardado, publicar ---------- */
const copiaCL = (o) => JSON.parse(JSON.stringify(o));
function completaCL(d) {
  ['categorias', 'ingredientes', 'lanches', 'adicionais', 'combos', 'itens', 'promocoes', 'horarios'].forEach((k) => { if (!Array.isArray(d[k])) d[k] = []; });
  d.config = d.config || {};
  d.entrega = d.entrega || {};
  if (!Array.isArray(d.entrega.faixas)) d.entrega.faixas = [];
  if (!Array.isArray(d.entrega.bairros)) d.entrega.bairros = [];
  [0, 1, 2, 3, 4, 5, 6].forEach((dia) => { if (!d.horarios.some((h) => h.dia === dia)) d.horarios.push({ dia, aberto: false, abre: '18:00', fecha: '23:00' }); });
  return d;
}
function poeRascunhoCL(d) { Object.keys(RASC_L).forEach((k) => delete RASC_L[k]); Object.assign(RASC_L, completaCL(copiaCL(d))); }
async function carregaCardapioCL() {
  const j = await api('GET', '/api/cardapio');
  CL.outroTipo = !j.dados || j.dados.tipo !== 'hamburgueria';
  CL.versao = j.versao; CL.por = j.por || ''; CL.em = j.em; CL.publicado = j.dados || {};
  poeRascunhoCL(CL.publicado); CL.sujo = false; CL.carregado = true; CL.problemas = []; CL.conflito = null; CL.rascunhoVelho = null;
  const r = pref.get(CHAVE_RASC_L, null);
  if (r && r.dados) {
    if (r.versao === CL.versao) { poeRascunhoCL(r.dados); CL.sujo = true; toast('Suas alterações ainda não publicadas foram recuperadas.'); }
    else CL.rascunhoVelho = r;
  }
}
let guardaTL = null;
function guardaRascunhoCL() { clearTimeout(guardaTL); guardaTL = setTimeout(() => pref.set(CHAVE_RASC_L, { versao: CL.versao, dados: RASC_L, em: new Date().toISOString() }), 400); }
function esqueceRascunhoCL() { clearTimeout(guardaTL); pref.set(CHAVE_RASC_L, null); }
function marcaSujoCL() {
  if (!CL.sujo) { CL.sujo = true; desenhaBarraCL(); }
  CL.problemas = [];
  guardaRascunhoCL();
}
window.addEventListener('beforeunload', (e) => { if (CL.sujo) { e.preventDefault(); e.returnValue = ''; } });

async function publicaCL(forcar) {
  CL.publicando = true; desenhaBarraCL();
  try {
    RASC_L.tipo = 'hamburgueria';
    const r = await api('PUT', '/api/cardapio', { versao: forcar ? CL.conflito.versao : CL.versao, dados: RASC_L });
    CL.versao = r.versao; CL.por = r.por; CL.em = r.em; CL.publicado = copiaCL(RASC_L);
    CL.sujo = false; CL.problemas = []; CL.conflito = null; CL.versoes = null; CL.outroTipo = false; esqueceRascunhoCL();
    toast('Publicado. O site já mostra a versão ' + r.versao + '.');
  } catch (e) {
    if (e.status === 409 && e.dados) CL.conflito = { versao: e.dados.versao, por: e.dados.por, em: e.dados.em };
    else if (e.status === 400 && e.dados && e.dados.problemas) CL.problemas = e.dados.problemas;
    else if (e.status === 401) { telaLogin('Sua sessão expirou. Entre de novo: suas alterações continuam guardadas neste navegador.'); return; }
    else toast('Não deu para publicar: ' + e.message);
  }
  CL.publicando = false;
  paginaCardapioLanches();
}

/* ---------- página ---------- */
async function paginaCardapioLanches() {
  const c = $('#conteudo');
  if (!E.usuario.admin) { c.innerHTML = '<div class="alerta">Só administradores editam o cardápio. Peça a quem cuida da loja.</div>'; return; }
  if (!CL.carregado) await carregaCardapioCL();
  CL.aba = ABAS_CL.some(([id]) => id === E.param) ? E.param : CL.aba;
  if (CL.aba === 'historico' && !CL.versoes) CL.versoes = (await api('GET', '/api/cardapio/versoes')).versoes;
  c.innerHTML = '<div class="cd cl" id="cl">' + htmlAvisosCL() +
    '<nav class="cfg-abas" aria-label="Partes do cardápio">' + ABAS_CL.map(([id, n]) => '<a href="#/cardapio/' + id + '"' + (id === CL.aba ? ' aria-current="page"' : '') + '>' + esc(n) + '</a>').join('') + '</nav>' +
    '<div class="cd-corpo">' + htmlAbaCL() + '</div><div class="cd-barra" id="clBarra"></div></div>';
  desenhaBarraCL();
  desenhaPreviaCL(true);
  ligaCL($('#cl'));
  if (CL.aba === 'horarios') pref.set('passo-horarios', true); // primeiros passos: o dono abriu e conferiu os horários
  $$('.cdv-grade', c).forEach((g) => ordenavel(g, { item: '.cdv-card', alca: '[data-alca]', anuncia: anunciaOrdem, aoSoltar: (els) => {
    const mont = CL.montando != null ? RASC_L.lanches[CL.montando] : null; // o "Montar" aberto guarda a posição
    if (reordenaPorIds(RASC_L.lanches, els.map((x) => x.dataset.id))) { if (mont) CL.montando = RASC_L.lanches.indexOf(mont); marcaSujoCL(); }
  } }));
  const atual = $('.cfg-abas [aria-current]', c);
  if (atual) { const nav = atual.parentElement; if (atual.offsetLeft + atual.offsetWidth > nav.scrollLeft + nav.clientWidth || atual.offsetLeft < nav.scrollLeft) nav.scrollLeft = atual.offsetLeft - 24; }
}
const redesenhaCL = () => { if (E.rota === 'cardapio') { const y = window.scrollY; paginaCardapioLanches().then(() => window.scrollTo(0, y)); } };

function desenhaBarraCL() {
  const b = $('#clBarra');
  const it = $('.nav-item[data-rota="cardapio"]');
  if (it) it.classList.toggle('pendente', CL.sujo);
  if (!b) return;
  const pub = CL.versao ? 'Publicado: versão ' + CL.versao + (CL.por ? ' por ' + esc(CL.por) : '') + (CL.em ? ', ' + esc(quando(CL.em)) : '') : 'Publicado: cardápio modelo da instalação (ainda sem publicações pela gestão)';
  b.classList.toggle('sujo', CL.sujo);
  b.innerHTML = '<div class="cd-estado" role="status">' + (CL.sujo ? '<b><i class="cd-ponto" aria-hidden="true"></i>Alterações não publicadas</b><span>O site continua com a versão anterior até você publicar.</span>' : '<b>Tudo publicado</b><span>' + pub + '</span>') + '</div>' +
    '<div class="cd-acoes"><a class="btn sm" href="/" target="_blank" rel="noopener">Ver o site ↗</a>' +
    (CL.sujo ? '<button type="button" class="btn sm" data-cl="descartar">Descartar</button>' : '') +
    '<button type="button" class="btn prim" data-cl="publicar"' + (!CL.sujo || CL.publicando ? ' disabled' : '') + '>' + (CL.publicando ? 'Publicando…' : 'Publicar no site') + '</button></div>';
}
function htmlAvisosCL() {
  let h = '';
  if (CL.outroTipo) h += '<div class="alerta cd-alerta"><b>O cardápio publicado não é de hamburgueria.</b> Monte os lanches aqui e publique: o site passa a usar este cardápio.</div>';
  if (CL.conflito) {
    const k = CL.conflito;
    h += '<div class="alerta cd-alerta"><b>' + esc(k.por || 'Outra pessoa') + ' publicou uma versão nova' + (k.em ? ' ' + esc(quando(k.em)) : '') + ' enquanto você editava.</b> Suas alterações continuam aqui. Publicar agora substitui o que foi publicado depois que você abriu esta tela.' +
      '<div class="linha-form"><button type="button" class="btn sm perigo" data-cl="publicar-mesmo">Publicar a minha mesmo assim</button><button type="button" class="btn sm" data-cl="carregar-nova">Carregar a versão nova (perde as minhas)</button></div></div>';
  }
  if (CL.problemas.length) h += '<div class="alerta cd-alerta"><b>Corrija antes de publicar:</b><ul>' + CL.problemas.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ul></div>';
  if (CL.rascunhoVelho) {
    h += '<div class="alerta cd-alerta"><b>Há alterações suas que não foram publicadas</b> (feitas ' + esc(quando(CL.rascunhoVelho.em)) + ' sobre a versão ' + CL.rascunhoVelho.versao + '). Depois disso o cardápio mudou para a versão ' + CL.versao + '.' +
      '<div class="linha-form"><button type="button" class="btn sm" data-cl="recuperar">Recuperar as minhas alterações</button><button type="button" class="btn sm" data-cl="esquecer">Descartar</button></div></div>';
  }
  return h;
}

/* ---------- campos ---------- */
const clInp = (path, val, attrs) => '<input class="campo" data-bind="' + path + '" value="' + esc(val == null ? '' : val) + '" ' + (attrs || '') + '>';
const clNum = (path, val, attrs) => clInp(path, val, 'type="number" inputmode="decimal" min="0" data-num="1" ' + (attrs || ''));
const clSw = (path, val, rot, extra) => '<label class="cd-sw"><input type="checkbox" data-bind="' + path + '"' + (val ? ' checked' : '') + (extra || '') + '><span aria-hidden="true"></span>' + (rot ? '<b>' + rot + '</b>' : '') + '</label>';
const clFld = (rot, campo, cls) => '<label class="fld' + (cls ? ' ' + cls : '') + '"><span>' + rot + '</span>' + campo + '</label>';
const clSel = (path, val, opcoes) => '<select class="campo" data-bind="' + path + '">' + opcoes.map(([v, n]) => '<option value="' + esc(v) + '"' + (String(val == null ? '' : val) === String(v) ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
const clRemover = (col, i, rot) => '<button type="button" class="btn sm perigo" data-cl="del" data-col="' + col + '" data-i="' + i + '">' + (rot || 'Remover') + '</button>';
const clAdd = (acao, rot, col) => '<button type="button" class="btn sm" data-cl="' + acao + '"' + (col ? ' data-col="' + col + '"' : '') + '>+ ' + rot + '</button>';
const clMarca = (path, lista, v, rot, numval) => '<label class="cd-marca"><input type="checkbox" data-lista="' + path + '"' + (numval ? ' data-numval="1"' : '') + ' value="' + esc(v) + '"' + ((lista || []).includes(v) ? ' checked' : '') + '><span>' + esc(rot) + '</span></label>';
const clMover = (col, i, n) => '<button type="button" class="btn sm quadrado" data-cl="mover" data-col="' + col + '" data-i="' + i + '" data-d="-1" aria-label="Subir"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="btn sm quadrado" data-cl="mover" data-col="' + col + '" data-i="' + i + '" data-d="1" aria-label="Descer"' + (i < n - 1 ? '' : ' disabled') + '>↓</button>';
const clFoto = (col, i, src) => '<label class="cd-foto" title="Trocar a foto"><img src="' + esc(src) + '" alt="" loading="lazy"><input type="file" accept="image/*" data-foto="' + col + '" data-i="' + i + '" hidden></label>';
const maxKmCL = () => Math.max(0, ...(RASC_L.entrega.faixas || []).map((f) => +f.ateKm || 0));
const ingCL = (id) => RASC_L.ingredientes.find((x) => x.id === id);
const itemCL = (id) => RASC_L.itens.find((x) => x.id === id);
const paesCL = () => RASC_L.ingredientes.filter((x) => x.desenho === 'pao');
const usoIngCL = (id) => RASC_L.lanches.filter((l) => l.pao === id || (l.ingredientes || []).some((x) => x.id === id)).length + RASC_L.adicionais.filter((a) => a.ing === id).length;

function htmlAbaCL() {
  const a = CL.aba, D = RASC_L;
  if (a === 'lanches') {
    const q = semAcento(CL.busca);
    const lista = D.lanches.map((l, i) => [l, i]).filter(([l]) => (CL.filtroCat === 'todas' || l.cat === CL.filtroCat) && (!q || semAcento(l.nome + ' ' + (l.desc || '')).includes(q)));
    const opCats = D.categorias.map((c) => [c.id, c.nome]);
    const cartoes = VISTA_CD.atual !== 'planilha';
    const topo = '<section class="card"><div class="card-topo"><div><h3>Lanches</h3><p>' + D.lanches.length + ' cadastrados · ' + (cartoes ? 'toque no cartão para editar, com a prévia de como fica no site · "Montar" define o pão, as camadas e os adicionais · arraste pela alça para mudar a ordem' : '"Montar" define o pão, os ingredientes (de cima para baixo), o que o cliente pode tirar e os adicionais aceitos · "Esgotado" some do pedido só hoje · sem foto, o site desenha o lanche pelas camadas') + '</p></div>' +
      '<div class="cd-topo-acoes">' + htmlVistaCL() + '<button type="button" class="btn sm" data-cl="reajuste">' + icone('reajuste') + 'Reajustar preços</button>' + clAdd('add-lanche', 'Novo lanche') + '</div></div>' +
      '<div class="barra"><label class="busca">' + icone('busca') + '<input id="clBusca" placeholder="Buscar lanche" value="' + esc(CL.busca) + '" aria-label="Buscar lanche"></label>' +
      '<select class="campo" id="clFiltroCat" aria-label="Categoria"><option value="todas">Todas as categorias</option>' + D.categorias.map((c) => '<option value="' + esc(c.id) + '"' + (CL.filtroCat === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('') + '</select></div>';
    if (cartoes) return (CL.montando != null && D.lanches[CL.montando] ? htmlCompositorCL(CL.montando) : '') + topo + htmlLanchesCartoes(lista) + '</section>';
    return (CL.montando != null && D.lanches[CL.montando] ? htmlCompositorCL(CL.montando) : '') + topo +
      '<div class="tab-wrap"><table class="tab cd-tab"><thead><tr><th>Foto</th><th>Nome</th><th>Categoria</th><th class="n">Preço R$</th>' + (salaoNoCardapio() ? '<th>Onde aparece</th><th class="n">Preço no salão R$</th>' : '') + '<th>Novo</th><th>Esgotado</th><th>No cardápio</th><th></th></tr></thead><tbody>' +
      (lista.length ? lista.map(([l, i]) => '<tr' + (l.ativo === false ? ' class="cd-inativo"' : '') + '><td>' + clFoto('lanches', i, miniLancheCL(l)) + '</td>' +
        '<td class="cd-larga">' + clInp('lanches.' + i + '.nome', l.nome, 'aria-label="Nome"') + '<small class="cl-ings">' + esc((l.ingredientes || []).map((x) => (ingCL(x.id) || { nome: x.id }).nome).join(', ') || 'sem ingredientes') + '</small></td><td>' + clSel('lanches.' + i + '.cat', l.cat, opCats) + '</td>' +
        '<td>' + clNum('lanches.' + i + '.preco', l.preco, 'step="0.5" class="campo cd-preco" aria-label="Preço"') + '</td>' +
        (salaoNoCardapio() ? '<td>' + clSel('lanches.' + i + '.canal', l.canal || 'todos', OPC_CANAL) + '</td><td>' + clNum('lanches.' + i + '.precoSalao', l.precoSalao, 'step="0.5" class="campo cd-preco" placeholder="o mesmo" aria-label="Preço no salão"') + '</td>' : '') +
        '<td>' + clSw('lanches.' + i + '.novo', l.novo) + '</td><td>' + clSw('lanches.' + i + '.esgotado', l.esgotado) + '</td><td>' + clSw('lanches.' + i + '.ativo', l.ativo !== false) + '</td>' +
        '<td class="cd-acoes-l"><button type="button" class="btn sm' + (CL.montando === i ? ' prim' : '') + '" data-cl="montar" data-i="' + i + '">Montar</button>' + (l.foto ? '<button type="button" class="btn sm" data-cl="tira-foto" data-col="lanches" data-i="' + i + '">Sem foto</button>' : '') + clRemover('lanches', i) + '</td></tr>').join('')
        : '<tr><td colspan="10" class="nota">Nenhum lanche com esse filtro.</td></tr>') +
      '</tbody></table></div></section>';
  }
  if (a === 'categorias') {
    return '<section class="card"><div class="card-topo"><div><h3>Categorias</h3><p>A ordem aqui é a ordem do cardápio no site. Bebidas e acompanhamentos aparecem depois, nas seções deles.</p></div>' + clAdd('add', 'Nova categoria', 'categorias') + '</div><div class="cd-lista">' +
      D.categorias.map((c, i) => '<div class="cd-linha">' + clFld('Nome', clInp('categorias.' + i + '.nome', c.nome), 'cd-cresce') + '<span class="nota">' + D.lanches.filter((l) => l.cat === c.id).length + ' lanches</span>' +
        '<div class="cd-acoes-l">' + clMover('categorias', i, D.categorias.length) + '<button type="button" class="btn sm perigo" data-cl="del-cat" data-i="' + i + '">Remover</button></div></div>').join('') + '</div></section>';
  }
  if (a === 'ingredientes') {
    return '<section class="card"><div class="card-topo"><div><h3>Ingredientes e desenho</h3><p>Cada ingrediente vira uma camada no desenho do lanche. A cor muda o tom (cheddar ou prato, barbecue ou maionese, brioche ou australiano). "Aceita ponto" faz o site perguntar o ponto da carne.</p></div>' + clAdd('add', 'Novo ingrediente', 'ingredientes') + '</div>' +
      '<div class="tab-wrap"><table class="tab cd-tab"><thead><tr><th>Camada</th><th>Nome</th><th>Desenho</th><th>Cor</th><th>Opções</th><th>Usado em</th><th></th></tr></thead><tbody>' +
      D.ingredientes.map((g, i) => {
        const t = DesenhoCL.TIPOS_LANCHE[g.desenho] || {};
        const cor = g.cor || t.cor || '#888888';
        const uso = usoIngCL(g.id);
        return '<tr><td><span class="cd-foto cl-camada"><img src="' + esc(miniIngCL(g)) + '" alt=""></span></td><td class="cd-larga">' + clInp('ingredientes.' + i + '.nome', g.nome, 'aria-label="Nome"') + '</td>' +
          '<td>' + clSel('ingredientes.' + i + '.desenho', g.desenho, tiposCL()) + '</td>' +
          '<td class="cl-cor"><input type="color" class="campo cd-cor" data-bind="ingredientes.' + i + '.cor" value="' + esc(cor) + '" aria-label="Cor">' + (g.cor ? '<button type="button" class="btn sm" data-cl="cor-padrao" data-i="' + i + '" title="Voltar à cor padrão do desenho">Padrão</button>' : '') + '</td>' +
          '<td>' + (g.desenho === 'pao' ? clSw('ingredientes.' + i + '.gergelim', g.gergelim, 'Gergelim') : ['carne', 'veggie', 'costela'].includes(g.desenho) ? clSw('ingredientes.' + i + '.aceitaPonto', g.aceitaPonto, 'Aceita ponto') : '') + '</td>' +
          '<td><span class="nota">' + (uso ? uso + (uso === 1 ? ' lugar' : ' lugares') : 'não usado') + '</span></td>' +
          '<td class="cd-acoes-l"><button type="button" class="btn sm perigo" data-cl="del-ing" data-i="' + i + '">Remover</button></td></tr>';
      }).join('') + '</tbody></table></div></section>';
  }
  if (a === 'adicionais') {
    const opIng = [['', 'Sem desenho']].concat(D.ingredientes.filter((g) => g.desenho !== 'pao').map((g) => [g.id, g.nome]));
    return '<section class="card"><div class="card-topo"><div><h3>Adicionais</h3><p>Extras pagos que o cliente põe no lanche (bacon, ovo, queijo...), de 1 até o máximo. "Desenho" é a camada que aparece no lanche quando o cliente adiciona. Cada lanche pode aceitar todos ou só alguns (em Lanches → Montar).</p></div>' + clAdd('add', 'Novo adicional', 'adicionais') + '</div>' +
      '<div class="tab-wrap"><table class="tab cd-tab"><thead><tr><th>Nome</th><th class="n">Preço R$</th><th>Desenho</th><th class="n">Máx. por lanche</th><th>Esgotado</th><th>No cardápio</th><th></th></tr></thead><tbody>' +
      D.adicionais.map((x, i) => '<tr' + (x.ativo === false ? ' class="cd-inativo"' : '') + '><td class="cd-larga">' + clInp('adicionais.' + i + '.nome', x.nome, 'aria-label="Nome"') + '</td><td>' + clNum('adicionais.' + i + '.preco', x.preco, 'step="0.5" class="campo cd-preco" aria-label="Preço"') + '</td>' +
        '<td>' + clSel('adicionais.' + i + '.ing', x.ing || '', opIng) + '</td><td>' + clNum('adicionais.' + i + '.max', x.max, 'min="1" max="10" step="1" class="campo cd-preco" aria-label="Máximo por lanche"') + '</td>' +
        '<td>' + clSw('adicionais.' + i + '.esgotado', x.esgotado) + '</td><td>' + clSw('adicionais.' + i + '.ativo', x.ativo !== false) + '</td><td class="cd-acoes-l">' + clMover('adicionais', i, D.adicionais.length) + clRemover('adicionais', i) + '</td></tr>').join('') +
      '</tbody></table></div></section>';
  }
  if (a === 'combos') {
    const acomps = D.itens.filter((x) => x.tipo === 'acompanhamento'), bebs = D.itens.filter((x) => x.tipo === 'bebida');
    return '<section class="card"><div class="card-topo"><div><h3>Combos</h3><p>Preço fechado: o cliente escolhe um lanche, um acompanhamento e uma bebida das listas marcadas e pode personalizar o lanche (adicionais cobrados à parte).</p></div>' + clAdd('add-combo', 'Novo combo') + '</div></section>' +
      D.combos.map((k, i) => {
        const b = 'combos.' + i;
        return '<section class="card cd-promo' + (k.ativo === false ? ' cd-inativo' : '') + '"><div class="cd-linha"><span class="cl-combo-fotos">' + clFoto('combos', i, k.foto || (D.lanches.find((l) => (k.lanches || []).includes(l.id)) ? miniLancheCL(D.lanches.find((l) => (k.lanches || []).includes(l.id))) : '')) + '</span>' +
          clFld('Nome', clInp(b + '.nome', k.nome), 'cd-cresce') + clFld('Preço R$', clNum(b + '.preco', k.preco, 'step="0.5"'), 'cd-curto') + clSw(b + '.novo', k.novo, 'Novo') + clSw(b + '.esgotado', k.esgotado, 'Esgotado') + clSw(b + '.ativo', k.ativo !== false, 'No cardápio') +
          (salaoNoCardapio() ? clFld('Onde aparece', clSel(b + '.canal', k.canal || 'todos', OPC_CANAL)) + clFld('Preço no salão R$', clNum(b + '.precoSalao', k.precoSalao, 'step="0.5" placeholder="o mesmo"'), 'cd-curto') : '') +
          '<div class="cd-acoes-l">' + (k.foto ? '<button type="button" class="btn sm" data-cl="tira-foto" data-col="combos" data-i="' + i + '">Sem foto</button>' : '') + clRemover('combos', i) + '</div></div>' +
          clFld('Descrição para o cliente', clInp(b + '.desc', k.desc)) +
          '<div class="cd-blocos"><div class="cd-bloco"><h4>Lanches que o cliente escolhe</h4><div class="cd-multi">' + D.lanches.map((l) => clMarca(b + '.lanches', k.lanches, l.id, l.nome)).join('') + '</div></div>' +
          '<div class="cd-bloco"><h4>Acompanhamentos</h4><div class="cd-multi">' + (acomps.length ? acomps.map((x) => clMarca(b + '.acompanhamentos', k.acompanhamentos, x.id, x.nome)).join('') : '<span class="nota">Cadastre em Bebidas e acompanhamentos.</span>') + '</div></div>' +
          '<div class="cd-bloco"><h4>Bebidas</h4><div class="cd-multi">' + (bebs.length ? bebs.map((x) => clMarca(b + '.bebidas', k.bebidas, x.id, x.nome)).join('') : '<span class="nota">Cadastre em Bebidas e acompanhamentos.</span>') + '</div></div></div></section>';
      }).join('');
  }
  if (a === 'itens') {
    return '<section class="card"><div class="card-topo"><div><h3>Bebidas e acompanhamentos</h3><p>Vendidos avulsos no cardápio e usados nos combos. O grupo junta itens parecidos (ex.: Refrigerantes, Porções). Sem foto, o site mostra um ícone.</p></div>' + clAdd('add', 'Novo item', 'itens') + '</div>' +
      (salaoNoCardapio() ? '<p class="nota">No salão: "Preço no salão" vazio = o mesmo preço. "Preparado no" diz se o item vai para a cozinha ou para o bar (o bar não aparece na TV da cozinha).</p>' : '') +
      '<div class="tab-wrap"><table class="tab cd-tab"><thead><tr><th>Foto</th><th>Tipo</th><th>Grupo</th><th>Nome</th><th>Descrição</th><th class="n">Preço R$</th>' + (salaoNoCardapio() ? '<th>Onde aparece</th><th class="n">Preço no salão R$</th><th>Preparado no</th>' : '') + '<th>Esgotado</th><th>No cardápio</th><th></th></tr></thead><tbody>' +
      D.itens.map((x, i) => '<tr' + (x.ativo === false ? ' class="cd-inativo"' : '') + '><td>' + (x.foto ? clFoto('itens', i, x.foto) : '<label class="cd-foto cl-sem-foto" title="Pôr foto">+<input type="file" accept="image/*" data-foto="itens" data-i="' + i + '" hidden></label>') + '</td>' +
        '<td>' + clSel('itens.' + i + '.tipo', x.tipo, [['acompanhamento', 'Acompanhamento'], ['bebida', 'Bebida']]) + '</td><td>' + clInp('itens.' + i + '.grupo', x.grupo, 'aria-label="Grupo"') + '</td>' +
        '<td class="cd-larga">' + clInp('itens.' + i + '.nome', x.nome, 'aria-label="Nome"') + '</td><td class="cd-larga">' + clInp('itens.' + i + '.desc', x.desc, 'aria-label="Descrição"') + '</td>' +
        '<td>' + clNum('itens.' + i + '.preco', x.preco, 'step="0.5" class="campo cd-preco" aria-label="Preço"') + '</td>' +
        (salaoNoCardapio() ? '<td>' + clSel('itens.' + i + '.canal', x.canal || 'todos', OPC_CANAL) + '</td><td>' + clNum('itens.' + i + '.precoSalao', x.precoSalao, 'step="0.5" class="campo cd-preco" placeholder="o mesmo" aria-label="Preço no salão"') + '</td><td>' + clSel('itens.' + i + '.setor', setorPadrao(x), OPC_SETOR) + '</td>' : '') +
        '<td>' + clSw('itens.' + i + '.esgotado', x.esgotado) + '</td><td>' + clSw('itens.' + i + '.ativo', x.ativo !== false) + '</td>' +
        '<td class="cd-acoes-l">' + (x.foto ? '<button type="button" class="btn sm" data-cl="tira-foto" data-col="itens" data-i="' + i + '">Sem foto</button>' : '') + clRemover('itens', i) + '</td></tr>').join('') +
      '</tbody></table></div></section>';
  }
  if (a === 'promocoes') return htmlPromosCL();
  if (a === 'entrega') {
    const e = D.entrega, c = D.config;
    return '<div class="ajustes"><section class="card"><div class="card-topo"><div><h3>Taxa por distância</h3><p>Distância de carro até a loja. Acima da última faixa o site não aceita entrega (o cliente pode retirar).</p></div>' + clAdd('add', 'Nova faixa', 'entrega.faixas') + '</div><div class="cd-lista">' +
      e.faixas.map((f, i) => '<div class="cd-linha">' + clFld('Até (km)', clNum('entrega.faixas.' + i + '.ateKm', f.ateKm, 'step="0.5"'), 'cd-curto') + clFld('Taxa R$', clNum('entrega.faixas.' + i + '.taxa', f.taxa, 'step="0.5"'), 'cd-curto') + '<div class="cd-acoes-l">' + clRemover('entrega.faixas', i) + '</div></div>').join('') + '</div></section>' +
      '<section class="card"><h3>Tempos que o site mostra</h3><div class="fld-duplo">' + clFld('Entrega', clInp('config.tempoEntrega', c.tempoEntrega, 'placeholder="35 a 50 min"')) + clFld('Retirada', clInp('config.tempoRetirada', c.tempoRetirada, 'placeholder="15 a 25 min"')) + '</div></section></div>' +
      '<section class="card"><h3>Endereço da loja</h3><p class="nota">Ponto de partida do cálculo da distância. O servidor acha o ponto exato pelo número na base do IBGE; latitude e longitude só servem se ele não achar.</p><div class="cd-linha">' + clFld('Endereço', clInp('config.endereco', c.endereco), 'cd-cresce') + clFld('CEP', clInp('config.cepLoja', c.cepLoja, 'inputmode="numeric"'), 'cd-curto') + clFld('Latitude', clInp('config.lojaLat', c.lojaLat, 'data-num="1" inputmode="decimal"'), 'cd-curto') + clFld('Longitude', clInp('config.lojaLng', c.lojaLng, 'data-num="1" inputmode="decimal"'), 'cd-curto') + '</div></section>' +
      '<section class="card"><div class="card-topo"><div><h3>Regiões de reserva</h3><p>Só quando o cálculo automático falha (serviço de mapas fora do ar): o cliente escolhe a região e a taxa vem da distância cadastrada.</p></div>' + clAdd('add', 'Nova região', 'entrega.bairros') + '</div><div class="cd-lista">' +
      e.bairros.map((b, i) => '<div class="cd-linha">' + clFld('Região ou bairro', clInp('entrega.bairros.' + i + '.nome', b.nome), 'cd-cresce') + clFld('Distância (km)', clNum('entrega.bairros.' + i + '.km', b.km, 'step="0.1"'), 'cd-curto') + '<div class="cd-acoes-l">' + clRemover('entrega.bairros', i) + '</div></div>').join('') + '</div></section>';
  }
  if (a === 'horarios') {
    return '<section class="card"><h3>Situação agora</h3><p class="nota">Para abrir ou fechar fora do horário (feriado, falta de gás...). Lembre de voltar para "Seguir o horário" depois.</p><div class="seg-ctrl cd-situacao" role="group" aria-label="Situação agora">' +
      [['auto', 'Seguir o horário'], ['aberto', 'Forçar aberto'], ['fechado', 'Forçar fechado']].map(([v, n]) => '<button type="button" data-cl="situacao" data-v="' + v + '" aria-pressed="' + ((D.config.statusManual || 'auto') === v) + '">' + n + '</button>').join('') + '</div></section>' +
      '<section class="card"><h3>Horário de funcionamento</h3><p class="nota">Fora do horário o site mostra "Fechado" e não envia pedidos. Fechar depois da meia-noite funciona (ex.: 18:00 às 01:00).</p><div class="cd-lista">' +
      [1, 2, 3, 4, 5, 6, 0].map((d) => { const i = D.horarios.findIndex((h) => h.dia === d); const h = D.horarios[i]; return '<div class="cd-linha cd-dia' + (h.aberto ? '' : ' fechado') + '"><b class="cd-dia-nome">' + DIAS_CL[d] + '</b>' + clSw('horarios.' + i + '.aberto', h.aberto, h.aberto ? 'Aberto' : 'Fechado') + clFld('Abre', '<input type="time" class="campo" data-bind="horarios.' + i + '.abre" value="' + esc(h.abre) + '"' + (h.aberto ? '' : ' disabled') + '>', 'cd-curto') + clFld('Fecha', '<input type="time" class="campo" data-bind="horarios.' + i + '.fecha" value="' + esc(h.fecha) + '"' + (h.aberto ? '' : ' disabled') + '>', 'cd-curto') + '</div>'; }).join('') + '</div></section>';
  }
  if (a === 'site') {
    const c = D.config;
    return '<div class="alerta">O <b>WhatsApp que recebe os pedidos</b>, o telefone, o Instagram, o <b>modo teste</b> e a <b>marca</b> (logo, cores, frase, história e perguntas frequentes) ficam em <a class="link forte" href="#/configuracoes/loja">Configurações</a> e valem na hora, sem publicar o cardápio.</div>' +
      '<div class="ajustes"><section class="card"><h3>Pedidos</h3><div class="fld-duplo">' + clFld('Pedido mínimo R$', clNum('config.pedidoMinimo', c.pedidoMinimo, 'step="1"')) + '</div></section>' +
      '<section class="card"><h3>Nome no cardápio</h3><div class="fld-duplo">' + clFld('Nome da loja', clInp('config.nome', c.nome)) + '</div><p class="nota">Usado na mensagem do WhatsApp e no site quando a marca não define outro nome.</p></section></div>';
  }
  if (a === 'historico') {
    const vs = CL.versoes || [];
    return '<section class="card"><div class="card-topo"><div><h3>Publicações</h3><p>Cada publicação guarda o cardápio inteiro. Voltar a uma versão publica uma cópia dela como versão nova (nada se perde).</p></div><button type="button" class="btn sm" data-cl="baixar">' + icone('baixar') + 'Baixar cópia do rascunho (JSON)</button></div>' +
      (vs.length ? '<div class="tab-wrap"><table class="tab"><thead><tr><th>Versão</th><th>Quando</th><th>Quem</th><th>Nota</th><th></th></tr></thead><tbody>' +
        vs.map((v) => '<tr><td><b>' + v.versao + '</b>' + (v.versao === CL.versao ? ' <span class="chip estatico">no site</span>' : '') + '</td><td>' + esc(quando(v.em)) + '</td><td>' + esc(v.por) + '</td><td>' + esc(v.nota || '') + '</td><td>' + (v.versao === CL.versao ? '' : '<button type="button" class="btn sm" data-cl="restaurar" data-v="' + v.versao + '">Voltar para esta</button>') + '</td></tr>').join('') +
        '</tbody></table></div>' : '<p class="nota">Ainda não há publicações pela gestão: o site usa o cardápio modelo da instalação.</p>') + '</section>';
  }
  return '';
}

/* ---------- cardápio visual dos lanches: cartões (padrão), painel com prévia e reajuste em massa ----------
   Mesmas peças do editor da pizzaria (cardapio.js: ordenavel, painelReajuste, htmlCartaoSite). */
const htmlVistaCL = () => '<div class="seg-ctrl cd-vista" role="group" aria-label="Como ver">' + [['cartoes', 'Cartões'], ['planilha', 'Planilha']].map(([v, n]) => '<button type="button" data-cl="vista" data-v="' + v + '" aria-pressed="' + (VISTA_CD.atual === v || (v === 'cartoes' && VISTA_CD.atual !== 'planilha')) + '">' + n + '</button>').join('') + '</div>';
const lancheCL = (id) => RASC_L.lanches.find((x) => x.id === id);
const desenhoLancheCL = (l) => { try { return DesenhoCL.miniUrl(DesenhoCL.camadasDoLanche(RASC_L, l)); } catch (e) { return ''; } };
const textoLancheCL = (l) => l.desc || (l.ingredientes || []).map((x) => (ingCL(x.id) || { nome: x.id }).nome).join(', ');
function htmlCartaoLancheCL(l) {
  const fora = l.ativo === false;
  return '<article class="cdv-card' + (l.esgotado ? ' esgotado' : '') + (fora ? ' fora' : '') + '" data-id="' + esc(l.id) + '" data-nome="' + esc(l.nome) + '">' +
    '<button type="button" class="cdv-alca" data-alca aria-label="Mudar ' + esc(l.nome) + ' de lugar: arraste ou use as setas" title="Arraste para mudar a ordem">' + ICO_ALCA + '</button>' +
    '<button type="button" class="cdv-corpo" data-cl="editar" data-id="' + esc(l.id) + '" aria-label="Editar ' + esc(l.nome) + '"><span class="cdv-arte lanche"><img src="' + esc(desenhoLancheCL(l)) + '" alt="" loading="lazy" decoding="async"></span>' +
    '<span class="cdv-info"><span class="cdv-nome">' + esc(l.nome || 'Sem nome') + '</span><span class="cdv-selos">' + (l.novo ? '<i class="cdv-selo novo">novo</i>' : '') + (l.esgotado ? '<i class="cdv-selo esg">esgotado hoje</i>' : '') + (fora ? '<i class="cdv-selo fora">fora do cardápio</i>' : '') + (l.foto ? '<i class="cdv-selo foto">foto</i>' : '') + seloCanal(l) + '</span>' +
    '<span class="cdv-ing">' + esc(textoLancheCL(l) || 'Só o pão: monte as camadas') + '</span></span></button>' +
    '<div class="cdv-pe"><span class="cdv-precos"><span>' + (l.preco == null || l.preco === '' ? '<b class="cdv-sem">sem preço</b>' : '<b>' + brl(+l.preco) + '</b>') + '</span></span>' +
    '<span class="cdv-atalhos"><button type="button" class="cdv-at esg" data-cl="alterna" data-campo="esgotado" data-id="' + esc(l.id) + '" aria-pressed="' + !!l.esgotado + '" title="Some do pedido só hoje">Esgotado</button><button type="button" class="cdv-at" data-cl="alterna" data-campo="novo" data-id="' + esc(l.id) + '" aria-pressed="' + !!l.novo + '" title="Selo de novidade no site">Novo</button><button type="button" class="cdv-at" data-cl="montar-id" data-id="' + esc(l.id) + '" title="Pão, camadas e adicionais">Montar</button></span></div></article>';
}
function htmlLanchesCartoes(lista) {
  const D = RASC_L;
  if (!lista.length) return vazio({ arte: 'lupa', titulo: 'Nenhum lanche com essa busca', texto: CL.busca ? 'Nada com "' + esc(CL.busca) + '" no nome ou na descrição.' : 'Nenhum lanche nessa categoria ainda.', acoes: (CL.busca || CL.filtroCat !== 'todas' ? '<button type="button" class="btn sm prim" data-cl="limpa-busca">Ver todos os lanches</button>' : '') + clAdd('add-lanche', 'Novo lanche') });
  const grupos = D.categorias.map((c) => [c, lista.filter(([l]) => l.cat === c.id)]).filter(([, l]) => l.length);
  const orfas = lista.filter(([l]) => !D.categorias.some((c) => c.id === l.cat));
  if (orfas.length) grupos.push([{ id: '', nome: 'Sem categoria' }, orfas]);
  return grupos.map(([c, l]) => '<div class="cdv-cat"><h4 class="cdv-cat-tit">' + esc(c.nome) + ' <small>' + l.length + (l.length === 1 ? ' lanche' : ' lanches') + '</small></h4><div class="cdv-grade" data-cat="' + esc(c.id) + '">' + l.map(([x]) => htmlCartaoLancheCL(x)).join('') + '</div></div>').join('');
}
function atualizaCartaoCL(id) {
  const l = lancheCL(id), el = $('.cdv-card[data-id="' + CSS.escape(id) + '"]');
  if (!l || !el) return;
  const foco = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.campo || (document.activeElement.matches('.cdv-corpo') ? 'corpo' : '') : '';
  el.outerHTML = htmlCartaoLancheCL(l);
  if (foco) { const n = $('.cdv-card[data-id="' + CSS.escape(id) + '"] ' + (foco === 'corpo' ? '.cdv-corpo' : '[data-campo="' + foco + '"]')); if (n) n.focus(); }
}
const abreMontarCL = (l) => { CL.montando = RASC_L.lanches.indexOf(l); paginaCardapioLanches().then(() => { const v = $('.cl-comp'); if (v) v.scrollIntoView({ behavior: REDUZ ? 'auto' : 'smooth', block: 'start' }); }); };
function abreItemCL(id) {
  const l = lancheCL(id);
  if (!l) return;
  abreGaveta('item', id);
  const g = $('#gaveta');
  const opCats = RASC_L.categorias.map((c) => [c.id, c.nome]);
  const previa = () => htmlCartaoSite({ arte: desenhoLancheCL(l), nome: l.nome, texto: textoLancheCL(l), precos: [['', l.preco]], novo: l.novo, esgotado: l.esgotado, fora: l.ativo === false, foto: !!l.foto, acao: 'Personalizar' });
  const vizinhos = () => { const ls = RASC_L.lanches.filter((x) => x.cat === l.cat); const i = ls.indexOf(l); return { ant: ls[i - 1], prox: ls[i + 1], pos: i + 1, tot: ls.length }; };
  const desenha = () => {
    const v = vizinhos();
    g.innerHTML = '<header class="gav-topo"><div><span class="gav-cod">' + esc(l.nome || 'Novo lanche') + '</span>' + (l.ativo === false ? '<span class="st">fora do cardápio</span>' : l.esgotado ? '<span class="st st-novo">esgotado hoje</span>' : '') + '</div><button type="button" class="fechar" data-acao="fechar-gaveta" aria-label="Fechar">×</button></header>' +
      '<div class="gav-corpo"><section class="cdp-previa" aria-label="Prévia no site"><span class="cdp-rot">Assim aparece no cardápio do site</span><div id="cdpPrevia">' + previa() + '</div></section>' +
      '<section class="bloco form"><h4>Lanche</h4>' + clFld('Nome', '<input class="campo" data-bp="nome" maxlength="80" value="' + esc(l.nome || '') + '">') +
      clFld('Categoria', '<select class="campo" data-bp="cat">' + opCats.map(([k, n]) => '<option value="' + esc(k) + '"' + (k === l.cat ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>') +
      clFld('Descrição no cardápio', '<textarea class="campo" data-bp="desc" rows="3" maxlength="600" placeholder="Vazio: o site lista os ingredientes">' + esc(l.desc || '') + '</textarea>') +
      '<div class="duas">' + clFld('Preço R$', '<input class="campo" data-bp="preco" type="number" inputmode="decimal" min="0" step="0.5" value="' + esc(l.preco == null ? '' : l.preco) + '">') + '<div></div></div>' +
      '<div class="cdp-sws">' + [['novo', 'Novo', l.novo], ['esgotado', 'Esgotado hoje', l.esgotado], ['ativo', 'No cardápio', l.ativo !== false]].map(([k, n, on]) => '<label class="cd-sw"><input type="checkbox" data-bp="' + k + '"' + (on ? ' checked' : '') + '><span aria-hidden="true"></span><b>' + n + '</b></label>').join('') + '</div></section>' +
      (salaoNoCardapio() ? '<section class="bloco form"><h4>No salão</h4><div class="duas">' + clFld('Onde aparece', '<select class="campo" data-bp="canal">' + OPC_CANAL.map(([v, n]) => '<option value="' + v + '"' + ((l.canal || 'todos') === v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>') +
        clFld('Preço no salão R$', '<input class="campo" data-bp="precoSalao" type="number" inputmode="decimal" min="0" step="0.5" value="' + esc(l.precoSalao == null ? '' : l.precoSalao) + '" placeholder="o mesmo">') + '</div>' +
        '<p class="nota">Vazio = o mesmo preço do delivery. "Só no salão" não aparece no site de delivery.</p></section>' : '') +
      '<section class="bloco"><h4>Camadas, foto e adicionais</h4><p class="nota">' + esc(((ingCL(l.pao) || {}).nome || 'Sem pão') + ' · ' + ((l.ingredientes || []).length ? (l.ingredientes || []).length + ' camada' + ((l.ingredientes || []).length > 1 ? 's' : '') : 'sem camadas') + ' · ' + (Array.isArray(l.adicionais) ? l.adicionais.length + ' adicionais aceitos' : 'aceita todos os adicionais')) + '</p>' +
      '<div class="cdp-foto">' + (l.foto ? '<img src="' + esc(l.foto) + '" alt="Foto de ' + esc(l.nome) + '">' : '<span class="cdp-sem-foto">sem foto</span>') + '<div class="linha-form"><button type="button" class="btn sm prim" data-cdp="montar">Montar camadas</button><label class="btn sm">' + (l.foto ? 'Trocar a foto' : 'Pôr uma foto') + '<input type="file" accept="image/*" data-bp-foto hidden></label>' + (l.foto ? '<button type="button" class="btn sm" data-cdp="sem-foto">Sem foto</button>' : '') + '</div></div></section>' +
      '<section class="bloco"><h4>Ordem e cardápio</h4><p class="nota">' + v.pos + 'º de ' + v.tot + ' na categoria. Também dá para arrastar os cartões.</p><div class="linha-form"><button type="button" class="btn sm" data-cdp="sobe"' + (v.ant ? '' : ' disabled') + '>↑ Subir</button><button type="button" class="btn sm" data-cdp="desce"' + (v.prox ? '' : ' disabled') + '>↓ Descer</button><button type="button" class="btn sm perigo" data-cdp="remove">Remover lanche</button></div></section>' +
      '<div class="cdp-nav">' + (v.ant ? '<button type="button" class="btn sm" data-cdp="vai" data-id="' + esc(v.ant.id) + '">‹ ' + esc(v.ant.nome) + '</button>' : '<span></span>') + (v.prox ? '<button type="button" class="btn sm" data-cdp="vai" data-id="' + esc(v.prox.id) + '">' + esc(v.prox.nome) + ' ›</button>' : '') + '</div></div>';
  };
  desenha();
  let tPrev = null;
  const atualiza = (forte) => {
    clearTimeout(tPrev);
    tPrev = setTimeout(() => { const p = $('#cdpPrevia'); if (p) p.innerHTML = previa(); atualizaCartaoCL(l.id); const t = $('.gav-cod', g); if (t) t.textContent = l.nome || 'Novo lanche'; }, forte ? 0 : 160);
  };
  g.oninput = (e) => {
    const t = e.target, k = t.dataset.bp;
    if (!k || t.type === 'checkbox' || t.tagName === 'SELECT') return;
    if (k === 'precoSalao') { if (t.value === '') delete l.precoSalao; else l.precoSalao = +t.value; marcaSujoCL(); return; } // vazio = o mesmo do delivery
    l[k] = k === 'preco' ? (t.value === '' ? null : +t.value) : t.value;
    marcaSujoCL(); atualiza();
  };
  g.onchange = async (e) => {
    const t = e.target;
    if (t.matches('[data-bp-foto]')) {
      const f = t.files[0]; if (!f) return;
      try { toast('Enviando a foto…'); const r = await api('POST', '/api/cardapio/fotos', await reduzFotoCL(f)); l.foto = r.url; marcaSujoCL(); desenha(); atualizaCartaoCL(l.id); toast('Foto pronta. Publique para aparecer no site.'); } catch (er) { toast(er.message); }
      return;
    }
    const k = t.dataset.bp;
    if (!k) return;
    if (t.type === 'checkbox') { l[k] = t.checked; marcaSujoCL(); atualiza(true); desenha(); $('[data-bp="' + k + '"]', g).focus(); return; }
    if (k === 'cat') { l.cat = t.value; marcaSujoCL(); redesenhaCL(); desenha(); $('[data-bp="cat"]', g).focus(); }
    if (k === 'canal') { l.canal = t.value; marcaSujoCL(); atualizaCartaoCL(l.id); }
  };
  g.onclick = (e) => {
    const b = e.target.closest('[data-cdp]');
    if (!b) return;
    const k = b.dataset.cdp, v = vizinhos(), arr = RASC_L.lanches;
    if (k === 'vai') { abreItemCL(b.dataset.id); return; }
    if (k === 'sem-foto') { delete l.foto; marcaSujoCL(); desenha(); atualizaCartaoCL(l.id); return; }
    if (k === 'montar') { fechaGaveta(); abreMontarCL(l); return; }
    if (k === 'sobe' || k === 'desce') {
      const outro = k === 'sobe' ? v.ant : v.prox; if (!outro) return;
      const mont = CL.montando != null ? arr[CL.montando] : null;
      const i = arr.indexOf(l), j = arr.indexOf(outro); [arr[i], arr[j]] = [arr[j], arr[i]];
      if (mont) CL.montando = arr.indexOf(mont);
      marcaSujoCL(); redesenhaCL(); desenha(); const nb = $('[data-cdp="' + k + '"]', g); if (nb && !nb.disabled) nb.focus(); return;
    }
    if (k === 'remove') {
      if (!confirm('Remover o lanche ' + (l.nome || '') + ' do cardápio? Ele sai do site (e dos combos) quando você publicar.')) return;
      arr.splice(arr.indexOf(l), 1); limpaReferenciasCL('lanches', l.id); CL.montando = null; marcaSujoCL(); fechaGaveta(); redesenhaCL();
    }
  };
}
function abreReajusteCL() {
  const D = RASC_L;
  painelReajuste({
    titulo: 'Reajustar preços',
    alvos: [['lanches', 'Todos os lanches']].concat(D.categorias.map((c) => ['cat:' + c.id, 'Lanches · ' + c.nome]), [['combos', 'Combos'], ['itens', 'Bebidas e acompanhamentos'], ['adicionais', 'Adicionais']]),
    linhas: (alvo) => {
      if (alvo === 'combos') return D.combos.map((k) => ({ nome: k.nome, precos: [{ rot: 'único', obj: k, k: 'preco' }] }));
      if (alvo === 'itens') return D.itens.map((x) => ({ nome: x.nome, sub: x.grupo, precos: [{ rot: 'único', obj: x, k: 'preco' }] }));
      if (alvo === 'adicionais') return D.adicionais.map((x) => ({ nome: x.nome, precos: [{ rot: 'único', obj: x, k: 'preco' }] }));
      const cat = alvo.startsWith('cat:') ? alvo.slice(4) : null;
      return D.lanches.filter((l) => !cat || l.cat === cat).map((l) => ({ nome: l.nome, sub: cat ? '' : ((D.categorias.find((c) => c.id === l.cat) || {}).nome || ''), precos: [{ rot: 'único', obj: l, k: 'preco' }] }));
    },
    aoAplicar: (n) => { marcaSujoCL(); redesenhaCL(); toast(n + ' preço' + (n > 1 ? 's' : '') + ' reajustado' + (n > 1 ? 's' : '') + '. Confira e publique.'); }
  });
}

// "Montar": pão, ingredientes de cima para baixo (o que o cliente pode tirar) e adicionais aceitos, com o desenho ao vivo
function htmlCompositorCL(i) {
  const l = RASC_L.lanches[i], b = 'lanches.' + i;
  const ings = l.ingredientes || [];
  const opIng = RASC_L.ingredientes.filter((g) => g.desenho !== 'pao').map((g) => [g.id, g.nome]);
  const todos = !Array.isArray(l.adicionais);
  const ponto = ings.some((x) => (ingCL(x.id) || {}).aceitaPonto);
  return '<section class="card cd-vis cl-comp"><div class="cd-vis-prev"><svg id="clPrev" viewBox="-130 -150 260 300" aria-label="Prévia do desenho do lanche"></svg><p class="nota" style="text-align:center">' + (l.foto ? 'A foto real aparece no site junto com o desenho (no detalhe do lanche, ou no cartão se combinado com a nossa equipe).' : 'É assim que o lanche aparece no site.') + '</p></div><div class="cd-vis-campos">' +
    '<div class="card-topo"><h3>Montar: ' + esc(l.nome) + '</h3><button type="button" class="btn sm" data-cl="montar-fechar">Fechar</button></div>' +
    '<div class="cd-linha">' + clFld('Descrição no cardápio', clInp(b + '.desc', l.desc, 'maxlength="600"'), 'cd-cresce') + clFld('Pão', clSel(b + '.pao', l.pao, [['', 'Escolha…']].concat(paesCL().map((g) => [g.id, g.nome])))) + '</div>' +
    '<h4 class="cl-sub">Ingredientes, de cima para baixo</h4>' +
    (ings.length ? '<div class="cd-lista">' + ings.map((x, j) => '<div class="cd-linha cl-ing"><span class="cl-ing-n">' + (j + 1) + '</span>' + clSel(b + '.ingredientes.' + j + '.id', x.id, opIng).replace('<select ', '<select aria-label="Ingrediente ' + (j + 1) + '" ') + clSw(b + '.ingredientes.' + j + '.tira', x.tira, 'Cliente pode tirar') +
      '<div class="cd-acoes-l">' + clMover(b + '.ingredientes', j, ings.length) + '<button type="button" class="btn sm perigo" data-cl="del" data-col="' + b + '.ingredientes" data-i="' + j + '">Tirar</button></div></div>').join('') + '</div>' : '<p class="nota">Nenhum ingrediente ainda: só o pão.</p>') +
    '<div class="linha-form"><button type="button" class="btn sm" data-cl="add-ing-lanche" data-i="' + i + '">+ Ingrediente</button><span class="nota">' + (ponto ? 'Tem carne que aceita ponto: o site pergunta o ponto.' : 'Sem carne que aceita ponto: o site não pergunta o ponto.') + '</span></div>' +
    '<h4 class="cl-sub">Adicionais aceitos</h4>' + clSw('lanches.' + i + '.__todosAds', todos, 'Aceita todos os adicionais', ' data-todos-ads="' + i + '"') +
    (todos ? '' : '<div class="cd-multi">' + RASC_L.adicionais.map((a) => clMarca(b + '.adicionais', l.adicionais, a.id, a.nome)).join('') + '</div>') +
    '</div></section>';
}
function desenhaPreviaCL(montar) {
  const svg = $('#clPrev');
  const l = CL.montando != null && RASC_L.lanches[CL.montando];
  if (!svg || !l) return;
  if (montar) svg.innerHTML = '';
  DesenhoCL.desenhaLanche(svg, DesenhoCL.camadasDoLanche(RASC_L, l), { anima: !REDUZ, montar: !!montar, passo: 60 });
}

function htmlPromosCL() {
  const D = RASC_L;
  const tipos = [['desconto_pct', 'Desconto em %'], ['desconto_valor', 'Desconto em R$'], ['brinde', 'Brinde (item grátis)'], ['frete_gratis', 'Frete grátis']];
  return '<section class="card"><div class="card-topo"><div><h3>Promoções</h3><p>Valem pelo valor do pedido (os combos fazem o papel das promoções por item): quando vale, o valor mínimo, o que o cliente ganha e as regras. Com cupom, só vale quem digitar o código no carrinho.</p></div>' + clAdd('add-promo', 'Nova promoção') + '</div></section>' +
    D.promocoes.map((p, i) => {
      const b = 'promocoes.' + i, q = p.quando || {}, r = p.recompensa || {}, rg = p.regras || {};
      return '<section class="card cd-promo' + (p.ativa ? '' : ' cd-inativo') + '"><div class="cd-linha">' + clFld('Nome', clInp(b + '.nome', p.nome), 'cd-cresce') + clSw(b + '.ativa', p.ativa, p.ativa ? 'Ativa' : 'Desligada') + '<div class="cd-acoes-l">' + clRemover('promocoes', i) + '</div></div>' +
        clFld('Descrição para o cliente', clInp(b + '.descricao', p.descricao)) +
        '<div class="cd-blocos"><div class="cd-bloco"><h4>1 · Quando vale</h4><div class="cd-multi cd-dias">' + DIAS_CL_C.map((dn, d) => clMarca(b + '.quando.dias', q.dias, d, dn, true)).join('') + '</div><span class="nota">Nenhum dia marcado = todos os dias</span>' +
        '<div class="cd-linha">' + clFld('Das', '<input type="time" class="campo" data-bind="' + b + '.quando.horaIni" value="' + esc(q.horaIni) + '">') + clFld('Até', '<input type="time" class="campo" data-bind="' + b + '.quando.horaFim" value="' + esc(q.horaFim) + '">') + '</div>' +
        '<div class="cd-linha">' + clFld('De', '<input type="date" class="campo" data-bind="' + b + '.quando.dataIni" value="' + esc(q.dataIni) + '">') + clFld('Até', '<input type="date" class="campo" data-bind="' + b + '.quando.dataFim" value="' + esc(q.dataFim) + '">') + '</div>' +
        '<div class="cd-linha">' + clFld('Canal', clSel(b + '.quando.canal', q.canal || 'todos', [['todos', 'Entrega e retirada'], ['entrega', 'Só entrega'], ['retirada', 'Só retirada']])) + clFld('Cupom (opcional)', clInp(b + '.quando.cupom', q.cupom)) + '</div></div>' +
        '<div class="cd-bloco"><h4>2 · O pedido precisa ter</h4>' + clFld('Valor mínimo em produtos R$', clNum(b + '.condicao.valorMin', (p.condicao || {}).valorMin, 'step="1"')) + '</div>' +
        '<div class="cd-bloco"><h4>3 · O cliente ganha</h4>' + clSel(b + '.recompensa.tipo', r.tipo, tipos) +
        (['desconto_pct', 'desconto_valor'].includes(r.tipo) ? clFld(r.tipo === 'desconto_pct' ? 'Percentual' : 'Valor R$', clNum(b + '.recompensa.valor', r.valor, 'step="0.5"')) : '') +
        (r.tipo === 'brinde' ? clFld('Item de brinde', clSel(b + '.recompensa.itemId', r.itemId, [['', 'Escolha…']].concat(D.itens.map((x) => [x.id, x.nome])))) : '') + '</div>' +
        '<div class="cd-bloco"><h4>4 · Regras</h4>' + clSw(b + '.regras.acumula', rg.acumula, 'Acumula com outras promoções') + clFld('Prioridade (1 = primeiro)', clNum(b + '.regras.prioridade', rg.prioridade, 'min="1" step="1"')) + '</div></div></section>';
    }).join('');
}

/* ---------- edição ---------- */
function caminhoCL(path) {
  const ks = path.split('.');
  let o = RASC_L;
  for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  return [o, ks[ks.length - 1]];
}
function novoItemCL(col) {
  const n = Date.now().toString(36);
  if (col === 'categorias') return { id: 'cat-' + n, nome: 'Nova categoria' };
  if (col === 'ingredientes') return { id: 'ing-' + n, nome: 'Novo ingrediente', desenho: 'molho' };
  if (col === 'adicionais') return { id: 'ad-' + n, nome: 'Novo adicional', preco: 0, ing: '', max: 2 };
  if (col === 'itens') return { id: 'item-' + n, tipo: 'bebida', grupo: 'Refrigerantes', nome: 'Novo item', desc: '', preco: 0 };
  if (col === 'entrega.faixas') return { ateKm: maxKmCL() + 2, taxa: 0 };
  if (col === 'entrega.bairros') return { nome: 'Nova região', km: 1 };
  return null;
}
// foto: reduzida no navegador (até 1000 px, WebP ou JPEG) antes de ir para o servidor
async function reduzFotoCL(arq) {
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
function baixaJSONCL() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(RASC_L, null, 2)], { type: 'application/json' }));
  a.download = 'cardapio-lanches-' + E.hoje + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// tira de todo lugar um id que saiu (lanche dos combos, adicional dos lanches, item dos combos e brindes)
function limpaReferenciasCL(col, id) {
  const D = RASC_L;
  if (col === 'lanches') D.combos.forEach((k) => { k.lanches = (k.lanches || []).filter((x) => x !== id); });
  if (col === 'adicionais') D.lanches.forEach((l) => { if (Array.isArray(l.adicionais)) l.adicionais = l.adicionais.filter((x) => x !== id); });
  if (col === 'itens') {
    D.combos.forEach((k) => { k.acompanhamentos = (k.acompanhamentos || []).filter((x) => x !== id); k.bebidas = (k.bebidas || []).filter((x) => x !== id); });
    D.promocoes.forEach((p) => { if (p.recompensa && p.recompensa.itemId === id) p.recompensa.itemId = ''; });
  }
}

function ligaCL(box) {
  box.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-cl]');
    if (!t || t.disabled) return;
    const acao = t.dataset.cl, i = +t.dataset.i, D = RASC_L;
    if (acao === 'publicar') return publicaCL(false);
    if (acao === 'publicar-mesmo') return publicaCL(true);
    if (acao === 'descartar') { if (!confirm('Descartar todas as alterações não publicadas?')) return; poeRascunhoCL(CL.publicado); CL.sujo = false; CL.problemas = []; CL.conflito = null; CL.montando = null; esqueceRascunhoCL(); return redesenhaCL(); }
    if (acao === 'carregar-nova') { if (!confirm('Carregar a versão nova e perder as suas alterações?')) return; esqueceRascunhoCL(); CL.carregado = false; CL.versoes = null; CL.montando = null; return redesenhaCL(); }
    if (acao === 'recuperar') { poeRascunhoCL(CL.rascunhoVelho.dados); CL.rascunhoVelho = null; CL.sujo = true; guardaRascunhoCL(); return redesenhaCL(); }
    if (acao === 'esquecer') { CL.rascunhoVelho = null; esqueceRascunhoCL(); return redesenhaCL(); }
    if (acao === 'baixar') return baixaJSONCL();
    if (acao === 'restaurar') {
      if (CL.sujo) { toast('Publique ou descarte suas alterações antes de voltar a uma versão.'); return; }
      if (!confirm('Publicar de novo a versão ' + t.dataset.v + '? O site passa a mostrar o cardápio dela.')) return;
      t.disabled = true;
      try { await api('POST', '/api/cardapio/restaurar', { versao: +t.dataset.v, base: CL.versao }); CL.carregado = false; CL.versoes = null; toast('Pronto: o site voltou para o cardápio da versão ' + t.dataset.v + '.'); }
      catch (er) { toast(er.message); if (er.status === 409) { CL.carregado = false; CL.versoes = null; } }
      return redesenhaCL();
    }
    if (acao === 'situacao') { D.config.statusManual = t.dataset.v; marcaSujoCL(); return redesenhaCL(); }
    if (acao === 'vista') { VISTA_CD.atual = t.dataset.v; pref.set('cardapio-vista', VISTA_CD.atual); return redesenhaCL(); }
    if (acao === 'editar') return abreItemCL(t.dataset.id);
    if (acao === 'reajuste') return abreReajusteCL();
    if (acao === 'limpa-busca') { CL.busca = ''; CL.filtroCat = 'todas'; return redesenhaCL(); }
    if (acao === 'montar-id') { const l = lancheCL(t.dataset.id); if (!l) return; if (CL.montando != null && D.lanches[CL.montando] === l) { CL.montando = null; return redesenhaCL(); } return abreMontarCL(l); }
    if (acao === 'alterna') {
      const l = lancheCL(t.dataset.id), k = t.dataset.campo;
      if (!l) return;
      l[k] = !l[k]; marcaSujoCL(); atualizaCartaoCL(l.id);
      const el = $('.cdv-card[data-id="' + CSS.escape(l.id) + '"]'); if (el && window.PPEfeitos) PPEfeitos.pulo(el, 0.35);
      return;
    }
    if (acao === 'add-lanche') {
      const cat0 = CL.filtroCat !== 'todas' ? CL.filtroCat : (D.categorias[0] || {}).id;
      const novo = { id: 'lanche-' + Date.now().toString(36), nome: 'Novo lanche', cat: cat0, desc: '', preco: null, pao: (paesCL()[0] || {}).id || '', ingredientes: [] };
      D.lanches.unshift(novo);
      CL.busca = ''; CL.montando = 0; marcaSujoCL(); await paginaCardapioLanches();
      if (VISTA_CD.atual !== 'planilha') { abreItemCL(novo.id); setTimeout(() => { const c = $('#gaveta [data-bp="nome"]'); if (c) { c.focus(); c.select(); } }, 330); return; }
      const c = $('[data-bind="lanches.0.nome"]'); if (c) { c.focus(); c.select(); }
      return;
    }
    if (acao === 'add-combo') {
      D.combos.unshift({ id: 'combo-' + Date.now().toString(36), nome: 'Novo combo', desc: '', preco: null, lanches: [], acompanhamentos: [], bebidas: [] });
      marcaSujoCL(); return redesenhaCL();
    }
    if (acao === 'add-promo') {
      D.promocoes.unshift({ id: 'promo-' + Date.now().toString(36), nome: 'Nova promoção', descricao: '', ativa: false, quando: { dias: [], horaIni: '', horaFim: '', dataIni: '', dataFim: '', canal: 'todos', cupom: '' }, condicao: { tipo: 'valor', valorMin: 50 }, recompensa: { tipo: 'desconto_pct', valor: 10, itemId: '' }, regras: { acumula: false, prioridade: 5, maxPorPedido: 1 } });
      marcaSujoCL(); return redesenhaCL();
    }
    if (acao === 'add') { const [o, k] = caminhoCL(t.dataset.col); o[k].push(novoItemCL(t.dataset.col)); marcaSujoCL(); return redesenhaCL(); }
    if (acao === 'add-ing-lanche') {
      const l = D.lanches[i], g = D.ingredientes.find((x) => x.desenho !== 'pao');
      if (!g) { toast('Cadastre um ingrediente primeiro (aba Ingredientes e desenho).'); return; }
      (l.ingredientes = l.ingredientes || []).unshift({ id: g.id, tira: true });
      marcaSujoCL(); return redesenhaCL();
    }
    if (acao === 'del') {
      if (t.dataset.confirma !== '1') { t.dataset.confirma = '1'; const txt0 = t.textContent; t.textContent = 'Confirmar?'; setTimeout(() => { if (t.isConnected) { t.dataset.confirma = ''; t.textContent = txt0; } }, 3000); return; }
      const [o, k] = caminhoCL(t.dataset.col);
      const saiu = o[k].splice(i, 1)[0];
      if (saiu && saiu.id && ['lanches', 'adicionais', 'itens'].includes(t.dataset.col)) limpaReferenciasCL(t.dataset.col, saiu.id);
      if (t.dataset.col === 'lanches') CL.montando = null;
      marcaSujoCL(); return redesenhaCL();
    }
    if (acao === 'del-cat') {
      const c = D.categorias[i];
      if (D.lanches.some((l) => l.cat === c.id)) { toast('Mova ou remova os lanches desta categoria primeiro.'); return; }
      D.categorias.splice(i, 1); marcaSujoCL(); return redesenhaCL();
    }
    if (acao === 'del-ing') {
      const g = D.ingredientes[i], uso = usoIngCL(g.id);
      if (uso) { toast(g.nome + ' está em ' + uso + (uso === 1 ? ' lugar' : ' lugares') + ' (lanches ou adicionais). Tire de lá primeiro.'); return; }
      D.ingredientes.splice(i, 1); marcaSujoCL(); return redesenhaCL();
    }
    if (acao === 'cor-padrao') { delete D.ingredientes[i].cor; marcaSujoCL(); return redesenhaCL(); }
    if (acao === 'mover') {
      const [o, k] = caminhoCL(t.dataset.col); const arr = o[k]; const j = i + +t.dataset.d;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]]; marcaSujoCL(); return redesenhaCL();
    }
    if (acao === 'montar') {
      CL.montando = CL.montando === i ? null : i;
      await paginaCardapioLanches();
      const v = $('.cl-comp'); if (v) v.scrollIntoView({ behavior: REDUZ ? 'auto' : 'smooth', block: 'start' });
      return;
    }
    if (acao === 'montar-fechar') { CL.montando = null; return redesenhaCL(); }
    if (acao === 'tira-foto') { delete D[t.dataset.col][i].foto; marcaSujoCL(); return redesenhaCL(); }
  });

  const aplica = (t, redesenha) => {
    if (t.dataset.lista) {
      const [o, k] = caminhoCL(t.dataset.lista);
      const v = t.dataset.numval ? +t.value : t.value;
      const atual = Array.isArray(o[k]) ? o[k] : [];
      o[k] = t.checked ? atual.concat([v]) : atual.filter((x) => x !== v);
      marcaSujoCL();
      if (/^lanches\.\d+\.adicionais$/.test(t.dataset.lista)) desenhaPreviaCL(false);
      return;
    }
    if (t.dataset.todosAds != null) {
      const l = RASC_L.lanches[+t.dataset.todosAds];
      if (t.checked) delete l.adicionais; else l.adicionais = RASC_L.adicionais.map((a) => a.id);
      marcaSujoCL(); return redesenhaCL();
    }
    if (!t.dataset.bind) return;
    const [o, k] = caminhoCL(t.dataset.bind);
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.num) v = t.value === '' ? null : +t.value;
    if (k === 'max' && v != null) v = Math.max(1, Math.round(v));
    if (k === 'ing' && v === '') { delete o.ing; } else o[k] = v;
    // o pão e os ingredientes mudam o desenho na hora; o resto só precisa da prévia quando o compositor está aberto
    marcaSujoCL();
    if (/^lanches\.\d+\./.test(t.dataset.bind)) desenhaPreviaCL(false);
    if (redesenha) redesenhaCL();
  };
  box.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'clBusca') { CL.busca = t.value; const pos = t.selectionStart; paginaCardapioLanches().then(() => { const n = $('#clBusca'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); return; }
    if (t.type === 'checkbox' || t.tagName === 'SELECT' || t.type === 'color') return;
    aplica(t, false);
  });
  box.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'clFiltroCat') { CL.filtroCat = t.value; return redesenhaCL(); }
    if (t.dataset.foto != null) {
      const col = t.dataset.foto, i = +t.dataset.i, f = t.files[0];
      if (!f) return;
      try {
        toast('Enviando a foto…');
        const r = await api('POST', '/api/cardapio/fotos', await reduzFotoCL(f));
        RASC_L[col][i].foto = r.url;
        marcaSujoCL(); redesenhaCL(); toast('Foto pronta. Publique para aparecer no site.');
      } catch (er) { toast(er.message); }
      return;
    }
    if (t.type === 'checkbox' || t.tagName === 'SELECT' || t.type === 'color') aplica(t, true); // muda o que aparece (desenho, campos, selos)
  });
}
