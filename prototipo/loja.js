'use strict';
/*
 * Uma empresa (loja) do SaaS: site, pedidos, gestão, contas dos clientes, entregadores, equipe e cardápio, tudo no
 * banco PRÓPRIO dela. O server.js (servidor da frente) descobre a empresa pelo endereço e chama a instância dela;
 * cada empresa ganha uma instância, criada na primeira visita e fechada quando fica ociosa.
 *
 * Recebe (L):
 *   empresa        { id, slug, nome, tipo, ... } (do banco de controle)
 *   slug           identificação nos logs
 *   bancoUrl       conexão do banco da empresa;   poolMax: conexões no máximo (padrão 5)
 *   paginas        { site, gestao, motoboy, apk }: arquivos gerados pelo build.js (site de pizzaria ou de lanches)
 *   siteUrl()      endereço público principal da empresa (domínio próprio ou subdomínio)
 *   publica(obj)   aviso ao vivo para todas as instâncias (o server.js põe a empresa e manda pelo banco de controle)
 *   enderecos      base do IBGE (compartilhada, no banco de controle)
 *   segredo        chave para cifrar senhas guardadas no banco (email)
 *   dirDados       pasta de dados (SQLite antigo e senha inicial do admin, só da empresa legada)
 *   legado         true só para a Pereira: importa o SQLite antigo, se existir
 *   adminInicial   { login, nome, senha } do primeiro administrador (empresa criada pelo portal)
 *   marca()        { nome, logos, cores, textos }: o que vai para a página (marca.js)
 *
 * O que antes eram intervalos soltos (manutenção a cada 10 min, ping das conexões a cada 25 s) virou função: o
 * server.js chama para as instâncias abertas.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { Pool, types } = require('pg');
const { gerarDemo } = require('./demo.js');
const criaPrecos = require('./precos.js');
const PIZZA = require('./src/tamanhos.js');

const FUSO = 'America/Sao_Paulo';
const CORTE_HORAS = 5; // pedido feito até as 5h da manhã entra no fechamento do dia anterior
const SESSAO_HORAS = 14;
const STATUS = ['novo', 'preparo', 'forno', 'saiu', 'pronto', 'concluido', 'cancelado'];
const PAGAMENTOS = ['pix', 'credito', 'debito', 'dinheiro', 'online']; // online: pago pelo site, na conta Mercado Pago da loja (pagamentos.js)
const CANAIS = ['site', 'balcao', 'telefone', 'whatsapp'];

module.exports = function criaLoja(L) {
  const pagina = () => L.paginas.site; // site de pizzaria ou de lanches, conforme o tipo atual da empresa
  const PAGINA_GESTAO = L.paginas.gestao, PAGINA_MOTOBOY = L.paginas.motoboy, APK = L.paginas.apk, PAGINA_GARCOM = L.paginas.garcom;
  const siteUrl = () => String((L.siteUrl && L.siteUrl()) || '').replace(/\/+$/, '');
  // recursos e limites do plano e dos módulos adicionais (recursos.js), sempre os atuais do portal
  const recursos = () => (L.recursos ? L.recursos() : { appEntregador: true, dominioProprio: true, grupo: false, maxEntregadores: 999, salao: { ligado: false }, rodizio: { ligado: false } });
  /* ---------------- banco ---------------- */
  types.setTypeParser(1082, (v) => v); // date → 'AAAA-MM-DD'
  const lerDataHora = types.getTypeParser(1184);
  types.setTypeParser(1184, (v) => { const d = lerDataHora(v); return d instanceof Date && !isNaN(d) ? d.toISOString() : v; }); // timestamptz → ISO
  types.setTypeParser(1700, (v) => parseFloat(v)); // numeric → número
  types.setTypeParser(20, (v) => parseInt(v, 10)); // bigint (ids, contagens) → número
  const pool = new Pool({ connectionString: L.bancoUrl, max: L.poolMax || 5, idleTimeoutMillis: 60000, statement_timeout: 20000, connectionTimeoutMillis: 8000 });
  pool.on('error', (e) => console.error('[' + L.slug + '] PostgreSQL (conexão ociosa):', e.message));
  const um = async (sql, p) => (await pool.query(sql, p)).rows[0] || null;
  const todos = async (sql, p) => (await pool.query(sql, p)).rows;
  async function transacao(fn) {
    const c = await pool.connect();
    try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
    catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
    finally { c.release(); }
  }
  const ESQUEMA = `
    CREATE TABLE IF NOT EXISTS pedidos (
      id BIGSERIAL PRIMARY KEY,
      token TEXT NOT NULL UNIQUE,
      codigo TEXT NOT NULL,
      dia DATE NOT NULL,
      criado_em TIMESTAMPTZ NOT NULL,
      atualizado_em TIMESTAMPTZ NOT NULL,
      canal TEXT NOT NULL,
      status TEXT NOT NULL,
      modo TEXT NOT NULL,
      total NUMERIC(12,2) NOT NULL,
      cliente_chave TEXT NOT NULL,
      dados JSONB NOT NULL,
      demo BOOLEAN NOT NULL DEFAULT FALSE
    );
    CREATE INDEX IF NOT EXISTS pedidos_dia ON pedidos (dia);
    CREATE INDEX IF NOT EXISTS pedidos_cliente ON pedidos (cliente_chave, criado_em);
    CREATE INDEX IF NOT EXISTS pedidos_demo ON pedidos (demo) WHERE demo;
    CREATE TABLE IF NOT EXISTS sessoes (
      token TEXT PRIMARY KEY,
      usuario TEXT NOT NULL,
      nome TEXT NOT NULL,
      admin BOOLEAN NOT NULL,
      expira TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessoes_expira ON sessoes (expira);
    CREATE TABLE IF NOT EXISTS clientes (
      chave TEXT PRIMARY KEY,
      notas TEXT NOT NULL DEFAULT '',
      tags JSONB NOT NULL DEFAULT '[]'::jsonb,
      atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor JSONB NOT NULL);
    CREATE TABLE IF NOT EXISTS limites (chave TEXT PRIMARY KEY, inicio TIMESTAMPTZ NOT NULL, n INT NOT NULL);

    -- contas dos clientes do site (entrar com código por email ou Google)
    CREATE TABLE IF NOT EXISTS contas (
      id BIGSERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      google_sub TEXT UNIQUE,
      nome TEXT NOT NULL DEFAULT '',
      fone TEXT NOT NULL DEFAULT '',
      fone_chave TEXT,
      enderecos JSONB NOT NULL DEFAULT '[]'::jsonb,
      ofertas BOOLEAN NOT NULL DEFAULT FALSE,
      ofertas_em TIMESTAMPTZ,
      historico_chave TEXT,
      origem TEXT NOT NULL DEFAULT 'codigo',
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
      ultimo_acesso TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS contas_fone ON contas (fone_chave) WHERE fone_chave IS NOT NULL;
    CREATE TABLE IF NOT EXISTS sessoes_contas (
      token_hash TEXT PRIMARY KEY,
      conta_id BIGINT NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
      expira TIMESTAMPTZ NOT NULL,
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS sessoes_contas_conta ON sessoes_contas (conta_id);
    CREATE TABLE IF NOT EXISTS codigos (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      codigo_hash TEXT NOT NULL,
      dados JSONB NOT NULL DEFAULT '{}'::jsonb,
      tentativas INT NOT NULL DEFAULT 0,
      usado BOOLEAN NOT NULL DEFAULT FALSE,
      ip TEXT,
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
      expira TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX IF NOT EXISTS codigos_email ON codigos (email, criado_em);

    -- entregadores, jornadas e posições (rastreamento)
    CREATE TABLE IF NOT EXISTS entregadores (
      id BIGSERIAL PRIMARY KEY,
      nome TEXT NOT NULL,
      fone TEXT NOT NULL DEFAULT '',
      ativo BOOLEAN NOT NULL DEFAULT TRUE,
      token_hash TEXT UNIQUE,
      pareamento_hash TEXT,
      pareamento_expira TIMESTAMPTZ,
      pareado_em TIMESTAMPTZ,
      aparelho TEXT NOT NULL DEFAULT '',
      jornada_id BIGINT,
      lat DOUBLE PRECISION, lng DOUBLE PRECISION, precisao REAL, velocidade REAL, rumo REAL, bateria REAL,
      posicao_em TIMESTAMPTZ,
      nativo BOOLEAN NOT NULL DEFAULT FALSE,
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS jornadas (
      id BIGSERIAL PRIMARY KEY,
      entregador_id BIGINT NOT NULL REFERENCES entregadores(id) ON DELETE CASCADE,
      inicio TIMESTAMPTZ NOT NULL DEFAULT now(),
      fim TIMESTAMPTZ,
      km DOUBLE PRECISION NOT NULL DEFAULT 0,
      pontos INT NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS jornadas_entregador ON jornadas (entregador_id, inicio);
    CREATE TABLE IF NOT EXISTS posicoes (
      jornada_id BIGINT NOT NULL REFERENCES jornadas(id) ON DELETE CASCADE,
      t TIMESTAMPTZ NOT NULL,
      lat DOUBLE PRECISION NOT NULL,
      lng DOUBLE PRECISION NOT NULL,
      precisao REAL, velocidade REAL, rumo REAL
    );
    CREATE INDEX IF NOT EXISTS posicoes_jornada ON posicoes (jornada_id, t);

    ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS conta_id BIGINT REFERENCES contas(id) ON DELETE SET NULL;
    ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS entregador_id BIGINT REFERENCES entregadores(id) ON DELETE SET NULL;
    CREATE INDEX IF NOT EXISTS pedidos_conta ON pedidos (conta_id, criado_em) WHERE conta_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS pedidos_entregador ON pedidos (entregador_id, status) WHERE entregador_id IS NOT NULL;
  ` + require('./equipe.js').ESQUEMA    // usuários da equipe
    + require('./cardapio.js').ESQUEMA  // cardápio publicado pela gestão (versões) e fotos dos sabores
    + require('./salao.js').ESQUEMA     // módulos Salão e Rodízio: mesas e contas das mesas
    + require('./agenda.js').ESQUEMA + require('./avaliacoes.js').ESQUEMA + require('./fidelidade.js').ESQUEMA // pedido agendado, avaliações e fidelidade
    + require('./marketing.js').ESQUEMA; // Marketing: campanhas, cupom pessoal, carrinhos, indicações, aniversário
  // esquema e importação com trava: várias instâncias subindo juntas não brigam
  async function preparaBanco() {
    const c = await pool.connect();
    try {
      await c.query('SELECT pg_advisory_lock(727001)');
      await c.query(ESQUEMA);
      // aparência do site (templates): uma linha por publicação da equipe, com quem e a referência do pedido
      await c.query("CREATE TABLE IF NOT EXISTS site_versoes (versao INT PRIMARY KEY, dados JSONB NOT NULL, por TEXT NOT NULL DEFAULT '', nota TEXT NOT NULL DEFAULT '', em TIMESTAMPTZ NOT NULL DEFAULT now())");
      await equipe.semeia(c, L.adminInicial);
      if (L.legado) await importaSqliteAntigo(c);
    } finally {
      await c.query('SELECT pg_advisory_unlock(727001)').catch(() => {});
      c.release();
    }
  }
  // banco antigo (SQLite, antes do PostgreSQL): importado uma única vez, com o Postgres vazio
  async function importaSqliteAntigo(c) {
    const arq = path.join(L.dirDados, 'pedidos.db');
    if (!fs.existsSync(arq)) return;
    if ((await c.query('SELECT COUNT(*)::int AS n FROM pedidos')).rows[0].n) return;
    let sqlite;
    try { sqlite = new (require('node:sqlite').DatabaseSync)(arq); } catch (e) { console.error('Banco antigo encontrado, mas não deu para abrir:', e.message); return; }
    const linhas = sqlite.prepare('SELECT * FROM pedidos ORDER BY criado_em, id').all();
    let clientes = [], config = [];
    try { clientes = sqlite.prepare('SELECT * FROM clientes').all(); } catch (e) { /* tabela não existia */ }
    try { config = sqlite.prepare('SELECT * FROM config').all(); } catch (e) { /* tabela não existia */ }
    await c.query('BEGIN');
    try {
      for (let i = 0; i < linhas.length; i += 400) {
        const lote = linhas.slice(i, i + 400);
        const vals = [], ps = [];
        lote.forEach((l, k) => {
          const d = JSON.parse(l.dados);
          const b = k * 12;
          ps.push('(' + Array.from({ length: 12 }, (_, j) => '$' + (b + j + 1) + (j === 10 ? '::jsonb' : '')).join(',') + ')');
          vals.push(l.token, l.codigo, l.dia, l.criado_em, l.atualizado_em, l.canal, l.status, l.modo, l.total, chaveCliente(d.cliente && d.cliente.nome, d.cliente && d.cliente.fone), JSON.stringify(d), !!l.demo);
        });
        await c.query('INSERT INTO pedidos (token, codigo, dia, criado_em, atualizado_em, canal, status, modo, total, cliente_chave, dados, demo) VALUES ' + ps.join(',') + ' ON CONFLICT (token) DO NOTHING', vals);
      }
      for (const x of clientes) await c.query('INSERT INTO clientes (chave, notas, tags, atualizado_em) VALUES ($1, $2, $3::jsonb, $4) ON CONFLICT (chave) DO NOTHING', [x.chave, x.notas || '', x.tags || '[]', x.atualizado_em || new Date().toISOString()]);
      for (const x of config) await c.query('INSERT INTO config (chave, valor) VALUES ($1, $2::jsonb) ON CONFLICT (chave) DO NOTHING', [x.chave, x.valor]);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); sqlite.close(); throw e; }
    sqlite.close();
    const marca = '.migrado-' + new Date().toISOString().slice(0, 10);
    for (const suf of ['', '-wal', '-shm']) { try { fs.renameSync(arq + suf, arq + suf + marca); } catch (e) { /* arquivo auxiliar ausente */ } }
    console.log('Banco antigo (SQLite) importado: ' + linhas.length + ' pedidos, ' + clientes.length + ' fichas de cliente, ' + config.length + ' ajustes. Arquivo renomeado para pedidos.db' + marca);
  }

  const COLUNAS = ['id', 'token', 'codigo', 'dia', 'criadoEm', 'atualizadoEm', 'canal', 'status', 'modo', 'total', 'demo', 'contaId', 'entregadorId'];
  function linhaParaPedido(l) {
    return Object.assign({}, l.dados, { id: l.id, token: l.token, codigo: l.codigo, dia: l.dia, criadoEm: l.criado_em, atualizadoEm: l.atualizado_em, canal: l.canal, status: l.status, modo: l.modo, total: l.total, demo: !!l.demo, contaId: l.conta_id == null ? null : l.conta_id, entregadorId: l.entregador_id == null ? null : l.entregador_id });
  }
  function dadosDoPedido(p) { const d = Object.assign({}, p); COLUNAS.forEach((k) => delete d[k]); return JSON.stringify(d); }

  const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
  const diaOperacional = (d = new Date()) => fmtDia.format(new Date(d.getTime() - CORTE_HORAS * 3600e3));

  /* ---------------- dados publicados do site (cardápio, horários, entrega, promoções) ---------------- */
  // Em camadas: o cardápio publicado na gestão (cardapio.js, no banco) ou, sem nenhuma publicação, o embutido na
  // página; por cima, os ajustes da loja (Configurações → Pizzaria e pedidos: WhatsApp, contato e modo teste), que
  // valem na hora, sem publicar o cardápio de novo.
  const CAMPOS_LOJA = ['whatsapp', 'telefoneFixo', 'instagram', 'modoTeste'];
  let ajustesLoja = { versao: 0, valores: {} };
  let cardapio = null;
  const cardapioPublicado = () => (cardapio ? cardapio.dados() : dadosArquivo());
  let cacheSite = { base: null, versao: -1, dados: {}, completo: {} };
  function atualizaCacheSite() {
    const base = cardapioPublicado();
    if (cacheSite.base !== base || cacheSite.versao !== ajustesLoja.versao) {
      const v = ajustesLoja.valores;
      const completo = Object.keys(v).length ? Object.assign({}, base, { config: Object.assign({}, base.config, v) }) : base;
      cacheSite = { base, versao: ajustesLoja.versao, completo, dados: temCanal(completo) ? paraCanal(completo, 'delivery') : completo };
    }
  }
  // o site de delivery (e a conta dos preços dele): sem os itens "só no salão"
  function dadosSite() { atualizaCacheSite(); return cacheSite.dados; }
  // o cardápio inteiro, como a gestão publicou (com os itens só do salão)
  function dadosSiteCompleto() { atualizaCacheSite(); return cacheSite.completo; }
  // Módulo Salão: cada item do cardápio diz onde aparece (canal: todos | delivery | salao) e pode ter outro preço no
  // salão (precoSalao: número; no sabor, { <tamanho>: valor }). O site de delivery nunca vê os itens "só no salão"; a mesa vê o
  // cardápio do salão, sem promoções do delivery e sem pedido mínimo.
  const LISTAS_CANAL = ['sabores', 'bordas', 'massas', 'adicionais', 'lanches', 'combos', 'itens', 'produtos'];
  const temPreco = (v) => v != null && v !== '' && Number.isFinite(+v);
  function paraCanal(base, canal) {
    const d = Object.assign({}, base);
    for (const k of LISTAS_CANAL) {
      if (!Array.isArray(base[k])) continue;
      d[k] = base[k].filter((x) => !x || !x.canal || x.canal === 'todos' || (canal === 'salao' ? x.canal === 'salao' : x.canal === 'delivery'));
      if (canal === 'salao') d[k] = d[k].map((x) => {
        if (!x || x.precoSalao == null || x.precoSalao === '') return x;
        if (k === 'sabores') return PIZZA.saborNoSalao(x, base); // por tamanho (src/tamanhos.js); lê também o { g, b } antigo
        return temPreco(x.precoSalao) ? Object.assign({}, x, { preco: +x.precoSalao }) : x;
      });
    }
    if (canal === 'salao') { d.promocoes = []; d.config = Object.assign({}, base.config, { pedidoMinimo: 0 }); d.canal = 'salao'; }
    return d;
  }
  const temCanal = (base) => LISTAS_CANAL.some((k) => Array.isArray(base[k]) && base[k].some((x) => x && x.canal && x.canal !== 'todos'));
  let cacheSalao = { base: null, dados: null };
  function dadosSalao() {
    const b = dadosSiteCompleto();
    if (cacheSalao.base !== b) cacheSalao = { base: b, dados: paraCanal(b, 'salao') };
    return cacheSalao.dados;
  }
  let cachePrecosSalao = { dados: null, p: null };
  function precosSalao() {
    const d = dadosSalao();
    if (cachePrecosSalao.dados !== d) cachePrecosSalao = { dados: d, p: require('./tipos.js').precos(d) }; // a conta de cada tipo de loja (tipos.js)
    return cachePrecosSalao.p;
  }
  let cacheArquivo = { mtime: -1, dados: {} };
  function dadosArquivo() {
    try {
      const st = fs.statSync(pagina());
      if (st.mtimeMs !== cacheArquivo.mtime || cacheArquivo.arq !== pagina()) {
        const m = fs.readFileSync(pagina(), 'utf8').match(/<script type="application\/json" id="pp-data">([\s\S]*?)<\/script>/);
        cacheArquivo = { mtime: st.mtimeMs, arq: pagina(), dados: m ? JSON.parse(m[1]) : {} };
      }
    } catch (e) { console.error('Não consegui ler os dados da página:', e.message); }
    return cacheArquivo.dados;
  }
  // relida a cada minuto: com mais de uma instância, a que não recebeu o PATCH também passa a valer
  async function carregaAjustesLoja() {
    const v = await lerConfig('loja', {});
    if (JSON.stringify(v) !== JSON.stringify(ajustesLoja.valores)) ajustesLoja = { versao: ajustesLoja.versao + 1, valores: v };
  }

  /* ---------------- marca da empresa: nome, logos, cores e textos do site (Configurações → Marca e site) ---------------- */
  // { nome, cor, corDestaque, frase, selo, bordao, historia, faq: [{p, r}], logoH, logoQ } (logos = /fotos/<id>)
  let marca = { versao: 0, valores: {} };
  const marcaAtual = () => marca.valores;
  async function carregaMarca() {
    const v = await lerConfig('marca', {});
    if (JSON.stringify(v) !== JSON.stringify(marca.valores)) marca = { versao: marca.versao + 1, valores: v };
  }
  const COR = /^#[0-9a-f]{6}$/i, FOTO = /^\/fotos\/[a-f0-9]{24}$/;
  function validaMarca(b, atual) {
    const n = Object.assign({}, atual);
    const texto = (k, max, linhas) => { if (b[k] !== undefined) n[k] = txt(b[k], max, linhas); };
    texto('nome', 80); texto('frase', 200); texto('selo', 120); texto('bordao', 40); texto('historia', 1500, true);
    for (const k of ['cor', 'corDestaque']) if (b[k] !== undefined) { if (b[k] && !COR.test(b[k])) throw erro(400, 'Cor inválida: use o formato #RRGGBB'); n[k] = b[k] || ''; }
    for (const k of ['logoH', 'logoQ']) if (b[k] !== undefined) { if (b[k] && !FOTO.test(b[k])) throw erro(400, 'Logo inválido: envie a imagem pela gestão'); n[k] = b[k] || ''; }
    if (b.faq !== undefined) n.faq = (Array.isArray(b.faq) ? b.faq : []).slice(0, 12).map((x) => ({ p: txt(x && x.p, 160), r: txt(x && x.r, 800, true) })).filter((x) => x.p && x.r);
    return n;
  }
  // logo provisório para empresa sem logo: as iniciais (quadrado) e o nome (horizontal), na cor da marca
  function logoPadrao(nome, cor, horizontal) {
    const e = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const ini = String(nome || '?').trim().split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
    const svg = horizontal
      ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 100"><rect x="2" y="10" width="80" height="80" rx="22" fill="' + cor + '"/><text x="42" y="64" font-family="Georgia,serif" font-size="38" font-weight="700" fill="#fff" text-anchor="middle">' + e(ini) + '</text><text x="100" y="62" font-family="Georgia,serif" font-size="' + Math.max(16, Math.min(34, Math.floor(560 / Math.max(1, String(nome).length)))) + '" font-weight="700" fill="' + cor + '">' + e(String(nome).slice(0, 40)) + '</text></svg>'
      : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="100" r="96" fill="' + cor + '"/><text x="100" y="122" font-family="Georgia,serif" font-size="70" font-weight="700" fill="#fff" text-anchor="middle">' + e(ini) + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  /* ---------------- aparência do site (templates, seções e textos; editada só pela equipe, no portal) ---------------- */
  let site = { versao: 0, dados: null, por: '', em: null, nota: '' };
  async function carregaSite() {
    const l = await um('SELECT versao, dados, por, em, nota FROM site_versoes ORDER BY versao DESC LIMIT 1');
    if ((l ? l.versao : 0) === site.versao) return;
    site = l ? { versao: l.versao, dados: l.dados, por: l.por, em: l.em, nota: l.nota } : { versao: 0, dados: null, por: '', em: null, nota: '' };
  }
  // a configuração que a página usa: a publicada (ou a da prévia); a empresa legada sem nenhuma fica como foi gerada
  function siteEfetivo(override) {
    const d = override || site.dados;
    if (!d && L.legado) return null;
    return L.temas.efetivo(d, require('./tipos.js').valido(L.empresa.tipo), marca.valores);
  }
  async function publicaSite(dados, por, nota, base) {
    const c = await pool.connect();
    let v;
    try {
      await c.query('BEGIN');
      await c.query('SELECT pg_advisory_xact_lock(727003)');
      const ult = (await c.query('SELECT versao, por, em FROM site_versoes ORDER BY versao DESC LIMIT 1')).rows[0];
      const agora = ult ? ult.versao : 0;
      if (Number.isInteger(base) && base !== agora) { const e = erro(409, ((ult && ult.por) || 'Outra pessoa') + ' publicou outra versão enquanto você editava.'); e.extra = { versao: agora, por: ult && ult.por, em: ult && ult.em }; throw e; }
      v = agora + 1;
      await c.query('INSERT INTO site_versoes (versao, dados, por, nota) VALUES ($1, $2::jsonb, $3, $4)', [v, JSON.stringify(dados), por, nota || '']);
      await c.query('DELETE FROM site_versoes WHERE versao <= $1', [v - 200]);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    await carregaSite();
    publicaEvento({ k: 'site' });
    return v;
  }
  const versoesSite = () => todos('SELECT versao, por, nota, em, dados->>\'tema\' AS tema FROM site_versoes ORDER BY versao DESC LIMIT 40');
  const dadosSiteVersao = async (v) => { const l = await um('SELECT dados FROM site_versoes WHERE versao = $1', [v]); return l ? l.dados : null; };
  async function salvaFoto(tipo, buf, por) {
    const id = crypto.randomBytes(12).toString('hex');
    await pool.query('INSERT INTO fotos (id, tipo, dados, por) VALUES ($1, $2, $3, $4)', [id, tipo, buf, por]);
    return '/fotos/' + id;
  }

  // o que vai para a página: a empresa legada (Pereira) sem marca nem aparência configuradas fica como foi gerada
  function marcaParaPagina(ef) {
    const v = marca.valores, temMarca = Object.keys(v).length > 0;
    if (L.legado && !temMarca && !ef) return null;
    const nome = v.nome || (dadosSite().config || {}).nome || L.empresa.nome;
    const m = { nome, cor: v.cor || '', corDestaque: v.corDestaque || '', frase: v.frase || '', historia: v.historia || '', faq: v.faq || [] };
    // campos que a página antiga tem fixos (selo do topo, bordão): na empresa nova, vazios; na legada, só se configurados
    if (!L.legado || v.selo !== undefined) m.selo = v.selo || '';
    if (!L.legado || v.bordao !== undefined) m.bordao = v.bordao || '';
    if (ef) { // com aparência: as cores são do template (e do ajuste fino); os textos vêm das seções
      const t = L.temas.paraMarca(ef);
      m.cor = ''; m.corDestaque = '';
      m.frase = t.frase; m.historia = t.historia; m.faq = t.faq;
      if (t.selo || !L.legado) m.selo = t.selo; else delete m.selo;
      if (t.bordao || !L.legado) m.bordao = t.bordao; else delete m.bordao;
    }
    const cor = (ef && ef.ajustes.corPrincipal) || v.cor || '#0F4D23';
    const logos = (v.logoH || v.logoQ || !L.legado) ? { h: v.logoH || v.logoQ || logoPadrao(nome, cor, true), v: v.logoQ || v.logoH || logoPadrao(nome, cor, false), selo: v.logoQ || v.logoH || logoPadrao(nome, cor, false) } : null;
    return { marca: m, logos };
  }
  // conta dos preços com o cardápio da página publicada (refeita quando a página muda)
  let cachePrecos = { dados: null, p: null };
  function precos() {
    const d = dadosSite();
    // hamburgueria: lanches, adicionais e combos têm outra conta (precos-lanches.js), com o mesmo contrato
    if (cachePrecos.dados !== d) cachePrecos = { dados: d, p: require('./tipos.js').precos(d) }; // restaurante: precos-restaurante.js
    return cachePrecos.p;
  }
  const lerConfig = async (k, padrao) => { const l = await um('SELECT valor FROM config WHERE chave = $1', [k]); return l ? l.valor : padrao; };
  const gravaConfig = (k, v) => pool.query('INSERT INTO config (chave, valor) VALUES ($1, $2::jsonb) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor', [k, JSON.stringify(v)]);
  // cliente = telefone (DDD + 8 últimos dígitos, para casar números com e sem o 9 extra); sem telefone, o nome
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
  function chaveCliente(nome, fone) {
    let d = String(fone || '').replace(/\D/g, '');
    if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
    if (d.length >= 10) return d.slice(0, 2) + d.slice(-8);
    return 'nome:' + semAcento(nome);
  }
  // 5 casas decimais (~1 m): o ponto da entrega é a porta do cliente (com 3 casas, o pino andava até ~80 m)
  const geoValido = (g) => (g && Number.isFinite(+g.lat) && Number.isFinite(+g.lng) && Math.abs(+g.lat) <= 90 && Math.abs(+g.lng) <= 180 && (+g.lat || +g.lng) ? { lat: Math.round(+g.lat * 1e5) / 1e5, lng: Math.round(+g.lng * 1e5) / 1e5 } : null);

  /* ---------------- utilidades HTTP ---------------- */
  function erro(status, msg) { const e = new Error(msg); e.status = status; return e; }
  function json(res, status, corpo, extras) {
    res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, extras || {}));
    res.end(JSON.stringify(corpo));
  }
  // respostas grandes (análises, clientes, páginas) vão comprimidas quando o navegador aceita
  function jsonZ(req, res, status, corpo) { enviaZ(req, res, status, Buffer.from(JSON.stringify(corpo)), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store' }); }
  function enviaZ(req, res, status, buf, tipo, extras) {
    const h = Object.assign({ 'Content-Type': tipo, 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding' }, extras || {});
    if (buf.length > 2048 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { buf = zlib.gzipSync(buf, { level: 6 }); h['Content-Encoding'] = 'gzip'; }
    h['Content-Length'] = buf.length;
    res.writeHead(status, h);
    res.end(req.method === 'HEAD' ? undefined : buf);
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
  const cookies = (req) => Object.fromEntries(String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
  // IP de quem chamou. Os cabeçalhos X-Forwarded-* só valem quando há proxy nosso na frente (Caddy, balanceador):
  // PROXY_CONFIAVEL = quantos proxies há entre a internet e este servidor (0 = nenhum, padrão). Sem isso, qualquer um
  // mandaria um X-Forwarded-For inventado a cada tentativa e escaparia dos limites de login, códigos e pedidos.
  const PROXIES = Math.max(0, Math.min(5, parseInt(process.env.PROXY_CONFIAVEL || '0', 10) || 0));
  const limpaIp = (s) => String(s || '').trim().replace(/^::ffff:/i, '').slice(0, 64);
  function ipDe(req) {
    if (PROXIES) {
      const l = String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean);
      if (l.length >= PROXIES) return limpaIp(l[l.length - PROXIES]); // o que o NOSSO proxy viu (o resto da lista pode ser inventado)
    }
    return limpaIp(req.socket.remoteAddress) || '?';
  }
  // limite compartilhado entre instâncias (janela fixa, contada no banco)
  async function limite(chave, max, segundos) {
    const r = await um(`INSERT INTO limites (chave, inicio, n) VALUES ($1, now(), 1)
      ON CONFLICT (chave) DO UPDATE SET
        n = CASE WHEN limites.inicio < now() - make_interval(secs => $2) THEN 1 ELSE limites.n + 1 END,
        inicio = CASE WHEN limites.inicio < now() - make_interval(secs => $2) THEN now() ELSE limites.inicio END
      RETURNING n`, [String(chave).slice(0, 200), segundos]);
    return r.n <= max;
  }
  const seguro = (req) => !!req.socket.encrypted || (PROXIES > 0 && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');
  const hostDe = (req) => String((PROXIES > 0 && req.headers['x-forwarded-host']) || req.headers.host || '').split(',')[0].trim();
  // a cada 10 min (chamado pelo server.js)
  function manutencao() {
    if (!lojaGeoPronta) garanteLojaGeo().catch((e) => console.error('local da pizzaria:', e.message));
    pool.query('DELETE FROM sessoes WHERE expira <= now()').catch(() => {});
    pool.query("DELETE FROM limites WHERE inicio < now() - interval '1 day'").catch(() => {});
    if (contasCli) contasCli.limpeza().catch((e) => console.error('limpeza contas:', e.message));
    if (frota) frota.limpeza().catch((e) => console.error('limpeza entregadores:', e.message));
    carregaAjustesLoja().catch(() => {});
    carregaMarca().catch(() => {});
    carregaSite().catch(() => {});
  }

  /* texto limpo: sem caracteres de controle (quebra de linha só onde faz sentido) */
  const txt = (v, max, linhas) => String(v == null ? '' : v).replace(linhas ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
  const valor = (v, max = 100000) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) && n >= 0 && n <= max ? n : 0; };

  async function sessaoDe(req) {
    const t = cookies(req).pp_sess;
    return t ? um('SELECT token, usuario, nome, admin, papel FROM sessoes WHERE token = $1 AND expira > now()', [t]) : null;
  }
  // garçom (papel "garcom", módulo Salão): só a página do garçom e o que ela usa
  const GARCOM_PODE = /^\/api\/(salao(\/.*)?|eu|logout|eventos|equipe\/minha-senha|cardapio\/publico)$/;
  async function exigeSessao(req) {
    const s = await sessaoDe(req);
    if (!s) throw erro(401, 'entre de novo');
    // demonstração da vitrine (vitrine.js, /_demo): a gestão abre só para olhar; nenhuma escrita passa
    if (s.usuario === 'demo' && req.method !== 'GET' && req.method !== 'HEAD') throw erro(403, 'Demonstração: só para olhar');
    if (s.papel === 'garcom' && !s.admin && !GARCOM_PODE.test(String(req.url || '').split('?')[0])) throw erro(403, 'O acesso de garçom abre só a página do garçom (/garcom).');
    return s;
  }
  async function exigeAdmin(req) { const s = await exigeSessao(req); if (!s.admin) throw erro(403, 'só administradores'); return s; }

  /* ---------------- pedidos ---------------- */
  function validaPedido(b, interno) {
    const token = String(b.token || '');
    if (!/^[A-Za-z0-9]{16,40}$/.test(token)) throw erro(400, 'token inválido');
    const codigo = String(b.codigo || '').toUpperCase();
    if (!/^#[A-Z0-9]{3,8}$/.test(codigo)) throw erro(400, 'código inválido');
    const modo = b.modo === 'entrega' || b.modo === 'retirada' ? b.modo : null;
    if (!modo) throw erro(400, 'modo inválido');
    const itens = (Array.isArray(b.itens) ? b.itens : []).slice(0, 60).map((i) => ({
      qtd: Math.max(1, Math.min(99, Math.round(+i.qtd) || 1)),
      tipo: ['pizza', 'lanche', 'combo', 'produto'].includes(i.tipo) ? i.tipo : 'item',
      nome: txt(i.nome, 120),
      detalhe: txt(i.detalhe, 300),
      obs: txt(i.obs, 300),
      valor: valor(i.valor),
      sabores: Array.isArray(i.sabores) ? i.sabores.slice(0, 4).map((s) => txt(s, 60)) : undefined,
      tamanho: i.tamanho ? txt(i.tamanho, 30) : undefined,
      borda: i.borda ? txt(i.borda, 40) : undefined,
      massa: i.tipo === 'pizza' && i.massa ? txt(i.massa, 40) : undefined, // para o "pedir de novo"
      itemId: i.tipo !== 'pizza' && i.itemId ? txt(i.itemId, 60) : undefined,
      // hamburgueria: lanche da casa personalizado (tirar ingrediente, adicionais, ponto) e combo
      lancheId: (i.tipo === 'lanche' || i.tipo === 'combo') && i.lancheId ? txt(i.lancheId, 60) : undefined,
      comboId: i.tipo === 'combo' && i.comboId ? txt(i.comboId, 60) : undefined,
      tira: (i.tipo === 'lanche' || i.tipo === 'combo') && Array.isArray(i.tira) ? i.tira.slice(0, 20).map((x) => txt(x, 60)).filter(Boolean) : undefined,
      adicionais: (i.tipo === 'lanche' || i.tipo === 'combo') && Array.isArray(i.adicionais) ? i.adicionais.slice(0, 20).map((a) => ({ id: txt(a && a.id, 60), qtd: Math.max(1, Math.min(10, Math.round(+(a && a.qtd)) || 1)) })).filter((a) => a.id) : undefined,
      ponto: (i.tipo === 'lanche' || i.tipo === 'combo') && ['mal', 'ponto', 'bem'].includes(i.ponto) ? i.ponto : undefined,
      acompanhamentoId: i.tipo === 'combo' && i.acompanhamentoId ? txt(i.acompanhamentoId, 60) : undefined,
      bebidaId: i.tipo === 'combo' && i.bebidaId ? txt(i.bebidaId, 60) : undefined,
      // restaurante: produto com variação (tamanho) e opções dos grupos (precos-restaurante.js confere mínimo, máximo e preço)
      produtoId: i.tipo === 'produto' && i.produtoId ? txt(i.produtoId, 60) : undefined,
      variacaoId: i.tipo === 'produto' && i.variacaoId ? txt(i.variacaoId, 60) : undefined,
      opcoes: i.tipo === 'produto' && Array.isArray(i.opcoes) ? i.opcoes.slice(0, 60).map((o) => ({ grupoId: txt(o && o.grupoId, 60), id: txt(o && o.id, 60), qtd: Math.max(1, Math.min(30, Math.round(+(o && o.qtd)) || 1)) })).filter((o) => o.grupoId && o.id) : undefined
    })).filter((i) => i.nome);
    if (!itens.length) throw erro(400, 'pedido sem itens');
    const nome = txt(b.cliente && b.cliente.nome, 80);
    const fone = txt(b.cliente && b.cliente.fone, 30);
    if (!nome) throw erro(400, 'falta o nome');
    if (!interno && fone.replace(/\D/g, '').length < 10) throw erro(400, 'telefone inválido');
    const e = b.endereco || {};
    const pg = b.pagamento || {};
    const canal = interno && CANAIS.includes(b.canal) ? b.canal : 'site';
    return {
      token, codigo, modo, canal,
      cliente: { nome, fone },
      endereco: modo === 'entrega' ? { cep: txt(e.cep, 12), rua: txt(e.rua, 150), numero: txt(e.numero, 20), compl: txt(e.compl, 100), bairro: txt(e.bairro, 100), cidade: txt(e.cidade, 80), ref: txt(e.ref, 150) } : null,
      km: modo === 'entrega' && Number.isFinite(+b.km) && b.km !== null ? Math.round(+b.km * 10) / 10 : null,
      geo: modo === 'entrega' ? geoValido(b.geo) : null,
      // quão certo é o ponto: exato/interpolado (base do IBGE), aproximado (mapa aberto) ou confirmado pelo cliente no mapa
      geoPrec: modo === 'entrega' && geoValido(b.geo) && ['exato', 'interpolado', 'aproximado', 'confirmado'].includes(b.geoPrec) ? b.geoPrec : null,
      itens,
      promocoes: (Array.isArray(b.promocoes) ? b.promocoes : []).slice(0, 10).map((p) => ({ nome: txt(p.nome, 80), valor: valor(p.valor), brinde: txt(p.brinde, 80), tipo: txt(p.tipo, 30) })),
      subtotal: valor(b.subtotal), desconto: valor(b.desconto), taxa: modo === 'entrega' ? valor(b.taxa, 1000) : 0, freteGratis: !!b.freteGratis,
      total: valor(b.total),
      pagamento: { forma: PAGAMENTOS.includes(pg.forma) ? pg.forma : '', trocoPara: pg.trocoPara ? valor(pg.trocoPara) : null, semTroco: !!pg.semTroco },
      obs: txt(b.obs, 500, true),
      cupom: txt(b.cupom, 30)
    };
  }
  async function criaPedido(v, por, interno, origem, contaId) {
    const agora = new Date();
    // pedido do site começa como novo (aguarda a mensagem no WhatsApp); o lançado pela equipe já entra confirmado
    const inicial = interno ? 'preparo' : 'novo';
    const historico = [{ status: 'novo', em: agora.toISOString(), por }].concat(interno ? [{ status: 'preparo', em: agora.toISOString(), por }] : []);
    const p = Object.assign({}, v, { status: inicial, historico, origem, pago: false, entregador: '', obsInterna: '', motivo: '', previsao: null });
    const l = await um('INSERT INTO pedidos (token, codigo, dia, criado_em, atualizado_em, canal, status, modo, total, cliente_chave, dados, conta_id) VALUES ($1, $2, $3, $4, $4, $5, $6, $7, $8, $9, $10::jsonb, $11) ON CONFLICT (token) DO NOTHING RETURNING *',
      [v.token, v.codigo, diaOperacional(v.agendadoPara ? new Date(v.agendadoPara) : agora), /* agendado: entra no dia do horário marcado */ agora.toISOString(), v.canal, inicial, v.modo, v.total, chaveCliente(v.cliente.nome, v.cliente.fone), dadosDoPedido(p), contaId || null]);
    if (l) return { pedido: linhaParaPedido(l), novo: true };
    return { pedido: linhaParaPedido(await um('SELECT * FROM pedidos WHERE token = $1', [v.token])), novo: false }; // o cliente tocou duas vezes: mesmo pedido
  }
  function visaoPublica(p) {
    return {
      codigo: p.codigo, status: p.status, modo: p.modo, criadoEm: p.criadoEm,
      historico: (p.historico || []).map((h) => ({ status: h.status, em: h.em })),
      itens: (p.itens || []).map((i) => ({ qtd: i.qtd, tipo: i.tipo, nome: i.nome, detalhe: i.detalhe, sabores: i.sabores, tamanho: i.tamanho, borda: i.borda })),
      total: p.total, nome: String((p.cliente && p.cliente.nome) || '').split(/\s+/)[0],
      previsao: p.previsao || null,
      agendadoPara: p.agendadoPara || null,
      entregador: p.status === 'saiu' ? p.entregador || '' : '',
      motivo: p.status === 'cancelado' ? p.motivo || '' : '',
      // rastreamento: só com o pedido na rua e um entregador do app; o destino é o endereço do próprio cliente
      rastreio: p.status === 'saiu' && !!p.entregadorId,
      destino: p.status === 'saiu' && p.entregadorId && p.geo ? p.geo : null,
      pagamento: pagamentos.visao(p) // só no pedido pago pelo site: aguardando / pago / vencido
    };
  }
  function aplicaMudancas(p, b, s, ent) {
    const agora = new Date().toISOString();
    if (b.status !== undefined && b.status !== p.status) {
      if (!STATUS.includes(b.status)) throw erro(400, 'status inválido');
      if (b.status === 'saiu' && p.modo !== 'entrega') throw erro(400, p.modo === 'mesa' ? 'pedido da mesa não sai para entrega' : 'pedido de retirada não sai para entrega');
      if (b.status === 'pronto' && p.modo === 'entrega') throw erro(400, 'pedido de entrega sai para entrega');
      p.status = b.status;
      p.historico = (p.historico || []).concat({ status: b.status, em: agora, por: s.nome });
      if (b.status === 'cancelado') p.motivo = txt(b.motivo, 200);
    }
    if (b.pago !== undefined) p.pago = !!b.pago;
    // entregador do app (entregadorId) ou só o nome digitado (entregador)
    if (b.entregadorId !== undefined) {
      if (ent) { p.entregadorId = ent.id; p.entregador = ent.nome; }
      else { p.entregadorId = null; if (b.entregador === undefined) p.entregador = ''; }
    }
    if (b.entregador !== undefined) { p.entregador = txt(b.entregador, 60); if (b.entregadorId === undefined) p.entregadorId = null; }
    if (b.obsInterna !== undefined) p.obsInterna = txt(b.obsInterna, 1000, true);
    if (b.previsaoMin !== undefined) {
      const m = Math.round(+b.previsaoMin);
      p.previsao = m > 0 && m <= 240 ? new Date(Date.now() + m * 60e3).toISOString() : null;
    }
    p.atualizadoEm = agora;
  }

  /* ---------------- tempo real: Server-Sent Events alimentados pelo LISTEN/NOTIFY do Postgres ---------------- */
  const painel = new Set();
  const acompanham = new Map(); // token do pedido -> conexões do cliente
  const seguemMoto = new Map(); // entregador -> conexões de clientes com pedido na rua com ele (recebem a posição)
  const motoboys = new Map();   // entregador -> conexões do app dele
  let conexoesPublicas = 0;
  function abreEventos(req, res) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 4000\n\n');
    req.socket.setTimeout(0);
  }
  const evento = (res, nome, dados) => res.write('event: ' + nome + '\ndata: ' + JSON.stringify(dados) + '\n\n');
  // o cliente só recebe a posição do entregador enquanto o pedido dele está "saiu para entrega" com esse entregador
  function indexaMoto(r) {
    const novo = r.ped && r.ped.st === 'saiu' && r.ped.ent ? r.ped.ent : null;
    if (r.motoIdx === novo) return;
    if (r.motoIdx) { const s = seguemMoto.get(r.motoIdx); if (s) { s.delete(r); if (!s.size) seguemMoto.delete(r.motoIdx); } }
    r.motoIdx = novo;
    if (novo) { const s = seguemMoto.get(novo) || new Set(); s.add(r); seguemMoto.set(novo, s); }
  }
  function avisa(p, nome, moto) {
    for (const r of painel) evento(r, nome, p);
    for (const r of acompanham.get(p.token) || []) {
      r.ped = { id: p.id, ent: p.entregadorId, st: p.status };
      indexaMoto(r);
      evento(r, 'pedido', visaoPublica(p));
      if (moto && r.motoIdx) evento(r, 'moto', moto);
    }
    // app do entregador: atualiza a lista quando um pedido dele muda (ou deixa de ser dele)
    for (const [eid, conj] of motoboys) for (const r of conj) {
      r.ids = r.ids || new Set();
      if (p.entregadorId === eid || r.ids.has(p.id)) {
        evento(r, 'mudou', { id: p.id, status: p.status, meu: p.entregadorId === eid });
        if (p.entregadorId === eid) r.ids.add(p.id); else r.ids.delete(p.id);
      }
    }
  }
  function avisaPosicao(d) {
    const pos = { e: d.ent, lat: d.lat, lng: d.lng, rumo: d.rumo, vel: d.vel, prec: d.prec, t: d.t, bat: d.bat }; // no aviso, d.e é a empresa e d.ent o entregador
    for (const r of painel) evento(r, 'posicao', pos);
    for (const r of seguemMoto.get(d.ent) || []) evento(r, 'moto', { lat: d.lat, lng: d.lng, rumo: d.rumo, vel: d.vel, t: d.t });
  }
  function avisaEntregador(id) {
    for (const r of painel) evento(r, 'entregador', { id });
    for (const r of motoboys.get(id) || []) evento(r, 'jornada', { id });
  }
  // quem grava avisa o banco; todas as instâncias (esta inclusive) escutam e repassam aos navegadores conectados nelas
  const publicaEvento = (obj) => L.publica(obj); // o servidor da frente avisa pelo banco de controle, com a empresa junto
  const publica = (id, tipo) => publicaEvento({ id, tipo });
  async function trataNotificacao(n) {
    try {
      const d = JSON.parse(n.payload);
      if (d.k === 'pos') return avisaPosicao(d);
      if (d.k === 'ent') return avisaEntregador(d.id);
      if (d.k === 'cardapio') return await cardapio.recarrega();
      if (d.k === 'marca') return await carregaMarca();
      if (d.k === 'site') return await carregaSite();
      if (d.k === 'salao') { for (const r of painel) evento(r, 'salao', { mesa: d.mesa, tipo: d.tipo, sabor: d.sabor, nome: d.nome, doce: d.doce, mesas: d.mesas }); return; } // mapa de mesas e página do garçom
      const l = await um('SELECT * FROM pedidos WHERE id = $1', [d.id]);
      if (!l) return;
      const p = linhaParaPedido(l);
      const moto = p.status === 'saiu' && p.entregadorId && (acompanham.get(p.token) || []).size ? await frota.motoPublica(p.entregadorId) : null;
      avisa(p, d.tipo, moto);
    } catch (e) { console.error('evento:', e.message); }
  }
  // depois de ficar sem o LISTEN, os avisos daquele intervalo se perderam: manda todo mundo conectado aqui se atualizar
  async function resincroniza() {
    await cardapio.recarrega().catch((e) => console.error('cardápio:', e.message));
    for (const r of painel) evento(r, 'ola', { dia: diaOperacional() }); // o painel recarrega os pedidos do dia ao receber "ola"
    const tokens = Array.from(acompanham.keys());
    if (tokens.length) {
      try { for (const l of await todos('SELECT * FROM pedidos WHERE token = ANY($1)', [tokens])) avisa(linhaParaPedido(l), 'atualizado', null); }
      catch (e) { console.error('resincroniza:', e.message); }
    }
    for (const id of motoboys.keys()) for (const r of motoboys.get(id) || []) evento(r, 'jornada', { id });
  }
  // a cada 25 s (chamado pelo server.js): mantém as conexões abertas e encerra as do painel cuja sessão expirou e as de
  // aparelhos despareados
  async function ping() {
    pagamentos.vence().catch((e) => console.error('[' + L.slug + '] pagamento online:', e.message)); // prazo dos pedidos não pagos
    const tokens = Array.from(painel, (r) => r.sessao);
    let validas = new Set(tokens);
    if (tokens.length) {
      try { validas = new Set((await todos('SELECT token FROM sessoes WHERE token = ANY($1) AND expira > now()', [tokens])).map((x) => x.token)); } catch (e) { /* banco fora: mantém */ }
    }
    for (const r of painel) { if (!validas.has(r.sessao)) r.end(); else r.write(': ping\n\n'); }
    for (const c of acompanham.values()) for (const r of c) r.write(': ping\n\n');
    const aparelhos = [];
    for (const c of motoboys.values()) for (const r of c) aparelhos.push(r.tokenHash);
    let pareados = new Set(aparelhos);
    if (aparelhos.length) {
      try { pareados = new Set((await todos('SELECT token_hash FROM entregadores WHERE token_hash = ANY($1) AND ativo', [aparelhos])).map((x) => x.token_hash)); } catch (e) { /* banco fora: mantém */ }
    }
    for (const c of motoboys.values()) for (const r of c) { if (!pareados.has(r.tokenHash)) r.end(); else r.write(': ping\n\n'); }
  }

  // muda um pedido com a linha travada (equipe na gestão ou entregador no app) e avisa todo mundo
  async function alteraPedido(id, corpo, quem, confere) {
    const quer = corpo.entregadorId;
    const ent = quer !== undefined && quer !== null && quer !== '' ? await um('SELECT id, nome FROM entregadores WHERE id = $1 AND ativo', [+quer]) : null;
    if (quer !== undefined && quer !== null && quer !== '' && !ent) throw erro(400, 'entregador não encontrado');
    const salvo = await transacao(async (c) => {
      const l = (await c.query('SELECT * FROM pedidos WHERE id = $1 FOR UPDATE', [id])).rows[0];
      if (!l) throw erro(404, 'pedido não encontrado');
      const ped = linhaParaPedido(l);
      if (confere) confere(ped);
      aplicaMudancas(ped, corpo, quem, ent);
      return linhaParaPedido((await c.query('UPDATE pedidos SET status = $1, atualizado_em = $2, dados = $3::jsonb, entregador_id = $4 WHERE id = $5 RETURNING *', [ped.status, ped.atualizadoEm, dadosDoPedido(ped), ped.entregadorId || null, ped.id])).rows[0]);
    });
    publica(salvo.id, 'atualizado');
    push.aoMudar(salvo); // aviso no celular: volta na hora; o envio é depois e um erro só vai para o log (push.js)
    zap.aoMudar(salvo); // aviso automático no WhatsApp (Cloud API), quando a loja ligou (whatsapp.js)
    await marketing.aoMudar(salvo); // cancelado: o cupom pessoal volta; concluído: a indicação premia os dois (marketing.js)
    await fidelidade.aoMudar(salvo); // concluído: crédito ou selo; cancelado: estorno e devolução do saldo usado (fidelidade.js; erros só no log)
    return salvo;
  }

  /* ---------------- páginas (site e gestão), comprimidas uma vez por versão ---------------- */
  // cada página leva o cardápio publicado: o bloco pp-data (site e gestão) e o pp-loja (app do entregador) são
  // trocados pela versão atual do banco; a página comprimida é refeita quando o arquivo ou a versão mudam
  const jsonNaPagina = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
  const blocoJson = (html, id, valor) => {
    const re = new RegExp('(<script type="application/json" id="' + id + '">)[\\s\\S]*?(</script>)');
    if (re.test(html)) return html.replace(re, (m, a, b) => a + jsonNaPagina(valor) + b);
    const i = html.indexOf('<script type="application/json" id="pp-data">');
    const bloco = '<script type="application/json" id="' + id + '">' + jsonNaPagina(valor) + '</script>\n';
    return i >= 0 ? html.slice(0, i) + bloco + html.slice(i) : html;
  };
  // logos já no HTML (cabeçalho e selo do topo): a primeira pintura sai com a marca, sem esperar o script do app (que
  // continua aplicando, igual). Só endereços conhecidos: /_marca/... ou data URI de imagem pequena (os SVGs gerados)
  const LOGO_OK = /^(\/_marca\/[a-z0-9.-]+\.webp|data:image\/(?:svg\+xml|png|jpeg|webp)[;,][^"'<>\s\\()]*)$/i;
  function logosNoHtml(html) {
    const m = html.match(/<script type="application\/json" id="pp-logos">([\s\S]*?)<\/script>/);
    if (!m) return html;
    let l; try { l = JSON.parse(m[1]); } catch (e) { return html; }
    const ok = (k) => typeof l[k] === 'string' && l[k].length < 12000 && LOGO_OK.test(l[k]) ? l[k].replace(/&/g, '&amp;') : '';
    html = html.replace(/<img\b([^>]*?)\sdata-logo="(h|v|selo)"([^>]*)>/g, (t, a, k, b) => (/\ssrc=/.test(a + b) || !ok(k) ? t : '<img' + a + ' data-logo="' + k + '" src="' + ok(k) + '"' + b + '>'));
    html = html.replace(/(<div\b[^>]*?)\sdata-logo-bg="(h|v|selo)"([^>]*)>/g, (t, a, k, b) => (/\sstyle=/.test(a + b) || !ok(k) ? t : a + ' data-logo-bg="' + k + '" style="background-image:url(' + ok(k) + ')"' + b + '>'));
    const selo = ok('selo');
    if (selo && selo.startsWith('/') && html.includes('data-logo-bg="selo"')) { // o selo do topo é a maior pintura: baixa já
      const mt = html.indexOf('<!--pp-tema-->');
      if (mt >= 0) html = html.slice(0, mt) + '<link rel="preload" as="image" href="' + selo + '" fetchpriority="high">\n' + html.slice(mt);
    }
    return html;
  }
  function comCardapio(html, siteOverride, semTema) { return semTema ? comCardapioBase(html, siteOverride, semTema) : logosNoHtml(comCardapioBase(html, siteOverride, semTema)); }
  // selo "Feito com Forni" no rodapé do site (forni.js): leva à página do produto, marcando de qual loja veio
  const urlSeloForni = () => (L.produtoOrigem ? L.produtoOrigem() : '') + '/?utm_source=selo&amp;utm_medium=site-da-loja&amp;utm_content=' + encodeURIComponent(L.slug || '');
  function comCardapioBase(html, siteOverride, semTema) {
    if (html.includes('%%FORNI_URL%%')) html = html.replace(/%%FORNI_URL%%/g, () => urlSeloForni());
    if (html.includes('%%FORNI_PRIV%%')) html = html.replace(/%%FORNI_PRIV%%/g, () => (L.produtoOrigem ? L.produtoOrigem() : '') + '/privacidade');
    const ef = siteEfetivo(siteOverride);
    const mp = marcaParaPagina(ef);
    if (ef && !semTema) { // template: CSS e fontes por cima do estilo da página, a configuração no pp-site e o SEO (a gestão tem visual próprio: semTema)
      const mt = html.indexOf('<!--pp-tema-->'); // site da pizza: marcador logo depois do CSS da página (antes do conteúdo)
      const i = mt >= 0 ? mt : html.indexOf('<script type="application/json" id="pp-data">');
      if (i >= 0) html = html.slice(0, i) + L.temas.estilo(ef.tema) + html.slice(i);
      html = blocoJson(html, 'pp-site', ef);
      html = L.temas.seo(html, ef, (mp && mp.marca.nome) || L.empresa.nome, siteUrl());
      // template com fontes próprias: as da loja (fontes-loja.js) não são usadas, então não pré-carrega
      if ((L.temas.tema(ef.tema) || {}).fontes) html = html.replace(/<!--fontes-loja-->[\s\S]*?<!--\/fontes-loja-->/, '');
    }
    if (semTema) { // gestão: o título do arquivo traz a empresa padrão; já sai com o nome desta (a gestão completa depois)
      const nm = String((mp && mp.marca.nome) || L.empresa.nome || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      if (nm) html = html.replace(/<title>Gestão · [^<]*<\/title>/, () => '<title>Gestão · ' + nm + '</title>');
    }
    html = blocoJson(html, 'pp-empresa', { id: L.empresa.id, slug: L.empresa.slug, nome: (mp && mp.marca.nome) || L.empresa.nome, tipo: L.empresa.tipo, produto: L.produto || '', legado: !!L.legado });
    if (mp) { html = blocoJson(html, 'pp-marca', mp.marca); if (mp.logos) html = blocoJson(html, 'pp-logos', mp.logos); }
    // app na tela inicial: manifesto da loja e a cor da barra do navegador (só no site do cliente)
    if (!semTema && !html.includes('rel="manifest"')) html = html.replace('</head>', () => '<link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="' + coresDaLoja().principal + '"></head>');
    // selo do topo da pizza já com o texto da empresa (ou fora, se vazio): o app escondia depois e a página pulava
    if (mp && !semTema && mp.marca.selo !== undefined) html = html.replace(/<span class="selo-huum">[\s\S]*?<\/span>/, () => (mp.marca.selo ? '<span class="selo-huum">' + String(mp.marca.selo).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])) + '</span>' : '<span class="selo-huum" hidden></span>'));
    // app do entregador (pp-loja): o arquivo gerado traz o logo e o nome da empresa padrão; aqui vão os desta empresa
    if (mp) html = html.replace(/(<script type="application\/json" id="pp-loja">)([\s\S]*?)(<\/script>)/, (m0, a, atual, b) => {
      try { const o = JSON.parse(atual); if (mp.logos) o.logo = mp.logos.h; if (mp.marca.nome) o.nome = mp.marca.nome; return a + jsonNaPagina(o) + b; } catch (er) { return m0; }
    });
    if (!cardapio || (!cardapio.versao() && !Object.keys(ajustesLoja.valores).length)) return html; // cardápio: nada por cima do arquivo
    const d = semTema ? dadosSiteCompleto() : dadosSite(), cfg = d.config || {};
    return html
      .replace(/(<script type="application\/json" id="pp-data">)[\s\S]*?(<\/script>)/, (m, a, b) => a + jsonNaPagina(semTema ? d : comMaisPedidos(d)) + b)
      .replace(/(<script type="application\/json" id="pp-loja">)([\s\S]*?)(<\/script>)/, (m, a, atual, b) => {
        try { return a + jsonNaPagina(Object.assign(JSON.parse(atual), { nome: (mp && mp.marca.nome) || cfg.nome || 'Pizzaria', whatsapp: cfg.whatsapp || '', endereco: cfg.endereco || '' })) + b; } catch (e) { return m; }
      });
  }
  /* ---------------- app na tela inicial (PWA): manifesto e ícone com a marca da loja ---------------- */
  // o service worker continua o do aviso no celular (/sw.js, push.js); aqui só o manifesto e o ícone
  function coresDaLoja() {
    const ef = siteEfetivo(), v = marca.valores;
    // visual original da hamburgueria (forno-tradicional não muda nada na página): as cores são as da própria pagina.html
    const c = ef && ef.tema === 'forno-tradicional' && L.empresa.tipo === 'hamburgueria' ? { fundo: '#FBF5EC', principal: '#2B1B12' } : (ef && (L.temas.tema(ef.tema) || {}).cores) || {};
    const hex = (x) => (/^#[0-9a-f]{6}$/i.test(x || '') ? x : '');
    const fundo = hex(c.fundo) || '#FBF4E6';
    const escuro = ((n) => (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 90)(parseInt(fundo.slice(1), 16));
    // template escuro: a "principal" dele é clara (cor de texto); a barra do navegador fica com o fundo
    return { principal: hex(ef && ef.ajustes && ef.ajustes.corPrincipal) || (escuro ? fundo : '') || hex(c.principal) || hex(v.cor) || '#0F4D23', fundo };
  }
  const nomeDaLoja = () => { const mp = marcaParaPagina(siteEfetivo()); return String((mp && mp.marca.nome) || (dadosSite().config || {}).nome || L.empresa.nome || 'Loja'); };
  function enviaManifesto(req, res) {
    const nome = nomeDaLoja(), cor = coresDaLoja();
    // nome curto (embaixo do ícone): as últimas palavras que cabem em 12 letras ("Pizzaria Bella Napoli" → "Bella Napoli")
    let curto = nome;
    if (nome.length > 12) { curto = ''; for (const w of nome.split(/\s+/).filter((x) => x.length > 2).reverse()) { const t = curto ? w + ' ' + curto : w; if (t.length > 12) break; curto = t; } curto = curto || nome.slice(0, 12); }
    const corpo = Buffer.from(JSON.stringify({
      name: nome, short_name: curto, description: 'Peça na ' + nome + ' pelo site, sem baixar nada.', lang: 'pt-BR', dir: 'ltr',
      id: '/', start_url: '/?origem=app', scope: '/', display: 'standalone', orientation: 'portrait',
      background_color: cor.fundo, theme_color: cor.principal,
      icons: [{ src: '/icone.svg?v=' + marca.versao, sizes: 'any', type: 'image/svg+xml', purpose: 'any' }, { src: '/icone.svg?v=' + marca.versao + '&m=1', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' }]
    }));
    res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Content-Length': corpo.length, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : corpo);
  }
  // ícone quadrado: o logo quadrado da loja (embutido no SVG, que não pode buscar nada de fora) sobre o fundo da marca;
  // sem logo, o selo com as iniciais (o mesmo do site). Com ?m=1 (maskable), uma margem maior para o recorte do celular.
  async function enviaIcone(req, res, url) {
    const v = marca.valores, cor = coresDaLoja(), nome = nomeDaLoja(), m = url.searchParams.get('m') === '1';
    const pad = m ? 96 : 40, lado = 512 - pad * 2;
    let dentro = '';
    const id = (String(v.logoQ || '').match(/^\/fotos\/([a-f0-9]{24})$/) || [])[1];
    const f = id ? await um('SELECT tipo, dados FROM fotos WHERE id = $1', [id]).catch(() => null) : null;
    if (f && /^image\/(png|jpeg|webp)$/.test(f.tipo)) dentro = '<image href="data:' + f.tipo + ';base64,' + f.dados.toString('base64') + '" x="' + pad + '" y="' + pad + '" width="' + lado + '" height="' + lado + '" preserveAspectRatio="xMidYMid meet"/>';
    else dentro = '<image href="' + logoPadrao(nome, cor.principal, false).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '" x="' + pad + '" y="' + pad + '" width="' + lado + '" height="' + lado + '"/>';
    const corpo = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="' + (m ? 0 : 112) + '" fill="' + cor.fundo + '"/>' + dentro + '</svg>');
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Content-Length': corpo.length, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : corpo);
  }
  // "Sabores mais pedidos" do montador da pizza: os sabores mais pedidos pelo site nos últimos 90 dias (meio a meio
  // conta meia pizza para cada sabor). Refeito no máximo a cada hora, sem segurar a página (a página seguinte já leva).
  // Sem histórico (menos de 10 pizzas), vale a lista manual da loja (config.maisPedidos) e, sem ela, o site usa os
  // clássicos do cardápio (src/app.js).
  const maisPed = { em: 0, versao: 0, lista: [], buscando: false };
  function atualizaMaisPedidos() {
    if (maisPed.buscando || Date.now() - maisPed.em < 3600e3 || L.empresa.tipo === 'hamburgueria') return;
    maisPed.buscando = true;
    todos(`SELECT s AS id, SUM(COALESCE(NULLIF(i->>'qtd', '')::numeric, 1) / GREATEST(jsonb_array_length(i->'sabores'), 1)) AS n
      FROM pedidos, jsonb_array_elements(CASE WHEN jsonb_typeof(dados->'itens') = 'array' THEN dados->'itens' ELSE '[]'::jsonb END) i,
        jsonb_array_elements_text(CASE WHEN jsonb_typeof(i->'sabores') = 'array' THEN i->'sabores' ELSE '[]'::jsonb END) s
      WHERE NOT demo AND status <> 'cancelado' AND criado_em > now() - interval '90 days' AND i->>'tipo' = 'pizza'
      GROUP BY s ORDER BY n DESC LIMIT 8`).then((r) => {
      const total = r.reduce((t, x) => t + +x.n, 0);
      const lista = total >= 10 ? r.map((x) => x.id) : [];
      if (JSON.stringify(lista) !== JSON.stringify(maisPed.lista)) { maisPed.lista = lista; maisPed.versao++; }
    }).catch((e) => console.error('mais pedidos (' + L.slug + '):', e.message)).finally(() => { maisPed.em = Date.now(); maisPed.buscando = false; });
  }
  const comMaisPedidos = (d) => (d.tipo === 'hamburgueria' ? d : Object.assign({}, d, { maisPedidos: maisPed.lista.length ? maisPed.lista : ((d.config || {}).maisPedidos || []) }));
  const cachePaginas = new Map();
  function enviaPagina(req, res, arq) {
    const st = fs.statSync(arq);
    if (arq !== PAGINA_GESTAO) atualizaMaisPedidos();
    const chave = st.mtimeMs + '|' + maisPed.versao + '|' + (cardapio ? cardapio.versao() : 0) + '|' + ajustesLoja.versao + '|' + marca.versao + '|' + site.versao + '|' + (L.versaoEmpresa ? L.versaoEmpresa() : 0);
    let c = cachePaginas.get(arq);
    if (!c || c.chave !== chave) { const buf = Buffer.from(comCardapio(fs.readFileSync(arq, 'utf8'), undefined, arq === PAGINA_GESTAO)); c = { chave, buf, gz: zlib.gzipSync(buf, { level: 9 }) }; cachePaginas.set(arq, c); }
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const h = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN', Vary: 'Accept-Encoding', 'Content-Length': gz ? c.gz.length : c.buf.length };
    if (gz) h['Content-Encoding'] = 'gzip';
    res.writeHead(200, h);
    res.end(req.method === 'HEAD' ? undefined : gz ? c.gz : c.buf);
  }

  // módulo Salão: a página do site com o cardápio do salão e o modo mesa (QR da mesa e tablet)
  function enviaPaginaSalao(req, res) {
    const arq = pagina();
    const st = fs.statSync(arq);
    const chave = 'salao|' + arq + '|' + st.mtimeMs + '|' + (cardapio ? cardapio.versao() : 0) + '|' + ajustesLoja.versao + '|' + marca.versao + '|' + site.versao + '|' + (L.versaoEmpresa ? L.versaoEmpresa() : 0);
    let c = cachePaginas.get('salao');
    if (!c || c.chave !== chave) {
      let html = comCardapio(fs.readFileSync(arq, 'utf8'));
      html = blocoJson(html, 'pp-data', dadosSalao());
      html = blocoJson(html, 'pp-mesa', { ativo: true });
      html = html.replace(/<meta name="robots"[^>]*>/i, '').replace(/<head>/i, '<head><meta name="robots" content="noindex">');
      const buf = Buffer.from(html);
      c = { chave, buf, gz: zlib.gzipSync(buf, { level: 9 }) }; cachePaginas.set('salao', c);
    }
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const h = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'SAMEORIGIN', Vary: 'Accept-Encoding', 'Content-Length': gz ? c.gz.length : c.buf.length };
    if (gz) h['Content-Encoding'] = 'gzip';
    res.writeHead(200, h);
    res.end(req.method === 'HEAD' ? undefined : gz ? c.gz : c.buf);
  }

  // prévia do portal: a página com a configuração em edição, sem cache e só dentro do portal (iframe)
  function enviaPrevia(req, res, dados) {
    const buf = Buffer.from(comCardapio(fs.readFileSync(pagina(), 'utf8'), dados));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'frame-ancestors ' + (L.portalOrigem ? L.portalOrigem() : "'self'"), 'Content-Length': buf.length });
    res.end(req.method === 'HEAD' ? undefined : buf);
  }
  // vitrine do produto (vitrine.js): a página pronta (o site, com a aparência pedida, ou a gestão) e a chave da versão
  const arqPagina = (qual) => (qual === 'gestao' ? PAGINA_GESTAO : pagina());
  const versaoPaginas = (qual) => fs.statSync(arqPagina(qual)).mtimeMs + '|' + (cardapio ? cardapio.versao() : 0) + '|' + ajustesLoja.versao + '|' + marca.versao + '|' + site.versao + '|' + (L.versaoEmpresa ? L.versaoEmpresa() : 0);
  const htmlPagina = (qual, dados) => comCardapio(fs.readFileSync(arqPagina(qual), 'utf8'), dados, qual === 'gestao');

  /* ---------------- gestão: análises e clientes (agregados no próprio banco) ---------------- */
  const cidadeDe = (c) => String(c || '').split('/')[0].trim();
  // linha compacta: o painel calcula os gráficos no navegador, sem ida e volta a cada filtro
  function linhaAnalise(l) {
    const d = l.dados;
    const t0 = Date.parse(l.criado_em);
    return {
      id: l.id, c: l.codigo, d: l.dia, t: l.criado_em, s: l.status, ca: l.canal, m: l.modo, tot: l.total,
      sub: d.subtotal || 0, des: d.desconto || 0, tx: d.taxa || 0, km: d.km == null ? null : d.km,
      ci: d.endereco ? cidadeDe(d.endereco.cidade) : '', ba: d.endereco ? d.endereco.bairro || '' : '',
      g: d.geo ? [d.geo.lat, d.geo.lng] : null, pg: (d.pagamento || {}).forma || '',
      cl: l.cliente_chave, nm: (d.cliente && d.cliente.nome) || '', nv: l.novo_cliente ? 1 : 0,
      it: (d.itens || []).map((i) => [i.tipo === 'pizza' ? 1 : 0, i.qtd, i.valor, i.tamanho || '', (i.sabores || []).join('+'), i.borda || '', i.tipo === 'pizza' ? '' : i.nome]),
      h: (d.historico || []).map((x) => [x.status, Math.round((Date.parse(x.em) - t0) / 6000) / 10]),
      en: d.entregador || '', mo: d.motivo || '', dm: l.demo ? 1 : 0
    };
  }
  // "cliente novo" = este é o primeiro pedido não cancelado dele (de todos os tempos)
  const SQL_ANALISE = `
    SELECT p.*, (f.primeiro_id = p.id) AS novo_cliente
    FROM pedidos p
    LEFT JOIN (SELECT DISTINCT ON (cliente_chave) cliente_chave, id AS primeiro_id FROM pedidos WHERE status <> 'cancelado' ORDER BY cliente_chave, criado_em, id) f
      ON f.cliente_chave = p.cliente_chave
    WHERE p.dia BETWEEN $1 AND $2
    ORDER BY p.id`;
  // ficha de cada cliente: tudo calculado em SQL (cresce com o banco, não com a memória do servidor)
  const sqlClientes = (filtro) => `
    WITH base AS (
      SELECT cliente_chave, dia, criado_em, status, total, canal, modo, demo,
             dados->'cliente'->>'nome' AS nome, NULLIF(dados->'cliente'->>'fone', '') AS fone,
             NULLIF(dados->'endereco'->>'bairro', '') AS bairro, NULLIF(split_part(dados->'endereco'->>'cidade', '/', 1), '') AS cidade
      FROM pedidos ${filtro ? 'WHERE cliente_chave = $1' : ''}
    ), agg AS (
      SELECT cliente_chave AS chave,
        (array_agg(nome ORDER BY criado_em DESC))[1] AS nome,
        (array_agg(fone ORDER BY criado_em DESC) FILTER (WHERE fone IS NOT NULL))[1] AS fone,
        COUNT(*) FILTER (WHERE status <> 'cancelado') AS pedidos,
        COUNT(*) FILTER (WHERE status = 'cancelado') AS cancelados,
        COALESCE(SUM(total) FILTER (WHERE status <> 'cancelado'), 0) AS gasto,
        MIN(dia) FILTER (WHERE status <> 'cancelado') AS primeiro,
        MAX(dia) FILTER (WHERE status <> 'cancelado') AS ultimo,
        mode() WITHIN GROUP (ORDER BY bairro) FILTER (WHERE status <> 'cancelado') AS bairro,
        (array_agg(cidade ORDER BY criado_em DESC) FILTER (WHERE cidade IS NOT NULL))[1] AS cidade,
        mode() WITHIN GROUP (ORDER BY canal) FILTER (WHERE status <> 'cancelado') AS canal,
        COUNT(*) FILTER (WHERE status <> 'cancelado' AND modo = 'entrega') AS entregas,
        BOOL_AND(demo) AS demo
      FROM base GROUP BY cliente_chave
    ), sab AS (
      SELECT p.cliente_chave, s.sabor, SUM((it->>'qtd')::numeric / GREATEST(jsonb_array_length(it->'sabores'), 1)) AS q
      FROM pedidos p
      CROSS JOIN LATERAL jsonb_array_elements(p.dados->'itens') it
      CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(it->'sabores') = 'array' THEN it->'sabores' ELSE '[]'::jsonb END) s(sabor)
      WHERE p.status <> 'cancelado' AND it->>'tipo' = 'pizza' ${filtro ? 'AND p.cliente_chave = $1' : ''}
      GROUP BY p.cliente_chave, s.sabor
    ), top AS (
      SELECT cliente_chave, (array_agg(sabor ORDER BY q DESC, sabor))[1:3] AS sabores FROM sab GROUP BY cliente_chave
    )
    SELECT a.*, COALESCE(t.sabores, '{}') AS sabores, COALESCE(c.notas, '') AS notas, COALESCE(c.tags, '[]'::jsonb) AS tags,
      ct.id AS conta_id, ct.email AS conta_email, ct.origem AS conta_origem, (ct.google_sub IS NOT NULL) AS conta_google, ct.criado_em AS conta_desde,
      ct.ultimo_acesso AS conta_acesso, ct.ofertas AS conta_ofertas, (ct.historico_chave IS NOT NULL) AS conta_historico,
      (NOT ct.ofertas AND ct.ofertas_em IS NOT NULL) AS conta_recusou, COALESCE(c.nascimento, ct.nascimento) AS nascimento, (o.cliente IS NOT NULL) AS optout
    FROM agg a LEFT JOIN top t ON t.cliente_chave = a.chave LEFT JOIN clientes c ON c.chave = a.chave LEFT JOIN contas ct ON ct.fone_chave = a.chave LEFT JOIN mk_optout o ON o.cliente = a.chave`;
  const fichaCliente = (l) => ({
    chave: l.chave, nome: l.nome || '', fone: l.fone || '', pedidos: l.pedidos, cancelados: l.cancelados, gasto: Math.round(l.gasto * 100) / 100, primeiro: l.primeiro, ultimo: l.ultimo, bairro: l.bairro || '', cidade: l.cidade || '', canal: l.canal || '', entregas: l.entregas, sabores: l.sabores || [], notas: l.notas, tags: l.tags, demo: !!l.demo,
    nascimento: l.nascimento || '', semCampanha: !!(l.optout || l.conta_recusou), optout: !!l.optout,
    conta: l.conta_id ? { id: l.conta_id, email: l.conta_email, origem: l.conta_origem, google: !!l.conta_google, desde: l.conta_desde, acesso: l.conta_acesso, ofertas: !!l.conta_ofertas, historico: !!l.conta_historico } : null
  });
  const contaDemo = async () => (await um('SELECT COUNT(*) AS n FROM pedidos WHERE demo')).n;
  const dataParam = (url, nome) => { const v = url.searchParams.get(nome) || ''; return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };

  /* ---------------- módulos: contas dos clientes e entregadores ---------------- */
  // por onde sai o email: a gestão (Configurações → Email, no banco, senha cifrada) ou, sem ela, o ambiente (SMTP_URL)
  const email = require('./email.js')({ pool, erro, json, lerCorpo, exigeAdmin, lerConfig, gravaConfig, limite, txt, segredo: L.segredo, nomeLoja: () => (marcaAtual().nome || (dadosSite().config || {}).nome || L.empresa.nome) });
  function infoApk() {
    try { const st = fs.statSync(APK); return { tamanho: st.size, em: st.mtime.toISOString() }; } catch (e) { return null; }
  }
  const ctx = {
    siteUrl, empresa: L.empresa, recursos,
    pool, um, todos, transacao, erro, json, jsonZ, lerCorpo, cookies, ipDe, txt, chaveCliente, geoValido, linhaParaPedido, limite, seguro,
    exigeSessao, exigeAdmin, lerConfig, gravaConfig, dadosSite, diaOperacional, publicaEvento, publica, alteraPedido, email,
    dadosDoPedido, validaPedido, dadosSalao, precosSalao,
    hub: { abreEventos, evento, motoboys, apk: infoApk }
  };
  const contasCli = require('./contas.js')(ctx);
  const frota = require('./entregadores.js')(ctx);
  const acerto = require('./acerto.js')(ctx); // acerto dos entregadores: repasse, km e bairros (acerto.js)
  // aviso no celular (Web Push) do acompanhamento: /sw.js, /api/push/* e o envio a cada mudança de etapa (push.js)
  const push = require('./push.js')(Object.assign({ segredo: L.segredo, pasta: path.dirname(PAGINA_GESTAO), nomeLoja: () => marcaAtual().nome || (dadosSite().config || {}).nome || L.empresa.nome }, ctx));
  // pagamento online na conta Mercado Pago da loja e aviso automático pelo WhatsApp (Cloud API da Meta)
  const pagamentos = require('./pagamentos.js')(Object.assign({ segredo: L.segredo, nomeLoja: () => marcaAtual().nome || (dadosSite().config || {}).nome || L.empresa.nome }, ctx));
  const zap = require('./whatsapp.js')(Object.assign({ segredo: L.segredo }, ctx));
  const enderecos = L.enderecos; // base do IBGE: uma só, no banco de controle
  const equipe = require('./equipe.js')(Object.assign({ dirDados: L.dirDados }, ctx));
  const salao = require('./salao.js')(ctx); // módulos Salão e Rodízio (mesas, contas, garçom, tablet)
  // pedido agendado, avaliações e fidelidade: cada um com as suas rotas (/api/agenda, /api/avaliacoes, /api/fidelidade)
  const agenda = require('./agenda.js')(ctx);
  const avaliacoes = require('./avaliacoes.js')(ctx);
  const fidelidade = require('./fidelidade.js')(Object.assign({ contaDe: contasCli.contaDe }, ctx));
  // Marketing (marketing.js): campanhas com cupom pessoal, carrinhos, indicações e aniversariantes
  const marketing = require('./marketing.js')(Object.assign({ contaDe: contasCli.contaDe, lerFidelidade: fidelidade.lerCfg }, ctx));
  cardapio = require('./cardapio.js')(Object.assign({}, ctx, {
    dadosArquivo,
    aoMudar: () => { cachePrecos = { dados: null, p: null }; garanteLojaGeo().catch((e) => console.error('local da pizzaria:', e.message)); }
  }));

  // onde fica a pizzaria: pelo endereço publicado no site (config.endereco), achado na base do IBGE pelo número.
  // Refeito quando o endereço muda; um ponto marcado à mão (fonte "manual") nunca é trocado.
  let lojaGeoPronta = false;
  async function garanteLojaGeo() {
    const endereco = String((dadosSite().config || {}).endereco || '').trim();
    const atual = await lerConfig('lojaGeo', null);
    if (atual && (atual.fonte === 'manual' || (atual.fonte === 'ibge' && atual.endereco === endereco))) { lojaGeoPronta = true; return; }
    const m = endereco.match(/^\s*([^,]+),\s*(\d+)/);
    if (!m) return;
    const partes = endereco.split(/\s+-\s+/);
    const cidade = partes.length >= 2 ? partes[partes.length - 2].split(',').pop().trim() : '';
    const r = await enderecos.procura({ rua: m[1], numero: m[2], cep: (dadosSite().config || {}).cepLoja || '', cidade });
    if (!r || !['exato', 'interpolado'].includes(r.precisao)) return; // sem a base do IBGE: fica o que houver
    await gravaConfig('lojaGeo', { lat: r.lat, lng: r.lng, fonte: 'ibge', precisao: r.precisao, endereco });
    lojaGeoPronta = true;
    console.log('Local da pizzaria pelo IBGE (' + r.precisao + '): ' + r.lat + ', ' + r.lng);
  }

  /* ---------------- rotas ---------------- */
  async function rota(req, res) {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    const m = req.method;

    if ((m === 'GET' || m === 'HEAD') && (p === '/' || p === '/index.html')) return enviaPagina(req, res, pagina());
    if ((m === 'GET' || m === 'HEAD') && (p === '/gestao' || p === '/gestao/')) {
      if (!fs.existsSync(PAGINA_GESTAO)) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('A gestão ainda não foi gerada: rode node build.js'); }
      return enviaPagina(req, res, PAGINA_GESTAO);
    }
    // app do entregador: a página (também aberta dentro do app Android) e o instalador do app
    if ((m === 'GET' || m === 'HEAD') && (p === '/motoboy' || p === '/motoboy/')) {
      if (!fs.existsSync(PAGINA_MOTOBOY)) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('A página do entregador ainda não foi gerada: rode node build.js'); }
      return enviaPagina(req, res, PAGINA_MOTOBOY);
    }
    // módulo Salão: a mesa (QR Code), o tablet da mesa e a página do garçom
    if ((m === 'GET' || m === 'HEAD') && (/^\/m\/[A-Za-z0-9_-]{8,40}\/?$/.test(p) || p === '/tablet' || p === '/tablet/')) return enviaPaginaSalao(req, res);
    if ((m === 'GET' || m === 'HEAD') && (p === '/garcom' || p === '/garcom/')) {
      if (!PAGINA_GARCOM || !fs.existsSync(PAGINA_GARCOM)) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('A página do garçom ainda não foi gerada: rode node build.js'); }
      return enviaPagina(req, res, PAGINA_GARCOM);
    }
    if ((m === 'GET' || m === 'HEAD') && p === '/motoboy/app.apk') {
      if (!recursos().appEntregador) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('O plano desta loja não inclui o app do entregador. Use a página ' + (siteUrl() || '') + '/motoboy no navegador.'); }
      const info = infoApk();
      if (!info) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('O app do entregador ainda não foi gerado (node android/gerar-apk.js).'); }
      res.writeHead(200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Length': info.tamanho, 'Content-Disposition': 'attachment; filename="entregador.apk"', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      if (m === 'HEAD') return res.end();
      return fs.createReadStream(APK).pipe(res);
    }
    if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
    if (p === '/manifest.webmanifest' && (m === 'GET' || m === 'HEAD')) return enviaManifesto(req, res); // "adicionar à tela inicial"
    if (p === '/icone.svg' && (m === 'GET' || m === 'HEAD')) return enviaIcone(req, res, url);
    if (p === '/sw.js' || p.startsWith('/api/push/')) return push.rota(req, res, url); // aviso no celular (push.js)
    if (p.startsWith('/p/') || p.startsWith('/api/whatsapp/') || p.startsWith('/api/ajustes/whatsapp')) return zap.rota(req, res, url); // link curto e WhatsApp (whatsapp.js)
    if (p.startsWith('/api/pagar/') || p.startsWith('/api/pagamentos') || p.startsWith('/api/ajustes/pagamentos')) return pagamentos.rota(req, res, url); // pagamento online (pagamentos.js)
    if ((m === 'GET' || m === 'HEAD') && p.startsWith('/fotos/')) return cardapio.foto(req, res, p.slice(7));
    if (!p.startsWith('/api/')) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    if (p === '/api/conta' || p.startsWith('/api/conta/') || p === '/api/contas' || p.startsWith('/api/contas/')) return contasCli.rota(req, res, url);
    if (p.startsWith('/api/motoboy/') || p === '/api/entregadores' || p.startsWith('/api/entregadores/')) return frota.rota(req, res, url);
    if (p === '/api/acerto' || p.startsWith('/api/acerto/')) return acerto.rota(req, res, url);
    if (p === '/api/ajustes/email' || p.startsWith('/api/ajustes/email/')) return email.rota(req, res, url);
    if (p === '/api/ajustes/google' || p.startsWith('/api/ajustes/google/')) return contasCli.rotaAjustes(req, res, url);
    if (p === '/api/geo/endereco') return enderecos.rota(req, res, url);
    if (p === '/api/equipe' || p.startsWith('/api/equipe/')) return equipe.rota(req, res, url);
    if (p.startsWith('/api/mesa/') || p.startsWith('/api/tablet/') || p === '/api/salao' || p.startsWith('/api/salao/')) return salao.rota(req, res, url);
    // o cardápio que a página aberta baixa quando a versão muda leva os ajustes da loja por cima, como a página inteira
    // (senão, depois de publicar, quem está com o site aberto voltava ao WhatsApp e ao modo teste do cardápio modelo)
    if (m === 'GET' && p === '/api/cardapio/publico') { const d = Object.assign({}, dadosSite()); delete d.usuarios; return jsonZ(req, res, 200, { dados: d }); }
    if (p === '/api/cardapio' || p.startsWith('/api/cardapio/')) return cardapio.rota(req, res, url);
    for (const x of [agenda, avaliacoes, fidelidade, marketing]) if (x.atende(p)) return x.rota(req, res, url);

    // saúde: responde 503 se o banco não estiver acessível (usado pelo Docker e por balanceadores)
    if (m === 'GET' && p === '/api/status') {
      try { await um('SELECT 1'); return json(res, 200, { ok: true, dia: diaOperacional() }); }
      catch (e) { return json(res, 503, { ok: false, erro: 'banco indisponível' }); }
    }

    // cliente: registra o pedido que está indo para o WhatsApp (e a equipe lança pedidos de balcão/telefone)
    if (m === 'POST' && p === '/api/pedidos') {
      const s = await sessaoDe(req);
      if (s && s.usuario === 'demo') throw erro(403, 'Demonstração: só para olhar');
      if (!s &&!(await limite('pedido:' + ipDe(req), 30, 600))) throw erro(429, 'muitos pedidos seguidos; tente em alguns minutos');
      const corpo = await lerCorpo(req);
      const v = validaPedido(corpo, !!s);
      await agenda.valida(v, corpo, !!s); // horário agendado (agenda.js): só um que esteja na lista de horários livres
      const fid = s ? null : fidelidade.preparaUso(v, corpo); // o saldo usado sai do total só depois da conferência
      const cup = s ? null : marketing.preparaCupom(v); // cupom pessoal (marketing.js): idem
      // onde fica a pizzaria: o servidor acha pela base do IBGE (garanteLojaGeo); o que o site manda só vale
      // enquanto não houver nenhum (antes de importar a base). Um cliente não muda o local da loja.
      let lojaGeo = await lerConfig('lojaGeo', null);
      const lg = geoValido(corpo.lojaGeo);
      if (lg && !lojaGeo) { lojaGeo = Object.assign(lg, { fonte: 'site' }); await gravaConfig('lojaGeo', lojaGeo); }
      // pedido do site: o servidor refaz a conta com o cardápio (a equipe lança com os preços que combinou)
      if (!s) {
        const c = precos().confere(v, Date.now(), lojaGeo);
        if (!c.ok) {
          v.conferencia = { motivos: c.motivos, valeOServidor: c.pagaMenos, em: new Date().toISOString(),
            site: { subtotal: v.subtotal, desconto: v.desconto, taxa: v.taxa, freteGratis: v.freteGratis, total: v.total },
            servidor: { subtotal: c.oficial.subtotal, desconto: c.oficial.desconto, taxa: c.oficial.taxa, freteGratis: c.oficial.freteGratis, total: c.oficial.total } };
          if (c.pagaMenos) Object.assign(v, c.oficial);
          console.log(new Date().toISOString(), '[' + L.slug + ']', 'pedido', v.codigo, 'conferido:', c.motivos.join(' · '), c.pagaMenos ? '→ vale ' + v.total.toFixed(2) : '');
        }
      }
      if (cup) await marketing.aplicaCupom(v, cup); // o desconto do cupom pessoal, só se for deste telefone e ainda valer
      if (fid) await fidelidade.aplicaUso(v, fid, req); // o desconto do saldo, pelo saldo de verdade
      const host = hostDe(req);
      const origem = siteUrl() || (/^[A-Za-z0-9.:[\]-]{1,100}$/.test(host) ? (seguro(req) ? 'https' : 'http') + '://' + host : '');
      // cliente com conta: o pedido fica na conta (lançamento da equipe nunca vai para a conta de quem está no navegador)
      const conta = s ? null : await contasCli.contaDe(req);
      let criado;
      try { criado = await criaPedido(v, s ? s.nome : 'cliente', !!s, origem, conta && conta.id); }
      catch (e) { if (v.fidelidade) await fidelidade.desfazUso(v.token); if (v.cupomPessoal) await marketing.desfazCupom(v.token); throw e; }
      const { pedido, novo } = criado;
      if (novo) {
        console.log(new Date().toISOString(), '[' + L.slug + ']', 'pedido', pedido.codigo, pedido.canal, pedido.modo, conta ? '(conta)' : '');
        publica(pedido.id, 'novo');
        if (conta) await contasCli.aposPedido(conta, pedido);
        if (!s) await marketing.aposPedido(pedido, corpo, conta && conta.id); // carrinho guardado sai; indicação de amigo
      }
      return json(res, novo ? 201 : 200, s ? pedido : { ok: true, codigo: pedido.codigo, conta: !!conta });
    }

    // acompanhamento público (pelo token longo do link; nunca devolve telefone nem endereço)
    let mt = p.match(/^\/api\/acompanhar\/([A-Za-z0-9]{16,40})(\/eventos)?$/);
    if (m === 'GET' && mt) {
      if (!(await limite('acomp:' + ipDe(req), 240, 600))) throw erro(429, 'devagar');
      const l = await um('SELECT * FROM pedidos WHERE token = $1', [mt[1]]);
      if (!l) throw erro(404, 'pedido não encontrado');
      const ped = linhaParaPedido(l);
      const moto = ped.status === 'saiu' && ped.entregadorId ? await frota.motoPublica(ped.entregadorId) : null;
      if (!mt[2]) return json(res, 200, Object.assign(visaoPublica(ped), { moto, loja: moto ? await lerConfig('lojaGeo', null) : null }));
      const conj = acompanham.get(ped.token) || new Set();
      if (conj.size >= 6 || conexoesPublicas >= 800) throw erro(429, 'conexões demais');
      abreEventos(req, res);
      conj.add(res); acompanham.set(ped.token, conj); conexoesPublicas++;
      res.ped = { id: ped.id, ent: ped.entregadorId, st: ped.status };
      indexaMoto(res);
      evento(res, 'pedido', visaoPublica(ped));
      if (moto) evento(res, 'moto', moto);
      req.on('close', () => { conj.delete(res); conexoesPublicas--; if (!conj.size) acompanham.delete(ped.token); res.ped = null; indexaMoto(res); });
      return;
    }

    // equipe
    if (m === 'POST' && p === '/api/login') {
      // Limites em 15 min, no banco (valem para todas as instâncias): 12 tentativas por IP e 20 por usuário (de qualquer
      // IP). A tentativa é contada ANTES de conferir a senha, numa operação só: mandar 1.000 tentativas ao mesmo tempo
      // não passa das 12. Se a senha estiver certa, a tentativa é devolvida (a equipe toda sai pelo IP da pizzaria e
      // entra no começo do turno; só as erradas contam).
      const b = await lerCorpo(req, 4096);
      const chaveIp = 'login:' + ipDe(req);
      const chaveUsuario = 'login-usuario:' + String(b.login || '').trim().toLowerCase().slice(0, 60);
      const okIp = await limite(chaveIp, 12, 900), okUsuario = await limite(chaveUsuario, 20, 900);
      const devolve = () => pool.query('UPDATE limites SET n = GREATEST(n - 1, 0) WHERE chave = ANY($1)', [[chaveIp, chaveUsuario]]).catch(() => {});
      if (!okIp || !okUsuario) { await devolve(); throw erro(429, 'Muitas tentativas. Espere alguns minutos.'); } // recusada nem conferiu: não soma
      const u = await equipe.autentica(b.login, b.senha);
      if (!u) throw erro(401, 'Usuário ou senha incorretos.');
      await devolve();
      const token = crypto.randomBytes(32).toString('base64url');
      const papel = !u.admin && u.papel === 'garcom' ? 'garcom' : '';
      await pool.query("INSERT INTO sessoes (token, usuario, nome, admin, expira, papel) VALUES ($1, $2, $3, $4, now() + make_interval(hours => $5), $6)", [token, String(u.id), u.nome || u.login, !!u.admin, SESSAO_HORAS, papel]);
      return json(res, 200, { usuario: { id: String(u.id), nome: u.nome, admin: !!u.admin, papel: papel || (u.admin ? 'admin' : 'equipe'), trocarSenha: !!u.trocar_senha } }, { 'Set-Cookie': 'pp_sess=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + SESSAO_HORAS * 3600 + (seguro(req) ? '; Secure' : '') });
    }
    if (m === 'POST' && p === '/api/logout') {
      const t = cookies(req).pp_sess;
      if (t) await pool.query('DELETE FROM sessoes WHERE token = $1', [t]);
      return json(res, 200, { ok: true }, { 'Set-Cookie': 'pp_sess=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' + (seguro(req) ? '; Secure' : '') });
    }
    if (m === 'GET' && p === '/api/eu') {
      // sem sessão não é erro: o portal só mostra o login
      const s = await sessaoDe(req);
      const rec = recursos();
      return json(res, 200, { usuario: s ? { id: s.usuario, nome: s.nome, admin: !!s.admin, papel: s.papel === 'garcom' && !s.admin ? 'garcom' : s.admin ? 'admin' : 'equipe', trocarSenha: await equipe.trocaPendente(s.usuario) } : null, dia: diaOperacional(), demo: s ? await contaDemo() : 0,
        modulos: s ? { salao: !!(rec.salao && rec.salao.ligado), rodizio: !!(rec.rodizio && rec.rodizio.ligado), limiteMesas: (rec.salao && rec.salao.mesas) || null } : null });
    }
    if (m === 'GET' && p === '/api/analise') {
      await exigeSessao(req);
      const hoje = diaOperacional();
      const de = dataParam(url, 'de') || hoje, ate = dataParam(url, 'ate') || de;
      if (ate < de || (Date.parse(ate) - Date.parse(de)) / 864e5 > 400) throw erro(400, 'período inválido (máximo de 400 dias)');
      const [linhas, lojaGeo, metaDiaria] = await Promise.all([todos(SQL_ANALISE, [de, ate]), lerConfig('lojaGeo', null), lerConfig('metaDiaria', 0)]);
      return jsonZ(req, res, 200, { hoje, de, ate, lojaGeo, faixas: (dadosSite().entrega || {}).faixas || [], metaDiaria, pedidos: linhas.map(linhaAnalise) });
    }
    if (m === 'GET' && p === '/api/clientes') {
      await exigeSessao(req);
      return jsonZ(req, res, 200, { hoje: diaOperacional(), clientes: (await todos(sqlClientes(false))).map(fichaCliente) });
    }
    mt = p.match(/^\/api\/clientes\/([^/]{3,120})$/);
    if (mt && (m === 'GET' || m === 'PATCH')) {
      const chave = decodeURIComponent(mt[1]);
      if (m === 'GET') {
        await exigeSessao(req);
        const [cli, pedidos] = await Promise.all([um(sqlClientes(true), [chave]), todos('SELECT * FROM pedidos WHERE cliente_chave = $1 ORDER BY criado_em DESC LIMIT 300', [chave])]);
        if (!cli) throw erro(404, 'cliente não encontrado');
        return jsonZ(req, res, 200, { cliente: fichaCliente(cli), pedidos: pedidos.map(linhaParaPedido) });
      }
      await exigeSessao(req);
      const b = await lerCorpo(req, 8192);
      const atual = await um('SELECT notas, tags, nascimento FROM clientes WHERE chave = $1', [chave]);
      const notas = b.notas !== undefined ? txt(b.notas, 2000, true) : atual ? atual.notas : '';
      const tags = Array.isArray(b.tags) ? Array.from(new Set(b.tags.map((t) => txt(t, 24)).filter(Boolean))).slice(0, 12) : atual ? atual.tags : [];
      // aniversário (Marketing): 'MM-DD' ou 'AAAA-MM-DD'; vazio apaga
      let nascimento = atual ? atual.nascimento : null;
      if (b.nascimento !== undefined) { nascimento = require('./marketing.js').nascimentoValido(b.nascimento); if (nascimento === undefined) throw erro(400, 'Data de aniversário inválida (use dia/mês, ex.: 25/03).'); }
      await pool.query('INSERT INTO clientes (chave, notas, tags, nascimento, atualizado_em) VALUES ($1, $2, $3::jsonb, $4, now()) ON CONFLICT (chave) DO UPDATE SET notas = excluded.notas, tags = excluded.tags, nascimento = excluded.nascimento, atualizado_em = now()', [chave, notas, JSON.stringify(tags), nascimento]);
      return json(res, 200, { chave, notas, tags, nascimento: nascimento || '' });
    }
    if (p === '/api/config' && (m === 'GET' || m === 'PATCH')) {
      if (m === 'PATCH') {
        await exigeAdmin(req);
        const b = await lerCorpo(req, 4096);
        if (b.metaDiaria !== undefined) await gravaConfig('metaDiaria', Math.max(0, Math.min(1e6, Math.round(+b.metaDiaria) || 0)));
      } else await exigeSessao(req);
      const [metaDiaria, lojaGeo, demo] = await Promise.all([lerConfig('metaDiaria', 0), lerConfig('lojaGeo', null), contaDemo()]);
      return json(res, 200, { metaDiaria, lojaGeo, demo });
    }
    // contato da pizzaria e modo teste/produção: por cima do publicado (data.json); valem no site na hora
    // marca e site: nome, logos, cores e textos (valem na hora, sem publicar o cardápio)
    if (p === '/api/ajustes/marca' && (m === 'GET' || m === 'PATCH')) {
      if (m === 'PATCH') {
        await exigeAdmin(req);
        const b = await lerCorpo(req, 32 * 1024);
        await gravaConfig('marca', validaMarca(b, await lerConfig('marca', {})));
        await carregaMarca();
        publicaEvento({ k: 'marca' });
      } else await exigeSessao(req);
      const mp = marcaParaPagina(siteEfetivo());
      return json(res, 200, { marca: marca.valores, efetivo: mp ? mp.marca : null, logos: mp && mp.logos, legado: !!L.legado, nomeCardapio: (dadosSite().config || {}).nome || '' });
    }
    if (p === '/api/ajustes/loja' && (m === 'GET' || m === 'PATCH')) {
      if (m === 'PATCH') {
        await exigeAdmin(req);
        const b = await lerCorpo(req, 4096);
        const novo = Object.assign({}, await lerConfig('loja', {}));
        if (b.whatsapp !== undefined) {
          let n = String(b.whatsapp || '').replace(/\D/g, '');
          if (/^55\d{10,11}$/.test(n)) n = n.slice(2);
          if (!/^[1-9]{2}\d{8,9}$/.test(n)) throw erro(400, 'WhatsApp inválido: use o DDD e o número, como (17) 99230-1855');
          novo.whatsapp = n;
        }
        if (b.telefoneFixo !== undefined) novo.telefoneFixo = txt(b.telefoneFixo, 30);
        if (b.instagram !== undefined) {
          const ig = txt(b.instagram, 100).replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/\/.*$/, '');
          if (ig && !/^[A-Za-z0-9._]{1,30}$/.test(ig)) throw erro(400, 'Instagram inválido: só o nome do perfil, sem @');
          novo.instagram = ig;
        }
        if (b.modoTeste !== undefined) novo.modoTeste = b.modoTeste === true;
        for (const k of Object.keys(novo)) if (!CAMPOS_LOJA.includes(k)) delete novo[k];
        await gravaConfig('loja', novo);
        await carregaAjustesLoja();
      } else await exigeSessao(req);
      dadosSite(); // garante o publicado lido
      const pub = cardapioPublicado().config || {};
      const publicado = {}, efetivo = {};
      for (const k of CAMPOS_LOJA) { publicado[k] = pub[k]; efetivo[k] = k in ajustesLoja.valores ? ajustesLoja.valores[k] : pub[k]; }
      return json(res, 200, { publicado, efetivo, ajustados: Object.keys(ajustesLoja.valores) });
    }
    // dados de demonstração: só administradores; nunca no dia de hoje; apagáveis de uma vez
    if (p === '/api/demo' && (m === 'POST' || m === 'DELETE')) {
      await exigeAdmin(req);
      if (m === 'DELETE') { const r = await pool.query('DELETE FROM pedidos WHERE demo'); return json(res, 200, { removidos: r.rowCount }); }
      if (await contaDemo()) throw erro(409, 'os dados de demonstração já estão carregados');
      let lojaGeo = await lerConfig('lojaGeo', null);
      if (!lojaGeo) { lojaGeo = { lat: -21.1229, lng: -47.8267 }; await gravaConfig('lojaGeo', lojaGeo); }
      const lista = gerarDemo(dadosSite(), { hoje: diaOperacional(), dias: 90, lojaGeo });
      await transacao(async (c) => {
        for (let i = 0; i < lista.length; i += 400) {
          const lote = lista.slice(i, i + 400), vals = [], ps = [];
          lote.forEach((x, k) => {
            const b = k * 11;
            ps.push('(' + Array.from({ length: 11 }, (_, j) => '$' + (b + j + 1) + (j === 10 ? '::jsonb' : '')).join(',') + ', true)');
            vals.push(x.token, x.codigo, x.dia, x.criadoEm, x.atualizadoEm, x.canal, x.status, x.modo, x.total, chaveCliente(x.cliente.nome, x.cliente.fone), dadosDoPedido(x));
          });
          await c.query('INSERT INTO pedidos (token, codigo, dia, criado_em, atualizado_em, canal, status, modo, total, cliente_chave, dados, demo) VALUES ' + ps.join(','), vals);
        }
      });
      return json(res, 201, { inseridos: lista.length });
    }
    if (m === 'GET' && p === '/api/pedidos') {
      await exigeSessao(req);
      const hoje = diaOperacional();
      const de = dataParam(url, 'de') || dataParam(url, 'dia') || hoje;
      const ate = dataParam(url, 'ate') || de;
      if (ate < de || (Date.parse(ate) - Date.parse(de)) / 864e5 > 92) throw erro(400, 'período máximo de 92 dias');
      return jsonZ(req, res, 200, { hoje, de, ate, pedidos: (await todos('SELECT * FROM pedidos WHERE dia BETWEEN $1 AND $2 ORDER BY id', [de, ate])).map(linhaParaPedido) });
    }
    if (m === 'GET' && p === '/api/eventos') {
      const s = await exigeSessao(req);
      abreEventos(req, res);
      res.sessao = s.token;
      painel.add(res);
      evento(res, 'ola', { dia: diaOperacional(), usuario: s.nome });
      req.on('close', () => painel.delete(res));
      return;
    }
    mt = p.match(/^\/api\/pedidos\/(\d+)$/);
    if (m === 'GET' && mt) {
      await exigeSessao(req);
      const l = await um('SELECT * FROM pedidos WHERE id = $1', [+mt[1]]);
      if (!l) throw erro(404, 'pedido não encontrado');
      return json(res, 200, linhaParaPedido(l));
    }
    if (m === 'PATCH' && mt) {
      const s = await exigeSessao(req);
      const corpo = await lerCorpo(req, 8192);
      // trava a linha: duas pessoas mexendo no mesmo pedido não apagam a mudança uma da outra
      return json(res, 200, await alteraPedido(+mt[1], corpo, s));
    }
    throw erro(404, 'rota não encontrada');
  }


  // sessão da gestão criada por fora do login: "entrar como" do suporte (portal) e acesso do dono do grupo
  // (horas: a demonstração da vitrine dura 2 h)
  async function criaSessao({ usuario, nome, admin, horas }) {
    const token = crypto.randomBytes(32).toString('base64url');
    const h = Number.isInteger(horas) && horas > 0 && horas <= SESSAO_HORAS ? horas : SESSAO_HORAS;
    await pool.query("INSERT INTO sessoes (token, usuario, nome, admin, expira) VALUES ($1, $2, $3, $4, now() + make_interval(hours => $5))", [token, String(usuario), nome, !!admin, h]);
    return { token, horas: h };
  }
  async function prepara() {
    await preparaBanco();
    await carregaAjustesLoja().catch((e) => console.error('[' + L.slug + '] ajustes da loja:', e.message));
    await carregaMarca().catch((e) => console.error('[' + L.slug + '] marca:', e.message));
    await carregaSite().catch((e) => console.error('[' + L.slug + '] aparência:', e.message));
    await cardapio.recarrega().catch((e) => console.error('[' + L.slug + '] cardápio:', e.message));
    frota.limpeza().catch(() => {});
    garanteLojaGeo().catch((e) => console.error('[' + L.slug + '] local da loja:', e.message));
  }
  async function fecha() {
    for (const r of painel) r.end();
    for (const c of acompanham.values()) for (const r of c) r.end();
    for (const c of motoboys.values()) for (const r of c) r.end();
    await pool.end().catch(() => {});
  }
  // o que a empresa usa dos limites do plano (o portal mostra ao lado do limite)
  async function uso() {
    const [ent, mes] = await Promise.all([
      um('SELECT COUNT(*) FILTER (WHERE ativo)::int AS ativos, COUNT(*)::int AS total FROM entregadores'),
      um("SELECT CASE WHEN to_regclass('mesas') IS NULL THEN 0 ELSE (SELECT COUNT(*)::int FROM mesas WHERE ativo) END AS n")
    ]);
    return { entregadores: ent.ativos, entregadoresTotal: ent.total, mesas: mes.n };
  }
  const conexoes = () => painel.size + conexoesPublicas + Array.from(motoboys.values()).reduce((n, c) => n + c.size, 0);
  const siteAtual = () => site;
  return { uso, recursos, dadosSalao, salao, htmlPagina, versaoPaginas, siteAtual, siteEfetivo, publicaSite, versoesSite, dadosSiteVersao, salvaFoto, enviaPrevia, marcaAtual, rota, prepara, fecha, ping, manutencao, trataNotificacao, resincroniza, conexoes, pool, um, todos, lerConfig, gravaConfig, dadosSite, cardapio, equipe, diaOperacional, sessaoDe, exigeSessao, exigeAdmin, criaSessao, contaDemo };
};
