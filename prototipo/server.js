'use strict';
/*
 * Servidor da frente do SaaS (Node 22+, PostgreSQL). Um só processo atende todas as empresas:
 *  - descobre quem é pelo endereço (Host): admin.DOMINIO → portal gestor; grupo.DOMINIO → painel dos grupos;
 *    empresa.DOMINIO, *.localhost ou um domínio próprio cadastrado → a empresa; outro endereço (localhost, IP da rede)
 *    → a empresa padrão (a Pereira, que já existia antes do SaaS);
 *  - cada empresa tem o próprio banco; a instância dela (loja.js) é criada na primeira visita e fechada quando fica
 *    ociosa (sem visitas nem conexões ao vivo por 20 min);
 *  - o banco de controle (saas.js) guarda empresas, planos, grupos, faturas e operadores;
 *  - avisos ao vivo: um único LISTEN no banco de controle, com a empresa no aviso (vale para várias instâncias deste
 *    servidor atrás de um balanceador);
 *  - empresa suspensa: o site mostra "temporariamente indisponível" e a gestão abre só para leitura.
 *
 * Uso: node server.js   variáveis: PORT (5180), DATABASE_URL (banco da empresa legada e conexão-base: as empresas novas
 *      ganham bancos no mesmo servidor), CONTROLE_URL (padrão: o mesmo servidor, banco "saas"), DOMINIO_BASE
 *      (padrão localhost), PRODUTO_NOME, PORTA_PUBLICA (porta que o navegador usa, para os links locais), PG_POOL,
 *      SITE_URL (endereço da empresa legada), EMPRESA_LEGADA (slug dela, padrão "pereira"), CHAVE_SEGREDOS, DADOS,
 *      PAGINA, PROXY_CONFIAVEL, OPERADOR_SENHA_INICIAL, MP_API_URL e os padrões de email/Google (veja .env.exemplo).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { Pool, Client, types } = require('pg');
const criaLoja = require('./loja.js');
const criaSaas = require('./saas.js');
const criaTemas = require('./temas.js');
const TIPOS = require('./tipos.js'); // pizzaria, hamburgueria e restaurante: página, cardápio e conta de cada um

// .env (só o que ainda não veio do ambiente)
try {
  for (const l of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch (e) { /* sem .env */ }

const PORTA = +process.env.PORT || 5180;
const PORTA_PUBLICA = +process.env.PORTA_PUBLICA || PORTA;
const DIR_DADOS = path.resolve(process.env.DADOS || path.join(__dirname, 'dados'));
const DIST = path.dirname(path.resolve(process.env.PAGINA || path.join(__dirname, 'dist', 'index.html')));
// marca Forni do build (dist/forni, servida em /_forni/<nome>.<hash>.svg|png|ico): forni.js
const forni = require('./forni.js').servidor(DIST);
const PAG = {
  pizzaria: path.join(DIST, 'index.html'), hamburgueria: path.join(DIST, 'lanches.html'), restaurante: path.join(DIST, 'restaurante.html'), gestao: path.join(DIST, 'gestao.html'),
  motoboy: path.join(DIST, 'motoboy.html'), apk: path.join(DIST, 'entregador.apk'), portal: path.join(DIST, 'portal.html'), grupo: path.join(DIST, 'grupo.html'),
  garcom: path.join(DIST, 'garcom.html')
};
const DOMINIO_BASE = String(process.env.DOMINIO_BASE || 'localhost').toLowerCase().replace(/^\.+|\.+$/g, '');
const PRODUTO = String(process.env.PRODUTO_NOME || 'Forni').trim();
const CANAL = 'saas_eventos';
const BASE_URL = process.env.DATABASE_URL || (process.env.POSTGRES_PASSWORD ? 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD) + '@127.0.0.1:5433/pizzaria' : '');
if (!BASE_URL) { console.error('Defina DATABASE_URL (ou POSTGRES_PASSWORD no .env) para conectar ao PostgreSQL.'); process.exit(1); }
const comBanco = (url, banco) => { const u = new URL(url); u.pathname = '/' + banco; return u.toString(); };
const bancoDe = (url) => decodeURIComponent(new URL(url).pathname.slice(1)) || 'postgres';
const CONTROLE_URL = process.env.CONTROLE_URL || comBanco(BASE_URL, 'saas');
const SEGREDO = process.env.CHAVE_SEGREDOS || BASE_URL;
const temas = criaTemas(path.join(DIST, 'temas')); // templates do site (catálogo, seções, CSS)
const portalOrigem = () => (DOMINIO_BASE === 'localhost' ? 'http://admin.localhost' + (PORTA_PUBLICA !== 80 ? ':' + PORTA_PUBLICA : '') : 'https://admin.' + DOMINIO_BASE);
// página do produto (conheca.DOMINIO_BASE): o selo "Feito com Forni" no rodapé dos sites das lojas aponta para ela
const produtoOrigem = () => (DOMINIO_BASE === 'localhost' ? 'http://conheca.localhost' + (PORTA_PUBLICA !== 80 ? ':' + PORTA_PUBLICA : '') : 'https://conheca.' + DOMINIO_BASE);

/* ---------------- banco ---------------- */
types.setTypeParser(1082, (v) => v); // date → 'AAAA-MM-DD'
const lerDataHora = types.getTypeParser(1184);
types.setTypeParser(1184, (v) => { const d = lerDataHora(v); return d instanceof Date && !isNaN(d) ? d.toISOString() : v; });
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));
const pool = new Pool({ connectionString: CONTROLE_URL, max: +process.env.PG_POOL_CONTROLE || 8, statement_timeout: 30000, connectionTimeoutMillis: 8000 });
pool.on('error', (e) => console.error('PostgreSQL (controle, conexão ociosa):', e.message));
const um = async (sql, p) => (await pool.query(sql, p)).rows[0] || null;
const todos = async (sql, p) => (await pool.query(sql, p)).rows;

/* ---------------- utilidades HTTP (as mesmas da loja) ---------------- */
function erro(status, msg) { const e = new Error(msg); e.status = status; return e; }
function json(res, status, corpo, extras) {
  res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, extras || {}));
  res.end(JSON.stringify(corpo));
}
function jsonZ(req, res, status, corpo) {
  let buf = Buffer.from(JSON.stringify(corpo));
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding' };
  if (buf.length > 2048 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { buf = zlib.gzipSync(buf, { level: 6 }); h['Content-Encoding'] = 'gzip'; }
  h['Content-Length'] = buf.length;
  res.writeHead(status, h); res.end(req.method === 'HEAD' ? undefined : buf);
}
function lerCorpo(req, max = 48 * 1024) {
  if (!/application\/json/i.test(req.headers['content-type'] || '')) return Promise.reject(erro(415, 'envie JSON'));
  return new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    req.on('data', (c) => { tam += c.length; if (tam > max) { falha(erro(413, 'conteúdo grande demais')); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(partes).toString('utf8') || '{}')); } catch (e) { falha(erro(400, 'JSON inválido')); } });
    req.on('error', falha);
  });
}
const cookies = (req) => Object.fromEntries(String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => { try { return [k, decodeURIComponent(v.join('='))]; } catch (e) { return [k, '']; } }));
const PROXIES = Math.max(0, Math.min(5, parseInt(process.env.PROXY_CONFIAVEL || '0', 10) || 0));
const limpaIp = (s) => String(s || '').trim().replace(/^::ffff:/i, '').slice(0, 64);
function ipDe(req) {
  if (PROXIES) { const l = String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean); if (l.length >= PROXIES) return limpaIp(l[l.length - PROXIES]); }
  return limpaIp(req.socket.remoteAddress) || '?';
}
const seguro = (req) => !!req.socket.encrypted || (PROXIES > 0 && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');
const hostDe = (req) => String((PROXIES > 0 && req.headers['x-forwarded-host']) || req.headers.host || '').split(',')[0].trim();
const txt = (v, max, linhas) => String(v == null ? '' : v).replace(linhas ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
async function limite(chave, max, segundos) {
  const r = await um(`INSERT INTO limites (chave, inicio, n) VALUES ($1, now(), 1)
    ON CONFLICT (chave) DO UPDATE SET n = CASE WHEN limites.inicio < now() - make_interval(secs => $2) THEN 1 ELSE limites.n + 1 END,
      inicio = CASE WHEN limites.inicio < now() - make_interval(secs => $2) THEN now() ELSE limites.inicio END RETURNING n`, [String(chave).slice(0, 200), segundos]);
  return r.n <= max;
}
const cacheArq = new Map();
function enviaArquivo(req, res, arq) {
  if (!fs.existsSync(arq)) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Página ainda não gerada: rode node build.js'); }
  const st = fs.statSync(arq);
  let c = cacheArq.get(arq);
  if (!c || c.mtime !== st.mtimeMs) { const buf = fs.readFileSync(arq); c = { mtime: st.mtimeMs, buf, gz: zlib.gzipSync(buf, { level: 9 }) }; cacheArq.set(arq, c); }
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const h = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN', Vary: 'Accept-Encoding', 'Content-Length': gz ? c.gz.length : c.buf.length };
  if (gz) h['Content-Encoding'] = 'gzip';
  res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : gz ? c.gz : c.buf);
}
const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function paginaSimples(res, status, titulo, texto, extra) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escHtml(titulo) + '</title>' +
    '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F6F2EA;color:#1E1B16;font:16px/1.55 "Segoe UI",system-ui,sans-serif;padding:24px;box-sizing:border-box}main{max-width:440px;background:#fff;border-radius:22px;padding:32px 28px;box-shadow:0 10px 30px -14px rgba(60,40,10,.35);text-align:center}h1{font:800 26px Georgia,serif;margin:0 0 10px}p{color:#6B5E4E;margin:0 0 14px}a.btn{display:inline-block;background:#25D366;color:#fff;font-weight:700;text-decoration:none;border-radius:999px;padding:12px 22px;margin-top:6px}</style></head>' +
    '<body><main><h1>' + escHtml(titulo) + '</h1><p>' + escHtml(texto) + '</p>' + (extra || '') + '</main></body></html>');
}

/* ---------------- empresas: uma instância por empresa, aberta sob demanda ---------------- */
const publicaControle = (obj) => pool.query('SELECT pg_notify($1, $2)', [CANAL, JSON.stringify(obj)]).catch((e) => console.error('NOTIFY:', e.message));
const lojas = new Map(); // id → { inst, pronta, uso }
const enderecos = require('./enderecos.js')({ um, todos, json, erro, limite, ipDe });
const bancoUrlDe = (e) => e.banco_url || comBanco(BASE_URL, e.banco);
function novaInstancia(e, adminInicial) {
  const L = {
    slug: e.slug, temas, portalOrigem, produtoOrigem, bancoUrl: bancoUrlDe(e), poolMax: +process.env.PG_POOL || 5, enderecos, segredo: SEGREDO, dirDados: DIR_DADOS, legado: !!e.legado, adminInicial, produto: PRODUTO,
    paginas: { get site() { return PAG[TIPOS.valido((saas.empresa(e.id) || e).tipo)]; }, gestao: PAG.gestao, motoboy: PAG.motoboy, apk: PAG.apk, garcom: PAG.garcom },
    // endereço público dos links (acompanhamento, QR do entregador). A empresa legada sem SITE_URL nem domínio próprio
    // (Docker local) devolve vazio: vale o endereço que o navegador usou (ex.: o IP da rede, para o celular abrir)
    siteUrl: () => { const x = saas.empresa(e.id) || e; return x.legado && !(legada && legada.siteUrl) && !(x.dominios || []).some((d) => d.principal) ? '' : saas.siteUrlDe(x); },
    publica: (obj) => publicaControle(Object.assign({}, obj, { e: e.id })), // "e" é sempre a empresa (nada do aviso o sobrescreve)
    // recursos e limites do plano e dos módulos adicionais, sempre atuais (o portal muda e a loja confere na hora)
    recursos: () => saas.recursosDe(saas.empresa(e.id) || e),
    versaoEmpresa: () => saas.versao()
  };
  Object.defineProperty(L, 'empresa', { get: () => saas.empresa(e.id) || e }); // nome e situação sempre atuais
  return criaLoja(L);
}
async function obtemLoja(e) {
  let x = lojas.get(e.id);
  if (!x) {
    const inst = novaInstancia(e);
    x = { inst, uso: Date.now(), pronta: inst.prepara() };
    lojas.set(e.id, x);
    x.pronta.catch((er) => { console.error('[' + e.slug + '] não abriu:', er.message); if (lojas.get(e.id) === x) lojas.delete(e.id); inst.fecha().catch(() => {}); });
  }
  x.uso = Date.now();
  try { await x.pronta; } catch (er) { throw erro(503, 'O banco desta loja não respondeu. Tente de novo em instantes.'); }
  return x.inst;
}
const gerLojas = {
  // empresa nova: cria as tabelas, o primeiro administrador, o cardápio modelo e a marca
  async inicializa(e, admin, modelo, marca) {
    const inst = novaInstancia(e, admin);
    await inst.prepara();
    await inst.cardapio.publicaInterno(modelo, 'Sistema', 'cardápio modelo');
    await inst.gravaConfig('marca', Object.fromEntries(Object.entries(marca || {}).filter(([, v]) => v)));
    await inst.trataNotificacao({ payload: JSON.stringify({ k: 'marca' }) }); // a instância passa a usar a marca já
    lojas.set(e.id, { inst, uso: Date.now(), pronta: Promise.resolve() });
  },
  // troca de tipo de cozinha: o cardápio modelo do tipo novo, publicado como versão nova (a anterior fica no histórico)
  async trocaCardapio(e, montaNovo, por) {
    const inst = await obtemLoja(e);
    const novo = montaNovo(inst.cardapio.dados());
    return inst.cardapio.publicaInterno(novo, por, 'troca do tipo de cozinha para ' + novo.tipo);
  },
  async descarta(id) { const x = lojas.get(+id); if (!x) return; lojas.delete(+id); await x.inst.fecha().catch(() => {}); },
  loja: (e) => obtemLoja(e),
  async consulta(e, sql, p) { return (await obtemLoja(e)).todos(sql, p); },
  async saude(e) {
    const inst = await obtemLoja(e);
    const [ped, eq, tam] = await Promise.all([
      inst.um("SELECT COUNT(*) FILTER (WHERE NOT demo) AS pedidos, COUNT(*) FILTER (WHERE NOT demo AND criado_em > now() - interval '30 days') AS pedidos30, MAX(criado_em) FILTER (WHERE NOT demo) AS ultimo FROM pedidos"),
      inst.um('SELECT COUNT(*) FILTER (WHERE ativo) AS ativos FROM equipe'),
      um('SELECT pg_database_size($1) AS bytes', [bancoDe(bancoUrlDe(e))]).catch(() => null)
    ]);
    const uso = await inst.uso().catch(() => null);
    return { pedidos: ped.pedidos, pedidos30: ped.pedidos30, ultimoPedido: ped.ultimo, equipe: eq.ativos, cardapioVersao: inst.cardapio.versao(), bancoMB: tam ? Math.round(tam.bytes / 1048576 * 10) / 10 : null, aberta: true, uso };
  }
};

/* ---------------- modelos de cardápio para empresas novas (gerados pelo build.js) ---------------- */
const modelos = {};
for (const t of TIPOS.LISTA) modelos[t] = () => { const f = path.join(DIST, 'modelos', t + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };

// empresa que já existia antes do SaaS (Pereira): vira a nº 1 se o banco-base já tiver pedidos
let legada = null;
const saas = criaSaas({
  pool, um, todos, erro, json, jsonZ, lerCorpo, cookies, ipDe, txt, seguro, limite, enviaArquivo,
  paginas: PAG, dominioBase: DOMINIO_BASE, produto: PRODUTO, portaPublica: PORTA_PUBLICA, dirDados: DIR_DADOS, segredo: SEGREDO, forni,
  lojas: gerLojas, publica: publicaControle, modelos, temas, get legada() { return legada; }, get vitrine() { return vitrine; }
});
// página do produto (conheca.DOMINIO_BASE), empresas vitrine (/_vitrine, /_demo) e o simulador ao vivo: vitrine.js
const vitrine = require('./vitrine.js')({
  pool, um, todos, erro, json, lerCorpo, cookies, ipDe, seguro, limite, paginaSimples, saas, temas, obtemLoja,
  publica: publicaControle, dist: DIST, dominioBase: DOMINIO_BASE, portaPublica: PORTA_PUBLICA, forni
});

/* ---------------- avisos ao vivo: um LISTEN no banco de controle ---------------- */
let encerrando = false, ouvinte = null;
async function trataAviso(n) {
  try {
    const d = JSON.parse(n.payload);
    if (d.k === 'empresas') return await saas.recarrega();
    const x = d.e && lojas.get(d.e);
    if (x) { await x.pronta; await x.inst.trataNotificacao({ payload: n.payload }); }
  } catch (e) { console.error('aviso:', e.message); }
}
async function escuta() {
  let espera = 1000, jaConectou = false;
  while (!encerrando) {
    const c = new Client({ connectionString: CONTROLE_URL });
    let caiu; const fim = new Promise((ok) => { caiu = ok; });
    c.on('error', (e) => { console.error('LISTEN:', e.message); caiu(); });
    c.on('end', () => caiu());
    c.on('notification', trataAviso);
    try {
      await c.connect(); await c.query('LISTEN ' + CANAL);
      ouvinte = c; espera = 1000;
      if (jaConectou) {
        console.log('LISTEN: reconectado');
        saas.recarrega().catch(() => {});
        for (const x of lojas.values()) x.pronta.then(() => x.inst.resincroniza()).catch(() => {});
      }
      jaConectou = true;
      await fim;
    } catch (e) { console.error('LISTEN:', e.message); }
    if (ouvinte === c) ouvinte = null;
    c.removeAllListeners('notification'); c.on('error', () => {}); c.end().catch(() => {});
    if (encerrando) return;
    await new Promise((ok) => setTimeout(ok, espera));
    espera = Math.min(espera * 2, 30000);
  }
}

/* ---------------- logos do build (/_marca/<nome>.<hash>.webp) ---------------- */
const cacheMarca = new Map();
function enviaMarca(req, res, nome) {
  if (!/^[a-z0-9-]+\.[a-f0-9]{10}\.webp$/.test(nome)) return paginaSimples(res, 404, 'Não encontrado', 'Arquivo não encontrado.');
  let buf = cacheMarca.get(nome);
  if (!buf) {
    try { buf = fs.readFileSync(path.join(DIST, 'marca', nome)); } catch (e) { return paginaSimples(res, 404, 'Não encontrado', 'Arquivo não encontrado.'); }
    cacheMarca.set(nome, buf);
  }
  res.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  res.end(req.method === 'HEAD' ? undefined : buf);
}

/* ---------------- fontes e bibliotecas das lojas (/_loja/<nome>.<hash>.woff2|js): fontes-loja.js ---------------- */
const cacheLoja = new Map();
function enviaLoja(req, res, nome) {
  const mt = nome.match(/^[a-z0-9-]+\.[a-f0-9]{10}\.(woff2|js)$/);
  if (!mt) return paginaSimples(res, 404, 'Não encontrado', 'Arquivo não encontrado.');
  let c = cacheLoja.get(nome);
  if (!c) {
    let buf;
    try { buf = fs.readFileSync(path.join(DIST, 'loja', nome)); } catch (e) { return paginaSimples(res, 404, 'Não encontrado', 'Arquivo não encontrado.'); }
    c = { buf, gz: mt[1] === 'js' ? require('zlib').gzipSync(buf, { level: 9 }) : null };
    cacheLoja.set(nome, c);
  }
  const gz = c.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  res.writeHead(200, Object.assign({ 'Content-Type': mt[1] === 'js' ? 'text/javascript; charset=utf-8' : 'font/woff2', 'Content-Length': gz ? c.gz.length : c.buf.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*', Vary: 'Accept-Encoding' }, gz ? { 'Content-Encoding': 'gzip' } : {}));
  res.end(req.method === 'HEAD' ? undefined : gz ? c.gz : c.buf);
}

/* ---------------- rotas ---------------- */
const LIBERADAS_SUSPENSA = new Set(['/api/login', '/api/logout', '/api/eu', '/api/assinatura']);
async function rota(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname, m = req.method;
  if (await saas.rotaGlobal(req, res, url)) return;
  if (p === '/_saude') { try { await um('SELECT 1'); return json(res, 200, { ok: true }); } catch (e) { return json(res, 503, { ok: false }); } }
  // logos do build (dist/marca): o nome tem o hash do conteúdo, então o cache é de 1 ano
  if (p.startsWith('/_marca/') && (m === 'GET' || m === 'HEAD')) return enviaMarca(req, res, p.slice(8));
  if (p.startsWith('/_loja/') && (m === 'GET' || m === 'HEAD')) return enviaLoja(req, res, p.slice(7));
  if (p.startsWith('/_forni/') && (m === 'GET' || m === 'HEAD')) { if (!forni.envia(req, res, p.slice(8))) paginaSimples(res, 404, 'Não encontrado', 'Arquivo não encontrado.'); return; }
  const dest = saas.destinoDoHost(hostDe(req));
  if (dest.tipo === 'portal') return saas.rotaPortal(req, res, url);
  if (dest.tipo === 'grupo') return saas.rotaGrupo(req, res, url);
  if (dest.tipo === 'produto') return vitrine.rotaProduto(req, res, url);
  if (dest.tipo !== 'empresa') return paginaSimples(res, 404, 'Endereço não encontrado', 'Não existe nenhuma loja neste endereço. Confira o link que você recebeu.');
  const e = dest.empresa;
  if (e.situacao === 'cancelada') return paginaSimples(res, 410, e.nome, 'Esta loja não está mais atendendo por aqui.');
  const loja = await obtemLoja(e);
  // empresas da vitrine: o site como demonstração (/_vitrine), a gestão só para olhar (/_demo) e pedidos desligados
  if (await vitrine.rotaEmpresa(req, res, url, e, loja)) return;

  // "entrar como" (suporte do portal ou dono do grupo): link de uso único → sessão na gestão desta empresa
  if (p === '/_entrar' && m === 'GET') {
    const r = await saas.consomeEntrada(e.id, url.searchParams.get('t'));
    if (!r) return paginaSimples(res, 410, 'Link expirado', 'Este link de acesso já foi usado ou passou do prazo (2 minutos). Gere outro no portal.');
    const s = await loja.criaSessao({ usuario: r.usuario, nome: r.nome, admin: true });
    res.writeHead(302, { Location: '/gestao', 'Cache-Control': 'no-store', 'Set-Cookie': 'pp_sess=' + s.token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + s.horas * 3600 + (seguro(req) ? '; Secure' : '') });
    return res.end();
  }
  // prévia da aparência do site (portal → Aparência do site): a página com a configuração em edição
  if (p === '/_previa' && (m === 'GET' || m === 'HEAD')) {
    const dados = await saas.previa(e.id, url.searchParams.get('t'));
    if (!dados) return paginaSimples(res, 410, 'Prévia expirada', 'Abra a prévia de novo pelo portal.');
    return loja.enviaPrevia(req, res, dados);
  }
  // só em desenvolvimento (TEMA_DEV=1): /?tema=<id> mostra a página com aquele template, para criar e revisar templates
  // (&foto=<url> testa o topo com foto; &fotos=detalhe|cartao|desligado, o modo das fotos dos produtos)
  if (process.env.TEMA_DEV === '1' && p === '/' && url.searchParams.get('tema')) {
    const atual = loja.siteAtual().dados || {};
    return loja.enviaPrevia(req, res, Object.assign({}, atual, { tema: url.searchParams.get('tema'), secoes: atual.secoes || [] }, url.searchParams.get('fotos') ? { fotos: url.searchParams.get('fotos') } : {}, url.searchParams.get('foto') ? { secoes: [{ id: 'hero', ligada: true, variante: 'foto', textos: { foto: url.searchParams.get('foto') } }] } : {}));
  }
  if (p === '/api/assinatura' && m === 'GET') { await loja.exigeSessao(req); return json(res, 200, await saas.assinatura(e)); }

  if (e.situacao === 'suspensa') {
    if ((m === 'GET' || m === 'HEAD') && (p === '/' || p === '/index.html')) {
      const c = loja.dadosSite().config || {};
      const zap = String(c.whatsapp || '').replace(/\D/g, '');
      return paginaSimples(res, 503, (loja.marcaAtual().nome || c.nome || e.nome), 'O site de pedidos está temporariamente indisponível. Você ainda pode falar com a loja pelo WhatsApp.', zap ? '<a class="btn" href="https://wa.me/55' + zap + '">Chamar no WhatsApp</a>' : '');
    }
    if (p.startsWith('/api/') && m !== 'GET' && m !== 'HEAD' && !LIBERADAS_SUSPENSA.has(p)) throw erro(423, 'Loja suspensa: a gestão está só para leitura até a assinatura ser regularizada.');
  }
  // "Quero ativar" um módulo adicional (Salão, Rodízio): só o administrador da loja; o portal recebe o pedido
  const mAd = p.match(/^\/api\/assinatura\/adicionais\/([a-z]+)$/);
  if (mAd && m === 'POST') {
    const s = await loja.exigeAdmin(req);
    if (String(s.usuario).includes(':')) throw erro(403, 'Quem pede o módulo é o administrador da loja (entre com o usuário dela).');
    const b = await lerCorpo(req, 4096);
    return json(res, 200, { estado: await saas.pedeAdicional(e, mAd[1], b, s.nome), assinatura: await saas.assinatura(saas.empresa(e.id)) });
  }
  return loja.rota(req, res);
}

const servidor = http.createServer((req, res) => {
  rota(req, res).catch((e) => {
    const st = e.status || 500;
    if (st >= 500 && st !== 503) console.error(e);
    if (!res.headersSent) json(res, st, Object.assign({ erro: st >= 500 && st !== 503 ? 'erro interno' : e.message }, st < 500 && e.extra ? e.extra : {}));
    else res.end();
  });
});

/* ---------------- rotinas ---------------- */
setInterval(() => { for (const x of lojas.values()) x.pronta.then(() => x.inst.ping()).catch(() => {}); }, 25e3).unref();
setInterval(() => { for (const x of lojas.values()) x.pronta.then(() => x.inst.manutencao()).catch(() => {}); }, 10 * 60e3).unref();
setInterval(async () => { // fecha as empresas ociosas (a padrão fica aberta)
  for (const [id, x] of lojas) {
    const e = saas.empresa(id);
    if ((!e || !e.padrao) && Date.now() - x.uso > 20 * 60e3 && x.inst.conexoes() === 0) { lojas.delete(id); x.inst.fecha().catch(() => {}); }
  }
}, 5 * 60e3).unref();
setInterval(() => saas.rotina().catch((e) => console.error('cobrança:', e.message)), 60 * 60e3).unref();

/* ---------------- subida ---------------- */
async function garanteBancoControle() {
  const nome = bancoDe(CONTROLE_URL);
  const c = new Client({ connectionString: BASE_URL });
  await c.connect();
  try {
    if (!(await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [nome])).rowCount) {
      await c.query('CREATE DATABASE "' + nome.replace(/"/g, '') + '"').catch((e) => { if (!/already exists/.test(e.message)) throw e; });
      console.log('SaaS: banco de controle "' + nome + '" criado.');
    }
    // banco-base com pedidos = instalação de antes do SaaS: a empresa dela vira a nº 1
    const tem = (await c.query("SELECT to_regclass('public.pedidos') AS t")).rows[0].t;
    if (tem) {
      let nomeLoja = 'Pizzaria Pereira';
      try { const h = fs.readFileSync(PAG.pizzaria, 'utf8').match(/<script type="application\/json" id="pp-data">([\s\S]*?)<\/script>/); if (h) nomeLoja = JSON.parse(h[1]).config.nome || nomeLoja; } catch (e) { /* fica o padrão */ }
      legada = { slug: (process.env.EMPRESA_LEGADA || 'pereira').toLowerCase(), nome: nomeLoja, banco: bancoDe(BASE_URL), bancoUrl: null, siteUrl: String(process.env.SITE_URL || '').replace(/\/+$/, '') };
    }
  } finally { await c.end().catch(() => {}); }
}
(async () => {
  for (let t = 1; ; t++) {
    try { await garanteBancoControle(); await saas.prepara(); break; }
    catch (e) {
      if (t >= 30) { console.error('Não consegui preparar o banco de controle:', e.message); process.exit(1); }
      console.error('Aguardando o PostgreSQL (' + e.message + ')…');
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  if (legada) { // base do IBGE do banco antigo → banco de controle (uma vez)
    const pl = new Pool({ connectionString: BASE_URL, max: 1 });
    await saas.copiaIbgeLegado(pl).catch((e) => console.error('IBGE:', e.message));
    await pl.end().catch(() => {});
  }
  escuta();
  const padrao = saas.listaEmpresas().find((x) => x.padrao);
  if (padrao) await obtemLoja(padrao).catch(() => {});
  setTimeout(() => saas.rotina().catch((e) => console.error('cobrança:', e.message)), 15e3).unref();
  servidor.keepAliveTimeout = 75e3; servidor.headersTimeout = 80e3;
  servidor.listen(PORTA, () => {
    const loc = DOMINIO_BASE === 'localhost';
    const porta = PORTA_PUBLICA !== 80 && PORTA_PUBLICA !== 443 ? ':' + PORTA_PUBLICA : '';
    console.log(PRODUTO + ': ' + saas.listaEmpresas().length + ' empresa(s) · portal ' + (loc ? 'http://admin.localhost' + porta : 'https://admin.' + DOMINIO_BASE) +
      ' · empresas em ' + (loc ? 'http://<empresa>.localhost' + porta : 'https://<empresa>.' + DOMINIO_BASE) + (padrao ? ' · padrão: ' + padrao.slug : '') + (PROXIES ? ' · atrás de proxy' : ''));
  });
})();
function encerra() {
  encerrando = true;
  servidor.close(async () => {
    for (const x of lojas.values()) await x.inst.fecha().catch(() => {});
    if (ouvinte) await ouvinte.end().catch(() => {});
    await pool.end().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 4000).unref();
  for (const x of lojas.values()) x.inst.fecha().catch(() => {});
}
process.on('SIGTERM', encerra);
process.on('SIGINT', encerra);
