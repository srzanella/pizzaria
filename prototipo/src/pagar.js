/* Pagar agora — pagamento online do pedido na conta Mercado Pago da loja (pagamentos.js no servidor).
   Igual na pizzaria e na hamburgueria. O checkout (app.js / lanches.js) mostra a forma "Pagar agora" quando a loja
   ligou (PagarPP.ativo); o pedido vai pelo WhatsApp como sempre e o acompanhamento (pedidos.js) desenha aqui o bloco
   de pagamento: Pix com QR e copia-e-cola, ou cartão pela página do Mercado Pago. O "pago" chega ao vivo, pelo mesmo
   aviso do acompanhamento. Sem servidor ou com o pagamento desligado, nada disto aparece. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => (+v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const hhmm = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const CSS = '.ac-pagar{display:grid;gap:10px;text-align:left;background:var(--sup,#fff);border-radius:18px;padding:14px 16px;box-shadow:var(--sombra,0 2px 10px rgba(0,0,0,.08))}' +
    '.ac-pagar h3{font-size:18px;margin:0;display:flex;align-items:center;gap:8px}.ac-pagar p{margin:0;color:var(--texto-2,#555);font-size:14px}' +
    '.ac-pagar .pg-botoes{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ac-pagar .pg-botoes .btn{width:100%}' +
    '.ac-pagar .pg-qr{display:grid;justify-items:center;gap:8px}.ac-pagar .pg-qr img{width:200px;height:200px;image-rendering:pixelated;background:#fff;border-radius:12px;padding:6px}' +
    '.ac-pagar .pg-copia{width:100%;font:12px/1.3 ui-monospace,Consolas,monospace;min-height:64px;border-radius:12px;border:1px solid var(--linha,#ddd);padding:8px;resize:none}' +
    '.ac-pagar.pg-ok{background:#E8F6EC}.ac-pagar.pg-ok h3{color:#1E7A3C}.ac-pagar .pg-erro{color:var(--tomate,#B3261E);font-weight:700}' +
    '.ac-pagar .pg-selo{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:#1E7A3C;color:#fff;font-size:15px}';
  const estilo = document.createElement('style'); estilo.id = 'pp-pagar-css'; estilo.textContent = CSS; document.head.appendChild(estilo);

  const P = { ativo: false, pix: false, cartao: false, prazoMin: null, estado: new Map() };
  const pronto = (window.PedidosPP ? PedidosPP.pronto : Promise.resolve(false)).then(() => {
    if (!(window.PedidosPP && PedidosPP.servidor)) return;
    return fetch('/api/pagar/info', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (j && j.online) Object.assign(P, { ativo: true, pix: !!j.pix, cartao: !!j.cartao, prazoMin: j.prazoMin });
    });
  }).catch(() => {});
  async function api(met, url) {
    const r = await fetch(url, { method: met, cache: 'no-store', credentials: 'same-origin', headers: met === 'POST' ? { 'Content-Type': 'application/json' } : {}, body: met === 'POST' ? '{}' : undefined });
    let j = null; try { j = await r.json(); } catch (e) { /* sem corpo */ }
    if (!r.ok) throw new Error((j && j.erro) || 'Não deu certo agora (' + r.status + ').');
    return j;
  }
  const subtitulo = () => [P.pix ? 'Pix' : '', P.cartao ? 'cartão' : ''].filter(Boolean).join(' ou ') + (P.prazoMin ? ' · até ' + P.prazoMin + ' min depois de pedir' : '');

  // o bloco do acompanhamento: v é o pedido público (com v.pagamento quando é pago pelo site)
  function desenha(caixa, v, token) {
    const el = caixa && $('.ac-pagar', caixa);
    if (!el) return;
    const pg = v && v.pagamento;
    if (!pg || v.status === 'cancelado') { el.hidden = true; return; }
    const st = P.estado.get(token) || {};
    P.estado.set(token, st);
    el.hidden = false;
    el.classList.toggle('pg-ok', !!pg.pago);
    if (pg.pago) { el.innerHTML = '<h3><span class="pg-selo" aria-hidden="true">✓</span>Pagamento confirmado</h3><p>' + (pg.metodo === 'pix' ? 'Pix' : pg.metodo === 'cartao' ? 'Cartão' : 'Pago') + ' pelo site · ' + brl(v.total) + '. É só esperar o pedido.</p>'; return; }
    if (pg.estado === 'vencido') { el.innerHTML = '<h3>Pague na ' + (v.modo === 'retirada' ? 'retirada' : 'entrega') + '</h3><p>O prazo para pagar pelo site acabou. Sem problema: o pedido segue e você paga quando receber.</p>'; return; }
    if (v.status === 'concluido') { el.hidden = true; return; }
    let h = '<h3>Pagar agora · ' + brl(v.total) + '</h3>';
    h += pg.estado === 'recusado' ? '<p class="pg-erro">O pagamento não foi aprovado. Tente de novo, com Pix ou outro cartão.</p>' : pg.estado === 'divergente' ? '<p class="pg-erro">Recebemos um valor diferente do pedido. A loja vai conferir com você.</p>' : '<p>Direto para a conta da loja, pelo Mercado Pago' + (pg.venceEm ? ', até ' + hhmm(pg.venceEm) : '') + '.</p>';
    if (st.qr) {
      h += '<div class="pg-qr">' + (st.qr.imagem ? '<img src="' + esc(st.qr.imagem) + '" alt="QR Code do Pix">' : '') + '<textarea class="pg-copia" readonly aria-label="Pix copia e cola">' + esc(st.qr.copia) + '</textarea>' +
        '<button type="button" class="btn btn-verde" data-pagar="copiar">Copiar o código Pix</button><p>Abra o app do seu banco, escolha Pix copia e cola (ou leia o QR) e confirme. A confirmação aparece aqui sozinha.</p></div>';
    } else {
      h += '<div class="pg-botoes">' + (P.pix || !P.ativo ? '<button type="button" class="btn btn-verde" data-pagar="pix"' + (st.ocupado ? ' disabled' : '') + '>' + (st.ocupado === 'pix' ? 'Gerando…' : 'Pagar com Pix') + '</button>' : '') +
        (P.cartao || !P.ativo ? '<button type="button" class="btn" data-pagar="cartao"' + (st.ocupado ? ' disabled' : '') + '>' + (st.ocupado === 'cartao' ? 'Abrindo…' : 'Cartão') + '</button>' : '') + '</div>';
    }
    if (st.erro) h += '<p class="pg-erro" role="alert">' + esc(st.erro) + '</p>';
    el.innerHTML = h;
    el.onclick = (e) => {
      const b = e.target.closest('[data-pagar]');
      if (!b) return;
      if (b.dataset.pagar === 'copiar') {
        const t = $('.pg-copia', el);
        (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(() => { b.textContent = 'Código copiado ✓'; }, () => { t.select(); document.execCommand && document.execCommand('copy'); b.textContent = 'Código copiado ✓'; });
        return;
      }
      paga(b.dataset.pagar, caixa, v, token);
    };
  }
  async function paga(como, caixa, v, token) {
    const st = P.estado.get(token) || {};
    st.ocupado = como; st.erro = ''; P.estado.set(token, st); desenha(caixa, v, token);
    try {
      const j = await api('POST', '/api/pagar/' + token + '/' + como);
      if (como === 'cartao' && j.link) { location.href = j.link; return; }
      if (j.qr) st.qr = j.qr;
      if (j.pago) v = Object.assign({}, v, { pagamento: Object.assign({}, v.pagamento, { pago: true, estado: 'pago' }) });
    } catch (e) { st.erro = e.message; }
    st.ocupado = null;
    desenha(caixa, v, token);
  }
  // abrindo o acompanhamento de novo com o Pix já gerado: o mesmo QR (enquanto vale)
  async function carrega(caixa, v, token) {
    if (!v || !v.pagamento || v.pagamento.pago || P.estado.has(token)) return desenha(caixa, v, token);
    P.estado.set(token, {});
    try { const j = await api('GET', '/api/pagar/' + token); if (j.qr) P.estado.get(token).qr = j.qr; } catch (e) { /* desenha sem o QR */ }
    desenha(caixa, v, token);
  }

  window.PagarPP = {
    pronto,
    get ativo() { return P.ativo; },
    get pix() { return P.pix; },
    get cartao() { return P.cartao; },
    // a forma de pagamento do checkout: [id, nome, explicação]
    forma: () => ['online', 'Pagar agora', subtitulo() || 'Pix ou cartão pelo site'],
    desenha: carrega
  };
})();
