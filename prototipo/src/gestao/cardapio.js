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
const ABAS_CD = [['sabores', 'Sabores'], ['categorias', 'Categorias'], ['bordas', 'Bordas e massas'], ['adicionais', 'Bebidas e acompanhamentos'], ['promocoes', 'Promoções'], ['entrega', 'Entrega'], ['horarios', 'Horários'], ['site', 'Pedidos e marca'], ['historico', 'Histórico']];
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

/* ---------- peças do cardápio visual (usadas também pelo editor de lanches, cardapio-lanches.js) ----------
   ordenavel: arrastar para ordenar (mouse, dedo e teclado); precoReajustado e painelReajuste: reajuste em massa com
   prévia; htmlCartaoSite: a prévia de como o item aparece no cardápio do site. */
const VISTA_CD = { atual: pref.get('cardapio-vista', 'cartoes') }; // 'cartoes' (padrão) ou 'planilha'
const ICO_ALCA = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';
// troca os itens de uma categoria de lugar no array sem mexer nos das outras (a ordem do array é a ordem do site)
function reordenaPorIds(arr, ids) {
  const pos = ids.map((id) => arr.findIndex((x) => x.id === id));
  if (pos.some((p) => p < 0)) return false;
  const itens = pos.map((p) => arr[p]);
  pos.slice().sort((a, b) => a - b).forEach((p, k) => { arr[p] = itens[k]; });
  return true;
}
/* Arrastar para ordenar dentro de uma grade (uma categoria). O cartão segue o dedo; os outros abrem espaço com FLIP
   (só transform). Pela alça também dá com o teclado: setas mudam o item de lugar. op: { item, alca, aoSoltar(els, el),
   anuncia(el, posicao, total) } */
function ordenavel(grade, op) {
  let arr = null, rolaRaf = 0;
  const irmaos = (el) => $$(op.item, el.parentElement);
  const flip = (els, antes) => { if (REDUZ) return; els.forEach((x) => { const a = antes.get(x); if (!a) return; const dx = a.x - x.offsetLeft, dy = a.y - x.offsetTop; if (dx || dy) x.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' }); }); };
  const posicoes = (els) => new Map(els.map((x) => [x, { x: x.offsetLeft, y: x.offsetTop }]));
  const segue = () => { const g = grade.getBoundingClientRect(); arr.el.style.transform = 'translate(' + (arr.x - arr.dx - g.left - arr.el.offsetLeft).toFixed(1) + 'px,' + (arr.y - arr.dy - g.top - arr.el.offsetTop).toFixed(1) + 'px) scale(1.04) rotate(-1.2deg)'; };
  function troca() {
    const el = arr.el, g = grade.getBoundingClientRect();
    const cx = arr.x - arr.dx - g.left + el.offsetWidth / 2, cy = arr.y - arr.dy - g.top + el.offsetHeight / 2;
    const todos = irmaos(el);
    const alvo = todos.find((x) => x !== el && cx >= x.offsetLeft && cx <= x.offsetLeft + x.offsetWidth && cy >= x.offsetTop && cy <= x.offsetTop + x.offsetHeight);
    if (!alvo) return;
    const antes = posicoes(todos);
    if (todos.indexOf(alvo) > todos.indexOf(el)) alvo.after(el); else alvo.before(el);
    flip(todos.filter((x) => x !== el), antes);
    segue();
  }
  function rola() { // perto da borda da tela, a página rola sozinha
    if (!arr) return;
    const v = arr.y < 90 ? -Math.ceil((90 - arr.y) / 6) : arr.y > innerHeight - 90 ? Math.ceil((arr.y - innerHeight + 90) / 6) : 0;
    if (v) { window.scrollBy(0, v); segue(); troca(); }
    rolaRaf = requestAnimationFrame(rola);
  }
  grade.addEventListener('pointerdown', (e) => {
    const h = e.target.closest(op.alca);
    if (!h || e.button > 0) return;
    const el = h.closest(op.item);
    if (!el || el.parentElement !== grade) return;
    e.preventDefault();
    try { h.setPointerCapture(e.pointerId); } catch (er) { /* sem captura */ }
    const r = el.getBoundingClientRect();
    arr = { el, id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, inicio: irmaos(el).indexOf(el) };
    el.classList.add('arrastando'); grade.classList.add('ordenando');
    segue();
    rolaRaf = requestAnimationFrame(rola);
  });
  grade.addEventListener('pointermove', (e) => { if (!arr || e.pointerId !== arr.id) return; arr.x = e.clientX; arr.y = e.clientY; segue(); troca(); });
  const fim = (e) => {
    if (!arr || e.pointerId !== arr.id) return;
    const { el, inicio } = arr;
    cancelAnimationFrame(rolaRaf);
    const t = el.style.transform;
    el.style.transform = ''; el.classList.remove('arrastando'); grade.classList.remove('ordenando');
    if (t && !REDUZ) el.animate([{ transform: t }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
    arr = null;
    const todos = irmaos(el), agora = todos.indexOf(el);
    if (agora !== inicio) { op.aoSoltar(todos, el); if (op.anuncia) op.anuncia(el, agora + 1, todos.length); if (window.PPEfeitos) PPEfeitos.vibra(10); }
  };
  grade.addEventListener('pointerup', fim);
  grade.addEventListener('pointercancel', fim);
  grade.addEventListener('keydown', (e) => {
    const h = e.target.closest(op.alca);
    if (!h) return;
    const passo = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : 0;
    if (!passo) return;
    e.preventDefault();
    const el = h.closest(op.item), todos = irmaos(el), i = todos.indexOf(el), j = i + passo;
    if (j < 0 || j >= todos.length) return;
    const antes = posicoes(todos);
    if (passo > 0) todos[j].after(el); else todos[j].before(el);
    flip(todos, antes);
    h.focus();
    op.aoSoltar(irmaos(el), el);
    if (op.anuncia) op.anuncia(el, j + 1, todos.length);
  });
}
// reajuste: r = { dir: 1 | -1, modo: 'pct' | 'rs', valor, arred: '90' | '00' | '' }
function precoReajustado(v, r) {
  if (v == null || v === '' || !Number.isFinite(+v)) return v;
  let n = r.modo === 'pct' ? +v * (1 + (r.dir * (+r.valor || 0)) / 100) : +v + r.dir * (+r.valor || 0);
  if (r.arred === '90') n = Math.max(0.9, Math.round(n - 0.9) + 0.9);
  else if (r.arred === '00') n = Math.max(1, Math.round(n));
  return Math.max(0, Math.round(n * 100) / 100);
}
/* Painel de reajuste em massa (na gaveta lateral). cfg: { titulo, alvos: [[id, nome]], tamanhos: [[k, nome]] (opcional),
   linhas(alvo, tamanhos) → [{ nome, sub, precos: [{ rot, obj, k }] }], aoAplicar(n) }. Nada muda até "Aplicar": a
   prévia mostra cada preço antes e depois. */
function painelReajuste(cfg) {
  abreGaveta('reajuste', '');
  const g = $('#gaveta');
  g.classList.add('larga');
  const r = { dir: 1, modo: 'pct', valor: 10, arred: '90', alvo: cfg.alvos[0][0], tams: (cfg.tamanhos || []).map(([k]) => k) };
  const seg = (k, ops) => '<div class="seg-ctrl" role="group" data-rj="' + k + '">' + ops.map(([v, n]) => '<button type="button" data-v="' + v + '" aria-pressed="' + (String(r[k]) === String(v)) + '">' + n + '</button>').join('') + '</div>';
  g.innerHTML = '<header class="gav-topo"><div><span class="gav-cod">' + esc(cfg.titulo || 'Reajustar preços') + '</span></div><button type="button" class="fechar" data-acao="fechar-gaveta" aria-label="Fechar">×</button></header>' +
    '<div class="gav-corpo"><section class="bloco form rj"><h4>Reajuste</h4>' +
    '<label class="fld"><span>O que reajustar</span><select class="campo" data-rj-alvo>' + cfg.alvos.map(([v, n]) => '<option value="' + esc(v) + '">' + esc(n) + '</option>').join('') + '</select></label>' +
    (cfg.tamanhos ? '<div class="fld"><span>Tamanhos</span><div class="cd-multi">' + cfg.tamanhos.map(([k, n]) => '<label class="cd-marca"><input type="checkbox" data-rj-tam value="' + k + '" checked><span>' + esc(n) + '</span></label>').join('') + '</div></div>' : '') +
    '<div class="rj-linha">' + seg('dir', [[1, 'Aumentar'], [-1, 'Diminuir']]) + '<label class="rj-valor"><span class="sr">Quanto</span><input class="campo" type="number" inputmode="decimal" min="0" step="0.5" value="10" data-rj-valor></label>' + seg('modo', [['pct', '%'], ['rs', 'R$']]) + '</div>' +
    '<div class="fld"><span>Arredondar</span>' + seg('arred', [['90', 'Terminar em ,90'], ['00', 'Em ,00'], ['', 'Não arredondar']]) + '</div></section>' +
    '<section class="bloco rj-previa"><h4>Prévia</h4><p class="rj-resumo" id="rjResumo" aria-live="polite"></p><div class="tab-wrap rj-tab" id="rjTab"></div></section>' +
    '<div class="rj-acoes"><button type="button" class="btn prim grande" id="rjAplica">Aplicar ao rascunho</button><span class="nota">Os preços mudam aqui na gestão; o site muda quando você publicar.</span></div></div>';
  const calc = () => cfg.linhas(r.alvo, r.tams).map((l) => Object.assign(l, { novos: l.precos.map((p) => precoReajustado(p.obj[p.k], r)) }));
  const desenha = () => {
    const ls = calc();
    let n = 0, soma = 0;
    ls.forEach((l) => l.precos.forEach((p, k) => { const a = p.obj[p.k], b = l.novos[k]; if (a != null && a !== '' && b !== +a) { n++; soma += b - a; } }));
    $('#rjResumo').innerHTML = !ls.length ? 'Nada nesse grupo.' : n ? '<b>' + n + ' preço' + (n > 1 ? 's' : '') + ' muda' + (n > 1 ? 'm' : '') + '</b> · em média ' + (soma >= 0 ? '+' : '−') + brl(Math.abs(soma / n)) + ' cada' : 'Nenhum preço muda com esse reajuste.';
    $('#rjTab').innerHTML = ls.length ? '<table class="tab compacta"><thead><tr><th>Item</th>' + (ls[0].precos.length > 1 || cfg.tamanhos ? '<th>Tamanho</th>' : '') + '<th class="n">Antes</th><th class="n">Depois</th></tr></thead><tbody>' +
      ls.map((l) => l.precos.map((p, k) => { const a = p.obj[p.k], b = l.novos[k]; const muda = a != null && a !== '' && b !== +a; return '<tr' + (muda ? '' : ' class="rj-igual"') + '><td>' + (k ? '' : '<b>' + esc(l.nome) + '</b>' + (l.sub ? '<small> · ' + esc(l.sub) + '</small>' : '')) + '</td>' + (ls[0].precos.length > 1 || cfg.tamanhos ? '<td>' + esc(p.rot) + '</td>' : '') + '<td class="n">' + (a == null || a === '' ? '—' : brl(+a)) + '</td><td class="n">' + (a == null || a === '' ? '—' : '<b class="' + (b > a ? 'rj-sobe' : b < a ? 'rj-desce' : '') + '">' + brl(b) + '</b>') + '</td></tr>'; }).join('')).join('') + '</tbody></table>' : '';
    $('#rjAplica').disabled = !n;
  };
  g.onclick = (e) => {
    const b = e.target.closest('[data-rj] [data-v]');
    if (b) { const k = b.parentElement.dataset.rj; r[k] = k === 'dir' ? +b.dataset.v : b.dataset.v; $$('[data-v]', b.parentElement).forEach((x) => x.setAttribute('aria-pressed', x === b)); desenha(); return; }
    if (e.target.closest('#rjAplica')) {
      const ls = calc(); let n = 0;
      ls.forEach((l) => l.precos.forEach((p, k) => { const a = p.obj[p.k]; if (a != null && a !== '' && l.novos[k] !== +a) { p.obj[p.k] = l.novos[k]; n++; } }));
      if (!n) return;
      fechaGaveta(); cfg.aoAplicar(n);
    }
  };
  g.oninput = g.onchange = (e) => {
    const t = e.target;
    if (t.matches('[data-rj-alvo]')) r.alvo = t.value;
    else if (t.matches('[data-rj-valor]')) r.valor = Math.max(0, +t.value || 0);
    else if (t.matches('[data-rj-tam]')) r.tams = $$('[data-rj-tam]', g).filter((x) => x.checked).map((x) => x.value);
    else return;
    desenha();
  };
  desenha();
  setTimeout(() => { const v = $('[data-rj-valor]', g); if (v) v.focus(); }, 320);
}
// prévia do cartão como no cardápio do site. o: { arte, nome, texto, precos: [[rótulo, valor]], novo, esgotado, fora, foto, acao }
function htmlCartaoSite(o) {
  return '<div class="sitec' + (o.esgotado ? ' esgotado' : '') + (o.fora ? ' fora' : '') + '"><span class="sitec-thumb">' + (o.arte ? '<img src="' + esc(o.arte) + '" alt="">' : '') + '</span>' +
    '<span class="sitec-txt"><span class="sitec-n">' + esc(o.nome || 'Sem nome') + (o.novo ? ' <i class="sitec-tag novo">novo</i>' : '') + (o.foto ? ' <i class="sitec-tag foto">foto</i>' : '') + (o.esgotado ? ' <i class="sitec-tag esg">esgotado hoje</i>' : '') + '</span>' +
    '<span class="sitec-i">' + esc(o.texto || '') + '</span><span class="sitec-ps">' + (o.precos || []).filter(([, v]) => v != null && v !== '').map(([r, v]) => '<span>' + (r ? esc(r) + ' ' : '') + '<b>' + brl(+v) + '</b></span>').join('') + (o.acao && !o.esgotado ? '<span class="sitec-acao">' + esc(o.acao) + ' →</span>' : '') + '</span></span>' +
    (o.fora ? '<span class="sitec-fora">Fora do cardápio: o cliente não vê</span>' : '') + '</div>';
}
const anunciaOrdem = (el, pos, total) => { const a = $('#avisoVivo'); if (a) a.textContent = (el.dataset.nome || 'Item') + ': posição ' + pos + ' de ' + total + ' na categoria.'; };

/* ---------- carregar, rascunho guardado, publicar ---------- */
const copia = (o) => JSON.parse(JSON.stringify(o));
function poeRascunho(d) { Object.keys(RASC).forEach((k) => delete RASC[k]); Object.assign(RASC, copia(d)); if (Array.isArray(RASC.sabores) && RASC.config) PPPizza.normaliza(RASC); }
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
    if (Array.isArray(RASC.sabores) && RASC.config) { (RASC.config.tamanhos || []).forEach((t, k) => { t.ordem = k; }); PPPizza.normaliza(RASC); }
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
  // hamburgueria: outro cardápio (lanches, adicionais, combos), editado em cardapio-lanches.js
  if (EMPRESA.tipo === 'restaurante') { if (typeof paginaCardapioRestaurante === 'function') return paginaCardapioRestaurante(); c.innerHTML = '<div class="alerta">O editor de cardápio de restaurante não está nesta versão.</div>'; return; }
  if (EMPRESA.tipo === 'hamburgueria') { if (typeof paginaCardapioLanches === 'function') return paginaCardapioLanches(); c.innerHTML = '<div class="alerta">O editor de cardápio de hamburgueria não está nesta versão.</div>'; return; }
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
  if (CD.aba === 'horarios') pref.set('passo-horarios', true); // primeiros passos: o dono abriu e conferiu os horários
  // arrastar para ordenar: cada categoria é uma grade (a ordem do array é a ordem do site)
  $$('.cdv-grade', c).forEach((g) => ordenavel(g, { item: '.cdv-card', alca: '[data-alca]', anuncia: anunciaOrdem, aoSoltar: (els) => {
    const vis = CD.visual != null && RASC.sabores[CD.visual] ? RASC.sabores[CD.visual].id : null; // o editor de desenho aberto guarda a posição
    if (reordenaPorIds(RASC.sabores, els.map((x) => x.dataset.id))) { if (vis) CD.visual = RASC.sabores.findIndex((x) => x.id === vis); marcaSujoCD(); }
  } }));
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

// tamanhos da pizza (src/tamanhos.js): nome, descrição, centímetros (só o desenho), fatias, máximo de sabores e ordem;
// e a regra do meio a meio, com um exemplo da conta
const TAM_PRESETS_CD = [['broto', 'Broto', 25, 4], ['media', 'Média', 30, 6], ['grande', 'Grande', 35, 8], ['familia', 'Família', 40, 12], ['gigante', 'Gigante', 45, 16]];
function htmlTamanhosCD() {
  const D = RASC, c = D.config, ts = c.tamanhos || [];
  const faltam = TAM_PRESETS_CD.filter((p) => !ts.some((t) => t.id === p[0]));
  const regra = PPPizza.regra(D);
  const ex = PPPizza.REGRAS.map((r) => (r.id === regra ? '<b>' : '') + esc(r.nome) + ': ' + brl(PPPizza.valorSabores([40, 50], r.id)) + (r.id === regra ? '</b>' : '')).join(' · ');
  return '<section class="card"><div class="card-topo"><div><h3>Tamanhos da pizza</h3><p>A ordem aqui é a ordem do site e do garçom. Cada sabor tem um preço por tamanho (vazio = o sabor não existe naquele tamanho). Os centímetros só mudam o tamanho do desenho.</p></div>' +
    '<div class="cd-topo-acoes">' + faltam.map((p) => '<button type="button" class="btn sm" data-cd="tam-add" data-v="' + p[0] + '">+ ' + p[1] + '</button>').join('') + '<button type="button" class="btn sm" data-cd="tam-add" data-v="">+ Outro</button></div></div><div class="cd-lista">' +
    ts.map((t, i) => '<div class="cd-linha">' + cdFld('Nome', cdInp('config.tamanhos.' + i + '.nome', t.nome, 'maxlength="30"'), 'cd-curto') + cdFld('Descrição', cdInp('config.tamanhos.' + i + '.desc', t.desc, 'maxlength="80" placeholder="35 cm · 8 fatias"'), 'cd-cresce') +
      cdFld('cm', cdNum('config.tamanhos.' + i + '.cm', t.cm, 'min="10" max="80" step="1"'), 'cd-curto') + cdFld('Fatias', cdNum('config.tamanhos.' + i + '.fatias', t.fatias, 'min="2" max="16" step="1"'), 'cd-curto') + cdFld('Sabores (máx.)', cdNum('config.tamanhos.' + i + '.maxSabores', t.maxSabores, 'min="1" max="4" step="1"'), 'cd-curto') +
      '<div class="cd-acoes-l"><button type="button" class="btn sm quadrado" data-cd="tam-mover" data-i="' + i + '" data-d="-1" aria-label="Subir ' + esc(t.nome) + '"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="btn sm quadrado" data-cd="tam-mover" data-i="' + i + '" data-d="1" aria-label="Descer ' + esc(t.nome) + '"' + (i < ts.length - 1 ? '' : ' disabled') + '>↓</button>' + (ts.length > 1 ? cdRemover('config.tamanhos', i) : '') + '</div></div>').join('') + '</div>' +
    '<h4 class="mini-tit">Meio a meio</h4><div class="fld-duplo">' + cdFld('Como cobrar a pizza com mais de um sabor', cdSel('config.regraMeio', regra, PPPizza.REGRAS.map((r) => [r.id, r.nome]))) + '</div>' +
    '<p class="nota">Exemplo, metade de um sabor de R$ 40,00 e metade de um de R$ 50,00: ' + ex + '. O site, o garçom e o servidor fazem a mesma conta; o cliente vê a regra no montador e nas perguntas frequentes.</p></section>';
}
function htmlAbaCD() {
  const a = CD.aba, D = RASC;
  if (a === 'sabores') {
    const q = semAcento(CD.busca);
    const lista = D.sabores.map((s, i) => [s, i]).filter(([s]) => (CD.filtroCat === 'todas' || s.cat === CD.filtroCat) && (!q || semAcento(s.nome + ' ' + s.ing).includes(q)));
    const opCats = D.categorias.map((c) => [c.id, c.nome]);
    const cartoes = VISTA_CD.atual !== 'planilha';
    const topo = '<section class="card"><div class="card-topo"><div><h3>Sabores</h3><p>' + D.sabores.length + ' cadastrados · ' + (cartoes ? 'toque no cartão para editar, com a prévia de como fica no site · arraste pela alça para mudar a ordem · "Esgotado" some do pedido só hoje' : 'preço vazio = tamanho indisponível · "Esgotado" some do pedido só hoje, mas continua no cardápio · o site desenha a pizza pelos ingredientes; clique na miniatura para pôr uma foto real (ela aparece no detalhe do sabor, e o desenho continua)') + '</p></div>' +
      '<div class="cd-topo-acoes">' + htmlVistaCD() + '<button type="button" class="btn sm" data-cd="reajuste">' + icone('reajuste') + 'Reajustar preços</button>' + cdAdd('add-sabor', 'Novo sabor') + '</div></div>' +
      '<div class="barra"><label class="busca">' + icone('busca') + '<input id="cdBusca" placeholder="Buscar sabor ou ingrediente" value="' + esc(CD.busca) + '" aria-label="Buscar sabor"></label>' +
      '<select class="campo" id="cdFiltroCat" aria-label="Categoria"><option value="todas">Todas as categorias</option>' + D.categorias.map((c) => '<option value="' + esc(c.id) + '"' + (CD.filtroCat === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('') + '</select></div>';
    if (cartoes) return (CD.visual != null && D.sabores[CD.visual] ? htmlVisualCD(CD.visual) : '') + topo + htmlSaboresCartoes(lista) + '</section>';
    return (CD.visual != null && D.sabores[CD.visual] ? htmlVisualCD(CD.visual) : '') + topo +
      '<div class="tab-wrap"><table class="tab cd-tab"><thead><tr><th>Foto</th><th>Nome</th><th>Categoria</th><th>Ingredientes</th>' + PPPizza.tamanhos(D).map((t) => '<th class="n">' + esc(t.nome) + ' R$</th>').join('') + (salaoNoCardapio() ? '<th>Onde aparece</th>' : '') + '<th>Novo</th><th>Esgotado</th><th>No cardápio</th><th></th></tr></thead><tbody>' +
      (lista.length ? lista.map(([s, i]) => '<tr' + (s.ativo === false ? ' class="cd-inativo"' : '') + '><td><label class="cd-foto" title="Trocar a foto"><img src="' + esc(s.foto || DesenhoCD.miniUrl(s)) + '" alt="" loading="lazy"><input type="file" accept="image/*" data-foto="' + i + '" hidden></label></td>' +
        '<td>' + cdInp('sabores.' + i + '.nome', s.nome, 'aria-label="Nome"') + '</td><td>' + cdSel('sabores.' + i + '.cat', s.cat, opCats) + '</td>' +
        '<td class="cd-larga">' + cdInp('sabores.' + i + '.ing', s.ing, 'aria-label="Ingredientes"') + '</td>' +
        PPPizza.tamanhos(D).map((t) => '<td>' + cdNum('sabores.' + i + '.precos.' + t.id, PPPizza.precoSabor(s, t.id), 'step="0.5" class="campo cd-preco" aria-label="Preço ' + esc(t.nome.toLowerCase()) + '"') + '</td>').join('') + (salaoNoCardapio() ? '<td>' + cdSel('sabores.' + i + '.canal', s.canal || 'todos', OPC_CANAL) + '</td>' : '') +
        '<td>' + cdSw('sabores.' + i + '.novo', s.novo) + '</td><td>' + cdSw('sabores.' + i + '.esgotado', s.esgotado) + '</td><td>' + cdSw('sabores.' + i + '.ativo', s.ativo !== false) + '</td>' +
        '<td class="cd-acoes-l"><button type="button" class="btn sm" data-cd="visual" data-i="' + i + '">' + (s.visual ? 'Desenho ✎' : 'Desenho') + '</button>' + (s.foto ? '<button type="button" class="btn sm" data-cd="tira-foto" data-i="' + i + '">Sem foto</button>' : '') + cdRemover('sabores', i) + '</td></tr>').join('')
        : '<tr><td colspan="' + (10 + PPPizza.tamanhos(D).length) + '" class="nota">Nenhum sabor com esse filtro.</td></tr>') +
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
    return '<section class="card"><div class="card-topo"><div><h3>Bebidas e acompanhamentos</h3><p>No fechamento do pedido eles aparecem em "Combina com…": um toque põe no pedido e nada é obrigatório. O grupo junta itens parecidos (ex.: Refrigerantes).</p></div>' + cdAdd('add', 'Novo item', 'adicionais') + '</div>' +
      (salaoNoCardapio() ? '<p class="nota">No salão: "Preço no salão" vazio = o mesmo preço. "Preparado no" diz se o item vai para a cozinha ou para o bar (o bar não aparece na TV da cozinha).</p>' : '') +
      '<div class="tab-wrap"><table class="tab cd-tab"><thead><tr><th>Tipo</th><th>Grupo</th><th>Nome</th><th class="n">Preço R$</th>' + (salaoNoCardapio() ? '<th>Onde aparece</th><th class="n">Preço no salão R$</th><th>Preparado no</th>' : '') + '<th>Esgotado</th><th>No cardápio</th><th></th></tr></thead><tbody>' +
      D.adicionais.map((x, i) => '<tr' + (x.ativo === false ? ' class="cd-inativo"' : '') + '><td>' + cdSel('adicionais.' + i + '.tipo', x.tipo, [['acompanhamento', 'Acompanhamento'], ['bebida', 'Bebida']]) + '</td><td>' + cdInp('adicionais.' + i + '.grupo', x.grupo, 'aria-label="Grupo"') + '</td><td class="cd-larga">' + cdInp('adicionais.' + i + '.nome', x.nome, 'aria-label="Nome"') + '</td><td>' + cdNum('adicionais.' + i + '.preco', x.preco, 'step="0.5" class="campo cd-preco" aria-label="Preço"') + '</td>' +
        (salaoNoCardapio() ? '<td>' + cdSel('adicionais.' + i + '.canal', x.canal || 'todos', OPC_CANAL) + '</td><td>' + cdNum('adicionais.' + i + '.precoSalao', x.precoSalao, 'step="0.5" class="campo cd-preco" placeholder="o mesmo" aria-label="Preço no salão"') + '</td><td>' + cdSel('adicionais.' + i + '.setor', setorPadrao(x), OPC_SETOR) + '</td>' : '') + '<td>' + cdSw('adicionais.' + i + '.esgotado', x.esgotado) + '</td><td>' + cdSw('adicionais.' + i + '.ativo', x.ativo !== false) + '</td><td class="cd-acoes-l">' + cdRemover('adicionais', i) + '</td></tr>').join('') +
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
    return '<div class="alerta">O <b>WhatsApp que recebe os pedidos</b>, o telefone fixo, o Instagram e o <b>modo teste</b> ficam em <a class="link forte" href="#/configuracoes/loja">Configurações → Pizzaria e pedidos</a> e valem na hora, sem publicar o cardápio.</div>' +
      '<div class="ajustes"><section class="card"><h3>Pedidos</h3><div class="fld-duplo">' + cdFld('Pedido mínimo R$', cdNum('config.pedidoMinimo', c.pedidoMinimo, 'step="1"')) + '</div>' +
      '</section>' +
      '</div>' + htmlTamanhosCD() +
      '<section class="card"><h3>Marca</h3><div class="fld-duplo">' + cdFld('Nome da pizzaria', cdInp('config.nome', c.nome)) + cdFld('Fundadora', cdInp('config.fundadora', c.fundadora)) + cdFld('CEO', cdInp('config.ceo', c.ceo)) +
      '</div></section>';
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

/* ---------- cardápio visual da pizzaria: cartões (padrão), painel de edição com prévia e reajuste em massa ---------- */
ICO.reajuste = '<path d="M4 17l5-5 4 4 7-8"/><path d="M15 8h5v5"/>';
const htmlVistaCD = () => '<div class="seg-ctrl cd-vista" role="group" aria-label="Como ver">' + [['cartoes', 'Cartões'], ['planilha', 'Planilha']].map(([v, n]) => '<button type="button" data-cd="vista" data-v="' + v + '" aria-pressed="' + (VISTA_CD.atual === v || (v === 'cartoes' && VISTA_CD.atual !== 'planilha')) + '">' + n + '</button>').join('') + '</div>';
const saborCD = (id) => RASC.sabores.find((x) => x.id === id);
function htmlCartaoSaborCD(s) {
  const fora = s.ativo === false;
  const preco = (v) => (v == null || v === '' ? '<b class="cdv-sem">—</b>' : '<b>' + brl(+v) + '</b>');
  return '<article class="cdv-card' + (s.esgotado ? ' esgotado' : '') + (fora ? ' fora' : '') + '" data-id="' + esc(s.id) + '" data-nome="' + esc(s.nome) + '">' +
    '<button type="button" class="cdv-alca" data-alca aria-label="Mudar ' + esc(s.nome) + ' de lugar: arraste ou use as setas" title="Arraste para mudar a ordem">' + ICO_ALCA + '</button>' +
    '<button type="button" class="cdv-corpo" data-cd="editar" data-id="' + esc(s.id) + '" aria-label="Editar ' + esc(s.nome) + '"><span class="cdv-arte"><img src="' + esc(DesenhoCD.miniUrl(s)) + '" alt="" loading="lazy" decoding="async"></span>' +
    '<span class="cdv-info"><span class="cdv-nome">' + esc(s.nome || 'Sem nome') + '</span><span class="cdv-selos">' + (s.novo ? '<i class="cdv-selo novo">novo</i>' : '') + (s.esgotado ? '<i class="cdv-selo esg">esgotado hoje</i>' : '') + (fora ? '<i class="cdv-selo fora">fora do cardápio</i>' : '') + (s.foto ? '<i class="cdv-selo foto">foto</i>' : '') + seloCanal(s) + '</span>' +
    '<span class="cdv-ing">' + esc(s.ing || 'Sem ingredientes') + '</span></span></button>' +
    '<div class="cdv-pe"><span class="cdv-precos">' + PPPizza.tamanhos(RASC).map((t) => '<span>' + esc(t.nome) + ' ' + preco(PPPizza.precoSabor(s, t.id)) + '</span>').join('') + '</span>' +
    '<span class="cdv-atalhos"><button type="button" class="cdv-at esg" data-cd="alterna" data-campo="esgotado" data-id="' + esc(s.id) + '" aria-pressed="' + !!s.esgotado + '" title="Some do pedido só hoje">Esgotado</button><button type="button" class="cdv-at" data-cd="alterna" data-campo="novo" data-id="' + esc(s.id) + '" aria-pressed="' + !!s.novo + '" title="Selo de novidade no site">Novo</button></span></div></article>';
}
function htmlSaboresCartoes(lista) {
  const D = RASC;
  if (!lista.length) return vazio({ arte: 'lupa', titulo: 'Nenhum sabor com essa busca', texto: CD.busca ? 'Nada com "' + esc(CD.busca) + '" no nome ou nos ingredientes.' : 'Nenhum sabor nessa categoria ainda.', acoes: (CD.busca || CD.filtroCat !== 'todas' ? '<button type="button" class="btn sm prim" data-cd="limpa-busca">Ver todos os sabores</button>' : '') + cdAdd('add-sabor', 'Novo sabor') });
  const grupos = D.categorias.map((c) => [c, lista.filter(([s]) => s.cat === c.id)]).filter(([, l]) => l.length);
  const orfas = lista.filter(([s]) => !D.categorias.some((c) => c.id === s.cat));
  if (orfas.length) grupos.push([{ id: '', nome: 'Sem categoria' }, orfas]);
  return grupos.map(([c, l]) => '<div class="cdv-cat"><h4 class="cdv-cat-tit">' + esc(c.nome) + ' <small>' + l.length + (l.length === 1 ? ' sabor' : ' sabores') + '</small></h4><div class="cdv-grade" data-cat="' + esc(c.id) + '">' + l.map(([s]) => htmlCartaoSaborCD(s)).join('') + '</div></div>').join('');
}
// troca só o cartão daquele sabor (sem redesenhar a página: o foco e a rolagem ficam onde estão)
function atualizaCartaoCD(id) {
  const s = saborCD(id), el = $('.cdv-card[data-id="' + CSS.escape(id) + '"]');
  if (!s || !el) return;
  const foco = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.campo || (document.activeElement.matches('.cdv-corpo') ? 'corpo' : '') : '';
  el.outerHTML = htmlCartaoSaborCD(s);
  if (foco) { const n = $('.cdv-card[data-id="' + CSS.escape(id) + '"] ' + (foco === 'corpo' ? '.cdv-corpo' : '[data-campo="' + foco + '"]')); if (n) n.focus(); }
}
// painel lateral do sabor: os campos de sempre e, no alto, o cartão como fica no site (muda enquanto digita)
function abreItemCD(id) {
  const s = saborCD(id);
  if (!s) return;
  abreGaveta('item', id);
  const g = $('#gaveta');
  const opCats = RASC.categorias.map((c) => [c.id, c.nome]);
  const previa = () => htmlCartaoSite({ arte: DesenhoCD.miniUrl(s), nome: s.nome, texto: s.ing || 'Consulte os ingredientes no WhatsApp', precos: PPPizza.tamanhos(RASC).map((t) => [t.nome, PPPizza.precoSabor(s, t.id)]), novo: s.novo, esgotado: s.esgotado, fora: s.ativo === false, foto: !!s.foto });
  const vizinhos = () => { const l = RASC.sabores.filter((x) => x.cat === s.cat); const i = l.indexOf(s); return { ant: l[i - 1], prox: l[i + 1], pos: i + 1, tot: l.length }; };
  const desenha = () => {
    const v = vizinhos();
    g.innerHTML = '<header class="gav-topo"><div><span class="gav-cod">' + esc(s.nome || 'Novo sabor') + '</span>' + (s.ativo === false ? '<span class="st">fora do cardápio</span>' : s.esgotado ? '<span class="st st-novo">esgotado hoje</span>' : '') + '</div><button type="button" class="fechar" data-acao="fechar-gaveta" aria-label="Fechar">×</button></header>' +
      '<div class="gav-corpo"><section class="cdp-previa" aria-label="Prévia no site"><span class="cdp-rot">Assim aparece no cardápio do site</span><div id="cdpPrevia">' + previa() + '</div></section>' +
      '<section class="bloco form"><h4>Sabor</h4>' + cdFld('Nome', '<input class="campo" data-bp="nome" maxlength="80" value="' + esc(s.nome || '') + '">') +
      cdFld('Categoria', '<select class="campo" data-bp="cat">' + opCats.map(([k, n]) => '<option value="' + esc(k) + '"' + (k === s.cat ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>') +
      cdFld('Ingredientes', '<textarea class="campo" data-bp="ing" rows="3" maxlength="400">' + esc(s.ing || '') + '</textarea>') +
      '<p class="nota">' + (s.visual ? 'O desenho deste sabor foi ajustado à mão: mudar os ingredientes não muda o desenho.' : 'O desenho da pizza segue os ingredientes escritos aqui.') + '</p>' +
      '<div class="duas">' + PPPizza.tamanhos(RASC).map((t) => { const v = PPPizza.precoSabor(s, t.id); return cdFld(esc(t.nome) + ' R$', '<input class="campo" data-bp="p:' + esc(t.id) + '" type="number" inputmode="decimal" min="0" step="0.5" value="' + esc(v == null ? '' : v) + '" placeholder="indisponível">'); }).join('') + '</div>' +
      '<div class="cdp-sws">' + [['novo', 'Novo', s.novo], ['esgotado', 'Esgotado hoje', s.esgotado], ['ativo', 'No cardápio', s.ativo !== false]].map(([k, n, on]) => '<label class="cd-sw"><input type="checkbox" data-bp="' + k + '"' + (on ? ' checked' : '') + '><span aria-hidden="true"></span><b>' + n + '</b></label>').join('') + '</div></section>' +
      (salaoNoCardapio() ? '<section class="bloco form"><h4>No salão</h4>' + cdFld('Onde aparece', '<select class="campo" data-bp="canal">' + OPC_CANAL.map(([v, n]) => '<option value="' + v + '"' + ((s.canal || 'todos') === v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>') +
        '<div class="duas">' + PPPizza.tamanhos(RASC).map((t) => { const v = PPPizza.precoSalao(s, t.id); return cdFld('Preço no salão: ' + esc(t.nome.toLowerCase()) + ' R$', '<input class="campo" data-bp="ps:' + esc(t.id) + '" type="number" inputmode="decimal" min="0" step="0.5" value="' + esc(v == null ? '' : v) + '" placeholder="o mesmo">'); }).join('') + '</div>' +
        '<p class="nota">Vazio = o mesmo preço do delivery. "Só no salão" não aparece no site de delivery.</p></section>' : '') +
      '<section class="bloco"><h4>Foto e desenho</h4><div class="cdp-foto">' + (s.foto ? '<img src="' + esc(s.foto) + '" alt="Foto de ' + esc(s.nome) + '">' : '<span class="cdp-sem-foto">sem foto</span>') + '<div class="linha-form"><label class="btn sm">' + (s.foto ? 'Trocar a foto' : 'Pôr uma foto') + '<input type="file" accept="image/*" data-bp-foto hidden></label>' + (s.foto ? '<button type="button" class="btn sm" data-cdp="sem-foto">Sem foto</button>' : '') + '<button type="button" class="btn sm" data-cdp="desenho">' + (s.visual ? 'Desenho ajustado ✎' : 'Ajustar o desenho') + '</button></div></div>' +
      '<p class="nota">A foto aparece no detalhe do sabor, no site; o cardápio continua desenhado.</p></section>' +
      '<section class="bloco"><h4>Ordem e cardápio</h4><p class="nota">' + v.pos + 'º de ' + v.tot + ' na categoria. Também dá para arrastar os cartões.</p><div class="linha-form"><button type="button" class="btn sm" data-cdp="sobe"' + (v.ant ? '' : ' disabled') + '>↑ Subir</button><button type="button" class="btn sm" data-cdp="desce"' + (v.prox ? '' : ' disabled') + '>↓ Descer</button><button type="button" class="btn sm perigo" data-cdp="remove">Remover sabor</button></div></section>' +
      '<div class="cdp-nav">' + (v.ant ? '<button type="button" class="btn sm" data-cdp="vai" data-id="' + esc(v.ant.id) + '">‹ ' + esc(v.ant.nome) + '</button>' : '<span></span>') + (v.prox ? '<button type="button" class="btn sm" data-cdp="vai" data-id="' + esc(v.prox.id) + '">' + esc(v.prox.nome) + ' ›</button>' : '') + '</div></div>';
  };
  desenha();
  let tPrev = null;
  const atualiza = (forte) => {
    clearTimeout(tPrev);
    tPrev = setTimeout(() => { const p = $('#cdpPrevia'); if (p) p.innerHTML = previa(); atualizaCartaoCD(s.id); const t = $('.gav-cod', g); if (t) t.textContent = s.nome || 'Novo sabor'; }, forte ? 0 : 160);
  };
  g.oninput = (e) => {
    const t = e.target, k = t.dataset.bp;
    if (!k || t.type === 'checkbox' || t.tagName === 'SELECT') return;
    if (k.startsWith('ps:')) { // preço no salão por tamanho; todos vazios = o mesmo do delivery
      const ps = Object.assign({}, s.precoSalao || {});
      ps[k.slice(3)] = t.value === '' ? null : +t.value;
      if (Object.values(ps).every((v) => v == null)) delete s.precoSalao; else s.precoSalao = ps;
      marcaSujoCD(); return;
    }
    if (k.startsWith('p:')) { s.precos = s.precos || {}; s.precos[k.slice(2)] = t.value === '' ? null : +t.value; marcaSujoCD(); atualiza(); return; }
    s[k] = t.value;
    marcaSujoCD(); atualiza();
  };
  g.onchange = async (e) => {
    const t = e.target;
    if (t.matches('[data-bp-foto]')) {
      const f = t.files[0]; if (!f) return;
      try { toast('Enviando a foto…'); const r = await api('POST', '/api/cardapio/fotos', await reduzFoto(f)); s.foto = r.url; delete s.fotoId; marcaSujoCD(); desenha(); atualizaCartaoCD(s.id); toast('Foto pronta. Publique para aparecer no site.'); } catch (er) { toast(er.message); }
      return;
    }
    const k = t.dataset.bp;
    if (!k) return;
    if (t.type === 'checkbox') { s[k] = t.checked; marcaSujoCD(); atualiza(true); desenha(); $('[data-bp="' + k + '"]', g).focus(); return; }
    if (k === 'cat') { s.cat = t.value; marcaSujoCD(); redesenhaCD(); desenha(); $('[data-bp="cat"]', g).focus(); }
    if (k === 'canal') { s.canal = t.value; marcaSujoCD(); atualizaCartaoCD(s.id); }
  };
  g.onclick = (e) => {
    const b = e.target.closest('[data-cdp]');
    if (!b) return;
    const k = b.dataset.cdp, v = vizinhos(), arr = RASC.sabores;
    if (k === 'vai') { abreItemCD(b.dataset.id); return; }
    if (k === 'sem-foto') { delete s.foto; delete s.fotoId; marcaSujoCD(); desenha(); atualizaCartaoCD(s.id); return; }
    if (k === 'desenho') { CD.visual = arr.indexOf(s); fechaGaveta(); PAGINAS.cardapio().then(() => { const el = $('.cd-vis'); if (el) el.scrollIntoView({ behavior: REDUZ ? 'auto' : 'smooth', block: 'start' }); }); return; }
    if (k === 'sobe' || k === 'desce') {
      const outro = k === 'sobe' ? v.ant : v.prox; if (!outro) return;
      const i = arr.indexOf(s), j = arr.indexOf(outro); [arr[i], arr[j]] = [arr[j], arr[i]];
      marcaSujoCD(); redesenhaCD(); desenha(); const nb = $('[data-cdp="' + k + '"]', g); if (nb && !nb.disabled) nb.focus(); return;
    }
    if (k === 'remove') {
      if (!confirm('Remover o sabor ' + (s.nome || '') + ' do cardápio? Ele sai do site quando você publicar.')) return;
      arr.splice(arr.indexOf(s), 1); CD.visual = null; marcaSujoCD(); fechaGaveta(); redesenhaCD();
    }
  };
}
function abreReajusteCD() {
  const D = RASC;
  painelReajuste({
    titulo: 'Reajustar preços',
    alvos: [['todas', 'Todos os sabores']].concat(D.categorias.map((c) => ['cat:' + c.id, 'Sabores · ' + c.nome]), [['adicionais', 'Bebidas e acompanhamentos'], ['bordas', 'Bordas recheadas']]),
    tamanhos: PPPizza.tamanhos(D).map((t) => [t.id, t.nome]),
    linhas: (alvo, tams) => {
      if (alvo === 'adicionais') return D.adicionais.map((x) => ({ nome: x.nome, sub: x.grupo, precos: [{ rot: 'único', obj: x, k: 'preco' }] }));
      if (alvo === 'bordas') return D.bordas.filter((b) => b.id !== 'sem').map((b) => ({ nome: b.nome, precos: [{ rot: 'único', obj: b, k: 'preco' }] }));
      const cat = alvo.startsWith('cat:') ? alvo.slice(4) : null;
      return D.sabores.filter((s) => !cat || s.cat === cat).map((s) => ({ nome: s.nome, sub: cat ? '' : ((D.categorias.find((c) => c.id === s.cat) || {}).nome || ''), precos: tams.map((k) => ({ rot: (PPPizza.tamanho(D, k) || { nome: k }).nome, obj: s.precos || (s.precos = {}), k })) })).filter((l) => l.precos.length);
    },
    aoAplicar: (n) => { marcaSujoCD(); redesenhaCD(); toast(n + ' preço' + (n > 1 ? 's' : '') + ' reajustado' + (n > 1 ? 's' : '') + '. Confira e publique.'); }
  });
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
    if (acao === 'vista') { VISTA_CD.atual = t.dataset.v; pref.set('cardapio-vista', VISTA_CD.atual); return redesenhaCD(); }
    if (acao === 'editar') return abreItemCD(t.dataset.id);
    if (acao === 'reajuste') return abreReajusteCD();
    if (acao === 'limpa-busca') { CD.busca = ''; CD.filtroCat = 'todas'; return redesenhaCD(); }
    if (acao === 'alterna') {
      const s = saborCD(t.dataset.id), k = t.dataset.campo;
      if (!s) return;
      s[k] = !s[k]; marcaSujoCD(); atualizaCartaoCD(s.id);
      const el = $('.cdv-card[data-id="' + CSS.escape(s.id) + '"]'); if (el && window.PPEfeitos) PPEfeitos.pulo(el, 0.35);
      return;
    }
    if (acao === 'add-sabor') {
      const cat0 = CD.filtroCat !== 'todas' ? CD.filtroCat : (D.categorias[0] || {}).id;
      const novo = { id: 'sabor-' + Date.now().toString(36), nome: 'Novo sabor', cat: cat0, ing: '', precos: {} };
      D.sabores.unshift(novo);
      CD.busca = ''; marcaSujoCD(); redesenhaCD();
      if (VISTA_CD.atual !== 'planilha') { setTimeout(() => { abreItemCD(novo.id); setTimeout(() => { const c = $('#gaveta [data-bp="nome"]'); if (c) { c.focus(); c.select(); } }, 330); }, 60); return; }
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
    if (acao === 'tam-add') {
      const p = TAM_PRESETS_CD.find((x) => x[0] === t.dataset.v);
      const id = p ? p[0] : 'tam-' + Date.now().toString(36);
      D.config.tamanhos.push({ id, nome: p ? p[1] : 'Novo tamanho', desc: p ? p[2] + ' cm · ' + p[3] + ' fatias' : '', cm: p ? p[2] : null, fatias: p ? p[3] : 8, maxSabores: 2, ordem: D.config.tamanhos.length });
      marcaSujoCD(); toast('Tamanho criado. Ponha o preço dele em cada sabor (vazio = o sabor não tem nesse tamanho).'); return redesenhaCD();
    }
    if (acao === 'tam-mover') {
      const arr = D.config.tamanhos, j = i + +t.dataset.d;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]]; arr.forEach((x, k) => { x.ordem = k; }); marcaSujoCD(); return redesenhaCD();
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
