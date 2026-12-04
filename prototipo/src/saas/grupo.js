/* Painel do grupo (grupo.DOMINIO): o dono de várias lojas vê vendas, pedidos e ticket de todas juntas e de cada uma,
   abre a gestão de qualquer loja sem novo login e acompanha a fatura do grupo. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => (Number.isFinite(+v) ? +v : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const num = (v) => (+v || 0).toLocaleString('pt-BR');
  const dataBR = (d) => (d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(0, 4) : '');
  const somaDias = (dia, n) => { const d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  async function api(met, url, corpo) {
    const r = await fetch(url, { method: met, credentials: 'same-origin', cache: 'no-store', headers: corpo ? { 'Content-Type': 'application/json' } : {}, body: corpo ? JSON.stringify(corpo) : undefined });
    let j = null; try { j = await r.json(); } catch (e) { /* sem corpo */ }
    if (!r.ok) { const e = new Error((j && j.erro) || 'Falha de conexão (' + r.status + ')'); e.status = r.status; throw e; }
    return j;
  }
  const toast = (msg) => { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); };
  const S = { eu: null, grupo: null, produto: '', hoje: '', per: 'hoje' };
  // logos da Forni (o build põe no bloco forni-marca: forni.js); sem o bloco, vale o nome em texto
  const FORNI = (() => { try { return JSON.parse(document.getElementById('forni-marca').textContent); } catch (e) { return {}; } })();
  const logoForni = (classe) => (FORNI.claro ? '<span class="pt-logo' + (classe ? ' ' + classe : '') + '">' + FORNI.claro + '</span>' : '<div class="pt-logo' + (classe ? ' ' + classe : '') + '">' + esc(S.produto || 'Portal') + '</div>');
  const PERIODOS = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7d', '7 dias'], ['30d', '30 dias'], ['mes', 'Este mês']];
  const intervalo = (id) => {
    const h = S.hoje;
    if (id === 'ontem') return [somaDias(h, -1), somaDias(h, -1)];
    if (id === '7d') return [somaDias(h, -6), h];
    if (id === '30d') return [somaDias(h, -29), h];
    if (id === 'mes') return [h.slice(0, 8) + '01', h];
    return [h, h];
  };

  function telaLogin(msg) {
    $('#raiz').innerHTML = '<main class="login"><form class="login-card" id="fLogin">' + logoForni() + '<h1>Painel do grupo</h1><p>Todas as suas lojas num lugar só.</p>' +
      '<label>Usuário<input id="lUser" autocomplete="username" required></label><label>Senha<input id="lPass" type="password" autocomplete="current-password" required></label>' +
      '<p class="erro" id="lErro" role="alert">' + esc(msg || '') + '</p><button class="btn prim grande" type="submit">Entrar</button></form></main>';
    $('#fLogin').addEventListener('submit', async (e) => {
      e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true;
      try { await api('POST', '/api/grupo/login', { login: $('#lUser').value, senha: $('#lPass').value }); location.reload(); } catch (er) { $('#lErro').textContent = er.message; b.disabled = false; }
    });
  }
  function telaSenha() {
    $('#raiz').innerHTML = '<main class="login"><form class="login-card" id="fSenha"><h1>Crie a sua senha</h1><p>Você entrou com uma senha provisória. Escolha uma senha sua (10 caracteres ou mais).</p>' +
      '<label>Senha nova<input name="nova" type="password" autocomplete="new-password" minlength="10" required></label><label>Repita<input name="rep" type="password" autocomplete="new-password" required></label><p class="erro" id="sErro"></p><button class="btn prim grande" type="submit">Salvar e entrar</button></form></main>';
    $('#fSenha').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target;
      if (f.nova.value !== f.rep.value) { $('#sErro').textContent = 'As duas senhas não são iguais.'; return; }
      try { await api('POST', '/api/grupo/senha', { nova: f.nova.value }); location.reload(); } catch (er) { $('#sErro').textContent = er.message; }
    });
  }
  function monta() {
    $('#raiz').innerHTML = '<div class="gp"><header class="topo gp-topo"><div>' + logoForni('sm') + '<h1>' + esc(S.grupo.nome) + '</h1></div><div class="topo-acoes"><span class="usuario-nome">' + esc(S.eu.nome) + '</span><button class="btn sm" id="sair">Sair</button></div></header>' +
      '<main class="conteudo"><div class="seg-ctrl" id="per">' + PERIODOS.map(([id, n]) => '<button type="button" data-per="' + id + '" aria-pressed="' + (S.per === id) + '">' + n + '</button>').join('') + '</div><div id="resumo"><p class="carregando">Carregando…</p></div><section class="card" id="faturas"></section></main><div class="toast" id="toast" role="status"></div></div>';
    $('#sair').addEventListener('click', async () => { await api('POST', '/api/grupo/sair', {}).catch(() => {}); location.reload(); });
    $('#per').addEventListener('click', (e) => { const b = e.target.closest('[data-per]'); if (!b) return; S.per = b.dataset.per; $$('#per button').forEach((x) => x.setAttribute('aria-pressed', x === b)); carrega(); });
    $('#resumo').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-entrar]'); if (!b) return;
      b.disabled = true;
      try { const r = await api('POST', '/api/grupo/lojas/' + b.dataset.entrar + '/entrar', {}); window.open(r.link, '_blank', 'noopener'); } catch (er) { toast(er.message); }
      b.disabled = false;
    });
    carrega(); faturas();
    setInterval(() => { if (!document.hidden && (S.per === 'hoje')) carrega(); }, 60000);
  }
  // o plano do grupo não inclui o painel (as rotas do grupo respondem 403): explica em vez de quebrar
  function semPainel() {
    $('#raiz').innerHTML = '<div class="gp"><header class="topo gp-topo"><div>' + logoForni('sm') + '<h1>' + esc(S.grupo.nome) + '</h1></div><div class="topo-acoes"><span class="usuario-nome">' + esc(S.eu.nome) + '</span><button class="btn sm" id="sair">Sair</button></div></header>' +
      '<main class="conteudo"><section class="card gp-aviso"><h3>O painel do grupo não está no seu plano</h3><p>O plano ' + (S.grupo.plano ? '<b>' + esc(S.grupo.plano) + '</b> ' : 'atual ') + 'do grupo não inclui o painel com todas as lojas juntas.</p><p>As lojas continuam funcionando normalmente: cada uma tem a sua gestão. Para ter o painel, fale com o suporte e peça a mudança de plano.</p></section></main></div>';
    $('#sair').addEventListener('click', async () => { await api('POST', '/api/grupo/sair', {}).catch(() => {}); location.reload(); });
  }
  async function carrega() {
    const [de, ate] = intervalo(S.per);
    let j;
    try { j = await api('GET', '/api/grupo/resumo?de=' + de + '&ate=' + ate); } catch (e) { if (e.status === 401) return telaLogin('Sua sessão expirou.'); if (e.status === 403 && /plano/.test(e.message)) return semPainel(); $('#resumo').innerHTML = '<div class="alerta">' + esc(e.message) + '</div>'; return; }
    const ok = j.lojas.filter((l) => !l.erro);
    const t = ok.reduce((a, l) => ({ vendas: a.vendas + l.vendas, pedidos: a.pedidos + l.pedidos, cancelados: a.cancelados + l.cancelados, abertos: a.abertos + l.abertos }), { vendas: 0, pedidos: 0, cancelados: 0, abertos: 0 });
    const maior = Math.max(1, ...ok.map((l) => l.vendas));
    $('#resumo').innerHTML = '<div class="tiles">' + [['Vendas', brl(t.vendas)], ['Pedidos', num(t.pedidos)], ['Ticket médio', brl(t.pedidos ? t.vendas / t.pedidos : 0)], ['Em andamento agora', num(t.abertos)], ['Cancelados', num(t.cancelados)]]
      .map(([r, v], i) => '<div class="tile' + (i === 0 ? ' heroi' : '') + '"><span class="tile-rot">' + r + '</span><span class="tile-val">' + v + '</span></div>').join('') + '</div>' +
      '<section class="card"><h3>Por loja</h3><div class="tab-wrap"><table class="tab"><thead><tr><th>Loja</th><th>Vendas</th><th class="n">Pedidos</th><th class="n">Ticket</th><th class="n">Cancelados</th><th></th></tr></thead><tbody>' +
      j.lojas.map((l) => l.erro ? '<tr><td><b>' + esc(l.nome) + '</b></td><td colspan="4" class="vazio">' + esc(l.erro) + '</td><td></td></tr>'
        : '<tr><td><b>' + esc(l.nome) + '</b>' + (l.situacao !== 'ativa' ? ' <span class="st st-novo">' + esc(l.situacao) + '</span>' : '') + '<br><small><a class="link" href="' + esc(l.site) + '" target="_blank" rel="noopener">' + esc(l.site.replace(/^https?:\/\//, '')) + '</a></small></td>' +
          '<td style="min-width:200px"><div class="gp-barra"><i style="width:' + Math.round(l.vendas / maior * 100) + '%"></i><span>' + brl(l.vendas) + '</span></div></td><td class="n">' + num(l.pedidos) + '</td><td class="n">' + brl(l.ticket) + '</td><td class="n">' + num(l.cancelados) + '</td>' +
          '<td class="acoes"><button class="btn sm prim" data-entrar="' + l.id + '">Abrir a gestão</button></td></tr>').join('') + '</tbody></table></div><p class="nota">Período: ' + dataBR(j.de) + (j.de !== j.ate ? ' a ' + dataBR(j.ate) : '') + '. Os pedidos de demonstração não entram.</p></section>';
  }
  async function faturas() {
    const j = await api('GET', '/api/grupo/faturas').catch(() => null);
    const box = $('#faturas');
    if (!j) { box.hidden = true; return; }
    box.innerHTML = '<h3>Faturas do grupo</h3>' + (j.faturas.length ? '<div class="tab-wrap"><table class="tab"><thead><tr><th>Descrição</th><th class="n">Valor</th><th>Vencimento</th><th>Situação</th><th></th></tr></thead><tbody>' +
      j.faturas.map((f) => '<tr><td>' + esc(f.descricao) + '</td><td class="n">' + brl(f.valor) + '</td><td>' + dataBR(String(f.vencimento).slice(0, 10)) + '</td><td>' + (f.situacao === 'paga' ? '<span class="st st-saiu">paga</span>' : f.situacao === 'aberta' ? (String(f.vencimento).slice(0, 10) < j.hoje ? '<span class="st st-novo">atrasada</span>' : '<span class="st">aberta</span>') : '<span class="st">' + esc(f.situacao) + '</span>') + '</td><td>' + (f.situacao === 'aberta' ? '<button class="btn sm" data-pagar="' + f.id + '">Pagar</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="vazio">Nenhuma fatura ainda.</p>');
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pagar]'); if (!b) return;
      try { const r = await api('POST', '/api/grupo/faturas/' + b.dataset.pagar + '/link'); if (r.link) window.open(r.link, '_blank', 'noopener'); else toast('O pagamento online ainda não está disponível. Fale com o suporte.'); } catch (er) { toast(er.message); }
    });
  }
  (async () => {
    let j;
    try { j = await api('GET', '/api/grupo/eu'); } catch (e) { $('#raiz').innerHTML = '<main class="login"><div class="login-card"><p class="erro">O servidor não respondeu.</p></div></main>'; return; }
    S.produto = j.produto;
    if (!j.usuario) return telaLogin();
    S.eu = j.usuario; S.grupo = j.grupo; S.hoje = j.hoje;
    if (S.eu.trocarSenha) return telaSenha();
    document.title = S.grupo.nome + ' · ' + S.produto;
    if (S.grupo.painel === false) return semPainel();
    monta();
  })();
})();
