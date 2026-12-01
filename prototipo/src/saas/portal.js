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
    cobranca: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
    operadores: '<circle cx="9" cy="8" r="3.3"/><path d="M3 19.5c.7-3.4 3.1-5.2 6-5.2s5.3 1.8 6 5.2M16 4.8a3.2 3.2 0 0 1 0 6.3M17.6 14.6c1.8.6 3 2.2 3.4 4.9"/>',
    registro: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    vitrine: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M10.2 8.3v5.4l4.6-2.7z"/>'
  };
  const icone = (k) => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + (ICO[k] || '') + '</svg>';
  const NAV = [['painel', 'Painel'], ['empresas', 'Empresas'], ['grupos', 'Grupos'], ['planos', 'Planos'], ['cobranca', 'Cobrança'], ['vitrine', 'Vitrine'], ['operadores', 'Operadores'], ['registro', 'Registro']];
  const S = { eu: null, produto: '', dominio: '', planos: null, grupos: null, empresas: null };
  const admin = () => S.eu && S.eu.papel === 'admin';
  const NOME_SIT = { ativa: 'Ativa', suspensa: 'Suspensa', cancelada: 'Cancelada', aberta: 'Aberta', paga: 'Paga' };
  const chipSit = (s) => '<span class="st st-' + (s === 'ativa' || s === 'paga' ? 'saiu' : s === 'suspensa' || s === 'aberta' ? 'novo' : 'cancelado') + '">' + esc(NOME_SIT[s] || s) + '</span>';
  const fld = (rot, campo, nota) => '<label class="fld"><span>' + rot + '</span>' + campo + (nota ? '<small class="fld-nota">' + nota + '</small>' : '') + '</label>';
  const inp = (nome, val, attrs) => '<input class="campo" name="' + nome + '" value="' + esc(val == null ? '' : val) + '" ' + (attrs || '') + '>';
  const sel = (nome, val, ops) => '<select class="campo" name="' + nome + '">' + ops.map(([v, n]) => '<option value="' + esc(v) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
  const formDe = (f) => Object.fromEntries(Array.from(new FormData(f)).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
  const copiavel = (t) => '<code class="pt-copia" data-copiar="' + esc(t) + '" title="Copiar">' + esc(t) + '</code>';

  /* ---------------- entrada ---------------- */
  function telaLogin(msg) {
    $('#raiz').innerHTML = '<main class="login"><form class="login-card" id="fLogin"><div class="pt-logo">' + esc(S.produto || 'Portal') + '</div><h1>Portal gestor</h1><p>Empresas, planos e cobrança.</p>' +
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
    $('#raiz').innerHTML = '<div class="app" id="app"><aside class="lateral" id="lateral" aria-label="Menu"><div class="marca pt-marca"><b>' + esc(S.produto) + '</b><span>Portal</span></div><nav><div class="nav-grupo">' +
      NAV.filter(([id]) => (id !== 'operadores' && id !== 'vitrine') || admin()).map(([id, n]) => '<a class="nav-item" href="#/' + id + '" data-rota="' + id + '">' + icone(id) + '<span>' + n + '</span></a>').join('') +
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
    $('#conteudo').innerHTML = '<div class="tiles">' +
      [['Empresas ativas', e.ativas, e.total + ' no total · ' + e.pizzarias + ' pizzaria(s), ' + e.hamburguerias + ' hamburgueria(s)'], ['Em teste grátis', e.emTeste, 'ainda sem cobrança'], ['Suspensas', e.suspensas, 'site fora do ar'], ['Receita mensal prevista', brl(r.mensalPrevista), 'empresas ativas sem grupo'], ['Recebido no mês', brl(r.recebidoMes), 'de ' + brl(r.faturadoMes) + ' faturado']]
        .map(([t, v, s]) => '<div class="tile"><span class="tile-rot">' + esc(t) + '</span><span class="tile-val">' + esc(v) + '</span><span class="tile-sub">' + esc(s) + '</span></div>').join('') + '</div>' +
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
          '<td>' + (e.tipo === 'hamburgueria' ? 'Hamburgueria' : 'Pizzaria') + '</td><td>' + esc(e.plano ? e.plano.nome : '—') + (g ? '<br><small>Grupo ' + esc(g.nome) + '</small>' : '') + '</td><td>' + chipSit(e.situacao) + (e.testeAte && e.testeAte >= new Date().toISOString().slice(0, 10) ? ' <span class="st">teste até ' + dataBR(e.testeAte) + '</span>' : '') + '</td><td>' + esc(e.responsavel || '—') + '</td></tr>';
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
      fld('Tipo de cozinha', sel('tipo', 'pizzaria', [['pizzaria', 'Pizzaria'], ['hamburgueria', 'Hamburgueria']])) + fld('Plano', sel('planoId', (S.planos.find((p) => p.codigo === 'casa') || {}).id || '', opPlanos())) +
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
    const abas = [['dados', 'Dados'], ['dominios', 'Domínios']].concat(S.eu.editaSites && e.situacao !== 'cancelada' ? [['aparencia', 'Aparência do site']] : []).concat([['faturas', 'Faturas'], ['registro', 'Registro']]);
    if (!abas.some(([a]) => a === abaEmp)) abaEmp = 'dados';
    const sd = j.saude || {};
    c.innerHTML = '<a class="link" href="#/empresas">← Empresas</a>' +
      '<section class="card"><div class="card-topo"><div><h3>' + esc(e.nome) + ' ' + chipSit(e.situacao) + (e.legado ? ' <span class="st">empresa nº 1 (migrada)</span>' : '') + '</h3><p>' + (e.tipo === 'hamburgueria' ? 'Hamburgueria' : 'Pizzaria') + ' · ' + esc(e.plano ? 'plano ' + e.plano.nome : 'sem plano') + (e.motivo ? ' · motivo: ' + esc(e.motivo === 'pagamento' ? 'falta de pagamento' : e.motivo) : '') + '</p></div>' +
      '<div class="linha-form"><a class="btn sm" href="' + esc(e.site) + '" target="_blank" rel="noopener">Abrir o site ↗</a><button class="btn sm" type="button" id="empEntrar">Entrar na gestão</button>' + (admin() && !e.legado && e.situacao !== 'cancelada' ? '<button class="btn sm" type="button" id="empTipo">Mudar para ' + (e.tipo === 'hamburgueria' ? 'pizzaria' : 'hamburgueria') + '</button>' : '') +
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
      const para = e.tipo === 'hamburgueria' ? 'pizzaria' : 'hamburgueria';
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
      box.innerHTML = '<section class="card"><h3>Endereços</h3><p class="nota">O subdomínio <b>' + esc(e.subdominio) + '</b> funciona sempre. Para usar um domínio próprio, o cliente cria no DNS um registro <b>CNAME</b> de <b>www</b> apontando para ' + copiavel(e.slug + '.' + S.dominio) + ' (e o domínio sem www para o mesmo IP do servidor). O HTTPS sai sozinho quando o DNS aponta para cá.</p>' +
        (e.dominios.length ? '<div class="tab-wrap"><table class="tab"><thead><tr><th>Domínio</th><th>Principal</th><th>DNS conferido</th><th></th></tr></thead><tbody>' + e.dominios.map((d) => '<tr><td><a class="link" href="https://' + esc(d.dominio) + '" target="_blank" rel="noopener">' + esc(d.dominio) + '</a></td><td>' + (d.principal ? '<span class="st st-saiu">principal</span>' : admin() ? '<button class="btn sm" data-dom-principal="' + esc(d.dominio) + '">Tornar principal</button>' : '') + '</td><td>' + (d.verificadoEm ? quando(d.verificadoEm) : 'ainda não') + '</td><td class="acoes"><button class="btn sm" data-dom-verificar="' + esc(d.dominio) + '">Conferir DNS</button>' + (admin() ? ' <button class="btn sm perigo" data-dom-remover="' + esc(d.dominio) + '">Remover</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="vazio">Sem domínio próprio.</p>') +
        (admin() ? '<form class="linha-form" id="fDom">' + inp('dominio', '', 'placeholder="pizzariadojoao.com.br" required style="flex:1;min-width:220px"') + '<label class="check"><input type="checkbox" name="principal" checked> Principal</label><button class="btn prim" type="submit">Adicionar</button></form>' : '') + '</section>';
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
    } else if (abaEmp === 'aparencia') {
      await abaAparencia(box, e);
    } else if (abaEmp === 'faturas') {
      box.innerHTML = '<section class="card"><h3>Faturas' + (e.grupoId ? ' (inclui as do grupo)' : '') + '</h3>' + tabelaFaturas(j.faturas) + '</section>';
      ligaFaturas(box, () => detalheEmpresa(id));
    } else {
      box.innerHTML = '<section class="card"><h3>Registro</h3>' + tabelaRegistro(j.registro) + '</section>';
    }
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
      '<span class="ap-tema-titulo" style="font-family:\'' + esc(t.display) + '\',serif">' + (AP.tipo === 'hamburgueria' ? 'Lanche do seu jeito.' : 'Monte do seu jeito.') + '</span>' +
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
        return '<tr' + (f.situacao === 'cancelada' ? ' class="canc"' : '') + '><td>' + esc(f.descricao) + (f.empresa_nome || f.grupo_nome ? '<br><small>' + esc(f.grupo_nome ? 'Grupo ' + f.grupo_nome : f.empresa_nome) + '</small>' : '') + '</td><td class="n">' + brl(f.valor) + '</td><td>' + dataBR(venc) + (atraso ? ' <span class="st st-novo">atrasada</span>' : '') + '</td>' +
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
  const NOME_ACAO = { login: 'Entrou no portal', migracao: 'Migração para o SaaS', 'empresa.criada': 'Empresa criada', 'empresa.editada': 'Dados alterados', 'empresa.suspensa': 'Suspensa', 'empresa.ativa': 'Reativada', 'empresa.cancelada': 'Cancelada', 'empresa.tipo': 'Tipo de cozinha trocado', 'site.publicado': 'Aparência publicada', 'site.restaurado': 'Aparência: volta de versão', 'empresa.entrou': 'Entrou na gestão', 'dominio.adicionado': 'Domínio adicionado', 'dominio.removido': 'Domínio removido', 'dominio.principal': 'Domínio principal', 'fatura.emitida': 'Fatura emitida', 'fatura.paga': 'Fatura paga', 'fatura.cancelada': 'Fatura cancelada', 'fatura.avulsa': 'Cobrança avulsa', 'plano.criado': 'Plano criado', 'plano.editado': 'Plano alterado', 'grupo.criado': 'Grupo criado', 'grupo.editado': 'Grupo alterado', 'grupo.usuario': 'Acesso de grupo criado', 'operador.criado': 'Operador criado', 'operador.editado': 'Operador alterado', 'operador.senha': 'Senha de operador gerada', 'cobranca.config': 'Ajustes de cobrança', 'cobranca.rodada': 'Cobrança rodada à mão' };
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
    const card = (p) => '<form class="card" data-plano="' + p.id + '"><div class="card-topo"><h3>' + esc(p.nome) + '</h3><small>' + p.empresas + ' empresa(s) · ' + p.grupos + ' grupo(s)</small></div><div class="fld-duplo">' + fld('Nome', inp('nome', p.nome)) + fld('Preço mensal (R$)', inp('preco', p.preco, 'type="number" min="0" step="0.01"')) + '</div>' +
      fld('Descrição', inp('descricao', p.descricao)) + '<div class="linha-form"><label class="check"><input type="checkbox" name="porLoja"' + (p.por_loja ? ' checked' : '') + '> Preço por loja (grupos)</label><label class="check"><input type="checkbox" name="ativo"' + (p.ativo ? ' checked' : '') + '> Disponível</label></div>' +
      '<fieldset class="pt-lojas"><legend>Recursos</legend><label class="check"><input type="checkbox" name="appEntregador"' + (p.recursos.appEntregador ? ' checked' : '') + '> App do entregador com mapa ao vivo</label><label class="check"><input type="checkbox" name="dominioProprio"' + (p.recursos.dominioProprio ? ' checked' : '') + '> Domínio próprio</label><label class="check"><input type="checkbox" name="grupo"' + (p.recursos.grupo ? ' checked' : '') + '> Painel de grupo</label>' + fld('Entregadores no máximo', inp('maxEntregadores', p.recursos.maxEntregadores || 0, 'type="number" min="0" max="999" style="width:120px"')) + '</fieldset>' +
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

  /* ---------------- cobrança ---------------- */
  let filtroFat = 'aberta';
  PAG.cobranca = async () => {
    const [cfg, fats, mail] = await Promise.all([api('GET', '/api/portal/cobranca'), api('GET', '/api/portal/faturas' + (filtroFat ? '?situacao=' + filtroFat : '')), admin() ? api('GET', '/api/ajustes/email').catch(() => null) : null]);
    const cb = cfg.cobranca, mp = cfg.mercadoPago;
    const c = $('#conteudo');
    c.innerHTML = '<section class="card"><div class="card-topo"><div><h3>Faturas</h3><p>Emitidas sozinhas no começo de cada mês, com vencimento no dia escolhido de cada empresa ou grupo.</p></div><div class="linha-form">' +
      sel('f', filtroFat, [['aberta', 'Abertas'], ['paga', 'Pagas'], ['cancelada', 'Canceladas'], ['', 'Todas']]).replace('name="f"', 'id="fFiltro"') + (admin() ? '<button class="btn sm" id="fAvulsa">+ Cobrança avulsa</button><button class="btn sm" id="fRodar">Rodar a cobrança agora</button>' : '') + '</div></div>' + tabelaFaturas(fats.faturas) + '</section>' +
      (admin() ? '<div class="ajustes"><form class="card" id="fCob"><h3>Prazos</h3><div class="fld-duplo">' + fld('Aviso na gestão após (dias de atraso)', inp('diasAviso', cb.diasAviso, 'type="number" min="0" max="60"')) + fld('Suspensão automática após (dias)', inp('diasSuspensao', cb.diasSuspensao, 'type="number" min="0" max="120"'), '0 = nunca suspende sozinho') +
        fld('Teste grátis de empresas novas (dias)', inp('testeDias', cb.testeDias, 'type="number" min="0" max="90"')) + fld('Dia de vencimento padrão', inp('diaVencimento', cb.diaVencimento, 'type="number" min="1" max="28"')) + '</div><div class="linha-form"><button class="btn prim" type="submit">Salvar prazos</button></div></form>' +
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
      fld('Nome do produto', inp('produto', cf.produto, 'maxlength="60" placeholder="' + esc(j.produtoAmbiente || 'Delivery próprio') + '"'), j.produtoAmbiente ? 'Vazio = o nome do servidor (PRODUTO_NOME): ' + esc(j.produtoAmbiente) + '.' : 'Vazio = um texto neutro, até o nome ser decidido.') +
      fld('Frase do topo', inp('frase', cf.frase, 'maxlength="160" placeholder="Seu delivery com *a cara da sua casa.*"'), 'Use *assim* para destacar um trecho. Vazio = a frase padrão.') +
      '<div class="fld-duplo">' + fld('WhatsApp comercial', inp('whatsapp', cf.whatsapp, 'inputmode="tel" autocomplete="off" placeholder="(16) 99999-9999"')) + fld('Email comercial', inp('email', cf.email, 'type="email" autocomplete="off" placeholder="contato@seudominio.com.br"')) + '</div>' +
      '<div class="fld-duplo">' + fld('Pizzaria da vitrine', sel('pizzaria', cf.pizzaria || '', opc(j.opcoes.pizzaria))) + fld('Hamburgueria da vitrine', sel('hamburgueria', cf.hamburgueria || '', opc(j.opcoes.hamburgueria))) + '</div>' +
      '<label class="check"><input type="checkbox" name="simulador"' + (cf.simulador ? ' checked' : '') + '> Simulador ao vivo: pedidos de demonstração chegando enquanto alguém olha</label>' +
      '<p class="erro" id="vitErro" role="alert"></p><div class="linha-form"><button class="btn prim" type="submit">Salvar</button></div></form>' +
      '<section class="card"><h3>Vitrine agora</h3><dl class="pt-dl"><dt>Pizzaria</dt><dd>' + est('pizzaria') + '</dd><dt>Hamburgueria</dt><dd>' + est('hamburgueria') + '</dd></dl>' +
      '<p class="nota">Use empresas criadas só para isso (Empresas → Nova empresa), sem plano pago. Tudo o que está nelas aparece para quem abre a demonstração; no site delas, o pedido e a conta de cliente ficam desligados (o cliente vê a mensagem que a loja receberia); o simulador cria pedidos de mentira e refaz o histórico de 90 dias uma vez por dia. A empresa nº 1 e empresas com pedido de verdade não podem ser vitrine.</p></section></div>';
    $('#fVit').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const f = ev.target, b = formDe(f), bt = f.querySelector('button[type="submit"]');
      bt.disabled = true; $('#vitErro').textContent = '';
      try {
        await api('PUT', '/api/portal/vitrine', { produto: b.produto, frase: b.frase, whatsapp: b.whatsapp, email: b.email, pizzaria: b.pizzaria ? +b.pizzaria : null, hamburgueria: b.hamburgueria ? +b.hamburgueria : null, simulador: f.simulador.checked });
        toast('Vitrine salva.'); PAG.vitrine();
      } catch (er) { $('#vitErro').textContent = er.message; bt.disabled = false; }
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
