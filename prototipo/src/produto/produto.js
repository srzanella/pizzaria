/* Página do produto: molduras com o site de verdade (iframes das empresas vitrine), os 20 templates com troca ao vivo
   e passeio automático, a arte desenhada (carregada só quando a seção chega perto), o quadro "ao vivo" da gestão com
   os pedidos do simulador e o contato. Movimento só com transform e opacity; com "reduzir movimento", nada anda
   sozinho (sem passeio, sem rolagem guiada, sem cena do forno). */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let P;
  try { P = JSON.parse($('#pp-produto').textContent); } catch (e) { P = { catalogo: { familias: [], temas: [] }, vitrine: {}, planos: [] }; }
  const EF = window.PPEfeitos || { reduz: false, conta: (el, a, b, o) => { el.textContent = (o && o.fmt ? o.fmt(b) : b); }, pulo() {}, festa() {}, mov: () => ({ curva: 'ease', mola: 'ease' }) };
  const REDUZ = !!EF.reduz;
  const CEL = window.matchMedia('(max-width: 760px)');
  const TOQUE = window.matchMedia('(hover: none) and (pointer: coarse)');
  const brl = (v) => (Number.isFinite(+v) ? +v : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const brl0 = (v) => 'R$ ' + Math.round(+v || 0).toLocaleString('pt-BR');
  const VIT = P.vitrine || {};
  const lojaPizza = VIT.pizzaria, lojaLanche = VIT.hamburgueria;
  const algumaLoja = lojaPizza || lojaLanche;
  const hostDe = (u) => { try { return new URL(u).host; } catch (e) { return ''; } };
  const origemDe = (u) => { try { return new URL(u).origin; } catch (e) { return ''; } };
  const ORIGENS = new Set([lojaPizza, lojaLanche].filter(Boolean).map((l) => origemDe(l.site)));
  const nomeTema = (id) => { const t = (P.catalogo.temas || []).find((x) => x.id === id); if (!t) return id; const f = (P.catalogo.familias || []).find((x) => x.id === t.familia); return (f ? f.nome + ' · ' : '') + t.nome; };

  /* ======================= contato (WhatsApp e email comercial do portal) ======================= */
  const nomeProduto = P.nome || '';
  const zapUrl = (texto) => (P.whatsapp ? 'https://wa.me/' + P.whatsapp + '?text=' + encodeURIComponent(texto) : '');
  const msgPadrao = 'Olá! Vi a página' + (nomeProduto ? ' do ' + nomeProduto : '') + ' e quero saber mais para a minha loja.';
  $$('[data-zap]').forEach((a) => {
    const u = zapUrl(msgPadrao);
    if (u) { a.href = u; a.target = '_blank'; a.rel = 'noopener'; }
    else {
      a.href = P.email ? 'mailto:' + P.email + '?subject=' + encodeURIComponent('Quero saber mais') : '#contato';
      const t = a.querySelector('span') || a;
      if (a.closest('.topo')) t.textContent = 'Fale com a gente';
      else if (a.closest('.hero')) a.textContent = 'Fale com a gente';
      else t.textContent = P.email ? 'Mandar um email' : 'Fale com a gente';
      if (!P.email && a.closest('#contatoAcoes')) a.hidden = true;
    }
  });
  $$('[data-zap-plano]').forEach((a) => {
    const u = zapUrl('Olá! Quero saber do plano ' + a.dataset.zapPlano + '.');
    if (u) { a.href = u; a.target = '_blank'; a.rel = 'noopener'; }
    else if (P.email) a.href = 'mailto:' + P.email + '?subject=' + encodeURIComponent('Plano ' + a.dataset.zapPlano);
  });
  if (P.email) { const m = $('#contatoEmail'); m.hidden = false; m.href = 'mailto:' + P.email; m.textContent = P.email; }
  const entPl = (P.planos || []).filter((p) => p.recursos && p.recursos.appEntregador).map((p) => p.nome);
  if (entPl.length) $('#entPlanos').textContent = 'No' + (entPl.length > 1 ? 's planos ' : ' plano ') + entPl.join(' e ') + '.';

  /* ======================= topo e entrada ======================= */
  const topo = $('#topo');
  let rolou = false;
  const marcaRolagem = () => { const r = window.scrollY > 8; if (r !== rolou) { rolou = r; topo.classList.toggle('rolou', r); } };
  window.addEventListener('scroll', () => requestAnimationFrame(marcaRolagem), { passive: true });
  marcaRolagem();
  // título palavra por palavra (o texto é o mesmo para quem lê: só ganha um span por palavra)
  const h1 = $('#h1');
  (function quebra(el, i) {
    Array.from(el.childNodes).forEach((n) => {
      if (n.nodeType === 3) {
        const partes = n.textContent.split(/(\s+)/);
        const f = document.createDocumentFragment();
        partes.forEach((p) => { if (!p) return; if (/^\s+$/.test(p)) { f.appendChild(document.createTextNode(p)); return; } const s = document.createElement('span'); s.className = 'pal'; s.style.setProperty('--i', String(1 + i.n++ * 0.6)); s.textContent = p; f.appendChild(s); });
        n.replaceWith(f);
      } else if (n.nodeType === 1) quebra(n, i);
    });
  })(h1, { n: 0 });
  const entra = () => document.documentElement.classList.add('entrou');
  requestAnimationFrame(() => requestAnimationFrame(entra));
  setTimeout(entra, 500); // aba em segundo plano não pinta quadros: o conteúdo aparece mesmo assim

  // revelar ao rolar
  const ioRevela = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visto'); ioRevela.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px', threshold: 0.08 }) : null;
  $$('.revela').forEach((el) => (ioRevela ? ioRevela.observe(el) : el.classList.add('visto')));

  // perto da tela? (carrega iframes e a arte só quando precisa)
  function quandoPerto(el, fn, margem) {
    if (!('IntersectionObserver' in window)) { fn(true); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => fn(e.isIntersecting)), { rootMargin: margem || '60% 0px' });
    io.observe(el);
  }
  const carregou = new Promise((ok) => { if (document.readyState === 'complete') ok(); else window.addEventListener('load', ok, { once: true }); });
  const depoisDoLoad = (fn, ms) => carregou.then(() => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1200 }) : fn()), ms || 0));

  // o resto (molduras, templates, arte, quadro ao vivo) só depois da primeira pintura: o topo aparece antes
  function resto() {
  /* ======================= molduras com iframes (duas por moldura: a nova carrega por trás e entra) ======================= */
  const QUADROS = [];
  function Quadro(tela, op) {
    const vidro = $('.tela-vidro', tela);
    const ifs = [];
    let atual = null, esperando = null, url = '', titulo = '', timer = 0, pausado = false;
    const livre = tela.classList.contains('tela-livre');
    const L = op.largura || 390, A = op.altura || 844;
    if (!livre && 'ResizeObserver' in window) new ResizeObserver(() => vidro.style.setProperty('--k', (vidro.clientWidth / L).toFixed(4))).observe(vidro);
    else if (!livre) vidro.style.setProperty('--k', (vidro.clientWidth / L).toFixed(4));
    function novo() {
      const f = document.createElement('iframe');
      f.className = 'tela-if';
      f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      if (!livre) { f.style.width = L + 'px'; f.style.height = A + 'px'; }
      if (op.decorativo) { f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); }
      f.addEventListener('load', () => { if (f === esperando && f.dataset.url === url) setTimeout(() => mostra(f), 450); });
      vidro.appendChild(f);
      ifs.push(f);
      return f;
    }
    function mostra(f) {
      if (f !== esperando) return;
      esperando = null; clearTimeout(timer);
      f.classList.add('on');
      const velho = atual; atual = f;
      if (velho && velho !== f) { velho.classList.remove('on'); setTimeout(() => { if (velho !== atual && velho !== esperando) { velho.removeAttribute('src'); velho.dataset.url = ''; } }, 700); }
      tela.classList.add('pronto');
      if (op.aoPronto) op.aoPronto(q);
    }
    const q = {
      tela, get url() { return url; }, get atual() { return atual; },
      abre(u, t) {
        if (!u) return;
        titulo = t || titulo;
        if (u === url && (atual || esperando)) return;
        url = u;
        if (pausado) return;
        const f = ifs.find((x) => x !== atual && x !== esperando) || (ifs.length < 2 ? novo() : ifs.find((x) => x !== atual));
        if (esperando && esperando !== f) { esperando.removeAttribute('src'); esperando.dataset.url = ''; }
        esperando = f;
        f.title = titulo || 'Site de exemplo';
        f.dataset.url = u;
        clearTimeout(timer); timer = setTimeout(() => mostra(f), 9000);
        f.src = u;
      },
      recebe(e) {
        const f = ifs.find((x) => x.contentWindow === e.source);
        if (!f) return false;
        if (e.data.acao === 'pronto') mostra(f);
        return true;
      },
      manda(o) { if (atual && atual.contentWindow) try { atual.contentWindow.postMessage(Object.assign({ ppv: 1 }, o), origemDe(url)); } catch (er) { /* sem conexão com o iframe */ } },
      // longe da tela: descarrega (memória e processador do celular); perto de novo: recarrega o mesmo endereço
      pausa() { if (pausado) return; pausado = true; ifs.forEach((f) => { f.removeAttribute('src'); f.dataset.url = ''; f.classList.remove('on'); }); atual = null; esperando = null; clearTimeout(timer); tela.classList.remove('pronto'); },
      retoma() { if (!pausado) return; pausado = false; const u = url; url = ''; q.abre(u); },
      recarrega() { const u = url; url = ''; q.abre(u); }
    };
    QUADROS.push(q);
    return q;
  }
  window.addEventListener('message', (e) => {
    if (!e.data || e.data.ppv !== 1 || !ORIGENS.has(e.origin)) return;
    for (const q of QUADROS) if (q.recebe(e)) break;
  });
  const urlVitrine = (loja, tema, extra) => (loja ? loja.site + '/_vitrine' + (tema ? '?tema=' + encodeURIComponent(tema) : '') + (extra || '') : '');
  // os iframes ficam vivos só perto da tela (o que está longe é descarregado)
  function vivoPerto(q, el) { quandoPerto(el || q.tela, (perto) => (perto ? q.retoma() : q.pausa()), '120% 0px'); }

  /* ======================= herói: computador (pizzaria) e celular (hamburgueria), passeando ======================= */
  const heroPc = $('#heroPc'), heroCel = $('#heroCel');
  // ordem de carga (sites inteiros disputam o mesmo processador): celular do topo, depois o computador do topo, e só
  // então o resto, cada um quando chega perto da tela
  let heroPronto = () => {};
  const topoPronto = new Promise((ok) => { heroPronto = ok; setTimeout(ok, 5000); });
  if (algumaLoja) {
    const lpc = lojaPizza || lojaLanche, lcel = lojaLanche || lojaPizza;
    $('.tela-url', heroPc).textContent = hostDe(lpc.site);
    $('#heroAbrir').href = lpc.site + '/_vitrine';
    $('#heroAbrir').target = '_blank'; $('#heroAbrir').rel = 'noopener';
    let heroVisivel = true;
    const passeio = (q) => { if (!REDUZ) q.manda({ acao: 'passeio', ligado: heroVisivel }); };
    const qPc = Quadro(heroPc, { largura: 1280, altura: 800, decorativo: true, aoPronto: (q) => { passeio(q); heroPronto(); } });
    const qCel = Quadro(heroCel, { largura: 390, altura: 844, decorativo: true, aoPronto: (q) => { passeio(q); if (CEL.matches) heroPronto(); else qPc.abre(urlVitrine(lpc), 'Site de exemplo no computador'); } });
    depoisDoLoad(() => qCel.abre(urlVitrine(lcel, lcel === lpc ? 'urbano-neon' : ''), 'Site de exemplo no celular'), 150);
    setTimeout(() => { if (!CEL.matches) qPc.abre(urlVitrine(lpc), 'Site de exemplo no computador'); }, 4500); // se o celular demorar
    quandoPerto($('#inicio'), (v) => { heroVisivel = v; [qPc, qCel].forEach(passeio); }, '0px');
    carregou.then(() => { vivoPerto(qPc, $('#inicio')); vivoPerto(qCel, $('#inicio')); });
    // leve inclinação do computador seguindo o mouse (só transform)
    if (!REDUZ && !TOQUE.matches) {
      const palco = $('#heroPalco');
      let alvo = null;
      palco.addEventListener('pointermove', (e) => {
        const r = palco.getBoundingClientRect();
        alvo = [(e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5];
        requestAnimationFrame(() => { if (alvo) heroPc.style.transform = 'rotateY(' + (-9 + alvo[0] * 8).toFixed(2) + 'deg) rotateX(' + (3 - alvo[1] * 6).toFixed(2) + 'deg) rotate(-.6deg)'; });
      });
      palco.addEventListener('pointerleave', () => { alvo = null; heroPc.style.transform = ''; });
    }
  } else { $('#heroPalco').hidden = true; $('#inicio').classList.add('so-texto'); } // sem empresa vitrine: o topo fica só com o texto

  /* ======================= 20 templates ======================= */
  const secTemas = $('#templates');
  const FAM = P.catalogo.familias || [], TEMAS = P.catalogo.temas || [];
  const T = { tipo: lojaPizza ? 'pizzaria' : 'hamburgueria', tema: (TEMAS[0] || {}).id || 'forno-tradicional', passeio: !REDUZ, visivel: false, timer: 0, rolar: 0, i: 0 };
  const DUR = 7200;
  if (!algumaLoja || !TEMAS.length) { $('#temasPalco').hidden = true; $('.temas-barra').hidden = true; $('#temaAbrir').hidden = true; }
  // chips por família, com a paleta de cada template
  $('#temasChips').innerHTML = FAM.map((f) => '<div class="familia"><h3>' + esc(f.nome) + '</h3><div>' + TEMAS.filter((t) => t.familia === f.id).map((t) => {
    const c = t.cores || {};
    return '<button type="button" class="chip-tema" data-tema="' + esc(t.id) + '" aria-pressed="false" title="' + esc(t.descricao || '') + '"><span class="sw" style="background:conic-gradient(' + esc(c.principal || '#0F4D23') + ' 0 120deg,' + esc(c.destaque || '#C1121F') + ' 0 240deg,' + esc(c.fundo || '#FBF4E6') + ' 0)"></span><span>' + esc(t.nome) + '</span><i class="prog" aria-hidden="true"></i></button>';
  }).join('') + '</div></div>').join('');
  const btnPasseio = $('#passeioBtn');
  if (REDUZ) { btnPasseio.setAttribute('aria-pressed', 'false'); $('.passeio-txt', btnPasseio).textContent = 'Passear pelos 20'; }
  const lojaDoTipo = () => (T.tipo === 'hamburgueria' ? lojaLanche || lojaPizza : lojaPizza || lojaLanche);
  let qTpc = null, qTcel = null;
  const luzes = $$('.temas-luz i');
  let luzAt = 0;
  function pintaLuz(t) {
    const c = t.cores || {};
    const prox = luzes[1 - luzAt];
    prox.style.background = 'radial-gradient(60% 55% at 50% 42%,' + (c.principal || '#0F4D23') + '55,transparent 70%),radial-gradient(40% 40% at 82% 78%,' + (c.destaque || '#C1121F') + '40,transparent 70%)';
    prox.classList.add('on'); luzes[luzAt].classList.remove('on'); luzAt = 1 - luzAt;
  }
  function escolhe(id, porUsuario) {
    const t = TEMAS.find((x) => x.id === id) || TEMAS[0];
    if (!t) return;
    T.tema = t.id;
    $$('.chip-tema').forEach((b) => { const on = b.dataset.tema === t.id; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.remove('rodando'); });
    $('#temaNome').textContent = nomeTema(t.id);
    $('#temaDesc').textContent = t.descricao || '';
    const loja = lojaDoTipo();
    $('#temaAbrir').href = urlVitrine(loja, t.id);
    pintaLuz(t);
    if (qTpc && !CEL.matches) { $('.tela-url', $('#temasPc')).textContent = hostDe(loja.site); qTpc.abre(urlVitrine(loja, t.id), 'Site de exemplo no template ' + nomeTema(t.id) + ', no computador'); }
    if (qTcel) qTcel.abre(urlVitrine(loja, t.id), 'Site de exemplo no template ' + nomeTema(t.id) + ', no celular');
    if (porUsuario) paraPasseio();
    else { clearTimeout(T.timer); $$('.chip-tema').forEach((b) => b.classList.remove('rodando')); } // o relógio do próximo começa quando este aparecer
    // no celular, o chip ativo fica à vista na faixa que rola de lado
    const chip = $('.chip-tema[data-tema="' + t.id + '"]');
    if (chip && CEL.matches && T.visivel) { const fx = chip.closest('.familia'), faixa = $('#temasChips'); faixa.scrollTo({ left: fx.offsetLeft - 16, behavior: REDUZ ? 'auto' : 'smooth' }); }
  }
  function agenda() {
    clearTimeout(T.timer); clearTimeout(T.rolar);
    const principal = CEL.matches ? qTcel : qTpc;
    if (!T.passeio || !T.visivel || document.hidden || !principal || !principal.atual) return; // só conta com o template à vista
    const chip = $('.chip-tema[aria-pressed="true"]');
    if (chip) { chip.style.setProperty('--dur', DUR + 'ms'); void chip.offsetWidth; chip.classList.add('rodando'); }
    T.timer = setTimeout(() => { const i = TEMAS.findIndex((x) => x.id === T.tema); escolhe(TEMAS[(i + 1) % TEMAS.length].id); }, DUR);
  }
  function paraPasseio() { T.passeio = false; clearTimeout(T.timer); clearTimeout(T.rolar); btnPasseio.setAttribute('aria-pressed', 'false'); $('.passeio-txt', btnPasseio).textContent = 'Retomar o passeio'; $$('.chip-tema').forEach((b) => b.classList.remove('rodando')); }
  btnPasseio.addEventListener('click', () => {
    if (T.passeio) paraPasseio();
    else { T.passeio = true; btnPasseio.setAttribute('aria-pressed', 'true'); $('.passeio-txt', btnPasseio).textContent = 'Pausar o passeio'; const i = TEMAS.findIndex((x) => x.id === T.tema); escolhe(TEMAS[(i + 1) % TEMAS.length].id); }
  });
  $('#temasChips').addEventListener('click', (e) => { const b = e.target.closest('.chip-tema'); if (b) { escolhe(b.dataset.tema, true); } });
  $$('.seg button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.tipo === T.tipo) return;
    T.tipo = b.dataset.tipo;
    $$('.seg button').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    escolhe(T.tema, false);
  }));
  if (!lojaLanche || !lojaPizza) $('.seg').hidden = true;
  if (algumaLoja && TEMAS.length) {
    // durante o passeio, depois de mostrar o topo de cada template, a página desce até o cardápio
    // e o relógio do próximo template só começa quando este aparece de verdade (computador; no celular, o celular)
    const aoPronto = (q) => {
      if (q !== (CEL.matches ? qTcel : qTpc)) return;
      agenda();
      if (T.passeio && !REDUZ) { clearTimeout(T.rolar); T.rolar = setTimeout(() => { qTpc.manda({ acao: 'rolar', alvo: '#cardapio' }); qTcel.manda({ acao: 'rolar', alvo: '#cardapio' }); }, 2600); }
    };
    qTpc = Quadro($('#temasPc'), { largura: 1280, altura: 800, aoPronto });
    qTcel = Quadro($('#temasCel'), { largura: 390, altura: 844, aoPronto });
    // (no celular com toque o palco só mostra: mexer no site é na seção "Experimente" ou em tela cheia, sem prender o dedo)
    let temasIniciados = false;
    topoPronto.then(() => quandoPerto(secTemas, (perto) => {
      if (perto && !temasIniciados) { temasIniciados = true; vivoPerto(qTpc, secTemas); vivoPerto(qTcel, secTemas); escolhe(T.tema, false); }
    }, '40% 0px'));
    quandoPerto(secTemas, (v) => { T.visivel = v; if (v) agenda(); else { clearTimeout(T.timer); $$('.chip-tema').forEach((b) => b.classList.remove('rodando')); } }, '-20% 0px');
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(T.timer); else agenda(); });
    // mouse em cima do site: o passeio espera; clicou dentro do site: o passeio para (ninguém perde a tela da mão)
    const palcoT = $('#temasPalco');
    palcoT.addEventListener('mouseenter', () => { clearTimeout(T.timer); clearTimeout(T.rolar); $$('.chip-tema').forEach((b) => b.classList.remove('rodando')); });
    palcoT.addEventListener('mouseleave', () => agenda());
    window.addEventListener('blur', () => setTimeout(() => { const a = document.activeElement; if (a && a.tagName === 'IFRAME' && palcoT.contains(a) && T.passeio) paraPasseio(); }, 0));
  }

  /* ======================= monte sua pizza: o site de verdade ======================= */
  if (lojaPizza || lojaLanche) {
    const loja = lojaPizza || lojaLanche;
    $('#monteAbrir').href = urlVitrine(loja);
    // abre já no montador (pela mensagem: âncora no endereço poderia rolar a página de fora também)
    const q = Quadro($('#monteCel'), { livre: true, aoPronto: (x) => x.manda({ acao: 'rolar', alvo: lojaPizza ? '#montar' : '#cardapio', suave: false }) });
    carregou.then(() => quandoPerto($('#monteCel'), (perto) => { if (perto) { q.abre(urlVitrine(loja), 'Site de exemplo da ' + loja.nome + ': monte uma pizza'); q.retoma(); } else q.pausa(); }, '80% 0px'));
    if (TOQUE.matches) {
      const toque = $('#monteToque'), sair = $('#monteSair');
      toque.hidden = false;
      $('button', toque).addEventListener('click', () => { toque.hidden = true; sair.hidden = false; });
      sair.addEventListener('click', () => { toque.hidden = false; sair.hidden = true; });
    }
    if (!lojaPizza) { $('#h-monte').innerHTML = 'Monte um lanche. <em>É o site de verdade.</em>'; }
  } else $('#experimente').hidden = true;

  /* ======================= a identidade desenhada (arte carregada sob demanda) ======================= */
  let arteP = null, gsapP = null;
  const carregaJs = (src) => new Promise((ok, falha) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = falha; document.head.appendChild(s); });
  const carregaArte = () => arteP || (arteP = carregaJs($('#desenho').dataset.arte || '%%ARTE%%'));
  const carregaGsap = () => gsapP || (gsapP = window.gsap ? Promise.resolve() : carregaJs('https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js'));
  const PZ = { m1: '', m2: '', montada: false };
  const LC = { id: '', tira: [], adicionais: [] };
  function chipsDe(box, lista, ativo, extra) {
    box.innerHTML = lista.map((x) => '<button type="button" class="chip" data-v="' + esc(x.id) + '" aria-pressed="' + (ativo(x.id) ? 'true' : 'false') + '">' + esc(x.nome) + '</button>').join('') + (extra || '');
  }
  function popa(el) { if (REDUZ || !el || !el.animate) return; el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center'; el.animate([{ transform: 'scale(.9)', opacity: 0.35 }, { transform: 'scale(1.04)', opacity: 1, offset: 0.6 }, { transform: 'scale(1)', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.3,1.4,.5,1)' }); }
  function desenhaPizza(qual) {
    const A = window.PPArte;
    const svg = $('#pzSvg');
    A.pizza(svg, { sabores: [PZ.m1, PZ.m2], tamanho: 'grande', borda: 'catupiry' });
    svg.setAttribute('aria-label', 'Pizza desenhada: meia ' + A.nomeSabor(PZ.m1) + ', meia ' + A.nomeSabor(PZ.m2));
    if (qual != null) popa($('.metade.m' + qual, svg));
    else if (!REDUZ) svg.animate([{ transform: 'rotate(-40deg) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.3,1.3,.5,1)' });
  }
  function montaPizza() {
    const A = window.PPArte;
    PZ.m1 = A.sabores[0].id; PZ.m2 = A.sabores[3].id;
    const pinta = () => {
      chipsDe($('#pzM1'), A.sabores, (id) => id === PZ.m1);
      chipsDe($('#pzM2'), A.sabores, (id) => id === PZ.m2);
    };
    pinta();
    desenhaPizza(null);
    $('#pzM1').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b || b.dataset.v === PZ.m1) return; PZ.m1 = b.dataset.v; pinta(); desenhaPizza(0); EF.pulo(b, 0.6); });
    $('#pzM2').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b || b.dataset.v === PZ.m2) return; PZ.m2 = b.dataset.v; pinta(); desenhaPizza(1); EF.pulo(b, 0.6); });
    const forno = $('#pzForno');
    forno.disabled = false;
    forno.addEventListener('click', () => proForno(forno));
  }
  let assando = false, cena = null;
  async function proForno(btn) {
    if (assando) return;
    const caixa = $('#artePizza'), msg = $('#pzMsg');
    const fim = (texto) => { msg.textContent = texto; msg.classList.add('on'); setTimeout(() => { msg.classList.remove('on'); caixa.classList.remove('assando'); assando = false; btn.disabled = false; }, 1700); };
    assando = true; btn.disabled = true;
    if (REDUZ) { fim('Pizza no forno!'); return; }
    try {
      await Promise.all([carregaGsap(), carregaArte()]);
      const P2 = window.PizzaioloCena;
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', '-110 -110 220 220'); s.setAttribute('width', '440'); s.setAttribute('height', '440');
      window.PPArte.pizza(s, { sabores: [PZ.m1, PZ.m2], tamanho: 'grande', borda: 'catupiry' });
      const img = await P2.rasterizar(new XMLSerializer().serializeToString(s), 400);
      const svg = $('#pzCena');
      if (!cena) cena = P2.criar(svg);
      cena.pizzaImg.setAttribute('href', img);
      cena.camera = false;
      Object.assign(cena.S, P2.poseInicial()); cena.voo = null; cena.render();
      cena.voo = { x: 86, y: 128, s: 1.25, h: 46 };
      const { tl } = P2.linhaDoTempo(cena, { fim: 3.45 });
      caixa.classList.add('assando');
      msg.textContent = '';
      tl.eventCallback('onComplete', () => { fim('Já tá no forno!'); EF.festa(caixa.querySelector('.arte-palco'), { qtd: 26 }); });
      tl.play(0);
    } catch (e) { fim('Pizza no forno!'); }
  }
  function desenhaLanche(anima, montar) {
    const A = window.PPArte;
    const camadas = A.camadas(LC.id, { tira: LC.tira, adicionais: LC.adicionais });
    A.lanche($('#lcSvg'), camadas, { anima: anima && !REDUZ, montar: montar && !REDUZ, passo: 110 });
    $('#lcSvg').setAttribute('aria-label', 'Lanche desenhado em camadas: ' + A.nomeLanche(LC.id));
  }
  function montaLanche() {
    const A = window.PPArte;
    LC.id = A.lanches[0].id;
    const pintaBase = () => chipsDe($('#lcBase'), A.lanches, (id) => id === LC.id);
    const pintaExtra = () => {
      const tira = A.tiraveis(LC.id).map((x) => ({ id: 't:' + x.id, nome: 'Sem ' + x.nome.toLowerCase() }));
      const mais = A.extras.map((x) => ({ id: 'a:' + x.id, nome: '+ ' + x.nome }));
      chipsDe($('#lcExtra'), tira.concat(mais), (id) => (id.startsWith('t:') ? LC.tira.includes(id.slice(2)) : LC.adicionais.some((a) => a.id === id.slice(2))));
    };
    pintaBase(); pintaExtra();
    desenhaLanche(true, true);
    $('#lcBase').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b || b.dataset.v === LC.id) return; LC.id = b.dataset.v; LC.tira = []; LC.adicionais = []; pintaBase(); pintaExtra(); desenhaLanche(true, false); });
    $('#lcExtra').addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      const v = b.dataset.v, id = v.slice(2);
      if (v.startsWith('t:')) LC.tira = LC.tira.includes(id) ? LC.tira.filter((x) => x !== id) : LC.tira.concat(id);
      else LC.adicionais = LC.adicionais.some((a) => a.id === id) ? LC.adicionais.filter((a) => a.id !== id) : LC.adicionais.concat({ id, qtd: 1 });
      pintaExtra(); desenhaLanche(true, false); EF.pulo(b, 0.6);
    });
  }
  let arteMontada = false;
  quandoPerto($('#desenho'), (perto) => {
    if (!perto || arteMontada) return;
    arteMontada = true;
    carregaArte().then(() => {
      montaPizza(); montaLanche();
      // a pizza do convite final também é desenhada de verdade (girando devagar, se o sistema deixa)
      const cp = $('.contato-pizza');
      if (cp) { cp.setAttribute('viewBox', '-110 -110 220 220'); window.PPArte.pizza(cp, { sabores: ['pepperoni', 'quatro-queijos'], tamanho: 'grande', borda: 'cheddar' }); cp.classList.add('desenhada'); }
      if (!REDUZ) carregaGsap().catch(() => {});
    }).catch(() => { $('#desenho').hidden = true; });
  }, '40% 0px');

  /* ======================= gestão: quadro ao vivo com os pedidos do simulador ======================= */
  const quadro = $('#quadro');
  const COL = (st) => (st === 'saiu' || st === 'pronto' || st === 'concluido' ? 'rua' : st);
  const tempo = (iso) => { const m = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000)); return m < 1 ? 'agora' : 'há ' + m + ' min'; };
  const NOME_ST = { novo: 'novo', preparo: 'em preparo', forno: 'no forno', saiu: 'saiu para entrega', pronto: 'pronto para retirar', concluido: 'concluído' };
  let vistos = new Set(), primeira = true, numerosFeitos = false;
  function cartaoHtml(p) {
    return '<div class="cartao-cab"><b>' + esc(p.codigo) + '</b><span data-desde="' + esc(p.desde) + '">' + tempo(p.desde) + '</span></div>' +
      '<span class="quem">' + esc(p.nome) + (p.modo === 'entrega' ? (p.bairro ? ' · ' + esc(p.bairro) : '') : ' · retirada') + '</span>' +
      '<span class="itens">' + esc(p.itens) + '</span>' +
      '<span class="rod"><span>' + (p.status === 'saiu' ? 'com ' + esc(p.entregador || 'o entregador') : p.status === 'concluido' ? 'entregue' : esc(NOME_ST[p.status] || '')) + '</span><b>' + brl(p.total) + '</b></span>';
  }
  function desenhaQuadro(j) {
    const antes = new Map($$('.cartao', quadro).map((c) => [c.dataset.id, c.getBoundingClientRect()]));
    const porCol = { novo: [], preparo: [], forno: [], rua: [] };
    j.pedidos.slice().sort((a, b) => Date.parse(a.desde) - Date.parse(b.desde)).forEach((p) => { const c = COL(p.status); if (porCol[c]) porCol[c].push(p); });
    const existentes = new Map($$('.cartao', quadro).map((c) => [c.dataset.id, c]));
    const novos = [];
    Object.keys(porCol).forEach((k) => {
      const col = $('.coluna[data-col="' + k + '"]', quadro), box = $('.cartoes', col);
      $('h3 span', col).textContent = porCol[k].filter((p) => p.status !== 'concluido').length;
      const els = porCol[k].map((p) => {
        let c = existentes.get(String(p.id));
        if (!c) { c = document.createElement('div'); c.className = 'cartao'; c.dataset.id = p.id; if (!primeira && !vistos.has(p.id)) novos.push(c); }
        existentes.delete(String(p.id));
        c.dataset.st = p.status;
        c.setAttribute('aria-label', 'Pedido ' + p.codigo + ', ' + p.nome + ', ' + (NOME_ST[p.status] || ''));
        c.innerHTML = cartaoHtml(p);
        vistos.add(p.id);
        return c;
      });
      els.forEach((c, i) => { if (box.children[i] !== c) box.insertBefore(c, box.children[i] || null); });
      while (box.children.length > els.length) box.lastChild.remove();
      let vazio = $('.coluna-vazia', col);
      if (!els.length && !vazio) { vazio = document.createElement('p'); vazio.className = 'coluna-vazia'; vazio.textContent = 'nenhum agora'; col.appendChild(vazio); }
      if (els.length && vazio) vazio.remove();
    });
    existentes.forEach((c) => c.remove());
    if (!REDUZ) {
      // FLIP: quem mudou de coluna desliza do lugar antigo; quem chegou entra caindo
      $$('.cartao', quadro).forEach((c) => {
        const a = antes.get(c.dataset.id);
        if (!a) return;
        const b = c.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) c.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.3,1.25,.5,1)' });
      });
      novos.forEach((c) => { c.animate([{ transform: 'translateY(-24px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600, easing: 'cubic-bezier(.3,1.4,.5,1)' }); c.classList.add('novo-chegou'); setTimeout(() => c.classList.remove('novo-chegou'), 1700); });
    }
    if (novos.length) $('#quadroAviso').textContent = 'Chegou o pedido ' + $('b', novos[novos.length - 1]).textContent + '. Estes pedidos são de demonstração: chegam sozinhos enquanto alguém olha.';
    primeira = false;
  }
  function desenhaNumeros(r) {
    if (!r || numerosFeitos) return;
    numerosFeitos = true;
    const alvo = { pedidos: [r.pedidos, (v) => Math.round(v).toLocaleString('pt-BR')], vendas: [r.vendas, brl0], ticket: [r.ticket, (v) => brl(v)] };
    $$('[data-num]', $('#numeros')).forEach((b) => { const [v, f] = alvo[b.dataset.num]; EF.conta(b, 0, v, { dur: 1400, fmt: f }); });
    const max = Math.max.apply(null, r.dias.map((d) => d[2])) || 1, w = 300 / r.dias.length;
    $('#numBarras').innerHTML = r.dias.map((d, i) => { const h = Math.max(2, (d[2] / max) * 76); const dow = new Date(d[0] + 'T12:00:00Z').getUTCDay(); return '<rect class="' + (dow === 5 || dow === 6 || dow === 0 ? 'fds' : '') + '" x="' + (i * w + 1).toFixed(1) + '" y="' + (80 - h).toFixed(1) + '" width="' + (w - 2).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="1.5"/>'; }).join('');
    if (!REDUZ) $$('#numBarras rect').forEach((rc, i) => rc.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 700, delay: i * 22, easing: 'cubic-bezier(.3,1.3,.5,1)', fill: 'backwards' }));
    const topMax = Math.max.apply(null, r.top.map((x) => x[1])) || 1;
    $('#numTopTit').textContent = P.vitrine && P.vitrine.pizzaria ? 'Sabores mais pedidos' : 'Mais pedidos';
    $('#numTop').innerHTML = r.top.map((x) => '<li><span>' + esc(x[0]) + '</span><small>' + x[1] + '</small><i style="--p:0" data-p="' + (x[1] / topMax).toFixed(3) + '"></i></li>').join('');
    requestAnimationFrame(() => requestAnimationFrame(() => $$('#numTop i').forEach((i) => i.style.setProperty('--p', i.dataset.p))));
  }
  let quadroVisivel = false, quadroT = 0;
  async function atualizaQuadro() {
    clearTimeout(quadroT);
    if (!quadroVisivel || document.hidden) return;
    try {
      const r = await fetch('/api/produto/aovivo', { cache: 'no-store', credentials: 'same-origin' });
      const j = await r.json();
      if (j.loja) $('#quadroLoja').textContent = j.loja;
      desenhaQuadro(j);
      desenhaNumeros(j.resumo);
    } catch (e) { /* sem rede: tenta de novo */ }
    quadroT = setTimeout(atualizaQuadro, 6000);
  }
  if (algumaLoja) {
    const lj = lojaPizza || lojaLanche;
    $('#demoLink').href = lj.site + '/_demo';
    if (lojaPizza && lojaLanche) { const a = $('#demoLanche'); a.hidden = false; a.href = lojaLanche.site + '/_demo'; }
    quandoPerto($('.app-janela'), (v) => { quadroVisivel = v; if (v) atualizaQuadro(); else clearTimeout(quadroT); }, '20% 0px');
    document.addEventListener('visibilitychange', () => { if (!document.hidden && quadroVisivel) atualizaQuadro(); });
    setInterval(() => $$('[data-desde]', quadro).forEach((s) => { s.textContent = tempo(s.dataset.desde); }), 20000);
  } else { $('.app-janela').hidden = true; $('.gestao-cta').hidden = true; }

  /* ======================= acompanhamento ao vivo e o app do entregador ======================= */
  if (lojaPizza || lojaLanche) {
    const lj = lojaPizza || lojaLanche;
    const qa = Quadro($('#acompCel'), { livre: true });
    const urlAc = () => lj.site + '/_vitrine/acompanhar';
    carregou.then(() => quandoPerto($('#acompCel'), (perto) => { if (perto) { qa.abre(urlAc() + '?v=' + Date.now().toString(36), 'Acompanhamento de um pedido da loja de exemplo'); qa.retoma(); } else qa.pausa(); }, '60% 0px'));
    $('#acompOutro').addEventListener('click', () => qa.abre(urlAc() + '?v=' + Date.now().toString(36)));
  } else $('#acompCel').closest('figure').hidden = true;
  // a moto anda pela rota do mapa (só transform, quadros calculados uma vez)
  const rota = $('#entRota'), moto = $('#entMoto');
  if (rota && moto && rota.getTotalLength) {
    const tot = rota.getTotalLength(), quadros = [];
    for (let i = 0; i <= 40; i++) { const pt = rota.getPointAtLength((tot * i) / 40); quadros.push({ transform: 'translate(' + pt.x.toFixed(1) + 'px,' + pt.y.toFixed(1) + 'px)' }); }
    moto.style.transform = quadros[REDUZ ? 26 : 0].transform;
    if (!REDUZ && moto.animate) {
      let anim = null;
      quandoPerto($('#entMapa'), (v) => {
        if (v && !anim) anim = moto.animate(quadros, { duration: 9000, iterations: Infinity, easing: 'linear', direction: 'normal' });
        else if (anim) { if (v) anim.play(); else anim.pause(); }
      }, '0px');
    }
  }
  }
  requestAnimationFrame(() => setTimeout(resto, 0));
})();
