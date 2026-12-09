'use strict';
/*
 * Marketing (todos os tipos de loja): as ferramentas para a loja vender mais, num lugar só da gestão (menu Marketing,
 * só para administradores). O que fica no servidor:
 *
 *   Campanhas         a loja escolhe um público (um quadro do 9box, os aniversariantes, os carrinhos...), escreve a
 *                     mensagem e, se quiser, dá um cupom só daquele cliente. Cada cliente vira um envio: a gestão abre
 *                     o WhatsApp com a mensagem pronta (link wa.me, sem custo) e marca como enviado. O resultado é
 *                     quem pediu de novo dentro da janela (padrão 14 dias) e quanto gastou.
 *   Cupom pessoal     código que só vale para o telefone do cliente, uma vez, até a validade (mk_cupons). O site
 *                     confere em /api/marketing/cupom e mostra o desconto; no pedido, o servidor tira o desconto do
 *                     total antes da conferência de preços (como o saldo de fidelidade) e só então aplica o que o
 *                     cupom vale de verdade. Pedido cancelado devolve o cupom (se ainda estiver na validade).
 *   Quem não quer     "responda SAIR": a loja marca na ficha do cliente ou no envio (mk_optout) e ele nunca mais
 *                     entra em campanha. Conta do site que DESMARCOU "aceita promoções" (ofertas_em preenchido e
 *                     ofertas falso) também fica fora.
 *   Carrinho          quando o cliente digita o WhatsApp no passo "Seus dados" e não envia, o site guarda o carrinho
 *                     por 24 h (mk_carrinhos, com aviso na tela). A gestão lista e manda um lembrete; o pedido que
 *                     chega depois do lembrete conta como recuperado (mk_recuperados).
 *   Indique um amigo  quem tem conta ganha um link (?ind=CÓDIGO). O amigo que faz o primeiro pedido por ele e tem o
 *                     pedido concluído dá crédito de fidelidade aos dois (exige a fidelidade ligada).
 *   Aniversário       data de nascimento na conta do site (o cliente põe) ou na ficha (a loja põe).
 *   Venda adicional   os itens mais pedidos (bebidas, porções...) para o site pôr primeiro no "Combina com".
 *
 * O resto (9box, dias fracos, engenharia de cardápio, meta do mês) é conta da gestão em cima de /api/clientes e
 * /api/analise; aqui só ficam as preferências (config "marketing").
 */
const crypto = require('crypto');

const ESQUEMA = `
    CREATE TABLE IF NOT EXISTS mk_campanhas (
      id BIGSERIAL PRIMARY KEY,
      nome TEXT NOT NULL,
      publico TEXT NOT NULL DEFAULT '',
      mensagem TEXT NOT NULL DEFAULT '',
      cupom JSONB,
      janela_dias INT NOT NULL DEFAULT 14,
      por TEXT NOT NULL DEFAULT '',
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS mk_envios (
      id BIGSERIAL PRIMARY KEY,
      campanha_id BIGINT NOT NULL REFERENCES mk_campanhas(id) ON DELETE CASCADE,
      cliente TEXT NOT NULL,
      nome TEXT NOT NULL DEFAULT '',
      fone TEXT NOT NULL DEFAULT '',
      cupom TEXT,
      extra JSONB NOT NULL DEFAULT '{}'::jsonb,
      enviado_em TIMESTAMPTZ,
      UNIQUE (campanha_id, cliente)
    );
    CREATE TABLE IF NOT EXISTS mk_cupons (
      codigo TEXT PRIMARY KEY,
      cliente TEXT NOT NULL,
      tipo TEXT NOT NULL DEFAULT 'pct',
      valor NUMERIC(12,2) NOT NULL DEFAULT 0,
      minimo NUMERIC(12,2) NOT NULL DEFAULT 0,
      expira_em TIMESTAMPTZ,
      campanha_id BIGINT REFERENCES mk_campanhas(id) ON DELETE SET NULL,
      motivo TEXT NOT NULL DEFAULT '',
      usado_token TEXT,
      usado_em TIMESTAMPTZ,
      valor_usado NUMERIC(12,2),
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS mk_cupons_cliente ON mk_cupons (cliente);
    CREATE TABLE IF NOT EXISTS mk_optout (
      cliente TEXT PRIMARY KEY,
      por TEXT NOT NULL DEFAULT '',
      em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS mk_carrinhos (
      cliente TEXT PRIMARY KEY,
      nome TEXT NOT NULL DEFAULT '',
      fone TEXT NOT NULL DEFAULT '',
      itens JSONB NOT NULL DEFAULT '[]'::jsonb,
      total NUMERIC(12,2) NOT NULL DEFAULT 0,
      atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
      lembrado_em TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS mk_recuperados (
      pedido_token TEXT PRIMARY KEY,
      cliente TEXT NOT NULL,
      total NUMERIC(12,2) NOT NULL DEFAULT 0,
      em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS mk_indicadores (
      codigo TEXT PRIMARY KEY,
      cliente TEXT NOT NULL UNIQUE,
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS mk_indicacoes (
      id BIGSERIAL PRIMARY KEY,
      codigo TEXT NOT NULL,
      indicador TEXT NOT NULL,
      amigo TEXT NOT NULL,
      amigo_nome TEXT NOT NULL DEFAULT '',
      pedido_token TEXT NOT NULL UNIQUE,
      pedido_codigo TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'pendente',
      valor_indicador NUMERIC(12,2) NOT NULL DEFAULT 0,
      valor_amigo NUMERIC(12,2) NOT NULL DEFAULT 0,
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
      premiada_em TIMESTAMPTZ
    );
    CREATE UNIQUE INDEX IF NOT EXISTS mk_indicacoes_amigo ON mk_indicacoes (amigo) WHERE estado <> 'cancelada';
    ALTER TABLE clientes ADD COLUMN IF NOT EXISTS nascimento TEXT;
    ALTER TABLE contas ADD COLUMN IF NOT EXISTS nascimento TEXT;
`;

const PADRAO = {
  carrinho: { ligado: true },
  adicional: { ligado: true, destaques: [] },
  indicacao: { ligado: false, valorIndicador: 10, valorAmigo: 10 },
  google: { url: '' },
  metaMensal: 0,
  janelaDias: 14,
  custos: { categorias: {}, itens: {} },
  mensagens: {}
};
const cent = (v) => Math.round((+v || 0) * 100) / 100;
const brl = (v) => 'R$ ' + cent(v).toFixed(2).replace('.', ',');
const ALFA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O e 1/I
const aleatorio = (n) => Array.from(crypto.randomBytes(n), (b) => ALFA[b % ALFA.length]).join('');
const normCodigo = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 30);
// nascimento: 'MM-DD' ou 'AAAA-MM-DD' (o ano é opcional); qualquer outra coisa vira null
function nascimentoValido(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/) || s.match(/^()(\d{2})-(\d{2})$/);
  if (!m) { const b = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/); if (b) m = [s, b[3] || '', b[2].padStart(2, '0'), b[1].padStart(2, '0')]; }
  if (!m) return undefined;
  const mes = +m[2], dia = +m[3];
  const ano = m[1] ? +m[1] : 0;
  const nDias = mes === 2 ? (!ano || (ano % 4 === 0 && (ano % 100 !== 0 || ano % 400 === 0)) ? 29 : 28) : [4, 6, 9, 11].includes(mes) ? 30 : 31;
  if (mes < 1 || mes > 12 || dia < 1 || dia > nDias) return undefined;
  if (ano && (ano < 1900 || ano > new Date().getFullYear())) return undefined;
  return (ano ? ano + '-' : '') + String(mes).padStart(2, '0') + '-' + String(dia).padStart(2, '0');
}

function config(c) {
  const n = Object.assign({}, PADRAO, c || {});
  const num = (v, min, max, d) => { const x = +v; return Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : d; };
  const limpa = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, max);
  const url = String((n.google || {}).url || '').trim();
  const cat = {}, itens = {};
  for (const [k, v] of Object.entries((n.custos || {}).categorias || {}).slice(0, 80)) { const x = num(v, 0, 100, null); if (x != null) cat[limpa(k, 80)] = x; }
  for (const [k, v] of Object.entries((n.custos || {}).itens || {}).slice(0, 400)) { const x = num(v, 0, 10000, null); if (x != null) itens[limpa(k, 120)] = cent(x); }
  const msgs = {};
  for (const [k, v] of Object.entries(n.mensagens || {}).slice(0, 30)) if (/^[a-z0-9_-]{1,30}$/.test(k)) msgs[k] = limpa(v, 1000);
  return {
    carrinho: { ligado: (n.carrinho || {}).ligado !== false },
    adicional: { ligado: (n.adicional || {}).ligado !== false, destaques: (Array.isArray((n.adicional || {}).destaques) ? n.adicional.destaques : []).map((x) => limpa(x, 60)).filter(Boolean).slice(0, 12) },
    indicacao: { ligado: (n.indicacao || {}).ligado === true, valorIndicador: cent(num((n.indicacao || {}).valorIndicador, 0, 1000, 10)), valorAmigo: cent(num((n.indicacao || {}).valorAmigo, 0, 1000, 10)) },
    google: { url: /^https:\/\/[^\s"'<>]{6,400}$/.test(url) ? url : '' },
    metaMensal: Math.round(num(n.metaMensal, 0, 1e8, 0)),
    janelaDias: Math.round(num(n.janelaDias, 3, 60, 14)),
    custos: { categorias: cat, itens },
    mensagens: msgs
  };
}

module.exports = function criaMarketing(X) {
  const { pool, um, todos, transacao, erro, json, jsonZ, lerCorpo, exigeSessao, exigeAdmin, lerConfig, gravaConfig, txt, chaveCliente, contaDe, limite, ipDe, siteUrl, lerFidelidade } = X;
  const lerCfg = async () => config(await lerConfig('marketing', {}));
  const chaveFone = (fone) => { const k = chaveCliente('', fone); return k.startsWith('nome:') ? null : k; };

  /* ---------------- cupom pessoal ---------------- */
  async function novoCodigo(c, prefixo) {
    const p = normCodigo(prefixo).replace(/-/g, '').slice(0, 8) || 'CUPOM';
    for (let i = 0; i < 8; i++) {
      const cod = p + '-' + aleatorio(4);
      if (!(await c.query('SELECT 1 FROM mk_cupons WHERE codigo = $1', [cod])).rows[0]) return cod;
    }
    return p + '-' + aleatorio(7);
  }
  // o que o cupom desconta nestes valores (base = produtos depois das promoções do cardápio)
  function descontoDe(cup, base) {
    if (base < cent(cup.minimo) - 0.001) return 0;
    const v = cup.tipo === 'valor' ? cent(cup.valor) : cent(base * cup.valor / 100);
    return cent(Math.max(0, Math.min(v, base)));
  }
  const textoCupom = (cup) => (cup.tipo === 'valor' ? brl(cup.valor) : String(cent(cup.valor)).replace('.', ',') + '%') + ' de desconto' + (+cup.minimo > 0 ? ' em pedidos a partir de ' + brl(cup.minimo) : '');
  async function consultaCupom(codigo, fone) {
    const k = chaveFone(fone);
    const cod = normCodigo(codigo);
    if (!cod) throw erro(400, 'Digite o código do cupom.');
    const c = await um('SELECT * FROM mk_cupons WHERE codigo = $1', [cod]);
    if (!c) throw erro(404, 'Cupom não encontrado.');
    if (!k) throw erro(409, 'Este cupom é pessoal: informe o seu WhatsApp no passo "Seus dados" para usar.');
    if (c.cliente !== k) throw erro(403, 'Este cupom é de outro cliente: ele só vale para o WhatsApp de quem recebeu.');
    if (c.usado_token) throw erro(410, 'Este cupom já foi usado.');
    if (c.expira_em && Date.parse(c.expira_em) < Date.now()) throw erro(410, 'Este cupom venceu.');
    return { codigo: c.codigo, tipo: c.tipo, valor: cent(c.valor), minimo: cent(c.minimo), expira: c.expira_em, texto: textoCupom(c) };
  }
  // antes da conferência de preços: o desconto do cupom pessoal volta para o total
  function preparaCupom(v) {
    const a = (v.promocoes || []).find((x) => x.tipo === 'cupom-pessoal');
    v.promocoes = (v.promocoes || []).filter((x) => x.tipo !== 'cupom-pessoal');
    const pedido = a ? cent(Math.max(0, Math.min(100000, +a.valor || 0))) : 0;
    const totalSite = v.total;
    if (pedido > 0) v.total = cent(v.total + pedido);
    return { pedido, totalSite };
  }
  // depois da conferência: aplica o que o cupom vale de verdade (uma vez) e tira do total
  async function aplicaCupom(v, prep) {
    const cod = normCodigo(v.cupom);
    const k = chaveFone(v.cliente && v.cliente.fone);
    if (!cod || !k) return falta(v, prep, 0, cod ? 'sem telefone' : '');
    const base = cent(Math.max(0, (v.subtotal || 0) - (v.desconto || 0)));
    const usado = await transacao(async (c) => {
      const cup = (await c.query('SELECT * FROM mk_cupons WHERE codigo = $1 FOR UPDATE', [cod])).rows[0];
      if (!cup || cup.cliente !== k) return null;
      if (cup.usado_token === v.token) return cent(cup.valor_usado); // o mesmo pedido enviado de novo
      if (cup.usado_token || (cup.expira_em && Date.parse(cup.expira_em) < Date.now())) return 0;
      const d = cent(Math.min(descontoDe(cup, base), v.total));
      if (d <= 0) return 0;
      await c.query('UPDATE mk_cupons SET usado_token = $2, usado_em = now(), valor_usado = $3 WHERE codigo = $1', [cod, v.token, d]);
      return d;
    });
    if (usado == null) return prep && prep.pedido > 0 ? falta(v, prep, 0, 'cupom ' + cod + ' não é deste telefone') : 0;
    if (usado > 0) {
      v.total = cent(Math.max(0, v.total - usado));
      v.cupomPessoal = { codigo: cod, valor: usado };
      v.promocoes = (v.promocoes || []).concat({ nome: 'Cupom ' + cod, valor: usado, brinde: '', tipo: 'cupom-pessoal' });
    }
    return falta(v, prep, usado, 'cupom ' + cod + ' usado, vencido ou abaixo do mínimo');
  }
  function falta(v, prep, usado, porque) {
    if (prep && prep.pedido - usado > 0.01) {
      const motivo = 'Cupom pessoal pedido pelo site (' + brl(prep.pedido) + ') maior que o válido (' + brl(usado) + ')' + (porque ? ': ' + porque : '');
      const cf = v.conferencia || { motivos: [], em: new Date().toISOString(), site: { total: prep.totalSite }, servidor: {} };
      cf.motivos = (cf.motivos || []).concat(motivo);
      cf.valeOServidor = true;
      cf.site = Object.assign({}, cf.site, { total: prep.totalSite });
      cf.servidor = Object.assign({}, cf.servidor, { total: v.total });
      v.conferencia = cf;
    }
    return usado;
  }
  const desfazCupom = (token) => pool.query('UPDATE mk_cupons SET usado_token = NULL, usado_em = NULL, valor_usado = NULL WHERE usado_token = $1', [token]).catch((e) => console.error('marketing (desfaz cupom):', e.message));

  /* ---------------- pedido novo e mudança de etapa (loja.js) ---------------- */
  async function aposPedido(p, corpo, contaId) {
    try {
      const k = chaveFone(p.cliente && p.cliente.fone);
      if (k) {
        const car = await um('DELETE FROM mk_carrinhos WHERE cliente = $1 RETURNING lembrado_em', [k]);
        if (car && car.lembrado_em) await pool.query('INSERT INTO mk_recuperados (pedido_token, cliente, total) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [p.token, k, p.total]);
      }
      const ind = normCodigo(corpo && corpo.indicacao);
      if (ind && k) await registraIndicacao(ind, p, k, contaId);
    } catch (e) { console.error('marketing (pedido ' + p.codigo + '):', e.message); }
  }
  async function registraIndicacao(codigo, p, amigo, contaId) {
    const cfg = await lerCfg();
    if (!cfg.indicacao.ligado) return;
    const ind = await um('SELECT * FROM mk_indicadores WHERE codigo = $1', [codigo]);
    if (!ind) return;
    // quem indica não indica a si mesmo (nem pela conta, nem pelo celular da conta)
    if (contaId && ind.cliente === 'conta:' + contaId) return;
    const dono = await um('SELECT fone_chave FROM contas WHERE id = $1', [+ind.cliente.slice(6)]);
    if (dono && dono.fone_chave === amigo) return;
    // só vale para cliente novo: nenhum outro pedido (não cancelado) com este telefone
    const antes = await um("SELECT COUNT(*)::int AS n FROM pedidos WHERE cliente_chave = $1 AND token <> $2 AND status <> 'cancelado'", [amigo, p.token]);
    if (antes.n > 0) return;
    await pool.query('INSERT INTO mk_indicacoes (codigo, indicador, amigo, amigo_nome, pedido_token, pedido_codigo, valor_indicador, valor_amigo) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING',
      [codigo, ind.cliente, contaId ? 'conta:' + contaId : amigo, txt(p.cliente && p.cliente.nome, 80), p.token, p.codigo, cfg.indicacao.valorIndicador, cfg.indicacao.valorAmigo]);
  }
  async function aoMudar(p) {
    try {
      if (!p || p.demo || p.modo === 'mesa') return;
      if (p.status === 'cancelado') {
        await pool.query("UPDATE mk_cupons SET usado_token = NULL, usado_em = NULL, valor_usado = NULL WHERE usado_token = $1 AND (expira_em IS NULL OR expira_em > now())", [p.token]);
        await pool.query("UPDATE mk_indicacoes SET estado = 'cancelada' WHERE pedido_token = $1 AND estado = 'pendente'", [p.token]);
        await pool.query('DELETE FROM mk_recuperados WHERE pedido_token = $1', [p.token]);
      } else if (p.status === 'concluido') await premia(p);
    } catch (e) { console.error('marketing (pedido ' + (p && p.codigo) + '):', e.message); }
  }
  // indicação: pedido do amigo concluído → crédito de fidelidade para os dois (com a validade da fidelidade)
  async function premia(p) {
    const i = await um("SELECT * FROM mk_indicacoes WHERE pedido_token = $1 AND estado = 'pendente'", [p.token]);
    if (!i) return;
    const fid = lerFidelidade ? await lerFidelidade() : { ligado: false };
    if (!fid.ligado) return; // sem fidelidade fica pendente: a gestão mostra e a loja decide
    const expira = fid.validadeDias ? new Date(Date.now() + fid.validadeDias * 864e5).toISOString() : null;
    await transacao(async (c) => {
      const l = (await c.query("SELECT id FROM mk_indicacoes WHERE id = $1 AND estado = 'pendente' FOR UPDATE", [i.id])).rows[0];
      if (!l) return;
      for (const [cliente, valor, motivo] of [[i.indicador, i.valor_indicador, 'indicou ' + (i.amigo_nome || 'um amigo') + ' (pedido ' + i.pedido_codigo + ')'], [i.amigo, i.valor_amigo, 'primeiro pedido por indicação']]) {
        if (!(+valor > 0)) continue;
        await c.query('SELECT pg_advisory_xact_lock(727010, hashtext($1))', [cliente]);
        await c.query("INSERT INTO fidelidade_mov (cliente, tipo, valor, restante, pedido_codigo, motivo, por, expira_em) VALUES ($1, 'ajuste', $2, $2, $3, $4, 'indicação', $5)", [cliente, cent(valor), i.pedido_codigo, motivo, expira]);
      }
      await c.query("UPDATE mk_indicacoes SET estado = 'premiada', premiada_em = now() WHERE id = $1", [i.id]);
    });
  }

  /* ---------------- quem pode receber campanha ---------------- */
  // fora: quem pediu para sair e conta do site que desmarcou "aceita promoções"
  async function bloqueados(chaves) {
    if (!chaves.length) return new Set();
    const l = await todos(`SELECT cliente AS k FROM mk_optout WHERE cliente = ANY($1)
      UNION SELECT fone_chave FROM contas WHERE fone_chave = ANY($1) AND NOT ofertas AND ofertas_em IS NOT NULL`, [chaves]);
    return new Set(l.map((x) => x.k));
  }
  // nome e telefone de cada cliente pelo último pedido (ou pela conta / carrinho)
  async function contatos(chaves) {
    const ps = await todos("SELECT DISTINCT ON (cliente_chave) cliente_chave AS k, dados->'cliente'->>'nome' AS nome, dados->'cliente'->>'fone' AS fone FROM pedidos WHERE cliente_chave = ANY($1) ORDER BY cliente_chave, criado_em DESC", [chaves]);
    const m = new Map(ps.map((x) => [x.k, x]));
    const faltam = chaves.filter((k) => !m.has(k));
    if (faltam.length) {
      for (const x of await todos('SELECT fone_chave AS k, nome, fone FROM contas WHERE fone_chave = ANY($1)', [faltam])) m.set(x.k, x);
      for (const x of await todos('SELECT cliente AS k, nome, fone FROM mk_carrinhos WHERE cliente = ANY($1)', [faltam])) if (!m.has(x.k)) m.set(x.k, x);
    }
    return m;
  }

  /* ---------------- campanhas ---------------- */
  async function criaCampanha(b, s) {
    const nome = txt(b.nome, 80);
    if (!nome) throw erro(400, 'Dê um nome para a campanha.');
    const mensagem = txt(b.mensagem, 1000, true);
    if (!mensagem) throw erro(400, 'Escreva a mensagem.');
    const cfg = await lerCfg();
    const janela = Math.max(3, Math.min(60, Math.round(+b.janelaDias) || cfg.janelaDias));
    const chaves = Array.from(new Set((Array.isArray(b.clientes) ? b.clientes : []).map((x) => String(x || '').trim()).filter((x) => /^\d{10}$/.test(x)))).slice(0, 3000);
    if (!chaves.length) throw erro(400, 'Nenhum cliente com telefone neste público.');
    let cupom = null;
    if (b.cupom && b.cupom.tipo) {
      const tipo = b.cupom.tipo === 'valor' ? 'valor' : 'pct';
      const valor = cent(+b.cupom.valor || 0);
      if (!(valor > 0) || (tipo === 'pct' && valor > 90) || (tipo === 'valor' && valor > 1000)) throw erro(400, 'Desconto do cupom inválido (até 90% ou R$ 1.000).');
      cupom = { tipo, valor, minimo: cent(Math.max(0, Math.min(10000, +b.cupom.minimo || 0))), dias: Math.max(1, Math.min(120, Math.round(+b.cupom.dias) || 7)), prefixo: normCodigo(b.cupom.prefixo || nome.split(/\s+/)[0]).replace(/-/g, '').slice(0, 8) };
    }
    const fora = await bloqueados(chaves);
    const cont = await contatos(chaves.filter((k) => !fora.has(k)));
    const extras = b.extras && typeof b.extras === 'object' ? b.extras : {};
    const r = await transacao(async (c) => {
      const camp = (await c.query('INSERT INTO mk_campanhas (nome, publico, mensagem, cupom, janela_dias, por) VALUES ($1, $2, $3, $4::jsonb, $5, $6) RETURNING *',
        [nome, txt(b.publico, 120), mensagem, cupom ? JSON.stringify(cupom) : null, janela, s.nome])).rows[0];
      const expira = cupom ? new Date(Date.now() + cupom.dias * 864e5).toISOString() : null;
      let n = 0;
      for (const [k, x] of cont) {
        if (!x.fone) continue;
        let cod = null;
        if (cupom) {
          cod = await novoCodigo(c, cupom.prefixo);
          await c.query('INSERT INTO mk_cupons (codigo, cliente, tipo, valor, minimo, expira_em, campanha_id, motivo) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', [cod, k, cupom.tipo, cupom.valor, cupom.minimo, expira, camp.id, 'campanha ' + nome]);
        }
        const ex = extras[k] && typeof extras[k] === 'object' ? { favorito: txt(extras[k].favorito, 60) } : {};
        await c.query('INSERT INTO mk_envios (campanha_id, cliente, nome, fone, cupom, extra) VALUES ($1, $2, $3, $4, $5, $6::jsonb) ON CONFLICT DO NOTHING', [camp.id, k, txt(x.nome, 80), txt(x.fone, 30), cod, JSON.stringify(ex)]);
        n++;
      }
      if (!n) throw erro(400, 'Ninguém deste público pode receber: sem telefone ou pediram para não receber.');
      return { campanha: camp, envios: n };
    });
    return { id: r.campanha.id, envios: r.envios, fora: fora.size };
  }
  // resultado: pedidos (não cancelados) feitos depois do envio (ou da criação, para quem não foi marcado), dentro da janela
  const SQL_RESULTADO = `
    SELECT e.campanha_id, e.id AS envio, e.cliente,
      COUNT(p.id) AS pedidos, COALESCE(SUM(p.total), 0) AS valor
    FROM mk_envios e JOIN mk_campanhas c ON c.id = e.campanha_id
    LEFT JOIN pedidos p ON p.cliente_chave = e.cliente AND p.status <> 'cancelado' AND NOT p.demo
      AND p.criado_em > COALESCE(e.enviado_em, c.criado_em) AND p.criado_em <= COALESCE(e.enviado_em, c.criado_em) + make_interval(days => c.janela_dias)
    WHERE e.campanha_id = ANY($1)
    GROUP BY e.campanha_id, e.id, e.cliente`;
  /* ---------------- índice de sucesso ----------------
   * Para cada cliente contatado (envio marcado como enviado; se a campanha não tem nenhum marcado, todos a partir da
   * criação): a primeira compra nos N dias depois do contato e a última nos N dias antes. Índice = quem comprou depois
   * ÷ contatados. "Antes" é o mesmo público no mesmo número de dias antes da campanha: a diferença é o que ela somou. */
  const SQL_SUCESSO = `
    WITH b AS (
      SELECT e.campanha_id, e.id AS envio, e.cliente, c.criado_em AS criada, COALESCE($2::int, c.janela_dias) AS dias,
        CASE WHEN e.enviado_em IS NOT NULL THEN e.enviado_em
             WHEN NOT EXISTS (SELECT 1 FROM mk_envios x WHERE x.campanha_id = e.campanha_id AND x.enviado_em IS NOT NULL) THEN c.criado_em END AS t0
      FROM mk_envios e JOIN mk_campanhas c ON c.id = e.campanha_id WHERE e.campanha_id = ANY($1)
    )
    SELECT b.campanha_id, b.envio, b.cliente, b.t0, b.dias, d.primeira, COALESCE(d.n, 0)::int AS pedidos, COALESCE(d.valor, 0) AS valor, a.ultima
    FROM b
    LEFT JOIN LATERAL (SELECT MIN(p.criado_em) AS primeira, COUNT(*) AS n, SUM(p.total) AS valor FROM pedidos p
      WHERE p.cliente_chave = b.cliente AND p.status <> 'cancelado' AND NOT p.demo AND p.criado_em > b.t0 AND p.criado_em <= b.t0 + make_interval(days => b.dias)) d ON true
    LEFT JOIN LATERAL (SELECT MAX(p.criado_em) AS ultima FROM pedidos p
      WHERE p.cliente_chave = b.cliente AND p.status <> 'cancelado' AND NOT p.demo AND p.criado_em <= b.t0 AND p.criado_em > b.t0 - make_interval(days => b.dias)) a ON true
    WHERE b.t0 IS NOT NULL`;
  const DIA = 864e5;
  function resumoSucesso(linhas, dias, curva) {
    const n = linhas.length, agora = Date.now();
    const voltaram = linhas.filter((x) => x.primeira), antes = linhas.filter((x) => x.ultima);
    const ate = voltaram.map((x) => (Date.parse(x.primeira) - Date.parse(x.t0)) / DIA).sort((a, b) => a - b);
    const completos = linhas.filter((x) => Date.parse(x.t0) + x.dias * DIA <= agora).length;
    const r = {
      dias, contatados: n, voltaram: voltaram.length, indice: n ? voltaram.length / n : 0,
      antes: antes.length, indiceAntes: n ? antes.length / n : 0,
      pedidos: linhas.reduce((s, x) => s + x.pedidos, 0), valor: cent(linhas.reduce((s, x) => s + +x.valor, 0)),
      medianaDias: ate.length ? cent(ate[Math.floor((ate.length - 1) / 2)]) : null, completos, medindo: completos < n
    };
    r.ganho = r.indice - r.indiceAntes;
    if (curva) {
      r.curva = [];
      for (let d = 1; d <= dias; d++) {
        r.curva.push({ dia: d,
          depois: n ? linhas.filter((x) => x.primeira && Date.parse(x.primeira) - Date.parse(x.t0) <= d * DIA).length / n : 0,
          antes: n ? linhas.filter((x) => x.ultima && Date.parse(x.t0) - Date.parse(x.ultima) < d * DIA).length / n : 0 });
      }
    }
    return r;
  }
  async function sucessoCampanha(id, diasPedidos) {
    const c = await um('SELECT id, janela_dias, criado_em FROM mk_campanhas WHERE id = $1', [id]);
    if (!c) throw erro(404, 'campanha não encontrada');
    const dias = Math.max(1, Math.min(90, Math.round(+diasPedidos) || c.janela_dias));
    const [linhas, cup] = await Promise.all([
      todos(SQL_SUCESSO, [[id], dias]),
      um('SELECT COUNT(usado_token)::int AS usados, COALESCE(SUM(valor_usado), 0) AS desconto FROM mk_cupons WHERE campanha_id = $1', [id])
    ]);
    const marcados = (await um('SELECT COUNT(enviado_em)::int AS n FROM mk_envios WHERE campanha_id = $1', [id])).n;
    const r = resumoSucesso(linhas, dias, true);
    r.semMarcacao = !marcados;
    r.cuponsUsados = cup.usados; r.desconto = cent(cup.desconto);
    r.retorno = r.desconto > 0 ? cent(r.valor / r.desconto) : null; // R$ faturados por R$ 1 de desconto
    r.clientes = linhas.map((x) => ({ envio: x.envio, voltou: !!x.primeira, emDias: x.primeira ? cent((Date.parse(x.primeira) - Date.parse(x.t0)) / DIA) : null, comprouAntes: !!x.ultima }));
    return r;
  }

  async function listaCampanhas() {
    const cs = await todos('SELECT * FROM mk_campanhas ORDER BY criado_em DESC LIMIT 100');
    if (!cs.length) return [];
    const ids = cs.map((c) => c.id);
    const [suc, env, cup] = await Promise.all([
      todos(SQL_SUCESSO, [ids, null]),
      todos('SELECT campanha_id, COUNT(*)::int AS n, COUNT(enviado_em)::int AS enviados FROM mk_envios WHERE campanha_id = ANY($1) GROUP BY campanha_id', [ids]),
      todos('SELECT campanha_id, COUNT(usado_token)::int AS usados, COALESCE(SUM(valor_usado), 0) AS desconto FROM mk_cupons WHERE campanha_id = ANY($1) GROUP BY campanha_id', [ids])
    ]);
    return cs.map((c) => {
      const e = env.find((x) => x.campanha_id === c.id) || { n: 0, enviados: 0 }, u = cup.find((x) => x.campanha_id === c.id) || { usados: 0, desconto: 0 };
      const s = resumoSucesso(suc.filter((x) => x.campanha_id === c.id), c.janela_dias, false);
      return { id: c.id, nome: c.nome, publico: c.publico, cupom: c.cupom, janelaDias: c.janela_dias, por: c.por, em: c.criado_em, envios: e.n, enviados: e.enviados,
        contatados: s.contatados, voltaram: s.voltaram, indice: s.indice, indiceAntes: s.indiceAntes, ganho: s.ganho, medindo: s.medindo,
        pedidos: s.pedidos, valor: s.valor, cuponsUsados: u.usados, desconto: cent(u.desconto), aberta: s.medindo };
    });
  }
  async function detalheCampanha(id) {
    const c = await um('SELECT * FROM mk_campanhas WHERE id = $1', [id]);
    if (!c) throw erro(404, 'campanha não encontrada');
    const [env, res, cup, fora] = await Promise.all([
      todos('SELECT * FROM mk_envios WHERE campanha_id = $1 ORDER BY nome, id', [id]),
      todos(SQL_RESULTADO, [[id]]),
      todos('SELECT codigo, usado_token, valor_usado, expira_em FROM mk_cupons WHERE campanha_id = $1', [id]),
      todos('SELECT cliente FROM mk_optout')
    ]);
    const rm = new Map(res.map((x) => [x.envio, x])), cm = new Map(cup.map((x) => [x.codigo, x])), fm = new Set(fora.map((x) => x.cliente));
    return {
      campanha: { id: c.id, nome: c.nome, publico: c.publico, mensagem: c.mensagem, cupom: c.cupom, janelaDias: c.janela_dias, em: c.criado_em, por: c.por },
      envios: env.map((e) => { const r = rm.get(e.id) || { pedidos: 0, valor: 0 }, u = e.cupom ? cm.get(e.cupom) : null; return { id: e.id, cliente: e.cliente, nome: e.nome, fone: e.fone, cupom: e.cupom, favorito: (e.extra || {}).favorito || '', enviado: e.enviado_em, pedidos: r.pedidos, valor: cent(r.valor), cupomUsado: !!(u && u.usado_token), saiu: fm.has(e.cliente) }; })
    };
  }

  /* ---------------- aniversariantes ---------------- */
  async function aniversariantes(hoje, dias) {
    const n = Math.max(1, Math.min(31, dias || 7));
    const mds = [];
    for (let i = 0; i < n; i++) { const d = new Date(Date.parse(hoje + 'T12:00:00Z') + i * 864e5); mds.push(String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0')); }
    const l = await todos(`SELECT k, nascimento FROM (
        SELECT chave AS k, nascimento FROM clientes WHERE nascimento IS NOT NULL
        UNION ALL SELECT fone_chave, nascimento FROM contas WHERE nascimento IS NOT NULL AND fone_chave IS NOT NULL
      ) x WHERE right(nascimento, 5) = ANY($1)`, [mds]);
    const porK = new Map();
    for (const x of l) if (!porK.has(x.k)) porK.set(x.k, x.nascimento);
    const ch = Array.from(porK.keys());
    const [cont, fora] = await Promise.all([contatos(ch), bloqueados(ch)]);
    return ch.map((k) => { const nas = porK.get(k), md = nas.slice(-5), x = cont.get(k) || {}; return { cliente: k, nome: x.nome || '', fone: x.fone || '', nascimento: nas, emDias: mds.indexOf(md), fora: fora.has(k) }; })
      .filter((x) => x.fone).sort((a, b) => a.emDias - b.emDias || a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  /* ---------------- carrinhos ---------------- */
  async function guardaCarrinho(b) {
    const fone = txt(b.fone, 30), k = chaveFone(fone);
    if (!k) throw erro(400, 'telefone inválido');
    const itens = (Array.isArray(b.itens) ? b.itens : []).slice(0, 40).map((i) => ({ qtd: Math.max(1, Math.min(99, Math.round(+i.qtd) || 1)), nome: txt(i.nome, 120) })).filter((i) => i.nome);
    if (!itens.length) { await pool.query('DELETE FROM mk_carrinhos WHERE cliente = $1 AND lembrado_em IS NULL', [k]); return; }
    const total = cent(Math.max(0, Math.min(100000, +b.total || 0)));
    await pool.query(`INSERT INTO mk_carrinhos (cliente, nome, fone, itens, total, atualizado_em) VALUES ($1, $2, $3, $4::jsonb, $5, now())
      ON CONFLICT (cliente) DO UPDATE SET nome = excluded.nome, fone = excluded.fone, itens = excluded.itens, total = excluded.total, atualizado_em = now()`, [k, txt(b.nome, 80), fone, JSON.stringify(itens), total]);
  }
  async function listaCarrinhos() {
    await pool.query("DELETE FROM mk_carrinhos WHERE atualizado_em < now() - interval '7 days'");
    const l = await todos("SELECT * FROM mk_carrinhos WHERE atualizado_em > now() - interval '24 hours' ORDER BY atualizado_em DESC LIMIT 300");
    const fora = await bloqueados(l.map((x) => x.cliente));
    const rec = await um("SELECT COUNT(*)::int AS n, COALESCE(SUM(total), 0) AS valor FROM mk_recuperados WHERE em > now() - interval '30 days'");
    return { carrinhos: l.map((x) => ({ cliente: x.cliente, nome: x.nome, fone: x.fone, itens: x.itens, total: cent(x.total), em: x.atualizado_em, lembrado: x.lembrado_em, fora: fora.has(x.cliente) })), recuperados: { n: rec.n, valor: cent(rec.valor) } };
  }

  /* ---------------- indicações ---------------- */
  async function indicacaoDaConta(req) {
    const cfg = await lerCfg();
    const fid = lerFidelidade ? await lerFidelidade() : { ligado: false };
    const r = { ligado: cfg.indicacao.ligado && fid.ligado, valorIndicador: cfg.indicacao.valorIndicador, valorAmigo: cfg.indicacao.valorAmigo };
    if (!r.ligado) return r;
    const conta = await contaDe(req);
    if (!conta) return Object.assign(r, { conta: false });
    const cli = 'conta:' + conta.id;
    let ind = await um('SELECT codigo FROM mk_indicadores WHERE cliente = $1', [cli]);
    if (!ind) {
      for (let i = 0; i < 6 && !ind; i++) ind = await um('INSERT INTO mk_indicadores (codigo, cliente) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING codigo', [aleatorio(6), cli]);
      if (!ind) ind = await um('SELECT codigo FROM mk_indicadores WHERE cliente = $1', [cli]);
    }
    const st = await um("SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE estado = 'premiada')::int AS premiadas FROM mk_indicacoes WHERE indicador = $1 AND estado <> 'cancelada'", [cli]);
    const base = siteUrl() || '';
    return Object.assign(r, { conta: true, codigo: ind.codigo, link: base ? base + '/?ind=' + ind.codigo : '?ind=' + ind.codigo, indicados: st.n, premiadas: st.premiadas });
  }
  async function listaIndicacoes() {
    const l = await todos('SELECT * FROM mk_indicacoes ORDER BY criado_em DESC LIMIT 300');
    const contas = Array.from(new Set(l.filter((x) => x.indicador.startsWith('conta:')).map((x) => +x.indicador.slice(6))));
    const cs = contas.length ? await todos('SELECT id, nome, fone FROM contas WHERE id = ANY($1)', [contas]) : [];
    const cm = new Map(cs.map((c) => [c.id, c]));
    return l.map((x) => { const c = cm.get(+x.indicador.slice(6)) || {}; return { id: x.id, indicador: c.nome || '', indicadorFone: c.fone || '', amigo: x.amigo_nome, pedido: x.pedido_codigo, estado: x.estado, valorIndicador: cent(x.valor_indicador), valorAmigo: cent(x.valor_amigo), em: x.criado_em, premiada: x.premiada_em }; });
  }

  /* ---------------- venda adicional: o que mais vai junto ---------------- */
  let cacheSug = { em: 0, ids: [] };
  async function sugestoes() {
    if (Date.now() - cacheSug.em < 10 * 60e3) return cacheSug.ids;
    const l = await todos(`SELECT COALESCE(it->>'itemId', it->>'produtoId') AS id, SUM((it->>'qtd')::numeric) AS q
      FROM pedidos p CROSS JOIN LATERAL jsonb_array_elements(p.dados->'itens') it
      WHERE p.status <> 'cancelado' AND p.criado_em > now() - interval '90 days' AND it->>'tipo' IN ('item', 'produto') AND COALESCE(it->>'itemId', it->>'produtoId') IS NOT NULL
      GROUP BY 1 ORDER BY 2 DESC LIMIT 40`);
    cacheSug = { em: Date.now(), ids: l.map((x) => x.id) };
    return cacheSug.ids;
  }
  async function publico() {
    const cfg = await lerCfg();
    const fid = lerFidelidade ? await lerFidelidade() : { ligado: false };
    return {
      cupons: true, carrinho: cfg.carrinho.ligado, google: cfg.google.url || null,
      indicacao: { ligado: cfg.indicacao.ligado && fid.ligado, valorAmigo: cfg.indicacao.valorAmigo },
      adicional: { ligado: cfg.adicional.ligado, destaques: cfg.adicional.destaques, maisPedidos: cfg.adicional.ligado ? await sugestoes() : [] }
    };
  }

  /* ---------------- rotas ---------------- */
  const atende = (p) => p.startsWith('/api/marketing');
  const CLIENTE = /^\d{10}$/;
  async function rota(req, res, url) {
    const p = url.pathname, m = req.method;
    let mt;
    // site (público)
    if (p === '/api/marketing/publico' && m === 'GET') return json(res, 200, await publico());
    if (p === '/api/marketing/cupom' && m === 'GET') {
      if (!(await limite('cupom:' + ipDe(req), 40, 600))) throw erro(429, 'Muitas tentativas. Tente em alguns minutos.');
      return json(res, 200, await consultaCupom(url.searchParams.get('codigo'), url.searchParams.get('fone')));
    }
    if (p === '/api/marketing/carrinho' && m === 'POST') {
      if (!(await limite('carrinho:' + ipDe(req), 60, 600))) throw erro(429, 'devagar');
      const cfg = await lerCfg();
      if (cfg.carrinho.ligado) await guardaCarrinho(await lerCorpo(req, 16 * 1024));
      return json(res, 200, { ok: true });
    }
    if (p === '/api/marketing/indicacao' && m === 'GET') return json(res, 200, await indicacaoDaConta(req));

    // gestão (só administradores)
    const s = await exigeAdmin(req);
    if (p === '/api/marketing/config' && (m === 'GET' || m === 'PATCH')) {
      if (m === 'PATCH') { const b = await lerCorpo(req, 64 * 1024); await gravaConfig('marketing', config(Object.assign({}, await lerCfg(), b))); cacheSug.em = 0; }
      const fid = lerFidelidade ? await lerFidelidade() : { ligado: false };
      return json(res, 200, { config: await lerCfg(), fidelidadeLigada: !!fid.ligado });
    }
    if (p === '/api/marketing/resumo' && m === 'GET') {
      const hoje = url.searchParams.get('hoje');
      const dia = /^\d{4}-\d{2}-\d{2}$/.test(hoje || '') ? hoje : new Date().toISOString().slice(0, 10);
      const [cfg, car, rec, camp, ani, ind] = await Promise.all([
        lerCfg(),
        um("SELECT COUNT(*)::int AS n, COALESCE(SUM(total), 0) AS valor FROM mk_carrinhos WHERE atualizado_em > now() - interval '24 hours'"),
        um("SELECT COUNT(*)::int AS n, COALESCE(SUM(total), 0) AS valor FROM mk_recuperados WHERE em > now() - interval '30 days'"),
        listaCampanhas(),
        aniversariantes(dia, 7),
        um("SELECT COUNT(*) FILTER (WHERE estado = 'pendente')::int AS pendentes, COUNT(*) FILTER (WHERE estado = 'premiada')::int AS premiadas FROM mk_indicacoes")
      ]);
      const recentes = camp.filter((c) => Date.parse(c.em) > Date.now() - 45 * 864e5);
      return json(res, 200, { config: cfg, carrinhos: { n: car.n, valor: cent(car.valor) }, recuperados: { n: rec.n, valor: cent(rec.valor) },
        campanhas: { n: recentes.length, enviados: recentes.reduce((a, c) => a + c.enviados, 0), contatados: recentes.reduce((a, c) => a + c.contatados, 0), voltaram: recentes.reduce((a, c) => a + c.voltaram, 0), valor: cent(recentes.reduce((a, c) => a + c.valor, 0)), ultimas: camp.slice(0, 4) },
        aniversariantes: ani.filter((x) => !x.fora).length, indicacoes: ind });
    }
    if (p === '/api/marketing/campanhas' && m === 'GET') return jsonZ(req, res, 200, { campanhas: await listaCampanhas() });
    if (p === '/api/marketing/campanhas' && m === 'POST') return json(res, 201, await criaCampanha(await lerCorpo(req, 512 * 1024), s));
    if ((mt = p.match(/^\/api\/marketing\/campanhas\/(\d{1,12})\/sucesso$/)) && m === 'GET') return json(res, 200, await sucessoCampanha(+mt[1], url.searchParams.get('dias')));
    if ((mt = p.match(/^\/api\/marketing\/campanhas\/(\d{1,12})$/)) && m === 'GET') return jsonZ(req, res, 200, await detalheCampanha(+mt[1]));
    if ((mt = p.match(/^\/api\/marketing\/campanhas\/(\d{1,12})$/)) && m === 'DELETE') {
      await pool.query('DELETE FROM mk_cupons WHERE campanha_id = $1 AND usado_token IS NULL', [+mt[1]]);
      await pool.query('DELETE FROM mk_campanhas WHERE id = $1', [+mt[1]]);
      return json(res, 200, { ok: true });
    }
    if ((mt = p.match(/^\/api\/marketing\/envios\/(\d{1,15})$/)) && m === 'PATCH') {
      const b = await lerCorpo(req, 1024);
      const l = await um('UPDATE mk_envios SET enviado_em = CASE WHEN $2::boolean THEN COALESCE(enviado_em, now()) ELSE NULL END WHERE id = $1 RETURNING enviado_em', [+mt[1], b.enviado !== false]);
      if (!l) throw erro(404, 'envio não encontrado');
      return json(res, 200, { enviado: l.enviado_em });
    }
    if (p === '/api/marketing/optout' && m === 'POST') {
      const b = await lerCorpo(req, 1024);
      const k = String(b.cliente || '');
      if (!CLIENTE.test(k)) throw erro(400, 'cliente inválido');
      if (b.sair === false) await pool.query('DELETE FROM mk_optout WHERE cliente = $1', [k]);
      else await pool.query('INSERT INTO mk_optout (cliente, por) VALUES ($1, $2) ON CONFLICT DO NOTHING', [k, s.nome]);
      return json(res, 200, { cliente: k, saiu: b.sair !== false });
    }
    if (p === '/api/marketing/optout' && m === 'GET') return json(res, 200, { clientes: (await todos('SELECT cliente, por, em FROM mk_optout ORDER BY em DESC')).map((x) => x.cliente) });
    if (p === '/api/marketing/carrinhos' && m === 'GET') return json(res, 200, await listaCarrinhos());
    if ((mt = p.match(/^\/api\/marketing\/carrinhos\/(\d{10})$/)) && m === 'PATCH') {
      const l = await um('UPDATE mk_carrinhos SET lembrado_em = now() WHERE cliente = $1 RETURNING lembrado_em', [mt[1]]);
      if (!l) throw erro(404, 'O carrinho não está mais aqui (o cliente já pediu ou passou de 7 dias).');
      return json(res, 200, { lembrado: l.lembrado_em });
    }
    if ((mt = p.match(/^\/api\/marketing\/carrinhos\/(\d{10})$/)) && m === 'DELETE') { await pool.query('DELETE FROM mk_carrinhos WHERE cliente = $1', [mt[1]]); return json(res, 200, { ok: true }); }
    if (p === '/api/marketing/aniversariantes' && m === 'GET') {
      const hoje = url.searchParams.get('hoje');
      return json(res, 200, { clientes: await aniversariantes(/^\d{4}-\d{2}-\d{2}$/.test(hoje || '') ? hoje : new Date().toISOString().slice(0, 10), +url.searchParams.get('dias') || 7) });
    }
    if (p === '/api/marketing/indicacoes' && m === 'GET') return json(res, 200, { indicacoes: await listaIndicacoes() });
    if (p === '/api/marketing/cupons' && m === 'POST') { // cupom avulso para um cliente (ficha do cliente)
      const b = await lerCorpo(req, 2048);
      const k = String(b.cliente || '');
      if (!CLIENTE.test(k)) throw erro(400, 'cliente inválido');
      const tipo = b.tipo === 'valor' ? 'valor' : 'pct', valor = cent(+b.valor || 0);
      if (!(valor > 0) || (tipo === 'pct' && valor > 90) || (tipo === 'valor' && valor > 1000)) throw erro(400, 'Desconto inválido (até 90% ou R$ 1.000).');
      const dias = Math.max(1, Math.min(120, Math.round(+b.dias) || 7));
      const cod = await transacao(async (c) => {
        const x = await novoCodigo(c, b.prefixo || 'PRESENTE');
        await c.query('INSERT INTO mk_cupons (codigo, cliente, tipo, valor, minimo, expira_em, motivo) VALUES ($1, $2, $3, $4, $5, $6, $7)', [x, k, tipo, valor, cent(Math.max(0, +b.minimo || 0)), new Date(Date.now() + dias * 864e5).toISOString(), txt(b.motivo, 120) || 'cupom avulso de ' + s.nome]);
        return x;
      });
      return json(res, 201, { codigo: cod, texto: textoCupom({ tipo, valor, minimo: cent(Math.max(0, +b.minimo || 0)) }), dias });
    }
    throw erro(404, 'rota não encontrada');
  }
  return { atende, rota, preparaCupom, aplicaCupom, desfazCupom, aposPedido, aoMudar, lerCfg };
};
Object.assign(module.exports, { ESQUEMA, PADRAO, config, nascimentoValido });
