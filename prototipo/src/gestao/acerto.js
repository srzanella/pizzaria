/* Gestão — acerto dos entregadores (GET /api/acerto, acerto.js no servidor): quanto pagar a cada entregador no
   período, com km rodado (estimado pela rota e o do GPS do app), bairros atendidos, tempos e a lista das entregas.
   A regra de pagamento (taxa cobrada, valor fixo ou por km, mais diária) é da loja e só o administrador muda. */
(function menuAcerto() {
  const neg = NAV.find((g) => g[0] === 'Negócio');
  if (neg) { const i = neg[1].findIndex((x) => x[0] === 'operacao'); neg[1].splice(i >= 0 ? i + 1 : neg[1].length, 0, ['acerto', 'Acerto dos entregadores']); }
  TITULOS.acerto = 'Acerto dos entregadores';
  ICO.acerto = '<rect x="2.5" y="6" width="19" height="13" rx="2"/><path d="M2.5 10h19"/><circle cx="16.5" cy="14.5" r="1.6"/><path d="M6 3.5h12"/>';
  COM_PERIODO.add('acerto');
  const s = document.createElement('style');
  s.textContent = [
    '.ac-regra{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin:0 0 4px;font-size:13.5px;color:var(--texto-2)}',
    '.ac-regra b{color:var(--texto)}',
    '.ac-tab tr.clicavel{cursor:pointer}.ac-tab tr.clicavel:hover td{background:var(--linha-2)}',
    '.ac-tab tfoot td,.ac-tab tr.ac-total td{font-weight:800;border-top:2px solid var(--linha)}',
    '.ac-modos{display:grid;gap:8px}',
    '.ac-modos label{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 10px;align-items:start;padding:10px 12px;border-radius:12px;box-shadow:inset 0 0 0 1.5px var(--linha);cursor:pointer}',
    '.ac-modos label:has(input:checked){box-shadow:inset 0 0 0 2px var(--verde);background:var(--verde-claro)}',
    '.ac-modos input{margin-top:3px}.ac-modos small{grid-column:2;color:var(--texto-3);font-size:12.5px}',
    '.ac-campos{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}',
    '.ac-recibo{margin-top:28px;display:grid;gap:26px;font-size:14px}',
    '.ac-recibo .ac-assina{border-top:1px solid #333;padding-top:6px;max-width:360px}',
    '.ac-mais{font-size:12.5px;color:var(--texto-3);margin:8px 0 0}'
  ].join('\n');
  document.head.appendChild(s);
})();

const ACT = { ent: '', r: null, per: null, recibo: '' };
// linha da tabela "Por entregador": filtra por ele (ligado uma vez; a página é redesenhada a cada filtro)
document.addEventListener('click', (ev) => { const tr = E.rota === 'acerto' && ev.target.closest('#conteudo [data-acent]'); if (tr && ACT.per) { ACT.ent = tr.dataset.acent; desenhaAcerto(ACT.per); contaTiles($('#conteudo')); window.scrollTo(0, 0); } });
document.addEventListener('keydown', (ev) => { const tr = E.rota === 'acerto' && ev.target.closest('#conteudo [data-acent]'); if (tr && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); tr.click(); } });
const kmTxt = (v) => (v == null ? '—' : num(v, v % 1 ? 1 : 0) + ' km');
const ehAdmin = () => !!(E.usuario && E.usuario.admin);

PAGINAS.acerto = async () => {
  const per = intervalo(E.periodo);
  const r = await api('GET', '/api/acerto?de=' + per.de + '&ate=' + per.ate);
  if (E.rota !== 'acerto') return;
  ACT.r = r; ACT.per = per;
  if (ACT.ent && !r.entregadores.some((e) => e.chave === ACT.ent)) ACT.ent = '';
  desenhaAcerto(per);
};

function desenhaAcerto(per) {
  const r = ACT.r, c = $('#conteudo');
  const e = ACT.ent ? r.entregadores.find((x) => x.chave === ACT.ent) : null;
  const nomeEnt = (ch) => { const x = r.entregadores.find((y) => y.chave === ch); return x ? x.nome : 'Sem entregador'; };
  const periodoTxt = per.de === per.ate ? dataBR(per.de) : dataBR(per.de) + ' a ' + dataBR(per.ate);
  const barra = '<div class="barra"><label class="sel"><span>Entregador</span><select class="campo" id="acEnt"><option value="">Todos (' + num(r.totais.entregadores) + ')</option>' +
    r.entregadores.map((x) => '<option value="' + esc(x.chave) + '"' + (x.chave === ACT.ent ? ' selected' : '') + '>' + esc(x.nome) + ' · ' + plural(x.entregas, 'entrega', 'entregas') + '</option>').join('') + '</select></label>' +
    '<div class="barra-dir">' + (ehAdmin() ? '<button type="button" class="btn sm" id="acRegra">' + icone('configuracoes') + 'Regra de pagamento</button>' : '') +
    '<button type="button" class="btn sm" id="acImp"' + (r.entregas.length || r.entregadores.length ? '' : ' disabled') + '>' + icone('imprimir') + (e ? 'Imprimir recibo' : 'Imprimir') + '</button>' +
    '<button type="button" class="btn sm" id="acCsvRes"' + (r.entregadores.length ? '' : ' disabled') + '>' + icone('baixar') + 'Resumo (CSV)</button>' +
    '<button type="button" class="btn sm prim" id="acCsv"' + (r.entregas.length ? '' : ' disabled') + '>' + icone('baixar') + 'Entregas (CSV)</button></div></div>';
  const regra = '<p class="ac-regra"><span>Como é pago: <b>' + esc(r.regraTexto) + '</b></span>' + (ehAdmin() ? '<button type="button" class="link" id="acRegra2">mudar</button>' : '<span class="nota">(o administrador muda a regra)</span>') + '</p>';
  const al = r.alertas, avisos = [];
  if (!e && al.semEntregador) avisos.push('<b>' + plural(al.semEntregador, 'entrega concluída está', 'entregas concluídas estão') + ' sem entregador</b> e não ' + (al.semEntregador === 1 ? 'entra' : 'entram') + ' no acerto (' + brl(al.semEntregadorValor) + ' pela regra). Abra o pedido na lista abaixo e escolha quem levou.');
  if (al.semKm) avisos.push(plural(al.semKm, 'entrega não tem', 'entregas não têm') + ' km (sem distância no pedido e bairro fora da lista de regiões): ' + (al.semKm === 1 ? 'fica' : 'ficam') + ' fora do km rodado' + (r.regra.modo === 'km' ? ' e ' + (al.semKm === 1 ? 'recebe' : 'recebem') + ' só o mínimo' : '') + '.');
  if (al.demo) avisos.push(plural(al.demo, 'entrega é', 'entregas são') + ' de demonstração (fictícias). Remova os dados de demonstração em Configurações antes de usar o acerto para pagar.');
  const topo = barra + '<div id="acCorpo"><h2 class="fech-tit">' + esc(e ? 'Acerto de ' + e.nome : 'Acerto dos entregadores') + ' <small class="nota">' + esc(periodoTxt) + '</small></h2>' + regra +
    avisos.map((t) => '<div class="alerta">' + t + '</div>').join('');
  if (!r.entregas.length && !r.entregadores.length) {
    c.innerHTML = topo + vazio({ arte: 'moto', classe: 'grande', titulo: 'Nenhuma entrega concluída no período', texto: 'O acerto soma as entregas concluídas com o entregador escolhido no pedido (no quadro ao vivo ou no detalhe do pedido). Escolha outro período no alto da página.', acoes: '<a class="btn sm" href="#/entregadores">' + icone('moto') + 'Entregadores</a>' }) + '</div>';
    ligaAcerto(per, e); return;
  }
  const t = e || r.totais;
  const entregasV = r.entregas.filter((x) => (e ? x.entregador === e.chave : true));
  const gps = e ? e.kmGps : r.totais.kmGps;
  const tiles = '<div class="tiles">' +
    tile({ rotulo: 'A repassar', valor: brlTile(t.repasse), conta: [t.repasse, 'brl'], heroi: true, sub: brl(t.porEntregas) + ' das entregas' + (t.diarias ? ' + ' + brl(t.diarias) + ' de diárias' : ''), ajuda: 'Pela regra de pagamento da loja. Só entram entregas concluídas com entregador.' }) +
    tile({ rotulo: 'Entregas', valor: num(t.entregas), conta: [t.entregas, 'num'], sub: e ? plural(e.dias, 'dia trabalhado', 'dias trabalhados') : plural(r.totais.entregadores, 'entregador', 'entregadores') }) +
    tile({ rotulo: 'Km rodado (estimado)', valor: kmTxt(t.kmEstimado), sub: gps != null ? 'GPS do app: ' + kmTxt(gps) : 'sem jornada no app no período', ajuda: 'Estimado: a rota da loja até o cliente, ida e volta, de cada entrega. GPS: o que o app do entregador mediu nas jornadas (inclui deslocamentos fora das entregas).' }) +
    tile({ rotulo: 'Taxas cobradas', valor: brl(t.taxas), sub: t.freteGratis ? plural(t.freteGratis, 'entrega com frete grátis', 'entregas com frete grátis') : 'nenhum frete grátis' }) +
    tile({ rotulo: 'Tempo na rua', valor: minTxt(t.minutosRua), sub: 'média da saída até a entrega' }) +
    tile({ rotulo: 'Ticket médio', valor: t.ticket != null ? brl(t.ticket) : '—', sub: brl(t.vendas) + ' em pedidos entregues' }) +
    (e && e.horasJornada != null ? tile({ rotulo: 'Jornada no app', valor: num(e.horasJornada, 1).replace(',0', '') + ' h', sub: (e.entregasPorHora != null ? num(e.entregasPorHora, 1) + ' entregas por hora · ' : '') + plural(e.jornadas, 'jornada', 'jornadas') }) : '') + '</div>';
  // por entregador (todos): clicar na linha filtra
  const porEnt = e ? '' : cartao('Por entregador', '<div class="tab-wrap"><table class="tab compacta ac-tab"><thead><tr><th>Entregador</th><th class="n">Entregas</th><th class="n">Dias</th><th class="n">Km estimado</th><th class="n">Km GPS</th><th class="n">Na rua</th><th class="n">Taxas cobradas</th><th class="n">Diárias</th><th class="n">A repassar</th></tr></thead><tbody>' +
    r.entregadores.map((x) => '<tr class="clicavel" tabindex="0" data-acent="' + esc(x.chave) + '"><td><b>' + esc(x.nome) + '</b>' + (x.id == null ? ' <small class="nota">sem cadastro</small>' : '') + '</td><td class="n">' + num(x.entregas) + '</td><td class="n">' + num(x.dias) + '</td><td class="n">' + kmTxt(x.kmEstimado) + (x.semKm ? ' <small class="nota">+' + x.semKm + ' sem km</small>' : '') + '</td><td class="n">' + kmTxt(x.kmGps) + '</td><td class="n">' + minTxt(x.minutosRua) + '</td><td class="n">' + brl(x.taxas) + '</td><td class="n">' + (x.diarias ? brl(x.diarias) : '—') + '</td><td class="n"><b>' + brl(x.repasse) + '</b></td></tr>').join('') +
    '</tbody><tfoot><tr><td>Total</td><td class="n">' + num(r.totais.entregas) + '</td><td class="n"></td><td class="n">' + kmTxt(r.totais.kmEstimado) + '</td><td class="n">' + kmTxt(r.totais.kmGps) + '</td><td class="n">' + minTxt(r.totais.minutosRua) + '</td><td class="n">' + brl(r.totais.taxas) + '</td><td class="n">' + (r.totais.diarias ? brl(r.totais.diarias) : '—') + '</td><td class="n">' + brl(r.totais.repasse) + '</td></tr></tfoot></table></div>', { sub: 'toque num entregador para ver só as entregas dele e imprimir o recibo' });
  // bairros: do entregador escolhido ou de todos
  const bairros = e ? e.bairros.map((b) => ({ nome: b.nome, entregas: b.entregas })) : r.bairros;
  const cartBairros = cartao('Bairros atendidos', ranking(bairros.slice(0, 12).map((b) => ({ nome: b.nome, sub: e ? '' : [b.cidade, b.kmMedio != null ? kmTxt(b.kmMedio) + ' em média' : '', plural(b.entregadores, 'entregador', 'entregadores')].filter(Boolean).join(' · '), v: b.entregas, rotulo: num(b.entregas) + (e ? '' : ' <small>' + brl0(b.repasse) + '</small>') })), { compacto: true, vazio: 'Nenhum bairro no período.' }) + (bairros.length > 12 ? '<p class="ac-mais">e mais ' + plural(bairros.length - 12, 'bairro', 'bairros') + ' (veja em tabela)</p>' : ''),
    { sub: plural(bairros.length, 'bairro', 'bairros') + (e ? ' com entrega dele' : ' com entrega no período'), tabela: e ? tabela([{ t: 'Bairro' }, { t: 'Entregas', n: 1 }], bairros.map((b) => ({ cel: [esc(b.nome), num(b.entregas)] })), { compacta: true }) : tabela([{ t: 'Bairro' }, { t: 'Cidade' }, { t: 'Entregas', n: 1 }, { t: 'Km médio', n: 1 }, { t: 'Na rua', n: 1 }, { t: 'Entregadores', n: 1 }, { t: 'A repassar', n: 1 }], bairros.map((b) => ({ cel: [esc(b.nome), esc(b.cidade), num(b.entregas), kmTxt(b.kmMedio), minTxt(b.minutosRua), num(b.entregadores), brl(b.repasse)] })), { compacta: true }) });
  // entregas (no máximo 400 na tela; o CSV leva todas)
  const MAX = 400, lista = entregasV.slice(-MAX).reverse();
  const cartEntregas = cartao('Entregas', '<div class="tab-wrap"><table class="tab compacta ac-tab"><thead><tr><th>Dia</th><th>Hora</th><th>Pedido</th>' + (e ? '' : '<th>Entregador</th>') + '<th>Bairro</th><th class="n">Km (ida e volta)</th><th class="n">Taxa cobrada</th><th class="n">A repassar</th><th class="n">Na rua</th></tr></thead><tbody>' +
    lista.map((x) => '<tr class="clicavel" tabindex="0" data-acao="abrir-pedido" data-id="' + x.id + '"><td>' + esc(dataBR(x.dia).slice(0, 5)) + '</td><td>' + hhmm(x.em) + '</td><td><b>' + esc(x.codigo) + '</b>' + (x.demo ? ' <small class="nota">demo</small>' : '') + '</td>' + (e ? '' : '<td>' + (x.entregador ? esc(nomeEnt(x.entregador)) : '<span class="ruim">sem entregador</span>') + '</td>') +
      '<td>' + esc(x.bairro || '—') + '</td><td class="n">' + (x.kmEstimado != null ? kmTxt(x.kmEstimado) + (x.kmOrigem === 'bairro' ? ' <small class="nota" title="pelo km da região">região</small>' : '') : '—') + '</td><td class="n">' + (x.freteGratis ? '<small class="nota">grátis</small>' : brl(x.taxa)) + '</td><td class="n">' + (x.entregador ? '<b>' + brl(x.repasse) + '</b>' : '—') + '</td><td class="n">' + minTxt(x.rua) + '</td></tr>').join('') +
    '</tbody></table></div>' + (entregasV.length > MAX ? '<p class="ac-mais">Mostrando as ' + MAX + ' mais recentes de ' + num(entregasV.length) + '. A planilha (CSV) traz todas.</p>' : ''), { sub: 'mais recentes primeiro · toque para abrir o pedido' });
  ACT.recibo = !e ? '' : '<div class="ac-recibo"><p>Recebi de ' + esc(nomeLoja()) + ' o valor de <b>' + brl(e.repasse) + '</b> referente a ' + plural(e.entregas, 'entrega', 'entregas') + (e.diarias ? ' e ' + plural(e.dias, 'diária', 'diárias') : '') + ' de ' + esc(periodoTxt) + '.</p><p class="ac-assina">' + esc(e.nome) + '</p></div>';
  c.innerHTML = topo + tiles + porEnt + cartBairros + cartEntregas + '</div>';
  ligaAcerto(per, e);
}

function ligaAcerto(per, e) {
  const r = ACT.r, c = $('#conteudo');
  $('#acEnt').addEventListener('change', (ev) => { ACT.ent = ev.target.value; desenhaAcerto(per); contaTiles(c); window.scrollTo(0, 0); });
  [$('#acRegra'), $('#acRegra2')].forEach((b) => b && b.addEventListener('click', abreRegraAcerto));
  $('#acImp').addEventListener('click', () => imprimir('<div class="rel">' + $('#acCorpo').innerHTML + (e ? ACT.recibo : '') + '</div>', 'relatorio'));
  const nomeArq = (tipo) => 'acerto-' + tipo + (e ? '-' + semAcento(e.nome).replace(/[^a-z0-9]+/g, '-') : '') + '-' + per.de + (per.de !== per.ate ? '_' + per.ate : '') + '.csv';
  $('#acCsv').addEventListener('click', () => {
    const nomes = new Map(r.entregadores.map((x) => [x.chave, x.nome]));
    baixaCSV(nomeArq('entregas'), ['dia', 'hora', 'pedido', 'entregador', 'bairro', 'cidade', 'km_rota', 'km_ida_e_volta', 'km_origem', 'taxa_cobrada', 'frete_gratis', 'taxa_da_faixa', 'a_repassar', 'minutos_na_rua', 'minutos_ate_entregar', 'total_pedido', 'demonstracao'],
      r.entregas.filter((x) => (e ? x.entregador === e.chave : true)).map((x) => [dataBR(x.dia), hhmm(x.em), x.codigo, x.entregador ? nomes.get(x.entregador) : '', x.bairro, x.cidade, x.kmRota != null ? dec(x.kmRota) : '', x.kmEstimado != null ? dec(x.kmEstimado) : '', x.kmOrigem === 'bairro' ? 'regiao' : x.kmOrigem, dec(x.taxa), x.freteGratis ? 'sim' : 'não', x.taxaFaixa != null ? dec(x.taxaFaixa) : '', x.entregador ? dec(x.repasse) : '', x.rua != null ? x.rua : '', x.tempo != null ? x.tempo : '', dec(x.total), x.demo ? 'sim' : '']));
  });
  $('#acCsvRes').addEventListener('click', () => baixaCSV(nomeArq('resumo'), ['entregador', 'cadastrado', 'entregas', 'dias', 'km_estimado', 'entregas_sem_km', 'km_gps', 'horas_jornada', 'taxas_cobradas', 'fretes_gratis', 'por_entregas', 'diarias', 'a_repassar', 'minutos_na_rua', 'ticket_medio', 'bairros'],
    r.entregadores.filter((x) => (e ? x.chave === e.chave : true)).map((x) => [x.nome, x.id != null ? 'sim' : 'não', x.entregas, x.dias, dec(x.kmEstimado), x.semKm, x.kmGps != null ? dec(x.kmGps) : '', x.horasJornada != null ? dec(x.horasJornada) : '', dec(x.taxas), x.freteGratis, dec(x.porEntregas), dec(x.diarias), dec(x.repasse), x.minutosRua != null ? x.minutosRua : '', x.ticket != null ? dec(x.ticket) : '', x.bairros.map((b) => b.nome + ' (' + b.entregas + ')').join(', ')])));
}

/* ---------- gaveta: regra de pagamento (só administrador) ---------- */
async function abreRegraAcerto() {
  abreGaveta('acerto', '');
  const g = $('#gaveta');
  let j;
  try { j = await api('GET', '/api/acerto/regra'); } catch (er) { g.innerHTML = '<div class="gav-corpo"><p class="alerta">' + esc(er.message) + '</p></div>'; return; }
  const x = j.regra, v = (n) => (n ? String(n.toFixed(2)).replace('.', ',') : '');
  const modo = (id, titulo, txt) => '<label><input type="radio" name="modo" value="' + id + '"' + (x.modo === id ? ' checked' : '') + '><b>' + titulo + '</b><small>' + txt + '</small></label>';
  g.innerHTML = '<header class="gav-topo"><div><span class="gav-cod">Regra de pagamento dos entregadores</span></div><button type="button" class="fechar" data-acao="fechar-gaveta" aria-label="Fechar">×</button></header>' +
    '<div class="gav-corpo"><form class="bloco form" id="acForm"><h4>Quanto cada entrega paga</h4><div class="ac-modos">' +
    modo('taxa', 'A taxa de entrega cobrada', 'O entregador recebe a taxa que o cliente pagou.') +
    modo('fixo', 'Valor fixo por entrega', 'O mesmo valor em qualquer distância.') +
    modo('km', 'Valor por km rodado', 'Km estimado da rota, ida e volta, com um mínimo por entrega.') + '</div>' +
    '<div class="ac-campos">' +
    '<label class="fld" data-mo="taxa">Entrega com frete grátis<select class="campo" name="freteGratis"><option value="faixa"' + (x.freteGratis === 'faixa' ? ' selected' : '') + '>Paga a taxa da faixa de km</option><option value="zero"' + (x.freteGratis === 'zero' ? ' selected' : '') + '>Não paga</option></select></label>' +
    '<label class="fld" data-mo="fixo">Valor por entrega (R$)<input class="campo" name="valorEntrega" inputmode="decimal" value="' + v(x.valorEntrega) + '" placeholder="0,00"></label>' +
    '<label class="fld" data-mo="km">Valor por km (R$)<input class="campo" name="valorKm" inputmode="decimal" value="' + v(x.valorKm) + '" placeholder="0,00"></label>' +
    '<label class="fld" data-mo="km">Mínimo por entrega (R$)<input class="campo" name="minimo" inputmode="decimal" value="' + v(x.minimo) + '" placeholder="0,00"></label>' +
    '<label class="fld">Diária (R$, opcional)<input class="campo" name="diaria" inputmode="decimal" value="' + v(x.diaria) + '" placeholder="0,00"><span class="fld-nota">por dia com pelo menos uma entrega</span></label></div>' +
    '<p class="nota">Vale para todo o relatório, inclusive períodos passados: o acerto é recalculado com a regra atual.</p><p class="erro" id="acErro" role="alert"></p>' +
    '<div class="linha-form"><button class="btn prim" type="submit">Salvar</button></div></form></div>';
  const f = $('#acForm');
  const mostra = () => { const m = f.modo.value; $$('[data-mo]', f).forEach((el) => { el.hidden = el.dataset.mo !== m; }); };
  f.addEventListener('change', mostra); mostra();
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const b = { modo: f.modo.value, freteGratis: f.freteGratis.value, valorEntrega: f.valorEntrega.value || 0, valorKm: f.valorKm.value || 0, minimo: f.minimo.value || 0, diaria: f.diaria.value || 0 };
    try { const res = await api('PUT', '/api/acerto/regra', b); toast('Regra salva: ' + res.texto); fechaGaveta(); if (E.rota === 'acerto') rerender(); }
    catch (er) { $('#acErro').textContent = er.message; }
  });
}
