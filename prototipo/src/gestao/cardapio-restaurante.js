/* Gestão — Cardápio do RESTAURANTE (lanchonete, marmitaria, prato do dia, porções, açaí): produtos com foto ou
   ilustração, tamanhos (variações), grupos de opções (biblioteca: cada grupo com mínimo, máximo, quantas vezes a mesma
   opção entra e o preço de cada opção; o produto marca quais grupos usa), categorias (com dias da semana e "destaque",
   que vira a seção de combos do site), promoções por valor, entrega, horários e os ajustes do pedido. Só administradores.
   Mesmo funcionamento dos outros editores (cardapio.js, cardapio-lanches.js): tudo num rascunho guardado neste
   navegador; "Publicar" grava uma versão nova (PUT /api/cardapio), o servidor confere com cardapio-restaurante.js e
   recusa com 409 se outra pessoa publicou no meio do caminho. Formato: topo de cardapio-restaurante.js (raiz).
   Contrato: concatenado no mesmo escopo dos outros arquivos da gestão; PAGINAS.cardapio chama
   paginaCardapioRestaurante() quando EMPRESA.tipo é "restaurante". Nomes com CR/cr para não colidir com os outros. */

const RASC_R = {};
const CR = { carregado: false, versao: 0, por: '', em: null, publicado: null, sujo: false, aba: 'produtos', busca: '', filtroCat: 'todas', abertos: new Set(), publicando: false, problemas: [], conflito: null, rascunhoVelho: null, versoes: null, outroTipo: false };
const ABAS_CR = [['produtos', 'Produtos'], ['grupos', 'Grupos de opções'], ['categorias', 'Categorias'], ['promocoes', 'Promoções'], ['entrega', 'Entrega'], ['horarios', 'Horários'], ['site', 'Ajustes do pedido'], ['historico', 'Publicações']];
const DIAS_CR = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const DIAS_CR_C = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const CHAVE_RASC_R = 'cardapio-restaurante-rascunho';
const ILUSTRAS_CR = [['', 'Automática (pelo nome)'], ['prato', 'Prato feito'], ['marmita', 'Marmita'], ['combo', 'Combo'], ['lanche', 'Lanche'], ['porcao', 'Porção'], ['salgado', 'Salgado'], ['pastel', 'Pastel'], ['acai', 'Açaí'], ['salada', 'Salada'], ['caldo', 'Caldo ou sopa'], ['sobremesa', 'Sobremesa'], ['suco', 'Suco'], ['refri', 'Refrigerante'], ['agua', 'Água'], ['cafe', 'Café']];

/* ---------- miniatura: a foto ou a mesma ilustração do site (src/restaurante/ilustra.js, posta pelo build) ---------- */
const urlsIlCR = new Map();
function miniCR(p) {
  if (p.foto) return p.foto;
  if (!window.PPIlustra) return '';
  const cat = (RASC_R.categorias || []).find((c) => c.id === p.cat);
  const t = PPIlustra.tipoDe(p, cat && cat.nome), k = t + '|' + p.nome;
  if (!urlsIlCR.has(k)) urlsIlCR.set(k, URL.createObjectURL(new Blob([PPIlustra.doProduto(p, RASC_R).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')], { type: 'image/svg+xml' })));
  return urlsIlCR.get(k);
}

/* ---------- carregar, rascunho guardado, publicar ---------- */
const copiaCR = (o) => JSON.parse(JSON.stringify(o));
function completaCR(d) {
  ['categorias', 'grupos', 'produtos', 'promocoes', 'horarios'].forEach((k) => { if (!Array.isArray(d[k])) d[k] = []; });
  d.config = d.config || {};
  d.entrega = d.entrega || {};
  if (!Array.isArray(d.entrega.faixas)) d.entrega.faixas = [];
  if (!Array.isArray(d.entrega.bairros)) d.entrega.bairros = [];
  [0, 1, 2, 3, 4, 5, 6].forEach((dia) => { if (!d.horarios.some((h) => h.dia === dia)) d.horarios.push({ dia, aberto: false, abre: '11:00', fecha: '22:00' }); });
  return d;
}
function poeRascunhoCR(d) { Object.keys(RASC_R).forEach((k) => delete RASC_R[k]); Object.assign(RASC_R, completaCR(copiaCR(d))); }
async function carregaCardapioCR() {
  const j = await api('GET', '/api/cardapio');
  CR.outroTipo = !j.dados || j.dados.tipo !== 'restaurante';
  CR.versao = j.versao; CR.por = j.por || ''; CR.em = j.em; CR.publicado = j.dados || {};
  poeRascunhoCR(CR.outroTipo ? {} : CR.publicado); CR.sujo = false; CR.carregado = true; CR.problemas = []; CR.conflito = null; CR.rascunhoVelho = null;
  const r = pref.get(CHAVE_RASC_R, null);
  if (r && r.dados) {
    if (r.versao === CR.versao) { poeRascunhoCR(r.dados); CR.sujo = true; toast('Suas alterações ainda não publicadas foram recuperadas.'); }
    else CR.rascunhoVelho = r;
  }
}
let guardaTR = null;
function guardaRascunhoCR() { clearTimeout(guardaTR); guardaTR = setTimeout(() => pref.set(CHAVE_RASC_R, { versao: CR.versao, dados: RASC_R, em: new Date().toISOString() }), 400); }
function esqueceRascunhoCR() { clearTimeout(guardaTR); pref.set(CHAVE_RASC_R, null); }
function marcaSujoCR() {
  if (!CR.sujo) { CR.sujo = true; desenhaBarraCR(); }
  CR.problemas = [];
  guardaRascunhoCR();
}
window.addEventListener('beforeunload', (e) => { if (CR.sujo) { e.preventDefault(); e.returnValue = ''; } });

// antes de publicar: produto com tamanhos fica com o preço do menor (é o "a partir de" do cartão)
function arrumaCR() {
  RASC_R.tipo = 'restaurante';
  RASC_R.produtos.forEach((p) => {
    if (Array.isArray(p.variacoes) && !p.variacoes.length) delete p.variacoes;
    const vs = (p.variacoes || []).filter((v) => v && typeof v.preco === 'number');
    if (vs.length) p.preco = Math.min(...vs.map((v) => v.preco));
    if (Array.isArray(p.grupos) && !p.grupos.length) delete p.grupos;
    if (Array.isArray(p.dias) && !p.dias.length) delete p.dias;
  });
  RASC_R.categorias.forEach((c) => { if (Array.isArray(c.dias) && !c.dias.length) delete c.dias; });
}
async function publicaCR(forcar) {
  CR.publicando = true; desenhaBarraCR();
  try {
    arrumaCR();
    const r = await api('PUT', '/api/cardapio', { versao: forcar ? CR.conflito.versao : CR.versao, dados: RASC_R });
    CR.versao = r.versao; CR.por = r.por; CR.em = r.em; CR.publicado = copiaCR(RASC_R);
    CR.sujo = false; CR.problemas = []; CR.conflito = null; CR.versoes = null; CR.outroTipo = false; esqueceRascunhoCR();
    toast('Publicado. O site já mostra a versão ' + r.versao + '.');
  } catch (e) {
    if (e.status === 409 && e.dados) CR.conflito = { versao: e.dados.versao, por: e.dados.por, em: e.dados.em };
    else if (e.status === 400 && e.dados && e.dados.problemas) CR.problemas = e.dados.problemas;
    else if (e.status === 401) { telaLogin('Sua sessão expirou. Entre de novo: suas alterações continuam guardadas neste navegador.'); return; }
    else toast('Não deu para publicar: ' + e.message);
  }
  CR.publicando = false;
  paginaCardapioRestaurante();
}

/* ---------- página ---------- */
async function paginaCardapioRestaurante() {
  const c = $('#conteudo');
  if (!document.getElementById('cr-css')) document.head.insertAdjacentHTML('beforeend', '<style id="cr-css">' +
    '.cr-det>td{background:var(--fundo-2,#f7f5f2);padding:14px 16px!important}.cr-det-corpo{display:grid;gap:12px}' +
    '.cr-grupos-prod{display:flex;flex-wrap:wrap;gap:6px 14px}.cr-grupo{margin-bottom:12px}.cr-grupo .tab-wrap{margin-top:8px}' +
    '.cr-cat{padding:8px 0;border-bottom:1px solid var(--linha,#e6e1da)}.cr-tab td{vertical-align:middle}' +
    '@media (max-width:700px){.cr-det>td{padding:10px!important}.cr-grupo .cd-linha{flex-wrap:wrap}}</style>');
  if (!E.usuario.admin) { c.innerHTML = '<div class="alerta">Só administradores editam o cardápio. Peça a quem cuida da loja.</div>'; return; }
  if (!CR.carregado) await carregaCardapioCR();
  CR.aba = ABAS_CR.some(([id]) => id === E.param) ? E.param : CR.aba;
  if (CR.aba === 'historico' && !CR.versoes) CR.versoes = (await api('GET', '/api/cardapio/versoes')).versoes;
  c.innerHTML = '<div class="cd cr" id="cr">' + htmlAvisosCR() +
    '<nav class="cfg-abas" aria-label="Partes do cardápio">' + ABAS_CR.map(([id, n]) => '<a href="#/cardapio/' + id + '"' + (id === CR.aba ? ' aria-current="page"' : '') + '>' + esc(n) + '</a>').join('') + '</nav>' +
    '<div class="cd-corpo">' + htmlAbaCR() + '</div><div class="cd-barra" id="crBarra"></div></div>';
  desenhaBarraCR();
  ligaCR($('#cr'));
  if (CR.aba === 'horarios') pref.set('passo-horarios', true);
  const atual = $('.cfg-abas [aria-current]', c);
  if (atual) { const nav = atual.parentElement; if (atual.offsetLeft + atual.offsetWidth > nav.scrollLeft + nav.clientWidth || atual.offsetLeft < nav.scrollLeft) nav.scrollLeft = atual.offsetLeft - 24; }
}
const redesenhaCR = () => { if (E.rota === 'cardapio') { const y = window.scrollY; paginaCardapioRestaurante().then(() => window.scrollTo(0, y)); } };

function desenhaBarraCR() {
  const b = $('#crBarra');
  const it = $('.nav-item[data-rota="cardapio"]');
  if (it) it.classList.toggle('pendente', CR.sujo);
  if (!b) return;
  const pub = CR.versao ? 'Publicado: versão ' + CR.versao + (CR.por ? ' por ' + esc(CR.por) : '') + (CR.em ? ', ' + esc(quando(CR.em)) : '') : 'Publicado: cardápio modelo da instalação (ainda sem publicações pela gestão)';
  b.classList.toggle('sujo', CR.sujo);
  b.innerHTML = '<div class="cd-estado" role="status">' + (CR.sujo ? '<b><i class="cd-ponto" aria-hidden="true"></i>Alterações não publicadas</b><span>O site continua com a versão anterior até você publicar.</span>' : '<b>Tudo publicado</b><span>' + pub + '</span>') + '</div>' +
    '<div class="cd-acoes"><a class="btn sm" href="/" target="_blank" rel="noopener">Ver o site ↗</a>' +
    (CR.sujo ? '<button type="button" class="btn sm" data-cr="descartar">Descartar</button>' : '') +
    '<button type="button" class="btn prim" data-cr="publicar"' + (!CR.sujo || CR.publicando ? ' disabled' : '') + '>' + (CR.publicando ? 'Publicando…' : 'Publicar no site') + '</button></div>';
}
function htmlAvisosCR() {
  let h = '';
  if (CR.outroTipo) h += '<div class="alerta cd-alerta"><b>O cardápio publicado não é de restaurante.</b> Comece pelo modelo (produtos, grupos de opções e combos de exemplo) ou monte do zero e publique: o site passa a usar este cardápio.<div class="linha-form"><button type="button" class="btn sm prim" data-cr="usar-modelo">Começar pelo modelo de restaurante</button></div></div>';
  if (CR.conflito) {
    const k = CR.conflito;
    h += '<div class="alerta cd-alerta"><b>' + esc(k.por || 'Outra pessoa') + ' publicou uma versão nova' + (k.em ? ' ' + esc(quando(k.em)) : '') + ' enquanto você editava.</b> Suas alterações continuam aqui. Publicar agora substitui o que foi publicado depois que você abriu esta tela.' +
      '<div class="linha-form"><button type="button" class="btn sm perigo" data-cr="publicar-mesmo">Publicar a minha mesmo assim</button><button type="button" class="btn sm" data-cr="carregar-nova">Carregar a versão nova (perde as minhas)</button></div></div>';
  }
  if (CR.problemas.length) h += '<div class="alerta cd-alerta"><b>Corrija antes de publicar:</b><ul>' + CR.problemas.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ul></div>';
  if (CR.rascunhoVelho) {
    h += '<div class="alerta cd-alerta"><b>Há alterações suas que não foram publicadas</b> (feitas ' + esc(quando(CR.rascunhoVelho.em)) + ' sobre a versão ' + CR.rascunhoVelho.versao + '). Depois disso o cardápio mudou para a versão ' + CR.versao + '.' +
      '<div class="linha-form"><button type="button" class="btn sm" data-cr="recuperar">Recuperar as minhas alterações</button><button type="button" class="btn sm" data-cr="esquecer">Descartar</button></div></div>';
  }
  return h;
}

/* ---------- campos ---------- */
const crInp = (path, val, attrs) => '<input class="campo" data-bind="' + path + '" value="' + esc(val == null ? '' : val) + '" ' + (attrs || '') + '>';
const crNum = (path, val, attrs) => crInp(path, val, 'type="number" inputmode="decimal" min="0" data-num="1" ' + (attrs || ''));
const crSw = (path, val, rot) => '<label class="cd-sw"><input type="checkbox" data-bind="' + path + '"' + (val ? ' checked' : '') + '><span aria-hidden="true"></span>' + (rot ? '<b>' + rot + '</b>' : '') + '</label>';
const crFld = (rot, campo, cls) => '<label class="fld' + (cls ? ' ' + cls : '') + '"><span>' + rot + '</span>' + campo + '</label>';
const crSel = (path, val, opcoes) => '<select class="campo" data-bind="' + path + '">' + opcoes.map(([v, n]) => '<option value="' + esc(v) + '"' + (String(val == null ? '' : val) === String(v) ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
const crRemover = (col, i, rot) => '<button type="button" class="btn sm perigo" data-cr="del" data-col="' + col + '" data-i="' + i + '">' + (rot || 'Remover') + '</button>';
const crAdd = (acao, rot, col) => '<button type="button" class="btn sm" data-cr="' + acao + '"' + (col ? ' data-col="' + col + '"' : '') + '>+ ' + rot + '</button>';
const crMarca = (path, lista, v, rot, numval) => '<label class="cd-marca"><input type="checkbox" data-lista="' + path + '"' + (numval ? ' data-numval="1"' : '') + ' value="' + esc(v) + '"' + ((lista || []).includes(v) ? ' checked' : '') + '><span>' + esc(rot) + '</span></label>';
const crMover = (col, i, n) => '<button type="button" class="btn sm quadrado" data-cr="mover" data-col="' + col + '" data-i="' + i + '" data-d="-1" aria-label="Subir"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="btn sm quadrado" data-cr="mover" data-col="' + col + '" data-i="' + i + '" data-d="1" aria-label="Descer"' + (i < n - 1 ? '' : ' disabled') + '>↓</button>';
const crFoto = (i, src, temFoto) => '<label class="cd-foto" title="' + (temFoto ? 'Trocar a foto' : 'Pôr foto (sem foto, o site usa a ilustração)') + '"><img src="' + esc(src) + '" alt="" loading="lazy"><input type="file" accept="image/*" data-foto="produtos" data-i="' + i + '" hidden></label>';
const maxKmCR = () => Math.max(0, ...(RASC_R.entrega.faixas || []).map((f) => +f.ateKm || 0));
const usoGrupoCR = (id) => RASC_R.produtos.filter((p) => (p.grupos || []).includes(id)).length;
const regraGrupoCR = (g) => { const min = +g.min || 0, max = +g.max || 1; return (min ? (min === max ? 'escolhe ' + min : 'escolhe de ' + min + ' a ' + max) + ' (obrigatório)' : 'escolhe até ' + max + ' (opcional)') + ((+g.maxOpcao || 1) > 1 ? ' · cada opção até ' + g.maxOpcao + 'x' : ''); };

function htmlAbaCR() {
  const a = CR.aba, D = RASC_R;
  if (a === 'produtos') {
    const q = semAcento(CR.busca);
    const lista = D.produtos.map((p, i) => [p, i]).filter(([p]) => (CR.filtroCat === 'todas' || p.cat === CR.filtroCat) && (!q || semAcento(p.nome + ' ' + (p.desc || '')).includes(q)));
    const opCats = D.categorias.map((c) => [c.id, c.nome]), salao = salaoNoCardapio();
    return '<section class="card"><div class="card-topo"><div><h3>Produtos</h3><p>' + D.produtos.length + ' cadastrados · "Opções" abre a descrição, os tamanhos, os grupos de opções, os dias da semana e a ilustração · "Esgotado" some do pedido só hoje · produto sem tamanho e sem grupo vai direto para o pedido com o +</p></div>' +
      '<div class="cd-topo-acoes">' + crAdd('add-produto', 'Novo produto') + '</div></div>' +
      '<div class="barra"><label class="busca">' + icone('busca') + '<input id="crBusca" placeholder="Buscar produto" value="' + esc(CR.busca) + '" aria-label="Buscar produto"></label>' +
      '<select class="campo" id="crFiltroCat" aria-label="Categoria"><option value="todas">Todas as categorias</option>' + D.categorias.map((c) => '<option value="' + esc(c.id) + '"' + (CR.filtroCat === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('') + '</select></div>' +
      '<div class="tab-wrap"><table class="tab cd-tab cr-tab"><thead><tr><th>Foto</th><th>Nome</th><th>Categoria</th><th class="n">Preço R$</th>' + (salao ? '<th>Onde aparece</th><th class="n">Preço no salão R$</th><th>Preparado no</th>' : '') + '<th>Novo</th><th>Esgotado</th><th>No cardápio</th><th></th></tr></thead><tbody>' +
      (lista.length ? lista.map(([p, i]) => {
        const b = 'produtos.' + i, aberto = CR.abertos.has(p.id), vs = (p.variacoes || []).length, gs = (p.grupos || []).length;
        const resumo = [vs ? vs + (vs === 1 ? ' tamanho' : ' tamanhos') : '', gs ? gs + (gs === 1 ? ' grupo' : ' grupos') : '', (p.dias || []).length ? 'só ' + p.dias.map((d) => DIAS_CR_C[d]).join(', ') : '', p.sugestao ? 'sugestão no carrinho' : ''].filter(Boolean).join(' · ');
        return '<tr' + (p.ativo === false ? ' class="cd-inativo"' : '') + '><td>' + crFoto(i, miniCR(p), !!p.foto) + '</td>' +
          '<td class="cd-larga">' + crInp(b + '.nome', p.nome, 'aria-label="Nome"') + '<small class="cl-ings">' + esc(resumo || 'sem opções: vai direto com o +') + '</small></td><td>' + crSel(b + '.cat', p.cat, opCats) + '</td>' +
          '<td>' + (vs ? '<span class="nota">pelos tamanhos</span>' : crNum(b + '.preco', p.preco, 'step="0.5" class="campo cd-preco" aria-label="Preço"')) + '</td>' +
          (salao ? '<td>' + crSel(b + '.canal', p.canal || 'todos', OPC_CANAL) + '</td><td>' + crNum(b + '.precoSalao', p.precoSalao, 'step="0.5" class="campo cd-preco" placeholder="o mesmo" aria-label="Preço no salão"') + '</td><td>' + crSel(b + '.setor', p.setor || 'cozinha', OPC_SETOR) + '</td>' : '') +
          '<td>' + crSw(b + '.novo', p.novo) + '</td><td>' + crSw(b + '.esgotado', p.esgotado) + '</td><td>' + crSw(b + '.ativo', p.ativo !== false) + '</td>' +
          '<td class="cd-acoes-l"><button type="button" class="btn sm' + (aberto ? ' prim' : '') + '" data-cr="abrir" data-id="' + esc(p.id) + '" aria-expanded="' + aberto + '">Opções</button>' + crMover('produtos', i, D.produtos.length) + (p.foto ? '<button type="button" class="btn sm" data-cr="tira-foto" data-i="' + i + '">Sem foto</button>' : '') + crRemover('produtos', i) + '</td></tr>' +
          (aberto ? '<tr class="cr-det"><td colspan="' + (salao ? 11 : 8) + '">' + htmlDetalheProdutoCR(p, i) + '</td></tr>' : '');
      }).join('') : '<tr><td colspan="11" class="nota">Nenhum produto com esse filtro.</td></tr>') +
      '</tbody></table></div></section>';
  }
  if (a === 'grupos') {
    return '<section class="card"><div class="card-topo"><div><h3>Grupos de opções</h3><p>Cada grupo é uma pergunta que o site faz ao cliente: "Escolha a proteína" (mínimo 1, máximo 1: botões redondos), "Acompanhamentos" (de 2 a 4), "Adicionais" (mínimo 0: opcional). O preço da opção soma no item (0 = sem custo). O mesmo grupo serve para vários produtos: marque em Produtos → Opções.</p></div>' + crAdd('add-grupo', 'Novo grupo') + '</div></section>' +
      D.grupos.map((g, i) => {
        const b = 'grupos.' + i, uso = usoGrupoCR(g.id), ops = g.opcoes || [];
        return '<section class="card cd-promo cr-grupo" id="grupo-' + esc(g.id) + '"><div class="cd-linha">' + crFld('Nome (a pergunta para o cliente)', crInp(b + '.nome', g.nome), 'cd-cresce') +
          crFld('Mínimo', crNum(b + '.min', g.min, 'min="0" max="30" step="1"'), 'cd-curto') + crFld('Máximo', crNum(b + '.max', g.max, 'min="1" max="30" step="1"'), 'cd-curto') + crFld('Cada opção até', crNum(b + '.maxOpcao', g.maxOpcao || 1, 'min="1" max="10" step="1"'), 'cd-curto') +
          '<div class="cd-acoes-l">' + crMover('grupos', i, D.grupos.length) + '<button type="button" class="btn sm perigo" data-cr="del-grupo" data-i="' + i + '">Remover</button></div></div>' +
          '<p class="nota">O cliente ' + esc(regraGrupoCR(g)) + ' · usado em ' + (uso ? uso + (uso === 1 ? ' produto' : ' produtos') : 'nenhum produto') + '</p>' +
          '<div class="tab-wrap"><table class="tab cd-tab"><thead><tr><th>Opção</th><th>Descrição (opcional)</th><th class="n">Preço R$</th><th>Esgotada</th><th>No cardápio</th><th></th></tr></thead><tbody>' +
          ops.map((o, k) => '<tr' + (o.ativo === false ? ' class="cd-inativo"' : '') + '><td class="cd-larga">' + crInp(b + '.opcoes.' + k + '.nome', o.nome, 'aria-label="Nome da opção"') + '</td><td class="cd-larga">' + crInp(b + '.opcoes.' + k + '.desc', o.desc, 'aria-label="Descrição"') + '</td>' +
            '<td>' + crNum(b + '.opcoes.' + k + '.preco', o.preco, 'step="0.5" class="campo cd-preco" aria-label="Preço da opção"') + '</td><td>' + crSw(b + '.opcoes.' + k + '.esgotado', o.esgotado) + '</td><td>' + crSw(b + '.opcoes.' + k + '.ativo', o.ativo !== false) + '</td>' +
            '<td class="cd-acoes-l">' + crMover(b + '.opcoes', k, ops.length) + crRemover(b + '.opcoes', k) + '</td></tr>').join('') +
          '</tbody></table></div><div class="linha-form">' + crAdd('add', 'Nova opção', b + '.opcoes') + '</div></section>';
      }).join('');
  }
  if (a === 'categorias') {
    return '<section class="card"><div class="card-topo"><div><h3>Categorias</h3><p>A ordem aqui é a ordem do cardápio no site. "Destaque" põe os produtos dela também na seção de combos do topo. Dias marcados: a categoria inteira só aparece nesses dias (ex.: prato do dia, feijoada de quarta e sábado).</p></div>' + crAdd('add', 'Nova categoria', 'categorias') + '</div><div class="cd-lista">' +
      D.categorias.map((c, i) => '<div class="cd-linha cr-cat">' + crFld('Nome', crInp('categorias.' + i + '.nome', c.nome), 'cd-cresce') + crFld('Descrição (opcional)', crInp('categorias.' + i + '.desc', c.desc), 'cd-cresce') + crSw('categorias.' + i + '.destaque', c.destaque, 'Destaque') +
        '<div class="cd-multi cd-dias">' + DIAS_CR_C.map((dn, d) => crMarca('categorias.' + i + '.dias', c.dias, d, dn, true)).join('') + '</div>' +
        '<span class="nota">' + D.produtos.filter((p) => p.cat === c.id).length + ' produtos</span><div class="cd-acoes-l">' + crMover('categorias', i, D.categorias.length) + '<button type="button" class="btn sm perigo" data-cr="del-cat" data-i="' + i + '">Remover</button></div></div>').join('') + '</div></section>';
  }
  if (a === 'promocoes') return htmlPromosCR();
  if (a === 'entrega') {
    const e = D.entrega, c = D.config;
    return '<div class="ajustes"><section class="card"><div class="card-topo"><div><h3>Taxa por distância</h3><p>Distância de carro até a loja. Acima da última faixa o site não aceita entrega (o cliente pode retirar).</p></div>' + crAdd('add', 'Nova faixa', 'entrega.faixas') + '</div><div class="cd-lista">' +
      e.faixas.map((f, i) => '<div class="cd-linha">' + crFld('Até (km)', crNum('entrega.faixas.' + i + '.ateKm', f.ateKm, 'step="0.5"'), 'cd-curto') + crFld('Taxa R$', crNum('entrega.faixas.' + i + '.taxa', f.taxa, 'step="0.5"'), 'cd-curto') + '<div class="cd-acoes-l">' + crRemover('entrega.faixas', i) + '</div></div>').join('') + '</div></section>' +
      '<section class="card"><h3>Tempos que o site mostra</h3><div class="fld-duplo">' + crFld('Entrega', crInp('config.tempoEntrega', c.tempoEntrega, 'placeholder="40 a 60 min"')) + crFld('Retirada', crInp('config.tempoRetirada', c.tempoRetirada, 'placeholder="15 a 25 min"')) + '</div></section></div>' +
      '<section class="card"><h3>Endereço da loja</h3><p class="nota">Ponto de partida do cálculo da distância. O servidor acha o ponto exato pelo número na base do IBGE; latitude e longitude só servem se ele não achar.</p><div class="cd-linha">' + crFld('Endereço', crInp('config.endereco', c.endereco), 'cd-cresce') + crFld('CEP', crInp('config.cepLoja', c.cepLoja, 'inputmode="numeric"'), 'cd-curto') + crFld('Latitude', crInp('config.lojaLat', c.lojaLat, 'data-num="1" inputmode="decimal"'), 'cd-curto') + crFld('Longitude', crInp('config.lojaLng', c.lojaLng, 'data-num="1" inputmode="decimal"'), 'cd-curto') + '</div></section>' +
      '<section class="card"><div class="card-topo"><div><h3>Regiões de reserva</h3><p>Só quando o cálculo automático falha: o cliente escolhe a região e a taxa vem da distância cadastrada.</p></div>' + crAdd('add', 'Nova região', 'entrega.bairros') + '</div><div class="cd-lista">' +
      e.bairros.map((b, i) => '<div class="cd-linha">' + crFld('Região ou bairro', crInp('entrega.bairros.' + i + '.nome', b.nome), 'cd-cresce') + crFld('Distância (km)', crNum('entrega.bairros.' + i + '.km', b.km, 'step="0.1"'), 'cd-curto') + '<div class="cd-acoes-l">' + crRemover('entrega.bairros', i) + '</div></div>').join('') + '</div></section>';
  }
  if (a === 'horarios') {
    return '<section class="card"><h3>Situação agora</h3><p class="nota">Para abrir ou fechar fora do horário (feriado, falta de gás...). Lembre de voltar para "Seguir o horário" depois.</p><div class="seg-ctrl cd-situacao" role="group" aria-label="Situação agora">' +
      [['auto', 'Seguir o horário'], ['aberto', 'Forçar aberto'], ['fechado', 'Forçar fechado']].map(([v, n]) => '<button type="button" data-cr="situacao" data-v="' + v + '" aria-pressed="' + ((D.config.statusManual || 'auto') === v) + '">' + n + '</button>').join('') + '</div></section>' +
      '<section class="card"><h3>Horário de funcionamento</h3><p class="nota">Fora do horário o site mostra "Fechado" e não envia pedidos. Fechar depois da meia-noite funciona (ex.: 18:00 às 01:00).</p><div class="cd-lista">' +
      [1, 2, 3, 4, 5, 6, 0].map((d) => { const i = D.horarios.findIndex((h) => h.dia === d); const h = D.horarios[i]; return '<div class="cd-linha cd-dia' + (h.aberto ? '' : ' fechado') + '"><b class="cd-dia-nome">' + DIAS_CR[d] + '</b>' + crSw('horarios.' + i + '.aberto', h.aberto, h.aberto ? 'Aberto' : 'Fechado') + crFld('Abre', '<input type="time" class="campo" data-bind="horarios.' + i + '.abre" value="' + esc(h.abre) + '"' + (h.aberto ? '' : ' disabled') + '>', 'cd-curto') + crFld('Fecha', '<input type="time" class="campo" data-bind="horarios.' + i + '.fecha" value="' + esc(h.fecha) + '"' + (h.aberto ? '' : ' disabled') + '>', 'cd-curto') + '</div>'; }).join('') + '</div></section>';
  }
  if (a === 'site') {
    const c = D.config;
    return '<div class="alerta">O <b>WhatsApp que recebe os pedidos</b>, o telefone, o Instagram, o <b>modo teste</b> e a <b>marca</b> (logo, cores, frase, história e perguntas frequentes) ficam em <a class="link forte" href="#/configuracoes/loja">Configurações</a> e valem na hora, sem publicar o cardápio.</div>' +
      '<div class="ajustes"><section class="card"><h3>Pedidos</h3><div class="fld-duplo">' + crFld('Pedido mínimo R$', crNum('config.pedidoMinimo', c.pedidoMinimo, 'step="1"')) + '</div></section>' +
      '<section class="card"><h3>Nome no cardápio</h3><div class="fld-duplo">' + crFld('Nome da loja', crInp('config.nome', c.nome)) + '</div><p class="nota">Usado na mensagem do WhatsApp e no site quando a marca não define outro nome.</p></section></div>';
  }
  if (a === 'historico') {
    const vs = CR.versoes || [];
    return '<section class="card"><div class="card-topo"><div><h3>Publicações</h3><p>Cada publicação guarda o cardápio inteiro. Voltar a uma versão publica uma cópia dela como versão nova (nada se perde).</p></div></div>' +
      (vs.length ? '<div class="tab-wrap"><table class="tab"><thead><tr><th>Versão</th><th>Quando</th><th>Quem</th><th>Nota</th><th></th></tr></thead><tbody>' +
        vs.map((v) => '<tr><td><b>' + v.versao + '</b>' + (v.versao === CR.versao ? ' <span class="chip estatico">no site</span>' : '') + '</td><td>' + esc(quando(v.em)) + '</td><td>' + esc(v.por) + '</td><td>' + esc(v.nota || '') + '</td><td>' + (v.versao === CR.versao ? '' : '<button type="button" class="btn sm" data-cr="restaurar" data-v="' + v.versao + '">Voltar para esta</button>') + '</td></tr>').join('') +
        '</tbody></table></div>' : '<p class="nota">Ainda não há publicações pela gestão: o site usa o cardápio modelo da instalação.</p>') + '</section>';
  }
  return '';
}

// "Opções" de um produto: descrição, ilustração, tamanhos, grupos, dias e sugestão
function htmlDetalheProdutoCR(p, i) {
  const D = RASC_R, b = 'produtos.' + i, vs = p.variacoes || [];
  let h = '<div class="cr-det-corpo"><div class="cd-linha">' + crFld('Descrição para o cliente', crInp(b + '.desc', p.desc), 'cd-cresce') + (p.foto ? '' : crFld('Ilustração (sem foto)', crSel(b + '.ilustra', p.ilustra || '', ILUSTRAS_CR))) + '</div>';
  h += '<div class="cd-blocos"><div class="cd-bloco"><h4>Tamanhos</h4><p class="nota">Ex.: Marmita P e G, 300 e 500 ml. Com tamanhos, o preço é o do tamanho escolhido (o site mostra "a partir de").</p>' +
    (vs.length ? '<div class="cd-lista">' + vs.map((v, k) => '<div class="cd-linha">' + crFld('Tamanho', crInp(b + '.variacoes.' + k + '.nome', v.nome), 'cd-cresce') + crFld('Preço R$', crNum(b + '.variacoes.' + k + '.preco', v.preco, 'step="0.5"'), 'cd-curto') + crSw(b + '.variacoes.' + k + '.esgotado', v.esgotado, 'Esgotado') + '<div class="cd-acoes-l">' + crMover(b + '.variacoes', k, vs.length) + crRemover(b + '.variacoes', k) + '</div></div>').join('') + '</div>' : '<p class="nota">Sem tamanhos: vale o preço da tabela.</p>') +
    '<div class="linha-form"><button type="button" class="btn sm" data-cr="add-var" data-i="' + i + '">+ Tamanho</button></div></div>';
  h += '<div class="cd-bloco"><h4>Grupos de opções</h4><p class="nota">O site pergunta na ordem da aba Grupos de opções.</p>' +
    (D.grupos.length ? '<div class="cd-multi cr-grupos-prod">' + D.grupos.map((g) => '<label class="cd-marca"><input type="checkbox" data-grupo-prod="' + i + '" value="' + esc(g.id) + '"' + ((p.grupos || []).includes(g.id) ? ' checked' : '') + '><span>' + esc(g.nome) + ' <small>(' + esc(regraGrupoCR(g)) + ')</small></span></label>').join('') + '</div>' : '<p class="nota">Cadastre os grupos na aba Grupos de opções.</p>') + '</div>';
  h += '<div class="cd-bloco"><h4>Quando aparece</h4><div class="cd-multi cd-dias">' + DIAS_CR_C.map((dn, d) => crMarca(b + '.dias', p.dias, d, dn, true)).join('') + '</div><span class="nota">Nenhum dia marcado = todos os dias (prato do dia: marque o dia dele)</span>' +
    '<div class="linha-form">' + crSw(b + '.sugestao', p.sugestao, 'Sugerir no carrinho') + '</div><span class="nota">Bebidas e sobremesas sem opções aparecem como "um toque e vai junto" no pedido.</span></div></div></div>';
  return h;
}

function htmlPromosCR() {
  const D = RASC_R;
  const tipos = [['desconto_pct', 'Desconto em %'], ['desconto_valor', 'Desconto em R$'], ['brinde', 'Brinde (produto grátis)'], ['frete_gratis', 'Frete grátis']];
  return '<section class="card"><div class="card-topo"><div><h3>Promoções</h3><p>Valem pelo valor do pedido: quando vale, o valor mínimo, o que o cliente ganha e as regras. Com cupom, só vale quem digitar o código no carrinho.</p></div>' + crAdd('add-promo', 'Nova promoção') + '</div></section>' +
    D.promocoes.map((p, i) => {
      const b = 'promocoes.' + i, q = p.quando || {}, r = p.recompensa || {}, rg = p.regras || {};
      return '<section class="card cd-promo' + (p.ativa ? '' : ' cd-inativo') + '"><div class="cd-linha">' + crFld('Nome', crInp(b + '.nome', p.nome), 'cd-cresce') + crSw(b + '.ativa', p.ativa, p.ativa ? 'Ativa' : 'Desligada') + '<div class="cd-acoes-l">' + crRemover('promocoes', i) + '</div></div>' +
        crFld('Descrição para o cliente', crInp(b + '.descricao', p.descricao)) +
        '<div class="cd-blocos"><div class="cd-bloco"><h4>1 · Quando vale</h4><div class="cd-multi cd-dias">' + DIAS_CR_C.map((dn, d) => crMarca(b + '.quando.dias', q.dias, d, dn, true)).join('') + '</div><span class="nota">Nenhum dia marcado = todos os dias</span>' +
        '<div class="cd-linha">' + crFld('Das', '<input type="time" class="campo" data-bind="' + b + '.quando.horaIni" value="' + esc(q.horaIni) + '">') + crFld('Até', '<input type="time" class="campo" data-bind="' + b + '.quando.horaFim" value="' + esc(q.horaFim) + '">') + '</div>' +
        '<div class="cd-linha">' + crFld('De', '<input type="date" class="campo" data-bind="' + b + '.quando.dataIni" value="' + esc(q.dataIni) + '">') + crFld('Até', '<input type="date" class="campo" data-bind="' + b + '.quando.dataFim" value="' + esc(q.dataFim) + '">') + '</div>' +
        '<div class="cd-linha">' + crFld('Canal', crSel(b + '.quando.canal', q.canal || 'todos', [['todos', 'Entrega e retirada'], ['entrega', 'Só entrega'], ['retirada', 'Só retirada']])) + crFld('Cupom (opcional)', crInp(b + '.quando.cupom', q.cupom)) + '</div></div>' +
        '<div class="cd-bloco"><h4>2 · O pedido precisa ter</h4>' + crFld('Valor mínimo em produtos R$', crNum(b + '.condicao.valorMin', (p.condicao || {}).valorMin, 'step="1"')) + '</div>' +
        '<div class="cd-bloco"><h4>3 · O cliente ganha</h4>' + crSel(b + '.recompensa.tipo', r.tipo, tipos) +
        (['desconto_pct', 'desconto_valor'].includes(r.tipo) ? crFld(r.tipo === 'desconto_pct' ? 'Percentual' : 'Valor R$', crNum(b + '.recompensa.valor', r.valor, 'step="0.5"')) : '') +
        (r.tipo === 'brinde' ? crFld('Produto de brinde', crSel(b + '.recompensa.itemId', r.itemId, [['', 'Escolha…']].concat(D.produtos.map((x) => [x.id, x.nome])))) : '') + '</div>' +
        '<div class="cd-bloco"><h4>4 · Regras</h4>' + crSw(b + '.regras.acumula', rg.acumula, 'Acumula com outras promoções') + crFld('Prioridade (1 = primeiro)', crNum(b + '.regras.prioridade', rg.prioridade, 'min="1" step="1"')) + '</div></div></section>';
    }).join('');
}

/* ---------- edição ---------- */
function caminhoCR(path) {
  const ks = path.split('.');
  let o = RASC_R;
  for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  return [o, ks[ks.length - 1]];
}
const idNovoCR = (pre) => pre + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function novoItemCR(col) {
  if (col === 'categorias') return { id: idNovoCR('cat'), nome: 'Nova categoria' };
  if (col === 'entrega.faixas') return { ateKm: maxKmCR() + 2, taxa: 0 };
  if (col === 'entrega.bairros') return { nome: 'Nova região', km: 1 };
  if (/^grupos\.\d+\.opcoes$/.test(col)) return { id: idNovoCR('op'), nome: 'Nova opção', preco: 0 };
  if (/^produtos\.\d+\.variacoes$/.test(col)) return { id: idNovoCR('t'), nome: 'Novo tamanho', preco: 0 };
  return null;
}
// tira de todo lugar um id que saiu (grupo dos produtos, produto dos brindes)
function limpaReferenciasCR(col, id) {
  const D = RASC_R;
  if (col === 'grupos') D.produtos.forEach((p) => { if (Array.isArray(p.grupos)) p.grupos = p.grupos.filter((x) => x !== id); });
  if (col === 'produtos') D.promocoes.forEach((p) => { if (p.recompensa && p.recompensa.itemId === id) p.recompensa.itemId = ''; });
}

function ligaCR(box) {
  box.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-cr]');
    if (!t || t.disabled) return;
    const acao = t.dataset.cr, i = +t.dataset.i, D = RASC_R;
    if (acao === 'publicar') return publicaCR(false);
    if (acao === 'publicar-mesmo') return publicaCR(true);
    if (acao === 'descartar') { if (!confirm('Descartar todas as alterações não publicadas?')) return; poeRascunhoCR(CR.outroTipo ? {} : CR.publicado); CR.sujo = false; CR.problemas = []; CR.conflito = null; esqueceRascunhoCR(); return redesenhaCR(); }
    if (acao === 'carregar-nova') { if (!confirm('Carregar a versão nova e perder as suas alterações?')) return; esqueceRascunhoCR(); CR.carregado = false; CR.versoes = null; return redesenhaCR(); }
    if (acao === 'recuperar') { poeRascunhoCR(CR.rascunhoVelho.dados); CR.rascunhoVelho = null; CR.sujo = true; guardaRascunhoCR(); return redesenhaCR(); }
    if (acao === 'esquecer') { CR.rascunhoVelho = null; esqueceRascunhoCR(); return redesenhaCR(); }
    if (acao === 'usar-modelo') {
      if (D.produtos.length && !confirm('Trocar o rascunho pelo cardápio modelo de restaurante?')) return;
      try {
        if (typeof MODELO_RESTAURANTE === 'undefined') throw new Error('modelo indisponível nesta versão');
        const m = JSON.parse(JSON.stringify(MODELO_RESTAURANTE));
        const cfg = Object.assign({}, m.config || {}, D.config || {}); // o que a loja já tem (nome, endereço) fica
        poeRascunhoCR(Object.assign(m, { config: cfg })); marcaSujoCR(); toast('Modelo carregado. Ajuste os preços e publique.');
      } catch (er) { toast('Não deu para carregar o modelo: ' + er.message); }
      return redesenhaCR();
    }
    if (acao === 'restaurar') {
      if (CR.sujo) { toast('Publique ou descarte suas alterações antes de voltar a uma versão.'); return; }
      if (!confirm('Publicar de novo a versão ' + t.dataset.v + '? O site passa a mostrar o cardápio dela.')) return;
      t.disabled = true;
      try { await api('POST', '/api/cardapio/restaurar', { versao: +t.dataset.v, base: CR.versao }); CR.carregado = false; CR.versoes = null; toast('Pronto: o site voltou para o cardápio da versão ' + t.dataset.v + '.'); }
      catch (er) { toast(er.message); if (er.status === 409) { CR.carregado = false; CR.versoes = null; } }
      return redesenhaCR();
    }
    if (acao === 'situacao') { D.config.statusManual = t.dataset.v; marcaSujoCR(); return redesenhaCR(); }
    if (acao === 'abrir') { const id = t.dataset.id; if (CR.abertos.has(id)) CR.abertos.delete(id); else CR.abertos.add(id); return redesenhaCR(); }
    if (acao === 'add-produto') {
      const cat0 = CR.filtroCat !== 'todas' ? CR.filtroCat : (D.categorias[0] || {}).id;
      if (!cat0) { toast('Crie uma categoria primeiro (aba Categorias).'); return; }
      const novo = { id: idNovoCR('p'), nome: 'Novo produto', cat: cat0, desc: '', preco: 0 };
      D.produtos.unshift(novo); CR.busca = ''; CR.abertos.add(novo.id); marcaSujoCR();
      await paginaCardapioRestaurante();
      const c = $('[data-bind="produtos.0.nome"]'); if (c) { c.focus(); c.select(); }
      return;
    }
    if (acao === 'add-grupo') {
      D.grupos.push({ id: idNovoCR('g'), nome: 'Novo grupo', min: 0, max: 1, opcoes: [{ id: idNovoCR('op'), nome: 'Opção 1', preco: 0 }] });
      marcaSujoCR(); await paginaCardapioRestaurante();
      const c = $('[data-bind="grupos.' + (D.grupos.length - 1) + '.nome"]'); if (c) { c.scrollIntoView({ block: 'center' }); c.focus(); c.select(); }
      return;
    }
    if (acao === 'add-var') {
      const p = D.produtos[i];
      p.variacoes = p.variacoes || [];
      p.variacoes.push({ id: idNovoCR('t'), nome: p.variacoes.length ? 'Grande' : 'Pequeno', preco: typeof p.preco === 'number' ? p.preco : 0 });
      marcaSujoCR(); return redesenhaCR();
    }
    if (acao === 'add-promo') {
      D.promocoes.unshift({ id: idNovoCR('promo'), nome: 'Nova promoção', descricao: '', ativa: false, quando: { dias: [], horaIni: '', horaFim: '', dataIni: '', dataFim: '', canal: 'todos', cupom: '' }, condicao: { tipo: 'valor', valorMin: 50 }, recompensa: { tipo: 'desconto_pct', valor: 10, itemId: '' }, regras: { acumula: false, prioridade: 5, maxPorPedido: 1 } });
      marcaSujoCR(); return redesenhaCR();
    }
    if (acao === 'add') { const [o, k] = caminhoCR(t.dataset.col); o[k] = o[k] || []; o[k].push(novoItemCR(t.dataset.col)); marcaSujoCR(); return redesenhaCR(); }
    if (acao === 'del') {
      if (t.dataset.confirma !== '1') { t.dataset.confirma = '1'; const txt0 = t.textContent; t.textContent = 'Confirmar?'; setTimeout(() => { if (t.isConnected) { t.dataset.confirma = ''; t.textContent = txt0; } }, 3000); return; }
      const [o, k] = caminhoCR(t.dataset.col);
      if (/\.opcoes$/.test(t.dataset.col) && o[k].length <= 1) { toast('O grupo precisa de pelo menos uma opção. Para tirar o grupo, use Remover no grupo.'); return; }
      const saiu = o[k].splice(i, 1)[0];
      if (saiu && saiu.id && ['produtos', 'grupos'].includes(t.dataset.col)) limpaReferenciasCR(t.dataset.col, saiu.id);
      marcaSujoCR(); return redesenhaCR();
    }
    if (acao === 'del-grupo') {
      const g = D.grupos[i], uso = usoGrupoCR(g.id);
      if (uso && !confirm('"' + g.nome + '" está em ' + uso + (uso === 1 ? ' produto' : ' produtos') + '. Remover o grupo tira dele(s) também. Continuar?')) return;
      D.grupos.splice(i, 1); limpaReferenciasCR('grupos', g.id); marcaSujoCR(); return redesenhaCR();
    }
    if (acao === 'del-cat') {
      const c = D.categorias[i];
      if (D.produtos.some((p) => p.cat === c.id)) { toast('Mova ou remova os produtos desta categoria primeiro.'); return; }
      D.categorias.splice(i, 1); marcaSujoCR(); return redesenhaCR();
    }
    if (acao === 'mover') {
      const [o, k] = caminhoCR(t.dataset.col); const arr = o[k]; const j = i + +t.dataset.d;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      if (t.dataset.col === 'grupos') D.produtos.forEach((p) => { if (Array.isArray(p.grupos)) p.grupos = D.grupos.map((g) => g.id).filter((id) => p.grupos.includes(id)); });
      marcaSujoCR(); return redesenhaCR();
    }
    if (acao === 'tira-foto') { delete D.produtos[i].foto; marcaSujoCR(); return redesenhaCR(); }
  });

  const aplica = (t, redesenha) => {
    if (t.dataset.grupoProd != null) {
      const p = RASC_R.produtos[+t.dataset.grupoProd], marcados = new Set(p.grupos || []);
      if (t.checked) marcados.add(t.value); else marcados.delete(t.value);
      p.grupos = RASC_R.grupos.map((g) => g.id).filter((id) => marcados.has(id));
      marcaSujoCR(); return redesenhaCR();
    }
    if (t.dataset.lista) {
      const [o, k] = caminhoCR(t.dataset.lista);
      const v = t.dataset.numval ? +t.value : t.value;
      const atual = Array.isArray(o[k]) ? o[k] : [];
      o[k] = t.checked ? atual.concat([v]).sort((a, b) => a - b) : atual.filter((x) => x !== v);
      marcaSujoCR();
      return;
    }
    if (!t.dataset.bind) return;
    const [o, k] = caminhoCR(t.dataset.bind);
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.num) v = t.value === '' ? null : +t.value;
    if (['min', 'max', 'maxOpcao'].includes(k) && v != null) v = Math.max(k === 'min' ? 0 : 1, Math.round(v));
    if (k === 'ilustra' && !v) delete o.ilustra; else if (k === 'maxOpcao' && v === 1) delete o.maxOpcao; else o[k] = v;
    marcaSujoCR();
    if (redesenha) redesenhaCR();
  };
  box.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'crBusca') { CR.busca = t.value; const pos = t.selectionStart; paginaCardapioRestaurante().then(() => { const n = $('#crBusca'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); return; }
    if (t.type === 'checkbox' || t.tagName === 'SELECT') return;
    aplica(t, false);
  });
  box.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'crFiltroCat') { CR.filtroCat = t.value; return redesenhaCR(); }
    if (t.dataset.foto != null) {
      const i = +t.dataset.i, f = t.files[0];
      if (!f) return;
      try {
        toast('Enviando a foto…');
        const r = await api('POST', '/api/cardapio/fotos', await reduzFotoCL(f)); // a mesma redução do editor da hamburgueria
        RASC_R.produtos[i].foto = r.url;
        marcaSujoCR(); redesenhaCR(); toast('Foto pronta. Publique para aparecer no site.');
      } catch (er) { toast(er.message); }
      return;
    }
    if (t.type === 'checkbox' || t.tagName === 'SELECT') aplica(t, true);
    else if (/\.(min|max|maxOpcao)$/.test(t.dataset.bind || '')) redesenhaCR(); // o texto da regra do grupo acompanha
  });
}
