/*
 * Página do garçom (/garcom), módulo Salão (SALAO.md): no celular do garçom ou na maquininha de cartão com tela.
 *
 *  - entrar com o login da equipe (e trocar a senha quando a gestão pediu);
 *  - mapa das mesas por área, ao vivo (/api/eventos, com uma consulta a cada 20 s de reserva): livre, ocupada,
 *    chamando o garçom ou pedindo a conta (pisca e toca), aberta pelo cliente sem garçom, pedidos prontos para servir;
 *  - abrir a mesa (pessoas e, com o Rodízio, adultos e idades das crianças);
 *  - a conta: rodadas e status, lançar pedido (cardápio do salão), servir, cancelar, pessoas, taxa de serviço,
 *    transferir, juntar, fechar com uma ou mais formas de pagamento e imprimir (bobina de 58 ou 80 mm);
 *  - "Cozinha do rodízio": sabores aguardando, agrupados, e o botão "Saiu do forno";
 *  - rodízio "passando nas mesas" (modelo passando ou ambos): o sabor "na minha mão" (barra de baixo), o sinal de
 *    cada mesa no mapa (pode trazer, pausa, só doce), as mesas que podem receber e as que pediram aquele sabor, o
 *    garçom muda o sinal na conta, e um aviso a cada fornada ("Saiu do forno: … → levar nas mesas …").
 *
 * Os preços mostrados aqui são só uma prévia: vale sempre a conta do servidor (salao.js).
 * JavaScript puro, sem bibliotecas. Tudo o que vem do servidor passa por esc() antes de virar HTML.
 */
(function () {
  'use strict';

  /* ---------------- utilidades ---------------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cent = (v) => Math.round((+v || 0) * 100) / 100;
  const num2 = (v) => { const [i, d] = Math.abs(cent(v)).toFixed(2).split('.'); return (v < -0.004 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + d; };
  const brl = (v) => 'R$ ' + num2(v);
  // "12,50", "12.50", "1.234,50" → número
  const lerValor = (s) => { s = String(s || '').trim().replace(/[^\d.,-]/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); return cent(+s || 0); };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');
  const dataHora = (d) => d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  function tempoDesde(iso) {
    if (!iso) return '';
    const min = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
    if (min < 60) return min + ' min';
    return Math.floor(min / 60) + 'h' + String(min % 60).padStart(2, '0');
  }
  const aleatorio = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, (b) => (b % 36).toString(36)).join(''); };
  const novoToken = () => aleatorio(24);
  const novoCodigo = () => '#G' + aleatorio(4).toUpperCase();
  const guarda = {
    ler: (k, padrao) => { try { const v = localStorage.getItem('gc-' + k); return v == null ? padrao : JSON.parse(v); } catch (e) { return padrao; } },
    poe: (k, v) => { try { localStorage.setItem('gc-' + k, JSON.stringify(v)); } catch (e) { /* modo anônimo */ } }
  };
  const NOMES_PAG = { pix: 'Pix', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro', vale: 'Vale-refeição', outro: 'Outro', troco: 'Troco' };
  const NOMES_ST = { novo: 'Novo', preparo: 'Em preparo', forno: 'No forno', pronto: 'Pronto para servir', concluido: 'Servido', cancelado: 'Cancelado' };
  const CANAL = { garcom: 'garçom', mesa: 'pelo QR da mesa', tablet: 'pelo tablet' };

  /* ---------------- estado ---------------- */
  const E = {
    eu: null,            // usuário da sessão (/api/eu)
    S: null,             // mapa do salão (/api/salao)
    card: null, cardEm: 0, // cardápio do salão
    tela: 'mapa',        // mapa | conta
    aba: 'mesas',        // mesas | cozinha
    contaId: null, conta: null, mesaConta: null,
    fila: null,          // fila do rodízio
    minhas: guarda.ler('minhas', false),
    bobina: guarda.ler('bobina', 58),
    som: guarda.ler('som', true),
    carrinhos: {},       // contaId → itens ainda não enviados (fechar a janela não perde)
    vivo: false,
    vistos: null,        // chamados já avisados (para tocar só o novo)
    forno: null,         // rodízio passando nas mesas: /api/salao/rodizio/forno (passando, doces, sinais)
    mao: guarda.ler('mao', null), // { id, nome } do sabor que o garçom está carregando
    fornadaEm: 0         // hora do último aviso "saiu do forno" (o aviso de pedido pronto não passa por cima)
  };
  const raiz = $('#raiz');
  const admin = () => !!(E.S && E.S.eu && E.S.eu.admin);
  const meuNome = () => (E.S && E.S.eu && E.S.eu.nome) || (E.eu && E.eu.nome) || '';
  const pizzaria = () => !E.S || !E.S.loja || !['hamburgueria', 'restaurante'].includes(E.S.loja.tipo);
  const mesaPorId = (id) => (E.S ? E.S.mesas.find((m) => m.id === id) : null);
  // rodízio "passando nas mesas" (SALAO.md): o garçom anda com a pizza na mão e a mesa mostra um sinal
  const modeloRodizio = () => (E.S && E.S.config && E.S.config.rodizio && E.S.config.rodizio.modelo) || 'pedido';
  const passandoLigado = () => !!(E.S && E.S.rodizio && pizzaria() && ['passando', 'ambos'].includes(modeloRodizio()));
  const ehDoce = (id) => !!(E.forno && (E.forno.doces || []).includes(id));
  const SINAIS = { sim: 'Pode trazer', pausa: 'Pausa', doce: 'Só doce' };

  /* ---------------- servidor ---------------- */
  async function api(metodo, url, corpo) {
    let r;
    try {
      r = await fetch(url, { method: metodo, credentials: 'same-origin', cache: 'no-store', headers: corpo !== undefined ? { 'Content-Type': 'application/json' } : {}, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
    } catch (e) { const x = new Error('Sem conexão com a loja. Confira o Wi-Fi.'); x.status = 0; throw x; }
    let j = null;
    try { j = await r.json(); } catch (e) { /* sem corpo */ }
    if (!r.ok) {
      const x = new Error((j && j.erro) || 'Erro ' + r.status);
      x.status = r.status; x.dados = j || {};
      if (r.status === 401 && url !== '/api/login') semSessao();
      throw x;
    }
    return j || {};
  }

  /* ---------------- aviso rápido, som e vibração ---------------- */
  let toastT;
  // o = { html (já escapado), cls, ms }: aviso maior, com botão (a fornada)
  function avisa(txt, erro, o) {
    const t = $('#toast');
    o = o || {};
    if (o.html) t.innerHTML = o.html; else t.textContent = txt;
    t.className = 'gc-toast' + (erro ? ' erro' : '') + (o.cls ? ' ' + o.cls : ''); t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, o.ms || (erro ? 4500 : 2600));
  }
  $('#toast').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pega]');
    if (b) { poeNaMao(b.dataset.pega, b.dataset.nome); avisa('Na sua mão: ' + b.dataset.nome); return; }
    if (e.target.closest('[data-fecha-toast]')) $('#toast').hidden = true;
  });
  const falha = (e) => avisa(e && e.message ? e.message : 'Algo deu errado.', true);
  let audio = null;
  function destravaSom() {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
    } catch (e) { audio = null; }
  }
  document.addEventListener('pointerdown', destravaSom, { passive: true });
  // forte = chamado (dois toques agudos e vibração); fraco = pedido pronto
  function toca(forte, semVibrar) {
    if (navigator.vibrate && !semVibrar) { try { navigator.vibrate(forte ? [180, 90, 180] : 120); } catch (e) { /* sem vibração */ } }
    if (!E.som || !audio) return;
    const notas = forte ? [[880, 0], [1175, 0.18], [880, 0.42], [1175, 0.6]] : [[660, 0], [880, 0.15]];
    for (const [f, t] of notas) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const ini = audio.currentTime + t;
      g.gain.setValueAtTime(0.0001, ini); g.gain.exponentialRampToValueAtTime(0.35, ini + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ini + 0.16);
      o.connect(g); g.connect(audio.destination); o.start(ini); o.stop(ini + 0.18);
    }
  }

  /* ---------------- folha (janela de baixo) e diálogo ---------------- */
  // a folha entra no histórico: o "voltar" do Android fecha a folha em vez de sair da página
  let folhaAberta = false, ignoraPop = 0;
  const camada = $('#camada'), folha = $('#folha');
  function abreFolha(alta) {
    folha.className = 'folha' + (alta ? ' alta' : '');
    folha.onclick = folha.oninput = folha.onchange = null; // cada janela põe os seus
    camada.hidden = false;
    if (!folhaAberta) { folhaAberta = true; history.pushState({ gc: 'folha' }, ''); }
    return folha;
  }
  function fechaFolha() {
    if (!folhaAberta) return;
    folhaAberta = false; camada.hidden = true; folha.innerHTML = '';
    if (history.state && history.state.gc === 'folha') { ignoraPop++; history.back(); }
  }
  camada.addEventListener('click', (e) => { if (e.target === camada) fechaFolha(); });
  const topoFolha = (titulo) => '<div class="folha-topo"><h2 id="folha-tit">' + titulo + '</h2><button class="fecha" data-fecha aria-label="Fechar">×</button></div>';
  folha.addEventListener('click', (e) => { if (e.target.closest('[data-fecha]')) fechaFolha(); });

  // diálogo de confirmação (fica por cima da folha sem apagar o que estava nela)
  // o = { titulo, texto, ok, perigo, campo: { rotulo, obrigatorio, valor } } → true | texto do campo | null
  function pergunta(o) {
    return new Promise((fim) => {
      const d = $('#dialogo'), cx = d.firstElementChild;
      cx.innerHTML = '<h3>' + esc(o.titulo) + '</h3>' + (o.texto ? '<p>' + esc(o.texto) + '</p>' : '') +
        (o.campo ? '<label class="grupo"><span class="gc-rot">' + esc(o.campo.rotulo) + '</span><input class="campo" maxlength="200" value="' + esc(o.campo.valor || '') + '"></label>' : '') +
        '<div class="erro-msg" hidden></div><div class="linha-btns"><button class="btn" data-n>Voltar</button><button class="btn ' + (o.perigo ? 'alerta' : 'prim') + '" data-s>' + esc(o.ok || 'Sim') + '</button></div>';
      d.hidden = false;
      const inp = cx.querySelector('input');
      if (inp) setTimeout(() => inp.focus(), 50);
      const sai = (v) => { d.hidden = true; cx.innerHTML = ''; fim(v); };
      cx.querySelector('[data-n]').onclick = () => sai(null);
      cx.querySelector('[data-s]').onclick = () => {
        if (!inp) return sai(true);
        const v = inp.value.trim();
        if (o.campo.obrigatorio && !v) { const m = cx.querySelector('.erro-msg'); m.textContent = 'Preencha o ' + o.campo.rotulo.toLowerCase() + '.'; m.hidden = false; return; }
        sai(v);
      };
    });
  }

  // passo a passo: [−] valor [+]
  const passo = (chave, rotulo, valor, min, max, sub, tira) => '<div class="passo"><span class="rotulo">' + rotulo + (sub ? '<small>' + sub + '</small>' : '') + '</span>' +
    '<button type="button" data-passo="' + chave + '" data-d="-1"' + (valor <= min ? ' disabled' : '') + ' aria-label="Menos">−</button><output>' + valor + '</output>' +
    '<button type="button" data-passo="' + chave + '" data-d="1"' + (valor >= max ? ' disabled' : '') + ' aria-label="Mais">+</button>' + (tira ? '<button type="button" class="tira" data-tira="' + chave + '" aria-label="Tirar">×</button>' : '') + '</div>';

  /* ---------------- entrar e trocar a senha ---------------- */
  function semSessao() {
    E.eu = null; E.S = null;
    fechaFolha(); paraAoVivo();
    telaEntrar();
  }
  function telaEntrar(msg) {
    raiz.className = '';
    raiz.innerHTML = '<div class="entrar"><form novalidate><h1>Garçom</h1><p>Entre com o seu usuário da equipe.</p>' +
      '<label>Usuário<input class="campo" name="login" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>' +
      '<label>Senha<input class="campo" name="senha" type="password" autocomplete="current-password" required></label>' +
      '<div class="erro-msg"' + (msg ? '' : ' hidden') + '>' + esc(msg || '') + '</div>' +
      '<button class="btn prim bloco grande">Entrar</button></form></div>';
    const f = raiz.querySelector('form');
    f.login.focus();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const b = f.querySelector('button'), m = f.querySelector('.erro-msg');
      if (!f.login.value.trim() || !f.senha.value) { m.textContent = 'Preencha o usuário e a senha.'; m.hidden = false; return; }
      b.disabled = true;
      try {
        const r = await api('POST', '/api/login', { login: f.login.value.trim(), senha: f.senha.value });
        E.eu = r.usuario;
        if (E.eu.trocarSenha) telaSenha(f.senha.value); else inicia();
      } catch (er) { m.textContent = er.message; m.hidden = false; b.disabled = false; }
    };
  }
  function telaSenha(atual) {
    raiz.className = '';
    raiz.innerHTML = '<div class="entrar"><form novalidate><h1>Crie a sua senha</h1><p>Antes de começar, troque a senha que a loja passou por uma só sua (pelo menos 8 caracteres).</p>' +
      (atual ? '' : '<label>Senha atual<input class="campo" name="atual" type="password" autocomplete="current-password"></label>') +
      '<label>Nova senha<input class="campo" name="nova" type="password" autocomplete="new-password"></label>' +
      '<label>Repita a nova senha<input class="campo" name="repete" type="password" autocomplete="new-password"></label>' +
      '<div class="erro-msg" hidden></div><button class="btn prim bloco grande">Salvar e entrar</button>' +
      '<button type="button" class="link" data-sair>Sair</button></form></div>';
    const f = raiz.querySelector('form');
    (f.atual || f.nova).focus();
    f.querySelector('[data-sair]').onclick = sair;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const m = f.querySelector('.erro-msg'), b = f.querySelector('button');
      const erro = (t) => { m.textContent = t; m.hidden = false; };
      if (f.nova.value.length < 8) return erro('A senha precisa de pelo menos 8 caracteres.');
      if (f.nova.value !== f.repete.value) return erro('As duas senhas não são iguais.');
      b.disabled = true;
      try {
        await api('POST', '/api/equipe/minha-senha', { atual: atual || f.atual.value, nova: f.nova.value });
        E.eu.trocarSenha = false;
        inicia();
      } catch (er) { erro(er.message); b.disabled = false; }
    };
  }
  async function sair() {
    try { await api('POST', '/api/logout', {}); } catch (e) { /* já saiu */ }
    semSessao();
  }

  /* ---------------- ao vivo ---------------- */
  let fonte = null, reserva = null, relogio = null, agendado = null;
  function aoVivo() {
    paraAoVivo();
    if (window.EventSource) {
      fonte = new EventSource('/api/eventos');
      fonte.addEventListener('ola', () => { E.vivo = true; pintaVivo(); agenda(); });
      fonte.addEventListener('salao', (ev) => { let d = {}; try { d = JSON.parse(ev.data); } catch (e) { /* vazio */ } aoEventoSalao(d); });
      const dePedido = (ev) => { try { const p = JSON.parse(ev.data); if (p && p.modo === 'mesa') agenda(); } catch (e) { agenda(); } };
      fonte.addEventListener('novo', dePedido);
      fonte.addEventListener('atualizado', dePedido);
      fonte.onerror = () => { E.vivo = false; pintaVivo(); };
    }
    reserva = setInterval(() => atualiza(), 20000);
    relogio = setInterval(() => { if (!document.hidden && E.S) desenha(); }, 30000); // tempo das mesas
  }
  function paraAoVivo() {
    if (fonte) { fonte.close(); fonte = null; }
    clearInterval(reserva); clearInterval(relogio);
  }
  function aoEventoSalao(d) {
    if (d.tipo === 'pronto') {
      const m = mesaPorId(d.mesa);
      // a fornada manda um "pronto" por mesa logo antes: espera um pouco e não cobre o aviso do forno
      if (m && (!E.minhas || !m.conta || !m.conta.garcom || m.conta.garcom === meuNome())) {
        setTimeout(() => { if (Date.now() - E.fornadaEm > 3000) { toca(false); avisa('Pedido pronto para servir: mesa ' + m.numero); } }, 400);
      }
    }
    if (d.tipo === 'fornada' && passandoLigado()) avisoFornada(d);
    agenda();
  }
  // "Saiu do forno: Calabresa → levar nas mesas 3, 7" + vibração curta; um toque põe o sabor na mão
  function avisoFornada(d) {
    E.fornadaEm = Date.now();
    if (navigator.vibrate) { try { navigator.vibrate(90); } catch (e) { /* sem vibração */ } }
    toca(false, true);
    const mesas = String(d.mesas || '').trim();
    const varias = mesas.includes(',');
    const naMao = E.mao && E.mao.id === d.sabor;
    avisa('', false, { cls: 'fornada', ms: 9000, html:
      '<b class="ft-tit">Saiu do forno: ' + esc(d.nome || 'pizza') + (d.doce ? ' <span class="doce-tag">doce</span>' : '') + '</b>' +
      (mesas ? '<span class="ft-mesas">→ levar ' + (varias ? 'nas mesas ' : 'na mesa ') + esc(mesas) + '</span>' : '') +
      '<span class="ft-btns">' + (naMao ? '' : '<button class="btn prim sm" data-pega="' + esc(d.sabor) + '" data-nome="' + esc(d.nome || '') + '">Estou com ela</button>') +
      '<button class="btn sm" data-fecha-toast>Ok</button></span>' });
  }
  function agenda() { clearTimeout(agendado); agendado = setTimeout(atualiza, 300); }
  function pintaVivo() { const v = $('.gc-topo .vivo'); if (v) { v.className = 'vivo' + (E.vivo ? '' : ' off'); v.title = E.vivo ? 'Ao vivo' : 'Reconectando…'; } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && E.S) atualiza(); });

  // chamados (garçom, conta, mesa aberta pelo cliente): toca só quando aparece um novo
  function confereChamados(S) {
    const agora = new Map();
    for (const m of S.mesas) {
      if (m.conta && m.conta.chamado) agora.set('c' + m.id + m.conta.chamado + m.conta.chamadoEm, { m, txt: m.conta.chamado === 'conta' ? 'pediu a conta' : 'chamou o garçom' });
      else if (m.chamadoSemConta) agora.set('s' + m.id + m.chamadoSemConta.em, { m, txt: 'chamou o garçom' });
      if (m.conta && m.conta.peloCliente && !m.conta.garcom) agora.set('a' + m.conta.id, { m, txt: 'abriu a conta pelo QR' });
    }
    if (E.vistos) {
      const novos = Array.from(agora.keys()).filter((k) => !E.vistos.has(k));
      if (novos.length) { toca(true); const x = agora.get(novos[0]); avisa('Mesa ' + x.m.numero + ' ' + x.txt); }
    }
    E.vistos = new Set(agora.keys());
  }

  async function carregaMapa() {
    const S = await api('GET', '/api/salao');
    confereChamados(S);
    E.S = S;
  }
  async function carregaConta() {
    if (!E.contaId) return;
    const r = await api('GET', '/api/salao/contas/' + E.contaId);
    E.conta = r.conta; E.mesaConta = r.mesa;
  }
  async function carregaFila() { E.fila = (await api('GET', '/api/salao/rodizio/fila')).fila || []; }
  async function carregaForno() { E.forno = await api('GET', '/api/salao/rodizio/forno'); }
  let atualizando = false, deNovo = false;
  async function atualiza() {
    if (!E.eu) return;
    if (atualizando) { deNovo = true; return; }
    atualizando = true;
    try {
      await carregaMapa();
      if (E.tela === 'conta') await carregaConta();
      if (E.aba === 'cozinha' || temRodizio()) await carregaFila().catch(() => {});
      if (passandoLigado()) await carregaForno().catch(() => {});
      desenha();
    } catch (e) { if (e.status !== 401) { E.vivo = false; pintaVivo(); } }
    finally { atualizando = false; if (deNovo) { deNovo = false; agenda(); } }
  }

  async function inicia() {
    raiz.className = 'gc';
    raiz.innerHTML = '<p class="carregando">Carregando as mesas…</p>';
    try {
      await carregaMapa();
      if (temRodizio()) await carregaFila().catch(() => {});
      if (passandoLigado()) await carregaForno().catch(() => {});
    } catch (e) {
      if (e.status === 401) return;
      raiz.innerHTML = '<div class="gc-corpo"><div class="faixa vermelha">' + esc(e.message) + '<button class="btn sm" onclick="location.reload()">Tentar de novo</button></div></div>';
      return;
    }
    E.tela = 'mapa';
    const m = /^#conta-(\d+)$/.exec(location.hash); // a página foi recarregada com uma conta aberta
    history.replaceState({ gc: 'mapa' }, '', location.pathname);
    desenha();
    aoVivo();
    if (m) abreConta(+m[1]);
  }

  // o "voltar" do Android: fecha a folha; na conta, volta ao mapa
  window.addEventListener('popstate', () => {
    if (ignoraPop) { ignoraPop--; return; }
    if (!$('#dialogo').hidden) { $('#dialogo [data-n]').click(); }
    if (folhaAberta) { folhaAberta = false; camada.hidden = true; folha.innerHTML = ''; return; }
    if (E.tela === 'conta') { E.tela = 'mapa'; E.contaId = null; E.conta = null; desenha(); }
  });

  /* ---------------- desenho das telas ---------------- */
  const temRodizio = () => !!(E.S && (E.S.rodizio || (E.fila && E.fila.length)));
  function desenha() {
    if (!E.S) return;
    raiz.className = 'gc';
    const rolagem = window.scrollY;
    if (E.tela === 'conta' && E.conta) raiz.innerHTML = cabConta() + '<main class="gc-corpo">' + telaConta() + '</main>' + barraConta();
    else {
      const cozinha = E.aba === 'cozinha' && temRodizio();
      raiz.innerHTML = cabMapa() + '<main class="gc-corpo">' + (cozinha ? telaCozinha() : telaMapa()) + '</main>' + (!cozinha && passandoLigado() ? barraMao() : '');
    }
    window.scrollTo(0, rolagem);
  }
  function cabMapa() {
    const chamados = E.S.mesas.filter((m) => (m.conta && m.conta.chamado) || m.chamadoSemConta).length;
    const aguardando = (E.fila || []).reduce((t, g) => t + g.aguardando, 0);
    return '<div class="gc-cab"><header class="gc-topo"><h1>' + esc(E.S.loja.nome || 'Salão') + '</h1>' +
      '<span class="vivo' + (E.vivo ? '' : ' off') + '" title="' + (E.vivo ? 'Ao vivo' : 'Reconectando…') + '"><i></i></span>' +
      '<button class="eu" data-a="menu" aria-label="Menu"><span>' + esc(meuNome().split(' ')[0]) + '</span> ☰</button></header>' +
      (temRodizio() ? '<nav class="gc-abas"><button data-a="aba" data-v="mesas" aria-pressed="' + (E.aba === 'mesas') + '">Mesas' + (chamados ? ' <span class="bolinha">' + chamados + '</span>' : '') + '</button>' +
        '<button data-a="aba" data-v="cozinha" aria-pressed="' + (E.aba === 'cozinha') + '">Cozinha do rodízio' + (aguardando ? ' <span class="bolinha">' + aguardando + '</span>' : '') + '</button></nav>' : '') +
      (passandoLigado() && !(E.aba === 'cozinha' && temRodizio()) ? resumoMao() : '') + '</div>'; // o resumo fica preso no topo ao rolar o mapa
  }
  // "Só as minhas": as contas que são minhas, e as que ninguém pegou ainda (chamando ou abertas pelo cliente)
  const ehMinha = (m) => !!(m.conta && m.conta.garcom === meuNome());
  const semDono = (m) => (!m.conta && m.chamadoSemConta) || (m.conta && !m.conta.garcom);
  function telaMapa() {
    const S = E.S;
    let h = '';
    if (!S.ligado) h += '<div class="faixa amarela">Módulo desligado: só dá para fechar as contas abertas.</div>';
    else if (S.aberta === false) h += '<div class="faixa azul">Loja fora do horário: o QR das mesas não recebe pedidos agora.</div>';
    const chamando = S.mesas.filter((m) => (m.conta && m.conta.chamado) || m.chamadoSemConta);
    if (chamando.length) {
      h += '<div class="chamando-lista">' + chamando.map((m) => {
        const conta = m.conta && m.conta.chamado === 'conta';
        const desde = m.conta ? m.conta.chamadoEm : m.chamadoSemConta.em;
        return '<button class="' + (conta ? 'conta' : '') + '" data-a="mesa" data-id="' + m.id + '">Mesa ' + esc(m.numero) + ' ' + (conta ? 'pediu a conta' : 'chamou o garçom') + '<small>' + tempoDesde(desde) + '</small></button>';
      }).join('') + '</div>';
    }
    const ocupadas = S.mesas.filter((m) => m.conta).length;
    h += '<div class="barra-mapa"><button class="alterna" data-a="minhas" aria-pressed="' + E.minhas + '">Só as minhas</button>' +
      '<span class="resumo">' + ocupadas + ' de ' + S.mesas.length + ' ocupada' + (ocupadas === 1 ? '' : 's') + '</span></div>';
    const lista = E.minhas ? S.mesas.filter((m) => ehMinha(m) || semDono(m)) : S.mesas;
    if (!S.mesas.length) h += '<div class="faixa amarela">Nenhuma mesa cadastrada. O administrador cadastra em Gestão → Salão → Mesas.</div>';
    else if (!lista.length) h += '<p class="vazio">Nenhuma mesa sua agora.</p>';
    const areas = [];
    for (const m of lista) { const a = m.area || ''; let g = areas.find((x) => x.a === a); if (!g) areas.push((g = { a, l: [] })); g.l.push(m); }
    for (const g of areas) {
      if (areas.length > 1 || g.a) h += '<h2 class="area-tit">' + esc(g.a || 'Sem área') + '</h2>';
      h += '<div class="mesas">' + g.l.map(cartaoMesa).join('') + '</div>';
    }
    return h;
  }
  function cartaoMesa(m) {
    const c = m.conta;
    let cls = 'livre', tag = '', l1 = '', l2 = '';
    if (m.foraDoLimite && !c) { cls = 'fora'; l1 = 'Fora do plano'; l2 = 'limite de mesas'; }
    else if (c) {
      cls = 'ocupada';
      l1 = brl(c.total);
      l2 = tempoDesde(c.abertaEm) + (c.pessoas ? ' · ' + c.pessoas + (c.pessoas > 1 ? ' pessoas' : ' pessoa') : '');
      if (c.rodizio) tag = 'Rodízio';
      if (c.peloCliente && !c.garcom) { cls = 'cliente'; tag = 'Pelo QR'; }
      if (c.chamado === 'garcom') { cls = 'chama'; tag = 'Chamando'; }
      if (c.chamado === 'conta') { cls = 'pede-conta'; tag = 'Conta'; }
      if (m.foraDoLimite) l2 += ' · fora do plano';
    } else {
      l1 = 'Livre'; l2 = m.lugares + ' lugares';
      if (m.chamadoSemConta) { cls = 'chama'; tag = 'Chamando'; }
    }
    const prontos = c && c.prontos ? '<span class="prontos" title="Prontos para servir">' + c.prontos + ' pronto' + (c.prontos > 1 ? 's' : '') + '</span>' : '';
    // rodízio passando: o sinal da mesa (faixa de baixo) e, com um sabor na mão, quem pode receber
    let sinal = '', pediu = '', rotMao = '';
    if (passandoLigado()) {
      const sn = c && c.sinal;
      if (sn) { cls += ' sn-' + sn; sinal = '<span class="sinal">' + SINAIS[sn] + '</span>'; }
      const st = situacaoMao(m);
      if (st === 'pediu') { cls += ' mao-pediu'; pediu = '<span class="pediu">Pediu!</span>'; rotMao = ', pediu ' + E.mao.nome; }
      else if (st === 'pode') { cls += ' mao-pode'; rotMao = ', pode receber ' + E.mao.nome; }
      else if (st === 'nao' && !/chama|pede-conta|cliente/.test(cls)) cls += ' mao-nao';
    }
    const rot = 'Mesa ' + m.numero + ': ' + (tag ? tag + ', ' : '') + l1 + (c && c.prontos ? ', ' + c.prontos + ' pronto(s) para servir' : '') + (c && c.sinal && passandoLigado() ? ', sinal ' + SINAIS[c.sinal] : '') + rotMao;
    return '<button class="mesa ' + cls + '" data-a="mesa" data-id="' + m.id + '" aria-label="' + esc(rot) + '">' + (tag ? '<span class="tag">' + tag + '</span>' : '') +
      '<span class="num' + (String(m.numero).length > 3 ? ' longo' : '') + '">' + esc(m.numero) + (ehMinha(m) ? '<i class="minha" title="Sua mesa"></i>' : '') + '</span>' + pediu + prontos + '<span class="l1">' + l1 + '</span><span class="l2">' + esc(l2) + '</span>' + sinal + '</button>';
  }

  /* ---- rodízio passando nas mesas: o sabor "na minha mão" ---- */
  // null (nada na mão) | 'pediu' (a mesa pediu este sabor) | 'pode' (sinal verde, ou "só doce" com doce) | 'nao'
  function situacaoMao(m) {
    if (!E.mao) return null;
    const c = m.conta;
    if (!c || !c.sinal) return 'nao';
    if ((c.fatias || []).includes(E.mao.id)) return 'pediu'; // pediu pelo QR/tablet: vale mesmo em pausa
    if (levarNa().includes(String(m.numero))) return 'pediu'; // pediu e já saiu do forno (a fornada mais recente deste sabor)
    if (c.sinal === 'sim' || (c.sinal === 'doce' && ehDoce(E.mao.id))) return 'pode';
    return 'nao';
  }
  // mesas da última fornada do sabor na mão (o pedido delas já saiu do forno e não está mais em conta.fatias)
  function levarNa() {
    const p = E.mao && E.forno && (E.forno.passando || []).filter((x) => x.sabor === E.mao.id).sort((a, b) => Date.parse(b.em) - Date.parse(a.em))[0];
    return p && p.mesas ? String(p.mesas).split(/\s*,\s*/).filter(Boolean) : [];
  }
  const listaMesas = (nums) => (nums.length > 1 ? 'mesas ' : 'mesa ') + listaE(nums);
  function resumoMao() {
    if (!E.mao) return '';
    const pode = [], pediram = [];
    for (const m of E.S.mesas) { const st = situacaoMao(m); if (st === 'pediu') pediram.push(m.numero); if (st === 'pode' || st === 'pediu') pode.push(m.numero); }
    const doce = ehDoce(E.mao.id);
    return '<div class="resumo-mao' + (pode.length ? '' : ' nenhuma') + '" role="status"><b>' + esc(E.mao.nome) + (doce ? ' <span class="doce-tag">doce</span>' : '') + ' na mão:</b> ' +
      (pode.length ? pode.length + (pode.length > 1 ? ' mesas podem receber' : ' mesa pode receber') : 'nenhuma mesa pode receber agora') +
      (pediram.length ? ' · <span class="rm-pediu">' + esc(listaMesas(pediram)) + (pediram.length > 1 ? ' pediram' : ' pediu') + '</span>' : '') + '</div>';
  }
  function barraMao() {
    if (!E.mao) return '<div class="barra-fixa barra-mao"><button class="btn prim mao-btn" data-a="mao"><small>Pizza na mão</small>Escolher o sabor</button></div>';
    return '<div class="barra-fixa barra-mao"><button class="btn mao-btn com" data-a="mao"><small>Na minha mão · trocar</small>' + esc(E.mao.nome) + '</button>' +
      '<button class="btn mao-nada" data-a="maoNada">Nenhum</button></div>';
  }
  function poeNaMao(id, nome) {
    E.mao = id ? { id, nome: nome || id } : null;
    guarda.poe('mao', E.mao);
    if (E.tela === 'mapa') desenha();
  }
  // lista com busca: primeiro o que acabou de sair do forno, depois o que as mesas pediram, depois todos
  async function folhaMao() {
    const f = abreFolha(true);
    f.innerHTML = topoFolha('Qual pizza está na sua mão?') + '<div class="folha-corpo"><p class="carregando">Carregando os sabores…</p></div>';
    let todos = [];
    try { todos = ((await carregaCardapio()).rodizio || {}).sabores || []; } catch (e) { /* sem cardápio: fica só o que está passando */ }
    if (!folhaAberta) return;
    const passando = ((E.forno && E.forno.passando) || []).slice().sort((a, b) => Date.parse(b.em) - Date.parse(a.em));
    const pedidos = new Map(); // sabor → números das mesas que pediram
    for (const m of E.S.mesas) for (const id of ((m.conta && m.conta.fatias) || [])) { if (!pedidos.has(id)) pedidos.set(id, []); if (!pedidos.get(id).includes(m.numero)) pedidos.get(id).push(m.numero); }
    const nomeDe = (id) => { const s = todos.find((x) => x.id === id) || passando.find((x) => x.sabor === id); return s ? s.nome : id; };
    const B = { busca: '' };
    const linha = (id, nome, sub, esgotado, destaque) => '<button class="sab-mao' + (E.mao && E.mao.id === id ? ' atual' : '') + (destaque ? ' ' + destaque : '') + '" data-id="' + esc(id) + '" data-nome="' + esc(nome) + '"' + (esgotado ? ' disabled' : '') + '>' +
      '<span class="n">' + esc(nome) + (ehDoce(id) ? ' <span class="doce-tag">doce</span>' : '') + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + (esgotado ? '<span class="esg">acabou</span>' : E.mao && E.mao.id === id ? '<span class="ok">na mão</span>' : '') + '</button>';
    const subPedido = (id) => (pedidos.has(id) ? '<b class="sm-pediu">' + esc(listaMesas(pedidos.get(id))) + (pedidos.get(id).length > 1 ? ' pediram' : ' pediu') + '</b>' : '');
    const lista = () => {
      const q = norm(B.busca.trim());
      if (q) {
        const achou = todos.filter((s) => norm(s.nome).includes(q) || norm(s.ing).includes(q));
        return achou.length ? '<div class="sabs-mao">' + achou.map((s) => linha(s.id, s.nome, subPedido(s.id), s.esgotado)).join('') + '</div>' : '<p class="vazio">Nenhum sabor com “' + esc(B.busca.trim()) + '”.</p>';
      }
      let h = '';
      const ja = new Set();
      if (passando.length) {
        h += '<h3 class="gc-rot">Acabou de sair do forno</h3><div class="sabs-mao">' + passando.map((p) => { ja.add(p.sabor); return linha(p.sabor, p.nome, 'saiu há ' + tempoDesde(p.em) + (subPedido(p.sabor) ? ' · ' + subPedido(p.sabor) : p.mesas ? ' · pedido: ' + esc(listaMesas(String(p.mesas).split(/\s*,\s*/))) : ''), false, 'quente'); }).join('') + '</div>';
      }
      const ped = Array.from(pedidos.keys()).filter((id) => !ja.has(id));
      if (ped.length) { h += '<h3 class="gc-rot">Pedidos pelas mesas</h3><div class="sabs-mao">' + ped.map((id) => { ja.add(id); return linha(id, nomeDe(id), subPedido(id), false, 'pedido'); }).join('') + '</div>'; }
      const resto = todos.filter((s) => !ja.has(s.id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      if (resto.length) h += '<h3 class="gc-rot">Todos os sabores</h3><div class="sabs-mao">' + resto.map((s) => linha(s.id, s.nome, '', s.esgotado)).join('') + '</div>';
      return h || '<p class="vazio">Nenhum sabor no rodízio.</p>';
    };
    f.innerHTML = topoFolha('Qual pizza está na sua mão?') + '<div class="folha-corpo">' +
      '<div class="busca-g"><span aria-hidden="true">🔍</span><input type="search" placeholder="Buscar sabor" aria-label="Buscar sabor" autocomplete="off" data-busca></div>' +
      '<button class="btn bloco mao-nenhum" data-nenhum>Nenhum (mãos livres)</button><div data-lista>' + lista() + '</div></div>';
    f.oninput = (e) => { if (e.target.matches('[data-busca]')) { B.busca = e.target.value; f.querySelector('[data-lista]').innerHTML = lista(); } };
    f.onclick = (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.hasAttribute('data-nenhum')) { fechaFolha(); poeNaMao(null); }
      else if (t.classList.contains('sab-mao')) { fechaFolha(); poeNaMao(t.dataset.id, t.dataset.nome); window.scrollTo(0, 0); }
    };
  }

  /* ---- cozinha do rodízio ---- */
  function telaCozinha() {
    const f = E.fila || [];
    if (!f.length) return '<div class="bloco"><p class="vazio">Nenhuma fatia aguardando. Quando a mesa pedir um sabor, ele aparece aqui.</p></div>';
    return f.map((g) => '<section class="bloco sabor-fila"><div class="sf-topo"><h2>' + esc(g.nome) + '</h2>' +
      (g.aguardando ? '<span class="qtd">' + g.aguardando + '</span>' : '') + '</div>' +
      (g.aguardando ? '<div class="info"><span><b>' + g.aguardando + ' fatia' + (g.aguardando > 1 ? 's' : '') + '</b> · ' + g.pizzas + ' pizza' + (g.pizzas > 1 ? 's' : '') + '</span><span>Mesa' + (g.mesas.length > 1 ? 's ' : ' ') + esc(listaE(g.mesas)) + '</span><span>há ' + tempoDesde(g.desde) + '</span></div>' +
        '<button class="btn prim bloco" data-a="forno" data-sabor="' + esc(g.sabor) + '" data-nome="' + esc(g.nome) + '">Saiu do forno</button>' : '') +
      (g.prontasMesas && g.prontasMesas.length ? '<div class="prontas">Prontas para servir: ' + g.prontasMesas.map((x) => '<button class="btn sm" data-a="servir" data-id="' + x.pedido + '">Servido na mesa ' + esc(x.mesa) + '</button>').join('') + '</div>' : '') +
      '</section>').join('');
  }
  const listaE = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l.join(''));

  /* ---- a conta da mesa ---- */
  function cabConta() {
    const m = E.mesaConta || mesaPorId(E.conta.mesaId) || {};
    return '<div class="gc-cab"><header class="gc-topo"><button class="voltar" data-a="voltar" aria-label="Voltar às mesas">‹</button><h1>Mesa ' + esc(m.numero || '') + (m.area ? ' <small style="font-size:13px;opacity:.75">' + esc(m.area) + '</small>' : '') + '</h1>' +
      '<span class="vivo' + (E.vivo ? '' : ' off') + '"><i></i></span><button class="eu" data-a="menu" aria-label="Menu">☰</button></header></div>';
  }
  const ehRodada = (p) => !p.rodizio && !p.cobrancaRodizio;
  function telaConta() {
    const c = E.conta;
    let h = '';
    if (c.situacao !== 'aberta') {
      h += '<div class="faixa ' + (c.situacao === 'fechada' ? 'verde' : 'vermelha') + '">' + (c.situacao === 'fechada' ? 'Conta fechada' + (c.fechadaEm ? ' às ' + hora(c.fechadaEm) : '') + (c.fechadaPor ? ' por ' + esc(c.fechadaPor) : '') + '.' : 'Conta cancelada' + (c.motivo ? ': ' + esc(c.motivo) : '') + '.') + '</div>';
    }
    if (c.situacao === 'aberta' && c.chamado) h += '<div class="faixa vermelha"><b>' + (c.chamado === 'conta' ? 'A mesa pediu a conta' : 'A mesa chamou o garçom') + '</b> há ' + tempoDesde(c.chamadoEm) + '<button class="btn alerta sm" data-a="atender">Atender</button></div>';
    else if (c.situacao === 'aberta' && c.peloCliente && !c.garcom) h += '<div class="faixa azul">Aberta pelo cliente (QR), sem garçom.<button class="btn prim sm" data-a="atender">Assumir a mesa</button></div>';
    h += '<section class="bloco"><div class="info"><span>Aberta há <b>' + tempoDesde(c.abertaEm) + '</b></span><span>Pessoas: <b>' + (c.pessoas || '—') + '</b></span><span>Garçom: <b>' + esc(c.garcom || '—') + '</b></span>' +
      (c.impressaEm ? '<span>Impressa às ' + hora(c.impressaEm) + '</span>' : '') + '</div></section>';
    if (c.rodizio) h += blocoRodizio(c);
    const rodadas = c.pedidos.filter(ehRodada);
    h += '<section class="bloco"><h2>Pedidos <small>' + (rodadas.length ? rodadas.length + (rodadas.length > 1 ? ' envios' : ' envio') : '') + '</small></h2>' +
      (rodadas.length ? rodadas.map((p, i) => blocoPedido(p, i, c)).join('') : '<p class="vazio">Nada lançado ainda.</p>') + '</section>';
    h += blocoTotais(c);
    if (c.situacao === 'aberta') {
      const podeRodizio = E.S.rodizio && pizzaria() && !c.rodizio;
      h += '<section class="acoes-grade">' +
        '<button class="btn" data-a="imprimir">Imprimir conta</button>' +
        '<button class="btn" data-a="pessoas">' + (c.rodizio ? 'Pessoas do rodízio' : 'Pessoas') + '</button>' +
        (podeRodizio ? '<button class="btn" data-a="abrirRodizio">Abrir rodízio</button>' : '') +
        '<button class="btn" data-a="transferir">Trocar de mesa</button>' +
        '<button class="btn" data-a="juntar">Juntar mesas</button>' +
        (admin() ? '<button class="btn perigo" data-a="cancelarConta">Cancelar conta</button>' : '') + '</section>';
    }
    return h;
  }
  function blocoRodizio(c) {
    const r = c.rodizio;
    const cob = c.pedidos.find((p) => p.cobrancaRodizio && p.status !== 'cancelado');
    const idades = (r.criancas || []).slice().sort((a, b) => a - b);
    const fatias = (r.pendentes || []);
    const sn = r.sinal || 'sim';
    const sinais = passandoLigado() && c.situacao === 'aberta' ? '<div class="grupo"><p class="gc-rot" style="margin:0">Sinal da mesa <span class="sinal-atual s-' + sn + '">' + SINAIS[sn] + '</span></p>' +
      '<div class="sinais-btns">' + ['sim', 'pausa', 'doce'].map((s) => '<button class="s-' + s + '" data-a="sinal" data-v="' + s + '" aria-pressed="' + (s === sn) + '">' + SINAIS[s] + '</button>').join('') + '</div></div>' : '';
    return '<section class="bloco"><h2>Rodízio <small>' + r.adultos + ' adulto' + (r.adultos === 1 ? '' : 's') + (idades.length ? ' + ' + idades.length + ' criança' + (idades.length > 1 ? 's' : '') + ' (' + idades.join(', ') + ' anos)' : '') + '</small></h2>' + sinais +
      (cob ? '<ul class="itens">' + cob.itens.map(linhaItem).join('') + '</ul>' : '') +
      '<p class="gc-rot" style="margin:4px 0 0">Fatias a caminho (' + fatias.length + ' de ' + r.maxPendentes + ')</p>' +
      (fatias.length ? '<div class="fatias">' + fatias.map((f) => '<div class="fatia">' + esc(nomeSabor(f.sabor) || f.nome.replace(/^Rodízio:\s*/, '')) + ' <span class="st ' + f.status + '">' + NOMES_ST[f.status] + '</span>' +
        (f.status === 'pronto' ? '<button class="btn prim sm" data-a="servir" data-id="' + f.id + '">Servido</button>' : '') + '</div>').join('') + '</div>' : '<p class="vazio">Nenhuma fatia pedida agora.</p>') +
      '</section>';
  }
  const nomeSabor = (id) => { const s = E.card && E.card.dados && (E.card.dados.sabores || []).find((x) => x.id === id); return s ? s.nome : ''; };
  const linhaItem = (i) => '<li><span class="q">' + i.qtd + '×</span><span class="n">' + esc(i.nome) + (i.detalhe ? '<small>' + esc(i.detalhe) + '</small>' : '') + (i.obs ? '<small>Obs.: ' + esc(i.obs) + '</small>' : '') + '</span><span class="v">' + num2(i.valor) + '</span></li>';
  function blocoPedido(p, i, c) {
    const aberta = c.situacao === 'aberta';
    const bar = p.setor === 'bar';
    const acoes = [];
    if (aberta && (p.status === 'pronto' || (bar && ['novo', 'preparo'].includes(p.status)))) acoes.push('<button class="btn prim sm" data-a="servir" data-id="' + p.id + '">Servido</button>');
    if (aberta && p.status !== 'cancelado' && (['novo', 'preparo'].includes(p.status) || admin())) acoes.push('<button class="btn perigo sm" data-a="cancelarPedido" data-id="' + p.id + '" data-st="' + p.status + '">Cancelar</button>');
    const st = bar && p.status === 'preparo' ? 'No bar' : NOMES_ST[p.status] || p.status;
    return '<div class="rodada' + (p.status === 'cancelado' ? ' cancelada' : '') + '"><div class="rodada-topo"><span>' + (i + 1) + 'º · ' + hora(p.criadoEm) + ' · ' + (bar ? 'Bar' : 'Cozinha') + ' · ' + esc(CANAL[p.canal] || p.canal) + (p.apelido ? ' · ' + esc(p.apelido) : '') + '</span><span class="st ' + p.status + '">' + st + '</span></div>' +
      '<ul class="itens">' + p.itens.map(linhaItem).join('') + '</ul>' + (p.status === 'cancelado' && p.motivo ? '<small class="nota">Motivo: ' + esc(p.motivo) + '</small>' : '') +
      (acoes.length ? '<div class="rodada-acoes">' + acoes.join('') + '</div>' : '') + '</div>';
  }
  function blocoTotais(c) {
    const aberta = c.situacao === 'aberta';
    const taxaCheia = cent(c.subtotal * c.taxaPct / 100);
    let h = '<section class="bloco"><div class="totais"><div><span>Consumo</span><b>' + brl(c.subtotal) + '</b></div>';
    if (c.semTaxa) h += '<div class="taxa-linha"><span>Taxa de serviço (' + num2(c.taxaPct).replace(',00', '') + '%) <small class="nota">retirada' + (c.semTaxaPor ? ' por ' + esc(c.semTaxaPor) : '') + '</small></span><span class="riscado">' + brl(taxaCheia) + '</span></div>';
    else h += '<div class="taxa-linha"><span>Taxa de serviço (' + num2(c.taxaPct).replace(',00', '') + '%)</span><b>' + brl(c.taxa) + '</b></div>';
    if (c.desconto > 0) h += '<div><span>Desconto</span><b>− ' + brl(c.desconto) + '</b></div>';
    h += '<div class="total"><span>Total</span><span>' + brl(c.total) + '</span></div>';
    if (c.pessoas > 1) h += '<div class="nota"><span>Por pessoa (' + c.pessoas + ')</span><span>' + brl(c.total / c.pessoas) + '</span></div>';
    if (!aberta && c.pagamentos && c.pagamentos.length) h += c.pagamentos.map((p) => '<div class="nota"><span>' + esc(NOMES_PAG[p.forma] || p.forma) + '</span><span>' + brl(Math.abs(p.valor)) + '</span></div>').join('');
    h += '</div>';
    if (aberta && c.taxaPct > 0) h += c.semTaxa ? '<button class="btn sm" data-a="taxa" data-v="0">Voltar a taxa de serviço</button>' : '<button class="btn sm perigo" data-a="taxa" data-v="1">Tirar a taxa de serviço</button>';
    return h + '</section>';
  }
  function barraConta() {
    const c = E.conta;
    if (c.situacao !== 'aberta') return '<div class="barra-fixa"><button class="btn" data-a="voltar">Voltar às mesas</button><button class="btn prim" data-a="imprimir">Imprimir conta</button></div>';
    const n = (E.carrinhos[c.id] && E.carrinhos[c.id].itens.length) || 0;
    return '<div class="barra-fixa"><button class="btn prim" data-a="lancar"' + (E.S.ligado ? '' : ' disabled') + '>Lançar pedido' + (n ? ' (' + n + ')' : '') + '</button><button class="btn ouro" data-a="fechar">Fechar conta</button></div>';
  }

  /* ---------------- ações (cliques na tela principal) ---------------- */
  const acoes = {
    aba: (d) => { E.aba = d.v; if (E.aba === 'cozinha') carregaFila().then(desenha).catch(falha); desenha(); window.scrollTo(0, 0); },
    minhas: () => { E.minhas = !E.minhas; guarda.poe('minhas', E.minhas); desenha(); },
    menu: folhaMenu,
    mesa: (d) => {
      const m = mesaPorId(+d.id);
      if (!m) return;
      if (m.conta) return abreConta(m.conta.id);
      if (m.foraDoLimite) return avisa('Esta mesa passou do limite de mesas do plano da loja.', true);
      folhaAbrir(m);
    },
    voltar: () => { if (history.state && history.state.gc === 'conta') history.back(); else { E.tela = 'mapa'; E.contaId = null; E.conta = null; desenha(); } },
    atender: async (d, b) => { b.disabled = true; try { await api('POST', '/api/salao/contas/' + E.conta.id + '/atender', {}); await atualiza(); } catch (e) { falha(e); b.disabled = false; } },
    servir: async (d, b) => {
      b.disabled = true;
      try { await api('POST', '/api/salao/pedidos/' + d.id, { status: 'concluido' }); avisa('Servido.'); await atualiza(); } catch (e) { falha(e); b.disabled = false; }
    },
    cancelarPedido: async (d) => {
      const depois = !['novo', 'preparo'].includes(d.st);
      const motivo = await pergunta({ titulo: 'Cancelar este pedido?', texto: depois ? 'O pedido já passou da cozinha: informe o motivo.' : 'Sai da conta e da fila da cozinha.', ok: 'Cancelar pedido', perigo: true, campo: { rotulo: 'Motivo', obrigatorio: depois } });
      if (motivo === null) return;
      try { await api('POST', '/api/salao/pedidos/' + d.id, { status: 'cancelado', motivo: motivo || 'cancelado pelo garçom' }); avisa('Pedido cancelado.'); await atualiza(); } catch (e) { falha(e); }
    },
    taxa: async (d) => {
      const sem = d.v === '1';
      if (sem && !(await pergunta({ titulo: 'O cliente não quer pagar a taxa?', texto: 'A taxa de serviço sai desta conta. Fica registrado que foi você quem tirou.', ok: 'Tirar a taxa', perigo: true }))) return;
      try { const r = await api('POST', '/api/salao/contas/' + E.conta.id + '/taxa', { semTaxa: sem }); E.conta = r.conta; desenha(); avisa(sem ? 'Taxa de serviço retirada.' : 'Taxa de serviço de volta.'); } catch (e) { falha(e); }
    },
    forno: async (d, b) => {
      b.disabled = true;
      try { const r = await api('POST', '/api/salao/rodizio/pronto', { sabor: d.sabor }); avisa(d.nome + ': ' + r.prontas + ' fatia' + (r.prontas === 1 ? '' : 's') + ' pronta' + (r.prontas === 1 ? '' : 's') + ' para servir.'); await atualiza(); } catch (e) { falha(e); b.disabled = false; }
    },
    mao: () => folhaMao(),
    maoNada: () => { poeNaMao(null); avisa('Mãos livres.'); },
    sinal: async (d, b) => {
      if (d.v === ((E.conta.rodizio && E.conta.rodizio.sinal) || 'sim')) return;
      b.disabled = true;
      try {
        const r = await api('POST', '/api/salao/contas/' + E.conta.id + '/sinal', { sinal: d.v });
        if (r.conta) E.conta = r.conta;
        desenha(); avisa('Sinal da mesa: ' + SINAIS[d.v] + '.'); agenda();
      } catch (e) { falha(e); b.disabled = false; }
    },
    lancar: () => folhaLancar(),
    fechar: () => folhaFechar(),
    imprimir: () => folhaImprimir(E.conta, E.mesaConta),
    pessoas: () => (E.conta.rodizio ? folhaRodizio(E.conta) : folhaPessoas(E.conta)),
    abrirRodizio: () => folhaRodizio(E.conta),
    transferir: () => folhaMesas('transferir'),
    juntar: () => folhaMesas('juntar'),
    cancelarConta: async () => {
      const motivo = await pergunta({ titulo: 'Cancelar a conta inteira?', texto: 'Todos os pedidos desta mesa são cancelados e a mesa fica livre. Use para trote ou mesa que foi embora sem consumir.', ok: 'Cancelar conta', perigo: true, campo: { rotulo: 'Motivo', obrigatorio: true } });
      if (motivo === null) return;
      try { await api('POST', '/api/salao/contas/' + E.conta.id + '/cancelar', { motivo }); avisa('Conta cancelada.'); acoes.voltar(); atualiza(); } catch (e) { falha(e); }
    }
  };
  raiz.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled || !acoes[b.dataset.a]) return;
    acoes[b.dataset.a](b.dataset, b);
  });

  async function abreConta(id) {
    E.contaId = id;
    try {
      await carregaConta();
      if (!E.card) carregaCardapio().then(() => { if (E.tela === 'conta') desenha(); }).catch(() => {}); // nomes dos sabores do rodízio
      if (E.tela !== 'conta') history.pushState({ gc: 'conta' }, '', '#conta-' + id);
      E.tela = 'conta';
      desenha(); window.scrollTo(0, 0);
    } catch (e) { E.contaId = null; falha(e); }
  }

  /* ---------------- menu (você, bobina, som, sair) ---------------- */
  function folhaMenu() {
    const f = abreFolha();
    const pinta = () => {
      f.innerHTML = topoFolha(esc(meuNome())) + '<div class="folha-corpo">' +
        '<p class="nota">' + (admin() ? 'Administrador' : E.S.eu.papel === 'garcom' ? 'Garçom' : 'Equipe') + ' · ' + esc(E.S.loja.nome) + '</p>' +
        '<div class="grupo"><p class="gc-rot">Bobina da impressora</p><div class="opcoes"><button data-b="58" aria-pressed="' + (E.bobina === 58) + '">58 mm<small>maquininha, térmica pequena</small></button><button data-b="80" aria-pressed="' + (E.bobina === 80) + '">80 mm<small>térmica de balcão</small></button></div></div>' +
        '<div class="grupo"><p class="gc-rot">Som dos chamados</p><div class="opcoes"><button data-som="1" aria-pressed="' + E.som + '">Ligado</button><button data-som="0" aria-pressed="' + !E.som + '">Desligado</button><button data-teste>Testar</button></div></div>' +
        '<button class="btn bloco" data-recarrega>Atualizar as mesas</button><button class="btn perigo bloco" data-sair>Sair</button></div>';
    };
    pinta();
    f.onclick = (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.b) { E.bobina = +t.dataset.b; guarda.poe('bobina', E.bobina); pinta(); }
      else if (t.dataset.som) { E.som = t.dataset.som === '1'; guarda.poe('som', E.som); pinta(); }
      else if (t.hasAttribute('data-teste')) { destravaSom(); toca(true); }
      else if (t.hasAttribute('data-recarrega')) { fechaFolha(); atualiza(); }
      else if (t.hasAttribute('data-sair')) { fechaFolha(); sair(); }
    };
  }

  /* ---------------- abrir a mesa ---------------- */
  // prévia do rodízio (a conta que vale é a do servidor): preço por dia e turno, criança por faixa de idade
  function precoRodizioAgora() {
    const cfg = E.S.config && E.S.config.rodizio;
    if (!cfg) return null;
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
    const [ch, cm] = String(cfg.corteAlmoco || '16:00').split(':').map(Number);
    const turno = (+p.hour) * 60 + (+p.minute) < ch * 60 + cm && +p.hour >= 6 ? 'almoco' : 'jantar';
    const l = cfg.precos || [];
    const x = l.find((q) => q.dias.includes(dia) && q.turno === turno) || l.find((q) => q.dias.includes(dia) && q.turno === 'todos');
    return x && x.valor > 0 ? { valor: x.valor, turno } : null;
  }
  function previaRodizio(adultos, idades) {
    const pa = precoRodizioAgora();
    if (!pa) return '<div class="faixa amarela">Sem preço do rodízio para hoje. O administrador cadastra em Gestão → Salão → Rodízio.</div>';
    const faixas = (E.S.config.rodizio.criancas || []).slice().sort((a, b) => a.ate - b.ate);
    let t = pa.valor * adultos;
    for (const i of idades) { const f = faixas.find((x) => i <= x.ate); t += pa.valor * (f ? f.pct : 100) / 100; }
    const regra = faixas.map((f) => 'até ' + f.ate + ' anos ' + (f.pct === 0 ? 'não paga' : 'paga ' + f.pct + '%')).join('; ');
    return '<div class="faixa verde">Rodízio ' + (pa.turno === 'almoco' ? 'almoço' : 'jantar') + ': ' + brl(pa.valor) + ' por adulto · total ' + brl(t) + (regra ? '<small style="display:block;width:100%;font-weight:600">Crianças: ' + esc(regra) + '.</small>' : '') + '</div>';
  }
  function htmlRodizio(R) {
    return passo('adultos', 'Adultos', R.adultos, 0, 60) +
      R.criancas.map((idade, i) => passo('cri' + i, 'Criança ' + (i + 1), idade, 0, 17, idade + (idade === 1 ? ' ano' : ' anos'), true)).join('') +
      '<button type="button" class="btn bloco" data-add-crianca' + (R.criancas.length >= 30 ? ' disabled' : '') + '>+ Criança (idade)</button>' + previaRodizio(R.adultos, R.criancas);
  }
  function mexeRodizio(R, t) {
    if (t.dataset.passo === 'adultos') R.adultos = Math.max(0, Math.min(60, R.adultos + +t.dataset.d));
    else if (t.dataset.passo && t.dataset.passo.startsWith('cri')) { const i = +t.dataset.passo.slice(3); R.criancas[i] = Math.max(0, Math.min(17, R.criancas[i] + +t.dataset.d)); }
    else if (t.dataset.tira && t.dataset.tira.startsWith('cri')) R.criancas.splice(+t.dataset.tira.slice(3), 1);
    else if (t.hasAttribute('data-add-crianca')) R.criancas.push(6);
    else return false;
    return true;
  }
  function folhaAbrir(m) {
    if (!E.S.ligado) return avisa('Módulo desligado: não dá para abrir mesa.', true);
    const comRodizio = E.S.rodizio && pizzaria();
    const A = { pessoas: Math.min(2, m.lugares || 2), rodizio: false, R: { adultos: 2, criancas: [] }, erro: '' };
    const f = abreFolha();
    const pinta = () => {
      f.innerHTML = topoFolha('Abrir a mesa ' + esc(m.numero)) + '<div class="folha-corpo">' +
        (m.chamadoSemConta ? '<div class="faixa vermelha">Esta mesa chamou o garçom há ' + tempoDesde(m.chamadoSemConta.em) + '.<button class="btn sm" data-atendido>Atendido</button></div>' : '') +
        (comRodizio ? '<div class="opcoes"><button data-rod="0" aria-pressed="' + !A.rodizio + '">À la carte</button><button data-rod="1" aria-pressed="' + A.rodizio + '">Rodízio</button></div>' : '') +
        (A.rodizio ? htmlRodizio(A.R) : passo('pessoas', 'Pessoas na mesa', A.pessoas, 1, 60, m.lugares + ' lugares')) +
        (A.erro ? '<div class="erro-msg">' + esc(A.erro) + '</div>' : '') + '</div>' +
        '<div class="folha-pe"><button class="btn prim bloco grande" data-ok' + (A.rodizio && !A.R.adultos && !A.R.criancas.length ? ' disabled' : '') + '>Abrir mesa' + (A.rodizio ? ' com rodízio' : '') + '</button></div>';
    };
    pinta();
    f.onclick = async (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.rod) { A.rodizio = t.dataset.rod === '1'; if (A.rodizio) A.R.adultos = A.pessoas; return pinta(); }
      if (t.dataset.passo === 'pessoas') { A.pessoas = Math.max(1, Math.min(60, A.pessoas + +t.dataset.d)); return pinta(); }
      if (mexeRodizio(A.R, t)) return pinta();
      if (t.hasAttribute('data-atendido')) {
        try { await api('DELETE', '/api/salao/mesas/' + m.id + '/chamado'); m.chamadoSemConta = null; avisa('Chamado atendido.'); fechaFolha(); atualiza(); } catch (er) { falha(er); }
        return;
      }
      if (t.hasAttribute('data-ok')) {
        t.disabled = true;
        const corpo = A.rodizio ? { pessoas: A.R.adultos + A.R.criancas.length, rodizio: { adultos: A.R.adultos, criancas: A.R.criancas } } : { pessoas: A.pessoas };
        try {
          const r = await api('POST', '/api/salao/mesas/' + m.id + '/abrir', corpo);
          fechaFolha();
          await carregaMapa().catch(() => {});
          abreConta(r.conta.id);
        } catch (er) {
          A.erro = er.message; pinta();
          atualiza(); // a conta pode ter sido aberta mesmo com o rodízio recusado (sem preço do dia)
        }
      }
    };
  }

  /* ---------------- pessoas e rodízio de uma conta aberta ---------------- */
  function folhaPessoas(c) {
    let n = c.pessoas || 1;
    const f = abreFolha();
    const pinta = () => { f.innerHTML = topoFolha('Pessoas na mesa') + '<div class="folha-corpo">' + passo('p', 'Pessoas', n, 1, 60, 'para dividir a conta') + '</div><div class="folha-pe"><button class="btn prim bloco grande" data-ok>Salvar</button></div>'; };
    pinta();
    f.onclick = async (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.passo) { n = Math.max(1, Math.min(60, n + +t.dataset.d)); return pinta(); }
      if (t.hasAttribute('data-ok')) {
        t.disabled = true;
        try { await api('POST', '/api/salao/contas/' + c.id + '/pessoas', { pessoas: n }); fechaFolha(); await atualiza(); } catch (er) { falha(er); t.disabled = false; }
      }
    };
  }
  function folhaRodizio(c) {
    const R = c.rodizio ? { adultos: c.rodizio.adultos, criancas: (c.rodizio.criancas || []).slice() } : { adultos: c.pessoas || 2, criancas: [] };
    let erro = '';
    const f = abreFolha();
    const pinta = () => {
      f.innerHTML = topoFolha(c.rodizio ? 'Pessoas do rodízio' : 'Abrir rodízio') + '<div class="folha-corpo">' + htmlRodizio(R) +
        (c.rodizio ? '<p class="nota">A cobrança do rodízio é refeita com o novo número de pessoas.</p>' : '') + (erro ? '<div class="erro-msg">' + esc(erro) + '</div>' : '') + '</div>' +
        '<div class="folha-pe"><button class="btn prim bloco grande" data-ok' + (!R.adultos && !R.criancas.length ? ' disabled' : '') + '>' + (c.rodizio ? 'Salvar' : 'Abrir rodízio') + '</button></div>';
    };
    pinta();
    f.onclick = async (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (mexeRodizio(R, t)) return pinta();
      if (t.hasAttribute('data-ok')) {
        t.disabled = true;
        try { const r = await api('POST', '/api/salao/contas/' + c.id + '/rodizio', { adultos: R.adultos, criancas: R.criancas }); E.conta = r.conta; fechaFolha(); desenha(); avisa('Rodízio atualizado.'); }
        catch (er) { erro = er.message; pinta(); }
      }
    };
  }

  /* ---------------- trocar de mesa / juntar mesas ---------------- */
  function folhaMesas(modo) {
    const c = E.conta;
    const lista = E.S.mesas.filter((m) => m.id !== c.mesaId && (modo === 'transferir' ? !m.conta && !m.foraDoLimite : m.conta));
    const f = abreFolha();
    f.innerHTML = topoFolha(modo === 'transferir' ? 'Trocar de mesa' : 'Juntar mesas') + '<div class="folha-corpo">' +
      '<p class="nota">' + (modo === 'transferir' ? 'A conta inteira vai para a mesa livre que você escolher.' : 'A conta da mesa escolhida vem para esta (os pedidos e as pessoas somam).') + '</p>' +
      (lista.length ? '<div class="lista-mesas">' + lista.map((m) => '<button data-id="' + m.id + '">' + esc(m.numero) + '<small>' + (m.conta ? brl(m.conta.total) : esc(m.area || 'livre')) + '</small></button>').join('') + '</div>'
        : '<p class="vazio">' + (modo === 'transferir' ? 'Nenhuma mesa livre.' : 'Nenhuma outra mesa ocupada.') + '</p>') + '</div>';
    f.onclick = async (e) => {
      const t = e.target.closest('.lista-mesas button');
      if (!t) return;
      const m = mesaPorId(+t.dataset.id);
      const atual = E.mesaConta || mesaPorId(c.mesaId) || {};
      if (modo === 'juntar' && !(await pergunta({ titulo: 'Juntar a mesa ' + m.numero + ' na ' + atual.numero + '?', texto: 'A conta da mesa ' + m.numero + ' (' + brl(m.conta.total) + ') passa para esta e a mesa ' + m.numero + ' fica livre.', ok: 'Juntar' }))) return;
      try {
        if (modo === 'transferir') await api('POST', '/api/salao/contas/' + c.id + '/transferir', { mesaId: m.id });
        else await api('POST', '/api/salao/contas/' + c.id + '/juntar', { contaId: m.conta.id });
        fechaFolha();
        avisa(modo === 'transferir' ? 'Conta passada para a mesa ' + m.numero + '.' : 'Mesa ' + m.numero + ' juntada.');
        await atualiza();
      } catch (er) { falha(er); }
    };
  }

  /* ---------------- cardápio e lançar pedido ---------------- */
  async function carregaCardapio(forca) {
    if (E.card && !forca && Date.now() - E.cardEm < 120000) return E.card;
    E.card = await api('GET', '/api/salao/cardapio');
    E.cardEm = Date.now();
    return E.card;
  }
  const ativo = (x) => x && x.ativo !== false;
  // produtos do salão em listas simples: { k: tipo, id, nome, sub, preco (texto), cat, esg }
  function catalogo(D) {
    const cats = [], prods = [];
    if (D.tipo === 'restaurante') { // produtos com tamanho (variação) e grupos de opções
      const ps = (D.produtos || []).filter(ativo);
      for (const c of D.categorias || []) if (ps.some((x) => x.cat === c.id)) cats.push({ id: 'p:' + c.id, nome: c.nome });
      for (const x of ps) {
        const vs = (x.variacoes || []).filter(ativo), pr = vs.length ? Math.min(...vs.map((v) => +v.preco || 0)) : x.preco;
        if (pr == null) continue;
        prods.push({ k: 'produto', id: x.id, nome: x.nome, sub: x.desc || '', preco: (vs.length > 1 && vs.some((v) => v.preco !== vs[0].preco) ? 'a partir de ' : '') + brl(pr), cat: (D.categorias || []).some((c) => c.id === x.cat) ? 'p:' + x.cat : 'p:outros', esg: !!x.esgotado });
      }
      if (prods.some((p) => p.cat === 'p:outros')) cats.push({ id: 'p:outros', nome: 'Outros' });
      return { cats, prods };
    }
    if (D.tipo === 'hamburgueria') {
      for (const c of D.categorias || []) {
        const l = (D.lanches || []).filter((x) => ativo(x) && x.cat === c.id);
        if (l.length) cats.push({ id: 'l:' + c.id, nome: c.nome });
      }
      for (const x of (D.lanches || []).filter(ativo)) prods.push({ k: 'lanche', id: x.id, nome: x.nome, sub: x.desc || '', preco: brl(x.preco), cat: (D.categorias || []).some((c) => c.id === x.cat) ? 'l:' + x.cat : 'l:outros', esg: !!x.esgotado });
      if (prods.some((p) => p.cat === 'l:outros')) cats.push({ id: 'l:outros', nome: 'Outros lanches' });
      const combos = (D.combos || []).filter(ativo);
      if (combos.length) cats.push({ id: 'combos', nome: 'Combos' });
      for (const x of combos) prods.push({ k: 'combo', id: x.id, nome: x.nome, sub: x.desc || '', preco: brl(x.preco), cat: 'combos', esg: !!x.esgotado });
      for (const x of (D.itens || []).filter(ativo)) prods.push({ k: 'item', id: x.id, nome: x.nome, sub: x.desc || '', preco: brl(x.preco), valor: x.preco, cat: 'i:' + (x.grupo || x.tipo || 'Outros'), esg: !!x.esgotado });
    } else {
      const tams = PPPizza.tamanhos(D);
      const ini = (t) => { const n = t.nome || t.id; return tams.filter((x) => (x.nome || x.id).charAt(0) === n.charAt(0)).length > 1 ? n.slice(0, 3) : n.charAt(0); }; // M, G, F (Gra, Gig)
      for (const c of D.categorias || []) if ((D.sabores || []).some((s) => ativo(s) && s.cat === c.id)) cats.push({ id: 's:' + c.id, nome: c.nome });
      for (const s of (D.sabores || []).filter(ativo)) {
        const pr = tams.map((t) => { const v = PPPizza.precoSabor(s, t.id); return v != null ? ini(t) + ' ' + num2(v) : ''; }).filter(Boolean).join(' · ');
        if (!pr) continue;
        prods.push({ k: 'sabor', id: s.id, nome: s.nome, sub: s.ing || '', preco: pr, cat: (D.categorias || []).some((c) => c.id === s.cat) ? 's:' + s.cat : 's:outros', esg: !!s.esgotado });
      }
      if (prods.some((p) => p.cat === 's:outros')) cats.push({ id: 's:outros', nome: 'Outras pizzas' });
      for (const x of (D.adicionais || []).filter(ativo)) prods.push({ k: 'item', id: x.id, nome: x.nome, sub: x.desc || '', preco: brl(x.preco), valor: x.preco, cat: 'i:' + (x.grupo || (x.tipo === 'bebida' ? 'Bebidas' : 'Acompanhamentos')), esg: !!x.esgotado });
    }
    for (const p of prods) if (p.cat.startsWith('i:') && !cats.some((c) => c.id === p.cat)) cats.push({ id: p.cat, nome: p.cat.slice(2) });
    return { cats, prods };
  }
  const opcaoDe = (D, gid, id) => (((D.grupos || []).find((g) => g.id === gid) || {}).opcoes || []).find((o) => o.id === id);
  // preço de uma linha (prévia, igual à conta do site: pizza = sabores pela regra do meio a meio da loja + borda + massa)
  function precoUnit(D, l) {
    if (l.tipo === 'pizza') {
      const b = (D.bordas || []).find((x) => x.id === l.borda) || {}, m = (D.massas || []).find((x) => x.id === l.massa) || {};
      return PPPizza.precoPizza(D, l, (id) => (D.sabores || []).find((x) => x.id === id), (b.preco || 0) + (m.preco || 0));
    }
    if (l.tipo === 'lanche') return ((D.lanches || []).find((x) => x.id === l.lancheId) || {}).preco || 0;
    if (l.tipo === 'combo') return ((D.combos || []).find((x) => x.id === l.comboId) || {}).preco || 0;
    if (l.tipo === 'produto') {
      const p = (D.produtos || []).find((x) => x.id === l.produtoId) || {}, v = (p.variacoes || []).find((x) => x.id === l.variacaoId);
      return (v ? +v.preco || 0 : +p.preco || 0) + (l.opcoes || []).reduce((t, o) => t + (+(opcaoDe(D, o.grupoId, o.id) || {}).preco || 0) * o.qtd, 0);
    }
    const lista = D.tipo === 'hamburgueria' ? D.itens || [] : D.adicionais || [];
    return (lista.find((x) => x.id === l.itemId) || {}).preco || 0;
  }
  const nomeTam = (D, id) => ((((D.config && D.config.tamanhos) || []).find((t) => t.id === id) || {}).nome || id);
  function descreve(D, l) {
    const acha = (lista, id) => (lista || []).find((x) => x.id === id) || {};
    if (l.tipo === 'pizza') {
      const n = l.sabores.map((id) => acha(D.sabores, id).nome || id);
      const fr = n.length === 2 ? '½ ' : n.length > 2 ? '1/' + n.length + ' ' : '';
      const partes = [n.map((x) => fr + x).join(' + ')];
      const b = acha(D.bordas, l.borda); if (b.preco || b.cor) partes.push('borda ' + String(b.nome || '').toLowerCase());
      if ((D.massas || []).length > 1) partes.push('massa ' + String(acha(D.massas, l.massa).nome || '').toLowerCase());
      return { nome: 'Pizza ' + nomeTam(D, l.tamanho), detalhe: partes.join(' · ') };
    }
    if (l.tipo === 'produto') {
      const p = acha(D.produtos, l.produtoId), v = acha(p.variacoes, l.variacaoId);
      return { nome: p.nome || 'Produto', detalhe: [v.nome].concat((l.opcoes || []).map((o) => { const x = opcaoDe(D, o.grupoId, o.id) || {}; return (o.qtd > 1 ? o.qtd + 'x ' : '') + (x.nome || o.id); })).filter(Boolean).join(' · ') };
    }
    if (l.tipo === 'lanche') return { nome: acha(D.lanches, l.lancheId).nome || 'Lanche', detalhe: '' };
    if (l.tipo === 'combo') return { nome: acha(D.combos, l.comboId).nome || 'Combo', detalhe: [acha(D.lanches, l.lancheId).nome, acha(D.itens, l.acompanhamentoId).nome, acha(D.itens, l.bebidaId).nome].filter(Boolean).join(' · ') };
    return { nome: acha(D.tipo === 'hamburgueria' ? D.itens : D.adicionais, l.itemId).nome || 'Item', detalhe: '' };
  }
  // a linha como o servidor espera (validaPedido em loja.js); valor = preço da linha toda
  function paraServidor(D, l) {
    const d = descreve(D, l), valor = cent(precoUnit(D, l) * l.qtd);
    if (l.tipo === 'pizza') return { qtd: l.qtd, tipo: 'pizza', nome: d.nome, detalhe: d.detalhe, obs: l.obs || '', valor, sabores: l.sabores.slice(), tamanho: l.tamanho, borda: l.borda, massa: l.massa };
    if (l.tipo === 'produto') return { qtd: l.qtd, tipo: 'produto', nome: d.nome, detalhe: d.detalhe, obs: l.obs || '', valor, produtoId: l.produtoId, variacaoId: l.variacaoId || undefined, opcoes: (l.opcoes || []).map((o) => ({ grupoId: o.grupoId, id: o.id, qtd: o.qtd })) };
    if (l.tipo === 'lanche') return { qtd: l.qtd, tipo: 'lanche', nome: d.nome, detalhe: '', obs: l.obs || '', valor, lancheId: l.lancheId, tira: [], adicionais: [] };
    if (l.tipo === 'combo') return { qtd: l.qtd, tipo: 'combo', nome: d.nome, detalhe: d.detalhe, obs: l.obs || '', valor, lancheId: l.lancheId, comboId: l.comboId, acompanhamentoId: l.acompanhamentoId, bebidaId: l.bebidaId, tira: [], adicionais: [] };
    return { qtd: l.qtd, tipo: 'item', nome: d.nome, obs: l.obs || '', valor, itemId: l.itemId };
  }

  async function folhaLancar() {
    const c = E.conta;
    const f = abreFolha(true);
    f.innerHTML = topoFolha('Lançar pedido') + '<div class="folha-corpo"><p class="carregando">Abrindo o cardápio…</p></div>';
    let D;
    try { D = (await carregaCardapio()).dados; } catch (e) { f.querySelector('.folha-corpo').innerHTML = '<div class="erro-msg">' + esc(e.message) + '</div>'; return; }
    const { cats, prods } = catalogo(D);
    const car = E.carrinhos[c.id] || (E.carrinhos[c.id] = { itens: [], obs: '', token: novoToken(), codigo: novoCodigo() });
    const mudouCarrinho = () => { car.token = novoToken(); car.codigo = novoCodigo(); }; // carrinho diferente = pedido novo
    const L = { vista: 'lista', cat: (cats[0] || {}).id, busca: '', pizza: null, combo: null, erro: '', enviando: false };
    const mesa = E.mesaConta || mesaPorId(c.mesaId) || {};
    const tams = PPPizza.tamanhos(D); // src/tamanhos.js: tamanhos da loja, máximo de sabores e preço por tamanho
    const maxSab = (t) => PPPizza.maxSabores(D, t);
    const precoTam = PPPizza.precoSabor;
    const sabor = (id) => (D.sabores || []).find((x) => x.id === id);
    const totalCar = () => car.itens.reduce((t, l) => t + precoUnit(D, l) * l.qtd, 0);
    const qtdNoCar = (k, id) => car.itens.filter((l) => (k === 'produto' ? l.tipo === 'produto' && l.produtoId === id : k === 'sabor' ? l.tipo === 'pizza' && l.sabores.includes(id) : k === 'item' ? l.itemId === id : k === 'lanche' ? l.tipo === 'lanche' && l.lancheId === id : l.comboId === id)).reduce((t, l) => t + l.qtd, 0);

    function poeNoCarrinho(l) {
      mudouCarrinho();
      const igual = car.itens.find((x) => x.tipo === l.tipo && !x.obs && !l.obs && JSON.stringify(Object.assign({}, x, { qtd: 0 })) === JSON.stringify(Object.assign({}, l, { qtd: 0 })));
      if (igual) igual.qtd = Math.min(99, igual.qtd + l.qtd); else car.itens.push(l);
    }
    const rodape = () => {
      const n = car.itens.reduce((t, l) => t + l.qtd, 0);
      return '<div class="folha-pe"><div class="carrinho-barra">' + (n ? '<button class="btn prim" data-v="carrinho">Ver o pedido (' + n + ') · ' + brl(totalCar()) + '</button>' : '<button class="btn" disabled>Toque nos itens para lançar</button>') + '</div></div>';
    };
    function listaProdutos() {
      const q = norm(L.busca.trim());
      const lista = q ? prods.filter((p) => norm(p.nome + ' ' + p.sub).includes(q)) : prods.filter((p) => p.cat === L.cat);
      return lista.length ? lista.map((p) => { const n = qtdNoCar(p.k, p.id); return '<button class="prod' + (n ? ' no-carrinho' : '') + '" data-p="' + p.k + '" data-id="' + esc(p.id) + '"' + (p.esg ? ' disabled' : '') + '><span class="n">' + esc(p.nome) + (p.sub ? '<small>' + esc(p.sub) + '</small>' : '') + '</span>' +
        (p.esg ? '<span class="esg">esgotado</span>' : '<span class="p">' + esc(p.preco) + '</span>') + (n ? '<span class="qb">' + n + '</span>' : '') + '</button>'; }).join('') : '<p class="vazio">Nada encontrado.</p>';
    }
    function vistaLista() {
      return topoFolha('Mesa ' + esc(mesa.numero) + ' · lançar') + '<div class="folha-corpo">' +
        '<label class="busca-g"><span aria-hidden="true">🔍</span><input type="search" placeholder="Buscar no cardápio" value="' + esc(L.busca) + '" data-busca aria-label="Buscar no cardápio"></label>' +
        '<div class="cats"' + (L.busca.trim() ? ' hidden' : '') + '>' + cats.map((x) => '<button data-cat="' + esc(x.id) + '" aria-pressed="' + (x.id === L.cat) + '">' + esc(x.nome) + '</button>').join('') + '</div>' +
        '<div class="prods" data-lista>' + listaProdutos() + '</div>' +
        '</div>' + rodape();
    }
    function outrosSabores() {
      const P = L.pizza, q = norm(P.busca || '');
      const l = (D.sabores || []).filter((s) => ativo(s) && !s.esgotado && !P.sabores.includes(s.id) && precoTam(s, P.tamanho) != null && (!q || norm(s.nome).includes(q)));
      return l.length ? l.slice(0, 80).map((s) => '<button class="prod" data-add-sab="' + esc(s.id) + '"><span class="n">' + esc(s.nome) + '</span><span class="p">' + num2(precoTam(s, P.tamanho)) + '</span></button>').join('') : '<p class="vazio">Nada encontrado.</p>';
    }
    function vistaPizza() {
      const P = L.pizza, max = maxSab(P.tamanho);
      const preco = precoUnit(D, P);
      return topoFolha('Pizza') + '<div class="folha-corpo">' +
        '<div class="grupo"><p class="gc-rot">Tamanho</p><div class="opcoes">' + tams.map((t) => { const ok = P.sabores.every((id) => precoTam(sabor(id), t.id) != null); return '<button data-tam="' + esc(t.id) + '" aria-pressed="' + (P.tamanho === t.id) + '"' + (ok ? '' : ' disabled') + '>' + esc(t.nome) + (t.desc ? '<small>' + esc(t.desc) + '</small>' : '') + '</button>'; }).join('') + '</div></div>' +
        '<div class="grupo"><p class="gc-rot">Sabores (até ' + max + (max > 1 ? ' · meio a meio: ' + esc(PPPizza.infoRegra(D).curto) : '') + ')</p><div class="sabores-esc">' + P.sabores.map((id, i) => '<div class="sabor-esc"><span>' + esc((sabor(id) || {}).nome || id) + ' · ' + num2(precoTam(sabor(id), P.tamanho)) + '</span>' + (P.sabores.length > 1 ? '<button data-tira-sab="' + i + '" aria-label="Tirar sabor">×</button>' : '') + '</div>').join('') + '</div>' +
        (P.sabores.length < max ? (P.escolhendo ? '<label class="busca-g"><span aria-hidden="true">🔍</span><input type="search" placeholder="Outro sabor" value="' + esc(P.busca || '') + '" data-busca-sab aria-label="Buscar outro sabor"></label><div class="prods" data-lista-sab>' + outrosSabores() + '</div>'
          : '<button class="btn bloco" data-escolher>+ Outro sabor (meio a meio)</button>') : '') + '</div>' +
        ((D.bordas || []).length > 1 ? '<div class="grupo"><p class="gc-rot">Borda</p><div class="opcoes">' + D.bordas.filter((b) => ativo(b) && !b.esgotado).map((b) => '<button data-borda="' + esc(b.id) + '" aria-pressed="' + (P.borda === b.id) + '">' + esc(b.nome) + (b.preco ? '<small>+ ' + num2(b.preco) + '</small>' : '') + '</button>').join('') + '</div></div>' : '') +
        ((D.massas || []).length > 1 ? '<div class="grupo"><p class="gc-rot">Massa</p><div class="opcoes">' + D.massas.filter(ativo).map((m) => '<button data-massa="' + esc(m.id) + '" aria-pressed="' + (P.massa === m.id) + '">' + esc(m.nome) + (m.preco ? '<small>+ ' + num2(m.preco) + '</small>' : '') + '</button>').join('') + '</div></div>' : '') +
        '<label class="grupo"><span class="gc-rot">Observação</span><input class="campo" data-obs maxlength="300" placeholder="Ex.: sem cebola" value="' + esc(P.obs) + '"></label>' +
        passo('qtd', 'Quantidade', P.qtd, 1, 99) + '</div>' +
        '<div class="folha-pe"><div class="linha-btns"><button class="btn" data-v="lista">Voltar</button><button class="btn prim" data-add-pizza>Adicionar · ' + brl(preco * P.qtd) + '</button></div></div>';
    }
    function vistaCombo() {
      const K = L.combo, k = (D.combos || []).find((x) => x.id === K.comboId) || {};
      const it = (id) => (D.itens || []).find((x) => x.id === id);
      const lan = (id) => (D.lanches || []).find((x) => x.id === id);
      const op = (campo, ids, busca) => '<div class="opcoes">' + ids.map(busca).filter((x) => ativo(x)).map((x) => '<button data-campo="' + campo + '" data-id="' + esc(x.id) + '" aria-pressed="' + (K[campo] === x.id) + '"' + (x.esgotado ? ' disabled' : '') + '>' + esc(x.nome) + (x.esgotado ? '<small>esgotado</small>' : '') + '</button>').join('') + '</div>';
      const pronto = K.lancheId && K.acompanhamentoId && K.bebidaId;
      return topoFolha(esc(k.nome || 'Combo')) + '<div class="folha-corpo">' +
        '<div class="grupo"><p class="gc-rot">Lanche</p>' + op('lancheId', k.lanches || [], lan) + '</div>' +
        '<div class="grupo"><p class="gc-rot">Acompanhamento</p>' + op('acompanhamentoId', k.acompanhamentos || [], it) + '</div>' +
        '<div class="grupo"><p class="gc-rot">Bebida</p>' + op('bebidaId', k.bebidas || [], it) + '</div>' +
        '<label class="grupo"><span class="gc-rot">Observação</span><input class="campo" data-obs maxlength="300" placeholder="Ex.: sem picles" value="' + esc(K.obs) + '"></label>' +
        passo('qtd', 'Quantidade', K.qtd, 1, 99) + '</div>' +
        '<div class="folha-pe"><div class="linha-btns"><button class="btn" data-v="lista">Voltar</button><button class="btn prim" data-add-combo' + (pronto ? '' : ' disabled') + '>Adicionar · ' + brl((k.preco || 0) * K.qtd) + '</button></div></div>';
    }
    // restaurante: tamanho (variação) e grupos de opções (mínimo, máximo, até N de cada opção)
    const produto = (id) => (D.produtos || []).find((x) => x.id === id) || {};
    const gruposDe = (p) => (p.grupos || []).map((gid) => (D.grupos || []).find((g) => g.id === gid)).filter(Boolean);
    const somaGrupo = (P, g) => Object.values(P.sel[g.id] || {}).reduce((t, q) => t + q, 0);
    const faltaGrupo = (P) => gruposDe(produto(P.produtoId)).find((g) => somaGrupo(P, g) < (g.min || 0));
    const linhaProduto = (P) => ({ tipo: 'produto', produtoId: P.produtoId, variacaoId: P.variacaoId || '', opcoes: Object.entries(P.sel).flatMap(([gid, ops]) => Object.entries(ops).filter(([, q]) => q > 0).map(([id, q]) => ({ grupoId: gid, id, qtd: q }))), obs: (P.obs || '').trim(), qtd: P.qtd });
    function vistaProduto() {
      const P = L.prod, p = produto(P.produtoId), vs = (p.variacoes || []).filter(ativo);
      const falta = faltaGrupo(P);
      return topoFolha(esc(p.nome || 'Produto')) + '<div class="folha-corpo">' +
        (vs.length ? '<div class="grupo"><p class="gc-rot">Tamanho</p><div class="opcoes">' + vs.map((v) => '<button data-var="' + esc(v.id) + '" aria-pressed="' + (P.variacaoId === v.id) + '"' + (v.esgotado ? ' disabled' : '') + '>' + esc(v.nome) + '<small>' + num2(v.preco) + '</small></button>').join('') + '</div></div>' : '') +
        gruposDe(p).map((g) => {
          const n = somaGrupo(P, g), max = g.max || 0, regra = (g.min ? 'escolha ' + (g.min === max ? g.min : g.min + ' a ' + max) : 'até ' + max) + (g.min ? ' · obrigatório' : ' · opcional');
          return '<div class="grupo"><p class="gc-rot">' + esc(g.nome) + ' <small>(' + regra + ' · ' + n + '/' + max + ')</small></p><div class="opcoes">' +
            (g.opcoes || []).filter(ativo).map((o) => { const q = (P.sel[g.id] || {})[o.id] || 0; return '<button data-opc="' + esc(g.id) + '|' + esc(o.id) + '" aria-pressed="' + (q > 0) + '"' + (o.esgotado ? ' disabled' : '') + '>' + (q > 1 ? q + 'x ' : '') + esc(o.nome) + (o.esgotado ? '<small>esgotado</small>' : +o.preco ? '<small>+ ' + num2(o.preco) + '</small>' : '') + '</button>'; }).join('') + '</div></div>';
        }).join('') +
        '<label class="grupo"><span class="gc-rot">Observação</span><input class="campo" data-obs maxlength="300" placeholder="Ex.: sem cebola" value="' + esc(P.obs) + '"></label>' +
        passo('qtd', 'Quantidade', P.qtd, 1, 99) + '</div>' +
        '<div class="folha-pe"><div class="linha-btns"><button class="btn" data-v="lista">Voltar</button><button class="btn prim" data-add-produto' + (falta ? ' disabled' : '') + '>' + (falta ? 'Falta: ' + esc(falta.nome) : 'Adicionar · ' + brl(precoUnit(D, linhaProduto(P)) * P.qtd)) + '</button></div></div>';
    }
    function vistaCarrinho() {
      return topoFolha('Pedido da mesa ' + esc(mesa.numero)) + '<div class="folha-corpo">' +
        (car.itens.length ? car.itens.map((l, i) => { const d = descreve(D, l); return '<div class="linha-car"><div class="lc-topo"><span class="n">' + esc(d.nome) + (d.detalhe ? '<small>' + esc(d.detalhe) + '</small>' : '') + '</span><span class="v">' + brl(precoUnit(D, l) * l.qtd) + '</span></div>' +
          '<div class="baixo">' + passo('l' + i, '', l.qtd, 0, 99) + '</div>' +
          (l.tipo !== 'item' || l.obs ? '<input class="campo" data-obs-linha="' + i + '" maxlength="300" placeholder="Observação (ex.: sem cebola)" value="' + esc(l.obs || '') + '">' : '') + '</div>'; }).join('')
          : '<p class="vazio">O pedido está vazio.</p>') +
        (car.itens.length ? '<label class="grupo"><span class="gc-rot">Observação para a cozinha</span><input class="campo" data-obs-geral maxlength="500" value="' + esc(car.obs) + '"></label>' : '') +
        (L.erro ? '<div class="erro-msg">' + esc(L.erro) + '</div>' : '') + '</div>' +
        '<div class="folha-pe"><div class="linha-btns"><button class="btn" data-v="lista">Continuar</button><button class="btn prim" data-enviar' + (car.itens.length && !L.enviando ? '' : ' disabled') + '>' + (L.enviando ? 'Enviando…' : 'Enviar · ' + brl(totalCar())) + '</button></div></div>';
    }
    function pinta(foco) {
      f.innerHTML = L.vista === 'pizza' ? vistaPizza() : L.vista === 'produto' ? vistaProduto() : L.vista === 'combo' ? vistaCombo() : L.vista === 'carrinho' ? vistaCarrinho() : vistaLista();
      if (foco) { const i = f.querySelector(foco); if (i) { i.focus(); const v = i.value; i.value = ''; i.value = v; } }
      desenhaBarra();
    }
    const desenhaBarra = () => { if (E.tela === 'conta') { const b = raiz.querySelector('.barra-fixa'); if (b && E.conta && E.conta.situacao === 'aberta') b.outerHTML = barraConta(); } };
    pinta();

    f.oninput = (e) => {
      const t = e.target;
      if (t.hasAttribute('data-busca')) { L.busca = t.value; f.querySelector('[data-lista]').innerHTML = listaProdutos(); f.querySelector('.cats').hidden = !!L.busca.trim(); }
      else if (t.hasAttribute('data-busca-sab')) { L.pizza.busca = t.value; f.querySelector('[data-lista-sab]').innerHTML = outrosSabores(); }
      else if (t.hasAttribute('data-obs')) (L.vista === 'pizza' ? L.pizza : L.vista === 'produto' ? L.prod : L.combo).obs = t.value;
      else if (t.dataset.obsLinha !== undefined) { const l = car.itens[+t.dataset.obsLinha]; if (l) { l.obs = t.value; mudouCarrinho(); } }
      else if (t.hasAttribute('data-obs-geral')) { car.obs = t.value; mudouCarrinho(); }
    };
    f.onclick = async (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled || t.hasAttribute('data-fecha')) return;
      const d = t.dataset;
      if (d.v) { L.vista = d.v; L.erro = ''; return pinta(); }
      if (d.cat) { L.cat = d.cat; pinta(); f.querySelector('.folha-corpo').scrollTop = 0; return; }
      if (d.p === 'item' || d.p === 'lanche') {
        poeNoCarrinho(d.p === 'item' ? { tipo: 'item', itemId: d.id, qtd: 1, obs: '' } : { tipo: 'lanche', lancheId: d.id, qtd: 1, obs: '' });
        avisa('+1 ' + ((prods.find((p) => p.k === d.p && p.id === d.id) || {}).nome || ''));
        f.querySelector('[data-lista]').innerHTML = listaProdutos();
        f.querySelector('.folha-pe').outerHTML = rodape();
        return desenhaBarra();
      }
      if (d.p === 'produto') {
        const p = produto(d.id), vs = (p.variacoes || []).filter((v) => ativo(v) && !v.esgotado);
        if (!vs.length && !gruposDe(p).length) {
          poeNoCarrinho({ tipo: 'produto', produtoId: d.id, variacaoId: '', opcoes: [], obs: '', qtd: 1 });
          avisa('+1 ' + (p.nome || ''));
          f.querySelector('[data-lista]').innerHTML = listaProdutos();
          f.querySelector('.folha-pe').outerHTML = rodape();
          return desenhaBarra();
        }
        L.prod = { produtoId: d.id, variacaoId: (vs[0] || {}).id || '', sel: {}, obs: '', qtd: 1 };
        L.vista = 'produto'; return pinta();
      }
      if (d.var) { L.prod.variacaoId = d.var; return pinta(); }
      if (d.opc) {
        const [gid, oid] = d.opc.split('|'), g = (D.grupos || []).find((x) => x.id === gid) || {}, P = L.prod;
        const s = P.sel[gid] || (P.sel[gid] = {}), q = s[oid] || 0, max = g.max || 0, n = somaGrupo(P, g);
        if (max === 1) { P.sel[gid] = q ? {} : { [oid]: 1 }; } // escolha única: troca
        else if (q && (q >= (g.maxOpcao || 1) || n >= max)) delete s[oid]; // no limite: o toque tira
        else if (n < max) s[oid] = q + 1;
        else avisa('Máximo de ' + max + ' em ' + (g.nome || 'opções') + '.');
        return pinta();
      }
      if (t.hasAttribute('data-add-produto')) {
        poeNoCarrinho(linhaProduto(L.prod));
        avisa('Adicionado.'); L.vista = 'lista'; return pinta();
      }
      if (d.p === 'combo') {
        const k = (D.combos || []).find((x) => x.id === d.id) || {};
        const pri = (ids, lista) => (ids || []).map((id) => (lista || []).find((x) => x.id === id)).find((x) => ativo(x) && !x.esgotado);
        L.combo = { comboId: d.id, lancheId: ((pri(k.lanches, D.lanches)) || {}).id || '', acompanhamentoId: (pri(k.acompanhamentos, D.itens) || {}).id || '', bebidaId: '', obs: '', qtd: 1 };
        L.vista = 'combo'; return pinta();
      }
      if (d.p === 'sabor') {
        const s = sabor(d.id);
        const tam = (tams.find((t) => t.id === 'grande' && precoTam(s, 'grande') != null) || tams.find((t) => precoTam(s, t.id) != null) || {}).id || 'grande';
        L.pizza = { tipo: 'pizza', tamanho: tam, sabores: [d.id], borda: ((D.bordas || [])[0] || {}).id || 'sem', massa: ((D.massas || [])[0] || {}).id || '', obs: '', qtd: 1, escolhendo: false, busca: '' };
        L.vista = 'pizza'; return pinta();
      }
      if (d.tam) { L.pizza.tamanho = d.tam; L.pizza.sabores = L.pizza.sabores.slice(0, maxSab(d.tam)); return pinta(); }
      if (t.hasAttribute('data-escolher')) { L.pizza.escolhendo = true; return pinta('[data-busca-sab]'); }
      if (d.addSab) { L.pizza.sabores.push(d.addSab); L.pizza.escolhendo = false; L.pizza.busca = ''; return pinta(); }
      if (d.tiraSab !== undefined) { L.pizza.sabores.splice(+d.tiraSab, 1); return pinta(); }
      if (d.borda) { L.pizza.borda = d.borda; return pinta(); }
      if (d.massa) { L.pizza.massa = d.massa; return pinta(); }
      if (d.campo) { L.combo[d.campo] = d.id; return pinta(); }
      if (d.passo === 'qtd') { const o = L.vista === 'pizza' ? L.pizza : L.vista === 'produto' ? L.prod : L.combo; o.qtd = Math.max(1, Math.min(99, o.qtd + +d.d)); return pinta(); }
      if (d.passo && d.passo.startsWith('l')) {
        const i = +d.passo.slice(1), l = car.itens[i];
        if (l) { l.qtd = Math.max(0, Math.min(99, l.qtd + +d.d)); if (!l.qtd) car.itens.splice(i, 1); mudouCarrinho(); }
        return pinta();
      }
      if (t.hasAttribute('data-add-pizza')) {
        const P = L.pizza;
        poeNoCarrinho({ tipo: 'pizza', tamanho: P.tamanho, sabores: P.sabores.slice(), borda: P.borda, massa: P.massa, obs: P.obs.trim(), qtd: P.qtd });
        avisa('Pizza adicionada.'); L.vista = 'lista'; return pinta();
      }
      if (t.hasAttribute('data-add-combo')) {
        const K = L.combo;
        poeNoCarrinho({ tipo: 'combo', comboId: K.comboId, lancheId: K.lancheId, acompanhamentoId: K.acompanhamentoId, bebidaId: K.bebidaId, obs: K.obs.trim(), qtd: K.qtd });
        avisa('Combo adicionado.'); L.vista = 'lista'; return pinta();
      }
      if (t.hasAttribute('data-enviar')) {
        L.enviando = true; L.erro = ''; pinta();
        const itens = car.itens.map((l) => paraServidor(D, l));
        try {
          const r = await api('POST', '/api/salao/contas/' + c.id + '/pedidos', { token: car.token, codigo: car.codigo, itens, obs: car.obs.trim(), total: cent(itens.reduce((x, i) => x + i.valor, 0)) });
          delete E.carrinhos[c.id];
          fechaFolha();
          if (r.conta) E.conta = r.conta;
          desenha();
          avisa('Pedido enviado para a cozinha.');
          atualiza();
        } catch (er) {
          L.enviando = false; L.erro = er.message;
          if (er.status === 409 || er.status === 400) carregaCardapio(true).catch(() => {}); // esgotou algo: o cardápio muda
          pinta();
        }
      }
    };
  }

  /* ---------------- fechar a conta ---------------- */
  async function folhaFechar() {
    let c = E.conta;
    const F = { desconto: c.desconto || 0, divide: c.pessoas || 1, pags: [], fase: 'pagar', erro: '', troco: 0, enviando: false };
    const f = abreFolha(true);
    const total = () => cent(Math.max(0, c.subtotal + c.taxa - (admin() ? F.desconto : c.desconto)));
    const pago = () => cent(F.pags.reduce((t, p) => t + p.valor, 0));
    F.pags.push({ forma: 'credito', valor: total() });
    const mesa = E.mesaConta || mesaPorId(c.mesaId) || {};
    function situacao() {
      const t = total(), p = pago();
      if (p < t - 0.009) return '<div class="situacao-pag falta">Falta ' + brl(t - p) + '</div>';
      if (p > t + 0.009) return '<div class="situacao-pag troco">Troco: ' + brl(p - t) + '</div>';
      return '<div class="situacao-pag ok">Valor certo</div>';
    }
    function pinta() {
      if (F.fase === 'feita') {
        f.innerHTML = topoFolha('Conta fechada') + '<div class="folha-corpo"><div class="fechada-ok"><div class="marca-ok">✓</div><h3>Mesa ' + esc(mesa.numero) + ' fechada</h3><p>Total ' + brl(c.total) + '</p>' +
          (F.troco > 0 ? '<div class="situacao-pag troco">Troco: ' + brl(F.troco) + '</div>' : '') + '</div></div>' +
          '<div class="folha-pe"><button class="btn prim bloco grande" data-imprimir>Imprimir a conta</button><button class="btn bloco" data-voltar>Voltar às mesas</button></div>';
        return;
      }
      const t = total();
      f.innerHTML = topoFolha('Fechar a mesa ' + esc(mesa.numero)) + '<div class="folha-corpo">' +
        '<div class="total-grande"><small>Total a pagar</small><b data-total>' + brl(t) + '</b><small>Consumo ' + brl(c.subtotal) + (c.semTaxa ? ' · sem taxa de serviço' : ' + taxa ' + brl(c.taxa)) + '</small></div>' +
        (c.taxaPct > 0 ? (c.semTaxa ? '<button class="btn sm" data-taxa="0">Voltar a taxa de serviço</button>' : '<button class="btn sm perigo" data-taxa="1">O cliente não quer pagar a taxa</button>') : '') +
        (admin() ? '<label class="grupo"><span class="gc-rot">Desconto (R$) · só administrador</span><input class="campo" inputmode="decimal" data-desconto value="' + (F.desconto ? num2(F.desconto) : '') + '" placeholder="0,00"></label>' : (c.desconto > 0 ? '<p class="nota">Desconto: ' + brl(c.desconto) + '</p>' : '')) +
        '<div class="grupo"><p class="gc-rot">Dividir (só a conta)</p>' + passo('div', 'Pessoas', F.divide, 1, 60, '<span data-por>' + brl(t / F.divide) + ' cada</span>') +
        (F.divide > 1 ? '<button class="btn sm" data-uma-por>Uma forma de pagamento por pessoa</button>' : '') + '</div>' +
        '<div class="grupo"><p class="gc-rot">Pagamento</p>' + F.pags.map((p, i) => '<div class="pag"><select class="campo" data-forma="' + i + '" aria-label="Forma de pagamento">' +
          Object.keys(NOMES_PAG).filter((k) => k !== 'troco').map((k) => '<option value="' + k + '"' + (p.forma === k ? ' selected' : '') + '>' + NOMES_PAG[k] + '</option>').join('') + '</select>' +
          '<input class="campo" inputmode="decimal" data-valor="' + i + '" value="' + num2(p.valor) + '" aria-label="Valor">' + (F.pags.length > 1 ? '<button class="tira" data-tira-pag="' + i + '" aria-label="Tirar">×</button>' : '<span></span>') + '</div>').join('') +
        '<button class="btn bloco" data-mais-pag' + (F.pags.length >= 10 ? ' disabled' : '') + '>+ Outra forma de pagamento</button></div>' +
        '<div data-situacao>' + situacao() + '</div>' + (F.erro ? '<div class="erro-msg">' + esc(F.erro) + '</div>' : '') + '</div>' +
        '<div class="folha-pe"><button class="btn ouro bloco grande" data-fechar' + (F.enviando ? ' disabled' : '') + '>' + (F.enviando ? 'Fechando…' : 'Fechar conta · ' + brl(t)) + '</button></div>';
    }
    // atualiza os números sem redesenhar (o teclado não fecha enquanto digita)
    function numeros() {
      const t = total();
      const tt = f.querySelector('[data-total]'); if (tt) tt.textContent = brl(t);
      const por = f.querySelector('[data-por]'); if (por) por.textContent = brl(t / F.divide) + ' cada';
      const s = f.querySelector('[data-situacao]'); if (s) s.innerHTML = situacao();
      const b = f.querySelector('[data-fechar]'); if (b && !F.enviando) b.textContent = 'Fechar conta · ' + brl(t);
    }
    pinta();
    f.oninput = (e) => {
      const t = e.target;
      if (t.dataset.valor !== undefined) { F.pags[+t.dataset.valor].valor = lerValor(t.value); numeros(); }
      else if (t.hasAttribute('data-desconto')) { F.desconto = Math.min(lerValor(t.value), cent(c.subtotal + c.taxa)); numeros(); }
    };
    f.onchange = (e) => { const t = e.target; if (t.dataset.forma !== undefined) F.pags[+t.dataset.forma].forma = t.value; };
    f.onclick = async (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled || t.hasAttribute('data-fecha')) return;
      const d = t.dataset;
      if (d.passo === 'div') { F.divide = Math.max(1, Math.min(60, F.divide + +d.d)); return pinta(); }
      if (t.hasAttribute('data-uma-por')) {
        const tot = total(), parte = Math.floor(tot / F.divide * 100) / 100, forma = (F.pags[0] || {}).forma || 'credito';
        F.pags = Array.from({ length: Math.min(10, F.divide) }, () => ({ forma, valor: parte }));
        F.pags[F.pags.length - 1].valor = cent(tot - parte * (F.pags.length - 1));
        return pinta();
      }
      if (t.hasAttribute('data-mais-pag')) { F.pags.push({ forma: 'dinheiro', valor: Math.max(0, cent(total() - pago())) }); return pinta(); }
      if (d.tiraPag !== undefined) { F.pags.splice(+d.tiraPag, 1); return pinta(); }
      if (d.taxa) {
        const sem = d.taxa === '1';
        if (sem && !(await pergunta({ titulo: 'O cliente não quer pagar a taxa?', texto: 'A taxa de serviço sai desta conta. Fica registrado que foi você quem tirou.', ok: 'Tirar a taxa', perigo: true }))) return;
        try {
          const antes = total();
          const r = await api('POST', '/api/salao/contas/' + c.id + '/taxa', { semTaxa: sem });
          c = E.conta = r.conta;
          if (F.pags.length === 1 && Math.abs(F.pags[0].valor - antes) < 0.01) F.pags[0].valor = total(); // o valor acompanha a taxa
          pinta(); desenha();
        } catch (er) { falha(er); }
        return;
      }
      if (t.hasAttribute('data-imprimir')) { fechaFolha(); return folhaImprimir(c, mesa); }
      if (t.hasAttribute('data-voltar')) { fechaFolha(); return acoes.voltar(); }
      if (t.hasAttribute('data-fechar')) {
        const tot = total();
        if (pago() < tot - 0.009) { F.erro = 'Falta ' + brl(tot - pago()) + ' para fechar.'; return pinta(); }
        const envia = async (mesmoAssim) => {
          F.enviando = true; F.erro = ''; pinta();
          const corpo = { pagamentos: F.pags.filter((p) => p.valor > 0), mesmoAssim: !!mesmoAssim };
          if (admin()) corpo.desconto = F.desconto;
          try {
            const r = await api('POST', '/api/salao/contas/' + c.id + '/fechar', corpo);
            c = E.conta = r.conta; F.troco = r.troco || 0; F.fase = 'feita'; F.enviando = false;
            pinta(); desenha(); atualiza();
          } catch (er) {
            F.enviando = false;
            if (er.status === 409 && er.dados && er.dados.pendentes) {
              pinta();
              const n = er.dados.pendentes;
              if (await pergunta({ titulo: n > 1 ? n + ' pedidos ainda na cozinha' : 'Um pedido ainda na cozinha', texto: 'Fechar a conta mesmo assim? Os pedidos ficam como servidos.', ok: 'Fechar mesmo assim' })) return envia(true);
              return;
            }
            F.erro = er.message; pinta();
          }
        };
        envia(false);
      }
    };
  }

  /* ---------------- conta impressa (cupom de bobina) ---------------- */
  // itens iguais somados (rodadas diferentes viram uma linha só); as fatias do rodízio (sem preço) ficam de fora
  function itensAgrupados(c) {
    const m = new Map();
    for (const p of c.pedidos) {
      if (p.status === 'cancelado' || p.rodizio) continue;
      for (const i of p.itens) {
        if (i.tipo === 'rodizio') continue;
        const k = i.nome + '|' + (i.detalhe || '');
        const x = m.get(k) || { nome: i.nome, detalhe: i.detalhe || '', qtd: 0, valor: 0 };
        x.qtd += i.qtd; x.valor = cent(x.valor + i.valor);
        m.set(k, x);
      }
    }
    return Array.from(m.values());
  }
  function htmlCupom(c, mesa, larg) {
    const L = E.S.loja || {}, fechada = c.situacao === 'fechada';
    const linha = (a, b, cls) => '<div class="l' + (cls ? ' ' + cls : '') + '"><span>' + a + '</span><span>' + b + '</span></div>';
    const pct = num2(c.taxaPct).replace(',00', '');
    let h = '<div class="cp' + (larg === 80 ? ' b80' : '') + '">' +
      '<div class="c g">' + esc(L.nome || '') + '</div>' + (L.endereco ? '<div class="c">' + esc(L.endereco) + '</div>' : '') + (L.telefone ? '<div class="c">Tel. ' + esc(L.telefone) + '</div>' : '') + '<hr>' +
      '<div class="c tt">' + (fechada ? 'Conta' : 'Conferência de conta') + ' · Mesa ' + esc(mesa.numero || '') + '</div>' +
      '<div>' + dataHora(new Date()) + '</div><div>Aberta às ' + hora(c.abertaEm) + (c.pessoas ? ' · ' + c.pessoas + (c.pessoas > 1 ? ' pessoas' : ' pessoa') : '') + '</div>' +
      ((c.garcom || c.fechadaPor) ? '<div>Garçom: ' + esc(c.garcom || c.fechadaPor) + '</div>' : '') + '<div>Conta nº ' + c.id + '</div><hr>';
    const itens = itensAgrupados(c);
    h += itens.length ? itens.map((i) => linha(i.qtd + 'x ' + esc(i.nome), num2(i.valor)) + (i.detalhe ? '<div class="d">' + esc(i.detalhe) + '</div>' : '')).join('') : '<div>(sem itens)</div>';
    h += '<hr>' + linha('Subtotal', num2(c.subtotal));
    if (c.semTaxa) h += '<div>Taxa de serviço retirada a pedido do cliente</div>';
    else if (c.taxaPct > 0) h += linha('Taxa de serviço (' + pct + '%) — opcional', num2(c.taxa));
    if (c.desconto > 0) h += linha('Desconto', '-' + num2(c.desconto));
    h += linha('TOTAL', 'R$ ' + num2(c.total), 'tot');
    if (c.pessoas > 1) h += linha('Por pessoa (' + c.pessoas + ')', 'R$ ' + num2(c.total / c.pessoas));
    if (fechada && c.pagamentos && c.pagamentos.length) {
      h += '<hr>' + c.pagamentos.filter((p) => p.forma !== 'troco').map((p) => linha(esc(NOMES_PAG[p.forma] || p.forma), num2(p.valor))).join('');
      const tr = c.pagamentos.find((p) => p.forma === 'troco');
      if (tr) h += linha('Troco', num2(Math.abs(tr.valor)));
    }
    return h + '<hr><div class="c tt">Não é documento fiscal</div><div class="c">Obrigado pela preferência!</div></div>';
  }
  function folhaImprimir(c, mesa) {
    mesa = mesa || E.mesaConta || mesaPorId(c.mesaId) || {};
    const f = abreFolha(true);
    const pinta = () => {
      f.innerHTML = topoFolha('Imprimir a conta') + '<div class="folha-corpo">' +
        '<div class="grupo"><p class="gc-rot">Bobina</p><div class="opcoes"><button data-b="58" aria-pressed="' + (E.bobina === 58) + '">58 mm</button><button data-b="80" aria-pressed="' + (E.bobina === 80) + '">80 mm</button></div></div>' +
        '<div class="previa">' + htmlCupom(c, mesa, E.bobina) + '</div>' +
        '<p class="nota">Na janela de impressão, escolha a impressora térmica (ou a da maquininha) e margens "nenhuma".</p></div>' +
        '<div class="folha-pe"><button class="btn prim bloco grande" data-imprime>Imprimir</button></div>';
    };
    pinta();
    f.onclick = async (e) => {
      const t = e.target.closest('button');
      if (!t || t.hasAttribute('data-fecha')) return;
      if (t.dataset.b) { E.bobina = +t.dataset.b; guarda.poe('bobina', E.bobina); return pinta(); }
      if (t.hasAttribute('data-imprime')) {
        imprime(c, mesa);
        try { await api('POST', '/api/salao/contas/' + c.id + '/impressa', {}); } catch (er) { /* a impressão já saiu; marcar é só registro */ }
        fechaFolha();
        if (E.tela === 'conta') atualiza();
      }
    };
  }
  // monta o cupom fora da tela, mede a altura e ajusta a página (@page) ao tamanho do papel: a bobina não desperdiça
  function imprime(c, mesa) {
    const cp = $('#cupom');
    cp.innerHTML = htmlCupom(c, mesa, E.bobina);
    const alturaMm = Math.ceil(cp.firstElementChild.getBoundingClientRect().height * 25.4 / 96) + 6;
    let st = $('#estilo-bobina');
    if (!st) { st = document.createElement('style'); st.id = 'estilo-bobina'; document.head.appendChild(st); }
    st.textContent = '@page{size:' + E.bobina + 'mm ' + Math.max(60, alturaMm) + 'mm;margin:0}';
    window.print();
  }

  /* ---------------- início ---------------- */
  (async () => {
    try {
      const r = await api('GET', '/api/eu');
      E.eu = r.usuario;
      if (!E.eu) return telaEntrar();
      if (E.eu.trocarSenha) return telaSenha('');
      inicia();
    } catch (e) {
      if (e.status === 401) return;
      raiz.innerHTML = '<div class="gc-corpo"><div class="faixa vermelha">' + esc(e.message) + '<button class="btn sm" onclick="location.reload()">Tentar de novo</button></div></div>';
    }
  })();
  // exposto só para os testes automáticos (montagem do cupom e do pedido sem clicar)
  window.__garcom = { E, htmlCupom, itensAgrupados, paraServidor, catalogo, precoUnit, inicia };
})();
