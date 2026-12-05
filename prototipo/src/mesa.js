/* Modo mesa (SALAO.md): o mesmo site de pedidos, aberto pelo QR Code da mesa (/m/<código>) ou num tablet pareado
   (/tablet). O servidor manda a página com o cardápio do SALÃO (preços do salão, sem promoções) e o bloco pp-mesa.
   Fora do modo mesa este arquivo não faz nada (window.MesaPP.ativo = false) e o site segue igual.

   O que fica aqui (igual nos dois sites, pizza e lanche):
   - a barra da mesa ("Mesa 7", chamar garçom, pedir a conta, minha conta, rodízio na pizzaria) e a faixa de aviso
     (pedidos indisponíveis, cozinha fechada);
   - as folhas: minha conta (rodadas com o status, subtotal, taxa de serviço opcional e total), rodízio (sabores, fatias
     a caminho) e configurações do tablet (PIN da loja, recarregar, sair do modo mesa);
   - o envio da rodada (POST /api/mesa/<t>/pedidos, no mesmo formato de itens do pedido de delivery) e a atualização do
     estado a cada 15 s com a página visível, e logo depois de cada ação;
   - tablet: pareamento pelo código de 6 números da gestão, tela cheia, tela sempre acesa (Wake Lock, só em https) e,
     depois de 2 minutos sem toque, sacola limpa e tela de descanso.
   O site (app.js / lanches.js) cuida do checkout: troca o "Concluir no WhatsApp" por "Enviar para a cozinha" e chama
   MesaPP.enviar com o pedido. */
(function () {
  'use strict';
  const bloco = document.getElementById('pp-mesa');
  let cfg = null;
  try { cfg = bloco ? JSON.parse(bloco.textContent) : null; } catch (e) { cfg = null; }
  const mQR = location.pathname.match(/^\/m\/([A-Za-z0-9_-]{8,40})\/?$/);
  const TABLET = /^\/tablet\/?$/.test(location.pathname);
  if (!(cfg && cfg.ativo && (mQR || TABLET))) { window.MesaPP = { ativo: false }; return; }

  const raiz = document.documentElement;
  raiz.classList.add('mesa');
  if (TABLET) raiz.classList.add('mesa-tablet');

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const FMT_BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const brl = (v) => FMT_BRL.format(v || 0);
  const hora = (t) => { const d = new Date(t); return isNaN(d) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const DESCANSO_MS = 120000; // tablet: 2 minutos sem toque
  const ATUALIZA_MS = 15000;

  const S = {
    token: mQR ? mQR[1] : null, // código da mesa (o do QR); no tablet vem do pareamento
    estado: null, ctx: null, pin: false, rodando: false, folha: null, busca: '', chamando: false, chamadoLocal: null,
    versaoVista: null, ultimoToque: Date.now(), descanso: false, telaCheiaFeita: false, lock: null, pinOk: false, timerSegura: 0,
    sinalPend: null, sinalSeq: 0, mede: null
  };
  const ctx = () => S.ctx || {};
  const toast = (m) => (ctx().toast ? ctx().toast(m) : null);
  const nomeLoja = () => (ctx().nomeLoja ? ctx().nomeLoja() : document.title);
  const ehPizza = () => !!ctx().rodizio;

  async function api(metodo, url, corpo) {
    let r;
    try {
      r = await fetch(url, { method: metodo, credentials: 'same-origin', cache: 'no-store', headers: corpo ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
    } catch (e) { throw Object.assign(new Error('Sem conexão com a loja. Confira a internet e tente de novo.'), { status: 0 }); }
    let j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok) throw Object.assign(new Error((j && j.erro) || 'Não deu certo agora. Tente de novo.'), { status: r.status });
    return j || {};
  }

  /* ---------------- ícones ---------------- */
  const svg = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
  const ICO = {
    sino: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    conta: svg('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
    lista: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
    fatia: svg('<path d="M12 3 3.5 19.5Q12 23 20.5 19.5z"/><circle cx="11" cy="12" r="1.3"/><circle cx="13.5" cy="16.5" r="1.3"/><circle cx="9" cy="17" r="1.1"/>'),
    cheia: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    ok: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    pausa: svg('<rect x="6.5" y="5" width="3.5" height="14" rx="1"/><rect x="14" y="5" width="3.5" height="14" rx="1"/>'),
    doce: svg('<path d="M5.5 11.5h13l-2 8.5h-9z"/><path d="M6 11.5a6 6 0 0 1 12 0"/><path d="M12 5.5V3.5"/>')
  };

  /* ---------------- sinal da mesa no rodízio "passando nas mesas" (SALAO.md) ----------------
     Pode trazer (padrão) / Pausa / Só doce. Só aparece com o rodízio da mesa aberto e o modelo "passando" ou "ambos". */
  const SINAIS = {
    sim: { nome: 'Pode trazer', grande: 'PODE TRAZER', ico: 'ok', explica: 'Os garçons oferecem na sua mesa as pizzas que estão passando.' },
    pausa: { nome: 'Pausa', grande: 'PAUSA', ico: 'pausa', explica: 'Os garçons não oferecem pizza na sua mesa até você mudar o sinal.' },
    doce: { nome: 'Só doce', grande: 'SÓ DOCE', ico: 'doce', explica: 'Os garçons só oferecem as pizzas doces na sua mesa.' }
  };
  const ORDEM_SINAIS = ['sim', 'pausa', 'doce'];
  const modeloRod = () => { const e = S.estado; return (e && e.conta && e.conta.rodizio && e.conta.rodizio.modelo) || (e && e.rodizio && e.rodizio.modelo) || 'pedido'; };
  // a mesa usa o sinal? (rodízio aberto na conta e a loja com garçons passando nas mesas)
  const passa = () => { const e = S.estado; return !!(e && !e.indisponivel && e.rodizio && e.conta && e.conta.rodizio && ehPizza() && ['passando', 'ambos'].includes(modeloRod())); };
  const sinalAtual = () => { const s = S.sinalPend || (S.estado && S.estado.conta && S.estado.conta.rodizio && S.estado.conta.rodizio.sinal) || 'sim'; return SINAIS[s] ? s : 'sim'; };

  /* ---------------- montagem: barra, faixa, folha e tela ---------------- */
  function montaDom() {
    if ($('#mesaTopo')) return;
    const topo = document.createElement('div');
    topo.className = 'mesa-topo';
    topo.id = 'mesaTopo';
    topo.innerHTML = '<div class="mesa-barra" role="region" aria-label="Mesa">' +
      '<button class="mesa-num" id="mesaNum" type="button"' + (TABLET ? ' aria-label="Mesa (segure 3 segundos para as configurações do tablet)"' : ' tabindex="-1"') + '><small>Mesa</small><b id="mesaNumero">…</b></button>' +
      '<div class="mesa-acoes">' +
      '<button type="button" data-mesa="garcom">' + ICO.sino + '<span class="longo">Chamar garçom</span><span class="curto">Garçom</span></button>' +
      '<button type="button" data-mesa="pedir-conta">' + ICO.conta + '<span class="longo">Pedir a conta</span><span class="curto">Pedir conta</span></button>' +
      '<button type="button" data-mesa="rodizio" hidden>' + ICO.fatia + '<span class="longo">Rodízio</span><span class="curto">Rodízio</span></button>' +
      '<button type="button" data-mesa="conta">' + ICO.lista + '<span class="longo">Minha conta</span><span class="curto">Minha conta</span><em class="mesa-badge" id="mesaTotal" hidden></em></button>' +
      (TABLET ? '<button type="button" class="mesa-cheia" data-mesa="tela-cheia" aria-label="Tela cheia">' + ICO.cheia + '</button>' : '') +
      '</div></div>' +
      '<button class="mesa-sinal" id="mesaSinal" type="button" data-mesa="sinal" hidden></button>' +
      '<div class="mesa-faixa" id="mesaFaixa" role="status" hidden></div>';
    document.body.insertBefore(topo, document.body.firstChild);
    const f = document.createElement('div');
    f.className = 'mesa-veu';
    f.id = 'mesaVeu';
    f.hidden = true;
    f.innerHTML = '<section class="mesa-folha" role="dialog" aria-modal="true" aria-labelledby="mesaFolhaTit"><header><h3 id="mesaFolhaTit" tabindex="-1"></h3><button class="mesa-fechar" type="button" data-mesa="fechar" aria-label="Fechar">×</button></header><div class="mesa-folha-corpo" id="mesaFolhaCorpo"></div></section>';
    document.body.appendChild(f);
    const t = document.createElement('div');
    t.className = 'mesa-tela';
    t.id = 'mesaTela';
    t.hidden = true;
    document.body.appendChild(t);
    if (TABLET) {
      // moldura grossa da cor do sinal, para ver de longe (não recebe toques)
      const m = document.createElement('div');
      m.className = 'mesa-moldura';
      m.setAttribute('aria-hidden', 'true');
      document.body.appendChild(m);
    }
    // a altura da barra (com a faixa e, no tablet, a moldura) empurra o topo do site para baixo
    const mede = () => raiz.style.setProperty('--mesa-topo', (topo.offsetHeight + (TABLET && raiz.classList.contains('mesa-com-sinal') ? 16 : 0)) + 'px');
    S.mede = mede;
    if (window.ResizeObserver) new ResizeObserver(mede).observe(topo);
    mede();
    window.addEventListener('resize', mede);
    bind();
  }

  function bind() {
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mesa]');
      if (b) {
        const a = b.dataset.mesa;
        if (a === 'garcom') chamar('garcom', b);
        else if (a === 'pedir-conta') abreFolha('pedir-conta');
        else if (a === 'confirma-conta') chamar('conta', b);
        else if (a === 'conta') abreFolha('conta');
        else if (a === 'rodizio') abreFolha('rodizio');
        else if (a === 'sinal') abreFolha('rodizio', 'mesaSinais');
        else if (a === 'muda-sinal') mudaSinal(b.dataset.sinal);
        else if (a === 'tela-cheia') telaCheia(true);
        else if (a === 'fechar') fechaFolha();
        else if (a === 'recarregar') location.reload();
        else if (a === 'sair') location.href = '/';
        return;
      }
      const fat = e.target.closest('[data-fatia]');
      if (fat) { pedeFatia(fat.dataset.fatia, fat); return; }
      if (e.target.id === 'mesaVeu') fechaFolha();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.folha) fechaFolha(); });
    document.addEventListener('input', (e) => {
      if (e.target.id === 'mesaBusca') { S.busca = e.target.value; renderSabores(); }
      if (e.target.id === 'mesaParCod') e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
    });
    document.addEventListener('submit', (e) => {
      if (e.target.id === 'mesaParForm') { e.preventDefault(); parear(); }
      if (e.target.id === 'mesaPinForm') { e.preventDefault(); conferePin(); }
    });
    // segurar 3 s no "Mesa N" (só no tablet) abre as configurações do tablet
    const num = $('#mesaNum');
    if (TABLET) {
      const solta = () => { clearTimeout(S.timerSegura); num.classList.remove('segurando'); };
      num.addEventListener('pointerdown', () => { solta(); num.classList.add('segurando'); S.timerSegura = setTimeout(() => { solta(); abreFolha('config'); }, 3000); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => num.addEventListener(ev, solta));
      num.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    // a página visível volta: estado na hora (e a tela acesa de novo, no tablet)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { atualiza(); telaAcesa(); } });
    if (TABLET) {
      const toque = () => {
        S.ultimoToque = Date.now();
        if (!S.telaCheiaFeita && S.token) { S.telaCheiaFeita = true; telaCheia(false); }
        telaAcesa();
      };
      ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => document.addEventListener(ev, toque, { capture: true, passive: true }));
      setInterval(() => { if (S.token && !S.descanso && !document.hidden && Date.now() - S.ultimoToque > DESCANSO_MS) descansa(); }, 5000);
    }
  }

  /* ---------------- estado da mesa ---------------- */
  const base = () => '/api/mesa/' + S.token;
  let buscando = null;
  function atualiza() {
    if (!S.token || !S.rodando) return Promise.resolve();
    if (buscando) return buscando;
    buscando = api('GET', base())
      .then(recebe)
      .catch((e) => {
        if (e.status === 404) {
          S.estado = null;
          if (TABLET) { S.token = null; telaParear(); } else telaErro('Mesa não encontrada', e.message);
        } else if (e.status === 0) faixa('Sem conexão com a loja. Tentando de novo…');
      })
      .finally(() => { buscando = null; });
    return buscando;
  }
  function recebe(e) {
    if (!e || !e.mesa) return;
    const antes = S.estado;
    // tablet despareado na gestão: volta para a tela de pareamento
    if (TABLET && e.tablet === false) { S.estado = null; S.token = null; telaParear(); return; }
    S.estado = e;
    if (antes && antes.conta && !e.conta) toast('Conta fechada. Obrigado pela visita!');
    if (antes && antes.conta && e.conta) {
      const st = new Map((antes.conta.pedidos || []).map((p) => [p.id, p.status]));
      const prontos = (e.conta.pedidos || []).filter((p) => p.status === 'pronto' && st.has(p.id) && st.get(p.id) !== 'pronto');
      if (prontos.length) toast(prontos.some((p) => p.rodizio) ? 'Sua fatia está pronta: já vai para a mesa.' : 'Pedido ' + prontos[0].codigo + ' pronto: já vai para a mesa.');
    }
    raiz.classList.toggle('mesa-so-ver', !!e.indisponivel);
    raiz.classList.toggle('mesa-fechada', e.aberta === false);
    renderBarra();
    renderSinal();
    faixa(e.indisponivel ? e.aviso || AVISO_INDISP : e.aberta === false ? 'A cozinha está fechada agora. Dá para ver o cardápio; para pedir, chame o garçom.' : '');
    if (S.folha && S.folha !== 'config' && S.folha !== 'pedir-conta') renderFolha();
    if (ctx().aoMudar) ctx().aoMudar(e);
  }
  const AVISO_INDISP = 'Os pedidos pela mesa estão indisponíveis agora. Chame o garçom.';
  function faixa(txt) {
    const f = $('#mesaFaixa');
    if (!f) return;
    f.textContent = txt || '';
    f.hidden = !txt;
  }
  function renderBarra() {
    const e = S.estado;
    $('#mesaNumero').textContent = e ? e.mesa.numero : '…';
    const rod = $('[data-mesa="rodizio"]', $('#mesaTopo'));
    rod.hidden = !(e && e.rodizio && ehPizza());
    const t = $('#mesaTotal');
    const tot = e && e.conta ? e.conta.total : 0;
    t.hidden = !(tot > 0);
    t.textContent = tot > 0 ? brl(tot) : '';
    // chamado em aberto: o botão mostra que já foi (some quando o garçom atende)
    const ch = (e && e.conta && e.conta.chamado) || (S.chamadoLocal && Date.now() - S.chamadoLocal.em < 180000 ? S.chamadoLocal.tipo : null);
    const g = $('[data-mesa="garcom"]', $('#mesaTopo')), c = $('[data-mesa="pedir-conta"]', $('#mesaTopo'));
    g.classList.toggle('feito', ch === 'garcom');
    c.classList.toggle('feito', ch === 'conta');
    $('.longo', g).textContent = ch === 'garcom' ? 'Garçom chamado' : 'Chamar garçom';
    $('.curto', g).textContent = ch === 'garcom' ? 'Chamado' : 'Garçom';
    $('.longo', c).textContent = ch === 'conta' ? 'Conta pedida' : 'Pedir a conta';
    $('.curto', c).textContent = ch === 'conta' ? 'Pedida' : 'Pedir conta';
  }

  /* ---------------- chamar o garçom e pedir a conta ---------------- */
  async function chamar(tipo, botao) {
    if (S.chamando || !S.token) return;
    S.chamando = true;
    if (botao) botao.disabled = true;
    try {
      await api('POST', base() + '/chamar', { tipo });
      S.chamadoLocal = { tipo, em: Date.now() };
      toast(tipo === 'conta' ? 'Pronto! Pedimos a sua conta: o garçom já vem.' : 'Pronto! O garçom já foi chamado.');
      if (S.folha === 'pedir-conta') fechaFolha();
      renderBarra();
      atualiza();
    } catch (e) {
      toast(e.message);
    } finally {
      S.chamando = false;
      if (botao) botao.disabled = false;
    }
  }

  /* ---------------- folhas: conta, pedir a conta, rodízio e configurações ---------------- */
  function abreFolha(tipo, focoId) {
    S.folha = tipo;
    if (tipo === 'config') S.pinOk = !S.pin;
    const v = $('#mesaVeu');
    v.hidden = false;
    requestAnimationFrame(() => v.classList.add('aberto'));
    raiz.classList.add('mesa-folha-aberta');
    renderFolha(true);
    if (tipo === 'conta' || tipo === 'rodizio') atualiza();
    setTimeout(() => {
      const f = tipo === 'config' && !S.pinOk ? $('#mesaPin') : (focoId && $('#' + focoId) && $('[aria-pressed="true"]', $('#' + focoId))) || $('#mesaFolhaTit');
      if (f) f.focus({ preventScroll: true });
    }, 60);
  }
  function fechaFolha() {
    S.folha = null;
    const v = $('#mesaVeu');
    if (!v) return;
    v.classList.remove('aberto');
    raiz.classList.remove('mesa-folha-aberta');
    setTimeout(() => { if (!S.folha) v.hidden = true; }, 250);
  }
  function renderFolha(abrindo) {
    const tit = $('#mesaFolhaTit'), corpo = $('#mesaFolhaCorpo');
    if (!tit || !S.folha) return;
    const y = corpo.scrollTop;
    if (S.folha === 'conta') { tit.textContent = 'Minha conta'; corpo.innerHTML = htmlConta(); }
    else if (S.folha === 'pedir-conta') {
      tit.textContent = 'Pedir a conta';
      corpo.innerHTML = '<p class="mesa-txt">O garçom traz a conta impressa e você paga com ele, na maquininha.</p>' + htmlTotais() +
        '<div class="mesa-botoes"><button class="btn btn-verde btn-lg" type="button" data-mesa="confirma-conta">Sim, pedir a conta</button><button class="btn btn-ghost" type="button" data-mesa="fechar">Ainda não</button></div>';
    } else if (S.folha === 'rodizio') {
      tit.textContent = 'Rodízio';
      const ativo = document.activeElement;
      const foco = ativo && ativo.id === 'mesaBusca';
      const focoSinal = ativo && ativo.dataset && ativo.dataset.mesa === 'muda-sinal' ? ativo.dataset.sinal : null;
      corpo.innerHTML = htmlRodizio();
      renderSabores();
      if (focoSinal) { const b = $('[data-mesa="muda-sinal"][data-sinal="' + focoSinal + '"]', corpo); if (b) b.focus({ preventScroll: true }); }
      if (foco && $('#mesaBusca')) { const b = $('#mesaBusca'); b.focus({ preventScroll: true }); b.setSelectionRange(b.value.length, b.value.length); }
    } else if (S.folha === 'config') { tit.textContent = 'Configurações do tablet'; corpo.innerHTML = htmlConfig(); }
    corpo.scrollTop = abrindo ? 0 : y;
  }

  const STATUS = (p) => {
    const s = p.status;
    if (s === 'cancelado') return ['cancelado', 'cancelado'];
    if (s === 'servido' || s === 'concluido') return ['servido', 'servido'];
    if (s === 'pronto') return ['pronto', 'pronto'];
    if (s === 'forno') return ['forno', ehPizza() ? 'no forno' : 'na chapa'];
    return ['cozinha', p.setor === 'bar' ? 'no bar' : 'na cozinha'];
  };
  function htmlTotais() {
    const c = S.estado && S.estado.conta;
    if (!c) return '<p class="mesa-vazio">Ainda não há nada na conta desta mesa.</p>';
    const pct = String(c.taxaPct).replace('.', ',');
    return '<div class="mesa-totais"><div><span>Consumo</span><b class="num">' + brl(c.subtotal) + '</b></div>' +
      '<div><span>Taxa de serviço (' + pct + '%) <small>opcional</small></span><b class="num">' + (c.semTaxa ? 'retirada' : brl(c.taxa)) + '</b></div>' +
      (c.desconto > 0 ? '<div><span>Desconto</span><b class="num">−' + brl(c.desconto) + '</b></div>' : '') +
      '<div class="tot"><span>Total</span><b class="num">' + brl(c.total) + '</b></div></div>';
  }
  function htmlConta() {
    const e = S.estado;
    if (!e) return '<p class="mesa-vazio">Carregando a conta…</p>';
    if (e.indisponivel) return '<p class="mesa-aviso">' + esc(e.aviso || AVISO_INDISP) + '</p>';
    const c = e.conta;
    if (!c) return '<p class="mesa-vazio">Ainda não há pedidos nesta mesa. Escolha no cardápio e toque em <b>Enviar para a cozinha</b>.</p>';
    const peds = (c.pedidos || []).filter((p) => !p.rodizio);
    const fatias = (c.pedidos || []).filter((p) => p.rodizio && p.status !== 'cancelado').length;
    let h = '<div class="mesa-rodadas">';
    peds.forEach((p) => {
      const st = p.cobrancaRodizio ? null : STATUS(p);
      h += '<article class="mesa-rodada' + (p.status === 'cancelado' ? ' cancelada' : '') + '"><header><b>' + (p.cobrancaRodizio ? 'Rodízio' : 'Pedido ' + esc(p.codigo)) + (p.setor === 'bar' && !p.cobrancaRodizio ? ' · bebidas' : '') + '</b><span>' + hora(p.criadoEm) + (p.apelido ? ' · ' + esc(p.apelido) : '') + '</span>' +
        (st ? '<em class="mesa-st st-' + st[0] + '">' + st[1] + '</em>' : '') + '</header><ul>' +
        (p.itens || []).map((i) => '<li><span>' + i.qtd + 'x ' + esc(i.nome) + (i.detalhe ? '<small>' + esc(i.detalhe) + '</small>' : '') + (i.obs ? '<small>Obs.: ' + esc(i.obs) + '</small>' : '') + '</span><span class="num">' + brl(i.valor) + '</span></li>').join('') +
        '</ul>' + (p.status === 'cancelado' && p.motivo ? '<p class="mesa-motivo">' + esc(p.motivo) + '</p>' : '') + '</article>';
    });
    h += '</div>';
    if (fatias) h += '<p class="mesa-txt">Rodízio: ' + fatias + (fatias === 1 ? ' fatia pedida' : ' fatias pedidas') + ' pela mesa.</p>';
    h += htmlTotais();
    h += '<p class="mesa-nota">A taxa de serviço é opcional. Se não quiser pagar, é só avisar o garçom.</p>';
    h += '<div class="mesa-botoes"><button class="btn btn-verde btn-lg" type="button" data-mesa="pedir-conta">' + ICO.conta + 'Pedir a conta</button><button class="btn btn-ghost" type="button" data-mesa="garcom">' + ICO.sino + 'Chamar garçom</button></div>';
    return h;
  }

  /* ---------------- rodízio (só pizzaria) ---------------- */
  const aguardando = (c) => ((c && c.rodizio && c.rodizio.pendentes) || []).filter((p) => ['novo', 'preparo', 'forno'].includes(p.status));
  function htmlRodizio() {
    const e = S.estado;
    if (!e) return '<p class="mesa-vazio">Carregando…</p>';
    if (e.indisponivel || !e.rodizio) return '<p class="mesa-aviso">' + esc(e.aviso || 'O rodízio não está disponível agora.') + '</p>';
    const c = e.conta;
    if (!c || !c.rodizio) return '<div class="mesa-aviso"><b>Para pedir o rodízio, chame o garçom.</b>Ele abre o rodízio da mesa e aí é só pedir os sabores por aqui.</div><div class="mesa-botoes"><button class="btn btn-verde btn-lg" type="button" data-mesa="garcom">' + ICO.sino + 'Chamar garçom</button></div>';
    const r = c.rodizio, pend = r.pendentes || [], max = r.maxPendentes || 2, n = aguardando(c).length;
    let h = '';
    if (passa()) h += htmlSinais() + htmlPassando() + '<h4 class="mesa-sub">Pedir um sabor</h4>' +
      (modeloRod() === 'passando' ? '<p class="mesa-txt">Não passou o sabor que você quer? Peça aqui e o garçom traz na mesa.</p>' : '');
    h += '<div class="mesa-rod-topo"><div><b>A caminho</b><span>' + n + ' de ' + max + '</span></div>';
    h += pend.length ? '<ul>' + pend.map((p) => { const st = STATUS(p); return '<li><span>' + esc(String(p.nome || '').replace(/^Rodízio:\s*/, '')) + '</span><em class="mesa-st st-' + st[0] + '">' + st[1] + '</em></li>'; }).join('') + '</ul>' : '<p>Nenhuma fatia a caminho. Escolha um sabor abaixo.</p>';
    h += '</div>';
    if (n >= max) h += '<p class="mesa-aviso">Já tem ' + n + (n > 1 ? ' sabores' : ' sabor') + ' a caminho. Assim que chegar, peça o próximo.</p>';
    if (e.aberta === false) h += '<p class="mesa-aviso">A cozinha está fechada agora.</p>';
    h += '<label class="mesa-busca"><span class="sr">Buscar sabor</span><input class="campo" id="mesaBusca" type="search" placeholder="Buscar sabor ou ingrediente" value="' + esc(S.busca) + '" autocomplete="off"></label><div class="mesa-sabores" id="mesaSabores"></div>';
    return h;
  }
  function htmlSinais() {
    const at = sinalAtual();
    return '<section class="mesa-sinais-caixa" aria-labelledby="mesaSinaisTit"><h4 class="mesa-sub" id="mesaSinaisTit">Sinal da mesa</h4>' +
      '<div class="mesa-sinais" id="mesaSinais" role="group" aria-labelledby="mesaSinaisTit">' +
      ORDEM_SINAIS.map((k) => '<button type="button" class="mesa-sinal-bt s-' + k + '" data-mesa="muda-sinal" data-sinal="' + k + '" aria-pressed="' + (k === at) + '">' + ICO[SINAIS[k].ico] + '<span>' + SINAIS[k].nome + '</span></button>').join('') +
      '</div><p class="mesa-sinal-explica" id="mesaSinalExplica" aria-live="polite">' + esc(SINAIS[at].explica) + '</p></section>';
  }
  const quando = (t) => Date.parse(String(t || '').replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')); // aceita o formato do Postgres ("2026-12-04 13:53:10.06+00")
  const haMin = (t) => { const m = Math.floor((Date.now() - quando(t)) / 60000); return isNaN(m) ? '' : m < 1 ? 'agora mesmo' : 'há ' + m + ' min'; };
  function htmlPassando() {
    const l = (S.estado.rodizio && S.estado.rodizio.passando) || [];
    return '<section class="mesa-passando" aria-labelledby="mesaPassTit"><h4 class="mesa-sub" id="mesaPassTit">Passando agora</h4>' +
      (l.length ? '<ul>' + l.map((f) => '<li><b>' + esc(f.nome) + '</b>' + (f.doce ? '<em class="mesa-doce">doce</em>' : '') + '<span>' + haMin(f.em) + '</span></li>').join('') + '</ul>'
        : '<p class="mesa-txt">Nenhuma pizza saiu do forno nos últimos minutos. Logo passa mais!</p>') + '</section>';
  }
  // atualiza o sinal na tela toda: linha do topo, moldura do tablet, botões da folha e tela de descanso
  function renderSinal() {
    const tem = passa(), at = sinalAtual(), info = SINAIS[at];
    const tinha = raiz.classList.contains('mesa-com-sinal');
    raiz.classList.toggle('mesa-com-sinal', tem);
    ORDEM_SINAIS.forEach((k) => raiz.classList.toggle('mesa-sinal-' + k, tem && k === at));
    const b = $('#mesaSinal');
    if (b) {
      b.hidden = !tem;
      if (tem) {
        b.innerHTML = ICO[info.ico] + (TABLET ? '<b>' + info.grande + '</b>' : '<span class="mesa-sinal-rot">Sinal da mesa:</span><b>' + info.nome + '</b>') + '<span class="mesa-sinal-mudar" aria-hidden="true">' + (TABLET ? 'Toque para mudar' : 'Mudar') + '</span>';
        b.setAttribute('aria-label', 'Sinal da mesa: ' + info.nome + '. Toque para mudar.');
      }
    }
    $$('[data-mesa="muda-sinal"]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.sinal === at)));
    const ex = $('#mesaSinalExplica');
    if (ex) ex.textContent = info.explica;
    const d = $('#mesaDescSinal');
    if (d) { d.hidden = !tem; d.textContent = info.grande; }
    if (tinha !== tem && S.mede) S.mede();
  }
  async function mudaSinal(s) {
    if (!SINAIS[s] || !S.token || !passa() || s === sinalAtual()) return;
    const seq = ++S.sinalSeq;
    S.sinalPend = s; // otimista: muda na hora e volta se der erro
    renderSinal();
    try {
      const r = await api('POST', base() + '/sinal', { sinal: s });
      if (seq !== S.sinalSeq) return;
      S.sinalPend = null;
      if (r.estado) recebe(r.estado); else { renderSinal(); atualiza(); }
      toast(s === 'sim' ? 'Pode trazer: os garçons voltam a oferecer na sua mesa.' : s === 'pausa' ? 'Pausa: os garçons não vão oferecer até você mudar.' : 'Só doce: os garçons só oferecem as pizzas doces.');
    } catch (e) {
      if (seq !== S.sinalSeq) return;
      S.sinalPend = null;
      renderSinal();
      toast(e.status === 409 ? 'O rodízio desta mesa não está aberto. Chame o garçom.' : 'Não deu para mudar o sinal. ' + e.message);
      atualiza();
    }
  }
  function renderSabores() {
    const box = $('#mesaSabores');
    const e = S.estado;
    if (!box || !e || !e.rodizio) return;
    const c = e.conta, max = (c && c.rodizio && c.rodizio.maxPendentes) || 2;
    const cheio = aguardando(c).length >= max || e.aberta === false;
    const q = norm(S.busca).trim();
    const l = (e.rodizio.sabores || []).filter((s) => !q || norm(s.nome + ' ' + s.ing).includes(q));
    box.innerHTML = l.length ? l.map((s) => '<div class="mesa-sabor' + (s.esgotado ? ' esgotado' : '') + '"><div><b>' + esc(s.nome) + '</b>' + (s.ing ? '<small>' + esc(s.ing) + '</small>' : '') + '</div>' +
      '<button class="btn' + (s.esgotado ? ' btn-ghost' : ' btn-verde') + '" type="button" data-fatia="' + esc(s.id) + '"' + (s.esgotado || cheio ? ' disabled' : '') + '>' + (s.esgotado ? 'Acabou' : 'Quero uma fatia') + '</button></div>').join('')
      : '<p class="mesa-vazio">Nenhum sabor encontrado.</p>';
  }
  async function pedeFatia(id, botao) {
    if (!S.token || botao.disabled) return;
    botao.disabled = true;
    const txt = botao.textContent;
    botao.textContent = 'Pedindo…';
    try {
      const r = await api('POST', base() + '/rodizio', { sabor: id });
      const s = ((S.estado && S.estado.rodizio && S.estado.rodizio.sabores) || []).find((x) => x.id === id);
      toast('Pedimos uma fatia' + (s ? ' de ' + s.nome : '') + '. Já vai para a mesa!');
      if (r.estado) recebe(r.estado); else atualiza();
    } catch (e) {
      botao.disabled = false;
      botao.textContent = txt;
      toast(e.message);
      atualiza();
    }
  }

  /* ---------------- tablet: configurações (PIN), tela cheia, tela acesa e descanso ---------------- */
  function htmlConfig() {
    if (!S.pinOk) return '<form id="mesaPinForm" class="mesa-pin"><p class="mesa-txt">Só para a equipe da loja.</p><label class="campo-rot">PIN da loja<input class="campo" id="mesaPin" type="password" inputmode="numeric" autocomplete="off" maxlength="12"></label><p class="mesa-erro" id="mesaPinErro" aria-live="polite"></p><button class="btn btn-verde btn-lg" type="submit">Entrar</button></form>';
    const e = S.estado;
    return '<p class="mesa-txt">Tablet da <b>Mesa ' + esc(e ? e.mesa.numero : '') + '</b>' + (e && e.mesa.area ? ' · ' + esc(e.mesa.area) : '') + '. Para trocar de mesa, gere um código novo na gestão (Salão → Mesas).</p>' +
      '<div class="mesa-botoes"><button class="btn btn-lg" type="button" data-mesa="recarregar">Recarregar</button><button class="btn btn-ghost" type="button" data-mesa="tela-cheia">Tela cheia</button><button class="btn btn-ghost" type="button" data-mesa="sair">Sair do modo mesa</button></div>';
  }
  async function conferePin() {
    const inp = $('#mesaPin'), err = $('#mesaPinErro'), b = $('#mesaPinForm button');
    if (!inp.value.trim()) { err.textContent = 'Digite o PIN.'; inp.focus(); return; }
    b.disabled = true;
    try {
      await api('POST', '/api/tablet/pin', { pin: inp.value.trim() });
      S.pinOk = true;
      renderFolha(true);
    } catch (e) {
      b.disabled = false;
      err.textContent = e.message;
      inp.select();
    }
  }
  function telaCheia(alternar) {
    const d = document;
    const el = d.documentElement;
    try {
      if (d.fullscreenElement || d.webkitFullscreenElement) { if (alternar) (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
      const f = el.requestFullscreen || el.webkitRequestFullscreen;
      if (f) { const p = f.call(el, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); }
    } catch (e) { /* o navegador não deixa */ }
  }
  async function telaAcesa() {
    if (!TABLET || !S.token || document.hidden || !('wakeLock' in navigator)) return;
    if (S.lock && !S.lock.released) return;
    try { S.lock = await navigator.wakeLock.request('screen'); } catch (e) { S.lock = null; } // só em https e com a página visível
  }
  function descansa() {
    S.descanso = true;
    fechaFolha();
    if (ctx().esvaziar) ctx().esvaziar();
    const L = ctx().LOGOS || {};
    const logo = L.v || L.h;
    const t = $('#mesaTela');
    const tem = passa();
    t.innerHTML = '<button class="mesa-descanso" type="button" id="mesaAcorda">' + '<em class="mesa-descanso-sinal" id="mesaDescSinal"' + (tem ? '' : ' hidden') + '>' + SINAIS[sinalAtual()].grande + '</em>' + (logo ? '<img src="' + esc(logo) + '" alt="">' : '') + '<b>' + esc(nomeLoja()) + '</b>' + (S.estado ? '<span>Mesa ' + esc(S.estado.mesa.numero) + '</span>' : '') + '<strong>Toque para fazer o seu pedido</strong></button>';
    t.hidden = false;
    t.classList.add('descanso');
    $('#mesaAcorda').addEventListener('click', () => {
      S.descanso = false; S.ultimoToque = Date.now();
      t.hidden = true; t.classList.remove('descanso'); t.innerHTML = '';
      window.scrollTo(0, 0);
      telaCheia(false);
      atualiza();
    }, { once: true });
  }

  /* ---------------- tablet: pareamento ---------------- */
  function telaParear() {
    fechaFolha();
    const L = ctx().LOGOS || {};
    const logo = L.v || L.h;
    const t = $('#mesaTela');
    t.classList.remove('descanso');
    t.innerHTML = '<div class="mesa-tela-caixa">' + (logo ? '<img src="' + esc(logo) + '" alt="' + esc(nomeLoja()) + '">' : '<b class="mesa-loja">' + esc(nomeLoja()) + '</b>') +
      '<h2>Parear este tablet</h2><p>Na gestão, abra <b>Salão → Mesas</b>, escolha a mesa e gere o código do tablet. Digite aqui os 6 números.</p>' +
      '<form id="mesaParForm"><input class="campo mesa-codigo" id="mesaParCod" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="Código de 6 números"><button class="btn btn-verde btn-lg" type="submit">Parear</button></form>' +
      '<p class="mesa-erro" id="mesaParErro" aria-live="polite"></p><a class="mesa-link" href="/">Ir para o site da loja</a></div>';
    t.hidden = false;
    setTimeout(() => { const i = $('#mesaParCod'); if (i) i.focus(); }, 60);
  }
  function telaErro(titulo, msg, tentar) {
    const t = $('#mesaTela');
    t.classList.remove('descanso');
    t.innerHTML = '<div class="mesa-tela-caixa"><h2>' + esc(titulo) + '</h2><p>' + esc(msg) + '</p>' + (tentar ? '<button class="btn btn-lg" type="button" id="mesaTentar">Tentar de novo</button>' : '') + '<a class="mesa-link" href="/">Ver o site da loja</a></div>';
    t.hidden = false;
    if (tentar) $('#mesaTentar').addEventListener('click', () => { t.hidden = true; tentar(); }, { once: true });
  }
  async function parear() {
    const inp = $('#mesaParCod'), err = $('#mesaParErro'), b = $('#mesaParForm button');
    const cod = inp.value.replace(/\D/g, '');
    if (cod.length !== 6) { err.textContent = 'Digite os 6 números do código.'; inp.focus(); return; }
    b.disabled = true;
    err.textContent = '';
    try {
      const r = await api('POST', '/api/tablet/parear', { codigo: cod });
      S.token = r.mesa.token;
      $('#mesaTela').hidden = true;
      toast('Tablet pareado com a Mesa ' + r.mesa.numero + '.');
      comeca();
    } catch (e) {
      b.disabled = false;
      err.textContent = e.message;
      inp.select();
    }
  }
  async function quemSouEu() {
    try {
      const r = await api('GET', '/api/tablet/eu');
      S.pin = !!r.pin;
      if (r.mesa && r.mesa.token) { S.token = r.mesa.token; comeca(); } else telaParear();
    } catch (e) {
      telaErro('Sem conexão com a loja', e.message, quemSouEu);
    }
  }

  function comeca() {
    if (!S.token) return;
    $('#mesaTela').hidden = true;
    S.ultimoToque = Date.now();
    telaAcesa();
    if (!S.rodando) {
      S.rodando = true;
      setInterval(() => { if (!document.hidden) atualiza(); }, ATUALIZA_MS);
    }
    atualiza();
  }

  /* ---------------- o que o site usa ---------------- */
  window.MesaPP = {
    ativo: true,
    tablet: TABLET,
    get estado() { return S.estado; },
    iniciar(c) {
      S.ctx = c || {};
      montaDom();
      if (TABLET) quemSouEu(); else comeca();
    },
    // pode pôr itens na sacola? (pedidos pela mesa indisponíveis: o cardápio fica só para ver)
    podeAdicionar: () => !(S.estado && S.estado.indisponivel),
    avisoSoVer: () => (S.estado && S.estado.aviso) || AVISO_INDISP,
    // o que impede enviar a rodada agora (null = pode)
    bloqueio() {
      const e = S.estado;
      if (!S.token) return TABLET ? 'Este tablet ainda não foi pareado com uma mesa.' : 'Mesa não encontrada. Leia o QR Code da mesa de novo.';
      if (e && e.indisponivel) return e.aviso || AVISO_INDISP;
      if (e && e.aberta === false) return 'A cozinha está fechada agora. Chame o garçom.';
      return null;
    },
    novoToken() {
      const a = new Uint8Array(24);
      (window.crypto || window.msCrypto).getRandomValues(a);
      const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
      return Array.from(a, (x) => c[x % 62]).join('');
    },
    // rodada: { token, codigo, itens, obs, apelido, subtotal, total } → { ok, codigo, estado }
    async enviar(p) {
      const b = this.bloqueio();
      if (b) throw Object.assign(new Error(b), { status: 409 });
      const r = await api('POST', base() + '/pedidos', p);
      if (r.estado) recebe(r.estado); else atualiza();
      return r;
    },
    atualizar: () => atualiza(),
    abrirConta: () => abreFolha('conta'),
    // campos do envio (apelido e observação) e o aviso do que acontece depois, iguais nos dois sites
    htmlEnvio(v) {
      const b = this.bloqueio();
      return '<label class="campo-rot"><span>Seu nome <small>(opcional)</small></span><input class="campo" id="ckApelido" maxlength="40" autocomplete="off" placeholder="Para o garçom saber de quem é" value="' + esc(v.apelido || '') + '"></label>' +
        '<label class="campo-rot"><span>Observação <small>(opcional)</small></span><textarea id="ckObsGeral" maxlength="300" placeholder="Ex.: trazer junto com as bebidas">' + esc(v.obs || '') + '</textarea></label>' +
        (b ? '<div class="mesa-aviso" role="status"><b>' + esc(b) + '</b></div>'
          : '<div class="mesa-info">' + ICO.ok + '<p><b>O pedido vai direto para a cozinha.</b> A gente leva até a mesa. A conta você acerta no fim, com o garçom.</p></div>');
    },
    htmlEnviado(codigo) {
      return '<div class="mesa-enviado"><span class="mesa-ok-grande" aria-hidden="true">' + ICO.ok + '</span><h3>Pedido enviado para a cozinha</h3>' +
        '<p>Pedido <b>' + esc(codigo) + '</b>' + (S.estado ? ' da <b>Mesa ' + esc(S.estado.mesa.numero) + '</b>' : '') + '. Agora é só esperar: a gente leva até a mesa.</p>' +
        '<h4>Conta da mesa até agora</h4>' + htmlTotais() + '<p class="mesa-nota">A taxa de serviço é opcional.</p></div>';
    },
    // o cardápio mudou (esgotou um item, preço novo)? Relê o cardápio do salão desta mesma página.
    async cardapioNovo(versaoAtual) {
      const v = await fetch('/api/cardapio/versao', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null));
      if (!v || v.versao === versaoAtual || v.versao === S.versaoVista) return null;
      const html = await fetch(location.pathname, { cache: 'no-store', credentials: 'same-origin' }).then((r) => (r.ok ? r.text() : ''));
      S.versaoVista = v.versao;
      const m = html.match(/<script type="application\/json" id="pp-data">([\s\S]*?)<\/script>/);
      if (!m) return null;
      const dados = JSON.parse(m[1]);
      return dados && dados.versao !== versaoAtual ? { dados } : null;
    },
    // textos do topo que falam de delivery viram textos da mesa
    ajustaTextos() {
      const s = $('#heroSub');
      if (s) s.textContent = 'Escolha no cardápio e toque em Enviar para a cozinha. A gente leva até a mesa, e a conta você acerta no fim, com o garçom.';
      const selo = $('#heroSeloB'); // hamburgueria: o selo "Delivery" do topo
      if (selo) selo.textContent = 'Na mesa';
    }
  };
})();
