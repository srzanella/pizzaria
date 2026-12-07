/* Gestão — pedido agendado (faixa "Agendados" no quadro, TV, comanda e a página Agenda), avaliações (lista, média,
   ocultar com motivo, responder) e fidelidade (configurar, saldos, ajuste manual com motivo). Entra no mesmo escopo
   de paginas.js (o build junta os arquivos): usa E, api, bip, desenhaQuadro, desenhaTV etc.

   Agendado: o pedido traz agendadoPara e liberaEm (o servidor calcula: horário − "preparar com antecedência").
   Até liberaEm ele fica fora das colunas (naCozinha → emEspera) e aparece na faixa; quando chega a hora, entra no quadro
   com o sino e o cartão "caindo", e a TV da cozinha passa a mostrar. Os agendados de outro dia (coluna dia = dia do
   horário) chegam pelo /api/agenda/pedidos e pelos avisos ao vivo (recebeAgendado). */
ICO.agenda = '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13.5v3l2 1.2"/>';
ICO.avaliacoes = '<path d="m12 3.2 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6L3.3 9.6l6-.9z"/>';
ICO.fidelidade = '<path d="M20 12v8.5H4V12M2.5 7.5h19V12h-19zM12 20.5v-13"/><path d="M12 7.5c-1.5-3-5-3.5-5-1.2 0 1.2 2.5 1.2 5 1.2zm0 0c1.5-3 5-3.5 5-1.2 0 1.2-2.5 1.2-5 1.2z"/>';
NAV[0][1].push(['agenda', 'Agenda']);
NAV[1][1].push(['avaliacoes', 'Avaliações'], ['fidelidade', 'Fidelidade']);
Object.assign(TITULOS, { agenda: 'Pedidos agendados', avaliacoes: 'Avaliações', fidelidade: 'Fidelidade' });
COM_PERIODO.add('avaliacoes');

(function estiloExtras() {
  const s = document.createElement('style');
  s.textContent = [
    '.ag-faixa{margin:0 0 14px;padding:12px 14px;border-radius:14px;background:#FFF8E8;border:1px solid #F0DDB0}',
    '.ag-faixa header{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}.ag-faixa h3{margin:0;font-size:16px}',
    '.ag-cartoes{display:flex;gap:10px;overflow-x:auto;padding:8px 2px 4px}',
    '.ag-cartao{flex:0 0 230px;display:grid;gap:4px;padding:10px 12px;border-radius:12px;background:#fff;border:1px solid #eadfca}',
    '.ag-hora{font-size:24px;font-weight:800;line-height:1}.ag-hora small{font-size:13px;font-weight:600;margin-left:6px;opacity:.7}',
    '.ag-cartao .k-acoes{display:flex;gap:6px;flex-wrap:wrap}',
    '.tag.ag{background:#FFF1CC;color:#7a5600}',
    '.tv-agenda{display:flex;gap:16px;align-items:center;padding:6px 18px;font-size:18px;color:#f5d88a;overflow:hidden;white-space:nowrap}',
    '.tv-agenda b{color:#fff}',
    '.tv-card .tag.ag{font-size:16px}',
    '.av-resumo{display:flex;gap:24px;align-items:center;flex-wrap:wrap}.av-media{font-size:44px;font-weight:900;line-height:1}',
    '.av-dist{display:grid;gap:4px;min-width:220px}.av-dist div{display:grid;grid-template-columns:28px 1fr 34px;gap:8px;align-items:center;font-size:13px}',
    '.av-dist i{display:block;height:8px;border-radius:4px;background:#e9e2d6}.av-dist i b{display:block;height:100%;border-radius:4px;background:#C8962E}',
    '.av-item{display:grid;gap:6px;padding:12px 0;border-top:1px solid #eee}.av-item:first-child{border-top:0}',
    '.av-estrelas{color:#C8962E;letter-spacing:2px}.av-item.oculta{opacity:.6}',
    '.av-resp{border-left:3px solid #ddd;padding-left:10px;color:#555}',
    '.fd-mov{font-size:13px}.fd-mov .neg{color:#a3341f}.fd-mov .pos{color:#1d6b35}'
  ].join('\n');
  document.head.appendChild(s);
})();

/* ======================= agendados ======================= */
const AG = { mapa: new Map(), carregado: false, anunciados: new Set(), lista: null };
const FINAIS = ['concluido', 'cancelado'];
// agendado que ainda não chegou a hora de ir para a cozinha
function emEspera(p) { return !!(p && p.agendadoPara && !FINAIS.includes(p.status) && Date.now() < Date.parse(p.liberaEm || p.agendadoPara)); }
const diaSPde = (iso) => new Date(Date.parse(iso) - 3 * 3600e3).toISOString().slice(0, 10);
function quandoAg(p, curto) {
  if (!p.agendadoPara) return '';
  const d = diaSPde(p.agendadoPara), hoje = diaSPde(new Date().toISOString());
  const dia = d === hoje ? 'hoje' : d === somaDias(hoje, 1) ? 'amanhã' : DIAS_C[dowDe(d)].toLowerCase() + ' ' + d.slice(8, 10) + '/' + d.slice(5, 7);
  return curto && d === hoje ? hhmm(p.agendadoPara) : dia + ' às ' + hhmm(p.agendadoPara);
}
function tagAgenda(p) { return p.agendadoPara ? '<span class="tag ag" title="Pedido agendado para ' + esc(quandoAg(p)) + '">🕒 ' + esc(quandoAg(p, true)) + '</span>' : ''; }
async function carregaAgendados() {
  const j = await api('GET', '/api/agenda/pedidos');
  AG.lista = j.pedidos;
  AG.mapa.clear();
  for (const p of j.pedidos) if (p.dia !== E.hoje && !FINAIS.includes(p.status)) AG.mapa.set(p.id, p);
}
// aviso ao vivo de um agendado de outro dia: fica na faixa (não entra no E.vivo, que é o dia de hoje)
function recebeAgendado(p, novo) {
  if (!p.agendadoPara || p.dia === E.hoje) { AG.mapa.delete(p.id); return false; }
  if (FINAIS.includes(p.status)) AG.mapa.delete(p.id); else AG.mapa.set(p.id, p);
  if (novo) {
    bip();
    $('#avisoVivo').textContent = 'Novo pedido agendado ' + p.codigo + ' para ' + quandoAg(p) + '.';
    toast('Novo pedido agendado ' + p.codigo + ' para ' + quandoAg(p) + '.');
  }
  if (E.rota === 'aovivo') faixaAgendados();
  if (E.rota === 'agenda') rerender();
  const g = $('#gaveta');
  if (!g.hidden && g.dataset.pedido === String(p.id)) desenhaPedido(p);
  return true;
}
function htmlAgCartao(p) {
  const novo = p.status === 'novo';
  const d = diaSPde(p.agendadoPara), hoje = diaSPde(new Date().toISOString());
  return '<article class="ag-cartao" data-id="' + p.id + '"><div class="ag-hora">' + hhmm(p.agendadoPara) + (d !== hoje ? '<small>' + esc(quandoAg(p).replace(/ às .*/, '')) + '</small>' : '') + '</div>' +
    '<div><button type="button" class="k-cod" data-acao="abrir-pedido" data-id="' + p.id + '">' + esc(p.codigo) + '</button> · <b>' + esc(primeiroNome(p.cliente && p.cliente.nome)) + '</b> · ' + (p.modo === 'entrega' ? 'entrega' : 'retirada') + '</div>' +
    '<small>' + brl(p.total) + ' · ' + (novo ? '<b>confirme a mensagem no WhatsApp</b>' : 'confirmado') + ' · entra no quadro às ' + hhmm(p.liberaEm || p.agendadoPara) + '</small>' +
    '<div class="k-acoes">' + (novo ? '<button type="button" class="btn prim sm" data-acao="avancar" data-id="' + p.id + '" data-para="preparo">Confirmar</button><button type="button" class="btn sm" data-acao="nao-veio" data-id="' + p.id + '">Não veio</button>' : '') +
    '<button type="button" class="btn sm" data-acao="ag-liberar" data-id="' + p.id + '" title="Põe no quadro da cozinha agora">Preparar agora</button></div></article>';
}
function agendadosEmEspera() {
  const l = Array.from(E.vivo.values()).filter(emEspera).concat(Array.from(AG.mapa.values()).filter((p) => !FINAIS.includes(p.status) && !E.vivo.has(p.id)));
  return l.sort((a, b) => String(a.agendadoPara).localeCompare(String(b.agendadoPara)));
}
function faixaAgendados() {
  const box = $('#faixaAgenda');
  if (!box) return;
  if (!AG.carregado) { AG.carregado = true; carregaAgendados().then(faixaAgendados).catch(() => { AG.carregado = false; }); }
  const l = agendadosEmEspera();
  if (!l.length) { box.innerHTML = ''; return; }
  box.innerHTML = '<section class="ag-faixa" aria-label="Pedidos agendados"><header><h3>' + icone('agenda') + ' Agendados <span class="k-n tem">' + l.length + '</span></h3><small>entram no quadro, com o sino, na hora de preparar · <a class="link" href="#/agenda">ver a agenda</a></small></header>' +
    '<div class="ag-cartoes">' + l.map(htmlAgCartao).join('') + '</div></section>';
}
// TV da cozinha: a fila dos próximos agendados numa linha, acima das colunas
function tvAgendados(box) {
  if (!box || !box.parentNode) return;
  let el = $('#tvAgenda');
  if (!el) { el = document.createElement('div'); el.id = 'tvAgenda'; el.className = 'tv-agenda'; box.parentNode.insertBefore(el, box); }
  const l = agendadosEmEspera().filter((p) => p.setor !== 'bar');
  el.hidden = !l.length;
  el.innerHTML = l.length ? '<span>🕒 Agendados:</span>' + l.slice(0, 8).map((p) => '<span><b>' + esc(quandoAg(p, true)) + '</b> ' + esc(p.codigo) + ' · ' + esc(primeiroNome(p.cliente && p.cliente.nome)) + '</span>').join('') : '';
}
// a cada 15 s: agendado que chegou a hora entra no quadro com o sino (uma vez por pedido, neste navegador)
function vigiaAgendados() {
  if (!E.vivoCarregado) return;
  const agora = Date.now();
  let entrou = null;
  for (const p of E.vivo.values()) {
    if (!p.agendadoPara || AG.anunciados.has(p.id) || FINAIS.includes(p.status)) continue;
    const lib = Date.parse(p.liberaEm || p.agendadoPara);
    if (agora < lib) continue;
    AG.anunciados.add(p.id);
    if (agora - lib > 10 * 60e3) continue; // já estava no quadro antes de abrir a gestão
    entrou = p;
    E.recentes.set(p.id, agora);
  }
  if (!entrou) return;
  bip();
  const msg = 'Agendado ' + entrou.codigo + ' entrou no quadro: é para ' + quandoAg(entrou) + '.';
  $('#avisoVivo').textContent = msg;
  if (E.rota === 'aovivo') { desenhaQuadro(); toast(msg); }
  else if (E.rota === 'tv') desenhaTV();
  else if (!document.hidden) toast(msg);
  if (ninguemOlhando()) { E.naoVistos++; atualizaTitulo(); }
  badgeNovos(true);
}
setInterval(vigiaAgendados, 15000);
ACOES['ag-liberar'] = async (a) => {
  a.disabled = true;
  try {
    const p = await api('POST', '/api/agenda/pedidos/' + a.dataset.id + '/liberar');
    if (p.dia === E.hoje) E.vivo.set(p.id, p); else AG.mapa.set(p.id, p);
    AG.anunciados.add(p.id);
    if (E.rota === 'aovivo') desenhaQuadro(); else if (E.rota === 'agenda') rerender();
    toast(p.codigo + ' foi para o quadro da cozinha.');
  } catch (e) { toast(e.message); a.disabled = false; }
};

PAGINAS.agenda = async () => {
  const c = $('#conteudo');
  const [cfg, pub] = await Promise.all([api('GET', '/api/ajustes/agenda'), api('GET', '/api/agenda'), carregaAgendados()]);
  const k = cfg.config, adm = E.usuario.admin;
  const l = (AG.lista || []).filter((p) => !FINAIS.includes(p.status) || Date.parse(p.agendadoPara) > Date.now() - 3 * 3600e3);
  const porDia = new Map();
  l.forEach((p) => { const d = diaSPde(p.agendadoPara); if (!porDia.has(d)) porDia.set(d, []); porDia.get(d).push(p); });
  const linhas = Array.from(porDia.entries()).map(([d, ps]) => '<h4 style="margin:14px 0 6px">' + esc(DIAS_SEM[dowDe(d)]) + ', ' + esc(dataBR(d)) + '</h4><div class="tab-wrap"><table class="tab compacta"><thead><tr><th>Hora</th><th>Pedido</th><th>Cliente</th><th>Tipo</th><th>Status</th><th>Cozinha</th><th class="n">Total</th><th></th></tr></thead><tbody>' +
    ps.map((p) => '<tr><td><b>' + hhmm(p.agendadoPara) + '</b></td><td><button type="button" class="link forte" data-acao="abrir-pedido" data-id="' + p.id + '">' + esc(p.codigo) + '</button></td><td>' + esc(p.cliente && p.cliente.nome) + '</td><td>' + (p.modo === 'entrega' ? 'Entrega' : 'Retirada') + '</td><td><span class="st st-' + esc(p.status) + '">' + esc(NOME_STATUS[p.status] || p.status) + '</span></td><td>' + (emEspera(p) ? 'entra às ' + hhmm(p.liberaEm || p.agendadoPara) : FINAIS.includes(p.status) ? '—' : 'no quadro') + '</td><td class="n">' + brl(p.total) + '</td><td>' + (emEspera(p) ? '<button type="button" class="btn sm" data-acao="ag-liberar" data-id="' + p.id + '">Preparar agora</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>').join('');
  const horarios = pub.ligado ? (pub.dias || []).map((d) => '<li><b>' + esc(dataBR(d.data)) + ':</b> ' + d.horas.map((h) => h.h).join(', ') + '</li>').join('') : '';
  const campo = (id, rot, v, extra) => '<label class="sel"><span>' + rot + '</span><input type="number" class="campo" id="' + id + '" value="' + v + '" ' + (extra || '') + (adm ? '' : ' disabled') + '></label>';
  c.innerHTML = '<div class="ajustes">' +
    '<section class="card"><h3>Pedido agendado</h3><p class="nota">O cliente escolhe "agora" ou um horário dentro do horário de funcionamento (Cardápio e site → Horários). O pedido agendado entra no quadro da cozinha, com o sino, um tempo antes do horário.</p>' +
    '<form id="fAgenda" class="ajustes-form" style="display:grid;gap:10px">' +
    '<label class="check"><input type="checkbox" id="agLigado"' + (k.ligado ? ' checked' : '') + (adm ? '' : ' disabled') + '> Aceitar pedido agendado</label>' +
    '<label class="check"><input type="checkbox" id="agFechada"' + (k.comLojaFechada ? ' checked' : '') + (adm ? '' : ' disabled') + '> Aceitar agendamento com a loja fechada (o site deixa pedir só para depois)</label>' +
    '<div class="linha-form">' + campo('agAnte', 'Antecedência mínima (min)', k.antecedenciaMin, 'min="0" max="1440" step="5"') + campo('agDias', 'Até quantos dias à frente', k.diasMax, 'min="0" max="14"') +
    '<label class="sel"><span>Horários de</span><select class="campo" id="agInt"' + (adm ? '' : ' disabled') + '>' + [10, 15, 20, 30, 45, 60].map((n) => '<option value="' + n + '"' + (n === k.intervaloMin ? ' selected' : '') + '>' + n + ' em ' + n + ' min</option>').join('') + '</select></label>' +
    campo('agPrep', 'Vai para a cozinha (min antes)', k.preparoMin, 'min="0" max="240" step="5"') + '</div>' +
    (adm ? '<div class="linha-form"><button class="btn prim" type="submit">Salvar</button></div>' : '<p class="nota">Só administradores mudam.</p>') + '</form>' +
    (pub.ligado ? '<details style="margin-top:10px"><summary>Horários que o cliente vê agora' + (pub.aberto ? '' : ' (loja fechada)') + '</summary><ul>' + (horarios || '<li>Nenhum horário livre no período.</li>') + '</ul></details>' : '') + '</section>' +
    '<section class="card"><h3>Próximos agendados</h3>' + (linhas || '<p class="nota">Nenhum pedido agendado.</p>') + '</section></div>';
  const f = $('#fAgenda');
  if (adm) f.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('PATCH', '/api/ajustes/agenda', { ligado: $('#agLigado').checked, comLojaFechada: $('#agFechada').checked, antecedenciaMin: +$('#agAnte').value, diasMax: +$('#agDias').value, intervaloMin: +$('#agInt').value, preparoMin: +$('#agPrep').value });
      toast('Agendamento salvo.'); rerender();
    } catch (er) { toast(er.message); }
  });
};

/* ======================= avaliações ======================= */
const estrelasG = (n) => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
const AV_EST = { publicada: 'publicada', pendente: 'aguardando aprovação', oculta: 'oculta' };
PAGINAS.avaliacoes = async () => {
  const c = $('#conteudo');
  const per = intervalo(E.periodo);
  const j = await api('GET', '/api/avaliacoes/gestao?de=' + per.de + '&ate=' + per.ate);
  const r = j.resumo, k = j.config, adm = E.usuario.admin;
  const maxD = Math.max(1, ...r.distribuicao);
  const media = (v) => (v == null ? '—' : num(v, 1));
  c.innerHTML = '<div class="ajustes">' +
    '<section class="card"><h3>' + esc(per.rotulo) + '</h3><div class="av-resumo"><div><div class="av-media">' + media(r.media) + '</div><span class="av-estrelas">' + estrelasG(Math.round(r.media || 0)) + '</span><p class="nota">' + num(r.total) + (r.total === 1 ? ' avaliação' : ' avaliações') + ' no período</p></div>' +
    '<div class="av-dist">' + [5, 4, 3, 2, 1].map((n) => '<div><span>' + n + '★</span><i><b style="width:' + Math.round(r.distribuicao[n - 1] / maxD * 100) + '%"></b></i><span>' + r.distribuicao[n - 1] + '</span></div>').join('') + '</div>' +
    '<div><p class="nota">No site: <b>' + (j.geral.total >= k.minimoNota && j.geral.total ? '★ ' + media(j.geral.media) + ' (' + j.geral.total + (j.geral.total === 1 ? ' avaliação)' : ' avaliações)') : 'ainda escondida (mínimo de ' + k.minimoNota + ', tem ' + j.geral.total + ')') + '</b></p>' + (j.geral.pendentes ? '<p class="nota"><b>' + j.geral.pendentes + '</b> aguardando aprovação</p>' : '') +
    (j.porDia.length > 1 ? '<p class="nota">Média por dia: ' + j.porDia.slice(-10).map((x) => dataCurta(x.dia) + ' ' + num(x.media, 1)).join(' · ') + '</p>' : '') + '</div></div></section>' +
    '<section class="card"><h3>Avaliações</h3>' + (j.avaliacoes.length ? j.avaliacoes.map((a) => '<div class="av-item' + (a.estado === 'oculta' ? ' oculta' : '') + '" data-av="' + a.id + '"><div><span class="av-estrelas">' + estrelasG(a.nota) + '</span> <b>' + esc(a.nome || 'Cliente') + '</b> · ' + new Date(a.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + ' · pedido <button type="button" class="link" data-acao="abrir-pedido" data-id="' + a.pedidoId + '">' + esc(a.codigo) + '</button> · <span class="tag">' + AV_EST[a.estado] + '</span></div>' +
      (a.comentario ? '<p style="margin:0">' + esc(a.comentario) + '</p>' : '<p class="nota" style="margin:0">sem comentário</p>') +
      (a.estado === 'oculta' ? '<p class="nota" style="margin:0">Oculta por ' + esc(a.moderadaPor || '?') + ': ' + esc(a.motivo) + '</p>' : '') +
      (a.resposta ? '<p class="av-resp" style="margin:0"><b>Resposta:</b> ' + esc(a.resposta) + '</p>' : '') +
      '<div class="linha-form">' + (a.estado !== 'publicada' ? '<button type="button" class="btn sm prim" data-av-acao="publicar">' + (a.estado === 'pendente' ? 'Aprovar' : 'Mostrar de novo') + '</button>' : '<button type="button" class="btn sm" data-av-acao="ocultar">Ocultar</button>') +
      '<button type="button" class="btn sm" data-av-acao="responder">' + (a.resposta ? 'Editar resposta' : 'Responder') + '</button></div></div>').join('') : '<p class="nota">Nenhuma avaliação no período. Elas chegam pela página de acompanhamento, depois que o pedido é concluído (o link vai na mensagem de concluído).</p>') + '</section>' +
    '<section class="card"><h3>Como funciona</h3><form id="fAval" style="display:grid;gap:10px">' +
    '<label class="check"><input type="checkbox" id="avLig"' + (k.ligado ? ' checked' : '') + (adm ? '' : ' disabled') + '> Pedir avaliação depois do pedido concluído</label>' +
    '<div class="linha-form"><label class="sel"><span>Mostrar a nota no site a partir de</span><input type="number" class="campo" id="avMin" min="0" max="1000" value="' + k.minimoNota + '"' + (adm ? '' : ' disabled') + '> avaliações</label>' +
    '<label class="sel"><span>Novas avaliações</span><select class="campo" id="avMod"' + (adm ? '' : ' disabled') + '><option value="auto"' + (k.moderacao === 'auto' ? ' selected' : '') + '>aparecem na hora</option><option value="manual"' + (k.moderacao === 'manual' ? ' selected' : '') + '>esperam aprovação</option></select></label>' +
    '<label class="sel"><span>Prazo para avaliar (dias)</span><input type="number" class="campo" id="avDias" min="1" max="90" value="' + k.diasParaAvaliar + '"' + (adm ? '' : ' disabled') + '></label></div>' +
    (adm ? '<div class="linha-form"><button class="btn prim" type="submit">Salvar</button></div>' : '') + '</form></section></div>';
  c.onclick = async (e) => {
    const b = e.target.closest('[data-av-acao]');
    if (!b) return;
    const id = b.closest('[data-av]').dataset.av, acao = b.dataset.avAcao;
    let corpo;
    if (acao === 'ocultar') { const m = prompt('Motivo para ocultar (fica registrado; o cliente não vê):', ''); if (!m) return; corpo = { estado: 'oculta', motivo: m }; }
    else if (acao === 'publicar') corpo = { estado: 'publicada' };
    else { const a = j.avaliacoes.find((x) => String(x.id) === id); const t = prompt('Resposta da loja (aparece no site, abaixo da avaliação):', (a && a.resposta) || ''); if (t === null) return; corpo = { resposta: t }; }
    try { await api('PATCH', '/api/avaliacoes/' + id, corpo); toast('Avaliação atualizada.'); rerender(); } catch (er) { toast(er.message); }
  };
  const f = $('#fAval');
  if (adm) f.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('PATCH', '/api/ajustes/avaliacoes', { ligado: $('#avLig').checked, minimoNota: +$('#avMin').value, moderacao: $('#avMod').value, diasParaAvaliar: +$('#avDias').value }); toast('Avaliações: ajustes salvos.'); rerender(); } catch (er) { toast(er.message); }
  });
};

/* ======================= fidelidade ======================= */
const FD = { q: '', aberto: null };
const FD_TIPO = { credito: 'cashback', premio: 'prêmio do cartão', uso: 'usado em pedido', devolucao: 'devolvido (pedido cancelado)', estorno: 'estornado (pedido cancelado)', ajuste: 'ajuste manual', selo: 'selo' };
PAGINAS.fidelidade = async () => {
  const c = $('#conteudo');
  const j = await api('GET', '/api/fidelidade/saldos');
  const k = j.config, adm = E.usuario.admin;
  const q = semAcento(FD.q.trim());
  const l = j.clientes.filter((x) => !q || semAcento([x.nome, x.fone, x.email, x.cliente].join(' ')).includes(q));
  const tot = j.clientes.reduce((s, x) => s + x.saldo, 0);
  const dis = adm ? '' : ' disabled';
  c.innerHTML = '<div class="ajustes">' +
    '<section class="card"><h3>Programa de fidelidade</h3><p class="nota">Cashback: uma parte de cada pedido concluído (produtos, sem a entrega) volta como crédito. Cartão de selos: a cada tantos pedidos, um prêmio em crédito. O cliente vê e usa o saldo no site, entrando na conta; o desconto é conferido pelo servidor. Pedido cancelado depois de concluído tem o crédito estornado.</p>' +
    '<form id="fFid" style="display:grid;gap:10px"><label class="check"><input type="checkbox" id="fdLig"' + (k.ligado ? ' checked' : '') + dis + '> Programa ligado</label>' +
    '<div class="linha-form"><label class="sel"><span>Tipo</span><select class="campo" id="fdTipo"' + dis + '><option value="cashback"' + (k.tipo === 'cashback' ? ' selected' : '') + '>Cashback</option><option value="selos"' + (k.tipo === 'selos' ? ' selected' : '') + '>Cartão de selos</option></select></label>' +
    '<label class="sel"><span>Validade do crédito (dias, 0 = não vence)</span><input type="number" class="campo" id="fdVal" min="0" max="3650" value="' + k.validadeDias + '"' + dis + '></label></div>' +
    '<div class="linha-form" id="fdCash"' + (k.tipo === 'cashback' ? '' : ' hidden') + '><label class="sel"><span>Cashback (%)</span><input type="number" class="campo" id="fdPct" min="0" max="50" step="0.5" value="' + k.pct + '"' + dis + '></label></div>' +
    '<div class="linha-form" id="fdSelos"' + (k.tipo === 'selos' ? '' : ' hidden') + '><label class="sel"><span>Selos para o prêmio</span><input type="number" class="campo" id="fdN" min="2" max="50" value="' + k.selosN + '"' + dis + '></label>' +
    '<label class="sel"><span>Pedido mínimo para o selo (R$)</span><input type="number" class="campo" id="fdMin" min="0" step="1" value="' + k.selosMinimo + '"' + dis + '></label>' +
    '<label class="sel"><span>Prêmio (R$ de desconto)</span><input type="number" class="campo" id="fdPremio" min="0" step="1" value="' + k.premioValor + '"' + dis + '></label>' +
    '<label class="sel"><span>Como o cliente vê o prêmio</span><input class="campo" id="fdTexto" maxlength="80" value="' + esc(k.premioTexto) + '" placeholder="Ex.: uma pizza grande por nossa conta"' + dis + '></label></div>' +
    (adm ? '<div class="linha-form"><button class="btn prim" type="submit">Salvar</button></div>' : '<p class="nota">Só administradores mudam.</p>') + '</form></section>' +
    '<section class="card"><h3>Saldos dos clientes</h3><p class="nota">' + num(j.clientes.length) + ' clientes · ' + brl(tot) + ' em saldo para usar</p>' +
    '<label class="busca">' + icone('busca') + '<input type="search" id="fdBusca" placeholder="Buscar nome, celular ou email" value="' + esc(FD.q) + '"></label>' +
    (l.length ? '<div class="tab-wrap"><table class="tab compacta clicavel"><thead><tr><th>Cliente</th><th>Celular</th><th class="n">Saldo</th>' + (k.tipo === 'selos' ? '<th class="n">Selos</th>' : '') + '<th class="n">Ganhou</th><th class="n">Usou</th><th>Último movimento</th></tr></thead><tbody>' +
      l.slice(0, 300).map((x) => '<tr data-fd="' + esc(x.cliente) + '"><td>' + esc(x.nome || '(sem nome)') + (x.conta ? ' <span class="tag">conta</span>' : '') + '</td><td>' + esc(x.fone) + '</td><td class="n"><b>' + brl(x.saldo) + '</b></td>' + (k.tipo === 'selos' ? '<td class="n">' + x.selos + '</td>' : '') + '<td class="n">' + brl(x.ganho) + '</td><td class="n">' + brl(x.usado) + '</td><td>' + new Date(x.ultimo).toLocaleDateString('pt-BR') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="nota">Nenhum cliente com movimento ainda.</p>') +
    '<div id="fdDetalhe"></div></section>' +
    (adm ? '<section class="card"><h3>Ajuste manual</h3><p class="nota">Crédito ou débito no saldo (ou selos), com o motivo registrado. Escolha o cliente na tabela ou informe o celular.</p><form id="fdAjuste" class="linha-form">' +
      '<label class="sel"><span>Cliente</span><input class="campo" id="fdCli" placeholder="celular com DDD" value="' + esc(FD.aberto || '') + '"></label>' +
      '<label class="sel"><span>Valor (R$, negativo tira)</span><input type="number" class="campo" id="fdValor" step="0.01"></label>' +
      '<label class="sel"><span>Selos (±)</span><input type="number" class="campo" id="fdSel" step="1"></label>' +
      '<label class="sel"><span>Motivo</span><input class="campo" id="fdMot" maxlength="200" required placeholder="Ex.: compensação pelo atraso"></label>' +
      '<button class="btn prim" type="submit">Lançar</button></form></section>' : '') + '</div>';
  const busca = $('#fdBusca');
  busca.addEventListener('input', () => { FD.q = busca.value; clearTimeout(FD.t); FD.t = setTimeout(() => PAGINAS.fidelidade().then(() => { const b = $('#fdBusca'); if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }), 250); });
  $('#fdTipo').addEventListener('change', (e) => { $('#fdCash').hidden = e.target.value !== 'cashback'; $('#fdSelos').hidden = e.target.value !== 'selos'; });
  if (adm) $('#fFid').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('PATCH', '/api/ajustes/fidelidade', { ligado: $('#fdLig').checked, tipo: $('#fdTipo').value, validadeDias: +$('#fdVal').value, pct: +$('#fdPct').value, selosN: +$('#fdN').value, selosMinimo: +$('#fdMin').value, premioValor: +$('#fdPremio').value, premioTexto: $('#fdTexto').value });
      toast('Fidelidade salva.'); rerender();
    } catch (er) { toast(er.message); }
  });
  c.querySelectorAll('[data-fd]').forEach((tr) => tr.addEventListener('click', () => detalheFid(tr.dataset.fd)));
  if (FD.aberto) detalheFid(FD.aberto);
  const fa = $('#fdAjuste');
  if (fa) fa.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = $('#fdCli').value.trim();
    const corpo = /^(conta:\d+|\d{10})$/.test(v) ? { cliente: v } : { fone: v };
    Object.assign(corpo, { valor: +$('#fdValor').value || 0, selos: +$('#fdSel').value || 0, motivo: $('#fdMot').value });
    try { const r = await api('POST', '/api/fidelidade/ajuste', corpo); FD.aberto = r.cliente; toast('Ajuste lançado: saldo ' + brl(r.saldo) + '.'); rerender(); } catch (er) { toast(er.message); }
  });
};
async function detalheFid(cliente) {
  FD.aberto = cliente;
  const box = $('#fdDetalhe');
  if (!box) return;
  const cli = $('#fdCli'); if (cli) cli.value = cliente;
  box.innerHTML = '<p class="carregando">Carregando…</p>';
  try {
    const j = await api('GET', '/api/fidelidade/cliente/' + encodeURIComponent(cliente));
    box.innerHTML = '<h4 style="margin:16px 0 6px">Movimentos de ' + esc(cliente) + ' · saldo ' + brl(j.saldo) + (j.selos ? ' · ' + j.selos + ' selos' : '') + '</h4><div class="tab-wrap"><table class="tab compacta fd-mov"><thead><tr><th>Quando</th><th>Movimento</th><th>Pedido</th><th class="n">Valor</th><th class="n">Disponível</th><th>Vence</th><th>Motivo</th><th>Por</th></tr></thead><tbody>' +
      j.movimentos.map((m) => '<tr' + (m.desfeito ? ' style="opacity:.55"' : '') + '><td>' + new Date(m.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + '</td><td>' + esc(FD_TIPO[m.tipo] || m.tipo) + (m.desfeito ? ' (desfeito)' : '') + '</td><td>' + esc(m.codigo) + '</td><td class="n ' + (m.valor < 0 ? 'neg' : 'pos') + '">' + (m.valor ? brl(m.valor) : m.selos ? (m.selos > 0 ? '+' : '') + m.selos + ' selo' : '') + '</td><td class="n">' + (m.restante ? brl(m.restante) : '') + '</td><td>' + (m.expira ? new Date(m.expira).toLocaleDateString('pt-BR') : '') + '</td><td>' + esc(m.motivo) + '</td><td>' + esc(m.por) + '</td></tr>').join('') + '</tbody></table></div>';
  } catch (e) { box.innerHTML = '<p class="alerta">' + esc(e.message) + '</p>'; }
}
