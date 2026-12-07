'use strict';
/*
 * Aviso no celular do acompanhamento do pedido (Web Push), sem dependências: só node:crypto e node:https.
 *
 *  - Chaves VAPID (RFC 8292, JWT ES256): um par por empresa, gerado na primeira vez e guardado no banco DELA (tabela
 *    config, chave "pushVapid"; a parte privada cifrada com a chave de segredos do servidor, como a senha do email).
 *    Ficam junto das inscrições: backup, restauração e mudança de servidor da empresa levam as duas coisas juntas, e
 *    várias instâncias do servidor usam o mesmo par (a primeira que precisar cria; as outras leem).
 *  - Mensagem cifrada com aes128gcm (RFC 8291 + RFC 8188). Conteúdo mínimo: "Pedido #X saiu para entrega", o nome da
 *    loja e o link do acompanhamento (o serviço de push do navegador não consegue ler nada disso).
 *  - Inscrição por pedido (tabela push_inscricoes, criada aqui: migração aditiva). Cada mudança de etapa manda um aviso
 *    para cada inscrição daquele pedido, uma vez por etapa (a marcação é atômica no banco: vale com várias instâncias);
 *    no fim do pedido (concluído ou cancelado) as inscrições dele são apagadas, e a que o serviço de push devolve com
 *    404/410 (o aparelho desistiu do aviso) também.
 *  - O envio é assíncrono: nunca atrasa nem derruba a mudança de status (erro vai só para o log).
 *
 * Rotas (no host da empresa): GET /sw.js (service worker, escopo /), GET /api/push/chave, POST /api/push/inscrever,
 * POST /api/push/sair.   Variável opcional: PUSH_CONTATO (o "sub" do VAPID, ex.: mailto:suporte@produto.com.br;
 * padrão: o endereço https da empresa).
 *
 * Teste da criptografia contra o exemplo da RFC 8291 (seção 5) e do JWT: node push.js --teste
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');

const FINAIS = new Set(['concluido', 'cancelado']);
const MAX_POR_PEDIDO = 8; // aparelhos avisados por pedido
const TTL = 3600; // aviso parado no serviço de push por mais de 1 hora já não interessa
// só os serviços de push dos navegadores: uma inscrição inventada não vira um jeito de fazer o servidor chamar
// endereços internos (Chrome/Edge novo/Opera/Samsung: FCM; Firefox: Mozilla; Safari: Apple; Edge antigo: WNS)
const HOSTS_PUSH = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];

const b64u = (b) => Buffer.from(b).toString('base64url');
const de64u = (s) => Buffer.from(String(s == null ? '' : s), 'base64url');
const hmac = (chave, ...partes) => { const h = crypto.createHmac('sha256', chave); for (const p of partes) h.update(p); return h.digest(); };
const UM = Buffer.from([1]);

/* ---------------- RFC 8291: mensagem cifrada para uma inscrição (aes128gcm, um registro só) ---------------- */
// chaves de conteúdo a partir do segredo ECDH (seção 3.4 da RFC 8291 e seção 2.2 da RFC 8188)
function derivaChaves(segredoEcdh, authSecret, uaPublic, asPublic, salt) {
  const ikm = hmac(hmac(authSecret, segredoEcdh), 'WebPush: info\0', uaPublic, asPublic, UM);
  const prk = hmac(salt, ikm);
  return { cek: hmac(prk, 'Content-Encoding: aes128gcm\0', UM).subarray(0, 16), nonce: hmac(prk, 'Content-Encoding: nonce\0', UM).subarray(0, 12) };
}
// t: só para teste ({ asPrivate, salt }): reproduz o exemplo da RFC. No uso normal, chave efêmera e sal aleatórios.
function cifra(mensagem, uaPublic, authSecret, t) {
  const ecdh = crypto.createECDH('prime256v1');
  if (t && t.asPrivate) ecdh.setPrivateKey(t.asPrivate); else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey(); // 65 bytes, sem compressão
  const salt = (t && t.salt) || crypto.randomBytes(16);
  const { cek, nonce } = derivaChaves(ecdh.computeSecret(uaPublic), authSecret, uaPublic, asPublic, salt);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const corpo = Buffer.concat([c.update(Buffer.concat([Buffer.from(mensagem), Buffer.from([2])])), c.final(), c.getAuthTag()]); // 0x02 = último registro
  const cab = Buffer.alloc(21);
  salt.copy(cab, 0);
  cab.writeUInt32BE(4096, 16); // rs
  cab[20] = asPublic.length;   // idlen; keyid = a chave pública efêmera
  return Buffer.concat([cab, asPublic, corpo]);
}
// o caminho de volta (o que o navegador faz): usado no teste
function decifra(corpo, uaPrivate, authSecret) {
  const salt = corpo.subarray(0, 16), n = corpo[20], asPublic = corpo.subarray(21, 21 + n), dados = corpo.subarray(21 + n);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(uaPrivate);
  const { cek, nonce } = derivaChaves(ecdh.computeSecret(asPublic), authSecret, ecdh.getPublicKey(), asPublic, salt);
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(dados.subarray(dados.length - 16));
  const claro = Buffer.concat([d.update(dados.subarray(0, dados.length - 16)), d.final()]);
  let i = claro.length - 1;
  while (i >= 0 && claro[i] === 0) i--; // enchimento
  if (claro[i] !== 2) throw new Error('registro sem o delimitador final');
  return claro.subarray(0, i);
}

/* ---------------- RFC 8292: VAPID (JWT ES256 assinado com a chave da empresa) ---------------- */
function jwtVapid(aud, sub, chavePrivada, exp) {
  const cab = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const corpo = b64u(JSON.stringify({ aud, exp, sub }));
  const ass = crypto.sign('sha256', Buffer.from(cab + '.' + corpo), { key: chavePrivada, dsaEncoding: 'ieee-p1363' }); // r||s, 64 bytes
  return cab + '.' + corpo + '.' + b64u(ass);
}
function chavesNovas() {
  const jwk = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
  return { jwk, pub: b64u(Buffer.concat([Buffer.from([4]), de64u(jwk.x), de64u(jwk.y)])) };
}

/* ---------------- envio HTTP para o serviço de push ---------------- */
function posta(endpoint, cabecalhos, corpo) {
  return new Promise((ok) => {
    const u = new URL(endpoint);
    const req = https.request({ method: 'POST', hostname: u.hostname, port: u.port || 443, path: u.pathname + u.search, headers: Object.assign({ 'Content-Length': corpo.length }, cabecalhos), timeout: 10000 }, (res) => {
      let texto = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { if (texto.length < 2000) texto += d; });
      res.on('end', () => ok({ status: res.statusCode, texto }));
      res.on('error', (e) => ok({ status: res.statusCode || 0, erro: e.message }));
    });
    req.on('timeout', () => req.destroy(new Error('sem resposta em 10 s')));
    req.on('error', (e) => ok({ status: 0, erro: e.message }));
    req.end(corpo);
  });
}
function endpointValido(s) {
  let u;
  try { u = new URL(String(s || '')); } catch (e) { return null; }
  if (String(s).length > 1000 || u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  return HOSTS_PUSH.some((r) => r.test(u.hostname)) ? u.toString() : null;
}

module.exports = function criaPush(ctx) {
  const { pool, um, todos, erro, json, lerCorpo, limite, ipDe } = ctx;
  const rotulo = () => '[' + ((ctx.empresa && ctx.empresa.slug) || 'loja') + '] aviso no celular:';
  const nomeLoja = () => { try { return String((ctx.nomeLoja && ctx.nomeLoja()) || '').trim(); } catch (e) { return ''; } };
  const lanche = () => { try { return ((ctx.dadosSite && ctx.dadosSite().tipo) || (ctx.empresa && ctx.empresa.tipo)) === 'hamburgueria'; } catch (e) { return false; } };
  const restaurante = () => { try { return ((ctx.dadosSite && ctx.dadosSite().tipo) || (ctx.empresa && ctx.empresa.tipo)) === 'restaurante'; } catch (e) { return false; } };

  /* ---------- tabela das inscrições (migração aditiva, com trava: instâncias subindo juntas não brigam) ---------- */
  let tabela = null;
  function prepara() {
    if (!tabela) {
      tabela = (async () => {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          await c.query('SELECT pg_advisory_xact_lock(727101)');
          await c.query(`CREATE TABLE IF NOT EXISTS push_inscricoes (
            id BIGSERIAL PRIMARY KEY,
            pedido_id BIGINT NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
            endpoint TEXT NOT NULL,
            p256dh TEXT NOT NULL,
            auth TEXT NOT NULL,
            ultimo_status TEXT,
            criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
            enviado_em TIMESTAMPTZ,
            UNIQUE (pedido_id, endpoint)
          )`);
          await c.query('COMMIT');
        } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
      })();
      tabela.catch(() => { tabela = null; }); // banco fora: tenta de novo na próxima vez
    }
    return tabela;
  }

  /* ---------- chaves VAPID da empresa (no banco dela, a privada cifrada) ---------- */
  const CHAVE = crypto.createHash('sha256').update('pp-push:' + (ctx.segredo || process.env.CHAVE_SEGREDOS || process.env.DATABASE_URL || 'pizzaria')).digest();
  function fecha(t) {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', CHAVE, iv);
    const d = Buffer.concat([c.update(String(t), 'utf8'), c.final()]);
    return [iv, c.getAuthTag(), d].map(b64u).join('.');
  }
  function abreTexto(s) {
    try {
      const [iv, tag, d] = String(s).split('.').map(de64u);
      const c = crypto.createDecipheriv('aes-256-gcm', CHAVE, iv);
      c.setAuthTag(tag);
      return Buffer.concat([c.update(d), c.final()]).toString('utf8');
    } catch (e) { return null; }
  }
  const guardavel = (n) => ({ v: 1, pub: n.pub, x: n.jwk.x, y: n.jwk.y, d: fecha(n.jwk.d), criada: new Date().toISOString() });
  function abre(valor) {
    if (!valor || valor.v !== 1) return null;
    const d = abreTexto(valor.d);
    if (!d) return null;
    try {
      const chave = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: valor.x, y: valor.y, d }, format: 'jwk' });
      if (valor.pub !== b64u(Buffer.concat([Buffer.from([4]), de64u(valor.x), de64u(valor.y)]))) return null;
      return { pub: valor.pub, chave };
    } catch (e) { return null; }
  }
  let vapid = null, vapidP = null;
  function chaves() {
    if (vapid) return Promise.resolve(vapid);
    if (!vapidP) {
      vapidP = (async () => {
        const ler = async () => { const l = await um("SELECT valor FROM config WHERE chave = 'pushVapid'"); return l ? l.valor : null; };
        let atual = await ler();
        if (!atual) { // primeira vez: quem chegar primeiro grava; as outras instâncias leem o que ficou
          await pool.query("INSERT INTO config (chave, valor) VALUES ('pushVapid', $1::jsonb) ON CONFLICT (chave) DO NOTHING", [JSON.stringify(guardavel(chavesNovas()))]);
          atual = await ler();
        }
        let v = abre(atual);
        if (!v) { // gravada com outra chave de segredos: gera outra (os avisos já combinados param; os novos funcionam)
          await pool.query("UPDATE config SET valor = $2::jsonb WHERE chave = 'pushVapid' AND valor = $1::jsonb", [JSON.stringify(atual), JSON.stringify(guardavel(chavesNovas()))]);
          v = abre(await ler());
          if (!v) throw new Error('chaves VAPID ilegíveis');
          console.error(rotulo(), 'chaves VAPID refeitas (a chave de segredos do servidor mudou?)');
        }
        vapid = v;
        return v;
      })();
      vapidP.catch(() => {}).then(() => { vapidP = null; });
    }
    return vapidP;
  }
  // o JWT vale 12 h (máximo da RFC: 24 h); reaproveitado por serviço de push até faltar 1 h
  const jwts = new Map();
  function contato() {
    if (process.env.PUSH_CONTATO) return String(process.env.PUSH_CONTATO).trim();
    let s = '';
    try { s = String((ctx.siteUrl && ctx.siteUrl()) || ''); } catch (e) { s = ''; }
    if (/^https:\/\/[^/]+/.test(s)) return s.replace(/\/+$/, '');
    try { return 'https://' + new URL(s).hostname; } catch (e) { return 'https://localhost'; }
  }
  function autorizacao(aud, v) {
    const agora = Math.floor(Date.now() / 1000);
    let j = jwts.get(aud);
    if (!j || j.pub !== v.pub || j.ate - agora < 3600) {
      const exp = agora + 12 * 3600;
      j = { t: jwtVapid(aud, contato(), v.chave, exp), ate: exp, pub: v.pub };
      jwts.set(aud, j);
    }
    return 'vapid t=' + j.t + ', k=' + v.pub;
  }

  /* ---------- a mensagem (mínima) e o envio ---------- */
  function frase(p) {
    return ({
      novo: 'foi recebido', preparo: 'está sendo preparado', forno: lanche() ? 'está na chapa' : restaurante() ? 'está sendo finalizado' : 'está no forno', saiu: 'saiu para entrega',
      pronto: 'está pronto para retirar', concluido: p.modo === 'retirada' ? 'foi retirado. Bom apetite!' : 'chegou. Bom apetite!', cancelado: 'foi cancelado'
    })[p.status] || 'mudou de etapa';
  }
  function mensagem(p) {
    const loja = nomeLoja();
    return JSON.stringify({ t: 'Pedido ' + p.codigo + ' ' + frase(p), b: (loja ? loja + ' · ' : '') + (FINAIS.has(p.status) ? 'toque para ver' : 'toque para acompanhar'), u: '/#acompanhar/' + p.token, tag: 'pp-' + String(p.codigo || '').replace(/[^A-Za-z0-9]/g, ''), st: p.status, em: Date.now() });
  }
  const hostDe = (s) => { try { return new URL(s).hostname; } catch (e) { return '?'; } };
  async function enviaUma(l, texto, v, p) {
    let r;
    try {
      const corpo = cifra(texto, de64u(l.p256dh), de64u(l.auth));
      r = await posta(l.endpoint, {
        Authorization: autorizacao(new URL(l.endpoint).origin, v),
        TTL: String(TTL), Urgency: 'high', Topic: 'pedido' + p.id, // Topic: aviso ainda não entregue é trocado pelo mais novo
        'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm'
      }, corpo);
    } catch (e) { r = { status: 0, erro: e.message }; }
    if (r.status >= 200 && r.status < 300) return true;
    if (r.status === 404 || r.status === 410) { // o aparelho cancelou o aviso (ou a inscrição venceu): sai da lista
      await pool.query('DELETE FROM push_inscricoes WHERE id = $1', [l.id]).catch(() => {});
      return false;
    }
    console.error(rotulo(), 'pedido', p.codigo, '→', hostDe(l.endpoint), r.status ? 'respondeu ' + r.status + (r.texto ? ': ' + r.texto.slice(0, 160).replace(/\s+/g, ' ') : '') : 'falhou: ' + r.erro);
    return false;
  }
  async function enviaPedido(p) {
    await prepara();
    // marca e devolve, numa operação só, as inscrições que ainda não souberam desta etapa
    const linhas = await todos('UPDATE push_inscricoes SET ultimo_status = $2, enviado_em = now() WHERE pedido_id = $1 AND ultimo_status IS DISTINCT FROM $2 RETURNING id, endpoint, p256dh, auth', [p.id, p.status]);
    if (linhas.length) {
      const v = await chaves();
      const texto = mensagem(p);
      await Promise.all(linhas.map((l) => enviaUma(l, texto, v, p)));
    }
    if (FINAIS.has(p.status)) await pool.query('DELETE FROM push_inscricoes WHERE pedido_id = $1', [p.id]);
  }
  // chamado logo depois de cada mudança de pedido (loja.js, alteraPedido): volta na hora, envia depois
  function aoMudar(p) {
    try {
      if (!p || !p.id || !p.status || !p.token) return;
      const ped = { id: p.id, token: p.token, codigo: p.codigo, status: p.status, modo: p.modo };
      setImmediate(() => { enviaPedido(ped).catch((e) => console.error(rotulo(), e.message)); });
    } catch (e) { console.error(rotulo(), e.message); }
  }

  /* ---------- rotas ---------- */
  let cacheSW = null;
  function arquivoSW() {
    for (const f of [ctx.pasta && path.join(ctx.pasta, 'sw.js'), path.join(__dirname, 'src', 'sw.js')]) {
      if (!f) continue;
      try { const st = fs.statSync(f); if (st.isFile()) return { f, st }; } catch (e) { /* não existe */ }
    }
    return null;
  }
  function enviaSW(req, res) {
    const a = arquivoSW();
    if (!a) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    if (!cacheSW || cacheSW.f !== a.f || cacheSW.m !== a.st.mtimeMs) cacheSW = { f: a.f, m: a.st.mtimeMs, buf: fs.readFileSync(a.f) };
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/', 'X-Content-Type-Options': 'nosniff', 'Content-Length': cacheSW.buf.length });
    res.end(req.method === 'HEAD' ? undefined : cacheSW.buf);
  }
  async function pedidoDoToken(token) {
    if (!/^[A-Za-z0-9]{16,40}$/.test(String(token || ''))) throw erro(400, 'pedido inválido');
    const ped = await um('SELECT id, status FROM pedidos WHERE token = $1', [String(token)]);
    if (!ped) throw erro(404, 'pedido não encontrado');
    return ped;
  }
  async function rota(req, res, url) {
    const p = url.pathname, m = req.method;
    if (p === '/sw.js' && (m === 'GET' || m === 'HEAD')) return enviaSW(req, res);
    if (m === 'GET' && p === '/api/push/chave') return json(res, 200, { chave: (await chaves()).pub });
    if (m === 'POST' && (p === '/api/push/inscrever' || p === '/api/push/sair')) {
      if (!(await limite('push:' + ipDe(req), 40, 600))) throw erro(429, 'Muitas tentativas. Espere alguns minutos.');
      const b = await lerCorpo(req, 4096);
      const ped = await pedidoDoToken(b.token);
      await prepara();
      if (p === '/api/push/sair') {
        await pool.query('DELETE FROM push_inscricoes WHERE pedido_id = $1 AND endpoint = $2', [ped.id, String((b.inscricao && b.inscricao.endpoint) || b.endpoint || '')]);
        return json(res, 200, { ok: true });
      }
      if (FINAIS.has(ped.status)) throw erro(409, 'Este pedido já terminou.');
      const ins = b.inscricao || {};
      const endpoint = endpointValido(ins.endpoint);
      if (!endpoint) throw erro(400, 'Este navegador usa um serviço de aviso que não conhecemos.');
      const p256dh = de64u(ins.keys && ins.keys.p256dh), auth = de64u(ins.keys && ins.keys.auth);
      let ok = p256dh.length === 65 && p256dh[0] === 4 && auth.length === 16;
      if (ok) { try { const e = crypto.createECDH('prime256v1'); e.generateKeys(); e.computeSecret(p256dh); } catch (e) { ok = false; } } // ponto fora da curva
      if (!ok) throw erro(400, 'inscrição inválida');
      const n = await um('SELECT COUNT(*) FILTER (WHERE endpoint <> $2) AS outros FROM push_inscricoes WHERE pedido_id = $1', [ped.id, endpoint]);
      if (n.outros >= MAX_POR_PEDIDO) throw erro(429, 'Este pedido já avisa aparelhos demais.');
      // quem se inscreve já está vendo a etapa atual: só as próximas viram aviso
      await pool.query('INSERT INTO push_inscricoes (pedido_id, endpoint, p256dh, auth, ultimo_status) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (pedido_id, endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth',
        [ped.id, endpoint, b64u(p256dh), b64u(auth), ped.status]);
      pool.query("DELETE FROM push_inscricoes WHERE criado_em < now() - interval '3 days'").catch(() => {}); // pedido esquecido aberto
      return json(res, 201, { ok: true });
    }
    throw erro(404, 'rota não encontrada');
  }

  return { rota, aoMudar };
};
module.exports.cifra = cifra;
module.exports.decifra = decifra;
module.exports.jwtVapid = jwtVapid;
module.exports.endpointValido = endpointValido;

/* ---------------- teste: node push.js --teste ---------------- */
function teste() {
  let falhas = 0;
  const confere = (nome, ok) => { console.log((ok ? 'ok    ' : 'FALHOU') + '  ' + nome); if (!ok) falhas++; };
  // RFC 8291, seção 5 (os valores intermediários estão no apêndice A)
  const R = {
    texto: 'When I grow up, I want to be a watermelon',
    asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
    uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
    salt: 'DGv6ra1nlYgDCS1FRnbzlw',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    cek: 'oIhVW04MRdy2XN9CiKLxTg',
    nonce: '4h_95klXJ5E_qnoN',
    corpo: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
  };
  const e = crypto.createECDH('prime256v1');
  e.setPrivateKey(de64u(R.asPrivate));
  confere('RFC 8291: chave pública do servidor de aplicação', b64u(e.getPublicKey()) === R.asPublic);
  const k = derivaChaves(e.computeSecret(de64u(R.uaPublic)), de64u(R.auth), de64u(R.uaPublic), e.getPublicKey(), de64u(R.salt));
  confere('RFC 8291: CEK e NONCE (apêndice A)', b64u(k.cek) === R.cek && b64u(k.nonce) === R.nonce);
  const corpo = cifra(R.texto, de64u(R.uaPublic), de64u(R.auth), { asPrivate: de64u(R.asPrivate), salt: de64u(R.salt) });
  confere('RFC 8291 seção 5: mensagem cifrada idêntica à do exemplo', b64u(corpo) === R.corpo);
  confere('RFC 8291 seção 5: o navegador (chave do exemplo) decifra o texto', decifra(de64u(R.corpo), de64u(R.uaPrivate), de64u(R.auth)).toString() === R.texto);
  // ida e volta com chaves novas, como no uso real
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
  const auth = crypto.randomBytes(16), msg = JSON.stringify({ t: 'Pedido #A1B2 saiu para entrega', b: 'Pizzaria · toque para acompanhar', u: '/#acompanhar/x' });
  const c1 = cifra(msg, ua.getPublicKey(), auth), c2 = cifra(msg, ua.getPublicKey(), auth);
  confere('ida e volta com chaves aleatórias', decifra(c1, ua.getPrivateKey(), auth).toString() === msg);
  confere('cada envio sai diferente (sal e chave efêmera novos)', !c1.equals(c2));
  // JWT do VAPID: confere a assinatura com a chave pública (como o serviço de push faz)
  const n = chavesNovas();
  const priv = crypto.createPrivateKey({ key: n.jwk, format: 'jwk' });
  const pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: n.jwk.x, y: n.jwk.y }, format: 'jwk' });
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const jwt = jwtVapid('https://fcm.googleapis.com', 'mailto:teste@exemplo.com', priv, exp);
  const [h, b, s] = jwt.split('.');
  const cab = JSON.parse(de64u(h)), carga = JSON.parse(de64u(b));
  confere('VAPID: cabeçalho ES256 e carga (aud, exp, sub)', cab.alg === 'ES256' && cab.typ === 'JWT' && carga.aud === 'https://fcm.googleapis.com' && carga.exp === exp && carga.sub === 'mailto:teste@exemplo.com');
  confere('VAPID: assinatura de 64 bytes (r||s) confere com a chave pública', de64u(s).length === 64 && crypto.verify('sha256', Buffer.from(h + '.' + b), { key: pub, dsaEncoding: 'ieee-p1363' }, de64u(s)));
  confere('VAPID: chave pública de 65 bytes (ponto sem compressão)', de64u(n.pub).length === 65 && de64u(n.pub)[0] === 4);
  confere('endereços de push: aceita os dos navegadores', ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://web.push.apple.com/abc', 'https://wns2-by3p.notify.windows.com/w/?token=abc'].every((x) => endpointValido(x)));
  confere('endereços de push: recusa http, endereço interno e porta estranha', !['http://fcm.googleapis.com/x', 'https://169.254.169.254/x', 'https://localhost/x', 'https://fcm.googleapis.com:8443/x', 'https://fcm.googleapis.com.exemplo.com/x', 'https://u:s@fcm.googleapis.com/x'].some((x) => endpointValido(x)));
  console.log(falhas ? falhas + ' falha(s)' : 'tudo certo');
  process.exitCode = falhas ? 1 : 0;
}
if (require.main === module && process.argv.includes('--teste')) teste();
