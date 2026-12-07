'use strict';
/*
 * Aviso automático de status pelo WhatsApp (Cloud API oficial da Meta), por loja. Plano e custos: PENDENTES.md.
 *
 *  - Modos (gestão → Configurações → Automação): "desligado" (só o botão manual "Avisar <cliente>", como sempre),
 *    "simulado" (registra o aviso e o painel mostra "avisado ✓", sem chamar a Meta: para conferir o fluxo antes de
 *    ter a conta) e "ligado" (envia de verdade). Credenciais da loja: token permanente do usuário do sistema, ID do
 *    número (phone number ID) e App Secret (token e App Secret cifrados no banco, segredos.js); o token de
 *    verificação do webhook é gerado aqui.
 *  - Envio: a cada mudança de status (loja.js → alteraPedido → aoMudar, ao lado do push.js), nas etapas escolhidas
 *    (confirmado/preparo, saiu, pronto para retirada, cancelado), só para pedidos do site ou do WhatsApp (o cliente
 *    começou a conversa). Template aprovado, idioma pt_BR, variáveis sem nada vazio ("em breve", "Já está a caminho.");
 *    botão de URL dinâmica com o token do pedido (https://<loja>/p/<token>). Uma vez por pedido e etapa (marcação
 *    atômica no banco: vale com várias instâncias); se falhar, tenta mais uma vez; continuando a falha, o aviso fica
 *    "falhou" e o painel volta a mostrar o botão manual.
 *  - Rota curta GET /p/<token> → /#acompanhar/<token> (botão do template e volta do Mercado Pago).
 *  - Webhook /api/whatsapp/webhook: GET de verificação (hub.verify_token) e POST com X-Hub-Signature-256 (HMAC-SHA256
 *    do corpo bruto com o App Secret, comparado em tempo constante). "statuses" atualizam cada aviso (enviado,
 *    entregue, lido, falhou); "messages" com o link do acompanhamento (ou o código do pedido de hoje, do mesmo
 *    telefone) marcam o pedido como "WhatsApp recebido" (selo no cartão dos Novos).
 *
 * Variável: WHATSAPP_API_URL (padrão https://graph.facebook.com; os testes apontam para uma API simulada).
 */
const crypto = require('crypto');
const cofre = require('./segredos.js');

const ETAPAS = ['preparo', 'saiu', 'pronto', 'cancelado'];
const PADRAO = {
  modo: 'desligado', token: null, phoneId: '', appSecret: null, verifyToken: '', versao: 'v21.0', idioma: 'pt_BR',
  etapas: ETAPAS.slice(),
  templates: { preparo: 'pedido_confirmado', saiu: 'pedido_saiu_entrega', pronto: 'pedido_pronto_retirada', cancelado: 'pedido_cancelado' },
  botao: { preparo: true, saiu: true, pronto: false, cancelado: false }
};
const ORDEM_ESTADO = { enviando: 0, falhou: 1, simulado: 2, enviado: 2, entregue: 3, lido: 4 };
const CANAIS_OPTIN = new Set(['site', 'whatsapp']);
const api = () => String(process.env.WHATSAPP_API_URL || 'https://graph.facebook.com').replace(/\/+$/, '');
const fmtHora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
// a Meta recusa variável vazia, com quebra de linha, tabulação ou mais de 4 espaços seguidos
const variavel = (s, padrao) => { const t = String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, 200); return t || padrao; };
function foneZap(fone) {
  let d = String(fone || '').replace(/\D/g, '');
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  return /^[1-9]{2}9?\d{8}$/.test(d) ? '55' + d : null;
}
// "+55 17 99999-1234" e "17999991234" são o mesmo cliente (DDD + 8 últimos)
const chaveFone = (f) => { let d = String(f || '').replace(/\D/g, ''); if (d.length >= 12 && d.startsWith('55')) d = d.slice(2); return d.length >= 10 ? d.slice(0, 2) + d.slice(-8) : ''; };

module.exports = function criaWhatsapp(ctx) {
  const { pool, um, todos, transacao, erro, json, lerCorpo, limite, ipDe, txt, exigeSessao, exigeAdmin, lerConfig, gravaConfig, linhaParaPedido, dadosDoPedido, publica } = ctx;
  const C = cofre(ctx.segredo, 'whatsapp-loja');
  const rotulo = () => '[' + ((ctx.empresa && ctx.empresa.slug) || 'loja') + '] WhatsApp:';
  const site = () => String((ctx.siteUrl && ctx.siteUrl()) || '').replace(/\/+$/, '');

  let pronto = null;
  function prepara() {
    if (!pronto) {
      pronto = pool.query(`CREATE TABLE IF NOT EXISTS whatsapp_avisos (
          id BIGSERIAL PRIMARY KEY,
          pedido_id BIGINT NOT NULL,
          etapa TEXT NOT NULL,
          modo TEXT NOT NULL,
          estado TEXT NOT NULL,
          wamid TEXT UNIQUE,
          erro TEXT NOT NULL DEFAULT '',
          tentativas INT NOT NULL DEFAULT 0,
          criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
          atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (pedido_id, etapa)
        );`).catch((e) => { pronto = null; throw e; });
    }
    return pronto;
  }

  /* ---------- configuração ---------- */
  async function config() {
    const c = Object.assign({}, PADRAO, (await lerConfig('whatsappApi', null)) || {});
    c.templates = Object.assign({}, PADRAO.templates, c.templates || {});
    c.botao = Object.assign({}, PADRAO.botao, c.botao || {});
    return c;
  }
  const credenciais = (c) => {
    const token = c.token ? C.abre(c.token) : null, appSecret = c.appSecret ? C.abre(c.appSecret) : null;
    return { token, appSecret, completo: !!(token && c.phoneId && appSecret) };
  };
  const visaoConfig = (c) => {
    const cr = credenciais(c);
    return {
      modo: c.modo, temToken: !!c.token, tokenLegivel: !c.token || !!cr.token, phoneId: c.phoneId || '', temAppSecret: !!c.appSecret, completo: cr.completo,
      verifyToken: c.verifyToken || '', versao: c.versao, idioma: c.idioma, etapas: c.etapas, templates: c.templates, botao: c.botao,
      webhook: site() + '/api/whatsapp/webhook', linkCurto: site() + '/p/{{1}}', atualizadoEm: c.atualizadoEm || null, atualizadoPor: c.atualizadoPor || null
    };
  };
  const NOME_TEMPLATE = /^[a-z0-9_]{1,512}$/;
  async function gravaAjustes(b, s) {
    const c = await config();
    if (b.token) { const t = String(b.token).trim(); if (!/^[A-Za-z0-9_-]{20,1000}$/.test(t)) throw erro(400, 'Token inválido: cole o token permanente do usuário do sistema (Meta Business).'); c.token = C.fecha(t); }
    if (b.appSecret !== undefined) { const t = String(b.appSecret || '').trim(); if (t && !/^[a-f0-9]{16,128}$/i.test(t)) throw erro(400, 'App Secret inválido (é um código hexadecimal, em Configurações do app → Básico).'); c.appSecret = t ? C.fecha(t) : null; }
    if (b.phoneId !== undefined) { const t = String(b.phoneId || '').trim(); if (t && !/^\d{5,30}$/.test(t)) throw erro(400, 'O ID do número de telefone tem só números (WhatsApp → Configuração da API).'); c.phoneId = t; }
    if (b.versao !== undefined) { const t = String(b.versao || '').trim(); if (!/^v\d{1,3}\.\d$/.test(t)) throw erro(400, 'Versão da API no formato v21.0.'); c.versao = t; }
    if (b.idioma !== undefined) { const t = String(b.idioma || '').trim(); if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(t)) throw erro(400, 'Idioma no formato pt_BR.'); c.idioma = t; }
    if (Array.isArray(b.etapas)) c.etapas = ETAPAS.filter((e) => b.etapas.includes(e));
    if (b.templates && typeof b.templates === 'object') for (const e of ETAPAS) if (b.templates[e] !== undefined) { const t = String(b.templates[e] || '').trim(); if (!NOME_TEMPLATE.test(t)) throw erro(400, 'Nome de template inválido: ' + (t || '(vazio)') + ' (letras minúsculas, números e _).'); c.templates[e] = t; }
    if (b.botao && typeof b.botao === 'object') for (const e of ETAPAS) if (b.botao[e] !== undefined) c.botao[e] = !!b.botao[e];
    if (b.modo !== undefined) { if (!['desligado', 'simulado', 'ligado'].includes(b.modo)) throw erro(400, 'modo inválido'); c.modo = b.modo; }
    if (b.novoVerifyToken || !c.verifyToken) c.verifyToken = crypto.randomBytes(18).toString('base64url');
    if (c.modo === 'ligado' && !credenciais(c).completo) throw erro(400, 'Para ligar de verdade, preencha o token, o ID do número e o App Secret.');
    c.atualizadoEm = new Date().toISOString(); c.atualizadoPor = s.nome;
    await gravaConfig('whatsappApi', c);
    return c;
  }

  /* ---------- a mensagem ---------- */
  function parametros(p, etapa) {
    const nome = variavel(String((p.cliente && p.cliente.nome) || '').split(/\s+/)[0], 'cliente');
    const cod = variavel(p.codigo, 'do site');
    const terceiro = {
      preparo: p.previsao ? 'até ' + fmtHora.format(new Date(p.previsao)) : 'em breve',
      saiu: p.entregador ? 'Quem leva é ' + variavel(p.entregador, '') + '.' : 'Já está a caminho.',
      pronto: variavel(((ctx.dadosSite && ctx.dadosSite().config) || {}).endereco, 'nosso balcão'),
      cancelado: variavel(p.motivo, 'não informado')
    }[etapa];
    return [nome, cod, variavel(terceiro, 'em breve')];
  }
  function corpoTemplate(c, p, etapa, para) {
    const comps = [{ type: 'body', parameters: parametros(p, etapa).map((t) => ({ type: 'text', text: t })) }];
    if (c.botao[etapa]) comps.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: p.token }] });
    return { messaging_product: 'whatsapp', recipient_type: 'individual', to: para, type: 'template', template: { name: c.templates[etapa], language: { code: c.idioma }, components: comps } };
  }
  async function enviaGraph(c, cr, corpo) {
    const r = await fetch(api() + '/' + c.versao + '/' + c.phoneId + '/messages', { method: 'POST', headers: { Authorization: 'Bearer ' + cr.token, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.messages || !j.messages[0] || !j.messages[0].id) throw new Error('Meta ' + r.status + ': ' + ((j.error && (j.error.error_user_msg || j.error.message)) || 'sem id da mensagem'));
    return j.messages[0].id;
  }
  // o resumo dos avisos fica no próprio pedido (o painel desenha o cartão sem outra consulta)
  async function marcaPedido(pedidoId, fn) {
    const salvo = await transacao(async (cx) => {
      const l = (await cx.query('SELECT * FROM pedidos WHERE id = $1 FOR UPDATE', [pedidoId])).rows[0];
      if (!l) return null;
      const ped = linhaParaPedido(l);
      if (fn(ped) === false) return null;
      return linhaParaPedido((await cx.query('UPDATE pedidos SET dados = $1::jsonb WHERE id = $2 RETURNING *', [dadosDoPedido(ped), ped.id])).rows[0]);
    });
    if (salvo) publica(salvo.id, 'atualizado');
    return salvo;
  }
  const poeAviso = (etapa, info) => (ped) => {
    const l = Array.isArray(ped.avisosZap) ? ped.avisosZap.filter((a) => a.etapa !== etapa) : [];
    l.push(Object.assign({ etapa }, info));
    ped.avisosZap = l;
  };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  async function avisa(p, forcaModo) {
    const c = await config();
    const modo = forcaModo || c.modo;
    if (modo === 'desligado' || !p || p.demo || !CANAIS_OPTIN.has(p.canal) || !c.etapas.includes(p.status)) return null;
    const etapa = p.status;
    const para = foneZap(p.cliente && p.cliente.fone);
    if (!para) return null;
    await prepara();
    const novo = await um("INSERT INTO whatsapp_avisos (pedido_id, etapa, modo, estado) VALUES ($1, $2, $3, 'enviando') ON CONFLICT (pedido_id, etapa) DO NOTHING RETURNING id", [p.id, etapa, modo]);
    if (!novo) return null; // outra instância (ou um clique repetido) já cuidou desta etapa
    let estado, wamid = null, falha = '', tentativas = 0;
    if (modo === 'simulado') {
      estado = 'simulado'; wamid = 'simulado.' + novo.id;
      console.log(new Date().toISOString(), rotulo(), '(simulado) pedido', p.codigo, '→', c.templates[etapa], JSON.stringify(parametros(p, etapa)), 'para …' + para.slice(-4));
    } else {
      const cr = credenciais(c);
      if (!cr.completo) { estado = 'falhou'; falha = 'configuração incompleta (token, ID do número ou App Secret)'; }
      else {
        const corpo = corpoTemplate(c, p, etapa, para);
        for (tentativas = 1; tentativas <= 2; tentativas++) {
          try { wamid = await enviaGraph(c, cr, corpo); estado = 'enviado'; falha = ''; break; }
          catch (e) { estado = 'falhou'; falha = e.message.slice(0, 300); if (tentativas === 1) await espera(+process.env.WHATSAPP_ESPERA_MS || 1500); }
        }
        if (estado === 'falhou') console.error(rotulo(), 'pedido', p.codigo, etapa, 'não foi:', falha);
      }
    }
    const grava = (w) => pool.query('UPDATE whatsapp_avisos SET estado = $2, wamid = $3, erro = $4, tentativas = $5, atualizado_em = now() WHERE id = $1', [novo.id, estado, w, falha, tentativas]);
    await grava(wamid).catch((e) => { console.error(rotulo(), 'id da mensagem repetido (' + e.message + ')'); return grava(null); }); // nunca deixa o aviso em "enviando"
    await marcaPedido(p.id, poeAviso(etapa, { estado, em: new Date().toISOString(), modo, erro: falha || undefined }));
    return { estado, wamid };
  }
  // chamado logo depois de cada mudança de pedido (loja.js, alteraPedido): volta na hora, envia depois
  function aoMudar(p) {
    try {
      if (!p || !p.id || !p.status || !ETAPAS.includes(p.status)) return;
      setImmediate(() => { avisa(p).catch((e) => console.error(rotulo(), e.message)); });
    } catch (e) { console.error(rotulo(), e.message); }
  }

  /* ---------- webhook ---------- */
  function corpoBruto(req, max) {
    return new Promise((ok, falha) => {
      let tam = 0; const partes = [];
      req.on('data', (c) => { tam += c.length; if (tam > max) { falha(erro(413, 'conteúdo grande demais')); req.destroy(); } else partes.push(c); });
      req.on('end', () => ok(Buffer.concat(partes)));
      req.on('error', falha);
    });
  }
  function assinaturaOk(segredo, bruto, cab) {
    const m = String(cab || '').match(/^sha256=([a-f0-9]{64})$/i);
    if (!m || !segredo) return false;
    const esperado = crypto.createHmac('sha256', segredo).update(bruto).digest();
    const veio = Buffer.from(m[1].toLowerCase(), 'hex');
    return veio.length === esperado.length && crypto.timingSafeEqual(veio, esperado);
  }
  const ESTADO_META = { sent: 'enviado', delivered: 'entregue', read: 'lido', failed: 'falhou' };
  async function trataStatus(s) {
    const estado = ESTADO_META[s.status];
    if (!estado || !s.id) return;
    const errText = estado === 'falhou' && Array.isArray(s.errors) && s.errors[0] ? String(s.errors[0].title || s.errors[0].message || s.errors[0].code || 'falhou').slice(0, 300) : '';
    // não volta atrás (o "lido" pode chegar antes do "entregue"); falha só vale enquanto não foi entregue
    const a = await um(`UPDATE whatsapp_avisos SET estado = $2, erro = $3, atualizado_em = now() WHERE wamid = $1
      AND (CASE estado WHEN 'enviando' THEN 0 WHEN 'falhou' THEN 1 WHEN 'simulado' THEN 2 WHEN 'enviado' THEN 2 WHEN 'entregue' THEN 3 WHEN 'lido' THEN 4 ELSE 0 END) < $4 RETURNING pedido_id, etapa`,
    [String(s.id), estado, errText, estado === 'falhou' ? 3 : ORDEM_ESTADO[estado]]);
    if (a) await marcaPedido(a.pedido_id, (ped) => { const x = (ped.avisosZap || []).find((v) => v.etapa === a.etapa); poeAviso(a.etapa, Object.assign({}, x || {}, { estado, em: new Date().toISOString(), erro: errText || undefined }))(ped); });
  }
  async function trataMensagem(msg) {
    const texto = String((msg.text && msg.text.body) || (msg.button && msg.button.text) || '');
    const t = texto.match(/(?:acompanhar\/|\/p\/)([A-Za-z0-9]{16,40})/);
    let l = t ? await um('SELECT * FROM pedidos WHERE token = $1', [t[1]]) : null;
    if (!l) {
      const cod = texto.match(/#[A-Z0-9]{3,8}\b/);
      const ch = chaveFone(msg.from);
      if (cod && ch) l = await um("SELECT * FROM pedidos WHERE codigo = $1 AND cliente_chave = $2 AND criado_em > now() - interval '1 day' ORDER BY id DESC LIMIT 1", [cod[0], ch]);
    }
    if (!l) return;
    await marcaPedido(l.id, (ped) => { if (ped.zapRecebido) return false; ped.zapRecebido = { em: new Date().toISOString(), de: '…' + String(msg.from || '').slice(-4) }; });
  }
  async function webhook(req, res, url) {
    const c = await config();
    if (req.method === 'GET') {
      const ok = url.searchParams.get('hub.mode') === 'subscribe' && c.verifyToken && url.searchParams.get('hub.verify_token') === c.verifyToken;
      res.writeHead(ok ? 200 : 403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(ok ? String(url.searchParams.get('hub.challenge') || '').slice(0, 200) : 'token de verificação não confere');
    }
    const bruto = await corpoBruto(req, 512 * 1024);
    const cr = credenciais(c);
    if (!assinaturaOk(cr.appSecret, bruto, req.headers['x-hub-signature-256'])) { console.error(rotulo(), 'webhook com assinatura inválida'); return json(res, 401, { erro: 'assinatura inválida' }); }
    let corpo;
    try { corpo = JSON.parse(bruto.toString('utf8')); } catch (e) { return json(res, 400, { erro: 'JSON inválido' }); }
    await prepara();
    let n = 0;
    for (const en of Array.isArray(corpo.entry) ? corpo.entry.slice(0, 50) : []) {
      for (const ch of Array.isArray(en.changes) ? en.changes.slice(0, 50) : []) {
        const v = ch.value || {};
        if (c.phoneId && v.metadata && v.metadata.phone_number_id && String(v.metadata.phone_number_id) !== String(c.phoneId)) continue; // outro número
        for (const s of Array.isArray(v.statuses) ? v.statuses.slice(0, 200) : []) { await trataStatus(s).catch((e) => console.error(rotulo(), e.message)); n++; }
        for (const m of Array.isArray(v.messages) ? v.messages.slice(0, 200) : []) { await trataMensagem(m).catch((e) => console.error(rotulo(), e.message)); n++; }
      }
    }
    return json(res, 200, { ok: true, tratados: n });
  }

  /* ---------- rotas ---------- */
  async function rota(req, res, url) {
    const p = url.pathname, m = req.method;
    const curto = p.match(/^\/p\/([A-Za-z0-9]{16,40})\/?$/);
    if (curto && (m === 'GET' || m === 'HEAD')) { res.writeHead(302, { Location: '/#acompanhar/' + curto[1], 'Cache-Control': 'no-store' }); return res.end(); }
    if (p === '/api/whatsapp/webhook' && (m === 'GET' || m === 'POST')) {
      if (!(await limite('zap-webhook:' + ipDe(req), 2000, 600))) throw erro(429, 'devagar');
      return webhook(req, res, url);
    }
    if (p === '/api/ajustes/whatsapp' && (m === 'GET' || m === 'PATCH')) {
      if (m === 'PATCH') { const s = await exigeAdmin(req); const b = await lerCorpo(req, 8192); return json(res, 200, visaoConfig(await gravaAjustes(b, s))); }
      await exigeSessao(req);
      return json(res, 200, visaoConfig(await config()));
    }
    // mensagem de teste para um número (o da loja, por exemplo), com dados de exemplo e o template da etapa escolhida
    if (p === '/api/ajustes/whatsapp/testar' && m === 'POST') {
      await exigeAdmin(req);
      const b = await lerCorpo(req, 2048);
      const para = foneZap(b.fone);
      if (!para) throw erro(400, 'Informe um celular com DDD.');
      const etapa = ETAPAS.includes(b.etapa) ? b.etapa : 'preparo';
      const c = await config();
      const ex = { token: 'exemploexemploexemplo1', codigo: '#TESTE', cliente: { nome: 'Cliente Teste' }, previsao: new Date(Date.now() + 30 * 60e3).toISOString(), entregador: 'João', motivo: 'teste' };
      const corpo = corpoTemplate(c, ex, etapa, para);
      if (c.modo !== 'ligado') return json(res, 200, { ok: true, simulado: true, corpo });
      const cr = credenciais(c);
      if (!cr.completo) throw erro(400, 'Preencha o token, o ID do número e o App Secret.');
      try { return json(res, 200, { ok: true, id: await enviaGraph(c, cr, corpo) }); } catch (e) { return json(res, 200, { ok: false, erro: e.message }); }
    }
    const mt = p.match(/^\/api\/whatsapp\/avisos\/(\d+)$/);
    if (mt && m === 'GET') {
      await exigeSessao(req);
      await prepara();
      return json(res, 200, { avisos: await todos('SELECT etapa, modo, estado, erro, tentativas, criado_em AS "criadoEm", atualizado_em AS "atualizadoEm" FROM whatsapp_avisos WHERE pedido_id = $1 ORDER BY id', [+mt[1]]) });
    }
    throw erro(404, 'rota não encontrada');
  }

  return { rota, aoMudar, avisa, prepara };
};
module.exports.foneZap = foneZap;
