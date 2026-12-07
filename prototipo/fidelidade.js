'use strict';
/*
 * Fidelidade (todos os tipos de loja): cashback ou cartão de selos, à escolha da loja (config "fidelidade").
 *
 *   cashback  pct% do pedido concluído (produtos, já sem descontos e sem a entrega) vira crédito, válido por
 *             validadeDias (0 = não vence)
 *   selos     a cada selosN pedidos concluídos de pelo menos R$ selosMinimo, um prêmio: crédito de R$ premioValor
 *             (premioTexto descreve, ex.: "uma pizza grande por nossa conta"), com a mesma validade
 *
 * Quem é o cliente: o pedido feito com a conta do site vale para a conta ("conta:<id>"); sem conta, para a chave do
 * telefone (cliente_chave). Para USAR o saldo é preciso entrar na conta: o crédito da conta e, se a loja confirmou o
 * celular da conta (historico_chave, na gestão → Clientes), também o do telefone. Assim ninguém gasta o saldo de outra
 * pessoa digitando o telefone dela.
 *
 * Livro-caixa (fidelidade_mov), um movimento por linha:
 *   credito / premio / ajuste(+)  entram com "restante" (o que ainda dá para usar) e "expira_em"
 *   uso                           desconto num pedido; "consumo" diz de quais créditos saiu (o mais perto de vencer primeiro)
 *   devolucao                     o pedido que usou saldo foi cancelado: o consumo volta para os créditos de origem
 *   estorno                       o pedido que gerou crédito foi cancelado depois de concluído: o crédito sai (o que
 *                                 já foi gasto sai dos outros créditos, até onde houver)
 *   selo                          um selo (selos = 1); o prêmio leva selos = -N
 * Crédito e selo nascem quando o pedido vira "concluido" (uma vez por pedido) e são estornados se ele for cancelado
 * depois. O uso no checkout é conferido aqui, nunca pelo valor que o site manda: o servidor tira o desconto do total
 * antes da conferência de preços (precos.js / precos-lanches.js), confere, e então baixa o que o saldo de verdade cobre.
 */
const ESQUEMA = `
    CREATE TABLE IF NOT EXISTS fidelidade_mov (
      id BIGSERIAL PRIMARY KEY,
      cliente TEXT NOT NULL,
      tipo TEXT NOT NULL,
      valor NUMERIC(12,2) NOT NULL DEFAULT 0,
      restante NUMERIC(12,2) NOT NULL DEFAULT 0,
      selos INT NOT NULL DEFAULT 0,
      pedido_token TEXT,
      pedido_codigo TEXT NOT NULL DEFAULT '',
      consumo JSONB NOT NULL DEFAULT '[]'::jsonb,
      desfeito BOOLEAN NOT NULL DEFAULT FALSE,
      motivo TEXT NOT NULL DEFAULT '',
      por TEXT NOT NULL DEFAULT '',
      expira_em TIMESTAMPTZ,
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS fidelidade_cliente ON fidelidade_mov (cliente, criado_em);
    CREATE UNIQUE INDEX IF NOT EXISTS fidelidade_pedido ON fidelidade_mov (pedido_token, tipo) WHERE pedido_token IS NOT NULL AND tipo IN ('credito', 'uso', 'selo');
`;
const PADRAO = { ligado: false, tipo: 'cashback', pct: 5, validadeDias: 90, selosN: 10, selosMinimo: 30, premioValor: 30, premioTexto: '' };
const CREDITOS = "tipo IN ('credito', 'premio', 'ajuste') AND NOT desfeito AND restante > 0 AND (expira_em IS NULL OR expira_em > now())";
const cent = (v) => Math.round((+v || 0) * 100) / 100;
const brl = (v) => 'R$ ' + cent(v).toFixed(2).replace('.', ',');

function config(c) {
  const n = Object.assign({}, PADRAO, c || {});
  const num = (v, min, max, d) => { const x = +v; return Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : d; };
  return {
    ligado: n.ligado === true, tipo: n.tipo === 'selos' ? 'selos' : 'cashback',
    pct: cent(num(n.pct, 0, 50, 5)), validadeDias: Math.round(num(n.validadeDias, 0, 3650, 90)),
    selosN: Math.round(num(n.selosN, 2, 50, 10)), selosMinimo: cent(num(n.selosMinimo, 0, 10000, 0)),
    premioValor: cent(num(n.premioValor, 0, 10000, 0)), premioTexto: String(n.premioTexto || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80)
  };
}

module.exports = function criaFidelidade(X) {
  const { pool, um, todos, transacao, erro, json, jsonZ, lerCorpo, exigeSessao, exigeAdmin, lerConfig, gravaConfig, txt, chaveCliente, contaDe } = X;
  const lerCfg = async () => config(await lerConfig('fidelidade', {}));
  const expira = (cfg) => (cfg.validadeDias ? new Date(Date.now() + cfg.validadeDias * 864e5).toISOString() : null);
  // de quem é o crédito de um pedido (sem telefone nem conta, ninguém)
  function chaveDoPedido(p) {
    if (p.contaId) return 'conta:' + p.contaId;
    const k = chaveCliente(p.cliente && p.cliente.nome, p.cliente && p.cliente.fone);
    return k.startsWith('nome:') ? null : k;
  }
  // o que a conta pode gastar: o da conta e, com o celular confirmado pela loja, o do telefone
  const chavesDaConta = (c) => ['conta:' + c.id].concat(c.historico_chave ? [c.historico_chave] : []);
  async function trava(c, chaves) { for (const k of Array.from(new Set(chaves)).sort()) await c.query('SELECT pg_advisory_xact_lock(727010, hashtext($1))', [k]); }
  async function saldoDe(q, chaves) {
    const r = (await q.query('SELECT COALESCE(SUM(restante), 0) AS saldo, MIN(expira_em) AS proxima FROM fidelidade_mov WHERE cliente = ANY($1) AND ' + CREDITOS, [chaves])).rows[0];
    const s = (await q.query('SELECT COALESCE(SUM(selos), 0)::int AS selos FROM fidelidade_mov WHERE cliente = ANY($1) AND NOT desfeito', [chaves])).rows[0];
    return { saldo: cent(r.saldo), proximaExpira: r.proxima, selos: Math.max(0, s.selos) };
  }
  // tira "valor" dos créditos (o que vence primeiro sai primeiro); devolve quanto conseguiu e de onde
  async function consome(c, chaves, valor) {
    const l = (await c.query('SELECT id, restante FROM fidelidade_mov WHERE cliente = ANY($1) AND ' + CREDITOS + ' ORDER BY expira_em NULLS LAST, id FOR UPDATE', [chaves])).rows;
    let falta = cent(valor);
    const consumo = [];
    for (const r of l) {
      if (falta <= 0) break;
      const v = cent(Math.min(r.restante, falta));
      await c.query('UPDATE fidelidade_mov SET restante = restante - $2 WHERE id = $1', [r.id, v]);
      consumo.push({ id: r.id, v });
      falta = cent(falta - v);
    }
    return { usado: cent(valor - falta), consumo };
  }

  /* ---------------- checkout: o desconto pedido pelo site, conferido aqui ---------------- */
  // antes da conferência de preços: o total volta a ser o de sem o saldo (a conferência compara com o cardápio)
  function preparaUso(v, corpo) {
    const f = corpo && corpo.fidelidade;
    const pedido = cent(Math.max(0, Math.min(100000, +(f && f.valor) || 0)));
    v.promocoes = (v.promocoes || []).filter((x) => x.tipo !== 'fidelidade');
    const totalSite = v.total;
    if (pedido > 0) v.total = cent(v.total + pedido);
    return { pedido, totalSite };
  }
  // depois da conferência: baixa do saldo o que ele cobre de verdade (uma vez por pedido) e tira do total
  async function aplicaUso(v, prep, req) {
    if (!prep || !(prep.pedido > 0)) return 0;
    const conta = await contaDe(req);
    let usado = 0;
    if (conta) {
      const chaves = chavesDaConta(conta);
      usado = await transacao(async (c) => {
        await trava(c, chaves);
        const ja = (await c.query("SELECT valor FROM fidelidade_mov WHERE pedido_token = $1 AND tipo = 'uso'", [v.token])).rows[0];
        if (ja) return cent(-ja.valor); // o mesmo pedido enviado de novo
        const maximo = cent(Math.min(prep.pedido, v.total));
        if (maximo <= 0) return 0;
        const r = await consome(c, chaves, maximo);
        if (r.usado <= 0) return 0;
        await c.query("INSERT INTO fidelidade_mov (cliente, tipo, valor, pedido_token, pedido_codigo, consumo, motivo, por) VALUES ($1, 'uso', $2, $3, $4, $5::jsonb, 'desconto no pedido', 'cliente')",
          [chaves[0], -r.usado, v.token, v.codigo, JSON.stringify(r.consumo)]);
        return r.usado;
      });
    }
    if (usado > 0) {
      v.total = cent(Math.max(0, v.total - usado));
      v.fidelidade = { valor: usado };
      v.promocoes = (v.promocoes || []).concat({ nome: 'Saldo de fidelidade', valor: usado, brinde: '', tipo: 'fidelidade' });
    }
    if (prep.pedido - usado > 0.01) {
      const motivo = conta ? 'Saldo de fidelidade pedido pelo site (' + brl(prep.pedido) + ') maior que o disponível (' + brl(usado) + ')' : 'Saldo de fidelidade pedido sem entrar na conta (' + brl(prep.pedido) + '): não descontado';
      const cf = v.conferencia || { motivos: [], em: new Date().toISOString(), site: { total: prep.totalSite }, servidor: {} };
      cf.motivos = (cf.motivos || []).concat(motivo);
      cf.valeOServidor = true;
      cf.site = Object.assign({}, cf.site, { total: prep.totalSite });
      cf.servidor = Object.assign({}, cf.servidor, { total: v.total });
      v.conferencia = cf;
      console.log(new Date().toISOString(), 'pedido', v.codigo, 'fidelidade:', motivo);
    }
    return usado;
  }
  // o pedido não chegou a ser gravado: o saldo reservado volta
  async function desfazUso(token) { await transacao((c) => devolve(c, token, 'pedido não gravado')).catch((e) => console.error('fidelidade (desfaz uso):', e.message)); }

  async function devolve(c, token, motivo) {
    const u = (await c.query("SELECT * FROM fidelidade_mov WHERE pedido_token = $1 AND tipo = 'uso' AND NOT desfeito FOR UPDATE", [token])).rows[0];
    if (!u) return 0;
    for (const x of u.consumo || []) await c.query('UPDATE fidelidade_mov SET restante = LEAST(valor, restante + $2) WHERE id = $1', [x.id, cent(x.v)]);
    await c.query('UPDATE fidelidade_mov SET desfeito = TRUE WHERE id = $1', [u.id]);
    await c.query("INSERT INTO fidelidade_mov (cliente, tipo, valor, pedido_codigo, motivo, por) VALUES ($1, 'devolucao', $2, $3, $4, 'sistema')", [u.cliente, cent(-u.valor), u.pedido_codigo, motivo]);
    return cent(-u.valor);
  }

  /* ---------------- pedido mudou de etapa (loja.js → alteraPedido) ---------------- */
  async function aoMudar(p) {
    try {
      if (!p || p.demo || p.modo === 'mesa') return;
      if (p.status === 'concluido') await credita(p);
      else if (p.status === 'cancelado') await estorna(p);
    } catch (e) { console.error('fidelidade (pedido ' + (p && p.codigo) + '):', e.message); }
  }
  async function credita(p) {
    const cfg = await lerCfg();
    if (!cfg.ligado) return;
    const chave = chaveDoPedido(p);
    if (!chave) return;
    const base = cent(Math.max(0, (p.subtotal || 0) - (p.desconto || 0) - ((p.fidelidade && p.fidelidade.valor) || 0)));
    await transacao(async (c) => {
      await trava(c, [chave]);
      const ja = (await c.query("SELECT 1 FROM fidelidade_mov WHERE pedido_token = $1 AND tipo IN ('credito', 'selo')", [p.token])).rows[0];
      if (ja) return; // uma vez por pedido (mesmo que volte a concluído depois)
      if (cfg.tipo === 'cashback') {
        const valor = cent(base * cfg.pct / 100);
        if (valor <= 0) return;
        await c.query("INSERT INTO fidelidade_mov (cliente, tipo, valor, restante, pedido_token, pedido_codigo, motivo, por, expira_em) VALUES ($1, 'credito', $2, $2, $3, $4, $5, 'sistema', $6)",
          [chave, valor, p.token, p.codigo, 'cashback de ' + String(cfg.pct).replace('.', ',') + '%', expira(cfg)]);
        return;
      }
      if (base < cfg.selosMinimo) return;
      await c.query("INSERT INTO fidelidade_mov (cliente, tipo, selos, pedido_token, pedido_codigo, motivo, por) VALUES ($1, 'selo', 1, $2, $3, 'pedido concluído', 'sistema')", [chave, p.token, p.codigo]);
      const n = (await c.query('SELECT COALESCE(SUM(selos), 0)::int AS n FROM fidelidade_mov WHERE cliente = $1 AND NOT desfeito', [chave])).rows[0].n;
      if (n >= cfg.selosN) {
        await c.query("INSERT INTO fidelidade_mov (cliente, tipo, valor, restante, selos, pedido_codigo, motivo, por, expira_em) VALUES ($1, 'premio', $2, $2, $3, $4, $5, 'sistema', $6)",
          [chave, cfg.premioValor, -cfg.selosN, p.codigo, 'cartão completo (' + cfg.selosN + ' selos)' + (cfg.premioTexto ? ': ' + cfg.premioTexto : ''), expira(cfg)]);
      }
    });
  }
  async function estorna(p) {
    const movs = await todos("SELECT cliente FROM fidelidade_mov WHERE pedido_token = $1 AND tipo IN ('credito', 'uso', 'selo') AND NOT desfeito", [p.token]);
    if (!movs.length) return;
    await transacao(async (c) => {
      await trava(c, movs.map((x) => x.cliente));
      await devolve(c, p.token, 'pedido ' + p.codigo + ' cancelado: saldo devolvido');
      const cr = (await c.query("SELECT * FROM fidelidade_mov WHERE pedido_token = $1 AND tipo = 'credito' AND NOT desfeito FOR UPDATE", [p.token])).rows[0];
      if (cr) {
        const resto = cent(cr.restante);
        await c.query('UPDATE fidelidade_mov SET restante = 0, desfeito = TRUE WHERE id = $1', [cr.id]);
        const falta = cent(cr.valor - resto);
        const r = falta > 0 ? await consome(c, [cr.cliente], falta) : { usado: 0, consumo: [] };
        const nao = cent(falta - r.usado);
        await c.query("INSERT INTO fidelidade_mov (cliente, tipo, valor, pedido_codigo, consumo, motivo, por) VALUES ($1, 'estorno', $2, $3, $4::jsonb, $5, 'sistema')",
          [cr.cliente, -cent(resto + r.usado), cr.pedido_codigo, JSON.stringify(r.consumo), 'pedido ' + p.codigo + ' cancelado: cashback estornado' + (nao > 0 ? ' (' + brl(nao) + ' já tinham sido usados)' : '')]);
      }
      await c.query("UPDATE fidelidade_mov SET desfeito = TRUE WHERE pedido_token = $1 AND tipo = 'selo' AND NOT desfeito", [p.token]);
    });
  }

  /* ---------------- telas ---------------- */
  const visaoMov = (m) => ({ id: m.id, tipo: m.tipo, valor: cent(m.valor), restante: cent(m.restante), selos: m.selos, codigo: m.pedido_codigo, motivo: m.motivo, por: m.por, desfeito: !!m.desfeito, expira: m.expira_em, em: m.criado_em });
  const publicoCfg = (cfg) => ({ ligado: cfg.ligado, tipo: cfg.tipo, pct: cfg.pct, validadeDias: cfg.validadeDias, selosN: cfg.selosN, selosMinimo: cfg.selosMinimo, premioValor: cfg.premioValor, premioTexto: cfg.premioTexto });
  async function doCliente(req) {
    const cfg = await lerCfg();
    const r = { config: publicoCfg(cfg), conta: false };
    const conta = await contaDe(req);
    if (!conta) return r;
    const chaves = chavesDaConta(conta);
    const s = await saldoDe(pool, chaves);
    const movs = await todos('SELECT * FROM fidelidade_mov WHERE cliente = ANY($1) ORDER BY criado_em DESC, id DESC LIMIT 15', [chaves]);
    return Object.assign(r, { conta: true, saldo: s.saldo, proximaExpira: s.proximaExpira, selos: s.selos, movimentos: movs.map(visaoMov),
      celularConfirmado: !!conta.historico_chave });
  }
  async function saldos() {
    const l = await todos(`SELECT cliente,
        COALESCE(SUM(restante) FILTER (WHERE ${CREDITOS}), 0) AS saldo,
        COALESCE(SUM(selos) FILTER (WHERE NOT desfeito), 0)::int AS selos,
        COALESCE(SUM(valor) FILTER (WHERE tipo IN ('credito', 'premio') AND NOT desfeito), 0) AS ganho,
        COALESCE(-SUM(valor) FILTER (WHERE tipo = 'uso' AND NOT desfeito), 0) AS usado,
        MAX(criado_em) AS ultimo
      FROM fidelidade_mov GROUP BY cliente ORDER BY MAX(criado_em) DESC LIMIT 2000`);
    const contas = l.filter((x) => x.cliente.startsWith('conta:')).map((x) => +x.cliente.slice(6));
    const fones = l.filter((x) => !x.cliente.startsWith('conta:')).map((x) => x.cliente);
    const [cs, ps] = await Promise.all([
      contas.length ? todos('SELECT id, nome, email, fone FROM contas WHERE id = ANY($1)', [contas]) : [],
      fones.length ? todos("SELECT DISTINCT ON (cliente_chave) cliente_chave, dados->'cliente'->>'nome' AS nome, dados->'cliente'->>'fone' AS fone FROM pedidos WHERE cliente_chave = ANY($1) ORDER BY cliente_chave, criado_em DESC", [fones]) : []
    ]);
    const nomeConta = new Map(cs.map((c) => [c.id, c])), nomeFone = new Map(ps.map((x) => [x.cliente_chave, x]));
    return l.map((x) => {
      const c = x.cliente.startsWith('conta:') ? nomeConta.get(+x.cliente.slice(6)) : nomeFone.get(x.cliente);
      return { cliente: x.cliente, conta: x.cliente.startsWith('conta:'), nome: (c && c.nome) || '', fone: (c && c.fone) || '', email: (c && c.email) || '', saldo: cent(x.saldo), selos: Math.max(0, x.selos), ganho: cent(x.ganho), usado: cent(x.usado), ultimo: x.ultimo };
    });
  }
  const CLIENTE = /^(conta:\d{1,12}|\d{10})$/;
  async function ajuste(b, s) {
    let cliente = String(b.cliente || '').trim();
    if (!CLIENTE.test(cliente) && b.fone) cliente = chaveCliente('', b.fone);
    if (!CLIENTE.test(cliente)) throw erro(400, 'Cliente inválido: escolha na lista ou informe o celular com DDD.');
    const motivo = txt(b.motivo, 200);
    if (!motivo) throw erro(400, 'Diga o motivo do ajuste (fica registrado).');
    const valor = cent(+b.valor || 0), selos = Math.round(+b.selos || 0);
    if (!valor && !selos) throw erro(400, 'Informe o valor ou os selos do ajuste.');
    if (Math.abs(valor) > 10000 || Math.abs(selos) > 100) throw erro(400, 'Ajuste grande demais.');
    const cfg = await lerCfg();
    await transacao(async (c) => {
      await trava(c, [cliente]);
      if (valor > 0) await c.query("INSERT INTO fidelidade_mov (cliente, tipo, valor, restante, motivo, por, expira_em) VALUES ($1, 'ajuste', $2, $2, $3, $4, $5)", [cliente, valor, motivo, s.nome, expira(cfg)]);
      else if (valor < 0) {
        const r = await consome(c, [cliente], -valor);
        if (r.usado < -valor - 0.001) throw erro(400, 'O saldo do cliente (' + brl(r.usado) + ') é menor que o ajuste.');
        await c.query("INSERT INTO fidelidade_mov (cliente, tipo, valor, consumo, motivo, por) VALUES ($1, 'ajuste', $2, $3::jsonb, $4, $5)", [cliente, valor, JSON.stringify(r.consumo), motivo, s.nome]);
      }
      if (selos) await c.query("INSERT INTO fidelidade_mov (cliente, tipo, selos, motivo, por) VALUES ($1, 'ajuste', $2, $3, $4)", [cliente, selos, motivo, s.nome]);
    });
    return cliente;
  }

  const atende = (p) => p === '/api/fidelidade' || p.startsWith('/api/fidelidade/') || p === '/api/ajustes/fidelidade';
  async function rota(req, res, url) {
    const p = url.pathname, m = req.method;
    let mt;
    if (p === '/api/fidelidade' && m === 'GET') return json(res, 200, await doCliente(req));
    if (p === '/api/ajustes/fidelidade' && (m === 'GET' || m === 'PATCH')) {
      if (m === 'PATCH') {
        await exigeAdmin(req);
        const b = await lerCorpo(req, 4096);
        await gravaConfig('fidelidade', config(Object.assign({}, await lerCfg(), b)));
      } else await exigeSessao(req);
      return json(res, 200, { config: await lerCfg() });
    }
    if (p === '/api/fidelidade/saldos' && m === 'GET') { await exigeSessao(req); return jsonZ(req, res, 200, { config: await lerCfg(), clientes: await saldos() }); }
    if ((mt = p.match(/^\/api\/fidelidade\/cliente\/([^/]{3,40})$/)) && m === 'GET') {
      await exigeSessao(req);
      const cliente = decodeURIComponent(mt[1]);
      if (!CLIENTE.test(cliente)) throw erro(400, 'cliente inválido');
      const [s, movs] = await Promise.all([saldoDe(pool, [cliente]), todos('SELECT * FROM fidelidade_mov WHERE cliente = $1 ORDER BY criado_em DESC, id DESC LIMIT 300', [cliente])]);
      return json(res, 200, Object.assign({ cliente }, s, { movimentos: movs.map(visaoMov) }));
    }
    if (p === '/api/fidelidade/ajuste' && m === 'POST') {
      const s = await exigeAdmin(req);
      const cliente = await ajuste(await lerCorpo(req, 4096), s);
      return json(res, 200, Object.assign({ cliente }, await saldoDe(pool, [cliente])));
    }
    throw erro(404, 'rota não encontrada');
  }
  return { atende, rota, preparaUso, aplicaUso, desfazUso, aoMudar, lerCfg };
};
Object.assign(module.exports, { ESQUEMA, PADRAO, config });
