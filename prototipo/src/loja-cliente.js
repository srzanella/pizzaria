/* Primeira tela e atalhos da loja do cliente (pizza e hamburgueria; CSS em src/loja-cliente.css):
   - faixa de informações logo abaixo do cabeçalho (#lojaInfo): situação da loja ("Aberto · fecha 23h00", espelho do
     #status que o app já calcula), taxa de entrega (a partir de / faixa), tempo de entrega e de retirada e pedido
     mínimo, com os dados do cardápio publicado (pp-data);
   - barra de baixo no celular (#barraCel): Cardápio, Pedidos (o pedido em andamento, ou a conta com os pedidos
     anteriores) e o pedido (o #fab do app ocupa a metade direita da barra quando tem algo no pedido ou "Pedir de
     novo"; vazio, o botão "Pedido" abre a gaveta do mesmo jeito).
   Não depende do app: lê o pp-data, observa o #status e chama o #fab, o PedidosPP e o ContaPP quando existem. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const raiz = document.documentElement;
  const mesa = !!(window.MesaPP && MesaPP.ativo);
  let D = {};
  try { D = JSON.parse(($('#pp-data') || {}).textContent || '{}'); } catch (e) { D = {}; }
  const C = D.config || {};
  const brl = (v) => (Math.round(v * 100) % 100 ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'R$ ' + Math.round(v));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICO = {
    moto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="17" r="3"/><circle cx="18.5" cy="17" r="3"/><path d="M8.5 17h6l3-7h-4M5.5 17l3-6h4l2 6M14 6h3"/></svg>',
    relogio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    loja: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M4 10h16l-1.5-5h-13zM5 10v9h14v-9M10 19v-5h4v5"/></svg>',
    cesta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M5 9h14l-1.4 10H6.4zM9 9V7a3 3 0 0 1 6 0v2"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
    recibo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"/></svg>'
  };

  /* ---------- faixa de informações ---------- */
  function taxaTexto() {
    const fx = ((D.entrega && D.entrega.faixas) || []).map((f) => +f.taxa).filter((v) => Number.isFinite(v));
    if (!fx.length) return '';
    const min = Math.min(...fx), max = Math.max(...fx);
    if (max === 0) return 'Entrega grátis';
    if (min === max) return 'Entrega ' + brl(min);
    return min === 0 ? 'Entrega grátis a ' + brl(max) : 'Entrega ' + brl(min) + ' a ' + brl(max);
  }
  function montaInfo() {
    const box = $('#lojaInfo');
    if (!box) return;
    if (mesa) { box.hidden = true; return; }
    const st = $('#status');
    const partes = ['<span class="li-status" id="lojaInfoStatus"><i></i><span>' + esc(st ? st.textContent : '') + '</span></span>'];
    const taxa = taxaTexto();
    if (taxa) partes.push('<span>' + ICO.moto + esc(taxa) + '</span>');
    if (C.tempoEntrega) partes.push('<span>' + ICO.relogio + esc(C.tempoEntrega) + '</span>');
    if (C.tempoRetirada) partes.push('<span>' + ICO.loja + 'Retirada ' + esc(C.tempoRetirada) + '</span>');
    if (+C.pedidoMinimo > 0) partes.push('<span>' + ICO.cesta + 'Mín. ' + esc(brl(+C.pedidoMinimo)) + '</span>');
    box.innerHTML = partes.join('');
    if (st) {
      const copia = () => {
        const el = $('#lojaInfoStatus');
        if (!el) return;
        const txt = st.textContent.trim();
        el.lastElementChild.textContent = txt;
        el.classList.toggle('aberto', st.classList.contains('aberto'));
        el.classList.toggle('fechado', !st.classList.contains('aberto') && /^fechado/i.test(txt));
      };
      copia();
      new MutationObserver(copia).observe(st, { attributes: true, childList: true, subtree: true, characterData: true });
    }
  }

  /* ---------- barra de baixo (celular) ---------- */
  function pedidoEmAndamento() {
    try {
      const u = JSON.parse(localStorage.getItem('pp-ultimoPedido') || 'null');
      return u && /^[A-Za-z0-9]{16,40}$/.test(String(u.token || '')) && Date.now() - u.em < 10 * 3600e3 ? u.token : null;
    } catch (e) { return null; }
  }
  function abrePedidos() {
    const t = pedidoEmAndamento();
    if (t && window.PedidosPP && PedidosPP.servidor) { location.hash = '#acompanhar/' + t; return; }
    if (window.ContaPP && ContaPP.ativa) { ContaPP.entrar(); return; }
    const fab = $('#fab');
    if (fab && fab.classList.contains('denovo')) { fab.click(); return; }
    aviso('Você ainda não fez pedidos neste aparelho.');
  }
  function aviso(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(aviso.t); aviso.t = setTimeout(() => t.classList.remove('on'), 2600);
  }
  function irCardapio() {
    const alvo = $('#cardapio');
    if (!alvo) return;
    const reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    alvo.scrollIntoView({ behavior: reduz ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', '#cardapio');
  }
  function montaBarra() {
    const barra = $('#barraCel');
    if (!barra || mesa) return;
    barra.innerHTML =
      '<button type="button" data-bc="cardapio">' + ICO.menu + '<span>Cardápio</span></button>' +
      '<button type="button" data-bc="pedidos">' + ICO.recibo + '<span>Pedidos</span></button>' +
      '<button type="button" data-bc="sacola" class="bc-sacola" aria-label="Abrir o pedido (vazio)">' + ICO.cesta + '<span>Pedido</span></button>';
    barra.hidden = false;
    raiz.classList.add('com-barra');
    barra.addEventListener('click', (e) => {
      const b = e.target.closest('[data-bc]');
      if (!b) return;
      if (b.dataset.bc === 'cardapio') irCardapio();
      else if (b.dataset.bc === 'pedidos') abrePedidos();
      else { const fab = $('#fab'); if (fab) fab.click(); }
    });
  }

  // o script vem depois de toda a marcação da página: preenche já, antes da primeira pintura
  montaInfo(); montaBarra();
  window.PPLoja = { refaz: montaInfo };
})();
