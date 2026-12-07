'use strict';
/*
 * Mercado Pago: o que a cobrança do SaaS (saas.js, faturas das empresas) e o pagamento online das lojas (pagamentos.js,
 * pedidos pagos na conta do próprio lojista) usam do mesmo jeito. Sem dependências: fetch e node:crypto.
 *
 *  - api(): endereço da API. MP_API_URL troca (testes apontam para uma API simulada); padrão https://api.mercadopago.com
 *  - chama(cfg, metodo, caminho, corpo, idempotencia): { token, api } → JSON; erro com a mensagem do Mercado Pago
 *  - avisoDe(url, corpo): o id do recurso (data.id) e o tipo do aviso, venham pela URL ou pelo corpo
 *  - confereAssinatura(segredo, cabecalhos, dataId): x-signature "ts=...,v1=..." = HMAC-SHA256 do manifesto
 *    "id:<data.id em minúsculas>;request-id:<x-request-id>;ts:<ts>;" com a assinatura secreta do webhook (tempo constante)
 *  - TOKEN: forma de um Access Token (APP_USR-... de produção, TEST-... de teste)
 */
const crypto = require('crypto');

const API_PADRAO = 'https://api.mercadopago.com';
const TOKEN = /^(APP_USR|TEST)-[\w-]{20,200}$/;
const api = () => String(process.env.MP_API_URL || API_PADRAO).replace(/\/+$/, '');

async function chama(cfg, met, caminho, corpo, idem) {
  const r = await fetch(cfg.api + caminho, { method: met, headers: Object.assign({ Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' }, idem ? { 'X-Idempotency-Key': idem } : {}), body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('Mercado Pago ' + r.status + ': ' + (j.message || j.error || 'erro')); e.mpStatus = r.status; throw e; }
  return j;
}

function avisoDe(url, corpo) {
  corpo = corpo || {};
  return {
    dataId: String(url.searchParams.get('data.id') || (corpo.data && corpo.data.id) || url.searchParams.get('id') || ''),
    tipo: String(url.searchParams.get('type') || corpo.type || url.searchParams.get('topic') || '')
  };
}

function confereAssinatura(segredo, cabecalhos, dataId) {
  const sig = String(cabecalhos['x-signature'] || ''), reqId = String(cabecalhos['x-request-id'] || '');
  const ts = (sig.match(/ts=([^,]+)/) || [])[1], v1 = (sig.match(/v1=([a-f0-9]+)/) || [])[1];
  const manifesto = 'id:' + String(dataId).toLowerCase() + ';request-id:' + reqId + ';ts:' + ts + ';';
  const esperado = crypto.createHmac('sha256', String(segredo)).update(manifesto).digest('hex');
  return !!(ts && v1 && v1.length === esperado.length && crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(esperado)));
}

// para os testes (API simulada): monta o x-signature que o Mercado Pago mandaria
function assina(segredo, dataId, reqId, ts) {
  ts = ts || String(Date.now());
  const v1 = crypto.createHmac('sha256', String(segredo)).update('id:' + String(dataId).toLowerCase() + ';request-id:' + reqId + ';ts:' + ts + ';').digest('hex');
  return 'ts=' + ts + ',v1=' + v1;
}

module.exports = { api, chama, avisoDe, confereAssinatura, assina, TOKEN, API_PADRAO };
