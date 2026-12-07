'use strict';
/*
 * Banco de CONTROLE do SaaS e as rotas do portal gestor (admin.DOMINIO) e do painel dos grupos (grupo.DOMINIO).
 *
 *  - empresas: cada uma com o próprio banco (CREATE DATABASE no mesmo PostgreSQL; a conexão pode apontar para outro
 *    servidor depois), subdomínio automático e domínios próprios, tipo de cozinha, plano, grupo e situação.
 *  - operadores do portal (papéis admin e suporte), com registro de tudo o que fazem.
 *  - planos (Casa, Casa Cheia e Rede, editáveis), faturas mensais, baixa manual e Mercado Pago (link de pagamento
 *    com Pix, boleto e cartão; baixa automática pelo webhook), avisos e suspensão por atraso.
 *  - grupos (holdings): fatura única e painel com todas as lojas, abrindo a gestão de cada uma sem novo login.
 *  - "entrar como": o operador (ou o dono do grupo) entra na gestão de uma empresa por um link de uso único.
 *
 * O server.js cria este módulo com o pool do banco de controle e chama: prepara(), empresaPorHost(),
 * rotaPortal(), rotaGrupo(), rotaGlobal() (Caddy e Mercado Pago), consomeEntrada(), assinatura() e rotina().
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { geraHash, confere: confereSenha, problemaSenha, senhaProvisoria } = require('./equipe.js');
const REC = require('./recursos.js');
const TIPOS = require('./tipos.js'); // pizzaria, hamburgueria e restaurante

const ESQUEMA = `
  CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor JSONB NOT NULL);
  CREATE TABLE IF NOT EXISTS limites (chave TEXT PRIMARY KEY, inicio TIMESTAMPTZ NOT NULL, n INT NOT NULL);
  CREATE TABLE IF NOT EXISTS planos (
    id SERIAL PRIMARY KEY,
    codigo TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    descricao TEXT NOT NULL DEFAULT '',
    preco NUMERIC(10,2) NOT NULL DEFAULT 0,
    por_loja BOOLEAN NOT NULL DEFAULT FALSE,
    recursos JSONB NOT NULL DEFAULT '{}'::jsonb,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    ordem INT NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS grupos (
    id BIGSERIAL PRIMARY KEY,
    nome TEXT NOT NULL,
    plano_id INT REFERENCES planos(id),
    responsavel TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    telefone TEXT NOT NULL DEFAULT '',
    documento TEXT NOT NULL DEFAULT '',
    dia_vencimento INT NOT NULL DEFAULT 10,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS empresas (
    id BIGSERIAL PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'pizzaria',
    situacao TEXT NOT NULL DEFAULT 'ativa',
    motivo TEXT NOT NULL DEFAULT '',
    plano_id INT REFERENCES planos(id),
    grupo_id BIGINT REFERENCES grupos(id) ON DELETE SET NULL,
    banco TEXT NOT NULL,
    banco_url TEXT,
    responsavel TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    telefone TEXT NOT NULL DEFAULT '',
    documento TEXT NOT NULL DEFAULT '',
    dia_vencimento INT NOT NULL DEFAULT 10,
    teste_ate DATE,
    legado BOOLEAN NOT NULL DEFAULT FALSE,
    padrao BOOLEAN NOT NULL DEFAULT FALSE,
    obs TEXT NOT NULL DEFAULT '',
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS dominios (
    dominio TEXT PRIMARY KEY,
    empresa_id BIGINT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    verificado_em TIMESTAMPTZ,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS operadores (
    id BIGSERIAL PRIMARY KEY,
    login TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    papel TEXT NOT NULL DEFAULT 'suporte',
    senha_hash TEXT NOT NULL,
    trocar_senha BOOLEAN NOT NULL DEFAULT FALSE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    ultimo_acesso TIMESTAMPTZ
  );
  CREATE TABLE IF NOT EXISTS usuarios_grupo (
    id BIGSERIAL PRIMARY KEY,
    grupo_id BIGINT NOT NULL REFERENCES grupos(id) ON DELETE CASCADE,
    login TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    senha_hash TEXT NOT NULL,
    trocar_senha BOOLEAN NOT NULL DEFAULT TRUE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    ultimo_acesso TIMESTAMPTZ
  );
  CREATE TABLE IF NOT EXISTS sessoes_saas (
    token_hash TEXT PRIMARY KEY,
    tipo TEXT NOT NULL,
    usuario_id BIGINT NOT NULL,
    expira TIMESTAMPTZ NOT NULL
  );
  CREATE TABLE IF NOT EXISTS entradas (
    token_hash TEXT PRIMARY KEY,
    empresa_id BIGINT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    usuario TEXT NOT NULL,
    nome TEXT NOT NULL,
    expira TIMESTAMPTZ NOT NULL,
    usada BOOLEAN NOT NULL DEFAULT FALSE
  );
  CREATE TABLE IF NOT EXISTS faturas (
    id BIGSERIAL PRIMARY KEY,
    empresa_id BIGINT REFERENCES empresas(id) ON DELETE CASCADE,
    grupo_id BIGINT REFERENCES grupos(id) ON DELETE CASCADE,
    competencia TEXT NOT NULL,
    descricao TEXT NOT NULL,
    valor NUMERIC(10,2) NOT NULL,
    vencimento DATE NOT NULL,
    situacao TEXT NOT NULL DEFAULT 'aberta',
    pago_em TIMESTAMPTZ,
    forma TEXT NOT NULL DEFAULT '',
    obs TEXT NOT NULL DEFAULT '',
    mp_preferencia TEXT,
    mp_link TEXT,
    mp_pagamento TEXT,
    avisos JSONB NOT NULL DEFAULT '{}'::jsonb,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS faturas_empresa_comp ON faturas (empresa_id, competencia) WHERE empresa_id IS NOT NULL AND situacao <> 'cancelada';
  CREATE UNIQUE INDEX IF NOT EXISTS faturas_grupo_comp ON faturas (grupo_id, competencia) WHERE grupo_id IS NOT NULL AND situacao <> 'cancelada';
  CREATE INDEX IF NOT EXISTS faturas_situacao ON faturas (situacao, vencimento);
  CREATE TABLE IF NOT EXISTS registro (
    id BIGSERIAL PRIMARY KEY,
    em TIMESTAMPTZ NOT NULL DEFAULT now(),
    quem TEXT NOT NULL,
    acao TEXT NOT NULL,
    empresa_id BIGINT,
    grupo_id BIGINT,
    detalhe JSONB NOT NULL DEFAULT '{}'::jsonb
  );
  CREATE INDEX IF NOT EXISTS registro_em ON registro (em DESC);
  CREATE INDEX IF NOT EXISTS registro_empresa ON registro (empresa_id, em DESC);
  -- aparência do site: quem pode editar e as prévias abertas no portal
  ALTER TABLE operadores ADD COLUMN IF NOT EXISTS edita_sites BOOLEAN NOT NULL DEFAULT FALSE;
  CREATE TABLE IF NOT EXISTS previas (
    token_hash TEXT PRIMARY KEY,
    empresa_id BIGINT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    dados JSONB NOT NULL,
    expira TIMESTAMPTZ NOT NULL
  );
  -- módulos adicionais (Salão, Rodízio): catálogo com preço (fixo ou por faixa de mesas) e a situação em cada empresa
  CREATE TABLE IF NOT EXISTS adicionais (
    codigo TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    descricao TEXT NOT NULL DEFAULT '',
    preco NUMERIC(10,2) NOT NULL DEFAULT 0,
    faixas JSONB NOT NULL DEFAULT '[]'::jsonb,
    requer TEXT,
    tipos JSONB NOT NULL DEFAULT '[]'::jsonb,
    teste_dias INT NOT NULL DEFAULT 30,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    ordem INT NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS empresa_adicionais (
    empresa_id BIGINT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    codigo TEXT NOT NULL REFERENCES adicionais(codigo),
    situacao TEXT NOT NULL DEFAULT 'pedido',
    faixa INT NOT NULL DEFAULT 0,
    teste_ate DATE,
    teve_teste BOOLEAN NOT NULL DEFAULT FALSE,
    cobrar_desde DATE,
    pedido_em TIMESTAMPTZ,
    pedido_por TEXT NOT NULL DEFAULT '',
    pedido_obs TEXT NOT NULL DEFAULT '',
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (empresa_id, codigo)
  );
  ALTER TABLE faturas ADD COLUMN IF NOT EXISTS itens JSONB NOT NULL DEFAULT '[]'::jsonb;
  -- faixa que o lojista pediu (ampliar mesas): só vale quando o portal aprova
  ALTER TABLE empresa_adicionais ADD COLUMN IF NOT EXISTS faixa_pedida INT;
  -- interessados: quem preencheu o formulário da página do produto (portal → Interessados; vitrine.js)
  CREATE TABLE IF NOT EXISTS interessados (
    id BIGSERIAL PRIMARY KEY,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    nome TEXT NOT NULL,
    loja TEXT NOT NULL DEFAULT '',
    cidade TEXT NOT NULL DEFAULT '',
    tipo TEXT NOT NULL DEFAULT '',
    whatsapp TEXT NOT NULL DEFAULT '',
    plano TEXT NOT NULL DEFAULT '',
    detalhe JSONB NOT NULL DEFAULT '{}'::jsonb,
    situacao TEXT NOT NULL DEFAULT 'novo',
    nota TEXT NOT NULL DEFAULT '',
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS interessados_em ON interessados (criado_em DESC);
  -- medição da página do produto: só contadores por dia e por evento (visita, clique, uso, envio), sem IP, sem
  -- cookie e sem nada de quem visitou (vitrine.js; portal → Resultados)
  CREATE TABLE IF NOT EXISTS produto_eventos (
    dia DATE NOT NULL,
    evento TEXT NOT NULL,
    n INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (dia, evento)
  );
` + require('./enderecos.js').ESQUEMA; // base do IBGE: uma só para todas as empresas

const PLANOS_INICIAIS = [
  { codigo: 'casa', nome: 'Casa', descricao: 'Site de pedidos, gestão e entregadores pela página.', preco: 0, por_loja: false, ordem: 1, recursos: { appEntregador: false, dominioProprio: false, maxEntregadores: 3 } },
  { codigo: 'casa-cheia', nome: 'Casa Cheia', descricao: 'Tudo do Casa, app do entregador com mapa ao vivo e domínio próprio.', preco: 0, por_loja: false, ordem: 2, recursos: { appEntregador: true, dominioProprio: true, maxEntregadores: 20 } },
  { codigo: 'rede', nome: 'Rede', descricao: 'Para grupos de lojas: tudo do Casa Cheia, painel do grupo e uma fatura só (preço por loja).', preco: 0, por_loja: true, ordem: 3, recursos: { appEntregador: true, dominioProprio: true, maxEntregadores: 50, grupo: true } }
];
const COBRANCA_PADRAO = { diasAviso: 3, diasSuspensao: 10, testeDias: 14, diaVencimento: 10 };
const RESERVADOS = new Set(['admin', 'grupo', 'www', 'api', 'app', 'mail', 'smtp', 'ftp', 'static', 'cdn', 'suporte', 'ajuda', 'blog', 'status', 'painel', 'gestao', 'entregador', 'motoboy', 'conheca']);
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/;
const DOMINIO = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const hash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const SESSAO_HORAS = 12;

module.exports = function criaSaas(X) {
  // X: { pool, um, todos, erro, json, jsonZ, lerCorpo, cookies, ipDe, txt, seguro, limite, enviaArquivo, paginas,
  //      dominioBase, produto, portaPublica, dirDados, baseUrl(banco), segredo, lojas: { obter, criaBanco, ... },
  //      publica(obj), legada: { bancoUrl, nome, siteUrl, slug } }
  const { pool, um, todos, erro, json, jsonZ, lerCorpo, cookies, ipDe, txt, seguro, limite } = X;
  const lerConfig = async (k, padrao) => { const l = await um('SELECT valor FROM config WHERE chave = $1', [k]); return l ? l.valor : padrao; };
  const gravaConfig = (k, v) => pool.query('INSERT INTO config (chave, valor) VALUES ($1, $2::jsonb) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor', [k, JSON.stringify(v)]);
  const registra = (quem, acao, empresaId, detalhe, grupoId) => pool.query('INSERT INTO registro (quem, acao, empresa_id, grupo_id, detalhe) VALUES ($1, $2, $3, $4, $5::jsonb)', [quem, acao, empresaId || null, grupoId || null, JSON.stringify(detalhe || {})]).catch((e) => console.error('registro:', e.message));

  // segredos guardados no banco de controle (token do Mercado Pago): cifrados com a CHAVE_SEGREDOS
  const CHAVE = crypto.createHash('sha256').update('pp-saas:' + X.segredo).digest();
  const cifra = (t) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', CHAVE, iv); const d = Buffer.concat([c.update(String(t), 'utf8'), c.final()]); return [iv, c.getAuthTag(), d].map((b) => b.toString('base64')).join('.'); };
  const decifra = (s) => { try { const [iv, tag, d] = String(s).split('.').map((b) => Buffer.from(b, 'base64')); const c = crypto.createDecipheriv('aes-256-gcm', CHAVE, iv); c.setAuthTag(tag); return Buffer.concat([c.update(d), c.final()]).toString('utf8'); } catch (e) { return null; } };

  // email do SaaS (faturas, avisos): mesmo módulo das empresas, com a configuração no banco de controle
  const email = require('./email.js')({ pool, erro, json, lerCorpo, exigeAdmin: async (req) => { const o = await exigeOperador(req, 'admin'); return Object.assign({ usuario: 'op:' + o.login }, o); }, lerConfig, gravaConfig, limite, txt, segredo: X.segredo, nomeLoja: () => X.produto,
    // emails do SaaS (fatura, atraso, avisos): a logo da Forni no topo (PNG: email não mostra SVG)
    topoEmail: () => { const u = X.forni && X.forni.url('forni-escuro.png'); return u ? '<tr><td style="background:#211B19;padding:20px 24px"><img src="' + urlPortal() + u + '" width="127" height="40" alt="' + String(X.produto).replace(/["<>&]/g, '') + '" style="display:block;border:0;width:127px;height:40px"></td></tr>' : ''; } });

  /* ======================= preparo e migração da empresa legada ======================= */
  async function prepara() {
    const c = await pool.connect();
    try {
      await c.query('SELECT pg_advisory_lock(727100)');
      await c.query(ESQUEMA);
      for (const p of PLANOS_INICIAIS) await c.query('INSERT INTO planos (codigo, nome, descricao, preco, por_loja, recursos, ordem) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7) ON CONFLICT (codigo) DO NOTHING', [p.codigo, p.nome, p.descricao, p.preco, p.por_loja, JSON.stringify(p.recursos), p.ordem]);
      for (const a of REC.ADICIONAIS_INICIAIS) await c.query('INSERT INTO adicionais (codigo, nome, descricao, preco, faixas, requer, tipos, teste_dias, ordem) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb, $8, $9) ON CONFLICT (codigo) DO NOTHING', [a.codigo, a.nome, a.descricao, a.preco, JSON.stringify(a.faixas), a.requer, JSON.stringify(a.tipos), a.testeDias, a.ordem]);
      // tipo restaurante (06/12/2026): o Salão, que valia para pizzaria e hamburgueria, passa a valer também para ele
      await c.query(`UPDATE adicionais SET tipos = tipos || '["restaurante"]'::jsonb WHERE codigo = 'salao' AND tipos @> '["hamburgueria"]'::jsonb AND NOT tipos @> '["restaurante"]'::jsonb`);
      if (!(await c.query("SELECT 1 FROM config WHERE chave = 'cobranca'")).rowCount) await c.query("INSERT INTO config (chave, valor) VALUES ('cobranca', $1::jsonb)", [JSON.stringify(COBRANCA_PADRAO)]);
      await semeiaOperador(c);
      // aparência do site: no começo, o operador "admin" é quem edita (a permissão se dá a outros em Operadores)
      await c.query("UPDATE operadores SET edita_sites = true WHERE login = 'admin' AND NOT EXISTS (SELECT 1 FROM operadores WHERE edita_sites)");
      await migraLegada(c);
    } finally {
      await c.query('SELECT pg_advisory_unlock(727100)').catch(() => {});
      c.release();
    }
    await recarrega();
  }
  async function semeiaOperador(c) {
    if ((await c.query('SELECT COUNT(*)::int AS n FROM operadores')).rows[0].n) return;
    let senha = String(process.env.OPERADOR_SENHA_INICIAL || '');
    const gerada = !senha;
    if (gerada) senha = senhaProvisoria();
    await c.query("INSERT INTO operadores (login, nome, papel, senha_hash, trocar_senha) VALUES ('admin', 'Administrador', 'admin', $1, $2)", [await geraHash(senha), gerada]);
    if (!gerada) { console.log('Portal: operador "admin" criado com a senha de OPERADOR_SENHA_INICIAL.'); return; }
    const arq = path.join(X.dirDados, 'senha-inicial-operador.txt');
    try {
      fs.mkdirSync(X.dirDados, { recursive: true });
      fs.writeFileSync(arq, 'Portal gestor (admin.' + X.dominioBase + ')\nUsuário: admin\nSenha: ' + senha + '\n\nTroque no primeiro acesso e apague este arquivo.\n', { mode: 0o600 });
      console.log('Portal: operador "admin" criado. A senha inicial está em ' + arq + '.');
    } catch (e) { console.log('Portal: operador "admin" criado, mas não deu para gravar a senha (' + e.message + '). Gere outra: node saas.js senha admin'); }
  }
  // primeira subida do SaaS: a empresa que já existia (Pereira) vira a nº 1, apontando para o banco atual dela
  async function migraLegada(c) {
    if ((await c.query('SELECT COUNT(*)::int AS n FROM empresas')).rows[0].n || !X.legada) return;
    const L = X.legada;
    const plano = (await c.query("SELECT id FROM planos WHERE codigo = 'casa-cheia'")).rows[0];
    const r = await c.query("INSERT INTO empresas (slug, nome, tipo, banco, banco_url, legado, padrao, plano_id, obs) VALUES ($1, $2, 'pizzaria', $3, $4, true, true, $5, 'Empresa que já existia antes do SaaS (migrada automaticamente).') RETURNING id",
      [L.slug, L.nome, L.banco, L.bancoUrl, plano && plano.id]);
    const id = r.rows[0].id;
    const host = (() => { try { return new URL(L.siteUrl).hostname.toLowerCase(); } catch (e) { return ''; } })();
    if (host && DOMINIO.test(host) && !host.endsWith('.' + X.dominioBase) && host !== 'localhost') await c.query('INSERT INTO dominios (dominio, empresa_id, principal, verificado_em) VALUES ($1, $2, true, now()) ON CONFLICT DO NOTHING', [host, id]);
    await c.query("INSERT INTO registro (quem, acao, empresa_id, detalhe) VALUES ('sistema', 'migracao', $1, $2::jsonb)", [id, JSON.stringify({ banco: L.banco, dominio: host || null })]);
    console.log('SaaS: "' + L.nome + '" virou a empresa nº ' + id + ' (' + L.slug + '), no banco ' + L.banco + (host ? ', domínio ' + host : '') + '.');
  }
  // base do IBGE: copiada uma vez do banco da empresa legada (onde ela foi importada antes do SaaS)
  async function copiaIbgeLegado(poolLegado) {
    if ((await um('SELECT EXISTS (SELECT 1 FROM enderecos_ibge LIMIT 1) AS tem')).tem) return;
    let origem;
    try { origem = await poolLegado.query("SELECT to_regclass('enderecos_ibge') AS t"); } catch (e) { return; }
    if (!origem.rows[0].t) return;
    const cid = (await poolLegado.query('SELECT * FROM cidades_ibge')).rows;
    let n = 0, ultimo = null;
    for (;;) {
      const l = (await poolLegado.query('SELECT ctid::text AS k, municipio, cep, rua, rua2, numero, lat, lng, n FROM enderecos_ibge' + (ultimo ? ' WHERE ctid > $1::tid' : '') + ' ORDER BY ctid LIMIT 5000', ultimo ? [ultimo] : [])).rows;
      if (!l.length) break;
      const vals = [], ps = [];
      l.forEach((x, i) => { const b = i * 8; ps.push('(' + [1, 2, 3, 4, 5, 6, 7, 8].map((j) => '$' + (b + j)).join(',') + ')'); vals.push(x.municipio, x.cep, x.rua, x.rua2, x.numero, x.lat, x.lng, x.n); });
      await pool.query('INSERT INTO enderecos_ibge (municipio, cep, rua, rua2, numero, lat, lng, n) VALUES ' + ps.join(','), vals);
      n += l.length; ultimo = l[l.length - 1].k;
    }
    for (const x of cid) await pool.query('INSERT INTO cidades_ibge (codigo, nome, uf, enderecos, arquivo, importado_em) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (codigo) DO NOTHING', [x.codigo, x.nome, x.uf, x.enderecos, x.arquivo, x.importado_em]);
    if (n) console.log('SaaS: base do IBGE copiada para o banco de controle (' + n + ' endereços).');
  }

  /* ======================= empresas em memória (host → empresa) ======================= */
  let cache = { versao: 0, empresas: new Map(), porSlug: new Map(), porDominio: new Map(), padrao: null, catalogo: new Map() };
  async function recarrega() {
    const [es, ds, planos, grupos, cat, ead] = await Promise.all([
      todos('SELECT e.*, p.codigo AS plano_codigo, p.nome AS plano_nome, p.recursos AS plano_recursos FROM empresas e LEFT JOIN planos p ON p.id = e.plano_id'),
      todos('SELECT * FROM dominios'),
      todos('SELECT id, codigo, nome, recursos FROM planos'),
      todos('SELECT id, plano_id FROM grupos'),
      todos('SELECT * FROM adicionais ORDER BY ordem, codigo'),
      todos('SELECT * FROM empresa_adicionais')
    ]);
    const empresas = new Map(), porSlug = new Map(), porDominio = new Map();
    const planoPorId = new Map(planos.map((p) => [p.id, p])), grupoPorId = new Map(grupos.map((g) => [g.id, g]));
    const catalogo = new Map(cat.map((a) => [a.codigo, a]));
    let padrao = null;
    for (const e of es) {
      e.dominios = ds.filter((d) => d.empresa_id === e.id).sort((a, b) => (b.principal ? 1 : 0) - (a.principal ? 1 : 0));
      // plano que vale: o do grupo (quando a empresa está num grupo com plano), senão o da empresa
      const g = e.grupo_id ? grupoPorId.get(e.grupo_id) : null;
      e._plano = (g && g.plano_id && planoPorId.get(g.plano_id)) || (e.plano_id && planoPorId.get(e.plano_id)) || null;
      e._adicionais = ead.filter((x) => x.empresa_id === e.id);
      empresas.set(e.id, e); porSlug.set(e.slug, e);
      // domínio próprio só responde se o plano incluir (o cadastro fica guardado para quando incluir de novo)
      const rec = REC.calcula(e, e._plano, catalogo, e._adicionais, hojeSP());
      if (rec.dominioProprio) for (const d of e.dominios) porDominio.set(d.dominio, e);
      if (e.padrao) padrao = e;
    }
    cache = { versao: cache.versao + 1, empresas, porSlug, porDominio, padrao, catalogo };
  }
  // recursos e limites da empresa agora (o teste de um adicional vence sozinho, sem precisar recarregar)
  const recursosDe = (e) => (e ? REC.calcula(e, e._plano || null, cache.catalogo, e._adicionais || [], hojeSP()) : REC.calcula({}, null, cache.catalogo, [], hojeSP()));
  const dominioLiberado = (e) => recursosDe(e).dominioProprio;
  const versao = () => cache.versao;
  const empresa = (id) => cache.empresas.get(+id) || null;
  const listaEmpresas = () => Array.from(cache.empresas.values());
  // o que o endereço pede: 'portal', 'grupo', uma empresa ou nada
  function destinoDoHost(host) {
    host = String(host || '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
    const base = X.dominioBase;
    for (const suf of new Set([base, 'localhost'])) {
      if (host === 'admin.' + suf) return { tipo: 'portal' };
      if (host === 'grupo.' + suf) return { tipo: 'grupo' };
      if (host === 'conheca.' + suf) return { tipo: 'produto' }; // página do produto (vitrine.js)
      // o próprio domínio base (e o www) também abre a página do produto, salvo se for o domínio de uma empresa
      // (enquanto o produto não tinha domínio, a base era o da Pereira)
      if (suf !== 'localhost' && (host === suf || host === 'www.' + suf) && !cache.porDominio.has(suf)) return { tipo: 'produto' };
      if (host.endsWith('.' + suf)) {
        const slug = host.slice(0, -suf.length - 1);
        if (!slug.includes('.') && cache.porSlug.has(slug)) return { tipo: 'empresa', empresa: cache.porSlug.get(slug) };
        if (!cache.porDominio.has(host)) return { tipo: 'nada' }; // subdomínio que não é de nenhuma empresa
      }
    }
    const d = cache.porDominio.get(host) || cache.porDominio.get(host.replace(/^www\./, ''));
    if (d) return { tipo: 'empresa', empresa: d };
    if (cache.padrao) return { tipo: 'empresa', empresa: cache.padrao }; // localhost, IP da rede: a empresa padrão (legada)
    return { tipo: 'nada' };
  }
  // endereço principal: o domínio próprio marcado como principal, senão o subdomínio
  function siteUrlDe(e) {
    const d = e.dominios && dominioLiberado(e) && e.dominios.find((x) => x.principal);
    if (d) return 'https://' + d.dominio;
    if (e.legado && X.legada && X.legada.siteUrl) return X.legada.siteUrl;
    return X.dominioBase === 'localhost' ? 'http://' + e.slug + '.localhost' + (X.portaPublica && X.portaPublica !== 80 ? ':' + X.portaPublica : '') : 'https://' + e.slug + '.' + X.dominioBase;
  }
  const urlPortal = () => (X.dominioBase === 'localhost' ? 'http://admin.localhost' + (X.portaPublica && X.portaPublica !== 80 ? ':' + X.portaPublica : '') : 'https://admin.' + X.dominioBase);

  /* ======================= sessões do portal e do grupo ======================= */
  async function criaSessaoSaas(res, req, tipo, usuarioId) {
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query("INSERT INTO sessoes_saas (token_hash, tipo, usuario_id, expira) VALUES ($1, $2, $3, now() + make_interval(hours => $4))", [hash(token), tipo, usuarioId, SESSAO_HORAS]);
    return 'pp_' + tipo + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + SESSAO_HORAS * 3600 + (seguro(req) ? '; Secure' : '');
  }
  async function sessaoSaas(req, tipo) {
    const t = cookies(req)['pp_' + tipo];
    if (!t) return null;
    const tab = tipo === 'op' ? 'operadores' : 'usuarios_grupo';
    return um('SELECT u.* FROM sessoes_saas s JOIN ' + tab + ' u ON u.id = s.usuario_id WHERE s.token_hash = $1 AND s.tipo = $2 AND s.expira > now() AND u.ativo', [hash(t), tipo]);
  }
  async function exigeOperador(req, papel) {
    const o = await sessaoSaas(req, 'op');
    if (!o) throw erro(401, 'entre de novo');
    if (o.trocar_senha && !req.url.startsWith('/api/portal/senha')) throw erro(403, 'troque a senha provisória primeiro');
    if (papel === 'admin' && o.papel !== 'admin') throw erro(403, 'só operadores administradores');
    return o;
  }
  const quemOp = (o) => 'operador:' + o.login;
  async function login(req, res, tipo) {
    const b = await lerCorpo(req, 4096);
    const lg = String(b.login || '').trim().toLowerCase().slice(0, 60);
    const chaves = ['login-' + tipo + ':' + ipDe(req), 'login-' + tipo + '-u:' + lg];
    const ok = [await limite(chaves[0], 12, 900), await limite(chaves[1], 20, 900)];
    const devolve = () => pool.query('UPDATE limites SET n = GREATEST(n - 1, 0) WHERE chave = ANY($1)', [chaves]).catch(() => {});
    if (!ok[0] || !ok[1]) { await devolve(); throw erro(429, 'Muitas tentativas. Espere alguns minutos.'); }
    const tab = tipo === 'op' ? 'operadores' : 'usuarios_grupo';
    const u = /^[a-z0-9][a-z0-9._@-]{2,59}$/.test(lg) ? await um('SELECT * FROM ' + tab + ' WHERE login = $1 AND ativo', [lg]) : null;
    if (!u || !(await confereSenha(u.senha_hash, String(b.senha || '')))) { if (!u) await confereSenha('scrypt$x$x', 'x').catch(() => {}); throw erro(401, 'Usuário ou senha incorretos.'); }
    await devolve();
    await pool.query('UPDATE ' + tab + ' SET ultimo_acesso = now() WHERE id = $1', [u.id]);
    const cookie = await criaSessaoSaas(res, req, tipo, u.id);
    if (tipo === 'op') registra(quemOp(u), 'login', null, { ip: ipDe(req) });
    return json(res, 200, { usuario: visaoUsuario(u, tipo) }, { 'Set-Cookie': cookie });
  }
  const visaoUsuario = (u, tipo) => ({ id: u.id, login: u.login, nome: u.nome, papel: tipo === 'op' ? u.papel : 'grupo', editaSites: tipo === 'op' ? !!u.edita_sites : false, grupoId: u.grupo_id || null, trocarSenha: !!u.trocar_senha });
  async function sair(req, res, tipo) {
    const t = cookies(req)['pp_' + tipo];
    if (t) await pool.query('DELETE FROM sessoes_saas WHERE token_hash = $1', [hash(t)]);
    return json(res, 200, { ok: true }, { 'Set-Cookie': 'pp_' + tipo + '=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' + (seguro(req) ? '; Secure' : '') });
  }
  async function trocaSenha(req, res, tipo, u) {
    const b = await lerCorpo(req, 4096);
    if (!u.trocar_senha && !(await confereSenha(u.senha_hash, String(b.atual || '')))) throw erro(400, 'A senha atual não confere.');
    const prob = problemaSenha(String(b.nova || ''), u.login);
    if (prob) throw erro(400, prob);
    const tab = tipo === 'op' ? 'operadores' : 'usuarios_grupo';
    await pool.query('UPDATE ' + tab + ' SET senha_hash = $2, trocar_senha = false WHERE id = $1', [u.id, await geraHash(String(b.nova))]);
    return json(res, 200, { ok: true });
  }

  /* ======================= "entrar como": link de uso único para a gestão de uma empresa ======================= */
  async function criaEntrada(empresaId, usuario, nome) {
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query("INSERT INTO entradas (token_hash, empresa_id, usuario, nome, expira) VALUES ($1, $2, $3, $4, now() + interval '2 minutes')", [hash(token), empresaId, usuario, nome]);
    pool.query("DELETE FROM entradas WHERE expira < now() - interval '1 day'").catch(() => {});
    return siteUrlDe(empresa(empresaId)) + '/_entrar?t=' + encodeURIComponent(token);
  }
  // no endereço da empresa: troca o link por uma sessão da gestão dela (devolve { usuario, nome } ou null)
  async function consomeEntrada(empresaId, token) {
    const r = await um('UPDATE entradas SET usada = true WHERE token_hash = $1 AND empresa_id = $2 AND NOT usada AND expira > now() RETURNING usuario, nome', [hash(token || ''), empresaId]);
    return r;
  }

  async function previa(empresaId, token) {
    const r = await um('SELECT dados FROM previas WHERE token_hash = $1 AND empresa_id = $2 AND expira > now()', [hash(token || ''), empresaId]);
    return r ? r.dados : null;
  }

  /* ======================= criar empresa ======================= */
  const modeloDe = (tipo) => X.modelos[tipo] ? JSON.parse(JSON.stringify(X.modelos[tipo]())) : null;
  async function criaEmpresa(b, quem) {
    const nome = txt(b.nome, 80);
    if (!nome) throw erro(400, 'Informe o nome da empresa.');
    const slug = String(b.slug || '').trim().toLowerCase();
    if (!SLUG.test(slug) || RESERVADOS.has(slug)) throw erro(400, 'Endereço inválido: use letras minúsculas, números e hífen (ex.: pizzaria-do-joao).');
    if (cache.porSlug.has(slug) || (await um('SELECT 1 FROM empresas WHERE slug = $1', [slug]))) throw erro(409, 'Já existe uma empresa com esse endereço.');
    const tipo = TIPOS.valido(b.tipo);
    const modelo = modeloDe(tipo);
    if (!modelo) throw erro(400, 'O site de ' + tipo + ' ainda não está disponível nesta instalação.');
    const plano = b.planoId ? await um('SELECT * FROM planos WHERE id = $1', [+b.planoId]) : null;
    const grupo = b.grupoId ? await um('SELECT * FROM grupos WHERE id = $1', [+b.grupoId]) : null;
    const cob = await lerConfig('cobranca', COBRANCA_PADRAO);
    const testeDias = b.testeDias != null && b.testeDias !== '' ? Math.max(0, Math.min(90, +b.testeDias || 0)) : cob.testeDias;
    const banco = 'emp_' + slug.replace(/-/g, '_');
    const fone = String(b.telefone || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    const adminLogin = String(b.adminLogin || 'admin').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(adminLogin)) throw erro(400, 'Usuário do administrador inválido (3 a 40 letras, números, ponto, hífen).');
    const senha = senhaProvisoria();
    const existe = await um('SELECT 1 FROM pg_database WHERE datname = $1', [banco]);
    if (existe) throw erro(409, 'Já existe um banco ' + banco + ' no servidor. Escolha outro endereço ou remova o banco antigo.');
    await pool.query('CREATE DATABASE "' + banco + '"');
    let id;
    try {
      id = (await um(`INSERT INTO empresas (slug, nome, tipo, situacao, plano_id, grupo_id, banco, responsavel, email, telefone, documento, dia_vencimento, teste_ate, obs)
        VALUES ($1, $2, $3, 'ativa', $4, $5, $6, $7, $8, $9, $10, $11, CASE WHEN $12::int > 0 THEN (now() AT TIME ZONE 'America/Sao_Paulo')::date + $12::int ELSE NULL END, $13) RETURNING id`,
      [slug, nome, tipo, plano && plano.id, grupo && grupo.id, banco, txt(b.responsavel, 80), txt(b.email, 120).toLowerCase(), fone, txt(b.documento, 20), Math.max(1, Math.min(28, +b.diaVencimento || cob.diaVencimento)), testeDias, txt(b.obs, 500, true)])).id;
      await recarrega();
      // cardápio modelo com o nome e o WhatsApp da empresa; modo teste ligado até a empresa conferir tudo
      modelo.config = Object.assign({}, modelo.config, { nome, whatsapp: /^\d{10,11}$/.test(fone) ? fone : modelo.config.whatsapp, modoTeste: true, endereco: txt(b.endereco, 300) || '', lojaLat: null, lojaLng: null });
      delete modelo.usuarios;
      await X.lojas.inicializa(empresa(id), { login: adminLogin, nome: txt(b.responsavel, 80) || 'Administrador', senha }, modelo, { nome, cor: /^#[0-9a-f]{6}$/i.test(b.cor || '') ? b.cor : '' });
    } catch (e) {
      console.error('criar empresa ' + slug + ':', e.message);
      await X.lojas.descarta(id).catch(() => {});
      if (id) await pool.query('DELETE FROM empresas WHERE id = $1', [id]).catch(() => {});
      await pool.query('DROP DATABASE IF EXISTS "' + banco + '" WITH (FORCE)').catch(() => {});
      await recarrega();
      throw erro(500, 'Não deu para criar a empresa: ' + e.message);
    }
    registra(quem, 'empresa.criada', id, { slug, tipo, plano: plano && plano.codigo, grupo: grupo && grupo.id });
    X.publica({ k: 'empresas' });
    return { empresa: visaoEmpresa(empresa(id)), admin: { login: adminLogin, senha }, site: siteUrlDe(empresa(id)) };
  }
  function visaoEmpresa(e) {
    if (!e) return null;
    return {
      id: e.id, slug: e.slug, nome: e.nome, tipo: e.tipo, situacao: e.situacao, motivo: e.motivo, plano: e.plano_id ? { id: e.plano_id, codigo: e.plano_codigo, nome: e.plano_nome } : null,
      grupoId: e.grupo_id, banco: e.banco, bancoExterno: !!e.banco_url && !e.legado, responsavel: e.responsavel, email: e.email, telefone: e.telefone, documento: e.documento,
      diaVencimento: e.dia_vencimento, testeAte: e.teste_ate, legado: e.legado, padrao: e.padrao, obs: e.obs, criadoEm: e.criado_em,
      dominios: (e.dominios || []).map((d) => ({ dominio: d.dominio, principal: d.principal, verificadoEm: d.verificado_em })),
      recursos: recursosDe(e), planoEfetivo: e._plano ? { id: e._plano.id, codigo: e._plano.codigo, nome: e._plano.nome, doGrupo: !!(e.grupo_id && e._plano.id !== e.plano_id) } : null,
      adicionais: (e._adicionais || []).map(visaoEstado),
      site: siteUrlDe(e), subdominio: X.dominioBase === 'localhost' ? e.slug + '.localhost' : e.slug + '.' + X.dominioBase
    };
  }
  const visaoEstado = (x) => ({ codigo: x.codigo, situacao: x.situacao, faixa: x.faixa, faixaPedida: x.faixa_pedida == null ? null : x.faixa_pedida, testeAte: x.teste_ate ? String(x.teste_ate).slice(0, 10) : null, teveTeste: !!x.teve_teste, cobrarDesde: x.cobrar_desde ? String(x.cobrar_desde).slice(0, 10) : null, pedidoEm: x.pedido_em, pedidoPor: x.pedido_por, pedidoObs: x.pedido_obs, atualizadoEm: x.atualizado_em });
  const visaoAdicional = (a) => ({ codigo: a.codigo, nome: a.nome, descricao: a.descricao, preco: +a.preco, faixas: (a.faixas || []).map((f) => ({ mesas: +f.mesas || 0, preco: +f.preco || 0 })), requer: a.requer, tipos: a.tipos || [], testeDias: a.teste_dias, ativo: a.ativo });
  const rotuloFaixa = (ad, i) => { const f = ((ad && ad.faixas) || [])[i]; return !f ? '' : +f.mesas > 0 ? 'até ' + f.mesas + ' mesas' : 'mesas sem limite'; };
  const nomeTipo = TIPOS.plural;

  /* ======================= módulos adicionais (Salão, Rodízio) ======================= */
  // o lojista pede na gestão: na primeira vez já ganha o teste grátis; depois, fica o pedido para o portal decidir
  async function pedeAdicional(e, codigo, b, quem) {
    const ad = cache.catalogo.get(codigo);
    if (!ad || !ad.ativo) throw erro(404, 'Módulo não encontrado.');
    if (Array.isArray(ad.tipos) && ad.tipos.length && !ad.tipos.includes(e.tipo)) throw erro(400, 'Este módulo não está disponível para ' + nomeTipo(e.tipo) + '.');
    const rec = recursosDe(e);
    if (ad.requer && !rec[ad.requer].ligado) throw erro(409, 'Ative primeiro o módulo ' + ((cache.catalogo.get(ad.requer) || {}).nome || ad.requer) + '.');
    const atual = (e._adicionais || []).find((x) => x.codigo === codigo);
    const faixa = Math.max(0, Math.min(Math.max(0, (ad.faixas || []).length - 1), Math.round(+(b.faixa !== undefined ? b.faixa : atual ? atual.faixa : 0) || 0)));
    // já ativo: só cabe pedir outra faixa (ampliar as mesas), que o portal aprova
    if (rec[codigo].ligado && !rec[codigo].teste && (!(ad.faixas || []).length || faixa === +atual.faixa)) throw erro(409, 'Este módulo já está ativo.');
    const obs = txt(b.obs, 300, true);
    let r;
    if (!atual || !atual.teve_teste) {
      r = await um(`INSERT INTO empresa_adicionais (empresa_id, codigo, situacao, faixa, teste_ate, teve_teste, pedido_em, pedido_por, pedido_obs, atualizado_em)
        VALUES ($1, $2, 'teste', $3, $4::date, true, now(), $5, $6, now())
        ON CONFLICT (empresa_id, codigo) DO UPDATE SET situacao = 'teste', faixa = excluded.faixa, teste_ate = excluded.teste_ate, teve_teste = true, pedido_em = now(), pedido_por = excluded.pedido_por, pedido_obs = excluded.pedido_obs, atualizado_em = now()
        RETURNING *`, [e.id, codigo, faixa, somaDias(hojeSP(), Math.max(1, ad.teste_dias || 30)), quem, obs]);
      registra('loja:' + quem, 'adicional.teste', e.id, { codigo, faixa, ate: r.teste_ate });
    } else {
      r = await um(`INSERT INTO empresa_adicionais (empresa_id, codigo, situacao, faixa, pedido_em, pedido_por, pedido_obs, atualizado_em) VALUES ($1, $2, 'pedido', $3, now(), $4, $5, now())
        ON CONFLICT (empresa_id, codigo) DO UPDATE SET situacao = CASE WHEN empresa_adicionais.situacao IN ('ativo', 'teste') THEN empresa_adicionais.situacao ELSE 'pedido' END,
          faixa = CASE WHEN empresa_adicionais.situacao IN ('ativo', 'teste') THEN empresa_adicionais.faixa ELSE excluded.faixa END,
          faixa_pedida = CASE WHEN empresa_adicionais.situacao IN ('ativo', 'teste') AND excluded.faixa <> empresa_adicionais.faixa THEN excluded.faixa ELSE NULL END, pedido_em = now(), pedido_por = excluded.pedido_por, pedido_obs = excluded.pedido_obs, atualizado_em = now()
        RETURNING *`, [e.id, codigo, faixa, quem, obs]);
      registra('loja:' + quem, 'adicional.pedido', e.id, { codigo, faixa });
    }
    await recarrega(); X.publica({ k: 'empresas' });
    avisaOperadores('Pedido de ativação: ' + ad.nome + ' · ' + e.nome, e.nome + ' pediu o módulo ' + ad.nome + ((ad.faixas || []).length ? ' (' + rotuloFaixa(ad, faixa) + ')' : '') + '.' +
      (r.situacao === 'teste' ? ' O teste grátis vai até ' + dataBR(r.teste_ate) + '.' : '') + (obs ? '\n\nObservação: ' + obs : '') + '\n\nDecida no portal, em Adicionais.').catch((er) => console.error('aviso de pedido:', er.message));
    return visaoEstado(r);
  }
  async function avisaOperadores(assunto, texto) {
    const cob = await lerConfig('cobranca', COBRANCA_PADRAO);
    if (!cob.emailAvisos) return;
    await email.envia({ para: cob.emailAvisos, assunto, ola: 'Olá!', texto });
  }
  // o portal decide: dar ou estender teste, ativar (cobrança a partir da fatura seguinte), trocar a faixa ou desligar
  async function mudaAdicional(e, codigo, b, quem) {
    const ad = cache.catalogo.get(codigo);
    if (!ad) throw erro(404, 'Módulo não encontrado.');
    const acao = b.acao;
    if (!['teste', 'ativar', 'desligar', 'faixa'].includes(acao)) throw erro(400, 'ação inválida');
    if (acao !== 'desligar' && Array.isArray(ad.tipos) && ad.tipos.length && !ad.tipos.includes(e.tipo)) throw erro(400, 'Este módulo não está disponível para ' + nomeTipo(e.tipo) + '.');
    const rec = recursosDe(e);
    if ((acao === 'teste' || acao === 'ativar') && ad.requer && !rec[ad.requer].ligado) throw erro(409, 'Ligue primeiro o módulo ' + ((cache.catalogo.get(ad.requer) || {}).nome || ad.requer) + '.');
    const atual = (e._adicionais || []).find((x) => x.codigo === codigo);
    const faixa = b.faixa !== undefined && b.faixa !== null && b.faixa !== '' ? Math.max(0, Math.min(Math.max(0, (ad.faixas || []).length - 1), Math.round(+b.faixa || 0))) : atual ? (atual.faixa_pedida != null ? atual.faixa_pedida : atual.faixa) : 0;
    const hoje = hojeSP();
    let r;
    if (acao === 'teste') {
      const dias = Math.max(1, Math.min(120, Math.round(+b.dias || ad.teste_dias || 30)));
      const base = atual && atual.situacao === 'teste' && atual.teste_ate && String(atual.teste_ate).slice(0, 10) >= hoje ? String(atual.teste_ate).slice(0, 10) : hoje;
      r = await um(`INSERT INTO empresa_adicionais (empresa_id, codigo, situacao, faixa, teste_ate, teve_teste, atualizado_em) VALUES ($1, $2, 'teste', $3, $4::date, true, now())
        ON CONFLICT (empresa_id, codigo) DO UPDATE SET situacao = 'teste', faixa = excluded.faixa, teste_ate = excluded.teste_ate, teve_teste = true, pedido_em = NULL, faixa_pedida = NULL, atualizado_em = now() RETURNING *`, [e.id, codigo, faixa, somaDias(base, dias)]);
    } else if (acao === 'ativar') {
      // a cobrança começa na fatura seguinte; quem está em teste só paga depois do fim do teste
      const fimTeste = atual && atual.situacao === 'teste' && atual.teste_ate ? somaDias(String(atual.teste_ate).slice(0, 10), 1) : null;
      const desde = fimTeste && fimTeste > hoje ? fimTeste : somaDias(hoje, 1);
      r = await um(`INSERT INTO empresa_adicionais (empresa_id, codigo, situacao, faixa, cobrar_desde, atualizado_em) VALUES ($1, $2, 'ativo', $3, $4::date, now())
        ON CONFLICT (empresa_id, codigo) DO UPDATE SET situacao = 'ativo', faixa = excluded.faixa, pedido_em = NULL, faixa_pedida = NULL, cobrar_desde = CASE WHEN empresa_adicionais.situacao = 'ativo' THEN empresa_adicionais.cobrar_desde ELSE excluded.cobrar_desde END, atualizado_em = now() RETURNING *`, [e.id, codigo, faixa, desde]);
    } else if (acao === 'faixa') {
      if (!atual) throw erro(409, 'O módulo ainda não foi ligado nesta empresa.');
      r = await um('UPDATE empresa_adicionais SET faixa = $3, faixa_pedida = NULL, pedido_em = NULL, atualizado_em = now() WHERE empresa_id = $1 AND codigo = $2 RETURNING *', [e.id, codigo, faixa]);
    } else {
      if (!atual) throw erro(409, 'O módulo não está ligado nesta empresa.');
      r = await um("UPDATE empresa_adicionais SET situacao = 'desligado', pedido_em = NULL, atualizado_em = now() WHERE empresa_id = $1 AND codigo = $2 RETURNING *", [e.id, codigo]);
      // o que depende dele desliga junto (sem Salão não há Rodízio)
      for (const dep of cache.catalogo.values()) if (dep.requer === codigo) await pool.query("UPDATE empresa_adicionais SET situacao = 'desligado', pedido_em = NULL, atualizado_em = now() WHERE empresa_id = $1 AND codigo = $2 AND situacao <> 'desligado'", [e.id, dep.codigo]);
    }
    registra(quem, 'adicional.' + acao, e.id, { codigo, faixa, testeAte: r.teste_ate, cobrarDesde: r.cobrar_desde });
    await recarrega(); X.publica({ k: 'empresas' });
    return visaoEstado(r);
  }

  async function mudaSituacao(id, situacao, motivo, quem) {
    const e = empresa(id);
    if (!e) throw erro(404, 'empresa não encontrada');
    if (!['ativa', 'suspensa', 'cancelada'].includes(situacao)) throw erro(400, 'situação inválida');
    await pool.query('UPDATE empresas SET situacao = $2, motivo = $3, atualizado_em = now() WHERE id = $1', [id, situacao, situacao === 'ativa' ? '' : motivo || '']);
    registra(quem, 'empresa.' + situacao, id, { motivo });
    await recarrega();
    X.publica({ k: 'empresas' });
  }

  /* ======================= domínio próprio ======================= */
  async function verificaDominio(d) {
    // o DNS do domínio tem de apontar para este servidor: CNAME para o subdomínio ou A para o mesmo IP do admin
    const dns = require('dns').promises;
    const alvo = X.dominioBase === 'localhost' ? null : 'admin.' + X.dominioBase;
    try {
      const [a, b] = await Promise.all([dns.resolve4(d).catch(() => []), alvo ? dns.resolve4(alvo).catch(() => []) : []]);
      if (a.length && b.length && a.some((ip) => b.includes(ip))) return { ok: true, ips: a };
      const cn = await dns.resolveCname(d).catch(() => []);
      if (cn.some((x) => x.toLowerCase().endsWith('.' + X.dominioBase))) return { ok: true, cname: cn };
      return { ok: false, ips: a, esperado: b };
    } catch (e) { return { ok: false, erro: e.message }; }
  }

  /* ======================= planos, faturas e Mercado Pago ======================= */
  const hojeSP = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const somaDias = (dia, n) => { const d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const difDias = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
  const vencimentoDe = (comp, dia) => { const [a, m] = comp.split('-').map(Number); const ult = new Date(Date.UTC(a, m, 0)).getUTCDate(); return comp + '-' + String(Math.min(dia, ult)).padStart(2, '0'); };
  const brl = (v) => 'R$ ' + (+v || 0).toFixed(2).replace('.', ',');
  const dataBR = (d) => (d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(0, 4) : '');

  async function mpConfig() {
    const c = await lerConfig('mercadopago', null);
    if (!c || !c.ativo || !c.token) return null;
    const token = decifra(c.token);
    return token ? { token, segredo: c.segredo ? decifra(c.segredo) : '', api: process.env.MP_API_URL || 'https://api.mercadopago.com' } : null;
  }
  async function mpChama(cfg, met, caminho, corpo, idem) {
    const r = await fetch(cfg.api + caminho, { method: met, headers: Object.assign({ Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' }, idem ? { 'X-Idempotency-Key': idem } : {}), body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('Mercado Pago ' + r.status + ': ' + (j.message || j.error || 'erro'));
    return j;
  }
  // link de pagamento (Checkout Pro: o cliente escolhe Pix, boleto ou cartão); a fatura volta pelo webhook
  async function linkPagamento(f) {
    if (f.mp_link || f.situacao !== 'aberta') return f.mp_link || null;
    const cfg = await mpConfig();
    if (!cfg) return null;
    const pref = await mpChama(cfg, 'POST', '/checkout/preferences', {
      items: [{ id: 'fatura-' + f.id, title: f.descricao.slice(0, 250), quantity: 1, currency_id: 'BRL', unit_price: +f.valor }],
      external_reference: 'fatura:' + f.id,
      notification_url: urlPortal() + '/_saas/mp/webhook',
      back_urls: { success: urlPortal() + '/pago', pending: urlPortal() + '/pago', failure: urlPortal() + '/pago' },
      date_of_expiration: new Date(Date.parse(somaDias(String(f.vencimento).slice(0, 10), 60) + 'T23:59:00-03:00')).toISOString(),
      payment_methods: { installments: 1 }
    }, 'fatura-' + f.id);
    const link = pref.init_point || pref.sandbox_init_point || null;
    await pool.query('UPDATE faturas SET mp_preferencia = $2, mp_link = $3 WHERE id = $1', [f.id, String(pref.id || ''), link]);
    return link;
  }
  // baixa: marca paga e reativa quem estava suspenso só por falta de pagamento (se não houver outra fatura vencida além do prazo)
  async function baixa(faturaId, forma, quem, extra) {
    const f = await um("UPDATE faturas SET situacao = 'paga', pago_em = now(), forma = $2, mp_pagamento = COALESCE($3, mp_pagamento) WHERE id = $1 AND situacao = 'aberta' RETURNING *", [faturaId, forma, (extra && extra.mpPagamento) || null]);
    if (!f) return null;
    registra(quem, 'fatura.paga', f.empresa_id, { fatura: f.id, valor: f.valor, forma }, f.grupo_id);
    const cob = await lerConfig('cobranca', COBRANCA_PADRAO);
    const ids = f.grupo_id ? (await todos('SELECT id FROM empresas WHERE grupo_id = $1', [f.grupo_id])).map((x) => x.id) : [f.empresa_id];
    for (const id of ids) {
      const e = empresa(id);
      if (!e || e.situacao !== 'suspensa' || e.motivo !== 'pagamento') continue;
      const pend = await um("SELECT 1 FROM faturas WHERE situacao = 'aberta' AND (empresa_id = $1 OR grupo_id = $2) AND vencimento < $3::date - $4::int", [id, e.grupo_id || 0, hojeSP(), cob.diasSuspensao]);
      if (!pend) await mudaSituacao(id, 'ativa', '', 'sistema');
    }
    emailDaFatura(f, 'paga').catch(() => {});
    return f;
  }
  async function destinatarioDe(f) {
    if (f.grupo_id) { const g = await um('SELECT nome, email, responsavel FROM grupos WHERE id = $1', [f.grupo_id]); return g && g.email ? { email: g.email, nome: g.responsavel || g.nome } : null; }
    const e = empresa(f.empresa_id);
    return e && e.email ? { email: e.email, nome: e.responsavel || e.nome } : null;
  }
  async function emailDaFatura(f, tipo) {
    const para = await destinatarioDe(f);
    if (!para) return;
    const link = tipo === 'paga' ? null : await linkPagamento(f).catch(() => null);
    const t = {
      emitida: ['Fatura de ' + f.descricao + ': ' + brl(f.valor), 'Sua fatura de ' + brl(f.valor) + ' (' + f.descricao + ') vence em ' + dataBR(f.vencimento) + '.'],
      vence: ['Sua fatura vence hoje: ' + brl(f.valor), 'A fatura de ' + brl(f.valor) + ' (' + f.descricao + ') vence hoje, ' + dataBR(f.vencimento) + '.'],
      atraso: ['Fatura em atraso: ' + brl(f.valor), 'A fatura de ' + brl(f.valor) + ' (' + f.descricao + ') venceu em ' + dataBR(f.vencimento) + '. Para evitar a suspensão do site, faça o pagamento.'],
      suspensa: ['Site suspenso por falta de pagamento', 'O site foi suspenso porque a fatura de ' + brl(f.valor) + ' (' + f.descricao + '), vencida em ' + dataBR(f.vencimento) + ', não foi paga. Assim que o pagamento for confirmado, ele volta sozinho.'],
      paga: ['Pagamento recebido: ' + brl(f.valor), 'Recebemos o pagamento da fatura de ' + brl(f.valor) + ' (' + f.descricao + '). Obrigado!']
    }[tipo];
    if (!t) return;
    await email.envia({ para: para.email, assunto: t[0], ola: 'Olá, ' + String(para.nome).split(/\s+/)[0] + '!', texto: t[1] + (link ? '\n\nPagar (Pix, boleto ou cartão): ' + link : '') });
  }

  // rotina diária (o server.js chama a cada hora; a trava faz uma instância só trabalhar)
  async function rotina() {
    const c = await pool.connect();
    let travou = false;
    try {
      travou = (await c.query('SELECT pg_try_advisory_lock(727101) AS ok')).rows[0].ok;
      if (!travou) return;
      const hoje = hojeSP(), comp = hoje.slice(0, 7);
      const cob = await lerConfig('cobranca', COBRANCA_PADRAO);
      // 0) testes de módulos que venceram sem contratar: desligados (o portal pode dar mais dias ou ativar)
      const vencidos = await todos("UPDATE empresa_adicionais SET situacao = 'desligado', atualizado_em = now() WHERE situacao = 'teste' AND teste_ate < $1::date RETURNING empresa_id, codigo, teste_ate", [hoje]);
      for (const v of vencidos) registra('sistema', 'adicional.fim-teste', v.empresa_id, { codigo: v.codigo, testeAte: v.teste_ate });
      if (vencidos.length) { await recarrega(); X.publica({ k: 'empresas' }); }
      // 1) faturas do mês: plano + módulos adicionais contratados (cada parte numa linha da fatura)
      const ini = comp + '-01';
      const itensAdicionais = (e) => (e._adicionais || []).filter((x) => x.situacao === 'ativo' && (!x.cobrar_desde || String(x.cobrar_desde).slice(0, 10) <= ini)).map((x) => {
        const ad = cache.catalogo.get(x.codigo);
        if (!ad || (Array.isArray(ad.tipos) && ad.tipos.length && !ad.tipos.includes(e.tipo))) return null;
        const valor = REC.precoDoAdicional(ad, x.faixa);
        return valor > 0 ? { tipo: 'adicional', codigo: x.codigo, nome: ad.nome + ((ad.faixas || []).length ? ' (' + rotuloFaixa(ad, x.faixa) + ')' : ''), loja: e.nome, valor } : null;
      }).filter(Boolean);
      const soma = (it) => Math.round(it.reduce((t, x) => t + x.valor, 0) * 100) / 100;
      const descreve = (it, quem) => it.map((x) => (x.tipo === 'plano' ? 'Plano ' + x.nome : x.nome)).filter((v, i, a) => a.indexOf(v) === i).join(' + ') + ' · ' + quem + ' · ' + comp.slice(5) + '/' + comp.slice(0, 4);
      const planosPorId = new Map((await todos('SELECT * FROM planos')).map((p) => [p.id, p]));
      const jaTem = new Set((await todos("SELECT empresa_id, grupo_id FROM faturas WHERE competencia = $1 AND situacao <> 'cancelada'", [comp])).map((f) => (f.empresa_id ? 'e' + f.empresa_id : 'g' + f.grupo_id)));
      for (const e of listaEmpresas()) {
        if (e.grupo_id || e.situacao === 'cancelada' || jaTem.has('e' + e.id)) continue;
        const venc = vencimentoDe(comp, e.dia_vencimento);
        if (e.teste_ate && String(e.teste_ate).slice(0, 10) >= venc) continue; // empresa ainda no teste grátis
        const pl = e.plano_id && planosPorId.get(e.plano_id);
        const itens = (pl && +pl.preco > 0 ? [{ tipo: 'plano', codigo: pl.codigo, nome: pl.nome, loja: e.nome, valor: +pl.preco }] : []).concat(itensAdicionais(e));
        if (!itens.length) continue;
        const f = await um('INSERT INTO faturas (empresa_id, competencia, descricao, valor, vencimento, itens) VALUES ($1, $2, $3, $4, $5, $6::jsonb) ON CONFLICT DO NOTHING RETURNING *',
          [e.id, comp, descreve(itens, e.nome).slice(0, 250), soma(itens), venc, JSON.stringify(itens)]);
        if (f) { registra('sistema', 'fatura.emitida', e.id, { fatura: f.id, valor: f.valor }); emailDaFatura(f, 'emitida').catch((er) => console.error('email fatura:', er.message)); }
      }
      const grupos = await todos('SELECT g.*, p.preco, p.por_loja, p.nome AS plano_nome, p.codigo AS plano_codigo FROM grupos g LEFT JOIN planos p ON p.id = g.plano_id');
      for (const g of grupos) {
        if (jaTem.has('g' + g.id)) continue;
        const lojas = listaEmpresas().filter((e) => e.grupo_id === g.id && e.situacao !== 'cancelada');
        if (!lojas.length) continue;
        const itens = [];
        if (+g.preco > 0) {
          if (g.por_loja) for (const e of lojas) itens.push({ tipo: 'plano', codigo: g.plano_codigo, nome: g.plano_nome, loja: e.nome, valor: +g.preco });
          else itens.push({ tipo: 'plano', codigo: g.plano_codigo, nome: g.plano_nome, loja: g.nome, valor: +g.preco });
        }
        for (const e of lojas) itens.push(...itensAdicionais(e));
        if (!itens.length) continue;
        const f = await um('INSERT INTO faturas (grupo_id, competencia, descricao, valor, vencimento, itens) VALUES ($1, $2, $3, $4, $5, $6::jsonb) ON CONFLICT DO NOTHING RETURNING *',
          [g.id, comp, descreve(itens, g.nome + ' (' + lojas.length + (lojas.length > 1 ? ' lojas' : ' loja') + ')').slice(0, 250), soma(itens), vencimentoDe(comp, g.dia_vencimento), JSON.stringify(itens)]);
        if (f) { registra('sistema', 'fatura.emitida', null, { fatura: f.id, valor: f.valor }, g.id); emailDaFatura(f, 'emitida').catch((er) => console.error('email fatura:', er.message)); }
      }
      // 2) vencendo hoje, em atraso e suspensão
      const abertas = await todos("SELECT * FROM faturas WHERE situacao = 'aberta' AND vencimento <= $1", [hoje]);
      for (const f of abertas) {
        const dias = difDias(String(f.vencimento).slice(0, 10), hoje);
        const av = f.avisos || {};
        const marca = (k) => pool.query("UPDATE faturas SET avisos = avisos || jsonb_build_object($2::text, now()) WHERE id = $1", [f.id, k]);
        if (dias === 0 && !av.vence) { await marca('vence'); emailDaFatura(f, 'vence').catch(() => {}); }
        if (dias >= cob.diasAviso && !av.atraso) { await marca('atraso'); emailDaFatura(f, 'atraso').catch(() => {}); }
        if (cob.diasSuspensao > 0 && dias >= cob.diasSuspensao) {
          const ids = f.grupo_id ? (await todos('SELECT id FROM empresas WHERE grupo_id = $1', [f.grupo_id])).map((x) => x.id) : [f.empresa_id];
          let suspendeu = false;
          for (const id of ids) { const e = empresa(id); if (e && e.situacao === 'ativa') { await mudaSituacao(id, 'suspensa', 'pagamento', 'sistema'); suspendeu = true; } }
          if (suspendeu && !av.suspensa) { await marca('suspensa'); emailDaFatura(f, 'suspensa').catch(() => {}); }
        }
      }
      await pool.query('DELETE FROM sessoes_saas WHERE expira < now()');
      await pool.query("DELETE FROM limites WHERE inicio < now() - interval '1 day'");
    } finally {
      if (travou) await c.query('SELECT pg_advisory_unlock(727101)').catch(() => {});
      c.release();
    }
  }

  // o que a gestão da empresa mostra sobre a assinatura (faixa de aviso e link para pagar)
  async function assinatura(e) {
    const cob = await lerConfig('cobranca', COBRANCA_PADRAO);
    const hoje = hojeSP();
    const fs_ = await todos("SELECT * FROM faturas WHERE situacao = 'aberta' AND (empresa_id = $1 OR ($2::bigint IS NOT NULL AND grupo_id = $2)) ORDER BY vencimento", [e.id, e.grupo_id]);
    const faturas = [];
    for (const f of fs_) {
      const dias = difDias(String(f.vencimento).slice(0, 10), hoje);
      faturas.push({ id: f.id, descricao: f.descricao, valor: +f.valor, vencimento: String(f.vencimento).slice(0, 10), diasAtraso: Math.max(0, dias), link: await linkPagamento(f).catch(() => null) || f.mp_link || null });
    }
    const atrasada = faturas.find((f) => f.diasAtraso >= cob.diasAviso);
    const rec = recursosDe(e);
    const adicionais = Array.from(cache.catalogo.values()).filter((a) => a.ativo && (!Array.isArray(a.tipos) || !a.tipos.length || a.tipos.includes(e.tipo))).map((a) => {
      const x = (e._adicionais || []).find((y) => y.codigo === a.codigo);
      return Object.assign(visaoAdicional(a), { estado: x ? visaoEstado(x) : null, ligado: !!(rec[a.codigo] && rec[a.codigo].ligado), teste: !!(rec[a.codigo] && rec[a.codigo].teste), podeTestar: !x || !x.teve_teste });
    });
    return {
      recursos: rec, adicionais, planoEfetivo: e._plano ? e._plano.nome : null,
      situacao: e.situacao, motivo: e.motivo, plano: e.plano_nome || null, testeAte: e.teste_ate ? String(e.teste_ate).slice(0, 10) : null, grupo: !!e.grupo_id,
      faturas, aviso: e.situacao === 'suspensa' ? 'suspensa' : atrasada ? 'atraso' : null,
      suspendeEm: atrasada && cob.diasSuspensao > 0 ? somaDias(atrasada.vencimento, cob.diasSuspensao) : null
    };
  }

  // webhook do Mercado Pago: confere a assinatura (x-signature) quando há chave secreta e busca o pagamento na API
  async function webhookMp(req, res, url) {
    const cfg = await mpConfig();
    let corpo = {};
    try { corpo = await lerCorpo(req, 64 * 1024); } catch (e) { /* MP às vezes manda sem corpo */ }
    const dataId = String(url.searchParams.get('data.id') || (corpo.data && corpo.data.id) || url.searchParams.get('id') || '');
    const tipo = String(url.searchParams.get('type') || corpo.type || url.searchParams.get('topic') || '');
    if (!cfg) return json(res, 200, { ignorado: 'mercado pago desligado' });
    if (cfg.segredo) {
      const sig = String(req.headers['x-signature'] || ''), reqId = String(req.headers['x-request-id'] || '');
      const ts = (sig.match(/ts=([^,]+)/) || [])[1], v1 = (sig.match(/v1=([a-f0-9]+)/) || [])[1];
      const manifesto = 'id:' + dataId.toLowerCase() + ';request-id:' + reqId + ';ts:' + ts + ';';
      const esperado = crypto.createHmac('sha256', cfg.segredo).update(manifesto).digest('hex');
      if (!ts || !v1 || v1.length !== esperado.length || !crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(esperado))) { console.error('webhook MP: assinatura inválida'); return json(res, 401, { erro: 'assinatura inválida' }); }
    }
    if (!/payment/.test(tipo) || !/^\d{1,30}$/.test(dataId)) return json(res, 200, { ignorado: tipo || 'sem tipo' });
    const p = await mpChama(cfg, 'GET', '/v1/payments/' + dataId);
    const m = String(p.external_reference || '').match(/^fatura:(\d+)$/);
    if (m && p.status === 'approved') {
      const f = await um('SELECT * FROM faturas WHERE id = $1', [+m[1]]);
      if (f && Math.abs(+p.transaction_amount - +f.valor) < 0.01) await baixa(f.id, 'mercadopago:' + (p.payment_method_id || p.payment_type_id || ''), 'mercadopago', { mpPagamento: String(p.id) });
      else if (f) console.error('webhook MP: valor diferente na fatura ' + f.id + ' (' + p.transaction_amount + ')');
    }
    return json(res, 200, { ok: true });
  }

  /* ======================= grupos: resumo de todas as lojas ======================= */
  async function resumoGrupo(grupoId, de, ate) {
    const es = listaEmpresas().filter((e) => e.grupo_id === grupoId && e.situacao !== 'cancelada');
    const lojas = await Promise.all(es.map(async (e) => {
      try {
        const r = await X.lojas.consulta(e, `SELECT dia, COUNT(*) FILTER (WHERE status <> 'cancelado') AS pedidos, COALESCE(SUM(total) FILTER (WHERE status <> 'cancelado'), 0) AS vendas,
            COUNT(*) FILTER (WHERE status = 'cancelado') AS cancelados, COUNT(*) FILTER (WHERE status NOT IN ('concluido', 'cancelado')) AS abertos
          FROM pedidos WHERE dia BETWEEN $1 AND $2 AND NOT demo GROUP BY dia ORDER BY dia`, [de, ate]);
        const t = r.reduce((a, x) => ({ pedidos: a.pedidos + +x.pedidos, vendas: a.vendas + +x.vendas, cancelados: a.cancelados + +x.cancelados, abertos: a.abertos + +x.abertos }), { pedidos: 0, vendas: 0, cancelados: 0, abertos: 0 });
        return { id: e.id, nome: e.nome, slug: e.slug, tipo: e.tipo, situacao: e.situacao, site: siteUrlDe(e), dias: r.map((x) => ({ dia: x.dia, pedidos: +x.pedidos, vendas: +x.vendas })), ...t, ticket: t.pedidos ? t.vendas / t.pedidos : 0 };
      } catch (er) { return { id: e.id, nome: e.nome, slug: e.slug, tipo: e.tipo, situacao: e.situacao, erro: 'sem conexão com o banco da loja' }; }
    }));
    return { de, ate, lojas };
  }

  /* ======================= rotas ======================= */
  const id = (s) => (/^\d{1,18}$/.test(s) ? +s : 0);
  async function rotaPortal(req, res, url) {
    const p = url.pathname, m = req.method;
    if ((m === 'GET' || m === 'HEAD') && (p === '/' || p === '/pago')) return X.enviaArquivo(req, res, X.paginas.portal);
    if (p === '/api/portal/login' && m === 'POST') return login(req, res, 'op');
    if (p === '/api/portal/sair' && m === 'POST') return sair(req, res, 'op');
    if (p === '/api/portal/eu' && m === 'GET') {
      const o = await sessaoSaas(req, 'op');
      return json(res, 200, { usuario: o ? visaoUsuario(o, 'op') : null, produto: X.produto, dominioBase: X.dominioBase });
    }
    if (p === '/api/portal/senha' && m === 'POST') { const o = await sessaoSaas(req, 'op'); if (!o) throw erro(401, 'entre de novo'); return trocaSenha(req, res, 'op', o); }
    if (p.startsWith('/api/ajustes/email')) return email.rota(req, res, url);
    if (!p.startsWith('/api/portal/')) throw erro(404, 'rota não encontrada');
    const op = await exigeOperador(req);
    const quem = quemOp(op);
    const admin = () => { if (op.papel !== 'admin') throw erro(403, 'só operadores administradores'); };
    // página do produto e vitrine (nome, frase, contato, empresas da vitrine, simulador): vitrine.js
    if (p === '/api/portal/vitrine' && X.vitrine) { admin(); return X.vitrine.rotaPortal(req, res, url, op); }
    // quem pediu contato pelo formulário da página do produto
    if (p.startsWith('/api/portal/interessados') && X.vitrine) { admin(); return X.vitrine.rotaInteressados(req, res, url, op); }
    // o que a página do produto mediu (visitas, cliques, uso da calculadora, formulários)
    if (p === '/api/portal/medicao' && X.vitrine) { admin(); return X.vitrine.rotaMedicao(req, res, url); }
    let mt;

    // painel
    if (p === '/api/portal/resumo' && m === 'GET') {
      const es = listaEmpresas();
      const hoje = hojeSP();
      const [abertas, mes, planos] = await Promise.all([
        todos("SELECT f.*, e.nome AS empresa_nome, g.nome AS grupo_nome FROM faturas f LEFT JOIN empresas e ON e.id = f.empresa_id LEFT JOIN grupos g ON g.id = f.grupo_id WHERE f.situacao = 'aberta' ORDER BY f.vencimento"),
        um("SELECT COALESCE(SUM(valor) FILTER (WHERE situacao = 'paga'), 0) AS recebido, COALESCE(SUM(valor) FILTER (WHERE situacao <> 'cancelada'), 0) AS faturado FROM faturas WHERE competencia = $1", [hoje.slice(0, 7)]),
        todos('SELECT * FROM planos ORDER BY ordem')
      ]);
      const mensalPlanos = es.filter((e) => e.situacao === 'ativa' && !e.grupo_id).reduce((s, e) => { const pl = planos.find((x) => x.id === e.plano_id); return s + (pl ? +pl.preco : 0); }, 0);
      // adicionais contratados (os que ainda estão no teste entram na previsão: viram fatura no mês seguinte ao fim)
      const mensalAdicionais = es.filter((e) => e.situacao === 'ativa').reduce((s, e) => s + (e._adicionais || []).filter((x) => x.situacao === 'ativo').reduce((t, x) => t + REC.precoDoAdicional(cache.catalogo.get(x.codigo), x.faixa), 0), 0);
      const mensal = mensalPlanos + mensalAdicionais;
      const pedidosAtivacao = [];
      for (const e of es) for (const x of e._adicionais || []) if (x.pedido_em && (x.situacao === 'pedido' || x.situacao === 'teste' || (x.situacao === 'ativo' && x.faixa_pedida != null))) pedidosAtivacao.push({ empresaId: e.id, empresa: e.nome, codigo: x.codigo, faixa: x.faixa, faixaPedida: x.faixa_pedida == null ? null : x.faixa_pedida, nome: (cache.catalogo.get(x.codigo) || {}).nome || x.codigo, situacao: x.situacao, testeAte: x.teste_ate ? String(x.teste_ate).slice(0, 10) : null, pedidoEm: x.pedido_em, pedidoObs: x.pedido_obs || '' });
      pedidosAtivacao.sort((a, b) => String(b.pedidoEm).localeCompare(String(a.pedidoEm)));
      return json(res, 200, {
        empresas: { total: es.length, ativas: es.filter((e) => e.situacao === 'ativa').length, suspensas: es.filter((e) => e.situacao === 'suspensa').length, emTeste: es.filter((e) => e.teste_ate && String(e.teste_ate).slice(0, 10) >= hoje).length, pizzarias: es.filter((e) => e.tipo === 'pizzaria').length, hamburguerias: es.filter((e) => e.tipo === 'hamburgueria').length, restaurantes: es.filter((e) => e.tipo === 'restaurante').length },
        receita: { mensalPrevista: mensal, mensalPlanos, mensalAdicionais, recebidoMes: +mes.recebido, faturadoMes: +mes.faturado },
        atrasadas: abertas.filter((f) => String(f.vencimento).slice(0, 10) < hoje).map((f) => ({ id: f.id, descricao: f.descricao, valor: +f.valor, vencimento: String(f.vencimento).slice(0, 10), dias: difDias(String(f.vencimento).slice(0, 10), hoje), empresa: f.empresa_nome, grupo: f.grupo_nome })),
        mercadoPago: !!(await mpConfig()),
        pedidosAtivacao
      });
    }
    // empresas
    if (p === '/api/portal/empresas' && m === 'GET') return json(res, 200, { empresas: listaEmpresas().sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map(visaoEmpresa) });
    if (p === '/api/portal/empresas' && m === 'POST') { admin(); const b = await lerCorpo(req, 16 * 1024); return json(res, 201, await criaEmpresa(b, quem)); }
    if ((mt = p.match(/^\/api\/portal\/empresas\/(\d+)$/))) {
      const e = empresa(id(mt[1]));
      if (!e) throw erro(404, 'empresa não encontrada');
      if (m === 'GET') {
        const [faturas, reg, saude] = await Promise.all([
          todos('SELECT * FROM faturas WHERE empresa_id = $1 OR ($2::bigint IS NOT NULL AND grupo_id = $2) ORDER BY competencia DESC, id DESC LIMIT 36', [e.id, e.grupo_id]),
          todos('SELECT * FROM registro WHERE empresa_id = $1 ORDER BY em DESC LIMIT 60', [e.id]),
          X.lojas.saude(e).catch((er) => ({ erro: er.message }))
        ]);
        return json(res, 200, { empresa: visaoEmpresa(e), faturas, registro: reg, saude });
      }
      if (m === 'PATCH') {
        admin();
        const b = await lerCorpo(req, 16 * 1024);
        const campos = [], vals = [e.id];
        const poe = (col, v) => { vals.push(v); campos.push(col + ' = $' + vals.length); };
        if (b.nome !== undefined) { const n = txt(b.nome, 80); if (!n) throw erro(400, 'nome vazio'); poe('nome', n); }
        for (const [k, col, max] of [['responsavel', 'responsavel', 80], ['email', 'email', 120], ['documento', 'documento', 20], ['obs', 'obs', 500]]) if (b[k] !== undefined) poe(col, k === 'email' ? txt(b[k], max).toLowerCase() : txt(b[k], max, k === 'obs'));
        if (b.telefone !== undefined) poe('telefone', String(b.telefone || '').replace(/\D/g, '').slice(0, 13));
        if (b.planoId !== undefined) poe('plano_id', b.planoId ? +b.planoId : null);
        if (b.grupoId !== undefined) poe('grupo_id', b.grupoId ? +b.grupoId : null);
        if (b.diaVencimento !== undefined) poe('dia_vencimento', Math.max(1, Math.min(28, +b.diaVencimento || 10)));
        if (b.testeAte !== undefined) poe('teste_ate', /^\d{4}-\d{2}-\d{2}$/.test(b.testeAte || '') ? b.testeAte : null);
        if (b.bancoUrl !== undefined && !e.legado) poe('banco_url', b.bancoUrl ? String(b.bancoUrl).slice(0, 500) : null);
        if (b.padrao === true) await pool.query('UPDATE empresas SET padrao = false WHERE padrao');
        if (b.padrao !== undefined) poe('padrao', !!b.padrao);
        if (campos.length) await pool.query('UPDATE empresas SET ' + campos.join(', ') + ', atualizado_em = now() WHERE id = $1', vals);
        registra(quem, 'empresa.editada', e.id, Object.keys(b));
        await recarrega(); X.publica({ k: 'empresas' });
        if (b.bancoUrl !== undefined) await X.lojas.descarta(e.id);
        return json(res, 200, { empresa: visaoEmpresa(empresa(e.id)) });
      }
    }
    if ((mt = p.match(/^\/api\/portal\/empresas\/(\d+)\/situacao$/)) && m === 'POST') {
      admin();
      const b = await lerCorpo(req, 4096);
      await mudaSituacao(id(mt[1]), b.situacao, txt(b.motivo, 200), quem);
      return json(res, 200, { empresa: visaoEmpresa(empresa(id(mt[1]))) });
    }
    if ((mt = p.match(/^\/api\/portal\/empresas\/(\d+)\/tipo$/)) && m === 'POST') {
      admin();
      const e = empresa(id(mt[1]));
      if (!e) throw erro(404, 'empresa não encontrada');
      const b = await lerCorpo(req, 1024);
      const tipo = TIPOS.valido(b.tipo, null);
      if (!tipo) throw erro(400, 'Tipo de loja desconhecido.');
      if (tipo === e.tipo) throw erro(400, 'A empresa já é ' + tipo + '.');
      if (e.legado) throw erro(400, 'A empresa nº 1 (a que existia antes do SaaS) não muda de tipo.');
      const modelo = modeloDe(tipo);
      if (!modelo) throw erro(400, 'O site de ' + tipo + ' não está disponível nesta instalação.');
      // o que é da loja continua: nome, contato, endereço, tempos, pedido mínimo, modo, horários e entrega
      const CAMPOS = ['nome', 'whatsapp', 'telefoneFixo', 'instagram', 'endereco', 'cepLoja', 'lojaLat', 'lojaLng', 'pedidoMinimo', 'tempoEntrega', 'tempoRetirada', 'modoTeste', 'statusManual'];
      const montaNovo = (atual) => {
        const n = JSON.parse(JSON.stringify(modelo));
        delete n.usuarios;
        const c = (atual && atual.config) || {};
        for (const k of CAMPOS) if (c[k] !== undefined) n.config[k] = c[k];
        if (Array.isArray(atual && atual.horarios) && atual.horarios.length === 7) n.horarios = atual.horarios;
        if (atual && atual.entrega && Array.isArray(atual.entrega.faixas)) n.entrega = atual.entrega;
        n.tipo = tipo;
        return n;
      };
      const v = await X.lojas.trocaCardapio(e, montaNovo, 'Portal (' + op.nome + ')');
      await pool.query('UPDATE empresas SET tipo = $2, atualizado_em = now() WHERE id = $1', [e.id, tipo]);
      registra(quem, 'empresa.tipo', e.id, { de: e.tipo, para: tipo, versaoCardapio: v });
      await recarrega(); X.publica({ k: 'empresas' });
      return json(res, 200, { empresa: visaoEmpresa(empresa(e.id)), versaoCardapio: v });
    }
    // aparência do site (templates): só quem tem a permissão "Editar sites"
    if ((mt = p.match(/^\/api\/portal\/empresas\/(\d+)\/site(\/previa|\/restaurar|\/fotos)?$/))) {
      if (!op.edita_sites) throw erro(403, 'Você não tem a permissão "Editar sites". Peça a um administrador em Operadores.');
      const e = empresa(id(mt[1]));
      if (!e) throw erro(404, 'empresa não encontrada');
      const tipo = TIPOS.valido(e.tipo);
      const loja = await X.lojas.loja(e);
      if (!mt[2] && m === 'GET') {
        const a = loja.siteAtual();
        const mk = loja.marcaAtual();
        return json(res, 200, { tipo, legado: !!e.legado, site: siteUrlDe(e), atual: { versao: a.versao, por: a.por, em: a.em, nota: a.nota, dados: a.dados }, efetivo: loja.siteEfetivo() || X.temas.efetivo(null, tipo, mk), versoes: await loja.versoesSite(), catalogo: X.temas.catalogo(), secoes: X.temas.secoesDo(tipo), marca: { nome: mk.nome || e.nome, logoH: mk.logoH || '', logoQ: mk.logoQ || '', cor: mk.cor || '' } });
      }
      if (mt[2] === '/previa' && m === 'POST') {
        const b = await lerCorpo(req, 128 * 1024);
        let dados;
        try { dados = X.temas.valida(b.dados, tipo); } catch (er) { throw erro(400, er.message); }
        const token = crypto.randomBytes(24).toString('base64url');
        await pool.query("INSERT INTO previas (token_hash, empresa_id, dados, expira) VALUES ($1, $2, $3::jsonb, now() + interval '2 hours')", [hash(token), e.id, JSON.stringify(dados)]);
        pool.query('DELETE FROM previas WHERE expira < now()').catch(() => {});
        return json(res, 200, { url: siteUrlDe(e) + '/_previa?t=' + encodeURIComponent(token) });
      }
      if (!mt[2] && m === 'PUT') {
        const b = await lerCorpo(req, 128 * 1024);
        const pedido = txt(b.pedido, 200);
        if (!pedido) throw erro(400, 'Informe a referência do pedido do cliente (ex.: email de 28/11 da Maria).');
        let dados;
        try { dados = X.temas.valida(b.dados, tipo); } catch (er) { throw erro(400, er.message); }
        const v = await loja.publicaSite(dados, op.nome, pedido, Number.isInteger(b.versao) ? b.versao : undefined);
        registra(quem, 'site.publicado', e.id, { versao: v, tema: dados.tema, pedido });
        return json(res, 200, { versao: v });
      }
      if (mt[2] === '/restaurar' && m === 'POST') {
        const b = await lerCorpo(req, 4096);
        const pedido = txt(b.pedido, 200);
        if (!pedido) throw erro(400, 'Informe a referência do pedido do cliente.');
        const d = await loja.dadosSiteVersao(+b.versao || 0);
        if (!d) throw erro(404, 'versão não encontrada');
        const v = await loja.publicaSite(d, op.nome, 'volta à versão ' + b.versao + ' · ' + pedido);
        registra(quem, 'site.restaurado', e.id, { versao: v, de: +b.versao, pedido });
        return json(res, 200, { versao: v });
      }
      if (mt[2] === '/fotos' && m === 'POST') {
        const b = await lerCorpo(req, 1100 * 1024);
        const tipos = { 'image/webp': [0x52, 0x49, 0x46, 0x46], 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47] };
        const buf = Buffer.from(String(b.base64 || ''), 'base64');
        const sig = tipos[b.tipo];
        if (!sig || !buf.length || buf.length > 760 * 1024 || sig.some((x, i) => buf[i] !== x)) throw erro(400, 'Envie uma imagem WebP, JPEG ou PNG de até 750 KB.');
        return json(res, 200, { url: await loja.salvaFoto(b.tipo, buf, 'portal:' + op.login) });
      }
      throw erro(404, 'rota não encontrada');
    }
    if ((mt = p.match(/^\/api\/portal\/empresas\/(\d+)\/entrar$/)) && m === 'POST') {
      const e = empresa(id(mt[1]));
      if (!e) throw erro(404, 'empresa não encontrada');
      const b = await lerCorpo(req, 4096).catch(() => ({}));
      const link = await criaEntrada(e.id, 'suporte:' + op.login, 'Suporte · ' + op.nome);
      registra(quem, 'empresa.entrou', e.id, { motivo: txt(b.motivo, 200) });
      return json(res, 200, { link });
    }
    if ((mt = p.match(/^\/api\/portal\/empresas\/(\d+)\/dominios$/)) && m === 'POST') {
      admin();
      const e = empresa(id(mt[1]));
      if (!e) throw erro(404, 'empresa não encontrada');
      const b = await lerCorpo(req, 4096);
      const d = String(b.dominio || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
      if (!DOMINIO.test(d) || d.endsWith('.' + X.dominioBase) || d.endsWith('.localhost')) throw erro(400, 'Domínio inválido (ex.: pizzariadojoao.com.br).');
      if (cache.porDominio.has(d)) throw erro(409, 'Esse domínio já está em outra empresa.');
      if (!dominioLiberado(e)) throw erro(403, 'O plano desta empresa não inclui domínio próprio.');
      await pool.query('INSERT INTO dominios (dominio, empresa_id, principal) VALUES ($1, $2, $3)', [d, e.id, !e.dominios.length || !!b.principal]);
      if (b.principal) await pool.query('UPDATE dominios SET principal = (dominio = $2) WHERE empresa_id = $1', [e.id, d]);
      registra(quem, 'dominio.adicionado', e.id, { dominio: d });
      await recarrega(); X.publica({ k: 'empresas' });
      return json(res, 201, { empresa: visaoEmpresa(empresa(e.id)), dns: { cname: e.slug + '.' + X.dominioBase, www: 'www.' + d } });
    }
    if ((mt = p.match(/^\/api\/portal\/empresas\/(\d+)\/dominios\/([^/]+)(\/verificar|\/principal)?$/))) {
      const e = empresa(id(mt[1])), d = decodeURIComponent(mt[2]);
      if (!e || !e.dominios.some((x) => x.dominio === d)) throw erro(404, 'domínio não encontrado');
      if (mt[3] === '/verificar' && m === 'POST') {
        const v = await verificaDominio(d);
        if (v.ok) { await pool.query('UPDATE dominios SET verificado_em = now() WHERE dominio = $1', [d]); await recarrega(); }
        return json(res, 200, Object.assign({ dominio: d }, v));
      }
      admin();
      if (mt[3] === '/principal' && m === 'POST') await pool.query('UPDATE dominios SET principal = (dominio = $2) WHERE empresa_id = $1', [e.id, d]);
      else if (!mt[3] && m === 'DELETE') await pool.query('DELETE FROM dominios WHERE dominio = $1', [d]);
      else throw erro(404, 'rota não encontrada');
      registra(quem, mt[3] ? 'dominio.principal' : 'dominio.removido', e.id, { dominio: d });
      await recarrega(); X.publica({ k: 'empresas' });
      return json(res, 200, { empresa: visaoEmpresa(empresa(e.id)) });
    }
    // planos
    if (p === '/api/portal/planos' && m === 'GET') return json(res, 200, { planos: await todos('SELECT p.*, (SELECT COUNT(*) FROM empresas e WHERE e.plano_id = p.id) AS empresas, (SELECT COUNT(*) FROM grupos g WHERE g.plano_id = p.id) AS grupos FROM planos p ORDER BY ordem, id') });
    if ((p === '/api/portal/planos' && m === 'POST') || ((mt = p.match(/^\/api\/portal\/planos\/(\d+)$/)) && m === 'PATCH')) {
      admin();
      const b = await lerCorpo(req, 8192);
      const preco = Math.round(Math.max(0, Math.min(100000, +b.preco || 0)) * 100) / 100;
      const rec = b.recursos && typeof b.recursos === 'object' ? { appEntregador: !!b.recursos.appEntregador, dominioProprio: !!b.recursos.dominioProprio, grupo: !!b.recursos.grupo, maxEntregadores: Math.max(0, Math.min(999, +b.recursos.maxEntregadores || 0)) } : undefined;
      if (m === 'POST') {
        const nome = txt(b.nome, 40); if (!nome) throw erro(400, 'nome do plano vazio');
        const codigo = nome.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'plano';
        const r = await um('INSERT INTO planos (codigo, nome, descricao, preco, por_loja, recursos, ordem) VALUES ($1, $2, $3, $4, $5, $6::jsonb, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM planos)) RETURNING *', [codigo + '-' + Date.now().toString(36).slice(-4), nome, txt(b.descricao, 300), preco, !!b.porLoja, JSON.stringify(rec || {})]);
        registra(quem, 'plano.criado', null, { plano: r.id });
        return json(res, 201, { plano: r });
      }
      const r = await um('UPDATE planos SET nome = COALESCE($2, nome), descricao = COALESCE($3, descricao), preco = $4, por_loja = COALESCE($5, por_loja), recursos = COALESCE($6::jsonb, recursos), ativo = COALESCE($7, ativo) WHERE id = $1 RETURNING *',
        [id(mt[1]), b.nome !== undefined ? txt(b.nome, 40) || null : null, b.descricao !== undefined ? txt(b.descricao, 300) : null, preco, b.porLoja !== undefined ? !!b.porLoja : null, rec ? JSON.stringify(rec) : null, b.ativo !== undefined ? !!b.ativo : null]);
      if (!r) throw erro(404, 'plano não encontrado');
      registra(quem, 'plano.editado', null, { plano: r.id, preco });
      await recarrega();
      return json(res, 200, { plano: r });
    }
    // módulos adicionais: catálogo (nome, preço fixo ou por faixa de mesas, dias de teste) e a situação nas empresas
    if (p === '/api/portal/adicionais' && m === 'GET') {
      const hoje = hojeSP();
      const empresas = [];
      for (const e of listaEmpresas()) for (const x of e._adicionais || []) empresas.push(Object.assign(visaoEstado(x), { empresaId: e.id, empresa: e.nome, tipo: e.tipo, situacaoEmpresa: e.situacao, ligado: !!(recursosDe(e)[x.codigo] || {}).ligado, testeVencido: x.situacao === 'teste' && x.teste_ate && String(x.teste_ate).slice(0, 10) < hoje }));
      return json(res, 200, { adicionais: Array.from(cache.catalogo.values()).map(visaoAdicional), empresas: empresas.sort((a, b) => a.empresa.localeCompare(b.empresa, 'pt')) });
    }
    if ((mt = p.match(/^\/api\/portal\/adicionais\/([a-z]+)$/)) && m === 'PATCH') {
      admin();
      const ad = cache.catalogo.get(mt[1]);
      if (!ad) throw erro(404, 'módulo não encontrado');
      const b = await lerCorpo(req, 8192);
      const dinheiro = (v) => Math.round(Math.max(0, Math.min(100000, +v || 0)) * 100) / 100;
      let faixas = null;
      if (Array.isArray(b.faixas)) {
        faixas = b.faixas.slice(0, 8).map((f) => ({ mesas: Math.max(0, Math.min(9999, Math.round(+(f && f.mesas) || 0))), preco: dinheiro(f && f.preco) }));
        // em ordem de tamanho, e "sem limite" (0) por último
        faixas.sort((a, z) => (a.mesas || 1e9) - (z.mesas || 1e9));
        if (ad.codigo === 'salao' && !faixas.length) throw erro(400, 'O Salão precisa de pelo menos uma faixa de mesas.');
      }
      const r = await um('UPDATE adicionais SET nome = COALESCE($2, nome), descricao = COALESCE($3, descricao), preco = COALESCE($4, preco), faixas = COALESCE($5::jsonb, faixas), teste_dias = COALESCE($6, teste_dias), ativo = COALESCE($7, ativo) WHERE codigo = $1 RETURNING *',
        [ad.codigo, b.nome !== undefined ? txt(b.nome, 40) || null : null, b.descricao !== undefined ? txt(b.descricao, 400) : null, b.preco !== undefined ? dinheiro(b.preco) : null, faixas ? JSON.stringify(faixas) : null, b.testeDias !== undefined ? Math.max(0, Math.min(120, Math.round(+b.testeDias || 0))) : null, b.ativo !== undefined ? !!b.ativo : null]);
      registra(quem, 'adicional.editado', null, { codigo: ad.codigo, preco: r.preco, faixas: r.faixas });
      await recarrega(); X.publica({ k: 'empresas' });
      return json(res, 200, { adicional: visaoAdicional(r) });
    }
    if ((mt = p.match(/^\/api\/portal\/empresas\/(\d+)\/adicionais\/([a-z]+)$/)) && m === 'POST') {
      admin();
      const e = empresa(id(mt[1]));
      if (!e) throw erro(404, 'empresa não encontrada');
      const b = await lerCorpo(req, 4096);
      const estado = await mudaAdicional(e, mt[2], b, quem);
      return json(res, 200, { estado, empresa: visaoEmpresa(empresa(e.id)) });
    }
    // grupos
    if (p === '/api/portal/grupos' && m === 'GET') {
      const gs = await todos('SELECT g.*, p.nome AS plano_nome, p.preco, p.por_loja FROM grupos g LEFT JOIN planos p ON p.id = g.plano_id ORDER BY g.nome');
      const us = await todos('SELECT id, grupo_id, login, nome, ativo, trocar_senha, ultimo_acesso FROM usuarios_grupo ORDER BY nome');
      return json(res, 200, { grupos: gs.map((g) => Object.assign(g, { empresas: listaEmpresas().filter((e) => e.grupo_id === g.id).map((e) => ({ id: e.id, nome: e.nome, slug: e.slug, situacao: e.situacao })), usuarios: us.filter((u) => u.grupo_id === g.id) })) });
    }
    if ((p === '/api/portal/grupos' && m === 'POST') || ((mt = p.match(/^\/api\/portal\/grupos\/(\d+)$/)) && m === 'PATCH')) {
      admin();
      const b = await lerCorpo(req, 8192);
      const vals = [txt(b.nome, 80), b.planoId ? +b.planoId : null, txt(b.responsavel, 80), txt(b.email, 120).toLowerCase(), String(b.telefone || '').replace(/\D/g, '').slice(0, 13), txt(b.documento, 20), Math.max(1, Math.min(28, +b.diaVencimento || 10))];
      if (!vals[0]) throw erro(400, 'nome do grupo vazio');
      const r = m === 'POST'
        ? await um('INSERT INTO grupos (nome, plano_id, responsavel, email, telefone, documento, dia_vencimento) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *', vals)
        : await um('UPDATE grupos SET nome = $2, plano_id = $3, responsavel = $4, email = $5, telefone = $6, documento = $7, dia_vencimento = $8 WHERE id = $1 RETURNING *', [id(mt[1])].concat(vals));
      if (!r) throw erro(404, 'grupo não encontrado');
      if (Array.isArray(b.empresas)) {
        await pool.query('UPDATE empresas SET grupo_id = NULL WHERE grupo_id = $1', [r.id]);
        if (b.empresas.length) await pool.query('UPDATE empresas SET grupo_id = $1 WHERE id = ANY($2::bigint[])', [r.id, b.empresas.map(Number)]);
        await recarrega(); X.publica({ k: 'empresas' });
      }
      registra(quem, m === 'POST' ? 'grupo.criado' : 'grupo.editado', null, { empresas: b.empresas }, r.id);
      return json(res, m === 'POST' ? 201 : 200, { grupo: r });
    }
    if ((mt = p.match(/^\/api\/portal\/grupos\/(\d+)\/usuarios$/)) && m === 'POST') {
      admin();
      const b = await lerCorpo(req, 4096);
      const lg = String(b.login || '').trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9._@-]{2,59}$/.test(lg)) throw erro(400, 'Login inválido (use o email ou letras e números).');
      const senha = senhaProvisoria();
      const r = await um('INSERT INTO usuarios_grupo (grupo_id, login, nome, senha_hash) VALUES ($1, $2, $3, $4) ON CONFLICT (login) DO NOTHING RETURNING id', [id(mt[1]), lg, txt(b.nome, 80) || lg, await geraHash(senha)]);
      if (!r) throw erro(409, 'Esse login já existe.');
      registra(quem, 'grupo.usuario', null, { login: lg }, id(mt[1]));
      return json(res, 201, { login: lg, senha, painel: X.dominioBase === 'localhost' ? 'http://grupo.localhost' + (X.portaPublica !== 80 ? ':' + X.portaPublica : '') : 'https://grupo.' + X.dominioBase });
    }
    if ((mt = p.match(/^\/api\/portal\/usuarios-grupo\/(\d+)(\/senha)?$/))) {
      admin();
      if (mt[2] && m === 'POST') { const senha = senhaProvisoria(); await pool.query('UPDATE usuarios_grupo SET senha_hash = $2, trocar_senha = true WHERE id = $1', [id(mt[1]), await geraHash(senha)]); await pool.query("DELETE FROM sessoes_saas WHERE tipo = 'grupo' AND usuario_id = $1", [id(mt[1])]); return json(res, 200, { senha }); }
      if (!mt[2] && m === 'DELETE') { await pool.query('DELETE FROM usuarios_grupo WHERE id = $1', [id(mt[1])]); return json(res, 200, { ok: true }); }
    }
    // faturas e cobrança
    if (p === '/api/portal/faturas' && m === 'GET') {
      const sit = url.searchParams.get('situacao');
      const l = await todos("SELECT f.*, e.nome AS empresa_nome, g.nome AS grupo_nome FROM faturas f LEFT JOIN empresas e ON e.id = f.empresa_id LEFT JOIN grupos g ON g.id = f.grupo_id" + (sit ? ' WHERE f.situacao = $1' : '') + ' ORDER BY f.vencimento DESC, f.id DESC LIMIT 400', sit ? [sit] : []);
      return json(res, 200, { faturas: l, hoje: hojeSP() });
    }
    if (p === '/api/portal/faturas' && m === 'POST') { // fatura avulsa (ajuste, implantação…)
      admin();
      const b = await lerCorpo(req, 4096);
      const valor = Math.round(Math.max(0.01, +b.valor || 0) * 100) / 100;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.vencimento || '')) throw erro(400, 'vencimento inválido');
      const r = await um("INSERT INTO faturas (empresa_id, grupo_id, competencia, descricao, valor, vencimento) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *", [b.empresaId ? +b.empresaId : null, b.grupoId ? +b.grupoId : null, 'avulsa-' + Date.now().toString(36), txt(b.descricao, 200) || 'Cobrança avulsa', valor, b.vencimento]);
      registra(quem, 'fatura.avulsa', r.empresa_id, { fatura: r.id, valor }, r.grupo_id);
      emailDaFatura(r, 'emitida').catch(() => {});
      return json(res, 201, { fatura: r });
    }
    if ((mt = p.match(/^\/api\/portal\/faturas\/(\d+)\/(pagar|cancelar|link)$/)) && m === 'POST') {
      const f = await um('SELECT * FROM faturas WHERE id = $1', [id(mt[1])]);
      if (!f) throw erro(404, 'fatura não encontrada');
      if (mt[2] === 'link') return json(res, 200, { link: await linkPagamento(f) });
      admin();
      const b = await lerCorpo(req, 4096).catch(() => ({}));
      if (mt[2] === 'pagar') { const r = await baixa(f.id, 'manual' + (b.forma ? ':' + txt(b.forma, 30) : ''), quem); if (!r) throw erro(409, 'essa fatura não está aberta'); return json(res, 200, { fatura: r }); }
      await pool.query("UPDATE faturas SET situacao = 'cancelada', obs = $2 WHERE id = $1 AND situacao = 'aberta'", [f.id, txt(b.motivo, 200)]);
      registra(quem, 'fatura.cancelada', f.empresa_id, { fatura: f.id, motivo: b.motivo }, f.grupo_id);
      return json(res, 200, { ok: true });
    }
    if (p === '/api/portal/cobranca/rodar' && m === 'POST') { admin(); await rotina(); registra(quem, 'cobranca.rodada', null, {}); return json(res, 200, { ok: true }); }
    if (p === '/api/portal/cobranca' && (m === 'GET' || m === 'PUT')) {
      if (m === 'PUT') {
        admin();
        const b = await lerCorpo(req, 8192);
        const num = (v, min, max, pad) => Math.max(min, Math.min(max, Number.isFinite(+v) ? Math.round(+v) : pad));
        const avisos = String(b.emailAvisos || '').trim().toLowerCase().slice(0, 120);
        if (avisos && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(avisos)) throw erro(400, 'Email para avisos inválido.');
        await gravaConfig('cobranca', { diasAviso: num(b.diasAviso, 0, 60, 3), diasSuspensao: num(b.diasSuspensao, 0, 120, 10), testeDias: num(b.testeDias, 0, 90, 14), diaVencimento: num(b.diaVencimento, 1, 28, 10), emailAvisos: avisos });
        if (b.mercadoPago) {
          const atual = await lerConfig('mercadopago', {}) || {};
          const mp = { ativo: !!b.mercadoPago.ativo, token: atual.token || null, segredo: atual.segredo || null, atualizadoEm: new Date().toISOString(), atualizadoPor: op.nome };
          if (b.mercadoPago.token) { if (!/^(APP_USR|TEST)-[\w-]{20,200}$/.test(b.mercadoPago.token)) throw erro(400, 'Esse não parece um Access Token do Mercado Pago (começa com APP_USR- ou TEST-).'); mp.token = cifra(b.mercadoPago.token); }
          if (b.mercadoPago.segredo !== undefined) mp.segredo = b.mercadoPago.segredo ? cifra(String(b.mercadoPago.segredo).slice(0, 200)) : null;
          if (mp.ativo && !mp.token) throw erro(400, 'Cole o Access Token para ligar o Mercado Pago.');
          await gravaConfig('mercadopago', mp);
        }
        registra(quem, 'cobranca.config', null, {});
      }
      const mp = await lerConfig('mercadopago', null);
      return json(res, 200, { cobranca: await lerConfig('cobranca', COBRANCA_PADRAO), mercadoPago: { ativo: !!(mp && mp.ativo), temToken: !!(mp && mp.token), temSegredo: !!(mp && mp.segredo), teste: !!(mp && mp.token && /^TEST-/.test(decifra(mp.token) || '')), atualizadoEm: mp && mp.atualizadoEm, atualizadoPor: mp && mp.atualizadoPor, webhook: urlPortal() + '/_saas/mp/webhook' } });
    }
    // operadores
    if (p === '/api/portal/operadores' && m === 'GET') { admin(); return json(res, 200, { operadores: await todos('SELECT id, login, nome, papel, ativo, edita_sites, trocar_senha, ultimo_acesso, criado_em FROM operadores ORDER BY nome') }); }
    if (p === '/api/portal/operadores' && m === 'POST') {
      admin();
      const b = await lerCorpo(req, 4096);
      const lg = String(b.login || '').trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(lg)) throw erro(400, 'Login inválido.');
      const senha = senhaProvisoria();
      const r = await um('INSERT INTO operadores (login, nome, papel, senha_hash, trocar_senha) VALUES ($1, $2, $3, $4, true) ON CONFLICT (login) DO NOTHING RETURNING id', [lg, txt(b.nome, 80) || lg, b.papel === 'admin' ? 'admin' : 'suporte', await geraHash(senha)]);
      if (!r) throw erro(409, 'Esse login já existe.');
      registra(quem, 'operador.criado', null, { login: lg, papel: b.papel });
      return json(res, 201, { login: lg, senha });
    }
    if ((mt = p.match(/^\/api\/portal\/operadores\/(\d+)(\/senha)?$/))) {
      admin();
      const alvo = id(mt[1]);
      if (mt[2] && m === 'POST') { const senha = senhaProvisoria(); await pool.query('UPDATE operadores SET senha_hash = $2, trocar_senha = true WHERE id = $1', [alvo, await geraHash(senha)]); await pool.query("DELETE FROM sessoes_saas WHERE tipo = 'op' AND usuario_id = $1", [alvo]); registra(quem, 'operador.senha', null, { id: alvo }); return json(res, 200, { senha }); }
      if (!mt[2] && m === 'PATCH') {
        const b = await lerCorpo(req, 4096);
        if (alvo === op.id && (b.ativo === false || b.papel === 'suporte')) throw erro(400, 'Você não pode tirar o próprio acesso de administrador.');
        await pool.query('UPDATE operadores SET nome = COALESCE($2, nome), papel = COALESCE($3, papel), ativo = COALESCE($4, ativo), edita_sites = COALESCE($5, edita_sites) WHERE id = $1', [alvo, b.nome ? txt(b.nome, 80) : null, b.papel === 'admin' || b.papel === 'suporte' ? b.papel : null, b.ativo !== undefined ? !!b.ativo : null, b.editaSites !== undefined ? !!b.editaSites : null]);
        if (b.ativo === false) await pool.query("DELETE FROM sessoes_saas WHERE tipo = 'op' AND usuario_id = $1", [alvo]);
        registra(quem, 'operador.editado', null, { id: alvo, papel: b.papel, ativo: b.ativo, editaSites: b.editaSites });
        return json(res, 200, { ok: true });
      }
    }
    if (p === '/api/portal/registro' && m === 'GET') {
      const emp = id(url.searchParams.get('empresa') || '');
      return json(res, 200, { registro: await todos('SELECT r.*, e.nome AS empresa_nome FROM registro r LEFT JOIN empresas e ON e.id = r.empresa_id' + (emp ? ' WHERE r.empresa_id = $1' : '') + ' ORDER BY r.em DESC LIMIT 300', emp ? [emp] : []) });
    }
    throw erro(404, 'rota não encontrada');
  }

  async function rotaGrupo(req, res, url) {
    const p = url.pathname, m = req.method;
    if ((m === 'GET' || m === 'HEAD') && p === '/') return X.enviaArquivo(req, res, X.paginas.grupo);
    if (p === '/api/grupo/login' && m === 'POST') return login(req, res, 'grupo');
    if (p === '/api/grupo/sair' && m === 'POST') return sair(req, res, 'grupo');
    const u = await sessaoSaas(req, 'grupo');
    if (p === '/api/grupo/eu' && m === 'GET') {
      if (!u) return json(res, 200, { usuario: null, produto: X.produto });
      const g = await um('SELECT g.*, p.nome AS plano_nome, p.recursos AS plano_recursos FROM grupos g LEFT JOIN planos p ON p.id = g.plano_id WHERE g.id = $1', [u.grupo_id]);
      return json(res, 200, { usuario: visaoUsuario(u, 'grupo'), grupo: g && { id: g.id, nome: g.nome, plano: g.plano_nome, painel: !!(g.plano_recursos && g.plano_recursos.grupo) }, produto: X.produto, hoje: hojeSP() });
    }
    if (!u) throw erro(401, 'entre de novo');
    if (p === '/api/grupo/senha' && m === 'POST') return trocaSenha(req, res, 'grupo', u);
    if (u.trocar_senha) throw erro(403, 'troque a senha provisória primeiro');
    // o painel do grupo é recurso do plano do grupo (o plano Rede): sem ele, só a troca de senha e o "eu"
    const pg = await um('SELECT p.recursos FROM grupos g LEFT JOIN planos p ON p.id = g.plano_id WHERE g.id = $1', [u.grupo_id]);
    if (!(pg && pg.recursos && pg.recursos.grupo)) throw erro(403, 'O plano deste grupo não inclui o painel do grupo. Fale com o suporte para mudar de plano.');
    if (p === '/api/grupo/resumo' && m === 'GET') {
      const de = url.searchParams.get('de'), ate = url.searchParams.get('ate');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(de || '') || !/^\d{4}-\d{2}-\d{2}$/.test(ate || '') || ate < de || difDias(de, ate) > 400) throw erro(400, 'período inválido');
      return jsonZ(req, res, 200, await resumoGrupo(u.grupo_id, de, ate));
    }
    if (p === '/api/grupo/faturas' && m === 'GET') return json(res, 200, { faturas: await todos('SELECT id, descricao, valor, vencimento, situacao, pago_em, mp_link FROM faturas WHERE grupo_id = $1 ORDER BY vencimento DESC LIMIT 24', [u.grupo_id]), hoje: hojeSP() });
    let mt;
    if ((mt = p.match(/^\/api\/grupo\/faturas\/(\d+)\/link$/)) && m === 'POST') {
      const f = await um("SELECT * FROM faturas WHERE id = $1 AND grupo_id = $2", [id(mt[1]), u.grupo_id]);
      if (!f) throw erro(404, 'fatura não encontrada');
      return json(res, 200, { link: await linkPagamento(f) });
    }
    if ((mt = p.match(/^\/api\/grupo\/lojas\/(\d+)\/entrar$/)) && m === 'POST') {
      const e = empresa(id(mt[1]));
      if (!e || e.grupo_id !== u.grupo_id) throw erro(404, 'loja não encontrada');
      registra('grupo:' + u.login, 'empresa.entrou', e.id, {}, u.grupo_id);
      return json(res, 200, { link: await criaEntrada(e.id, 'grupo:' + u.login, u.nome + ' (grupo)') });
    }
    throw erro(404, 'rota não encontrada');
  }

  // rotas que valem em qualquer endereço: permissão de HTTPS do Caddy e webhook do Mercado Pago
  async function rotaGlobal(req, res, url) {
    const p = url.pathname;
    if (p === '/_caddy/permitido') {
      // o Caddy pergunta antes de pedir certificado (HTTPS sob demanda): só domínios cadastrados e subdomínios conhecidos
      const d = String(url.searchParams.get('domain') || '').toLowerCase();
      const ok = d === X.dominioBase || d === 'admin.' + X.dominioBase || d === 'grupo.' + X.dominioBase || d === 'www.' + X.dominioBase || d === 'conheca.' + X.dominioBase ||
        (d.endsWith('.' + X.dominioBase) && cache.porSlug.has(d.slice(0, -X.dominioBase.length - 1))) || cache.porDominio.has(d) || cache.porDominio.has(d.replace(/^www\./, ''));
      res.writeHead(ok ? 200 : 404, { 'Content-Type': 'text/plain' });
      res.end(ok ? 'ok' : 'não');
      return true;
    }
    if (p === '/_saas/mp/webhook' && req.method === 'POST') { await webhookMp(req, res, url); return true; }
    return false;
  }

  return { previa, prepara, recarrega, versao, empresa, listaEmpresas, destinoDoHost, siteUrlDe, consomeEntrada, assinatura, rotina, rotaPortal, rotaGrupo, rotaGlobal, copiaIbgeLegado, registra, recursosDe, pedeAdicional };
};
module.exports.ESQUEMA = ESQUEMA;

/* ---------------- linha de comando: node saas.js senha <login> ---------------- */
if (require.main === module) {
  (async () => {
    try { for (const l of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) { const mm = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/); if (mm && process.env[mm[1]] === undefined) process.env[mm[1]] = mm[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { /* sem .env */ }
    const base = process.env.DATABASE_URL || (process.env.POSTGRES_PASSWORD ? 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD) + '@127.0.0.1:5433/pizzaria' : '');
    const url = process.env.CONTROLE_URL || (base ? base.replace(/\/[^/?]+(\?|$)/, '/saas$1') : '');
    const [cmd, alvo] = process.argv.slice(2);
    if (!url || cmd !== 'senha' || !alvo) { console.log('Uso: node saas.js senha <login do operador>   (gera uma senha nova; troca obrigatória ao entrar)'); process.exit(1); }
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: url, max: 1 });
    const senha = senhaProvisoria();
    const r = await pool.query('UPDATE operadores SET senha_hash = $2, trocar_senha = true, ativo = true WHERE login = $1 RETURNING id', [alvo.toLowerCase(), await geraHash(senha)]);
    if (!r.rowCount) console.log('Operador "' + alvo + '" não existe.');
    else { await pool.query("DELETE FROM sessoes_saas WHERE tipo = 'op' AND usuario_id = $1", [r.rows[0].id]); console.log('Senha nova de "' + alvo + '": ' + senha + '\nVale uma vez: ao entrar no portal, o sistema pede uma senha nova.'); }
    await pool.end();
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
