/* Gestão — Automação: pagamento online (Mercado Pago da loja), aviso automático de status pelo WhatsApp (Cloud API) e
   impressão automática da comanda. A aba fica em Configurações → Automação (#/configuracoes/automacao); a impressão é
   uma preferência DESTE computador (localStorage), as outras duas valem para a loja (só administradores mudam).
   No quadro: selo "avisado ✓" no lugar do botão do WhatsApp quando o aviso automático saiu (o botão volta se falhar ou
   se estiver desligado), "pago online" no rodapé do cartão, "WhatsApp ✓" quando a mensagem do cliente chegou, e a
   comanda sai sozinha quando o pedido é confirmado (ou quando chega, se marcado). Servidor: pagamentos.js e whatsapp.js. */
ICO_CFG.automacao = '<path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z"/>';
ABAS_CFG.push(['automacao', 'Pagamento, avisos e impressão', 'Automação']);
NOME_PAG.online = 'Online';
const AUTO = { zap: null, p: null, falhas: new Set() };
function carregaAutomacao(forca) {
  if (!AUTO.p || forca) AUTO.p = api('GET', '/api/ajustes/whatsapp').then((z) => { AUTO.zap = z; }).catch(() => { AUTO.p = null; });
  return AUTO.p;
}
(function () {
  const st = document.createElement('style');
  st.textContent = '.selo-zap{display:inline-flex;align-items:center;gap:4px;padding:5px 9px;border-radius:999px;background:#E3F5E9;color:#1F7A4C;font-weight:800;font-size:12px;white-space:nowrap}' +
    '.selo-zap.sim{background:#FFF4D6;color:#7A5A00}.tag.zap-ok{background:#E3F5E9;color:#1F7A4C}.tag.pg-on{background:#E3F5E9;color:#1F7A4C}.tag.pg-alerta{background:#FDE7E4;color:#A1261A}' +
    '.auto-lista{margin:0;padding-left:18px;display:grid;gap:4px;font-size:14px}.auto-lista small{color:var(--texto-3)}' +
    '.auto-etapas{display:grid;gap:8px}.auto-etapa{display:grid;grid-template-columns:minmax(150px,.8fr) minmax(0,1.4fr) auto;gap:10px;align-items:center}' +
    '.auto-guia ol{margin:6px 0 0;padding-left:20px;display:grid;gap:6px;font-size:14px}.auto-guia code,.auto-cmd{font:12.5px/1.4 ui-monospace,Consolas,monospace;background:var(--linha-2);border-radius:8px;padding:2px 6px;word-break:break-all}' +
    '.auto-cmd{display:block;padding:10px 12px;white-space:pre-wrap}.auto-ajustes{grid-template-columns:minmax(0,1fr)}' +
    '@media (max-width:760px){.auto-etapa{grid-template-columns:minmax(0,1fr)}}';
  document.head.appendChild(st);
})();

/* ---------------- quadro e gaveta ---------------- */
const CANAIS_ZAP = ['site', 'whatsapp'];
const avisoDaEtapa = (p) => (Array.isArray(p.avisosZap) ? p.avisosZap.find((a) => a.etapa === p.status) : null);
// o servidor vai avisar este pedido nesta etapa sozinho?
function avisoAutomatico(p) {
  const z = AUTO.zap;
  return !!(z && z.modo !== 'desligado' && p && CANAIS_ZAP.includes(p.canal) && (z.etapas || []).includes(p.status) && foneZap(p.cliente && p.cliente.fone));
}
const zapAvisado = (p) => { const a = avisoDaEtapa(p); return !!a && ['simulado', 'enviado', 'entregue', 'lido'].includes(a.estado); };
const ESTADO_ZAP = { simulado: 'simulado', enviado: 'enviado', entregue: 'entregue', lido: 'lido', falhou: 'falhou', enviando: 'enviando' };
function seloZap(p) {
  const a = avisoDaEtapa(p) || {};
  return '<span class="selo-zap' + (a.estado === 'simulado' ? ' sim' : '') + '" title="Aviso automático no WhatsApp: ' + esc(ESTADO_ZAP[a.estado] || '') + (a.em ? ' às ' + hhmm(a.em) : '') + '">' + icone('zap') + esc(primeiroNome(p.cliente && p.cliente.nome)) + ' avisado ✓' + (a.estado === 'lido' ? ' · lido' : a.estado === 'simulado' ? ' (simulado)' : '') + '</span>';
}
// selos do cabeçalho do cartão: a mensagem do cliente chegou no WhatsApp; problema no pagamento online
function tagsAutomacao(p) {
  const po = p.pagamentoOnline || {};
  return (p.status === 'novo' && p.zapRecebido ? '<span class="tag zap-ok" title="A mensagem do pedido chegou no WhatsApp' + (p.zapRecebido.em ? ' às ' + hhmm(p.zapRecebido.em) : '') + '">WhatsApp ✓</span>' : '') +
    (po.alerta ? '<button type="button" class="tag pg-alerta" data-acao="abrir-pedido" data-id="' + p.id + '" title="' + esc(po.alerta) + '">⚠ pagamento</button>' : '');
}
function textoPagOnline(p) {
  const po = p.pagamentoOnline || {};
  if (p.pago && po.estado === 'pago') return 'Pago online' + (po.metodo === 'pix' ? ' (Pix)' : po.metodo === 'cartao' ? ' (cartão)' : '');
  if (p.pago) return 'Online · pago';
  if (po.estado === 'vencido') return 'Na entrega (não pagou online)';
  if (po.estado === 'recusado') return 'Online · recusado, aguardando';
  if (po.estado === 'divergente') return 'Online · valor diferente';
  if (po.estado === 'estornado') return 'Online · devolvido';
  return 'Online · aguardando pagamento';
}
// rodapé do cartão: forma de pagamento (e o "pago")
function pagCartao(p) {
  const f = (p.pagamento || {}).forma;
  if (f === 'online') return p.pago ? '<i class="pago">' + esc(textoPagOnline(p)) + '</i>' : esc(textoPagOnline(p));
  return esc(NOME_PAG[f] || 'A combinar') + (p.pago ? ' · <i class="pago">pago</i>' : '');
}
const NOME_ETAPA_ZAP = { preparo: 'Confirmado', saiu: 'Saiu para entrega', pronto: 'Pronto para retirada', cancelado: 'Cancelado' };
function htmlAutomacaoPedido(p) {
  let h = '';
  const po = p.pagamentoOnline;
  if ((p.pagamento || {}).forma === 'online' || po) {
    h += '<section class="bloco"><h4>Pagamento online</h4><p><b>' + esc(textoPagOnline(p)) + '</b>' + (po && po.valor ? ' · ' + brl(po.valor) : '') + (po && po.pagoEm ? ' · ' + hhmm(po.pagoEm) : '') + (po && po.mpId ? ' · Mercado Pago nº ' + esc(po.mpId) : '') + '</p>' +
      (po && po.alerta ? '<p class="alerta">' + esc(po.alerta) + '</p>' : '') +
      (!p.pago && (!po || po.estado !== 'vencido') ? '<p class="nota">O cliente paga pelo link do acompanhamento (Pix ou cartão). Sem pagamento no prazo, ' + (AUTO.pagAoVencer === 'cancelar' ? 'o pedido é cancelado.' : 'vira "pagar na entrega".') + '</p>' : '') + '</section>';
  }
  const av = Array.isArray(p.avisosZap) ? p.avisosZap : [];
  if (av.length || p.zapRecebido) {
    h += '<section class="bloco"><h4>WhatsApp automático</h4><ul class="auto-lista">' +
      (p.zapRecebido ? '<li>Mensagem do pedido recebida' + (p.zapRecebido.em ? ' · ' + hhmm(p.zapRecebido.em) : '') + '</li>' : '') +
      av.map((a) => '<li><b>' + esc(NOME_ETAPA_ZAP[a.etapa] || a.etapa) + '</b>: ' + esc(ESTADO_ZAP[a.estado] || a.estado) + (a.em ? ' · ' + hhmm(a.em) : '') + (a.erro ? ' <small>(' + esc(a.erro) + ')</small>' : '') + '</li>').join('') + '</ul></section>';
  }
  return h;
}
// ofereceAviso (paginas.js) pergunta antes de mostrar o "Avisar <cliente>": com o automático cuidando, não mostra
const avisoManualDispensado = (p) => avisoAutomatico(p) && (avisoDaEtapa(p) || {}).estado !== 'falhou';
// cada pedido que chega pelo aviso ao vivo (recebe, paginas.js)
function aoReceberAutomacao(p, novo) {
  autoImprime(p);
  const a = avisoDaEtapa(p);
  const chave = p.id + ':' + p.status;
  if (a && a.estado === 'falhou' && !AUTO.falhas.has(chave) && Date.now() - Date.parse(a.em || 0) < 5 * 60e3) {
    AUTO.falhas.add(chave);
    toast('O aviso automático para ' + primeiroNome(p.cliente && p.cliente.nome) + ' falhou: avise pelo botão do WhatsApp.');
    setTimeout(() => ofereceAviso(p), 2900);
  }
}

/* ---------------- impressão automática (este computador) ---------------- */
const IMP = { fila: [], ocupado: false };
const impLigada = () => !!pref.get('impAuto', false);
function reservaImpressao(id) {
  const f = pref.get('impFeitos', {}) || {};
  if (f[id]) return false;
  const corte = Date.now() - 3 * 864e5;
  for (const k of Object.keys(f)) if (f[k] < corte) delete f[k];
  f[id] = Date.now();
  pref.set('impFeitos', f);
  return true;
}
function autoImprime(p) {
  if (!impLigada() || !p || !p.id || p.demo) return;
  if (p.modo === 'mesa' || p.mesa || p.cobrancaRodizio) return; // mesa: o salão cuida (conta e cozinha da mesa)
  const quer = p.status === 'preparo' || (p.status === 'novo' && pref.get('impAoChegar', false));
  if (!quer) return;
  // só o que acabou de acontecer (recarregar a gestão não reimprime o dia)
  const h = (p.historico || []).filter((x) => x.status === p.status).pop();
  if (!h || Date.now() - Date.parse(h.em) > 15 * 60e3) return;
  const vai = () => { if (reservaImpressao(p.id)) { IMP.fila.push(p); processaImpressao(); } };
  // várias abas da gestão no mesmo computador: só uma imprime
  if (navigator.locks && navigator.locks.request) navigator.locks.request('pp-impressao', vai).catch(vai); else vai();
}
function processaImpressao() {
  if (IMP.ocupado || !IMP.fila.length) return;
  IMP.ocupado = true;
  const p0 = IMP.fila.shift();
  const p = pedidoEmCache(p0.id) || p0;
  imprimir(htmlComanda(p), 'comanda');
  setTimeout(() => { IMP.ocupado = false; processaImpressao(); }, 2500);
}
const botaoImpressao = () => '<a class="btn sm" href="#/configuracoes/automacao" title="Impressão automática da comanda neste computador">' + icone('imprimir') + (impLigada() ? 'Impressão automática' : 'Impressão manual') + '</a>';

/* ---------------- Configurações → Automação ---------------- */
const abasCfgAuto = () => (E.usuario.admin ? '<nav class="cfg-abas" aria-label="Seções das configurações">' + ABAS_CFG.map(([id, n, curto]) => '<a href="#/configuracoes/' + id + '"' + (id === 'automacao' ? ' aria-current="page"' : '') + '>' + svgCfg(id) + '<span class="cfg-longo">' + n + '</span><span class="cfg-curto">' + curto + '</span></a>').join('') + '</nav>' : '');
const configuracoesSemAutomacao = PAGINAS.configuracoes;
PAGINAS.configuracoes = async () => (E.param === 'automacao' ? cfgAutomacao() : configuracoesSemAutomacao());
const aoVivoSemAutomacao = PAGINAS.aovivo;
PAGINAS.aovivo = async () => { await carregaAutomacao(); return aoVivoSemAutomacao(); };

const MODOS_ZAP = {
  desligado: { nome: 'Desligado', sub: 'só o botão "Avisar"', ico: 'producao' },
  simulado: { nome: 'Simulado', sub: 'registra, não envia', ico: 'teste' },
  ligado: { nome: 'Ligado', sub: 'envia pela Meta', ico: 'aviao' }
};
const GUIA_MP = '<div class="auto-guia"><b>O que a loja precisa</b><ol><li>Uma conta Mercado Pago <b>da loja</b> (o dinheiro cai direto nela; o Forni não passa a mão no valor).</li>' +
  '<li>Em <a class="link" href="https://www.mercadopago.com.br/developers/panel/app" target="_blank" rel="noopener">Suas integrações ↗</a>, crie uma aplicação (Checkout Pro / pagamentos online) e copie o <b>Access Token de produção</b> (APP_USR-…). Para experimentar, use o de teste (TEST-…).</li>' +
  '<li>Na aplicação, em <b>Webhooks</b>, cadastre o endereço abaixo com o evento <b>Pagamentos</b> e copie a <b>assinatura secreta</b>.</li>' +
  '<li>Cole os dois aqui, toque em <b>Testar conexão</b> e ligue. Para receber Pix, a conta precisa ter uma chave Pix cadastrada.</li></ol></div>';
const GUIA_ZAP = '<div class="auto-guia"><b>O que a loja precisa para ligar de verdade</b><ol><li>Conta no <b>Meta Business</b> e um app em developers.facebook.com com o produto <b>WhatsApp</b>.</li>' +
  '<li>Um número na API: o mesmo do WhatsApp Business (coexistência) ou um número só para avisos.</li>' +
  '<li><b>Token permanente</b> de um usuário do sistema (permissões whatsapp_business_messaging e whatsapp_business_management), o <b>ID do número</b> e o <b>App Secret</b> do app.</li>' +
  '<li>Templates aprovados na categoria <b>Utilidade</b>, idioma pt_BR, com 3 variáveis ({{1}} nome, {{2}} pedido, {{3}} previsão / entregador / endereço / motivo). Nos de confirmação e saída, botão de URL dinâmica <code>' + esc(location.origin) + '/p/{{1}}</code>.</li>' +
  '<li>No app da Meta → WhatsApp → Configuração, o webhook abaixo com o token de verificação, assinando <b>messages</b>. O site precisa estar em HTTPS.</li>' +
  '<li>A Meta cobra por mensagem de template (Utilidade), mesmo dentro das 24 h: confira a tabela de preços antes de ligar.</li></ol></div>';
function guiaImpressao() {
  const url = location.origin + '/gestao';
  const cmd = '"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --kiosk-printing --user-data-dir="%LOCALAPPDATA%\\ForniGestao" --app=' + url;
  return '<div class="auto-guia"><b>Imprimir sem a janela de impressão (Chrome)</b><ol>' +
    '<li>Deixe a impressora da comanda (bobina 80 mm) como <b>impressora padrão</b> do Windows, com margens mínimas.</li>' +
    '<li>Abra a gestão pelo atalho abaixo: ele abre o Chrome com <code>--kiosk-printing</code>, que imprime direto na impressora padrão, numa janela só da gestão (perfil próprio, para a opção valer mesmo com outro Chrome aberto).</li>' +
    '<li>Entre na gestão nessa janela, ligue "Imprimir automaticamente neste computador" e deixe a janela aberta (pode ficar atrás de outras).</li></ol>' +
    '<p class="nota">Atalho manual: botão direito na área de trabalho → Novo → Atalho, e cole:</p><code class="auto-cmd">' + esc(cmd) + '</code>' +
    '<div class="linha-form"><button type="button" class="btn" id="impBat">Baixar o atalho para Windows (.bat)</button><button type="button" class="btn" id="impCopia">Copiar o comando</button></div></div>';
}
function arquivoBat() {
  const url = location.origin + '/gestao';
  return ['@echo off', 'rem Gestao da loja no Chrome, imprimindo a comanda direto na impressora padrao (sem a janela de impressao)',
    'set "CHROME=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not exist "%CHROME%" set "CHROME=%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"',
    'start "" "%CHROME%" --kiosk-printing --user-data-dir="%LocalAppData%\\ForniGestao" --app=' + url, ''].join('\r\n');
}
function htmlImpressao() {
  return '<section class="card"><h3>' + icone('imprimir') + ' Impressão automática da comanda</h3><p class="nota">Vale só para <b>este computador</b> (o do caixa ou da cozinha). Pedidos de mesa ficam com o Salão.</p>' +
    '<label class="check"><input type="checkbox" id="impAuto"' + (impLigada() ? ' checked' : '') + '> Imprimir automaticamente neste computador quando o pedido for confirmado</label>' +
    '<label class="check"><input type="checkbox" id="impChega"' + (pref.get('impAoChegar', false) ? ' checked' : '') + (impLigada() ? '' : ' disabled') + '> Imprimir também quando o pedido chega (antes de confirmar)</label>' +
    '<p class="nota">Cada pedido sai uma vez só, mesmo com a gestão aberta em mais de uma aba. Para reimprimir, use o botão Comanda do pedido.</p>' +
    '<div class="linha-form"><button type="button" class="btn" id="impTeste">' + icone('imprimir') + 'Imprimir uma comanda de teste</button></div>' + guiaImpressao() + '</section>';
}
async function cfgAutomacao() {
  const adm = E.usuario.admin;
  const [mp, zap] = adm ? await Promise.all([api('GET', '/api/ajustes/pagamentos'), api('GET', '/api/ajustes/whatsapp')]) : [null, null];
  if (zap) AUTO.zap = zap;
  if (mp) AUTO.pagAoVencer = mp.aoVencer;
  const c = $('#conteudo');
  c.innerHTML = abasCfgAuto() + '<div class="ajustes auto-ajustes">' + (adm ? htmlMp(mp) + htmlZap(zap) : '<section class="card"><p class="nota">Pagamento online e aviso automático no WhatsApp: só administradores configuram.</p></section>') + htmlImpressao() + '</div>';
  ligaImpressao();
  if (adm) { ligaMp(); ligaZap(); }
  const aba = $('.cfg-abas [aria-current]');
  if (aba && aba.scrollIntoView) aba.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function htmlMp(v) {
  const estado = !v.ativo ? 'Desligado: o cliente só paga na entrega ou na retirada.' : (v.teste ? 'Ligado com credencial de TESTE (pagamentos de mentira).' : 'Ligado: o checkout mostra "Pagar agora" (Pix ou cartão).');
  return '<section class="card"><h3>Pagamento online · Mercado Pago</h3><p class="nota">' + esc(estado) + (v.atualizadoEm ? ' Atualizado por ' + esc(v.atualizadoPor || '') + ' ' + esc(quando(v.atualizadoEm)) + '.' : '') + '</p>' +
    '<form class="mail-campos" id="fMp" novalidate autocomplete="off">' +
    '<label class="check"><input type="checkbox" name="ativo"' + (v.ativo ? ' checked' : '') + '> Receber pagamento pelo site</label>' +
    '<div class="fld-duplo"><label class="fld"><span>Access Token</span><input class="campo" name="token" type="password" autocomplete="new-password" spellcheck="false" placeholder="' + (v.temToken ? (v.tokenLegivel ? 'já salvo (cole outro para trocar)' : 'salvo com outra chave: cole de novo') : 'APP_USR-…') + '"></label>' +
    '<label class="fld"><span>Assinatura secreta do webhook</span><input class="campo" name="segredo" type="password" autocomplete="new-password" spellcheck="false" placeholder="' + (v.temSegredo ? 'já salva' : 'recomendado') + '"></label></div>' +
    '<div class="fld-duplo"><label class="check"><input type="checkbox" name="pix"' + (v.pix ? ' checked' : '') + '> Pix</label><label class="check"><input type="checkbox" name="cartao"' + (v.cartao ? ' checked' : '') + '> Cartão (crédito e débito, pela página do Mercado Pago)</label></div>' +
    '<div class="fld-duplo"><label class="fld"><span>Prazo para pagar (minutos)</span><input class="campo" name="prazoMin" type="number" min="5" max="180" value="' + esc(v.prazoMin) + '"></label>' +
    '<label class="fld"><span>Sem pagamento no prazo</span><select class="campo" name="aoVencer"><option value="entrega"' + (v.aoVencer !== 'cancelar' ? ' selected' : '') + '>o pedido segue e o cliente paga na entrega</option><option value="cancelar"' + (v.aoVencer === 'cancelar' ? ' selected' : '') + '>cancelar o pedido</option></select></label></div>' +
    '<label class="fld"><span>Endereço do webhook (cole no Mercado Pago)</span><input class="campo" readonly value="' + esc(v.webhook) + '" onclick="this.select()"></label>' +
    '<p class="mail-res" id="mpRes" role="status" aria-live="polite"></p>' +
    '<div class="mail-acoes"><button type="submit" class="btn prim grande">Salvar</button><button type="button" class="btn" id="mpTestar"' + (v.temToken ? '' : ' disabled') + '>Testar conexão</button></div></form>' + GUIA_MP + '</section>';
}
function ligaMp() {
  const f = $('#fMp'), res = $('#mpRes');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const el = (n) => f.elements.namedItem(n);
    const corpo = { ativo: el('ativo').checked, pix: el('pix').checked, cartao: el('cartao').checked, prazoMin: +el('prazoMin').value, aoVencer: el('aoVencer').value };
    if (el('token').value.trim()) corpo.token = el('token').value.trim();
    if (el('segredo').value.trim()) corpo.segredo = el('segredo').value.trim();
    res.textContent = ''; res.className = 'mail-res';
    try { await api('PATCH', '/api/ajustes/pagamentos', corpo); toast('Pagamento online salvo.'); cfgAutomacao(); }
    catch (er) { res.textContent = er.message; res.className = 'mail-res erro'; }
  });
  $('#mpTestar').addEventListener('click', async (e) => {
    e.target.disabled = true; res.textContent = 'Conferindo com o Mercado Pago…'; res.className = 'mail-res';
    try {
      const r = await api('POST', '/api/ajustes/pagamentos/testar', {});
      res.textContent = r.ok ? 'Conta conferida: ' + [r.conta.apelido, r.conta.email].filter(Boolean).join(' · ') + (r.teste ? ' (credencial de teste)' : '') : 'Não deu certo: ' + r.erro;
      res.className = 'mail-res' + (r.ok ? ' ok' : ' erro');
    } catch (er) { res.textContent = er.message; res.className = 'mail-res erro'; }
    e.target.disabled = false;
  });
}
function htmlZap(v) {
  const etapas = ['preparo', 'saiu', 'pronto', 'cancelado'];
  return '<section class="card"><h3>' + icone('zap') + ' Aviso automático no WhatsApp</h3><p class="nota">A cada etapa marcada, o cliente que pediu pelo site recebe a mensagem sozinho, e o cartão mostra "avisado ✓". Desligado ou se falhar, fica o botão "Avisar" de sempre.</p>' +
    '<div class="mail-prov" role="radiogroup" aria-label="Modo do aviso automático" id="zapModo">' + Object.keys(MODOS_ZAP).map((id) => '<button type="button" role="radio" data-modo="' + id + '" aria-checked="' + (v.modo === id) + '">' + svgCfg(MODOS_ZAP[id].ico) + '<b>' + MODOS_ZAP[id].nome + '</b><small>' + MODOS_ZAP[id].sub + '</small></button>').join('') + '</div>' +
    '<form class="mail-campos" id="fZap" novalidate autocomplete="off">' +
    '<div class="fld-duplo"><label class="fld"><span>Token permanente (usuário do sistema)</span><input class="campo" name="token" type="password" autocomplete="new-password" spellcheck="false" placeholder="' + (v.temToken ? (v.tokenLegivel ? 'já salvo (cole outro para trocar)' : 'salvo com outra chave: cole de novo') : 'EAAG…') + '"></label>' +
    '<label class="fld"><span>ID do número de telefone</span><input class="campo" name="phoneId" inputmode="numeric" spellcheck="false" value="' + esc(v.phoneId) + '"></label></div>' +
    '<div class="fld-duplo"><label class="fld"><span>App Secret</span><input class="campo" name="appSecret" type="password" autocomplete="new-password" spellcheck="false" placeholder="' + (v.temAppSecret ? 'já salvo' : 'Configurações do app → Básico') + '"></label>' +
    '<label class="fld"><span>Versão da API</span><input class="campo" name="versao" spellcheck="false" value="' + esc(v.versao) + '"></label></div>' +
    '<div class="auto-etapas"><b>Etapas e templates</b>' + etapas.map((e) => '<div class="auto-etapa"><label class="check"><input type="checkbox" name="et-' + e + '"' + (v.etapas.includes(e) ? ' checked' : '') + '> ' + esc(NOME_ETAPA_ZAP[e]) + '</label><input class="campo" name="tp-' + e + '" spellcheck="false" value="' + esc(v.templates[e] || '') + '" aria-label="Template de ' + esc(NOME_ETAPA_ZAP[e]) + '"><label class="check" title="O template tem o botão Acompanhar pedido (URL dinâmica /p/{{1}})"><input type="checkbox" name="bt-' + e + '"' + (v.botao[e] ? ' checked' : '') + '> botão</label></div>').join('') + '</div>' +
    '<div class="fld-duplo"><label class="fld"><span>Webhook (cole na Meta)</span><input class="campo" readonly value="' + esc(v.webhook) + '" onclick="this.select()"></label>' +
    '<label class="fld"><span>Token de verificação</span><input class="campo" readonly value="' + esc(v.verifyToken || 'gerado ao salvar') + '" onclick="this.select()"></label></div>' +
    '<p class="mail-res" id="zapRes" role="status" aria-live="polite"></p>' +
    '<div class="mail-acoes"><button type="submit" class="btn prim grande">Salvar</button><span class="nota">Modo atual: <b>' + esc(MODOS_ZAP[v.modo].nome) + '</b>' + (v.atualizadoEm ? ' · ' + esc(quando(v.atualizadoEm)) : '') + '</span></div></form>' +
    '<form class="linha-form" id="fZapTeste"><label class="fld"><span>Mandar um teste para</span><input class="campo" name="fone" inputmode="tel" placeholder="(17) 99999-9999"></label><button type="submit" class="btn">Enviar teste</button></form>' + GUIA_ZAP + '</section>';
}
function ligaZap() {
  let modo = AUTO.zap.modo;
  $('#zapModo').addEventListener('click', (e) => { const b = e.target.closest('[data-modo]'); if (!b) return; modo = b.dataset.modo; $$('#zapModo [data-modo]').forEach((x) => x.setAttribute('aria-checked', x === b)); });
  const f = $('#fZap'), res = $('#zapRes');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const el = (n) => f.elements.namedItem(n);
    const etapas = ['preparo', 'saiu', 'pronto', 'cancelado'];
    const corpo = { modo, phoneId: el('phoneId').value.trim(), versao: el('versao').value.trim(), etapas: etapas.filter((x) => el('et-' + x).checked), templates: {}, botao: {} };
    etapas.forEach((x) => { corpo.templates[x] = el('tp-' + x).value.trim(); corpo.botao[x] = el('bt-' + x).checked; });
    if (el('token').value.trim()) corpo.token = el('token').value.trim();
    if (el('appSecret').value.trim()) corpo.appSecret = el('appSecret').value.trim();
    res.textContent = ''; res.className = 'mail-res';
    try { AUTO.zap = await api('PATCH', '/api/ajustes/whatsapp', corpo); toast('Aviso automático: ' + MODOS_ZAP[AUTO.zap.modo].nome.toLowerCase() + '.'); cfgAutomacao(); }
    catch (er) { res.textContent = er.message; res.className = 'mail-res erro'; }
  });
  $('#fZapTeste').addEventListener('submit', async (e) => {
    e.preventDefault();
    res.textContent = 'Enviando…'; res.className = 'mail-res';
    try {
      const r = await api('POST', '/api/ajustes/whatsapp/testar', { fone: e.target.elements.namedItem('fone').value });
      res.textContent = r.simulado ? 'Modo ' + MODOS_ZAP[AUTO.zap.modo].nome.toLowerCase() + ': a mensagem foi montada, mas não sai pela Meta (template ' + r.corpo.template.name + ').' : r.ok ? 'Enviado. Confira no celular.' : 'Não foi: ' + r.erro;
      res.className = 'mail-res' + (r.ok ? ' ok' : ' erro');
    } catch (er) { res.textContent = er.message; res.className = 'mail-res erro'; }
  });
}
function ligaImpressao() {
  $('#impAuto').addEventListener('change', (e) => {
    pref.set('impAuto', e.target.checked);
    $('#impChega').disabled = !e.target.checked;
    toast(e.target.checked ? 'Este computador imprime a comanda sozinho.' : 'Impressão automática desligada neste computador.');
  });
  $('#impChega').addEventListener('change', (e) => pref.set('impAoChegar', e.target.checked));
  $('#impTeste').addEventListener('click', () => {
    const agora = new Date().toISOString();
    imprimir(htmlComanda({ codigo: '#TESTE', dia: E.hoje || agora.slice(0, 10), criadoEm: agora, canal: 'site', modo: 'retirada', itens: [{ qtd: 1, nome: 'Comanda de teste', detalhe: 'Se saiu sem pedir confirmação, está tudo certo.' }], subtotal: 0, total: 0, pagamento: {}, cliente: { nome: 'Teste de impressão', fone: '' } }), 'comanda');
  });
  $('#impBat').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([arquivoBat()], { type: 'application/octet-stream' }));
    a.download = 'Gestao - imprimir direto.bat';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('#impCopia').addEventListener('click', () => { const t = $('.auto-cmd').textContent; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Comando copiado.'), () => prompt('Copie o comando:', t)); });
}
