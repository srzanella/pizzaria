'use strict';
/*
 * Avaliações dos pedidos (todos os tipos de loja).
 *
 * Depois de concluído, a página de acompanhamento do pedido (o mesmo link da mensagem de "concluído") pede uma nota de
 * 1 a 5 e um comentário opcional: uma avaliação por pedido, pelo token longo do link (quem tem o link é quem pediu).
 * O site mostra a média e a contagem no topo ("★ 4,7 (149 avaliações)") e as últimas avaliações publicadas, a partir
 * de um mínimo de avaliações (configurável). A loja pode ocultar uma avaliação (com motivo registrado), mostrar de
 * novo e responder; com a moderação "manual", as novas só aparecem depois de aprovadas.
 *
 * Config "avaliacoes": { ligado, minimoNota, moderacao: 'auto' | 'manual', diasParaAvaliar }
 */
const ESQUEMA = `
    CREATE TABLE IF NOT EXISTS avaliacoes (
      id BIGSERIAL PRIMARY KEY,
      pedido_id BIGINT NOT NULL UNIQUE REFERENCES pedidos(id) ON DELETE CASCADE,
      nota SMALLINT NOT NULL CHECK (nota BETWEEN 1 AND 5),
      comentario TEXT NOT NULL DEFAULT '',
      nome TEXT NOT NULL DEFAULT '',
      cliente_chave TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'publicada',
      motivo TEXT NOT NULL DEFAULT '',
      resposta TEXT NOT NULL DEFAULT '',
      respondida_em TIMESTAMPTZ,
      moderada_por TEXT NOT NULL DEFAULT '',
      moderada_em TIMESTAMPTZ,
      criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS avaliacoes_estado ON avaliacoes (estado, criado_em DESC);
`;
const PADRAO = { ligado: true, minimoNota: 5, moderacao: 'auto', diasParaAvaliar: 15 };
const ESTADOS = ['publicada', 'pendente', 'oculta'];

module.exports = function criaAvaliacoes(X) {
  const { erro, json, jsonZ, lerCorpo, exigeSessao, exigeAdmin, lerConfig, gravaConfig, um, todos, txt, limite, ipDe } = X;
  const config = (c) => {
    const n = Object.assign({}, PADRAO, c || {});
    return { ligado: n.ligado !== false, minimoNota: Math.max(0, Math.min(1000, Math.round(+n.minimoNota) || 0)), moderacao: n.moderacao === 'manual' ? 'manual' : 'auto', diasParaAvaliar: Math.max(1, Math.min(90, Math.round(+n.diasParaAvaliar) || 15)) };
  };
  const lerCfg = async () => config(await lerConfig('avaliacoes', {}));
  const primeiroNome = (n) => String(n || '').trim().split(/\s+/)[0].slice(0, 30);
  const visaoPublica = (a) => ({ nota: a.nota, comentario: a.comentario, nome: a.nome, em: a.criado_em, resposta: a.resposta || '', respondidaEm: a.respondida_em || null });

  // o resumo do site muda pouco: guardado por 30 s (várias visitas seguidas não vão ao banco)
  let cache = { em: 0, v: null };
  const esquece = () => { cache = { em: 0, v: null }; };
  async function resumoPublico() {
    if (cache.v && Date.now() - cache.em < 30000) return cache.v;
    const cfg = await lerCfg();
    let v = { ligado: cfg.ligado, mostrar: false, media: null, total: 0, ultimas: [] };
    if (cfg.ligado) {
      const r = await um("SELECT COUNT(*)::int AS n, AVG(nota)::float AS media FROM avaliacoes WHERE estado = 'publicada'");
      const mostrar = r.n > 0 && r.n >= cfg.minimoNota;
      v = { ligado: true, mostrar, total: r.n, media: mostrar ? Math.round(r.media * 10) / 10 : null, ultimas: [] };
      if (mostrar) v.ultimas = (await todos("SELECT * FROM avaliacoes WHERE estado = 'publicada' ORDER BY criado_em DESC LIMIT 12")).map(visaoPublica);
    }
    cache = { em: Date.now(), v };
    return v;
  }

  async function pedidoDoToken(token) {
    if (!/^[A-Za-z0-9]{16,40}$/.test(token)) throw erro(404, 'pedido não encontrado');
    const p = await um('SELECT id, status, atualizado_em, cliente_chave, dados, demo FROM pedidos WHERE token = $1', [token]);
    if (!p) throw erro(404, 'pedido não encontrado');
    return p;
  }
  const podeAvaliar = (p, cfg) => cfg.ligado && p.status === 'concluido' && !p.demo && Date.now() - Date.parse(p.atualizado_em) < cfg.diasParaAvaliar * 864e5;

  // gestão: lista do período, média, distribuição e média por dia
  async function gestao(url) {
    const hoje = new Date().toISOString().slice(0, 10);
    const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
    const de = ok(url.searchParams.get('de')) ? url.searchParams.get('de') : new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
    const ate = ok(url.searchParams.get('ate')) ? url.searchParams.get('ate') : hoje;
    const estado = ESTADOS.includes(url.searchParams.get('estado')) ? url.searchParams.get('estado') : null;
    const filtro = "(a.criado_em AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN $1 AND $2";
    const [lista, resumo, dist, porDia, geral] = await Promise.all([
      todos('SELECT a.*, p.codigo, p.id AS pid, p.dia, p.modo FROM avaliacoes a JOIN pedidos p ON p.id = a.pedido_id WHERE ' + filtro + (estado ? ' AND a.estado = $3' : '') + ' ORDER BY a.criado_em DESC LIMIT 500', estado ? [de, ate, estado] : [de, ate]),
      um('SELECT COUNT(*)::int AS n, AVG(nota)::float AS media FROM avaliacoes a WHERE ' + filtro, [de, ate]),
      todos('SELECT nota, COUNT(*)::int AS n FROM avaliacoes a WHERE ' + filtro + ' GROUP BY nota', [de, ate]),
      todos("SELECT (a.criado_em AT TIME ZONE 'America/Sao_Paulo')::date::text AS dia, COUNT(*)::int AS n, AVG(nota)::float AS media FROM avaliacoes a WHERE " + filtro + ' GROUP BY 1 ORDER BY 1', [de, ate]),
      um("SELECT COUNT(*)::int AS n, AVG(nota)::float AS media, COUNT(*) FILTER (WHERE estado = 'pendente')::int AS pendentes FROM avaliacoes WHERE estado = 'publicada' OR estado = 'pendente'")
    ]);
    const d = [0, 0, 0, 0, 0];
    dist.forEach((x) => { d[x.nota - 1] = x.n; });
    return {
      de, ate, config: await lerCfg(),
      resumo: { total: resumo.n, media: resumo.n ? Math.round(resumo.media * 100) / 100 : null, distribuicao: d },
      geral: { total: geral.n, media: geral.n ? Math.round(geral.media * 100) / 100 : null, pendentes: geral.pendentes },
      porDia: porDia.map((x) => ({ dia: x.dia, n: x.n, media: Math.round(x.media * 100) / 100 })),
      avaliacoes: lista.map((a) => ({ id: a.id, pedidoId: a.pid, codigo: a.codigo, nota: a.nota, comentario: a.comentario, nome: a.nome, clienteChave: a.cliente_chave, estado: a.estado, motivo: a.motivo, resposta: a.resposta, respondidaEm: a.respondida_em, moderadaPor: a.moderada_por, moderadaEm: a.moderada_em, em: a.criado_em }))
    };
  }

  const atende = (p) => p === '/api/avaliacoes' || p.startsWith('/api/avaliacoes/') || p === '/api/ajustes/avaliacoes';
  async function rota(req, res, url) {
    const p = url.pathname, m = req.method;
    let mt;
    if (p === '/api/avaliacoes' && m === 'GET') return jsonZ(req, res, 200, await resumoPublico());

    // o cliente, pelo link do acompanhamento
    if ((mt = p.match(/^\/api\/avaliacoes\/pedido\/([A-Za-z0-9]{16,40})$/))) {
      if (!(await limite('aval:' + ipDe(req), m === 'POST' ? 20 : 240, 600))) throw erro(429, 'devagar');
      const ped = await pedidoDoToken(mt[1]);
      const cfg = await lerCfg();
      const feita = await um('SELECT nota, comentario, estado, resposta, criado_em FROM avaliacoes WHERE pedido_id = $1', [ped.id]);
      if (m === 'GET') return json(res, 200, { ligado: cfg.ligado, pode: !feita && podeAvaliar(ped, cfg), feita: feita ? { nota: feita.nota, comentario: feita.comentario, resposta: feita.estado === 'publicada' ? feita.resposta : '', em: feita.criado_em } : null });
      if (m !== 'POST') throw erro(405, 'método não aceito');
      const b = await lerCorpo(req, 4096);
      if (feita) throw erro(409, 'Este pedido já foi avaliado. Obrigado!');
      if (!cfg.ligado) throw erro(403, 'Esta loja não está recebendo avaliações.');
      if (ped.status !== 'concluido') throw erro(400, 'Dá para avaliar depois que o pedido for entregue ou retirado.');
      if (!podeAvaliar(ped, cfg)) throw erro(400, 'O prazo para avaliar este pedido acabou.');
      const nota = Math.round(+b.nota);
      if (!(nota >= 1 && nota <= 5)) throw erro(400, 'Escolha uma nota de 1 a 5.');
      const comentario = txt(b.comentario, 600, true);
      const nome = primeiroNome(ped.dados && ped.dados.cliente && ped.dados.cliente.nome);
      const l = await um('INSERT INTO avaliacoes (pedido_id, nota, comentario, nome, cliente_chave, estado) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (pedido_id) DO NOTHING RETURNING *',
        [ped.id, nota, comentario, nome, ped.cliente_chave, cfg.moderacao === 'manual' ? 'pendente' : 'publicada']);
      if (!l) throw erro(409, 'Este pedido já foi avaliado. Obrigado!');
      esquece();
      return json(res, 201, { ok: true, feita: { nota: l.nota, comentario: l.comentario, em: l.criado_em }, publicada: l.estado === 'publicada' });
    }

    if (p === '/api/ajustes/avaliacoes' && (m === 'GET' || m === 'PATCH')) {
      if (m === 'PATCH') {
        await exigeAdmin(req);
        const b = await lerCorpo(req, 4096);
        await gravaConfig('avaliacoes', config(Object.assign({}, await lerCfg(), b)));
        esquece();
      } else await exigeSessao(req);
      return json(res, 200, { config: await lerCfg() });
    }
    if (p === '/api/avaliacoes/gestao' && m === 'GET') { await exigeSessao(req); return jsonZ(req, res, 200, await gestao(url)); }
    // moderação e resposta: ocultar (motivo obrigatório), mostrar, aprovar, responder
    if ((mt = p.match(/^\/api\/avaliacoes\/(\d+)$/)) && m === 'PATCH') {
      const s = await exigeSessao(req);
      const b = await lerCorpo(req, 8192);
      const a = await um('SELECT * FROM avaliacoes WHERE id = $1', [+mt[1]]);
      if (!a) throw erro(404, 'avaliação não encontrada');
      let estado = a.estado, motivo = a.motivo, resposta = a.resposta, respondida = a.respondida_em, moderada = false;
      if (b.estado !== undefined) {
        if (!ESTADOS.includes(b.estado)) throw erro(400, 'estado inválido');
        if (b.estado === 'oculta') { motivo = txt(b.motivo, 200); if (!motivo) throw erro(400, 'Diga o motivo para ocultar a avaliação.'); }
        else motivo = '';
        if (b.estado !== estado) moderada = true;
        estado = b.estado;
      }
      if (b.resposta !== undefined) { resposta = txt(b.resposta, 600, true); respondida = resposta ? new Date().toISOString() : null; }
      const l = await um('UPDATE avaliacoes SET estado = $2, motivo = $3, resposta = $4, respondida_em = $5, moderada_por = CASE WHEN $6 THEN $7 ELSE moderada_por END, moderada_em = CASE WHEN $6 THEN now() ELSE moderada_em END WHERE id = $1 RETURNING *',
        [a.id, estado, motivo, resposta, respondida, moderada, s.nome]);
      esquece();
      return json(res, 200, { id: l.id, estado: l.estado, motivo: l.motivo, resposta: l.resposta, respondidaEm: l.respondida_em, moderadaPor: l.moderada_por, moderadaEm: l.moderada_em });
    }
    throw erro(404, 'rota não encontrada');
  }
  return { atende, rota, resumoPublico };
};
Object.assign(module.exports, { ESQUEMA, PADRAO });
