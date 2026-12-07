'use strict';
/*
 * Pagamento online do pedido, na conta Mercado Pago DA PRÓPRIA LOJA (o Forni não intermedia: o dinheiro cai direto
 * na conta do lojista, que paga a tarifa do Mercado Pago dele). Um módulo por loja, como o push.js.
 *
 *  - Configuração (gestão → Configurações → Automação; só administradores): Access Token e assinatura secreta do
 *    webhook (cifrados no banco da loja, segredos.js), Pix e/ou cartão, prazo para pagar e o que fazer quando vence
 *    ("entrega": o pedido segue e o cliente paga na entrega/retirada; "cancelar": o pedido é cancelado).
 *  - No site, a forma "online" aparece no checkout quando está ligado (GET /api/pagar/info). O pedido é registrado como
 *    sempre e a página de acompanhamento mostra "Pagar agora": Pix com QR e copia-e-cola (POST /v1/payments) ou
 *    cartão pelo Checkout Pro (POST /checkout/preferences, o cliente vai à página do Mercado Pago e volta pelo /p/).
 *  - Webhook POST /api/pagamentos/mp/webhook (no endereço da loja): confere o x-signature com a assinatura secreta,
 *    busca o pagamento na API com o token da loja (é ela que dá a palavra final), confere o valor com o total do
 *    pedido e marca dados.pago + dados.pagamentoOnline; cada pagamento fica registrado em pagamentos_online.
 *  - vence(): chamado a cada 25 s (loja.ping); pedidos online não pagos no prazo passam a "pagar na entrega" ou são
 *    cancelados (pela mesma alteraPedido da gestão: o cliente vê, o aviso no celular e no WhatsApp saem).
 *
 * Variável: MP_API_URL (testes: API simulada). Rotas públicas com limite por IP; o token do pedido é o do link.
 */
const MP = require('./mercadopago.js');
const cofre = require('./segredos.js');

const FINAIS = new Set(['concluido', 'cancelado']);
const PADRAO = { ativo: false, token: null, segredo: null, pix: true, cartao: true, prazoMin: 20, aoVencer: 'entrega' };
const TOKEN_PEDIDO = /^[A-Za-z0-9]{16,40}$/;

module.exports = function criaPagamentos(ctx) {
  const { pool, um, todos, transacao, erro, json, lerCorpo, ipDe, limite, txt, exigeSessao, exigeAdmin, lerConfig, gravaConfig, linhaParaPedido, dadosDoPedido, publica } = ctx;
  const C = cofre(ctx.segredo, 'mercadopago-loja');
  const rotulo = () => '[' + ((ctx.empresa && ctx.empresa.slug) || 'loja') + '] pagamento online:';
  const site = () => String((ctx.siteUrl && ctx.siteUrl()) || '').replace(/\/+$/, '');

  let pronto = null;
  function prepara() {
    if (!pronto) {
      pronto = pool.query(`CREATE TABLE IF NOT EXISTS pagamentos_online (
          id BIGSERIAL PRIMARY KEY,
          pedido_id BIGINT,
          pedido_token TEXT NOT NULL,
          mp_id TEXT NOT NULL UNIQUE,
          status TEXT NOT NULL,
          detalhe TEXT NOT NULL DEFAULT '',
          metodo TEXT NOT NULL DEFAULT '',
          valor NUMERIC(12,2) NOT NULL DEFAULT 0,
          confere BOOLEAN NOT NULL DEFAULT FALSE,
          dados JSONB NOT NULL DEFAULT '{}'::jsonb,
          criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
          atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS pagamentos_online_pedido ON pagamentos_online (pedido_token);`).catch((e) => { pronto = null; throw e; });
    }
    return pronto;
  }

  /* ---------- configuração ---------- */
  async function config() { return Object.assign({}, PADRAO, (await lerConfig('mercadoPago', null)) || {}); }
  async function credenciais() {
    const c = await config();
    if (!c.ativo || !c.token) return null;
    const token = C.abre(c.token);
    if (!token) return null;
    return { token, segredo: c.segredo ? C.abre(c.segredo) || '' : '', api: MP.api(), c };
  }
  const visaoConfig = (c) => ({
    ativo: !!c.ativo, temToken: !!c.token, temSegredo: !!c.segredo, tokenLegivel: !c.token || C.abre(c.token) != null,
    teste: !!(c.token && /^TEST-/.test(C.abre(c.token) || '')), pix: c.pix !== false, cartao: c.cartao !== false,
    prazoMin: c.prazoMin, aoVencer: c.aoVencer, webhook: site() + '/api/pagamentos/mp/webhook',
    atualizadoEm: c.atualizadoEm || null, atualizadoPor: c.atualizadoPor || null
  });
  async function gravaAjustes(b, s) {
    const c = await config();
    if (b.token) {
      const t = String(b.token).trim();
      if (!MP.TOKEN.test(t)) throw erro(400, 'Esse não parece um Access Token do Mercado Pago (começa com APP_USR- ou TEST-).');
      c.token = C.fecha(t);
    }
    if (b.segredo !== undefined) c.segredo = b.segredo ? C.fecha(String(b.segredo).trim().slice(0, 200)) : null;
    if (b.pix !== undefined) c.pix = !!b.pix;
    if (b.cartao !== undefined) c.cartao = !!b.cartao;
    if (b.prazoMin !== undefined) c.prazoMin = Math.max(5, Math.min(180, Math.round(+b.prazoMin) || PADRAO.prazoMin));
    if (b.aoVencer !== undefined) c.aoVencer = b.aoVencer === 'cancelar' ? 'cancelar' : 'entrega';
    if (b.ativo !== undefined) c.ativo = !!b.ativo;
    if (c.ativo && !c.token) throw erro(400, 'Cole o Access Token da conta Mercado Pago da loja para ligar.');
    if (c.ativo && !c.pix && !c.cartao) throw erro(400, 'Deixe pelo menos Pix ou cartão.');
    c.atualizadoEm = new Date().toISOString(); c.atualizadoPor = s.nome;
    await gravaConfig('mercadoPago', c);
    return c;
  }

  /* ---------- o pedido ---------- */
  const ehOnline = (p) => !!(p && p.pagamento && p.pagamento.forma === 'online');
  const venceEm = (p, c) => new Date(Date.parse(p.criadoEm) + (c.prazoMin || PADRAO.prazoMin) * 60e3).toISOString();
  // o que o acompanhamento público mostra (entra no visaoPublica do loja.js; nunca o QR, que é grande)
  function visao(p) {
    if (!ehOnline(p)) return undefined;
    const po = p.pagamentoOnline || {};
    return { estado: p.pago ? 'pago' : po.estado || 'aguardando', pago: !!p.pago, metodo: po.metodo || '', venceEm: po.venceEm || null };
  }
  async function pedidoDoToken(token) {
    if (!TOKEN_PEDIDO.test(String(token || ''))) throw erro(400, 'pedido inválido');
    const l = await um('SELECT * FROM pedidos WHERE token = $1', [String(token)]);
    if (!l) throw erro(404, 'pedido não encontrado');
    return linhaParaPedido(l);
  }
  // muda só o pagamento do pedido, com a linha travada; avisa o painel e o cliente
  async function mudaPedido(token, fn) {
    const salvo = await transacao(async (cx) => {
      const l = (await cx.query('SELECT * FROM pedidos WHERE token = $1 FOR UPDATE', [token])).rows[0];
      if (!l) return null;
      const ped = linhaParaPedido(l);
      if (fn(ped) === false) return null;
      ped.atualizadoEm = new Date().toISOString();
      return linhaParaPedido((await cx.query('UPDATE pedidos SET atualizado_em = $1, dados = $2::jsonb WHERE id = $3 RETURNING *', [ped.atualizadoEm, dadosDoPedido(ped), ped.id])).rows[0]);
    });
    if (salvo) publica(salvo.id, 'atualizado');
    return salvo;
  }
  async function estadoPublico(p, c) {
    const po = p.pagamentoOnline || {};
    const disponivel = !!(c && c.ativo && c.token) && ehOnline(p) && !p.pago && !FINAIS.has(p.status) && po.estado !== 'vencido';
    return {
      codigo: p.codigo, total: p.total, online: ehOnline(p), pago: !!p.pago, estado: p.pago ? 'pago' : po.estado || 'aguardando', metodo: po.metodo || '',
      venceEm: po.venceEm || (c ? venceEm(p, c) : null), disponivel, pix: !!(c && c.pix !== false), cartao: !!(c && c.cartao !== false),
      qr: disponivel && po.pix && Date.parse(po.pix.expira || 0) > Date.now() ? { copia: po.pix.copia, imagem: po.pix.imagem || null, expira: po.pix.expira, ticket: po.pix.ticket || null } : null,
      motivo: po.motivo || ''
    };
  }
  async function emailDoPagador(p) {
    if (p.contaId) { const c = await um('SELECT email FROM contas WHERE id = $1', [p.contaId]).catch(() => null); if (c && c.email) return c.email; }
    let host = 'localhost';
    try { host = new URL(site() || 'http://localhost').hostname; } catch (e) { /* fica localhost */ }
    return 'pedido-' + String(p.codigo || '').replace(/[^A-Za-z0-9]/g, '').toLowerCase() + '@' + (host.includes('.') ? host : host + '.local');
  }
  const descricao = (p) => ('Pedido ' + p.codigo + ' · ' + ((ctx.nomeLoja && ctx.nomeLoja()) || 'loja')).slice(0, 250);
  const nomeCliente = (p) => String((p.cliente && p.cliente.nome) || '').trim();

  async function pixDo(p, cr) {
    const po = p.pagamentoOnline || {};
    if (po.pix && Date.parse(po.pix.expira || 0) > Date.now() + 60e3) return po.pix; // o mesmo QR enquanto vale
    const vence = venceEm(p, cr.c);
    const expira = new Date(Math.max(Date.parse(vence), Date.now() + 5 * 60e3)).toISOString();
    const nome = nomeCliente(p).split(/\s+/);
    const r = await MP.chama(cr, 'POST', '/v1/payments', {
      transaction_amount: +p.total, description: descricao(p), payment_method_id: 'pix',
      payer: { email: await emailDoPagador(p), first_name: nome[0] || 'Cliente', last_name: nome.slice(1).join(' ') || undefined },
      external_reference: 'pedido:' + p.token, notification_url: site() + '/api/pagamentos/mp/webhook', date_of_expiration: expira
    }, 'pix-' + p.token + '-' + Date.parse(expira));
    const td = (r.point_of_interaction && r.point_of_interaction.transaction_data) || {};
    if (!td.qr_code) throw erro(502, 'O Mercado Pago não devolveu o Pix. Tente de novo ou pague na entrega.');
    return { id: String(r.id || ''), copia: td.qr_code, imagem: td.qr_code_base64 ? 'data:image/png;base64,' + td.qr_code_base64 : null, ticket: td.ticket_url || null, expira };
  }
  async function linkCartao(p, cr) {
    const po = p.pagamentoOnline || {};
    if (po.cartao && po.cartao.link) return po.cartao;
    const volta = site() + '/p/' + p.token;
    const pref = await MP.chama(cr, 'POST', '/checkout/preferences', {
      items: [{ id: 'pedido-' + p.id, title: descricao(p), quantity: 1, currency_id: 'BRL', unit_price: +p.total }],
      payer: { name: nomeCliente(p) || undefined },
      external_reference: 'pedido:' + p.token, notification_url: site() + '/api/pagamentos/mp/webhook',
      back_urls: { success: volta, pending: volta, failure: volta }, auto_return: 'approved',
      expires: true, expiration_date_to: new Date(Math.max(Date.parse(venceEm(p, cr.c)), Date.now() + 5 * 60e3)).toISOString(),
      payment_methods: { excluded_payment_types: [{ id: 'ticket' }], installments: 1 },
      statement_descriptor: String((ctx.nomeLoja && ctx.nomeLoja()) || '').replace(/[^A-Za-z0-9 ]/g, '').slice(0, 13) || undefined
    }, 'cartao-' + p.token);
    const link = pref.init_point || pref.sandbox_init_point;
    if (!link) throw erro(502, 'O Mercado Pago não devolveu o link do cartão.');
    return { pref: String(pref.id || ''), link };
  }

  /* ---------- o aviso do Mercado Pago ---------- */
  async function registra(pg) {
    await prepara();
    const m = String(pg.external_reference || '').match(/^pedido:([A-Za-z0-9]{16,40})$/);
    if (!m) return { ignorado: 'não é pedido' };
    const token = m[1];
    const mpId = String(pg.id), valor = Math.round(+pg.transaction_amount * 100) / 100, status = String(pg.status || '');
    const metodo = pg.payment_type_id === 'bank_transfer' || pg.payment_method_id === 'pix' ? 'pix' : /card/.test(pg.payment_type_id || '') ? 'cartao' : String(pg.payment_method_id || pg.payment_type_id || '');
    const ped0 = await um('SELECT id, total FROM pedidos WHERE token = $1', [token]);
    const confere = !!ped0 && Math.abs(valor - +ped0.total) < 0.01;
    await pool.query(`INSERT INTO pagamentos_online (pedido_id, pedido_token, mp_id, status, detalhe, metodo, valor, confere, dados) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
      ON CONFLICT (mp_id) DO UPDATE SET status = excluded.status, detalhe = excluded.detalhe, metodo = excluded.metodo, valor = excluded.valor, confere = excluded.confere, dados = excluded.dados, atualizado_em = now()`,
    [ped0 ? ped0.id : null, token, mpId, status, String(pg.status_detail || '').slice(0, 120), metodo, valor, confere, JSON.stringify({ aprovadoEm: pg.date_approved || null, criadoEm: pg.date_created || null, pagador: pg.payer && pg.payer.email ? String(pg.payer.email).replace(/^(.).*(@.*)$/, '$1***$2') : null })]);
    if (!ped0) { console.error(rotulo(), 'pagamento', mpId, 'de um pedido que não existe aqui'); return { ignorado: 'pedido não encontrado' }; }
    let resultado = status;
    await mudaPedido(token, (ped) => {
      const po = Object.assign({}, ped.pagamentoOnline || {});
      if (status === 'approved') {
        if (!confere) {
          po.estado = ped.pago ? po.estado : 'divergente';
          po.alerta = 'Pagamento de ' + valor.toFixed(2).replace('.', ',') + ' (Mercado Pago ' + mpId + ') não bate com o total do pedido: confira no Mercado Pago antes de dar como pago.';
          resultado = 'divergente';
          console.error(rotulo(), 'pedido', ped.codigo, 'valor diferente:', valor, '≠', ped.total);
        } else {
          if (ped.pago && po.mpId === mpId) return false; // aviso repetido
          ped.pago = true;
          Object.assign(po, { estado: 'pago', metodo, mpId, valor, pagoEm: pg.date_approved || new Date().toISOString(), alerta: ped.status === 'cancelado' ? 'Pago depois de cancelado: devolva o valor pelo Mercado Pago.' : po.alerta || '' });
          if (!po.alerta) delete po.alerta;
          console.log(new Date().toISOString(), rotulo(), 'pedido', ped.codigo, 'pago (' + metodo + ')');
        }
      } else if (status === 'refunded' || status === 'charged_back') {
        if (po.mpId !== mpId) return false;
        ped.pago = false;
        Object.assign(po, { estado: 'estornado', alerta: status === 'charged_back' ? 'O cliente contestou o pagamento no cartão (chargeback).' : 'Pagamento devolvido pelo Mercado Pago.' });
      } else if (status === 'rejected' || status === 'cancelled') {
        if (ped.pago) return false;
        Object.assign(po, { estado: status === 'rejected' ? 'recusado' : po.estado || 'aguardando', motivo: String(pg.status_detail || '').slice(0, 80) });
      } else {
        if (ped.pago || po.estado === 'vencido') return false;
        po.estado = 'aguardando';
      }
      ped.pagamentoOnline = po;
    });
    return { ok: true, resultado };
  }
  async function webhook(req, res, url) {
    let corpo = {};
    try { corpo = await lerCorpo(req, 64 * 1024); } catch (e) { /* às vezes vem sem corpo */ }
    const { dataId, tipo } = MP.avisoDe(url, corpo);
    const cr = await credenciais();
    if (!cr) return json(res, 200, { ignorado: 'pagamento online desligado' });
    if (cr.segredo && !MP.confereAssinatura(cr.segredo, req.headers, dataId)) { console.error(rotulo(), 'webhook com assinatura inválida'); return json(res, 401, { erro: 'assinatura inválida' }); }
    if (!/payment/.test(tipo) || !/^\d{1,30}$/.test(dataId)) return json(res, 200, { ignorado: tipo || 'sem tipo' });
    const pg = await MP.chama(cr, 'GET', '/v1/payments/' + dataId);
    return json(res, 200, await registra(pg));
  }

  /* ---------- prazo ---------- */
  let ultimoVence = 0;
  async function vence(forca) {
    if (!forca && Date.now() - ultimoVence < 30e3) return 0;
    ultimoVence = Date.now();
    const c = await config();
    if (!c.ativo) return 0;
    const ls = await todos(`SELECT token FROM pedidos WHERE status NOT IN ('concluido', 'cancelado') AND NOT demo
        AND dados->'pagamento'->>'forma' = 'online' AND COALESCE((dados->>'pago')::boolean, false) = false
        AND COALESCE(dados->'pagamentoOnline'->>'estado', '') NOT IN ('vencido', 'divergente')
        AND criado_em < now() - make_interval(mins => $1) AND criado_em > now() - interval '2 days' LIMIT 50`, [c.prazoMin]);
    let n = 0;
    for (const { token } of ls) {
      const salvo = await mudaPedido(token, (ped) => {
        if (ped.pago || FINAIS.has(ped.status)) return false;
        ped.pagamentoOnline = Object.assign({}, ped.pagamentoOnline || {}, { estado: 'vencido', vencidoEm: new Date().toISOString(), aoVencer: c.aoVencer });
      }).catch((e) => { console.error(rotulo(), e.message); return null; });
      if (!salvo) continue;
      n++;
      if (c.aoVencer === 'cancelar') {
        await ctx.alteraPedido(salvo.id, { status: 'cancelado', motivo: 'o pagamento online não foi confirmado a tempo' }, { nome: 'Pagamento online' }, (p) => { if (p.pago || FINAIS.has(p.status)) throw erro(409, 'já resolvido'); }).catch(() => {});
      }
      console.log(new Date().toISOString(), rotulo(), 'pedido', salvo.codigo, 'sem pagamento no prazo →', c.aoVencer === 'cancelar' ? 'cancelado' : 'pagar na entrega');
    }
    return n;
  }

  /* ---------- rotas ---------- */
  async function rota(req, res, url) {
    const p = url.pathname, m = req.method;
    if (p === '/api/pagamentos/mp/webhook' && m === 'POST') return webhook(req, res, url);
    if (p === '/api/pagar/info' && m === 'GET') {
      const c = await config();
      const on = !!(c.ativo && c.token);
      return json(res, 200, { online: on, pix: on && c.pix !== false, cartao: on && c.cartao !== false, prazoMin: on ? c.prazoMin : null });
    }
    const mt = p.match(/^\/api\/pagar\/([A-Za-z0-9]{16,40})(?:\/(pix|cartao))?$/);
    if (mt) {
      if (!(await limite('pagar:' + ipDe(req), m === 'GET' ? 240 : 30, 600))) throw erro(429, 'Muitas tentativas. Espere alguns minutos.');
      const ped = await pedidoDoToken(mt[1]);
      const cr = await credenciais();
      if (m === 'GET' && !mt[2]) return json(res, 200, await estadoPublico(ped, cr && cr.c));
      if (m !== 'POST' || !mt[2]) throw erro(405, 'método não aceito');
      await lerCorpo(req, 1024).catch(() => ({}));
      if (!cr) throw erro(409, 'O pagamento online está desligado agora. Pague na entrega ou na retirada.');
      const est = await estadoPublico(ped, cr.c);
      if (!est.online) throw erro(409, 'Este pedido é pago na entrega.');
      if (est.pago) return json(res, 200, est);
      if (!est.disponivel) throw erro(409, est.estado === 'vencido' ? 'O prazo para pagar pelo site acabou: pague na entrega ou na retirada.' : 'Este pedido não aceita mais pagamento online.');
      if (mt[2] === 'pix') {
        if (!cr.c.pix) throw erro(409, 'Esta loja não recebe Pix pelo site.');
        const pix = await pixDo(ped, cr).catch((e) => { console.error(rotulo(), 'Pix do pedido', ped.codigo, e.message); throw e.status ? e : erro(502, 'Não deu para gerar o Pix agora. Tente de novo em instantes.'); });
        const salvo = await mudaPedido(ped.token, (x) => { x.pagamentoOnline = Object.assign({}, x.pagamentoOnline || {}, { estado: (x.pagamentoOnline || {}).estado === 'recusado' ? 'aguardando' : (x.pagamentoOnline || {}).estado || 'aguardando', pix, venceEm: venceEm(x, cr.c) }); });
        return json(res, 200, await estadoPublico(salvo || ped, cr.c));
      }
      if (!cr.c.cartao) throw erro(409, 'Esta loja não recebe cartão pelo site.');
      const cartao = await linkCartao(ped, cr).catch((e) => { console.error(rotulo(), 'cartão do pedido', ped.codigo, e.message); throw e.status ? e : erro(502, 'Não deu para abrir o pagamento com cartão agora. Tente de novo em instantes.'); });
      await mudaPedido(ped.token, (x) => { x.pagamentoOnline = Object.assign({}, x.pagamentoOnline || {}, { estado: (x.pagamentoOnline || {}).estado || 'aguardando', cartao, venceEm: venceEm(x, cr.c) }); });
      return json(res, 200, { link: cartao.link });
    }
    if (p === '/api/ajustes/pagamentos' && (m === 'GET' || m === 'PATCH')) {
      if (m === 'PATCH') { const s = await exigeAdmin(req); const b = await lerCorpo(req, 4096); return json(res, 200, visaoConfig(await gravaAjustes(b, s))); }
      await exigeSessao(req);
      return json(res, 200, visaoConfig(await config()));
    }
    // confere o token na API (quem é a conta): para a loja saber que colou o token certo
    if (p === '/api/ajustes/pagamentos/testar' && m === 'POST') {
      await exigeAdmin(req);
      const c = await config();
      const token = c.token ? C.abre(c.token) : null;
      if (!token) throw erro(400, 'Cole o Access Token primeiro.');
      try {
        const eu = await MP.chama({ token, api: MP.api() }, 'GET', '/users/me');
        return json(res, 200, { ok: true, conta: { id: eu.id || null, apelido: eu.nickname || '', email: eu.email ? String(eu.email).replace(/^(.{2}).*(@.*)$/, '$1***$2') : '' }, teste: /^TEST-/.test(token) });
      } catch (e) { return json(res, 200, { ok: false, erro: e.message }); }
    }
    // confere o prazo agora (sem esperar a rodada de 30 s): suporte e testes
    if (p === '/api/ajustes/pagamentos/vencer' && m === 'POST') { await exigeAdmin(req); return json(res, 200, { vencidos: await vence(true) }); }
    if (p === '/api/pagamentos' && m === 'GET') { // últimos pagamentos recebidos (gestão)
      await exigeSessao(req);
      await prepara();
      return json(res, 200, { pagamentos: await todos('SELECT pedido_id AS "pedidoId", mp_id AS "mpId", status, detalhe, metodo, valor, confere, criado_em AS "criadoEm", atualizado_em AS "atualizadoEm" FROM pagamentos_online ORDER BY id DESC LIMIT 100') });
    }
    throw erro(404, 'rota não encontrada');
  }

  return { rota, visao, vence, registra, prepara, ehOnline };
};
