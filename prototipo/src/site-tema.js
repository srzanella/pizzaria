/* Aparência do site (templates do SaaS): aplica a configuração que a equipe montou no portal, lida do bloco
   <script id="pp-site"> que o servidor põe na página: seções ligadas, desligadas e em que ordem, textos de cada
   seção, variante do topo, ajuste fino das cores e as seções extras (aviso, sobre, galeria, depoimentos, Instagram).
   Roda ANTES do app (app.js ou lanches.js), para que o app já encontre a página na ordem final.
   O estilo vem do template (CSS posto pelo servidor); os textos que o app escreve sozinho (frase do topo, selo,
   bordão, "quem faz", perguntas extras) chegam ao app pelo pp-marca, montado pelo servidor a partir desta mesma
   configuração. Sem pp-site, a página fica exatamente como foi gerada. */
(function () {
  'use strict';
  const bloco = document.getElementById('pp-site');
  if (!bloco) return;
  let S;
  try { S = JSON.parse(bloco.textContent); } catch (e) { return; }
  const $ = (s, r) => (r || document).querySelector(s);
  const raiz = document.documentElement;
  raiz.setAttribute('data-tema', S.tema || '');
  raiz.setAttribute('data-tipo', S.tipo || 'pizzaria');

  /* ---------- ajuste fino das cores (por cima do template) ---------- */
  function tom(hex, f) {
    const m = String(hex || '').match(/^#?([0-9a-f]{6})$/i); if (!m) return hex;
    const n = parseInt(m[1], 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  const aj = S.ajustes || {};
  const st = raiz.style;
  if (/^#[0-9a-f]{6}$/i.test(aj.corPrincipal || '')) {
    const c = aj.corPrincipal;
    [['--verde', c], ['--verde-2', tom(c, -0.25)], ['--verde-claro', tom(c, 0.86)], ['--principal', c], ['--principal-2', tom(c, -0.25)], ['--principal-claro', tom(c, 0.88)]].forEach(([k, v]) => st.setProperty(k, v));
  }
  if (/^#[0-9a-f]{6}$/i.test(aj.corDestaque || '')) {
    const c = aj.corDestaque;
    [['--tomate', c], ['--tomate-hover', tom(c, -0.18)], ['--tomate-suave', tom(c, 0.88)], ['--destaque', c], ['--destaque-hover', tom(c, -0.18)], ['--destaque-suave', tom(c, 0.88)]].forEach(([k, v]) => st.setProperty(k, v));
  }

  /* ---------- textos ---------- */
  const SECOES = (S.secoes || []).filter((x) => x && x.id);
  const porId = Object.fromEntries(SECOES.map((x) => [x.id, x]));
  const txt = (id, k) => { const s = porId[id]; const v = s && s.textos ? s.textos[k] : null; return typeof v === 'string' && v.trim() ? v.trim() : null; };
  const FOTO_OK = (u) => typeof u === 'string' && (/^\/fotos\/[a-f0-9]{24}$/.test(u) || /^https:\/\/[^\s"'<>()]{1,500}$/.test(u));
  // título: "Monte do seu jeito. *A gente assa.*" → palavras em .w (animação do topo) e o trecho entre * em <em>
  function poeTitulo(el, valor) {
    if (!el || !valor) return;
    const svg = el.querySelector('em svg');
    el.textContent = '';
    valor.split(/(\*[^*]+\*)/).forEach((parte) => {
      if (!parte) return;
      if (/^\*[^*]+\*$/.test(parte)) {
        const em = document.createElement('em'); em.className = 'w'; em.textContent = parte.slice(1, -1);
        if (svg) em.appendChild(svg);
        el.appendChild(em); el.appendChild(document.createTextNode(' '));
        return;
      }
      parte.split(/\s+/).filter(Boolean).forEach((w) => { const s = document.createElement('span'); s.className = 'w'; s.textContent = w; el.appendChild(s); el.appendChild(document.createTextNode(' ')); });
    });
    el.setAttribute('data-fixo', '1');
  }
  // texto de botão sem apagar a seta (→) que fica dentro dele
  function poeBotao(el, valor) {
    if (!el || !valor) return;
    const seta = el.querySelector('.seta');
    el.textContent = valor + (seta ? ' ' : '');
    if (seta) el.appendChild(seta);
  }
  // só troca o texto de um elemento sem ids dentro (o app escreve nesses)
  function poeTexto(el, valor) { if (el && valor && !el.querySelector('[id]')) el.textContent = valor; }

  const ELEM = { hero: '.hero', faixa: '.faixa', promocoes: '#promocoes', combos: '#combos', montador: '#montar', cardapio: '#cardapio', entrega: '#entrega', faq: '#faq', final: 'main .final' };
  const hero = $(ELEM.hero);
  if (hero) {
    poeTitulo($('h1', hero), txt('hero', 'titulo'));
    poeBotao($('.ctas .btn:not(.btn-ghost)', hero), txt('hero', 'botao'));
    poeBotao($('.ctas .btn-ghost', hero), txt('hero', 'botao2'));
    const h = porId.hero || {};
    const foto = h.textos && h.textos.foto;
    if (h.variante === 'foto' && FOTO_OK(foto)) { hero.classList.add('hero-foto'); hero.style.setProperty('--hero-foto', 'url("' + foto + '")'); raiz.classList.add('com-hero-foto'); }
  }
  for (const id of ['promocoes', 'combos', 'montador', 'cardapio', 'entrega', 'faq']) {
    const sec = $(ELEM[id]);
    if (!sec) continue;
    poeTexto($('.eyebrow', sec), txt(id, 'eyebrow'));
    if (id !== 'entrega') poeTitulo($('h2', sec), txt(id, 'titulo'));
    poeTexto($('.sec-head > p', sec), txt(id, 'texto'));
  }
  const fim = $(ELEM.final);
  if (fim) { poeTitulo($('h2', fim), txt('final', 'titulo')); poeTexto($('.lead', fim), txt('final', 'texto')); poeBotao($('.btn', fim), txt('final', 'botao')); }

  /* ---------- seções extras ---------- */
  const novo = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; };
  const cabeca = (id, eyebrow) => {
    const d = novo('div', 'sx-cabeca');
    if (eyebrow) d.appendChild(novo('p', 'eyebrow', eyebrow));
    const h = novo('h2'); h.id = 'h-' + id; d.appendChild(h); poeTitulo(h, txt(id, 'titulo'));
    return d;
  };
  const dados = (() => { try { return JSON.parse((document.getElementById('pp-data') || {}).textContent || '{}'); } catch (e) { return {}; } })();
  const EXTRAS = {
    sobre() {
      const t = txt('sobre', 'texto');
      if (!t) return null;
      const s = novo('section', 'sec sx sx-sobre'); s.id = 'sobre'; s.setAttribute('aria-labelledby', 'h-sobre');
      const w = novo('div', 'wrap sx-sobre-grade');
      const c = cabeca('sobre', txt('sobre', 'eyebrow')); c.appendChild(novo('p', 'sx-texto', t)); w.appendChild(c);
      const f = porId.sobre && porId.sobre.textos && porId.sobre.textos.foto;
      if (FOTO_OK(f)) { const im = novo('img', 'sx-sobre-foto'); im.src = f; im.alt = ''; im.loading = 'lazy'; w.appendChild(im); }
      else { const selo = novo('div', 'sx-sobre-selo'); selo.setAttribute('data-logo-bg', 'selo'); selo.setAttribute('aria-hidden', 'true'); w.appendChild(selo); }
      s.appendChild(w); return s;
    },
    galeria() {
      const fs = ((porId.galeria && porId.galeria.textos && porId.galeria.textos.fotos) || []).filter(FOTO_OK).slice(0, 8);
      if (!fs.length) return null;
      const s = novo('section', 'sec sx sx-galeria'); s.id = 'galeria'; s.setAttribute('aria-labelledby', 'h-galeria');
      const w = novo('div', 'wrap'); w.appendChild(cabeca('galeria'));
      const g = novo('div', 'sx-galeria-grade');
      fs.forEach((u) => { const im = novo('img'); im.src = u; im.alt = ''; im.loading = 'lazy'; g.appendChild(im); });
      w.appendChild(g); s.appendChild(w); return s;
    },
    depoimentos() {
      const it = ((porId.depoimentos && porId.depoimentos.textos && porId.depoimentos.textos.itens) || []).filter((x) => x && x.texto).slice(0, 6);
      if (!it.length) return null;
      const s = novo('section', 'sec sx sx-depoimentos'); s.id = 'depoimentos'; s.setAttribute('aria-labelledby', 'h-depoimentos');
      const w = novo('div', 'wrap'); w.appendChild(cabeca('depoimentos'));
      const g = novo('div', 'sx-depo-grade');
      it.forEach((x) => { const f = novo('figure', 'sx-depo'); f.appendChild(novo('blockquote', null, '“' + x.texto + '”')); if (x.nome) f.appendChild(novo('figcaption', null, x.nome)); g.appendChild(f); });
      w.appendChild(g); s.appendChild(w); return s;
    },
    instagram() {
      const ig = String((dados.config && dados.config.instagram) || '').replace(/^@/, '');
      if (!/^[A-Za-z0-9._]{1,30}$/.test(ig)) return null;
      const s = novo('section', 'sec sx sx-instagram'); s.id = 'instagram'; s.setAttribute('aria-labelledby', 'h-instagram');
      const w = novo('div', 'wrap sx-insta-caixa'); const c = cabeca('instagram');
      if (txt('instagram', 'texto')) c.appendChild(novo('p', 'sx-texto', txt('instagram', 'texto')));
      w.appendChild(c);
      const a = novo('a', 'btn btn-lg', '@' + ig); a.href = 'https://www.instagram.com/' + encodeURIComponent(ig) + '/'; a.target = '_blank'; a.rel = 'noopener'; w.appendChild(a);
      s.appendChild(w); return s;
    }
  };

  /* ---------- ordem, ligadas e desligadas ---------- */
  const main = document.getElementById('inicio');
  const lancheHistoria = document.getElementById('historia');
  if (lancheHistoria) lancheHistoria.hidden = true; // a hamburgueria usa a seção "Sobre a casa" daqui
  if (main && hero) {
    let depois = hero;
    for (const s of SECOES) {
      if (s.id === 'hero' || s.id === 'rodape' || s.id === 'aviso') continue;
      let el = ELEM[s.id] ? $(ELEM[s.id]) : null;
      if (!el && EXTRAS[s.id] && s.ligada) { el = EXTRAS[s.id](); }
      if (!el) continue;
      if (s.ligada === false && !s.obrigatoria) { el.hidden = true; el.setAttribute('data-desligada', '1'); continue; }
      depois.after(el);
      depois = el;
    }
    // menu do topo: some o link de seção desligada
    document.querySelectorAll('.topo nav a[href^="#"]').forEach((a) => { const alvo = document.getElementById(a.getAttribute('href').slice(1)); if (alvo && alvo.hidden) a.hidden = true; });
    document.querySelectorAll('.hero .ctas a[href^="#"]').forEach((a) => { const alvo = document.getElementById(a.getAttribute('href').slice(1)); if (alvo && alvo.hidden) a.hidden = true; });
  }
  const aviso = txt('aviso', 'texto');
  if (aviso && porId.aviso && porId.aviso.ligada) {
    const a = novo('div', 'sx-aviso', aviso); a.setAttribute('role', 'status');
    const topo = document.getElementById('topo');
    if (topo) topo.before(a); else document.body.prepend(a);
  }
})();
