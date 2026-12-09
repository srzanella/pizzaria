/* Gestão — Marketing: as ferramentas para a loja vender mais (só administradores veem o menu). Entra no mesmo escopo
   de paginas.js e analises.js (o build junta os arquivos): usa E, D, api, tile, cartao, calcula, carregaAnalise etc.

     Painel             meta do mês, os números de cada ferramenta e os ajustes (link do Google, carrinho)
     Clientes 9box      valor × recência (no ritmo de cada cliente) com a ação sugerida de cada quadro (base.js →
                        segmentaClientes, que também alimenta a tela Clientes)
     Campanhas          público → mensagem pronta no WhatsApp (link wa.me) + cupom pessoal → quem voltou e quanto gastou;
                        aniversariantes da semana
     Carrinhos          quem digitou o WhatsApp e não enviou o pedido (24 h), com o lembrete pronto
     Venda adicional    o que vai junto no pedido e quanto pesa no ticket; destaques do "Combina com…" do site
     Dias fracos        os dias e horários mais fracos das últimas 8 semanas, com o ganho estimado de uma ação
     Engenharia         popularidade × margem (custo em % por categoria, com ajuste em R$ por item)
     Indique um amigo   crédito de fidelidade para quem indica e para o amigo
   Fidelidade e Avaliações (extras.js) mudam para este grupo do menu e continuam abertas para a equipe toda. */
Object.assign(ICO, {
  marketing: '<path d="M3 11v3a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  perfis: '<rect x="3" y="3" width="5" height="5" rx="1"/><rect x="9.5" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><rect x="16" y="9.5" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><rect x="9.5" y="16" width="5" height="5" rx="1"/><rect x="16" y="16" width="5" height="5" rx="1"/>',
  campanhas: '<path d="m21 3-9.5 9.5M21 3l-6.5 18-3-8.5L3 9.5z"/>',
  carrinhos: '<path d="M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.4-1.1L21 8H6.2"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  adicional: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
  diasfracos: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 15l3 3 3-3"/>',
  engenharia: '<path d="M12 3v18M3 12h18"/><circle cx="7.5" cy="7.5" r="1.6"/><circle cx="16.5" cy="7.5" r="1.6"/><circle cx="7.5" cy="16.5" r="1.6"/><circle cx="16.5" cy="16.5" r="1.6"/>',
  indicacoes: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5.4 6-5.4s5.4 2 6 5.4"/><path d="M17 8v6M14 11h6"/>'
});
// grupo novo no menu (antes de Configurações); Avaliações e Fidelidade saem de Negócio e vêm para cá
(function menuMarketing() {
  const neg = NAV[1][1];
  const tira = (id) => { const i = neg.findIndex((x) => x[0] === id); return i >= 0 ? neg.splice(i, 1)[0] : null; };
  const fid = tira('fidelidade'), ava = tira('avaliacoes');
  const itens = [['marketing', 'Painel'], ['perfis', 'Clientes 9box'], ['campanhas', 'Campanhas'], ['carrinhos', 'Carrinhos'], ['adicional', 'Venda adicional'], ['diasfracos', 'Dias fracos'], ['engenharia', 'Engenharia de cardápio'], ['indicacoes', 'Indique um amigo']].concat([fid, ava].filter(Boolean));
  NAV.splice(NAV.length - 1, 0, ['Marketing', itens]);
  Object.assign(TITULOS, { marketing: 'Marketing', perfis: 'Clientes 9box', campanhas: 'Campanhas', carrinhos: 'Carrinhos abandonados', adicional: 'Venda adicional', diasfracos: 'Dias fracos', engenharia: 'Engenharia de cardápio', indicacoes: 'Indique um amigo' });
  ['marketing', 'perfis', 'campanhas', 'carrinhos', 'adicional', 'diasfracos', 'engenharia', 'indicacoes'].forEach((id) => SO_ADMIN.add(id));
})();

(function estiloMarketing() {
  const s = document.createElement('style');
  s.textContent = [
    '.mk-grade9{display:grid;grid-template-columns:auto repeat(3,minmax(0,1fr));gap:8px;align-items:stretch}',
    '.mk-grade9 .mk-eixo{font-size:12px;font-weight:800;color:var(--texto-2);display:flex;align-items:center;justify-content:center;text-align:center;padding:4px}',
    '.mk-grade9 .mk-eixo.v{writing-mode:vertical-rl;transform:rotate(180deg)}',
    '.mk-box{display:grid;gap:4px;align-content:start;text-align:left;padding:12px;border-radius:14px;border:0;cursor:pointer;font:inherit;color:inherit;box-shadow:inset 0 0 0 1.5px rgba(0,0,0,.06);min-height:112px}',
    '.mk-box b{font-size:14px}.mk-box .mk-n{font-size:26px;font-weight:900;line-height:1}.mk-box small{font-size:12px;opacity:.8}',
    '.mk-box[aria-pressed="true"]{box-shadow:inset 0 0 0 3px var(--verde)}',
    '.mk-box:focus-visible{outline:3px solid var(--verde);outline-offset:2px}',
    '.mk-grade9.mini .mk-box{min-height:0;padding:8px 10px}.mk-grade9.mini .mk-n{font-size:20px}.mk-grade9.mini small{display:none}',
    '.seg-alto-emdia,.mk-alto-emdia{background:#DDEFD9;color:#1F5A2A}',
    '.seg-alto-esfriando,.mk-alto-esfriando{background:#FCE9C7;color:#7A4B07}',
    '.seg-alto-sumido,.mk-alto-sumido{background:#F8D7D0;color:#8E2A17}',
    '.seg-medio-emdia,.mk-medio-emdia{background:#E7F2E2;color:#2E5E33}',
    '.seg-medio-esfriando,.mk-medio-esfriando{background:#FBF0D8;color:#6E5212}',
    '.seg-medio-sumido,.mk-medio-sumido{background:#F7E3DD;color:#7E3524}',
    '.seg-baixo-emdia,.mk-baixo-emdia{background:#EEF4FA;color:#24507A}',
    '.seg-baixo-esfriando,.mk-baixo-esfriando{background:#F3F0EA;color:#5F5546}',
    '.seg-baixo-sumido,.mk-baixo-sumido{background:#EFEDEA;color:#6B655C}',
    '.mk-acao{padding:14px 16px;border-radius:14px;background:var(--fundo,#f6f1e8);display:grid;gap:6px}',
    '.mk-acao h4{margin:0}.mk-acao p{margin:0}',
    '.mk-form{display:grid;gap:12px}.mk-form .linha{display:flex;gap:12px;flex-wrap:wrap;align-items:end}',
    '.mk-form label.rot{display:grid;gap:4px;font-weight:700;font-size:13px}',
    '.mk-form textarea.campo{min-height:130px;font:inherit}',
    '.mk-previa{white-space:pre-wrap;padding:12px 14px;border-radius:12px;background:#E9F7E4;border:1px solid #CFE8C6;font-size:14px}',
    '.mk-envios li{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--linha-2);flex-wrap:wrap}',
    '.mk-envios{list-style:none;margin:0;padding:0}.mk-envios .dir{display:flex;gap:6px;align-items:center;flex-wrap:wrap}',
    '.mk-envios .ok{color:var(--verde);font-weight:800}.mk-envios .saiu{opacity:.55}',
    '.mk-ferr{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}',
    '.mk-ferr a{display:grid;gap:4px;padding:14px;border-radius:14px;background:var(--sup);box-shadow:var(--sombra);color:inherit;text-decoration:none}',
    '.mk-ferr a b{display:flex;gap:8px;align-items:center}.mk-ferr a span{font-size:13px;color:var(--texto-2)}',
    '.mk-quad{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}',
    '.mk-quad section{padding:14px;border-radius:14px;display:grid;gap:6px;align-content:start}',
    '.mk-quad h4{margin:0;display:flex;justify-content:space-between}.mk-quad p{margin:0;font-size:13px}',
    '.mk-q-estrela{background:#DDEFD9}.mk-q-burro{background:#FCE9C7}.mk-q-enigma{background:#E3ECF7}.mk-q-cao{background:#F1E4E0}',
    '.mk-chips{display:flex;flex-wrap:wrap;gap:4px}.mk-chips span{font-size:12px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.7)}',
    '.mk-in-num{width:90px}',
    '@media (max-width:760px){.mk-grade9{grid-template-columns:auto repeat(3,minmax(0,1fr));gap:5px}.mk-box{padding:8px;min-height:84px}.mk-box small{display:none}.mk-box .mk-n{font-size:20px}.mk-quad{grid-template-columns:1fr}}'
  ].join('\n');
  document.head.appendChild(s);
})();

/* ======================= 9box ======================= */
const NB_VALOR = [['alto', 'Valor alto'], ['medio', 'Valor médio'], ['baixo', 'Valor baixo']];
const NB_REC = [['emdia', 'Em dia'], ['esfriando', 'Esfriando'], ['sumido', 'Sumido']];
// o que fazer com cada quadro (nome, explicação, ação e a mensagem sugerida da campanha)
const NOVE = {
  'alto-emdia': { acao: 'Agradeça e peça avaliação e indicação. Não dê desconto: eles já vêm sozinhos.', cupom: null,
    msg: 'Oi, {nome}! Aqui é da {loja}. Passando só pra agradecer: você é um dos clientes que mais pedem com a gente e isso faz toda a diferença. Se puder, conta pros amigos o que achou? {link}' },
  'alto-esfriando': { acao: 'Um lembrete com o favorito dele ou uma novidade, sem desconto grande.', cupom: { tipo: 'valor', valor: 5, minimo: 0, dias: 7 },
    msg: 'Oi, {nome}! Faz uns dias que você não pede {sabor} com a gente. Que tal hoje? Separei {desconto} pra você com o cupom {cupom} (vale até {validade}). {link}' },
  'alto-sumido': { acao: 'Contato pessoal do dono: pergunte se aconteceu alguma coisa. Vale uma oferta forte.', cupom: { tipo: 'pct', valor: 15, minimo: 0, dias: 10 },
    msg: 'Oi, {nome}, tudo bem? Aqui é da {loja}. Sentimos sua falta! Aconteceu alguma coisa da última vez? Queremos muito te ver de volta: use o cupom {cupom} e ganhe {desconto} (até {validade}). {link}' },
  'medio-emdia': { acao: 'Aumente o ticket: sugira borda, bebida ou combo. Não precisa de desconto.', cupom: null,
    msg: 'Oi, {nome}! Já provou o nosso combo da casa? Fica mais em conta que pedir separado. Dá uma olhada: {link}' },
  'medio-esfriando': { acao: 'Lembrete no dia e na hora em que ele costuma pedir.', cupom: { tipo: 'valor', valor: 5, minimo: 40, dias: 7 },
    msg: 'Oi, {nome}! Bateu a vontade de {sabor}? Hoje tem {desconto} pra você com o cupom {cupom} (até {validade}). {link}' },
  'medio-sumido': { acao: 'Cupom de volta com prazo curto.', cupom: { tipo: 'pct', valor: 10, minimo: 0, dias: 7 },
    msg: 'Oi, {nome}! Faz tempo, hein? Pra matar a saudade: {desconto} com o cupom {cupom}, válido até {validade}. {link}' },
  'baixo-emdia': { acao: 'Estreantes: incentive o segundo pedido em até 15 dias.', cupom: { tipo: 'valor', valor: 5, minimo: 30, dias: 15 },
    msg: 'Oi, {nome}! Obrigado por pedir na {loja}. Pro seu próximo pedido tem {desconto} com o cupom {cupom} (até {validade}). {link}' },
  'baixo-esfriando': { acao: 'Oferta de entrada para criar o hábito.', cupom: { tipo: 'pct', valor: 10, minimo: 0, dias: 7 },
    msg: 'Oi, {nome}! Que tal repetir a dose? Tem {desconto} esperando por você com o cupom {cupom} (até {validade}). {link}' },
  'baixo-sumido': { acao: 'Campanha barata em massa, ou deixe ir: não gaste muito aqui.', cupom: { tipo: 'pct', valor: 10, minimo: 40, dias: 7 },
    msg: 'Oi, {nome}! A {loja} está com novidades no cardápio. Pra conhecer, use o cupom {cupom} e ganhe {desconto} (até {validade}). {link}' }
};
const MSG_ANIVER = 'Feliz aniversário, {nome}! 🎉 A {loja} preparou um presente: {desconto} no seu pedido da semana com o cupom {cupom} (até {validade}). {link}';
const MSG_CARRINHO = 'Oi, {nome}! Vi que você montou um pedido aqui na {loja} e não chegou a enviar ({itens}). Quer terminar? É só voltar por aqui: {link}';
const RODAPE_SAIR = '\n\nPara não receber mais mensagens, responda SAIR.';
function NOVE_DICA(id) { return (NOVE[id] || {}).acao || ''; } // dica do quadro na ficha do cliente (paginas.js)
const nomeBox = (id) => (SEGMENTOS[id] || ['—'])[0];

function contaBoxes(lista) {
  const m = {};
  for (const v of NB_VALOR) for (const r of NB_REC) m[v[0] + '-' + r[0]] = { n: 0, gasto: 0, l: [] };
  for (const c of lista) if (c.pedidos > 0 && m[c.box]) { m[c.box].n++; m[c.box].gasto += c.gasto; m[c.box].l.push(c); }
  return m;
}
function htmlGrade9(m, sel, mini) {
  let h = '<div class="mk-grade9' + (mini ? ' mini' : '') + '" role="group" aria-label="Clientes por valor e recência"><span></span>' + NB_REC.map(([, n]) => '<span class="mk-eixo">' + n + '</span>').join('');
  for (const [v, nv] of NB_VALOR) {
    h += '<span class="mk-eixo v">' + nv + '</span>';
    for (const [r] of NB_REC) {
      const id = v + '-' + r, x = m[id];
      h += '<button type="button" class="mk-box mk-' + id + '" data-box="' + id + '" aria-pressed="' + (sel === id) + '"><b>' + esc(nomeBox(id)) + '</b><span class="mk-n">' + num(x.n) + '</span><small>' + brlCurto(x.gasto) + ' gastos · ' + esc(NOVE[id].acao.split(':')[0].split('.')[0]) + '</small></button>';
    }
  }
  return h + '</div>';
}

/* ---------------- config e utilidades ---------------- */
const MK = { cfg: null, fidLigada: false };
async function carregaMkCfg(forcar) {
  if (!MK.cfg || forcar) { const j = await api('GET', '/api/marketing/config'); MK.cfg = j.config; MK.fidLigada = j.fidelidadeLigada; }
  return MK.cfg;
}
async function salvaMkCfg(parcial, msg) {
  const j = await api('PATCH', '/api/marketing/config', parcial);
  MK.cfg = j.config; MK.fidLigada = j.fidelidadeLigada;
  if (msg !== false) toast(msg || 'Salvo.');
  return MK.cfg;
}
const linkSite = () => location.origin + '/';
const textoDesconto = (c) => (!c ? '' : (c.tipo === 'valor' ? brl(c.valor) : num(c.valor, c.valor % 1 ? 1 : 0) + '%') + ' de desconto' + (c.minimo > 0 ? ' (pedido a partir de ' + brl(c.minimo) + ')' : ''));
function preencheMsg(modelo, x) {
  const fav = x.favorito || '';
  let t = String(modelo || '')
    .replace(/\{nome\}/g, primeiroNome(x.nome))
    .replace(/\{sabor\}/g, fav || (ehLanches() ? 'o seu lanche preferido' : ehRestaurante() ? 'o seu prato preferido' : 'a sua pizza preferida'))
    .replace(/\{cupom\}/g, x.cupom || '')
    .replace(/\{desconto\}/g, textoDesconto(x.cupomInfo))
    .replace(/\{validade\}/g, x.validade ? dataBR(x.validade) : '')
    .replace(/\{itens\}/g, x.itens || '')
    .replace(/\{link\}/g, linkSite())
    .replace(/\{loja\}/g, nomeLoja());
  return t.replace(/[ \t]+\n/g, '\n').trim() + RODAPE_SAIR;
}
const linkZap = (fone, texto) => { const z = foneZap(fone); return z ? 'https://wa.me/' + z + '?text=' + encodeURIComponent(texto) : null; };
const favoritoDe = (c) => (c && c.sabores && c.sabores.length ? nomeSabor(c.sabores[0]) : '');
const mapaClientes = () => new Map((E.clientes || []).map((c) => [c.chave, c]));

/* ======================= Painel ======================= */
PAGINAS.marketing = async () => {
  const c = $('#conteudo');
  const perMes = intervalo('mes');
  const [cfg, resumo, an, lista] = await Promise.all([carregaMkCfg(true), api('GET', '/api/marketing/resumo?hoje=' + E.hoje), carregaAnalise(perMes), carregaClientes(true)]);
  const R = calcula(an.pedidos.filter((p) => p.d >= perMes.de && p.d <= perMes.ate), an.faixas);
  // meta do mês: o que já entrou, o ritmo até aqui (por dia aberto) e o que falta por dia aberto daqui até o fim
  const fim = somaDias(somaDias(E.hoje.slice(0, 8) + '01', 32).slice(0, 8) + '01', -1);
  const abertosPassados = diasDoPeriodo(perMes.de, somaDias(E.hoje, -1)).filter(aberto).length;
  const abertosRestantes = diasDoPeriodo(E.hoje, fim).filter(aberto).length;
  const ritmo = abertosPassados ? (R.vendas - (R.porDia.get(E.hoje) || { valor: 0 }).valor) / abertosPassados : 0;
  const meta = cfg.metaMensal || 0;
  const projecao = R.vendas + ritmo * Math.max(0, abertosRestantes - ((R.porDia.get(E.hoje) || {}).valor ? 1 : 0));
  const falta = Math.max(0, meta - R.vendas);
  const porDia = abertosRestantes ? falta / abertosRestantes : falta;
  const m = contaBoxes(lista);
  const ativos = lista.filter((x) => x.pedidos > 0).length;
  c.innerHTML = '<div class="pg-w">' +
    '<section class="card"><header class="card-topo"><div><h3>Meta do mês</h3><p>' + esc(perMes.rotulo) + ' · faturamento dos pedidos não cancelados</p></div></header>' +
      (meta ? '<div class="tiles">' + tile({ rotulo: 'Faturado no mês', valor: brlTile(R.vendas), sub: pct(meta ? R.vendas / meta : 0) + ' da meta de ' + brl(meta), heroi: true }) +
        tile({ rotulo: 'Falta', valor: brlTile(falta), sub: falta ? brl(porDia) + ' por dia aberto (' + abertosRestantes + ' dias)' : 'meta batida!' }) +
        tile({ rotulo: 'Ritmo até ontem', valor: brlTile(ritmo), sub: 'por dia aberto · ' + (ritmo >= porDia || !falta ? 'no ritmo da meta' : 'abaixo do necessário') }) +
        tile({ rotulo: 'Projeção do mês', valor: brlTile(projecao), sub: projecao >= meta ? 'bate a meta no ritmo atual' : 'faltariam ' + brl(meta - projecao) }) + '</div>' + medidor(R.vendas, meta)
        : '<p class="nota">Defina quanto quer faturar no mês: o painel mostra o ritmo, o que falta por dia e a projeção.</p>') +
      '<form class="mk-form" id="fMeta"><div class="linha"><label class="rot">Meta de faturamento do mês (R$)<input class="campo mk-in-num" id="mkMeta" inputmode="numeric" value="' + (meta || '') + '" style="width:160px"></label><button class="btn sm prim" type="submit">Salvar meta</button></div></form></section>' +
    '<div class="tiles">' +
      tile({ rotulo: 'Carrinhos abertos (24 h)', valor: num(resumo.carrinhos.n), sub: brl(resumo.carrinhos.valor) + ' parados', ajuda: 'Clientes que digitaram o WhatsApp no site e não enviaram o pedido.' }) +
      tile({ rotulo: 'Recuperados (30 dias)', valor: num(resumo.recuperados.n), sub: brl(resumo.recuperados.valor) + ' que voltaram depois do lembrete' }) +
      tile({ rotulo: 'Campanhas (45 dias)', valor: num(resumo.campanhas.n), sub: (resumo.campanhas.contatados ? 'índice de sucesso ' + pct(resumo.campanhas.voltaram / resumo.campanhas.contatados, 1) + ' (' + num(resumo.campanhas.voltaram) + ' de ' + num(resumo.campanhas.contatados) + ')' : 'nenhum envio marcado') + ' · ' + brl(resumo.campanhas.valor) }) +
      tile({ rotulo: 'Aniversariantes (7 dias)', valor: num(resumo.aniversariantes), sub: 'com telefone e aceitando mensagens' }) +
      tile({ rotulo: 'Indicações', valor: num(resumo.indicacoes.premiadas), sub: num(resumo.indicacoes.pendentes) + ' aguardando o pedido ser entregue' }) + '</div>' +
    '<div class="grade-2 larga-esq"><section class="card"><header class="card-topo"><div><h3>Seus clientes no 9box</h3><p>' + num(ativos) + (ativos === 1 ? ' cliente' : ' clientes') + ' · toque num quadro para ver quem está nele e o que fazer</p></div><a class="link" href="#/perfis">abrir</a></header>' + htmlGrade9(m, null, true) + '</section>' +
    '<section class="card"><h3>Ajustes</h3><form class="mk-form" id="fAjMk">' +
      '<label class="rot">Link da loja no Google (para pedir avaliação)<input class="campo" id="mkGoogle" placeholder="https://g.page/r/.../review" value="' + esc(cfg.google.url) + '"></label>' +
      '<p class="nota">Quem dá nota 5 no pedido vê o botão "Avaliar no Google". No Google Meu Negócio: Perfil → Pedir avaliações → copiar link.</p>' +
      '<label class="check"><input type="checkbox" id="mkCarrinho"' + (cfg.carrinho.ligado ? ' checked' : '') + '> Guardar o carrinho de quem digita o WhatsApp e não envia (24 h, com aviso ao cliente)</label>' +
      '<label class="rot">Janela para medir as campanhas (dias)<input class="campo mk-in-num" id="mkJanela" inputmode="numeric" value="' + cfg.janelaDias + '"></label>' +
      '<button class="btn sm prim" type="submit">Salvar ajustes</button></form></section></div>' +
    '<h3 class="sec-tit">Ferramentas</h3><div class="mk-ferr">' + [
      ['perfis', 'Clientes 9box', 'Quem está esfriando, quem sumiu e o que fazer com cada grupo.'],
      ['campanhas', 'Campanhas', 'Mensagem pronta no WhatsApp com cupom pessoal e o resultado de cada envio.'],
      ['carrinhos', 'Carrinhos', 'Quem começou o pedido e não enviou, com o lembrete pronto.'],
      ['adicional', 'Venda adicional', 'O que vai junto no pedido e o que o site sugere primeiro.'],
      ['diasfracos', 'Dias fracos', 'O dia e o horário em que o forno fica parado, com a ação sugerida.'],
      ['engenharia', 'Engenharia de cardápio', 'O que vende muito e dá pouca margem (e o contrário).'],
      ['indicacoes', 'Indique um amigo', 'Crédito para quem indica e para o amigo novo.']
    ].map(([id, n, t]) => '<a href="#/' + id + '"><b>' + icone(id) + esc(n) + '</b><span>' + esc(t) + '</span></a>').join('') + '</div></div>';
  c.querySelector('.mk-grade9').addEventListener('click', (e) => { const b = e.target.closest('[data-box]'); if (b) location.hash = '#/perfis/' + b.dataset.box; });
  $('#fMeta').addEventListener('submit', async (e) => { e.preventDefault(); try { await salvaMkCfg({ metaMensal: Math.round(+String($('#mkMeta').value).replace(/\D/g, '') || 0) }, 'Meta salva.'); PAGINAS.marketing(); } catch (er) { toast(er.message); } });
  $('#fAjMk').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = $('#mkGoogle').value.trim();
    if (url && !/^https:\/\//.test(url)) { toast('O link do Google começa com https://'); return; }
    try { await salvaMkCfg({ google: { url }, carrinho: { ligado: $('#mkCarrinho').checked }, janelaDias: +$('#mkJanela').value || 14 }, 'Ajustes salvos.'); } catch (er) { toast(er.message); }
  });
};

/* ======================= Clientes 9box ======================= */
PAGINAS.perfis = async () => {
  const c = $('#conteudo');
  const lista = await carregaClientes(true);
  const m = contaBoxes(lista);
  let sel = NOVE[E.param] ? E.param : null;
  const ativos = lista.filter((x) => x.pedidos > 0);
  c.innerHTML = '<div class="pg-w"><section class="card"><header class="card-topo"><div><h3>Clientes por valor e recência</h3><p>Valor: quanto o cliente já gastou, em terços da sua base. Recência: há quanto tempo ele não pede, comparado ao ritmo dele (quem pede toda semana e sumiu há 3 semanas já está esfriando).</p></div></header>' +
    (ativos.length < 9 ? '<div class="alerta">Com só ' + num(ativos.length) + (ativos.length === 1 ? ' cliente' : ' clientes') + ' a classificação ainda não diz muito. Ela fica confiável depois de algumas dezenas de clientes.</div>' : '') +
    htmlGrade9(m, sel, false) + '</section><div id="mkBox"></div></div>';
  const desenhaBox = () => {
    const box = $('#mkBox');
    if (!sel) { box.innerHTML = '<p class="nota">Toque num quadro para ver os clientes e a ação sugerida.</p>'; return; }
    const x = m[sel], nv = NOVE[sel];
    const l = x.l.slice().sort((a, b) => b.gasto - a.gasto);
    const podem = l.filter((y) => y.fone && !y.semCampanha).length;
    box.innerHTML = '<section class="card"><header class="card-topo"><div><h3><span class="seg-chip seg-' + sel + '">' + esc(nomeBox(sel)) + '</span> ' + num(x.n) + ' clientes</h3><p>' + esc(SEGMENTOS[sel][1]) + '</p></div>' +
      '<div class="barra-dir"><button type="button" class="btn sm" id="mkCsv">' + icone('baixar') + 'Planilha</button>' + (podem ? '<a class="btn sm prim" href="#/campanhas/novo:' + sel + '">' + icone('campanhas') + 'Criar campanha (' + num(podem) + ')</a>' : '') + '</div></header>' +
      '<div class="mk-acao"><h4>O que fazer</h4><p>' + esc(nv.acao) + '</p>' + (nv.cupom ? '<p class="nota">Sugestão de cupom: ' + esc(textoDesconto(nv.cupom)) + ', válido por ' + nv.cupom.dias + ' dias.</p>' : '<p class="nota">Sem cupom: aqui o desconto só tira margem.</p>') + '</div>' +
      (l.length ? '<div class="tab-wrap"><table class="tab clicavel compacta"><thead><tr><th>Cliente</th><th class="n">Pedidos</th><th class="n">Gasto</th><th>Pede a cada</th><th>Último pedido</th><th></th></tr></thead><tbody>' +
        l.slice(0, 200).map((y) => '<tr data-acao="abrir-cliente" data-chave="' + esc(y.chave) + '" tabindex="0"><td><b>' + esc(y.nome) + '</b><br><small>' + esc(y.fone || 'sem telefone') + '</small></td><td class="n">' + y.pedidos + '</td><td class="n">' + brl(y.gasto) + '</td><td>' + (y.freq != null ? Math.round(y.freq) + ' dias' : '—') + '</td><td>' + esc(diasRel(y.semPedir)) + '</td><td>' + (y.semCampanha ? '<span class="tag">não quer mensagens</span>' : '') + '</td></tr>').join('') +
        '</tbody></table></div>' + (l.length > 200 ? '<p class="nota">Mostrando os 200 que mais gastam. A planilha traz todos.</p>' : '') : vazioMini('Ninguém neste quadro agora.')) + '</section>';
    $('#mkCsv').addEventListener('click', () => baixaCSV('9box-' + sel + '-' + E.hoje + '.csv', ['nome', 'telefone', 'pedidos', 'gasto_total', 'ultimo_pedido', 'recebe_mensagens'], l.map((y) => [y.nome, y.fone, y.pedidos, dec(y.gasto), dataBR(y.ultimo), y.semCampanha ? 'não' : 'sim'])));
  };
  c.querySelector('.mk-grade9').addEventListener('click', (e) => {
    const b = e.target.closest('[data-box]');
    if (!b) return;
    sel = b.dataset.box;
    $$('[data-box]', c).forEach((x) => x.setAttribute('aria-pressed', x === b));
    history.replaceState(null, '', '#/perfis/' + sel);
    desenhaBox();
  });
  desenhaBox();
};

/* ======================= Campanhas ======================= */
// públicos possíveis: os 9 quadros, aniversariantes, carrinhos abertos e todos os clientes
async function publicosCampanha() {
  const lista = await carregaClientes(false);
  const m = contaBoxes(lista);
  const P = [];
  for (const v of NB_VALOR) for (const r of NB_REC) { const id = v[0] + '-' + r[0]; P.push({ id, nome: nomeBox(id) + ' (' + v[1].toLowerCase() + ', ' + r[1].toLowerCase() + ')', clientes: m[id].l, msg: NOVE[id].msg, cupom: NOVE[id].cupom }); }
  P.push({ id: 'aniversario', nome: 'Aniversariantes dos próximos 7 dias', carrega: async () => (await api('GET', '/api/marketing/aniversariantes?dias=7&hoje=' + E.hoje)).clientes.filter((x) => !x.fora).map((x) => ({ chave: x.cliente, nome: x.nome, fone: x.fone })), msg: MSG_ANIVER, cupom: { tipo: 'pct', valor: 15, minimo: 0, dias: 7 } });
  P.push({ id: 'carrinhos', nome: 'Carrinhos abertos (24 h)', carrega: async () => (await api('GET', '/api/marketing/carrinhos')).carrinhos.filter((x) => !x.fora).map((x) => ({ chave: x.cliente, nome: x.nome, fone: x.fone })), msg: MSG_CARRINHO.replace(' ({itens})', ''), cupom: null });
  P.push({ id: 'todos', nome: 'Todos os clientes', clientes: lista.filter((x) => x.pedidos > 0), msg: 'Oi, {nome}! Novidade na {loja}: {desconto} no seu próximo pedido com o cupom {cupom} (até {validade}). {link}', cupom: { tipo: 'pct', valor: 10, minimo: 0, dias: 7 } });
  return P;
}
PAGINAS.campanhas = async () => {
  if (/^\d+$/.test(E.param)) return detalheCampanha(+E.param);
  const c = $('#conteudo');
  const [{ campanhas }, ani] = await Promise.all([api('GET', '/api/marketing/campanhas'), api('GET', '/api/marketing/aniversariantes?dias=7&hoje=' + E.hoje), carregaMkCfg(false)]);
  const novo = E.param.startsWith('novo') ? E.param.split(':')[1] || '' : null;
  const aniv = ani.clientes;
  c.innerHTML = '<div class="pg-w"><div class="barra"><div class="barra-dir"><button type="button" class="btn prim" id="mkNova">' + icone('campanhas') + 'Nova campanha</button></div></div><div id="mkForm"></div>' +
    '<section class="card"><header class="card-topo"><div><h3>Campanhas</h3><p>Índice de sucesso: dos clientes que receberam, quantos compraram dentro da janela da campanha. Entre parênteses, quanto esse mesmo grupo já comprava nos dias antes.</p></div></header>' +
    (campanhas.length ? '<div class="tab-wrap"><table class="tab clicavel"><thead><tr><th>Campanha</th><th>Quando</th><th class="n">Enviadas</th><th class="n">Índice de sucesso</th><th class="n">Ganho</th><th class="n">Pedidos</th><th class="n">Faturou</th><th class="n">Cupons usados</th></tr></thead><tbody>' +
      campanhas.map((x) => '<tr data-camp="' + x.id + '" tabindex="0"><td><b>' + esc(x.nome) + '</b><br><small>' + esc(x.publico) + (x.medindo ? ' · medindo' : '') + '</small></td><td>' + esc(dataBR(String(x.em).slice(0, 10))) + '</td><td class="n">' + x.enviados + ' de ' + x.envios + '</td>' +
        '<td class="n">' + (x.contatados ? '<b>' + pct(x.indice, 1) + '</b> <small>(' + x.voltaram + ' de ' + x.contatados + ' · antes ' + pct(x.indiceAntes) + ')</small>' : '—') + '</td><td class="n">' + (x.contatados ? pontos(x.ganho) : '—') + '</td>' +
        '<td class="n">' + x.pedidos + '</td><td class="n">' + brl(x.valor) + '</td><td class="n">' + (x.cupom ? x.cuponsUsados : '—') + '</td></tr>').join('') + '</tbody></table></div>'
      : vazio({ arte: 'clientes', compacto: true, titulo: 'Nenhuma campanha ainda', texto: 'Comece pelos clientes que estão esfriando: são os mais fáceis de trazer de volta.', acoes: '<a class="btn sm prim" href="#/perfis/alto-esfriando">Ver quem está esfriando</a>' })) + '</section>' +
    htmlPorPublico(campanhas) +
    '<section class="card"><header class="card-topo"><div><h3>Aniversariantes dos próximos 7 dias</h3><p>Data informada pelo cliente na conta do site ou pela loja na ficha do cliente.</p></div>' + (aniv.some((x) => !x.fora) ? '<a class="btn sm" href="#/campanhas/novo:aniversario">Criar campanha de aniversário</a>' : '') + '</header>' +
    (aniv.length ? '<ul class="mk-envios">' + aniv.map((x) => '<li class="' + (x.fora ? 'saiu' : '') + '"><span><b>' + esc(x.nome || 'Cliente') + '</b> · ' + (x.emDias === 0 ? 'hoje' : x.emDias === 1 ? 'amanhã' : 'em ' + x.emDias + ' dias') + ' (' + esc(x.nascimento.slice(-2) + '/' + x.nascimento.slice(-5, -3)) + ')' + (x.fora ? ' · não quer mensagens' : '') + '</span><span class="dir"><button type="button" class="link" data-acao="abrir-cliente" data-chave="' + esc(x.cliente) + '">ficha</button></span></li>').join('') + '</ul>'
      : '<p class="nota">Ninguém faz aniversário nos próximos 7 dias (ou ainda não há datas cadastradas). A data pode ser posta na ficha de cada cliente.</p>') + '</section></div>';
  c.addEventListener('click', (e) => { const r = e.target.closest('tr[data-camp]'); if (r) location.hash = '#/campanhas/' + r.dataset.camp; });
  c.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-camp]')) location.hash = '#/campanhas/' + e.target.dataset.camp; });
  $('#mkNova').addEventListener('click', () => formCampanha(''));
  if (novo !== null) formCampanha(novo);
};
async function formCampanha(publicoInicial) {
  const box = $('#mkForm');
  box.innerHTML = '<p class="carregando">Carregando os públicos…</p>';
  const P = await publicosCampanha();
  const F = { pub: P.find((x) => x.id === publicoInicial) || P.find((x) => x.id === 'alto-esfriando'), clientes: [] };
  const desenha = async () => {
    const p = F.pub;
    F.clientes = p.carrega ? await p.carrega() : p.clientes;
    const podem = F.clientes.filter((x) => x.fone && !x.semCampanha);
    const cup = p.cupom;
    box.innerHTML = '<section class="card"><header class="card-topo"><div><h3>Nova campanha</h3><p>Cada cliente vira um envio: você abre o WhatsApp com a mensagem pronta e marca como enviado.</p></div><button type="button" class="link" id="mkFecha">fechar</button></header><form class="mk-form" id="fCamp">' +
      '<div class="linha"><label class="rot">Público<select class="campo" id="cPub">' + P.map((x) => '<option value="' + x.id + '"' + (x === p ? ' selected' : '') + '>' + esc(x.nome) + (x.clientes ? ' · ' + num(x.clientes.length) : '') + '</option>').join('') + '</select></label>' +
      '<label class="rot">Nome da campanha<input class="campo" id="cNome" maxlength="80" value="' + esc(p.id === 'aniversario' ? 'Aniversário ' + dataBR(E.hoje).slice(0, 5) : nomeBox(p.id) !== '—' ? nomeBox(p.id) + ' ' + dataBR(E.hoje).slice(0, 5) : p.nome) + '"></label></div>' +
      '<p class="nota"><b>' + num(podem.length) + '</b> de ' + num(F.clientes.length) + ' clientes podem receber' + (F.clientes.length - podem.length ? ' (os outros não têm telefone ou pediram para não receber)' : '') + '.</p>' +
      '<label class="rot">Mensagem<textarea class="campo" id="cMsg" maxlength="1000">' + esc(p.msg) + '</textarea></label>' +
      '<p class="nota">Use {nome}, {sabor} (o favorito do cliente), {cupom}, {desconto}, {validade}, {link} e {loja}. A frase "Para não receber mais mensagens, responda SAIR." vai sempre no fim.</p>' +
      '<label class="check"><input type="checkbox" id="cTemCupom"' + (cup ? ' checked' : '') + '> Dar um cupom pessoal (só vale para o WhatsApp de cada cliente, uma vez)</label>' +
      '<div class="linha" id="cCupom"' + (cup ? '' : ' hidden') + '><label class="rot">Tipo<select class="campo" id="cTipo"><option value="pct"' + (!cup || cup.tipo === 'pct' ? ' selected' : '') + '>% de desconto</option><option value="valor"' + (cup && cup.tipo === 'valor' ? ' selected' : '') + '>R$ de desconto</option></select></label>' +
        '<label class="rot">Desconto<input class="campo mk-in-num" id="cValor" inputmode="decimal" value="' + (cup ? String(cup.valor).replace('.', ',') : '10') + '"></label>' +
        '<label class="rot">Pedido mínimo (R$)<input class="campo mk-in-num" id="cMin" inputmode="decimal" value="' + (cup && cup.minimo ? String(cup.minimo).replace('.', ',') : '') + '" placeholder="0"></label>' +
        '<label class="rot">Validade (dias)<input class="campo mk-in-num" id="cDias" inputmode="numeric" value="' + (cup ? cup.dias : 7) + '"></label></div>' +
      '<div><b>Como fica</b> <small class="nota">(para ' + esc(podem[0] ? primeiroNome(podem[0].nome) : 'o primeiro cliente') + ')</small><div class="mk-previa" id="cPrevia"></div></div>' +
      '<div class="linha"><button class="btn prim" type="submit"' + (podem.length ? '' : ' disabled') + '>Criar campanha com ' + num(podem.length) + ' envios</button></div></form></section>';
    const cupomForm = () => ($('#cTemCupom').checked ? { tipo: $('#cTipo').value, valor: +String($('#cValor').value).replace(',', '.') || 0, minimo: +String($('#cMin').value).replace(',', '.') || 0, dias: Math.round(+$('#cDias').value) || 7 } : null);
    const previa = () => {
      const cp = cupomForm(), x = podem[0] || { nome: 'Maria', fone: '' };
      $('#cPrevia').textContent = preencheMsg($('#cMsg').value, { nome: x.nome, favorito: favoritoDe(x), cupom: cp ? 'EXEMPLO-7K2Q' : '', cupomInfo: cp, validade: cp ? somaDias(E.hoje, cp.dias) : '' });
    };
    previa();
    $('#fCamp').addEventListener('input', previa);
    $('#cTemCupom').addEventListener('change', () => { $('#cCupom').hidden = !$('#cTemCupom').checked; previa(); });
    $('#cPub').addEventListener('change', () => { F.pub = P.find((x) => x.id === $('#cPub').value); desenha(); });
    $('#mkFecha').addEventListener('click', () => { box.innerHTML = ''; history.replaceState(null, '', '#/campanhas'); });
    $('#fCamp').addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = e.target.querySelector('[type=submit]'); b.disabled = true;
      const msg = $('#cMsg').value, cp = cupomForm();
      if (/\{cupom\}/.test(msg) && !cp) { toast('A mensagem usa {cupom}: marque "Dar um cupom pessoal" ou tire o {cupom} do texto.'); b.disabled = false; return; }
      const extras = {};
      podem.forEach((x) => { const f = favoritoDe(x); if (f) extras[x.chave] = { favorito: f }; });
      try {
        const r = await api('POST', '/api/marketing/campanhas', { nome: $('#cNome').value, publico: F.pub.nome, mensagem: msg, cupom: cp, clientes: podem.map((x) => x.chave), extras });
        toast(r.envios + ' envios prontos.');
        location.hash = '#/campanhas/' + r.id;
      } catch (er) { toast(er.message); b.disabled = false; }
    });
  };
  await desenha();
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
/* qual público responde melhor: índice somado de todas as campanhas de cada público */
function htmlPorPublico(campanhas) {
  const g = new Map();
  for (const x of campanhas) {
    if (!x.contatados) continue;
    const k = x.publico || 'Sem público';
    const a = g.get(k) || { publico: k, n: 0, contatados: 0, voltaram: 0, antes: 0, valor: 0, medindo: false };
    a.n++; a.contatados += x.contatados; a.voltaram += x.voltaram; a.antes += Math.round(x.indiceAntes * x.contatados); a.valor += x.valor; a.medindo = a.medindo || x.medindo;
    g.set(k, a);
  }
  const l = Array.from(g.values()).map((a) => Object.assign(a, { indice: a.voltaram / a.contatados, ganho: (a.voltaram - a.antes) / a.contatados })).sort((a, b) => b.indice - a.indice);
  if (l.length < 2) return '';
  return '<section class="card"><header class="card-topo"><div><h3>Qual público responde melhor</h3><p>Índice de sucesso somando todas as campanhas de cada público (cada uma na sua janela).</p></div></header>' +
    ranking(l.map((a) => ({ nome: a.publico, sub: a.n + (a.n > 1 ? ' campanhas' : ' campanha') + ' · ' + num(a.contatados) + ' clientes · ganho ' + pontos(a.ganho) + (a.medindo ? ' · ainda medindo' : ''), v: a.indice, rotulo: pct(a.indice, 1) }))) + '</section>';
}
/* índice de sucesso: quem comprou nos N dias depois do contato × o mesmo público nos N dias antes */
const pontos = (v) => (v >= 0 ? '+' : '−') + num(Math.abs(v) * 100, 1).replace(/,0$/, '') + ' p.p.';
function htmlSucesso(suc, cp) {
  const opc = Array.from(new Set([7, 14, 30, 60, cp.janelaDias])).sort((a, b) => a - b);
  const topo = '<header class="card-topo"><div><h3>Índice de sucesso</h3><p>Dos clientes que receberam a mensagem, quantos compraram em até ' + suc.dias + ' dias. "Sem a campanha" é o mesmo grupo nos ' + suc.dias + ' dias antes dela: a diferença é o que a campanha trouxe.</p></div>' +
    '<div class="chips" role="group" aria-label="Período depois da campanha">' + opc.map((d) => '<button type="button" class="chip" data-suc-dias="' + d + '" aria-pressed="' + (d === suc.dias) + '">' + d + ' dias</button>').join('') + '</div></header>';
  const s = suc.dados;
  if (suc.carregando && !s) return topo + '<p class="nota">Calculando…</p>';
  if (!s) return topo + '<p class="nota">Não foi possível calcular agora.</p>';
  if (!s.contatados) return topo + vazioMini('Marque os envios como enviados para medir a campanha.');
  const avisos = [];
  if (s.semMarcacao) avisos.push('Nenhum envio foi marcado como enviado: a conta usa todos os clientes da campanha, a partir do dia em que ela foi criada.');
  if (s.medindo) avisos.push('Ainda medindo: ' + num(s.completos) + ' de ' + num(s.contatados) + ' clientes já passaram dos ' + s.dias + ' dias. O índice ainda pode subir.');
  const leitura = s.ganho > 0.005 ? 'A campanha trouxe ' + pontos(s.ganho) + ' acima do que esse grupo já comprava.' : s.ganho < -0.005 ? 'Esse grupo comprou menos depois da campanha do que antes.' : 'O grupo comprou o mesmo que já comprava antes da campanha.';
  return topo + (avisos.length ? '<div class="alerta">' + avisos.map(esc).join('<br>') + '</div>' : '') +
    '<div class="tiles">' +
    tile({ rotulo: 'Índice de sucesso', valor: pct(s.indice, 1), sub: num(s.voltaram) + ' de ' + num(s.contatados) + ' compraram em até ' + s.dias + ' dias', heroi: true, ajuda: 'Clientes que fizeram pelo menos um pedido (não cancelado) depois de receber a mensagem, divididos por quem recebeu.' }) +
    tile({ rotulo: 'Sem a campanha', valor: pct(s.indiceAntes, 1), sub: num(s.antes) + ' compraram nos ' + s.dias + ' dias antes', ajuda: 'O mesmo grupo de clientes, no mesmo número de dias antes da campanha. Em quem estava sumido isso fica perto de zero.' }) +
    tile({ rotulo: 'Ganho da campanha', valor: pontos(s.ganho), sub: 'índice menos "sem a campanha"' }) +
    tile({ rotulo: 'Tempo até voltar', valor: s.medianaDias == null ? '—' : s.medianaDias < 1 ? 'no mesmo dia' : num(s.medianaDias, s.medianaDias < 10 ? 1 : 0) + ' dias', sub: 'metade voltou até aqui' }) +
    tile({ rotulo: 'Faturou', valor: brlTile(s.valor), sub: num(s.pedidos) + ' pedidos' + (s.retorno != null ? ' · ' + brl(s.retorno) + ' por R$ 1 de desconto' : '') }) + '</div>' +
    '<p class="nota">' + esc(leitura) + '</p>' +
    grafLinha(s.curva.map((x) => ({ rot: 'dia ' + x.dia, y: x.depois * 100, y2: x.antes * 100, dica: 'Até o dia ' + x.dia + ' depois', dica2: x.dia + ' dias antes' })),
      { comparar: true, fmt: (v) => num(v, 1) + '%', curto: (v) => num(v, 0) + '%', nomeAtual: 'Depois da campanha (acumulado)', nomeAnterior: 'Mesmos dias antes', titulo: 'Clientes que compraram, dia a dia', alt: 200 });
}
async function detalheCampanha(id) {
  const c = $('#conteudo');
  const j = await api('GET', '/api/marketing/campanhas/' + id);
  const cp = j.campanha;
  $('#titulo').textContent = 'Campanha: ' + cp.nome;
  const validade = cp.cupom ? somaDias(String(cp.em).slice(0, 10), cp.cupom.dias) : '';
  const texto = (e) => preencheMsg(cp.mensagem, { nome: e.nome, favorito: e.favorito, cupom: e.cupom, cupomInfo: cp.cupom, validade });
  const suc = { dias: cp.janelaDias, dados: null, carregando: true };
  const carregaSucesso = async (dias) => {
    suc.dias = dias; suc.carregando = true;
    const box = $('#mkSucesso'); if (box) box.innerHTML = htmlSucesso(suc, cp);
    try { suc.dados = await api('GET', '/api/marketing/campanhas/' + id + '/sucesso?dias=' + dias); } catch (er) { suc.dados = null; toast(er.message); }
    suc.carregando = false;
    const b2 = $('#mkSucesso'); if (b2) b2.innerHTML = htmlSucesso(suc, cp);
  };
  const desenha = () => {
    const env = j.envios, enviados = env.filter((e) => e.enviado).length, voltaram = env.filter((e) => e.pedidos > 0);
    const proximo = env.find((e) => !e.enviado && !e.saiu);
    c.innerHTML = '<div class="pg-w"><div class="barra"><a class="link" href="#/campanhas">← Campanhas</a><div class="barra-dir"><button type="button" class="btn sm" id="mkApaga">Apagar campanha</button></div></div>' +
      '<div class="tiles">' + tile({ rotulo: 'Enviadas', valor: num(enviados) + ' de ' + num(env.length), sub: proximo ? 'faltam ' + num(env.filter((e) => !e.enviado && !e.saiu).length) : 'todas enviadas', heroi: true }) +
      tile({ rotulo: 'Voltaram', valor: num(voltaram.length), sub: enviados ? pct(voltaram.length / Math.max(1, enviados)) + ' de quem recebeu' : 'dentro de ' + cp.janelaDias + ' dias' }) +
      tile({ rotulo: 'Faturou', valor: brlTile(env.reduce((s, e) => s + e.valor, 0)), sub: num(env.reduce((s, e) => s + e.pedidos, 0)) + ' pedidos' }) +
      (cp.cupom ? tile({ rotulo: 'Cupons usados', valor: num(env.filter((e) => e.cupomUsado).length), sub: textoDesconto(cp.cupom) + ' · até ' + dataBR(validade) }) : '') + '</div>' +
      '<section class="card" id="mkSucesso">' + htmlSucesso(suc, cp) + '</section>' +
      '<section class="card"><header class="card-topo"><div><h3>' + esc(cp.nome) + '</h3><p>' + esc(cp.publico) + ' · criada em ' + esc(dataBR(String(cp.em).slice(0, 10))) + ' por ' + esc(cp.por) + '</p></div>' +
      (proximo ? '<button type="button" class="btn zap" data-mk-env="' + proximo.id + '">' + icone('zap') + 'Enviar para ' + esc(primeiroNome(proximo.nome)) + '</button>' : '') + '</header>' +
      '<p class="nota">Toque em "WhatsApp": a conversa abre com a mensagem pronta e o envio fica marcado. Se o cliente responder SAIR, toque em "pediu para sair".</p>' +
      '<ul class="mk-envios">' + env.map((e) => '<li class="' + (e.saiu ? 'saiu' : '') + '"><span><b>' + esc(e.nome || 'Cliente') + '</b> · ' + esc(e.fone) + (e.cupom ? ' · <code>' + esc(e.cupom) + '</code>' : '') +
        (e.pedidos ? '<br><span class="ok">voltou: ' + e.pedidos + ' pedido' + (e.pedidos > 1 ? 's' : '') + ', ' + brl(e.valor) + (e.cupomUsado ? ' · usou o cupom' : '') + '</span>' : e.enviado ? '<br><small>enviado ' + esc(dataBR(String(e.enviado).slice(0, 10))) + '</small>' : '') + (e.saiu ? '<br><small>pediu para não receber</small>' : '') + '</span>' +
        '<span class="dir">' + (e.saiu ? '<button type="button" class="link" data-mk-volta="' + esc(e.cliente) + '">voltar a receber</button>' : '<button type="button" class="btn sm' + (e.enviado ? '' : ' zap') + '" data-mk-env="' + e.id + '">' + icone('zap') + (e.enviado ? 'Abrir de novo' : 'WhatsApp') + '</button>' +
          (e.enviado ? '<button type="button" class="link" data-mk-desmarca="' + e.id + '">desmarcar</button>' : '') + '<button type="button" class="link perigo" data-mk-sair="' + esc(e.cliente) + '">pediu para sair</button>') + '</span></li>').join('') + '</ul></section></div>';
  };
  desenha();
  carregaSucesso(suc.dias);
  c.onclick = async (ev) => {
    const pd = ev.target.closest('[data-suc-dias]');
    if (pd) { carregaSucesso(+pd.dataset.sucDias); return; }
    const b = ev.target.closest('[data-mk-env],[data-mk-desmarca],[data-mk-sair],[data-mk-volta],#mkApaga');
    if (!b) return;
    try {
      if (b.id === 'mkApaga') {
        if (!confirm('Apagar esta campanha? Os cupons ainda não usados deixam de valer.')) return;
        await api('DELETE', '/api/marketing/campanhas/' + id); toast('Campanha apagada.'); location.hash = '#/campanhas'; return;
      }
      if (b.dataset.mkEnv) {
        const e = j.envios.find((x) => x.id === +b.dataset.mkEnv);
        const l = e && linkZap(e.fone, texto(e));
        if (!l) { toast('Telefone inválido.'); return; }
        window.open(l, '_blank', 'noopener');
        if (!e.enviado) { const r = await api('PATCH', '/api/marketing/envios/' + e.id, { enviado: true }); e.enviado = r.enviado; desenha(); carregaSucesso(suc.dias); }
      } else if (b.dataset.mkDesmarca) {
        const e = j.envios.find((x) => x.id === +b.dataset.mkDesmarca);
        await api('PATCH', '/api/marketing/envios/' + e.id, { enviado: false }); e.enviado = null; desenha(); carregaSucesso(suc.dias);
      } else if (b.dataset.mkSair || b.dataset.mkVolta) {
        const k = b.dataset.mkSair || b.dataset.mkVolta, sair = !!b.dataset.mkSair;
        await api('POST', '/api/marketing/optout', { cliente: k, sair });
        j.envios.filter((x) => x.cliente === k).forEach((x) => { x.saiu = sair; });
        const cl = (E.clientes || []).find((x) => x.chave === k); if (cl) { cl.optout = sair; cl.semCampanha = sair; }
        toast(sair ? 'Anotado: não recebe mais campanhas.' : 'Volta a receber campanhas.'); desenha();
      }
    } catch (er) { toast(er.message); }
  };
}

/* ======================= Carrinhos ======================= */
PAGINAS.carrinhos = async () => {
  const c = $('#conteudo');
  const [j, cfg] = await Promise.all([api('GET', '/api/marketing/carrinhos'), carregaMkCfg(false)]);
  const l = j.carrinhos;
  const itensTxt = (x) => x.itens.map((i) => i.qtd + 'x ' + i.nome).join(', ');
  c.innerHTML = '<div class="pg-w">' + (!cfg.carrinho.ligado ? '<div class="alerta">Guardar carrinhos está desligado. <button type="button" class="link" id="mkLiga">Ligar</button></div>' : '') +
    '<div class="tiles">' + tile({ rotulo: 'Carrinhos abertos', valor: num(l.length), sub: 'nas últimas 24 horas', heroi: true }) +
    tile({ rotulo: 'Valor parado', valor: brlTile(l.reduce((s, x) => s + x.total, 0)), sub: 'se todos voltassem' }) +
    tile({ rotulo: 'Recuperados (30 dias)', valor: num(j.recuperados.n), sub: brl(j.recuperados.valor) + ' em pedidos depois do lembrete' }) + '</div>' +
    '<section class="card"><header class="card-topo"><div><h3>Quem não terminou o pedido</h3><p>O cliente digitou o WhatsApp no site e não enviou. Some daqui quando ele faz o pedido.</p></div></header>' +
    (l.length ? '<ul class="mk-envios">' + l.map((x) => '<li class="' + (x.fora ? 'saiu' : '') + '"><span><b>' + esc(x.nome || 'Cliente') + '</b> · ' + esc(x.fone) + ' · ' + brl(x.total) + '<br><small>' + esc(itensTxt(x)) + ' · ' + esc(hhmm(x.em)) + (x.lembrado ? ' · lembrado às ' + esc(hhmm(x.lembrado)) : '') + (x.fora ? ' · não quer mensagens' : '') + '</small></span>' +
      '<span class="dir">' + (x.fora ? '' : '<button type="button" class="btn sm' + (x.lembrado ? '' : ' zap') + '" data-car="' + esc(x.cliente) + '">' + icone('zap') + (x.lembrado ? 'Lembrar de novo' : 'Lembrar') + '</button>') + '<button type="button" class="link" data-car-tira="' + esc(x.cliente) + '">descartar</button></span></li>').join('') + '</ul>'
      : vazio({ arte: 'clientes', compacto: true, titulo: 'Nenhum carrinho parado', texto: 'Quando alguém digitar o WhatsApp no site e não enviar o pedido, aparece aqui por 24 horas.' })) + '</section></div>';
  if ($('#mkLiga')) $('#mkLiga').addEventListener('click', async () => { await salvaMkCfg({ carrinho: { ligado: true } }, 'Ligado.'); PAGINAS.carrinhos(); });
  c.onclick = async (e) => {
    const b = e.target.closest('[data-car],[data-car-tira]');
    if (!b) return;
    try {
      if (b.dataset.carTira) { await api('DELETE', '/api/marketing/carrinhos/' + b.dataset.carTira); PAGINAS.carrinhos(); return; }
      const x = l.find((y) => y.cliente === b.dataset.car);
      const lk = linkZap(x.fone, preencheMsg(cfg.mensagens.carrinho || MSG_CARRINHO, { nome: x.nome, itens: itensTxt(x) }));
      if (!lk) { toast('Telefone inválido.'); return; }
      window.open(lk, '_blank', 'noopener');
      await api('PATCH', '/api/marketing/carrinhos/' + x.cliente);
      PAGINAS.carrinhos();
    } catch (er) { toast(er.message); }
  };
};

/* ======================= Venda adicional ======================= */
// itens que o site oferece no "Combina com…" (pizzaria e hamburgueria: porções e bebidas; restaurante: os marcados como sugestão)
function catalogoAdicionais() {
  if (ehRestaurante()) return (D.produtos || []).filter((p) => p.sugestao).map((p) => ({ id: p.id, nome: p.nome, grupo: ((D.categorias || []).find((c) => c.id === p.cat) || {}).nome || '' }));
  const l = ehLanches() ? D.itens || [] : D.adicionais || [];
  return l.filter((a) => a.tipo === 'acompanhamento' || a.tipo === 'bebida').map((a) => ({ id: a.id, nome: a.nome, grupo: a.grupo || (a.tipo === 'bebida' ? 'Bebidas' : 'Acompanhamentos') }));
}
PAGINAS.adicional = async () => {
  const c = $('#conteudo');
  const per = intervalo('30d');
  const [an, cfg, pub] = await Promise.all([carregaAnalise(per), carregaMkCfg(false), api('GET', '/api/marketing/publico')]);
  const cat = catalogoAdicionais(), nomes = new Set(cat.map((x) => semAcento(x.nome)));
  const rows = an.pedidos.filter((p) => p.d >= per.de && p.d <= per.ate && p.s !== 'cancelado' && p.m !== 'mesa');
  const porItem = new Map();
  let com = 0, ticketCom = 0, ticketSem = 0;
  for (const p of rows) {
    let tem = false;
    for (const it of p.it) {
      if (it[0] || !nomes.has(semAcento(it[6]))) continue;
      tem = true;
      const g = porItem.get(it[6]) || { nome: it[6], qtd: 0, valor: 0, pedidos: 0, _p: -1 };
      g.qtd += it[1]; g.valor += it[2]; if (g._p !== p.id) { g.pedidos++; g._p = p.id; }
      porItem.set(it[6], g);
    }
    if (tem) { com++; ticketCom += p.tot; } else ticketSem += p.tot;
  }
  const n = rows.length, sem = n - com;
  const tCom = com ? ticketCom / com : 0, tSem = sem ? ticketSem / sem : 0;
  const rk = Array.from(porItem.values()).sort((a, b) => b.valor - a.valor);
  const ganho10 = n ? n * 0.1 * Math.max(0, tCom - tSem) : 0;
  const destaques = new Set(cfg.adicional.destaques);
  const ordemSite = [];
  cfg.adicional.destaques.concat(pub.adicional.maisPedidos || []).forEach((id) => { const x = cat.find((y) => y.id === id); if (x && !ordemSite.includes(x)) ordemSite.push(x); });
  c.innerHTML = '<div class="pg-w"><div class="tiles">' +
    tile({ rotulo: 'Pedidos com adicional', valor: pct(n ? com / n : 0), sub: num(com) + ' de ' + num(n) + ' pedidos · ' + esc(per.rotulo.toLowerCase()), heroi: true }) +
    tile({ rotulo: 'Ticket com adicional', valor: brl(tCom), sub: tCom > tSem ? brl(tCom - tSem) + ' a mais que sem (' + brl(tSem) + ')' : 'sem adicional: ' + brl(tSem) }) +
    tile({ rotulo: 'Faturou em adicionais', valor: brlTile(rk.reduce((s, x) => s + x.valor, 0)), sub: num(rk.reduce((s, x) => s + x.qtd, 0)) + ' itens' }) +
    tile({ rotulo: 'Se +10% dos pedidos levassem', valor: brlTile(ganho10), sub: 'a mais por mês, pela diferença de ticket', ajuda: 'Estimativa: 10% dos pedidos do período passando a ter adicional, com a diferença de ticket de hoje.' }) + '</div>' +
    '<div class="grade-2"><section class="card"><h3>O que mais vai junto</h3>' + ranking(rk.slice(0, 12).map((x) => ({ nome: x.nome, v: x.valor, rotulo: brl(x.valor) + ' · ' + num(x.qtd) + 'x', dica: dica(x.nome, num(x.pedidos) + ' pedidos') })), { vazio: 'Nenhum adicional vendido no período.' }) + '</section>' +
    '<section class="card"><h3>O que o site sugere primeiro</h3><form class="mk-form" id="fAdic"><label class="check"><input type="checkbox" id="adLiga"' + (cfg.adicional.ligado ? ' checked' : '') + '> Pôr os destaques e os mais pedidos primeiro no "Combina com…" (o primeiro ganha o selo "mais pedido junto")</label>' +
      '<p class="nota">Destaques (até 3): aparecem antes dos mais pedidos. Bom para o item de maior margem ou um lançamento.</p>' +
      (cat.length ? '<div class="mk-chips" style="gap:8px">' + cat.map((x) => '<label class="check" style="min-width:200px"><input type="checkbox" data-dest="' + esc(x.id) + '"' + (destaques.has(x.id) ? ' checked' : '') + '> ' + esc(x.nome) + ' <small class="nota">' + esc(x.grupo) + '</small></label>').join('') + '</div>' : '<p class="nota">O cardápio ainda não tem ' + (ehRestaurante() ? 'produtos marcados como sugestão' : 'porções ou bebidas') + '.</p>') +
      '<button class="btn sm prim" type="submit">Salvar</button></form>' +
      (ordemSite.length ? '<p class="nota"><b>Ordem no site hoje:</b> ' + ordemSite.slice(0, 6).map((x) => esc(x.nome)).join(' → ') + '</p>' : '') + '</section></div>' +
    '<section class="card"><h3>Ideias para vender mais junto</h3><ul><li>Combo com bebida por um preço redondo (ex.: pizza + refrigerante 2 L).</li><li>Borda recheada como sugestão no montador' + (ehLanches() ? ' (na hamburgueria: adicional de bacon e cheddar)' : '') + '.</li><li>Sobremesa de entrada barata: quem pede uma vez, pede de novo.</li><li>Campanha para os "Regulares" (9box) oferecendo o combo, sem desconto.</li></ul></section></div>';
  $('#fAdic').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = $$('[data-dest]', c).filter((x) => x.checked).map((x) => x.dataset.dest);
    if (d.length > 3) { toast('Escolha até 3 destaques.'); return; }
    try { await salvaMkCfg({ adicional: { ligado: $('#adLiga').checked, destaques: d } }, 'Salvo. O site já usa a nova ordem.'); } catch (er) { toast(er.message); }
  });
};

/* ======================= Dias fracos ======================= */
PAGINAS.diasfracos = async () => {
  const c = $('#conteudo');
  const ate = somaDias(E.hoje, -1), de = somaDias(ate, -55);
  const an = await carregaAnalise({ desde: de, ate });
  const rows = an.pedidos.filter((p) => p.d >= de && p.d <= ate);
  const R = calcula(rows, an.faixas);
  const dias = diasDoPeriodo(de, ate);
  const ocorr = [0, 0, 0, 0, 0, 0, 0];
  dias.forEach((d) => { if (aberto(d)) ocorr[dowDe(d)]++; });
  const porDow = [0, 1, 2, 3, 4, 5, 6].map((w) => {
    const v = R.heat[w].reduce((s, x) => s + x.valor, 0), q = R.heat[w].reduce((s, x) => s + x.qtd, 0);
    return { w, aberto: ocorr[w] > 0, media: ocorr[w] ? v / ocorr[w] : 0, pedidos: ocorr[w] ? q / ocorr[w] : 0 };
  });
  const abertos = porDow.filter((x) => x.aberto && x.media > 0);
  const ticket = R.pedidos ? R.vendas / R.pedidos : 0;
  let corpo;
  if (abertos.length < 2 || R.pedidos < 20) {
    corpo = vazio({ arte: 'pedidos', titulo: 'Ainda não dá para comparar os dias', texto: 'São precisos pelo menos 20 pedidos em 8 semanas. Volte quando a loja tiver mais movimento.' });
  } else {
    const fraco = abertos.slice().sort((a, b) => a.media - b.media)[0];
    const outros = abertos.filter((x) => x !== fraco);
    const mediaOutros = outros.reduce((s, x) => s + x.media, 0) / outros.length;
    const abaixo = mediaOutros ? 1 - fraco.media / mediaOutros : 0;
    const alvo = mediaOutros * 0.8;
    const ganhoSemana = Math.max(0, alvo - fraco.media);
    const pedidosMais = ticket ? Math.ceil(ganhoSemana / ticket) : 0;
    // horários: as horas em que a loja tem pedido, e a mais fraca delas (média por dia aberto)
    const horas = Array.from({ length: 24 }, (_, h) => h).filter((h) => R.porHora[h].qtd > 0);
    const totAbertos = ocorr.reduce((a, b) => a + b, 0) || 1;
    const hFraca = horas.length > 2 ? horas.slice(1, -1).sort((a, b) => R.porHora[a].valor - R.porHora[b].valor)[0] : null;
    const nomeDia = DIAS_SEM[fraco.w];
    corpo = '<div class="tiles">' + tile({ rotulo: 'Dia mais fraco', valor: nomeDia.charAt(0).toUpperCase() + nomeDia.slice(1), sub: brl(fraco.media) + ' por ' + nomeDia + ' em média', heroi: true }) +
      tile({ rotulo: 'Abaixo dos outros dias', valor: pct(abaixo), sub: 'os outros dias abertos fazem ' + brl(mediaOutros) }) +
      tile({ rotulo: 'Se chegar a 80% dos outros', valor: '+' + brlTile(ganhoSemana * 4.3), sub: 'por mês · ' + num(pedidosMais) + ' pedidos a mais por ' + nomeDia, ajuda: 'Ticket médio de ' + brl(ticket) + ' nas últimas 8 semanas.' }) +
      (hFraca != null ? tile({ rotulo: 'Horário mais parado', valor: hFraca + 'h', sub: brl(R.porHora[hFraca].valor / totAbertos) + ' por dia aberto, em média' }) : '') + '</div>' +
      '<div class="grade-2"><section class="card"><h3>Faturamento médio por dia da semana</h3><p class="nota">Últimas 8 semanas, só os dias em que a loja abriu.</p>' +
        grafColunas(porDow.filter((x) => x.aberto).map((x) => ({ rot: DIAS_C[x.w], v: x.media, cor: x === fraco ? '#C1121F' : undefined, dica: DIAS_SEM[x.w] + ' · ' + num(x.pedidos, 1) + ' pedidos em média' })), { fmt: brl, curto: brlCurto, semParte: true, titulo: 'Faturamento médio por dia' }) + '</section>' +
      '<section class="card"><h3>O que fazer na ' + esc(nomeDia) + '</h3><ul>' +
        '<li><b>Promoção do dia</b> com nome fixo ("' + esc(DIAS_C[fraco.w]) + ' do combo", "' + esc(nomeDia) + ' da meia-a-meia"): o cliente lembra e cria o hábito. Crie em <a href="#/cardapio">Cardápio → Promoções</a>, só para ' + esc(nomeDia) + '.</li>' +
        '<li><b>Frete grátis só neste dia</b>, a partir de um valor mínimo.</li>' +
        '<li><b>Campanha no WhatsApp</b> para os Regulares e os que estão esfriando, mandada de manhã na ' + esc(nomeDia) + '.</li>' +
        (hFraca != null ? '<li><b>Às ' + hFraca + 'h</b> o movimento cai: um "happy hour" com desconto só nesse horário ocupa a cozinha que já está paga.</li>' : '') + '</ul>' +
        '<div class="barra"><a class="btn sm prim" href="#/campanhas/novo:medio-esfriando">' + icone('campanhas') + 'Criar campanha</a><a class="btn sm" href="#/cardapio">Criar promoção no cardápio</a></div></section></div>' +
      '<section class="card"><h3>Pedidos por dia e hora</h3><p class="nota">Últimas 8 semanas. Quanto mais escuro, mais pedidos.</p>' +
        grafCalor([1, 2, 3, 4, 5, 6, 0].map((w) => ({ rot: DIAS_C[w], fechado: !ocorr[w], celulas: horas.map((h) => ({ v: R.heat[w][h].qtd, dica: DIAS_SEM[w] + ', ' + h + 'h · ' + brl(R.heat[w][h].valor) })) })), horas.map((h) => h + 'h'), { titulo: 'Pedidos por dia e hora' }) + '</section>';
  }
  c.innerHTML = '<div class="pg-w"><p class="nota">De ' + esc(dataBR(de)) + ' a ' + esc(dataBR(ate)) + ' (8 semanas).</p>' + corpo + '</div>';
};

/* ======================= Engenharia de cardápio ======================= */
const QUAD = {
  estrela: ['Estrelas', 'Vendem muito e dão boa margem.', 'Mantenha em destaque e não mexa no preço nem na receita.'],
  burro: ['Burros de carga', 'Vendem muito, mas dão pouca margem.', 'Suba o preço aos poucos ou reduza o custo (porção, ingrediente, fornecedor).'],
  enigma: ['Quebra-cabeças', 'Dão boa margem, mas vendem pouco.', 'Dê destaque: foto melhor, topo do cardápio, sugestão no carrinho ou num combo.'],
  cao: ['Cães', 'Vendem pouco e dão pouca margem.', 'Tire do cardápio ou reformule. Liberam espaço e estoque.']
};
function categoriaDoItem(it) {
  if (it[0]) { // pizza: pela categoria do sabor
    return null; // decidido por sabor (abaixo)
  }
  const n = semAcento(it[6]);
  if (ehRestaurante()) { const p = (D.produtos || []).find((x) => semAcento(x.nome) === n); return p ? ((D.categorias || []).find((c) => c.id === p.cat) || {}).nome || 'Outros' : 'Outros'; }
  if (ehLanches()) {
    if ((D.combos || []).some((x) => semAcento(x.nome) === n)) return 'Combos';
    const l = (D.lanches || []).find((x) => n.startsWith(semAcento(x.nome)));
    if (l) return 'Lanches · ' + (((D.categorias || []).find((c) => c.id === l.cat) || {}).nome || '');
    const i = (D.itens || []).find((x) => semAcento(x.nome) === n);
    return i ? i.grupo || (i.tipo === 'bebida' ? 'Bebidas' : 'Acompanhamentos') : 'Outros';
  }
  const a = (D.adicionais || []).find((x) => semAcento(x.nome) === n);
  return a ? a.grupo || (a.tipo === 'bebida' ? 'Bebidas' : 'Acompanhamentos') : 'Outros';
}
const pctPadrao = (cat) => (/bebida|refri|suco|cerveja|água/i.test(cat) ? 50 : 35);
PAGINAS.engenharia = async () => {
  const c = $('#conteudo');
  const per = intervalo('90d');
  const [an, cfg] = await Promise.all([carregaAnalise(per), carregaMkCfg(false)]);
  const rows = an.pedidos.filter((p) => p.d >= per.de && p.d <= per.ate && p.s !== 'cancelado');
  const itens = new Map();
  const soma2 = (k, nome, cat, q, v) => { const g = itens.get(k) || { k, nome, cat, qtd: 0, receita: 0 }; g.qtd += q; g.receita += v; itens.set(k, g); };
  for (const p of rows) for (const it of p.it) {
    if (it[0]) {
      const sabs = String(it[4] || '').split('+').filter(Boolean);
      const n = sabs.length || 1;
      for (const s of sabs) { const sb = SABOR.get(s); soma2('pizza:' + s, 'Pizza ' + nomeSabor(s), 'Pizzas · ' + (((D.categorias || []).find((x) => sb && x.id === sb.cat) || {}).nome || 'outras'), it[1] / n, it[2] / n); }
    } else soma2(it[6], it[6], categoriaDoItem(it), it[1], it[2]);
  }
  const todos = Array.from(itens.values()).filter((x) => x.qtd >= 1);
  const cats = Array.from(new Set(todos.map((x) => x.cat))).sort();
  const custoPct = (cat) => (cfg.custos.categorias[cat] != null ? cfg.custos.categorias[cat] : pctPadrao(cat));
  const filtro = { cat: E.param && cats.includes(E.param) ? E.param : cats.find((x) => x.startsWith('Pizzas')) || cats[0] || '' };
  const desenha = () => {
    const l = todos.filter((x) => !filtro.cat || x.cat === filtro.cat || (filtro.cat === 'Pizzas' && x.cat.startsWith('Pizzas')));
    l.forEach((x) => { x.preco = x.receita / x.qtd; const r = cfg.custos.itens[x.k]; x.custo = r != null ? r : x.preco * custoPct(x.cat) / 100; x.margem = x.preco - x.custo; x.custoManual = r != null; });
    const totQ = l.reduce((s, x) => s + x.qtd, 0);
    const limPop = l.length ? (totQ / l.length) * 0.7 : 0;
    const limMar = totQ ? l.reduce((s, x) => s + x.margem * x.qtd, 0) / totQ : 0;
    l.forEach((x) => { const pop = x.qtd >= limPop, mar = x.margem >= limMar; x.q = pop && mar ? 'estrela' : pop ? 'burro' : mar ? 'enigma' : 'cao'; });
    const porQ = (q) => l.filter((x) => x.q === q).sort((a, b) => b.qtd - a.qtd);
    $('#engRes').innerHTML = l.length < 3 ? vazioMini('São precisos pelo menos 3 itens vendidos nesta categoria.') :
      '<div class="mk-quad">' + ['estrela', 'burro', 'enigma', 'cao'].map((q) => '<section class="mk-q-' + q + '"><h4>' + esc(QUAD[q][0]) + '<span>' + porQ(q).length + '</span></h4><p>' + esc(QUAD[q][1]) + '</p><p><b>' + esc(QUAD[q][2]) + '</b></p><div class="mk-chips">' + porQ(q).slice(0, 14).map((x) => '<span>' + esc(x.nome) + '</span>').join('') + '</div></section>').join('') + '</div>' +
      '<p class="nota">Popular: vende pelo menos 70% da média da categoria (' + num(limPop, 1) + ' no período). Boa margem: acima da margem média ponderada (' + brl(limMar) + ' por unidade).</p>' +
      '<div class="tab-wrap"><table class="tab compacta"><thead><tr><th>Item</th><th class="n">Vendidos</th><th class="n">Preço médio</th><th class="n">Custo (R$)</th><th class="n">Margem</th><th>Quadro</th></tr></thead><tbody>' +
      l.slice().sort((a, b) => b.qtd - a.qtd).map((x) => '<tr><td>' + esc(x.nome) + '</td><td class="n">' + num(x.qtd, x.qtd % 1 ? 1 : 0) + '</td><td class="n">' + brl(x.preco) + '</td><td class="n"><input class="campo mk-in-num" data-custo="' + esc(x.k) + '" inputmode="decimal" placeholder="' + dec(x.custo) + '" value="' + (x.custoManual ? dec(x.custo) : '') + '" aria-label="Custo de ' + esc(x.nome) + ' em reais"></td><td class="n">' + brl(x.margem) + ' <small>(' + pct(x.preco ? x.margem / x.preco : 0) + ')</small></td><td>' + esc(QUAD[x.q][0]) + '</td></tr>').join('') +
      '</tbody></table></div><div class="barra"><button type="button" class="btn sm prim" id="engSalvaItens">Salvar custos dos itens</button><span class="nota">Deixe em branco para usar o % da categoria.</span></div>';
    const bt = $('#engSalvaItens');
    if (bt) bt.addEventListener('click', async () => {
      const its = Object.assign({}, cfg.custos.itens);
      $$('[data-custo]', c).forEach((i) => { const v = String(i.value).trim(); if (v) its[i.dataset.custo] = +v.replace(',', '.') || 0; else delete its[i.dataset.custo]; });
      try { const n = await salvaMkCfg({ custos: { categorias: cfg.custos.categorias, itens: its } }, 'Custos salvos.'); cfg.custos = n.custos; desenha(); } catch (er) { toast(er.message); }
    });
  };
  c.innerHTML = '<div class="pg-w"><section class="card"><header class="card-topo"><div><h3>Custo por categoria</h3><p>Quanto do preço vai para ingredientes e embalagem (CMV). Se não souber, comece com 35% e ajuste depois.</p></div></header>' +
    (cats.length ? '<form class="mk-form" id="fCustos"><div class="linha">' + cats.map((k) => '<label class="rot">' + esc(k) + '<span style="display:flex;gap:4px;align-items:center"><input class="campo mk-in-num" data-cat="' + esc(k) + '" inputmode="decimal" value="' + custoPct(k) + '"> %</span></label>').join('') + '</div><button class="btn sm prim" type="submit">Salvar e recalcular</button></form>' : '<p class="nota">Ainda não há vendas nos últimos 90 dias.</p>') + '</section>' +
    '<section class="card"><header class="card-topo"><div><h3>Popularidade × margem</h3><p>' + esc(per.rotulo) + '. Compare itens da mesma categoria: pizza com pizza, bebida com bebida.</p></div>' +
    (cats.length ? '<label class="sel"><span>Categoria</span><select class="campo" id="engCat">' + (cats.some((x) => x.startsWith('Pizzas')) && cats.filter((x) => x.startsWith('Pizzas')).length > 1 ? '<option value="Pizzas"' + (filtro.cat === 'Pizzas' ? ' selected' : '') + '>Todas as pizzas</option>' : '') + cats.map((k) => '<option' + (k === filtro.cat ? ' selected' : '') + '>' + esc(k) + '</option>').join('') + '</select></label>' : '') + '</header><div id="engRes"></div></section></div>';
  if ($('#fCustos')) $('#fCustos').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cs = Object.assign({}, cfg.custos.categorias);
    $$('[data-cat]', c).forEach((i) => { cs[i.dataset.cat] = Math.max(0, Math.min(100, +String(i.value).replace(',', '.') || 0)); });
    try { const n = await salvaMkCfg({ custos: { categorias: cs, itens: cfg.custos.itens } }, 'Custos salvos.'); cfg.custos = n.custos; desenha(); } catch (er) { toast(er.message); }
  });
  if ($('#engCat')) $('#engCat').addEventListener('change', (e) => { filtro.cat = e.target.value; desenha(); });
  if (cats.length) desenha(); else $('#engRes').innerHTML = '';
};

/* ======================= Indique um amigo ======================= */
PAGINAS.indicacoes = async () => {
  const c = $('#conteudo');
  const [cfg, j] = await Promise.all([carregaMkCfg(true), api('GET', '/api/marketing/indicacoes')]);
  const ind = cfg.indicacao;
  const ESTADO = { pendente: 'aguardando entrega', premiada: 'crédito dado', cancelada: 'cancelada' };
  c.innerHTML = '<div class="pg-w">' + (!MK.fidLigada ? '<div class="alerta">O crédito da indicação entra no saldo de fidelidade. <a class="link" href="#/fidelidade">Ligue a fidelidade</a> para usar esta ferramenta.</div>' : '') +
    '<div class="grade-2"><section class="card"><h3>Como funciona</h3><ol><li>Quem tem conta no site vê, em "Minha conta", o próprio link de indicação e um botão para compartilhar.</li><li>O amigo abre o link e faz o <b>primeiro pedido</b> (telefone que nunca pediu na loja).</li><li>Quando esse pedido é entregue (concluído), os dois ganham crédito no saldo de fidelidade.</li></ol><p class="nota">Pedido cancelado não dá crédito. Ninguém indica a si mesmo.</p></section>' +
    '<section class="card"><h3>Ajustes</h3><form class="mk-form" id="fInd"><label class="check"><input type="checkbox" id="indLiga"' + (ind.ligado ? ' checked' : '') + '> Ligar "Indique um amigo"</label><div class="linha">' +
      '<label class="rot">Crédito de quem indica (R$)<input class="campo mk-in-num" id="indV1" inputmode="decimal" value="' + String(ind.valorIndicador).replace('.', ',') + '"></label>' +
      '<label class="rot">Crédito do amigo (R$)<input class="campo mk-in-num" id="indV2" inputmode="decimal" value="' + String(ind.valorAmigo).replace('.', ',') + '"></label></div><button class="btn sm prim" type="submit">Salvar</button></form></section></div>' +
    '<section class="card"><h3>Indicações</h3>' + (j.indicacoes.length ? '<div class="tab-wrap"><table class="tab compacta"><thead><tr><th>Quem indicou</th><th>Amigo</th><th>Pedido</th><th>Quando</th><th>Situação</th></tr></thead><tbody>' +
      j.indicacoes.map((x) => '<tr><td>' + esc(x.indicador || '—') + '<br><small>' + esc(x.indicadorFone) + '</small></td><td>' + esc(x.amigo || '—') + '</td><td>' + esc(x.pedido) + '</td><td>' + esc(dataBR(String(x.em).slice(0, 10))) + '</td><td>' + esc(ESTADO[x.estado] || x.estado) + (x.estado === 'premiada' ? ' · ' + brl(x.valorIndicador) + ' + ' + brl(x.valorAmigo) : '') + '</td></tr>').join('') + '</tbody></table></div>'
      : '<p class="nota">Nenhuma indicação ainda.</p>') + '</section></div>';
  $('#fInd').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await salvaMkCfg({ indicacao: { ligado: $('#indLiga').checked, valorIndicador: +String($('#indV1').value).replace(',', '.') || 0, valorAmigo: +String($('#indV2').value).replace(',', '.') || 0 } }, 'Salvo.'); PAGINAS.indicacoes(); } catch (er) { toast(er.message); }
  });
};

/* ======================= ficha do cliente: aniversário, mensagens e cupom ======================= */
function blocoMkCliente(x) {
  const nas = x.nascimento ? x.nascimento.slice(-2) + '/' + x.nascimento.slice(-5, -3) : '';
  return '<section class="bloco form"><h4>Marketing</h4><div class="mk-form"><div class="linha"><label class="rot">Aniversário (dia/mês)<input class="campo mk-in-num" id="mkNasc" inputmode="numeric" maxlength="5" placeholder="25/03" value="' + esc(nas) + '"></label>' +
    (E.usuario.admin && x.fone ? '<button type="button" class="btn sm" id="mkCupomCli">Dar um cupom</button>' : '') + '</div>' +
    (E.usuario.admin && /^\d{10}$/.test(x.chave) ? '<label class="check"><input type="checkbox" id="mkOptout"' + (x.optout ? ' checked' : '') + '> Pediu para não receber campanhas</label>' : '') +
    (x.semCampanha && !x.optout ? '<p class="nota">Desmarcou "aceita promoções" na conta do site: não entra em campanhas.</p>' : '') + '</div></section>';
}
function ligaMkCliente(x, chave, salva) {
  const n = $('#mkNasc');
  if (n) {
    n.addEventListener('input', () => { const d = n.value.replace(/\D/g, '').slice(0, 4); n.value = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; });
    n.addEventListener('change', () => { if (!n.value || /^\d{2}\/\d{2}$/.test(n.value)) salva({ nascimento: n.value }); else toast('Use dia/mês, ex.: 25/03.'); });
  }
  const o = $('#mkOptout');
  if (o) o.addEventListener('change', async () => {
    try { await api('POST', '/api/marketing/optout', { cliente: chave, sair: o.checked }); x.optout = o.checked; const cl = (E.clientes || []).find((y) => y.chave === chave); if (cl) { cl.optout = o.checked; cl.semCampanha = o.checked || cl.semCampanha; } toast(o.checked ? 'Anotado: não recebe mais campanhas.' : 'Volta a receber campanhas.'); }
    catch (e) { toast(e.message); o.checked = !o.checked; }
  });
  const b = $('#mkCupomCli');
  if (b) b.addEventListener('click', async () => {
    const v = prompt('Desconto do cupom para ' + primeiroNome(x.nome) + ' (ex.: 10% ou 15 para R$ 15):', '10%');
    if (!v) return;
    const tipo = /%/.test(v) ? 'pct' : 'valor', valor = +String(v).replace(/[^\d,.]/g, '').replace(',', '.');
    try {
      const r = await api('POST', '/api/marketing/cupons', { cliente: chave, tipo, valor, dias: 7 });
      const t = 'Oi, ' + primeiroNome(x.nome) + '! Aqui é da ' + nomeLoja() + '. Um presente pra você: ' + r.texto + ' com o cupom ' + r.codigo + ' (vale por ' + r.dias + ' dias, só no seu WhatsApp). ' + linkSite() + RODAPE_SAIR;
      const lk = linkZap(x.fone, t);
      if (lk) window.open(lk, '_blank', 'noopener');
      toast('Cupom ' + r.codigo + ' criado.');
    } catch (e) { toast(e.message); }
  });
}
