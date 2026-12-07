/* Pedido agendado, avaliações e fidelidade — lado do cliente, igual no site da pizzaria e no da hamburgueria (e em
   qualquer tipo novo de loja): o app de cada site só chama os ganchos de window.ExtrasPP.

     iniciar(ctx)               ctx = { D, render, podePedir, balcao, mesa, toast } (render = redesenha a gaveta)
     totais(T)                  desconto do saldo de fidelidade (entra em T.aplic como "Saldo de fidelidade")
     htmlCheckout(T)            bloco "Quando?" (agora ou agendar) e "Seu saldo" na tela de confirmar
     erroConfirmar(aberto)      null = pode mandar; texto = o que falta; undefined = vale a regra do app (loja fechada)
     agendado(), podeAgendarFechado()
     linhaAgenda(L)             linha "Agendado para ..." na mensagem do WhatsApp
     camposPedido(dados)        agendadoPara e fidelidade no que vai para o servidor (pedidos.js → registrar)
     noAcompanhamento(box, token, v)  horário agendado e o pedido de avaliação (pedidos.js)
     htmlSaldoConta()           saldo e selos na "Minha conta" (conta.js)
   Tudo depende do servidor; sem ele (artifact, página estática), nada disto aparece. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const cent = (v) => Math.round((+v || 0) * 100) / 100;
  const DIAS_C = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  let C = null;
  const EX = { agenda: null, agendaEm: 0, quando: 'agora', dia: '', escolha: '', fid: null, fidConta: undefined, usar: true, resumo: null, carregando: {} };
  const servidor = () => !!(window.PedidosPP && PedidosPP.servidor);
  async function api(met, url, corpo) {
    const r = await fetch(url, { method: met, credentials: 'same-origin', cache: 'no-store', headers: corpo ? { 'Content-Type': 'application/json' } : {}, body: corpo ? JSON.stringify(corpo) : undefined });
    let j = null;
    try { j = await r.json(); } catch (e) { /* sem corpo */ }
    if (!r.ok) { const e = new Error((j && j.erro) || 'Falha de conexão (' + r.status + ')'); e.status = r.status; throw e; }
    return j;
  }
  const redesenha = () => { if (C && C.render) { try { C.render(); } catch (e) { /* gaveta fechada */ } } };

  /* ---------------- estilo (pequeno, nas cores do site) ---------------- */
  function estilo() {
    if ($('#ex-css')) return;
    const s = document.createElement('style');
    s.id = 'ex-css';
    s.textContent = [
      '.ex-bloco{display:grid;gap:10px;margin:14px 0;padding:14px;border:1px solid var(--linha,#e5ddd0);border-radius:var(--r,14px);background:rgba(255,255,255,.6)}',
      '.ex-bloco h4{margin:0;font-size:16px}',
      '.ex-modos{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
      '.ex-modos button{display:grid;gap:2px;text-align:left;padding:10px 12px;border-radius:12px;border:2px solid var(--linha,#e5ddd0);background:#fff;font:inherit;cursor:pointer;color:inherit}',
      '.ex-modos button[aria-pressed="true"]{border-color:var(--verde,#0F4D23);box-shadow:0 0 0 2px rgba(15,77,35,.12)}',
      '.ex-modos button:disabled{opacity:.5;cursor:not-allowed}',
      '.ex-modos small,.ex-nota{color:var(--texto-2,#6b6157);font-size:13px}',
      '.ex-agenda{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
      '.ex-agenda label{display:grid;gap:4px;font-size:14px;font-weight:600}',
      '.ex-agenda select{font:inherit;padding:10px;border-radius:10px;border:1px solid var(--linha,#ccc);background:#fff;color:inherit}',
      '.ex-check{display:flex;gap:10px;align-items:center;font-weight:600}',
      '.ex-check input{width:20px;height:20px}',
      '.ex-selos{display:flex;flex-wrap:wrap;gap:4px}',
      '.ex-selos i{width:18px;height:18px;border-radius:50%;border:2px solid var(--ouro,#C8962E)}',
      '.ex-selos i.on{background:var(--ouro,#C8962E)}',
      '.ex-nota-loja{display:inline-flex;align-items:center;gap:4px;margin-left:10px;font-weight:700;font-size:14px;color:inherit;text-decoration:none;white-space:nowrap}',
      '.ex-nota-loja b{color:var(--ouro,#C8962E)}',
      '.ex-nota-loja small{font-weight:500;opacity:.75}',
      '.ex-avals .ex-lista{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px;margin-top:20px}',
      '.ex-aval-card{padding:16px;border-radius:var(--r,14px);background:#fff;box-shadow:var(--sombra,0 2px 10px rgba(0,0,0,.06));display:grid;gap:6px}',
      '.ex-estrelas{color:var(--ouro,#C8962E);letter-spacing:2px}',
      '.ex-aval-card .ex-resp{border-left:3px solid var(--linha,#ddd);padding-left:10px;color:var(--texto-2,#555);font-size:14px}',
      '.ex-aval{display:grid;gap:10px;margin:16px 0;padding:16px;border-radius:16px;background:var(--creme,#fbf6ee);text-align:left}',
      '.ex-aval h3{margin:0;font-size:18px}',
      '.ex-notas{display:flex;gap:6px}',
      '.ex-notas button{font-size:30px;line-height:1;background:none;border:0;cursor:pointer;color:#c9c2b8;padding:4px}',
      '.ex-notas button.on{color:var(--ouro,#C8962E)}',
      '.ex-aval textarea{font:inherit;min-height:70px;padding:10px;border-radius:10px;border:1px solid var(--linha,#ccc)}',
      '.ex-agendado-ac{margin:8px 0;padding:10px 14px;border-radius:12px;background:var(--creme,#fbf6ee);font-weight:600}',
      '.ex-saldo-conta{margin:12px 0;padding:14px;border-radius:14px;background:var(--creme,#fbf6ee);display:grid;gap:6px}',
      '.ex-saldo-conta b.ex-v{font-size:24px}',
      '.ex-saldo-conta ul{margin:0;padding-left:18px;font-size:13px;color:var(--texto-2,#555)}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /* ---------------- datas ---------------- */
  // 'AAAA-MM-DD' → "Hoje", "Amanhã" ou "sáb, 07/12" (pelo dia de hoje da loja)
  function rotuloDia(data, hoje) {
    const d = (Date.parse(data + 'T12:00:00Z') - Date.parse(hoje + 'T12:00:00Z')) / 864e5;
    if (d === 0) return 'Hoje';
    if (d === 1) return 'Amanhã';
    const x = new Date(data + 'T12:00:00Z');
    return DIAS_C[x.getUTCDay()] + ', ' + data.slice(8, 10) + '/' + data.slice(5, 7);
  }
  // o horário escolhido, por extenso: "hoje às 20:30", "amanhã às 19:00", "sáb, 07/12 às 20:30"
  function textoEscolha() {
    const a = EX.agenda;
    if (!a || !EX.escolha) return '';
    const g = (a.dias || []).find((d) => d.horas.some((h) => h.v === EX.escolha));
    const h = g && g.horas.find((x) => x.v === EX.escolha);
    return g && h ? rotuloDia(g.data, a.hoje).toLowerCase() + ' às ' + h.h : '';
  }
  // ISO (do servidor) → "sáb, 07/12 às 20:30" no horário de Brasília
  function textoISO(iso) {
    try {
      const d = new Date(iso);
      const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
      return String(p.weekday || '').replace('.', '') + ', ' + p.day + '/' + p.month + ' às ' + p.hour + ':' + p.minute;
    } catch (e) { return ''; }
  }

  /* ---------------- agenda ---------------- */
  async function carregaAgenda(forcar) {
    if (!servidor() || EX.carregando.agenda) return;
    if (!forcar && EX.agenda && Date.now() - EX.agendaEm < 60000) return;
    EX.carregando.agenda = true;
    try {
      EX.agenda = await api('GET', '/api/agenda'); EX.agendaEm = Date.now();
      // o horário escolhido saiu da lista (passou da antecedência): escolhe de novo
      if (EX.escolha && !horaValida(EX.escolha)) EX.escolha = '';
      redesenha();
    } catch (e) { /* sem agenda */ } finally { EX.carregando.agenda = false; }
  }
  const agendaLigada = () => !!(EX.agenda && EX.agenda.ligado && (EX.agenda.dias || []).length && !(C && (C.balcao || C.mesa)));
  const horaValida = (v) => !!(EX.agenda && (EX.agenda.dias || []).some((d) => d.horas.some((h) => h.v === v)));
  const agendado = () => agendaLigada() && EX.quando === 'agendar' && horaValida(EX.escolha);
  const aberto = () => (C && C.podePedir ? !!C.podePedir() : true);
  const podeAgendarFechado = () => agendaLigada() && EX.agenda.comLojaFechada !== false;
  function htmlAgenda() {
    if (!agendaLigada()) return '';
    const ab = aberto();
    if (!ab && !podeAgendarFechado()) return '';
    if (!ab) EX.quando = 'agendar';
    const a = EX.agenda;
    if (EX.quando === 'agendar' && !a.dias.some((d) => d.data === EX.dia)) EX.dia = (a.dias.find((d) => d.horas.some((h) => h.v === EX.escolha)) || a.dias[0]).data;
    let h = '<section class="ex-bloco ex-quando" aria-labelledby="exQuandoTit"><h4 id="exQuandoTit">Quando você quer receber?</h4><div class="ex-modos" role="group" aria-labelledby="exQuandoTit">' +
      '<button type="button" data-ex-quando="agora" aria-pressed="' + (EX.quando === 'agora') + '"' + (ab ? '' : ' disabled') + '><b>Agora</b><small>' + (ab ? 'o quanto antes' : 'estamos fechados agora') + '</small></button>' +
      '<button type="button" data-ex-quando="agendar" aria-pressed="' + (EX.quando === 'agendar') + '"><b>Agendar</b><small>escolha o dia e a hora</small></button></div>';
    if (EX.quando === 'agendar') {
      const g = a.dias.find((d) => d.data === EX.dia) || a.dias[0];
      h += '<div class="ex-agenda"><label>Dia<select data-ex="dia">' + a.dias.map((d) => '<option value="' + esc(d.data) + '"' + (d.data === g.data ? ' selected' : '') + '>' + esc(rotuloDia(d.data, a.hoje)) + '</option>').join('') + '</select></label>' +
        '<label>Horário<select data-ex="hora" id="exHora"><option value="">Escolha…</option>' + g.horas.map((x) => '<option value="' + esc(x.v) + '"' + (x.v === EX.escolha ? ' selected' : '') + '>' + esc(x.h) + '</option>').join('') + '</select></label></div>' +
        '<p class="ex-nota">' + (EX.escolha ? 'Agendado para <b>' + esc(textoEscolha()) + '</b>. A gente começa a preparar perto da hora.' : 'Escolha o horário em que quer receber' + (a.antecedenciaMin ? ' (pelo menos ' + a.antecedenciaMin + ' min a partir de agora).' : '.')) + '</p>';
    }
    return h + '</section>';
  }

  /* ---------------- fidelidade ---------------- */
  async function carregaFid(forcar) {
    if (!servidor() || EX.carregando.fid) return;
    const conta = !!(window.ContaPP && ContaPP.conta);
    if (!forcar && EX.fid && EX.fidConta === conta) return;
    EX.carregando.fid = true;
    try { EX.fid = await api('GET', '/api/fidelidade'); EX.fidConta = conta; redesenha(); }
    catch (e) { /* sem fidelidade */ } finally { EX.carregando.fid = false; }
  }
  const fidLigada = () => !!(EX.fid && EX.fid.config && EX.fid.config.ligado && !(C && (C.balcao || C.mesa)));
  // o que o pedido rende (antes do desconto do saldo): produtos, sem a entrega
  function rende(T) {
    const cf = EX.fid.config, base = Math.max(0, (T.sub || 0) - (T.desconto || 0) - (T.fidelidade || 0));
    if (cf.tipo === 'cashback') { const v = cent(base * cf.pct / 100); return v > 0 ? 'Este pedido rende <b>' + brl(v) + '</b> de cashback (' + String(cf.pct).replace('.', ',') + '%) quando for entregue.' : ''; }
    return base >= cf.selosMinimo ? 'Este pedido vale <b>1 selo</b> no cartão fidelidade.' : 'Pedidos a partir de ' + brl(cf.selosMinimo) + ' em produtos valem 1 selo.';
  }
  function htmlSelos(n, total) { let h = '<span class="ex-selos" aria-label="' + n + ' de ' + total + ' selos">'; for (let i = 0; i < total; i++) h += '<i class="' + (i < n ? 'on' : '') + '"></i>'; return h + '</span>'; }
  function htmlFid(T) {
    if (!fidLigada()) return '';
    const f = EX.fid, cf = f.config;
    let h = '<section class="ex-bloco ex-fid" aria-labelledby="exFidTit"><h4 id="exFidTit">' + (cf.tipo === 'cashback' ? 'Seu cashback' : 'Seu cartão fidelidade') + '</h4>';
    if (!f.conta) {
      h += '<p class="ex-nota">' + rende(T) + '</p><button type="button" class="link-acao" data-ck="entrar">Entre na sua conta para juntar e usar o seu saldo</button>';
      return h + '</section>';
    }
    if (cf.tipo === 'selos') h += '<p class="ex-nota">' + htmlSelos(Math.min(f.selos, cf.selosN), cf.selosN) + ' ' + f.selos + ' de ' + cf.selosN + ' selos · completou, ganha ' + esc(cf.premioTexto || brl(cf.premioValor) + ' de desconto') + '</p>';
    if (f.saldo > 0) {
      h += '<label class="ex-check"><input type="checkbox" data-ex="usar"' + (EX.usar ? ' checked' : '') + '> Usar meu saldo de ' + brl(f.saldo) + '</label>';
      if (EX.usar && T.fidelidade) h += '<p class="ex-nota">Desconto de <b>' + brl(T.fidelidade) + '</b> neste pedido' + (f.saldo - T.fidelidade > 0.004 ? '; sobram ' + brl(f.saldo - T.fidelidade) + '.' : '.') + '</p>';
    } else if (cf.tipo === 'cashback') h += '<p class="ex-nota">Você ainda não tem saldo.</p>';
    const r = rende(T);
    if (r) h += '<p class="ex-nota">' + r + '</p>';
    return h + '</section>';
  }
  function totais(T) {
    if (!T || !fidLigada() || !EX.fid.conta || !EX.usar || !(EX.fid.saldo > 0)) return T;
    const v = cent(Math.min(EX.fid.saldo, Math.max(0, T.total)));
    if (v <= 0) return T;
    T.fidelidade = v;
    T.total = cent(T.total - v);
    T.aplic = (T.aplic || []).concat({ id: 'fidelidade', nome: 'Saldo de fidelidade', tipo: 'fidelidade', valor: v });
    return T;
  }

  /* ---------------- checkout ---------------- */
  function htmlCheckout(T) {
    if (!servidor() || (C && (C.balcao || C.mesa))) return '';
    estilo();
    carregaAgenda(false);
    const conta = !!(window.ContaPP && ContaPP.conta);
    if (!EX.fid || EX.fidConta !== conta) carregaFid(true);
    return htmlAgenda() + htmlFid(T);
  }
  function erroConfirmar(ab) {
    if (!servidor() || (C && (C.balcao || C.mesa))) return undefined;
    if (agendaLigada() && EX.quando === 'agendar' && !horaValida(EX.escolha)) return 'Escolha o dia e o horário do agendamento.';
    if (ab) return null;
    if (agendado()) return null;
    if (podeAgendarFechado()) return 'Estamos fechados agora: agende o pedido para quando abrirmos.';
    return undefined;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ex-quando]');
    if (!b || b.disabled) return;
    EX.quando = b.dataset.exQuando;
    if (EX.quando === 'agora') EX.escolha = '';
    redesenha();
    if (EX.quando === 'agendar') setTimeout(() => { const s = $('#exHora'); if (s) s.focus({ preventScroll: true }); }, 30);
  });
  document.addEventListener('change', (e) => {
    const t = e.target.closest('[data-ex]');
    if (!t) return;
    const k = t.dataset.ex;
    if (k === 'dia') { EX.dia = t.value; EX.escolha = ''; }
    else if (k === 'hora') EX.escolha = t.value;
    else if (k === 'usar') EX.usar = t.checked;
    else return;
    redesenha();
  });
  function linhaAgenda(L) { if (agendado()) L.push('🕒 *Agendado para ' + textoEscolha() + '*'); }
  function camposPedido(dados) {
    const extra = {};
    if (agendado()) extra.agendadoPara = EX.escolha;
    const f = (dados.promocoes || []).find((x) => x.tipo === 'fidelidade');
    if (f) extra.fidelidade = { valor: cent(f.valor) };
    // pedido enviado: a próxima vez começa do "agora"; o saldo muda
    setTimeout(() => { EX.quando = 'agora'; EX.escolha = ''; carregaFid(true); }, 1500);
    return extra;
  }

  /* ---------------- avaliações: nota no topo e seção no site ---------------- */
  const estrelas = (n) => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
  async function avaliacoesDoSite() {
    if (!servidor() || (C && C.mesa)) return;
    let r;
    try { r = await api('GET', '/api/avaliacoes'); } catch (e) { return; }
    EX.resumo = r;
    if (!r.mostrar) return;
    estilo();
    const media = String(r.media.toFixed(1)).replace('.', ','), qtas = r.total + (r.total === 1 ? ' avaliação' : ' avaliações');
    const st = $('#status');
    if (st && !$('#exNotaLoja')) st.insertAdjacentHTML('afterend', '<a class="ex-nota-loja" id="exNotaLoja" href="#avaliacoes" aria-label="Nota ' + media + ' de 5, ' + qtas + '"><b aria-hidden="true">★</b> ' + media + ' <small>(' + qtas + ')</small></a>');
    const faq = $('#faq');
    if (faq && !$('#avaliacoes') && r.ultimas.length) {
      const sec = document.createElement('section');
      sec.className = 'sec ex-avals'; sec.id = 'avaliacoes'; sec.setAttribute('aria-labelledby', 'h-avals');
      sec.innerHTML = '<div class="wrap"><span class="eyebrow">Quem pediu, conta</span><h2 id="h-avals" style="font-size:clamp(30px,4.5vw,52px);font-weight:900">★ ' + media + ' de 5 <small style="font-size:.45em;font-weight:600;opacity:.7">' + qtas + '</small></h2>' +
        '<div class="ex-lista">' + r.ultimas.map((a) => '<article class="ex-aval-card"><span class="ex-estrelas" aria-label="Nota ' + a.nota + ' de 5">' + estrelas(a.nota) + '</span>' + (a.comentario ? '<p style="margin:0">' + esc(a.comentario) + '</p>' : '') +
          '<small style="color:var(--texto-2)">' + esc(a.nome || 'Cliente') + ' · ' + new Date(a.em).toLocaleDateString('pt-BR') + '</small>' + (a.resposta ? '<p class="ex-resp"><b>Resposta da loja:</b> ' + esc(a.resposta) + '</p>' : '') + '</article>').join('') + '</div></div>';
      faq.parentNode.insertBefore(sec, faq);
    }
  }

  /* ---------------- acompanhamento: horário agendado e o pedido de avaliação ---------------- */
  const AV = { token: null, dados: null, nota: 0, enviando: false };
  function noAcompanhamento(box, token, v) {
    if (!box || !v) return;
    estilo();
    // agendado: o horário logo abaixo do título
    let ag = $('.ex-agendado-ac', box);
    if (v.agendadoPara && v.status !== 'concluido' && v.status !== 'cancelado') {
      if (!ag) { ag = document.createElement('p'); ag.className = 'ex-agendado-ac'; const sub = $('.ac-sub', box); if (sub) sub.insertAdjacentElement('afterend', ag); }
      ag.textContent = '🕒 Pedido agendado para ' + textoISO(v.agendadoPara);
    } else if (ag) ag.remove();
    if (v.status !== 'concluido') return;
    if (AV.token !== token) { AV.token = token; AV.dados = null; AV.nota = 0; carregaAval(box, token); return; }
    desenhaAval(box);
  }
  async function carregaAval(box, token) {
    try { AV.dados = await api('GET', '/api/avaliacoes/pedido/' + token); } catch (e) { AV.dados = null; }
    if (AV.token === token) desenhaAval(box);
  }
  function desenhaAval(box) {
    const d = AV.dados;
    let el = $('.ex-aval', box);
    if (!d || !d.ligado || (!d.pode && !d.feita)) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('section'); el.className = 'ex-aval'; el.setAttribute('aria-labelledby', 'exAvalTit'); const bt = $('.ac-botoes', box); if (bt) bt.insertAdjacentElement('beforebegin', el); else box.appendChild(el); }
    if (d.feita) {
      el.innerHTML = '<h3 id="exAvalTit">Obrigado pela avaliação!</h3><span class="ex-estrelas" style="font-size:24px" aria-label="Sua nota: ' + d.feita.nota + ' de 5">' + estrelas(d.feita.nota) + '</span>' + (d.feita.comentario ? '<p style="margin:0">' + esc(d.feita.comentario) + '</p>' : '') + (d.feita.resposta ? '<p class="ex-nota"><b>Resposta da loja:</b> ' + esc(d.feita.resposta) + '</p>' : '');
      return;
    }
    if (el.dataset.forma) { atualizaNotas(el); return; } // já está na tela (não apaga o que a pessoa digita)
    el.dataset.forma = '1';
    el.innerHTML = '<h3 id="exAvalTit">Como foi o seu pedido?</h3><div class="ex-notas" role="radiogroup" aria-label="Sua nota de 1 a 5">' +
      [1, 2, 3, 4, 5].map((n) => '<button type="button" role="radio" aria-checked="false" data-ex-nota="' + n + '" aria-label="' + n + (n === 1 ? ' estrela' : ' estrelas') + '">★</button>').join('') + '</div>' +
      '<textarea id="exAvalTxt" maxlength="600" placeholder="Quer contar mais? (opcional)"></textarea><p class="ex-nota" id="exAvalErro" role="alert"></p>' +
      '<button type="button" class="btn btn-verde" data-ex-avaliar>Enviar avaliação</button>';
    atualizaNotas(el);
  }
  function atualizaNotas(el) { el.querySelectorAll('[data-ex-nota]').forEach((b) => { const n = +b.dataset.exNota; b.classList.toggle('on', n <= AV.nota); b.setAttribute('aria-checked', String(n === AV.nota)); }); }
  document.addEventListener('click', async (e) => {
    const n = e.target.closest('[data-ex-nota]');
    if (n) { AV.nota = +n.dataset.exNota; atualizaNotas(n.closest('.ex-aval')); return; }
    const b = e.target.closest('[data-ex-avaliar]');
    if (!b || AV.enviando) return;
    const el = b.closest('.ex-aval'), erro = $('#exAvalErro', el);
    if (!AV.nota) { erro.textContent = 'Toque nas estrelas para dar a sua nota.'; return; }
    AV.enviando = true; b.disabled = true;
    try {
      const r = await api('POST', '/api/avaliacoes/pedido/' + AV.token, { nota: AV.nota, comentario: ($('#exAvalTxt', el) || {}).value || '' });
      AV.dados = { ligado: true, pode: false, feita: r.feita };
      delete el.dataset.forma;
      desenhaAval(el.closest('#acomp') || document);
      if (window.PPEfeitos && AV.nota >= 4) PPEfeitos.festa(el, { qtd: 24 });
    } catch (er) { erro.textContent = er.message; b.disabled = false; }
    AV.enviando = false;
  });

  /* ---------------- Minha conta: saldo e selos ---------------- */
  function htmlSaldoConta() {
    if (!servidor()) return '';
    estilo();
    setTimeout(async () => {
      await carregaFid(true);
      const box = $('#exSaldoConta');
      if (!box) return;
      if (!fidLigada() || !EX.fid.conta) { box.hidden = true; return; }
      const f = EX.fid, cf = f.config;
      const tit = { credito: 'cashback', premio: 'prêmio do cartão', uso: 'usado no pedido', devolucao: 'devolvido', estorno: 'estornado', ajuste: 'ajuste da loja', selo: 'selo' };
      box.innerHTML = '<span class="ex-nota">' + (cf.tipo === 'cashback' ? 'Seu cashback (' + String(cf.pct).replace('.', ',') + '% de volta)' : 'Seu cartão fidelidade') + '</span>' +
        '<b class="ex-v">' + brl(f.saldo) + '</b>' + (f.proximaExpira && f.saldo > 0 ? '<span class="ex-nota">parte vence em ' + new Date(f.proximaExpira).toLocaleDateString('pt-BR') + '</span>' : '') +
        (cf.tipo === 'selos' ? '<span>' + htmlSelos(Math.min(f.selos, cf.selosN), cf.selosN) + ' ' + f.selos + ' de ' + cf.selosN + ' selos</span>' : '') +
        ((f.movimentos || []).length ? '<ul>' + f.movimentos.slice(0, 6).map((m) => '<li>' + new Date(m.em).toLocaleDateString('pt-BR') + ' · ' + esc(tit[m.tipo] || m.tipo) + (m.valor ? ' ' + (m.valor > 0 ? '+' : '−') + brl(Math.abs(m.valor)) : m.selos ? ' ' + (m.selos > 0 ? '+' : '') + m.selos + ' selo' + (Math.abs(m.selos) > 1 ? 's' : '') : '') + (m.codigo ? ' · ' + esc(m.codigo) : '') + (m.desfeito ? ' (desfeito)' : '') + '</li>').join('') + '</ul>' : '') +
        '<span class="ex-nota">Use no fim do pedido, com a conta aberta.</span>';
      box.hidden = false;
    }, 0);
    return '<div class="ex-saldo-conta" id="exSaldoConta" hidden></div>';
  }

  window.ExtrasPP = {
    async iniciar(ctx) {
      C = ctx || {};
      if (window.PedidosPP) await PedidosPP.pronto;
      if (!servidor()) return;
      avaliacoesDoSite();
      if (!C.mesa && !C.balcao) { carregaAgenda(true); carregaFid(true); }
    },
    totais, htmlCheckout, erroConfirmar, agendado, podeAgendarFechado, linhaAgenda, camposPedido, noAcompanhamento, htmlSaldoConta,
    textoISO
  };
})();
