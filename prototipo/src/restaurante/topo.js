/* Primeira pintura do site de RESTAURANTE (cópia do topo da hamburgueria, sem o lanche em camadas). O
   build-restaurante.js põe este script logo depois dos dados e chama PPLancheTopo() logo depois do topo da página:
   o produto do topo (foto ou ilustração de src/restaurante/ilustra.js), a marca, as cores e os textos já saem certos
   na primeira pintura. O nome PPLancheTopo continua o mesmo de propósito: o restaurante.js e o mesa.js usam igual.

   Do template (pp-site) este arquivo aplica o mesmo que o site-tema.js aplica depois (data-tema, ajuste fino das cores
   e os textos do topo), para a primeira pintura já sair com a cara certa; o site-tema.js reaplica igual e cuida do
   resto (ordem das seções e seções extras).

   window.PPLancheTopo()             aplica tudo (chamado uma vez, logo depois do topo)
   window.PPLancheTopo.status(D, t)  { aberto, texto } do horário da loja (o lanches.js usa o mesmo)
   window.PPLancheTopo.vitrine(D)    os produtos que passam no topo (destaques e novos primeiro, até 6)
   window.PPLancheTopo.palco(svg, p, D)  põe a foto ou a ilustração do produto num <svg> de palco (viewBox -130 -150 260 300)
   window.PPLancheTopo.noDia(p, D)   o produto (e a categoria dele) está no cardápio de hoje */
(function () {
  'use strict';

  // com JS, as seções podem entrar animadas (sem JS, nada fica escondido): a classe vem antes do HTML delas.
  // no-topo: a página abre no topo (o lanches.js acompanha a rolagem depois)
  document.documentElement.classList.add('js', 'no-topo');
  const ler = (id) => { const el = document.getElementById(id); if (!el) return null; try { return JSON.parse(el.textContent); } catch (e) { return null; } };
  const $ = (s) => document.querySelector(s);
  const brl = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICO_DENOVO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15m0 5v-5h5"/></svg>';
  const corOk = (c) => /^#[0-9A-Fa-f]{3}([0-9A-Fa-f]{3})?$/.test(String(c || ''));
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const disp = (x) => !!x && x.ativo !== false && !x.esgotado && x.preco != null;

  /* ---------- horário (o mesmo cálculo do lanches.js de antes) ---------- */
  const hm = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  function status(D, now) {
    now = now || new Date();
    const c = (D && D.config) || {}, hs = (D && D.horarios) || [];
    if (c.statusManual === 'aberto') return { aberto: true, texto: 'Aberto agora' };
    if (c.statusManual === 'fechado') return { aberto: false, texto: 'Fechado no momento' };
    const min = now.getHours() * 60 + now.getMinutes();
    const hoje = hs.find((h) => h.dia === now.getDay());
    const ontem = hs.find((h) => h.dia === (now.getDay() + 6) % 7);
    if (ontem && ontem.aberto && hm(ontem.fecha) < hm(ontem.abre) && min < hm(ontem.fecha)) return { aberto: true, texto: 'Aberto · fecha ' + ontem.fecha.replace(':', 'h') };
    if (hoje && hoje.aberto) {
      const a = hm(hoje.abre), f = hm(hoje.fecha);
      const dentro = f > a ? min >= a && min < f : min >= a;
      if (dentro) return { aberto: true, texto: 'Aberto · fecha ' + hoje.fecha.replace(':', 'h') };
      if (min < a) return { aberto: false, texto: 'Fechado · abre hoje ' + hoje.abre.replace(':', 'h') };
    }
    for (let i = 1; i <= 7; i++) {
      const d = (now.getDay() + i) % 7;
      const h = hs.find((x) => x.dia === d);
      if (h && h.aberto) return { aberto: false, texto: 'Fechado · abre ' + (i === 1 ? 'amanhã' : DIAS[d].toLowerCase()) + ' ' + h.abre.replace(':', 'h') };
    }
    return { aberto: false, texto: 'Fechado' };
  }
  // dia da loja (Brasília; até as 5h ainda é a noite anterior), o mesmo de precos-restaurante.js
  const FMT_DIA = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' });
  const diaLoja = () => ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 })[FMT_DIA.format(new Date(Date.now() - 5 * 3600e3))];
  const diaOk = (x, d) => !x || !Array.isArray(x.dias) || !x.dias.length || x.dias.includes(d);
  function noDia(p, D) {
    const d = diaLoja(), cat = ((D && D.categorias) || []).find((c) => c && p && c.id === p.cat);
    return diaOk(p, d) && diaOk(cat, d);
  }
  function vitrine(D) {
    const cats = (D && D.categorias) || [], destaque = (p) => cats.some((c) => c.id === p.cat && c.destaque);
    const ls = ((D && D.produtos) || []).filter((p) => disp(p) && !p.sugestao && noDia(p, D));
    const peso = (p) => (destaque(p) ? 0 : p.novo ? 1 : p.foto ? 2 : 3);
    return ls.slice().sort((a, b) => peso(a) - peso(b)).slice(0, 6);
  }
  // a foto (se a loja pôs) ou a ilustração do produto, dentro de um palco SVG
  function palco(svg, p, D) {
    if (!svg) return;
    if (!p) { svg.innerHTML = ''; return; }
    const MARCA = ler('pp-marca') || {};
    if (p.foto && /^(https?:|\/|data:image\/)/.test(p.foto)) {
      const idc = 'clip-' + (svg.id || 'palco');
      svg.innerHTML = '<defs><clipPath id="' + idc + '"><circle cx="0" cy="-6" r="118"/></clipPath></defs><image href="' + esc(p.foto) + '" x="-118" y="-124" width="236" height="236" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + idc + ')"/>';
      return;
    }
    const arte = window.PPIlustra ? PPIlustra.doProduto(p, D, MARCA.corDestaque) : '';
    svg.innerHTML = arte.replace(/^<svg\b[^>]*>/, '<svg x="-126" y="-140" width="252" height="252" viewBox="0 0 120 120">');
  }

  // "a partir de" quando há tamanhos com preços diferentes
  function precoDesde(p) {
    const vs = (p.variacoes || []).filter((v) => v && v.preco != null && !v.esgotado).map((v) => +v.preco);
    if (vs.length > 1 && Math.min(...vs) !== Math.max(...vs)) return 'a partir de ' + brl(Math.min(...vs));
    return brl(vs.length ? vs[0] : p.preco);
  }
  const temDestaques = (D) => ((D && D.categorias) || []).some((c) => c && c.destaque && ((D.produtos || []).some((p) => p && p.cat === c.id && p.ativo !== false && noDia(p, D))));
  function textoTopo(D, MARCA) {
    if (MARCA && MARCA.frase) return MARCA.frase;
    const cats = ((D && D.categorias) || []).filter((c) => !c.destaque && ((D.produtos || []).some((p) => p && p.cat === c.id && p.ativo !== false && !p.sugestao))).map((c) => c.nome.toLowerCase());
    const lista = cats.length > 3 ? cats.slice(0, 3).join(', ') + ' e mais' : cats.join(', ');
    return (lista ? lista.charAt(0).toUpperCase() + lista.slice(1) + '. ' : '') + 'Escolha o tamanho, os acompanhamentos e os adicionais do seu jeito. O pedido cai direto no nosso WhatsApp.';
  }

  /* ---------- textos do template (iguais ao site-tema.js) ---------- */
  function tom(hex, f) {
    const m = String(hex || '').match(/^#?([0-9a-f]{6})$/i); if (!m) return hex;
    const n = parseInt(m[1], 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  function poeTitulo(el, valor) {
    if (!el || !valor) return;
    el.textContent = '';
    valor.split(/(\*[^*]+\*)/).forEach((parte) => {
      if (!parte) return;
      if (/^\*[^*]+\*$/.test(parte)) { const em = document.createElement('em'); em.className = 'w'; em.textContent = parte.slice(1, -1); el.appendChild(em); el.appendChild(document.createTextNode(' ')); return; }
      parte.split(/\s+/).filter(Boolean).forEach((w) => { const s = document.createElement('span'); s.className = 'w'; s.textContent = w; el.appendChild(s); el.appendChild(document.createTextNode(' ')); });
    });
  }
  function poeBotao(el, valor) {
    if (!el || !valor) return;
    const seta = el.querySelector('.seta');
    el.textContent = valor + (seta ? ' ' : '');
    if (seta) el.appendChild(seta);
  }
  // título padrão em palavras (.w), para a entrada do topo ir palavra por palavra; o texto não muda
  function emPalavras(el) {
    if (!el || el.querySelector('.w')) return;
    const nos = Array.from(el.childNodes);
    el.textContent = '';
    nos.forEach((n) => {
      if (n.nodeType === 3) n.textContent.split(/(\s+)/).forEach((p) => { if (!p) return; if (/^\s+$/.test(p)) el.appendChild(document.createTextNode(' ')); else { const s = document.createElement('span'); s.className = 'w'; s.textContent = p; el.appendChild(s); } });
      else { if (n.nodeType === 1) n.classList.add('w'); el.appendChild(n); }
    });
  }

  // "pedir de novo" no topo: o último pedido enviado deste aparelho (o lanches.js grava ao enviar e cuida do toque).
  // Sai já na primeira pintura para não empurrar o topo depois.
  function cartaoDeNovo(D) {
    const b = $('#heroDenovo');
    if (!b) return;
    const emp = ler('pp-empresa') || {};
    let ult = null, carrinho = [];
    try { ult = JSON.parse(localStorage.getItem('pp-lc-ultimo-' + (emp.slug || 'loja')) || 'null'); carrinho = JSON.parse(localStorage.getItem('pp-lc-carrinho') || '[]') || []; } catch (e) { return; }
    if (!ult || !Array.isArray(ult.itens) || !ult.itens.length || carrinho.length) return;
    const produtos = D.produtos || [];
    const i1 = ult.itens.find((i) => i && i.produtoId && produtos.some((p) => p.id === i.produtoId));
    const l = i1 && produtos.find((x) => x.id === i1.produtoId);
    const arte = l && window.PPIlustra ? '<img alt="" src="' + URL.createObjectURL(new Blob([PPIlustra.doProduto(l, D).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')], { type: 'image/svg+xml' })) + '">' : '';
    const resumo = ult.itens.filter(Boolean).map((i) => (i.qtd > 1 ? i.qtd + 'x ' : '') + (i.nome || '')).join(' · ');
    b.innerHTML = arte + '<span class="t"><b>Seu último pedido</b><small>' + esc(resumo) + '</small></span><span class="ir">' + ICO_DENOVO + 'Pedir de novo</span>';
    b.setAttribute('aria-label', 'Pedir de novo o seu último pedido: ' + resumo);
    b.hidden = false;
  }

  function PPLancheTopo() {
    const raiz = document.documentElement;
    const D = ler('pp-data') || {}, MARCA = ler('pp-marca') || {}, LOGOS = ler('pp-logos') || {}, S = ler('pp-site');
    const c = D.config || {};
    const nome = MARCA.nome || c.nome || 'Restaurante';
    // 1. template: família (estilo de movimento e molduras), ajuste fino das cores e textos do topo
    let tituloTemplate = false;
    if (S) {
      raiz.setAttribute('data-tema', S.tema || '');
      raiz.setAttribute('data-tipo', S.tipo || 'restaurante');
      const aj = S.ajustes || {}, st = raiz.style;
      if (/^#[0-9a-f]{6}$/i.test(aj.corPrincipal || '')) { const k = aj.corPrincipal; [['--verde', k], ['--verde-2', tom(k, -0.25)], ['--verde-claro', tom(k, 0.86)], ['--principal', k], ['--principal-2', tom(k, -0.25)], ['--principal-claro', tom(k, 0.88)]].forEach(([n, v]) => st.setProperty(n, v)); }
      if (/^#[0-9a-f]{6}$/i.test(aj.corDestaque || '')) { const k = aj.corDestaque; [['--tomate', k], ['--tomate-hover', tom(k, -0.18)], ['--tomate-suave', tom(k, 0.88)], ['--destaque', k], ['--destaque-hover', tom(k, -0.18)], ['--destaque-suave', tom(k, 0.88)]].forEach(([n, v]) => st.setProperty(n, v)); }
      const hero = (S.secoes || []).find((x) => x && x.id === 'hero') || {};
      const tx = (k) => { const v = hero.textos ? hero.textos[k] : null; return typeof v === 'string' && v.trim() ? v.trim() : null; };
      if (tx('titulo')) { poeTitulo($('#h1'), tx('titulo')); tituloTemplate = true; }
      poeBotao($('.hero .ctas .btn:not(.btn-ghost)'), tx('botao'));
      poeBotao($('.hero .ctas .btn-ghost'), tx('botao2'));
    }
    if (corOk(MARCA.cor)) raiz.style.setProperty('--principal', MARCA.cor);
    if (corOk(MARCA.corDestaque)) raiz.style.setProperty('--destaque', MARCA.corDestaque);
    // o site-tema.js refaz o título do template depois: aí a entrada anima o título inteiro, não palavra por palavra
    const h1 = $('#h1');
    if (h1) { if (tituloTemplate) h1.classList.add('h1-bloco'); else emPalavras(h1); h1.querySelectorAll('.w').forEach((w, i) => w.style.setProperty('--i', i)); }

    // 2. marca no topo: logo horizontal ou o nome
    const logo = $('#marcaTopo img'), nomeEl = $('#marcaNome');
    if (logo) { if (LOGOS.h) { logo.src = LOGOS.h; logo.alt = nome; if (nomeEl) nomeEl.hidden = true; } else { logo.remove(); if (nomeEl) nomeEl.hidden = false; } }
    if (nomeEl) nomeEl.textContent = nome;
    const marca = $('#marcaTopo'); if (marca) marca.setAttribute('aria-label', nome + ', início');

    // 3. horário e aviso do modo teste (no alto da página: depois da pintura, empurraria tudo para baixo)
    const sa = status(D), stEl = $('#status');
    if (stEl) { stEl.classList.toggle('aberto', sa.aberto); stEl.lastElementChild.textContent = sa.texto; }
    const aviso = $('#avisoTeste'); if (aviso) aviso.hidden = !(c.modoTeste && !sa.aberto);

    // 4. textos do topo (os mesmos que o lanches.js escreve)
    const sub = $('#heroSub');
    if (sub) sub.textContent = textoTopo(D, MARCA);
    const selo = $('#heroSeloT'); if (selo) selo.textContent = MARCA.selo || nome;
    const tempo = $('#metaTempo'); if (tempo) tempo.textContent = 'Entrega ' + (c.tempoEntrega || '');
    const nK = temDestaques(D);
    document.querySelectorAll('[data-so-combos]').forEach((a) => { a.hidden = !nK; });

    // 5. o produto do topo, já pronto (foto ou ilustração)
    const svg = $('#heroSvg'), l = vitrine(D)[0];
    if (svg && l) {
      palco(svg, l, D);
      const r = $('#heroRotulo');
      if (r) { r.firstElementChild.textContent = l.nome; r.lastElementChild.textContent = precoDesde(l); }
      const pal = $('#heroPalco');
      if (pal) { pal.dataset.id = l.id; pal.setAttribute('aria-label', 'Escolher ' + l.nome); }
    }

    // faixa logo abaixo do topo (no computador aparece já na primeira tela): os produtos da casa e o bordão
    const faixa = $('#marquee');
    if (faixa && !faixa.firstChild) {
      const nomes = (D.produtos || []).filter((x) => x && x.ativo !== false && !x.sugestao && noDia(x, D)).map((x) => x.nome).slice(0, 14), bordao = String(MARCA.bordao || '').trim();
      const seq = nomes.concat(nomes.length < 6 ? nomes : []).map((n, i) => '<span>' + esc(n) + '</span>' + (bordao && i % 4 === 3 ? '<span class="bordao">' + esc(bordao) + '</span>' : '')).join('');
      faixa.innerHTML = seq + seq;
    }

    cartaoDeNovo(D);

    // 6. ritmo do movimento do template, para as entradas em CSS (forno, urbano, clássico, vitrine, leve)
    if (window.PPEfeitos) {
      const m = PPEfeitos.mov();
      raiz.style.setProperty('--mov-curva', m.curva);
      raiz.style.setProperty('--mov-mola', m.mola);
      raiz.style.setProperty('--mov-dur', String(m.dur));
      raiz.setAttribute('data-mov', m.familia);
    }
  }
  window.PPLancheTopo = function () { try { PPLancheTopo(); } catch (e) { /* o lanches.js refaz o essencial */ } };
  window.PPLancheTopo.status = status;
  window.PPLancheTopo.vitrine = vitrine;
  window.PPLancheTopo.palco = palco;
  window.PPLancheTopo.noDia = noDia;
  window.PPLancheTopo.textoTopo = textoTopo;
  window.PPLancheTopo.precoDesde = precoDesde;
  window.PPLancheTopo.temDestaques = temDestaques;
})();
