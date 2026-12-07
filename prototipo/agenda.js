'use strict';
/*
 * Pedido agendado (vale para todos os tipos de loja: pizzaria, hamburgueria e o que vier).
 *
 * O cliente escolhe "agora" ou um horário. Os horários saem do horário de funcionamento publicado no cardápio
 * (D.horarios: { dia, aberto, abre, fecha }, com fechamento depois da meia-noite) e da configuração da loja
 * (config "agenda", na gestão → Agenda):
 *   ligado          aceita pedido agendado
 *   comLojaFechada  com a loja fechada, o site ainda aceita pedido (só agendado)
 *   antecedenciaMin o horário escolhido fica pelo menos tantos minutos à frente de agora
 *   diasMax         até quantos dias à frente (0 = só hoje)
 *   intervaloMin    de quanto em quanto tempo há horário (15, 20, 30, 60)
 *   preparoMin      o pedido entra no quadro da cozinha tantos minutos antes do horário
 * O primeiro horário de cada dia é a abertura + um intervalo; o último, o fechamento.
 *
 * O servidor refaz a lista e só aceita um horário que esteja nela (com 15 min de folga na antecedência, para a página
 * aberta há um tempo). O pedido guarda agendadoPara e liberaEm (ISO); o dia do pedido (coluna dia) é o do horário
 * marcado, para as vendas caírem no dia da entrega. A gestão mostra os que ainda não foram liberados numa faixa
 * "Agendados" e solta no quadro, com o sino, quando chega a hora (src/gestao/extras.js).
 */
const FUSO = 'America/Sao_Paulo';
const ESQUEMA = `
    CREATE INDEX IF NOT EXISTS pedidos_agendados ON pedidos ((dados->>'agendadoPara')) WHERE dados ? 'agendadoPara';
`;
const PADRAO = { ligado: false, comLojaFechada: true, antecedenciaMin: 60, diasMax: 2, intervaloMin: 30, preparoMin: 40 };
const DIAS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const hm = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const doisDig = (n) => String(n).padStart(2, '0');
const fmtHora = (min) => doisDig(Math.floor((min % 1440) / 60)) + ':' + doisDig(min % 60);
const fmtPartes = new Intl.DateTimeFormat('en-US', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
// relógio de Brasília: data do calendário, minuto do dia e dia da semana
function local(t) {
  const p = Object.fromEntries(fmtPartes.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { data: p.year + '-' + p.month + '-' + p.day, min: (+p.hour) * 60 + (+p.minute), dia: DIAS[p.weekday] };
}
// data 'AAAA-MM-DD' + minutos (pode passar de 1440: madrugada do dia seguinte) no horário de Brasília → ms
function instante(data, min) {
  const base = Date.parse(data + 'T00:00:00Z') + min * 60e3;
  let t = base + 3 * 3600e3; // palpite: UTC-3; corrigido pelo fuso de verdade, se um dia mudar
  for (let i = 0; i < 2; i++) { const l = local(t); t -= Date.parse(l.data + 'T00:00:00Z') + l.min * 60e3 - base; }
  return t;
}
const somaDias = (data, n) => new Date(Date.parse(data + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const diaSemana = (data) => new Date(Date.parse(data + 'T12:00:00Z')).getUTCDay();

function config(c) {
  const n = Object.assign({}, PADRAO, c || {});
  return {
    ligado: n.ligado === true, comLojaFechada: n.comLojaFechada !== false,
    antecedenciaMin: Math.max(0, Math.min(24 * 60, Math.round(+n.antecedenciaMin) || 0)),
    diasMax: Math.max(0, Math.min(14, Math.round(+n.diasMax) || 0)),
    intervaloMin: [10, 15, 20, 30, 45, 60].includes(+n.intervaloMin) ? +n.intervaloMin : 30,
    preparoMin: Math.max(0, Math.min(240, Math.round(+n.preparoMin) || 0))
  };
}

// a loja está aberta agora? (a mesma regra do site: "forçar aberto/fechado" e o horário da semana)
function abertoAgora(D, t) {
  const c = (D && D.config) || {};
  if (c.statusManual === 'aberto') return true;
  if (c.statusManual === 'fechado') return false;
  const hs = (D && D.horarios) || [];
  const l = local(t);
  const hoje = hs.find((h) => h.dia === l.dia), ontem = hs.find((h) => h.dia === (l.dia + 6) % 7);
  if (ontem && ontem.aberto && hm(ontem.fecha) < hm(ontem.abre) && l.min < hm(ontem.fecha)) return true;
  if (hoje && hoje.aberto) { const a = hm(hoje.abre), f = hm(hoje.fecha); return f > a ? l.min >= a && l.min < f : l.min >= a; }
  return false;
}

// os horários que dá para escolher agora: [{ dia (data do expediente), v ('AAAA-MM-DDTHH:MM', data do calendário), hora, t }]
function horarios(D, cfg, agora) {
  const hs = (D && D.horarios) || [];
  const hoje = local(agora).data;
  const limite = agora + cfg.antecedenciaMin * 60e3;
  const fim = instante(somaDias(hoje, cfg.diasMax), 24 * 60 + 5 * 60); // até a madrugada do último dia
  const out = [];
  for (let d = -1; d <= cfg.diasMax; d++) {
    const data = somaDias(hoje, d);
    const h = hs.find((x) => x.dia === diaSemana(data));
    if (!h || !h.aberto) continue;
    const a = hm(h.abre);
    let f = hm(h.fecha);
    if (f <= a) f += 1440; // fecha depois da meia-noite
    for (let m = a + cfg.intervaloMin; m <= f; m += cfg.intervaloMin) {
      const t = instante(data, m);
      if (t < limite || t > fim) continue;
      const cal = m >= 1440 ? somaDias(data, 1) : data;
      out.push({ dia: data, v: cal + 'T' + fmtHora(m), hora: fmtHora(m), t });
    }
  }
  return out;
}

module.exports = function criaAgenda(X) {
  const { erro, json, lerCorpo, exigeSessao, exigeAdmin, lerConfig, gravaConfig, dadosSite, todos, um, linhaParaPedido, publica } = X;
  const lerCfg = async () => config(await lerConfig('agenda', {}));

  // o que o site mostra: os dias com os horários livres
  async function publico() {
    const cfg = await lerCfg();
    const D = dadosSite(), agora = Date.now();
    const aberto = abertoAgora(D, agora);
    if (!cfg.ligado) return { ligado: false, aberto };
    const dias = [];
    for (const s of horarios(D, cfg, agora)) {
      let g = dias.find((x) => x.data === s.dia);
      if (!g) { g = { data: s.dia, horas: [] }; dias.push(g); }
      g.horas.push({ h: s.hora, v: s.v });
    }
    return { ligado: true, aberto, comLojaFechada: cfg.comLojaFechada, antecedenciaMin: cfg.antecedenciaMin, hoje: local(agora).data, dias };
  }

  // POST /api/pedidos: confere o horário pedido (corpo.agendadoPara = 'AAAA-MM-DDTHH:MM', hora de Brasília)
  async function valida(v, corpo, interno) {
    delete v.agendadoPara; delete v.liberaEm;
    const pedido = corpo && corpo.agendadoPara;
    if (pedido === undefined || pedido === null || pedido === '') return v;
    const cfg = await lerCfg();
    if (!cfg.ligado) throw erro(400, 'Esta loja não está aceitando pedido agendado.');
    const m = String(pedido).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
    if (!m || +m[2] > 23 || +m[3] > 59) throw erro(400, 'Horário do agendamento inválido.');
    const t = instante(m[1], +m[2] * 60 + +m[3]);
    const agora = Date.now();
    if (!interno) {
      const D = dadosSite();
      if (!cfg.comLojaFechada && !abertoAgora(D, agora)) throw erro(400, 'Com a loja fechada não dá para agendar: volte quando abrirmos.');
      const livres = horarios(D, Object.assign({}, cfg, { antecedenciaMin: Math.max(0, cfg.antecedenciaMin - 15) }), agora);
      if (!livres.some((s) => s.t === t)) throw erro(400, 'Esse horário não está disponível para agendamento. Escolha outro.');
    } else if (t < agora - 5 * 60e3) throw erro(400, 'Horário do agendamento já passou.');
    v.agendadoPara = new Date(t).toISOString();
    v.liberaEm = new Date(t - cfg.preparoMin * 60e3).toISOString();
    return v;
  }

  const atende = (p) => p === '/api/agenda' || p.startsWith('/api/agenda/') || p === '/api/ajustes/agenda';
  async function rota(req, res, url) {
    const p = url.pathname, m = req.method;
    if (p === '/api/agenda' && m === 'GET') return json(res, 200, await publico());
    if (p === '/api/ajustes/agenda' && (m === 'GET' || m === 'PATCH')) {
      if (m === 'PATCH') {
        await exigeAdmin(req);
        const b = await lerCorpo(req, 4096);
        const atual = await lerCfg();
        const novo = config(Object.assign({}, atual, b));
        await gravaConfig('agenda', novo);
      } else await exigeSessao(req);
      return json(res, 200, { config: await lerCfg(), padrao: PADRAO });
    }
    // gestão: os agendados que ainda vão acontecer (e os do dia, para a página Agenda)
    if (p === '/api/agenda/pedidos' && m === 'GET') {
      await exigeSessao(req);
      const desde = new Date(Date.now() - 12 * 3600e3).toISOString();
      const l = await todos("SELECT * FROM pedidos WHERE dados ? 'agendadoPara' AND dados->>'agendadoPara' >= $1 AND NOT demo ORDER BY dados->>'agendadoPara', id LIMIT 500", [desde]);
      return json(res, 200, { pedidos: l.map(linhaParaPedido) });
    }
    // gestão: soltar um agendado no quadro antes da hora
    const mt = p.match(/^\/api\/agenda\/pedidos\/(\d+)\/liberar$/);
    if (mt && m === 'POST') {
      await exigeSessao(req);
      const l = await um("UPDATE pedidos SET dados = jsonb_set(dados, '{liberaEm}', to_jsonb($2::text)), atualizado_em = now() WHERE id = $1 AND dados ? 'agendadoPara' RETURNING *", [+mt[1], new Date().toISOString()]);
      if (!l) throw erro(404, 'pedido agendado não encontrado');
      publica(l.id, 'atualizado');
      return json(res, 200, linhaParaPedido(l));
    }
    throw erro(404, 'rota não encontrada');
  }
  return { atende, rota, valida, publico, lerCfg };
};
Object.assign(module.exports, { ESQUEMA, PADRAO, horarios, abertoAgora, instante, local, config });
