/* Página do produto: molduras com o site de verdade (iframes das empresas vitrine), os 20 templates (no computador, o
   palco fica parado e a rolagem passa pelas famílias; no celular, troca pelo toque e pelo passeio), a arte desenhada
   que se monta com a rolagem, "uma noite na loja" na gestão (a rolagem é o relógio), o pedido andando no celular do
   cliente e no do entregador, o rodízio passando nas mesas e o contato. Movimento só com transform, opacity e
   clip-path; com "reduzir movimento", nada anda sozinho e as seções ficam paradas num estado que explica tudo. */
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
  // o servidor sempre manda um número (o do portal ou o comercial padrão); sem número, os botões levam ao formulário
  const nomeProduto = P.nome || '';
  const zapUrl = (texto) => (P.whatsapp ? 'https://wa.me/' + P.whatsapp + '?text=' + encodeURIComponent(texto) : '');
  const msgPadrao = 'Olá! Vi a página' + (nomeProduto ? ' do ' + nomeProduto : '') + ' e quero saber mais para a minha loja.';
  $$('[data-zap]').forEach((a) => {
    const u = zapUrl(msgPadrao);
    if (u) { a.href = u; a.target = '_blank'; a.rel = 'noopener'; }
    else if (a.classList.contains('topo-zap') || a.classList.contains('barra-zap')) a.hidden = true; // só ícone: sem número, some
    else { a.href = '#contato'; const t = a.querySelector('span') || a; t.textContent = 'Fale com a gente'; }
  });
  if (P.email) {
    const m = $('#contatoEmail'); m.href = 'mailto:' + P.email; m.textContent = P.email; $('#contatoEmailAlt').hidden = false;
    const r = $('#rodapeEmail'); r.parentNode.hidden = false; r.href = 'mailto:' + P.email; r.textContent = P.email;
  }
  const entPl = (P.planos || []).filter((p) => p.recursos && p.recursos.appEntregador).map((p) => p.nome);
  if (entPl.length) $('#entPlanos').textContent = 'No' + (entPl.length > 1 ? 's planos ' : ' plano ') + entPl.join(' e ') + '.';

  /* ======================= medição (portal → Resultados): só contadores, sem cookie e sem nada de quem visitou ======================= */
  // Cada coisa conta uma vez por visita (por aba): a lista do que já foi contado fica no sessionStorage, que não sai do
  // aparelho. O servidor só soma 1 no contador do dia de cada nome (vitrine.js, recebeEvento). ?medir=0 tira este
  // aparelho da conta (a equipe não infla os números) e ?medir=1 devolve; navegador automatizado não conta.
  const mede = (function () {
    let fora = !!navigator.webdriver || !(navigator.sendBeacon || window.fetch);
    try {
      const q = new URLSearchParams(location.search).get('medir');
      if (q === '0') localStorage.setItem('forni-nao-medir', '1');
      else if (q === '1') localStorage.removeItem('forni-nao-medir');
      if (localStorage.getItem('forni-nao-medir')) fora = true;
    } catch (e) { /* sem armazenamento: mede assim mesmo */ }
    if (fora) return () => {};
    let ja;
    try { ja = new Set(JSON.parse(sessionStorage.getItem('forni-medido') || '[]')); } catch (e) { ja = new Set(); }
    let fila = [], timer = 0;
    const envia = () => {
      clearTimeout(timer); timer = 0;
      if (!fila.length) return;
      const corpo = JSON.stringify({ e: fila });
      fila = [];
      let foi = false;
      try { foi = !!navigator.sendBeacon && navigator.sendBeacon('/api/produto/evento', corpo); } catch (e) { foi = false; }
      if (!foi && window.fetch) fetch('/api/produto/evento', { method: 'POST', body: corpo, keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
    };
    // junta o que acontece em alguns segundos num envio só; saindo da página (ou indo para o WhatsApp), manda na hora
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') envia(); });
    window.addEventListener('pagehide', envia);
    return (k) => {
      if (ja.has(k)) return;
      ja.add(k);
      try { sessionStorage.setItem('forni-medido', JSON.stringify(Array.from(ja))); } catch (e) { /* conta só nesta página */ }
      fila.push(k);
      if (!timer) timer = setTimeout(envia, k === 'visita' ? 1500 : 4000);
    };
  })();
  // de onde veio: o utm_source do link ou o site que mandou para cá (sem o "www.", "m.", "l." dos redirecionadores)
  const origemCurta = () => {
    let u = '';
    try { u = (new URLSearchParams(location.search).get('utm_source') || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').replace(/^[^a-z0-9]+/, '').slice(0, 40); } catch (e) { u = ''; }
    if (u) return u;
    let h = '';
    try { h = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : ''; } catch (e) { h = ''; }
    if (!h || h === location.hostname) return 'direto';
    return h.replace(/^(?:www|m|l|lm|mobile|out)\./, '').replace(/[^a-z0-9._-]/g, '').replace(/^[^a-z0-9]+/, '').slice(0, 40) || 'direto';
  };
  mede('visita');
  mede(CEL.matches ? 'cel' : 'pc');
  mede('origem:' + origemCurta());
  // o que a pessoa mexeu (usou:<seção>), os botões que importam (clique:<data-mede>) e o formulário (form:)
  const USO = new Set(['inicio', 'templates', 'experimente', 'desenho', 'gestao', 'entrega', 'salao', 'duvidas']);
  const secaoDe = (el) => { const sc = el && el.closest ? el.closest('section[id]') : null; return sc ? sc.id : ''; };
  document.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    const a = alvo.closest('[data-mede]');
    if (a) mede('clique:' + a.dataset.mede);
    if (alvo.closest('button, summary, input, label, [role="button"], [role="tab"]')) { const sc = secaoDe(alvo); if (USO.has(sc)) mede('usou:' + sc); }
  }, true);
  document.addEventListener('input', (e) => {
    if (secaoDe(e.target) === 'comissao') mede('usou:comissao');
    else if (e.target.form && e.target.form.id === 'fContato' && e.target.name !== 'site') mede('form:comecou');
  }, true);
  // mexer num site de verdade dentro da moldura (o clique fica no iframe): a página perde o foco para ele
  window.addEventListener('blur', () => setTimeout(() => { const fr = document.activeElement; if (fr && fr.tagName === 'IFRAME') { const sc = secaoDe(fr); if (USO.has(sc)) mede('usou:' + sc); } }, 0));
  // as seções que passaram pelo meio da tela
  if ('IntersectionObserver' in window) {
    const ioViu = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { mede('viu:' + x.target.id); ioViu.unobserve(x.target); } }), { rootMargin: '-45% 0px -45% 0px' });
    ['comissao', 'templates', 'experimente', 'desenho', 'gestao', 'entrega', 'salao', 'planos', 'duvidas', 'contato'].forEach((id) => { const el = document.getElementById(id); if (el) ioViu.observe(el); });
  }
  // número que conta até o valor (cancela a contagem anterior: a régua muda o valor várias vezes por segundo)
  function contaAte(el, ate, fmt, dur) {
    cancelAnimationFrame(el._raf);
    const de = el._v == null ? ate : el._v;
    el._v = ate;
    if (REDUZ || !dur || Math.abs(ate - de) < 0.5) { el.textContent = fmt(ate); return; }
    const t0 = performance.now();
    const passo = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(de + (ate - de) * e);
      if (k < 1) el._raf = requestAnimationFrame(passo);
    };
    el._raf = requestAnimationFrame(passo);
  }
  const pct = (v) => String(Math.round(v * 10) / 10).replace('.', ',') + '%';

  /* ======================= a conta da comissão ======================= */
  // A pergunta útil não é "quanto a loja paga ao app", e sim quanto precisa sair do app para a mensalidade se pagar
  // (o ponto de empate) e o que sobra se 10, 20 ou 30% das vendas do app passarem para o site. A economia de cada real
  // que sai do app é a comissão mais a parte dos cupons que a loja banca. Compara com o plano recomendado (se tiver
  // preço) ou com o primeiro plano com preço; sem preço no portal, mostra só o que vai embora.
  const CONTA = { vendas: 15000, taxa: 12, ticket: 60, cupons: 0, mexeu: false };
  const PLANOS_PRECO = (P.planos || []).filter((p) => p.preco > 0 && !p.porLoja);
  const planoConta = PLANOS_PRECO.find((p) => p.destaque) || PLANOS_PRECO[0] || null;
  const qConta = $('#contaQuadro');
  const inV = $('#contaVendas'), inVR = $('#contaVendasR'), inT = $('#contaTaxa'), inTR = $('#contaTaxaR'), inTk = $('#contaTicket'), inC = $('#contaCupons');
  const elMes = $('#contaMes'), elForni = $('#contaForni'), elAno = $('#contaAno');
  const barApp = $('.conta-app .conta-barra i', qConta), barFixa = $('.conta-forni .fixa', qConta), barQueda = $('.conta-forni .queda', qConta);
  const fica = $('.conta-fica', qConta), cenarios = $$('#contaCenarios li');
  const atalhos = $$('.conta-atalhos [data-taxa]');
  const lerReais = (s) => Math.min(1e7, +String(s).replace(/\D/g, '') || 0);
  const lerPct = (s) => { const v = parseFloat(String(s).replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(v) ? Math.min(100, v) : 0; };
  const regua = (r) => r.style.setProperty('--v', ((Math.min(+r.max, Math.max(+r.min, +r.value)) - r.min) / (r.max - r.min) * 100).toFixed(2) + '%');
  const nPed = (n) => n.toLocaleString('pt-BR') + (n === 1 ? ' pedido' : ' pedidos');
  qConta.classList.toggle('sem-preco', !planoConta);
  $('#contaForniRot').textContent = planoConta ? 'Com o ' + (nomeProduto || 'Forni') + ', plano ' + planoConta.nome : 'Com o ' + (nomeProduto || 'Forni');
  if (!planoConta) { elForni.textContent = 'Mensalidade fixa, sem comissão'; $('.conta-cen-tit', qConta).textContent = 'Se essa parte das vendas do app passar para o seu site, deixa de ir embora por mês:'; }
  function calcConta() {
    const v = CONTA.vendas, preco = planoConta ? planoConta.preco : 0;
    const mes = v * CONTA.taxa / 100 + CONTA.cupons;
    // quanto a loja deixa de pagar por real que sai do app
    const efetivo = v > 0 ? mes / v : CONTA.taxa / 100;
    const empate = preco > 0 && efetivo > 0 ? preco / efetivo : 0;
    const pedidos = empate > 0 && CONTA.ticket > 0 ? Math.ceil(empate / CONTA.ticket) : 0;
    const cen = [10, 20, 30].map((p) => { const eco = v * p / 100 * efetivo; return { p, eco, liq: eco - preco }; });
    return { mes, preco, efetivo, empate, pedidos, cen, maior: Math.max(mes, preco, 1), maiorCen: Math.max(1, ...cen.map((c) => Math.abs(c.liq))) };
  }
  function pintaCenarios(c, dur, atraso) {
    cenarios.forEach((li, i) => {
      const x = c.cen[i];
      if (!x) return;
      const b = $('.cen-v', li), bar = $('.cen-barra i', li);
      const ok = !planoConta || x.liq > 0;
      li.classList.toggle('neg', !ok);
      const val = planoConta ? x.liq : x.eco;
      const fmt = (n) => (n < 0 ? '− ' : '+ ') + brl0(Math.abs(n));
      if (atraso) setTimeout(() => { bar.style.setProperty('--s', (Math.abs(val) / c.maiorCen).toFixed(4)); contaAte(b, val, fmt, dur); }, atraso + i * 140);
      else { bar.style.setProperty('--s', (Math.abs(val) / c.maiorCen).toFixed(4)); contaAte(b, val, fmt, dur); }
    });
  }
  function pintaFica(c, dur) {
    const rot = $('#contaFicaRot'), sub = $('#contaFicaSub');
    fica.classList.toggle('mais-barato', !!planoConta && c.empate > CONTA.vendas);
    if (!planoConta) { rot.textContent = 'Vai embora em um ano'; sub.textContent = 'só de comissão. Com o ' + (nomeProduto || 'Forni') + ', é uma mensalidade fixa, venda o quanto vender.'; contaAte(elAno, c.mes * 12, brl0, dur); return; }
    if (!(c.empate > 0)) { rot.textContent = 'O plano se paga com'; elAno._v = null; elAno.textContent = '—'; sub.textContent = 'coloque a comissão do aplicativo para ver a conta'; return; }
    const parte = CONTA.vendas > 0 ? c.empate / CONTA.vendas * 100 : 0;
    if (c.empate > CONTA.vendas) {
      rot.textContent = 'Com essas vendas no app, a mensalidade ainda pesa mais. A conta vira a partir de';
      elAno._v = null; elAno.textContent = brl0(Math.ceil(c.empate / 500) * 500);
      sub.textContent = 'por mês saindo do app para o seu site.';
      return;
    }
    rot.textContent = 'O plano se paga com';
    if (c.pedidos > 0) contaAte(elAno, c.pedidos, (n) => nPed(Math.round(n)), dur);
    else { elAno._v = null; elAno.textContent = brl0(c.empate); }
    sub.textContent = 'por mês saindo do app para o seu site: ' + brl0(c.empate) + ' em vendas, ' + pct(parte) + ' do que você vende lá.';
  }
  function pintaConta(dur) {
    const c = calcConta();
    contaAte(elMes, c.mes, brl0, dur);
    barApp.style.setProperty('--s', (c.mes / c.maior).toFixed(4));
    if (planoConta) { barFixa.style.setProperty('--s', Math.max(0.012, c.preco / c.maior).toFixed(4)); contaAte(elForni, c.preco, brl, dur); }
    pintaFica(c, dur);
    pintaCenarios(c, dur, 0);
    const t = $('#cfContaTxt');
    if (t) t.textContent = brl0(CONTA.vendas) + ' por mês, ' + pct(CONTA.taxa) + (c.pedidos ? ', empate com ' + nPed(c.pedidos) : '');
  }
  const mexeu = () => { if (!CONTA.mexeu) { CONTA.mexeu = true; $('#cfConta').hidden = false; } };
  const marcaAtalho = () => atalhos.forEach((b) => b.setAttribute('aria-pressed', String(Math.abs(+b.dataset.taxa - CONTA.taxa) < 0.05)));
  const mudou = () => { semIntro(); mexeu(); pintaConta(260); };
  inVR.addEventListener('input', () => { CONTA.vendas = +inVR.value; inV.value = CONTA.vendas.toLocaleString('pt-BR'); regua(inVR); mudou(); });
  inTR.addEventListener('input', () => { CONTA.taxa = +inTR.value; inT.value = String(CONTA.taxa).replace('.', ','); regua(inTR); marcaAtalho(); mudou(); });
  inV.addEventListener('input', () => { CONTA.vendas = lerReais(inV.value); inVR.value = CONTA.vendas; regua(inVR); mudou(); });
  inT.addEventListener('input', () => { CONTA.taxa = lerPct(inT.value); inTR.value = CONTA.taxa; regua(inTR); marcaAtalho(); mudou(); });
  inTk.addEventListener('input', () => { CONTA.ticket = lerReais(inTk.value); mudou(); });
  inC.addEventListener('input', () => { CONTA.cupons = lerReais(inC.value); mudou(); });
  atalhos.forEach((b) => b.addEventListener('click', () => {
    CONTA.taxa = +b.dataset.taxa; inT.value = String(CONTA.taxa).replace('.', ','); inTR.value = CONTA.taxa; regua(inTR); marcaAtalho();
    EF.pulo && EF.pulo(b, 0.2); mudou();
  }));
  inV.addEventListener('blur', () => { inV.value = CONTA.vendas.toLocaleString('pt-BR'); });
  inT.addEventListener('blur', () => { inT.value = String(CONTA.taxa).replace('.', ','); });
  inTk.addEventListener('blur', () => { inTk.value = CONTA.ticket.toLocaleString('pt-BR'); });
  inC.addEventListener('blur', () => { inC.value = CONTA.cupons.toLocaleString('pt-BR'); });
  [inV, inT, inTk, inC].forEach((el) => el.addEventListener('focus', () => requestAnimationFrame(() => el.select())));
  regua(inVR); regua(inTR);
  // a cena: a comissão sobe até o total, cai para a mensalidade, aparece o ponto de empate e os cenários crescem
  // (uma vez, ao chegar)
  let introPendente = false, ioConta = null;
  function introConta() {
    introPendente = false;
    const c = calcConta(), sApp = c.mes / c.maior, sF = Math.max(0.012, c.preco / c.maior);
    qConta.classList.add('lento');
    elMes._v = 0; contaAte(elMes, c.mes, brl0, 950);
    barApp.style.setProperty('--s', sApp.toFixed(4));
    if (planoConta) { elForni._v = null; elForni.textContent = brl0(c.mes); } // a linha do Forni entra com o valor da comissão...
    setTimeout(() => qConta.classList.remove('esp-forni'), 650);
    if (planoConta) setTimeout(() => { // ...e a barra cai da linha de cima e encolhe até a mensalidade
      barFixa.style.setProperty('--s', sF.toFixed(4));
      const dy = barApp.parentNode.getBoundingClientRect().top - barQueda.parentNode.getBoundingClientRect().top;
      barQueda.animate([
        { transform: 'translateY(' + dy.toFixed(1) + 'px) scaleX(' + sApp + ')', opacity: 1 },
        { transform: 'translateY(0) scaleX(' + sApp + ')', opacity: 1, offset: 0.35, easing: 'cubic-bezier(.2,.8,.2,1)' },
        { transform: 'translateY(0) scaleX(' + sF + ')', opacity: 1, offset: 0.8 },
        { transform: 'translateY(0) scaleX(' + sF + ')', opacity: 0 }
      ], { duration: 1100, easing: 'cubic-bezier(.55,0,.85,.4)' });
      setTimeout(() => { elForni._v = c.mes; contaAte(elForni, calcConta().preco, brl, 700); }, 380);
    }, 1050);
    setTimeout(() => {
      qConta.classList.remove('esp-fica', 'lento');
      const c2 = calcConta();
      elAno._v = 0;
      pintaFica(c2, 1000);
      elAno.animate([{ transform: 'scale(.86)', opacity: 0 }, { transform: 'scale(1.04)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.3,1.3,.5,1)' });
      cenarios.forEach((li) => { const b = $('.cen-v', li); b._v = 0; });
      pintaCenarios(c2, 800, 450);
      const t = $('#cfContaTxt');
      if (t) t.textContent = brl0(CONTA.vendas) + ' por mês, ' + pct(CONTA.taxa) + (c2.pedidos ? ', empate com ' + nPed(c2.pedidos) : '');
    }, planoConta ? 2250 : 1500);
  }
  // mexeu na régua antes de a cena começar: mostra a conta direto
  function semIntro() { if (!introPendente) return; introPendente = false; if (ioConta) ioConta.disconnect(); qConta.classList.remove('esp-forni', 'esp-fica'); }
  if (REDUZ || !('IntersectionObserver' in window) || !qConta.animate) pintaConta(0);
  else {
    introPendente = true;
    qConta.classList.add('esp-forni', 'esp-fica');
    elMes._v = 0; elMes.textContent = brl0(0);
    ioConta = new IntersectionObserver((es) => { if (introPendente && es.some((e) => e.isIntersecting)) { ioConta.disconnect(); introConta(); } }, { rootMargin: '0px 0px -38% 0px' });
    ioConta.observe(qConta);
  }

  /* ======================= formulário: vira uma mensagem pronta no WhatsApp comercial ======================= */
  const fC = $('#fContato'), cfPlano = $('#cfPlano'), cfErro = $('#cfErro');
  (P.planos || []).forEach((p) => {
    const o = document.createElement('option');
    o.value = p.nome;
    o.textContent = p.nome + (p.preco > 0 ? ' · ' + brl0(p.preco) + '/mês' + (p.porLoja ? ' por loja' : '') : '') + (p.destaque ? ' (recomendado)' : '');
    cfPlano.appendChild(o);
  });
  const soDigitos = (s) => String(s || '').replace(/\D/g, '').replace(/^0+/, '').replace(/^55(?=\d{10,11}$)/, '').slice(0, 11);
  const fone = (s) => {
    const d = soDigitos(s);
    if (d.length > 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
    if (d.length > 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    if (d.length > 2) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    return d;
  };
  // máscara do telefone só quando o cursor está no fim (editar no meio não pula)
  fC.whatsapp.addEventListener('input', (e) => { const el = e.target; if (el.selectionStart === el.value.length) el.value = fone(el.value); });
  fC.whatsapp.addEventListener('blur', (e) => { e.target.value = fone(e.target.value); });
  fC.addEventListener('input', (e) => { if (e.target.getAttribute('aria-invalid') === 'true') { e.target.removeAttribute('aria-invalid'); cfErro.textContent = ''; } });
  const NOME_TIPO_F = { pizzaria: 'pizzaria', hamburgueria: 'hamburgueria', 'as duas': 'pizza e lanche' };
  const origemVisita = () => {
    const q = new URLSearchParams(location.search);
    const u = ['utm_source', 'utm_medium', 'utm_campaign'].map((k) => q.get(k)).filter(Boolean).join(' / ');
    let r = '';
    try { r = document.referrer ? new URL(document.referrer).host : ''; } catch (e) { r = ''; }
    return (u || (r !== location.host ? r : '')).slice(0, 200);
  };
  function mensagem(d, conta) {
    const l = ['Olá! Quero colocar a minha loja no ' + (nomeProduto || 'Forni') + '.', '', '*Nome:* ' + d.nome, '*Loja:* ' + d.loja + (d.tipo ? ' (' + NOME_TIPO_F[d.tipo] + ')' : '')];
    if (d.cidade) l.push('*Cidade:* ' + d.cidade);
    l.push('*WhatsApp:* ' + fone(d.whatsapp), '*Plano:* ' + (d.plano || 'ainda não sei'));
    if (conta) {
      l.push('*Pela calculadora:* vendo ' + brl0(conta.vendas) + ' por mês nos aplicativos e pago ' + pct(conta.taxa) + ' de comissão' + (conta.cupons ? ' e ' + brl0(conta.cupons) + ' em cupons' : '') + ' (' + brl0(conta.vendas * conta.taxa / 100 + (conta.cupons || 0)) + ' por mês).');
      if (conta.pedidos) l.push('*Ponto de empate:* ' + nPed(conta.pedidos) + ' de ' + brl0(conta.ticket) + ' por mês saindo do app pagam o plano' + (planoConta ? ' ' + planoConta.nome : '') + '.');
    }
    return l.join('\n');
  }
  function mostraPronto(d, url) {
    $('#cfProntoFone').textContent = fone(d.whatsapp);
    const z = $('#cfProntoZap');
    if (url) { z.href = url; z.hidden = false; } else z.hidden = true;
    fC.hidden = true;
    const p = $('#cfPronto');
    p.hidden = false;
    p.focus({ preventScroll: true });
    const r = p.getBoundingClientRect();
    if (r.top < 60 || r.bottom > window.innerHeight) p.scrollIntoView({ block: 'center', behavior: REDUZ ? 'auto' : 'smooth' });
  }
  fC.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = { nome: fC.nome.value.trim(), loja: fC.loja.value.trim(), cidade: fC.cidade.value.trim(), tipo: (fC.querySelector('[name="tipo"]:checked') || {}).value || '', whatsapp: soDigitos(fC.whatsapp.value), plano: cfPlano.value, site: fC.site.value };
    const erros = [];
    if (d.nome.length < 2) erros.push([fC.nome, 'Diga o seu nome.']);
    if (d.whatsapp.length < 10) erros.push([fC.whatsapp, 'Coloque o WhatsApp com o DDD, como (16) 99999-9999.']);
    if (!d.loja) erros.push([fC.loja, 'Diga o nome da loja.']);
    $$('[aria-invalid]', fC).forEach((el) => el.removeAttribute('aria-invalid'));
    if (erros.length) {
      mede('form:erro');
      erros.forEach(([el]) => el.setAttribute('aria-invalid', 'true'));
      cfErro.textContent = erros.map((x) => x[1]).join(' ');
      erros[0][0].focus();
      EF.pulo && EF.pulo(fC.querySelector('.cf-anel .btn'), 0.3);
      return;
    }
    const conta = CONTA.mexeu && fC.conta.checked ? { vendas: CONTA.vendas, taxa: CONTA.taxa, ticket: CONTA.ticket, cupons: CONTA.cupons, pedidos: calcConta().pedidos } : null;
    const url = zapUrl(mensagem(d, conta));
    mede('form:enviou');
    // o WhatsApp abre no próprio clique (o navegador não bloqueia) e os dados vão para o portal em paralelo
    if (url) window.open(url, '_blank', 'noopener');
    const envio = fetch('/api/produto/interesse', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({}, d, { conta, utm: origemVisita() })), keepalive: true, credentials: 'omit' });
    if (url) { envio.catch(() => {}); mostraPronto(d, url); return; }
    const bt = $('#cfEnviar'); bt.disabled = true;
    envio.then((r) => { if (!r.ok) throw new Error(); mostraPronto(d, ''); })
      .catch(() => { cfErro.textContent = 'Não deu para mandar agora. Confira a internet e tente de novo.'; })
      .finally(() => { bt.disabled = false; });
  });
  $('#cfCorrige').addEventListener('click', () => { $('#cfPronto').hidden = true; fC.hidden = false; fC.nome.focus(); });
  // os botões de testar, os dos planos e o da conta levam ao formulário (o do plano já escolhe o plano)
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-testar], [data-plano], #contaBtn');
    if (!a) return;
    if (a.dataset.plano) cfPlano.value = a.dataset.plano;
    if (a.id === 'contaBtn') mexeu();
    if (!$('#cfPronto').hidden) { $('#cfPronto').hidden = true; fC.hidden = false; }
    if (!TOQUE.matches) setTimeout(() => { const v = $$('input:not([type="radio"]):not([type="checkbox"]):not(.cf-mel)', fC).find((x) => !x.value) || fC.nome; v.focus({ preventScroll: true }); }, 750);
  });

  /* o fechamento: o anel da marca se fecha em volta do botão quando ele chega na tela */
  const cfAnel = $('#cfAnel'), cfRet = $('.cf-anel-svg rect', cfAnel);
  const medeAnel = () => {
    const w = cfAnel.offsetWidth + 18, h = cfAnel.offsetHeight + 18;
    if (!w || !h) return;
    cfRet.setAttribute('x', '1.25'); cfRet.setAttribute('y', '1.25');
    cfRet.setAttribute('width', String(w - 2.5)); cfRet.setAttribute('height', String(h - 2.5)); cfRet.setAttribute('rx', String((h - 2.5) / 2));
  };
  medeAnel();
  if ('ResizeObserver' in window) new ResizeObserver(medeAnel).observe(cfAnel);
  if (REDUZ || !('IntersectionObserver' in window)) cfAnel.classList.add('fecha');
  else {
    const ioAnel = new IntersectionObserver((es) => {
      if (!es.some((x) => x.isIntersecting)) return;
      ioAnel.disconnect();
      cfAnel.classList.add('fecha');
      setTimeout(() => EF.pulo($('#cfEnviar'), 0.45), 1050);
    }, { rootMargin: '0px 0px -20% 0px' });
    ioAnel.observe(cfAnel);
  }

  /* celular: a barra de baixo aparece depois da primeira dobra e some no formulário, no rodapé e com o teclado aberto */
  const barra = $('#barraCel');
  if (barra && 'IntersectionObserver' in window) {
    const longe = [$('#inicio'), $('#contato'), $('.rodape')].filter(Boolean), vendo = new Map();
    let digitando = false;
    const poeBarra = () => { const on = CEL.matches && !digitando && !longe.some((el) => vendo.get(el)); barra.classList.toggle('on', on); barra.inert = !on; };
    const ioBarra = new IntersectionObserver((es) => { es.forEach((x) => vendo.set(x.target, x.isIntersecting)); poeBarra(); });
    longe.forEach((el) => ioBarra.observe(el));
    const campo = (el) => el && el.matches && el.matches('input:not([type="range"]):not([type="radio"]):not([type="checkbox"]), select, textarea');
    document.addEventListener('focusin', (e) => { if (campo(e.target)) { digitando = true; poeBarra(); } });
    document.addEventListener('focusout', (e) => { if (campo(e.target)) { digitando = false; setTimeout(poeBarra, 80); } });
    (CEL.addEventListener ? CEL.addEventListener('change', poeBarra) : CEL.addListener(poeBarra));
  }

  /* ======================= topo e entrada ======================= */
  const topo = $('#topo');
  // timer de leitura na logo do topo (o visual está no produto.css): o anel ganha um trilho de massa por baixo e vira
  // um arco que enche com a rolagem, começando onde o ponto está; o ponto vai num grupo que dá a volta junto
  (function montaTimer() {
    const g = topo.querySelector('.marca .forni-logo > g');
    const cs = g ? g.querySelectorAll('circle') : [];
    if (cs.length < 2) return;
    const anel = cs[0], ponto = cs[1];
    const trilho = anel.cloneNode(false);
    trilho.setAttribute('class', 'timer-trilho');
    g.insertBefore(trilho, anel);
    anel.setAttribute('class', 'timer-anel');
    anel.setAttribute('pathLength', '100');
    const cx = +anel.getAttribute('cx') || 50, cy = +anel.getAttribute('cy') || 50;
    const ang = Math.atan2((+ponto.getAttribute('cy') || 61) - cy, (+ponto.getAttribute('cx') || 63) - cx) * 180 / Math.PI;
    anel.setAttribute('transform', 'rotate(' + ang.toFixed(1) + ' ' + cx + ' ' + cy + ')');
    const gp = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    gp.setAttribute('class', 'timer-ponto');
    g.insertBefore(gp, ponto);
    gp.appendChild(ponto);
  })();
  // Tudo o que acompanha a rolagem roda junto, uma vez por quadro: primeiro todos leem (posição, rolagem), depois
  // todos escrevem. Ler e escrever alternado obrigava o navegador a refazer o layout várias vezes no mesmo quadro,
  // o que engasgava a rolagem no Android barato.
  const filaRol = new Set();
  let quadroRol = 0;
  const rodaRol = () => {
    quadroRol = 0;
    const lote = Array.from(filaRol); filaRol.clear();
    const lidos = lote.map((x) => x.le());
    lote.forEach((x, i) => x.escreve(lidos[i]));
  };
  const agendaRol = (x) => { filaRol.add(x); if (!quadroRol) quadroRol = requestAnimationFrame(rodaRol); };

  let rolou = false, armando = 0;
  // a altura da página só é lida quando muda (o observador roda logo depois do layout, quando ler não custa nada)
  let max = document.documentElement.scrollHeight - window.innerHeight;
  const medeMax = () => { max = document.documentElement.scrollHeight - window.innerHeight; };
  // o anel do timer tem uns 90 px de volta: 1/240 da leitura já é menos de meio pixel, então só escreve quando muda
  // esse tanto (escrever a cada quadro recalculava o topo inteiro a cada quadro de rolagem)
  let pTimer = -1;
  const marcaRolagem = (y) => {
    const pt = max > 0 ? Math.round(Math.min(1, Math.max(0, y / max)) * 240) / 240 : 0;
    if (pt !== pTimer) { pTimer = pt; topo.style.setProperty('--p', pt.toFixed(4)); }
    const r = y > 8;
    if (r !== rolou) {
      rolou = r; topo.classList.toggle('rolou', r);
      // ao sair do alto (e ao voltar), o anel desenrola com transição; depois segue a rolagem sem atraso
      topo.classList.add('timer-arma'); clearTimeout(armando); armando = setTimeout(() => topo.classList.remove('timer-arma'), 750);
    }
  };
  const timerRol = { le: () => window.scrollY, escreve: marcaRolagem };
  const pedeRolagem = () => agendaRol(timerRol);
  if ('ResizeObserver' in window) new ResizeObserver(() => { medeMax(); pedeRolagem(); }).observe(document.body);
  window.addEventListener('scroll', pedeRolagem, { passive: true });
  window.addEventListener('resize', () => { medeMax(); pedeRolagem(); }, { passive: true });
  marcaRolagem(window.scrollY);
  const medeTopo = () => document.documentElement.style.setProperty('--topo-h', topo.offsetHeight + 'px');
  medeTopo();
  window.addEventListener('resize', medeTopo, { passive: true });
  // o menu marca a seção que está no meio da tela (seção sem link no menu: nenhum marcado)
  const linksMenu = new Map($$('.menu a[href^="#"]').map((a) => [a.getAttribute('href').slice(1), a]));
  if ('IntersectionObserver' in window && linksMenu.size) {
    let ativo = null;
    const ioMenu = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const a = linksMenu.get(e.target.id) || null;
      if (a === ativo) return;
      if (ativo) { ativo.classList.remove('ativo'); ativo.removeAttribute('aria-current'); }
      ativo = a;
      if (a) { a.classList.add('ativo'); a.setAttribute('aria-current', 'true'); }
    }), { rootMargin: '-45% 0px -54% 0px' });
    $$('main section[id]').forEach((s) => ioMenu.observe(s));
  }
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
  // progresso da rolagem (0 a 1), calculado a cada quadro só enquanto o elemento está perto da tela.
  // o.fixo: trilho alto com um painel que gruda (0 quando o painel gruda no topo, 1 quando solta);
  // sem o.fixo: 0 quando o centro do elemento passa por o.de da altura da tela, 1 quando chega em o.ate
  // (entra na mesma fila do timer da logo: lê com as outras, escreve depois)
  function rolagem(el, fn, o) {
    o = o || {};
    let ligado = false, ult = -1, topoF = null;
    const topoFixo = () => (topoF == null ? (topoF = parseFloat(getComputedStyle(o.fixo).top) || 0) : topoF);
    const le = () => {
      const r = el.getBoundingClientRect(), vh = window.innerHeight || 1;
      let p;
      if (o.fixo) { const tot = r.height - o.fixo.offsetHeight; p = tot > 1 ? (topoFixo() - r.top) / tot : (r.top < vh / 2 ? 1 : 0); }
      else { const c = r.top + r.height / 2, de = (o.de == null ? 0.95 : o.de) * vh, ate = (o.ate == null ? 0.45 : o.ate) * vh; p = (de - c) / (de - ate); }
      return Math.min(1, Math.max(0, p));
    };
    const escreve = (p) => { if (Math.abs(p - ult) < 0.0004) return; ult = p; fn(p); };
    const eu = { le, escreve };
    const pede = () => agendaRol(eu);
    const muda = () => { topoF = null; pede(); };
    quandoPerto(el, (v) => {
      if (v === ligado) return;
      ligado = v;
      if (v) { window.addEventListener('scroll', pede, { passive: true }); window.addEventListener('resize', muda, { passive: true }); pede(); }
      else { window.removeEventListener('scroll', pede); window.removeEventListener('resize', muda); filaRol.delete(eu); escreve(le()); } // saiu: fecha no 0 ou no 1
    }, '15% 0px');
    return { agora() { ult = -1; topoF = null; escreve(le()); } };
  }
  const carregou = new Promise((ok) => { if (document.readyState === 'complete') ok(); else window.addEventListener('load', ok, { once: true }); });
  const depoisDoLoad = (fn, ms) => carregou.then(() => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1200 }) : fn()), ms || 0));

  // o resto (molduras, templates, arte, quadro ao vivo) só depois da primeira pintura: o topo aparece antes
  function resto() {
  /* ======================= molduras com iframes (duas por moldura: a nova carrega por trás e entra) ======================= */
  const QUADROS = [];
  let ultRolada = 0;
  window.addEventListener('scroll', () => { ultRolada = performance.now(); }, { passive: true });
  const quandoParado = (fn) => {
    if (!TOQUE.matches) return fn();
    const falta = 280 - (performance.now() - ultRolada);
    if (falta <= 0) fn(); else setTimeout(() => quandoParado(fn), falta + 20);
  };
  function Quadro(tela, op) {
    const vidro = $('.tela-vidro', tela);
    const ifs = [];
    let atual = null, esperando = null, pre = null, url = '', titulo = '', timer = 0, pausado = false;
    const livre = tela.classList.contains('tela-livre');
    const L = op.largura || 390, A = op.altura || 844;
    if (!livre && 'ResizeObserver' in window) new ResizeObserver(() => vidro.style.setProperty('--k', (vidro.clientWidth / L).toFixed(4))).observe(vidro);
    else if (!livre) vidro.style.setProperty('--k', (vidro.clientWidth / L).toFixed(4));
    // no toque, o site só começa a carregar com a rolagem parada: montar um site inteiro no meio do movimento
    // trava o dedo no Android barato (o endereço pode mudar enquanto espera: vale o último)
    const carrega = (f, u) => { f.pronto = false; f.carregou = false; f.dataset.url = u; const n = (f._pedido = (f._pedido || 0) + 1); quandoParado(() => { if (f._pedido === n && f.dataset.url === u) f.src = u; }); };
    const limpa = (f) => { f.removeAttribute('src'); f.dataset.url = ''; f.pronto = false; f.carregou = false; };
    function novo() {
      const f = document.createElement('iframe');
      f.className = 'tela-if';
      f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      if (!livre) { f.style.width = L + 'px'; f.style.height = A + 'px'; }
      if (op.decorativo) { f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); }
      f.addEventListener('load', () => {
        if (!f.dataset.url) return;
        f.carregou = true;
        if (f === esperando && f.dataset.url === url) setTimeout(() => mostra(f), 450);
      });
      vidro.appendChild(f);
      ifs.push(f);
      return f;
    }
    function mostra(f) {
      if (f !== esperando) return;
      esperando = null; clearTimeout(timer);
      f.classList.add('on');
      const velho = atual; atual = f;
      if (velho && velho !== f) { velho.classList.remove('on'); setTimeout(() => { if (velho !== atual && velho !== esperando && velho !== pre) limpa(velho); }, 700); }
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
        if (atual && atual.dataset.url === u) { if (esperando) { limpa(esperando); esperando = null; clearTimeout(timer); } return; } // voltou para o que já está na tela
        let f;
        if (pre && pre.dataset.url === u) { f = pre; pre = null; }
        else {
          f = ifs.find((x) => x !== atual && x !== esperando && x !== pre) || (ifs.length < 2 ? novo() : pre || ifs.find((x) => x !== atual));
          if (f === pre) pre = null;
          carrega(f, u);
        }
        if (esperando && esperando !== f) limpa(esperando);
        esperando = f;
        f.title = titulo || 'Site de exemplo';
        clearTimeout(timer); timer = setTimeout(() => mostra(f), 9000);
        if (f.pronto) mostra(f); else if (f.carregou) setTimeout(() => mostra(f), 120);
      },
      // carrega por trás, sem mostrar (só quando nada está esperando para entrar)
      prepara(u) {
        if (!u || pausado || u === url || esperando || (pre && pre.dataset.url === u) || (atual && atual.dataset.url === u)) return;
        const f = ifs.find((x) => x !== atual) || (ifs.length < 2 ? novo() : null);
        if (!f) return;
        pre = f; f.title = 'Site de exemplo'; carrega(f, u);
      },
      recebe(e) {
        const f = ifs.find((x) => x.contentWindow === e.source);
        if (!f) return false;
        if (e.data.acao === 'pronto') { f.pronto = true; mostra(f); }
        return true;
      },
      manda(o) { if (atual && atual.contentWindow) try { atual.contentWindow.postMessage(Object.assign({ ppv: 1 }, o), origemDe(url)); } catch (er) { /* sem conexão com o iframe */ } },
      // longe da tela: descarrega (memória e processador do celular); perto de novo: recarrega o mesmo endereço
      pausa() { if (pausado) return; pausado = true; ifs.forEach((f) => { limpa(f); f.classList.remove('on'); }); atual = null; esperando = null; pre = null; clearTimeout(timer); tela.classList.remove('pronto'); },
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

  /* telas desenhadas (cliente, entregador, garçom): montadas com uma largura fixa e escaladas para caber na moldura */
  const escala = (v) => { const app = v.firstElementChild; if (app && v.clientWidth) v.style.setProperty('--k', (v.clientWidth / (+app.dataset.base || 300)).toFixed(4)); };
  const roEscala = 'ResizeObserver' in window ? new ResizeObserver((es) => es.forEach((e) => escala(e.target))) : null;
  $$('.tela-vidro > [data-base]').forEach((app) => { const v = app.parentNode; escala(v); if (roEscala) roEscala.observe(v); });

  /* ======================= herói: um celular só, com o site da pizzaria passeando ======================= */
  const heroCel = $('#heroCel');
  // ordem de carga (sites inteiros disputam o mesmo processador): o celular do topo primeiro (depois do load, quando
  // o aparelho fica ocioso) e só então o resto, cada um quando chega perto da tela
  let heroPronto = () => {};
  const topoPronto = new Promise((ok) => { heroPronto = ok; setTimeout(ok, 5000); });
  if (algumaLoja) {
    const lcel = lojaPizza || lojaLanche;
    let heroVisivel = true;
    const passeio = (q) => { if (!REDUZ) q.manda({ acao: 'passeio', ligado: heroVisivel }); };
    const qCel = Quadro(heroCel, { largura: 390, altura: 844, decorativo: true, aoPronto: (q) => { passeio(q); heroPronto(); } });
    depoisDoLoad(() => qCel.abre(urlVitrine(lcel), 'Site de exemplo no celular'), 150);
    quandoPerto($('#inicio'), (v) => { heroVisivel = v; passeio(qCel); }, '0px');
    carregou.then(() => vivoPerto(qCel, $('#inicio')));
    // leve inclinação do celular seguindo o mouse (só transform, depois da entrada)
    if (!REDUZ && !TOQUE.matches) {
      const palco = $('#heroPalco');
      let alvo = null;
      setTimeout(() => heroCel.classList.add('solto'), 1400);
      palco.addEventListener('pointermove', (e) => {
        const r = palco.getBoundingClientRect();
        alvo = [(e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5];
        requestAnimationFrame(() => { if (!alvo) return; heroCel.style.setProperty('--ry', (alvo[0] * 14).toFixed(2) + 'deg'); heroCel.style.setProperty('--rx', (-alvo[1] * 10).toFixed(2) + 'deg'); });
      });
      palco.addEventListener('pointerleave', () => { alvo = null; heroCel.style.removeProperty('--ry'); heroCel.style.removeProperty('--rx'); });
    }
  } else { $('#heroPalco').hidden = true; $('#inicio').classList.add('so-texto'); } // sem empresa vitrine: o topo fica só com o texto

  /* ======================= 20 templates: o palco fica e a rolagem passa pelas famílias ======================= */
  const secTemas = $('#templates');
  const trilhoT = $('#temasTrilho'), fixoT = $('.temas-fixo', trilhoT), legendaT = $('#temasLegenda');
  const TEMAS = P.catalogo.temas || [];
  // famílias em ordem de contraste (claro, escuro, claro...), cada uma abrindo com o template que melhor a representa
  const ORDEM_FAM = ['forno', 'urbano', 'classico', 'vitrine', 'leve'];
  const PREF = { forno: 'forno-tradicional', urbano: 'urbano-neon', classico: 'classico-napoli', vitrine: 'vitrine-escura', leve: 'leve-fresco' };
  const posFam = (id) => { const i = ORDEM_FAM.indexOf(id); return i < 0 ? 99 : i; };
  const daFam = (fid) => TEMAS.filter((t) => t.familia === fid);
  const FAMS = (P.catalogo.familias || []).filter((f) => daFam(f.id).length).sort((a, b) => posFam(a.id) - posFam(b.id));
  const T = { tipo: lojaPizza ? 'pizzaria' : 'hamburgueria', tema: '', fam: '', escolha: {}, passeio: !REDUZ, visivel: false, rola: false, iniciado: false, timer: 0, rolar: 0, carga: 0, pre: 0, ultP: 0 };
  FAMS.forEach((f) => { const l = daFam(f.id); T.escolha[f.id] = (l.find((t) => t.id === PREF[f.id]) || l[0]).id; });
  T.tema = FAMS.length ? T.escolha[FAMS[0].id] : (TEMAS[0] || {}).id || 'forno-tradicional';
  // o passeio (celular e telas sem a rolagem) alterna as famílias: um de cada, depois o segundo de cada...
  const ROTEIRO = [];
  const maxFam = Math.max(0, ...FAMS.map((f) => daFam(f.id).length));
  for (let k = 0; k < maxFam; k++) FAMS.forEach((f) => { const pref = T.escolha[f.id]; const l = [pref].concat(daFam(f.id).map((t) => t.id).filter((x) => x !== pref)); if (l[k]) ROTEIRO.push(l[k]); });
  TEMAS.forEach((t) => { if (!ROTEIRO.includes(t.id)) ROTEIRO.push(t.id); });
  const proximo = () => ROTEIRO[(ROTEIRO.indexOf(T.tema) + 1) % ROTEIRO.length];
  const DUR = 7200;
  if (!algumaLoja || !TEMAS.length) { $('#temasPalco').hidden = true; $('.temas-barra').hidden = true; $('#temaAbrir').hidden = true; }
  $('#temasFam').innerHTML = FAMS.map((f, i) => '<li><button type="button" class="fam" data-fam="' + esc(f.id) + '" aria-pressed="false" title="' + esc(f.descricao || '') + '"><span class="fam-n">' + String(i + 1).padStart(2, '0') + '</span><span class="fam-nome">' + esc(f.nome) + '</span><span class="fam-qtd">' + daFam(f.id).length + ' templates</span><i class="fam-barra" aria-hidden="true"></i></button></li>').join('');
  const barrasFam = $$('.fam-barra');
  trilhoT.style.setProperty('--paradas', String(Math.max(1, FAMS.length)));
  const chipHtml = (t) => {
    const c = t.cores || {};
    return '<button type="button" class="chip-tema" data-tema="' + esc(t.id) + '" aria-pressed="false" title="' + esc(t.descricao || '') + '"><span class="sw" style="background:conic-gradient(' + esc(c.principal || '#0F4D23') + ' 0 120deg,' + esc(c.destaque || '#C1121F') + ' 0 240deg,' + esc(c.fundo || '#FBF4E6') + ' 0)"></span><span>' + esc(t.nome) + '</span><i class="prog" aria-hidden="true"></i></button>';
  };
  const btnPasseio = $('#passeioBtn');
  if (REDUZ) { btnPasseio.setAttribute('aria-pressed', 'false'); $('.passeio-txt', btnPasseio).textContent = 'Passear pelos 20'; }
  const lojaDoTipo = () => (T.tipo === 'hamburgueria' ? lojaLanche || lojaPizza : lojaPizza || lojaLanche);
  let qTpc = null, qTcel = null;
  const luzes = $$('.temas-luz i');
  let luzAt = 0;
  function pintaLuz(t) {
    const c = t.cores || {};
    const prox = luzes[1 - luzAt];
    prox.style.background = 'radial-gradient(42% 50% at 62% 46%,' + (c.principal || '#0F4D23') + '55,transparent 70%),radial-gradient(30% 36% at 84% 80%,' + (c.destaque || '#C1121F') + '40,transparent 70%)';
    prox.classList.add('on'); luzes[luzAt].classList.remove('on'); luzAt = 1 - luzAt;
  }
  function carregaTema(id, ja) {
    clearTimeout(T.carga);
    const vai = () => {
      const loja = lojaDoTipo(), u = urlVitrine(loja, id), nome = nomeTema(id);
      if (qTpc && !CEL.matches) { $('.tela-url', $('#temasPc')).textContent = hostDe(loja.site); qTpc.abre(u, 'Site de exemplo no template ' + nome + ', no computador'); }
      if (qTcel) qTcel.abre(u, 'Site de exemplo no template ' + nome + ', no celular');
    };
    // rolando: espera a rolagem assentar um instante (passar voando por uma família não carrega o site dela)
    if (T.rola && !ja) T.carga = setTimeout(vai, 180); else vai();
  }
  function escolhe(id, porUsuario) {
    const t = TEMAS.find((x) => x.id === id) || TEMAS[0];
    if (!t) return;
    const mudouFam = t.familia !== T.fam;
    T.tema = t.id; T.fam = t.familia; T.escolha[t.familia] = t.id;
    if (mudouFam) {
      $$('.fam').forEach((b) => b.setAttribute('aria-pressed', b.dataset.fam === t.familia ? 'true' : 'false'));
      $('#temasChips').innerHTML = daFam(t.familia).map(chipHtml).join('');
    }
    $$('.chip-tema').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.tema === t.id ? 'true' : 'false'); b.classList.remove('rodando'); });
    $('#temaNome').textContent = nomeTema(t.id);
    $('#temaDesc').textContent = t.descricao || '';
    if (mudouFam && T.visivel && !REDUZ && legendaT.animate) legendaT.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' });
    $('#temaAbrir').href = urlVitrine(lojaDoTipo(), t.id);
    pintaLuz(t);
    carregaTema(t.id, porUsuario);
    if (porUsuario) paraPasseio();
    else { clearTimeout(T.timer); $$('.chip-tema').forEach((b) => b.classList.remove('rodando')); } // o relógio do próximo começa quando este aparecer
    // no celular, a família ativa fica à vista na faixa que rola de lado
    const fb = $('.fam[data-fam="' + t.familia + '"]'), faixa = $('#temasFam');
    if (fb && mudouFam && !T.rola && T.visivel && faixa.scrollWidth > faixa.clientWidth + 4) faixa.scrollTo({ left: faixa.scrollLeft + fb.getBoundingClientRect().left - faixa.getBoundingClientRect().left - 16, behavior: REDUZ ? 'auto' : 'smooth' });
  }
  function agenda() {
    clearTimeout(T.timer); clearTimeout(T.rolar);
    const principal = CEL.matches ? qTcel : qTpc;
    if (T.rola || !T.passeio || !T.visivel || document.hidden || !principal || !principal.atual) return; // só conta com o template à vista
    const chip = $('.chip-tema[aria-pressed="true"]');
    if (chip) { chip.style.setProperty('--dur', DUR + 'ms'); void chip.offsetWidth; chip.classList.add('rodando'); }
    T.timer = setTimeout(() => escolhe(proximo()), DUR);
  }
  function paraPasseio() { T.passeio = false; clearTimeout(T.timer); clearTimeout(T.rolar); btnPasseio.setAttribute('aria-pressed', 'false'); $('.passeio-txt', btnPasseio).textContent = 'Retomar o passeio'; $$('.chip-tema').forEach((b) => b.classList.remove('rodando')); }
  btnPasseio.addEventListener('click', () => {
    if (T.passeio) paraPasseio();
    else { T.passeio = true; btnPasseio.setAttribute('aria-pressed', 'true'); $('.passeio-txt', btnPasseio).textContent = 'Pausar o passeio'; escolhe(proximo()); }
  });
  $('#temasChips').addEventListener('click', (e) => { const b = e.target.closest('.chip-tema'); if (b) escolhe(b.dataset.tema, true); });
  // família: na rolagem, leva a página até a parada dela; sem a rolagem, troca na hora
  $('#temasFam').addEventListener('click', (e) => {
    const b = e.target.closest('.fam');
    if (!b) return;
    if (!T.rola) { escolhe(T.escolha[b.dataset.fam], true); return; }
    const i = FAMS.findIndex((f) => f.id === b.dataset.fam);
    const r = trilhoT.getBoundingClientRect(), tot = r.height - fixoT.offsetHeight, t0 = parseFloat(getComputedStyle(fixoT).top) || 0;
    window.scrollTo({ top: Math.round(window.scrollY + r.top - t0 + (tot * (i + 0.5)) / FAMS.length), behavior: 'smooth' });
  });
  $$('.seg button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.tipo === T.tipo) return;
    T.tipo = b.dataset.tipo;
    $$('.seg button').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    escolhe(T.tema, false);
  }));
  if (!lojaLanche || !lojaPizza) $('.seg').hidden = true;
  // a rolagem escolhe a família; a barrinha de cada uma mostra quanto falta para a próxima
  const rolT = rolagem(trilhoT, (p) => {
    if (!T.rola || !FAMS.length) return;
    const n = FAMS.length, x = p * n, i = Math.min(n - 1, Math.floor(x));
    barrasFam.forEach((b, k) => { b.style.transform = 'scaleX(' + (k < i ? 1 : k > i ? 0 : Math.min(1, x - i)).toFixed(3) + ')'; });
    if (T.iniciado && FAMS[i].id !== T.fam) escolhe(T.escolha[FAMS[i].id], false);
    // a próxima família no sentido da rolagem já carrega por trás (a troca fica instantânea)
    const dir = p > T.ultP ? 1 : p < T.ultP ? -1 : 0;
    T.ultP = p;
    const viz = dir ? FAMS[i + dir] : null;
    clearTimeout(T.pre);
    if (viz && T.iniciado) T.pre = setTimeout(() => { const u = urlVitrine(lojaDoTipo(), T.escolha[viz.id]); if (qTpc) qTpc.prepara(u); if (qTcel) qTcel.prepara(u); }, 700);
  }, { fixo: fixoT });
  const MQ_ROLA = window.matchMedia('(min-width: 1000px) and (min-height: 620px)');
  const clipOk = !!(window.CSS && CSS.supports && CSS.supports('overflow', 'clip'));
  function modoTemas() {
    const r = !REDUZ && clipOk && MQ_ROLA.matches && FAMS.length > 1 && !!algumaLoja;
    if (r === T.rola) return;
    T.rola = r;
    secTemas.classList.toggle('rola', r);
    btnPasseio.hidden = r;
    if (r) { clearTimeout(T.timer); $$('.chip-tema').forEach((b) => b.classList.remove('rodando')); rolT.agora(); }
    else { barrasFam.forEach((b) => { b.style.transform = ''; }); agenda(); }
  }
  if (algumaLoja && TEMAS.length) {
    // o relógio do próximo template (passeio) só começa quando este aparece de verdade (computador; no celular, o
    // celular); depois de mostrar o topo, o site desce até o cardápio
    const aoPronto = (q) => {
      if (q !== (CEL.matches ? qTcel : qTpc)) return;
      agenda();
      if ((T.passeio || T.rola) && !REDUZ) { clearTimeout(T.rolar); T.rolar = setTimeout(() => { qTpc.manda({ acao: 'rolar', alvo: '#cardapio' }); qTcel.manda({ acao: 'rolar', alvo: '#cardapio' }); }, 2600); }
    };
    qTpc = Quadro($('#temasPc'), { largura: 1280, altura: 800, aoPronto });
    qTcel = Quadro($('#temasCel'), { largura: 390, altura: 844, aoPronto });
    modoTemas();
    if (MQ_ROLA.addEventListener) MQ_ROLA.addEventListener('change', modoTemas); else if (MQ_ROLA.addListener) MQ_ROLA.addListener(modoTemas);
    // (no celular com toque o palco só mostra: mexer no site é na seção "Experimente" ou em tela cheia, sem prender o dedo)
    topoPronto.then(() => quandoPerto(secTemas, (perto) => {
      if (!perto || T.iniciado) return;
      T.iniciado = true; vivoPerto(qTpc, secTemas); vivoPerto(qTcel, secTemas);
      escolhe(T.tema, false);
      rolT.agora(); // chegou pelo meio da seção (link, recarga): a família certa
    }, '40% 0px'));
    quandoPerto(secTemas, (v) => { T.visivel = v; if (v) agenda(); else { clearTimeout(T.timer); $$('.chip-tema').forEach((b) => b.classList.remove('rodando')); } }, '-20% 0px');
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(T.timer); else agenda(); });
    // mouse em cima do site: o passeio espera; clicou dentro do site: o passeio para (ninguém perde a tela da mão)
    const palcoT = $('#temasPalco');
    palcoT.addEventListener('mouseenter', () => { clearTimeout(T.timer); clearTimeout(T.rolar); $$('.chip-tema').forEach((b) => b.classList.remove('rodando')); });
    palcoT.addEventListener('mouseleave', () => agenda());
    window.addEventListener('blur', () => setTimeout(() => { const a = document.activeElement; if (a && a.tagName === 'IFRAME' && palcoT.contains(a) && T.passeio) paraPasseio(); }, 0));
  } else escolhe(T.tema, false);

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

  /* ======================= a identidade desenhada (arte carregada sob demanda, montada pela rolagem) ======================= */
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
  // a vez de cada pedaço na montagem pela rolagem (--t de 0 a 1; o cartão leva o --p)
  const sorteio = (i) => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
  function vezes(svg, tipo) {
    if (tipo === 'pizza') {
      $$('.queijo', svg).forEach((g) => g.style.setProperty('--t', '.04'));
      const pecas = $$('.peca', svg).map((g, i) => [g, sorteio(i)]).sort((a, b) => a[1] - b[1]);
      pecas.forEach(([g], k) => g.style.setProperty('--t', (0.14 + (k / Math.max(1, pecas.length)) * 0.64).toFixed(3)));
      $$('.fio', svg).forEach((g) => g.style.setProperty('--t', '.82'));
    } else {
      const cams = $$('.pilha > .cam', svg); // de baixo para cima
      cams.forEach((g, k) => g.style.setProperty('--t', (0.05 + (k / Math.max(1, cams.length)) * 0.8).toFixed(3)));
    }
  }
  // o cartão monta com a rolagem até a pessoa mexer nele; depois, cada toque anima como sempre. Cada peça aparece
  // (e cai, se for peça ou camada) entre p = --t e p = --t + 1/9; só as que mudaram no quadro recebem estilo novo
  function montaRolando(caixa) {
    if (REDUZ) return;
    caixa.classList.add('rola');
    const queda = parseFloat(getComputedStyle(caixa).getPropertyValue('--queda')) || -64;
    const pecas = $$('.peca, .cam, .queijo, .fio', caixa).map((el) => ({ el, t: parseFloat(el.style.getPropertyValue('--t')) || 0, cai: !el.matches('.queijo, .fio'), s: -1 }));
    caixa._pecas = pecas;
    rolagem($('.arte-palco', caixa), (p) => {
      if (!caixa.classList.contains('rola')) return;
      // antes da vez: escondida (sem posição nem opacidade, que viram camadas a compor); caindo: posição e
      // opacidade; no lugar: sem nada
      for (const x of pecas) {
        const s = Math.round(Math.min(1, Math.max(0, (p - x.t) * 9)) * 48) / 48;
        if (s === x.s) continue;
        x.s = s;
        const st = x.el.style;
        st.visibility = s === 0 ? 'hidden' : '';
        st.opacity = s === 0 || s === 1 ? '' : s;
        if (x.cai) st.translate = s === 0 || s === 1 ? '' : '0 ' + ((1 - s) * queda).toFixed(1) + 'px';
      }
    }, { de: 1.08, ate: 0.52 }).agora();
  }
  const largaRolagem = (caixa) => {
    if (!caixa.classList.contains('rola')) return;
    caixa.classList.remove('rola');
    (caixa._pecas || []).forEach((x) => { x.el.style.visibility = ''; x.el.style.opacity = ''; x.el.style.translate = ''; });
    caixa._pecas = null;
  };
  function desenhaPizza(qual, quieta) {
    const A = window.PPArte;
    const svg = $('#pzSvg');
    A.pizza(svg, { sabores: [PZ.m1, PZ.m2], tamanho: 'grande', borda: 'catupiry' });
    svg.setAttribute('aria-label', 'Pizza desenhada: meia ' + A.nomeSabor(PZ.m1) + ', meia ' + A.nomeSabor(PZ.m2));
    if (qual != null) popa($('.metade.m' + qual, svg));
    else if (!REDUZ && !quieta) svg.animate([{ transform: 'rotate(-40deg) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.3,1.3,.5,1)' });
  }
  function montaPizza() {
    const A = window.PPArte;
    PZ.m1 = A.sabores[0].id; PZ.m2 = A.sabores[3].id;
    const pinta = () => {
      chipsDe($('#pzM1'), A.sabores, (id) => id === PZ.m1);
      chipsDe($('#pzM2'), A.sabores, (id) => id === PZ.m2);
    };
    pinta();
    desenhaPizza(null, true);
    vezes($('#pzSvg'), 'pizza');
    montaRolando($('#artePizza'));
    const caixa = $('#artePizza');
    $('#pzM1').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b || b.dataset.v === PZ.m1) return; largaRolagem(caixa); PZ.m1 = b.dataset.v; pinta(); desenhaPizza(0); EF.pulo(b, 0.6); });
    $('#pzM2').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b || b.dataset.v === PZ.m2) return; largaRolagem(caixa); PZ.m2 = b.dataset.v; pinta(); desenhaPizza(1); EF.pulo(b, 0.6); });
    const forno = $('#pzForno');
    forno.disabled = false;
    forno.addEventListener('click', () => { largaRolagem(caixa); proForno(forno); });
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
    const caixa = $('#arteLanche');
    LC.id = A.lanches[0].id;
    const pintaBase = () => chipsDe($('#lcBase'), A.lanches, (id) => id === LC.id);
    const pintaExtra = () => {
      const tira = A.tiraveis(LC.id).map((x) => ({ id: 't:' + x.id, nome: 'Sem ' + x.nome.toLowerCase() }));
      const mais = A.extras.map((x) => ({ id: 'a:' + x.id, nome: '+ ' + x.nome }));
      chipsDe($('#lcExtra'), tira.concat(mais), (id) => (id.startsWith('t:') ? LC.tira.includes(id.slice(2)) : LC.adicionais.some((a) => a.id === id.slice(2))));
    };
    pintaBase(); pintaExtra();
    desenhaLanche(false, false);
    vezes($('#lcSvg'), 'lanche');
    montaRolando(caixa);
    $('#lcBase').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b || b.dataset.v === LC.id) return; largaRolagem(caixa); LC.id = b.dataset.v; LC.tira = []; LC.adicionais = []; pintaBase(); pintaExtra(); desenhaLanche(true, false); });
    $('#lcExtra').addEventListener('click', (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      largaRolagem(caixa);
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
      if (!REDUZ) carregaGsap().catch(() => {});
    }).catch(() => { $('#desenho').hidden = true; });
  }, '60% 0px');

  /* ======================= gestão: uma noite na loja (a rolagem é o relógio, das 18h às 23h) ======================= */
  const quadro = $('#quadro'), trilhoG = $('#gestaoTrilho'), fixoG = $('.gestao-fixo', trilhoG);
  const tipoG = lojaPizza || !lojaLanche ? 'pizzaria' : 'hamburgueria';
  const COL = (st) => (st === 'saiu' || st === 'pronto' || st === 'concluido' ? 'rua' : st);
  const NOME_ST = { novo: 'novo', preparo: 'em preparo', forno: tipoG === 'pizzaria' ? 'no forno' : 'na chapa', saiu: 'saiu para entrega', pronto: 'pronto para retirar', concluido: 'concluído' };
  const INI = 18 * 60, FIM = 23 * 60, FECHA = 22 * 60 + 52;
  const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');
  const PAGS = ['Pix', 'Cartão', 'Dinheiro'];
  // a noite é sempre a mesma (sorteio com semente fixa): poucos pedidos no começo, o pico do jantar e o fim mais calmo
  const NOITE = (function () {
    let s = 20261204;
    const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const pega = (l) => l[Math.floor(rnd() * l.length)];
    const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const NOMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Eduarda', 'Felipe', 'Gabi', 'Heitor', 'Isa', 'João', 'Karina', 'Lucas', 'Marina', 'Nando', 'Olívia', 'Paulo', 'Rafaela', 'Sérgio', 'Tati', 'Vitor', 'Yasmin', 'Caio', 'Bia', 'Léo'];
    const BAIRROS = ['Centro', 'Jardim Paulista', 'Vila Nova', 'Boa Vista', 'Jardim América', 'Ipiranga', 'Vila Tibério', 'Campos Elíseos'];
    const ENT = ['Rafa', 'Duda', 'Beto'];
    const pizza = tipoG === 'pizzaria';
    const SAB = pizza ? ['Calabresa', 'Mussarela', 'Portuguesa', 'Frango com catupiry', 'Marguerita', 'Quatro queijos', 'Baiana'] : ['X-Bacon', 'X-Salada', 'Smash duplo', 'X-Tudo', 'Cheddar bacon', 'X-Frango'];
    const l = [];
    let t = INI + 3;
    while (t < FIM - 24) {
      const pico = Math.exp(-Math.pow((t - (20 * 60 + 15)) / 62, 2));
      const entrega = rnd() < 0.7, itens = [], conta = {};
      let total = 0;
      if (pizza) {
        const q = rnd() < 0.3 ? 2 : 1;
        for (let k = 0; k < q; k++) {
          const a = pega(SAB), b = !k && rnd() < 0.35 ? pega(SAB) : a;
          itens.push('Pizza ' + (b !== a ? a + ' / ' + b : a)); total += 54 + Math.round(rnd() * 26);
          conta[a] = (conta[a] || 0) + (b !== a ? 0.5 : 1); if (b !== a) conta[b] = (conta[b] || 0) + 0.5;
        }
        if (rnd() < 0.55) { itens.push('Refri 2 L'); total += 14; }
      } else {
        const q = 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < q; k++) { const a = pega(SAB); itens.push(a); total += 28 + Math.round(rnd() * 16); conta[a] = (conta[a] || 0) + 1; }
        if (rnd() < 0.6) { itens.push('Batata frita'); total += 18; }
      }
      if (entrega) total += 7;
      const pr = t + 2 + rnd() * 3, fo = pr + 7 + rnd() * 6, sa = fo + 9 + rnd() * 5;
      const r = rnd();
      l.push({ id: 'n' + l.length, codigo: Array.from({ length: 5 }, () => pega(LETRAS)).join(''), nome: pega(NOMES), bairro: entrega ? pega(BAIRROS) : '', modo: entrega ? 'entrega' : 'retirada', entregador: entrega ? pega(ENT) : '', itens: itens.join(' · '), total: total - 0.1, conta, pag: r < 0.47 ? 0 : r < 0.84 ? 1 : 2, chega: t, pr, fo, sa, fim: sa + (entrega ? 14 + rnd() * 10 : 8 + rnd() * 8) });
      t += 8.8 - pico * 7.4 + rnd() * 2.4;
    }
    return l;
  })();
  const stDe = (p, c) => (c < p.chega ? '' : c < p.pr ? 'novo' : c < p.fo ? 'preparo' : c < p.sa ? 'forno' : c < p.fim ? (p.modo === 'entrega' ? 'saiu' : 'pronto') : c < p.fim + 6 ? 'concluido' : '');
  const MEIAS = (FIM - INI) / 30;
  const binsFinais = new Array(MEIAS).fill(0);
  NOITE.forEach((p) => { binsFinais[Math.min(MEIAS - 1, Math.floor((p.chega - INI) / 30))]++; });
  const maxBin = Math.max(1, ...binsFinais);
  $('#numBarras').innerHTML = binsFinais.map((_, i) => '<rect x="' + (i * 30 + 2) + '" y="4" width="26" height="76" rx="2" style="transform:scaleY(0)"/>').join('');
  const barrasG = $$('#numBarras rect');
  $('#numTopTit').textContent = tipoG === 'pizzaria' ? 'Sabores da noite' : 'Mais pedidos da noite';
  if (tipoG !== 'pizzaria') { const h = $('.coluna[data-col="forno"] h3', quadro); h.firstChild.textContent = h.dataset.lanche + ' '; }
  // fechamento (o da noite inteira)
  (function () {
    const tot = NOITE.reduce((s, p) => s + p.total, 0), porPag = [0, 0, 0];
    NOITE.forEach((p) => { porPag[p.pag] += p.total; });
    $('#fechTotal').textContent = brl(tot);
    $('#fechPedidos').textContent = NOITE.length + ' pedidos · ticket médio ' + brl(tot / NOITE.length);
    $('#fechPag').innerHTML = PAGS.map((n, i) => '<li><span>' + n + '</span><i style="--p:' + (porPag[i] / tot).toFixed(3) + '"></i><em>' + Math.round((porPag[i] / tot) * 100) + '%</em></li>').join('');
  })();
  const cartoesG = new Map();
  let assinaturaG = '', topG = '', numG = '';
  const QUADRO_2X2 = window.matchMedia('(max-width: 900px)'); // o quadro vira 2 por 2: duas fileiras de colunas, dois cartões em cada
  const maxCartoes = () => (CEL.matches ? (window.innerHeight < 700 ? 1 : 2) : QUADRO_2X2.matches ? 2 : window.innerHeight < 820 ? 3 : 4);
  function cartaoNoite(p, st) {
    return '<div class="cartao-cab"><b>' + esc(p.codigo) + '</b><span>' + hhmm(p.chega) + '</span></div>' +
      '<span class="quem">' + esc(p.nome) + (p.modo === 'entrega' ? ' · ' + esc(p.bairro) : ' · retirada') + '</span>' +
      '<span class="itens">' + esc(p.itens) + '</span>' +
      '<span class="rod"><span>' + (st === 'saiu' ? 'com ' + esc(p.entregador) : st === 'concluido' ? (p.modo === 'entrega' ? 'entregue' : 'retirado') : esc(NOME_ST[st] || '')) + '</span><b>' + brl(p.total) + '</b></span>';
  }
  function desenhaNoite(c, anima) {
    const MAXC = maxCartoes();
    trilhoG.style.setProperty('--maxc', String(MAXC));
    const porCol = { novo: [], preparo: [], forno: [], rua: [] };
    NOITE.forEach((p) => { const st = stDe(p, c); if (st) porCol[COL(st)].push([p, st]); });
    // a coluna da rua mostra primeiro quem ainda está na rua (os concluídos vão para o fim)
    porCol.rua.sort((a, b) => (a[1] === 'concluido') - (b[1] === 'concluido') || a[0].chega - b[0].chega);
    const sig = Object.keys(porCol).map((k) => k + ':' + porCol[k].slice(0, MAXC).map(([p, st]) => p.id + st).join(',') + '+' + porCol[k].length).join('|');
    if (sig === assinaturaG) return;
    assinaturaG = sig;
    const antes = new Map(anima ? $$('.cartao', quadro).map((el) => [el.dataset.id, el.getBoundingClientRect()]) : []);
    Object.keys(porCol).forEach((k) => {
      const col = $('.coluna[data-col="' + k + '"]', quadro), box = $('.cartoes', col), lista = porCol[k];
      $('h3 span', col).textContent = lista.filter(([, st]) => st !== 'concluido').length;
      const els = lista.slice(0, MAXC).map(([p, st]) => {
        let el = cartoesG.get(p.id);
        if (!el) { el = document.createElement('div'); el.className = 'cartao'; el.dataset.id = p.id; cartoesG.set(p.id, el); }
        if (el.dataset.st !== st) { el.dataset.st = st; el.innerHTML = cartaoNoite(p, st); el.setAttribute('aria-label', 'Pedido ' + p.codigo + ', ' + p.nome + ', ' + (NOME_ST[st] || '')); }
        return el;
      });
      els.forEach((el, i) => { if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null); });
      while (box.children.length > els.length) box.lastChild.remove();
      const extra = lista.length - els.length;
      let mais = $('.mais-cartoes', col);
      if (extra > 0) { if (!mais) { mais = document.createElement('p'); mais.className = 'mais-cartoes'; col.appendChild(mais); } mais.textContent = '+ ' + extra + (extra > 1 ? ' pedidos' : ' pedido'); } else if (mais) mais.remove();
      let vazio = $('.coluna-vazia', col);
      if (!els.length && !vazio) { vazio = document.createElement('p'); vazio.className = 'coluna-vazia'; vazio.textContent = 'nenhum agora'; col.appendChild(vazio); }
      if (els.length && vazio) vazio.remove();
    });
    if (!anima || REDUZ) return;
    // FLIP: quem mudou de coluna desliza do lugar antigo; quem chegou entra caindo, com o aviso de pedido novo
    $$('.cartao', quadro).forEach((el) => {
      const a = antes.get(el.dataset.id);
      if (!a) { el.animate([{ transform: 'translateY(-18px) scale(.95)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.3,1.4,.5,1)' }); if (el.dataset.st === 'novo') { el.classList.add('novo-chegou'); setTimeout(() => el.classList.remove('novo-chegou'), 1600); } return; }
      const b = el.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3,1.2,.5,1)' });
    });
  }
  function numerosNoite(c) {
    let n = 0, v = 0;
    const bins = new Array(MEIAS).fill(0), conta = {};
    NOITE.forEach((p) => {
      if (p.chega > c) return;
      n++; v += p.total; bins[Math.min(MEIAS - 1, Math.floor((p.chega - INI) / 30))]++;
      Object.keys(p.conta).forEach((k) => { conta[k] = (conta[k] || 0) + p.conta[k]; });
    });
    const sig = n + '|' + Math.floor((c - INI) / 30);
    if (sig === numG) return;
    numG = sig;
    const nb = $('#numeros');
    $('[data-num="pedidos"]', nb).textContent = n.toLocaleString('pt-BR');
    $('[data-num="vendas"]', nb).textContent = brl0(v);
    $('[data-num="ticket"]', nb).textContent = n ? brl(v / n) : '—';
    const agora = Math.min(MEIAS - 1, Math.floor((c - INI) / 30));
    barrasG.forEach((r, i) => { r.style.transform = 'scaleY(' + (bins[i] / maxBin).toFixed(3) + ')'; r.classList.toggle('agora', i === agora && c < FIM); });
    const top = Object.keys(conta).map((k) => [k, conta[k]]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const topMax = top.length ? top[0][1] : 1;
    const ordem = top.map((x) => x[0]).join('|');
    if (ordem !== topG) { topG = ordem; $('#numTop').innerHTML = top.map((x) => '<li><span>' + esc(x[0]) + '</span><small></small><i></i></li>').join(''); }
    $$('#numTop li').forEach((li, i) => { const x = top[i]; $('small', li).textContent = String(Math.round(x[1] * 10) / 10).replace('.', ','); $('i', li).style.setProperty('--p', (x[1] / topMax).toFixed(3)); });
  }
  let rolaG = false, ultC = -1, ultHora = '', ultQuadroG = 0, depoisG = 0;
  const SEGURA = 0.86; // a noite acaba nesse ponto do trilho; o resto segura o fechamento na tela antes de o painel soltar
  const relogioG = $('#relogio b'), diaG = $('#appDia');
  // o relógio anda a cada quadro; os cartões e os números, no máximo a cada 120 ms (rolando rápido, os minutos do
  // meio são pulados e o quadro termina sempre no minuto certo). Remontar a cada quadro engasgava o Android barato.
  function horaG(p, anima) {
    const q = Math.min(1, p / SEGURA), c = INI + q * (FIM - INI);
    const h = hhmm(c);
    if (h !== ultHora) { ultHora = h; relogioG.textContent = h; }
    diaG.style.transform = 'scaleX(' + q.toFixed(3) + ')';
    if (Math.floor(c) === ultC) return;
    clearTimeout(depoisG);
    const agora = performance.now();
    if (anima && agora - ultQuadroG < 120) { depoisG = setTimeout(() => horaG(p, anima), 120 - (agora - ultQuadroG)); return; }
    ultQuadroG = agora;
    ultC = Math.floor(c);
    desenhaNoite(c, anima);
    numerosNoite(c);
    $('#fechamento').classList.toggle('on', c >= FECHA);
  }
  if (!REDUZ) {
    rolaG = true;
    trilhoG.classList.add('rola');
    rolagem(trilhoG, (p) => horaG(p, true), { fixo: fixoG });
    window.addEventListener('resize', () => { assinaturaG = ''; ultC = -1; }, { passive: true });
  }
  horaG(REDUZ ? 0.6 * SEGURA : 0, false); // "reduzir movimento": a loja às 21h, cheia, parada
  if (algumaLoja) {
    const lj = lojaPizza || lojaLanche;
    $('#quadroLoja').textContent = lj.nome;
    $('#demoLink').href = lj.site + '/_demo';
    if (lojaPizza && lojaLanche) { const a = $('#demoLanche'); a.hidden = false; a.href = lojaLanche.site + '/_demo'; }
  } else $('.gestao-cta').hidden = true;

  /* ======================= depois do pedido: o cliente e o entregador no mesmo ritmo ======================= */
  const trilhoE = $('#entregaTrilho'), fixoE = $('.entrega-fixo', trilhoE), cli = $('#cliApp'), entMapa = $('#entMapa');
  if (algumaLoja) $('#cliLoja').textContent = (lojaPizza || lojaLanche).nome;
  // o mapa do cliente é o mesmo desenho do app do entregador, com a mesma moto
  const cliMapa = entMapa.cloneNode(true);
  cliMapa.removeAttribute('id'); cliMapa.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  $('#cliMapa').appendChild(cliMapa);
  const motos = [$('.ent-moto', entMapa), $('.ent-moto', cliMapa)];
  const rotaE = $('.ent-rota', entMapa), ptsE = [];
  if (rotaE.getTotalLength) { const tot = rotaE.getTotalLength(); for (let i = 0; i <= 60; i++) { const pt = rotaE.getPointAtLength((tot * i) / 60); ptsE.push([pt.x, pt.y]); } }
  // etapas: [começa em, título no celular do cliente, linha de cima, o que o entregador vê]
  const ETAPAS = [[0, 'Pedido recebido', 'Previsão 19:45', 'Aguardando o pedido'], [0.12, 'Em preparo', 'Previsão 19:45', 'Pedido em preparo'], [0.27, tipoG === 'pizzaria' ? 'No forno' : 'Na chapa', 'Previsão 19:44', 'Sai em instantes'], [0.42, 'Saiu para entrega', 'Chega às 19:44', 'Em entrega · 2,4 km'], [0.9, 'Entregue', 'Entregue às 19:44', 'Entrega feita às 19:44']];
  if (tipoG !== 'pizzaria') { $$('#cliEtapas li')[2].textContent = 'Na chapa'; $$('#entregaLinha li')[2].querySelector('b').textContent = 'Na chapa'; }
  const SAI = 0.42, CHEGA = 0.88;
  let etapaE = -1;
  function aoRolarE(p) {
    let k = 0;
    ETAPAS.forEach((e, i) => { if (p >= e[0]) k = i; });
    if (k !== etapaE) {
      const antes = etapaE;
      etapaE = k;
      $('#cliTit').textContent = ETAPAS[k][1];
      $('#cliPrev').textContent = ETAPAS[k][2];
      $('#entTopoTxt').textContent = ETAPAS[k][3];
      $$('#cliEtapas li').forEach((li, i) => { li.classList.toggle('feito', i < k || k === ETAPAS.length - 1); li.classList.toggle('agora', i === k && k < ETAPAS.length - 1); });
      $$('#entregaLinha li').forEach((li, i) => { li.classList.toggle('feito', i < k); li.classList.toggle('agora', i === k); });
      cli.classList.toggle('saiu', k >= 3);
      cli.classList.toggle('entregue', k >= 4);
      $('#cliEntTxt').textContent = k < 3 ? 'vai levar o seu pedido' : k < 4 ? 'está a caminho' : 'entregou às 19:44';
      const bt = $('#entBtn');
      bt.classList.toggle('feito', k >= 4); bt.textContent = k >= 4 ? 'Entregue ✓' : 'Entreguei';
      if (antes >= 0 && !REDUZ) $('#cliTit').animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    const q = Math.min(1, Math.max(0, (p - SAI) / (CHEGA - SAI)));
    if (ptsE.length) {
      const x = q * (ptsE.length - 1), i = Math.floor(x), f = x - i, a = ptsE[i], b = ptsE[Math.min(ptsE.length - 1, i + 1)];
      const tr = 'translate(' + (a[0] + (b[0] - a[0]) * f).toFixed(1) + ' ' + (a[1] + (b[1] - a[1]) * f).toFixed(1) + ')';
      motos.forEach((m) => m.setAttribute('transform', tr));
    }
    const fim = ETAPAS.length - 1;
    const linha = k >= fim ? 1 : (k + (p - ETAPAS[k][0]) / (ETAPAS[k + 1][0] - ETAPAS[k][0])) / fim;
    $('#entregaLinha').style.setProperty('--p', Math.min(1, linha).toFixed(3));
  }
  if (!REDUZ) { trilhoE.classList.add('rola'); rolagem(trilhoE, aoRolarE, { fixo: fixoE }); }
  aoRolarE(REDUZ ? 0.62 : 0); // "reduzir movimento": o pedido a caminho, parado no meio da rota

  /* ======================= salão: o rodízio passando nas mesas ======================= */
  const palcoS = $('#salaoPalco'), mesa7 = $('#mesa7'), avisoS = $('#salaoAviso');
  let sinal = 'sim', sinalManual = false;
  function poeSinal(s) {
    if (s === sinal) return;
    sinal = s;
    palcoS.dataset.sinal = s;
    $$('.tab-botoes button', palcoS).forEach((b) => b.setAttribute('aria-pressed', b.dataset.s === s ? 'true' : 'false'));
    mesa7.classList.remove('s-sim', 's-pausa', 's-doce', 'pode');
    mesa7.classList.add('s-' + s);
    if (s === 'sim') mesa7.classList.add('pode');
    if (REDUZ || !mesa7.animate) return;
    mesa7.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 560, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    avisoS.animate([{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  $('.tab-botoes', palcoS).addEventListener('click', (e) => { const b = e.target.closest('button[data-s]'); if (!b) return; sinalManual = true; poeSinal(b.dataset.s); EF.pulo(b, 0.5); });
  // até a pessoa tocar, a rolagem passa pelos três sinais (a mesa pede pausa e depois só doce)
  if (!REDUZ) rolagem(palcoS, (p) => { if (!sinalManual) poeSinal(p < 0.4 ? 'sim' : p < 0.72 ? 'pausa' : 'doce'); }, { de: 0.92, ate: 0.28 });
  }
  requestAnimationFrame(() => setTimeout(resto, 0));
})();
