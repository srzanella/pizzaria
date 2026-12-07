/* Portal gestor do SaaS (admin.DOMINIO): empresas, grupos, planos, cobrança, operadores e registro.
   Mesmo visual da gestão das empresas (o build.js reaproveita o CSS de src/gestao/gestao.html). */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => (Number.isFinite(+v) ? +v : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dataBR = (d) => (d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(0, 4) : '—');
  const quando = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '—');
  const slugDe = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
  async function api(met, url, corpo) {
    const r = await fetch(url, { method: met, credentials: 'same-origin', cache: 'no-store', headers: corpo ? { 'Content-Type': 'application/json' } : {}, body: corpo ? JSON.stringify(corpo) : undefined });
    let j = null; try { j = await r.json(); } catch (e) { /* sem corpo */ }
    if (!r.ok) { const e = new Error((j && j.erro) || 'Falha de conexão (' + r.status + ')'); e.status = r.status; e.dados = j; throw e; }
    return j;
  }
  const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); };
  const ICO = {
    painel: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    empresas: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-6h6v6"/>',
    grupos: '<rect x="3" y="11" width="7" height="9" rx="1.5"/><rect x="14" y="11" width="7" height="9" rx="1.5"/><path d="M6.5 11V7h11v4M12 7V4"/>',
    planos: '<path d="M4 7h16M4 12h16M4 17h10"/>',
    adicionais: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><path d="M17 3v8M13 7h8"/>',
    cobranca: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
    operadores: '<circle cx="9" cy="8" r="3.3"/><path d="M3 19.5c.7-3.4 3.1-5.2 6-5.2s5.3 1.8 6 5.2M16 4.8a3.2 3.2 0 0 1 0 6.3M17.6 14.6c1.8.6 3 2.2 3.4 4.9"/>',
    registro: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    vitrine: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M10.2 8.3v5.4l4.6-2.7z"/>',
    interessados: '<circle cx="9" cy="8" r="3.3"/><path d="M3 19.5c.7-3.4 3.1-5.2 6-5.2s5.3 1.8 6 5.2M18.5 7.5v6M15.5 10.5h6"/>',
    medicao: '<path d="M3 20h18M6 16.5V11M11 16.5V6M16 16.5v-3.5M20.5 4.5l-4 4-3-2.5"/>'
  };
  const icone = (k) => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + (ICO[k] || '') + '</svg>';
  const NAV = [['painel', 'Painel'], ['empresas', 'Empresas'], ['grupos', 'Grupos'], ['planos', 'Planos'], ['adicionais', 'Adicionais'], ['cobranca', 'Cobrança'], ['vitrine', 'Vitrine'], ['medicao', 'Resultados'], ['interessados', 'Interessados'], ['operadores', 'Operadores'], ['registro', 'Registro']];
  const SO_ADMIN = ['operadores', 'vitrine', 'medicao', 'interessados'];
  const S = { eu: null, produto: '', dominio: '', planos: null, grupos: null, empresas: null, adicionais: null };
  const admin = () => S.eu && S.eu.papel === 'admin';
  // logos da Forni (o build põe no bloco forni-marca: forni.js); sem o bloco, vale o nome em texto
  const FORNI = (() => { try { return JSON.parse(document.getElementById('forni-marca').textContent); } catch (e) { return {}; } })();
  const logoForni = (classe) => (FORNI.claro ? '<span class="pt-logo' + (classe ? ' ' + classe : '') + '">' + FORNI.claro + '</span>' : '<div class="pt-logo' + (classe ? ' ' + classe : '') + '">' + esc(S.produto || 'Portal') + '</div>');
  const NOME_SIT = { ativa: 'Ativa', suspensa: 'Suspensa', cancelada: 'Cancelada', aberta: 'Aberta', paga: 'Paga' };
  const chipSit = (s) => '<span class="st st-' + (s === 'ativa' || s === 'paga' ? 'saiu' : s === 'suspensa' || s === 'aberta' ? 'novo' : 'cancelado') + '">' + esc(NOME_SIT[s] || s) + '</span>';
  const fld = (rot, campo, nota) => '<label class="fld"><span>' + rot + '</span>' + campo + (nota ? '<small class="fld-nota">' + nota + '</small>' : '') + '</label>';
  const inp = (nome, val, attrs) => '<input class="campo" name="' + nome + '" value="' + esc(val == null ? '' : val) + '" ' + (attrs || '') + '>';
  const sel = (nome, val, ops) => '<select class="campo" name="' + nome + '">' + ops.map(([v, n]) => '<option value="' + esc(v) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
  const formDe = (f) => Object.fromEntries(Array.from(new FormData(f)).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
  /* módulos adicionais (Salão, Rodízio): nomes, faixas e situação numa empresa */
  const hojeSP = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const diaMes = (d) => (d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) : '');
  const NOME_TIPO = { pizzaria: 'Pizzaria', hamburgueria: 'Hamburgueria', restaurante: 'Restaurante' };
  const PLURAL_TIPO = { pizzaria: 'pizzarias', hamburgueria: 'hamburguerias', restaurante: 'restaurantes' };
  const rotuloFaixa = (ad, i) => { const f = ad && (ad.faixas || [])[+i || 0]; return !f ? '' : +f.mesas > 0 ? 'até ' + f.mesas + ' mesas' : 'mesas sem limite'; };
  const precoAd = (ad, i) => (ad && (ad.faixas || []).length ? +((ad.faixas[Math.min(ad.faixas.length - 1, +i || 0)] || {}).preco || 0) : +((ad && ad.preco) || 0));
  const precoTxt = (v) => (+v > 0 ? brl(v) + '/mês' : 'sem preço definido');
  // x: { situacao, testeAte, cobrarDesde }
  function chipAd(x) {
    const s = x ? x.situacao : 'nenhum';
    if (s === 'teste') return x.testeAte && x.testeAte < hojeSP() ? '<span class="st st-cancelado">teste venceu ' + diaMes(x.testeAte) + '</span>' : '<span class="st st-preparo">teste até ' + diaMes(x.testeAte) + '</span>';
    if (s === 'ativo') return '<span class="st st-saiu">ativo' + (x.cobrarDesde ? ' · cobra desde ' + diaMes(x.cobrarDesde) : '') + '</span>';
    if (s === 'pedido') return '<span class="st st-novo">pediu</span>';
    if (s === 'desligado') return '<span class="st st-cancelado">desligado</span>';
    return '<span class="st">não contratado</span>';
  }
  // barra de uso × limite (limite null = sem limite)
  const barraUso = (usado, limite, rot) => {
    const u = usado == null ? null : +usado;
    const pct = u == null || !limite ? 0 : Math.min(100, Math.round(u / limite * 100));
    return '<div class="pt-uso' + (limite && u != null && u >= limite ? ' cheio' : '') + '"><div class="gp-barra"><i style="width:' + pct + '%"></i><span>' + (u == null ? '?' : u) + ' de ' + (limite ? limite : 'sem limite') + (rot ? ' ' + rot : '') + '</span></div></div>';
  };
  const copiavel = (t) => '<code class="pt-copia" data-copiar="' + esc(t) + '" title="Copiar">' + esc(t) + '</code>';
  // telefone com DDD (com ou sem o 55 na frente) no jeito de ler: (16) 99999-9999
  const foneBR = (w) => { const d = String(w || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); return d.length < 10 ? d : '(' + d.slice(0, 2) + ') ' + d.slice(2, -4) + '-' + d.slice(-4); };

  /* ---------------- entrada ---------------- */
  function telaLogin(msg) {
    $('#raiz').innerHTML = '<main class="login"><form class="login-card" id="fLogin">' + logoForni() + '<h1>Portal gestor</h1><p>Empresas, planos e cobrança.</p>' +
      '<label>Usuário<input id="lUser" autocomplete="username" required></label><label>Senha<input id="lPass" type="password" autocomplete="current-password" required></label>' +
      '<p class="erro" id="lErro" role="alert">' + esc(msg || '') + '</p><button class="btn prim grande" type="submit">Entrar</button></form></main>';
    $('#lUser').focus();
    $('#fLogin').addEventListener('submit', async (e) => {
      e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true;
      try { await api('POST', '/api/portal/login', { login: $('#lUser').value, senha: $('#lPass').value }); location.reload(); }
      catch (er) { $('#lErro').textContent = er.message; b.disabled = false; }
    });
  }
  function telaSenha() {
    $('#raiz').innerHTML = '<main class="login"><form class="login-card" id="fSenha"><h1>Crie a sua senha</h1><p>Você entrou com uma senha provisória. Escolha uma senha sua (10 caracteres ou mais).</p>' +
      '<label>Senha nova<input name="nova" type="password" autocomplete="new-password" minlength="10" required></label><label>Repita<input name="rep" type="password" autocomplete="new-password" required></label>' +
      '<p class="erro" id="sErro" role="alert"></p><button class="btn prim grande" type="submit">Salvar e entrar</button></form></main>';
    $('#fSenha').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = formDe(e.target);
      if (f.nova !== f.rep) { $('#sErro').textContent = 'As duas senhas não são iguais.'; return; }
      try { await api('POST', '/api/portal/senha', { nova: f.nova }); location.reload(); } catch (er) { $('#sErro').textContent = er.message; }
    });
  }
  function montaApp() {
    $('#raiz').innerHTML = '<div class="app" id="app"><aside class="lateral" id="lateral" aria-label="Menu"><div class="marca pt-marca">' + (FORNI.claro ? FORNI.claro : '<b>' + esc(S.produto) + '</b>') + '<span>Portal</span></div><nav><div class="nav-grupo">' +
      NAV.filter(([id]) => !SO_ADMIN.includes(id) || admin()).map(([id, n]) => '<a class="nav-item" href="#/' + id + '" data-rota="' + id + '">' + icone(id) + '<span>' + n + '</span></a>').join('') +
      '</div></nav><div class="lateral-pe"><span>' + esc(S.dominio) + '</span></div></aside>' +
      '<div class="principal"><header class="topo"><button type="button" class="menu-btn" id="menuBtn" aria-label="Abrir o menu"><i></i><i></i><i></i></button><h1 id="titulo"></h1><div class="topo-acoes">' +
      '<span class="chip estatico">' + (admin() ? 'Administrador' : 'Suporte') + '</span><span class="usuario-nome">' + esc(S.eu.nome) + '</span><button class="btn sm" id="sair" type="button">Sair</button></div></header>' +
      '<main class="conteudo" id="conteudo" tabindex="-1"></main></div><div class="veu" id="veu" hidden></div><aside class="gaveta" id="gaveta" hidden aria-label="Detalhes"></aside><div class="toast" id="toast" role="status"></div></div>';
    $('#sair').addEventListener('click', async () => { await api('POST', '/api/portal/sair', {}).catch(() => {}); location.reload(); });
    $('#menuBtn').addEventListener('click', () => $('#app').classList.toggle('menu-aberto'));
    $('#lateral').addEventListener('click', (e) => { if (e.target.closest('a')) $('#app').classList.remove('menu-aberto'); });
    $('#veu').addEventListener('click', fechaGaveta);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechaGaveta(); });
    document.addEventListener('click', (e) => {
      const c = e.target.closest('[data-copiar]');
      if (c) { (navigator.clipboard ? navigator.clipboard.writeText(c.dataset.copiar) : Promise.reject()).then(() => toast('Copiado.'), () => prompt('Copie:', c.dataset.copiar)); }
    });
    window.addEventListener('hashchange', rota);
  }
  function abreGaveta(titulo, html) {
    const g = $('#gaveta');
    g.innerHTML = '<div class="gav-topo"><div><b>' + esc(titulo) + '</b></div><button type="button" class="btn sm" id="gavFecha" style="margin-left:auto">Fechar</button></div><div class="gav-corpo">' + html + '</div>';
    g.hidden = false; $('#veu').hidden = false;
    requestAnimationFrame(() => { g.classList.add('on'); $('#veu').classList.add('on'); });
    $('#gavFecha').addEventListener('click', fechaGaveta);
    return g;
  }
  function fechaGaveta() { const g = $('#gaveta'); if (!g || g.hidden) return; g.classList.remove('on'); $('#veu').classList.remove('on'); setTimeout(() => { g.hidden = true; $('#veu').hidden = true; }, 250); }

  /* ---------------- rotas ---------------- */
  const PAG = {};
  function rota() {
    const [, nome, param] = location.hash.match(/^#\/([a-z]+)(?:\/(.+))?$/) || [];
    const r = NAV.some(([id]) => id === nome) ? nome : 'painel';
    $$('.nav-item').forEach((a) => a.setAttribute('aria-current', a.dataset.rota === r ? 'page' : 'false'));
    $('#titulo').textContent = (NAV.find(([id]) => id === r) || [, ''])[1];
    document.title = $('#titulo').textContent + ' · Portal · ' + S.produto;
    const c = $('#conteudo');
    c.innerHTML = '<p class="carregando">Carregando…</p>';
    Promise.resolve(PAG[r](param ? decodeURIComponent(param) : '')).catch((e) => {
      if (e.status === 401) return telaLogin('Sua sessão expirou. Entre de novo.');
      c.innerHTML = '<div class="alerta">Não deu para carregar: ' + esc(e.message) + '</div>';
    });
  }
  const recarregaListas = async () => { [S.planos, S.grupos, S.empresas] = await Promise.all([api('GET', '/api/portal/planos').then((j) => j.planos), api('GET', '/api/portal/grupos').then((j) => j.grupos), api('GET', '/api/portal/empresas').then((j) => j.empresas)]); };

  /* ---------------- painel ---------------- */
  PAG.painel = async () => {
    const j = await api('GET', '/api/portal/resumo');
    const e = j.empresas, r = j.receita;
    const pa = j.pedidosAtivacao || [];
    // quebra da previsão (planos × adicionais), se o servidor mandar
    const quebra = r.mensalPlanos != null && r.mensalAdicionais != null ? 'planos ' + brl(r.mensalPlanos) + ' + adicionais ' + brl(r.mensalAdicionais) : 'planos (sem grupo) e módulos adicionais';
    $('#conteudo').innerHTML = '<div class="tiles">' +
      [['Empresas ativas', e.ativas, e.total + ' no total · ' + e.pizzarias + ' pizzaria(s), ' + e.hamburguerias + ' hamburgueria(s)' + (e.restaurantes ? ', ' + e.restaurantes + ' restaurante(s)' : '')], ['Em teste grátis', e.emTeste, 'ainda sem cobrança'], ['Suspensas', e.suspensas, 'site fora do ar'], ['Receita mensal prevista', brl(r.mensalPrevista), quebra], ['Recebido no mês', brl(r.recebidoMes), 'de ' + brl(r.faturadoMes) + ' faturado']]
        .map(([t, v, s]) => '<div class="tile"><span class="tile-rot">' + esc(t) + '</span><span class="tile-val">' + esc(v) + '</span><span class="tile-sub">' + esc(s) + '</span></div>').join('') +
      '<a class="tile pt-tile-link' + (pa.length ? ' alerta-tile' : '') + '" href="#/adicionais"><span class="tile-rot">Pedidos de ativação</span><span class="tile-val">' + pa.length + '</span><span class="tile-sub">' + (pa.length ? 'Salão e Rodízio · decidir em Adicionais' : 'nenhum esperando') + '</span></a></div>' +
      (pa.length ? '<section class="card"><div class="card-topo"><div><h3>Pedidos de ativação</h3><p>Lojistas que pediram um módulo adicional pela gestão.</p></div><a class="btn sm" href="#/adicionais">Decidir</a></div><div class="tab-wrap"><table class="tab"><thead><tr><th>Empresa</th><th>Módulo</th><th>Quando</th><th>Situação</th></tr></thead><tbody>' +
        pa.slice(0, 6).map((x) => '<tr><td><a class="link" href="#/empresas/' + x.empresaId + '">' + esc(x.empresa) + '</a></td><td>' + esc(x.nome) + '</td><td>' + quando(x.pedidoEm) + '</td><td>' + chipAd(x) + '</td></tr>').join('') + '</tbody></table></div>' +
        (pa.length > 6 ? '<p class="nota">E mais ' + (pa.length - 6) + '.</p>' : '') + '</section>' : '') +
      (j.mercadoPago ? '' : '<div class="alerta">O Mercado Pago está desligado: as faturas saem sem link de pagamento (baixa manual). Ligue em <a class="link forte" href="#/cobranca">Cobrança</a>.</div>') +
      '<section class="card"><div class="card-topo"><div><h3>Faturas em atraso</h3><p>Suspensão automática conforme os prazos em Cobrança.</p></div><a class="btn sm" href="#/cobranca">Ver todas</a></div>' +
      (j.atrasadas.length ? '<div class="tab-wrap"><table class="tab"><thead><tr><th>Cliente</th><th>Descrição</th><th class="n">Valor</th><th>Vencimento</th><th class="n">Atraso</th></tr></thead><tbody>' +
        j.atrasadas.map((f) => '<tr><td>' + esc(f.grupo ? 'Grupo ' + f.grupo : f.empresa) + '</td><td>' + esc(f.descricao) + '</td><td class="n">' + brl(f.valor) + '</td><td>' + dataBR(f.vencimento) + '</td><td class="n"><b>' + f.dias + ' dia(s)</b></td></tr>').join('') + '</tbody></table></div>'
        : '<p class="vazio">Nenhuma fatura em atraso.</p>') + '</section>';
  };

  /* ---------------- empresas ---------------- */
  let filtroEmp = { busca: '', sit: '' };
  PAG.empresas = async (param) => {
    await recarregaListas();
    if (param === 'nova') return novaEmpresa();
    if (param) return detalheEmpresa(+param);
    const c = $('#conteudo');
    const desenha = () => {
      const q = slugDe(filtroEmp.busca).replace(/-/g, ' ');
      const l = S.empresas.filter((e) => (!filtroEmp.sit || e.situacao === filtroEmp.sit) && (!q || slugDe(e.nome + ' ' + e.slug + ' ' + e.responsavel).replace(/-/g, ' ').includes(q)));
      $('#ptLista').innerHTML = l.length ? l.map((e) => {
        const g = S.grupos.find((x) => x.id === e.grupoId);
        return '<tr class="clicavel-linha" data-ir="#/empresas/' + e.id + '" tabindex="0"><td><b>' + esc(e.nome) + '</b><br><small>' + esc(e.dominios.length ? e.dominios.find((d) => d.principal) ? e.dominios.find((d) => d.principal).dominio : e.dominios[0].dominio : e.subdominio) + '</small></td>' +
          '<td>' + (NOME_TIPO[e.tipo] || 'Pizzaria') + '</td><td>' + esc(e.plano ? e.plano.nome : '—') + (g ? '<br><small>Grupo ' + esc(g.nome) + '</small>' : '') + '</td><td>' + chipSit(e.situacao) + (e.testeAte && e.testeAte >= new Date().toISOString().slice(0, 10) ? ' <span class="st">teste até ' + dataBR(e.testeAte) + '</span>' : '') + '</td><td>' + esc(e.responsavel || '—') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="vazio">Nenhuma empresa com esse filtro.</td></tr>';
    };
    c.innerHTML = '<section class="card"><div class="barra"><label class="busca"><svg class="ico" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="ptBusca" placeholder="Buscar empresa" value="' + esc(filtroEmp.busca) + '"></label>' +
      sel('sit', filtroEmp.sit, [['', 'Todas as situações'], ['ativa', 'Ativas'], ['suspensa', 'Suspensas'], ['cancelada', 'Canceladas']]).replace('name="sit"', 'id="ptSit"') +
      '<div class="barra-dir">' + (admin() ? '<a class="btn prim" href="#/empresas/nova">+ Nova empresa</a>' : '') + '</div></div>' +
      '<div class="tab-wrap"><table class="tab clicavel"><thead><tr><th>Empresa</th><th>Tipo</th><th>Plano</th><th>Situação</th><th>Responsável</th></tr></thead><tbody id="ptLista"></tbody></table></div></section>';
    desenha();
    $('#ptBusca').addEventListener('input', (e) => { filtroEmp.busca = e.target.value; desenha(); });
    $('#ptSit').addEventListener('change', (e) => { filtroEmp.sit = e.target.value; desenha(); });
    $('#ptLista').addEventListener('click', (e) => { const t = e.target.closest('[data-ir]'); if (t) location.hash = t.dataset.ir; });
    $('#ptLista').addEventListener('keydown', (e) => { const t = e.target.closest('[data-ir]'); if (t && e.key === 'Enter') location.hash = t.dataset.ir; });
  };
  const opPlanos = () => [['', 'Sem plano']].concat(S.planos.filter((p) => p.ativo).map((p) => [p.id, p.nome + (+p.preco ? ' · ' + brl(p.preco) + (p.por_loja ? ' por loja' : '') : ' · sem preço definido')]));
  const opGrupos = () => [['', 'Sem grupo']].concat(S.grupos.map((g) => [g.id, g.nome]));
  function novaEmpresa() {
    const c = $('#conteudo');
    c.innerHTML = '<a class="link" href="#/empresas">← Empresas</a><form class="card" id="fEmp"><h3>Nova empresa</h3><p class="nota">O sistema cria o banco de dados da empresa, o primeiro administrador (com senha provisória) e um cardápio modelo, com o modo teste ligado até a empresa conferir tudo.</p>' +
      '<div class="fld-duplo">' + fld('Nome da empresa', inp('nome', '', 'required maxlength="80" autocomplete="off"')) + fld('Endereço no ' + esc(S.produto), '<div class="pt-slug">' + inp('slug', '', 'required pattern="[a-z0-9][a-z0-9-]{0,28}[a-z0-9]?" maxlength="30"') + '<span>.' + esc(S.dominio) + '</span></div>', 'letras minúsculas, números e hífen') +
      fld('Tipo de cozinha', sel('tipo', 'pizzaria', [['pizzaria', 'Pizzaria'], ['hamburgueria', 'Hamburgueria'], ['restaurante', 'Restaurante (lanchonete, marmita, porções, açaí)']])) + fld('Plano', sel('planoId', (S.planos.find((p) => p.codigo === 'casa') || {}).id || '', opPlanos())) +
      fld('Grupo', sel('grupoId', '', opGrupos())) + fld('Teste grátis (dias)', inp('testeDias', '', 'type="number" min="0" max="90" placeholder="padrão de Cobrança"')) +
      fld('Responsável', inp('responsavel', '', 'maxlength="80"')) + fld('Email (faturas e avisos)', inp('email', '', 'type="email" maxlength="120"')) +
      fld('WhatsApp que recebe os pedidos', inp('telefone', '', 'inputmode="tel" placeholder="(16) 99999-0000"')) + fld('CPF ou CNPJ', inp('documento', '', 'maxlength="20"')) +
      fld('Endereço da loja', inp('endereco', '', 'maxlength="300" placeholder="Rua X, 123 - Bairro, Cidade - UF"'), 'ponto de partida do cálculo da entrega') + fld('Dia do vencimento', inp('diaVencimento', '', 'type="number" min="1" max="28" placeholder="10"')) +
      fld('Usuário do administrador', inp('adminLogin', 'admin', 'maxlength="40"')) + fld('Cor da marca', '<input type="color" class="campo" name="cor" value="#0F4D23" style="width:72px;padding:4px">') + '</div>' +
      '<p class="erro" id="empErro" role="alert"></p><div class="linha-form"><button class="btn prim" type="submit">Criar empresa</button><a class="btn" href="#/empresas">Cancelar</a></div></form>';
    const f = $('#fEmp');
    let slugMexido = false;
    f.slug.addEventListener('input', () => { slugMexido = true; });
    f.nome.addEventListener('input', () => { if (!slugMexido) f.slug.value = slugDe(f.nome.value); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = formDe(f), bt = f.querySelector('button[type=submit]');
      bt.disabled = true; bt.textContent = 'Criando o banco e o cardápio…'; $('#empErro').textContent = '';
      try {
        const r = await api('POST', '/api/portal/empresas', b);
        c.innerHTML = '<a class="link" href="#/empresas">← Empresas</a><section class="card pt-ok"><h3>' + esc(r.empresa.nome) + ' está no ar</h3><p>Passe estes dados ao responsável. <b>A senha aparece só agora</b>: no primeiro acesso, o sistema pede uma senha nova.</p>' +
          '<dl class="pt-dl"><dt>Site</dt><dd><a class="link forte" href="' + esc(r.site) + '" target="_blank" rel="noopener">' + esc(r.site) + '</a></dd><dt>Gestão</dt><dd>' + copiavel(r.site + '/gestao') + '</dd><dt>Usuário</dt><dd>' + copiavel(r.admin.login) + '</dd><dt>Senha provisória</dt><dd>' + copiavel(r.admin.senha) + '</dd></dl>' +
          '<div class="linha-form"><a class="btn prim" href="#/empresas/' + r.empresa.id + '">Abrir a empresa</a><a class="btn" href="#/empresas/nova">Criar outra</a></div></section>';
      } catch (er) { $('#empErro').textContent = er.message; bt.disabled = false; bt.textContent = 'Criar empresa'; }
    });
  }
  let abaEmp = 'dados';
  async function detalheEmpresa(id) {
    const j = await api('GET', '/api/portal/empresas/' + id);
    const e = j.empresa, c = $('#conteudo');
    $('#titulo').textContent = e.nome;
    const abas = [['dados', 'Dados'], ['recursos', 'Recursos e limites'], ['dominios', 'Domínios']].concat(S.eu.editaSites && e.situacao !== 'cancelada' ? [['aparencia', 'Aparência do site']] : []).concat([['faturas', 'Faturas'], ['registro', 'Registro']]);
    if (!abas.some(([a]) => a === abaEmp)) abaEmp = 'dados';
    const sd = j.saude || {};
    c.innerHTML = '<a class="link" href="#/empresas">← Empresas</a>' +
      '<section class="card"><div class="card-topo"><div><h3>' + esc(e.nome) + ' ' + chipSit(e.situacao) + (e.legado ? ' <span class="st">empresa nº 1 (migrada)</span>' : '') + '</h3><p>' + (NOME_TIPO[e.tipo] || 'Pizzaria') + ' · ' + esc(e.plano ? 'plano ' + e.plano.nome : 'sem plano') + (e.motivo ? ' · motivo: ' + esc(e.motivo === 'pagamento' ? 'falta de pagamento' : e.motivo) : '') + '</p></div>' +
      '<div class="linha-form"><a class="btn sm" href="' + esc(e.site) + '" target="_blank" rel="noopener">Abrir o site ↗</a><button class="btn sm" type="button" id="empEntrar">Entrar na gestão</button>' + (admin() && !e.legado && e.situacao !== 'cancelada' ? '<button class="btn sm" type="button" id="empTipo">Mudar o tipo…</button>' : '') +
      (admin() ? (e.situacao === 'ativa' ? '<button class="btn sm perigo" type="button" data-sit="suspensa">Suspender</button>' : '<button class="btn sm prim" type="button" data-sit="ativa">Reativar</button>') + (e.situacao !== 'cancelada' && !e.legado ? '<button class="btn sm perigo" type="button" data-sit="cancelada">Cancelar</button>' : '') : '') + '</div></div>' +
      '<div class="tiles">' + [['Pedidos (30 dias)', sd.erro ? '—' : sd.pedidos30], ['Último pedido', sd.ultimoPedido ? quando(sd.ultimoPedido) : '—'], ['Usuários da equipe', sd.equipe != null ? sd.equipe : '—'], ['Banco', esc(e.banco) + (sd.bancoMB != null ? ' · ' + sd.bancoMB + ' MB' : '')], ['Cardápio', sd.cardapioVersao ? 'versão ' + sd.cardapioVersao : 'do arquivo']].map(([t, v]) => '<div class="tile"><span class="tile-rot">' + t + '</span><span class="tile-val" style="font-size:17px">' + v + '</span></div>').join('') + '</div>' +
      (sd.erro ? '<div class="alerta">Banco da empresa sem resposta: ' + esc(sd.erro) + '</div>' : '') + '</section>' +
      '<nav class="cfg-abas">' + abas.map(([a, n]) => '<a href="#" data-aba="' + a + '"' + (a === abaEmp ? ' aria-current="page"' : '') + '>' + n + '</a>').join('') + '</nav><div id="empAba"></div>';
    $$('[data-aba]').forEach((a) => a.addEventListener('click', (ev) => { ev.preventDefault(); abaEmp = a.dataset.aba; detalheEmpresa(id); }));
    $('#empEntrar').addEventListener('click', async () => {
      const motivo = prompt('Motivo do acesso (fica no registro):', 'Suporte');
      if (motivo === null) return;
      try { const r = await api('POST', '/api/portal/empresas/' + id + '/entrar', { motivo }); window.open(r.link, '_blank', 'noopener'); } catch (er) { toast(er.message); }
    });
    const bt = $('#empTipo');
    if (bt) bt.addEventListener('click', async () => {
      const outros = Object.keys(NOME_TIPO).filter((t) => t !== e.tipo);
      const resp = prompt('Mudar ' + e.nome + ' para qual tipo?\n' + outros.map((t, i) => (i + 1) + ' = ' + NOME_TIPO[t]).join('\n'), '1');
      if (resp === null) return;
      const para = outros[(+resp || 0) - 1] || outros.find((t) => t === String(resp).trim().toLowerCase());
      if (!para) { toast('Tipo inválido.'); return; }
      if (!confirm('Mudar ' + e.nome + ' para ' + para + '?\n\nO site passa a ser o de ' + para + ' e o cardápio vira o modelo de ' + para + ' (o atual fica no histórico de versões da gestão, sem poder voltar para ele). Continuam: nome, WhatsApp, contato, endereço, horários, taxas de entrega, pedido mínimo, marca, equipe, pedidos e clientes.')) return;
      bt.disabled = true; bt.textContent = 'Trocando…';
      try { await api('POST', '/api/portal/empresas/' + id + '/tipo', { tipo: para }); toast('Pronto: ' + e.nome + ' agora é ' + para + '. Ajuste o cardápio na gestão dela.'); detalheEmpresa(id); }
      catch (er) { toast(er.message); bt.disabled = false; }
    });
    $$('[data-sit]').forEach((b) => b.addEventListener('click', async () => {
      const s = b.dataset.sit;
      const motivo = s === 'ativa' ? '' : prompt(s === 'suspensa' ? 'Motivo da suspensão (o site sai do ar e a gestão fica só para leitura):' : 'Motivo do cancelamento (o site sai do ar de vez):', '');
      if (motivo === null) return;
      try { await api('POST', '/api/portal/empresas/' + id + '/situacao', { situacao: s, motivo }); toast('Situação atualizada.'); detalheEmpresa(id); } catch (er) { toast(er.message); }
    }));
    const box = $('#empAba');
    if (abaEmp === 'dados') {
      box.innerHTML = '<form class="card" id="fEdit"><div class="fld-duplo">' + fld('Nome', inp('nome', e.nome, 'required maxlength="80"')) + fld('Plano', sel('planoId', e.plano ? e.plano.id : '', opPlanos())) + fld('Grupo', sel('grupoId', e.grupoId || '', opGrupos())) +
        fld('Responsável', inp('responsavel', e.responsavel)) + fld('Email', inp('email', e.email, 'type="email"')) + fld('Telefone', inp('telefone', e.telefone)) + fld('CPF ou CNPJ', inp('documento', e.documento)) +
        fld('Dia do vencimento', inp('diaVencimento', e.diaVencimento, 'type="number" min="1" max="28"')) + fld('Teste grátis até', inp('testeAte', e.testeAte ? String(e.testeAte).slice(0, 10) : '', 'type="date"')) +
        fld('Endereço no ' + esc(S.produto), '<input class="campo" value="' + esc(e.subdominio) + '" disabled>', 'não muda depois de criado') + '</div>' + fld('Observações internas', '<textarea class="campo" name="obs" maxlength="500">' + esc(e.obs) + '</textarea>') +
        (admin() ? '<div class="linha-form"><button class="btn prim" type="submit">Salvar</button></div>' : '') + '</form>';
      if (!admin()) $$('#fEdit input,#fEdit select,#fEdit textarea').forEach((x) => { x.disabled = true; });
      $('#fEdit').addEventListener('submit', async (ev) => { ev.preventDefault(); try { await api('PATCH', '/api/portal/empresas/' + id, formDe(ev.target)); toast('Salvo.'); detalheEmpresa(id); } catch (er) { toast(er.message); } });
    } else if (abaEmp === 'dominios') {
      const rec = e.recursos || {};
      box.innerHTML = (rec.dominioProprio ? '' : '<div class="alerta">O plano ' + esc(e.planoEfetivo ? e.planoEfetivo.nome : '(sem plano)') + ' não inclui domínio próprio: ' + (e.dominios.length ? 'os domínios abaixo não estão valendo e o site abre só pelo subdomínio.' : 'um domínio cadastrado aqui só passa a valer quando a empresa mudar para um plano com esse recurso.') + ' Veja em <a class="link forte" href="#" data-aba-ir="recursos">Recursos e limites</a>.</div>') +
        '<section class="card"><h3>Endereços</h3><p class="nota">O subdomínio <b>' + esc(e.subdominio) + '</b> funciona sempre. Para usar um domínio próprio, o cliente cria no DNS um registro <b>CNAME</b> de <b>www</b> apontando para ' + copiavel(e.slug + '.' + S.dominio) + ' (e o domínio sem www para o mesmo IP do servidor). O HTTPS sai sozinho quando o DNS aponta para cá.</p>' +
        (e.dominios.length ? '<div class="tab-wrap"><table class="tab"><thead><tr><th>Domínio</th><th>Principal</th><th>DNS conferido</th><th></th></tr></thead><tbody>' + e.dominios.map((d) => '<tr><td><a class="link" href="https://' + esc(d.dominio) + '" target="_blank" rel="noopener">' + esc(d.dominio) + '</a></td><td>' + (d.principal ? '<span class="st st-saiu">principal</span>' : admin() ? '<button class="btn sm" data-dom-principal="' + esc(d.dominio) + '">Tornar principal</button>' : '') + '</td><td>' + (d.verificadoEm ? quando(d.verificadoEm) : 'ainda não') + '</td><td class="acoes"><button class="btn sm" data-dom-verificar="' + esc(d.dominio) + '">Conferir DNS</button>' + (admin() ? ' <button class="btn sm perigo" data-dom-remover="' + esc(d.dominio) + '">Remover</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="vazio">Sem domínio próprio.</p>') +
        (admin() ? '<form class="linha-form" id="fDom">' + inp('dominio', '', 'placeholder="pizzariadojoao.com.br" required style="flex:1;min-width:220px"') + '<label class="check"><input type="checkbox" name="principal" checked> Principal</label><button class="btn prim" type="submit">Adicionar</button></form>' : '') + '</section>';
      const ir = $('[data-aba-ir]', box); if (ir) ir.addEventListener('click', (ev) => { ev.preventDefault(); abaEmp = 'recursos'; detalheEmpresa(id); });
      const fd = $('#fDom');
      if (fd) fd.addEventListener('submit', async (ev) => { ev.preventDefault(); try { await api('POST', '/api/portal/empresas/' + id + '/dominios', { dominio: fd.dominio.value, principal: fd.principal.checked }); toast('Domínio adicionado.'); detalheEmpresa(id); } catch (er) { toast(er.message); } });
      box.addEventListener('click', async (ev) => {
        const t = ev.target.closest('button'); if (!t) return;
        const d = t.dataset.domVerificar || t.dataset.domPrincipal || t.dataset.domRemover; if (!d) return;
        try {
          if (t.dataset.domVerificar) { t.disabled = true; const r = await api('POST', '/api/portal/empresas/' + id + '/dominios/' + encodeURIComponent(d) + '/verificar'); toast(r.ok ? 'DNS certo: o domínio aponta para o servidor.' : 'Ainda não aponta para o servidor' + (r.ips && r.ips.length ? ' (hoje vai para ' + r.ips.join(', ') + ')' : '') + '.'); detalheEmpresa(id); }
          else if (t.dataset.domPrincipal) { await api('POST', '/api/portal/empresas/' + id + '/dominios/' + encodeURIComponent(d) + '/principal'); detalheEmpresa(id); }
          else if (confirm('Remover ' + d + '? O site deixa de abrir por esse endereço.')) { await api('DELETE', '/api/portal/empresas/' + id + '/dominios/' + encodeURIComponent(d)); detalheEmpresa(id); }
        } catch (er) { toast(er.message); t.disabled = false; }
      });
    } else if (abaEmp === 'recursos') {
      await abaRecursos(box, e, sd, () => detalheEmpresa(id));
    } else if (abaEmp === 'aparencia') {
      await abaAparencia(box, e);
    } else if (abaEmp === 'faturas') {
      box.innerHTML = '<section class="card"><h3>Faturas' + (e.grupoId ? ' (inclui as do grupo)' : '') + '</h3>' + tabelaFaturas(j.faturas) + '</section>';
      ligaFaturas(box, () => detalheEmpresa(id));
    } else {
      box.innerHTML = '<section class="card"><h3>Registro</h3>' + tabelaRegistro(j.registro) + '</section>';
    }
  }

  /* ---------------- recursos e limites: o que o plano libera e os módulos adicionais ---------------- */
  async function abaRecursos(box, e, sd, depois) {
    const cat = (await api('GET', '/api/portal/adicionais')).adicionais;
    S.adicionais = cat;
    const rec = e.recursos || {}, uso = sd.uso || null, pe = e.planoEfetivo;
    const g = e.grupoId && (S.grupos || []).find((x) => x.id === e.grupoId);
    const simNao = (v) => (v ? '<span class="st st-saiu">incluído</span>' : '<span class="st st-cancelado">não incluído</span>');
    const planoTxt = pe ? '<b>' + esc(pe.nome) + '</b>' + (pe.doGrupo ? ' (o plano do grupo ' + esc(g ? g.nome : '') + '; o plano próprio da empresa não vale enquanto ela estiver no grupo)' : '') : '<b>sem plano</b>: valem os limites do plano mais simples';
    const recursos = '<section class="card"><div class="card-topo"><div><h3>Plano e recursos</h3><p>Plano que vale: ' + planoTxt + '. Os recursos valem de verdade: a loja respeita o limite e o que não está no plano fica desligado.</p></div><a class="btn sm" href="#/planos">Ver os planos</a></div>' +
      '<dl class="pt-dl pt-rec"><dt>Entregadores</dt><dd>' + barraUso(uso ? uso.entregadores : null, rec.maxEntregadores, 'ativos') +
        (uso && uso.entregadoresTotal > uso.entregadores ? '<small>' + uso.entregadoresTotal + ' cadastrados, ' + (uso.entregadoresTotal - uso.entregadores) + ' inativo(s)</small>' : '') + (!uso ? '<small>uso indisponível (banco da empresa sem resposta)</small>' : '') + '</dd>' +
      '<dt>App do entregador</dt><dd>' + simNao(rec.appEntregador) + ' <small>mapa ao vivo pelo app; sem ele, o entregador usa a página</small></dd>' +
      '<dt>Domínio próprio</dt><dd>' + simNao(rec.dominioProprio) + (!rec.dominioProprio && e.dominios.length ? ' <span class="st st-novo">' + e.dominios.length + ' domínio(s) cadastrado(s) sem valer</span>' : '') + '</dd>' +
      '<dt>Painel do grupo</dt><dd>' + simNao(rec.grupo) + ' <small>' + (e.grupoId ? (rec.grupo ? 'o dono abre o painel do grupo' : 'o grupo existe, mas o painel fica fechado') : 'a empresa não está em grupo') + '</small></dd></dl>' +
      '<p class="nota">Para mudar, troque o plano na aba Dados' + (e.grupoId ? ' (ou o plano do grupo, em Grupos)' : '') + '.</p></section>';
    const estados = new Map((e.adicionais || []).map((x) => [x.codigo, x]));
    const modulo = (ad) => {
      const x = estados.get(ad.codigo) || null;
      const r = rec[ad.codigo] || {};
      const serve = !(ad.tipos || []).length || ad.tipos.includes(e.tipo);
      const pre = ad.requer && cat.find((a) => a.codigo === ad.requer);
      const preLigado = !ad.requer || !!(rec[ad.requer] || {}).ligado;
      const temFaixas = (ad.faixas || []).length > 0;
      const faixa = x ? +x.faixa || 0 : 0;
      const opFaixas = (ad.faixas || []).map((f, i) => [i, rotuloFaixa(ad, i) + ' · ' + precoTxt(f.preco)]);
      let corpo = '<p class="nota">' + esc(ad.descricao) + '</p>';
      if (!serve) corpo += '<p class="nota">Não está disponível para ' + (PLURAL_TIPO[e.tipo] || 'pizzarias') + '.</p>';
      if (x && x.pedidoEm) corpo += '<div class="alerta">Pedido pela gestão em ' + quando(x.pedidoEm) + (x.pedidoPor ? ' por ' + esc(x.pedidoPor) : '') + (x.pedidoObs ? ': “' + esc(x.pedidoObs) + '”' : '') + '.</div>';
      if (ad.codigo === 'salao' && x && x.situacao !== 'desligado') corpo += '<div class="fld"><span>Mesas ativas × limite da faixa (' + esc(rotuloFaixa(ad, faixa)) + ')</span>' + barraUso(uso ? uso.mesas : null, r.mesas || null, 'mesas') + '</div>';
      if (x && x.situacao !== 'desligado') corpo += '<p class="nota">Preço: <b>' + precoTxt(precoAd(ad, faixa)) + '</b>' + (temFaixas ? ' (' + esc(rotuloFaixa(ad, faixa)) + ')' : '') + (x.situacao === 'teste' ? ' · grátis até o fim do teste' : '') + '.</p>';
      if (x && !r.ligado && (x.situacao === 'ativo' || x.situacao === 'teste') && pre && !preLigado) corpo += '<p class="nota">Não está funcionando: precisa do ' + esc(pre.nome) + ' ligado.</p>';
      if (admin() && serve) {
        const acoes = [];
        if (temFaixas) acoes.push('<label class="pt-inline">Faixa ' + sel('faixa', faixa, opFaixas).replace('name="faixa"', 'data-ad-faixa="' + ad.codigo + '"') + '</label>' + (x && x.situacao !== 'desligado' ? '<button class="btn sm" data-ad-acao="faixa" data-ad="' + ad.codigo + '">Mudar faixa</button>' : ''));
        if (!preLigado) acoes.push('<span class="nota">Para dar teste ou ativar, ligue primeiro o ' + esc(pre ? pre.nome : ad.requer) + '.</span>');
        else {
          acoes.push('<label class="pt-inline">Teste de <input class="campo" type="number" min="1" max="120" value="' + (ad.testeDias || 30) + '" data-ad-dias="' + ad.codigo + '"> dias</label><button class="btn sm" data-ad-acao="teste" data-ad="' + ad.codigo + '">' + (x && x.situacao === 'teste' ? 'Dar mais dias' : 'Dar teste') + '</button>');
          if (!x || x.situacao !== 'ativo') acoes.push('<button class="btn sm prim" data-ad-acao="ativar" data-ad="' + ad.codigo + '">Ativar (cobrar)</button>');
        }
        if (x && x.situacao !== 'desligado') acoes.push('<button class="btn sm perigo" data-ad-acao="desligar" data-ad="' + ad.codigo + '">' + (x.situacao === 'pedido' ? 'Recusar o pedido' : 'Desligar') + '</button>');
        corpo += '<div class="linha-form pt-ad-acoes">' + acoes.join('') + '</div>';
      }
      return '<div class="pt-mod"><div class="pt-mod-topo"><b>' + esc(ad.nome) + '</b> ' + chipAd(x) + (r.ligado ? ' <span class="st st-saiu">funcionando</span>' : '') + (pre ? ' <small>exige o ' + esc(pre.nome) + '</small>' : '') + (ad.ativo ? '' : ' <span class="st">fora do catálogo</span>') + '</div>' + corpo + '</div>';
    };
    const mods = cat.filter((ad) => estados.has(ad.codigo) || (ad.ativo && (!(ad.tipos || []).length || ad.tipos.includes(e.tipo))));
    box.innerHTML = recursos + '<section class="card"><div class="card-topo"><div><h3>Módulos adicionais</h3><p>Cobrados à parte, numa linha da fatura. O teste é grátis; ao ativar, a cobrança começa na fatura seguinte (quem está em teste, só depois do fim do teste).</p></div><a class="btn sm" href="#/adicionais">Catálogo e preços</a></div>' +
      (mods.length ? mods.map(modulo).join('') : '<p class="vazio">Nenhum módulo disponível para esta empresa.</p>') + '</section>';
    box.addEventListener('click', async (ev) => {
      const t = ev.target.closest('[data-ad-acao]'); if (!t) return;
      const cod = t.dataset.ad, acao = t.dataset.adAcao, ad = cat.find((a) => a.codigo === cod);
      const corpo = { acao }, atual = estados.get(cod) || {};
      const fx = $('[data-ad-faixa="' + cod + '"]', box); if (fx) corpo.faixa = +fx.value;
      if (acao === 'teste') {
        corpo.dias = +(($('[data-ad-dias="' + cod + '"]', box) || {}).value) || ad.testeDias || 30;
        if (!confirm((atual.situacao === 'teste' ? 'Somar ' : 'Dar ') + corpo.dias + ' dia(s) de teste grátis do ' + ad.nome + ' para ' + e.nome + '?')) return;
      }
      if (acao === 'ativar' && !confirm('Ativar o ' + ad.nome + ' em ' + e.nome + (fx ? ' (' + rotuloFaixa(ad, corpo.faixa) + ')' : '') + '?\n\nPreço: ' + precoTxt(precoAd(ad, corpo.faixa)) + '. A cobrança começa na fatura seguinte' + (atual.situacao === 'teste' ? ', depois do fim do teste' : '') + '.')) return;
      if (acao === 'faixa') {
        const lim = +((ad.faixas || [])[corpo.faixa] || {}).mesas || 0;
        const usadas = sd.uso ? sd.uso.mesas : null;
        if (!confirm('Mudar o ' + ad.nome + ' de ' + e.nome + ' para ' + rotuloFaixa(ad, corpo.faixa) + ' (' + precoTxt(precoAd(ad, corpo.faixa)) + ')?' + (lim > 0 && usadas > lim ? '\n\nAtenção: a loja tem ' + usadas + ' mesas ativas, mais que o limite da faixa (' + lim + ').' : ''))) return;
      }
      if (acao === 'desligar') {
        const deps = cat.filter((a) => a.requer === cod && estados.has(a.codigo) && estados.get(a.codigo).situacao !== 'desligado');
        if (!confirm(atual.situacao === 'pedido' ? 'Recusar o pedido do ' + ad.nome + ' de ' + e.nome + '?' : 'Desligar o ' + ad.nome + ' em ' + e.nome + '? A loja perde o módulo agora e ele sai das próximas faturas.' + (deps.length ? '\n\nO ' + deps.map((a) => a.nome).join(' e o ') + ' depende dele e desliga junto.' : ''))) return;
      }
      t.disabled = true;
      try { await api('POST', '/api/portal/empresas/' + e.id + '/adicionais/' + cod, corpo); toast(ad.nome + ': ' + ({ teste: 'teste liberado', ativar: 'ativado', faixa: 'faixa trocada', desligar: 'desligado' })[acao] + '.'); depois(); }
      catch (er) { toast(er.message); t.disabled = false; }
    });
  }

  /* ---------------- aparência do site (templates, seções, textos) — só quem tem "Editar sites" ---------------- */
  const AP = { emp: null, dados: null, base: null, cat: null, defs: [], versao: 0, aberta: '', familia: '', disp: 'pc', sujo: false, t: null, marca: {} };
  const fontesTodas = (cat) => 'https://fonts.googleapis.com/css2?' + Array.from(new Set(cat.temas.map((t) => t.fontes).filter(Boolean).join('&').split('&'))).join('&') + '&display=swap';
  function paraEdicao(ef) {
    return { tema: ef.tema, fotos: ef.fotos || 'detalhe', ajustes: Object.assign({}, ef.ajustes), seo: Object.assign({}, ef.seo || {}), secoes: ef.secoes.map((s) => ({ id: s.id, ligada: s.ligada, variante: s.variante || undefined, textos: JSON.parse(JSON.stringify(s.textos || {})) })) };
  }
  async function reduzImagem(arq) {
    const img = await new Promise((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => falha(new Error('Não consegui abrir essa imagem.')); i.src = URL.createObjectURL(arq); });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(img.src);
    for (const [tipo, q] of [['image/webp', 0.82], ['image/jpeg', 0.8], ['image/jpeg', 0.6]]) {
      const b = await new Promise((ok) => cv.toBlob(ok, tipo, q));
      if (b && b.type === tipo && b.size <= 740 * 1024) return { tipo, base64: await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(b); }) };
    }
    throw new Error('A imagem ficou grande demais. Tente outra.');
  }
  async function enviaFoto(arq) { toast('Enviando a imagem…'); const r = await api('POST', '/api/portal/empresas/' + AP.emp.id + '/site/fotos', await reduzImagem(arq)); return r.url; }

  async function abaAparencia(box, e) {
    const j = await api('GET', '/api/portal/empresas/' + e.id + '/site');
    AP.emp = e; AP.cat = j.catalogo; AP.defs = j.secoes; AP.versao = j.atual.versao; AP.mexeuCor = false; AP.marca = j.marca; AP.tipo = j.tipo;
    AP.dados = paraEdicao(j.efetivo); AP.base = JSON.stringify(AP.dados); AP.sujo = false;
    AP.familia = (AP.cat.temas.find((t) => t.id === AP.dados.tema) || AP.cat.temas[0]).familia;
    if (!document.getElementById('apFontes')) { const l = document.createElement('link'); l.id = 'apFontes'; l.rel = 'stylesheet'; l.href = fontesTodas(AP.cat); document.head.appendChild(l); }
    box.innerHTML = '<div class="ap-grade"><div class="ap-painel" id="apPainel"></div><div class="ap-previa"><div class="ap-previa-barra"><div class="seg-ctrl" id="apDisp"><button type="button" data-disp="pc" aria-pressed="true">Computador</button><button type="button" data-disp="cel" aria-pressed="false">Celular</button></div><span class="nota" id="apEstado"></span><a class="btn sm" id="apAbrir" target="_blank" rel="noopener">Abrir em outra aba ↗</a></div><div class="ap-moldura" id="apMoldura"><iframe id="apFrame" title="Prévia do site"></iframe></div></div></div>' +
      '<section class="card"><div class="card-topo"><div><h3>Versões publicadas</h3><p>Cada publicação guarda a aparência inteira. Voltar publica uma cópia da versão escolhida.</p></div></div>' +
      (j.versoes.length ? '<div class="tab-wrap"><table class="tab"><thead><tr><th>Versão</th><th>Quando</th><th>Quem</th><th>Pedido</th><th>Template</th><th></th></tr></thead><tbody>' + j.versoes.map((v) => '<tr><td><b>' + v.versao + '</b>' + (v.versao === AP.versao ? ' <span class="st st-saiu">no ar</span>' : '') + '</td><td>' + quando(v.em) + '</td><td>' + esc(v.por) + '</td><td>' + esc(v.nota) + '</td><td>' + esc(nomeTema(v.tema)) + '</td><td>' + (v.versao === AP.versao ? '' : '<button class="btn sm" data-ap-volta="' + v.versao + '">Voltar para esta</button>') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="vazio">' + (j.legado ? 'Ainda sem publicação: o site está com a aparência original.' : 'Ainda sem publicação: o site usa o template padrão.') + '</p>') + '</section>';
    desenhaPainel();
    atualizaPrevia(true);
    $('#apDisp').addEventListener('click', (ev) => { const b = ev.target.closest('[data-disp]'); if (!b) return; AP.disp = b.dataset.disp; $$('#apDisp button').forEach((x) => x.setAttribute('aria-pressed', x === b)); $('#apMoldura').classList.toggle('cel', AP.disp === 'cel'); });
    box.addEventListener('click', async (ev) => {
      const t = ev.target.closest('[data-ap-volta]'); if (!t) return;
      const pedido = prompt('Referência do pedido do cliente para voltar à versão ' + t.dataset.apVolta + ' (ex.: email de 28/11 da Maria):');
      if (!pedido) return;
      try { await api('POST', '/api/portal/empresas/' + e.id + '/site/restaurar', { versao: +t.dataset.apVolta, pedido }); toast('Pronto: o site voltou para a versão ' + t.dataset.apVolta + '.'); abaAparencia(box, e); } catch (er) { toast(er.message); }
    });
  }
  const nomeTema = (id) => { const t = AP.cat && AP.cat.temas.find((x) => x.id === id); if (!t) return id || ''; const f = AP.cat.familias.find((x) => x.id === t.familia); return (f ? f.nome + ' · ' : '') + t.nome; };
  function marcaSujo() { AP.sujo = JSON.stringify(AP.dados) !== AP.base; const b = $('#apPublicar'); if (b) b.disabled = !AP.sujo; const e = $('#apEstado'); if (e) e.textContent = AP.sujo ? 'Prévia com alterações não publicadas' : 'Igual ao que está no ar'; clearTimeout(AP.t); AP.t = setTimeout(() => atualizaPrevia(), 700); }
  async function atualizaPrevia() {
    try { const r = await api('POST', '/api/portal/empresas/' + AP.emp.id + '/site/previa', { dados: AP.dados }); $('#apFrame').src = r.url; $('#apAbrir').href = r.url; }
    catch (er) { toast(er.message); }
  }
  const secDef = (id) => AP.defs.find((d) => d.id === id) || {};
  const padrao = (id, k) => { const d = secDef(id); return (d.padroes && d.padroes[AP.tipo] && d.padroes[AP.tipo][k]) || ''; };
  function cartaoTema(t) {
    const c = t.cores, sel = t.id === AP.dados.tema;
    return '<button type="button" class="ap-tema' + (sel ? ' sel' : '') + '" data-tema="' + t.id + '" aria-pressed="' + sel + '" style="background:' + c.fundo + ';color:' + c.texto + '">' +
      '<span class="ap-tema-topo" style="border-color:' + (t.escuro ? '#ffffff22' : '#00000014') + '"><b style="font-family:\'' + esc(t.display) + '\',serif;color:' + c.principal + '">' + esc(AP.marca.nome || AP.emp.nome) + '</b><i style="background:' + c.destaque + '"></i></span>' +
      '<span class="ap-tema-titulo" style="font-family:\'' + esc(t.display) + '\',serif">' + (AP.tipo === 'hamburgueria' ? 'Lanche do seu jeito.' : AP.tipo === 'restaurante' ? 'Comida boa, do seu jeito.' : 'Monte do seu jeito.') + '</span>' +
      '<span class="ap-tema-pe"><span class="ap-tema-btn" style="background:' + c.destaque + ';color:' + (t.escuro || c.destaque === '#FFB800' || c.destaque === '#FFD23F' || c.destaque === '#FFC531' || c.destaque === '#E8B04A' || c.destaque === '#C9A55C' ? '#111' : '#fff') + ';font-family:\'' + esc(t.corpo) + '\',sans-serif">Pedir</span><span class="ap-tema-nome" style="font-family:\'' + esc(t.corpo) + '\',sans-serif">' + esc(t.nome) + '</span></span></button>';
  }
  function campoHtml(sid, c, v) {
    const nome = 'ap:' + sid + ':' + c.k, ph = esc(padrao(sid, c.k));
    if (c.tipo === 'longo') return fld(c.rotulo, '<textarea class="campo" data-ap="' + nome + '" maxlength="' + (c.max || 400) + '" placeholder="' + ph + '">' + esc(v || '') + '</textarea>');
    if (c.tipo === 'foto') return '<div class="fld"><span>' + c.rotulo + '</span><div class="ap-fotos">' + (v ? '<span class="ap-foto"><img src="' + esc(fotoUrl(v)) + '" alt=""><button type="button" class="link perigo" data-ap-tira="' + nome + '">tirar</button></span>' : '') + '<label class="btn sm">Enviar imagem<input type="file" accept="image/*" data-ap-foto="' + nome + '" hidden></label></div></div>';
    if (c.tipo === 'fotos') return '<div class="fld"><span>' + c.rotulo + '</span><div class="ap-fotos">' + (v || []).map((u, i) => '<span class="ap-foto"><img src="' + esc(fotoUrl(u)) + '" alt=""><button type="button" class="link perigo" data-ap-tira="' + nome + '" data-i="' + i + '">tirar</button></span>').join('') + ((v || []).length < (c.max || 8) ? '<label class="btn sm">+ Foto<input type="file" accept="image/*" data-ap-foto="' + nome + '" data-mais="1" hidden></label>' : '') + '</div></div>';
    if (c.tipo === 'depoimentos' || c.tipo === 'perguntas') {
      const [a, b, ra, rb] = c.tipo === 'depoimentos' ? ['nome', 'texto', 'Nome', 'Depoimento'] : ['p', 'r', 'Pergunta', 'Resposta'];
      return '<div class="fld"><span>' + c.rotulo + '</span>' + (v || []).map((x, i) => '<div class="ap-item">' + '<input class="campo" data-ap-lista="' + nome + '" data-i="' + i + '" data-k="' + a + '" placeholder="' + ra + '" value="' + esc(x[a] || '') + '"><textarea class="campo" data-ap-lista="' + nome + '" data-i="' + i + '" data-k="' + b + '" placeholder="' + rb + '">' + esc(x[b] || '') + '</textarea><button type="button" class="link perigo" data-ap-item-tira="' + nome + '" data-i="' + i + '">tirar</button></div>').join('') +
        ((v || []).length < (c.max || 6) ? '<button type="button" class="btn sm" data-ap-item-mais="' + nome + '" data-a="' + a + '" data-b="' + b + '">+ ' + ra.toLowerCase().replace('nome', 'depoimento') + '</button>' : '') + '</div>';
    }
    return fld(c.rotulo, '<input class="campo" data-ap="' + nome + '" maxlength="' + (c.max || 120) + '" placeholder="' + ph + '" value="' + esc(v || '') + '">');
  }
  const fotoUrl = (u) => (u && u.startsWith('/') ? AP.emp.site + u : u);
  function desenhaPainel() {
    const d = AP.dados, temas = AP.cat.temas.filter((t) => t.familia === AP.familia);
    const fam = AP.cat.familias.find((f) => f.id === AP.familia) || {};
    const secs = d.secoes;
    $('#apPainel').innerHTML =
      '<section class="card"><h3>Template</h3><p class="nota">Hoje: <b>' + esc(nomeTema(d.tema)) + '</b>. Trocar não perde nenhum texto nem foto.</p>' +
      '<div class="chips">' + AP.cat.familias.map((f) => '<button type="button" class="chip" data-ap-fam="' + f.id + '" aria-pressed="' + (f.id === AP.familia) + '">' + esc(f.nome) + '</button>').join('') + '</div>' +
      '<p class="nota">' + esc(fam.descricao || '') + '</p><div class="ap-temas">' + temas.map(cartaoTema).join('') + '</div></section>' +
      '<section class="card"><h3>Ajuste fino das cores</h3><p class="nota">Para casar com o logo. Vazio = a cor do template.</p><div class="fld-duplo">' +
      ['corPrincipal', 'corDestaque'].map((k) => '<label class="fld"><span>' + (k === 'corPrincipal' ? 'Cor principal' : 'Cor de destaque (botões)') + '</span><span class="ap-cor"><input type="color" data-ap-cor="' + k + '" value="' + esc(d.ajustes[k] || (AP.cat.temas.find((t) => t.id === d.tema) || { cores: {} }).cores[k === 'corPrincipal' ? 'principal' : 'destaque'] || '#000000') + '"><input class="campo" data-ap-corx="' + k + '" value="' + esc(d.ajustes[k] || '') + '" placeholder="do template"></span></label>').join('') + '</div></section>' +
      '<section class="card"><h3>Fotos dos produtos</h3><p class="nota">O cliente põe as fotos no cardápio da gestão. Aqui se escolhe como elas aparecem no site.</p><div class="ap-fotos">' +
      [['detalhe', 'Só no detalhe', 'O cardápio continua desenhado. Quem tem foto ganha o selo "foto", e ela abre no detalhe, com a moldura do template. Recomendado.'],
        ['cartao', 'No cartão do cardápio', 'A foto aparece no lugar do desenho, com a moldura do template. Só a pedido do cliente.'],
        ['desligado', 'Não mostrar', 'As fotos ficam guardadas, mas o site mostra só os desenhos.']].map(([v, n, dica]) => '<label class="ap-foto-op"><input type="radio" name="apFotos" data-ap-fotos value="' + v + '"' + (d.fotos === v ? ' checked' : '') + '><span><b>' + n + '</b><small>' + dica + '</small></span></label>').join('') + '</div></section>' +
      '<section class="card"><h3>Seções</h3><p class="nota">Ligue, desligue, mude a ordem e edite os textos. Vazio = o texto padrão (aparece em cinza).</p><div class="ap-secoes">' +
      secs.map((s, i) => {
        const def = secDef(s.id);
        const aberta = AP.aberta === s.id;
        const movel = !def.fixa;
        return '<div class="ap-sec' + (aberta ? ' aberta' : '') + (s.ligada === false ? ' desligada' : '') + '"><div class="ap-sec-topo">' +
          (def.obrigatoria ? '<span class="ap-sw fixo" title="Sempre ligada">●</span>' : '<label class="cd-sw ap-sw"><input type="checkbox" data-ap-liga="' + s.id + '"' + (s.ligada !== false ? ' checked' : '') + '><span aria-hidden="true"></span></label>') +
          '<button type="button" class="ap-sec-nome" data-ap-abre="' + s.id + '">' + esc(def.nome || s.id) + (def.extra ? ' <span class="st">extra</span>' : '') + '</button>' +
          (movel ? '<button type="button" class="btn sm quadrado" data-ap-move="' + i + '" data-d="-1" aria-label="Subir"' + (i <= 1 ? ' disabled' : '') + '>↑</button><button type="button" class="btn sm quadrado" data-ap-move="' + i + '" data-d="1" aria-label="Descer"' + (i >= secs.length - 2 ? ' disabled' : '') + '>↓</button>' : '') + '</div>' +
          (aberta ? '<div class="ap-sec-corpo">' + (def.variantes ? fld('Variante', '<select class="campo" data-ap-var="' + s.id + '">' + def.variantes.map(([v, n]) => '<option value="' + v + '"' + ((s.variante || 'ilustracao') === v ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>') : '') + (def.campos || []).map((c) => campoHtml(s.id, c, s.textos[c.k])).join('') + '</div>' : '') + '</div>';
      }).join('') + '</div></section>' +
      '<section class="card"><h3>Google e compartilhamento</h3><p class="nota">Como o site aparece no Google e quando alguém manda o link no WhatsApp.</p>' +
      fld('Título', '<input class="campo" data-ap-seo="titulo" maxlength="70" placeholder="' + esc(AP.marca.nome || AP.emp.nome) + '" value="' + esc(d.seo.titulo || '') + '">') +
      fld('Descrição', '<textarea class="campo" data-ap-seo="descricao" maxlength="170" placeholder="Ex.: Pizzas artesanais no forno a lenha. Peça pelo site e receba em casa.">' + esc(d.seo.descricao || '') + '</textarea>') +
      '<div class="fld"><span>Imagem de compartilhamento</span><div class="ap-fotos">' + (d.seo.imagem ? '<span class="ap-foto"><img src="' + esc(fotoUrl(d.seo.imagem)) + '" alt=""><button type="button" class="link perigo" data-ap-seo-tira="1">tirar</button></span>' : '') + '<label class="btn sm">Enviar imagem<input type="file" accept="image/*" data-ap-seo-foto="1" hidden></label></div></div></section>' +
      '<section class="card ap-publicar"><h3>Publicar</h3><p class="nota">Só com pedido do cliente por email. A referência fica no registro.</p>' +
      fld('Referência do pedido', '<input class="campo" id="apPedido" maxlength="200" placeholder="ex.: email de 28/11 da Maria">') +
      '<div class="linha-form"><button type="button" class="btn prim" id="apPublicar"' + (AP.sujo ? '' : ' disabled') + '>Publicar no site</button><button type="button" class="btn" id="apDescartar">Descartar alterações</button></div></section>';
    ligaPainel();
  }
  function ligaPainel() {
    const p = $('#apPainel');
    const caminho = (nome) => { const [, sid, k] = nome.split(':'); return [AP.dados.secoes.find((s) => s.id === sid), k]; };
    p.onclick = async (ev) => {
      const t = ev.target.closest('button'); if (!t) return;
      const d = AP.dados;
      if (t.dataset.apFam) { AP.familia = t.dataset.apFam; desenhaPainel(); return; }
      // site nunca publicado: a cor herdada da marca não segue para outro template (só o ajuste feito aqui)
      if (t.dataset.tema) { if (!AP.versao && !AP.mexeuCor) d.ajustes = { corPrincipal: '', corDestaque: '' }; d.tema = t.dataset.tema; desenhaPainel(); marcaSujo(); return; }
      if (t.dataset.apAbre) { AP.aberta = AP.aberta === t.dataset.apAbre ? '' : t.dataset.apAbre; desenhaPainel(); return; }
      if (t.dataset.apMove) { const i = +t.dataset.apMove, j = i + +t.dataset.d; const a = d.secoes; if (j < 1 || j >= a.length - 1) return; [a[i], a[j]] = [a[j], a[i]]; desenhaPainel(); marcaSujo(); return; }
      if (t.dataset.apTira) { const [s, k] = caminho(t.dataset.apTira); if (t.dataset.i != null) s.textos[k].splice(+t.dataset.i, 1); else delete s.textos[k]; desenhaPainel(); marcaSujo(); return; }
      if (t.dataset.apItemTira) { const [s, k] = caminho(t.dataset.apItemTira); s.textos[k].splice(+t.dataset.i, 1); desenhaPainel(); marcaSujo(); return; }
      if (t.dataset.apItemMais) { const [s, k] = caminho(t.dataset.apItemMais); s.textos[k] = (s.textos[k] || []).concat([{ [t.dataset.a]: '', [t.dataset.b]: '' }]); desenhaPainel(); return; }
      if (t.dataset.apSeoTira) { delete d.seo.imagem; desenhaPainel(); marcaSujo(); return; }
      if (t.id === 'apDescartar') { if (!AP.sujo || confirm('Descartar as alterações que ainda não foram publicadas?')) { AP.dados = JSON.parse(AP.base); desenhaPainel(); marcaSujo(); } return; }
      if (t.id === 'apPublicar') {
        const pedido = $('#apPedido').value.trim();
        if (!pedido) { toast('Informe a referência do pedido do cliente.'); $('#apPedido').focus(); return; }
        t.disabled = true; t.textContent = 'Publicando…';
        try { const r = await api('PUT', '/api/portal/empresas/' + AP.emp.id + '/site', { dados: AP.dados, versao: AP.versao, pedido }); toast('Publicado: o site já está com a versão ' + r.versao + '.'); abaAparencia($('#empAba'), AP.emp); }
        catch (er) { toast(er.message); t.disabled = false; t.textContent = 'Publicar no site'; }
      }
    };
    p.oninput = (ev) => {
      const t = ev.target, d = AP.dados;
      if (t.dataset.ap) { const [s, k] = caminho(t.dataset.ap); if (t.value) s.textos[k] = t.value; else delete s.textos[k]; marcaSujo(); }
      else if (t.dataset.apLista) { const [s, k] = caminho(t.dataset.apLista); s.textos[k][+t.dataset.i][t.dataset.k] = t.value; marcaSujo(); }
      else if (t.dataset.apSeo) { if (t.value) d.seo[t.dataset.apSeo] = t.value; else delete d.seo[t.dataset.apSeo]; marcaSujo(); }
      else if (t.dataset.apFotos !== undefined && t.checked) { d.fotos = t.value; marcaSujo(); }
      else if (t.dataset.apCor) { AP.mexeuCor = true; d.ajustes[t.dataset.apCor] = t.value; const x = $('[data-ap-corx="' + t.dataset.apCor + '"]'); if (x) x.value = t.value; marcaSujo(); }
      else if (t.dataset.apCorx) { AP.mexeuCor = true; const v = t.value.trim(); if (!v) { d.ajustes[t.dataset.apCorx] = ''; marcaSujo(); } else if (/^#[0-9a-f]{6}$/i.test(v)) { d.ajustes[t.dataset.apCorx] = v; marcaSujo(); } }
    };
    p.onchange = async (ev) => {
      const t = ev.target, d = AP.dados;
      if (t.dataset.apLiga) { const s = d.secoes.find((x) => x.id === t.dataset.apLiga); s.ligada = t.checked; desenhaPainel(); marcaSujo(); return; }
      if (t.dataset.apVar) { d.secoes.find((x) => x.id === t.dataset.apVar).variante = t.value; marcaSujo(); return; }
      const arq = t.files && t.files[0];
      if (!arq) return;
      try {
        const url = await enviaFoto(arq);
        if (t.dataset.apSeoFoto) d.seo.imagem = url;
        else { const [s, k] = caminho(t.dataset.apFoto); if (t.dataset.mais) s.textos[k] = (s.textos[k] || []).concat([url]); else s.textos[k] = url; }
        desenhaPainel(); marcaSujo(); toast('Imagem pronta.');
      } catch (er) { toast(er.message); }
    };
  }

  /* ---------------- faturas (tabela reaproveitada) ---------------- */
  function tabelaFaturas(l) {
    if (!l.length) return '<p class="vazio">Nenhuma fatura.</p>';
    const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    return '<div class="tab-wrap"><table class="tab"><thead><tr><th>Descrição</th><th class="n">Valor</th><th>Vencimento</th><th>Situação</th><th></th></tr></thead><tbody>' +
      l.map((f) => {
        const venc = String(f.vencimento).slice(0, 10), atraso = f.situacao === 'aberta' && venc < hoje;
        // linhas da fatura (plano + módulos adicionais), quando a fatura as traz
        const itens = Array.isArray(f.itens) && f.itens.length ? '<ul class="pt-itens">' + f.itens.map((x) => '<li><span>' + esc((x.tipo === 'plano' ? 'Plano ' : '') + (x.nome || x.codigo || '')) + (x.loja ? ' · ' + esc(x.loja) : '') + '</span><b>' + brl(x.valor) + '</b></li>').join('') + '</ul>' : '';
        return '<tr' + (f.situacao === 'cancelada' ? ' class="canc"' : '') + '><td>' + esc(f.descricao) + itens + (f.empresa_nome || f.grupo_nome ? '<br><small>' + esc(f.grupo_nome ? 'Grupo ' + f.grupo_nome : f.empresa_nome) + '</small>' : '') + '</td><td class="n">' + brl(f.valor) + '</td><td>' + dataBR(venc) + (atraso ? ' <span class="st st-novo">atrasada</span>' : '') + '</td>' +
          '<td>' + chipSit(f.situacao) + (f.pago_em ? '<br><small>' + quando(f.pago_em) + ' · ' + esc(f.forma) + '</small>' : '') + '</td><td class="acoes">' +
          (f.situacao === 'aberta' ? '<button class="btn sm" data-fat-link="' + f.id + '">Link de pagamento</button>' + (admin() ? ' <button class="btn sm prim" data-fat-pagar="' + f.id + '">Dar baixa</button> <button class="btn sm perigo" data-fat-cancelar="' + f.id + '">Cancelar</button>' : '') : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function ligaFaturas(box, depois) {
    box.addEventListener('click', async (ev) => {
      const t = ev.target.closest('button'); if (!t) return;
      try {
        if (t.dataset.fatLink) { t.disabled = true; const r = await api('POST', '/api/portal/faturas/' + t.dataset.fatLink + '/link'); if (r.link) abreGaveta('Link de pagamento', '<p>Mande ao cliente (Pix, boleto ou cartão pelo Mercado Pago):</p>' + copiavel(r.link) + '<a class="btn prim" href="' + esc(r.link) + '" target="_blank" rel="noopener">Abrir</a>'); else toast('Mercado Pago desligado: ligue em Cobrança para gerar o link.'); t.disabled = false; }
        else if (t.dataset.fatPagar) { const forma = prompt('Como foi pago? (ex.: Pix, transferência, dinheiro)', 'Pix'); if (forma === null) return; await api('POST', '/api/portal/faturas/' + t.dataset.fatPagar + '/pagar', { forma }); toast('Baixa feita. Se a empresa estava suspensa por falta de pagamento, ela voltou ao ar.'); depois(); }
        else if (t.dataset.fatCancelar) { const motivo = prompt('Motivo do cancelamento da fatura:', ''); if (motivo === null) return; await api('POST', '/api/portal/faturas/' + t.dataset.fatCancelar + '/cancelar', { motivo }); toast('Fatura cancelada.'); depois(); }
      } catch (er) { toast(er.message); t.disabled = false; }
    });
  }
  const NOME_ACAO = { login: 'Entrou no portal', migracao: 'Migração para o SaaS', 'empresa.criada': 'Empresa criada', 'empresa.editada': 'Dados alterados', 'empresa.suspensa': 'Suspensa', 'empresa.ativa': 'Reativada', 'empresa.cancelada': 'Cancelada', 'empresa.tipo': 'Tipo de cozinha trocado', 'site.publicado': 'Aparência publicada', 'site.restaurado': 'Aparência: volta de versão', 'empresa.entrou': 'Entrou na gestão', 'dominio.adicionado': 'Domínio adicionado', 'dominio.removido': 'Domínio removido', 'dominio.principal': 'Domínio principal', 'fatura.emitida': 'Fatura emitida', 'fatura.paga': 'Fatura paga', 'fatura.cancelada': 'Fatura cancelada', 'fatura.avulsa': 'Cobrança avulsa', 'plano.criado': 'Plano criado', 'plano.editado': 'Plano alterado', 'grupo.criado': 'Grupo criado', 'grupo.editado': 'Grupo alterado', 'grupo.usuario': 'Acesso de grupo criado', 'operador.criado': 'Operador criado', 'operador.editado': 'Operador alterado', 'operador.senha': 'Senha de operador gerada', 'cobranca.config': 'Ajustes de cobrança', 'cobranca.rodada': 'Cobrança rodada à mão', 'adicional.pedido': 'Módulo pedido pela loja', 'adicional.teste': 'Módulo em teste', 'adicional.ativar': 'Módulo ativado', 'adicional.faixa': 'Módulo: faixa trocada', 'adicional.desligar': 'Módulo desligado', 'adicional.fim-teste': 'Teste do módulo acabou', 'adicional.editado': 'Catálogo de módulos alterado' };
  const tabelaRegistro = (l) => (l.length ? '<div class="tab-wrap"><table class="tab"><thead><tr><th>Quando</th><th>Quem</th><th>O quê</th><th>Detalhe</th></tr></thead><tbody>' + l.map((r) => '<tr><td>' + quando(r.em) + '</td><td>' + esc(r.quem) + '</td><td>' + esc(NOME_ACAO[r.acao] || r.acao) + (r.empresa_nome ? '<br><small>' + esc(r.empresa_nome) + '</small>' : '') + '</td><td><small>' + esc(Object.keys(r.detalhe || {}).length ? JSON.stringify(r.detalhe).slice(0, 160) : '') + '</small></td></tr>').join('') + '</tbody></table></div>' : '<p class="vazio">Nada registrado.</p>');

  /* ---------------- grupos ---------------- */
  PAG.grupos = async () => {
    await recarregaListas();
    const c = $('#conteudo');
    c.innerHTML = '<div class="barra"><p class="nota" style="flex:1">Grupos juntam lojas de um mesmo dono: uma fatura só (no plano Rede, o preço é por loja) e um painel com todas as lojas, de onde o dono abre a gestão de cada uma.</p>' + (admin() ? '<button class="btn prim" id="gNovo">+ Novo grupo</button>' : '') + '</div>' +
      (S.grupos.length ? S.grupos.map((g) => '<section class="card"><div class="card-topo"><div><h3>' + esc(g.nome) + '</h3><p>' + esc(g.plano_nome ? 'Plano ' + g.plano_nome + (+g.preco ? ' · ' + brl(g.preco) + (g.por_loja ? ' por loja' : '') : '') : 'sem plano') + ' · vence dia ' + g.dia_vencimento + (g.responsavel ? ' · ' + esc(g.responsavel) : '') + '</p></div>' + (admin() ? '<button class="btn sm" data-g-editar="' + g.id + '">Editar</button>' : '') + '</div>' +
        '<div><b>Lojas:</b> ' + (g.empresas.length ? g.empresas.map((e) => '<a class="chip" href="#/empresas/' + e.id + '">' + esc(e.nome) + '</a>').join(' ') : '<span class="vazio">nenhuma</span>') + '</div>' +
        '<div><b>Acessos ao painel do grupo:</b> ' + (g.usuarios.length ? g.usuarios.map((u) => '<span class="chip estatico">' + esc(u.nome) + ' (' + esc(u.login) + ')' + (admin() ? ' <button class="link" data-u-senha="' + u.id + '">nova senha</button> <button class="link perigo" data-u-remover="' + u.id + '">remover</button>' : '') + '</span>').join(' ') : '<span class="vazio">nenhum</span>') + '</div>' +
        (admin() ? '<form class="linha-form" data-g-usuario="' + g.id + '">' + inp('login', '', 'placeholder="email ou login do dono" required') + inp('nome', '', 'placeholder="nome"') + '<button class="btn sm" type="submit">Criar acesso</button></form>' : '') + '</section>').join('') : '<p class="vazio grande">Nenhum grupo ainda.</p>');
    const gn = $('#gNovo'); if (gn) gn.addEventListener('click', () => formGrupo(null));
    c.addEventListener('click', async (ev) => {
      const t = ev.target.closest('[data-g-editar],[data-u-senha],[data-u-remover]'); if (!t) return;
      try {
        if (t.dataset.gEditar) formGrupo(S.grupos.find((g) => g.id === +t.dataset.gEditar));
        else if (t.dataset.uSenha) { const r = await api('POST', '/api/portal/usuarios-grupo/' + t.dataset.uSenha + '/senha'); abreGaveta('Senha nova', '<p>Senha provisória (aparece só agora):</p>' + copiavel(r.senha)); }
        else if (confirm('Remover este acesso ao painel do grupo?')) { await api('DELETE', '/api/portal/usuarios-grupo/' + t.dataset.uRemover); PAG.grupos(); }
      } catch (er) { toast(er.message); }
    });
    $$('[data-g-usuario]').forEach((f) => f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try { const r = await api('POST', '/api/portal/grupos/' + f.dataset.gUsuario + '/usuarios', formDe(f)); abreGaveta('Acesso criado', '<p>Passe ao dono do grupo. <b>A senha aparece só agora</b>.</p><dl class="pt-dl"><dt>Painel</dt><dd>' + copiavel(r.painel) + '</dd><dt>Usuário</dt><dd>' + copiavel(r.login) + '</dd><dt>Senha provisória</dt><dd>' + copiavel(r.senha) + '</dd></dl>'); PAG.grupos(); } catch (er) { toast(er.message); }
    }));
  };
  function formGrupo(g) {
    const lojas = S.empresas.filter((e) => e.situacao !== 'cancelada');
    const gaveta = abreGaveta(g ? 'Editar grupo' : 'Novo grupo', '<form id="fGrupo" class="pilha">' + fld('Nome do grupo', inp('nome', g && g.nome, 'required')) + fld('Plano', sel('planoId', g ? g.plano_id || '' : (S.planos.find((p) => p.codigo === 'rede') || {}).id || '', opPlanos())) +
      fld('Responsável', inp('responsavel', g && g.responsavel)) + fld('Email (faturas)', inp('email', g && g.email, 'type="email"')) + fld('Telefone', inp('telefone', g && g.telefone)) + fld('CPF ou CNPJ', inp('documento', g && g.documento)) + fld('Dia do vencimento', inp('diaVencimento', g ? g.dia_vencimento : 10, 'type="number" min="1" max="28"')) +
      '<fieldset class="pt-lojas"><legend>Lojas do grupo</legend>' + lojas.map((e) => '<label class="check"><input type="checkbox" name="lojas" value="' + e.id + '"' + (g ? (g.empresas.some((x) => x.id === e.id) ? ' checked' : '') : '') + (e.grupoId && (!g || e.grupoId !== g.id) ? ' data-outro="1"' : '') + '> ' + esc(e.nome) + (e.grupoId && (!g || e.grupoId !== g.id) ? ' <small>(sai de outro grupo)</small>' : '') + '</label>').join('') + '</fieldset>' +
      '<p class="nota">As lojas do grupo deixam de ter fatura própria: entram na fatura do grupo.</p><button class="btn prim" type="submit">Salvar</button></form>');
    $('#fGrupo', gaveta).addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const f = ev.target, b = formDe(f);
      b.empresas = $$('input[name=lojas]:checked', f).map((x) => +x.value);
      try { await api(g ? 'PATCH' : 'POST', '/api/portal/grupos' + (g ? '/' + g.id : ''), b); fechaGaveta(); toast('Grupo salvo.'); PAG.grupos(); } catch (er) { toast(er.message); }
    });
  }

  /* ---------------- planos ---------------- */
  PAG.planos = async () => {
    const { planos } = await api('GET', '/api/portal/planos');
    const c = $('#conteudo');
    const card = (p) => '<form class="card" data-plano="' + p.id + '"><div class="card-topo"><h3>' + esc(p.nome) + '</h3><small>em uso: ' + p.empresas + ' empresa(s) · ' + p.grupos + ' grupo(s)</small></div><div class="fld-duplo">' + fld('Nome', inp('nome', p.nome)) + fld('Preço mensal (R$)', inp('preco', p.preco, 'type="number" min="0" step="0.01"')) + '</div>' +
      fld('Descrição', inp('descricao', p.descricao)) + '<div class="linha-form"><label class="check"><input type="checkbox" name="porLoja"' + (p.por_loja ? ' checked' : '') + '> Preço por loja (grupos)</label><label class="check"><input type="checkbox" name="ativo"' + (p.ativo ? ' checked' : '') + '> Disponível</label></div>' +
      '<fieldset class="pt-lojas"><legend>Recursos</legend><p class="nota pt-vale">Valem de verdade: a loja não cadastra entregadores acima do limite, o app do entregador e o domínio próprio só funcionam se marcados, e o painel do grupo só abre para grupos neste plano. Loja em grupo usa o plano do grupo.</p><label class="check"><input type="checkbox" name="appEntregador"' + (p.recursos.appEntregador ? ' checked' : '') + '> App do entregador com mapa ao vivo</label><label class="check"><input type="checkbox" name="dominioProprio"' + (p.recursos.dominioProprio ? ' checked' : '') + '> Domínio próprio</label><label class="check"><input type="checkbox" name="grupo"' + (p.recursos.grupo ? ' checked' : '') + '> Painel de grupo</label>' + fld('Entregadores no máximo', inp('maxEntregadores', p.recursos.maxEntregadores || 0, 'type="number" min="0" max="999" style="width:120px"')) + '</fieldset>' +
      (admin() ? '<div class="linha-form"><button class="btn prim" type="submit">Salvar</button></div>' : '') + '</form>';
    c.innerHTML = '<p class="nota">Os preços valem para as faturas seguintes (as já emitidas não mudam). Plano com preço R$ 0 não gera fatura.</p><div class="ajustes">' + planos.map(card).join('') + '</div>' + (admin() ? '<div><button class="btn" id="plNovo">+ Novo plano</button></div>' : '');
    if (!admin()) $$('#conteudo input').forEach((x) => { x.disabled = true; });
    $$('[data-plano]').forEach((f) => f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const b = formDe(f);
      try { await api('PATCH', '/api/portal/planos/' + f.dataset.plano, { nome: b.nome, preco: b.preco, descricao: b.descricao, porLoja: f.porLoja.checked, ativo: f.ativo.checked, recursos: { appEntregador: f.appEntregador.checked, dominioProprio: f.dominioProprio.checked, grupo: f.grupo.checked, maxEntregadores: b.maxEntregadores } }); toast('Plano salvo.'); S.planos = null; }
      catch (er) { toast(er.message); }
    }));
    const pn = $('#plNovo'); if (pn) pn.addEventListener('click', async () => { const nome = prompt('Nome do plano novo:'); if (!nome) return; try { await api('POST', '/api/portal/planos', { nome, preco: 0 }); PAG.planos(); } catch (er) { toast(er.message); } });
  };

  /* ---------------- módulos adicionais: catálogo, pedidos de ativação e quem usa ---------------- */
  PAG.adicionais = async () => {
    const j = await api('GET', '/api/portal/adicionais');
    const cat = j.adicionais; S.adicionais = cat;
    const nomeAd = (cod) => (cat.find((a) => a.codigo === cod) || { nome: cod }).nome;
    const adDe = (cod) => cat.find((a) => a.codigo === cod) || {};
    const c = $('#conteudo');
    // 1) pedidos esperando decisão: o lojista pediu (com ou sem teste) e o portal ainda não ativou nem recusou
    const pedidos = j.empresas.filter((x) => x.pedidoEm && (x.situacao === 'pedido' || x.situacao === 'teste' || (x.situacao === 'ativo' && x.faixaPedida != null))).sort((a, b) => String(b.pedidoEm).localeCompare(String(a.pedidoEm)));
    const blocoPedidos = '<section class="card"><div class="card-topo"><div><h3>Pedidos de ativação ' + (pedidos.length ? '<span class="st st-novo">' + pedidos.length + '</span>' : '') + '</h3><p>O lojista pede pela gestão. Na primeira vez já ganha o teste grátis; o pedido fica aqui até alguém ativar ou recusar.</p></div></div>' +
      (pedidos.length ? '<div class="tab-wrap"><table class="tab"><thead><tr><th>Empresa</th><th>Módulo</th><th>Quando</th><th>Situação</th><th>Observação</th>' + (admin() ? '<th></th>' : '') + '</tr></thead><tbody>' +
        pedidos.map((x) => { const ad = adDe(x.codigo); return '<tr><td><a class="link forte" href="#/empresas/' + x.empresaId + '">' + esc(x.empresa) + '</a><br><small>' + esc(NOME_TIPO[x.tipo] || x.tipo) + '</small></td><td>' + esc(ad.nome || x.codigo) + ((ad.faixas || []).length ? '<br><small>' + (x.faixaPedida != null ? 'ampliar: ' + esc(rotuloFaixa(ad, x.faixa)) + ' → <b>' + esc(rotuloFaixa(ad, x.faixaPedida)) + '</b> · ' + precoTxt(precoAd(ad, x.faixaPedida)) : esc(rotuloFaixa(ad, x.faixa)) + ' · ' + precoTxt(precoAd(ad, x.faixa))) + '</small>' : '') + '</td><td>' + quando(x.pedidoEm) + (x.pedidoPor ? '<br><small>' + esc(x.pedidoPor) + '</small>' : '') + '</td><td>' + chipAd(x) + '</td><td>' + (x.pedidoObs ? esc(x.pedidoObs) : '<small>—</small>') + '</td>' +
          (admin() ? '<td class="acoes"><button class="btn sm" data-pd="teste" data-e="' + x.empresaId + '" data-ad="' + x.codigo + '">' + (x.situacao === 'teste' ? 'Mais dias' : 'Dar teste') + '</button> <button class="btn sm prim" data-pd="ativar" data-e="' + x.empresaId + '" data-ad="' + x.codigo + '">' + (x.situacao === 'ativo' ? 'Ampliar' : 'Ativar') + '</button> ' + (x.situacao === 'ativo' ? '' : '<button class="btn sm perigo" data-pd="desligar" data-e="' + x.empresaId + '" data-ad="' + x.codigo + '">Recusar</button>') + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table></div>'
        : '<p class="vazio">Nenhum pedido esperando.</p>') + '</section>';
    // 2) catálogo: um cartão por módulo
    const linhaFaixa = (f) => '<tr data-faixa><td><input class="campo" type="number" min="0" max="9999" name="fMesas" value="' + (+f.mesas || 0) + '" style="width:110px"></td><td><input class="campo" type="number" min="0" step="0.01" name="fPreco" value="' + (+f.preco || 0) + '" style="width:130px"></td><td><button type="button" class="link perigo" data-faixa-tira>tirar</button></td></tr>';
    const card = (ad) => '<form class="card" data-ad-form="' + ad.codigo + '"><div class="card-topo"><h3>' + esc(ad.nome) + ' ' + (ad.ativo ? '<span class="st st-saiu">no catálogo</span>' : '<span class="st">fora do catálogo</span>') + '</h3><small>' + j.empresas.filter((x) => x.codigo === ad.codigo && x.ligado).length + ' empresa(s) usando</small></div>' +
      '<p class="nota">Para ' + (ad.tipos || []).map((t) => PLURAL_TIPO[t] || t).join(', ').replace(/, ([^,]*)$/, ' e $1') + (ad.requer ? ' · exige o ' + esc(nomeAd(ad.requer)) : '') + '.</p>' +
      '<div class="fld-duplo">' + fld('Nome', inp('nome', ad.nome, 'maxlength="40" required')) + fld('Dias de teste grátis', inp('testeDias', ad.testeDias, 'type="number" min="0" max="120"')) + '</div>' +
      fld('Descrição (aparece para o lojista)', '<textarea class="campo" name="descricao" maxlength="400" rows="3">' + esc(ad.descricao) + '</textarea>') +
      ((ad.faixas || []).length || ad.codigo === 'salao'
        ? '<div class="fld"><span>Preço por faixa de mesas (por mês)</span><div class="tab-wrap"><table class="tab"><thead><tr><th>Mesas até</th><th>Preço (R$)</th><th></th></tr></thead><tbody data-faixas>' + (ad.faixas || []).map(linhaFaixa).join('') + '</tbody></table></div><small class="fld-nota">Mesas 0 = sem limite (fica por último). A faixa de cada loja é a posição na lista: mudar o tamanho de uma faixa muda o limite de quem está nela.</small>' + (admin() ? '<div><button type="button" class="btn sm" data-faixa-mais>+ Faixa</button></div>' : '') + '</div>'
        : fld('Preço fixo por mês (R$)', inp('preco', ad.preco, 'type="number" min="0" step="0.01"'), 'R$ 0 = não entra na fatura')) +
      '<label class="check"><input type="checkbox" name="ativo"' + (ad.ativo ? ' checked' : '') + '> No catálogo (o lojista vê e pode pedir)</label>' +
      (admin() ? '<div class="linha-form"><button class="btn prim" type="submit">Salvar</button></div>' : '') + '</form>';
    // 3) empresas e a situação de cada módulo
    const porEmp = new Map();
    for (const x of j.empresas) { if (!porEmp.has(x.empresaId)) porEmp.set(x.empresaId, { id: x.empresaId, nome: x.empresa, tipo: x.tipo, sit: x.situacaoEmpresa, m: {} }); porEmp.get(x.empresaId).m[x.codigo] = x; }
    const celula = (x) => { if (!x) return '<small>—</small>'; const ad = adDe(x.codigo); return chipAd(x) + ((ad.faixas || []).length && x.situacao !== 'desligado' ? '<br><small>' + esc(rotuloFaixa(ad, x.faixa)) + '</small>' : '') + (x.situacao === 'ativo' && !x.ligado ? '<br><small>parado (falta requisito)</small>' : ''); };
    const blocoEmpresas = '<section class="card"><h3>Empresas com módulos</h3>' + (porEmp.size ? '<div class="tab-wrap"><table class="tab clicavel"><thead><tr><th>Empresa</th>' + cat.map((a) => '<th>' + esc(a.nome) + '</th>').join('') + '</tr></thead><tbody id="adEmp">' +
      Array.from(porEmp.values()).map((x) => '<tr class="clicavel-linha" data-ir="#/empresas/' + x.id + '" tabindex="0"><td><b>' + esc(x.nome) + '</b>' + (x.sit !== 'ativa' ? ' ' + chipSit(x.sit) : '') + '<br><small>' + esc(NOME_TIPO[x.tipo] || x.tipo) + '</small></td>' + cat.map((a) => '<td>' + celula(x.m[a.codigo]) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div><p class="nota">Para dar teste, ativar, mudar a faixa ou desligar, abra a empresa → Recursos e limites.</p>'
      : '<p class="vazio">Nenhuma empresa pediu ou usa um módulo ainda.</p>') + '</section>';
    c.innerHTML = blocoPedidos + '<div class="ajustes">' + cat.map(card).join('') + '</div>' + blocoEmpresas;
    if (!admin()) $$('#conteudo form input, #conteudo form textarea').forEach((x) => { x.disabled = true; });
    const tb = $('#adEmp');
    if (tb) { tb.addEventListener('click', (ev) => { const t = ev.target.closest('[data-ir]'); if (t) location.hash = t.dataset.ir; }); tb.addEventListener('keydown', (ev) => { const t = ev.target.closest('[data-ir]'); if (t && ev.key === 'Enter') location.hash = t.dataset.ir; }); }
    // onclick (e não addEventListener): #conteudo fica o mesmo entre as páginas, e esta página se redesenha depois de cada ação
    c.onclick = async (ev) => {
      const mais = ev.target.closest('[data-faixa-mais]');
      if (mais) { $('[data-faixas]', mais.closest('form')).insertAdjacentHTML('beforeend', linhaFaixa({ mesas: 0, preco: 0 })); return; }
      const tira = ev.target.closest('[data-faixa-tira]');
      if (tira) { tira.closest('tr').remove(); return; }
      const t = ev.target.closest('[data-pd]'); if (!t) return;
      const ad = adDe(t.dataset.ad), acao = t.dataset.pd, emp = porEmp.get(+t.dataset.e) || { nome: '' };
      const x = emp.m ? emp.m[t.dataset.ad] : null;
      const corpo = { acao };
      if (acao === 'teste') { const d = prompt('Quantos dias de teste grátis do ' + ad.nome + ' para ' + emp.nome + '?' + (x && x.situacao === 'teste' ? ' (somam ao teste atual, até ' + dataBR(x.testeAte) + ')' : ''), ad.testeDias || 30); if (d === null) return; corpo.dias = +d || ad.testeDias || 30; }
      const fx = x && x.faixaPedida != null ? x.faixaPedida : x ? x.faixa : 0; // pedido de ampliar: a faixa pedida
      if (acao === 'ativar' && !confirm((x && x.situacao === 'ativo' ? 'Ampliar' : 'Ativar') + ' o ' + ad.nome + ' em ' + emp.nome + ((ad.faixas || []).length && x ? ' (' + rotuloFaixa(ad, fx) + ')' : '') + '?\n\nPreço: ' + precoTxt(precoAd(ad, fx)) + '. A cobrança começa na fatura seguinte' + (x && x.situacao === 'teste' ? ', depois do fim do teste' : '') + '.')) return;
      if (acao === 'desligar') {
        const deps = cat.filter((a) => a.requer === ad.codigo && emp.m && emp.m[a.codigo] && emp.m[a.codigo].situacao !== 'desligado');
        if (!confirm('Recusar o ' + ad.nome + ' de ' + emp.nome + '?' + (x && x.situacao === 'teste' ? ' O teste em andamento acaba agora.' : '') + (deps.length ? '\n\nO ' + deps.map((a) => a.nome).join(' e o ') + ' depende dele e desliga junto.' : ''))) return;
      }
      t.disabled = true;
      try { await api('POST', '/api/portal/empresas/' + t.dataset.e + '/adicionais/' + t.dataset.ad, corpo); toast(ad.nome + ' · ' + emp.nome + ': ' + ({ teste: 'teste liberado', ativar: 'ativado', desligar: 'recusado' })[acao] + '.'); PAG.adicionais(); }
      catch (er) { toast(er.message); t.disabled = false; }
    };
    $$('[data-ad-form]').forEach((f) => f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const b = formDe(f), corpo = { nome: b.nome, descricao: b.descricao, testeDias: +b.testeDias || 0, ativo: f.ativo.checked };
      const tbf = $('[data-faixas]', f);
      if (tbf) corpo.faixas = $$('tr[data-faixa]', tbf).map((tr) => ({ mesas: +tr.querySelector('[name=fMesas]').value || 0, preco: +tr.querySelector('[name=fPreco]').value || 0 }));
      else corpo.preco = +b.preco || 0;
      try { await api('PATCH', '/api/portal/adicionais/' + f.dataset.adForm, corpo); toast('Módulo salvo.'); PAG.adicionais(); } catch (er) { toast(er.message); }
    }));
  };

  /* ---------------- cobrança ---------------- */
  let filtroFat = 'aberta';
  PAG.cobranca = async () => {
    const [cfg, fats, mail] = await Promise.all([api('GET', '/api/portal/cobranca'), api('GET', '/api/portal/faturas' + (filtroFat ? '?situacao=' + filtroFat : '')), admin() ? api('GET', '/api/ajustes/email').catch(() => null) : null]);
    const cb = cfg.cobranca, mp = cfg.mercadoPago;
    const c = $('#conteudo');
    c.innerHTML = '<section class="card"><div class="card-topo"><div><h3>Faturas</h3><p>Emitidas sozinhas no começo de cada mês, com vencimento no dia escolhido de cada empresa ou grupo.</p></div><div class="linha-form">' +
      sel('f', filtroFat, [['aberta', 'Abertas'], ['paga', 'Pagas'], ['cancelada', 'Canceladas'], ['', 'Todas']]).replace('name="f"', 'id="fFiltro"') + (admin() ? '<button class="btn sm" id="fAvulsa">+ Cobrança avulsa</button><button class="btn sm" id="fRodar">Rodar a cobrança agora</button>' : '') + '</div></div>' + tabelaFaturas(fats.faturas) + '</section>' +
      (admin() ? '<div class="ajustes"><form class="card" id="fCob"><h3>Prazos</h3><div class="fld-duplo">' + fld('Aviso na gestão após (dias de atraso)', inp('diasAviso', cb.diasAviso, 'type="number" min="0" max="60"')) + fld('Suspensão automática após (dias)', inp('diasSuspensao', cb.diasSuspensao, 'type="number" min="0" max="120"'), '0 = nunca suspende sozinho') +
        fld('Teste grátis de empresas novas (dias)', inp('testeDias', cb.testeDias, 'type="number" min="0" max="90"')) + fld('Dia de vencimento padrão', inp('diaVencimento', cb.diaVencimento, 'type="number" min="1" max="28"')) + '</div>' +
        fld('Email que recebe os pedidos de ativação', inp('emailAvisos', cb.emailAvisos || '', 'type="email" maxlength="120" placeholder="suporte@seudominio.com.br"'), 'Quando um lojista clica em "Quero ativar" (Salão, Rodízio), o aviso vai para este email. Vazio = sem aviso (o pedido aparece só em Adicionais).') + '<div class="linha-form"><button class="btn prim" type="submit">Salvar prazos</button></div></form>' +
        '<form class="card" id="fMp"><h3>Mercado Pago ' + (mp.ativo ? '<span class="st st-saiu">ligado' + (mp.teste ? ' (teste)' : '') + '</span>' : '<span class="st">desligado</span>') + '</h3><p class="nota">Cada fatura ganha um link de pagamento (Pix, boleto ou cartão). Quando o pagamento é aprovado, a baixa é automática e a empresa suspensa volta ao ar.</p>' +
        '<ol class="nota"><li>No Mercado Pago, abra <b>Suas integrações</b> → crie uma aplicação → <b>Credenciais de produção</b> e copie o <b>Access Token</b>.</li><li>Em <b>Webhooks</b>, cadastre a URL abaixo com o evento <b>Pagamentos</b> e copie a <b>assinatura secreta</b>.</li></ol>' +
        fld('URL do webhook', copiavel(mp.webhook)) + fld('Access Token', inp('token', '', 'type="password" autocomplete="off" placeholder="' + (mp.temToken ? 'já salvo (deixe vazio para manter)' : 'APP_USR-…') + '"')) + fld('Assinatura secreta do webhook', inp('segredo', '', 'type="password" autocomplete="off" placeholder="' + (mp.temSegredo ? 'já salva (deixe vazio para manter)' : 'opcional, recomendado') + '"')) +
        '<label class="check"><input type="checkbox" name="ativo"' + (mp.ativo ? ' checked' : '') + '> Ligado</label><div class="linha-form"><button class="btn prim" type="submit">Salvar</button></div>' + (mp.atualizadoEm ? '<p class="nota">Alterado ' + quando(mp.atualizadoEm) + ' por ' + esc(mp.atualizadoPor || '') + '</p>' : '') + '</form>' +
        '<form class="card" id="fMail"><h3>Email do ' + esc(S.produto) + '</h3><p class="nota">Por onde saem os emails de fatura, atraso e suspensão. Hoje: <b>' + esc(mail ? (mail.efetivo.tipo === 'teste' ? 'caixa de teste' : mail.efetivo.via || mail.efetivo.tipo) : '—') + '</b>' + (mail && mail.efetivo.erro ? ' · <span class="erro">' + esc(mail.efetivo.erro) + '</span>' : '') + '.</p>' +
        '<div class="fld-duplo">' + fld('Servidor SMTP', inp('host', mail && mail.config ? mail.config.host : '', 'placeholder="smtp-relay.brevo.com"')) + fld('Porta', inp('porta', mail && mail.config ? mail.config.porta : 587, 'type="number"')) + fld('Segurança', sel('seguranca', mail && mail.config ? mail.config.seguranca : 'starttls', [['starttls', 'STARTTLS (587)'], ['ssl', 'SSL (465)'], ['nenhuma', 'Nenhuma']])) +
        fld('Usuário', inp('usuario', mail && mail.config ? mail.config.usuario : '', 'autocomplete="off"')) + fld('Senha', inp('senha', '', 'type="password" autocomplete="off" placeholder="' + (mail && mail.config && mail.config.temSenha ? 'já salva' : '') + '"')) + fld('Remetente (email)', inp('deEmail', mail && mail.config ? mail.config.deEmail : '', 'type="email"')) + '</div>' +
        '<div class="linha-form"><button class="btn prim" type="submit">Conferir e salvar</button></div></form></div>' : '');
    $('#fFiltro').addEventListener('change', (e) => { filtroFat = e.target.value; PAG.cobranca(); });
    ligaFaturas(c, () => PAG.cobranca());
    if (!admin()) return;
    $('#fRodar').addEventListener('click', async (e) => { e.target.disabled = true; try { await api('POST', '/api/portal/cobranca/rodar'); toast('Cobrança conferida: faturas do mês, avisos e suspensões.'); PAG.cobranca(); } catch (er) { toast(er.message); e.target.disabled = false; } });
    $('#fAvulsa').addEventListener('click', async () => {
      await recarregaListas();
      const g = abreGaveta('Cobrança avulsa', '<form id="fAv" class="pilha">' + fld('Cliente', '<select class="campo" name="alvo">' + S.empresas.map((e) => '<option value="e' + e.id + '">' + esc(e.nome) + '</option>').join('') + S.grupos.map((x) => '<option value="g' + x.id + '">Grupo ' + esc(x.nome) + '</option>').join('') + '</select>') +
        fld('Descrição', inp('descricao', 'Implantação', 'required')) + fld('Valor (R$)', inp('valor', '', 'type="number" min="0.01" step="0.01" required')) + fld('Vencimento', inp('vencimento', new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10), 'type="date" required')) + '<button class="btn prim" type="submit">Emitir</button></form>');
      $('#fAv', g).addEventListener('submit', async (ev) => { ev.preventDefault(); const b = formDe(ev.target); const a = b.alvo; try { await api('POST', '/api/portal/faturas', { empresaId: a[0] === 'e' ? a.slice(1) : null, grupoId: a[0] === 'g' ? a.slice(1) : null, descricao: b.descricao, valor: b.valor, vencimento: b.vencimento }); fechaGaveta(); toast('Fatura emitida.'); PAG.cobranca(); } catch (er) { toast(er.message); } });
    });
    $('#fCob').addEventListener('submit', async (ev) => { ev.preventDefault(); try { await api('PUT', '/api/portal/cobranca', formDe(ev.target)); toast('Prazos salvos.'); } catch (er) { toast(er.message); } });
    $('#fMp').addEventListener('submit', async (ev) => {
      ev.preventDefault(); const f = ev.target;
      const mpb = { ativo: f.ativo.checked }; if (f.token.value.trim()) mpb.token = f.token.value.trim(); if (f.segredo.value.trim()) mpb.segredo = f.segredo.value.trim();
      try { await api('PUT', '/api/portal/cobranca', Object.assign(formDe($('#fCob')), { mercadoPago: mpb })); toast('Mercado Pago salvo.'); PAG.cobranca(); } catch (er) { toast(er.message); }
    });
    $('#fMail').addEventListener('submit', async (ev) => {
      ev.preventDefault(); const b = formDe(ev.target), bt = ev.target.querySelector('button'); bt.disabled = true;
      try { await api('PUT', '/api/ajustes/email', Object.assign({ provedor: 'outro', ativo: true }, b, { porta: +b.porta })); toast('Email conferido e salvo.'); PAG.cobranca(); } catch (er) { toast(er.message); bt.disabled = false; }
    });
  };

  /* ---------------- vitrine: página do produto e demonstração ao vivo (só administradores) ---------------- */
  PAG.vitrine = async () => {
    const c = $('#conteudo');
    if (!admin()) { c.innerHTML = '<div class="alerta">Só administradores.</div>'; return; }
    const j = await api('GET', '/api/portal/vitrine');
    const cf = j.config;
    const opc = (lista) => [['', 'Nenhuma']].concat(lista.map((e) => [e.id, e.nome + ' (' + e.slug + ')']));
    const est = (tipo) => {
      const s = j.estado[tipo];
      if (!s) return '<span class="st">fora da vitrine</span>';
      if (s.erro) return '<span class="st st-novo">' + esc(s.erro) + '</span>';
      return (s.real ? '<span class="st st-cancelado">tem pedido de verdade: simulador parado</span>' : '<span class="st st-saiu">no ar</span>') + ' <small>' + s.historico + ' pedidos no histórico · hoje, ' + s.hoje + ' simulados (' + s.andando + ' andando)</small><br>' +
        '<a class="link" href="' + esc(s.site) + '/_vitrine" target="_blank" rel="noopener">Site</a> · <a class="link" href="' + esc(s.site) + '/_demo" target="_blank" rel="noopener">Gestão de demonstração</a>';
    };
    c.innerHTML = '<div class="ajustes"><form class="card" id="fVit"><div class="card-topo"><div><h3>Página do produto</h3><p>O que aparece em ' + esc(j.paginaProduto.replace(/^https?:\/\//, '').replace(/\/$/, '')) + '.</p></div><a class="btn sm" href="' + esc(j.paginaProduto) + '" target="_blank" rel="noopener">Abrir a página</a></div>' +
      fld('Nome do produto', inp('produto', cf.produto, 'maxlength="60" placeholder="' + esc(j.produtoAmbiente || 'Forni') + '"'), j.produtoAmbiente ? 'Vazio = o nome do servidor (PRODUTO_NOME): ' + esc(j.produtoAmbiente) + '.' : 'Vazio = um texto neutro, até o nome ser decidido.') +
      fld('Frase do topo', inp('frase', cf.frase, 'maxlength="160" placeholder="Seu delivery com *a cara da sua casa.*"'), 'Use *assim* para destacar um trecho. Vazio = a frase padrão.') +
      '<div class="fld-duplo">' + fld('WhatsApp comercial', inp('whatsapp', cf.whatsapp, 'inputmode="tel" autocomplete="off" placeholder="' + esc(foneBR(j.whatsappPadrao)) + '"'), 'Recebe o formulário da página. Vazio = ' + esc(foneBR(j.whatsappPadrao)) + '.') + fld('Email comercial', inp('email', cf.email, 'type="email" autocomplete="off" placeholder="contato@seudominio.com.br"')) + '</div>' +
      fld('Plano recomendado', sel('destaque', cf.destaque || '', [['', 'Automático: o do meio' + (j.destaqueAgora && !cf.destaque ? ' (' + ((j.planos.find((p) => p.codigo === j.destaqueAgora) || {}).nome || '') + ')' : '')], ['-', 'Nenhum']].concat(j.planos.map((p) => [p.codigo, p.nome]))), 'Ganha o selo "Recomendado" nos preços e entra na conta da comissão.') +
      '<div class="fld-duplo">' + fld('Pizzaria da vitrine', sel('pizzaria', cf.pizzaria || '', opc(j.opcoes.pizzaria))) + fld('Hamburgueria da vitrine', sel('hamburgueria', cf.hamburgueria || '', opc(j.opcoes.hamburgueria))) + '</div>' + (j.opcoes.restaurante ? fld('Restaurante da vitrine', sel('restaurante', cf.restaurante || '', opc(j.opcoes.restaurante))) : '') +
      '<label class="check"><input type="checkbox" name="simulador"' + (cf.simulador ? ' checked' : '') + '> Simulador ao vivo: pedidos de demonstração chegando enquanto alguém olha</label>' +
      '<p class="erro" id="vitErro" role="alert"></p><div class="linha-form"><button class="btn prim" type="submit">Salvar</button></div></form>' +
      '<section class="card"><h3>Vitrine agora</h3><dl class="pt-dl"><dt>Pizzaria</dt><dd>' + est('pizzaria') + '</dd><dt>Hamburgueria</dt><dd>' + est('hamburgueria') + '</dd><dt>Restaurante</dt><dd>' + est('restaurante') + '</dd></dl>' +
      '<p class="nota">Use empresas criadas só para isso (Empresas → Nova empresa), sem plano pago. Tudo o que está nelas aparece para quem abre a demonstração; no site delas, o pedido e a conta de cliente ficam desligados (o cliente vê a mensagem que a loja receberia); o simulador cria pedidos de mentira e refaz o histórico de 90 dias uma vez por dia. A empresa nº 1 e empresas com pedido de verdade não podem ser vitrine.</p></section></div>';
    $('#fVit').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const f = ev.target, b = formDe(f), bt = f.querySelector('button[type="submit"]');
      bt.disabled = true; $('#vitErro').textContent = '';
      try {
        await api('PUT', '/api/portal/vitrine', { produto: b.produto, frase: b.frase, whatsapp: b.whatsapp, email: b.email, destaque: b.destaque, pizzaria: b.pizzaria ? +b.pizzaria : null, hamburgueria: b.hamburgueria ? +b.hamburgueria : null, restaurante: b.restaurante ? +b.restaurante : null, simulador: f.simulador.checked });
        toast('Vitrine salva.'); PAG.vitrine();
      } catch (er) { $('#vitErro').textContent = er.message; bt.disabled = false; }
    });
  };

  /* ---------------- interessados: quem preencheu o formulário da página do produto (só administradores) ---------------- */
  const NOME_SIT_INT = { novo: 'Novo', conversando: 'Conversando', cliente: 'Virou cliente', descartado: 'Descartado' };
  const NOME_TIPO_INT = { pizzaria: 'Pizzaria', hamburgueria: 'Hamburgueria', 'as duas': 'Pizza e lanche' };
  let filtroInt = 'abertos';
  PAG.interessados = async () => {
    const c = $('#conteudo');
    if (!admin()) { c.innerHTML = '<div class="alerta">Só administradores.</div>'; return; }
    const j = await api('GET', '/api/portal/interessados');
    const todos = j.interessados || [];
    const novos = todos.filter((x) => x.situacao === 'novo').length;
    const lista = todos.filter((x) => filtroInt === 'todos' || (filtroInt === 'abertos' ? x.situacao === 'novo' || x.situacao === 'conversando' : x.situacao === filtroInt));
    const conta = (x) => { const k = x.detalhe && x.detalhe.conta; return k ? '<small title="Pela calculadora: vende isso por mês nos aplicativos e paga essa taxa">App: ' + esc(brl(k.vendas).replace(/,00$/, '')) + '/mês a ' + esc(String(k.taxa).replace('.', ',')) + '%</small>' : ''; };
    // a primeira mensagem, para chamar pelo WhatsApp do comercial
    const oi = (x) => 'https://wa.me/' + encodeURIComponent(x.whatsapp) + '?text=' + encodeURIComponent('Olá, ' + String(x.nome).split(' ')[0] + '! Aqui é do ' + (S.produto || 'Forni') + '. Recebemos o seu contato sobre a ' + (x.loja || 'sua loja') + '. Podemos conversar agora?');
    c.innerHTML = '<section class="card"><div class="card-topo"><div><h3>Interessados</h3><p>Quem preencheu o formulário da página do produto. ' +
      (novos ? '<b>' + novos + (novos > 1 ? ' novos esperando' : ' novo esperando') + ' contato.</b>' : 'Nenhum novo esperando contato.') + ' A promessa da página é chamar no mesmo dia.</p></div>' +
      sel('filtro', filtroInt, [['abertos', 'Novos e conversando'], ['novo', 'Novos'], ['conversando', 'Conversando'], ['cliente', 'Viraram clientes'], ['descartado', 'Descartados'], ['todos', 'Todos']]).replace('name="filtro"', 'name="filtro" id="intFiltro" aria-label="Mostrar"') + '</div>' +
      (lista.length ? '<div class="tab-wrap"><table class="tab"><thead><tr><th>Quando</th><th>Quem e loja</th><th>WhatsApp</th><th>Plano e conta</th><th>Situação</th><th>Nota</th><th></th></tr></thead><tbody>' +
        lista.map((x) => '<tr' + (x.situacao === 'descartado' ? ' class="canc"' : '') + '><td>' + quando(x.criado_em) + '</td>' +
          '<td><b>' + esc(x.nome) + '</b><br>' + esc(x.loja) + (x.tipo ? ' · ' + esc(NOME_TIPO_INT[x.tipo] || x.tipo) : '') + (x.cidade ? '<br><small>' + esc(x.cidade) + '</small>' : '') + '</td>' +
          '<td><a class="link" href="' + esc(oi(x)) + '" target="_blank" rel="noopener">' + esc(foneBR(x.whatsapp)) + '</a></td>' +
          '<td>' + (x.plano ? esc(x.plano) : '<small>não escolheu</small>') + (conta(x) ? '<br>' + conta(x) : '') + (x.detalhe && x.detalhe.origem ? '<br><small>veio de ' + esc(x.detalhe.origem) + '</small>' : '') + '</td>' +
          '<td>' + sel('sit', x.situacao, (j.situacoes || Object.keys(NOME_SIT_INT)).map((s) => [s, NOME_SIT_INT[s] || s])).replace('name="sit"', 'data-int-sit="' + x.id + '" aria-label="Situação de ' + esc(x.nome) + '"') + '</td>' +
          '<td>' + inp('nota', x.nota, 'data-int-nota="' + x.id + '" style="min-width:9em;width:100%" maxlength="500" placeholder="anotação" aria-label="Nota sobre ' + esc(x.nome) + '"') + '</td>' +
          '<td class="acoes"><button class="btn sm perigo" type="button" data-int-apaga="' + x.id + '" data-nome="' + esc(x.nome) + '">Apagar</button></td></tr>').join('') +
        '</tbody></table></div>' : '<p class="nota">Ninguém aqui.</p>') +
      '<p class="nota">O nome no WhatsApp abre a conversa com uma primeira mensagem pronta. Os dados servem só para esse contato: se a pessoa pedir, apague a ficha.</p></section>';
    $('#intFiltro').addEventListener('change', (ev) => { filtroInt = ev.target.value; PAG.interessados(); });
    const sec = c.firstElementChild; // os ouvintes ficam na seção, que é refeita a cada visita (não acumulam)
    sec.addEventListener('change', async (ev) => {
      const t = ev.target;
      try {
        if (t.dataset.intSit) { await api('PATCH', '/api/portal/interessados/' + t.dataset.intSit, { situacao: t.value }); toast('Situação: ' + (NOME_SIT_INT[t.value] || t.value) + '.'); }
        else if (t.dataset.intNota) { await api('PATCH', '/api/portal/interessados/' + t.dataset.intNota, { nota: t.value }); toast('Nota salva.'); }
      } catch (er) { toast(er.message); }
    });
    sec.addEventListener('click', async (ev) => {
      const t = ev.target.closest('[data-int-apaga]'); if (!t) return;
      if (!confirm('Apagar a ficha de ' + t.dataset.nome + '? Não dá para desfazer.')) return;
      try { await api('DELETE', '/api/portal/interessados/' + t.dataset.intApaga); toast('Ficha apagada.'); PAG.interessados(); } catch (er) { toast(er.message); }
    });
  };

  /* ---------------- resultados da página do produto (medição: só contadores por dia, vitrine.js) ---------------- */
  // gráficos no mesmo desenho dos da gestão (o CSS vem de lá: .tiles, .graf, .ranking, .dica): uma cor só (verde),
  // valores escritos ao lado das barras e dica ao passar o mouse ou focar
  const num = (v, c = 0) => (+v || 0).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  const pctDe = (a, b) => (b > 0 ? num((a / b) * 100, a / b < 0.1 && a > 0 ? 1 : 0) + '%' : '—');
  const dicaTxt = (forte, fraco, extra) => esc('<b>' + esc(forte) + '</b>' + (fraco ? '<span>' + esc(fraco) + '</span>' : '') + (extra && extra.txt ? '<em class="' + (extra.tom || '') + '">' + esc(extra.txt) + '</em>' : ''));
  let dicaEl = null;
  function ligaDicas(raiz) {
    if (raiz.dataset.dicas) return;
    raiz.dataset.dicas = '1';
    dicaEl = document.createElement('div');
    dicaEl.className = 'dica'; dicaEl.setAttribute('role', 'tooltip'); dicaEl.hidden = true;
    document.body.appendChild(dicaEl);
    let atual = null;
    const mostra = (alvo, x, y) => {
      if (alvo !== atual) { dicaEl.innerHTML = alvo.getAttribute('data-dica'); atual = alvo; }
      dicaEl.hidden = false;
      const w = dicaEl.offsetWidth, h = dicaEl.offsetHeight;
      let left = x - w / 2, top = y - h - 14, embaixo = false;
      if (left < 8) left = 8;
      if (left + w > innerWidth - 8) left = innerWidth - 8 - w;
      if (top < 8) { top = y + 20; embaixo = true; }
      dicaEl.classList.toggle('embaixo', embaixo);
      dicaEl.style.setProperty('--seta', Math.max(12, Math.min(w - 12, x - left)).toFixed(0) + 'px');
      dicaEl.style.transform = 'translate(' + left.toFixed(0) + 'px,' + top.toFixed(0) + 'px)';
    };
    const esconde = () => { dicaEl.hidden = true; atual = null; };
    raiz.addEventListener('pointermove', (e) => { const a = e.target.closest('[data-dica]'); if (!a) return esconde(); mostra(a, e.clientX, e.clientY); });
    raiz.addEventListener('pointerleave', esconde);
    raiz.addEventListener('focusin', (e) => { const a = e.target.closest('[data-dica]'); if (!a) return esconde(); const r = a.getBoundingClientRect(); mostra(a, r.left + r.width / 2, r.top); });
    raiz.addEventListener('focusout', esconde);
    document.addEventListener('scroll', () => { if (dicaEl) esconde(); }, true);
    window.addEventListener('hashchange', esconde);
  }
  function escalaEixo(max, passos = 4) {
    if (!(max > 0)) return { max: 1, ticks: [0, 1] };
    const bruto = max / passos, mag = Math.pow(10, Math.floor(Math.log10(bruto)));
    // contagens: o passo é sempre inteiro (com poucas visitas, 0, 1, 2 em vez de 0, 0,5, 1...)
    const passo = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= bruto && Number.isInteger(p)) || Math.max(1, Math.ceil(bruto));
    const topo = Math.ceil(max / passo) * passo, ticks = [];
    for (let v = 0; v <= topo + 1e-9; v += passo) ticks.push(Math.round(v * 1e6) / 1e6);
    return { max: topo, ticks };
  }
  function delta(atual, ant, rotulo) {
    if (ant == null || !Number.isFinite(ant) || atual == null) return '';
    if (!ant) return atual ? '<span class="delta neutro">0 ' + esc(rotulo.replace(/^vs\. /, 'nos ')) + '</span>' : '';
    const d = (atual - ant) / Math.abs(ant);
    if (Math.abs(d) < 0.005) return '<span class="delta neutro">= ' + esc(rotulo) + '</span>';
    return '<span class="delta ' + (d > 0 ? 'bom' : 'ruim') + '"><i aria-hidden="true">' + (d > 0 ? '▲' : '▼') + '</i>' + num(Math.abs(d) * 100, Math.abs(d) < 0.1 ? 1 : 0) + '% <small>' + esc(rotulo) + '</small></span>';
  }
  const tileMed = (o) => '<div class="tile"><span class="tile-rot">' + esc(o.rotulo) + (o.ajuda ? ' <i class="ajuda" tabindex="0" data-dica="' + dicaTxt(o.rotulo, o.ajuda) + '">?</i>' : '') + '</span><b class="tile-val">' + esc(o.valor) + '</b>' + (o.delta || '') + (o.sub ? '<span class="tile-sub">' + esc(o.sub) + '</span>' : '') + '</div>';
  // linhas: { nome, sub, v, rotulo, dica }; o.ordem: mantém a ordem dada (funil) em vez de pôr o maior primeiro
  function barrasMed(linhas, o = {}) {
    const l = o.ordem ? linhas : linhas.slice().sort((a, b) => b.v - a.v);
    if (!l.length || !l.some((x) => x.v > 0)) return '<p class="nota">' + esc(o.vazio || 'Nada ainda no período.') + '</p>';
    const mx = Math.max(...l.map((x) => o.base || x.v), 1);
    return '<ol class="ranking compacto med-barras' + (o.ordem ? ' sem-pos' : '') + '">' + l.map((x, i) =>
      '<li tabindex="0" style="--i:' + i + '"' + (x.dica ? ' data-dica="' + x.dica + '"' : '') + '><span class="rk-pos">' + (o.ordem ? '' : i + 1) + '</span><span class="rk-nome">' + esc(x.nome) + (x.sub ? '<small>' + esc(x.sub) + '</small>' : '') + '</span>' +
      '<span class="rk-barra">' + (x.v > 0 ? '<i style="width:' + Math.max(1.5, (x.v / mx) * 100).toFixed(1) + '%"></i>' : '') + '</span><span class="rk-val">' + x.rotulo + '</span></li>').join('') + '</ol>';
  }
  const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const diaSem = (d) => SEMANA[new Date(d + 'T12:00:00Z').getUTCDay()];
  // visitas por dia: colunas (uma cor), o maior dia com o número em cima; a dica diz também quantos mandaram o formulário
  function colunasMed(serie) {
    const W = 560, H = 200, esq = 36, dir = 8, topo = 20, base = H - 26;
    const ex = escalaEixo(Math.max(...serie.map((x) => x[1]), 0));
    const passoX = (W - esq - dir) / serie.length, bw = Math.min(24, passoX * 0.62);
    const Y = (v) => base - (v / ex.max) * (base - topo);
    const iMax = serie.reduce((a, x, i) => (x[1] > serie[a][1] ? i : a), 0);
    const passoRot = Math.max(1, Math.ceil(serie.length / 12));
    let g = '';
    ex.ticks.forEach((t) => { g += '<line class="grade" x1="' + esq + '" x2="' + (W - dir) + '" y1="' + Y(t).toFixed(1) + '" y2="' + Y(t).toFixed(1) + '"/><text class="eixo" x="' + (esq - 6) + '" y="' + (Y(t) + 4).toFixed(1) + '" text-anchor="end">' + num(t) + '</text>'; });
    const cols = serie.map(([d, v, env], i) => {
      const cx = esq + (i + 0.5) * passoX, h = Math.max(0, (v / ex.max) * (base - topo)), x = cx - bw / 2, y = base - h, r = Math.min(bw / 2, 4, h);
      const forma = h > 0 ? '<path class="col" style="--i:' + i + '" d="M' + x.toFixed(1) + ',' + base + ' V' + (y + r).toFixed(1) + ' Q' + x.toFixed(1) + ',' + y.toFixed(1) + ' ' + (x + r).toFixed(1) + ',' + y.toFixed(1) + ' H' + (x + bw - r).toFixed(1) + ' Q' + (x + bw).toFixed(1) + ',' + y.toFixed(1) + ' ' + (x + bw).toFixed(1) + ',' + (y + r).toFixed(1) + ' V' + base + ' Z"/>' : '';
      const rot = i === iMax && v > 0 ? '<text class="valor surge" x="' + cx.toFixed(1) + '" y="' + (y - 6).toFixed(1) + '" text-anchor="middle">' + num(v) + '</text>' : '';
      const fraco = diaSem(d) + ' ' + diaMes(d) + (env ? ' · ' + env + (env > 1 ? ' mandaram' : ' mandou') + ' o formulário' : '');
      return '<g class="alvo" tabindex="0" data-dica="' + dicaTxt(num(v) + (v === 1 ? ' visita' : ' visitas'), fraco) + '"><rect x="' + (cx - passoX / 2).toFixed(1) + '" y="' + topo + '" width="' + passoX.toFixed(1) + '" height="' + (base - topo + 22) + '" fill="transparent"/>' + forma + rot +
        (i % passoRot === 0 ? '<text class="eixo" x="' + cx.toFixed(1) + '" y="' + (base + 17) + '" text-anchor="middle">' + diaMes(d) + '</text>' : '') + '</g>';
    }).join('');
    return '<svg class="graf graf-col" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Visitas por dia">' + g + '<line class="base" x1="' + esq + '" x2="' + (W - dir) + '" y1="' + base + '" y2="' + base + '"/>' + cols + '</svg>';
  }
  const SECAO_NOME = { comissao: 'A conta da comissão', templates: 'Os 20 templates', experimente: 'Monte uma pizza', desenho: 'Desenho na hora', gestao: 'A gestão', entrega: 'A entrega', salao: 'O salão', planos: 'Os preços', duvidas: 'As dúvidas', contato: 'O formulário' };
  const USO_NOME = { inicio: ['O site no celular do topo', 'mexeu no site de verdade'], comissao: ['A conta da comissão', 'mexeu na calculadora'], templates: ['Os 20 templates', 'trocou de template ou mexeu no site'], experimente: ['Monte uma pizza', 'mexeu no site de verdade'], desenho: ['Desenho na hora', 'montou a pizza ou o lanche'], gestao: ['A gestão', 'mexeu na noite da loja'], entrega: ['A entrega', 'tocou no "Entreguei"'], salao: ['O salão', 'mexeu nas mesas'], duvidas: ['As dúvidas', 'abriu uma pergunta'] };
  const CLIQUE_NOME = { 'testar-topo': ['Testar', 'no topo'], 'testar-heroi': ['Testar', 'na primeira tela'], 'testar-barra': ['Testar', 'na barra do celular'], 'montar-heroi': ['Montar uma pizza agora', 'na primeira tela'], 'conta-btn': ['Quero parar de pagar comissão', 'na calculadora'], 'tema-abrir': ['Abrir o template em tela cheia', 'nos templates'], 'monte-abrir': ['Abrir o site em tela cheia', 'no monte uma pizza'], 'demo-gestao': ['Ver a gestão por dentro', 'na gestão'], 'demo-lanche': ['Gestão de uma hamburgueria', 'na gestão'], 'zap-topo': ['WhatsApp', 'no topo'], 'zap-barra': ['WhatsApp', 'na barra do celular'], 'zap-contato': ['WhatsApp', 'ao lado do formulário'], 'zap-pronto': ['WhatsApp', 'depois de mandar o formulário'], 'zap-rodape': ['WhatsApp', 'no rodapé'] };
  let periodoMed = 30;
  PAG.medicao = async () => {
    const c = $('#conteudo');
    if (!admin()) { c.innerHTML = '<div class="alerta">Só administradores.</div>'; return; }
    const velho = c.querySelector('.med');
    if (velho) velho.style.opacity = '.55'; // trocar o período mantém a tela enquanto carrega
    const j = await api('GET', '/api/portal/medicao?dias=' + periodoMed);
    const T = j.totais || {}, A = j.anterior || {};
    const t = (k) => +T[k] || 0;
    const vis = t('visita'), cel = t('cel'), pc = t('pc');
    const rot = 'vs. ' + j.dias + ' dias antes';
    const zaps = Object.keys(T).filter((k) => k.startsWith('clique:zap-')).reduce((s2, k) => s2 + T[k], 0);
    const zapsA = Object.keys(A).filter((k) => k.startsWith('clique:zap-')).reduce((s2, k) => s2 + A[k], 0);
    const pi = j.interessados || { periodo: 0, anterior: 0 };
    const filtro = '<div class="med-filtro"><div class="seg-ctrl" role="group" aria-label="Período">' + [7, 30, 90].map((d) => '<button type="button" data-med-dias="' + d + '" aria-pressed="' + (d === j.dias) + '">' + d + ' dias</button>').join('') + '</div>' +
      '<span class="nota">' + diaMes(j.de) + ' a ' + diaMes(j.ate) + (j.desde ? ' · medindo desde ' + dataBR(j.desde) : ' · nenhuma visita medida ainda') + '</span></div>';
    const nota = '<p class="nota">Cada visita (uma aba aberta) conta uma vez cada coisa: quem clica três vezes no mesmo botão conta 1. Não há cookie nem dado de quem visitou; o servidor guarda só o total do dia de cada coisa. ' +
      'Para as visitas da equipe não entrarem na conta, abra uma vez em cada aparelho <a class="link" href="' + esc((j.pagina || '') + '?medir=0') + '" target="_blank" rel="noopener">a página com ?medir=0</a> (e ?medir=1 para voltar a contar). ' +
      'Os interessados são os que chegaram de fato ao portal; "mandaram o formulário" é o que a página viu, e os dois podem diferir um pouco.</p>';
    if (!vis) {
      c.innerHTML = '<div class="med">' + filtro + '<section class="card"><h3>Ainda sem visitas neste período</h3><p>Assim que alguém abrir a página do produto, os números aparecem aqui (sem precisar recarregar o servidor).</p>' + nota + '</section></div>';
    } else {
      const tiles = '<div class="tiles">' +
        tileMed({ rotulo: 'Visitas', valor: num(vis), delta: delta(vis, +A.visita || 0, rot), sub: num(vis / j.dias, vis / j.dias < 10 ? 1 : 0) + ' por dia' }) +
        tileMed({ rotulo: 'No celular', valor: pctDe(cel, cel + pc), sub: num(pc) + ' no computador', ajuda: 'Tela de até 760 px de largura conta como celular; tablet deitado conta como computador.' }) +
        tileMed({ rotulo: 'Chegaram aos preços', valor: pctDe(t('viu:planos'), vis), sub: num(t('viu:planos')) + ' visitas' }) +
        tileMed({ rotulo: 'Começaram o formulário', valor: num(t('form:comecou')), sub: pctDe(t('form:comecou'), vis) + ' das visitas' + (t('form:erro') ? ' · ' + num(t('form:erro')) + ' com erro' : '') }) +
        tileMed({ rotulo: 'Pediram contato', valor: num(pi.periodo), delta: delta(pi.periodo, pi.anterior, rot), sub: pctDe(pi.periodo, vis) + ' das visitas', ajuda: 'Fichas que chegaram em Interessados no período (o formulário da página).' }) +
        tileMed({ rotulo: 'Cliques no WhatsApp', valor: num(zaps), delta: delta(zaps, zapsA, rot), sub: 'todos os botões verdes somados' }) + '</div>';
      const funil = barrasMed([{ nome: 'Abriram a página', v: vis, rotulo: num(vis) + '<small>100%</small>', dica: dicaTxt(num(vis) + ' visitas', 'abriram a página') }]
        .concat(Object.keys(SECAO_NOME).map((k) => ({ nome: SECAO_NOME[k], v: t('viu:' + k), rotulo: num(t('viu:' + k)) + '<small>' + pctDe(t('viu:' + k), vis) + '</small>', dica: dicaTxt(num(t('viu:' + k)) + ' visitas', 'chegaram até ' + SECAO_NOME[k].toLowerCase() + ' · ' + pctDe(t('viu:' + k), vis) + ' das visitas') })))
        .concat([['form:comecou', 'Começaram a preencher'], ['form:enviou', 'Mandaram o formulário']].map(([k, n]) => ({ nome: n, v: t(k), rotulo: num(t(k)) + '<small>' + pctDe(t(k), vis) + '</small>', dica: dicaTxt(num(t(k)) + ' visitas', n.toLowerCase() + ' · ' + pctDe(t(k), vis) + ' das visitas') }))), { ordem: true, base: vis });
      const usos = barrasMed(Object.keys(USO_NOME).map((k) => {
        const n = t('usou:' + k), viu = k === 'inicio' ? vis : t('viu:' + k);
        return { nome: USO_NOME[k][0], sub: USO_NOME[k][1], v: n, rotulo: num(n) + '<small>' + pctDe(n, viu) + '</small>', dica: dicaTxt(num(n) + ' visitas', USO_NOME[k][1] + ' · ' + pctDe(n, viu) + ' de quem ' + (k === 'inicio' ? 'abriu a página' : 'chegou à seção')) };
      }), { vazio: 'Ninguém mexeu em nada ainda no período.' });
      const nomePlano = (cod) => { const p = (j.planos || []).find((x) => String(x.codigo) === cod); return p ? p.nome : cod; };
      const cliques = barrasMed(Object.keys(T).filter((k) => k.startsWith('clique:')).map((k) => {
        const id = k.slice(7), n = T[k];
        const [nome, onde] = id.startsWith('plano-') ? ['Quero o ' + nomePlano(id.slice(6)), 'nos preços'] : CLIQUE_NOME[id] || [id, ''];
        return { nome, sub: onde, v: n, rotulo: num(n) + '<small>' + pctDe(n, vis) + '</small>', dica: dicaTxt(num(n) + ' visitas', nome + (onde ? ' (' + onde + ')' : '') + ' · ' + pctDe(n, vis) + ' das visitas') };
      }), { vazio: 'Nenhum botão clicado ainda no período.' });
      const origens = barrasMed(Object.keys(T).filter((k) => k.startsWith('origem:')).map((k) => {
        const o = k.slice(7), n = T[k];
        const nome = o === 'direto' ? 'Direto' : o === 'outros' ? 'Outros sites' : o;
        const sub = o === 'direto' ? 'link sem origem: WhatsApp, digitado, favoritos' : o === 'outros' ? 'passou de 40 origens no dia' : '';
        return { nome, sub, v: n, rotulo: num(n) + '<small>' + pctDe(n, vis) + '</small>', dica: dicaTxt(num(n) + ' visitas', nome + ' · ' + pctDe(n, vis) + ' das visitas') };
      }).slice(0, 12), { vazio: 'Sem origem registrada.' });
      const tabelaDias = '<details class="med-tab"><summary>Ver os números dia a dia</summary><div class="tab-wrap"><table class="tab"><thead><tr><th>Dia</th><th>Visitas</th><th>Mandaram o formulário</th></tr></thead><tbody>' +
        j.serie.slice().reverse().map(([d, v, e]) => '<tr><td>' + diaSem(d) + ' ' + diaMes(d) + '</td><td>' + num(v) + '</td><td>' + num(e) + '</td></tr>').join('') + '</tbody></table></div></details>';
      c.innerHTML = '<div class="med">' + filtro + tiles +
        '<div class="grade-2 larga-esq"><section class="card"><div class="card-topo"><div><h3>Visitas por dia</h3><p>Uma visita é uma aba aberta na página; recarregar não conta de novo.</p></div></div>' + colunasMed(j.serie) + tabelaDias + '</section>' +
        '<section class="card"><div class="card-topo"><div><h3>Até onde chegaram</h3><p>Visitas que chegaram a cada parte da página, na ordem dela, e o formulário no fim.</p></div></div>' + funil + '</section></div>' +
        '<div class="grade-2"><section class="card"><div class="card-topo"><div><h3>O que mexeram</h3><p>Visitas que usaram cada parte; a porcentagem é de quem chegou até ela.</p></div></div>' + usos + '</section>' +
        '<section class="card"><div class="card-topo"><div><h3>Botões</h3><p>Visitas que clicaram em cada botão; a porcentagem é de todas as visitas.</p></div></div>' + cliques + '</section></div>' +
        '<div class="grade-2"><section class="card"><div class="card-topo"><div><h3>De onde vieram</h3><p>O utm_source do link ou o site que mandou para a página.</p></div></div>' + origens + '</section>' +
        '<section class="card"><h3>Como medimos</h3>' + nota + '</section></div></div>';
    }
    ligaDicas(c);
    c.querySelector('.med-filtro').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-med-dias]');
      if (!b || +b.dataset.medDias === periodoMed) return;
      periodoMed = +b.dataset.medDias;
      PAG.medicao().catch((er) => toast(er.message));
    });
  };

  /* ---------------- operadores e registro ---------------- */
  PAG.operadores = async () => {
    if (!admin()) { $('#conteudo').innerHTML = '<div class="alerta">Só administradores.</div>'; return; }
    const { operadores } = await api('GET', '/api/portal/operadores');
    const c = $('#conteudo');
    c.innerHTML = '<section class="card"><h3>Operadores do portal</h3><p class="nota"><b>Administrador</b>: tudo, inclusive criar empresas, cobrança e planos. <b>Suporte</b>: vê as empresas e entra na gestão delas para ajudar (cada entrada fica no registro). <b>Edita sites</b>: muda o template, as seções e os textos do site dos clientes (só com pedido por email).</p><div class="tab-wrap"><table class="tab"><thead><tr><th>Nome</th><th>Login</th><th>Papel</th><th>Edita sites</th><th>Último acesso</th><th></th></tr></thead><tbody>' +
      operadores.map((o) => '<tr' + (o.ativo ? '' : ' class="canc"') + '><td>' + esc(o.nome) + (o.trocar_senha ? ' <span class="st">senha provisória</span>' : '') + '</td><td>' + esc(o.login) + '</td><td>' + sel('papel', o.papel, [['admin', 'Administrador'], ['suporte', 'Suporte']]).replace('name="papel"', 'data-op-papel="' + o.id + '"') + '</td><td><label class="check"><input type="checkbox" data-op-sites="' + o.id + '"' + (o.edita_sites ? ' checked' : '') + '> sim</label></td><td>' + quando(o.ultimo_acesso) + '</td><td class="acoes"><button class="btn sm" data-op-senha="' + o.id + '">Nova senha</button> <button class="btn sm' + (o.ativo ? ' perigo' : '') + '" data-op-ativo="' + o.id + '" data-v="' + (o.ativo ? '0' : '1') + '">' + (o.ativo ? 'Tirar acesso' : 'Devolver acesso') + '</button></td></tr>').join('') +
      '</tbody></table></div><form class="linha-form" id="fOp">' + inp('nome', '', 'placeholder="Nome" required') + inp('login', '', 'placeholder="login" required') + sel('papel', 'suporte', [['suporte', 'Suporte'], ['admin', 'Administrador']]) + '<button class="btn prim" type="submit">Adicionar</button></form></section>';
    $('#fOp').addEventListener('submit', async (ev) => { ev.preventDefault(); try { const r = await api('POST', '/api/portal/operadores', formDe(ev.target)); abreGaveta('Operador criado', '<p>Senha provisória (aparece só agora):</p><dl class="pt-dl"><dt>Usuário</dt><dd>' + copiavel(r.login) + '</dd><dt>Senha</dt><dd>' + copiavel(r.senha) + '</dd></dl>'); PAG.operadores(); } catch (er) { toast(er.message); } });
    c.addEventListener('change', async (ev) => { const t = ev.target; if (t.dataset.opSites) { try { await api('PATCH', '/api/portal/operadores/' + t.dataset.opSites, { editaSites: t.checked }); toast(t.checked ? 'Agora pode editar a aparência dos sites.' : 'Não edita mais a aparência dos sites.'); } catch (er) { toast(er.message); PAG.operadores(); } return; } if (!t.dataset.opPapel) return; try { await api('PATCH', '/api/portal/operadores/' + t.dataset.opPapel, { papel: t.value }); toast('Papel alterado.'); } catch (er) { toast(er.message); PAG.operadores(); } });
    c.addEventListener('click', async (ev) => {
      const t = ev.target.closest('button'); if (!t) return;
      try {
        if (t.dataset.opSenha) { const r = await api('POST', '/api/portal/operadores/' + t.dataset.opSenha + '/senha'); abreGaveta('Senha nova', '<p>Senha provisória (aparece só agora):</p>' + copiavel(r.senha)); PAG.operadores(); }
        else if (t.dataset.opAtivo) { await api('PATCH', '/api/portal/operadores/' + t.dataset.opAtivo, { ativo: t.dataset.v === '1' }); PAG.operadores(); }
      } catch (er) { toast(er.message); }
    });
  };
  PAG.registro = async () => { const { registro } = await api('GET', '/api/portal/registro'); $('#conteudo').innerHTML = '<section class="card"><h3>Últimas 300 ações</h3>' + tabelaRegistro(registro) + '</section>'; };

  /* ---------------- início ---------------- */
  (async () => {
    let j;
    try { j = await api('GET', '/api/portal/eu'); } catch (e) { $('#raiz').innerHTML = '<main class="login"><div class="login-card"><h1>Portal</h1><p class="erro">O servidor não respondeu.</p></div></main>'; return; }
    S.produto = j.produto; S.dominio = j.dominioBase;
    if (location.pathname === '/pago') { $('#raiz').innerHTML = '<main class="login"><div class="login-card"><h1>Obrigado!</h1><p>Assim que o Mercado Pago confirmar o pagamento, a fatura é baixada sozinha.</p></div></main>'; return; }
    if (!j.usuario) return telaLogin();
    S.eu = j.usuario;
    if (S.eu.trocarSenha) return telaSenha();
    montaApp();
    if (!location.hash) location.replace('#/painel');
    rota();
  })();
})();
