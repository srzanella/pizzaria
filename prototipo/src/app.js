(function () {
  'use strict';

  /* ================= estado e fonte da página ================= */
  // Fonte original da página, capturada antes de qualquer render: o portal republica a página
  // a partir dela, trocando só o bloco de dados.
  const BODY_SRC = (() => { const h = document.body.innerHTML; const i = h.indexOf('<title>'); return i >= 0 ? h.slice(i) : h; })();
  const HEAD_STYLE = (document.head.querySelector('style') || {}).textContent || '';
  let D = JSON.parse(document.getElementById('pp-data').textContent);
  const LOGOS = JSON.parse(document.getElementById('pp-logos').textContent);
  document.querySelectorAll('img[data-logo]').forEach((i) => { if (LOGOS[i.dataset.logo]) i.src = LOGOS[i.dataset.logo]; });
  document.querySelectorAll('[data-logo-bg]').forEach((e) => { if (LOGOS[e.dataset.logoBg]) e.style.backgroundImage = 'url(' + LOGOS[e.dataset.logoBg] + ')'; });
  // empresa do SaaS (pp-empresa, posto pelo servidor): o id separa o que o aparelho guarda por empresa
  const EMPRESA = (() => { try { return JSON.parse(document.getElementById('pp-empresa').textContent) || {}; } catch (e) { return {}; } })();
  // modo mesa (src/mesa.js): página aberta pelo QR da mesa ou no tablet. O pedido vai direto para a cozinha, sem
  // entrega, pagamento nem WhatsApp. Fora dele (MESA = null) o site segue igual.
  const MESA = window.MesaPP && MesaPP.ativo ? MesaPP : null;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  // um formatador só (toLocaleString cria um a cada chamada: pesava no cardápio com 86 sabores)
  const FMT_BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const brl = (v) => FMT_BRL.format(v || 0);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const uid = () => Math.random().toString(36).slice(2, 9);
  const REDUZ = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINO = window.matchMedia('(pointer: fine)').matches;
  const G = window.gsap || null;
  if (G && window.ScrollTrigger) {
    G.registerPlugin(window.ScrollTrigger);
    // a atualização automática no "load" chegava no meio da rolagem suave (o clique em "Montar minha pizza" logo que
    // a página abre) e a interrompia: as atualizações agora esperam a rolagem parar (refrescaRolagem)
    window.ScrollTrigger.config({ autoRefreshEvents: 'visibilitychange,DOMContentLoaded,resize' });
  }
  const anima = !!G && !REDUZ;
  const MOTION = Object.freeze({
    duration: { instant: 0.12, fast: 0.22, normal: 0.38, slow: 0.62 },
    ease: { enter: 'power3.out', exit: 'power2.in', move: 'power2.inOut', settle: 'back.out(1.35)' },
    stagger: { tight: 0.035, normal: 0.065 }
  });
  const CELULAR = window.matchMedia('(max-width: 860px)');
  // vocabulário de movimento do produto (src/efeitos.js): curvas e durações da família do template ativo
  const EF = window.PPEfeitos || null;
  const MV_PADRAO = { familia: 'forno', curva: 'cubic-bezier(.2,.8,.2,1)', mola: 'cubic-bezier(.34,1.56,.64,1)', dur: 1, forca: 1, gsap: { saida: 'power3.out', mola: 'back.out(1.6)', suave: 'sine.inOut' } };
  const MV = EF ? EF.mov() : MV_PADRAO;
  const dur = (s) => s * (MV.dur || 1);   // duração (s) no ritmo da família
  (function () { const r = document.documentElement.style; r.setProperty('--pp-curva', MV.curva); r.setProperty('--pp-mola', MV.mola); r.setProperty('--pp-dur', String(MV.dur)); })();
  // primeiro quadro primeiro: o que não aparece de cara roda depois da pintura, em pedaços curtos (sem tarefa longa)
  const proximoQuadro = (fn) => requestAnimationFrame(() => setTimeout(fn, 0));
  const cede = () => (window.scheduler && typeof scheduler.yield === 'function' ? scheduler.yield() : new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); }));
  async function emPedacos(tarefas) {
    let t0 = performance.now();
    for (const t of tarefas) {
      try { t(); } catch (e) { console.error(e); }
      if (performance.now() - t0 > 30) { await cede(); t0 = performance.now(); }
    }
  }
  const ocioso = (fn, prazo) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: prazo || 2000 }) : setTimeout(() => { const t0 = performance.now(); fn({ timeRemaining: () => Math.max(0, 10 - (performance.now() - t0)), didTimeout: false }); }, 120));
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const DIAS_C = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  const store = {
    get(k, d) { try { const v = localStorage.getItem('pp-' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pp-' + k, JSON.stringify(v)); } catch (e) { /* sem storage */ } },
    sget(k) { try { return sessionStorage.getItem('pp-' + k); } catch (e) { return null; } },
    sset(k, v) { try { v == null ? sessionStorage.removeItem('pp-' + k) : sessionStorage.setItem('pp-' + k, v); } catch (e) { /* sem storage */ } }
  };

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('on'), msg.length > 70 ? 4200 : 2600);
  }

  /* ================= ícones e desenhos pequenos (sem emoji na interface) ================= */
  const ICO = {
    partilha: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
    moto: '<svg class="ck-ico" viewBox="0 0 32 32" aria-hidden="true"><circle cx="8" cy="23" r="4"/><circle cx="25" cy="23" r="4"/><path d="M8 23h8l5-8h-4M21 15l4 8M4 12h9v5H4z"/><path d="M18 9h4l3 6"/></svg>',
    sacola: '<svg class="ck-ico" viewBox="0 0 32 32" aria-hidden="true"><path d="M6 11h20l-1.6 16H7.6z"/><path d="M11.5 11V9a4.5 4.5 0 0 1 9 0v2"/></svg>',
    pix: '<svg class="ck-ico" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4l12 12-12 12L4 16z"/><path d="M11 16l5-5 5 5-5 5z"/></svg>',
    cartao: '<svg class="ck-ico" viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="8" width="24" height="17" rx="3"/><path d="M4 13h24M8 20h6"/></svg>',
    dinheiro: '<svg class="ck-ico" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="9" width="26" height="15" rx="2"/><circle cx="16" cy="16.5" r="3.5"/><path d="M7.5 13v7M24.5 13v7"/></svg>',
    pessoa: '<svg class="ck-ico" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="11" r="5"/><path d="M6 27c1.5-5.5 5.5-8 10-8s8.5 2.5 10 8"/></svg>',
    zap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M9.1 7.9c.2-.4.4-.4.7-.4h.5c.2 0 .3 0 .5.4l.7 1.6c.1.2 0 .4-.1.5l-.4.6c-.1.1-.2.3 0 .5.4.8 1.4 1.7 2.2 2.1.2.1.4.1.5-.1l.6-.7c.2-.2.3-.2.5-.1l1.5.8c.2.1.3.2.3.4 0 .4-.2 1.2-.9 1.6-.6.3-1.5.5-3.3-.3-2-.9-3.3-3-3.6-3.4-.3-.5-.8-1.4-.8-2.2 0-.7.3-1 .6-1.3z" fill="currentColor"/></svg>',
    festa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l5-13 8 8z"/><path d="M14 6c1-2 3-2 4-1M18 10c2-1 3 0 3 1M13 3v2M20 14h2"/></svg>',
    presente: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="12" rx="1.5"/><path d="M3 13h18M12 9v12M12 9c-1-3-5-4-5-1.5S10 9 12 9zM12 9c1-3 5-4 5-1.5S14 9 12 9z"/></svg>',
    casa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>',
    trabalho: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 12h18"/></svg>',
    pino: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    entrar: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4.5 4.5-6.5 8-6.5s6.5 2 8 6.5"/></svg>'
  };
  // desenho de um acompanhamento ou bebida pelo nome: garrafa, lata, copo de suco, água, cerveja, batata, sachê, pão…
  function arteAdicional(a) {
    const n = norm((a && a.nome) + ' ' + ((a && a.grupo) || ''));
    const zero = /zero|diet/.test(n);
    const cor = zero ? '#26221E' : /coca|cola|ketchup|morango|tomate/.test(n) ? '#C1121F' : /guarana/.test(n) ? '#1E7B34' : /sprite|limao|lima|soda/.test(n) ? '#3BA55C' : /laranja|fanta/.test(n) ? '#EE7F1B' : /uva/.test(n) ? '#6B2D7A' : /maca/.test(n) ? '#8DB43A' : /goiaba/.test(n) ? '#E2566E' : /maracuja|abacaxi|mostarda|manga/.test(n) ? '#E3AE1F' : /barbecue|bbq/.test(n) ? '#6B2A12' : /agua/.test(n) ? '#3F95CF' : /maionese|alho/.test(n) ? '#EFE2B8' : '#C8952E';
    const sombra = '<ellipse cx="32" cy="60" rx="15" ry="2.6" fill="rgba(40,25,10,.14)"/>';
    if (a && a.tipo === 'bebida') {
      if (/suco|vitamina/.test(n)) return '<svg viewBox="0 0 64 64" aria-hidden="true">' + sombra + '<path d="M17 13h30l-4 44a3 3 0 0 1-3 3H24a3 3 0 0 1-3-3z" fill="#FFFFFF" fill-opacity=".7" stroke="#B9AE9C" stroke-width="1.5"/><path d="M19.2 25h25.6l-3 31a2 2 0 0 1-2 2H24.2a2 2 0 0 1-2-2z" fill="' + cor + '"/><path d="M24 30v22" stroke="rgba(255,255,255,.45)" stroke-width="2.5" stroke-linecap="round"/><path d="M37 3l-6 32" stroke="#C1121F" stroke-width="3" stroke-linecap="round"/><circle cx="46" cy="14" r="7" fill="' + cor + '" stroke="#fff" stroke-width="1.5"/><path d="M46 8v12M40 14h12" stroke="rgba(255,255,255,.6)" stroke-width="1"/></svg>';
      if (/agua/.test(n)) return '<svg viewBox="0 0 64 64" aria-hidden="true">' + sombra + '<path d="M27 8h10v4c0 2 5 4 5 9v34a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4V21c0-5 5-7 5-9z" fill="#CFE8F7" stroke="#7FB6DB" stroke-width="1.5"/><rect x="26.5" y="4" width="11" height="5" rx="1.5" fill="' + cor + '"/><rect x="22" y="30" width="20" height="12" fill="' + cor + '"/><path d="M26 22c0-3 2-5 3-6" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
      if (/cerveja|chopp|long neck/.test(n)) return '<svg viewBox="0 0 64 64" aria-hidden="true">' + sombra + '<path d="M29 4h6v10c0 3 6 6 6 13v29a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3V27c0-7 6-10 6-13z" fill="#7A4A16"/><rect x="28.5" y="2" width="7" height="4" rx="1" fill="#C8952E"/><rect x="23" y="34" width="18" height="13" fill="#F1DDAE"/><path d="M26 24c0-3 2-5 3-6" stroke="rgba(255,255,255,.4)" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
      if (/lata|350|473|269/.test(n)) return '<svg viewBox="0 0 64 64" aria-hidden="true">' + sombra + '<rect x="19" y="10" width="26" height="48" rx="5" fill="' + cor + '"/><rect x="19" y="10" width="26" height="6" rx="3" fill="#C9C4BC"/><rect x="19" y="52" width="26" height="6" rx="3" fill="#B5AFA6"/><path d="M24 22v26" stroke="rgba(255,255,255,.4)" stroke-width="3" stroke-linecap="round"/><path d="M27 33h10" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".85"/></svg>';
      const liq = zero ? '#2C1A10' : /coca|cola/.test(n) ? '#3B1F12' : /guarana/.test(n) ? '#B5651D' : /sprite|limao|soda/.test(n) ? '#D9EFD2' : /laranja|fanta/.test(n) ? '#F2A03D' : /uva/.test(n) ? '#4E1A52' : /maca/.test(n) ? '#E2C05C' : '#B5651D';
      return '<svg viewBox="0 0 64 64" aria-hidden="true">' + sombra + '<path d="M27 6h10v5c0 2 6 5 6 12v33a4 4 0 0 1-4 4H25a4 4 0 0 1-4-4V23c0-7 6-10 6-12z" fill="' + liq + '"/><rect x="26.5" y="3" width="11" height="5" rx="1.5" fill="' + cor + '"/><rect x="21" y="31" width="22" height="13" fill="' + cor + '"/><path d="M25.5 37.5h13" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".85"/><path d="M25 23c0-4 3-6 4-8M25 48v6" stroke="rgba(255,255,255,.45)" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
    }
    if (/batata|frita|fritas/.test(n)) return '<svg viewBox="0 0 64 64" aria-hidden="true">' + sombra + '<g fill="#F2C14E" stroke="#C98E1F" stroke-width="1"><rect x="21" y="8" width="5" height="26" rx="1.5" transform="rotate(-10 23 21)"/><rect x="28" y="5" width="5" height="28" rx="1.5"/><rect x="35" y="7" width="5" height="27" rx="1.5" transform="rotate(8 37 20)"/><rect x="41" y="12" width="5" height="22" rx="1.5" transform="rotate(16 43 23)"/><rect x="16" y="14" width="5" height="20" rx="1.5" transform="rotate(-18 18 24)"/></g><path d="M15 26h34l-5 32H20z" fill="' + '#C1121F' + '"/><path d="M15 26c6 7 28 7 34 0" fill="#9E0E19"/><circle cx="32" cy="43" r="5" fill="#F1DDAE"/></svg>';
    if (/molho|sache|ketchup|maionese|mostarda|barbecue/.test(n)) return '<svg viewBox="0 0 64 64" aria-hidden="true">' + sombra + '<path d="M18 12h28v40H18z" fill="' + cor + '"/><path d="M18 12l3.5-3 3.5 3 3.5-3 3.5 3 3.5-3 3.5 3 3.5-3 3.5 3M18 52l3.5 3 3.5-3 3.5 3 3.5-3 3.5 3 3.5-3 3.5 3 3.5-3" fill="none" stroke="' + cor + '" stroke-width="3" stroke-linejoin="round"/><rect x="23" y="24" width="18" height="14" rx="3" fill="#FFFFFF" fill-opacity=".85"/><path d="M27 31h10" stroke="' + cor + '" stroke-width="2.5" stroke-linecap="round"/></svg>';
    if (/pao|alho|bruschetta/.test(n)) return '<svg viewBox="0 0 64 64" aria-hidden="true">' + sombra + '<path d="M8 40c0-12 11-22 24-22s24 10 24 22c0 7-6 12-12 12H20C14 52 8 47 8 40z" fill="#D9A35B" stroke="#A86A2E" stroke-width="1.5"/><path d="M20 30l5 6M30 26l4 7M40 27l3 7" stroke="#A86A2E" stroke-width="2.5" stroke-linecap="round"/><path d="M16 42c8 4 24 4 32 0" stroke="#F2D9A8" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
    if (/salada/.test(n)) return '<svg viewBox="0 0 64 64" aria-hidden="true">' + sombra + '<path d="M10 32h44c0 13-10 22-22 22S10 45 10 32z" fill="#F7F1E6" stroke="#B9AE9C" stroke-width="1.5"/><circle cx="22" cy="28" r="7" fill="#4F9A3A"/><circle cx="32" cy="25" r="8" fill="#6DB24E"/><circle cx="42" cy="28" r="7" fill="#4F9A3A"/><circle cx="28" cy="30" r="3" fill="#D93A2B"/><circle cx="38" cy="31" r="3" fill="#D93A2B"/></svg>';
    return '<svg viewBox="0 0 64 64" aria-hidden="true">' + sombra + '<path d="M10 30h44l-4 24a4 4 0 0 1-4 3H18a4 4 0 0 1-4-3z" fill="#F7F1E6" stroke="#B9AE9C" stroke-width="1.5"/><circle cx="22" cy="29" r="6" fill="#D9A35B"/><circle cx="32" cy="26" r="7" fill="#C8892F"/><circle cx="42" cy="29" r="6" fill="#D9A35B"/><path d="M10 30h44" stroke="#B9AE9C" stroke-width="1.5"/></svg>';
  }

  /* ================= marca da empresa (SaaS) ================= */
  // pp-marca, posto pelo servidor: { nome, cor, corDestaque, frase, selo, bordao, historia, faq: [{p, r}] }.
  // Campo ausente = fica o que a página já tem (a Pereira, sem marca configurada, continua igual); '' = some.
  const MARCA = (() => { try { const e = document.getElementById('pp-marca'); return e ? JSON.parse(e.textContent) : null; } catch (e) { return null; } })();
  const nomeLoja = () => (MARCA && MARCA.nome) || D.config.nome || 'Pizzaria';
  // "Rua X, 238 - Bairro, Cidade - UF" → "Cidade"
  const cidadeLoja = () => { const p = String(D.config.endereco || '').split(/\s+-\s+/); return p.length >= 2 ? p[p.length - 2].split(',').pop().trim() : ''; };
  function tomCor(hex, f) { // f > 0 clareia, f < 0 escurece
    const m = String(hex || '').match(/^#?([0-9a-f]{6})$/i); if (!m) return hex;
    const n = parseInt(m[1], 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  function aplicaMarca() {
    const n = nomeLoja();
    const cid = cidadeLoja();
    const he = document.getElementById('h-entrega');
    if (he && D.entrega && D.entrega.faixas.length) he.textContent = 'Entregamos ' + (cid ? 'por ' + cid + ' ' : '') + 'até ' + Math.max(...D.entrega.faixas.map((x) => x.ateKm)) + ' km.';
    // o selo do topo espera os textos da empresa (abaixo, na mesma tarefa: nenhum quadro sai no meio)
    document.documentElement.classList.add('pp-pronto');
    if (!MARCA) return;
    const r = document.documentElement.style;
    if (MARCA.cor) { r.setProperty('--verde', MARCA.cor); r.setProperty('--verde-2', tomCor(MARCA.cor, -0.25)); r.setProperty('--verde-claro', tomCor(MARCA.cor, 0.86)); }
    if (MARCA.corDestaque) { r.setProperty('--tomate', MARCA.corDestaque); r.setProperty('--tomate-hover', tomCor(MARCA.corDestaque, -0.18)); r.setProperty('--tomate-suave', tomCor(MARCA.corDestaque, 0.88)); }
    document.title = n;
    document.querySelectorAll('img[data-logo]').forEach((i) => { i.alt = n; });
    const ini = document.querySelector('header a[href="#inicio"]'); if (ini) ini.setAttribute('aria-label', n + ', início');
    const selo = document.querySelector('.selo-huum');
    if (selo && MARCA.selo !== undefined) { if (MARCA.selo) selo.textContent = MARCA.selo; else selo.hidden = true; }
    const sf = document.getElementById('seloFinal'); if (sf) sf.setAttribute('aria-label', 'Selo ' + n);
    const base = document.querySelector('.rodape .base span'); if (base) base.textContent = '© ' + n + ' · ' + location.hostname;
  }

  /* ================= consultas ao cardápio ================= */
  const sabor = (id) => D.sabores.find((s) => s.id === id);
  const adicional = (id) => D.adicionais.find((a) => a.id === id);
  const borda = (id) => D.bordas.find((b) => b.id === id) || D.bordas[0];
  const massa = (id) => D.massas.find((m) => m.id === id) || D.massas[0];
  const cat = (id) => D.categorias.find((c) => c.id === id);
  // tamanhos, preço por tamanho e regra do meio a meio: src/tamanhos.js (PPPizza), a mesma conta do servidor
  const precoSabor = PPPizza.precoSabor;
  const saborDisp = (s, tam) => s && s.ativo !== false && !s.esgotado && precoSabor(s, tam) != null;
  const nomeTam = (t) => (PPPizza.tamanho(D, t) || { nome: t }).nome;
  // etiqueta "exemplo" (item ou preço de exemplo do cardápio modelo): só para a equipe lançando pedido com a loja em
  // modo teste; o cliente final nunca vê (nem com a loja ainda em teste)
  const tagExemplo = (txt) => (D.config.modoTeste && BALCAO ? ' <span class="tag tag-ex">' + (txt || 'exemplo') + '</span>' : '');

  function precoPizza(p) {
    return PPPizza.precoPizza(D, p, sabor, (borda(p.borda).preco || 0) + (massa(p.massa).preco || 0));
  }
  function precoLinha(l) {
    return l.tipo === 'pizza' ? precoPizza(l) : (adicional(l.itemId) || {}).preco || 0;
  }

  /* ================= horário ================= */
  const hm = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  function statusAgora(now = new Date()) {
    const c = D.config;
    if (c.statusManual === 'aberto') return { aberto: true, texto: 'Aberto agora' };
    if (c.statusManual === 'fechado') return { aberto: false, texto: 'Fechado no momento' };
    const min = now.getHours() * 60 + now.getMinutes();
    const hoje = D.horarios.find((h) => h.dia === now.getDay());
    const ontem = D.horarios.find((h) => h.dia === (now.getDay() + 6) % 7);
    if (ontem && ontem.aberto && hm(ontem.fecha) < hm(ontem.abre) && min < hm(ontem.fecha)) return { aberto: true, texto: 'Aberto · fecha ' + ontem.fecha.replace(':', 'h') };
    if (hoje && hoje.aberto) {
      const a = hm(hoje.abre), f = hm(hoje.fecha);
      const dentro = f > a ? min >= a && min < f : min >= a;
      if (dentro) return { aberto: true, texto: 'Aberto · fecha ' + hoje.fecha.replace(':', 'h') };
      if (min < a) return { aberto: false, texto: 'Fechado · abre hoje ' + hoje.abre.replace(':', 'h') };
    }
    for (let i = 1; i <= 7; i++) {
      const d = (now.getDay() + i) % 7;
      const h = D.horarios.find((x) => x.dia === d);
      if (h && h.aberto) return { aberto: false, texto: 'Fechado · abre ' + (i === 1 ? 'amanhã' : DIAS[d].toLowerCase()) + ' ' + h.abre.replace(':', 'h') };
    }
    return { aberto: false, texto: 'Fechado' };
  }
  // na mesa vale o que o servidor diz (horários, "abrir/fechar agora" e modo teste)
  const podePedir = () => (MESA ? !MESA.bloqueio() : statusAgora().aberto || D.config.modoTeste);

  /* ================= desenho da pizza (src/desenho.js, inserido pelo build) ================= */
  /*@@desenho@@*/

  /* ================= animação da pizza =================
     trocarPizza redesenha e anima só o que mudou em relação ao que estava no SVG:
     - a massa fica; a borda só anima se mudou; o tamanho cresce/encolhe a partir do anterior;
     - ingredientes que saem levantam e somem; os que entram caem vistos de cima: nascem maiores
       ("perto da câmera") e encolhem até pousar, com a sombra se aproximando e um leve achatamento;
     - molho/queijo só trocam se mudaram (o novo aparece por cima do antigo);
     - montagem do zero (massa vazia → sabor): molho em espiral, queijo ralado que cai e derrete,
       ingredientes em ondas (um tipo por vez, varrendo), temperos como chuva fina e o corte das fatias.
     Para não travar o toque, as peças não ganham uma tween cada: um "condutor" por grupo calcula a pose
     de todas a cada quadro e grava só os atributos que mudaram (sem medir caixas nem ler estilos). */
  const TEMPEROS = new Set(['flocos', 'ralado', 'granulado']);
  const atr = (e, n, v) => { const k = '__' + n; if (e[k] !== v) { e[k] = v; if (v == null) e.removeAttribute(n); else e.setAttribute(n, v); } };
  const limita = (u) => (u < 0 ? 0 : u > 1 ? 1 : u);
  function prefixoPizza(svg) { const d = svg.querySelector('defs [id]'); return d ? d.id.slice(0, -1) : null; }
  // guarda os nós do desenho atual: o desenho novo limpa o SVG e eles são reaproveitados na saída (sem clonar)
  function fotografarPizza(svg) {
    const pref = prefixoPizza(svg);
    if (!pref) return null;
    return { pref, metades: $$('.metade', svg), fatias: $('.fatias', svg), borda: $('.borda', svg), linhaMeio: $('.linha-meio', svg) };
  }
  // modo: undefined = anima a diferença; 'entrada' = monta do zero sobre a massa; false = só desenha
  // op.vapor: um vapor suave sobe da pizza quando os ingredientes pousam (montador e primeira pizza do topo)
  function trocarPizza(svg, cfg, modo, op) {
    const velho = svg.__cfg;
    const antes = anima && velho && modo !== false && modo !== 'entrada' ? fotografarPizza(svg) : null;
    if (svg.__tl) { svg.__tl.kill(); svg.__tl = null; }
    desenharPizza(svg, cfg);
    const novo = svg.__cfg = { sabores: (cfg.sabores || [null]).slice(), tamanho: cfg.tamanho, borda: cfg.borda };
    if (!anima || modo === false) return;
    const de = modo === 'entrada' ? { sabores: novo.sabores.map(() => null), tamanho: novo.tamanho, borda: novo.borda } : velho;
    if (de) animarTroca(svg, de, novo, antes, op || {});
  }
  // a pizza estática do primeiro quadro (page.html) vira o ponto de partida da primeira animação do topo
  const ESTATICA = '__estatica';
  function animarTroca(svg, de, para, antes, op) {
    const raiz = $('.raiz', svg), corpo = $('.corpo-pizza', svg), fat = $('.fatias', svg);
    const extras = [];
    const limpar = () => extras.forEach((e) => e.remove());
    const tl = G.timeline({ onComplete: () => { limpar(); svg.__tl = null; } });
    svg.__tl = tl;
    const mola = MV.gsap.mola, saida = MV.gsap.saida;
    // Tudo dentro da pizza anima por atributo (attr) ou por um "condutor" que grava o atributo: o GSAP não lê estilo
    // nenhum (ler getComputedStyle de um SVG recém-desenhado, com centenas de elementos, custava centenas de ms no
    // celular). Os "de" são aplicados na hora, como num fromTo.
    const deAte = (els, de, para, op, pos) => tl.fromTo(els, { attr: de }, Object.assign({ attr: para }, op), pos);
    const escala = (el, de, para, op, pos) => {
      const c = { s: de };
      atr(el, 'transform', 'scale(' + de + ')');
      tl.to(c, Object.assign({ s: para, onUpdate: () => atr(el, 'transform', 'scale(' + c.s.toFixed(4) + ')'), onComplete: () => atr(el, 'transform', null) }, op), pos);
    };
    const pref = prefixoPizza(svg);
    // move um nó do desenho anterior para a camada de saída, apontando gradientes/filtros para o desenho novo
    const inserir = (no, antesDe) => {
      if (!no) return null;
      const g = sv('g', { class: 'saindo', 'aria-hidden': 'true' });
      g.appendChild(no);
      if (antes && antes.pref && pref) [no, ...no.querySelectorAll('[fill^="url"],[stroke^="url"],[filter],[mask],[clip-path]')].forEach((e) => {
        ['fill', 'stroke', 'filter'].forEach((a) => { const v = e.getAttribute(a); if (v && v.indexOf('#' + antes.pref) >= 0) e.setAttribute(a, v.replace('#' + antes.pref, '#' + pref)); });
        e.removeAttribute('mask'); e.removeAttribute('clip-path');
      });
      raiz.insertBefore(g, antesDe || null);
      extras.push(g);
      return g;
    };
    // tamanho: a massa estica a partir do tamanho anterior, com a mola da família (largura e altura em tempos
    // um pouco diferentes: parece massa de verdade sendo aberta)
    if (de.tamanho !== para.tamanho) {
      const k = PPPizza.escala(D, de.tamanho) / PPPizza.escala(D, para.tamanho);
      const c = { x: k, y: k };
      const poe = () => atr(corpo, 'transform', 'scale(' + c.x.toFixed(4) + ' ' + c.y.toFixed(4) + ')');
      poe();
      tl.to(c, { x: 1, duration: dur(0.62), ease: mola, onUpdate: poe }, 0)
        .to(c, { y: 1, duration: dur(0.7), ease: mola, onUpdate: poe, onComplete: () => atr(corpo, 'transform', null) }, 0.05);
    }
    // borda recheada: o anel "infla" (engorda passando do ponto e volta) e o recheio aparece em bolinhas pela volta
    if (de.borda !== para.borda) {
      const novos = $$('.borda path', svg), gb = $('.borda', svg), cor = $('.borda-cor', svg);
      if (novos.length) {
        deAte(novos, { opacity: 0 }, { opacity: 1 }, { duration: dur(0.2), ease: 'power1.out' }, 0);
        escala(gb, 0.95, 1, { duration: dur(0.7), ease: mola }, 0);
        if (cor) deAte(cor, { 'stroke-width': 3 }, { 'stroke-width': 7 }, { duration: dur(0.7), ease: mola }, 0);
        const corRecheio = (borda(para.borda) || {}).cor;
        if (corRecheio && gb) {
          // bolinhas do recheio aparecendo pela volta da borda (cada uma cresce e some no seu lugar)
          const bolhas = sv('g', { class: 'recheio', 'aria-hidden': 'true' }, raiz);
          extras.push(bolhas);
          const n = 12, pos = [];
          for (let k = 0; k < n; k++) { const a = (k / n) * 6.283 + 0.3; const x = f1(Math.cos(a) * 94), y = f1(Math.sin(a) * 94); pos.push({ el: sv('circle', { r: 3.4, fill: corRecheio, stroke: 'rgba(120,70,20,.35)', 'stroke-width': 0.6, transform: 'translate(' + x + ' ' + y + ') scale(0)' }, bolhas), x, y, s: 0 }); }
          const t0 = 0.12, cresce = dur(0.28), some = dur(0.3), passo = dur(0.035);
          const b = { t: 0 }, sobe = G.parseEase('back.out(3)');
          tl.to(b, { t: 1, duration: t0 + n * passo + cresce + some + 0.1, ease: 'none', onUpdate: () => {
            const t = b.t * (t0 + n * passo + cresce + some + 0.1);
            pos.forEach((q, k) => {
              const u = t - t0 - k * passo;
              const s = u <= 0 ? 0 : u < cresce ? 1.25 * sobe(u / cresce) : u < cresce + 0.08 ? 1.25 : u < cresce + 0.08 + some ? 1.25 * (1 - (u - cresce - 0.08) / some) : 0;
              atr(q.el, 'transform', 'translate(' + q.x + ' ' + q.y + ') scale(' + Math.max(0, s).toFixed(3) + ')');
            });
          } }, 0);
        }
      }
      const br = $('.borda-brilho', svg);
      if (br) deAte(br, { 'stroke-dashoffset': 22 }, { 'stroke-dashoffset': 0 }, { duration: dur(0.6), ease: 'sine.out' }, 0.05);
      if (antes && antes.borda && antes.borda.childElementCount) deAte(inserir(antes.borda, $('.metade', svg)), { opacity: 1 }, { opacity: 0 }, { duration: dur(0.3), ease: 'power2.in' }, 0);
    }
    // sabores, metade por metade
    const layout = (de.sabores.length > 1) !== (para.sabores.length > 1);
    const idx = para.sabores.map((_, i) => i).filter((i) => layout || para.sabores[i] !== de.sabores[i]);
    const tinhaSabor = de.sabores.some((x) => x && x !== ESTATICA), temSabor = para.sabores.some(Boolean);
    if (idx.length) {
      const velhas = antes ? (layout ? antes.metades.map((m, k) => [m, k]) : idx.map((i) => [antes.metades[i], i]).filter(([m]) => m)) : [];
      const mudouBase = (i) => {
        if (layout) return true;
        const a = analisar(sabor(para.sabores[i])), b = analisar(sabor(de.sabores[i]));
        return !(a && b && a.base === b.base && a.queijo === b.queijo);
      };
      // molho/queijo antigos ficam por baixo enquanto os novos aparecem (só onde mudaram)
      velhas.forEach(([m, i]) => {
        if (!de.sabores[i] || (!layout && !mudouBase(i))) return;
        ['.base', '.queijo'].forEach((s) => { const no = m.querySelector(s); if (no) inserir(no, $('.metade', svg)); });
      });
      // ingredientes antigos se espalham para fora e somem, abrindo espaço para os novos caírem
      let tEntra = 0;
      velhas.forEach(([m]) => {
        const tops = m.querySelector('.tops');
        if (tops && tops.childElementCount) { espalhar(tl, inserir(tops, fat)); tEntra = dur(0.14); }
      });
      let caiu = false;
      // meio a meio: o cortador passa pela linha do meio e as metades se afastam um pouco e voltam
      const meioAgora = layout && para.sabores.length > 1;
      const tCorte = meioAgora ? dur(0.42) : 0;
      idx.forEach((i) => {
        const gm = $('.metade.m' + i, svg);
        if (!gm) return;
        const base = $('.base', gm), queijo = $('.queijo', gm);
        const vazioAntes = layout ? !tinhaSabor : !de.sabores[i];
        if (vazioAntes && para.sabores[i]) {
          // montagem do zero nesta metade
          if (base) espiralMolho(tl, svg, base, 0);
          if (queijo) chuvaQueijo(tl, gm, queijo, i, para.sabores.length > 1, 0.3);
          caiu = cairIngredientes(tl, gm, queijo ? 0.66 : 0.4) || caiu;
        } else {
          if (mudouBase(i)) deAte([base, queijo].filter(Boolean), { opacity: 0 }, { opacity: 1 }, { duration: dur(0.38), ease: 'power1.inOut' }, 0.04);
          caiu = cairIngredientes(tl, gm, Math.max(tEntra, tCorte)) || caiu;
        }
      });
      // linha do meio
      const lm = $('.linha-meio', svg);
      if (meioAgora && lm) cortarAoMeio(tl, svg, lm);
      else if (layout && lm) { lm.setAttribute('stroke-dasharray', 180); deAte(lm, { 'stroke-dashoffset': 180 }, { 'stroke-dashoffset': 0 }, { duration: dur(0.35), ease: 'power2.out' }, 0.05); }
      if (layout && !lm && antes && antes.linhaMeio) deAte(inserir(antes.linhaMeio), { opacity: 1 }, { opacity: 0 }, { duration: dur(0.25) }, 0);
      // fatias: cortadas no fim da primeira montagem; somem se a pizza ficou sem sabor
      if (!tinhaSabor && temSabor && fat) cortarFatias(tl, fat, Math.max(0.8, tl.duration() - 0.1));
      if (tinhaSabor && !temSabor && antes && antes.fatias && antes.fatias.childElementCount) deAte(inserir(antes.fatias), { opacity: 1 }, { opacity: 0 }, { duration: dur(0.25) }, 0);
      // vapor suave quando tudo pousou (só quando entrou sabor)
      if (op.vapor && caiu && temSabor) vaporSobe(tl, raiz, Math.max(0.5, tl.duration() - dur(0.25)), extras);
    }
    if (!tl.getChildren().length) { tl.kill(); limpar(); svg.__tl = null; }
  }
  // as peças da camada antiga saem do centro para fora, girando um pouco e diminuindo, enquanto a camada some
  function espalhar(tl, g) {
    const pecas = $$('.peca', g).map((p) => {
      const x = +p.getAttribute('data-x') || 0, y = +p.getAttribute('data-y') || 0, d = Math.hypot(x, y) || 1;
      const h = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      return { p, x, y, r: +p.getAttribute('data-r') || 0, s: +p.getAttribute('data-s') || 1.3, ux: x / d, uy: y / d, giro: (h - 0.5) * 70 * MV.forca, longe: 10 + h * 10 };
    });
    const c = { u: 0 };
    tl.to(c, { u: 1, duration: dur(0.3), ease: 'power2.in', onUpdate: () => {
      const u = c.u;
      for (const q of pecas) atr(q.p, 'transform', 'translate(' + f1(q.x + q.ux * q.longe * u) + ' ' + f1(q.y + q.uy * q.longe * u) + ') rotate(' + Math.round(q.r + q.giro * u) + ') scale(' + (q.s * (1 - 0.3 * u)).toFixed(2) + ')');
      atr(g, 'opacity', (1 - u * u).toFixed(3));
    } }, 0);
  }
  // cortador de pizza descendo pela linha do meio; no fim as metades se afastam e voltam com a mola da família
  function cortarAoMeio(tl, svg, lm) {
    const m0 = $('.metade.m0', svg), m1 = $('.metade.m1', svg);
    const raiz = $('.raiz', svg);
    const cort = sv('g', { class: 'cortador', 'aria-hidden': 'true', opacity: 0 }, raiz);
    sv('circle', { r: 7.5, fill: '#E9E6E1', stroke: '#8C8478', 'stroke-width': 1.4 }, cort);
    sv('circle', { r: 2, fill: '#8C8478' }, cort);
    const c = { y: -96 }, d = dur(0.42);
    lm.setAttribute('stroke-dasharray', 180);
    tl.fromTo(lm, { attr: { 'stroke-dashoffset': 180 } }, { attr: { 'stroke-dashoffset': 0 }, duration: d, ease: 'power1.inOut' }, 0.02)
      .set(cort, { attr: { opacity: 1 } }, 0.02)
      .to(c, { y: 96, duration: d, ease: 'power1.inOut', onUpdate: () => atr(cort, 'transform', 'translate(0 ' + f1(c.y) + ') rotate(' + Math.round(c.y * 4) + ')') }, 0.02)
      .to(cort, { attr: { opacity: 0 }, duration: dur(0.12) }, 0.02 + d)
      .add(() => cort.remove(), 0.16 + d);
    if (!m0 || !m1) return;
    const a = { u: 0 };
    const poe = () => { const u = Math.max(0, a.u) * 7 * MV.forca; atr(m0, 'transform', u ? 'translate(' + f1(-u) + ' 0)' : null); atr(m1, 'transform', u ? 'translate(' + f1(u) + ' 0)' : null); };
    tl.to(a, { u: 1, duration: dur(0.2), ease: 'power2.out', onUpdate: poe }, d)
      .to(a, { u: 0, duration: dur(0.6), ease: MV.gsap.mola, onUpdate: poe, onComplete: () => { a.u = 0; poe(); } }, d + dur(0.2));
  }
  // vapor: três fios ondulados sobem da pizza e se desfazem (some sozinho; nada de filtro)
  function vaporSobe(tl, raiz, t0, extras) {
    const g = sv('g', { class: 'vapor', 'aria-hidden': 'true', fill: 'none', stroke: 'rgba(255,255,255,.8)', 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: 0 }, raiz);
    extras.push(g);
    const fios = [-24, 2, 26].map((x, k) => sv('path', { d: 'M' + x + ',' + (6 - k * 6) + ' c-6,-8 6,-14 0,-22 c-6,-8 6,-14 0,-22', opacity: 0 }, g));
    tl.set(g, { attr: { opacity: 1 } }, t0);
    fios.forEach((p, k) => {
      const c = { y: 0 };
      tl.to(c, { y: -26, duration: dur(1.1), ease: 'sine.out', onUpdate: () => atr(p, 'transform', 'translate(0 ' + c.y.toFixed(1) + ')') }, t0 + k * dur(0.14))
        .to(p, { keyframes: [{ attr: { opacity: 0.75 }, duration: dur(0.35), ease: 'sine.out' }, { attr: { opacity: 0 }, duration: dur(0.6), ease: 'sine.in' }] }, t0 + k * dur(0.14));
    });
  }
  // ingredientes em ondas, um tipo por vez (na ordem das camadas), varrendo da esquerda para a direita;
  // fios (barbecue, chocolate) são desenhados depois; temperos caem por último, como chuva fina
  function cairIngredientes(tl, gm, t0) {
    const grupos = new Map();
    $$('.peca', gm).forEach((p) => { const k = p.getAttribute('data-k'); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(p); });
    const lista = [...grupos.values()], pecas = [];
    let t = t0;
    const onda = (g, chuva) => {
      const ord = g.map((p) => {
        const x = +p.getAttribute('data-x') || 0, y = +p.getAttribute('data-y') || 0, s = +p.getAttribute('data-s') || 1.3, r = (+p.getAttribute('data-r') || 0) * Math.PI / 180;
        // a sombra começa longe e larga (peça alta) e vem até o contato; deslocamento do mundo → espaço girado da peça
        const ca = Math.cos(-r), sa = Math.sin(-r);
        return { p, x, h: Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1, sx: (7 * ca - 9 * sa) / s, sy: (7 * sa + 9 * ca) / s };
      });
      ord.sort(chuva ? (a, b) => a.h - b.h : (a, b) => a.x - b.x);
      const passo = (chuva ? Math.min(0.012, 0.3 / ord.length) : Math.min(0.03, 0.26 / ord.length)) * MV.dur;
      ord.forEach((o, k) => {
        const top = o.p.querySelector('.top'), sombra = o.p.querySelector('.top-sombra'), imp = o.p.querySelector('.impacto');
        const leve = o.p.getAttribute('data-peso') === 'leve';
        // giro leve na queda: os leves rodopiam mais; os pesados só acertam o ângulo ao pousar
        const giro = chuva ? 0 : (leve ? 28 : 11) * (k % 2 ? -1 : 1) * MV.forca;
        pecas.push({ top, sombra, imp, t: t + k * passo, chuva, leve, ini: chuva ? 1.3 : leve ? 1.45 : 1.75, dur: (chuva ? 0.22 : leve ? 0.42 : 0.32) * MV.dur, giro, sx: o.sx, sy: o.sy, op: sombra ? sombra.getAttribute('opacity') : null });
      });
    };
    lista.filter((g) => !TEMPEROS.has(g[0].getAttribute('data-f'))).forEach((g) => { onda(g, false); t += dur(0.09); });
    const fios = $$('.fio', gm);
    fios.forEach((p, i) => {
      const L = p.getTotalLength ? p.getTotalLength() : 600;
      p.setAttribute('stroke-dasharray', L + ' ' + L);
      tl.fromTo(p, { attr: { 'stroke-dashoffset': L } }, { attr: { 'stroke-dashoffset': 0 }, duration: dur(0.7), ease: 'power2.inOut', onComplete: () => { p.removeAttribute('stroke-dasharray'); p.removeAttribute('stroke-dashoffset'); } }, t + i * 0.02);
    });
    if (fios.length) t += dur(0.14);
    lista.filter((g) => TEMPEROS.has(g[0].getAttribute('data-f'))).forEach((g) => { onda(g, true); t += dur(0.06); });
    if (!pecas.length) return fios.length > 0;
    posicionarPecas(pecas, -1);
    // durante a queda o grupo fica sem o filtro de sombra (refazê-lo a cada quadro pesa); as sombras elípticas
    // já dão profundidade e o filtro volta quando tudo pousa
    const tg = $('.tops', gm), filtro = tg && tg.getAttribute('filter');
    if (filtro) tg.removeAttribute('filter');
    const fim = Math.max(...pecas.map((q) => q.t + q.dur)) + 0.25 + QUIQUE;
    const c = { t: t0 };
    tl.to(c, { t: fim, duration: fim - t0, ease: 'none', onUpdate: () => posicionarPecas(pecas, c.t), onComplete: () => { posicionarPecas(pecas, Infinity); if (filtro && tg.isConnected) tg.setAttribute('filter', filtro); } }, t0);
    return true;
  }
  const QUIQUE = 0.2; // o quique depois do impacto (s)
  // pose de cada peça no instante t: escala caindo (aceleração), giro, sombra se aproximando, achatamento e anel no
  // impacto e um quique curto (a peça sobe um pouco, vista de cima = cresce, e pousa de novo)
  function posicionarPecas(pecas, t) {
    for (const q of pecas) {
      const v = (t - q.t) / q.dur;
      if (v < 0) { atr(q.top, 'opacity', '0'); if (q.sombra) atr(q.sombra, 'opacity', '0'); continue; }
      if (v < 1) {
        const e = q.leve && !q.chuva ? Math.sin(v * Math.PI / 2) : v * v;
        const s = q.ini + (1 - q.ini) * e, g = q.giro * (1 - e);
        atr(q.top, 'transform', (g ? 'rotate(' + g.toFixed(1) + ') ' : '') + 'scale(' + s.toFixed(3) + ')');
        atr(q.top, 'opacity', limita((t - q.t) / 0.06).toFixed(2));
        if (q.sombra) {
          atr(q.sombra, 'transform', 'translate(' + (q.sx * (1 - e)).toFixed(2) + ' ' + (q.sy * (1 - e)).toFixed(2) + ') scale(' + (1.7 - 0.7 * e).toFixed(3) + ')');
          atr(q.sombra, 'opacity', (+(q.op || 0.15) * e).toFixed(3));
        }
        continue;
      }
      // pousou: achata um instante (só os pesados), quica uma vez e o anel de impacto se abre
      const d = t - q.t - q.dur;
      const pesado = !q.leve && !q.chuva;
      let sq = 1;
      if (pesado && d < 0.1) sq = 1 + 0.07 * Math.sin(limita(d / 0.1) * Math.PI);
      else if (pesado && d < 0.1 + QUIQUE) sq = 1 + 0.045 * MV.forca * Math.sin(limita((d - 0.1) / QUIQUE) * Math.PI);
      atr(q.top, 'transform', sq !== 1 ? 'scale(' + sq.toFixed(3) + ')' : null);
      atr(q.top, 'opacity', null);
      if (q.sombra) { atr(q.sombra, 'transform', null); atr(q.sombra, 'opacity', q.op); }
      if (q.imp && pesado) {
        const u = limita(d / 0.22);
        atr(q.imp, 'transform', u < 1 ? 'scale(' + (0.4 + 1.7 * u).toFixed(3) + ')' : null);
        atr(q.imp, 'opacity', u < 1 ? (0.32 * (1 - u)).toFixed(3) : '0');
      }
    }
  }
  // molho espalhado em espiral pela concha: máscara com uma espiral grossa que se desenha do centro para fora
  function espiralMolho(tl, svg, baseG, t0) {
    const defs = $('defs', svg);
    if (!defs) return;
    const id = 'molho' + (++uidSvg);
    const mask = sv('mask', { id, maskUnits: 'userSpaceOnUse', x: -130, y: -130, width: 260, height: 260 }, defs);
    let d = '';
    for (let k = 0; k <= 160; k++) { const u = k / 160, th = u * 3.2 * 6.283, r = 1 + 99 * u; d += (k ? ' L' : 'M') + f1(Math.cos(th) * r) + ',' + f1(Math.sin(th) * r); }
    const p = sv('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': 36, 'stroke-linecap': 'butt', 'stroke-linejoin': 'round' }, mask); const centro = sv('circle', { r: 19, fill: '#fff', opacity: 0 }, mask);
    const L = p.getTotalLength();
    baseG.setAttribute('mask', 'url(#' + id + ')');
    p.setAttribute('stroke-dasharray', L + ' ' + L);
    tl.fromTo(p, { attr: { 'stroke-dashoffset': L } }, { attr: { 'stroke-dashoffset': 0 }, duration: 0.5, ease: 'power1.inOut', onComplete: () => { baseG.removeAttribute('mask'); mask.remove(); } }, t0);
    tl.to(centro, { attr: { opacity: 1 }, duration: 0.05, ease: 'none' }, t0);   // a primeira concha cobre o centro
  }
  // queijo ralado cai e derrete: fiapos caem, a camada lisa aparece por baixo e os fiapos somem
  function chuvaQueijo(tl, gm, queijoG, mi, meio, t0) {
    const lado = meio ? (mi === 0 ? -1 : 1) : 0;
    const rng = rngDe('ralado' + mi);
    const g = sv('g', { class: 'ralado' });
    gm.insertBefore(g, queijoG.nextSibling);
    const fiapos = pontosNaMetade(meio ? 22 : 40, rng, lado, 78).map(([x, y], k) => {
      const a = Math.round(rng() * 180), c = 3.2 + rng() * 2.6;
      const e = sv('path', { d: 'M' + f1(-c) + ',0 q' + f1(c) + ',' + f1(-1.4 - rng()) + ' ' + f1(c * 2) + ',0', fill: 'none', stroke: rng() > 0.5 ? '#F7DE8E' : '#F2CB68', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0 }, g);
      return { e, x: f1(x), y: f1(y), a, t: rng() * 0.28 };
    });
    const c = { t: 0 };
    tl.to(c, { t: 0.5, duration: 0.5, ease: 'none', onUpdate: () => fiapos.forEach((f) => {
      const v = limita((c.t - f.t) / 0.22), s = 1.6 - 0.6 * v * v;
      atr(f.e, 'transform', 'translate(' + f.x + ' ' + f.y + ') rotate(' + f.a + ') scale(' + s.toFixed(3) + ')');
      atr(f.e, 'opacity', limita((c.t - f.t) / 0.05).toFixed(2));
    }) }, t0)
      .fromTo(queijoG, { attr: { opacity: 0 } }, { attr: { opacity: 1 }, duration: 0.32, ease: 'power1.inOut' }, t0 + 0.26)
      .fromTo(g, { attr: { opacity: 1 } }, { attr: { opacity: 0 }, duration: 0.26, ease: 'power1.in', immediateRender: false, onComplete: () => g.remove() }, t0 + 0.38);
  }
  // corte das fatias: cada linha é "riscada" do centro para a borda, uma depois da outra
  function cortarFatias(tl, fat, t0) {
    const linhas = $$('line', fat);
    if (!linhas.length) return;
    linhas.forEach((l) => l.setAttribute('stroke-dasharray', 92));
    tl.fromTo(linhas, { attr: { 'stroke-dashoffset': 92 } }, { attr: { 'stroke-dashoffset': 0 }, duration: 0.18, ease: 'power1.out', stagger: 0.04 }, t0);
  }

  const CACHE_MINI = {};
  function miniSVG(cfg, extraClass) {
    const chave = JSON.stringify(cfg);
    if (!CACHE_MINI[chave]) {
      const s = document.createElementNS(NS, 'svg');
      s.setAttribute('viewBox', '-104 -104 208 208');
      desenharPizza(s, cfg, { mini: true });
      CACHE_MINI[chave] = s.innerHTML;
    }
    return '<svg viewBox="-104 -104 208 208" class="' + (extraClass || '') + '" aria-hidden="true">' + CACHE_MINI[chave] + '</svg>';
  }
  const CACHE_THUMB = {};
  // miniatura de verdade: o desenho do sabor vira imagem (blob). Cada uma custa alguns ms (centenas de elementos),
  // então nenhuma é feita ao montar a lista: a lista sai com um rascunho desenhado (massa, base e queijo do sabor) e
  // a miniatura chega quando o item se aproxima da tela, em pedaços curtos; no tempo ocioso as outras ficam prontas
  const chaveThumb = (id) => JSON.stringify({ sabores: [id], tamanho: 'grande', borda: 'sem' });
  function thumbURL(id) {
    const chave = chaveThumb(id);
    if (!CACHE_THUMB[chave]) {
      miniSVG({ sabores: [id], tamanho: 'grande', borda: 'sem' });
      CACHE_THUMB[chave] = URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="-104 -104 208 208">' + CACHE_MINI[chave] + '</svg>'], { type: 'image/svg+xml' }));
    }
    return CACHE_THUMB[chave];
  }
  const CACHE_RASCUNHO = {};
  function rascunhoSabor(s) {
    const a = analisar(s) || { base: 'molho', queijo: true };
    const k = a.base + (a.queijo ? 'q' : '');
    if (!CACHE_RASCUNHO[k]) CACHE_RASCUNHO[k] = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-104 -104 208 208"><circle r="99" fill="#D89D55" stroke="#9C6229" stroke-width="1.6"/><circle r="88" fill="' + (COR_BASE[a.base] || '#C23A1E') + '"/>' + (a.queijo ? '<circle r="80" fill="#F2CF72"/><ellipse cx="-30" cy="-26" rx="14" ry="10" fill="#E2A946" opacity=".35"/><ellipse cx="28" cy="24" rx="12" ry="8" fill="#E2A946" opacity=".3"/>' : '') + '<g stroke="rgba(90,45,10,.18)" stroke-width="1.4"><path d="M0,-90V90M-90,0H90M-64,-64L64,64M64,-64L-64,64"/></g></svg>');
    return CACHE_RASCUNHO[k];
  }
  function thumbSabor(s, cls) {
    if (window.PPFotos ? PPFotos.noCartao(s.foto) : s.foto) return window.PPFotos ? PPFotos.img(s.foto, cls) : '<img src="' + esc(s.foto) + '" alt="" loading="lazy" class="' + (cls || '') + '">';
    if (CACHE_THUMB[chaveThumb(s.id)]) return '<img src="' + CACHE_THUMB[chaveThumb(s.id)] + '" alt="" decoding="async" class="pz-thumb ' + (cls || '') + '">';
    return '<img src="' + rascunhoSabor(s) + '" alt="" decoding="async" class="pz-thumb ' + (cls || '') + '" data-thumb="' + esc(s.id) + '">';
  }
  const filaThumb = [], vistos = new Set();
  let obsThumb = null, rodandoThumb = false;
  function observaThumbs(raiz) {
    vistos.forEach((i) => { if (!i.isConnected) { if (obsThumb) obsThumb.unobserve(i); vistos.delete(i); } });
    const imgs = $$('img[data-thumb]', raiz);
    if (!imgs.length) return;
    if (!('IntersectionObserver' in window)) { filaThumb.push(...imgs); rodaThumbs(); return; }
    if (!obsThumb) obsThumb = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) { obsThumb.unobserve(e.target); vistos.delete(e.target); filaThumb.unshift(e.target); } });
      rodaThumbs();
    }, { rootMargin: '320px 0px' });
    imgs.forEach((i) => { vistos.add(i); obsThumb.observe(i); });
  }
  function rodaThumbs() {
    if (rodandoThumb) return;
    rodandoThumb = true;
    const passo = () => {
      const t0 = performance.now();
      while (filaThumb.length && performance.now() - t0 < 12) {
        const img = filaThumb.shift();
        if (!img.isConnected || !img.dataset.thumb) continue;
        img.src = thumbURL(img.dataset.thumb);
        img.removeAttribute('data-thumb');
        if (anima) img.classList.add('chegou');
      }
      if (filaThumb.length) setTimeout(passo, 0); else rodandoThumb = false;
    };
    proximoQuadro(passo);
  }
  // tempo ocioso: deixa prontas as miniaturas que faltam (um pouco por vez), para a lista do montador abrir pronta
  function preparaThumbs() {
    const faltam = D.sabores.filter((s) => s.ativo !== false && !CACHE_THUMB[chaveThumb(s.id)] && !(window.PPFotos ? PPFotos.noCartao(s.foto) : s.foto)).map((s) => s.id);
    const vez = (dl) => {
      let n = 0;
      while (faltam.length && (dl.timeRemaining() > 6 || (dl.didTimeout && n < 1))) { thumbURL(faltam.shift()); n++; }
      if (faltam.length) ocioso(vez, 4000);
    };
    if (faltam.length) ocioso(vez, 4000);
  }

  /* ================= topo, status, textos dinâmicos ================= */
  function renderStatus() {
    const st = statusAgora();
    const el = $('#status');
    el.classList.toggle('aberto', st.aberto);
    el.lastElementChild.textContent = st.texto;
    $('#avisoTeste').hidden = !(D.config.modoTeste && !st.aberto);
  }
  function renderTextos() {
    const c = D.config;
    const n = D.sabores.filter((s) => s.ativo !== false).length;
    $('#heroSub').textContent = MARCA && MARCA.frase ? MARCA.frase : 'São ' + n + ' sabores, meio a meio e borda recheada. Você vê como fica, e o pedido cai direto no nosso WhatsApp.';
    if (MESA) MESA.ajustaTextos();
    $('#metaTempo').textContent = 'Entrega ' + c.tempoEntrega;
    $('#faqFone').textContent = c.telefoneFixo;
    $('#rodEnd').textContent = c.endereco;
    $('#rodFone').textContent = c.telefoneFixo;
    $('#rodZap').textContent = foneFmt(c.whatsapp);
    $('#rodInsta').textContent = '@' + c.instagram;
    $('#rodInsta').href = 'https://www.instagram.com/' + encodeURIComponent(c.instagram) + '/';
    $('#rodFamilia').textContent = MARCA && MARCA.historia ? MARCA.historia : c.fundadora || c.ceo ? 'Pizzaria de família.' + (c.fundadora ? ' Fundadora: ' + c.fundadora + '.' : '') + (c.ceo ? ' CEO: ' + c.ceo + '.' : '') : 'Feito com carinho, do forno direto para a sua casa.';
    const hoje = new Date().getDay();
    $('#rodHor').innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) => {
      const h = D.horarios.find((x) => x.dia === d);
      return '<li class="' + (d === hoje ? 'hoje' : '') + '"><span>' + DIAS[d] + '</span><span>' + (h && h.aberto ? h.abre + ' às ' + h.fecha : 'Fechado') + '</span></li>';
    }).join('');
    const nomes = D.sabores.filter((s) => s.ativo !== false && (s.novo || s.cat === 'premium' || s.cat === 'doces')).slice(0, 18).map((s) => s.nome);
    const seq = [];
    nomes.forEach((nm, i) => { seq.push('<span>' + esc(nm) + '</span>'); if (i % 5 === 4) seq.push('<span class="huum">' + esc(MARCA && MARCA.bordao !== undefined ? MARCA.bordao || '★' : 'HUUUUMMM') + '</span>'); });
    $('#marquee').innerHTML = seq.join('') + seq.join('');
  }
  const foneFmt = (n) => { const d = String(n || '').replace(/\D/g, ''); return d.length === 11 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7) : d.length === 10 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6) : d; };

  /* ================= hero ================= */
  // vitrine do topo: a sequência da casa quando os sabores existem; senão, montada com o cardápio da empresa
  const HERO_SEQ = (() => {
    const ok = (ids) => ids.every((id) => { const x = D.sabores.find((s) => s.id === id); return x && x.ativo !== false; });
    // a sequência da casa é da empresa original (Pereira); as outras empresas ganham a vitrine pelo cardápio delas
    const legado = (() => { try { return !!JSON.parse(document.getElementById('pp-empresa').textContent).legado; } catch (e) { return true; } })();
    const casa = [
      { s: ['promo-calabresa'], r: 'Calabresa', sub: 'inteira' },
      { s: ['costela-premium', 'pereira'], r: 'Costela + Pereira', sub: 'meio a meio' },
      { s: ['portuguesa'], r: 'Portuguesa', sub: 'borda catupiry', b: 'catupiry' },
      { s: ['morango-ninho', 'pistache-chocolate'], r: 'Morango Ninho + Pistache', sub: 'doce, meio a meio' },
      { s: ['brasil'], r: 'Brasil', sub: 'Copa 2026' }
    ].filter((x) => legado && ok(x.s) && (!x.b || D.bordas.some((bb) => bb.id === x.b && bb.ativo !== false)));
    if (casa.length >= 3) return casa;
    const ativos = D.sabores.filter((x) => x.ativo !== false && PPPizza.tamanhos(D).some((t) => precoSabor(x, t.id) != null)).sort((x, y) => (y.novo ? 1 : 0) - (x.novo ? 1 : 0));
    const seq = ativos.slice(0, 4).map((x) => ({ s: [x.id], r: x.nome, sub: 'inteira' }));
    if (ativos.length >= 6) seq.splice(1, 0, { s: [ativos[4].id, ativos[5].id], r: ativos[4].nome + ' + ' + ativos[5].nome, sub: 'meio a meio' });
    return seq.length ? seq : [{ s: [null], r: '', sub: '' }];
  })();
  let heroI = 0, heroTimer = null, heroVisivel = true, heroLoops = [], seloGiro = null;
  function sincronizaHeroMotion() {
    const naTela = heroVisivel && !document.hidden, rodar = naTela && !CELULAR.matches;
    heroLoops.forEach((t) => rodar ? t.resume() : t.pause());
    // o selo aparece também no celular: só depende do topo estar na tela
    if (seloGiro) { if (naTela) seloGiro.resume(); else seloGiro.pause(); }
  }
  function ajustaHeroResponsivo() {
    const box = $('#flutuantes');
    if (box) box.hidden = CELULAR.matches;
    sincronizaHeroMotion();
  }
  function heroMostra(i, anim, op) {
    const it = HERO_SEQ[i % HERO_SEQ.length];
    const sabs = it.s.filter((id) => sabor(id));
    if (!sabs.length) return;
    const cfg = { sabores: sabs, tamanho: 'grande', borda: it.b && D.bordas.some((x) => x.id === it.b) ? it.b : 'sem' };
    trocarPizza($('#heroPizza'), cfg, anim ? undefined : false, op);
    $('#heroRotulo').innerHTML = '<span>' + esc(it.r) + '</span><small>' + esc(it.sub) + '</small>';
  }
  // primeira pizza do topo (a primeira coisa que o app faz): a pizza estática do primeiro quadro (page.html) ganha o
  // sabor da vitrine e os ingredientes caem por cima dela; sem animação, só desenha
  function heroPrimeira() {
    const svg = $('#heroPizza');
    if (!svg) return;
    if (anima && $('.pz-estatica', svg)) svg.__cfg = { sabores: [ESTATICA], tamanho: 'grande', borda: 'sem' };
    heroMostra(0, anima, { vapor: true });
  }
  function heroCiclo() {
    clearInterval(heroTimer);
    if (!anima) return;
    heroTimer = setInterval(() => {
      if (!heroVisivel || document.hidden) return;
      heroI++; heroMostra(heroI, true);
    }, 3600);
  }
  function heroFlutuantes() {
    const box = $('#flutuantes');
    const itens = [
      { spec: { f: 'tomate', r: 9 }, x: 52, y: 14, s: 3.2 },
      { spec: { f: 'rucula' }, x: 93, y: 22, s: 3 },
      { spec: { f: 'calabresa' }, x: 96, y: 74, s: 3 },
      { spec: { f: 'azeitona' }, x: 49, y: 86, s: 3.4 },
      { spec: { f: 'cogumelo' }, x: 72, y: 94, s: 2.6 },
      { spec: { f: 'biquinho' }, x: 88, y: 50, s: 3 }
    ];
    heroLoops.forEach((t) => t.kill());
    heroLoops = [];
    box.innerHTML = '';
    if (CELULAR.matches) { ajustaHeroResponsivo(); return; } // no celular eles nem aparecem (economiza o desenho)
    const rng = rngDe('flutua');
    itens.forEach((it, i) => {
      const d = document.createElement('div');
      d.className = 'flutua';
      d.style.left = it.x + '%';
      d.style.top = it.y + '%';
      const s = document.createElementNS(NS, 'svg');
      s.setAttribute('viewBox', '-10 -10 20 20');
      s.setAttribute('width', String(Math.round(it.s * 14)));
      s.setAttribute('height', String(Math.round(it.s * 14)));
      desenharTop(sv('g', {}, s), it.spec, rng, false);
      d.appendChild(s);
      d.dataset.prof = String(0.4 + (i % 3) * 0.35);
      box.appendChild(d);
    });
    ajustaHeroResponsivo();
    if (!anima) return;
    $$('.flutua', box).forEach((d, i) => {
      G.from(d, { scale: 0, opacity: 0, rotation: -90 * MV.forca, duration: dur(0.8), delay: 0.3 + i * 0.08, ease: MV.gsap.mola });
      heroLoops.push(G.to(d.firstChild, { y: '+=' + (8 + i * 2), rotation: i % 2 ? 12 : -12, duration: 2.4 + i * 0.3, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
    });
    sincronizaHeroMotion();
    if (FINO) {
      const qs = $$('.flutua', box).map((d) => ({ d, x: G.quickTo(d, 'x', { duration: 0.8, ease: 'power3' }), y: G.quickTo(d, 'y', { duration: 0.8, ease: 'power3' }) }));
      const palcoQx = G.quickTo('#heroPizza', 'x', { duration: 1, ease: 'power3' });
      const palcoQy = G.quickTo('#heroPizza', 'y', { duration: 1, ease: 'power3' });
      $('.hero').addEventListener('pointermove', (e) => {
        const cx = e.clientX / window.innerWidth - 0.5, cy = e.clientY / window.innerHeight - 0.5;
        qs.forEach((q) => { const p = +q.d.dataset.prof; q.x(cx * 60 * p); q.y(cy * 50 * p); });
        palcoQx(cx * -10); palcoQy(cy * -8);
      });
    }
  }
  // A entrada do topo não esconde nada: título, frase e botões já estão na tela desde o primeiro quadro (sem esperar
  // o script). A tábua girando e o risco sob "A gente assa" são CSS (page.html); aqui ficam só os enfeites que rodam
  // depois: o selo girando, os ingredientes flutuantes e a paralaxe da rolagem.
  function heroIntro() {
    if (!anima) return;
    // o selo só gira enquanto o topo está na tela (sincronizaHeroMotion pausa fora dela)
    seloGiro = G.to('#seloGiro', { rotation: 360, duration: 80, repeat: -1, ease: 'none' });
    sincronizaHeroMotion();
    if (window.ScrollTrigger) {
      G.to('#heroPalco .tabua, #heroPizza', { yPercent: 14, rotation: 35, scale: 0.88, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 0.6 } });
      G.to('.hero-txt', { y: -60, opacity: 0.25, ease: 'none', scrollTrigger: { trigger: '.hero', start: '30% top', end: 'bottom top', scrub: 0.6 } });
      window.ScrollTrigger.create({ trigger: '.hero', start: 'top bottom', end: 'bottom top', onToggle: (s) => { heroVisivel = s.isActive; sincronizaHeroMotion(); } });
    }
  }

  /* ================= promoções (vitrine) ================= */
  function padraoDoSlot(slot, k) {
    if (slot.padrao && slot.padrao.length) return slot.padrao[k] || slot.padrao[0];
    if (slot.tipo === 'item') return slot.itens[0] || (D.adicionais.find((a) => a.tipo === 'bebida') || {}).id;
    if (slot.sabores.length) return slot.sabores[0];
    const s = D.sabores.find((x) => saborDisp(x, slot.tamanho || 'grande') && (!slot.categorias.length || slot.categorias.includes(x.cat)));
    return s && s.id;
  }
  function renderPromos() {
    const ativas = D.promocoes.filter((p) => p.ativa);
    const pista = $('#pista');
    if (!ativas.length) { pista.innerHTML = '<p class="dica">Nenhuma promoção ativa hoje.</p>'; return; }
    pista.innerHTML = ativas.map((p) => {
      let vis = '';
      if (p.condicao.tipo === 'itens') {
        p.condicao.slots.forEach((sl) => {
          for (let k = 0; k < sl.qtd; k++) {
            const pid = padraoDoSlot(sl, k);
            if (sl.tipo === 'pizza' && sabor(pid)) vis += miniSVG({ sabores: [pid], tamanho: sl.tamanho || 'grande', borda: 'sem' }, sl.tamanho === 'broto' ? 'broto' : '');
            else if (sl.tipo === 'item') vis += '<span class="garrafa"></span>';
          }
        });
      }
      const r = p.recompensa;
      const preco = r.tipo === 'preco_fixo' ? '<small>R$</small>' + Math.floor(r.valor) + (r.valor % 1 ? '<small>,' + String(Math.round((r.valor % 1) * 100)).padStart(2, '0') + '</small>' : '')
        : r.tipo === 'desconto_pct' ? r.valor + '<small>% off</small>'
        : r.tipo === 'desconto_valor' ? '<small>-R$</small>' + r.valor
        : r.tipo === 'frete_gratis' ? '<span style="font-size:36px">Frete grátis</span>'
        : r.tipo === 'borda_gratis' ? '<span style="font-size:36px">Borda grátis</span>'
        : '<span style="font-size:36px">Brinde</span>';
      const quando = descQuando(p.quando);
      const podeMontar = p.condicao.tipo === 'itens' && p.condicao.slots.every((sl) => padraoDoSlot(sl, 0));
      return '<article class="cupom"><div class="nome">' + esc(p.nome) + (p.exemplo ? tagExemplo() : '') + '</div>' +
        '<div class="preco num">' + preco + '</div><span class="picote" aria-hidden="true"></span>' +
        '<p class="desc">' + esc(p.descricao) + (quando ? '<br><b>' + esc(quando) + '</b>' : '') + '</p>' +
        '<div class="mini-pizzas" aria-hidden="true">' + vis + '</div>' +
        (podeMontar ? '<button class="btn" type="button" data-combo="' + esc(p.id) + '">Quero esse combo <span class="seta" aria-hidden="true">→</span></button>' : '<a class="btn btn-ghost" href="#montar">Montar pedido</a>') +
        '</article>';
    }).join('');
  }
  function descQuando(q) {
    const partes = [];
    if (q.dias && q.dias.length && q.dias.length < 7) partes.push(q.dias.map((d) => DIAS_C[d]).join(', '));
    if (q.horaIni || q.horaFim) partes.push((q.horaIni || '') + '–' + (q.horaFim || ''));
    if (q.canal && q.canal !== 'todos') partes.push('só ' + q.canal);
    if (q.cupom) partes.push('cupom ' + q.cupom);
    return partes.join(' · ');
  }
  function addCombo(id) {
    const p = D.promocoes.find((x) => x.id === id);
    if (!p) return;
    p.condicao.slots.forEach((sl) => {
      for (let k = 0; k < sl.qtd; k++) {
        const pid = padraoDoSlot(sl, k);
        if (sl.tipo === 'pizza') addCarrinho({ tipo: 'pizza', tamanho: sl.tamanho || 'grande', sabores: [pid], borda: 'sem', massa: D.massas[0].id, obs: '', qtd: 1 }, true);
        else addCarrinho({ tipo: 'item', itemId: pid, qtd: 1 }, true);
      }
    });
    toast(p.nome + ' no pedido!');
    abrirGaveta(0);
  }
  // Celular: combos em carrossel com encaixe e pontinhos mostrando em qual cartão você está.
  function pistaCelular() {
    const wrap = $('#pistaWrap'), pista = $('#pista'), pontos = $('#pistaPontos');
    const cards = $$('.cupom', pista);
    wrap.style.overflowX = 'auto';
    wrap.style.scrollSnapType = 'x mandatory';
    cards.forEach((c) => { c.style.scrollSnapAlign = 'center'; });
    pontos.innerHTML = cards.length > 1 ? cards.map(() => '<i></i>').join('') : '';
    const marca = () => {
      const w = wrap.getBoundingClientRect(), meio = w.left + w.width / 2;
      let k = 0, melhor = Infinity;
      cards.forEach((c, i) => { const r = c.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - meio); if (d < melhor) { melhor = d; k = i; } });
      $$('i', pontos).forEach((p, i) => p.classList.toggle('on', i === k));
    };
    wrap.addEventListener('scroll', marca, { passive: true });
    marca();
    return () => { wrap.removeEventListener('scroll', marca); wrap.style.overflowX = ''; pontos.innerHTML = ''; };
  }
  function promoInterativo() {
    const wrap = $('#pistaWrap'), pista = $('#pista');
    if (!anima || !window.ScrollTrigger) { wrap.style.overflowX = 'auto'; if (CELULAR.matches) pistaCelular(); return; }
    const mm = G.matchMedia();
    mm.add('(min-width: 861px)', () => {
      const dist = () => Math.max(0, pista.scrollWidth - window.innerWidth + 40);
      if (dist() < 40) return;
      const tw = G.to(pista, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: '#promocoes', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 0.8, invalidateOnRefresh: true } });
      return () => tw.kill();
    });
    mm.add('(max-width: 860px)', pistaCelular);
    if (FINO) {
      $$('.cupom', pista).forEach((c) => {
        const rx = G.quickTo(c, 'rotationX', { duration: 0.5 }), ry = G.quickTo(c, 'rotationY', { duration: 0.5 });
        G.set(c, { transformPerspective: 800 });
        c.addEventListener('pointermove', (e) => { const r = c.getBoundingClientRect(); ry(((e.clientX - r.left) / r.width - 0.5) * 10); rx(-((e.clientY - r.top) / r.height - 0.5) * 10); });
        c.addEventListener('pointerleave', () => { rx(0); ry(0); });
      });
    }
    if (pista.getBoundingClientRect().top > innerHeight) G.from($$('.cupom', pista), { y: 50 * MV.forca, opacity: 0, duration: dur(0.7), stagger: 0.1, ease: MV.gsap.saida, scrollTrigger: { trigger: '#promocoes', start: 'top 75%', once: true } });
  }

  /* ================= montador ================= */
  const M = { tamanho: null, modo: 'inteira', sabores: [null, null], ativa: 0, massa: null, borda: 'sem', obs: '', passo: 0, cat: 'todas', busca: '', edit: null, pronto: false };
  function passosMont() {
    const p = ['tamanho', 'sabores'];
    if (D.massas.length > 1) p.push('massa');
    p.push('borda', 'obs');
    return p;
  }
  const NOME_PASSO = { tamanho: 'Tamanho', sabores: 'Sabores', massa: 'Massa', borda: 'Borda', obs: 'Observação' };
  const sabsAtuais = () => (M.modo === 'meio' ? M.sabores.slice(0, 2) : [M.sabores[0]]);
  const cfgAtual = () => ({ sabores: M.tamanho ? sabsAtuais() : [null], tamanho: M.tamanho || 'grande', borda: M.borda });
  const montValido = (passo) => {
    if (passo === 'tamanho') return !!M.tamanho;
    if (passo === 'sabores') return sabsAtuais().every((id) => id && saborDisp(sabor(id), M.tamanho));
    return true;
  };
  // da borda em diante tudo é opcional (a observação só não é quando o sabor pede): dá para pôr no pedido direto
  const pedeObsAgora = () => sabsAtuais().map(sabor).some((s) => s && s.pedeObs);
  const podeFechar = () => {
    const ps = passosMont(), p = ps[M.passo];
    if (p !== 'borda' && p !== 'obs') return false;
    return montValido('tamanho') && montValido('sabores') && (p === 'obs' || !pedeObsAgora());
  };
  // "Sabores mais pedidos": o ranking vem do servidor (loja.js, pelos pedidos da loja, ou a lista manual da loja);
  // sem nada, os clássicos que o cardápio tiver
  const CLASSICOS = ['calabresa', 'mussarela', 'portuguesa', 'frango com catupiry', 'frango com requeijao', 'quatro queijos', 'marguerita', 'margherita', 'pepperoni', 'baiana'];
  function maisPedidos() {
    const ok = (s) => s && s.ativo !== false && !s.esgotado;
    let ids = (Array.isArray(D.maisPedidos) ? D.maisPedidos : []).filter((id) => ok(sabor(id)));
    if (ids.length < 3) {
      const ativos = D.sabores.filter(ok);
      ids = CLASSICOS.map((n) => ativos.find((s) => norm(s.nome).replace(/[^a-z ]/g, '').trim() === n || s.id === n.replace(/ /g, '-'))).filter(Boolean).map((s) => s.id).filter((id, i, a) => a.indexOf(id) === i);
    }
    return ids.slice(0, 6);
  }
  function precoMont() {
    if (!M.tamanho || !sabsAtuais().some(Boolean)) return 0;
    return precoPizza({ tamanho: M.tamanho, sabores: sabsAtuais().filter(Boolean), borda: M.borda, massa: M.massa || D.massas[0].id });
  }
  function atualizaPalco(anim) {
    trocarPizza($('#montPizza'), cfgAtual(), anim === null ? false : undefined, { vapor: true });
    const sabs = sabsAtuais().map(sabor).filter(Boolean);
    $('#montTitulo').textContent = !M.tamanho ? 'Escolha o tamanho' : sabs.length ? sabs.map((s) => s.nome).join(' + ') : 'Pizza ' + nomeTam(M.tamanho);
    const det = [];
    if (M.tamanho) det.push(nomeTam(M.tamanho));
    if (M.modo === 'meio') det.push('meio a meio');
    const b = borda(M.borda); if (b.cor) det.push('borda ' + b.nome.toLowerCase());
    if (D.massas.length > 1 && M.massa) det.push('massa ' + massa(M.massa).nome.toLowerCase());
    $('#montDet').textContent = det.join(' · ') || 'Comece pelo passo 1';
    if (window.PPFotos && PPFotos.modo === 'detalhe') {
      let box = $('#montFotos');
      if (!box) { box = document.createElement('div'); box.id = 'montFotos'; box.className = 'pp-fotos-det'; $('#montDet').after(box); }
      box.innerHTML = sabs.filter((s, i, a) => s.foto && a.findIndex((x) => x.id === s.id) === i).map((s) => PPFotos.botao(s.foto, s.nome, s.ing || '')).join('');
      box.hidden = !box.innerHTML;
    }
    contaPreco($('#montPreco'), precoMont());
  }
  function contaPreco(el, valor) {
    const atual = +(el.dataset.v || 0);
    el.dataset.v = valor;
    if (!anima || atual === valor) { el.textContent = brl(valor); return; }
    const o = { v: atual };
    G.to(o, { v: valor, duration: 0.5, ease: 'power2.out', onUpdate: () => { el.textContent = brl(o.v); } });
  }
  // Barra segmentada + "Passo 2 de 5 · Sabores": cabe em qualquer largura, sem rolagem lateral.
  // attr: nome do data-* dos segmentos já feitos (clicáveis para voltar).
  function htmlStepper(nomes, atual, attr) {
    const segs = nomes.map((n, i) => {
      const cls = i === atual ? 'atual' : i < atual ? 'feito' : '';
      const rot = 'Passo ' + (i + 1) + ': ' + n + (i < atual ? ' (feito)' : '');
      return i < atual ? '<button type="button" class="' + cls + '" data-' + attr + '="' + i + '" aria-label="Voltar para ' + esc(rot) + '"></button>'
        : '<span class="' + cls + '"' + (i === atual ? ' aria-current="step"' : '') + ' aria-label="' + esc(rot) + '"></span>';
    }).join('');
    const prox = atual < nomes.length - 1 ? 'Depois: ' + nomes[atual + 1] : 'Último passo';
    return '<div class="st-barras">' + segs + '</div><div class="st-info"><b>Passo ' + (atual + 1) + ' de ' + nomes.length + '</b><span class="st-nome">· ' + esc(nomes[atual]) + '</span><span class="st-prox">' + prox + '</span></div>';
  }
  function renderPassos() {
    const ps = passosMont();
    $('#passos').innerHTML = htmlStepper(ps.map((p) => NOME_PASSO[p]), M.passo, 'passo');
    const ultimo = M.passo === ps.length - 1 || podeFechar();
    $('#montAvancar').innerHTML = ultimo ? (M.edit != null ? 'Salvar<span class="so-pc"> alteração</span>' : 'Adicionar<span class="so-pc"> ao pedido</span>') + ' <span class="seta" aria-hidden="true">+</span>' : 'Continuar <span class="seta" aria-hidden="true">→</span>';
    $('#montVoltar').hidden = M.passo === 0;
  }
  function renderEtapa(anim) {
    const ps = passosMont();
    const p = ps[M.passo];
    const box = $('#etapa');
    let h = '';
    $('#montGrid .painel').classList.toggle('concluido', M.pronto);
    renderTeaser();
    if (M.pronto) {
      const n = qtdTotal();
      box.innerHTML = '<div class="pronto"><span class="ok" aria-hidden="true">✓</span><h3>Pizza no pedido!</h3><p>Seu pedido tem ' + n + (n === 1 ? ' item' : ' itens') + ' · ' + brl(totais().total) + '. Quer mais uma ou já vamos fechar?</p><div class="botoes"><button class="btn btn-lg" type="button" data-mont="finalizar">Finalizar pedido <span class="seta" aria-hidden="true">→</span></button><button class="btn btn-ghost" type="button" data-mont="outra">+ Montar outra pizza</button>' +
        (M.ultima ? '<button class="btn btn-ghost btn-partilha" type="button" data-mont="compartilhar">' + ICO.partilha + 'Compartilhar minha pizza</button>' : '') + '</div></div>';
      box.scrollTop = 0;
      if (anima) G.from(box.firstElementChild.children, { y: 16 * MV.forca, opacity: 0, duration: dur(0.4), stagger: dur(0.06), ease: MV.gsap.saida });
      return;
    }
    if (p === 'tamanho') {
      // quem já pediu neste aparelho começa com o atalho do último pedido (só com o pedido vazio e fora da edição)
      const ult = M.edit == null && !CART.length && !BALCAO ? ultimoPedido() : null;
      h = '<div class="etapa">' + (ult ? htmlDeNovo(ult) : '') + '<h3>Qual o tamanho?</h3><div class="opcoes duas">' + PPPizza.tamanhos(D).map((t) => {
        const precos = D.sabores.filter((s) => saborDisp(s, t.id)).map((s) => precoSabor(s, t.id));
        const desde = precos.length ? Math.min(...precos) : 0;
        return '<button type="button" class="op" data-tam="' + t.id + '" aria-pressed="' + (M.tamanho === t.id) + '"><span class="ico-tam">' + miniSVG({ sabores: ['mussarela'], tamanho: t.id, borda: 'sem' }) + '</span><span><span class="nome">' + esc(t.nome) + '</span><br><span class="sub">' + esc(t.desc) + '</span><br><span class="sub">a partir de <b style="color:var(--tomate)">' + brl(desde) + '</b></span></span></button>';
      }).join('') + '</div></div>';
    } else if (p === 'sabores') {
      const max = PPPizza.maxSabores(D, M.tamanho);
      const metades = M.modo === 'meio' ? '<div class="metades">' + [0, 1].map((i) => { const s = sabor(M.sabores[i]); return '<button type="button" class="metade" data-metade="' + i + '" aria-pressed="' + (M.ativa === i) + '"><small>Metade ' + (i + 1) + '</small><span class="' + (s ? '' : 'vazio') + '">' + (s ? esc(s.nome) : 'Escolha abaixo') + '</span></button>'; }).join('') + '</div>' : '';
      h = '<div class="etapa"><h3>Escolha o sabor</h3>' +
        (max > 1 ? '<div class="opcoes duas fixa"><button type="button" class="op" data-modo="inteira" aria-pressed="' + (M.modo === 'inteira') + '"><span class="bolinha"></span><span class="nome">Inteira</span></button><button type="button" class="op" data-modo="meio" aria-pressed="' + (M.modo === 'meio') + '"><span class="bolinha"></span><span><span class="nome">Meio a meio</span><br><span class="sub">' + esc(PPPizza.infoRegra(D).curto) + '</span></span></button></div>' : '') +
        metades + htmlMaisPedidos() +
        '<div class="filtro-sab">' + htmlContaSabores() + '<label class="busca"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="sr">Buscar sabor</span><input id="montBusca" type="search" placeholder="Buscar: calabresa, chocolate, bacon…" value="' + esc(M.busca) + '"></label>' +
        '<div class="cats" role="group" aria-label="Categorias">' + ['todas'].concat(D.categorias.map((c) => c.id)).map((c) => '<button type="button" class="chip" data-mcat="' + c + '" aria-pressed="' + (M.cat === c) + '">' + (c === 'todas' ? 'Todas' : esc(cat(c).nome)) + '</button>').join('') + '</div></div>' +
        '<div class="lista-sabores" id="listaSabores"></div></div>';
    } else if (p === 'massa') {
      h = '<div class="etapa"><h3>Qual massa?</h3><div class="opcoes">' + D.massas.map((m) => '<button type="button" class="op" data-massa="' + esc(m.id) + '" aria-pressed="' + ((M.massa || D.massas[0].id) === m.id) + '"><span class="bolinha"></span><span><span class="nome">' + esc(m.nome) + '</span><br><span class="sub">' + esc(m.desc || '') + '</span></span><span class="preco">' + (m.preco ? '+ ' + brl(m.preco) : 'sem custo') + '</span></button>').join('') + '</div></div>';
    } else if (p === 'borda') {
      h = '<div class="etapa"><h3>E a borda?</h3><div class="opcoes">' + D.bordas.filter((b) => b.ativo !== false).map((b) => '<button type="button" class="op" data-borda="' + esc(b.id) + '" aria-pressed="' + (M.borda === b.id) + '"><span class="bolinha"></span><span class="nome">' + esc(b.nome) + (b.exemplo ? tagExemplo('preço exemplo') : '') + '</span><span class="preco">' + (b.preco ? '+ ' + brl(b.preco) : '') + '</span></button>').join('') + '</div></div>';
    } else if (p === 'obs') {
      const pede = sabsAtuais().map(sabor).some((s) => s && s.pedeObs);
      h = '<div class="etapa"><h3>Alguma observação?</h3><p class="ajuda">' + (pede ? '<b style="color:var(--tomate)">Este sabor precisa de observação:</b> escreva os ingredientes ou o sabor escolhido.' : 'Ex.: sem cebola, bem assada, cortar em 12. Opcional.') + '</p><label class="sr" for="montObs">Observação da pizza</label><textarea id="montObs" maxlength="240" placeholder="Escreva aqui">' + esc(M.obs) + '</textarea></div>';
    }
    box.innerHTML = h;
    if (p === 'sabores') { renderListaSabores(); poeIndicador($('.cats', box), false); if ($('.mais-pedidos', box)) observaThumbs($('.mais-pedidos', box)); }
    // borda: a observação vira um atalho opcional (o botão principal já põe a pizza no pedido)
    if (p === 'borda' && ps.includes('obs') && podeFechar()) box.firstElementChild.insertAdjacentHTML('beforeend', '<button type="button" class="link-acao mont-obs" data-ir-obs>+ Escrever uma observação (opcional)' + (M.obs.trim() ? ': ' + esc(M.obs.trim().slice(0, 40)) : '') + '</button>');
    renderPassos();
    // transição com direção (avançar entra pela direita, voltar pela esquerda), no ritmo da família do template
    if (anima && anim) G.from(box.firstElementChild, { x: (anim > 0 ? 28 : -28) * MV.forca, opacity: 0, duration: dur(0.36), ease: MV.gsap.saida });
  }
  // "Mais pedidos" no topo da etapa de sabores (um toque escolhe, como na lista)
  function htmlMaisPedidos() {
    const ids = maisPedidos().filter((id) => saborDisp(sabor(id), M.tamanho));
    if (ids.length < 2) return '';
    const sel = sabsAtuais();
    return '<div class="mais-pedidos"><b class="mp-tit">Mais pedidos</b><div class="mp-lista">' + ids.map((id) => {
      const s = sabor(id);
      return '<button type="button" class="mp-sab" data-sab="' + esc(id) + '" aria-pressed="' + sel.includes(id) + '">' + thumbSabor(s) + '<span class="mp-n">' + esc(s.nome) + '</span><span class="mp-p">' + brl(precoSabor(s, M.tamanho)) + '</span></button>';
    }).join('') + '</div></div>';
  }
  // contador fixo (preso no topo junto com a busca ao rolar a lista): "Sabores 1/2" e o ✓ quando completa
  function htmlContaSabores() {
    const total = M.modo === 'meio' ? 2 : 1, n = sabsAtuais().filter(Boolean).length;
    return '<div class="sab-conta' + (n >= total ? ' completo' : '') + '" id="sabConta" aria-live="polite">' + (total > 1 ? 'Sabores escolhidos' : 'Sabor escolhido') + ' <b>' + n + '/' + total + '</b>' + (n >= total ? ' <span aria-hidden="true">✓</span>' : '') + '</div>';
  }
  function renderListaSabores() {
    const lista = $('#listaSabores');
    if (!lista) return;
    const q = norm(M.busca);
    const sel = sabsAtuais();
    const itens = D.sabores.filter((s) => s.ativo !== false && (M.cat === 'todas' || s.cat === M.cat) && (!q || norm(s.nome + ' ' + s.ing).includes(q)));
    if (!itens.length) { lista.innerHTML = '<p class="vazio-busca">Nenhum sabor encontrado.</p>'; return; }
    lista.innerHTML = itens.map((s) => {
      const pr = precoSabor(s, M.tamanho);
      const disp = saborDisp(s, M.tamanho);
      const motivo = s.esgotado ? '<span class="tag tag-esg">esgotado hoje</span>' : pr == null ? '<span class="tag tag-esg">só ' + esc(PPPizza.tamanhos(D).filter((t) => precoSabor(s, t.id) != null).map((t) => t.nome.toLowerCase()).join(' ou ') || 'fora do cardápio') + '</span>' : '';
      return '<button type="button" class="sab" data-sab="' + esc(s.id) + '" aria-pressed="' + sel.includes(s.id) + '"' + (disp ? '' : ' disabled') + '>' + thumbSabor(s) + '<span><span class="n">' + esc(s.nome) + (s.novo ? ' <span class="tag tag-novo">novo</span>' : '') + (window.PPFotos ? PPFotos.selo(s.foto) : '') + motivo + '</span><span class="i">' + esc(s.ing || cat(s.cat).nome) + '</span></span><span class="p">' + (pr != null ? brl(pr) : '') + '</span></button>';
    }).join('');
    observaThumbs(lista);
  }
  function irPasso(i) {
    const ps = passosMont();
    i = Math.max(0, Math.min(ps.length - 1, i));
    for (let k = 0; k < i; k++) if (!montValido(ps[k])) { i = k; break; }
    const dir = i > M.passo ? 1 : -1;
    M.passo = i;
    renderEtapa(dir);
  }
  function montAvancar() {
    const ps = passosMont();
    const p = ps[M.passo];
    if (!montValido(p)) {
      toast(p === 'tamanho' ? 'Escolha um tamanho para continuar.' : M.modo === 'meio' ? 'Escolha os dois sabores.' : 'Escolha um sabor.');
      return;
    }
    if (p === 'obs') {
      const pede = sabsAtuais().map(sabor).some((s) => s && s.pedeObs);
      M.obs = ($('#montObs') || {}).value || '';
      if (pede && !M.obs.trim()) { toast('Escreva a observação pedida pelo sabor.'); return; }
    }
    if (M.passo < ps.length - 1 && !podeFechar()) { irPasso(M.passo + 1); reageForninho('passo'); return; }
    if (MESA && !MESA.podeAdicionar()) { toast(MESA.avisoSoVer()); return; }
    const linha = { tipo: 'pizza', tamanho: M.tamanho, sabores: sabsAtuais().slice(), borda: M.borda, massa: M.massa || D.massas[0].id, obs: M.obs.trim(), qtd: 1 };
    if (M.edit != null) { concluirPizza(linha); return; } // edição: salva e volta ao pedido, sem cena nem voo
    levarAoForno(() => concluirPizza(linha));
  }
  function concluirPizza(linha) {
    M.ultima = Object.assign({}, linha);
    if (M.edit != null) {
      const l = CART.find((x) => x.uid === M.edit);
      if (l) Object.assign(l, linha, { qtd: l.qtd });
      salvaCarrinho(); renderFab(); toast('Pizza atualizada.');
      resetMont();
      fecharMontador(true); abrirGaveta(0);
      return;
    }
    addCarrinho(linha, true);
    M.pronto = true;
    renderEtapa(0);
  }
  /* No celular o montador abre em tela cheia (início → passos → "pizza no pedido"); no computador ele fica na página. */
  const montAberto = () => document.documentElement.classList.contains('mont-aberto');
  // computador: rola até a pizza e o painel (o título da seção fica para cima), para os dois caberem juntos na tela
  function abrirMontador() {
    if (!CELULAR.matches) { rolaAte($('#montGrid')); return; }
    if (montAberto()) return;
    document.documentElement.classList.add('mont-aberto');
    abreTela('mont');
    renderEtapa(0); atualizaPalco('all');
    setTimeout(() => $('#montFechar').focus(), 50);
  }
  // trocar: outra tela abre em seguida e herda a entrada do histórico
  function fecharMontador(trocar) {
    if (!montAberto()) return;
    document.documentElement.classList.remove('mont-aberto');
    if (!trocar) fechaTela('mont');
    renderTeaser();
  }
  function renderTeaser() {
    const ps = passosMont();
    const emAndamento = M.edit != null || M.sabores.some(Boolean);
    const ult = !emAndamento && !CART.length && !BALCAO ? ultimoPedido() : null;
    $('#montTeaser').innerHTML = (ult ? htmlDeNovo(ult) : '') + '<div class="mt-pizza" aria-hidden="true">' + miniSVG({ sabores: emAndamento ? sabsAtuais().map((x) => x || 'mussarela') : ['mussarela'], tamanho: M.tamanho || 'grande', borda: M.borda }) + '</div>' +
      '<ol class="mt-passos" aria-label="Como funciona">' + ps.map((p, i) => '<li><b>' + (i + 1) + '</b>' + NOME_PASSO[p] + '</li>').join('') + '</ol>' +
      '<button class="btn btn-lg" type="button" data-abrir-mont>' + (emAndamento ? 'Continuar montagem' : 'Começar a montar') + ' <span class="seta" aria-hidden="true">→</span></button>' +
      '<p class="mt-nota">Você vê a pizza mudando a cada escolha.</p>';
  }
  /* Botão voltar do celular fecha a tela aberta (montador ou carrinho) em vez de sair do site. */
  let telaHist = null;
  function abreTela(nome) {
    try { if (telaHist) history.replaceState({ tela: nome }, ''); else history.pushState({ tela: nome }, ''); telaHist = nome; } catch (e) { telaHist = null; }
  }
  function fechaTela(nome) {
    if (telaHist !== nome) return;
    telaHist = null;
    try { history.back(); } catch (e) { /* sem histórico disponível */ }
  }
  window.addEventListener('popstate', () => {
    const t = telaHist; telaHist = null;
    if (t === 'mont') fecharMontador(true);
    else if (t === 'gav') fecharGaveta(true);
  });
  function resetMont() {
    Object.assign(M, { modo: 'inteira', sabores: [null, null], ativa: 0, borda: 'sem', obs: '', passo: M.tamanho ? 1 : 0, busca: '', edit: null, pronto: false });
    renderEtapa(0);
    atualizaPalco('all');
  }
  function editarLinha(uidL) {
    const l = CART.find((x) => x.uid === uidL);
    if (!l || l.tipo !== 'pizza') return;
    Object.assign(M, { tamanho: l.tamanho, modo: l.sabores.length > 1 ? 'meio' : 'inteira', sabores: [l.sabores[0], l.sabores[1] || null], ativa: 0, borda: l.borda, massa: l.massa, obs: l.obs || '', passo: 1, edit: uidL, busca: '', cat: 'todas', pronto: false });
    fecharGaveta(CELULAR.matches);
    renderEtapa(0); atualizaPalco('all');
    abrirMontador();
  }
  function escolherSabor(id) {
    const s = sabor(id);
    if (!s) return;
    reageForninho('sabor');
    // completou os sabores agora (1 na inteira, 2 no meio a meio)? segue sozinho para o próximo passo
    const faltava = !montValido('sabores');
    setTimeout(() => {
      if (!faltava || M.edit != null || M.pronto || passosMont()[M.passo] !== 'sabores' || !montValido('sabores')) return;
      irPasso(M.passo + 1); reageForninho('passo');
    }, REDUZ ? 150 : 650);
    if (M.modo === 'meio') {
      const i = M.ativa;
      M.sabores[i] = id;
      const outro = i === 0 ? 1 : 0;
      if (!M.sabores[outro]) M.ativa = outro;
      atualizaPalco(i);
      marcaSabores();
    } else {
      M.sabores[0] = id;
      atualizaPalco('all');
      marcaSabores();
    }
  }
  // atualiza só o estado dos botões (lista e metades), sem recriar a lista de 86 sabores
  function marcaSabores() {
    const sel = sabsAtuais();
    $$('#etapa [data-sab]').forEach((b) => b.setAttribute('aria-pressed', String(sel.includes(b.dataset.sab))));
    const conta = $('#sabConta');
    if (conta) conta.outerHTML = htmlContaSabores();
    $$('#etapa [data-metade]').forEach((b) => {
      const i = +b.dataset.metade, sb = sabor(M.sabores[i]), nome = b.querySelector('span');
      b.setAttribute('aria-pressed', String(M.ativa === i));
      if (nome) { nome.textContent = sb ? sb.nome : 'Escolha abaixo'; nome.className = sb ? '' : 'vazio'; }
    });
    renderPassos();
  }
  // Voo até a sacola: a pizza montada sai da tábua e voa até o pedido (no computador o botão "Ver pedido"; no
  // celular, com o montador em tela cheia, o "Pedido" da barra dele); ao pousar, o número conta e pula e o celular
  // vibra. O contador fica parado durante o voo (seguraContador) para pular só na chegada.
  let seguraContador = false;
  function alvoSacola() {
    if (montAberto()) { const b = $('#montSacola'); return b && !b.hidden ? { el: b, qtd: $('#montSacolaQtd') } : null; }
    const fab = $('#fab');
    if (!fab) return null;
    // posição final (o botão ainda pode estar subindo da borda): a do layout, sem o transform da entrada
    return { el: fab, qtd: $('#fabQtd'), rect: { left: fab.offsetLeft, top: fab.offsetTop, width: fab.offsetWidth, height: fab.offsetHeight } };
  }
  function pulaContadores(antes) {
    seguraContador = false;
    const q = qtdTotal();
    [$('#fabQtd'), $('#montSacolaQtd')].forEach((el) => { if (!el) return; if (EF) { EF.conta(el, antes, q, { dur: 360 }); EF.pulo(el, 1.4); } else el.textContent = q; });
  }
  function voaAteSacola(depois) {
    const origem = $('#montPizza');
    const antes = qtdTotal();
    seguraContador = true;
    depois();
    renderSacolaMont();
    // o botão "Adicionar" deu lugar ao painel "Pizza no pedido!": o foco vai para "Finalizar pedido"
    setTimeout(() => {
      if ($('#gaveta').classList.contains('aberto')) return;
      const a = document.activeElement, f = $('[data-mont="finalizar"]');
      if (f && (!a || a === document.body || !a.isConnected || !a.getClientRects().length)) f.focus({ preventScroll: true });
    }, 0);
    const alvo = alvoSacola();
    const r = origem.getBoundingClientRect();
    if (!EF || !alvo || !r.width) { pulaContadores(antes); return; }
    const tam = Math.min(r.width, 420);
    EF.voa(origem, alvo.rect || alvo.el, origem, { tamanho: tam, escala: 52 / tam, giro: -200, dur: Math.min(880, EF.ms(760)) })
      .then(() => { if (alvo.rect) EF.pulo(alvo.el); pulaContadores(antes); });
  }
  // celular: o "Pedido" na barra do montador (aparece quando já tem algo no pedido)
  function renderSacolaMont() {
    const b = $('#montSacola');
    if (!b) return;
    const q = qtdTotal();
    b.hidden = !q;
    b.setAttribute('aria-label', 'Ver pedido: ' + q + (q === 1 ? ' item' : ' itens'));
    if (!seguraContador) $('#montSacolaQtd').textContent = q;
  }
  /* Ao adicionar ao pedido: a cena abre em "íris" a partir da pizza do montador, a pizza voa até a pá do pizzaiolo,
     ele caminha e a põe no forno; a íris fecha no botão do pedido (ou volta ao montador no celular) e só então o
     fluxo segue. O pizzaiolo articulado, o forno e a coreografia vêm de PizzaioloCena (src/pizzaiolo.js). */
  let assando = false, cenaForno = null;
  const CACHE_BITMAP = {};
  // a pizza vai para a cena como bitmap: animar uma imagem é bem mais leve que ~900 elementos com filtros
  function pizzaEmBitmap(cfg, px) {
    const chave = JSON.stringify(cfg) + '|' + px;
    if (CACHE_BITMAP[chave]) return Promise.resolve(CACHE_BITMAP[chave]);
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '-110 -110 220 220');
    s.setAttribute('width', '440'); s.setAttribute('height', '440');
    desenharPizza(s, cfg);
    const pronto = window.PizzaioloCena.rasterizar(new XMLSerializer().serializeToString(s), px);
    const prazo = new Promise((_, falha) => setTimeout(() => falha(new Error('bitmap demorou')), 1500));
    return Promise.race([pronto, prazo]).then((u) => (CACHE_BITMAP[chave] = u));
  }
  // onde a íris fecha: no botão do pedido (posição de layout, mesmo se ele ainda estiver escondido) ou na pizza do montador
  function alvoDoFimForno() {
    const fab = $('#fab');
    if (!montAberto() && fab) return [fab.offsetLeft + 30, fab.offsetTop + fab.offsetHeight / 2];
    const r = $('#montPizza').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }
  // A cena completa do pizzaiolo é um presente da primeira vez na visita; da segunda em diante a pizza voa direto até
  // o pedido (menos de 1 s) e o painel confirma. A cena continua dando para pular (clique, toque, Enter ou Esc).
  function levarAoForno(depois) {
    if (assando) return;
    const primeira = !store.sget('forno-visto');
    if (!anima || !window.PizzaioloCena || !primeira) { voaAteSacola(depois); return; }
    store.sset('forno-visto', '1');
    assando = true;
    const de = $('#montPizza').getBoundingClientRect();
    const px = Math.min(1024, Math.max(256, Math.round(de.width * (window.devicePixelRatio || 1))));
    pizzaEmBitmap(cfgAtual(), px).then((url) => tocarCenaForno(url, depois), () => { assando = false; depois(); });
  }
  function tocarCenaForno(url, depois) {
    const veu = $('#assar'), svg = $('#assarCena'), orig = $('#montPizza');
    const P = window.PizzaioloCena;
    if (!cenaForno) cenaForno = P.criar(svg);
    const cena = cenaForno;
    cena.pizzaImg.setAttribute('href', url);
    const focoAntes = document.activeElement;
    const de = orig.getBoundingClientRect();
    const cx = de.left + de.width / 2, cy = de.top + de.height / 2, r0 = de.width / 2 * 0.9;
    // a íris nasce do tamanho da pizza: nenhum quadro mostra a cena inteira antes da hora
    G.set(veu, { clipPath: 'circle(' + r0 + 'px at ' + cx + 'px ' + cy + 'px)' });
    G.set(['#assarMsgA', '#assarMsgB'], { opacity: 0, y: 0 });
    $('#toast').classList.remove('on');   // um aviso aberto ficaria por cima da cena
    veu.hidden = false;
    // celular: câmera fechada que acompanha a ação; computador e tablet: cena inteira
    cena.camera = window.matchMedia('(max-width: 560px)').matches;
    Object.assign(cena.S, P.poseInicial()); cena.voo = null; cena.render();
    const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    const kx = vb.width / r.width, ky = vb.height / r.height;
    cena.voo = { x: vb.x + (cx - r.left) * kx, y: vb.y + (cy - r.top) * ky, s: de.width * kx / 100, h: 0 };
    cena.voo.h = 30 + Math.abs(cena.voo.x - 230) * 0.12;
    const { tl } = P.linhaDoTempo(cena, { fim: 3.45 });
    const W = window.innerWidth, H = window.innerHeight;
    const r1 = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 20;
    const [fx, fy] = alvoDoFimForno();
    orig.style.visibility = 'hidden';
    veu.focus({ preventScroll: true });
    const fim = () => {
      veu.hidden = true; G.set(veu, { clearProps: 'clipPath' });
      veu.onclick = null; veu.onkeydown = null;
      orig.style.visibility = '';
      assando = false;
      const antes = qtdTotal();
      seguraContador = true;
      depois();
      renderSacolaMont();
      // a íris fechou no pedido: ele pula, o número conta e o celular vibra
      const alvo = alvoSacola();
      if (alvo && EF) { EF.pulo(alvo.el); EF.vibra(14); }
      pulaContadores(antes);
      // o botão "Adicionar" deu lugar ao painel "Pizza no pedido!": o foco vai para "Finalizar pedido"
      setTimeout(() => {
        if (document.querySelector('.gaveta.aberto')) return;   // edição: a gaveta cuida do foco
        const visivel = (e) => e && e.isConnected && e.getClientRects().length > 0;
        const alvo = visivel(focoAntes) && focoAntes !== document.body ? focoAntes : $('[data-mont="finalizar"]');
        if (alvo) alvo.focus({ preventScroll: true });
      }, 0);
    };
    const m = G.timeline({ onComplete: fim });
    m.to(veu, { clipPath: 'circle(' + r1 + 'px at ' + cx + 'px ' + cy + 'px)', duration: 0.6, ease: 'power2.inOut' }, 0)
      .add(tl.tweenFromTo(0, tl.duration(), { ease: 'none' }), 0)
      .fromTo('#assarMsgA', { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: 'power3.out' }, 0.35)
      .to('#assarMsgA', { y: -14, opacity: 0, duration: 0.18, ease: 'power2.in' }, 2.18)
      .fromTo('#assarMsgB', { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: 'back.out(2)' }, 2.38)
      .to(veu, { clipPath: 'circle(0px at ' + fx + 'px ' + fy + 'px)', duration: 0.5, ease: 'power2.in' }, 3.4);
    // a cena inteira em ~1,1 s (era ~3,9 s): o mesmo desenho, em ritmo acelerado; continua dando para pular
    m.timeScale(m.duration() / 1.1);
    const pular = () => m.progress(1);
    veu.onclick = pular;
    veu.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); pular(); } };
  }
  function bindMontador() {
    $('#passos').addEventListener('click', (e) => { const b = e.target.closest('[data-passo]'); if (b) irPasso(+b.dataset.passo); });
    $('#montAvancar').addEventListener('click', montAvancar);
    $('#montVoltar').addEventListener('click', () => irPasso(M.passo - 1));
    $('#montFechar').addEventListener('click', () => fecharMontador());
    $('#montTeaser').addEventListener('click', (e) => {
      if (e.target.closest('[data-denovo]')) { pedirUltimoDeNovo(e.target.closest('[data-denovo]')); return; }
      if (e.target.closest('[data-abrir-mont]')) abrirMontador();
    });
    $('#montSacola').addEventListener('click', () => { fecharMontador(true); abrirGaveta(0); });
    // "Montar minha pizza": no celular abre o montador; no computador rola até a pizza e o painel juntos
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href="#montar"]');
      if (a) { e.preventDefault(); abrirMontador(); }
    });
    // computador: ao montar, a pizza e o painel (com o botão de continuar) ficam inteiros na tela
    $('#montGrid').addEventListener('click', () => { if (!CELULAR.matches) setTimeout(garanteMontadorNaTela, 0); });
    CELULAR.addEventListener('change', () => { if (!CELULAR.matches) fecharMontador(); });
    const box = $('#etapa');
    box.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.mont === 'outra') { resetMont(); return; }
      if (t.dataset.mont === 'finalizar') { resetMont(); fecharMontador(true); abrirGaveta(0); return; }
      if (t.dataset.mont === 'compartilhar') { compartilharPizza(M.ultima, t); return; }
      if (t.dataset.denovo !== undefined) { pedirUltimoDeNovo(t); return; }
      if (t.dataset.irObs !== undefined) { irPasso(passosMont().indexOf('obs')); return; }
      if (t.dataset.tam) {
        const tinhaTamanho = !!M.tamanho;
        M.tamanho = t.dataset.tam;
        const max = PPPizza.maxSabores(D, M.tamanho);
        if (max < 2) M.modo = 'inteira';
        let tirou = false;
        M.sabores = M.sabores.map((id) => { if (id && !saborDisp(sabor(id), M.tamanho)) { tirou = true; return null; } return id; });
        if (tirou) toast('Um sabor escolhido não existe em ' + nomeTam(M.tamanho).toLowerCase() + ' e foi removido.');
        atualizaPalco(tinhaTamanho ? 'tamanho' : 'all');
        reageForninho('tamanho', M.tamanho);
        irPasso(1);
      } else if (t.dataset.modo) {
        M.modo = t.dataset.modo; M.ativa = M.sabores[0] && M.modo === 'meio' ? 1 : 0;
        renderEtapa(0); atualizaPalco('all');
      } else if (t.dataset.metade) {
        M.ativa = +t.dataset.metade; renderEtapa(0);
      } else if (t.dataset.mcat) {
        M.cat = t.dataset.mcat;
        $$('[data-mcat]', box).forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.mcat === M.cat)));
        poeIndicador(t.parentElement, true);
        renderListaSabores();
      } else if (t.dataset.sab) {
        escolherSabor(t.dataset.sab);
      } else if (t.dataset.massa) {
        M.massa = t.dataset.massa; renderEtapa(0); atualizaPalco(null);
      } else if (t.dataset.borda) {
        M.borda = t.dataset.borda; renderEtapa(0); atualizaPalco('borda');
        reageForninho('borda', (borda(M.borda) || {}).cor || '');
      }
    });
    box.addEventListener('input', (e) => {
      if (e.target.id === 'montBusca') { M.busca = e.target.value; renderListaSabores(); }
      if (e.target.id === 'montObs') M.obs = e.target.value;
    });
  }

  // computador: depois de um toque no montador, se o painel passou da dobra, rola para a pizza e o painel caberem juntos
  function garanteMontadorNaTela() {
    if (CELULAR.matches) return;
    const g = $('#montGrid'), p = $('#montGrid .painel');
    if (!g || !p) return;
    const rg = g.getBoundingClientRect(), rp = p.getBoundingClientRect();
    if (rg.top < innerHeight && (rp.bottom > innerHeight - 2 || rg.top > 120)) rolaAte(g);
  }
  // indicador que desliza sob o chip escolhido (categorias do montador e do cardápio)
  function poeIndicador(cats, animar) {
    if (!cats) return;
    const ativo = $('.chip[aria-pressed="true"]', cats);
    let ind = $('.chip-ind', cats);
    if (!ativo || !ativo.offsetWidth) { if (ind) ind.style.opacity = '0'; return; }
    if (!ind) { ind = document.createElement('span'); ind.className = 'chip-ind'; ind.setAttribute('aria-hidden', 'true'); cats.appendChild(ind); animar = false; }
    const w = Math.max(12, ativo.offsetWidth - 24);
    ind.classList.toggle('sem-anim', !animar || !anima);
    ind.style.opacity = '1';
    ind.style.transform = 'translateX(' + (ativo.offsetLeft + 12) + 'px) scaleX(' + (w / 100).toFixed(3) + ')';
    if (animar) {
      const x = ativo.offsetLeft - cats.scrollLeft;
      if (x < 0 || x + ativo.offsetWidth > cats.clientWidth) cats.scrollTo({ left: Math.max(0, ativo.offsetLeft - 24), behavior: REDUZ ? 'auto' : 'smooth' });
    }
  }
  // "Minha pizza": imagem para compartilhar (story 1080×1920) com o desenho DESSA pizza, os sabores, o logo e o site
  async function compartilharPizza(linha, botao) {
    if (!linha || linha.tipo !== 'pizza' || !EF || !EF.story) return;
    if (botao) { botao.classList.add('ocupado-claro'); botao.setAttribute('aria-busy', 'true'); }
    try {
      const s = document.createElementNS(NS, 'svg');
      s.setAttribute('viewBox', '-110 -110 220 220'); s.setAttribute('width', '800'); s.setAttribute('height', '800');
      desenharPizza(s, { sabores: linha.sabores, tamanho: linha.tamanho, borda: linha.borda });
      const sabs = linha.sabores.map((id) => (sabor(id) || {}).nome).filter(Boolean);
      const b = borda(linha.borda);
      const blob = await EF.story({
        arte: new XMLSerializer().serializeToString(s),
        titulo: sabs.length > 1 ? '½ ' + sabs[0] + ' + ½ ' + sabs[1] : sabs[0] || 'Minha pizza',
        subtitulo: 'Montei a minha · ' + nomeLoja(),
        linhas: ['Pizza ' + nomeTam(linha.tamanho).toLowerCase() + (b && b.cor ? ' · borda ' + b.nome.toLowerCase() : '') + (D.massas.length > 1 ? ' · massa ' + massa(linha.massa).nome.toLowerCase() : '')],
        logo: LOGOS.h || LOGOS.v || '',
        rodape: location.host
      });
      const r = await EF.compartilha(blob, { arquivo: 'minha-pizza.png', titulo: 'Minha pizza', texto: 'Olha a pizza que eu montei: ' + location.origin + '/' });
      if (r === 'baixado') toast('Imagem salva. É só postar!');
    } catch (e) {
      toast('Não deu para gerar a imagem agora.');
    } finally {
      if (botao) { botao.classList.remove('ocupado-claro'); botao.removeAttribute('aria-busy'); }
    }
  }

  /* ================= forninho: pizzaiolos pequenos do montador =================
     Só anima enquanto está visível (no celular, com o montador aberto); cumprimenta ao aparecer
     (no máximo a cada 20 s) e reage às escolhas: sabor, tamanho, borda e avanço de passo. */
  let forninho = null, ultimoOi = 0;
  // os pizzaiolos só são criados quando o montador chega perto da tela (no celular, quando ele abre)
  function initForninho() {
    const svg = $('#forninhoCena');
    if (!svg || !window.PizzaioloCena || forninho) return;
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); criaForninho(svg); } }, { rootMargin: '600px 0px' });
      io.observe($('#montGrid'));
    } else criaForninho(svg);
  }
  function criaForninho(svg) {
    if (forninho) return;
    forninho = window.PizzaioloCena.criarForninho(svg, { animar: anima });
    if (!anima) return;
    let visivel = false;
    const atualiza = () => {
      if (visivel && !document.hidden) {
        const novo = !forninho.ativo;
        forninho.iniciar();
        if (novo && Date.now() - ultimoOi > 20000) { ultimoOi = Date.now(); forninho.reagir('oi'); }
      } else forninho.parar();
    };
    new IntersectionObserver((es) => { visivel = es[es.length - 1].isIntersecting; atualiza(); }).observe(svg);
    document.addEventListener('visibilitychange', atualiza);
  }
  const reageForninho = (tipo, valor) => { if (forninho && forninho.ativo) forninho.reagir(tipo, valor); };

  /* ================= cardápio ================= */
  let cardCat = 'todas', cardBusca = '';
  function renderCardCats() {
    $('#cardCats').innerHTML = ['todas'].concat(D.categorias.map((c) => c.id)).map((c) => '<button type="button" class="chip" data-ccat="' + c + '" aria-pressed="' + (cardCat === c) + '">' + (c === 'todas' ? 'Todas' : esc(cat(c).nome)) + '</button>').join('');
    ocioso(() => poeIndicador($('#cardCats'), false), 1500); // medir os chips força layout: fica para o tempo ocioso
  }
  // ScrollTrigger: atualiza depois que a página terminou de montar e nunca no meio de uma rolagem (a atualização
  // devolve a página à posição medida e cortaria a rolagem suave até o montador ou até uma seção do menu)
  let rolagemPronta = false, refrescoST = 0, ultimaRolagem = 0, rolandoAte = 0;
  window.addEventListener('scroll', () => { ultimaRolagem = performance.now(); }, { passive: true });
  const refrescaRolagem = () => {
    if (!rolagemPronta || !window.ScrollTrigger) return;
    clearTimeout(refrescoST);
    const tenta = () => {
      const agora = performance.now();
      if (agora - ultimaRolagem < 260 || agora < rolandoAte) { refrescoST = setTimeout(tenta, 220); return; }
      window.ScrollTrigger.refresh();
    };
    refrescoST = setTimeout(tenta, 120);
  };
  // rolagem suave do próprio app: avisa o ScrollTrigger para esperar
  function rolaAte(el, op) {
    if (!el) return;
    rolandoAte = performance.now() + 1400;
    el.scrollIntoView(Object.assign({ behavior: REDUZ ? 'auto' : 'smooth', block: 'start' }, op || {}));
  }
  function renderCardapio() {
    const q = norm(cardBusca);
    let h = '';
    D.categorias.forEach((c) => {
      if (cardCat !== 'todas' && cardCat !== c.id) return;
      const itens = D.sabores.filter((s) => s.cat === c.id && s.ativo !== false && (!q || norm(s.nome + ' ' + s.ing).includes(q)));
      if (!itens.length) return;
      h += '<h3 class="cat-titulo">' + esc(c.nome) + '<small>' + itens.length + ' sabores</small></h3>';
      h += itens.map((s) => '<button type="button" class="item" data-item="' + esc(s.id) + '"' + (s.esgotado ? ' disabled' : '') + '><span class="thumb">' + thumbSabor(s) + '</span><span><span class="n">' + esc(s.nome) + (s.novo ? ' <span class="tag tag-novo">novo</span>' : '') + (window.PPFotos ? PPFotos.selo(s.foto) : '') + (s.esgotado ? ' <span class="tag tag-esg">esgotado hoje</span>' : '') + '</span><span class="i">' + esc(s.ing || 'Consulte os ingredientes no WhatsApp') + '</span><span class="ps num">' + PPPizza.tamanhos(D).map((t) => { const v = precoSabor(s, t.id); return v != null ? '<span>' + esc(t.nome) + ' <b>' + brl(v) + '</b></span>' : ''; }).join('') + '</span></span></button>').join('');
    });
    $('#grade').innerHTML = h || '<p class="vazio-busca">Nenhum sabor com "' + esc(cardBusca) + '". Tente outro ingrediente.</p>';
    observaThumbs($('#grade'));
    refrescaRolagem();
  }
  function bindCardapio() {
    $('#cardCats').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ccat]');
      if (!b) return;
      cardCat = b.dataset.ccat;
      $$('[data-ccat]', $('#cardCats')).forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
      poeIndicador($('#cardCats'), true);
      renderCardapio();
    });
    $('#cardBusca').addEventListener('input', (e) => { cardBusca = e.target.value; renderCardapio(); });
    // inclinação leve do cartão seguindo o mouse (só computador, sem "reduzir movimento")
    if (FINO && !REDUZ) {
      const grade = $('#grade');
      let alvo = null, quadro = 0, ultimo = null;
      const solta = (el) => { el.classList.remove('inclina'); el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); };
      grade.addEventListener('pointermove', (e) => {
        ultimo = e;
        if (quadro) return;
        quadro = requestAnimationFrame(() => {
          quadro = 0;
          const it = ultimo.target.closest && ultimo.target.closest('.item');
          if (alvo && alvo !== it) solta(alvo);
          alvo = it && !it.disabled ? it : null;
          if (!alvo) return;
          const r = alvo.getBoundingClientRect();
          const x = (ultimo.clientX - r.left) / r.width - 0.5, y = (ultimo.clientY - r.top) / r.height - 0.5;
          alvo.classList.add('inclina');
          alvo.style.setProperty('--ry', (x * 9 * MV.forca).toFixed(2) + 'deg');
          alvo.style.setProperty('--rx', (-y * 9 * MV.forca).toFixed(2) + 'deg');
        });
      });
      grade.addEventListener('pointerleave', () => { if (alvo) solta(alvo); alvo = null; });
    }
    $('#grade').addEventListener('click', (e) => {
      const b = e.target.closest('[data-item]');
      if (!b || b.disabled) return;
      const s = sabor(b.dataset.item);
      if (!M.tamanho || precoSabor(s, M.tamanho) == null) { const ts = PPPizza.tamanhos(D).filter((t) => precoSabor(s, t.id) != null); M.tamanho = ((ts.find((t) => t.id === 'grande') || ts[ts.length - 1]) || {}).id || null; }
      if (M.modo === 'meio') { M.sabores[M.ativa] = s.id; if (!M.sabores[M.ativa ? 0 : 1]) M.ativa = M.ativa ? 0 : 1; }
      else M.sabores[0] = s.id;
      M.passo = 1; M.cat = 'todas'; M.busca = ''; M.pronto = false;
      renderEtapa(0); atualizaPalco('all');
      abrirMontador();
    });
  }

  /* ================= carrinho e promoções ================= */
  // na mesa a sacola é outra (não mistura com o pedido de delivery deste aparelho) e muda o código do envio
  const CHAVE_CARRINHO = MESA ? 'carrinho-mesa' : 'carrinho';
  let CART = store.get(CHAVE_CARRINHO, []).filter((l) => (l.tipo === 'pizza' ? l.sabores.every(sabor) : adicional(l.itemId)));
  const salvaCarrinho = () => { store.set(CHAVE_CARRINHO, CART); if (MESA) CK.envioMesa = null; };
  // pedidos pela mesa indisponíveis: o cardápio fica só para ver
  const soVer = () => { if (MESA && !MESA.podeAdicionar()) { toast(MESA.avisoSoVer()); return true; } return false; };
  function addCarrinho(l, silencioso) {
    if (soVer()) return;
    l.uid = uid();
    if (l.tipo === 'item') {
      const ex = CART.find((x) => x.tipo === 'item' && x.itemId === l.itemId);
      if (ex) ex.qtd += l.qtd; else CART.push(l);
    } else CART.push(l);
    salvaCarrinho(); renderFab();
    if (!silencioso && !anima) toast('Adicionado ao pedido.');
  }
  const qtdItem = (id) => (CART.find((x) => x.tipo === 'item' && x.itemId === id) || { qtd: 0 }).qtd;
  function setQtdItem(id, q) {
    const ex = CART.find((x) => x.tipo === 'item' && x.itemId === id);
    if (q > (ex ? ex.qtd : 0) && soVer()) return;
    if (ex) { ex.qtd = q; if (q <= 0) CART = CART.filter((x) => x !== ex); }
    else if (q > 0) CART.push({ uid: uid(), tipo: 'item', itemId: id, qtd: q });
    salvaCarrinho(); renderFab();
  }
  const subtotal = () => CART.reduce((s, l) => s + precoLinha(l) * l.qtd, 0);
  const qtdTotal = () => CART.reduce((s, l) => s + l.qtd, 0);

  function unidades() {
    const u = [];
    CART.forEach((l) => { for (let k = 0; k < l.qtd; k++) u.push({ k: l.uid + ':' + k, tipo: l.tipo, tamanho: l.tamanho, sabores: l.sabores || [], itemId: l.itemId, preco: precoLinha(l), bordaPreco: l.tipo === 'pizza' ? borda(l.borda).preco || 0 : 0 }); });
    return u;
  }
  function slotAceita(sl, u) {
    if (sl.tipo === 'pizza') {
      if (u.tipo !== 'pizza') return false;
      if (sl.tamanho && u.tamanho !== sl.tamanho) return false;
      if (sl.categorias.length || sl.sabores.length) return u.sabores.every((id) => { const s = sabor(id); return s && (sl.categorias.includes(s.cat) || sl.sabores.includes(id)); });
      return true;
    }
    return u.tipo === 'item' && (!sl.itens.length || sl.itens.includes(u.itemId));
  }
  // Promoções seguem o relógio da pizzaria (Brasília, qualquer que seja o fuso do celular) e o dia de trabalho: até
  // as 5h ainda é a noite anterior (00:30 de quarta conta como terça, 24:30). Horários de 00:00 a 04:59 são dessa
  // madrugada, então "18:00 às 01:00" e "até 00:00" funcionam. A mesma conta está em precos.js (servidor).
  const FMT_LOJA = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' });
  const DIA_SEM = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const CORTE_MIN = 5 * 60;
  function agoraLoja(t = Date.now()) {
    const p = Object.fromEntries(FMT_LOJA.formatToParts(new Date(t - CORTE_MIN * 60e3)).map((x) => [x.type, x.value]));
    return { dia: DIA_SEM[p.weekday], min: (+p.hour) * 60 + (+p.minute) + CORTE_MIN, hoje: p.year + '-' + p.month + '-' + p.day };
  }
  const minPromo = (s) => { const m = hm(s); return m < CORTE_MIN ? m + 1440 : m; };
  function quandoOk(q, ctx, ignoraCanal) {
    const ag = agoraLoja();
    if (q.dias && q.dias.length && !q.dias.includes(ag.dia)) return false;
    if (q.horaIni && ag.min < minPromo(q.horaIni)) return false;
    if (q.horaFim && ag.min > minPromo(q.horaFim)) return false;
    if (q.dataIni && ag.hoje < q.dataIni) return false;
    if (q.dataFim && ag.hoje > q.dataFim) return false;
    if (!ignoraCanal && q.canal && q.canal !== 'todos' && ctx.modo !== q.canal) return false;
    if (q.cupom && norm(ctx.cupom).toUpperCase() !== norm(q.cupom).toUpperCase()) return false;
    return true;
  }
  function casar(p, disp) {
    const usados = [];
    const livres = disp.slice().sort((a, b) => b.preco - a.preco);
    let faltam = 0, slotFalta = null;
    p.condicao.slots.forEach((sl) => {
      let pegou = 0;
      for (let i = 0; i < livres.length && pegou < sl.qtd; i++) {
        if (!usados.includes(livres[i]) && slotAceita(sl, livres[i])) { usados.push(livres[i]); pegou++; }
      }
      if (pegou < sl.qtd) { faltam += sl.qtd - pegou; slotFalta = slotFalta || sl; }
    });
    return { ok: faltam === 0, usados, faltam, slotFalta, total: p.condicao.slots.reduce((s, sl) => s + sl.qtd, 0) };
  }
  function beneficio(p, usados, ctx) {
    const r = p.recompensa;
    const soma = p.condicao.tipo === 'itens' ? usados.reduce((s, u) => s + u.preco, 0) : ctx.sub;
    switch (r.tipo) {
      case 'preco_fixo': return Math.max(0, soma - r.valor);
      case 'desconto_pct': return Math.round(soma * r.valor) / 100;
      case 'desconto_valor': return Math.min(r.valor, soma);
      case 'frete_gratis': return ctx.modo === 'entrega' ? ctx.taxa || 0 : 0;
      case 'borda_gratis': return (p.condicao.tipo === 'itens' ? usados : ctx.units).reduce((s, u) => s + (u.bordaPreco || 0), 0);
      case 'brinde': return (adicional(r.itemId) || { preco: 0 }).preco;
    }
    return 0;
  }
  function calcularPromos(ctx) {
    const units = unidades();
    const sub = units.reduce((s, u) => s + u.preco, 0);
    ctx = Object.assign({ sub, units }, ctx);
    const aplic = [];
    let livres = units.slice();
    const contagem = {};
    const elegiveis = D.promocoes.filter((p) => p.ativa && quandoOk(p.quando, ctx));
    let naoAcum = null;
    for (let guarda = 0; guarda < 30; guarda++) {
      let melhor = null;
      elegiveis.forEach((p) => {
        if ((contagem[p.id] || 0) >= (p.regras.maxPorPedido || 1)) return;
        if (!p.regras.acumula && naoAcum && naoAcum !== p.id) return;
        let usados = [];
        if (p.condicao.tipo === 'itens') { const m = casar(p, livres); if (!m.ok) return; usados = m.usados; }
        else if (sub < (p.condicao.valorMin || 0) || contagem[p.id]) return;
        const ben = beneficio(p, usados, ctx);
        if (ben <= 0) return;
        if (!melhor || ben > melhor.ben || (ben === melhor.ben && p.regras.prioridade < melhor.p.regras.prioridade)) melhor = { p, usados, ben };
      });
      if (!melhor) break;
      aplic.push({ id: melhor.p.id, nome: melhor.p.nome, tipo: melhor.p.recompensa.tipo, valor: melhor.ben, brinde: melhor.p.recompensa.tipo === 'brinde' ? melhor.p.recompensa.itemId : null });
      contagem[melhor.p.id] = (contagem[melhor.p.id] || 0) + 1;
      if (!melhor.p.regras.acumula) naoAcum = melhor.p.id;
      livres = livres.filter((u) => !melhor.usados.includes(u));
    }
    // dica da próxima recompensa
    let dica = null;
    D.promocoes.filter((p) => p.ativa && !contagem[p.id] && quandoOk(p.quando, ctx, true)).forEach((p) => {
      if (!p.regras.acumula && naoAcum) return;
      if (p.condicao.tipo === 'valor') {
        const falta = (p.condicao.valorMin || 0) - sub;
        if (falta > 0 && falta <= p.condicao.valorMin * 0.6) {
          const d = { p, pct: sub / p.condicao.valorMin, texto: 'Faltam ' + brl(falta) + ' para ' + rotuloRecompensa(p) };
          if (!dica || d.pct > dica.pct) dica = d;
        }
      } else {
        const m = casar(p, livres);
        if (!m.ok && m.faltam === 1 && m.total > 1 && m.usados.length) {
          const pid = padraoDoSlot(m.slotFalta, 0);
          const d = { p, pct: m.usados.length / m.total, texto: 'Adicione ' + descSlot(m.slotFalta) + ' e feche o ' + p.nome + (p.recompensa.tipo === 'preco_fixo' ? ' por ' + brl(p.recompensa.valor) : ''), slot: m.slotFalta, pid };
          if (!dica || d.pct > dica.pct) dica = d;
        }
      }
    });
    const desconto = aplic.filter((a) => !a.brinde && a.tipo !== 'frete_gratis').reduce((s, a) => s + a.valor, 0);
    const freteGratis = aplic.some((a) => a.tipo === 'frete_gratis');
    return { aplic, dica, sub, desconto, freteGratis };
  }
  function rotuloRecompensa(p) {
    const r = p.recompensa;
    return r.tipo === 'frete_gratis' ? 'ganhar frete grátis' : r.tipo === 'brinde' ? 'ganhar ' + ((adicional(r.itemId) || {}).nome || 'um brinde') : r.tipo === 'borda_gratis' ? 'ganhar borda grátis' : r.tipo === 'desconto_pct' ? 'ganhar ' + r.valor + '% de desconto' : 'ganhar ' + brl(r.valor) + ' de desconto';
  }
  function descSlot(sl) {
    if (sl.tipo === 'item') { const ns = sl.itens.map((i) => (adicional(i) || {}).nome).filter(Boolean); return '1 ' + (ns.length ? ns.slice(0, 2).join(' ou ') : 'bebida'); }
    const alvo = sl.sabores.length ? sl.sabores.map((i) => (sabor(i) || {}).nome).join(' ou ') : sl.categorias.length ? sl.categorias.map((c) => (cat(c) || {}).nome).join(' ou ') : 'pizza';
    return '1 ' + (sl.tamanho ? nomeTam(sl.tamanho).toLowerCase() + ' ' : '') + alvo.toLowerCase();
  }
  function renderFab() {
    const q = qtdTotal();
    const fab = $('#fab');
    // pedido vazio e um pedido deste aparelho de mais de uma hora atrás: o botão vira "Pedir de novo"
    const u = !q && !BALCAO ? ultimoPedido() : null;
    const denovo = !!(u && Date.now() - (u.em || 0) > 36e5);
    fab.classList.toggle('visivel', q > 0 || denovo);
    fab.classList.toggle('denovo', denovo);
    $('#fabRotulo').textContent = denovo ? 'Pedir de novo' : 'Ver pedido';
    if (denovo) {
      $('#fabQtd').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/></svg>';
      fab.setAttribute('aria-label', 'Pedir de novo o último pedido');
    } else if (!seguraContador) $('#fabQtd').textContent = q;
    const pr = calcularPromos({ modo: CK.modo, taxa: CK.taxa, cupom: CK.cupom });
    $('#fabVal').textContent = brl(pr.sub - pr.desconto);
    if (!denovo) fab.setAttribute('aria-label', 'Abrir pedido: ' + q + (q === 1 ? ' item, ' : ' itens, ') + brl(pr.sub - pr.desconto));
    renderSacolaMont();
  }

  /* ================= checkout =================
     Três passos: (1) Seu pedido, com o que combina (acompanhamentos e bebidas em cartões desenhados, um toque põe,
     nada obrigatório); (2) Entrega e pagamento numa tela só, já preenchida com o que este aparelho usou da última vez
     e com os dados da conta; (3) Confirmar e mandar pelo WhatsApp. As regras seguem as de sempre: pedido mínimo,
     faixas de entrega, loja fechada, modo teste, promoções e descontos, esgotado, combos, borda e massa, observações. */
  const CK = Object.assign({ passo: 0, modo: null, nome: '', fone: '', cep: '', rua: '', bairro: '', cidade: '', numero: '', compl: '', ref: '', km: null, taxa: null, geo: null, geoPrec: null, geoSalvo: false, fora: false, viaBairro: false, bairroSel: '', calcErro: '', calculando: false, pag: null, trocoPara: '', semTroco: false, cupom: '', obsGeral: '', enviado: null, semNumero: false, endManual: false, buscandoCep: false, cepErro: '', auto: false }, store.get('cliente', {}), { passo: 0, enviado: null, calculando: false, buscandoCep: false, cepErro: '', km: null, taxa: null, fora: false, viaBairro: false, bairroSel: '', auto: false });
  if (!['entrega', 'retirada'].includes(CK.modo)) CK.modo = 'entrega';
  if (!['pix', 'credito', 'debito', 'dinheiro', 'online'].includes(CK.pag)) CK.pag = null;
  // na mesa: sem entrega nem pagamento (a conta é paga no caixa); só o apelido e a observação
  if (MESA) Object.assign(CK, { modo: 'retirada', pag: null, cupom: '', obsGeral: '', apelido: '', envioMesa: null });
  // o que este aparelho lembra para a próxima vez (nunca no lançamento da equipe nem na mesa)
  const salvaCliente = () => { if (BALCAO || MESA) return; store.set('cliente', { nome: CK.nome, fone: CK.fone, cep: CK.cep, rua: CK.rua, bairro: CK.bairro, cidade: CK.cidade, numero: CK.numero, compl: CK.compl, ref: CK.ref, semNumero: CK.semNumero, endManual: CK.endManual, modo: CK.modo, pag: CK.pag, geo: CK.geo, geoPrec: CK.geoPrec }); };
  const passosCK = () => (MESA ? ['pedido', 'confirmar'] : ['pedido', 'dados', 'confirmar']);
  const NOME_CK = { pedido: 'Seu pedido', dados: 'Entrega e pagamento', confirmar: MESA ? 'Enviar para a cozinha' : 'Confirmar' };
  function totais() {
    const pr = calcularPromos({ modo: CK.modo, taxa: CK.taxa, cupom: CK.cupom });
    const taxa = CK.modo === 'entrega' && !pr.freteGratis ? CK.taxa || 0 : 0;
    const T = Object.assign(pr, { taxa, total: Math.max(0, pr.sub - pr.desconto) + taxa });
    return window.ExtrasPP && !BALCAO && !MESA ? ExtrasPP.totais(T) : T; // saldo de fidelidade (extras.js)
  }
  function abrirGaveta(passo) {
    CK.passo = CART.length ? passo || 0 : 0; CK.enviado = null; CK.auto = false;
    atualizaCardapio();
    if (!$('#gaveta').classList.contains('aberto')) abreTela('gav');
    $('#gaveta').classList.add('aberto'); $('#veu').classList.add('aberto');
    $('#gaveta').setAttribute('aria-hidden', 'false');
    document.documentElement.style.overflow = 'hidden';
    renderGaveta();
    setTimeout(() => $('#gavFechar').focus(), 50);
  }
  function fecharGaveta(trocar) {
    if ($('#gaveta').classList.contains('aberto') && !trocar) fechaTela('gav');
    $('#gaveta').classList.remove('aberto'); $('#veu').classList.remove('aberto');
    $('#gaveta').setAttribute('aria-hidden', 'true');
    document.documentElement.style.overflow = '';
    if (CK.enviado) { CK.enviado = null; }
  }
  // linha do carrinho que não dá mais para pedir (esgotou ou saiu do cardápio depois de entrar no carrinho)
  function indisponivel(l) {
    if (l.tipo === 'pizza') {
      const s = l.sabores.map(sabor).find((x) => !saborDisp(x, l.tamanho));
      return s === undefined ? null : !s || s.ativo === false || precoSabor(s, l.tamanho) == null ? 'saiu do cardápio' : 'esgotado hoje';
    }
    const a = adicional(l.itemId);
    return !a || a.ativo === false ? 'saiu do cardápio' : a.esgotado ? 'esgotado hoje' : null;
  }
  const nomeLinha = (l) => (l.tipo === 'pizza' ? 'Pizza ' + l.sabores.map((id) => (sabor(id) || { nome: id }).nome).join(' / ') : (adicional(l.itemId) || { nome: 'item' }).nome);
  function erroIndisponivel() {
    const ls = CART.filter(indisponivel);
    if (!ls.length) return null;
    return (ls.length === 1 ? nomeLinha(ls[0]) + ' ' + (indisponivel(ls[0]) === 'esgotado hoje' ? 'esgotou' : 'saiu do cardápio') : ls.length + ' itens do seu pedido não estão mais disponíveis') + '. Remova do pedido para continuar.';
  }
  function erroEntrega() {
    if (!CK.modo) return 'Escolha entrega ou retirada.';
    if (!CK.nome.trim()) return 'Informe seu nome.';
    if (!BALCAO && String(CK.fone).replace(/\D/g, '').length < 10) return 'Informe um WhatsApp com DDD.';
    if (CK.modo === 'entrega') {
      if (CK.buscandoCep) return 'Aguarde a busca do CEP.';
      if (!CK.rua.trim() || !CK.bairro.trim()) return CK.endManual ? 'Preencha a rua e o bairro.' : 'Digite o CEP ou preencha o endereço à mão.';
      if (!CK.numero.trim() && !CK.semNumero) return 'Informe o número ou marque "Sem número".';
      if (CK.fora) return 'Esse endereço está fora da nossa área de entrega. Que tal retirar no balcão?';
      if (CK.calculando) return 'Aguarde: estamos calculando a taxa de entrega.';
      if (CK.taxa == null) return CK.viaBairro ? 'Escolha a região da entrega.' : 'Calcule a taxa de entrega antes de continuar.';
    }
    return null;
  }
  function erroPagamento() {
    if (!CK.pag || (CK.pag === 'online' && !pagsCK().some((x) => x[0] === 'online'))) return 'Escolha a forma de pagamento.';
    if (CK.pag === 'dinheiro' && !CK.semTroco) {
      const v = parseFloat(String(CK.trocoPara).replace(',', '.'));
      if (!v) return 'Informe com quanto vai pagar, ou marque que não precisa de troco.';
      if (v < totais().total) return 'O valor em mãos precisa ser maior que o total (' + brl(totais().total) + ').';
    }
    return null;
  }
  function validaCK(p) {
    if (p === 'pedido' || p === 'confirmar') {
      const e = erroIndisponivel(); if (e) return e;
      if (!CART.length) return 'Seu pedido está vazio.';
      if (subtotal() < (D.config.pedidoMinimo || 0)) return 'Pedido mínimo de ' + brl(D.config.pedidoMinimo) + ' em produtos.';
    }
    if (MESA) return p === 'confirmar' ? MESA.bloqueio() : null; // na mesa não há entrega nem pagamento
    if (p === 'dados' || p === 'confirmar') { const e = erroEntrega() || erroPagamento(); if (e) return e; }
    if (p === 'confirmar' && window.ExtrasPP) { const ex = ExtrasPP.erroConfirmar(podePedir()); if (ex !== undefined) return ex; } // agendamento (extras.js)
    if (p === 'confirmar' && !podePedir()) return 'Estamos fechados agora. ' + statusAgora().texto + '.';
    return null;
  }
  // o campo que resolve o erro (recebe o foco junto com a mensagem)
  function campoDoErro(msg) {
    const m = String(msg || '');
    const id = /nome/.test(m) ? 'ckNome' : /WhatsApp|telefone/.test(m) ? 'ckFone' : /CEP|endereço à mão/.test(m) ? (CK.endManual ? 'ckRua' : 'ckCep') : /rua e o bairro/.test(m) ? 'ckRua' : /número/.test(m) ? 'ckNumero' : /região/.test(m) ? 'ckBairroSel' : /troco|com quanto|valor em mãos/.test(m) ? 'ckTroco' : null;
    if (id) return document.getElementById(id);
    if (/Calcule a taxa/.test(m)) return $('#gavCorpo [data-ck="calcular"]');
    if (/pagamento/.test(m)) return $('#gavCorpo [data-pag]');
    if (/entrega ou retirada/.test(m)) return $('#gavCorpo [data-modo-ck]');
    return null;
  }
  function mostraErroCK(err) {
    const box = $('#ckErro');
    if (box) box.textContent = err;
    if (anima && box) G.fromTo(box, { x: -6 }, { x: 0, duration: 0.4, ease: 'elastic.out(1,.3)' });
    const c = campoDoErro(err);
    if (c && c.focus && !c.disabled) { c.focus({ preventScroll: true }); if (c.scrollIntoView) c.scrollIntoView({ block: 'center', behavior: REDUZ ? 'auto' : 'smooth' }); }
  }
  function renderGaveta(dir) {
    const ps = passosCK();
    const vazio = !CART.length && !CK.enviado;
    if (vazio) CK.passo = 0;
    const p = ps[CK.passo];
    $('#gavPassos').innerHTML = CK.enviado || vazio ? '' : htmlStepper(ps.map((x) => NOME_CK[x]), CK.passo, 'ckir');
    $('#gavTitulo').textContent = CK.enviado ? (MESA ? 'Pedido enviado' : 'Quase lá') : vazio ? 'Seu pedido' : NOME_CK[p];
    const corpo = $('#gavCorpo');
    const T = totais();
    let h = '';
    if (CK.enviado) h = htmlEnviado();
    else if (vazio) h = htmlVazio();
    else if (p === 'pedido') h = htmlPedido(T);
    else if (p === 'dados') h = htmlDados(T);
    else h = htmlConfirmar(T);
    // mesma tela atualizada: mantém onde o cliente estava (inclusive no meio do trilho "combina com")
    const trilhos = $$('.combina-trilho', corpo).map((t) => t.scrollLeft), rolagem = corpo.scrollTop;
    corpo.innerHTML = h;
    $$('.combina-trilho', corpo).forEach((t, i) => { t.scrollLeft = trilhos[i] || 0; });
    corpo.scrollTop = dir ? 0 : rolagem;
    const ultimo = CK.passo === ps.length - 1;
    let rod = '';
    if (CK.enviado && MESA) {
      rod = '<div class="botoes"><button class="btn btn-ghost" type="button" data-ck="mesa-conta">Minha conta</button><button class="btn" type="button" data-ck="novo">Pedir mais</button></div>';
    } else if (CK.enviado) {
      rod = '<div class="botoes"><button class="btn btn-ghost" type="button" data-ck="novo">Já enviei · fazer novo pedido</button></div>';
    } else if (vazio) {
      rod = '<div class="botoes"><button class="btn" type="button" data-ck="outra">Montar minha pizza <span class="seta" aria-hidden="true">→</span></button></div>';
    } else {
      const errFim = ultimo ? validaCK('confirmar') : null;
      rod = '<div class="linha-total"><span>' + (T.desconto ? '<s style="color:var(--texto-2)">' + brl(T.sub + T.taxa) + '</s> ' : '') + 'Total' + (CK.modo === 'entrega' && CK.taxa == null ? ' sem entrega' : '') + '</span><b class="num">' + brl(T.total) + '</b></div><div class="erro-msg" id="ckErro" aria-live="polite">' + (errFim ? esc(errFim) : '') + '</div><div class="botoes">' +
        (CK.passo > 0 ? '<button class="btn btn-ghost" type="button" data-ck="voltar">Voltar</button>' : '<button class="btn btn-ghost" type="button" data-ck="fechar">Comprar mais</button>') +
        (ultimo ? (MESA ? '<button class="btn btn-verde" type="button" data-ck="mesa-enviar"' + (errFim ? ' aria-disabled="true"' : '') + '>Enviar para a cozinha</button>' : BALCAO ? '<button class="btn btn-verde" type="button" data-ck="lancar">Lançar no painel</button>' : '<a class="btn btn-verde btn-zap" id="btnZap" href="' + esc(linkZap(T)) + '" target="_blank" rel="noopener"' + (errFim ? ' aria-disabled="true"' : '') + '>' + ICO.zap + 'Concluir no WhatsApp</a>')
          : '<button class="btn" type="button" data-ck="avancar">' + (CK.passo === 0 ? 'Continuar' : 'Revisar pedido') + ' <span class="seta" aria-hidden="true">→</span></button>') + '</div>';
    }
    $('#gavRodape').innerHTML = rod;
    if (dir) {
      // passo novo: o foco vai para o título (leitor de tela anuncia o passo) e o conteúdo entra pelo lado certo
      setTimeout(() => { const t = $('#gavTitulo'); if (t && $('#gaveta').classList.contains('aberto')) t.focus({ preventScroll: true }); }, 30);
      if (anima) G.from(corpo.children, { x: dir * 24 * MV.forca, opacity: 0, duration: dur(0.3), stagger: dur(0.03), ease: MV.gsap.saida });
    }
    if (CK.enviado && anima && !MESA) {
      G.to('.caixa .tampa', { rotationX: 0, duration: dur(0.7), delay: 0.4, ease: MV.gsap.mola });
      G.from('.caixa svg', { y: -60, opacity: 0, duration: dur(0.5), ease: 'power2.out' });
    }
    if (p === 'dados' && !CK.enviado && !vazio) taxaAutomatica();
  }
  function descPizza(l) {
    const sabs = l.sabores.map((id) => (sabor(id) || {}).nome);
    const partes = [sabs.length > 1 ? '½ ' + sabs[0] + ' + ½ ' + sabs[1] : sabs[0]];
    const b = borda(l.borda); if (b.cor) partes.push('borda ' + b.nome.toLowerCase());
    if (D.massas.length > 1) partes.push('massa ' + massa(l.massa).nome.toLowerCase());
    return partes.join(' · ');
  }

  /* ---- passo 1: seu pedido ---- */
  function htmlPedido(T) {
    let h = CART.map((l) => {
      const ind = indisponivel(l);
      return (ind ? '<div class="linha-esg" role="alert"><b>' + esc(nomeLinha(l)) + '</b> ' + ind + '. Remova para continuar.</div>' : '') + htmlLinhaCarrinho(l);
    }).join('');
    T.aplic.forEach((a) => { h += '<div class="promo-aplicada">' + ICO.festa + '<span>' + esc(a.nome) + (a.brinde ? ' · ' + esc((adicional(a.brinde) || {}).nome) + ' grátis' : '') + '</span><b class="num">' + (a.tipo === 'frete_gratis' ? 'frete grátis' : '−' + brl(a.valor)) + '</b></div>'; });
    if (T.dica) h += '<div class="barra-promo"><p>' + ICO.presente + '<span>' + esc(T.dica.texto) + '</span></p><div class="trilho"><div class="enche" style="width:' + Math.round(T.dica.pct * 100) + '%"></div></div>' + (T.dica.pid ? '<button class="link-acao" type="button" data-dica="1">Adicionar agora</button>' : '') + '</div>';
    if (subtotal() < (D.config.pedidoMinimo || 0)) h += '<div class="info-box">Pedido mínimo de <b>' + brl(D.config.pedidoMinimo) + '</b> em produtos. Faltam ' + brl(D.config.pedidoMinimo - subtotal()) + '.</div>';
    if (D.promocoes.some((p) => p.ativa && p.quando.cupom) || (window.ExtrasPP && !BALCAO && ExtrasPP.aceitaCupom())) h += '<label class="campo-rot">Tem cupom?<input class="campo" id="ckCupom" value="' + esc(CK.cupom) + '" placeholder="Digite o código" autocomplete="off">' + (window.ExtrasPP ? ExtrasPP.notaCupom() : '') + '</label>';
    h += '<button class="btn btn-ghost" type="button" data-ck="outra">+ Montar outra pizza</button>';
    return h + htmlCombina();
  }
  function htmlLinhaCarrinho(l) {
    if (l.tipo === 'pizza') return '<div class="linha-item">' + miniSVG({ sabores: l.sabores, tamanho: l.tamanho, borda: l.borda }) + '<div><div class="n">Pizza ' + esc(nomeTam(l.tamanho)) + '</div><div class="d">' + esc(descPizza(l)) + (l.obs ? '<br>Obs.: ' + esc(l.obs) : '') + '</div><button class="link-acao" type="button" data-editar="' + l.uid + '">Editar</button></div><div class="dir"><span class="p num">' + brl(precoLinha(l) * l.qtd) + '</span><span class="qtd-ctrl"><button type="button" data-menos="' + l.uid + '" aria-label="Diminuir: ' + esc(nomeLinha(l)) + '">−</button><span class="num">' + l.qtd + '</span><button type="button" data-mais="' + l.uid + '" aria-label="Aumentar: ' + esc(nomeLinha(l)) + '">+</button></span></div></div>';
    const a = adicional(l.itemId) || { nome: 'Item', preco: 0 };
    return '<div class="linha-item"><span class="arte-ad" aria-hidden="true">' + arteAdicional(a) + '</span><div><div class="n">' + esc(a.nome) + '</div><div class="d">' + esc(a.grupo || '') + '</div></div><div class="dir"><span class="p num">' + brl(a.preco * l.qtd) + '</span><span class="qtd-ctrl"><button type="button" data-menos="' + l.uid + '" aria-label="Diminuir: ' + esc(a.nome) + '">−</button><span class="num">' + l.qtd + '</span><button type="button" data-mais="' + l.uid + '" aria-label="Aumentar: ' + esc(a.nome) + '">+</button></span></div></div>';
  }
  // "Combina com…": acompanhamentos e bebidas em cartões desenhados; um toque põe no pedido, nada é obrigatório
  function htmlCombina() {
    // os destaques da loja e os mais pedidos primeiro (Marketing → Venda adicional)
    const ord = (l) => (window.ExtrasPP && !BALCAO ? ExtrasPP.ordena(l) : l);
    const grupos = [['acompanhamento', 'Pra acompanhar'], ['bebida', 'Pra beber']].map(([tipo, rot]) => [rot, ord(D.adicionais.filter((a) => a.tipo === tipo && a.ativo !== false))]).filter(([, l]) => l.length);
    if (!grupos.length) return '';
    return '<section class="combina" aria-labelledby="ckCombina"><div class="combina-cab"><h4 id="ckCombina">Combina com…</h4><span>opcional</span></div>' +
      grupos.map(([rot, itens]) => (grupos.length > 1 ? '<p class="combina-sub">' + rot + '</p>' : '') + '<div class="combina-trilho" role="list" aria-label="' + rot + '">' + itens.map(cartaoCombina).join('') + '</div>').join('') + '</section>';
  }
  function cartaoCombina(a) {
    const q = qtdItem(a.id);
    return '<div class="combina-card' + (q ? ' no-pedido' : '') + (a.esgotado ? ' esgotado' : '') + (a._top ? ' ex-top-wrap' : '') + '" role="listitem" data-combina="' + esc(a.id) + '"' + (!q && !a.esgotado ? ' data-ad-card="' + esc(a.id) + '"' : '') + '>' + (a._top ? '<span class="ex-top">mais pedido junto</span>' : '') +
      '<span class="combina-arte" aria-hidden="true">' + arteAdicional(a) + '</span>' +
      '<span class="combina-nome">' + esc(a.nome) + '</span>' + (a.exemplo ? tagExemplo() : '') +
      '<span class="combina-preco num">' + brl(a.preco) + '</span>' +
      (a.esgotado ? '<span class="tag tag-esg">esgotado</span>'
        : q ? '<span class="qtd-ctrl"><button type="button" data-ad-menos="' + esc(a.id) + '" aria-label="Tirar um ' + esc(a.nome) + '">−</button><span class="num">' + q + '</span><button type="button" data-ad-mais="' + esc(a.id) + '" aria-label="Mais um ' + esc(a.nome) + '">+</button></span>'
          : '<button type="button" class="combina-add" data-ad-mais="' + esc(a.id) + '" aria-label="Adicionar ' + esc(a.nome) + ' ao pedido">Adicionar</button>') + '</div>';
  }

  /* ---- passo 2: entrega e pagamento ---- */
  function htmlDados(T) {
    let h = '<section class="ck-bloco" aria-labelledby="ckTitModo"><h4 class="ck-tit" id="ckTitModo">Como você quer receber?</h4><div class="ck-modos" role="group" aria-labelledby="ckTitModo">' +
      '<button type="button" class="op" data-modo-ck="entrega" aria-pressed="' + (CK.modo === 'entrega') + '">' + ICO.moto + '<span class="nome">Entrega</span><small>' + esc(D.config.tempoEntrega) + '</small></button>' +
      '<button type="button" class="op" data-modo-ck="retirada" aria-pressed="' + (CK.modo === 'retirada') + '">' + ICO.sacola + '<span class="nome">Retirada</span><small>' + esc(D.config.tempoRetirada) + ' · sem taxa</small></button></div></section>';
    h += '<section class="ck-bloco" aria-labelledby="ckTitDados"><h4 class="ck-tit" id="ckTitDados">Seus dados</h4><div class="form-grid"><label class="campo-rot">Seu nome<input class="campo" id="ckNome" value="' + esc(CK.nome) + '" autocomplete="name"></label><label class="campo-rot">WhatsApp com DDD<input class="campo num" id="ckFone" value="' + esc(CK.fone) + '" inputmode="tel" autocomplete="tel" placeholder="(16) 9 0000-0000">' + (window.ExtrasPP && !BALCAO ? ExtrasPP.notaCarrinho() : '') + '</label></div>';
    if (!BALCAO && window.ContaPP && ContaPP.ativa && !contaAtual()) h += '<button type="button" class="entrar-dica" data-ck="entrar">' + ICO.entrar + '<span>Já pediu antes? <b>Entre</b> e use seus endereços salvos</span></button>';
    h += '</section>';
    if (CK.modo === 'retirada') h += '<div class="info-box"><b>Retire em:</b>' + esc(D.config.endereco) + '<span>Pronto em ' + esc(D.config.tempoRetirada) + '.</span></div>';
    else h += '<section class="ck-bloco" aria-labelledby="ckTitEnd"><h4 class="ck-tit" id="ckTitEnd">Endereço da entrega</h4>' + htmlEndereco() + '</section>';
    h += '<section class="ck-bloco" aria-labelledby="ckTitPag"><h4 class="ck-tit" id="ckTitPag">Pagamento</h4>' + htmlPagamento(T) + '</section>';
    return h;
  }
  function htmlEndereco() {
    let h = htmlEnderecosSalvos();
    // 1) CEP sozinho; ao completar, o endereço é buscado. 2) Número (ou "Sem número") e complemento.
    // Sem CEP, CEP inexistente ou CEP geral da cidade: rua e bairro digitados à mão.
    h += '<div class="cep-linha"><label class="campo-rot">CEP da entrega<input class="campo num" id="ckCep" value="' + esc(CK.cep) + '" inputmode="numeric" maxlength="9" autocomplete="postal-code" placeholder="00000-000"></label>' + (CK.buscandoCep ? '<span class="cep-status" aria-live="polite">Buscando endereço…</span>' : '') + '</div>';
    if (CK.cepErro) h += '<div class="info-box alerta">' + esc(CK.cepErro) + '</div>';
    if (CK.endManual) {
      h += '<div class="form-grid"><label class="campo-rot full">Rua<input class="campo" id="ckRua" value="' + esc(CK.rua) + '" autocomplete="address-line1" placeholder="Ex.: Rua Tibiriçá"></label>' +
        '<label class="campo-rot full">Bairro<input class="campo" id="ckBairro" value="' + esc(CK.bairro) + '"></label></div>' +
        '<button class="link-acao" type="button" data-ck="porcep">Buscar pelo CEP</button>';
    } else if (CK.rua) {
      h += '<div class="end-achado"><div><b>' + esc(CK.rua) + '</b><span>' + esc([CK.bairro, CK.cidade].filter(Boolean).join(' · ')) + '</span></div><button class="link-acao" type="button" data-ck="manual">Corrigir</button></div>';
    } else if (!CK.buscandoCep) {
      h += '<button class="link-acao" type="button" data-ck="manual">Não sei o CEP · preencher o endereço à mão</button>';
    }
    if (CK.rua || CK.endManual) {
      h += '<div class="num-linha"><label class="campo-rot">Número<input class="campo num" id="ckNumero" value="' + esc(CK.numero) + '" inputmode="numeric" autocomplete="off"' + (CK.semNumero ? ' disabled placeholder="s/n"' : '') + '></label>' +
        '<label class="check-sn"><input type="checkbox" id="ckSemNum"' + (CK.semNumero ? ' checked' : '') + '> Sem número</label></div>' +
        '<div class="form-grid"><label class="campo-rot full"><span>Complemento <small>(opcional)</small></span><input class="campo" id="ckCompl" value="' + esc(CK.compl) + '" placeholder="Apto, bloco, casa dos fundos…"></label>' +
        '<label class="campo-rot full"><span>Ponto de referência <small>(opcional)</small></span><input class="campo" id="ckRef" value="' + esc(CK.ref) + '"></label></div>';
    }
    if (CK.viaBairro) {
      h += '<div class="info-box alerta">Não conseguimos medir a distância automaticamente. Escolha a região mais próxima:</div><label class="campo-rot">Região de entrega<select class="campo" id="ckBairroSel"><option value="">Escolha…</option>' + D.entrega.bairros.map((b, i) => '<option value="' + i + '"' + (String(CK.bairroSel) === String(i) ? ' selected' : '') + '>' + esc(b.nome) + ' · ' + b.km + ' km</option>').join('') + '</select></label>';
    } else if (CK.calculando) h += '<div class="info-box" aria-live="polite">Calculando a distância até a pizzaria…</div>';
    else if ((CK.rua || CK.endManual) && CK.taxa == null && !CK.fora) h += '<button class="btn btn-verde" type="button" data-ck="calcular">Calcular taxa de entrega</button>';
    if (CK.fora) h += '<div class="info-box alerta"><b>Fora da área de entrega</b>Entregamos até ' + maxKm() + ' km' + (CK.km != null ? '; seu endereço fica a ' + CK.km.toFixed(1).replace('.', ',') + ' km' : '') + '. Você pode escolher retirada.</div>';
    else if (CK.taxa != null) h += '<div class="info-box okk" aria-live="polite"><b>Entregamos aí!</b>' + (CK.km != null ? CK.km.toFixed(1).replace('.', ',') + ' km de rota · ' : '') + 'taxa ' + brl(CK.taxa) + (CK.viaBairro ? '' : ' <button class="link-acao" type="button" data-ck="calcular">Recalcular</button>') + '</div>';
    if (CK.geo && !CK.viaBairro && (CK.taxa != null || CK.fora) && window.LocalPP) h += htmlLocalMapa();
    if (CK.calcErro) h += '<div class="info-box alerta">' + esc(CK.calcErro) + '</div>';
    return h;
  }
  // endereço completo e taxa ainda não calculada: calcula sozinho, uma vez por abertura da gaveta (o endereço de
  // sempre deste aparelho, ou o mais recente da conta de quem entrou)
  function taxaAutomatica() {
    if (CK.auto || CK.modo !== 'entrega' || CK.calculando || CK.buscandoCep || CK.taxa != null || CK.fora || CK.viaBairro) return;
    const c = contaAtual();
    if (!CK.rua && !CK.endManual && c && (c.enderecos || []).length) { CK.auto = true; usarEnderecoSalvo(c.enderecos[0]); return; }
    if (!podeCalcular()) return;
    CK.auto = true;
    if (CK.geo && CK.geoPrec) rotaDoGeoGuardado(); else calcularEntrega();
  }
  // o aparelho já sabe onde fica o endereço: só refaz a rota até a pizzaria (a taxa vale a tabela de hoje)
  async function rotaDoGeoGuardado() {
    CK.calculando = true; renderGaveta();
    try {
      const a = await coordLoja();
      const km = await kmRota(a, CK.geo);
      const tx = taxaPara(km);
      Object.assign(CK, { km, taxa: tx, fora: tx == null, lojaGeo: a, geoSalvo: true });
    } catch (er) { CK.calculando = false; calcularEntrega(); return; }
    CK.calculando = false; renderGaveta();
  }
  const PAGS = [['pix', 'Pix', 'A chave vai no WhatsApp', 'pix'], ['credito', 'Cartão de crédito', 'Maquininha na entrega ou no balcão', 'cartao'], ['debito', 'Cartão de débito', 'Maquininha na entrega ou no balcão', 'cartao'], ['dinheiro', 'Dinheiro', 'Levamos o troco', 'dinheiro']];
  // "Pagar agora" (Pix ou cartão pelo site, na conta Mercado Pago da loja: pagar.js) quando a loja ligou
  const pagsCK = () => (window.PagarPP && PagarPP.ativo && !BALCAO && !MESA ? [PagarPP.forma().concat('pix')] : []).concat(PAGS);
  function htmlPagamento(T) {
    let h = '<div class="ck-pags" role="group" aria-labelledby="ckTitPag">' + pagsCK().map(([id, n, s, ico]) => '<button type="button" class="op ck-pag" data-pag="' + id + '" aria-pressed="' + (CK.pag === id) + '">' + ICO[ico] + '<span><span class="nome">' + n + '</span><span class="sub">' + s + '</span></span></button>').join('') + '</div>';
    if (CK.pag === 'dinheiro') {
      const v = parseFloat(String(CK.trocoPara).replace(',', '.'));
      h += '<div class="ck-troco"><label class="campo-rot">Vou pagar com (R$)<input class="campo num" id="ckTroco" inputmode="decimal" value="' + esc(CK.trocoPara) + '" placeholder="Ex.: 100"' + (CK.semTroco ? ' disabled' : '') + '></label>' +
        (!CK.semTroco && v >= T.total ? '<div class="info-box okk">Levaremos <b>' + brl(v - T.total) + '</b> de troco.</div>' : '') +
        '<label class="check-sn"><input type="checkbox" id="ckSemTroco"' + (CK.semTroco ? ' checked' : '') + '> Não preciso de troco</label></div>';
    }
    return h;
  }
  // onde o pino caiu: pelo número (IBGE), confirmado pelo cliente, ou aproximado (pede para conferir no mapa)
  const PINO_SVG = '<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M12 29S2 17.7 2 10a10 10 0 0 1 20 0c0 7.7-10 19-10 19z"/><circle cx="12" cy="10" r="3.6" fill="#fff"/></svg>';
  const geoBom = () => ['exato', 'interpolado', 'confirmado'].includes(CK.geoPrec);
  function htmlLocalMapa() {
    const bom = geoBom();
    const txt = CK.geoPrec === 'confirmado' ? 'Local confirmado por você no mapa' : bom ? (CK.geoSalvo ? 'Local do seu endereço salvo' : 'Achamos o seu número no mapa') : 'Não achamos o número exato no mapa';
    return '<div class="ck-local ' + (bom ? 'ok' : 'aprox') + '"><span class="ck-local-ico">' + PINO_SVG + '</span><span class="ck-local-txt"><b>' + txt + '</b>' +
      (bom ? '' : '<small>Confira o pino: ele ajuda o entregador a chegar e deixa a taxa certa.</small>') + '</span>' +
      '<button type="button" class="' + (bom ? 'link-acao' : 'btn btn-verde ck-local-btn') + '" data-ck="mapa">' + (bom ? 'Ver no mapa' : 'Ajustar no mapa') + '</button></div>';
  }
  async function ajustarNoMapa() {
    if (!window.LocalPP || !CK.geo) return;
    const r = await LocalPP.escolher({ inicio: CK.geo, loja: CK.lojaGeo, titulo: [CK.rua, CK.semNumero ? 's/n' : CK.numero].filter(Boolean).join(', '), sub: [CK.bairro, (CK.cidade || '').split('/')[0]].filter(Boolean).join(' · '), aproximado: !geoBom() });
    if (!r) return;
    const mudou = Math.abs(r.lat - CK.geo.lat) > 1e-5 || Math.abs(r.lng - CK.geo.lng) > 1e-5;
    CK.geo = { lat: r.lat, lng: r.lng }; CK.geoPrec = 'confirmado'; CK.geoSalvo = false;
    if (mudou) {
      CK.calculando = true; renderGaveta();
      try { const a = CK.lojaGeo || await coordLoja(); const km = await kmRota(a, CK.geo); const tx = taxaPara(km); Object.assign(CK, { km, taxa: tx, fora: tx == null, lojaGeo: a }); }
      catch (er) { /* fica a taxa de antes */ }
      CK.calculando = false;
    }
    salvaCliente(); renderGaveta();
    toast(mudou ? 'Local da entrega ajustado' + (CK.taxa != null ? ' · taxa ' + brl(CK.taxa) : '') : 'Local da entrega confirmado');
  }

  /* ---- passo 3: confirmar ---- */
  const NOME_PAG = { pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', dinheiro: 'Dinheiro', online: 'Pagar agora pelo site' };
  const enderecoTexto = () => [CK.rua + ', ' + (CK.semNumero ? 's/n' : CK.numero), CK.compl, CK.bairro].filter(Boolean).join(' · ') + (CK.ref ? ' · Ref.: ' + CK.ref : '');
  function linhaResumo(ico, titulo, sub, ir) {
    return '<div class="ck-res-linha">' + ico + '<div><b>' + esc(titulo) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>' + (ir ? '<button class="link-acao" type="button" data-ck="' + ir + '">Alterar</button>' : '') + '</div>';
  }
  // mesa: o resumo da rodada, o apelido e a observação (o pedido vai direto para a cozinha)
  function htmlConfirmarMesa(T) {
    let h = '<div class="info-box"><div class="resumo-linhas">' + CART.map((l) => '<div><span>' + l.qtd + 'x ' + (l.tipo === 'pizza' ? 'Pizza ' + esc(nomeTam(l.tamanho)) + ' · ' + esc(descPizza(l)) + (l.obs ? ' · Obs.: ' + esc(l.obs) : '') : esc((adicional(l.itemId) || { nome: 'Item' }).nome)) + '</span><span class="num">' + brl(precoLinha(l) * l.qtd) + '</span></div>').join('') + '</div><button class="link-acao" type="button" data-ck="ir-pedido" style="justify-self:start;margin-top:6px">Alterar itens</button></div>';
    h += '<div class="resumo-linhas"><div style="font-weight:800;font-size:18px"><span>Total deste pedido</span><span class="num">' + brl(T.total) + '</span></div></div>';
    return h + MESA.htmlEnvio({ apelido: CK.apelido, obs: CK.obsGeral });
  }
  function htmlConfirmar(T) {
    if (MESA) return htmlConfirmarMesa(T);
    const prim = CART.find((l) => l.tipo === 'pizza');
    const nome = (CK.nome || '').trim().split(/\s+/)[0];
    const arte = prim ? miniSVG({ sabores: prim.sabores, tamanho: prim.tamanho, borda: prim.borda }) : arteAdicional(adicional((CART[0] || {}).itemId) || {});
    let h = '<div class="ck-ok-topo"><span class="ck-ok-pz" aria-hidden="true">' + arte + '<i></i></span><div><h4>' + (BALCAO ? 'Confira o lançamento' : 'Tudo certo' + (nome ? ', ' + esc(nome) : '') + '!') + '</h4><p>' + (BALCAO ? 'Toque em Lançar no painel: o pedido entra direto na cozinha.' : 'Confira o resumo. Se quiser mudar algo, é só tocar em Alterar.') + '</p></div></div>';
    let pagSub = CK.pag === 'online' ? 'Pix ou cartão: o botão de pagar aparece logo depois de enviar' : CK.pag === 'pix' ? 'A chave vai na conversa do WhatsApp' : CK.pag === 'dinheiro' ? (CK.semTroco ? 'Sem troco' : 'Troco para ' + brl(parseFloat(String(CK.trocoPara).replace(',', '.')) || 0) + ' (levamos ' + brl(Math.max(0, (parseFloat(String(CK.trocoPara).replace(',', '.')) || 0) - T.total)) + ')') : 'Maquininha na ' + (CK.modo === 'retirada' ? 'retirada' : 'entrega');
    h += '<div class="ck-resumo">' +
      linhaResumo(CK.modo === 'retirada' ? ICO.sacola : ICO.moto, CK.modo === 'retirada' ? 'Retirada · ' + D.config.tempoRetirada : 'Entrega · ' + D.config.tempoEntrega, CK.modo === 'retirada' ? D.config.endereco : enderecoTexto(), 'ir-dados') +
      linhaResumo(ICO[(pagsCK().find((x) => x[0] === CK.pag) || [])[3] || 'dinheiro'], NOME_PAG[CK.pag] || 'Pagamento', pagSub, 'ir-dados') +
      linhaResumo(ICO.pessoa, CK.nome.trim() || 'Seu nome', foneFmt(CK.fone), 'ir-dados') + '</div>';
    h += '<div class="info-box"><div class="resumo-linhas">' + CART.map((l) => '<div><span>' + l.qtd + 'x ' + (l.tipo === 'pizza' ? 'Pizza ' + esc(nomeTam(l.tamanho)) + ' · ' + esc(descPizza(l)) + (l.obs ? ' · Obs.: ' + esc(l.obs) : '') : esc((adicional(l.itemId) || { nome: 'Item' }).nome)) + '</span><span class="num">' + brl(precoLinha(l) * l.qtd) + '</span></div>').join('') + '</div><button class="link-acao" type="button" data-ck="ir-pedido" style="justify-self:start;margin-top:6px">Alterar itens</button></div>';
    h += '<div class="resumo-linhas"><div><span>Subtotal</span><span class="num">' + brl(T.sub) + '</span></div>' + T.aplic.map((a) => '<div class="desc"><span>' + esc(a.nome) + '</span><span class="num">' + (a.brinde ? 'brinde' : a.tipo === 'frete_gratis' ? 'frete grátis' : '−' + brl(a.valor)) + '</span></div>').join('') + (CK.modo === 'entrega' ? '<div><span>Entrega</span><span class="num">' + (T.freteGratis ? 'grátis' : brl(T.taxa)) + '</span></div>' : '') + '<div style="font-weight:800;font-size:18px"><span>Total</span><span class="num">' + brl(T.total) + '</span></div></div>';
    if (window.ExtrasPP && !BALCAO) h += ExtrasPP.htmlCheckout(T); // quando (agora ou agendado) e saldo de fidelidade
    h += '<label class="campo-rot"><span>Observação geral do pedido <small>(opcional)</small></span><textarea id="ckObsGeral" maxlength="300" placeholder="Ex.: interfone quebrado, chamar no portão">' + esc(CK.obsGeral) + '</textarea></label>';
    if (!BALCAO) h += '<div class="ck-como">' + ICO.zap + '<p><b>Toque em Concluir no WhatsApp:</b> a mensagem já vai pronta e a gente confirma por lá.</p></div>';
    return h;
  }
  function htmlEnviado() {
    const it = CK.enviado;
    if (MESA) return MESA.htmlEnviado(it.codigo);
    const prim = CART.find((l) => l.tipo === 'pizza');
    return '<div class="enviado"><div class="caixa" aria-hidden="true"><div class="base-cx"></div>' + miniSVG({ sabores: (prim || { sabores: ['mussarela'] }).sabores, tamanho: 'grande', borda: 'sem' }) + '<div class="tampa"></div></div>' +
      '<h3 style="font-size:26px">Falta só enviar no WhatsApp</h3>' +
      '<div class="ck-como" role="note">' + ICO.zap + '<p><b>Pedido ' + esc(it.codigo) + ' pronto.</b> Abrimos o WhatsApp com a mensagem escrita: toque em <b>enviar</b> lá e a gente confirma por lá.</p></div>' +
      '<a class="btn btn-verde btn-lg btn-zap" href="' + esc(linkZap(totais(), it.codigo, it.token)) + '" target="_blank" rel="noopener">' + ICO.zap + 'Abrir o WhatsApp de novo</a>' +
      (it.token ? '<a class="btn ' + (CK.pag === 'online' ? 'btn-verde' : 'btn-ghost') + '" href="#acompanhar/' + esc(it.token) + '">' + (CK.pag === 'online' ? 'Pagar agora (Pix ou cartão)' : 'Acompanhar meu pedido') + '</a>' : '') +
      (prim ? '<button class="btn btn-ghost btn-partilha" type="button" data-ck="compartilhar">' + ICO.partilha + 'Compartilhar minha pizza</button>' : '') +
      '<p style="font-size:14px;color:var(--texto-2)">Não abriu? Copie o pedido e mande para <b>' + esc(foneFmt(D.config.whatsapp)) + '</b>.</p><button class="btn btn-ghost" type="button" data-ck="copiar">Copiar pedido</button><textarea id="msgCopia" readonly hidden style="min-height:120px;font-size:12px">' + esc(it.msg) + '</textarea>' +
      (it.token && window.ContaPP && ContaPP.ativa ? (contaAtual() ? '<p class="conta-salvo">Pedido guardado na sua conta: da próxima vez, é só tocar em <b>Pedir de novo</b>.</p>' : '<button type="button" class="conta-convite" data-ck="entrar"><b>Guarde este pedido na sua conta</b><span>Da próxima vez é só tocar em "Pedir de novo". Sem senha: entre com o celular ou o Google.</span></button>') : '') +
      (LOGOS.v ? '<img src="' + LOGOS.v + '" alt="' + esc(nomeLoja()) + '">' : '') + '</div>';
  }
  // gaveta vazia: convite para montar e, para quem já pediu deste aparelho, o "pedir de novo"
  function htmlVazio() {
    const ult = !BALCAO ? ultimoPedido() : null;
    return '<div class="ck-vazio"><svg viewBox="0 0 140 92" aria-hidden="true"><ellipse cx="70" cy="80" rx="58" ry="7" fill="rgba(40,25,10,.12)"/><rect x="108" y="36" width="28" height="12" rx="6" fill="#A06F34"/><circle cx="64" cy="44" r="40" fill="#B98544"/><circle cx="64" cy="44" r="33" fill="#EBCB93" stroke="#9C6229" stroke-width="1.5"/><circle cx="64" cy="44" r="26" fill="none" stroke="rgba(156,98,41,.4)" stroke-width="1.5" stroke-dasharray="4 5"/></svg>' +
      '<h4>Seu pedido está vazio</h4><p>' + (ult ? 'Monte uma pizza do seu jeito ou repita o último pedido com um toque.' : 'Monte uma pizza do seu jeito: você vê como fica antes de pedir.') + '</p></div>' + (ult ? htmlDeNovo(ult) : '');
  }

  /* ---- "Pedir de novo": o último pedido enviado deste aparelho (por empresa), no mesmo formato que vai ao servidor ---- */
  const chaveUltimo = () => 'ultimo-pedido-' + (EMPRESA.id || EMPRESA.slug || location.hostname);
  function guardaUltimoPedido(T, codigo) {
    if (BALCAO) return;
    const p = pedidoParaServidor(T, codigo, null);
    store.set(chaveUltimo(), { itens: p.itens, modo: p.modo, codigo, total: T.total, em: Date.now() });
  }
  function ultimoPedido() {
    if (MESA) return null; // "pedir de novo" é do delivery
    const u = store.get(chaveUltimo(), null);
    return u && Array.isArray(u.itens) && u.itens.length ? u : null;
  }
  function quandoFoi(t) {
    const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
    return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : d < 30 ? 'há ' + d + ' dias' : 'em ' + new Date(t).toLocaleDateString('pt-BR');
  }
  function htmlDeNovo(u) {
    const pz = u.itens.filter((i) => i.tipo === 'pizza' && (i.sabores || []).length && i.sabores.every(sabor));
    const arte = pz.length ? miniSVG({ sabores: pz[0].sabores, tamanho: pz[0].tamanho || 'grande', borda: pz[0].borda || 'sem' }) + (pz[1] ? miniSVG({ sabores: pz[1].sabores, tamanho: pz[1].tamanho || 'grande', borda: 'sem' }) : '')
      : arteAdicional(adicional(u.itens[0].itemId) || { nome: u.itens[0].nome, tipo: u.itens[0].tipo === 'item' ? 'bebida' : '' });
    const n = u.itens.reduce((s, i) => s + (i.qtd || 1), 0);
    const nomeI = (i) => (i.qtd > 1 ? i.qtd + 'x ' : '') + (i.tipo === 'pizza' ? (i.detalhe ? i.detalhe.split(' · ')[0] : i.nome) : i.nome);
    const desc = u.itens.slice(0, 2).map(nomeI).join(' + ') + (u.itens.length > 2 ? ' e mais ' + (u.itens.length - 2) : '');
    return '<div class="denovo-card"><span class="denovo-arte" aria-hidden="true">' + arte + '</span><div><small>Seu último pedido</small><b>' + esc(desc) + '</b><span>' + quandoFoi(u.em) + ' · ' + n + (n === 1 ? ' item' : ' itens') + '</span></div><button class="btn btn-verde" type="button" data-denovo>Pedir de novo</button></div>';
  }
  const maxKm = () => Math.max(...D.entrega.faixas.map((f) => f.ateKm));
  function taxaPara(km) {
    const f = D.entrega.faixas.slice().sort((a, b) => a.ateKm - b.ateKm).find((x) => km <= x.ateKm);
    return f ? f.taxa : null;
  }
  function codigoPedido() { return '#' + Date.now().toString(36).slice(-5).toUpperCase(); }
  const linkAcompanhamento = (token) => location.origin + location.pathname + '#acompanhar/' + token;
  // o pedido como o servidor guarda (o mesmo que vai escrito na mensagem do WhatsApp)
  function pedidoParaServidor(T, codigo, token, canal) {
    const troco = parseFloat(String(CK.trocoPara).replace(',', '.'));
    return {
      token, codigo, canal: canal || 'site', modo: CK.modo,
      cliente: { nome: CK.nome.trim(), fone: CK.fone.trim() },
      endereco: CK.modo === 'entrega' ? { cep: CK.cep, rua: CK.rua, numero: CK.semNumero ? 's/n' : CK.numero, compl: CK.compl, bairro: CK.bairro, cidade: CK.cidade, ref: CK.ref } : null,
      km: CK.modo === 'entrega' ? CK.km : null,
      geo: CK.modo === 'entrega' && !CK.viaBairro && CK.geo ? { lat: CK.geo.lat, lng: CK.geo.lng } : null,
      geoPrec: CK.modo === 'entrega' && !CK.viaBairro && CK.geo ? CK.geoPrec || 'aproximado' : null,
      lojaGeo: CK.lojaGeo ? { lat: CK.lojaGeo.lat, lng: CK.lojaGeo.lng } : null,
      itens: CART.map((l) => (l.tipo === 'pizza'
        ? { qtd: l.qtd, tipo: 'pizza', nome: 'Pizza ' + nomeTam(l.tamanho), detalhe: descPizza(l), obs: l.obs || '', valor: precoLinha(l) * l.qtd, sabores: l.sabores, tamanho: l.tamanho, borda: l.borda, massa: l.massa }
        : { qtd: l.qtd, tipo: 'item', nome: (adicional(l.itemId) || {}).nome || 'Item', valor: precoLinha(l) * l.qtd, itemId: l.itemId })),
      promocoes: (T.aplic || []).map((a) => ({ nome: a.nome, valor: a.valor || 0, brinde: a.brinde ? (adicional(a.brinde) || {}).nome || '' : '', tipo: a.tipo || '' })),
      subtotal: T.sub, desconto: T.desconto || 0, taxa: CK.modo === 'entrega' ? T.taxa : 0, freteGratis: !!T.freteGratis, total: T.total,
      pagamento: { forma: CK.pag, trocoPara: CK.pag === 'dinheiro' && !CK.semTroco && troco ? troco : null, semTroco: !!CK.semTroco },
      obs: CK.obsGeral.trim(), cupom: CK.cupom || ''
    };
  }
  function mensagem(T, codigo, token) {
    const L = [];
    L.push('🍕 *NOVO PEDIDO — via site ' + location.hostname + '*');
    L.push('_Mensagem gerada pelo sistema de pedidos do site_');
    L.push('Pedido ' + (codigo || '(gerado ao enviar)') + ' · ' + (CK.modo === 'retirada' ? 'Retirada' : 'Entrega' + (CK.km != null ? ' · ' + CK.km.toFixed(1).replace('.', ',') + ' km' : '')));
    if (window.ExtrasPP) ExtrasPP.linhaAgenda(L);
    L.push('');
    L.push('*Itens*');
    CART.forEach((l) => {
      if (l.tipo === 'pizza') {
        L.push(l.qtd + 'x Pizza ' + nomeTam(l.tamanho) + ' — ' + descPizza(l) + ' — ' + brl(precoLinha(l) * l.qtd));
        if (l.obs) L.push('   Obs.: ' + l.obs);
      } else L.push(l.qtd + 'x ' + adicional(l.itemId).nome + ' — ' + brl(precoLinha(l) * l.qtd));
    });
    if (T.aplic.length) {
      L.push('');
      L.push('*Promoções*');
      T.aplic.forEach((a) => L.push(a.nome + ': ' + (a.brinde ? (adicional(a.brinde) || {}).nome + ' grátis' : a.tipo === 'frete_gratis' ? 'frete grátis' : '−' + brl(a.valor))));
    }
    L.push('');
    L.push('Subtotal: ' + brl(T.sub));
    if (T.desconto) L.push('Desconto: −' + brl(T.desconto));
    if (CK.modo === 'entrega') L.push('Entrega: ' + (T.freteGratis ? 'grátis' : brl(T.taxa)));
    L.push('*Total: ' + brl(T.total) + '*');
    L.push('');
    const pagN = { pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', dinheiro: 'Dinheiro', online: 'Pago pelo site (Pix ou cartão, pelo link do acompanhamento)' }[CK.pag] || '';
    let pag = '*Pagamento:* ' + pagN;
    if (CK.pag === 'dinheiro') {
      const v = parseFloat(String(CK.trocoPara).replace(',', '.'));
      pag += CK.semTroco ? ' — sem troco' : v ? ' — troco para ' + brl(v) + ' (levar ' + brl(v - T.total) + ')' : '';
    }
    L.push(pag);
    L.push('*Cliente:* ' + CK.nome + ' · ' + CK.fone);
    if (CK.modo === 'entrega') L.push('*Endereço:* ' + [CK.rua + ', ' + (CK.semNumero ? 's/n' : CK.numero), CK.compl, CK.bairro, CK.cidade].filter(Boolean).join(' - ') + (CK.cep ? ' · CEP ' + CK.cep : '') + (CK.ref ? ' · Ref.: ' + CK.ref : ''));
    else L.push('*Retirada no balcão*');
    if (CK.obsGeral.trim()) L.push('*Obs. do pedido:* ' + CK.obsGeral.trim());
    if (token) { L.push(''); L.push('📍 Acompanhe o pedido: ' + linkAcompanhamento(token)); }
    return L.join('\n');
  }
  // Botões de ajuda: antes do WhatsApp, um aviso leve convidando a seguir pelo site.
  const fecharAjuda = () => { $('#ajudaVeu').hidden = true; };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-ajuda]');
    if (a) {
      e.preventDefault();
      $('#ajudaIr').href = 'https://wa.me/55' + String(D.config.whatsapp).replace(/\D/g, '') + '?text=' + encodeURIComponent('Olá! Tive um problema ao fazer o pedido pelo site e preciso de ajuda.');
      $('#ajudaVeu').hidden = false;
      setTimeout(() => $('#ajudaFicar').focus(), 30);
    } else if (e.target.id === 'ajudaVeu' || e.target.id === 'ajudaFicar') fecharAjuda();
    else if (e.target.closest('#ajudaIr')) setTimeout(fecharAjuda, 50);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#ajudaVeu').hidden) { fecharAjuda(); e.stopImmediatePropagation(); }
  }, true);
  function linkZap(T, codigo, token) {
    return 'https://wa.me/55' + String(D.config.whatsapp).replace(/\D/g, '') + '?text=' + encodeURIComponent(mensagem(T, codigo, token));
  }

  /* --- distância: ViaCEP + OpenStreetMap (Nominatim) + OSRM, todos gratuitos --- */
  async function getJSON(url) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    try {
      const r = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  async function buscaCEP(cep) {
    const c = String(cep).replace(/\D/g, '');
    if (c.length !== 8) throw new Error('cep');
    const j = await getJSON('https://viacep.com.br/ws/' + c + '/json/');
    if (j.erro) throw new Error('cep-inexistente');
    return j;
  }
  // Nominatim (OpenStreetMap): uma busca por vez e no máximo uma por segundo, como pede a política de uso deles.
  let ultimaBuscaGeo = 0;
  async function nominatim(params) {
    const falta = 1000 - (Date.now() - ultimaBuscaGeo);
    if (falta > 0) await new Promise((r) => setTimeout(r, falta));
    ultimaBuscaGeo = Date.now();
    const j = await getJSON('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&' + params);
    return j.length ? { lat: +j[0].lat, lng: +j[0].lon } : null;
  }
  // Endereço → coordenadas, do mais preciso ao mais genérico. O mapa aberto quase nunca conhece o bairro "dos Correios"
  // que o ViaCEP devolve, e uma busca única com rua + número + bairro voltava vazia (ex.: CEP 14075-820, Av. Eduardo
  // Andrea Matarazzo, que no mapa se chama Via Norte). Então: rua com número, rua, bairro e CEP, nessa ordem, sempre
  // dentro de uma caixa de uns 40 km em volta da pizzaria (para uma rua de mesmo nome não cair em outra cidade).
  // Para na primeira que acha; erro de rede ou do serviço interrompe na hora (sem insistir).
  // 1º) a base de endereços do IBGE no servidor: acha o ponto pelo número (enderecos.js). Sem servidor, ou sem o
  // número na base, segue pelo mapa aberto (que quase nunca sabe o número: o ponto fica "aproximado").
  async function geoServidor(e) {
    if (!e.rua || !e.numero) return null;
    try {
      const j = await getJSON('/api/geo/endereco?' + new URLSearchParams({ rua: e.rua, numero: e.numero, cep: e.cep || '', cidade: e.cidade || '' }));
      return j && j.achou ? { lat: +j.lat, lng: +j.lng, precisao: j.precisao } : null;
    } catch (er) { return null; }
  }
  async function geocodificaEndereco(e, perto) {
    const doServidor = await geoServidor(e);
    if (doServidor) return doServidor;
    const q = encodeURIComponent, cidade = e.cidade || cidadeLoja();
    const caixa = perto ? '&bounded=1&viewbox=' + [perto.lng - 0.35, perto.lat + 0.35, perto.lng + 0.35, perto.lat - 0.35].map((v) => v.toFixed(4)).join(',') : '';
    const tentativas = [];
    if (e.rua) {
      if (e.numero) tentativas.push('street=' + q(e.numero + ' ' + e.rua) + '&city=' + q(cidade));
      tentativas.push('street=' + q(e.rua) + '&city=' + q(cidade));
      tentativas.push('q=' + q(e.rua + ', ' + cidade));
    }
    if (e.bairro) tentativas.push('q=' + q(e.bairro + ', ' + cidade));
    if (e.cep) tentativas.push('postalcode=' + q(e.cep));
    if (e.livre) tentativas.push('q=' + q(e.livre));
    for (const t of tentativas) {
      const r = await nominatim(t + caixa);
      if (r) return Object.assign(r, { precisao: 'aproximado' });
    }
    throw new Error('geo');
  }
  // "Rua Daniel Esteves, 238 - Jardim Orestes Lopes de Camargo, Ribeirão Preto - SP" → rua, número, bairro, cidade, UF
  function partesEndereco(txt) {
    const m = String(txt || '').match(/^\s*([^,]+?)\s*,\s*(\d+\w?)?\s*(?:-\s*([^,]+?))?\s*,\s*([^,]+?)(?:\s*[-/]\s*([A-Za-z]{2}))?\s*$/);
    return m ? { rua: m[1], numero: m[2] || '', bairro: m[3] || '', cidade: m[4], uf: m[5] || '' } : { livre: String(txt || '') };
  }
  let lojaCoord = null;
  async function coordLoja() {
    if (D.config.lojaLat && D.config.lojaLng) return { lat: +D.config.lojaLat, lng: +D.config.lojaLng };
    if (!lojaCoord) lojaCoord = await geocodificaEndereco(partesEndereco(D.config.endereco));
    return lojaCoord;
  }
  // endereco: { rua, numero, bairro, cidade, cep }. Guarda as coordenadas da última medição (mapa da gestão).
  let ultimaRota = null;
  async function kmRota(a, b) {
    try {
      const j = await getJSON('https://router.project-osrm.org/route/v1/driving/' + a.lng + ',' + a.lat + ';' + b.lng + ',' + b.lat + '?overview=false');
      if (j.routes && j.routes[0]) return j.routes[0].distance / 1000;
    } catch (e) { /* cai para linha reta */ }
    const R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h)) * 1.3;
  }
  async function distanciaKm(endereco) {
    const a = await coordLoja();
    const b = await geocodificaEndereco(endereco, a);
    ultimaRota = { loja: a, destino: b };
    return kmRota(a, b);
  }
  const podeCalcular = () => CK.modo === 'entrega' && !CK.viaBairro && !CK.calculando && CK.rua.trim() && CK.bairro.trim() && (CK.numero.trim() || CK.semNumero);
  async function buscarEnderecoCep() {
    CK.buscandoCep = true; CK.cepErro = ''; renderGaveta();
    try {
      const j = await buscaCEP(CK.cep);
      CK.cidade = j.localidade + '/' + j.uf;
      if (j.logradouro) { CK.rua = j.logradouro; CK.bairro = j.bairro || ''; CK.endManual = false; }
      else { CK.rua = ''; CK.bairro = j.bairro || ''; CK.endManual = true; CK.cepErro = 'Esse CEP é geral da cidade. Preencha a rua e o bairro.'; }
    } catch (e) {
      CK.rua = ''; CK.bairro = ''; CK.endManual = true;
      CK.cepErro = e.message === 'cep-inexistente' ? 'Não encontramos esse CEP. Preencha a rua e o bairro abaixo.' : 'Não deu para buscar o CEP agora. Preencha a rua e o bairro abaixo.';
    }
    CK.buscandoCep = false; CK.taxa = null; CK.km = null; CK.fora = false; salvaCliente(); renderGaveta();
    const alvo = CK.endManual && !CK.rua ? '#ckRua' : '#ckNumero';
    if ($(alvo)) { $(alvo).focus(); $(alvo).scrollIntoView({ block: 'center', behavior: REDUZ ? 'auto' : 'smooth' }); }
  }
  async function calcularEntrega() {
    CK.calcErro = ''; CK.calculando = true; renderGaveta();
    try {
      if (CK.cep && !CK.rua) {
        const j = await buscaCEP(CK.cep);
        CK.rua = j.logradouro || CK.rua; CK.bairro = j.bairro || CK.bairro; CK.cidade = j.localidade + '/' + j.uf;
      }
      if (!CK.rua || (!CK.numero && !CK.semNumero)) throw new Error('faltam');
      const km = await distanciaKm({ rua: CK.rua, numero: CK.numero && !CK.semNumero ? CK.numero.trim() : '', bairro: CK.bairro, cidade: CK.cidade ? CK.cidade.split('/')[0] : cidadeLoja(), cep: CK.cep });
      CK.km = km; const tx = taxaPara(km); CK.taxa = tx; CK.fora = tx == null; CK.viaBairro = false;
      CK.geo = ultimaRota && ultimaRota.destino; CK.geoPrec = CK.geo ? CK.geo.precisao || 'aproximado' : null; CK.geoSalvo = false; CK.lojaGeo = ultimaRota && ultimaRota.loja;
    } catch (e) {
      if (e.message === 'faltam') CK.calcErro = 'Preencha a rua e o número (ou marque "Sem número") para calcular.';
      else if (e.message === 'cep-inexistente' || e.message === 'cep') CK.calcErro = 'CEP não encontrado. Confira os números ou preencha a rua.';
      else { CK.viaBairro = true; CK.km = null; CK.taxa = null; CK.fora = false; }
    }
    CK.calculando = false; salvaCliente(); renderGaveta();
    // ponto aproximado: mostra o "Ajustar no mapa" (fica mais abaixo na gaveta)
    if (CK.geo && !geoBom()) { const b = $(".ck-local.aprox"); if (b && b.scrollIntoView) b.scrollIntoView({ block: "nearest", behavior: REDUZ ? "auto" : "smooth" }); }
  }
  // o mapa da entrega (anéis, rótulos e medidas de texto, que forçam layout) só é desenhado quando a seção chega
  // perto da tela, ou quando alguém consulta o CEP antes disso
  function entregaSobDemanda() {
    if (!('IntersectionObserver' in window)) { garanteMapa(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); garanteMapa(); } }, { rootMargin: '700px 0px' });
    io.observe($('#entrega'));
  }
  function garanteMapa() { if (!MAPA) { renderEntregaSec(); refrescaRolagem(); } }
  async function consultaRapida(ev) {
    ev.preventDefault();
    garanteMapa();
    const out = $('#cResultado');
    out.className = 'resultado'; out.textContent = 'Consultando…';
    mapaBusca();
    try {
      const j = await buscaCEP($('#cCep').value);
      const num = $('#cNum').value.trim();
      if (!j.logradouro && !j.bairro) {
        mapaLimpa();
        out.className = 'resultado erro';
        out.textContent = 'Esse CEP é geral de ' + j.localidade + '. No pedido, informe a rua para calcular a taxa.';
        return;
      }
      const km = await distanciaKm({ rua: j.logradouro, numero: num, bairro: j.bairro, cidade: j.localidade, cep: j.cep });
      const tx = taxaPara(km);
      CK.geo = ultimaRota && ultimaRota.destino; CK.geoPrec = CK.geo ? CK.geo.precisao || 'aproximado' : null; CK.geoSalvo = false; CK.lojaGeo = ultimaRota && ultimaRota.loja;
      out.className = 'resultado ' + (tx == null ? 'erro' : 'ok');
      out.textContent = (j.logradouro || j.bairro || j.localidade) + ': ' + km.toFixed(1).replace('.', ',') + ' km · ' + (tx == null ? 'fora da área de entrega (retirada disponível)' : 'taxa ' + brl(tx));
      mapaReage(km, tx, $('#cCep').value);
      CK.cep = $('#cCep').value; CK.rua = j.logradouro || ''; CK.bairro = j.bairro || ''; CK.cidade = j.localidade + '/' + j.uf; CK.numero = num || CK.numero; CK.endManual = !j.logradouro; salvaCliente();
    } catch (e) {
      mapaLimpa();
      out.className = 'resultado erro';
      out.textContent = (e.message === 'cep' || e.message === 'cep-inexistente') ? 'CEP não encontrado. Confira os 8 números.' : 'Não deu para calcular agora. No pedido você escolhe a região e vê a taxa.';
    }
  }
  /* ---------- conta do cliente (conta.js): endereços salvos, dados no checkout e "pedir de novo" ---------- */
  const contaAtual = () => (window.ContaPP && !BALCAO ? ContaPP.conta : null);
  const mesmoEndereco = (e) => norm(e.rua) === norm(CK.rua) && norm(e.numero === 's/n' ? '' : e.numero) === norm(CK.semNumero ? '' : CK.numero) && norm(e.compl) === norm(CK.compl);
  function htmlEnderecosSalvos() {
    const c = contaAtual();
    if (!c || !(c.enderecos || []).length) return '';
    return '<div class="end-salvos"><span class="grupo-titulo">Seus endereços</span><div class="end-salvos-lista">' + c.enderecos.map((e, i) => '<button type="button" class="end-salvo" data-end-salvo="' + i + '" aria-pressed="' + mesmoEndereco(e) + '"><i aria-hidden="true">' + (e.apelido === 'Trabalho' ? ICO.trabalho : e.apelido === 'Casa' ? ICO.casa : ICO.pino) + '</i><span><b>' + esc(e.apelido || [e.rua, e.numero].filter(Boolean).join(', ')) + '</b><small>' + esc(e.apelido ? [e.rua, e.numero].filter(Boolean).join(', ') + ' · ' + e.bairro : [e.compl, e.bairro].filter(Boolean).join(' · ')) + '</small></span></button>').join('') + '</div></div>';
  }
  // endereço salvo já tem coordenadas: só refaz a rota até a pizzaria (a taxa vale a tabela de hoje)
  async function usarEnderecoSalvo(e) {
    Object.assign(CK, { cep: e.cep || '', rua: e.rua || '', numero: e.numero && e.numero !== 's/n' ? e.numero : '', semNumero: e.numero === 's/n', compl: e.compl || '', bairro: e.bairro || '', cidade: e.cidade || '', ref: e.ref || '', endManual: !e.cep, cepErro: '', calcErro: '', viaBairro: false, taxa: null, km: null, fora: false, geo: null, geoPrec: null, geoSalvo: false });
    salvaCliente();
    if (!e.geo || !e.geoPrec) { if (podeCalcular()) calcularEntrega(); else renderGaveta(); return; }
    CK.calculando = true; renderGaveta();
    try {
      const a = await coordLoja();
      const km = await kmRota(a, e.geo);
      const tx = taxaPara(km);
      Object.assign(CK, { km, taxa: tx, fora: tx == null, geo: { lat: e.geo.lat, lng: e.geo.lng }, geoPrec: e.geoPrec, geoSalvo: true, lojaGeo: a });
    } catch (er) { CK.calculando = false; calcularEntrega(); return; }
    CK.calculando = false; salvaCliente(); renderGaveta();
  }
  function contaEntrou(c, silencioso) {
    if (!c || BALCAO) return;
    if (!CK.nome.trim() && c.nome) CK.nome = c.nome;
    if (String(CK.fone).replace(/\D/g, '').length < 10 && c.fone) CK.fone = c.fone;
    salvaCliente();
    if ($('#gaveta').classList.contains('aberto') && !CK.enviado) renderGaveta();
    else if (CK.enviado && !silencioso) renderGaveta();
  }
  // põe no carrinho os itens de um pedido anterior, no formato que o checkout manda ao servidor, com o preço e a
  // disponibilidade de hoje; devolve quantos entraram e o que ficou de fora
  function repetirItens(itens) {
    const faltou = [];
    let n = 0;
    (itens || []).forEach((i) => {
      if (!i) return;
      if (i.tipo === 'pizza') {
        const tam = PPPizza.tamanho(D, i.tamanho) ? i.tamanho : null;
        const max = tam ? PPPizza.maxSabores(D, tam) : 1;
        const sabs = (i.sabores || []).filter(Boolean).slice(0, max);
        if (!tam || !sabs.length || !sabs.every((id) => saborDisp(sabor(id), tam))) { faltou.push(i.detalhe ? i.detalhe.split(' · ')[0] : i.nome); return; }
        // borda que saiu do cardápio: a pizza volta sem ela (e o cliente fica sabendo)
        const bOk = D.bordas.find((b) => b.id === i.borda && b.ativo !== false);
        if (i.borda && i.borda !== D.bordas[0].id && !bOk) faltou.push('borda ' + String((D.bordas.find((b) => b.id === i.borda) || {}).nome || i.borda).toLowerCase());
        addCarrinho({ tipo: 'pizza', tamanho: tam, sabores: sabs, borda: bOk ? bOk.id : D.bordas[0].id, massa: D.massas.some((m) => m.id === i.massa) ? i.massa : D.massas[0].id, obs: i.obs || '', qtd: i.qtd || 1 }, true);
        n += i.qtd || 1;
      } else {
        const a = (i.itemId && adicional(i.itemId)) || D.adicionais.find((x) => norm(x.nome) === norm(i.nome));
        if (!a || a.ativo === false || a.esgotado) { faltou.push(i.nome); return; }
        addCarrinho({ tipo: 'item', itemId: a.id, qtd: i.qtd || 1 }, true);
        n += i.qtd || 1;
      }
    });
    return { n, faltou };
  }
  // pedido completo (histórico da conta): itens e, quando vierem, entrega, endereço e pagamento de antes
  let ultimoRepetido = null;
  function pedirDeNovo(ped) {
    ped = ped || {};
    ultimoRepetido = { chave: JSON.stringify(ped.itens || []), em: Date.now() };
    const r = repetirItens(ped.itens);
    if (r.n) {
      if (ped.modo === 'retirada' || ped.modo === 'entrega') CK.modo = ped.modo;
      if (['pix', 'credito', 'debito', 'dinheiro'].includes(ped.pagamento && ped.pagamento.forma)) CK.pag = ped.pagamento.forma;
      if (CK.pag === 'dinheiro') { CK.trocoPara = ''; CK.semTroco = false; }
      if (CK.modo === 'entrega' && ped.endereco && ped.endereco.rua) {
        const e = Object.assign({}, ped.endereco, { geo: ped.geo, geoPrec: ped.geoPrec });
        if (!mesmoEndereco(e) || CK.taxa == null) usarEnderecoSalvo(e);
      }
      salvaCliente();
    }
    return { n: r.n, faltou: r.faltou, codigo: ped.codigo || '' };
  }
  function abrirPedidoRepetido(r) {
    abrirGaveta(0);
    const cod = r.codigo ? 'Pedido ' + r.codigo : 'Seu pedido';
    toast(r.faltou.length ? cod + ' de volta, com o preço de hoje. Fora do cardápio hoje: ' + r.faltou.join(', ') + '.' : cod + ' de volta, com o preço de hoje. Confira e finalize!');
  }
  // "Pedir de novo" deste aparelho (gaveta vazia, montador): a pizza voa até o pedido e a gaveta abre no passo 1
  function pedirUltimoDeNovo(botao) {
    const u = ultimoPedido();
    if (!u) return;
    const antes = qtdTotal();
    const noGaveta = !!(botao && botao.closest('#gaveta'));
    seguraContador = true;
    const r = pedirDeNovo({ itens: u.itens, codigo: u.codigo });
    if (!r.n) { seguraContador = false; toast('Os itens do último pedido não estão disponíveis hoje.'); if (noGaveta) renderGaveta(); return; }
    if (noGaveta) { pulaContadores(antes); renderGaveta(1); toast(r.faltou.length ? 'Fora do cardápio hoje: ' + r.faltou.join(', ') + '. O resto voltou com o preço de hoje.' : 'Itens de volta, com o preço de hoje.'); return; }
    const arte = botao && botao.closest('.denovo-card') && $('.denovo-arte svg', botao.closest('.denovo-card'));
    const segue = () => { if (montAberto()) fecharMontador(true); renderEtapa(0); abrirPedidoRepetido(r); };
    if (!EF || !arte || montAberto() || REDUZ) { pulaContadores(antes); segue(); return; }
    const alvo = alvoSacola();
    EF.voa(arte, (alvo && (alvo.rect || alvo.el)) || $('#fab'), arte, { tamanho: 72, escala: 0.5 }).then(() => { if (alvo && alvo.rect) EF.pulo(alvo.el); pulaContadores(antes); setTimeout(segue, 120); });
  }

  /* modo balcão: pedido que chegou por telefone ou direto na conversa do WhatsApp, montado pela equipe no cardápio */
  let BALCAO = null;
  function iniciaBalcao() {
    BALCAO = { em: Date.now() };
    // a gestão pode mandar o cliente já escolhido (perfil do cliente → "Novo pedido")
    let pre = null;
    try { pre = JSON.parse(sessionStorage.getItem('pp-balcao-cliente') || 'null'); sessionStorage.removeItem('pp-balcao-cliente'); } catch (e) { pre = null; }
    Object.assign(CK, { nome: '', fone: '', cep: '', rua: '', bairro: '', cidade: '', numero: '', compl: '', ref: '', km: null, taxa: null, geo: null, geoPrec: null, geoSalvo: false, fora: false, viaBairro: false, bairroSel: '', calcErro: '', semNumero: false, endManual: false, modo: null, pag: null, trocoPara: '', semTroco: false, obsGeral: '', cupom: '', passo: 0, enviado: null, auto: false });
    $('#balcaoFaixa').hidden = false;
    document.documentElement.classList.add('balcao');
    $('#portal').hidden = true;
    document.documentElement.style.overflow = '';
    if (pre) {
      const e = pre.endereco || {};
      Object.assign(CK, { nome: pre.nome || '', fone: pre.fone || '', cep: e.cep || '', rua: e.rua || '', numero: e.numero && e.numero !== 's/n' ? e.numero : '', semNumero: e.numero === 's/n', bairro: e.bairro || '', cidade: e.cidade || '', compl: e.compl || '', ref: e.ref || '', endManual: !!(e.rua && !e.cep) });
    }
    if (CART.length) abrirGaveta(0); else abrirMontador();
    toast(pre ? 'Pedido para ' + (pre.nome || 'o cliente') + ': monte e toque em "Lançar no painel".' : 'Monte o pedido do cliente. No fim, toque em "Lançar no painel".');
  }
  function saiBalcao(voltarAoPainel) {
    BALCAO = null;
    $('#balcaoFaixa').hidden = true;
    document.documentElement.classList.remove('balcao');
    if ($('#gaveta').classList.contains('aberto')) renderGaveta();
    if (voltarAoPainel) location.href = '/gestao#/aovivo';
  }
  async function lancaBalcao(botao) {
    const err = validaCK('confirmar');
    if (err) { mostraErroCK(err); return; }
    botao.disabled = true;
    try {
      const p = await PedidosPP.lancar(pedidoParaServidor(totais(), codigoPedido(), PedidosPP.token(), $('#balcaoCanal').value));
      CART = []; salvaCarrinho(); renderFab();
      Object.assign(CK, { obsGeral: '', pag: null, trocoPara: '', semTroco: false, cupom: '', passo: 0 });
      fecharGaveta();
      toast('Pedido ' + p.codigo + ' lançado. Voltando para a gestão…');
      setTimeout(() => saiBalcao(true), 700);
    } catch (e) {
      botao.disabled = false;
      $('#ckErro').textContent = e.status === 401 ? 'Sua sessão expirou: entre de novo na gestão.' : 'Não deu para lançar: ' + e.message;
    }
  }
  /* modo mesa: a rodada vai direto para a cozinha (POST /api/mesa/<t>/pedidos, no formato do pedido de delivery) */
  async function enviaMesa(botao) {
    const err = validaCK('pedido') || validaCK('confirmar');
    if (err) { mostraErroCK(err); return; }
    const T = totais();
    // o mesmo código e token até dar certo: dois toques (ou a internet que caiu no meio) não lançam duas vezes
    if (!CK.envioMesa) CK.envioMesa = { token: MESA.novoToken(), codigo: codigoPedido() };
    const p = pedidoParaServidor(T, CK.envioMesa.codigo, CK.envioMesa.token, 'mesa');
    botao.disabled = true;
    botao.textContent = 'Enviando…';
    try {
      const r = await MESA.enviar({ token: p.token, codigo: p.codigo, itens: p.itens, obs: p.obs, apelido: String(CK.apelido || '').trim(), subtotal: p.subtotal, total: p.total });
      CART = []; salvaCarrinho(); renderFab(); renderEtapa(0);
      CK.obsGeral = '';
      CK.enviado = { mesa: true, codigo: r.codigo || p.codigo };
      renderGaveta(1);
      if (EF) EF.festa($('.mesa-ok-grande') || $('#gavCorpo'), { qtd: 26 });
    } catch (e) {
      botao.disabled = false;
      botao.textContent = 'Enviar para a cozinha';
      const box = $('#ckErro');
      if (box) box.textContent = e.message;
      if (e.status === 409 || e.status === 403) MESA.atualizar();
    }
  }
  // tablet parado (2 min sem toque): sacola vazia e tudo fechado para o próximo cliente
  function esvaziaMesa() {
    CART = []; salvaCarrinho(); renderFab();
    Object.assign(CK, { enviado: null, obsGeral: '', apelido: '', passo: 0, envioMesa: null });
    if ($('#gaveta').classList.contains('aberto')) fecharGaveta();
    if (montAberto()) fecharMontador(true);
    resetMont(); renderEtapa(0);
    window.scrollTo(0, 0);
  }
  function bindGaveta() {
    // o cartão que acabou de entrar no pedido dá um pulinho (depois do redesenho da gaveta)
    const pulaCartao = (id) => { const c = $('#gavCorpo [data-combina="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); if (c && EF) EF.pulo(c, 0.6); };
    $('#fab').addEventListener('click', () => abrirGaveta(0));
    $('#veu').addEventListener('click', fecharGaveta);
    $('#gavFechar').addEventListener('click', fecharGaveta);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#gaveta').classList.contains('aberto')) fecharGaveta(); });
    const g = $('#gaveta');
    g.addEventListener('click', (e) => {
      const t = e.target.closest('button, a');
      if (!t) {
        // cartão "combina com": um toque em qualquer parte põe uma unidade no pedido
        const card = e.target.closest('[data-ad-card]');
        if (card) { const id = card.dataset.adCard; setQtdItem(id, 1); renderGaveta(); pulaCartao(id); }
        return;
      }
      const ps = passosCK();
      const d = t.dataset;
      if (t.id === 'btnZap') {
        const err = validaCK('confirmar');
        if (err) {
          e.preventDefault();
          // falta algo de entrega ou pagamento: volta ao passo 2, no campo certo
          const errD = erroEntrega() || erroPagamento();
          if (errD && CK.passo === 2) { CK.passo = 1; renderGaveta(-1); setTimeout(() => mostraErroCK(errD), 60); return; }
          mostraErroCK(err); return;
        }
        const T = totais();
        const codigo = codigoPedido();
        // com o servidor de pedidos, o mesmo pedido entra no painel da equipe e a mensagem leva o link de acompanhamento
        const token = window.PedidosPP && PedidosPP.servidor ? PedidosPP.token() : null;
        t.href = linkZap(T, codigo, token);
        CK.enviado = { codigo, token, msg: mensagem(T, codigo, token) };
        if (token) { PedidosPP.registrar(pedidoParaServidor(T, codigo, token)); if (window.ContaPP) setTimeout(() => ContaPP.pedidoFeito(), 1200); }
        guardaUltimoPedido(T, codigo);
        salvaCliente();
        setTimeout(() => { renderGaveta(1); if (EF) EF.festa($('.enviado .caixa') || $('#gavCorpo'), { qtd: 26 }); }, 60);
        return;
      }
      if (d.ck === 'lancar') { lancaBalcao(t); return; }
      if (d.ck === 'mesa-enviar') { enviaMesa(t); return; }
      if (d.ck === 'mesa-conta') { MESA.abrirConta(); return; }
      if (d.denovo !== undefined) { pedirUltimoDeNovo(t); return; }
      if (d.endSalvo !== undefined) { const c = contaAtual(); const e2 = c && c.enderecos[+d.endSalvo]; if (e2) usarEnderecoSalvo(e2); return; }
      if (d.ck === 'entrar') { if (window.ContaPP) ContaPP.entrar(); return; }
      if (d.ck === 'compartilhar') { compartilharPizza(CART.find((l) => l.tipo === 'pizza'), t); return; }
      if (d.ckir !== undefined) { if (+d.ckir < CK.passo) { CK.passo = +d.ckir; renderGaveta(-1); } return; }
      if (d.ck === 'ir-dados' || d.ck === 'ir-pedido') { CK.passo = d.ck === 'ir-dados' ? 1 : 0; renderGaveta(-1); return; }
      if (d.ck === 'fechar') fecharGaveta();
      else if (d.ck === 'voltar') { CK.passo--; renderGaveta(-1); }
      else if (d.ck === 'avancar') {
        const err = validaCK(ps[CK.passo]);
        if (err) { mostraErroCK(err); return; }
        salvaCliente();
        CK.passo++; renderGaveta(1);
      } else if (d.ck === 'outra') { fecharGaveta(CELULAR.matches); abrirMontador(); }
      else if (d.ck === 'calcular') calcularEntrega();
      else if (d.ck === 'mapa') ajustarNoMapa();
      else if (d.ck === 'manual') { CK.endManual = true; CK.cepErro = ''; renderGaveta(); $('#ckRua') && $('#ckRua').focus(); }
      else if (d.ck === 'porcep') { CK.endManual = false; CK.rua = ''; CK.bairro = ''; CK.cepErro = ''; CK.taxa = null; CK.km = null; CK.fora = false; salvaCliente(); renderGaveta(); $('#ckCep') && $('#ckCep').focus(); }
      else if (d.ck === 'copiar') {
        const ta = $('#msgCopia');
        const ok = () => toast('Mensagem copiada.');
        const manual = () => { ta.hidden = false; ta.select(); toast('Selecione o texto e copie.'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(ok, manual);
        else manual();
      } else if (d.ck === 'novo') {
        CART = []; salvaCarrinho(); renderFab(); CK.enviado = null; CK.obsGeral = ''; CK.trocoPara = ''; CK.semTroco = false; CK.cupom = ''; fecharGaveta(CELULAR.matches);
        renderEtapa(0);
        abrirMontador();
      } else if (d.editar) editarLinha(d.editar);
      else if (d.mais || d.menos) {
        const l = CART.find((x) => x.uid === (d.mais || d.menos));
        if (l) { l.qtd += d.mais ? 1 : -1; if (l.qtd <= 0) CART = CART.filter((x) => x !== l); }
        salvaCarrinho(); renderFab();
        if (!CART.length) { renderGaveta(1); renderEtapa(0); return; }  // gaveta vazia: convite para montar ou pedir de novo
        renderGaveta();
      } else if (d.adMais || d.adMenos) {
        const id = d.adMais || d.adMenos;
        setQtdItem(id, qtdItem(id) + (d.adMais ? 1 : -1));
        renderGaveta();
        if (d.adMais) pulaCartao(id);
        if (!CART.length) renderEtapa(0);
      } else if (d.dica) {
        const T = totais();
        if (T.dica && T.dica.pid) {
          const sl = T.dica.slot;
          if (sl.tipo === 'pizza') addCarrinho({ tipo: 'pizza', tamanho: sl.tamanho || 'grande', sabores: [T.dica.pid], borda: 'sem', massa: D.massas[0].id, obs: '', qtd: 1 }, true);
          else addCarrinho({ tipo: 'item', itemId: T.dica.pid, qtd: 1 }, true);
          renderGaveta();
        }
      } else if (d.modoCk) { CK.modo = d.modoCk; salvaCliente(); renderGaveta(); }
      else if (d.pag) {
        CK.pag = d.pag; salvaCliente(); renderGaveta();
        if (CK.pag === 'dinheiro' && !CK.semTroco) { const tr = $('#ckTroco'); if (tr) tr.focus({ preventScroll: true }); }
      }
    });
    const campos = { ckNome: 'nome', ckFone: 'fone', ckCep: 'cep', ckNumero: 'numero', ckRua: 'rua', ckBairro: 'bairro', ckCompl: 'compl', ckRef: 'ref', ckTroco: 'trocoPara', ckObsGeral: 'obsGeral', ckCupom: 'cupom', ckApelido: 'apelido' };
    g.addEventListener('input', (e) => {
      const k = campos[e.target.id];
      if (!k) return;
      let v = e.target.value;
      if (k === 'cep') { v = v.replace(/\D/g, '').slice(0, 8); if (v.length > 5) v = v.slice(0, 5) + '-' + v.slice(5); e.target.value = v; }
      CK[k] = v;
      if (['cep', 'numero', 'rua', 'bairro'].includes(k) && !CK.viaBairro) { CK.taxa = null; CK.km = null; CK.fora = false; CK.geo = null; CK.geoPrec = null; CK.geoSalvo = false; }
      if (k === 'cep') { CK.cepErro = ''; if (v.length === 9 && CK.modo === 'entrega') buscarEnderecoCep(); }
      salvaCliente();
      if (k === 'cupom') renderFab();
    });
    g.addEventListener('change', (e) => {
      if (e.target.id === 'ckBairroSel') {
        const b = D.entrega.bairros[+e.target.value];
        CK.bairroSel = e.target.value;
        if (b) { CK.km = b.km; const tx = taxaPara(b.km); CK.taxa = tx; CK.fora = tx == null; if (!CK.bairro) CK.bairro = b.nome; } else { CK.taxa = null; CK.km = null; }
        renderGaveta();
      } else if (e.target.id === 'ckSemTroco') { CK.semTroco = e.target.checked; renderGaveta(); }
      else if (e.target.id === 'ckTroco' || e.target.id === 'ckCupom') renderGaveta();
      else if (e.target.id === 'ckSemNum') {
        CK.semNumero = e.target.checked; if (CK.semNumero) CK.numero = '';
        CK.taxa = null; CK.km = null; CK.fora = false; salvaCliente();
        if (podeCalcular()) calcularEntrega(); else renderGaveta();
      } else if (e.target.id === 'ckNumero' && podeCalcular()) calcularEntrega();
    });
  }

  /* ================= entrega (mapa) e FAQ ================= */
  const CORES_FAIXA = ['#0F4D23', '#C8952E', '#C1121F', '#6B5E4E', '#2E7D4F'];
  function renderEntregaSec() {
    const fx = D.entrega.faixas.slice().sort((a, b) => a.ateKm - b.ateKm);
    let ant = 0;
    $('#faixasLista').innerHTML = fx.map((f, i) => { const t = '<div class="faixa-linha"><i style="background:' + CORES_FAIXA[i % 5] + '"></i><span>' + (ant ? 'de ' + ant + ' a ' : 'até ') + f.ateKm + ' km</span><b class="num">' + brl(f.taxa) + '</b></div>'; ant = f.ateKm; return t; }).join('') + '<div class="faixa-linha"><i style="background:#cbbfa8"></i><span>acima de ' + maxKm() + ' km</span><b style="color:var(--texto-2);font-size:15px">não entregamos</b></div>';
    const svg = $('#mapaSvg');
    svg.innerHTML = '';
    const mx = maxKm();
    const rng = rngDe('ruas');
    const ruas = sv('g', { opacity: 0.5 }, svg);
    sv('circle', { r: 124, fill: '#F3E6CC' }, ruas);
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI, d = (rng() - 0.5) * 220;
      const x = Math.cos(a), y = Math.sin(a);
      const L = Math.sqrt(Math.max(0, 124 * 124 - d * d));
      sv('line', { x1: (-y * d - x * L).toFixed(1), y1: (x * d - y * L).toFixed(1), x2: (-y * d + x * L).toFixed(1), y2: (x * d + y * L).toFixed(1), stroke: '#E1CDA6', 'stroke-width': i % 5 === 0 ? 3 : 1.2 }, ruas);
    }
    // escala pela raiz da distância: com faixas de 3, 10 e 20 km, o anel de 3 km ficava do tamanho do pino
    const raio = (km) => 112 * Math.sqrt(Math.min(1, Math.max(0, km) / mx));
    const aneis = [];
    fx.slice().reverse().forEach((f, j) => {
      const i = fx.length - 1 - j;
      const r = Math.max(22, raio(f.ateKm));
      const g = sv('g', { class: 'anel' }, svg);
      const fo = 0.07 + 0.04 * (fx.length - i);
      const c = sv('circle', { r, fill: CORES_FAIXA[i % 5], 'fill-opacity': fo, stroke: CORES_FAIXA[i % 5], 'stroke-width': 2, 'stroke-dasharray': '5 5' }, g);
      aneis[i] = { g, c, r, f, fo, cor: CORES_FAIXA[i % 5] };
    });
    // rótulos numa camada própria, acima dos anéis: o do maior no alto, por dentro; os menores em diagonal à
    // direita, logo fora da borda (antes ficavam no alto de cada anel e os de dentro cobriam o pino da pizzaria)
    const rotulos = sv('g', { class: 'rotulos-aneis' }, svg);
    const pilulas = aneis.map(({ f, cor }) => {
      const g = sv('g', {}, rotulos);
      const fundo = sv('rect', { height: 14, rx: 7, fill: '#FFFDF7', 'fill-opacity': 0.94, stroke: cor, 'stroke-opacity': 0.35 }, g);
      const t = sv('text', { 'font-size': 8, 'font-weight': 800, fill: cor, 'font-family': 'Plus Jakarta Sans, sans-serif', 'dominant-baseline': 'central' }, g);
      t.textContent = f.ateKm + ' km · ' + brl(f.taxa);
      return { fundo, t };
    });
    const camada = sv('g', { class: 'mapa-rota' }, svg); // rota e motoboy da consulta de CEP, abaixo do pino
    const pin = sv('g', { class: 'pin' }, svg);
    sv('circle', { r: 9, fill: '#C1121F', stroke: '#fff', 'stroke-width': 3 }, pin);
    sv('circle', { r: 3, fill: '#fff' }, pin);
    const lb = sv('text', { y: 24, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 800, fill: '#0F4D23', 'font-family': 'Plus Jakarta Sans, sans-serif' }, pin);
    lb.textContent = nomeLoja();
    // área ocupada (pino, nome e rótulos): a etiqueta do endereço consultado procura um lugar livre
    const ocupado = [];
    const larg = (t, porLetra) => (t.getComputedTextLength ? t.getComputedTextLength() : 0) || t.textContent.length * porLetra;
    const posicionaRotulos = () => {
      const wl = larg(lb, 4.9);
      ocupado.length = 0;
      ocupado.push({ x: -12, y: -12, w: 24, h: 24 }, { x: -wl / 2 - 3, y: 15, w: wl + 6, h: 13 });
      let yAnt = Infinity;
      pilulas.forEach(({ fundo, t }, i) => {
        const r = aneis[i].r, w = larg(t, 4.4) + 12;
        let x, y;
        if (i === aneis.length - 1) { x = -w / 2; y = -r + 11; }
        else {
          y = Math.min(Math.sin(-38 * Math.PI / 180) * r - 3, yAnt - 16); yAnt = y;
          const dy = y + 3;
          x = Math.min((Math.abs(dy) < r ? Math.sqrt(r * r - dy * dy) : 0) + 2, 124 - w);
        }
        fundo.setAttribute('x', f1(x)); fundo.setAttribute('y', f1(y - 7)); fundo.setAttribute('width', f1(w));
        t.setAttribute('x', f1(x + 6)); t.setAttribute('y', f1(y));
        ocupado.push({ x, y: y - 7, w, h: 14 });
      });
    };
    posicionaRotulos();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(posicionaRotulos); // a largura muda quando a fonte do site carrega
    MAPA = { svg, aneis, raio, ocupado, camada, tl: null, io: null, entrada: null };
    if (anima && window.ScrollTrigger) {
      // dispara pelo próprio mapa: no celular ele fica abaixo do formulário e a entrada tocava fora da tela
      const st = () => ({ trigger: svg, start: 'top 80%', once: true });
      MAPA.entrada = [
        G.from($$('.anel', svg), { scale: 0, opacity: 0, transformOrigin: '50% 50%', duration: 0.9, stagger: -0.15, ease: 'back.out(1.4)', scrollTrigger: st() }),
        G.from(rotulos.children, { opacity: 0, y: 6, duration: 0.4, stagger: 0.1, delay: 0.75, ease: 'power2.out', scrollTrigger: st() }),
        G.from(pin, { y: -40, opacity: 0, duration: 0.6, ease: 'bounce.out', delay: 0.6, scrollTrigger: st() })
      ];
    }
  }
  /* O mapa responde à consulta de CEP. Enquanto consulta, uma onda sai da pizzaria; com o resultado, os outros anéis
     esmaecem, um motoboy sai da pizzaria deixando o rastro, o destino cai na distância calculada e o anel da faixa
     acende (direção estável por CEP, sempre do lado esquerdo, longe dos rótulos). Fora da área, o motoboy para na
     borda do último anel e o destino aparece além dela. */
  let MAPA = null;
  function mapaLimpa() {
    if (!MAPA) return;
    if (MAPA.tl) { MAPA.tl.kill(); MAPA.tl = null; }
    if (MAPA.io) { MAPA.io.disconnect(); MAPA.io = null; }
    MAPA.camada.innerHTML = '';
    MAPA.aneis.forEach((a) => {
      a.c.setAttribute('stroke-width', 2); a.c.setAttribute('fill-opacity', a.fo);
      if (anima) G.set(a.g, { x: 0, opacity: 1 }); else a.g.style.opacity = '';
    });
  }
  function mapaBusca() {
    mapaLimpa();
    if (!MAPA || !anima) return;
    const ondas = [0, 1].map(() => sv('circle', { r: 6, fill: 'none', stroke: '#0F4D23', 'stroke-width': 2.5, opacity: 0 }, MAPA.camada));
    MAPA.tl = G.fromTo(ondas, { attr: { r: 6 }, opacity: 0.6 }, { attr: { r: 112 }, opacity: 0, duration: 1.3, ease: 'power1.out', stagger: { each: 0.65, repeat: -1 } });
  }
  // com um resultado na mão, a entrada do mapa (se ainda não tocou, no celular) vai direto ao fim: a moto é a entrada
  function mapaEntradaFeita() {
    if (!MAPA || !MAPA.entrada) return;
    MAPA.entrada.forEach((t) => { if (t.scrollTrigger) t.scrollTrigger.kill(false, true); t.progress(1); });
    MAPA.entrada = null;
  }
  function mapaReage(km, taxa, chave) {
    if (!MAPA) return;
    mapaLimpa();
    mapaEntradaFeita();
    const { svg, aneis, raio, ocupado, camada } = MAPA;
    const i = taxa != null ? aneis.findIndex((a) => km <= a.f.ateKm) : -1;
    const dentro = i >= 0;
    const cor = dentro ? aneis[i].cor : '#4A3F35';
    let h = 7; for (const ch of String(chave || km)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const ang = (dentro ? 172 + (h % 41) : 165 + (h % 31)) * Math.PI / 180; // abaixo-esquerda o pino batia no nome da pizzaria
    const rr = dentro ? Math.max(Math.min(26, aneis[i].r * 0.8), raio(km)) : aneis[aneis.length - 1].r + 10;
    const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr;
    // rota: curva suave da pizzaria até o destino, amostrada para o rastro crescer junto com a moto
    const rota = sv('path', { d: 'M0,0 Q' + f1(x / 2 - y * 0.2) + ',' + f1(y / 2 + x * 0.2) + ' ' + f1(x) + ',' + f1(y), fill: 'none', stroke: cor, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-dasharray': '1 4', opacity: 0.85 }, camada);
    const L = rota.getTotalLength(), N = 48, pts = [];
    for (let k = 0; k <= N; k++) { const q = rota.getPointAtLength(L * k / N); pts.push([q.x, q.y]); }
    // até onde a moto vai: perto do destino, sem cobri-lo; fora da área, só até a borda do último anel
    let kFim = N - Math.ceil(12 / (L / N));
    if (!dentro) { const lim = aneis[aneis.length - 1].r - 6; kFim = pts.findIndex(([px, py]) => Math.hypot(px, py) >= lim); if (kFim < 0) kFim = N; }
    kFim = Math.max(1, kFim);
    const onda = sv('circle', { cx: f1(x), cy: f1(y), r: 2, fill: 'none', stroke: cor, 'stroke-width': 2, opacity: 0 }, camada);
    const destino = sv('g', { transform: 'translate(' + f1(x) + ' ' + f1(y) + ')' }, camada);
    const sombra = sv('ellipse', { cy: 1, rx: 6, ry: 2, fill: '#2B1A0E', opacity: 0.2 }, destino);
    const pino = sv('g', {}, destino);
    sv('path', { d: 'M0,0 C-5.5,-7 -8,-10.5 -8,-14 A8,8 0 1 1 8,-14 C8,-10.5 5.5,-7 0,0 Z', fill: cor, stroke: '#fff', 'stroke-width': 2 }, pino);
    sv('circle', { cy: -14, r: 3.2, fill: '#fff' }, pino);
    const txt = km.toFixed(1).replace('.', ',') + ' km · ' + (dentro ? brl(taxa) : 'fora da área');
    const etq = sv('g', {}, camada);
    const ef = sv('rect', { height: 15, rx: 7.5, fill: cor }, etq);
    const et = sv('text', { 'font-size': 8.5, 'font-weight': 800, fill: '#fff', 'font-family': 'Plus Jakarta Sans, sans-serif', 'dominant-baseline': 'central' }, etq);
    et.textContent = txt;
    const w = ((et.getComputedTextLength ? et.getComputedTextLength() : 0) || txt.length * 4.6) + 14;
    // etiqueta: oito posições ao redor do destino; fica a primeira livre (ou a que menos cobre), contando o pino e o
    // nome da pizzaria, os rótulos dos anéis, o próprio pino do destino e o lugar onde a moto para
    const [motoX, motoY] = pts[kFim];
    const obst = ocupado.concat([{ x: x - 10, y: y - 24, w: 20, h: 27 }, { x: motoX - 11, y: motoY - 13, w: 22, h: 23 }]);
    const lim = (v, a, b) => Math.max(a, Math.min(b, v));
    const cobre = (ex, ey) => obst.reduce((t, o) => t + Math.max(0, Math.min(ex + w, o.x + o.w) - Math.max(ex, o.x)) * Math.max(0, Math.min(ey + 15, o.y + o.h) - Math.max(ey, o.y)), 0);
    const opcoes = [[x - w / 2, y - 40], [x - w + 14, y - 40], [x - 14, y - 40], [x - 13 - w, y - 22], [x + 13, y - 22], [x - w / 2, y + 7], [x - w + 14, y + 7], [x - 14, y + 7]]
      .map(([a, b]) => [lim(a, -127, 127 - w), lim(b, -128, 112)]);
    let [ex, ey] = opcoes[0], menor = Infinity;
    for (const [a, b] of opcoes) { const v = cobre(a, b); if (v < menor - 0.01) { menor = v; ex = a; ey = b; } if (!v) break; }
    ef.setAttribute('x', f1(ex)); ef.setAttribute('y', f1(ey)); ef.setAttribute('width', f1(w));
    et.setAttribute('x', f1(ex + 7)); et.setAttribute('y', f1(ey + 7.5));
    // motoboy de lado: rodas, scooter vermelha, baú com uma fatia, piloto de verde e capacete vermelho
    const moto = sv('g', {}, camada);
    moto.innerHTML = '<g class="corpo-moto"><ellipse cy="7.6" rx="9" ry="1.6" fill="#2B1A0E" opacity=".18"/>' +
      '<circle cx="-5.5" cy="5" r="2.8" fill="#2A201B"/><circle cx="-5.5" cy="5" r="1.1" fill="#B9B1A6"/>' +
      '<circle cx="6" cy="5" r="2.8" fill="#2A201B"/><circle cx="6" cy="5" r="1.1" fill="#B9B1A6"/>' +
      '<path d="M-7.5,4 C-7.5,1 -4.5,0 -1.5,0 L4,0 L6.8,-3.4 L8.3,-2.6 L6,2 L4.6,4.2 Z" fill="#C1121F"/>' +
      '<rect x="-10" y="-7" width="7.4" height="6.4" rx="1.2" fill="#FBF4E6" stroke="#C8952E" stroke-width=".8"/>' +
      '<path d="M-8.6,-5.2 L-4.4,-4.6 L-6.7,-2 Z" fill="#E9A23B"/>' +
      '<path d="M-1.4,-0.6 C-1.4,-5 0.8,-7.6 2.8,-7.6 C4.4,-7.6 5,-6 4.6,-4.4 L3.6,-0.6 Z" fill="#0F4D23"/>' +
      '<path d="M4,-5.2 L7.2,-3.2" stroke="#0F4D23" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle cx="3.2" cy="-9.6" r="2.7" fill="#C1121F"/><path d="M4.4,-10.6 A2.7,2.7 0 0 1 5.9,-9.4" stroke="#FFFDF7" stroke-width=".8" fill="none"/></g>';
    const corpoMoto = moto.firstChild;
    const pose = (p, tremor) => {
      const k = p * kFim, k0 = Math.min(kFim - 1, Math.floor(k)), fr = k - k0;
      const a = pts[k0], b = pts[k0 + 1];
      const px = a[0] + (b[0] - a[0]) * fr, py = a[1] + (b[1] - a[1]) * fr;
      const th = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      let d = 'M0,0';
      for (let j = 1; j <= k0; j++) d += ' L' + f1(pts[j][0]) + ',' + f1(pts[j][1]);
      rota.setAttribute('d', d + ' L' + f1(px) + ',' + f1(py));
      moto.setAttribute('transform', 'translate(' + f1(px) + ' ' + f1(py) + ') rotate(' + f1(th) + ')' + (Math.abs(th) > 90 ? ' scale(1 -1)' : ''));
      corpoMoto.setAttribute('transform', 'translate(0 ' + f1(-tremor) + ')');
    };
    if (!anima) {
      pose(1, 0);
      aneis.forEach((a, k) => { if (dentro && k !== i) a.g.style.opacity = 0.55; });
      if (dentro) { aneis[i].c.setAttribute('stroke-width', 3); aneis[i].c.setAttribute('fill-opacity', aneis[i].fo + 0.08); }
      return;
    }
    G.set([pino, etq, sombra], { opacity: 0 });
    pose(0, 0);
    const dur = 0.8 + 0.6 * Math.min(1, rr / 112), c = { p: 0 };
    const tl = G.timeline({ paused: true });
    if (dentro) aneis.forEach((a, k) => { if (k !== i) tl.to(a.g, { opacity: 0.55, duration: 0.4 }, 0); });
    tl.to(c, { p: 1, duration: dur, ease: 'power1.inOut', onUpdate: () => pose(c.p, Math.abs(Math.sin(c.p * 34)) * 0.9) }, 0)
      .fromTo(pino, { y: -26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, ease: 'bounce.out' }, dur - 0.1)
      .fromTo(sombra, { opacity: 0, scale: 0.3, transformOrigin: '50% 50%' }, { opacity: 0.2, scale: 1, duration: 0.55, ease: 'bounce.out' }, dur - 0.1)
      .fromTo(onda, { attr: { r: 2 }, opacity: 0.7 }, { attr: { r: 24 }, opacity: 0, duration: 0.8, ease: 'power2.out', immediateRender: false }, dur + 0.2)
      .fromTo(etq, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: 'back.out(2)' }, dur + 0.15);
    if (dentro) tl.fromTo(aneis[i].c, { attr: { 'fill-opacity': aneis[i].fo + 0.3 - 0.16 * Math.min(1, aneis[i].r / 112), 'stroke-width': 5 } }, { attr: { 'fill-opacity': aneis[i].fo + 0.08, 'stroke-width': 3 }, duration: 0.9, ease: 'power2.out', immediateRender: false }, dur - 0.1);
    else tl.fromTo(aneis[aneis.length - 1].g, { x: -3 }, { x: 0, duration: 0.6, ease: 'elastic.out(1, 0.3)', immediateRender: false }, dur - 0.15);
    MAPA.tl = tl;
    // só toca com o mapa à vista (no celular ele fica abaixo do formulário): na hora, se já está; senão, ao entrar
    let primeira = true;
    const io = new IntersectionObserver((es) => {
      const agora = primeira; primeira = false;
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect(); if (MAPA.io === io) MAPA.io = null;
      if (MAPA.tl !== tl) return;
      if (agora) tl.play(0); else G.delayedCall(0.3, () => { if (MAPA.tl === tl) tl.play(0); });
    }, { threshold: 0.35 });
    io.observe(svg);
    MAPA.io = io;
  }
  // textos padrão da página que falam da regra do meio a meio e dos tamanhos: seguem a configuração da loja (texto que
  // a loja escreveu no template fica como está)
  function renderTextosPizza() {
    const pM = $('#montar .sec-head > p'), pC = $('#cardapio .sec-head > p');
    if (pM && PPPizza.regra(D) !== 'maior' && /^Meio a meio cobra pelo sabor mais caro\./.test(pM.textContent.trim())) pM.textContent = pM.textContent.trim().replace(/^Meio a meio cobra pelo sabor mais caro\./, 'No meio a meio, ' + PPPizza.infoRegra(D).texto + '.');
    const ts = PPPizza.tamanhos(D);
    if (pC && ts.map((t) => t.id).join() !== 'broto,grande' && /Preços de broto \(25 cm\) e grande\.$/.test(pC.textContent.trim())) {
      const nomes = ts.map((t) => t.nome.toLowerCase() + (t.cm ? ' (' + t.cm + ' cm)' : ''));
      pC.textContent = pC.textContent.trim().replace(/Preços de broto \(25 cm\) e grande\.$/, 'Preços de ' + (nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0]) + '.');
    }
  }
  function renderFAQ() {
    renderTextosPizza();
    const fx = D.entrega.faixas.slice().sort((a, b) => a.ateKm - b.ateKm);
    let ant = 0;
    const faixasTxt = fx.map((f) => { const t = (ant ? 'de ' + ant + ' a ' : 'até ') + f.ateKm + ' km: ' + brl(f.taxa); ant = f.ateKm; return t; }).join('; ');
    const dias = D.horarios.filter((h) => h.aberto).map((h) => DIAS[h.dia].toLowerCase() + ' das ' + h.abre + ' às ' + h.fecha).join(', ');
    const max = Math.min(2, PPPizza.maxGeral(D)); // o montador do site faz inteira ou meio a meio
    const itens = [
      ['Como funciona o meio a meio?', 'Você escolhe até ' + max + ' sabores por pizza, nos tamanhos que permitem. No meio a meio, ' + PPPizza.infoRegra(D).texto + '.'],
      ['Quanto custa a entrega?', 'A taxa depende da distância de rota até a pizzaria: ' + faixasTxt + '. Acima de ' + maxKm() + ' km não entregamos. Retirada no balcão não tem taxa.'],
      ['Quais formas de pagamento vocês aceitam?', 'Pix, cartão de crédito ou débito (maquininha na entrega ou no balcão) e dinheiro. Se for dinheiro, informe com quanto vai pagar para levarmos o troco certo.'],
      ['Tem pedido mínimo?', 'Sim, ' + brl(D.config.pedidoMinimo) + ' em produtos, sem contar a entrega.'],
      ['Qual o horário de funcionamento?', 'Atendemos ' + dias + '. Fora desse horário o site não envia pedidos.'],
      ['Como sei que o pedido foi recebido?', 'Ao finalizar, o WhatsApp da pizzaria abre com a mensagem pronta. É só enviar: a equipe responde confirmando o pedido e o tempo de entrega.'],
      ['Posso pedir sem cebola ou com alguma mudança?', 'Pode. Cada pizza tem um campo de observação, e no final há uma observação geral do pedido.']
    ].concat(MARCA && Array.isArray(MARCA.faq) ? MARCA.faq.filter((x) => x && x.p && x.r).map((x) => [x.p, x.r]) : []);
    $('#acc').innerHTML = itens.map(([q, a], i) => '<div class="acc-item"><button type="button" aria-expanded="false" aria-controls="acc' + i + '" id="accb' + i + '">' + esc(q) + '<span class="mais" aria-hidden="true"></span></button><div class="acc-corpo" id="acc' + i + '" role="region" aria-labelledby="accb' + i + '"><div><p>' + esc(a) + '</p></div></div></div>').join('');
  }
  function bindFAQ() {
    $('#acc').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const item = b.parentElement;
      const abrir = !item.classList.contains('aberto');
      $$('.acc-item', $('#acc')).forEach((it) => { it.classList.remove('aberto'); it.firstElementChild.setAttribute('aria-expanded', 'false'); });
      if (abrir) { item.classList.add('aberto'); b.setAttribute('aria-expanded', 'true'); }
    });
  }

  /* ================= efeitos gerais ================= */
  // No celular, o botão flutuante do WhatsApp cobria a ponta do "Montar minha pizza" na primeira tela:
  // ele recolhe enquanto os botões do topo estão visíveis e volta ao rolar.
  function zapNaoAtrapalha() {
    const ctas = $('.hero .ctas');
    if (!ctas || !('IntersectionObserver' in window)) return;
    const raiz = document.documentElement;
    // estado inicial sem medir a página (medir forçava um layout inteiro antes da primeira pintura): no topo, os
    // botões estão na tela; o observador corrige no quadro seguinte
    let naTela = !location.hash;
    const aplica = () => raiz.classList.toggle('zap-recolhido', naTela && CELULAR.matches);
    aplica();
    new IntersectionObserver((es) => { naTela = es[es.length - 1].isIntersecting; aplica(); }).observe(ctas);
    CELULAR.addEventListener('change', aplica);
  }
  function efeitos() {
    const topo = $('#topo');
    const onScroll = () => {
      topo.classList.toggle('solido', window.scrollY > 24);
      if (!anima) { const h = document.documentElement; $('#progresso').style.transform = 'scaleX(' + (h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) + ')'; }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    if (!anima) return;
    G.to('#progresso', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
    if (FINO) {
      $$('.magnetico').forEach((b) => {
        const qx = G.quickTo(b, 'x', { duration: 0.4, ease: 'power3' }), qy = G.quickTo(b, 'y', { duration: 0.4, ease: 'power3' });
        b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); qx((e.clientX - r.left - r.width / 2) * 0.28); qy((e.clientY - r.top - r.height / 2) * 0.4); });
        b.addEventListener('pointerleave', () => { qx(0); qy(0); });
      });
    }
    // revelações na rolagem só para o que ainda está abaixo da tela (o que já está à vista nunca some para entrar)
    const abaixo = (el) => { const e = typeof el === 'string' ? $(el) : el; return !!e && e.getBoundingClientRect().top > innerHeight; };
    const sai = MV.gsap.saida;
    $$('.sec-head').forEach((h) => {
      if (abaixo(h)) G.from(h.children, { y: 40 * MV.forca, opacity: 0, duration: dur(0.8), stagger: 0.12, ease: sai, scrollTrigger: { trigger: h, start: 'top 82%', once: true } });
    });
    if (!CELULAR.matches && abaixo('#montGrid')) G.from('.painel', { y: 60 * MV.forca, opacity: 0, duration: dur(0.9), ease: sai, scrollTrigger: { trigger: '#montar', start: 'top 70%', once: true } });
    if (!CELULAR.matches && abaixo('#montGrid')) G.from('#montPalco', { scale: 0.7, rotation: -60 * MV.forca, opacity: 0, duration: dur(1.1), ease: sai, scrollTrigger: { trigger: '#montar', start: 'top 70%', once: true } });
    if ($$('.faixa-linha').length && abaixo('#faixasLista')) G.from('.faixa-linha', { x: -30, opacity: 0, duration: dur(0.5), stagger: 0.08, ease: sai, scrollTrigger: { trigger: '#faixasLista', start: 'top 85%', once: true } });
    if ($$('.acc-item').length && abaixo('#acc')) G.from('.acc-item', { y: 24, opacity: 0, duration: dur(0.5), stagger: 0.06, ease: sai, scrollTrigger: { trigger: '#acc', start: 'top 85%', once: true } });
    if (abaixo('.final')) G.from('.final h2, .final .lead, .final .btn', { y: 50 * MV.forca, opacity: 0, duration: dur(0.8), stagger: 0.12, ease: sai, scrollTrigger: { trigger: '.final', start: 'top 75%', once: true } });
    G.fromTo('#seloFinal', { rotation: -40, scale: 0.8 }, { rotation: 20, scale: 1, ease: 'none', scrollTrigger: { trigger: '.final', start: 'top bottom', end: 'bottom bottom', scrub: 0.8 } });
    const marquee = G.fromTo('#marquee', { xPercent: 0 }, { xPercent: -50, duration: 40, ease: 'none', repeat: -1 });
    // a faixa só anda quando está na tela (fora dela era trabalho contínuo à toa) e para, suave, com o mouse em cima
    const mq = $('.faixa');
    let mqNaTela = true, mqMouse = false;
    const mqSincroniza = () => {
      if (!mqNaTela) { marquee.pause(); return; }
      marquee.resume();
      G.to(marquee, { timeScale: mqMouse ? 0 : 1, duration: 0.5, overwrite: true });
    };
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => { mqNaTela = es[es.length - 1].isIntersecting; mqSincroniza(); }).observe(mq);
    mq.addEventListener('pointerenter', () => { mqMouse = true; mqSincroniza(); });
    mq.addEventListener('pointerleave', () => { mqMouse = false; mqSincroniza(); });
  }

  /* ================= portal da equipe ================= */
  const P = { logado: null, usuario: null, aba: 'sabores', sujo: false, filtroCat: 'todas', busca: '', publicando: false, visual: null };
  async function sha256(txt) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  async function abrirPortal() {
    // com o servidor, o cardápio é editado na gestão e publicado no banco (Cardápio e site); este portal fica só
    // para a versão de protótipo (artifact do claude.ai), que publica a página inteira
    if (window.PedidosPP && (await PedidosPP.pronto)) { location.href = '/gestao#/cardapio'; return; }
    $('#portal').hidden = false;
    document.documentElement.style.overflow = 'hidden';
    const sess = store.sget('sessao');
    if (sess && (D.usuarios || []).some((u) => u.id === sess && u.admin)) P.logado = sess;
    renderPortal();
  }
  const ABAS_PEDIDOS = [['pedidos', 'Pedidos'], ['fechamento', 'Fechamento do dia']];
  function abasVisiveis() {
    const comServidor = !!(window.PedidosPP && PedidosPP.servidor);
    const admin = !P.usuario || P.usuario.admin; // sem servidor, só administrador entra
    return comServidor && !admin ? [] : ABAS; // pedidos e relatórios ficam na gestão (/gestao)
  }
  const abaDePedidos = () => P.aba === 'pedidos' || P.aba === 'fechamento';
  function sessaoExpirou() {
    P.logado = null; P.usuario = null;
    if (!$('#portal').hidden) { renderPortal(); toast('Sua sessão expirou. Entre de novo.'); }
  }
  function fecharPortal() {
    if (P.sujo) { toast('Há alterações não publicadas. Publique ou descarte antes de sair.'); return; }
    $('#portal').hidden = true;
    document.documentElement.style.overflow = '';
  }
  function marcaSujo() {
    P.sujo = true;
    const s = $('#pSujo'); if (s) s.textContent = 'Alterações não publicadas';
    rerenderSite();
  }
  // Cardápio publicado mudou (ex.: sabor marcado como esgotado na gestão)? A página aberta pergunta a versão a cada
  // minuto, ao voltar para a aba e ao abrir o carrinho; se mudou, troca o cardápio e redesenha sem recarregar.
  let buscandoCardapio = null;
  function atualizaCardapio() {
    if (!(window.PedidosPP && PedidosPP.servidor) || buscandoCardapio) return buscandoCardapio;
    // na mesa o cardápio é o do salão (preços do salão, sem promoções): vem da própria página da mesa
    buscandoCardapio = (MESA ? MESA.cardapioNovo(D.versao) : fetch('/api/cardapio/versao', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null))
      .then((v) => (v && v.versao !== D.versao ? fetch('/api/cardapio/publico', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)) : null)))
      .then((j) => {
        if (!j || !j.dados || j.dados.versao === D.versao) return;
        const antes = CART.filter(indisponivel).length;
        D = j.dados;
        Object.keys(CACHE_THUMB).forEach((k) => delete CACHE_THUMB[k]);
        rerenderSite();
        if ($('#gaveta').classList.contains('aberto') && !CK.enviado) renderGaveta();
        const depois = CART.filter(indisponivel).length;
        if (depois > antes) toast(depois === 1 ? 'Um item do seu pedido acabou de esgotar.' : depois + ' itens do seu pedido acabaram de esgotar.');
      })
      .catch(() => {})
      .finally(() => { buscandoCardapio = null; });
    return buscandoCardapio;
  }
  function rerenderSite() {
    Object.keys(CACHE_MINI).forEach((k) => delete CACHE_MINI[k]);
    renderStatus(); renderTextos(); renderPromos(); renderCardCats(); renderCardapio(); renderEntregaSec(); renderFAQ(); renderEtapa(0); atualizaPalco(null); renderFab();
  }
  const ABAS = [['sabores', 'Sabores'], ['categorias', 'Categorias'], ['bordas', 'Bordas'], ['massas', 'Massas'], ['adicionais', 'Acompanhamentos e bebidas'], ['promocoes', 'Promoções'], ['entrega', 'Entrega'], ['horarios', 'Horários'], ['config', 'Configurações'], ['usuarios', 'Usuários']];
  function renderPortal() {
    const box = $('#portal');
    if (!P.logado) {
      box.innerHTML = '<div class="wrap"><div class="login"><img src="' + LOGOS.v + '" alt="Pizzaria Pereira"><h2 style="font-size:28px">Área da equipe</h2><p style="color:var(--texto-2);font-size:14px">Entre com seu usuário. Só funcionários com acesso de administrador editam o cardápio.</p><form id="pLogin"><label class="campo-rot">Usuário<input class="campo" id="pUser" autocomplete="username" required></label><label class="campo-rot">Senha<input class="campo" id="pPass" type="password" autocomplete="current-password" required></label><div class="erro" id="pErro"></div><button class="btn" type="submit">Entrar</button><button class="btn btn-ghost" type="button" data-p="sair-portal">Voltar ao site</button></form></div></div>';
      return;
    }
    const u = (D.usuarios || []).find((x) => x.id === P.logado);
    box.innerHTML = '<div class="p-topo"><div class="wrap"><h2>Portal Pereira</h2><span style="font-size:13px;opacity:.85">' + esc(u ? u.nome : P.usuario ? P.usuario.nome : '') + '</span><div class="sp"><span class="sujo" id="pSujo">' + (P.sujo ? 'Alterações não publicadas' : '') + '</span>' +
      (abaDePedidos() ? '' : '<button class="btn btn-ghost" type="button" data-p="descartar">Descartar</button><button class="btn" type="button" data-p="publicar"' + (P.publicando ? ' disabled' : '') + '>' + (P.publicando ? 'Publicando…' : 'Publicar alterações') + '</button>') + '<button class="btn btn-ghost" type="button" data-p="ver-site">Ver site</button>' + (window.PedidosPP && PedidosPP.servidor ? '<a class="btn" href="/gestao">Gestão de pedidos</a>' : '') + '<button class="btn btn-ghost" type="button" data-p="logout">Sair</button></div></div></div>' +
      '<div class="wrap"><div class="p-abas" role="tablist">' + abasVisiveis().map(([id, n]) => '<button type="button" role="tab" data-aba="' + id + '" aria-selected="' + (P.aba === id) + '">' + n + '</button>').join('') + '</div><div class="p-corpo" id="pCorpo">' + (abaDePedidos() ? '<div id="ppPainel"></div>' : htmlAba()) + '</div></div>';
    if (abaDePedidos()) { location.href = '/gestao'; return; }
    desenhaPreviaVisual();
  }
  // receita visual: o editor mostra o automático até a primeira mudança, que grava a receita no sabor
  function garanteVisual(i) {
    const s = D.sabores[i];
    if (!s.visual) { const a = analiseAuto(s); s.visual = { base: a.base, queijo: a.queijo, itens: a.itens.map((x) => ({ k: x.k, q: 1 })) }; }
    return s.visual;
  }
  function desenhaPreviaVisual() {
    const svg = $('#pVisPrev');
    if (svg && P.visual != null && D.sabores[P.visual]) desenharPizza(svg, { sabores: [D.sabores[P.visual].id], tamanho: 'grande', borda: 'sem' });
  }
  function htmlVisual(i) {
    const s = D.sabores[i];
    const v = s.visual || analiseAuto(s), b = 'sabores.' + i + '.visual';
    const opcoes = Object.keys(ING).sort((x, y) => ING[x].nome.localeCompare(ING[y].nome, 'pt'));
    return '<div class="p-card vis-ed"><div class="vis-prev"><svg id="pVisPrev" viewBox="-104 -104 208 208" aria-label="Prévia do desenho"></svg></div><div class="vis-campos"><h3>Desenho: ' + esc(s.nome) + ' <span class="vis-modo">' + (s.visual ? 'manual' : 'automático') + '</span></h3>' +
      '<p class="hint">' + (s.visual ? 'Este sabor usa a receita abaixo. "Voltar ao automático" faz o desenho seguir o texto de ingredientes de novo.' : 'Hoje o desenho segue o texto de ingredientes. Qualquer mudança aqui passa a valer só para o desenho, sem mudar o texto do cardápio.') + ' A quantidade aumenta ou diminui quantas peças aparecem.</p>' +
      '<div class="p-linha"><label>Base<select class="campo" data-bind="' + b + '.base">' + BASES.map(([id, n]) => '<option value="' + id + '"' + (v.base === id ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label><label style="flex-direction:row;display:flex;gap:8px;align-items:center">Mussarela ' + sw(b + '.queijo', v.queijo) + '</label></div>' +
      v.itens.map((it, j) => '<div class="p-linha vis-item"><select class="campo" data-bind="' + b + '.itens.' + j + '.k">' + opcoes.map((k) => '<option value="' + k + '"' + (it.k === k ? ' selected' : '') + '>' + esc(ING[k].nome) + '</option>').join('') + '</select><label class="vis-qtd">Qtd.<input type="range" min="0.3" max="2" step="0.1" data-num="1" data-bind="' + b + '.itens.' + j + '.q" value="' + (it.q || 1) + '"></label><button class="p-btn perigo" type="button" data-p="vis-del" data-i="' + i + '" data-j="' + j + '">Tirar</button></div>').join('') +
      (v.itens.length ? '' : '<p class="hint">Nenhum ingrediente por cima.</p>') +
      '<div class="p-linha"><button class="p-btn add" type="button" data-p="vis-add" data-i="' + i + '">+ Ingrediente</button>' + (s.visual ? '<button class="p-btn" type="button" data-p="vis-auto" data-i="' + i + '">Voltar ao automático</button>' : '') + '<button class="p-btn" type="button" data-p="vis-fechar">Fechar</button></div></div></div>';
  }
  const sw = (path, val, extra) => '<label class="switch"><input type="checkbox" data-bind="' + path + '"' + (val ? ' checked' : '') + (extra || '') + '><span></span></label>';
  const inp = (path, val, attrs) => '<input class="campo" data-bind="' + path + '" value="' + esc(val == null ? '' : val) + '" ' + (attrs || '') + '>';
  function htmlAba() {
    const a = P.aba;
    if (a === 'sabores') {
      const q = norm(P.busca);
      const lista = D.sabores.map((s, i) => [s, i]).filter(([s]) => (P.filtroCat === 'todas' || s.cat === P.filtroCat) && (!q || norm(s.nome + ' ' + s.ing).includes(q)));
      return (P.visual != null && D.sabores[P.visual] ? htmlVisual(P.visual) : '') + '<div class="p-card"><h3>Sabores (' + D.sabores.length + ')</h3><p class="hint">Preço vazio = tamanho indisponível. "Esgotado hoje" some do pedido, mas continua no cardápio. Foto é opcional: sem foto, o site desenha a pizza pelos ingredientes. O botão "Desenho" ajusta base e ingredientes do desenho de cada sabor.</p>' +
        '<div class="p-linha"><select class="campo" id="pFiltroCat"><option value="todas">Todas as categorias</option>' + D.categorias.map((c) => '<option value="' + c.id + '"' + (P.filtroCat === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('') + '</select><input class="campo" id="pBusca" placeholder="Buscar" value="' + esc(P.busca) + '"><button class="p-btn add" type="button" data-p="add-sabor">+ Novo sabor</button></div>' +
        '<div class="tabela-wrap"><table class="p-tab"><thead><tr><th>Foto</th><th>Nome</th><th>Categoria</th><th>Ingredientes</th><th>Broto R$</th><th>Grande R$</th><th>Novo</th><th>Esgotado</th><th>Ativo</th><th></th></tr></thead><tbody>' +
        lista.map(([s, i]) => '<tr><td><label style="cursor:pointer" title="Trocar foto">' + (s.foto ? '<img class="foto-mini" src="' + esc(s.foto) + '" alt="">' : '<span class="foto-mini" style="display:block">' + miniSVG({ sabores: [s.id], tamanho: 'grande', borda: 'sem' }) + '</span>') + '<input type="file" accept="image/*" data-foto="' + i + '" hidden></label></td>' +
          '<td>' + inp('sabores.' + i + '.nome', s.nome) + '</td><td><select class="campo" data-bind="sabores.' + i + '.cat">' + D.categorias.map((c) => '<option value="' + c.id + '"' + (s.cat === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('') + '</select></td>' +
          '<td style="min-width:260px">' + inp('sabores.' + i + '.ing', s.ing) + '</td><td>' + inp('sabores.' + i + '.b', s.b, 'type="number" step="0.5" min="0" class="campo preco" data-num="1"') + '</td><td>' + inp('sabores.' + i + '.g', s.g, 'type="number" step="0.5" min="0" data-num="1"') + '</td>' +
          '<td>' + sw('sabores.' + i + '.novo', s.novo) + '</td><td>' + sw('sabores.' + i + '.esgotado', s.esgotado) + '</td><td>' + sw('sabores.' + i + '.ativo', s.ativo !== false) + '</td>' +
          '<td class="acoes"><button class="p-btn" type="button" data-p="visual" data-i="' + i + '">' + (s.visual ? 'Desenho ✎' : 'Desenho') + '</button>' + (s.foto ? '<button class="p-btn" type="button" data-p="tira-foto" data-i="' + i + '">Sem foto</button>' : '') + '<button class="p-btn perigo" type="button" data-p="del" data-col="sabores" data-i="' + i + '">Remover</button></td></tr>').join('') +
        '</tbody></table></div></div>';
    }
    if (a === 'categorias') {
      return '<div class="p-card"><h3>Categorias</h3><p class="hint">A ordem aqui é a ordem do cardápio.</p>' + D.categorias.map((c, i) => '<div class="p-linha">' + inp('categorias.' + i + '.nome', c.nome) + '<span class="hint">' + D.sabores.filter((s) => s.cat === c.id).length + ' sabores</span><button class="p-btn" type="button" data-p="mover" data-col="categorias" data-i="' + i + '" data-d="-1">↑</button><button class="p-btn" type="button" data-p="mover" data-col="categorias" data-i="' + i + '" data-d="1">↓</button><button class="p-btn perigo" type="button" data-p="del-cat" data-i="' + i + '">Remover</button></div>').join('') + '<div><button class="p-btn add" type="button" data-p="add" data-col="categorias">+ Nova categoria</button></div></div>';
    }
    if (a === 'bordas') {
      return '<div class="p-card"><h3>Bordas</h3><p class="hint">A cor pinta a borda no desenho da pizza.</p>' + D.bordas.map((b, i) => '<div class="p-linha"><label>Nome' + inp('bordas.' + i + '.nome', b.nome) + '</label><label>Preço R$' + inp('bordas.' + i + '.preco', b.preco, 'type="number" step="0.5" min="0" data-num="1" style="width:110px"') + '</label>' + (b.id === 'sem' ? '' : '<label>Cor<input type="color" class="campo" data-bind="bordas.' + i + '.cor" value="' + esc(b.cor || '#F2D27A') + '" style="width:64px;padding:4px"></label><label>Ativa ' + sw('bordas.' + i + '.ativo', b.ativo !== false) + '</label><button class="p-btn perigo" type="button" data-p="del" data-col="bordas" data-i="' + i + '">Remover</button>') + '</div>').join('') + '<div><button class="p-btn add" type="button" data-p="add" data-col="bordas">+ Nova borda</button></div></div>';
    }
    if (a === 'massas') {
      return '<div class="p-card"><h3>Massas / fermentações</h3><p class="hint">Com uma massa só, o passo "Massa" não aparece para o cliente. Cadastre duas ou mais para ele escolher.</p>' + D.massas.map((m, i) => '<div class="p-linha"><label>Nome' + inp('massas.' + i + '.nome', m.nome) + '</label><label style="flex:1">Descrição' + inp('massas.' + i + '.desc', m.desc) + '</label><label>Acréscimo R$' + inp('massas.' + i + '.preco', m.preco, 'type="number" step="0.5" min="0" data-num="1" style="width:110px"') + '</label>' + (D.massas.length > 1 ? '<button class="p-btn perigo" type="button" data-p="del" data-col="massas" data-i="' + i + '">Remover</button>' : '') + '</div>').join('') + '<div><button class="p-btn add" type="button" data-p="add" data-col="massas">+ Nova massa</button></div></div>';
    }
    if (a === 'adicionais') {
      return '<div class="p-card"><h3>Acompanhamentos e bebidas</h3><p class="hint">No fechamento do pedido eles aparecem em "Combina com…": um toque põe no pedido e nada é obrigatório.</p><div class="tabela-wrap"><table class="p-tab"><thead><tr><th>Tipo</th><th>Grupo</th><th>Nome</th><th>Preço R$</th><th>Esgotado</th><th>Ativo</th><th></th></tr></thead><tbody>' +
        D.adicionais.map((x, i) => '<tr><td><select class="campo" data-bind="adicionais.' + i + '.tipo"><option value="acompanhamento"' + (x.tipo === 'acompanhamento' ? ' selected' : '') + '>Acompanhamento</option><option value="bebida"' + (x.tipo === 'bebida' ? ' selected' : '') + '>Bebida</option></select></td><td>' + inp('adicionais.' + i + '.grupo', x.grupo) + '</td><td>' + inp('adicionais.' + i + '.nome', x.nome) + '</td><td>' + inp('adicionais.' + i + '.preco', x.preco, 'type="number" step="0.5" min="0" data-num="1"') + '</td><td>' + sw('adicionais.' + i + '.esgotado', x.esgotado) + '</td><td>' + sw('adicionais.' + i + '.ativo', x.ativo !== false) + '</td><td class="acoes"><button class="p-btn perigo" type="button" data-p="del" data-col="adicionais" data-i="' + i + '">Remover</button></td></tr>').join('') +
        '</tbody></table></div><div><button class="p-btn add" type="button" data-p="add" data-col="adicionais">+ Novo item</button></div></div>';
    }
    if (a === 'promocoes') return htmlPromoEditor();
    if (a === 'entrega') {
      const e = D.entrega, c = D.config;
      return '<div class="p-card"><h3>Faixas de taxa</h3><p class="hint">A distância é a rota de carro até a pizzaria. Acima da última faixa o site não aceita entrega.</p>' + e.faixas.map((f, i) => '<div class="p-linha"><label>Até (km)' + inp('entrega.faixas.' + i + '.ateKm', f.ateKm, 'type="number" step="0.5" min="0" data-num="1" style="width:110px"') + '</label><label>Taxa R$' + inp('entrega.faixas.' + i + '.taxa', f.taxa, 'type="number" step="0.5" min="0" data-num="1" style="width:110px"') + '</label><button class="p-btn perigo" type="button" data-p="del" data-col="entrega.faixas" data-i="' + i + '">Remover</button></div>').join('') + '<div><button class="p-btn add" type="button" data-p="add" data-col="entrega.faixas">+ Nova faixa</button></div></div>' +
        '<div class="p-card"><h3>Endereço da pizzaria</h3><p class="hint">Ponto de partida do cálculo. Latitude e longitude são opcionais: se vazias, o site localiza pelo endereço.</p><div class="p-linha"><label style="flex:1;min-width:260px">Endereço' + inp('config.endereco', c.endereco) + '</label><label>Latitude' + inp('config.lojaLat', c.lojaLat, 'data-num="1" style="width:130px"') + '</label><label>Longitude' + inp('config.lojaLng', c.lojaLng, 'data-num="1" style="width:130px"') + '</label></div><div class="p-linha"><label>Tempo de entrega' + inp('config.tempoEntrega', c.tempoEntrega) + '</label><label>Tempo de retirada' + inp('config.tempoRetirada', c.tempoRetirada) + '</label></div></div>' +
        '<div class="p-card"><h3>Regiões de reserva</h3><p class="hint">Usadas só quando o cálculo automático falha (sem internet do serviço de mapas). O cliente escolhe a região e a taxa vem da distância cadastrada.</p>' + e.bairros.map((b, i) => '<div class="p-linha"><label style="flex:1;min-width:220px">Região / bairro' + inp('entrega.bairros.' + i + '.nome', b.nome) + '</label><label>Distância (km)' + inp('entrega.bairros.' + i + '.km', b.km, 'type="number" step="0.1" min="0" data-num="1" style="width:110px"') + '</label><button class="p-btn perigo" type="button" data-p="del" data-col="entrega.bairros" data-i="' + i + '">Remover</button></div>').join('') + '<div><button class="p-btn add" type="button" data-p="add" data-col="entrega.bairros">+ Nova região</button></div></div>';
    }
    if (a === 'horarios') {
      return '<div class="p-card"><h3>Horário de funcionamento</h3><p class="hint">Fora do horário o site mostra "Fechado" e não envia pedidos. Fechamento depois da meia-noite funciona (ex.: 18:00 às 01:00).</p><div class="p-linha"><label>Situação agora<select class="campo" data-bind="config.statusManual"><option value="auto"' + (D.config.statusManual === 'auto' ? ' selected' : '') + '>Seguir horário</option><option value="aberto"' + (D.config.statusManual === 'aberto' ? ' selected' : '') + '>Forçar aberto</option><option value="fechado"' + (D.config.statusManual === 'fechado' ? ' selected' : '') + '>Forçar fechado</option></select></label></div>' +
        [1, 2, 3, 4, 5, 6, 0].map((d) => { const i = D.horarios.findIndex((h) => h.dia === d); const h = D.horarios[i]; return '<div class="p-linha"><b style="width:90px">' + DIAS[d] + '</b>' + sw('horarios.' + i + '.aberto', h.aberto) + '<label>Abre<input type="time" class="campo" data-bind="horarios.' + i + '.abre" value="' + esc(h.abre) + '"></label><label>Fecha<input type="time" class="campo" data-bind="horarios.' + i + '.fecha" value="' + esc(h.fecha) + '"></label></div>'; }).join('') + '</div>';
    }
    if (a === 'config') {
      const c = D.config;
      return '<div class="p-card"><h3>Pedidos</h3><div class="p-linha"><label>WhatsApp que recebe os pedidos (com DDD)' + inp('config.whatsapp', c.whatsapp, 'inputmode="tel"') + '</label><label>Pedido mínimo R$' + inp('config.pedidoMinimo', c.pedidoMinimo, 'type="number" step="1" min="0" data-num="1" style="width:110px"') + '</label></div>' +
        '<div class="p-linha"><label>Sabores por pizza (broto)' + inp('config.maxSabores.broto', c.maxSabores.broto, 'type="number" min="1" max="2" data-num="1" style="width:90px"') + '</label><label>Sabores por pizza (grande)' + inp('config.maxSabores.grande', c.maxSabores.grande, 'type="number" min="1" max="2" data-num="1" style="width:90px"') + '</label><label>Fatias broto' + inp('config.fatias.broto', c.fatias.broto, 'type="number" min="2" max="16" data-num="1" style="width:90px"') + '</label><label>Fatias grande' + inp('config.fatias.grande', c.fatias.grande, 'type="number" min="2" max="16" data-num="1" style="width:90px"') + '</label></div>' +
        '<div class="p-linha"><label style="display:flex;gap:10px;align-items:center;flex-direction:row">' + sw('config.modoTeste', c.modoTeste) + ' Modo teste: aceitar pedidos fora do horário (desligue ao colocar no ar)</label></div></div>' +
        '<div class="p-card"><h3>Contato e marca</h3><div class="p-linha"><label>Telefone fixo' + inp('config.telefoneFixo', c.telefoneFixo) + '</label><label>Instagram (sem @)' + inp('config.instagram', c.instagram) + '</label><label>Fundadora' + inp('config.fundadora', c.fundadora) + '</label><label>CEO' + inp('config.ceo', c.ceo) + '</label></div>' +
        '<div class="p-linha">' + c.tamanhos.map((t, i) => '<label>Descrição ' + esc(t.nome) + inp('config.tamanhos.' + i + '.desc', t.desc) + '</label>').join('') + '</div></div>' +
        '<div class="p-card"><h3>Backup</h3><p class="hint">Copia todos os dados (cardápio, promoções, configurações) em JSON. Serve para levar ao servidor próprio.</p><div><button class="p-btn" type="button" data-p="copiar-json">Copiar JSON</button></div></div>';
    }
    if (a === 'usuarios' && !Array.isArray(D.usuarios)) return '<div class="p-card"><h3>Usuários da equipe</h3><p class="hint">No servidor, os usuários e as senhas ficam guardados no próprio servidor, fora desta página. Crie, troque a senha ou tire o acesso em <b>Gestão → Configurações → Equipe</b>.</p><div><a class="p-btn" href="/gestao#/configuracoes/equipe">Abrir a Equipe na gestão</a></div></div>'; if (a === 'usuarios') {
      return '<div class="p-card"><h3>Usuários da equipe</h3><p class="hint">Só quem tem a flag <b>Admin</b> entra no portal. As senhas ficam guardadas com hash. No protótipo, quem publica de fato as alterações precisa também ser editor deste artifact no claude.ai; no servidor próprio isso vira login completo.</p>' +
        D.usuarios.map((u, i) => '<div class="p-linha"><label>Nome' + inp('usuarios.' + i + '.nome', u.nome) + '</label><label>Usuário' + inp('usuarios.' + i + '.login', u.login, 'autocomplete="off"') + '</label><label style="flex-direction:row;display:flex;gap:8px;align-items:center">Admin ' + sw('usuarios.' + i + '.admin', u.admin, u.id === P.logado ? ' disabled' : '') + '</label><label>Nova senha<input class="campo" type="password" data-senha="' + i + '" autocomplete="new-password" placeholder="' + (u.hash ? 'manter atual' : 'definir') + '"></label><button class="p-btn" type="button" data-p="salva-senha" data-i="' + i + '">Salvar senha</button>' + (u.id === P.logado ? '' : '<button class="p-btn perigo" type="button" data-p="del" data-col="usuarios" data-i="' + i + '">Remover</button>') + '</div>').join('') +
        '<div><button class="p-btn add" type="button" data-p="add" data-col="usuarios">+ Novo usuário</button></div></div>';
    }
    return '';
  }
  function htmlPromoEditor() {
    const tipos = [['preco_fixo', 'Preço fixo (combo)'], ['desconto_pct', 'Desconto em %'], ['desconto_valor', 'Desconto em R$'], ['brinde', 'Brinde (item grátis)'], ['frete_gratis', 'Frete grátis'], ['borda_gratis', 'Borda grátis']];
    return '<div class="p-card"><h3>Promoções</h3><p class="hint">Cada promoção tem 4 partes: <b>quando vale</b>, <b>o que o pedido precisa ter</b>, <b>o que o cliente ganha</b> e <b>regras</b>. O site aplica sozinho a melhor combinação para o cliente e mostra no carrinho quanto falta para ganhar.</p><div><button class="p-btn add" type="button" data-p="add-promo">+ Nova promoção</button></div></div>' +
      D.promocoes.map((p, i) => {
        const b = 'promocoes.' + i;
        const slots = p.condicao.slots.map((sl, j) => {
          const sb = b + '.condicao.slots.' + j;
          return '<div class="slot"><div class="p-linha"><label>Qtd' + inp(sb + '.qtd', sl.qtd, 'type="number" min="1" data-num="1" style="width:70px"') + '</label><label>Tipo<select class="campo" data-bind="' + sb + '.tipo"><option value="pizza"' + (sl.tipo === 'pizza' ? ' selected' : '') + '>Pizza</option><option value="item"' + (sl.tipo === 'item' ? ' selected' : '') + '>Bebida/acompanhamento</option></select></label>' +
            (sl.tipo === 'pizza' ? '<label>Tamanho<select class="campo" data-bind="' + sb + '.tamanho"><option value="">Qualquer</option>' + D.config.tamanhos.map((t) => '<option value="' + t.id + '"' + (sl.tamanho === t.id ? ' selected' : '') + '>' + esc(t.nome) + '</option>').join('') + '</select></label>' : '') +
            '<button class="p-btn perigo" type="button" data-p="del" data-col="' + b + '.condicao.slots" data-i="' + j + '">Tirar</button></div>' +
            (sl.tipo === 'pizza'
              ? '<span class="hint" style="font-size:12px">Categorias aceitas (vazio = todas)</span><div class="multi">' + D.categorias.map((c) => '<label><input type="checkbox" data-lista="' + sb + '.categorias" value="' + c.id + '"' + (sl.categorias.includes(c.id) ? ' checked' : '') + '>' + esc(c.nome) + '</label>').join('') + '</div><span class="hint" style="font-size:12px">Ou sabores específicos</span><div class="multi">' + D.sabores.map((s) => '<label><input type="checkbox" data-lista="' + sb + '.sabores" value="' + s.id + '"' + (sl.sabores.includes(s.id) ? ' checked' : '') + '>' + esc(s.nome) + '</label>').join('') + '</div>'
              : '<span class="hint" style="font-size:12px">Itens aceitos (vazio = qualquer)</span><div class="multi">' + D.adicionais.map((x) => '<label><input type="checkbox" data-lista="' + sb + '.itens" value="' + x.id + '"' + (sl.itens.includes(x.id) ? ' checked' : '') + '>' + esc(x.nome) + '</label>').join('') + '</div>') + '</div>';
        }).join('');
        return '<div class="p-card promo-ed"><div class="p-linha"><label style="flex:1;min-width:220px">Nome' + inp(b + '.nome', p.nome) + '</label><label style="flex-direction:row;display:flex;gap:8px;align-items:center">Ativa ' + sw(b + '.ativa', p.ativa) + '</label><button class="p-btn perigo" type="button" data-p="del" data-col="promocoes" data-i="' + i + '">Remover</button></div><label class="campo-rot">Descrição para o cliente' + inp(b + '.descricao', p.descricao) + '</label>' +
          '<div class="blocos"><div class="bloco"><h4>1 · Quando vale</h4><div class="dias">' + DIAS_C.map((dn, d) => '<label><input type="checkbox" data-lista="' + b + '.quando.dias" data-numval="1" value="' + d + '"' + (p.quando.dias.includes(d) ? ' checked' : '') + '><span>' + dn + '</span></label>').join('') + '</div><span class="hint" style="font-size:12px">Nenhum dia marcado = todos os dias</span>' +
          '<div class="p-linha"><label>Das<input type="time" class="campo" data-bind="' + b + '.quando.horaIni" value="' + esc(p.quando.horaIni) + '"></label><label>Até<input type="time" class="campo" data-bind="' + b + '.quando.horaFim" value="' + esc(p.quando.horaFim) + '"></label></div>' +
          '<div class="p-linha"><label>De<input type="date" class="campo" data-bind="' + b + '.quando.dataIni" value="' + esc(p.quando.dataIni) + '"></label><label>Até<input type="date" class="campo" data-bind="' + b + '.quando.dataFim" value="' + esc(p.quando.dataFim) + '"></label></div>' +
          '<div class="p-linha"><label>Canal<select class="campo" data-bind="' + b + '.quando.canal"><option value="todos"' + (p.quando.canal === 'todos' ? ' selected' : '') + '>Entrega e retirada</option><option value="entrega"' + (p.quando.canal === 'entrega' ? ' selected' : '') + '>Só entrega</option><option value="retirada"' + (p.quando.canal === 'retirada' ? ' selected' : '') + '>Só retirada</option></select></label><label>Cupom (opcional)' + inp(b + '.quando.cupom', p.quando.cupom, 'style="width:140px"') + '</label></div></div>' +
          '<div class="bloco"><h4>2 · O pedido precisa ter</h4><select class="campo" data-bind="' + b + '.condicao.tipo"><option value="itens"' + (p.condicao.tipo === 'itens' ? ' selected' : '') + '>Itens específicos</option><option value="valor"' + (p.condicao.tipo === 'valor' ? ' selected' : '') + '>Valor mínimo</option></select>' +
          (p.condicao.tipo === 'valor' ? '<label class="campo-rot">Valor mínimo R$' + inp(b + '.condicao.valorMin', p.condicao.valorMin, 'type="number" min="0" step="1" data-num="1"') + '</label>' : slots + '<div><button class="p-btn add" type="button" data-p="add-slot" data-i="' + i + '">+ Item na condição</button></div>') + '</div>' +
          '<div class="bloco"><h4>3 · O cliente ganha</h4><select class="campo" data-bind="' + b + '.recompensa.tipo">' + tipos.map(([v, n]) => '<option value="' + v + '"' + (p.recompensa.tipo === v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>' +
          (['preco_fixo', 'desconto_pct', 'desconto_valor'].includes(p.recompensa.tipo) ? '<label class="campo-rot">' + (p.recompensa.tipo === 'desconto_pct' ? 'Percentual' : 'Valor R$') + inp(b + '.recompensa.valor', p.recompensa.valor, 'type="number" min="0" step="0.5" data-num="1"') + '</label>' : '') +
          (p.recompensa.tipo === 'brinde' ? '<label class="campo-rot">Item de brinde<select class="campo" data-bind="' + b + '.recompensa.itemId">' + D.adicionais.map((x) => '<option value="' + x.id + '"' + (p.recompensa.itemId === x.id ? ' selected' : '') + '>' + esc(x.nome) + '</option>').join('') + '</select></label>' : '') + '</div>' +
          '<div class="bloco"><h4>4 · Regras</h4><label style="display:flex;gap:8px;align-items:center">' + sw(b + '.regras.acumula', p.regras.acumula) + ' Acumula com outras promoções</label><div class="p-linha"><label>Prioridade (1 = primeiro)' + inp(b + '.regras.prioridade', p.regras.prioridade, 'type="number" min="1" data-num="1" style="width:90px"') + '</label><label>Máx. por pedido' + inp(b + '.regras.maxPorPedido', p.regras.maxPorPedido, 'type="number" min="1" data-num="1" style="width:90px"') + '</label></div></div></div></div>';
      }).join('');
  }
  function caminho(path) {
    const ks = path.split('.');
    let o = D;
    for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
    return [o, ks[ks.length - 1]];
  }
  function novoItem(col) {
    const n = Date.now().toString(36);
    if (col === 'categorias') return { id: 'cat-' + n, nome: 'Nova categoria' };
    if (col === 'bordas') return { id: 'borda-' + n, nome: 'Nova borda', preco: 0, cor: '#F2D27A' };
    if (col === 'massas') return { id: 'massa-' + n, nome: 'Nova massa', desc: '', preco: 0 };
    if (col === 'adicionais') return { id: 'item-' + n, tipo: 'bebida', grupo: 'Refrigerantes', nome: 'Novo item', preco: 0 };
    if (col === 'entrega.faixas') return { ateKm: maxKm() + 5, taxa: 0 };
    if (col === 'entrega.bairros') return { nome: 'Nova região', km: 1 };
    if (col === 'usuarios') return { id: 'u-' + n, nome: 'Funcionário', login: 'usuario' + D.usuarios.length, admin: false, salt: '', hash: '' };
    return null;
  }
  async function publicar() {
    let art = null;
    try { art = window.claude && window.claude.use ? await window.claude.use('artifact') : null; } catch (e) { art = null; }
    if (!art) { toast('Publicar só funciona no link do claude.ai, para editores. Use Configurações → Copiar JSON.'); return; }
    P.publicando = true; renderPortal();
    D.versao = (D.versao || 0) + 1;
    try {
      await art.publish(gerarDocumento());
      P.sujo = false; toast('Publicado! Todos os visitantes já veem a nova versão.');
    } catch (e) {
      const c = e && (e.code || e.message);
      toast(c === 'conflict' ? 'Outra pessoa publicou antes. A página vai recarregar com a versão dela.' : c === 'not_writer' || c === 'not_granted' ? 'Sua conta não tem permissão de edição neste artifact.' : 'Não deu para publicar: ' + c);
    }
    P.publicando = false; renderPortal();
  }
  function gerarDocumento() {
    const json = JSON.stringify(D).replace(/</g, '\\u003c');
    const body = BODY_SRC.replace(/(<script type="application\/json" id="pp-data">)[\s\S]*?(<\/script>)/, (m, a, b) => a + json + b);
    return '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>' + HEAD_STYLE + '</style></head><body>' + body + '</body></html>';
  }
  function bindPortal() {
    $('#abrirPortal').addEventListener('click', abrirPortal);
    const box = $('#portal');
    box.addEventListener('submit', async (e) => {
      if (e.target.id !== 'pLogin') return;
      e.preventDefault();
      const login = $('#pUser').value.trim().toLowerCase(), pass = $('#pPass').value;
      if (window.PedidosPP && (await PedidosPP.pronto)) {
        try {
          const r = await PedidosPP.entrar(login, pass);
          if (!r.usuario.admin) { location.href = '/gestao'; return; }
          P.logado = r.usuario.id; P.usuario = r.usuario; P.aba = ABAS[0][0];
          store.sset('sessao', r.usuario.id); renderPortal();
        } catch (er) { $('#pErro').textContent = er.status === 401 ? 'Usuário ou senha incorretos.' : er.message; }
        return;
      }
      const u = (D.usuarios || []).find((x) => x.login.toLowerCase() === login);
      let ok = false;
      try { ok = !!(u && u.hash && (await sha256(u.salt + pass)) === u.hash); } catch (er) { ok = false; }
      if (!ok) { $('#pErro').textContent = 'Usuário ou senha incorretos.'; return; }
      if (!u.admin) { $('#pErro').textContent = 'Seu usuário não tem acesso de administrador.'; return; }
      P.logado = u.id; store.sset('sessao', u.id); renderPortal();
    });
    box.addEventListener('click', async (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.aba) { P.aba = t.dataset.aba; renderPortal(); return; }
      const acao = t.dataset.p;
      if (!acao) return;
      const i = +t.dataset.i;
      if (acao === 'sair-portal') { $('#portal').hidden = true; document.documentElement.style.overflow = ''; }
      else if (acao === 'ver-site') fecharPortal();
      else if (acao === 'logout') { if (P.sujo) { toast('Publique ou descarte as alterações antes de sair.'); return; } if (window.PedidosPP) PedidosPP.sair(); P.logado = null; P.usuario = null; store.sset('sessao', null); renderPortal(); }
      else if (acao === 'descartar') { P.sujo = false; location.reload(); }
      else if (acao === 'publicar') publicar();
      else if (acao === 'copiar-json') {
        const txt = JSON.stringify(D, null, 2);
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast('JSON copiado.'), () => toast('Não foi possível copiar neste navegador.'));
      } else if (acao === 'add-sabor') {
        const cat0 = P.filtroCat !== 'todas' ? P.filtroCat : D.categorias[0].id;
        D.sabores.unshift({ id: 'sabor-' + Date.now().toString(36), nome: 'Novo sabor', cat: cat0, ing: '', g: null, b: null });
        marcaSujo(); renderPortal();
      } else if (acao === 'add') {
        const col = t.dataset.col; const [o, k] = caminho(col); o[k].push(novoItem(col)); marcaSujo(); renderPortal();
      } else if (acao === 'del') {
        const col = t.dataset.col; const [o, k] = caminho(col);
        if (t.dataset.confirma !== '1') { t.dataset.confirma = '1'; t.textContent = 'Confirmar?'; setTimeout(() => { if (t.isConnected) { t.dataset.confirma = ''; t.textContent = 'Remover'; } }, 3000); return; }
        o[k].splice(i, 1); if (col === 'sabores') P.visual = null; marcaSujo(); renderPortal();
      } else if (acao === 'del-cat') {
        const c = D.categorias[i];
        if (D.sabores.some((s) => s.cat === c.id)) { toast('Mova ou remova os sabores desta categoria primeiro.'); return; }
        D.categorias.splice(i, 1); marcaSujo(); renderPortal();
      } else if (acao === 'mover') {
        const [o, k] = caminho(t.dataset.col); const arr = o[k]; const j = i + +t.dataset.d;
        if (j < 0 || j >= arr.length) return;
        [arr[i], arr[j]] = [arr[j], arr[i]]; marcaSujo(); renderPortal();
      } else if (acao === 'visual') { P.visual = i; renderPortal(); $('#portal').scrollTo({ top: 0, behavior: 'smooth' }); }
      else if (acao === 'vis-fechar') { P.visual = null; renderPortal(); }
      else if (acao === 'vis-add') { garanteVisual(i).itens.push({ k: 'oregano', q: 1 }); marcaSujo(); renderPortal(); }
      else if (acao === 'vis-del') { garanteVisual(i).itens.splice(+t.dataset.j, 1); marcaSujo(); renderPortal(); }
      else if (acao === 'vis-auto') { delete D.sabores[i].visual; marcaSujo(); renderPortal(); }
      else if (acao === 'tira-foto') { delete D.sabores[i].foto; delete D.sabores[i].fotoId; marcaSujo(); renderPortal(); }
      else if (acao === 'add-promo') {
        D.promocoes.unshift({ id: 'promo-' + Date.now().toString(36), nome: 'Nova promoção', descricao: '', ativa: false, quando: { dias: [], horaIni: '', horaFim: '', dataIni: '', dataFim: '', canal: 'todos', cupom: '' }, condicao: { tipo: 'itens', valorMin: 0, slots: [{ qtd: 1, tipo: 'pizza', tamanho: 'grande', categorias: [], sabores: [], itens: [], padrao: [] }] }, recompensa: { tipo: 'desconto_pct', valor: 10, itemId: '' }, regras: { acumula: false, prioridade: 5, maxPorPedido: 1 } });
        marcaSujo(); renderPortal();
      } else if (acao === 'add-slot') {
        D.promocoes[i].condicao.slots.push({ qtd: 1, tipo: 'item', tamanho: '', categorias: [], sabores: [], itens: [], padrao: [] }); marcaSujo(); renderPortal();
      } else if (acao === 'salva-senha') {
        const campo = $('[data-senha="' + i + '"]', box);
        const s = campo.value;
        if (s.length < 6) { toast('A senha precisa de pelo menos 6 caracteres.'); return; }
        const salt = Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, '0')).join('');
        D.usuarios[i].salt = salt; D.usuarios[i].hash = await sha256(salt + s);
        campo.value = ''; marcaSujo(); toast('Senha definida. Publique para valer.');
      }
    });
    const aplica = (e, rerender) => {
      const t = e.target;
      if (t.id === 'pBusca') { P.busca = t.value; const pos = t.selectionStart; renderPortal(); const nb = $('#pBusca'); nb.focus(); nb.setSelectionRange(pos, pos); return; }
      if (t.id === 'pFiltroCat') { P.filtroCat = t.value; renderPortal(); return; }
      if (t.dataset.lista) {
        const [o, k] = caminho(t.dataset.lista);
        const v = t.dataset.numval ? +t.value : t.value;
        o[k] = t.checked ? o[k].concat([v]) : o[k].filter((x) => x !== v);
        if (o.padrao) o.padrao = [];
        marcaSujo(); return;
      }
      if (!t.dataset.bind) return;
      const mv = t.dataset.bind.match(/^sabores\.(\d+)\.visual\./);
      if (mv) garanteVisual(+mv[1]);
      const [o, k] = caminho(t.dataset.bind);
      let v = t.type === 'checkbox' ? t.checked : t.value;
      if (t.dataset.num) v = t.value === '' ? null : +t.value;
      o[k] = v;
      if (k === 'tipo' && o.padrao) o.padrao = [];
      marcaSujo();
      if (mv) { desenhaPreviaVisual(); const m = $('.vis-modo'); if (m) m.textContent = 'manual'; }
      if (rerender && t.tagName === 'SELECT') renderPortal();
    };
    box.addEventListener('change', async (e) => {
      if (e.target.dataset.foto != null) {
        const i = +e.target.dataset.foto, f = e.target.files[0];
        if (!f) return;
        let assets = null;
        try { assets = window.claude && window.claude.use ? await window.claude.use('assets') : null; } catch (er) { assets = null; }
        if (!assets) { toast('Upload de foto disponível só no link do claude.ai, para editores.'); return; }
        try {
          toast('Enviando foto…');
          const r = await assets.upload(f);
          D.sabores[i].foto = r.url; D.sabores[i].fotoId = r.id;
          marcaSujo(); renderPortal(); toast('Foto enviada. Publique para valer.');
        } catch (er) { toast('Não deu para enviar a foto: ' + (er.code || er.message)); }
        return;
      }
      if (e.target.dataset.bind && e.target.type !== 'checkbox' && e.target.tagName !== 'SELECT') return;
      aplica(e, true);
    });
    box.addEventListener('input', (e) => {
      if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT') return;
      if (e.target.id === 'pBusca' || e.target.dataset.bind) aplica(e, false);
    });
  }

  /* ================= inicialização =================
     1) Antes da primeira pintura, só o que aparece de cara: marca e textos da empresa, horário, a pizza do topo e o
        botão do pedido (mais os ouvintes, que custam nada). Título, frase e botões do topo já vêm na página.
     2) Depois da pintura, em pedaços curtos (cedendo a vez entre eles): montador, promoções, cardápio (com as
        miniaturas sob demanda), entrega, perguntas, os efeitos de rolagem (ScrollTrigger) e, no tempo ocioso, o resto
        das miniaturas. */
  function init() {
    aplicaMarca();
    renderStatus(); setInterval(renderStatus, 60000);
    heroPrimeira();
    renderTextos();
    M.massa = D.massas[0].id;
    renderFab();
    bindMontador(); bindCardapio(); bindGaveta(); bindFAQ(); bindPortal();
    zapNaoAtrapalha();
    $('#pista').addEventListener('click', (e) => { const b = e.target.closest('[data-combo]'); if (b) addCombo(b.dataset.combo); });
    $('#consulta').addEventListener('submit', consultaRapida);
    $('#cCep').addEventListener('input', (e) => { let v = e.target.value.replace(/\D/g, '').slice(0, 8); if (v.length > 5) v = v.slice(0, 5) + '-' + v.slice(5); e.target.value = v; });
    CELULAR.addEventListener('change', () => { if (!CELULAR.matches && !$('#flutuantes').childElementCount) heroFlutuantes(); ajustaHeroResponsivo(); });
    document.addEventListener('visibilitychange', sincronizaHeroMotion);
    // "Pedir de novo" vindo do histórico da conta (conta.js): itens no mesmo formato que o checkout manda ao servidor
    document.addEventListener('pp:pedir-de-novo', (e) => {
      const d = (e && e.detail) || {};
      const itens = Array.isArray(d.itens) ? d.itens : [];
      if (!itens.length) return;
      // a conta pode ter chamado pedirDeNovo direto um instante antes, com os mesmos itens: não põe duas vezes
      if (ultimoRepetido && Date.now() - ultimoRepetido.em < 2500 && ultimoRepetido.chave === JSON.stringify(itens)) return;
      const r = pedirDeNovo(Object.assign({}, d, { itens }));
      if (!r.n) { toast('Os itens desse pedido não estão disponíveis hoje.'); return; }
      if (montAberto()) fecharMontador(true);
      renderEtapa(0);
      abrirPedidoRepetido(r);
    });
    if (MESA) {
      // mesa: sem acompanhamento, conta do cliente nem balcão; a barra da mesa e as folhas ficam com o mesa.js
      // a gaveta só se redesenha quando muda o que pode ou não ser enviado (não atrapalha quem está digitando)
      let bloqueioVisto = '';
      const aoMudar = () => {
        renderFab();
        const b = String(MESA.bloqueio()) + MESA.podeAdicionar();
        if (b === bloqueioVisto) return;
        bloqueioVisto = b;
        if ($('#gaveta').classList.contains('aberto') && !CK.enviado) renderGaveta();
      };
      MESA.iniciar({ toast, LOGOS, nomeLoja, rodizio: true, esvaziar: esvaziaMesa, aoMudar });
    } else if (window.PedidosPP) {
      PedidosPP.iniciar({ D: () => D, LOGOS, miniSVG, anima, toast });
      if (window.ExtrasPP) ExtrasPP.iniciar({ D: () => D, render: () => { if ($('#gaveta').classList.contains('aberto') && !CK.enviado) renderGaveta(); }, podePedir, get balcao() { return !!BALCAO; }, mesa: false, toast,
        ck: () => CK, carrinho: () => ({ itens: CART.map((l) => ({ qtd: l.qtd, nome: l.tipo === 'pizza' ? 'Pizza ' + nomeTam(l.tamanho) + ' · ' + descPizza(l) : (adicional(l.itemId) || { nome: 'Item' }).nome })), total: totais().total }) }); // agendado, avaliações e fidelidade (extras.js)
      const balcaoHash = async () => {
        if (location.hash !== '#balcao') return;
        history.replaceState(null, '', location.pathname + location.search);
        if (!(await PedidosPP.pronto)) return;
        if (!(await PedidosPP.sessao())) { location.href = '/gestao'; return; }
        iniciaBalcao();
      };
      balcaoHash();
      window.addEventListener('hashchange', balcaoHash);
      const acompanhaHash = () => { const m = location.hash.match(/^#acompanhar\/([A-Za-z0-9]{16,40})$/); if (m) PedidosPP.acompanhar(m[1]); else PedidosPP.fecharAcompanhamento(); };
      PedidosPP.pronto.then(acompanhaHash);
      window.addEventListener('hashchange', acompanhaHash);
      $('#balcaoSair').addEventListener('click', () => saiBalcao(true));
      if (window.ContaPP) ContaPP.iniciar({ D: () => D, LOGOS, miniSVG, anima, toast, temSabor: (id) => !!sabor(id), pedirDeNovo, abrirPedido: abrirPedidoRepetido, abrirMontador: () => abrirMontador(), aoEntrar: contaEntrou, aoSair: () => { if ($('#gaveta').classList.contains('aberto')) renderGaveta(); } });
    }
    setInterval(() => { if (!document.hidden) atualizaCardapio(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) atualizaCardapio(); });
    // 2) depois da primeira pintura
    proximoQuadro(() => emPedacos([
      () => { renderEtapa(0); atualizaPalco(null); },
      () => { if (location.hash === '#montar' && !CELULAR.matches) rolaAte($('#montGrid'), { behavior: 'auto' }); },
      () => { heroFlutuantes(); heroIntro(); if (anima) heroCiclo(); },
      renderPromos,
      renderCardCats,
      renderCardapio,
      entregaSobDemanda,
      renderFAQ,
      efeitos,
      promoInterativo,
      initForninho,
      () => { if (location.hash === '#portal') abrirPortal(); },
      () => {
        rolagemPronta = true;
        refrescaRolagem();
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { poeIndicador($('#cardCats'), false); poeIndicador($('#etapa .cats'), false); refrescaRolagem(); });
        preparaThumbs();
      }
    ]));
    window.addEventListener('load', () => refrescaRolagem());
  }
  init();
})();
