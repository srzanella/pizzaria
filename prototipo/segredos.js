'use strict';
/*
 * Cofre dos segredos que a loja guarda no banco dela (token do Mercado Pago, token e App Secret do WhatsApp):
 * AES-256-GCM com uma chave tirada da CHAVE_SEGREDOS do servidor e de um rótulo por uso. O texto cifrado é
 * "v1.<iv>.<tag>.<dados>" (base64url). Sem a mesma CHAVE_SEGREDOS, abre() devolve null e a gestão pede o segredo de
 * novo (como a senha do email).
 */
const crypto = require('crypto');
const b64u = (b) => Buffer.from(b).toString('base64url');

module.exports = function cofre(segredo, rotulo) {
  const CHAVE = crypto.createHash('sha256').update('pp-segredos:' + (rotulo || '') + ':' + String(segredo || process.env.CHAVE_SEGREDOS || process.env.DATABASE_URL || 'pizzaria')).digest();
  function fecha(texto) {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', CHAVE, iv);
    const d = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
    return ['v1', b64u(iv), b64u(c.getAuthTag()), b64u(d)].join('.');
  }
  function abre(s) {
    if (typeof s !== 'string' || !s.startsWith('v1.')) return null;
    try {
      const [, iv, tag, d] = s.split('.').map((x, i) => (i ? Buffer.from(x, 'base64url') : x));
      const c = crypto.createDecipheriv('aes-256-gcm', CHAVE, iv);
      c.setAuthTag(tag);
      return Buffer.concat([c.update(d), c.final()]).toString('utf8');
    } catch (e) { return null; }
  }
  return { fecha, abre };
};
