/* Gestão — módulos adicionais Salão e Rodízio (SALAO.md; servidor em salao.js da raiz). A página "Salão" tem as abas:
   Mapa ao vivo (mesas, chamados, contas abertas, sinal do rodízio), Mesas (cadastro, QR Code e tablet), Cozinha do
   rodízio (a tela do forno: fila por sabor e, com os garçons passando nas mesas, sugestão do próximo sabor, o que está
   passando e o sinal das mesas), Rodízio (modelo, preços, sabores, rotação e doces), Ajustes (taxa de serviço e PIN do tablet) e Relatório. Com o módulo desligado, a
   página mostra o "Quero ativar" (o primeiro pedido libera 30 dias de teste). Aqui também ficam a aba "Assinatura e
   módulos" das Configurações (limites do plano) e as peças do salão usadas no cardápio e no fechamento do dia.
   (Juntado pelo build.js depois de marca.js, no mesmo escopo dos outros arquivos da gestão.) */
NAV[0][1].splice(1, 0, ['salao', 'Salão']);
TITULOS.salao = 'Salão';
ICO.salao = '<rect x="3" y="8" width="18" height="3.2" rx="1.2"/><path d="M6 11.2V20M18 11.2V20M8.5 4.5h7"/>';
ICO.mesa = ICO.salao;
// no menu: com o módulo ligado; desligado, só o administrador vê (para pedir a ativação)
NAV_SE.salao = () => !!E.modulos.salao || !!E.usuario.admin;
ABAS_CFG.push(['assinatura', 'Assinatura e módulos', 'Plano']);
ICO_CFG.assinatura = '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/>';

/* ---------------- peças usadas por outros arquivos (cardápio, quadro, fechamento) ---------------- */
const salaoNoCardapio = () => !!E.modulos.salao;
const OPC_CANAL = [['todos', 'Delivery e salão'], ['delivery', 'Só delivery'], ['salao', 'Só no salão']];
const OPC_SETOR = [['cozinha', 'Cozinha'], ['bar', 'Bar']];
// bebida vai para o bar e o resto para a cozinha, a não ser que o item diga outra coisa (setorDe no servidor)
const setorPadrao = (x) => x.setor || (x.tipo === 'bebida' ? 'bar' : 'cozinha');
const seloCanal = (x) => (x.canal === 'delivery' ? '<i class="cdv-selo canal">só delivery</i>' : x.canal === 'salao' ? '<i class="cdv-selo canal">só no salão</i>' : '');

const SAL = { mapa: null, aba: 'mapa', t: null, relogio: null, filaT: null, relPer: 'hoje', relDe: '', relAte: '', conta: null, assinatura: null };
const linkMesa = (m) => location.origin + '/m/' + m.token;
const NOME_PAG_SAL = { pix: 'Pix', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro', vale: 'Vale-refeição', outro: 'Outro', troco: 'Troco' };
const gavErro = (msg) => '<header class="gav-topo"><div></div><button type="button" class="fechar" data-acao="fechar-gaveta" aria-label="Fechar">×</button></header><div class="gav-corpo"><p class="alerta">' + esc(msg) + '</p></div>';
const listaMesas = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l.join(''));
const plural = (n, um, varios) => num(n) + ' ' + (n === 1 ? um : varios);

async function carregaMapa() {
  SAL.mapa = await api('GET', '/api/salao');
  E.modulos.limiteMesas = SAL.mapa.limiteMesas;
  badgeSalao();
  return SAL.mapa;
}
const chamando = (m) => !!((m.conta && m.conta.chamado) || m.chamadoSemConta);
function badgeSalao() {
  const b = $('#badgeSalao');
  if (!b || !SAL.mapa) return;
  const n = SAL.mapa.mesas.filter(chamando).length;
  b.hidden = !n; b.textContent = n; b.title = n ? plural(n, 'mesa chamando', 'mesas chamando') : '';
}

/* ---------------- avisos ao vivo (evento "salao" do /api/eventos e pedidos de mesa) ---------------- */
// d: { mesa, tipo: aberta | rodada | chamado | conta | atendido | fechada | mudou | mesas | tablet | fatia | pronto | rodizio | pedido | fornada | sinal }
function aoSalao(d) {
  if (!E.modulos.salao || !E.usuario) return;
  d = d || {};
  if ((d.tipo === 'chamado' || d.tipo === 'conta') && E.rota !== 'tv') {
    bip();
    if (E.rota !== 'salao' && !document.hidden) toast(d.tipo === 'conta' ? 'Uma mesa pediu a conta.' : 'Uma mesa está chamando o garçom.');
  }
  clearTimeout(SAL.t);
  SAL.t = setTimeout(async () => {
    try { await carregaMapa(); } catch (e) { return; }
    if (E.rota === 'salao' && SAL.aba === 'mapa') desenhaMapa();
    if (E.rota === 'salao' && SAL.aba === 'mesas' && d.tipo !== 'pedido') redesenhaMesas();
    if (E.rota === 'salao' && SAL.aba === 'cozinha') desenhaFila();
    const g = $('#gaveta');
    if (!g || g.hidden) return;
    if (g.dataset.tipo === 'conta' && d.mesa && String(d.mesa) === g.dataset.mesa) recarregaConta();
    if (g.dataset.tipo === 'mesa' && d.mesa && String(d.mesa) === g.dataset.mesa) { const m = SAL.mapa.mesas.find((x) => String(x.id) === g.dataset.mesa); if (m && m.conta) abreConta(m.conta.id); }
    if (g.dataset.tipo === 'tablet' && d.tipo === 'tablet' && String(d.mesa) === g.dataset.mesa) { const m = SAL.mapa.mesas.find((x) => String(x.id) === g.dataset.mesa); if (m && m.tablet) tabletPareado(m); }
  }, 350);
}
// "ver a conta da mesa" (gaveta do pedido)
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-conta-mesa]');
  if (!a) return;
  e.preventDefault();
  const id = +a.dataset.contaMesa;
  if (E.rota !== 'salao' || SAL.aba !== 'mapa') location.hash = '#/salao/mapa';
  if (id) setTimeout(() => abreConta(id), 120);
});

/* ======================= página ======================= */
const ABAS_SAL = () => {
  const adm = E.usuario.admin, pizza = !ehLanches();
  return [['mapa', 'Mapa ao vivo', 'Mapa'], adm ? ['mesas', 'Mesas e QR Code', 'Mesas'] : null, pizza && E.modulos.rodizio ? ['cozinha', 'Cozinha do rodízio', 'Cozinha'] : null,
    pizza && adm ? ['rodizio', 'Rodízio', 'Rodízio'] : null, adm ? ['ajustes', 'Taxa e tablet', 'Ajustes'] : null, ['relatorio', 'Relatório', 'Relatório']].filter(Boolean);
};
PAGINAS.salao = async () => {
  const c = $('#conteudo');
  clearInterval(SAL.relogio); clearInterval(SAL.filaT);
  if (!E.modulos.salao) { c.innerHTML = '<div class="pg-w">' + (await htmlAtivar('salao')) + '</div>'; return; }
  const abas = ABAS_SAL();
  const aba = abas.some(([id]) => id === E.param) ? E.param : 'mapa';
  SAL.aba = aba;
  const nav = '<nav class="cfg-abas" aria-label="Seções do salão">' + abas.map(([id, n, curto]) => '<a href="#/salao/' + id + '"' + (id === aba ? ' aria-current="page"' : '') + '><span class="cfg-longo">' + esc(n) + '</span><span class="cfg-curto">' + esc(curto) + '</span></a>').join('') + '</nav>';
  if (aba === 'mesas') await salMesas(c, nav);
  else if (aba === 'cozinha') await salCozinha(c, nav);
  else if (aba === 'rodizio') await salRodizio(c, nav);
  else if (aba === 'ajustes') await salAjustes(c, nav);
  else if (aba === 'relatorio') await salRelatorio(c, nav);
  else await salMapa(c, nav);
};

/* ---------------- "Quero ativar" (módulo desligado) ---------------- */
const TXT_MODULO = {
  salao: { titulo: 'Salão: pedidos na mesa', itens: ['QR Code em cada mesa: o cliente vê o cardápio e pede pelo celular, direto para a cozinha', 'Tablet na mesa, pelo navegador (sem app para instalar)', 'Página do garçom no celular: mapa de mesas, chamados, lançar pedidos e fechar a conta', 'Taxa de serviço automática, conta impressa e várias formas de pagamento', 'Relatório do salão: ticket por mesa e por pessoa, tempo de mesa e taxa por garçom'] },
  rodizio: { titulo: 'Rodízio de pizza', itens: ['Preço por pessoa por dia da semana e turno, com faixas para crianças', 'A mesa pede os sabores pelo QR Code ou pelo tablet', 'A cozinha vê os pedidos agrupados por sabor ("calabresa: mesas 3, 7 e 9")', 'Limite de sabores aguardando por mesa, para não sobrar pizza', 'Pessoas, fatias por pessoa e sabores mais pedidos no relatório'] }
};
async function htmlAtivar(cod) {
  let a = SAL.assinatura;
  try { a = SAL.assinatura = await api('GET', '/api/assinatura'); } catch (e) { /* segue com o texto padrão */ }
  const ad = a && (a.adicionais || []).find((x) => x.codigo === cod);
  const t = TXT_MODULO[cod], est = ad && ad.estado;
  const pedido = est && est.situacao === 'pedido', acabou = est && est.situacao === 'teste' && !(ad && ad.ligado);
  const precisaSalao = cod === 'rodizio' && !E.modulos.salao;
  let situacao = '';
  if (pedido) situacao = '<p class="alerta">Pedido enviado em ' + esc(dataBR(String(est.pedidoEm).slice(0, 10))) + '. O suporte vai entrar em contato para liberar o módulo.</p>';
  else if (acabou || (est && est.situacao === 'desligado')) situacao = '<p class="alerta">' + (acabou ? 'O teste grátis acabou em ' + esc(dataBR(est.testeAte)) + '.' : 'O módulo foi desligado.') + ' Os dados (mesas e contas) continuam guardados: peça de novo para voltar a usar.</p>';
  const botao = !E.usuario.admin ? '<p class="nota">Peça para um administrador da loja ativar.</p>'
    : precisaSalao ? '<p class="nota">O Rodízio funciona por cima do Salão: ative o Salão primeiro.</p>'
      : pedido ? '' : '<label class="fld"><span>Quer dizer algo? (opcional)</span><input class="campo" id="ativaObs" maxlength="300" placeholder="Ex.: temos 12 mesas e queremos começar no sábado"></label>' +
        '<div class="linha-form"><button type="button" class="btn prim grande" data-ativar="' + cod + '">Quero ativar o ' + esc(ad ? ad.nome : cod === 'salao' ? 'Salão' : 'Rodízio') + '</button><span class="nota">' + (!ad || ad.podeTestar ? 'Libera na hora: 30 dias grátis para testar.' : 'O suporte recebe o pedido e libera o módulo.') + '</span></div>';
  return '<section class="card ativar"><div class="ativar-topo"><span class="ativar-ico">' + icone('salao') + '</span><div><span class="tag">módulo adicional</span><h3>' + esc(t.titulo) + '</h3><p>' + esc((ad && ad.descricao) || '') + '</p></div></div>' +
    '<ul class="ativar-lista">' + t.itens.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
    (cod === 'salao' && ad && (ad.faixas || []).length ? '<p class="nota">Faixas: ' + ad.faixas.map((f) => (f.mesas ? 'até ' + f.mesas + ' mesas' : 'mesas sem limite')).join(' · ') + '. Os preços ficam com o suporte.</p>' : '') +
    situacao + botao + '</section>';
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-ativar]');
  if (!b) return;
  const cod = b.dataset.ativar, obs = $('#ativaObs') ? $('#ativaObs').value : '';
  b.disabled = true;
  try {
    const r = await api('POST', '/api/assinatura/adicionais/' + cod, { obs });
    SAL.assinatura = r.assinatura;
    if (r.estado && r.estado.situacao === 'teste') {
      toast('Pronto: ' + (cod === 'salao' ? 'Salão' : 'Rodízio') + ' liberado para testar até ' + dataBR(r.estado.testeAte) + '.');
      if (window.PPEfeitos) PPEfeitos.festa(b, { qtd: 36 });
      setTimeout(() => location.reload(), 1600); // o menu e os módulos vêm de novo do /api/eu
    } else { toast('Pedido enviado. O suporte vai entrar em contato.'); rerender(); }
  } catch (er) { toast(er.message); b.disabled = false; }
});

/* ======================= Mapa ao vivo ======================= */
async function salMapa(c, nav) {
  await carregaMapa();
  c.innerHTML = nav + '<div class="pg-w"><div id="salAvisos"></div><div class="tiles" id="salTiles"></div>' +
    '<div class="barra"><p class="nota sal-leg"><i class="lg-livre"></i>livre <i class="lg-ocupada"></i>ocupada <i class="lg-chama"></i>chamando <i class="lg-conta"></i>pediu a conta <i class="lg-cliente"></i>aberta pelo cliente<span class="sal-leg-sinal" id="salLegSinal" hidden>rodízio: <i class="sal-sinal s-sim">Pode trazer</i><i class="sal-sinal s-pausa">Pausa</i><i class="sal-sinal s-doce">Só doce</i></span></p>' +
    '<div class="barra-dir"><a class="btn sm" href="/garcom" target="_blank" rel="noopener">' + icone('mesa') + 'Página do garçom ↗</a>' + (E.usuario.admin ? '<a class="btn sm" href="#/salao/mesas">Mesas e QR Code</a>' : '') + '</div></div>' +
    '<div id="salMapa"></div></div>';
  $('#salMapa').addEventListener('click', (e) => { const b = e.target.closest('[data-mesa]'); if (b) abreMesa(+b.dataset.mesa); });
  desenhaMapa();
  SAL.relogio = setInterval(() => { if (E.rota !== 'salao' || SAL.aba !== 'mapa') { clearInterval(SAL.relogio); return; } desenhaMapa(); }, 30000);
}
function estadoMesa(m) {
  const ct = m.conta;
  if (m.foraDoLimite) return ['fora', 'fora do limite do plano'];
  if (ct && ct.chamado === 'conta') return ['conta', 'pediu a conta há ' + minutosDesde(ct.chamadoEm) + ' min'];
  if ((ct && ct.chamado) || m.chamadoSemConta) return ['chama', 'chamando há ' + minutosDesde((ct && ct.chamadoEm) || m.chamadoSemConta.em) + ' min'];
  if (ct && ct.peloCliente && !ct.garcom) return ['cliente', 'aberta pelo cliente'];
  if (ct) return ['ocupada', 'ocupada há ' + minTxt(minutosDesde(ct.abertaEm))];
  return ['livre', 'livre'];
}
function desenhaMapa() {
  const box = $('#salMapa'), mp = SAL.mapa;
  if (!box || !mp) return;
  const ms = mp.mesas, oc = ms.filter((m) => m.conta);
  if ($('#salLegSinal')) $('#salLegSinal').hidden = !oc.some((m) => m.conta.rodizio && m.conta.sinal);
  const aberto = oc.reduce((s, m) => s + m.conta.total, 0), pessoas = oc.reduce((s, m) => s + (m.conta.pessoas || 0), 0), cham = ms.filter(chamando).length;
  $('#salAvisos').innerHTML = (!mp.ligado ? '<div class="alerta"><b>Módulo Salão desligado.</b> As mesas não recebem pedidos; dá para fechar as contas que ficaram abertas. ' + (E.usuario.admin ? '<a class="link" href="#/configuracoes/assinatura">Ver a assinatura</a>' : '') + '</div>' : '') +
    (mp.ligado && !mp.aberta ? '<p class="nota">Fora do horário de funcionamento: o QR Code das mesas mostra o cardápio, sem o botão de pedir.</p>' : '');
  $('#salTiles').innerHTML = tile({ rotulo: 'Mesas ocupadas', valor: num(oc.length) + ' <small>de ' + num(ms.length) + '</small>', sub: ms.length ? pct(oc.length / ms.length) + ' do salão' : 'cadastre as mesas', heroi: true }) +
    tile({ rotulo: 'Pessoas', valor: num(pessoas), sub: 'nas mesas com o número informado' }) +
    tile({ rotulo: 'Consumo em aberto', valor: brl(aberto), sub: 'com a taxa de serviço' }) +
    tile({ rotulo: 'Chamando', valor: num(cham), sub: cham ? 'veja as mesas em vermelho' : 'nenhuma mesa chamando' });
  if (!ms.length) { box.innerHTML = vazio({ arte: 'pedidos', titulo: 'Nenhuma mesa cadastrada', texto: 'Cadastre as mesas e imprima o QR Code de cada uma. O cliente aponta a câmera, vê o cardápio e pede direto para a cozinha.', acoes: E.usuario.admin ? '<a class="btn sm prim" href="#/salao/mesas">Cadastrar mesas</a>' : '' }); return; }
  const areas = new Map();
  ms.forEach((m) => { const k = m.area || ''; if (!areas.has(k)) areas.set(k, []); areas.get(k).push(m); });
  box.innerHTML = Array.from(areas.entries()).map(([area, l]) => '<section class="sal-area">' + (areas.size > 1 || area ? '<h3 class="mini-tit">' + esc(area || 'Sem área') + ' <small>' + plural(l.filter((m) => m.conta).length, 'ocupada', 'ocupadas') + ' de ' + l.length + '</small></h3>' : '') +
    '<div class="sal-grade">' + l.map(htmlMesaMapa).join('') + '</div></section>').join('');
}
function htmlMesaMapa(m) {
  const [st, txt] = estadoMesa(m), ct = m.conta;
  return '<button type="button" class="sal-mesa st-' + st + '" data-mesa="' + m.id + '" aria-label="Mesa ' + esc(m.numero) + ': ' + esc(txt) + (ct && ct.rodizio && ct.sinal ? ', rodízio: ' + esc((NOME_SINAL[ct.sinal] || ct.sinal).toLowerCase()) : '') + '">' +
    '<span class="sal-topo"><b class="sal-num">' + esc(m.numero) + '</b>' + (ct && ct.rodizio && ct.sinal ? '<i class="sal-sinal s-' + esc(ct.sinal) + '" title="Sinal da mesa no rodízio">' + esc(NOME_SINAL[ct.sinal] || ct.sinal) + '</i>' : '') + (m.tablet ? '<i class="sal-tab" title="Tablet pareado">tablet</i>' : '') + '</span>' +
    '<span class="sal-st">' + esc(txt) + '</span>' +
    (ct ? '<span class="sal-tot">' + brl(ct.total) + '</span><span class="sal-info">' + (ct.pessoas ? plural(ct.pessoas, 'pessoa', 'pessoas') + ' · ' : '') + esc(ct.garcom || 'sem garçom') + '</span>' +
      '<span class="sal-chips">' + (ct.rodizio ? '<i class="tag rod">rodízio</i>' : '') + (ct.naCozinha ? '<i class="tag forno">' + ct.naCozinha + ' na cozinha</i>' : '') + (ct.prontos ? '<i class="tag pronto">' + ct.prontos + ' p/ servir</i>' : '') + (ct.semTaxa ? '<i class="tag">sem taxa</i>' : '') + (ct.impressaEm ? '<i class="tag">conta impressa</i>' : '') + '</span>'
      : '<span class="sal-info">' + plural(m.lugares, 'lugar', 'lugares') + '</span>') + '</button>';
}
function abreMesa(id) {
  const m = SAL.mapa && SAL.mapa.mesas.find((x) => x.id === id);
  if (!m) return;
  if (m.conta) abreConta(m.conta.id, m.id); else abreMesaLivre(m);
}

/* ---------- mesa livre: abrir a conta (pessoas e rodízio) ---------- */
function abreMesaLivre(m) {
  abreGaveta('mesa', m.id);
  const g = $('#gaveta');
  g.dataset.mesa = String(m.id); g.dataset.conta = '';
  const rod = E.modulos.rodizio && SAL.mapa.rodizio;
  g.innerHTML = '<header class="gav-topo"><div><span class="gav-cod">Mesa ' + esc(m.numero) + '</span><span class="st">livre</span></div><button type="button" class="fechar" data-acao="fechar-gaveta" aria-label="Fechar">×</button></header>' +
    '<div class="gav-corpo"><p class="gav-sub">' + esc(m.area || 'Sem área') + ' · ' + plural(m.lugares, 'lugar', 'lugares') + (m.tablet ? ' · tablet pareado' : '') + '</p>' +
    (m.chamadoSemConta ? '<div class="alerta sal-chamado"><b>Chamando o garçom</b> há ' + minutosDesde(m.chamadoSemConta.em) + ' min <button type="button" class="btn sm prim" data-mesa-acao="atendi">Atendi</button></div>' : '') +
    (m.foraDoLimite ? '<p class="alerta">Esta mesa passou do limite de mesas do plano: não recebe pedidos. <a class="link" href="#/configuracoes/assinatura">Pedir mais mesas</a></p>' : '') +
    '<form class="bloco form" id="fAbreMesa"><h4>Abrir a mesa</h4><p class="nota">O primeiro pedido pelo QR Code também abre a conta sozinho.</p>' +
    '<label class="rot">Pessoas na mesa<input class="campo" name="pessoas" type="number" min="1" max="60" inputmode="numeric" placeholder="opcional"></label>' +
    (rod ? '<label class="check"><input type="checkbox" name="rodizio"> Rodízio</label><div class="duas" id="abreRod" hidden><label class="rot">Adultos<input class="campo" name="adultos" type="number" min="0" max="60" inputmode="numeric"></label>' +
      '<label class="rot">Idade das crianças<input class="campo" name="idades" placeholder="ex.: 4, 9" inputmode="numeric"></label></div><p class="nota" id="abreRodNota" hidden>Criança paga pela faixa de idade (Salão → Rodízio). Sem crianças, deixe vazio.</p>' : '') +
    '<div class="linha-form"><button class="btn prim" type="submit"' + (m.foraDoLimite ? ' disabled' : '') + '>Abrir a mesa</button></div></form>' +
    '<section class="bloco"><h4>QR Code e tablet</h4><div class="linha-form"><a class="btn sm" href="' + esc(linkMesa(m)) + '" target="_blank" rel="noopener">Ver o que o cliente vê ↗</a>' + (E.usuario.admin ? '<button type="button" class="btn sm" data-mesa-acao="qr">QR Code</button>' : '') + '</div></section></div>';
  const f = $('#fAbreMesa');
  f.addEventListener('change', (e) => { if (e.target.name === 'rodizio') { $('#abreRod').hidden = !e.target.checked; $('#abreRodNota').hidden = !e.target.checked; } });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = f.querySelector('button[type=submit]'); b.disabled = true;
    const corpo = { pessoas: +f.pessoas.value || null };
    if (f.rodizio && f.rodizio.checked) {
      const idades = idadesDe(f.idades.value);
      if (idades === null) { toast('Idades: só números separados por vírgula (ex.: 4, 9).'); b.disabled = false; return; }
      corpo.rodizio = { adultos: +f.adultos.value || 0, criancas: idades };
      if (!corpo.pessoas) corpo.pessoas = corpo.rodizio.adultos + idades.length;
    }
    try { const r = await api('POST', '/api/salao/mesas/' + m.id + '/abrir', corpo); toast('Mesa ' + m.numero + ' aberta.'); await carregaMapa(); if (SAL.aba === 'mapa') desenhaMapa(); desenhaConta({ conta: r.conta, mesa: m }); }
    catch (er) { toast(er.message); b.disabled = false; }
  });
  g.onclick = async (e) => {
    const b = e.target.closest('[data-mesa-acao]');
    if (!b) return;
    if (b.dataset.mesaAcao === 'qr') { abreQrMesa(m); return; }
    if (b.dataset.mesaAcao === 'atendi') { try { await api('DELETE', '/api/salao/mesas/' + m.id + '/chamado'); m.chamadoSemConta = null; toast('Chamado atendido.'); abreMesaLivre(m); } catch (er) { toast(er.message); } }
  };
}
// "4, 9" → [4, 9]; vazio → []; texto errado → null
function idadesDe(txt) {
  const p = String(txt || '').split(/[,;\s]+/).filter(Boolean);
  if (p.some((x) => !/^\d{1,2}$/.test(x) || +x > 17)) return null;
  return p.map(Number);
}

/* ---------- conta da mesa ---------- */
async function abreConta(contaId, mesaId) {
  abreGaveta('conta', contaId);
  const g = $('#gaveta');
  g.classList.add('larga');
  g.dataset.conta = String(contaId); g.dataset.mesa = String(mesaId || '');
  let j;
  try { j = await api('GET', '/api/salao/contas/' + contaId); } catch (e) { g.innerHTML = gavErro(e.message); return; }
  if (g.dataset.conta !== String(contaId) || g.hidden) return;
  desenhaConta(j);
}
async function recarregaConta() {
  const g = $('#gaveta');
  if (!g || g.hidden || g.dataset.tipo !== 'conta' || !g.dataset.conta) return;
  const f = document.activeElement;
  if (f && g.contains(f) && /INPUT|TEXTAREA|SELECT/.test(f.tagName)) return; // não atrapalha quem digita
  if ($('#fFecha', g) && !$('#fFecha', g).hidden) return; // fechando a conta: segura até terminar
  try { const j = await api('GET', '/api/salao/contas/' + g.dataset.conta); if (g.dataset.conta === String(j.conta.id) && !g.hidden) desenhaConta(j); } catch (e) { /* segue com o que está na tela */ }
}
const nomeTurno = (t) => (t === 'almoco' ? 'almoço' : t === 'jantar' ? 'jantar' : 'todos os turnos');
function desenhaConta(j) {
  const g = $('#gaveta'), c = j.conta, m = j.mesa, aberta = c.situacao === 'aberta', adm = E.usuario.admin;
  SAL.conta = j;
  g.dataset.tipo = 'conta'; g.dataset.conta = String(c.id); g.dataset.mesa = String(m.id);
  g.classList.add('larga');
  const rodadas = c.pedidos.filter((p) => !p.cobrancaRodizio && !p.rodizio);
  const fatias = c.pedidos.filter((p) => p.rodizio);
  const cob = c.pedidos.find((p) => p.cobrancaRodizio && p.status !== 'cancelado');
  const ch = c.chamado ? '<div class="alerta sal-chamado"><b>' + (c.chamado === 'conta' ? 'Pediu a conta' : 'Chamando o garçom') + '</b> há ' + minutosDesde(c.chamadoEm) + ' min <button type="button" class="btn sm prim" data-conta-acao="atender">' + (c.chamado === 'conta' ? 'Fui levar a conta' : 'Atendi') + '</button></div>' : '';
  const acaoPed = (p) => {
    if (!aberta || p.status === 'cancelado' || p.status === 'concluido') return '';
    return (p.status === 'pronto' ? '<button type="button" class="btn sm prim" data-ped-acao="concluido" data-id="' + p.id + '">Servido</button>' : '') +
      (['novo', 'preparo'].includes(p.status) || adm ? '<button type="button" class="link perigo" data-ped-acao="cancelado" data-id="' + p.id + '" data-st="' + p.status + '">cancelar</button>' : '');
  };
  const htmlRodada = (p) => '<li class="sal-rodada' + (p.status === 'cancelado' ? ' canc' : '') + '"><div class="sal-rod-topo"><button type="button" class="link forte" data-acao="abrir-pedido" data-id="' + p.id + '">' + esc(p.codigo) + '</button><span class="nota">' + hhmm(p.criadoEm) + ' · ' + esc(NOME_CANAL[p.canal] || p.canal) + (p.por && p.canal === 'garcom' ? ' (' + esc(p.por) + ')' : '') + (p.apelido ? ' · ' + esc(p.apelido) : '') + '</span>' +
    (p.setor === 'bar' ? '<span class="tag bar">bar</span>' : '') + '<span class="st st-' + p.status + '">' + esc(nomeStatus({ modo: 'mesa', status: p.status })) + '</span><b class="sal-rod-v">' + brl(p.total) + '</b></div>' +
    '<ul class="sal-itens">' + p.itens.map((i) => '<li>' + i.qtd + 'x ' + esc(nomeItem(i)) + (i.detalhe ? ' <small>' + esc(i.detalhe) + '</small>' : '') + (i.obs ? ' <small class="obs">' + esc(i.obs) + '</small>' : '') + '</li>').join('') + '</ul>' +
    (p.status === 'cancelado' && p.motivo ? '<p class="nota">Cancelado: ' + esc(p.motivo) + '</p>' : '') + '<div class="sal-rod-acoes">' + acaoPed(p) + '</div></li>';
  const rod = c.rodizio;
  const htmlRod = rod ? '<section class="bloco"><h4>Rodízio</h4><p><b>' + plural(rod.adultos, 'adulto', 'adultos') + '</b>' + (rod.criancas.length ? ' e <b>' + plural(rod.criancas.length, 'criança', 'crianças') + '</b> (' + rod.criancas.map((x) => x + ' anos').join(', ') + ')' : '') + ' · ' + brl(rod.valor) + '</p>' +
    (cob ? '<p class="nota">' + cob.itens.map((i) => i.qtd + 'x ' + esc(i.nome) + (i.detalhe ? ' (' + esc(i.detalhe) + ')' : '') + ' ' + brl(i.valor)).join(' · ') + '</p>' : '') +
    '<p class="nota">' + plural(fatias.filter((p) => p.status !== 'cancelado').length, 'fatia pedida', 'fatias pedidas') + ' · ' + plural(rod.pendentes.length, 'aguardando', 'aguardando') + ' (máximo ' + rod.maxPendentes + ')' + (rod.pendentes.length ? ': ' + rod.pendentes.map((x) => esc(x.nome.replace(/^Rodízio:\s*/, '')) + ' <i>' + esc(nomeStatus({ modo: 'mesa', status: x.status }).toLowerCase()) + '</i>' + (aberta && x.status === 'pronto' ? ' <button type="button" class="link forte" data-ped-acao="concluido" data-id="' + x.id + '">servido</button>' : '')).join(', ') : '') + '</p>' +
    (aberta ? '<button type="button" class="btn sm" data-conta-acao="rodizio">Mudar as pessoas do rodízio</button>' : '') + '</section>'
    : aberta && E.modulos.rodizio && SAL.mapa && SAL.mapa.rodizio ? '<section class="bloco"><h4>Rodízio</h4><p class="nota">Abra o rodízio com adultos e crianças: só então a mesa pede os sabores.</p><button type="button" class="btn sm" data-conta-acao="rodizio">Abrir o rodízio</button></section>' : '';
  const outrasLivres = (SAL.mapa ? SAL.mapa.mesas : []).filter((x) => !x.conta && x.id !== m.id && !x.foraDoLimite);
  const outrasOcup = (SAL.mapa ? SAL.mapa.mesas : []).filter((x) => x.conta && x.id !== m.id);
  g.innerHTML = '<header class="gav-topo"><div><span class="gav-cod">Mesa ' + esc(m.numero) + '</span><span class="st ' + (aberta ? 'st-preparo' : 'st-concluido') + '">' + (aberta ? 'conta aberta' : c.situacao === 'cancelada' ? 'cancelada' : 'fechada') + '</span>' + (c.peloCliente ? '<span class="tag primeiro">aberta pelo cliente</span>' : '') + '</div><button type="button" class="fechar" data-acao="fechar-gaveta" aria-label="Fechar">×</button></header>' +
    '<div class="gav-corpo"><p class="gav-sub">Aberta às ' + hhmm(c.abertaEm) + (aberta ? ' · há ' + minTxt(minutosDesde(c.abertaEm)) : c.fechadaEm ? ' · fechada às ' + hhmm(c.fechadaEm) + (c.fechadaPor ? ' por ' + esc(c.fechadaPor) : '') : '') + ' · garçom: ' + esc(c.garcom || '—') + ' · ' + (c.pessoas ? plural(c.pessoas, 'pessoa', 'pessoas') : 'pessoas não informadas') +
    (aberta ? ' <button type="button" class="link" data-conta-acao="pessoas">mudar</button>' : '') + '</p>' + ch +
    '<div class="mini-tiles"><div><span>Consumo</span><b>' + brl(c.subtotal) + '</b></div><div><span>Taxa de serviço' + (c.semTaxa ? '' : ' (' + num(c.taxaPct, c.taxaPct % 1 ? 1 : 0) + '%)') + '</span><b>' + (c.semTaxa ? 'retirada' : brl(c.taxa)) + '</b></div><div><span>Total' + (c.desconto ? ' (−' + brl(c.desconto) + ')' : '') + '</span><b>' + brl(c.total) + '</b></div></div>' +
    (c.semTaxa ? '<p class="nota">Taxa retirada' + (c.semTaxaPor ? ' por ' + esc(c.semTaxaPor) : '') + (c.semTaxaEm ? ' às ' + hhmm(c.semTaxaEm) : '') + '.</p>' : '') +
    (aberta ? '<div class="gav-acoes"><button type="button" class="btn prim" data-conta-acao="fechar">Fechar a conta</button><button type="button" class="btn" data-conta-acao="imprimir">' + icone('imprimir') + 'Imprimir a conta</button>' +
      '<button type="button" class="btn sm" data-conta-acao="taxa">' + (c.semTaxa ? 'Voltar a taxa' : 'Tirar a taxa') + '</button></div>'
      : '<div class="gav-acoes"><button type="button" class="btn" data-conta-acao="imprimir">' + icone('imprimir') + 'Imprimir a conta</button></div>' + (c.pagamentos && c.pagamentos.length ? '<p class="nota">Pagamento: ' + c.pagamentos.map((x) => esc(NOME_PAG_SAL[x.forma] || x.forma) + ' ' + brl(Math.abs(x.valor))).join(' · ') + '</p>' : '') + (c.motivo ? '<p class="nota">Motivo: ' + esc(c.motivo) + '</p>' : '')) +
    '<form class="bloco form sal-fecha" id="fFecha" hidden></form>' +
    '<div class="sal-dividir"><label class="sel"><span>Dividir por</span><input class="campo" id="divN" type="number" min="2" max="60" inputmode="numeric" value="' + (c.pessoas && c.pessoas > 1 ? c.pessoas : '') + '" placeholder="pessoas"></label><b id="divV"></b></div>' +
    htmlRod +
    '<section class="bloco"><h4>Pedidos da mesa (' + rodadas.length + ')</h4>' + (rodadas.length ? '<ol class="sal-rodadas">' + rodadas.map(htmlRodada).join('') + '</ol>' : '<p class="nota">Nenhum pedido ainda.</p>') + '</section>' +
    (aberta ? '<section class="bloco form"><h4>Mesa</h4><div class="duas"><label class="rot">Trocar de mesa<select class="campo" id="selTransf"><option value="">Escolha a mesa livre…</option>' + outrasLivres.map((x) => '<option value="' + x.id + '">Mesa ' + esc(x.numero) + '</option>').join('') + '</select></label>' +
      '<label class="rot">Juntar outra mesa nesta<select class="campo" id="selJunta"><option value="">Escolha a mesa ocupada…</option>' + outrasOcup.map((x) => '<option value="' + x.conta.id + '">Mesa ' + esc(x.numero) + ' · ' + brl(x.conta.total) + '</option>').join('') + '</select></label></div>' +
      '<p class="nota">Lançar um pedido para a mesa: pela <a class="link" href="/garcom" target="_blank" rel="noopener">página do garçom</a>, ou o cliente pelo QR Code.</p>' +
      (adm ? '<button type="button" class="link perigo" data-conta-acao="cancelar">Cancelar a conta (trote ou mesa que foi embora sem pedir)</button>' : '') + '</section>' : '') +
    ((c.historico || []).length ? '<details class="bloco"><summary><b>Histórico da conta</b></summary><ol class="linha-tempo">' + c.historico.slice().reverse().map((h) => '<li><b>' + esc(h.oque) + '</b><span>' + hhmm(h.em) + (h.por ? ' · ' + esc(h.por) : '') + '</span></li>').join('') + '</ol></details>' : '') + '</div>';
  const divide = () => { const n = +$('#divN').value; $('#divV').textContent = n >= 2 ? brl(Math.ceil((c.total / n) * 100) / 100) + ' por pessoa' : ''; };
  $('#divN').addEventListener('input', divide); divide();
  const st = $('#selTransf');
  if (st) st.addEventListener('change', async () => {
    if (!st.value) return;
    const dest = outrasLivres.find((x) => String(x.id) === st.value);
    if (!confirm('Passar a conta da mesa ' + m.numero + ' para a mesa ' + dest.numero + '?')) { st.value = ''; return; }
    try { await api('POST', '/api/salao/contas/' + c.id + '/transferir', { mesaId: +st.value }); toast('Conta passou para a mesa ' + dest.numero + '.'); await carregaMapa(); if (SAL.aba === 'mapa') desenhaMapa(); abreConta(c.id, dest.id); } catch (er) { toast(er.message); st.value = ''; }
  });
  const sj = $('#selJunta');
  if (sj) sj.addEventListener('change', async () => {
    if (!sj.value) return;
    const o = outrasOcup.find((x) => String(x.conta.id) === sj.value);
    if (!confirm('Juntar a conta da mesa ' + o.numero + ' (' + brl(o.conta.total) + ') nesta mesa ' + m.numero + '? A mesa ' + o.numero + ' fica livre.')) { sj.value = ''; return; }
    try { await api('POST', '/api/salao/contas/' + c.id + '/juntar', { contaId: +sj.value }); toast('Mesas juntadas.'); await carregaMapa(); if (SAL.aba === 'mapa') desenhaMapa(); abreConta(c.id, m.id); } catch (er) { toast(er.message); sj.value = ''; }
  });
  g.onclick = (e) => acaoConta(e, j);
}
async function acaoConta(e, j) {
  const c = j.conta, m = j.mesa;
  const pb = e.target.closest('[data-ped-acao]');
  if (pb) {
    const para = pb.dataset.pedAcao, corpo = { status: para };
    if (para === 'cancelado') {
      const forno = !['novo', 'preparo'].includes(pb.dataset.st);
      const mot = prompt(forno ? 'O pedido já foi para o forno. Motivo do cancelamento:' : 'Cancelar este pedido da mesa? Motivo (opcional):', '');
      if (mot === null) return;
      if (forno && !mot.trim()) { toast('Informe o motivo.'); return; }
      corpo.motivo = mot;
    }
    pb.disabled = true;
    try { await api('POST', '/api/salao/pedidos/' + pb.dataset.id, corpo); toast(para === 'concluido' ? 'Servido.' : 'Pedido cancelado.'); abreConta(c.id, m.id); } catch (er) { toast(er.message); pb.disabled = false; }
    return;
  }
  const b = e.target.closest('[data-conta-acao]');
  if (!b) return;
  const a = b.dataset.contaAcao, url = '/api/salao/contas/' + c.id;
  const refaz = async (msg) => { if (msg) toast(msg); await carregaMapa().catch(() => {}); if (E.rota === 'salao' && SAL.aba === 'mapa') desenhaMapa(); abreConta(c.id, m.id); };
  try {
    if (a === 'atender') { await api('POST', url + '/atender', {}); await refaz('Chamado atendido.'); }
    else if (a === 'taxa') {
      if (!c.semTaxa && !confirm('Tirar a taxa de serviço desta conta? Fica registrado quem tirou.')) return;
      await api('POST', url + '/taxa', { semTaxa: !c.semTaxa }); await refaz(c.semTaxa ? 'Taxa de serviço de volta.' : 'Taxa de serviço retirada.');
    } else if (a === 'pessoas') {
      const n = prompt('Quantas pessoas na mesa ' + m.numero + '?', c.pessoas || '');
      if (n === null) return;
      await api('POST', url + '/pessoas', { pessoas: +n || 0 }); await refaz();
    } else if (a === 'rodizio') {
      const ad = prompt('Rodízio da mesa ' + m.numero + ': quantos adultos?', c.rodizio ? c.rodizio.adultos : (c.pessoas || ''));
      if (ad === null) return;
      const id = prompt('Idade das crianças, separadas por vírgula (vazio se não tiver):', c.rodizio ? c.rodizio.criancas.join(', ') : '');
      if (id === null) return;
      const idades = idadesDe(id);
      if (idades === null) { toast('Idades: só números separados por vírgula (ex.: 4, 9).'); return; }
      await api('POST', url + '/rodizio', { adultos: +ad || 0, criancas: idades }); await refaz(c.rodizio ? 'Rodízio atualizado.' : 'Rodízio aberto: a mesa já pode pedir os sabores.');
    } else if (a === 'imprimir') {
      imprimir(htmlContaImpressa(j), 'comanda');
      if (c.situacao === 'aberta') api('POST', url + '/impressa', {}).catch(() => {});
    } else if (a === 'cancelar') {
      const mot = prompt('Cancelar a conta da mesa ' + m.numero + '? Todos os pedidos dela são cancelados. Motivo:', 'trote');
      if (mot === null) return;
      await api('POST', url + '/cancelar', { motivo: mot }); toast('Conta cancelada.'); await carregaMapa(); if (SAL.aba === 'mapa') desenhaMapa(); fechaGaveta();
    } else if (a === 'fechar') formFecha(j);
  } catch (er) { toast(er.message); }
}
// fechar a conta: uma ou mais formas de pagamento; o troco sai sozinho; desconto só o administrador
function formFecha(j) {
  const c = j.conta, m = j.mesa, f = $('#fFecha'), adm = E.usuario.admin;
  let linhas = [{ forma: 'pix', valor: c.total }], desconto = c.desconto || 0;
  const total = () => Math.max(0, Math.round((c.subtotal + c.taxa - desconto) * 100) / 100);
  const desenha = () => {
    const pago = linhas.reduce((s, x) => s + (+x.valor || 0), 0), falta = Math.round((total() - pago) * 100) / 100;
    f.innerHTML = '<h4>Fechar a conta da mesa ' + esc(m.numero) + '</h4>' +
      (adm ? '<label class="rot">Desconto R$<input class="campo" data-fecha="desconto" type="number" min="0" step="0.5" inputmode="decimal" value="' + (desconto || '') + '" placeholder="0"></label>' : '') +
      '<p>Total a receber: <b>' + brl(total()) + '</b></p>' +
      linhas.map((x, i) => '<div class="sal-pag"><select class="campo" data-fecha="forma" data-i="' + i + '">' + ['pix', 'credito', 'debito', 'dinheiro', 'vale', 'outro'].map((k) => '<option value="' + k + '"' + (x.forma === k ? ' selected' : '') + '>' + NOME_PAG_SAL[k] + '</option>').join('') + '</select>' +
        '<input class="campo" data-fecha="valor" data-i="' + i + '" type="number" min="0" step="0.01" inputmode="decimal" value="' + (x.valor || '') + '" aria-label="Valor">' + (linhas.length > 1 ? '<button type="button" class="btn sm quadrado" data-fecha-tira="' + i + '" aria-label="Tirar esta forma">×</button>' : '') + '</div>').join('') +
      '<button type="button" class="link" data-fecha-mais>+ outra forma de pagamento</button>' +
      '<p class="' + (falta > 0.009 ? 'ruim' : 'nota') + '" id="fechaFalta">' + (falta > 0.009 ? 'Faltam ' + brl(falta) : falta < -0.009 ? 'Troco: ' + brl(-falta) : 'Valor certo.') + '</p>' +
      '<div class="linha-form"><button type="submit" class="btn prim">Fechar e liberar a mesa</button><button type="button" class="btn sm" data-fecha-cancela>Voltar</button></div>';
  };
  const atualizaFalta = () => { const pago = linhas.reduce((s, x) => s + (+x.valor || 0), 0), falta = Math.round((total() - pago) * 100) / 100, p = $('#fechaFalta'); if (p) { p.className = falta > 0.009 ? 'ruim' : 'nota'; p.textContent = falta > 0.009 ? 'Faltam ' + brl(falta) : falta < -0.009 ? 'Troco: ' + brl(-falta) : 'Valor certo.'; } };
  f.hidden = false; desenha();
  f.scrollIntoView({ block: 'nearest', behavior: REDUZ ? 'auto' : 'smooth' });
  f.oninput = (e) => { const t = e.target; if (t.dataset.fecha === 'valor') { linhas[+t.dataset.i].valor = +t.value || 0; atualizaFalta(); } };
  f.onchange = (e) => {
    const t = e.target;
    if (t.dataset.fecha === 'forma') linhas[+t.dataset.i].forma = t.value;
    if (t.dataset.fecha === 'desconto') { desconto = Math.max(0, +t.value || 0); if (linhas.length === 1) linhas[0].valor = total(); desenha(); }
  };
  f.onclick = (e) => {
    if (e.target.closest('[data-fecha-mais]')) { const pago = linhas.reduce((s, x) => s + (+x.valor || 0), 0); linhas.push({ forma: 'dinheiro', valor: Math.max(0, Math.round((total() - pago) * 100) / 100) }); desenha(); }
    const tira = e.target.closest('[data-fecha-tira]'); if (tira) { linhas.splice(+tira.dataset.fechaTira, 1); desenha(); }
    if (e.target.closest('[data-fecha-cancela]')) { f.hidden = true; f.innerHTML = ''; }
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const b = f.querySelector('button[type=submit]'); b.disabled = true;
    const corpo = { pagamentos: linhas.filter((x) => +x.valor > 0) };
    if (adm && desconto !== (c.desconto || 0)) corpo.desconto = desconto;
    const envia = async (mesmoAssim) => {
      try {
        const r = await api('POST', '/api/salao/contas/' + c.id + '/fechar', Object.assign({}, corpo, mesmoAssim ? { mesmoAssim: true } : {}));
        toast('Conta da mesa ' + m.numero + ' fechada.' + (r.troco > 0 ? ' Troco: ' + brl(r.troco) + '.' : ''));
        await carregaMapa().catch(() => {}); if (E.rota === 'salao' && SAL.aba === 'mapa') desenhaMapa();
        desenhaConta({ conta: r.conta, mesa: m });
        if (confirm('Imprimir a conta fechada?')) imprimir(htmlContaImpressa({ conta: r.conta, mesa: m }), 'comanda');
      } catch (er) {
        if (er.status === 409 && er.dados && er.dados.pendentes && !mesmoAssim) { if (confirm(er.message)) return envia(true); }
        else toast(er.message);
        b.disabled = false;
      }
    };
    envia(false);
  };
}
// conta impressa (bobina de 58 ou 80 mm, pela impressão do navegador): não é documento fiscal
function htmlContaImpressa(j) {
  const c = j.conta, m = j.mesa;
  const itens = new Map();
  for (const p of c.pedidos) {
    if (p.status === 'cancelado' || p.rodizio) continue;
    for (const i of p.itens) { const k = i.nome + '|' + (i.detalhe || '') + '|' + (i.qtd ? i.valor / i.qtd : 0); const x = itens.get(k) || { nome: i.nome, detalhe: i.detalhe, qtd: 0, valor: 0 }; x.qtd += i.qtd; x.valor += i.valor; itens.set(k, x); }
  }
  let h = '<div class="cmd"><b class="cmd-loja">' + esc(nomeLoja()) + '</b><div class="cmd-cod">MESA ' + esc(m.numero) + '</div><div>' + esc(dataBR(String(c.abertaEm).slice(0, 10) === E.hoje ? E.hoje : String(c.abertaEm).slice(0, 10))) + ' · ' + hhmm(c.abertaEm) + (c.fechadaEm ? ' a ' + hhmm(c.fechadaEm) : '') + (c.pessoas ? ' · ' + plural(c.pessoas, 'pessoa', 'pessoas') : '') + '</div><hr>';
  itens.forEach((x) => { h += '<div class="cmd-v"><span>' + x.qtd + 'x ' + esc(x.nome) + (x.detalhe ? ' (' + esc(x.detalhe) + ')' : '') + '</span><span>' + brl(x.valor) + '</span></div>'; });
  h += '<hr><div class="cmd-v"><span>Consumo</span><span>' + brl(c.subtotal) + '</span></div>' + (c.semTaxa ? '' : '<div class="cmd-v"><span>Serviço (' + num(c.taxaPct, c.taxaPct % 1 ? 1 : 0) + '%, opcional)</span><span>' + brl(c.taxa) + '</span></div>') + (c.desconto ? '<div class="cmd-v"><span>Desconto</span><span>−' + brl(c.desconto) + '</span></div>' : '');
  h += '<div class="cmd-v cmd-total"><span>TOTAL</span><span>' + brl(c.total) + '</span></div>';
  if (c.pessoas > 1) h += '<div class="cmd-v"><span>Por pessoa (' + c.pessoas + ')</span><span>' + brl(Math.ceil((c.total / c.pessoas) * 100) / 100) + '</span></div>';
  if (c.pagamentos && c.pagamentos.length) h += '<hr>' + c.pagamentos.map((x) => '<div class="cmd-v"><span>' + esc(NOME_PAG_SAL[x.forma] || x.forma) + '</span><span>' + brl(Math.abs(x.valor)) + '</span></div>').join('');
  return h + '<hr><div style="text-align:center">' + (c.garcom ? 'Garçom: ' + esc(c.garcom) + '<br>' : '') + 'NÃO É DOCUMENTO FISCAL</div></div>';
}

/* ======================= Mesas e QR Code ======================= */
async function salMesas(c, nav) {
  await carregaMapa();
  c.innerHTML = nav + '<div class="pg-w" id="salMesasBox"></div>';
  redesenhaMesas();
}
function redesenhaMesas() {
  const box = $('#salMesasBox'), mp = SAL.mapa;
  if (!box || !mp) return;
  const ms = mp.mesas, max = mp.limiteMesas, n = ms.length, cheio = !!(max && n >= max), cabem = max ? Math.max(0, max - n) : 200;
  const areas = Array.from(new Set(ms.map((m) => m.area).filter(Boolean)));
  const modo = SAL.modoCad || 'varias';
  const prox = ms.reduce((a, m) => Math.max(a, /^\d+$/.test(m.numero) ? +m.numero : 0), 0) + 1;
  const tabelaMesas = '<section class="card sal-mesas"><div class="card-topo"><div><h3>Mesas do salão</h3><p>' + (max ? '<b>' + num(n) + ' de ' + num(max) + '</b> mesas do plano' : num(n) + ' mesas · plano sem limite de mesas') + '</p></div>' +
    '<div class="linha-form">' + (areas.length > 1 ? '<select class="campo" id="qrArea" aria-label="Área para imprimir"><option value="">Todas as áreas</option>' + areas.map((a) => '<option>' + esc(a) + '</option>').join('') + '</select>' : '') + '<button type="button" class="btn sm prim" id="qrTodas"' + (n ? '' : ' disabled') + '>' + icone('imprimir') + 'Imprimir QR das mesas</button></div></div>' +
    (max ? medidor(n, max) : '') +
    (cheio ? '<p class="alerta">A loja chegou ao limite de ' + num(max) + ' mesas do plano. <a class="link forte" href="#/configuracoes/assinatura">Pedir mais mesas</a></p>' : '') +
    (ms.some((m) => m.foraDoLimite) ? '<p class="alerta">As mesas marcadas "fora do limite" não recebem pedidos: tire mesas do salão ou peça mais mesas.</p>' : '') +
    (n ? '<div class="tab-wrap"><table class="tab sal-tab"><thead><tr><th>Ordem</th><th>Mesa</th><th>Área</th><th class="n">Lugares</th><th>Tablet</th><th></th></tr></thead><tbody>' +
      ms.map((m, i) => '<tr data-id="' + m.id + '"' + (m.foraDoLimite ? ' class="canc"' : '') + '><td class="cd-acoes-l"><button type="button" class="btn sm quadrado" data-mesas="sobe" aria-label="Subir"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="btn sm quadrado" data-mesas="desce" aria-label="Descer"' + (i < n - 1 ? '' : ' disabled') + '>↓</button></td>' +
        '<td><input class="campo sal-num-in" data-mesa-campo="numero" value="' + esc(m.numero) + '" maxlength="12" aria-label="Número ou nome da mesa">' + (m.foraDoLimite ? ' <span class="tag">fora do limite</span>' : '') + '</td>' +
        '<td><input class="campo" data-mesa-campo="area" value="' + esc(m.area) + '" maxlength="40" list="salAreas" aria-label="Área"></td>' +
        '<td class="n"><input class="campo cd-preco" data-mesa-campo="lugares" type="number" min="1" max="40" value="' + m.lugares + '" aria-label="Lugares"></td>' +
        '<td>' + (m.tablet ? '<span class="st st-pronto" title="' + (m.tablet.visto ? 'visto ' + esc(quando(m.tablet.visto)) : '') + '">pareado</span> <button type="button" class="link" data-mesas="desparear">desparear</button>' : '<button type="button" class="btn sm" data-mesas="tablet">Parear tablet</button>') + '</td>' +
        '<td class="cd-acoes-l"><button type="button" class="btn sm" data-mesas="qr">QR Code</button><button type="button" class="btn sm perigo" data-mesas="tirar">Tirar do salão</button></td></tr>').join('') +
      '</tbody></table></div><datalist id="salAreas">' + areas.map((a) => '<option value="' + esc(a) + '">').join('') + '</datalist>' : vazio({ arte: 'pedidos', compacto: true, titulo: 'Nenhuma mesa ainda', texto: 'Cadastre acima. Depois imprima a folha com o QR Code de cada mesa.' })) + '</section>';
  box.innerHTML = '<div class="grade-2"><section class="card"><h3>Cadastrar mesas</h3><div class="seg-ctrl" role="group" aria-label="Como cadastrar">' + [['varias', 'Várias de uma vez'], ['uma', 'Uma mesa']].map(([v, t]) => '<button type="button" data-cad="' + v + '" aria-pressed="' + (modo === v) + '">' + t + '</button>').join('') + '</div>' +
    '<form class="form sal-cad" id="fMesas">' + (modo === 'varias' ? '<div class="duas"><label class="rot">Quantas<input class="campo" name="quantidade" type="number" min="1" max="' + Math.min(200, cabem) + '" value="' + Math.min(cheio ? 0 : 10, cabem) + '" inputmode="numeric"></label><label class="rot">Começando no número<input class="campo" name="inicio" type="number" min="1" value="' + prox + '" inputmode="numeric"></label></div>'
      : '<label class="rot">Número ou nome<input class="campo" name="numero" maxlength="12" value="' + prox + '" placeholder="ex.: 12 ou Varanda 3"></label>') +
    '<div class="duas"><label class="rot">Área<input class="campo" name="area" maxlength="40" list="salAreas" placeholder="ex.: Salão, Varanda"></label><label class="rot">Lugares<input class="campo" name="lugares" type="number" min="1" max="40" value="4" inputmode="numeric"></label></div>' +
    '<div class="linha-form"><button type="submit" class="btn prim"' + (cheio ? ' disabled' : '') + '>Cadastrar</button>' + (max ? '<span class="nota">' + (cheio ? 'Limite do plano atingido.' : 'Cabem mais ' + plural(cabem, 'mesa', 'mesas') + ' no plano.') + '</span>' : '') + '</div></form></section>' +
    '<section class="card"><h3>Tablet na mesa</h3><p class="nota">No tablet, abra <b>' + esc(location.origin) + '/tablet</b> no navegador e digite o código que aparece em "Parear tablet". O tablet fica preso àquela mesa até ser despareado. O PIN para sair do modo mesa fica em <a class="link" href="#/salao/ajustes">Taxa e tablet</a>.</p></section></div>' + tabelaMesas;
  box.onclick = acaoMesas; box.onchange = mudaMesa;
  $$('[data-cad]', box).forEach((b) => b.addEventListener('click', () => { SAL.modoCad = b.dataset.cad; redesenhaMesas(); }));
  $('#fMesas').addEventListener('submit', cadastraMesas);
  $('#qrTodas').addEventListener('click', () => { const a = $('#qrArea') ? $('#qrArea').value : ''; imprimeQr(ms.filter((m) => !a || m.area === a)); });
}
async function cadastraMesas(e) {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button[type=submit]');
  const corpo = { area: f.area.value.trim(), lugares: +f.lugares.value || 4 };
  if (f.quantidade) { corpo.quantidade = +f.quantidade.value; corpo.inicio = +f.inicio.value || 1; if (!(corpo.quantidade > 0)) { toast('Quantas mesas?'); return; } }
  else { corpo.numero = f.numero.value.trim(); if (!corpo.numero) { toast('Informe o número ou o nome da mesa.'); return; } }
  b.disabled = true;
  try { const r = await api('POST', '/api/salao/mesas', corpo); toast(plural(r.mesas.length, 'mesa cadastrada', 'mesas cadastradas') + '. Imprima o QR Code delas.'); await carregaMapa(); redesenhaMesas(); }
  catch (er) { toast(er.message); b.disabled = false; }
}
async function mudaMesa(e) {
  const t = e.target, campo = t.dataset.mesaCampo;
  if (!campo) return;
  const id = +t.closest('tr').dataset.id;
  const v = campo === 'lugares' ? +t.value : t.value.trim();
  if (campo === 'numero' && !v) { toast('A mesa precisa de um número ou nome.'); redesenhaMesas(); return; }
  try { await api('PATCH', '/api/salao/mesas/' + id, { [campo]: v }); toast('Salvo.'); await carregaMapa(); if (campo !== 'lugares') redesenhaMesas(); }
  catch (er) { toast(er.message); await carregaMapa().catch(() => {}); redesenhaMesas(); }
}
async function acaoMesas(e) {
  const b = e.target.closest('[data-mesas]');
  if (!b) return;
  const id = +b.closest('tr').dataset.id, ms = SAL.mapa.mesas, i = ms.findIndex((x) => x.id === id), m = ms[i], a = b.dataset.mesas;
  try {
    if (a === 'qr') abreQrMesa(m);
    else if (a === 'tablet') pareiaTablet(m);
    else if (a === 'desparear') {
      if (!confirm('Desparear o tablet da mesa ' + m.numero + '? Ele volta para a tela de parear.')) return;
      await api('DELETE', '/api/salao/mesas/' + id + '/tablet'); toast('Tablet despareado.'); await carregaMapa(); redesenhaMesas();
    } else if (a === 'tirar') {
      if (!confirm('Tirar a mesa ' + m.numero + ' do salão? O QR Code dela para de funcionar.')) return;
      await api('PATCH', '/api/salao/mesas/' + id, { ativo: false }); toast('Mesa ' + m.numero + ' saiu do salão.'); await carregaMapa(); redesenhaMesas();
    } else if (a === 'sobe' || a === 'desce') {
      // nova ordem: troca com a vizinha e grava 1, 2, 3… só nas que mudaram
      const l = ms.slice(), j = a === 'sobe' ? i - 1 : i + 1;
      if (j < 0 || j >= l.length) return;
      [l[i], l[j]] = [l[j], l[i]];
      b.disabled = true;
      for (const [k, x] of l.entries()) if (x.ordem !== k + 1) await api('PATCH', '/api/salao/mesas/' + x.id, { ordem: k + 1 });
      await carregaMapa(); redesenhaMesas();
    }
  } catch (er) { toast(er.message); }
}
// gaveta do QR Code de uma mesa: o link, imprimir só esta e "código novo" (QR que vazou)
function abreQrMesa(m) {
  abreGaveta('qr', m.id);
  const g = $('#gaveta');
  g.dataset.mesa = String(m.id);
  const desenha = () => {
    g.innerHTML = '<header class="gav-topo"><div><span class="gav-cod">QR Code da mesa ' + esc(m.numero) + '</span></div><button type="button" class="fechar" data-acao="fechar-gaveta" aria-label="Fechar">×</button></header>' +
      '<div class="gav-corpo"><div class="ent-qr sal-qr" id="qrMesa"></div><p class="sal-link"><a href="' + esc(linkMesa(m)) + '" target="_blank" rel="noopener">' + esc(linkMesa(m)) + '</a></p>' +
      '<div class="linha-form"><button type="button" class="btn prim" data-qr="imprimir">' + icone('imprimir') + 'Imprimir só esta</button><button type="button" class="btn" data-qr="copiar">Copiar o link</button></div>' +
      '<section class="bloco"><h4>O QR vazou?</h4><p class="nota">Se a foto do QR foi parar na internet, gere um código novo: o QR antigo para de funcionar e você imprime o novo.</p><button type="button" class="btn sm perigo" data-qr="novo">Gerar código novo</button></section></div>';
    qrEm($('#qrMesa'), linkMesa(m), 'Mesa ' + m.numero);
  };
  desenha();
  g.onclick = async (e) => {
    const b = e.target.closest('[data-qr]');
    if (!b) return;
    if (b.dataset.qr === 'imprimir') imprimeQr([m]);
    else if (b.dataset.qr === 'copiar') (navigator.clipboard ? navigator.clipboard.writeText(linkMesa(m)) : Promise.reject()).then(() => toast('Link copiado.'), () => prompt('Copie o link:', linkMesa(m)));
    else if (b.dataset.qr === 'novo') {
      if (!confirm('Gerar um QR Code novo para a mesa ' + m.numero + '? O QR impresso hoje para de funcionar.')) return;
      try { const r = await api('POST', '/api/salao/mesas/' + m.id + '/qr'); m.token = r.mesa.token; toast('Código novo. Imprima o QR desta mesa.'); desenha(); carregaMapa().catch(() => {}); } catch (er) { toast(er.message); }
    }
  };
}
// folha A4 com um cartão por mesa: logo e nome da loja, "Mesa N", o QR grande e "Aponte a câmera para pedir"
async function imprimeQr(lista) {
  if (!lista.length) return;
  toast('Montando a folha…');
  let svgs;
  try { svgs = await Promise.all(lista.map((m) => qrSvg(linkMesa(m), 1))); } catch (e) { toast(e.message || 'O QR Code não carregou.'); return; }
  const logo = LOGOS.h || LOGOS.v || '';
  if (logo) await new Promise((ok) => { const i = new Image(); i.onload = i.onerror = ok; i.src = logo; setTimeout(ok, 3000); });
  imprimir('<div class="qr-folha">' + lista.map((m, k) => '<div class="qr-cartao">' + (logo ? '<img class="qr-logo" src="' + esc(logo) + '" alt="">' : '<b class="qr-loja">' + esc(nomeLoja()) + '</b>') +
    '<b class="qr-mesa">Mesa ' + esc(m.numero) + '</b><div class="qr-cod">' + svgs[k] + '</div><p class="qr-txt">Aponte a câmera para pedir</p>' + (m.area ? '<small class="qr-area">' + esc(m.area) + '</small>' : '') + '</div>').join('') + '</div>', 'qr-mesas');
}
// parear o tablet: código de 6 números, vale 15 minutos; o tablet abre <site>/tablet e digita o código
async function pareiaTablet(m) {
  abreGaveta('tablet', m.id);
  const g = $('#gaveta');
  g.dataset.mesa = String(m.id);
  let r;
  try { r = await api('POST', '/api/salao/mesas/' + m.id + '/tablet'); } catch (e) { g.innerHTML = gavErro(e.message); return; }
  if (g.dataset.mesa !== String(m.id) || g.hidden) return;
  const fim = Date.parse(r.expira), local = /^(localhost|127\.|\[::1\])/.test(location.hostname) || /\.localhost$/.test(location.hostname);
  g.innerHTML = '<header class="gav-topo"><div><span class="gav-cod">Parear o tablet da mesa ' + esc(m.numero) + '</span></div><button type="button" class="fechar" data-acao="fechar-gaveta" aria-label="Fechar">×</button></header>' +
    '<div class="gav-corpo par"><ol class="par-passos"><li><b>No tablet, abra o navegador neste endereço</b><span class="sal-link"><b>' + esc(location.origin) + '/tablet</b></span><div class="ent-qr" id="parQrTab"></div>' + (local ? '<span class="ruim">Este endereço só funciona neste computador: abra a gestão pelo endereço da loja.</span>' : '') + '</li>' +
    '<li><b>Digite este código</b><div class="par-codigo" aria-label="Código de pareamento">' + r.codigo.split('').map((d, i) => '<span style="--i:' + i + '">' + d + '</span>').join('') + '</div><span class="par-vale" id="parVale"></span></li>' +
    '<li><b>Prenda o tablet na tela</b><span>No Android: Configurações → Segurança → <b>Fixar app</b> (ou "Fixação de tela"). Depois, em Recentes, toque no ícone do navegador e em <b>Fixar</b>. Para sair do modo mesa, o tablet pede o PIN da loja.</span></li></ol>' +
    '<p class="nota">Tablet recomendado: Android 10 ou mais novo, de 8 a 10 polegadas, com o carregador no suporte da mesa.</p><div class="par-ok" id="parOk" hidden></div></div>';
  qrEm($('#parQrTab'), location.origin + '/tablet');
  const tic = () => { const v = $('#parVale'); if (!v) return clearInterval(t); const s = Math.max(0, Math.round((fim - Date.now()) / 1000)); v.textContent = s ? 'vale por mais ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : 'venceu: feche e gere outro'; if (!s) clearInterval(t); };
  const t = setInterval(tic, 1000); tic();
}
function tabletPareado(m) {
  const ok = $('#parOk');
  if (!ok || !ok.hidden) return;
  ok.hidden = false;
  ok.innerHTML = '<svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-16"/></svg><b>Tablet pareado!</b><span>Mesa ' + esc(m.numero) + '</span>';
  $$('.par-passos', $('#gaveta')).forEach((l) => l.classList.add('feito'));
  if (E.rota === 'salao' && SAL.aba === 'mesas') redesenhaMesas();
}

/* ======================= Cozinha do rodízio: a tela do forno ======================= */
// Fica aberta num tablet ou TV da cozinha. No modelo "a mesa pede" é só a fila por sabor; com os garçons passando nas
// mesas ganha a sugestão do próximo sabor, o que está passando agora, o sinal das mesas e o "outro sabor saiu do forno".
const NOME_SINAL = { sim: 'Pode trazer', pausa: 'Pausa', doce: 'Só doce' };
async function salCozinha(c, nav) {
  SAL.fornoBusca = '';
  c.innerHTML = nav + '<div class="pg-w forno" id="fornoBox"><div class="barra"><p class="nota" id="fornoAjuda"></p>' +
    '<div class="barra-dir"><button type="button" class="btn sm" id="fornoCheia">Tela cheia</button><button type="button" class="btn sm" id="filaAtu">Atualizar</button></div></div>' +
    '<div id="fornoCorpo"><p class="carregando">Carregando…</p></div>' +
    '<section class="card forno-outro" id="fornoOutro" hidden><div class="card-topo"><div><h3>Outro sabor saiu do forno</h3><p>Fora da sugestão? Ache o sabor e toque nele: os garçons recebem o aviso.</p></div></div>' +
    '<input class="campo forno-busca" id="fornoBusca" type="search" placeholder="Buscar o sabor (ex.: calabresa)" autocomplete="off" aria-label="Buscar o sabor"><div class="forno-achados" id="fornoAchados"></div></section></div>';
  $('#filaAtu').addEventListener('click', desenhaFila);
  $('#fornoCheia').addEventListener('click', () => { const b = $('#fornoBox'); if (document.fullscreenElement) document.exitFullscreen(); else if (b.requestFullscreen) b.requestFullscreen().catch(() => {}); });
  $('#fornoBusca').addEventListener('input', (e) => { SAL.fornoBusca = e.target.value; desenhaAchados(); });
  $('#fornoBox').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-saiu]');
    if (!b) return;
    b.disabled = true;
    try {
      const r = await api('POST', '/api/salao/rodizio/fornada', { sabor: b.dataset.saiu });
      toast(r.nome + ' saiu do forno. ' + (r.prontas ? plural(r.prontas, 'pedido pronto', 'pedidos prontos') + ': mesa' + (String(r.mesas).includes(',') ? 's ' : ' ') + r.mesas + '.' : 'Os garçons foram avisados.'));
      if (b.closest('#fornoAchados')) { SAL.fornoBusca = ''; $('#fornoBusca').value = ''; }
      desenhaFila();
    } catch (er) { toast(er.message); b.disabled = false; }
  });
  try { SAL.fornoSabores = (await api('GET', '/api/salao/config')).sabores || []; } catch (e) { SAL.fornoSabores = SAL.fornoSabores || []; }
  await desenhaFila();
  SAL.filaT = setInterval(() => { if (E.rota !== 'salao' || SAL.aba !== 'cozinha') { clearInterval(SAL.filaT); return; } desenhaFila(); }, 20000);
}
// cartões da fila por sabor (os pedidos das mesas): o mesmo desenho de antes
const htmlFilaSabor = (s) => '<article class="card fila-sabor' + (s.aguardando ? '' : ' so-prontas') + '"><div class="card-topo"><div><h3>' + esc(s.nome) + '</h3><p>' + (s.aguardando ? 'desde ' + hhmm(s.desde) + ' · ' + tempoRel(minutosDesde(s.desde)) : 'nada aguardando') + '</p></div>' +
  (s.aguardando ? '<span class="fila-n"><b>' + s.aguardando + '</b> ' + (s.aguardando === 1 ? 'fatia' : 'fatias') + '<small>≈ ' + plural(s.pizzas, 'pizza', 'pizzas') + '</small></span>' : '') + '</div>' +
  (s.mesas.length ? '<p>Mesas <b>' + esc(listaMesas(s.mesas.map(String))) + '</b></p>' : '') +
  (s.prontas ? '<p class="nota">' + plural(s.prontas, 'fatia pronta', 'fatias prontas') + ' esperando o garçom: mesas ' + esc(listaMesas(Array.from(new Set(s.prontasMesas.map((x) => String(x.mesa)))))) + '</p>' : '') +
  (s.aguardando ? '<button type="button" class="btn prim grande" data-saiu="' + esc(s.sabor) + '">Saiu do forno</button>' : '') + '</article>';
async function desenhaFila() {
  const box = $('#fornoCorpo');
  if (!box) return;
  let j;
  try { j = await api('GET', '/api/salao/rodizio/forno'); } catch (e) { box.innerHTML = '<p class="alerta">' + esc(e.message) + '</p>'; return; }
  if (!box.isConnected) return;
  SAL.forno = j;
  const passa = j.modelo === 'passando' || j.modelo === 'ambos', l = j.fila || [];
  $('#fornoBox').classList.toggle('passando', passa);
  $('#fornoOutro').hidden = !passa;
  $('#fornoAjuda').innerHTML = passa ? 'Quando a pizza sair do forno, toque em <b>Saiu do forno</b>: os garçons recebem o aviso e os pedidos das mesas daquele sabor ficam prontos.'
    : 'As fatias pedidas pelas mesas, agrupadas por sabor. Quando a pizza sair do forno, toque em <b>Saiu do forno</b>: as fatias daquele sabor ficam prontas para o garçom servir.';
  const fila = l.length ? '<div class="fila-rod">' + l.map(htmlFilaSabor).join('') + '</div>'
    : vazio({ arte: 'cozinha', compacto: passa, titulo: passa ? 'Nenhum pedido das mesas' : 'Nenhuma fatia aguardando', texto: passa ? 'Quando uma mesa pedir um sabor pelo QR Code ou pelo tablet, ele aparece aqui e vai para a sugestão.' : 'Quando uma mesa do rodízio pedir um sabor, ele aparece aqui, junto com os das outras mesas.' });
  if (!passa) { box.innerHTML = fila; return; }
  const sg = j.sugestao || [], si = j.sinais || { sim: [], pausa: [], doce: [] }, abertas = si.sim.length + si.pausa.length + si.doce.length;
  const tagSug = (s) => (s.pedido ? '<i class="tag forno">pedido da mesa</i>' : s.doce ? '<i class="tag doce">doce</i>' : '<i class="tag rod">rotação</i>');
  const sug = '<section class="forno-sug"><h2 class="forno-tit">Próximo sabor</h2>' + (sg.length ? '<div class="forno-sug-l">' + sg.map((s, i) => '<article class="forno-cartao' + (i ? '' : ' primeiro') + (s.doce ? ' doce' : '') + '">' + tagSug(s) +
    '<b class="forno-sabor">' + esc(s.nome) + '</b><span class="forno-motivo">' + esc(s.motivo) + '</span><button type="button" class="btn prim grande" data-saiu="' + esc(s.sabor) + '">Saiu do forno</button></article>').join('') + '</div>'
    : '<p class="nota forno-nada">' + (abertas ? 'Todas as mesas estão em pausa: espere antes de assar a próxima.' : 'Nenhuma sugestão agora.') + '</p>') + '</section>';
  const linhaSinal = (k) => '<li class="forno-sinal s-' + k + '"><i></i><span><b>' + esc(NOME_SINAL[k]) + '</b>' + (si[k].length ? '<small>mesa' + (si[k].length > 1 ? 's ' : ' ') + esc(listaMesas(si[k].map(String))) + '</small>' : '') + '</span><b class="forno-sinal-n">' + si[k].length + '</b></li>';
  const sinais = '<section class="card"><h3>Sinal das mesas</h3>' + (abertas ? '<ul class="forno-sinais">' + ['sim', 'pausa', 'doce'].map(linhaSinal).join('') + '</ul>' : '<p class="nota">Nenhuma mesa com o rodízio aberto.</p>') + '</section>';
  const ps = j.passando || [];
  const passando = '<section class="card"><h3>Passando agora</h3><p class="nota">O que saiu do forno nos últimos ' + (j.passandoMin || 15) + ' minutos.</p>' + (ps.length ? '<ul class="forno-passa">' + ps.map((f) => {
    const m = minutosDesde(f.em);
    return '<li' + (f.doce ? ' class="doce"' : '') + '><b>' + esc(f.nome) + '</b>' + (f.doce ? ' <i class="tag doce">doce</i>' : '') + '<span class="forno-ha">' + (m < 1 ? 'agora' : 'há ' + m + ' min') + '</span>' + (f.mesas ? '<small>para a' + (String(f.mesas).includes(',') ? 's mesas ' : ' mesa ') + esc(f.mesas) + '</small>' : '') + '</li>';
  }).join('') + '</ul>' : '<p class="nota">Nada saiu do forno há pouco.</p>') + '</section>';
  box.innerHTML = sug + '<div class="forno-grade"><section class="forno-fila"><h2 class="forno-tit">Pedidos das mesas</h2>' + fila + '</section><div class="pilha">' + sinais + passando + '</div></div>';
  desenhaAchados();
}
// "outro sabor saiu do forno": todos os sabores ativos, filtrados pela busca
function desenhaAchados() {
  const box = $('#fornoAchados');
  if (!box) return;
  const q = semAcento(SAL.fornoBusca || '').trim(), doces = new Set((SAL.forno && SAL.forno.doces) || []);
  const l = (SAL.fornoSabores || []).filter((s) => !q || semAcento(s.nome + ' ' + s.ing).includes(q));
  box.innerHTML = l.length ? l.slice(0, q ? 40 : 300).map((s) => '<button type="button" class="forno-achado' + (doces.has(s.id) ? ' doce' : '') + '" data-saiu="' + esc(s.id) + '"><b>' + esc(s.nome) + '</b>' + (doces.has(s.id) ? '<small>doce</small>' : '') + (s.esgotado ? '<small>esgotado</small>' : '') + '</button>').join('')
    : '<p class="nota">Nenhum sabor com "' + esc(SAL.fornoBusca) + '".</p>';
}

/* ======================= Rodízio: preços, crianças e sabores ======================= */
async function salRodizio(c, nav) {
  if (!E.modulos.rodizio) { c.innerHTML = nav + '<div class="pg-w">' + (await htmlAtivar('rodizio')) + '</div>'; return; }
  const j = await api('GET', '/api/salao/config');
  const R = JSON.parse(JSON.stringify(j.config.rodizio));
  const cats = new Map();
  j.sabores.forEach((s) => { const k = ((D.categorias || []).find((x) => x.id === s.cat) || { nome: s.cat || 'Outros' }).nome; if (!cats.has(k)) cats.set(k, []); cats.get(k).push(s); });
  let escolher = R.sabores.length > 0;
  R.modelo = R.modelo || 'pedido'; R.rotacao = R.rotacao || []; R.doces = R.doces || [];
  let docesEsc = R.doces.length > 0, arrasta = -1;
  // doces padrão: a categoria "Doces" do cardápio (a mesma regra do servidor, docesRodizio)
  const catDoce = new Set((D.categorias || []).filter((x) => /doce/i.test(x.id + ' ' + x.nome)).map((x) => x.id));
  const docesPadrao = j.sabores.filter((s) => catDoce.has(s.cat) || /doce/i.test(s.cat || '')).map((s) => s.id);
  const ehDoce = (id) => (docesEsc ? R.doces : docesPadrao).includes(id);
  const nomeSab = (id) => (j.sabores.find((s) => s.id === id) || { nome: id }).nome;
  const noRodizio = () => j.sabores.filter((s) => !R.sabores.length || R.sabores.includes(s.id));
  const porCat = (l) => { const m = new Map(); l.forEach((s) => { const k = ((D.categorias || []).find((x) => x.id === s.cat) || { nome: s.cat || 'Outros' }).nome; if (!m.has(k)) m.set(k, []); m.get(k).push(s); }); return m; };
  const MODELOS_ROD = [['pedido', 'A mesa pede', 'O cliente escolhe o sabor pelo QR Code ou pelo tablet. A cozinha assa e o garçom leva.'],
    ['passando', 'Garçons passam com a pizza', 'A pizza sai do forno e os garçons oferecem nas mesas. Cada mesa mostra o sinal: pode trazer, pausa ou só doce.'],
    ['ambos', 'Os dois', 'Os garçons passam com a rotação e a mesa também pode pedir um sabor, que entra na frente no forno.']];
  const htmlModelo = () => '<section class="card"><div class="card-topo"><div><h3>Como o rodízio funciona</h3><p>A cobrança é a mesma nos três: preço por pessoa, crianças pela idade.</p></div></div><div class="rod-modelos" role="radiogroup" aria-label="Modelo do rodízio">' +
    MODELOS_ROD.map(([v, t, d]) => '<label class="rod-modelo"><input type="radio" name="rodModelo" value="' + v + '" data-rod-modelo' + (R.modelo === v ? ' checked' : '') + '><span><b>' + esc(t) + '</b><small>' + esc(d) + '</small></span></label>').join('') + '</div></section>';
  const htmlPassa = () => {
    if (R.modelo === 'pedido') return '';
    const fora = noRodizio().filter((s) => !R.rotacao.includes(s.id)), cats = porCat(fora);
    const rot = '<section class="card"><div class="card-topo"><div><h3>Rotação dos sabores</h3><p>A ordem em que as pizzas saem do forno para os garçons passarem. A tela do forno sugere o próximo da lista, pulando o que acabou de passar. Os pedidos das mesas entram na frente.</p></div></div>' +
      (R.rotacao.length ? '<ol class="rod-rot">' + R.rotacao.map((id, i) => '<li draggable="true" data-rot-i="' + i + '"><span class="rod-rot-pega" aria-hidden="true">⋮⋮</span><span class="rod-rot-n">' + (i + 1) + '</span><b>' + esc(nomeSab(id)) + '</b>' + (ehDoce(id) ? '<i class="tag doce">doce</i>' : '') +
        '<span class="rod-rot-acoes"><button type="button" class="btn sm quadrado" data-rod="rot-sobe" data-i="' + i + '" aria-label="Subir"' + (i ? '' : ' disabled') + '>↑</button><button type="button" class="btn sm quadrado" data-rod="rot-desce" data-i="' + i + '" aria-label="Descer"' + (i < R.rotacao.length - 1 ? '' : ' disabled') + '>↓</button><button type="button" class="btn sm quadrado" data-rod="rot-tira" data-i="' + i + '" aria-label="Tirar da rotação">×</button></span></li>').join('') + '</ol>' +
        '<p class="nota">Arraste para mudar a ordem, ou use as setas. <button type="button" class="link perigo" data-rod="rot-limpa">limpar a rotação</button></p>'
        : '<p class="nota">Rotação vazia: passam os sabores salgados do rodízio, na ordem do cardápio. <button type="button" class="link" data-rod="rot-salgados">Começar com os salgados</button></p>') +
      (fora.length ? '<label class="fld rod-rot-add"><span>Adicionar à rotação</span><select class="campo" id="rotAdd"><option value="">Escolha o sabor…</option>' + Array.from(cats.entries()).map(([cat, l]) => '<optgroup label="' + esc(cat) + '">' + l.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.nome) + (ehDoce(s.id) ? ' (doce)' : '') + '</option>').join('') + '</optgroup>').join('') + '</select></label>' : '') + '</section>';
    const dc = '<section class="card"><div class="card-topo"><div><h3>Sabores doces</h3><p>Vão para as mesas em "só doce" e são sugeridos no forno quando alguma mesa pede só doce.</p></div></div>' +
      '<div class="seg-ctrl" role="group" aria-label="Quais sabores são doces"><button type="button" data-rod="doces-padrao" aria-pressed="' + !docesEsc + '">Categoria Doces</button><button type="button" data-rod="doces-escolher" aria-pressed="' + docesEsc + '">Escolher</button></div>' +
      (docesEsc ? '<p class="nota">' + plural(R.doces.length, 'sabor doce', 'sabores doces') + '. <button type="button" class="link" data-rod="doces-copia">marcar os da categoria Doces</button></p>' +
        Array.from(porCat(noRodizio()).entries()).map(([cat, l]) => '<div class="rod-cat"><h4 class="mini-tit">' + esc(cat) + '</h4><div class="rod-sabores">' + l.map((s) => '<label class="cd-marca"><input type="checkbox" data-rod-doce="' + esc(s.id) + '"' + (R.doces.includes(s.id) ? ' checked' : '') + '><span>' + esc(s.nome) + '</span></label>').join('') + '</div></div>').join('')
        : docesPadrao.length ? '<p class="nota">Contam como doce os ' + plural(docesPadrao.length, 'sabor', 'sabores') + ' da categoria Doces do cardápio (os novos entram sozinhos):</p><div class="rod-sabores">' + docesPadrao.map((id) => '<span class="rod-chip">' + esc(nomeSab(id)) + '</span>').join('') + '</div>'
          : '<p class="alerta">O cardápio não tem a categoria Doces. Use "Escolher" para marcar os sabores doces.</p>') + '</section>';
    return rot + dc;
  };
  c.innerHTML = nav + '<form class="pg-w" id="fRod" novalidate><div id="rodCorpo"></div><div class="linha-form"><button type="submit" class="btn prim">Salvar o rodízio</button><span class="nota" id="rodRes"></span></div></form>';
  const desenha = () => {
    const pa = j.precoAgora;
    $('#rodCorpo').innerHTML = '<div class="grade-2 larga-esq"><section class="card"><div class="card-topo"><div><h3>Preço por pessoa (adulto)</h3><p>Por dia da semana e turno. "Todos os turnos" vale quando não há preço do turno.</p></div><button type="button" class="btn sm" data-rod="add-preco">+ Preço</button></div>' +
      '<p class="nota">Agora: ' + (pa ? '<b>' + brl(pa.valor) + '</b> (' + esc(DIAS_SEM[pa.dia]) + ', ' + nomeTurno(pa.turno) + ')' : '<span class="ruim">sem preço para agora: o garçom não consegue abrir o rodízio</span>') + '</p>' +
      R.precos.map((p, i) => '<div class="rod-preco"><div class="rod-dias" role="group" aria-label="Dias">' + [1, 2, 3, 4, 5, 6, 0].map((d) => '<label class="rod-dia"><input type="checkbox" data-rod-dia="' + d + '" data-i="' + i + '"' + (p.dias.includes(d) ? ' checked' : '') + '><span>' + DIAS_C[d] + '</span></label>').join('') + '</div>' +
        '<select class="campo" data-rod-campo="turno" data-i="' + i + '" aria-label="Turno">' + [['todos', 'Todos os turnos'], ['almoco', 'Almoço'], ['jantar', 'Jantar']].map(([v, n]) => '<option value="' + v + '"' + (p.turno === v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>' +
        '<label class="rod-valor">R$<input class="campo cd-preco" data-rod-campo="valor" data-i="' + i + '" type="number" min="0" step="0.5" inputmode="decimal" value="' + (p.valor || '') + '" aria-label="Valor por adulto"></label>' + (R.precos.length > 1 ? '<button type="button" class="btn sm quadrado" data-rod="tira-preco" data-i="' + i + '" aria-label="Tirar este preço">×</button>' : '') + '</div>').join('') +
      '<label class="fld rod-corte"><span>Fim do almoço (depois disso é jantar)</span><input class="campo" type="time" data-rod-geral="corteAlmoco" value="' + esc(R.corteAlmoco) + '"></label></section>' +
      '<div class="pilha"><section class="card"><div class="card-topo"><div><h3>Crianças</h3><p>Até a idade, paga a parte do preço do adulto. Acima da última faixa paga como adulto.</p></div><button type="button" class="btn sm" data-rod="add-crianca">+ Faixa</button></div>' +
      (R.criancas.length ? R.criancas.map((x, i) => '<div class="rod-crianca"><label>até<input class="campo cd-preco" type="number" min="0" max="17" data-rod-cri="ate" data-i="' + i + '" value="' + x.ate + '" inputmode="numeric"> anos</label><label>paga<input class="campo cd-preco" type="number" min="0" max="100" data-rod-cri="pct" data-i="' + i + '" value="' + x.pct + '" inputmode="numeric">%</label><button type="button" class="btn sm quadrado" data-rod="tira-crianca" data-i="' + i + '" aria-label="Tirar esta faixa">×</button></div>').join('') : '<p class="nota">Sem faixas: criança paga como adulto.</p>') + '</section>' +
      '<section class="card"><h3>Sabores aguardando</h3><label class="fld"><span>Máximo de sabores a caminho por mesa</span><input class="campo cd-preco" type="number" min="1" max="10" data-rod-geral="maxPendentes" value="' + R.maxPendentes + '" inputmode="numeric"></label><p class="nota">A mesa pede o próximo sabor quando um destes chegar. Evita sobra.</p></section></div></div>' +
      '<section class="card"><div class="card-topo"><div><h3>Sabores do rodízio</h3><p>Bebidas e sobremesas especiais são cobradas à parte, com o preço normal.</p></div></div><div class="seg-ctrl" role="group" aria-label="Quais sabores"><button type="button" data-rod="todos" aria-pressed="' + !escolher + '">Todos os sabores</button><button type="button" data-rod="escolher" aria-pressed="' + escolher + '">Escolher</button></div>' +
      (escolher ? '<p class="nota">' + plural(R.sabores.length, 'sabor escolhido', 'sabores escolhidos') + ' de ' + j.sabores.length + '. <button type="button" class="link" data-rod="marca-todos">marcar todos</button> · <button type="button" class="link" data-rod="limpa">desmarcar todos</button></p>' +
        Array.from(cats.entries()).map(([cat, l]) => '<div class="rod-cat"><h4 class="mini-tit">' + esc(cat) + '</h4><div class="rod-sabores">' + l.map((s) => '<label class="cd-marca"><input type="checkbox" data-rod-sabor="' + esc(s.id) + '"' + (R.sabores.includes(s.id) ? ' checked' : '') + '><span>' + esc(s.nome) + (s.esgotado ? ' <small>(esgotado)</small>' : '') + '</span></label>').join('') + '</div></div>').join('')
        : '<p class="nota">Entram todos os ' + j.sabores.length + ' sabores do cardápio do salão (os novos entram sozinhos).</p>') + '</section>' +
      (R.modelo === 'pedido' ? '' : '<div class="grade-2 rod-passa">' + htmlPassa() + '</div>');
    $('#rodCorpo').insertAdjacentHTML('afterbegin', htmlModelo());
  };
  desenha();
  const f = $('#fRod');
  f.addEventListener('input', (e) => {
    const t = e.target, i = +t.dataset.i;
    if (t.dataset.rodCampo === 'valor') R.precos[i].valor = +t.value || 0;
    if (t.dataset.rodCri) R.criancas[i][t.dataset.rodCri] = +t.value || 0;
    if (t.dataset.rodGeral === 'maxPendentes') R.maxPendentes = +t.value || 2;
    if (t.dataset.rodGeral === 'corteAlmoco') R.corteAlmoco = t.value;
  });
  f.addEventListener('change', (e) => {
    const t = e.target, i = +t.dataset.i;
    if (t.dataset.rodDia != null) { const d = +t.dataset.rodDia, l = R.precos[i].dias; R.precos[i].dias = t.checked ? Array.from(new Set(l.concat(d))) : l.filter((x) => x !== d); }
    if (t.dataset.rodCampo === 'turno') R.precos[i].turno = t.value;
    if (t.dataset.rodSabor != null) { const id = t.dataset.rodSabor; R.sabores = t.checked ? Array.from(new Set(R.sabores.concat(id))) : R.sabores.filter((x) => x !== id); }
    if (t.dataset.rodModelo != null) { R.modelo = t.value; desenha(); }
    if (t.dataset.rodDoce != null) { const id = t.dataset.rodDoce; R.doces = t.checked ? Array.from(new Set(R.doces.concat(id))) : R.doces.filter((x) => x !== id); }
    if (t.id === 'rotAdd' && t.value) { R.rotacao.push(t.value); desenha(); const s = $('#rotAdd'); if (s) s.focus(); }
  });
  // arrastar os sabores da rotação para mudar a ordem
  f.addEventListener('dragstart', (e) => { const li = e.target.closest('[data-rot-i]'); if (!li) return; arrasta = +li.dataset.rotI; li.classList.add('arrastando'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(arrasta)); });
  f.addEventListener('dragover', (e) => { const li = e.target.closest('[data-rot-i]'); if (!li || arrasta < 0) return; e.preventDefault(); $$('.rod-rot .sobre', f).forEach((x) => x.classList.remove('sobre')); li.classList.add('sobre'); });
  f.addEventListener('dragend', () => { arrasta = -1; $$('.rod-rot li', f).forEach((x) => x.classList.remove('sobre', 'arrastando')); });
  f.addEventListener('drop', (e) => {
    const li = e.target.closest('[data-rot-i]');
    if (!li || arrasta < 0) return;
    e.preventDefault();
    const para = +li.dataset.rotI, [id] = R.rotacao.splice(arrasta, 1);
    R.rotacao.splice(para, 0, id); arrasta = -1; desenha();
  });
  f.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rod]');
    if (!b) return;
    const a = b.dataset.rod, i = +b.dataset.i;
    if (a === 'add-preco') R.precos.push({ dias: [], turno: 'todos', valor: 0 });
    else if (a === 'tira-preco') R.precos.splice(i, 1);
    else if (a === 'add-crianca') R.criancas.push({ ate: Math.min(17, (R.criancas.reduce((m, x) => Math.max(m, x.ate), 0) || 0) + 3), pct: 50 });
    else if (a === 'tira-crianca') R.criancas.splice(i, 1);
    else if (a === 'todos') { escolher = false; R.sabores = []; }
    else if (a === 'escolher') escolher = true;
    else if (a === 'marca-todos') R.sabores = j.sabores.map((s) => s.id);
    else if (a === 'limpa') R.sabores = [];
    else if (a === 'rot-sobe' || a === 'rot-desce') { const k = a === 'rot-sobe' ? i - 1 : i + 1; if (k < 0 || k >= R.rotacao.length) return; [R.rotacao[i], R.rotacao[k]] = [R.rotacao[k], R.rotacao[i]]; }
    else if (a === 'rot-tira') R.rotacao.splice(i, 1);
    else if (a === 'rot-limpa') { if (!confirm('Limpar a rotação? Sem rotação, passam os salgados na ordem do cardápio.')) return; R.rotacao = []; }
    else if (a === 'rot-salgados') R.rotacao = noRodizio().filter((s) => !ehDoce(s.id)).map((s) => s.id);
    else if (a === 'doces-padrao') { docesEsc = false; R.doces = []; }
    else if (a === 'doces-escolher') { docesEsc = true; if (!R.doces.length) R.doces = docesPadrao.slice(); }
    else if (a === 'doces-copia') R.doces = Array.from(new Set(R.doces.concat(docesPadrao)));
    else return;
    desenha();
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (R.precos.some((p) => !p.dias.length)) { $('#rodRes').textContent = 'Marque pelo menos um dia em cada preço.'; return; }
    if (escolher && !R.sabores.length) { $('#rodRes').textContent = 'Escolha pelo menos um sabor (ou use "Todos os sabores").'; return; }
    if (R.modelo !== 'pedido' && docesEsc && !R.doces.length) { $('#rodRes').textContent = 'Marque pelo menos um sabor doce (ou use "Categoria Doces").'; return; }
    const b = f.querySelector('button[type=submit]'); b.disabled = true;
    try { const r = await api('PUT', '/api/salao/config', { rodizio: R }); j.precoAgora = r.precoAgora; Object.assign(R, JSON.parse(JSON.stringify(r.config.rodizio))); escolher = R.sabores.length > 0; docesEsc = (R.doces || []).length > 0; desenha(); $('#rodRes').textContent = 'Salvo.'; toast('Rodízio salvo.'); }
    catch (er) { $('#rodRes').textContent = er.message; }
    b.disabled = false;
  });
}

/* ======================= Taxa de serviço e tablet ======================= */
async function salAjustes(c, nav) {
  const j = await api('GET', '/api/salao/config'), cfg = j.config;
  c.innerHTML = nav + '<div class="ajustes"><form class="card" id="fTaxa" novalidate><h3>Taxa de serviço</h3><p class="nota">Entra sozinha em toda conta, sobre todo o consumo (rodízio incluído). O garçom tira se o cliente recusar, e fica registrado quem tirou.</p>' +
    '<label class="fld"><span>Percentual</span><span class="rod-valor"><input class="campo cd-preco" name="taxa" type="number" min="0" max="30" step="0.5" inputmode="decimal" value="' + cfg.taxaPct + '"> %</span></label>' +
    '<div class="linha-form"><button class="btn prim" type="submit">Salvar</button><span class="nota" id="taxaRes"></span></div></form>' +
    '<form class="card" id="fPin" novalidate><h3>PIN do tablet</h3><p class="nota">O tablet da mesa pede este PIN para sair do modo mesa (o cliente não consegue mexer no resto do tablet).</p>' +
    '<p>' + (cfg.pinTablet ? '<span class="st st-pronto">PIN definido</span>' : '<span class="st st-novo">sem PIN</span> qualquer pessoa sai do modo mesa') + '</p>' +
    '<label class="fld"><span>' + (cfg.pinTablet ? 'Trocar o PIN' : 'Criar o PIN') + ' (4 a 8 números)</span><input class="campo" name="pin" inputmode="numeric" autocomplete="off" maxlength="8" pattern="[0-9]*"></label>' +
    '<div class="linha-form"><button class="btn prim" type="submit">Salvar o PIN</button>' + (cfg.pinTablet ? '<button class="btn sm perigo" type="button" id="pinTira">Tirar o PIN</button>' : '') + '<span class="nota" id="pinRes"></span></div></form>' +
    '<section class="card"><h3>Tablet na mesa</h3><ol class="sal-passos"><li>No tablet, abra <b>' + esc(location.origin) + '/tablet</b> no navegador (não precisa instalar app).</li><li>Em <a class="link" href="#/salao/mesas">Mesas e QR Code</a>, toque em <b>Parear tablet</b> na mesa e digite o código no tablet.</li><li>Prenda o navegador na tela: Configurações → Segurança → <b>Fixar app</b>.</li></ol>' +
    '<p class="nota">Recomendado: Android 10 ou mais novo, de 8 a 10 polegadas, com carregador no suporte. A tela fica sempre acesa só em endereço com https (servidor publicado).</p></section></div>';
  $('#fTaxa').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = +e.target.taxa.value;
    if (!(v >= 0 && v <= 30)) { $('#taxaRes').textContent = 'De 0 a 30%.'; return; }
    try { await api('PUT', '/api/salao/config', { taxaPct: v }); $('#taxaRes').textContent = 'Salvo. Vale para as contas abertas daqui em diante.'; toast('Taxa de serviço salva.'); } catch (er) { $('#taxaRes').textContent = er.message; }
  });
  const salvaPin = async (pin) => { try { await api('PUT', '/api/salao/config', { pinTablet: pin }); toast(pin ? 'PIN salvo.' : 'PIN retirado.'); PAGINAS.salao(); } catch (er) { $('#pinRes').textContent = er.message; } };
  $('#fPin').addEventListener('submit', (e) => { e.preventDefault(); const p = e.target.pin.value.replace(/\D/g, ''); if (p.length < 4 || p.length > 8) { $('#pinRes').textContent = 'Use de 4 a 8 números.'; return; } salvaPin(p); });
  if ($('#pinTira')) $('#pinTira').addEventListener('click', () => { if (confirm('Tirar o PIN? Qualquer pessoa vai conseguir sair do modo mesa no tablet.')) salvaPin(''); });
}

/* ======================= Relatório do salão ======================= */
const PER_SAL = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7d', '7 dias'], ['30d', '30 dias'], ['mes', 'Este mês'], ['mesant', 'Mês passado'], ['custom', 'Escolher']];
function periodoSal() {
  if (SAL.relPer === 'custom' && SAL.relDe && SAL.relAte) return { de: SAL.relDe, ate: SAL.relAte, rotulo: dataCurta(SAL.relDe) + ' a ' + dataCurta(SAL.relAte) };
  return intervalo(SAL.relPer === 'custom' ? 'hoje' : SAL.relPer);
}
async function salRelatorio(c, nav) {
  const per = periodoSal();
  c.innerHTML = nav + '<div class="pg-w"><div class="barra"><div class="seg-ctrl" role="group" aria-label="Período">' + PER_SAL.map(([id, n]) => '<button type="button" data-relper="' + id + '" aria-pressed="' + (SAL.relPer === id) + '">' + n + '</button>').join('') + '</div>' +
    '<span id="relCustom"' + (SAL.relPer === 'custom' ? '' : ' hidden') + '><input type="date" class="campo" id="relDe" value="' + esc(per.de) + '" max="' + E.hoje + '"> a <input type="date" class="campo" id="relAte" value="' + esc(per.ate) + '" max="' + E.hoje + '"> <button type="button" class="btn sm" id="relAplica">Ver</button></span>' +
    '<div class="barra-dir"><button type="button" class="btn sm" id="relImp">' + icone('imprimir') + 'Imprimir</button></div></div><div id="relCorpo"><p class="carregando">Carregando…</p></div></div>';
  c.querySelector('.seg-ctrl').addEventListener('click', (e) => { const b = e.target.closest('[data-relper]'); if (!b) return; SAL.relPer = b.dataset.relper; if (SAL.relPer === 'custom' && !SAL.relDe) { SAL.relDe = somaDias(E.hoje, -6); SAL.relAte = E.hoje; } salRelatorio(c, nav); });
  $('#relAplica').addEventListener('click', () => { const de = $('#relDe').value, ate = $('#relAte').value; if (!de || !ate || de > ate) { toast('Escolha um início antes do fim.'); return; } SAL.relDe = de; SAL.relAte = ate; salRelatorio(c, nav); });
  let r;
  try { r = await api('GET', '/api/salao/relatorio?de=' + per.de + '&ate=' + per.ate); } catch (e) { $('#relCorpo').innerHTML = '<p class="alerta">' + esc(e.message) + '</p>'; return; }
  if (!$('#relCorpo')) return;
  $('#relCorpo').innerHTML = '<h2 class="fech-tit">Salão · ' + esc(per.rotulo) + (per.de !== per.ate ? ' <small class="nota">' + esc(dataBR(per.de)) + ' a ' + esc(dataBR(per.ate)) + '</small>' : '') + '</h2>' + htmlResumoSalao(r);
  $('#relImp').addEventListener('click', () => imprimir('<div class="rel">' + $('#relCorpo').innerHTML + '</div>', 'relatorio'));
  ligaDicas($('#relCorpo'));
}
// resumo do relatório (GET /api/salao/relatorio): página Relatório e a seção "Salão" do fechamento do dia (o.fechamento)
function htmlResumoSalao(r, o = {}) {
  if (!r.contas && !o.fechamento && r.rodizio && (r.rodizio.fornadas || r.rodizio.minutosPausa || r.rodizio.minutosSoDoce)) return vazio({ arte: 'pedidos', compacto: true, titulo: 'Nenhuma conta fechada no período', texto: 'O relatório conta as contas de mesa já fechadas. As abertas aparecem no Mapa ao vivo.' }) + htmlRodizioPassando(r.rodizio);
  if (!r.contas) return o.fechamento ? '<section class="card"><h3>Salão</h3><p class="nota">Nenhuma conta de mesa fechada neste dia.</p></section>' : vazio({ arte: 'pedidos', titulo: 'Nenhuma conta fechada no período', texto: 'O relatório conta as contas de mesa já fechadas. As abertas aparecem no Mapa ao vivo.' });
  const formas = r.formas.filter((x) => x.valor > 0), troco = -r.formas.filter((x) => x.valor < 0).reduce((s, x) => s + x.valor, 0);
  const tiles = '<div class="tiles">' + tile({ rotulo: 'Vendas do salão', valor: brlTile(r.vendas), heroi: true, sub: 'consumo de ' + plural(r.contas, 'conta', 'contas') + (r.descontos ? ' · ' + brl(r.descontos) + ' de desconto' : '') }) +
    tile({ rotulo: 'Taxa de serviço', valor: brl(r.taxa), sub: r.semTaxa ? plural(r.semTaxa, 'conta sem taxa', 'contas sem taxa') : 'todas as contas com taxa', ajuda: 'A taxa a repassar aos garçons. "Sem taxa" = o cliente recusou e o garçom tirou.' }) +
    tile({ rotulo: 'Recebido', valor: brl(r.total), sub: 'consumo + taxa − descontos' }) +
    tile({ rotulo: 'Ticket por mesa', valor: brl(r.ticketMesa), sub: plural(r.contas, 'conta', 'contas') }) +
    tile({ rotulo: 'Ticket por pessoa', valor: r.ticketPessoa != null ? brl(r.ticketPessoa) : '—', sub: r.pessoas ? plural(r.pessoas, 'pessoa', 'pessoas') : 'informe as pessoas ao abrir a mesa' }) +
    tile({ rotulo: 'Tempo médio de mesa', valor: minTxt(r.minutosMedio), sub: 'da abertura ao fechamento' }) +
    tile({ rotulo: 'Abertas pelo cliente', valor: num(r.abertasPeloCliente), sub: 'primeiro pedido pelo QR Code ou tablet' }) + '</div>';
  const garcons = cartao('Por garçom', tabela([{ t: 'Garçom' }, { t: 'Contas', n: 1 }, { t: 'Vendas', n: 1 }, { t: 'Taxa a repassar', n: 1 }], r.porGarcom.map((x) => ({ cel: [esc(x.garcom), num(x.contas), brl(x.vendas), '<b>' + brl(x.taxa) + '</b>'] })), { compacta: true }), { sub: 'quem abriu ou atendeu a mesa' });
  const pags = cartao('Formas de pagamento', partes(formas.map((x, i) => ({ nome: x.nome, v: x.valor, cor: CATEG[i % CATEG.length] })), { fmt: brl }) + (troco > 0.009 ? '<p class="nota">Troco devolvido em dinheiro: <b>' + brl(troco) + '</b>.</p>' : ''), { sub: 'para lançar no sistema fiscal da loja' });
  if (o.fechamento) return '<section class="sal-fech"><h3 class="fech-tit">Salão</h3>' + tiles + '<div class="grade-2">' + pags + garcons + '</div></section>';
  const rd = r.rodizio;
  const rod = rd && rd.contas ? '<section class="card"><h3>Rodízio</h3><div class="mini-tiles"><div><span>Pessoas</span><b>' + num(rd.pessoas) + '</b></div><div><span>Fatias</span><b>' + num(rd.fatias) + '</b></div><div><span>Fatias por pessoa</span><b>' + (rd.fatiasPorPessoa != null ? num(rd.fatiasPorPessoa, 1) : '—') + '</b></div><div><span>Mesas</span><b>' + num(rd.contas) + '</b></div><div><span>Vendas do rodízio</span><b>' + brl(rd.vendas) + '</b></div></div>' +
    '<h4 class="mini-tit">Sabores mais pedidos</h4>' + ranking(rd.sabores.map((s) => ({ nome: s.nome, v: s.fatias, rotulo: plural(s.fatias, 'fatia', 'fatias'), arte: typeof arteSabor === 'function' ? arteSabor(s.nome) : '' })), { compacto: true, vazio: 'Nenhuma fatia no período.' }) + '</section>' : '';
  const mais = cartao('Mais pedidos no salão', ranking(r.maisPedidos.map((x) => ({ nome: x.nome, v: x.qtd, rotulo: num(x.qtd) + ' · ' + brl(x.valor) })), { compacto: true, vazio: 'Nenhum item no período.' }), { sub: 'sem o rodízio' });
  const dias = r.porDia.length > 1 ? cartao('Por dia', tabela([{ t: 'Dia' }, { t: 'Contas', n: 1 }, { t: 'Pessoas', n: 1 }, { t: 'Vendas', n: 1 }], r.porDia.map((x) => ({ cel: [esc(DIAS_C[dowDe(String(x.dia).slice(0, 10))] + ', ' + dataCurta(String(x.dia).slice(0, 10))), num(x.contas), num(x.pessoas), brl(x.vendas)] })), { compacta: true })) : '';
  return tiles + '<div class="grade-2">' + garcons + pags + '</div>' + (rod || mais ? '<div class="grade-2">' + rod + mais + '</div>' : '') + htmlRodizioPassando(rd) + dias;
}
// rodízio passando nas mesas: fornadas por sabor, pedidos das mesas e o tempo até sair, pausa e "só doce"
function htmlRodizioPassando(rd) {
  if (!rd || !(rd.fornadas || rd.minutosPausa || rd.minutosSoDoce)) return '';
  const mt = (v, rot, sub) => '<div><span>' + rot + '</span><b>' + v + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  return '<section class="card rel-passa"><div class="card-topo"><div><h3>Rodízio passando nas mesas</h3><p>As pizzas que saíram do forno, os pedidos das mesas e o sinal das mesas.</p></div></div>' +
    '<div class="mini-tiles">' + mt(num(rd.fornadas || 0), 'Pizzas assadas', 'toques em "Saiu do forno"') +
    mt(num(rd.pedidosMesa || 0), 'Pedidos das mesas', 'sabores pedidos pelo QR ou tablet') +
    mt(rd.minutosAteSair != null ? minTxt(rd.minutosAteSair) : '—', 'Tempo até sair', 'média do pedido ao forno') +
    mt(minTxt(rd.minutosPausa || 0), 'Mesas em pausa', plural(rd.mesasPausa || 0, 'mesa', 'mesas') + ' pediram pausa') +
    mt(minTxt(rd.minutosSoDoce || 0), 'Mesas em só doce', plural(rd.mesasSoDoce || 0, 'mesa', 'mesas') + ' pediram só doce') + '</div>' +
    '<h4 class="mini-tit">Pizzas assadas por sabor</h4>' + ranking((rd.fornadasPorSabor || []).map((s) => ({ nome: s.nome, sub: s.doce ? 'doce' : '', v: s.pizzas, rotulo: plural(s.pizzas, 'pizza', 'pizzas'), arte: typeof arteSabor === 'function' ? arteSabor(s.nome) : '' })), { compacto: true, vazio: 'Nenhuma pizza saiu do forno no período.' }) + '</section>';
}

/* ======================= Configurações → Assinatura e módulos ======================= */
async function cfgAssinatura(abas) {
  const a = SAL.assinatura = await api('GET', '/api/assinatura');
  const rec = a.recursos || {};
  const sim = (v) => (v ? '<span class="st st-pronto">incluso</span>' : '<span class="st">não incluso</span>');
  const estado = (ad) => {
    const e = ad.estado;
    if (ad.ligado && ad.teste) return '<span class="st st-preparo">em teste até ' + esc(dataBR(e.testeAte)) + '</span>';
    if (ad.ligado) return '<span class="st st-pronto">ativo</span>';
    if (e && e.situacao === 'pedido') return '<span class="st st-preparo">pedido em análise</span>';
    if (e && e.situacao === 'teste') return '<span class="st st-novo">teste acabou</span>';
    if (e && e.situacao === 'desligado') return '<span class="st">desligado</span>';
    return '<span class="st">não contratado</span>';
  };
  const faixa = (ad) => { const f = (ad.faixas || [])[(ad.estado && ad.estado.faixa) || 0]; return f ? (f.mesas ? 'até ' + f.mesas + ' mesas' : 'mesas sem limite') : ''; };
  $('#conteudo').innerHTML = abas + '<div class="ajustes"><section class="card"><h3>Plano ' + esc(a.planoEfetivo || a.plano || '') + '</h3>' + (a.testeAte ? '<p class="nota">Período de teste até ' + esc(dataBR(a.testeAte)) + '.</p>' : '') +
    '<dl class="sal-limites"><dt>Entregadores ativos</dt><dd>até <b>' + num(rec.maxEntregadores) + '</b></dd><dt>App do entregador e rastreio ao vivo</dt><dd>' + sim(rec.appEntregador) + '</dd><dt>Domínio próprio</dt><dd>' + sim(rec.dominioProprio) + '</dd>' + (rec.grupo ? '<dt>Rede de lojas</dt><dd>' + sim(true) + '</dd>' : '') + '</dl>' +
    '<p class="nota">Para mudar de plano, fale com o suporte.</p></section>' +
    '<section class="card"><h3>Módulos adicionais</h3><div class="sal-mods">' + (a.adicionais || []).map((ad) => '<div class="sal-mod"><div class="card-topo"><div><b>' + esc(ad.nome) + '</b> ' + estado(ad) + (ad.codigo === 'salao' && ad.ligado ? ' <span class="tag">' + esc(faixa(ad)) + '</span>' : '') + '<p>' + esc(ad.descricao) + '</p></div></div>' +
      '<div class="linha-form">' + (!ad.ligado && !(ad.estado && ad.estado.situacao === 'pedido') ? (ad.codigo === 'rodizio' && !(rec.salao && rec.salao.ligado) ? '<span class="nota">Precisa do Salão ativo.</span>' : '<button type="button" class="btn sm prim" data-ativar="' + esc(ad.codigo) + '">Quero ativar' + (ad.podeTestar ? ' (30 dias grátis)' : '') + '</button>') : '') +
      (ad.codigo === 'salao' && ad.ligado && (ad.faixas || []).length > ((ad.estado && ad.estado.faixa) || 0) + 1 ? '<button type="button" class="btn sm" data-amplia="' + ((ad.estado.faixa || 0) + 1) + '">Pedir mais mesas</button>' : '') +
      (ad.ligado && ad.codigo === 'salao' ? '<a class="btn sm" href="#/salao">Abrir o Salão</a>' : '') + '</div></div>').join('') + '</div></section></div>';
  $('#conteudo').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-amplia]');
    if (!b) return;
    const ad = a.adicionais.find((x) => x.codigo === 'salao'), f = ad.faixas[+b.dataset.amplia];
    if (!confirm('Pedir a faixa ' + (f.mesas ? 'de até ' + f.mesas + ' mesas' : 'sem limite de mesas') + '? O suporte recebe o pedido e muda a faixa.')) return;
    b.disabled = true;
    try { await api('POST', '/api/assinatura/adicionais/salao', { faixa: +b.dataset.amplia, obs: 'Pedido de ampliação: ' + (f.mesas ? 'até ' + f.mesas + ' mesas' : 'sem limite') }); toast('Pedido enviado. O suporte vai entrar em contato.'); }
    catch (er) { toast(er.status === 409 ? 'Para ampliar um módulo já contratado, fale com o suporte (o pedido pela gestão vale só durante o teste).' : er.message); b.disabled = false; }
  }, { once: false });
}
