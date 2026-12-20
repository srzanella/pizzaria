'use strict';
/*
 * Acerto dos entregadores: quanto pagar a cada entregador no período, com km rodado, bairros atendidos e tempos.
 *
 *  - Entra toda entrega concluída do período (dia operacional do pedido), com o entregador escolhido no pedido:
 *    o cadastrado (entregador_id, app) ou só o nome digitado. Sem entregador, a entrega aparece num alerta e não soma.
 *  - Km estimado = km de rota da loja até o cliente (o mesmo da taxa), ida e volta. Pedido sem km usa o km da região
 *    (bairro da lista de entrega); sem nenhum dos dois, fica fora do km e aparece no alerta.
 *  - Km GPS = soma das jornadas do app do entregador que começaram no período (só quem usa o app com jornada aberta).
 *  - Regra de pagamento por loja (config "acertoEntregadores", editada só pelo administrador):
 *      taxa  → repassa a taxa de entrega cobrada; com frete grátis (taxa zero) paga a taxa da faixa de km ou nada
 *      fixo  → valor fixo por entrega
 *      km    → valor por km estimado (ida e volta), com mínimo por entrega
 *    e, em qualquer modo, uma diária opcional por dia com pelo menos uma entrega.
 *  - O cálculo (calcula) é puro: recebe as linhas e devolve tudo pronto; testes/acerto-calculo.js testa sem banco.
 */
const FUSO = 'America/Sao_Paulo';
const CORTE_HORAS = 5; // como o fechamento: o que começa até as 5h conta no dia anterior

const REGRA_PADRAO = { modo: 'taxa', freteGratis: 'faixa', valorEntrega: 0, valorKm: 0, minimo: 0, diaria: 0 };
const MODOS = ['taxa', 'fixo', 'km'];
const din = (v) => Math.round((+v || 0) * 100) / 100;
const km1 = (v) => Math.round((+v || 0) * 10) / 10;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
const limpo = (s, max) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);

// valor em reais vindo da tela: aceita "5,50"; negativo, absurdo ou inválido vira 0
function valorRegra(v, max) {
  const n = typeof v === 'string' ? +v.replace(/\./g, (m, i, s) => (s.includes(',') ? '' : m)).replace(',', '.') : +v;
  return Number.isFinite(n) && n > 0 ? Math.min(din(n), max) : 0;
}
function regraValida(b, atual) {
  const a = Object.assign({}, REGRA_PADRAO, atual || {});
  const r = {
    modo: MODOS.includes(b && b.modo) ? b.modo : a.modo,
    freteGratis: b && (b.freteGratis === 'faixa' || b.freteGratis === 'zero') ? b.freteGratis : a.freteGratis,
    valorEntrega: b && b.valorEntrega !== undefined ? valorRegra(b.valorEntrega, 1000) : a.valorEntrega,
    valorKm: b && b.valorKm !== undefined ? valorRegra(b.valorKm, 100) : a.valorKm,
    minimo: b && b.minimo !== undefined ? valorRegra(b.minimo, 1000) : a.minimo,
    diaria: b && b.diaria !== undefined ? valorRegra(b.diaria, 5000) : a.diaria
  };
  return r;
}
// a regra em uma frase, para o topo do relatório e a impressão
function descreveRegra(r) {
  const brl = (v) => 'R$ ' + din(v).toFixed(2).replace('.', ',');
  let t = r.modo === 'fixo' ? brl(r.valorEntrega) + ' por entrega'
    : r.modo === 'km' ? brl(r.valorKm) + ' por km rodado (ida e volta)' + (r.minimo ? ', mínimo de ' + brl(r.minimo) + ' por entrega' : '')
      : 'a taxa de entrega cobrada do cliente' + (r.freteGratis === 'faixa' ? '; no frete grátis, a taxa da faixa de km' : '; frete grátis não paga');
  if (r.diaria) t += ' + diária de ' + brl(r.diaria) + ' por dia com entrega';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function taxaDaFaixa(faixas, km) {
  if (km == null || !Array.isArray(faixas) || !faixas.length) return null;
  const f = faixas.slice().filter((x) => x && Number.isFinite(+x.ateKm)).sort((a, b) => a.ateKm - b.ateKm);
  const x = f.find((y) => km <= +y.ateKm) || f[f.length - 1]; // além da última faixa (entrega aceita à mão): a maior
  return x ? din(x.taxa) : null;
}
const ultimo = (hist, st) => { const h = (hist || []).filter((x) => x && x.status === st).pop(); return h ? Date.parse(h.em) : NaN; };
const media = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);

/* ---------------- o cálculo ----------------
   pedidos: [{ id, codigo, dia, criado_em, total, entregador_id, demo, dados }]
   nomes: { [entregadorId]: nome atual }   jornadas: [{ entregador_id, inicio, fim, km }]
   regra, faixas (taxa por km) e bairros ({ nome, km }) da entrega da loja */
function calcula({ pedidos, nomes, jornadas, regra, faixas, bairros }) {
  regra = regraValida({}, regra);
  const kmBairro = new Map((bairros || []).filter((b) => b && b.nome && Number.isFinite(+b.km)).map((b) => [semAcento(b.nome), +b.km]));
  const ents = new Map(), porBairro = new Map(), entregas = [];
  const alertas = { semEntregador: 0, semEntregadorValor: 0, semKm: 0, kmPorBairro: 0, demo: 0 };
  const novo = (chave, id, nome) => ({ chave, id, nome, entregas: 0, dias: new Set(), kmRota: 0, kmEstimado: 0, semKm: 0, kmGps: 0, minutosJornada: 0, jornadas: 0,
    taxas: 0, freteGratis: 0, porEntregas: 0, diarias: 0, repasse: 0, vendas: 0, rua: [], total: [], bairros: new Map() });
  const entDe = (id, nomeDig) => {
    const chave = id != null ? 'id:' + id : 'nome:' + semAcento(nomeDig);
    if (!ents.has(chave)) ents.set(chave, novo(chave, id != null ? +id : null, id != null ? nomes[id] || limpo(nomeDig, 60) || 'Entregador ' + id : limpo(nomeDig, 60)));
    return ents.get(chave);
  };

  for (const p of pedidos) {
    const d = p.dados || {};
    const end = d.endereco || {};
    const bairro = limpo(end.bairro, 100), cidade = limpo(String(end.cidade || '').split('/')[0], 80);
    let kmRota = d.km != null && Number.isFinite(+d.km) && +d.km >= 0 ? +d.km : null, kmOrigem = kmRota != null ? 'rota' : '';
    if (kmRota == null && bairro && kmBairro.has(semAcento(bairro))) { kmRota = kmBairro.get(semAcento(bairro)); kmOrigem = 'bairro'; }
    const kmEst = kmRota != null ? km1(kmRota * 2) : null;
    const taxa = din(d.taxa);
    const faixa = taxaDaFaixa(faixas, kmRota);
    let repasse;
    if (regra.modo === 'fixo') repasse = regra.valorEntrega;
    else if (regra.modo === 'km') repasse = Math.max(regra.minimo, kmEst != null ? kmEst * regra.valorKm : 0);
    else repasse = taxa > 0 ? taxa : regra.freteGratis === 'faixa' ? faixa || 0 : 0;
    repasse = din(repasse);
    const t0 = Date.parse(p.criado_em), saiu = ultimo(d.historico, 'saiu'), fim = ultimo(d.historico, 'concluido');
    const rua = Number.isFinite(saiu) && Number.isFinite(fim) && fim > saiu && fim - saiu < 5 * 3600e3 ? (fim - saiu) / 60000 : null;
    const total = Number.isFinite(t0) && Number.isFinite(fim) && fim > t0 && fim - t0 < 8 * 3600e3 ? (fim - t0) / 60000 : null;
    const nomeDig = limpo(d.entregador, 60);
    const temEnt = p.entregador_id != null || !!nomeDig;
    if (p.demo) alertas.demo++;
    const linha = { id: +p.id, codigo: p.codigo, dia: String(p.dia).slice(0, 10), em: p.criado_em, bairro, cidade, kmRota: kmRota == null ? null : km1(kmRota), kmOrigem, kmEstimado: kmEst,
      taxa, freteGratis: taxa === 0, taxaFaixa: faixa, repasse: temEnt ? repasse : 0, total: din(p.total), rua: rua == null ? null : Math.round(rua), tempo: total == null ? null : Math.round(total), entregador: null, demo: !!p.demo };
    if (!temEnt) { alertas.semEntregador++; alertas.semEntregadorValor = din(alertas.semEntregadorValor + repasse); entregas.push(linha); continue; }
    const e = entDe(p.entregador_id, nomeDig);
    linha.entregador = e.chave;
    entregas.push(linha);
    e.entregas++; e.dias.add(linha.dia); e.taxas += taxa; e.porEntregas += repasse; e.vendas += +p.total || 0;
    if (taxa === 0) e.freteGratis++;
    if (kmRota != null) { e.kmRota += kmRota; e.kmEstimado += kmEst; if (kmOrigem === 'bairro') alertas.kmPorBairro++; } else { e.semKm++; alertas.semKm++; }
    if (rua != null) e.rua.push(rua);
    if (total != null) e.total.push(total);
    const kb = semAcento(bairro) || '(sem bairro)';
    e.bairros.set(kb, { nome: bairro || 'Sem bairro', n: ((e.bairros.get(kb) || {}).n || 0) + 1 });
    const b = porBairro.get(kb) || { nome: bairro || 'Sem bairro', cidades: new Map(), entregas: 0, km: [], repasse: 0, taxas: 0, rua: [], ents: new Set() };
    b.entregas++; b.repasse += repasse; b.taxas += taxa; b.ents.add(e.chave);
    if (kmRota != null) b.km.push(kmRota);
    if (rua != null) b.rua.push(rua);
    if (cidade) b.cidades.set(cidade, (b.cidades.get(cidade) || 0) + 1);
    porBairro.set(kb, b);
  }
  // jornadas do app: km GPS e horas na rua (entra também quem rodou sem entrega concluída no período)
  for (const j of jornadas || []) {
    const e = entDe(j.entregador_id, nomes[j.entregador_id] || '');
    e.kmGps += +j.km || 0; e.jornadas++;
    const ini = Date.parse(j.inicio), fim = j.fim ? Date.parse(j.fim) : Date.now();
    if (Number.isFinite(ini) && fim > ini) e.minutosJornada += Math.min(fim - ini, 16 * 3600e3) / 60000;
  }
  const lista = Array.from(ents.values()).map((e) => {
    const diarias = din(regra.diaria * e.dias.size);
    const horas = e.minutosJornada / 60;
    return {
      chave: e.chave, id: e.id, nome: e.nome, entregas: e.entregas, dias: e.dias.size,
      kmRota: km1(e.kmRota), kmEstimado: km1(e.kmEstimado), semKm: e.semKm, kmGps: e.jornadas ? km1(e.kmGps) : null, jornadas: e.jornadas, horasJornada: e.jornadas ? Math.round(horas * 10) / 10 : null,
      entregasPorHora: e.jornadas && horas >= 0.25 ? Math.round((e.entregas / horas) * 10) / 10 : null,
      taxas: din(e.taxas), freteGratis: e.freteGratis, porEntregas: din(e.porEntregas), diarias, repasse: din(e.porEntregas + diarias),
      vendas: din(e.vendas), ticket: e.entregas ? din(e.vendas / e.entregas) : null,
      minutosRua: e.rua.length ? Math.round(media(e.rua)) : null, minutosAteEntregar: e.total.length ? Math.round(media(e.total)) : null,
      kmMedio: e.entregas - e.semKm > 0 ? km1(e.kmRota / (e.entregas - e.semKm)) : null,
      bairros: Array.from(e.bairros.values()).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome, 'pt')).map((x) => ({ nome: x.nome, entregas: x.n }))
    };
  }).sort((a, b) => b.repasse - a.repasse || b.entregas - a.entregas || a.nome.localeCompare(b.nome, 'pt'));
  const bairrosL = Array.from(porBairro.values()).map((b) => ({
    nome: b.nome, cidade: Array.from(b.cidades).sort((x, y) => y[1] - x[1]).map((x) => x[0])[0] || '', entregas: b.entregas,
    kmMedio: b.km.length ? km1(media(b.km)) : null, repasse: din(b.repasse), taxas: din(b.taxas), minutosRua: b.rua.length ? Math.round(media(b.rua)) : null, entregadores: b.ents.size
  })).sort((a, b) => b.entregas - a.entregas || a.nome.localeCompare(b.nome, 'pt'));
  const soma = (k) => lista.reduce((s, e) => s + (e[k] || 0), 0);
  const ruas = entregas.filter((x) => x.entregador && x.rua != null).map((x) => x.rua);
  const comEnt = entregas.filter((x) => x.entregador);
  const totais = {
    entregadores: lista.filter((e) => e.entregas).length, entregas: soma('entregas'), kmEstimado: km1(soma('kmEstimado')),
    kmGps: lista.some((e) => e.kmGps != null) ? km1(soma('kmGps')) : null, taxas: din(soma('taxas')), freteGratis: soma('freteGratis'),
    porEntregas: din(soma('porEntregas')), diarias: din(soma('diarias')), repasse: din(soma('repasse')), vendas: din(soma('vendas')),
    ticket: comEnt.length ? din(soma('vendas') / comEnt.length) : null, minutosRua: ruas.length ? Math.round(media(ruas)) : null,
    bairros: bairrosL.length
  };
  entregas.sort((a, b) => String(a.em).localeCompare(String(b.em)) || a.id - b.id);
  return { regra, regraTexto: descreveRegra(regra), totais, entregadores: lista, bairros: bairrosL, entregas, alertas };
}

module.exports = function acerto(ctx) {
  const { todos, erro, jsonZ, json, lerCorpo, exigeSessao, exigeAdmin, lerConfig, gravaConfig, dadosSite, diaOperacional } = ctx;
  const regraAtual = async () => regraValida({}, await lerConfig('acertoEntregadores', null));
  async function relatorio(de, ate) {
    const [pedidos, entregadores, jornadas, regra] = await Promise.all([
      todos("SELECT id, codigo, dia, criado_em, total, entregador_id, demo, dados FROM pedidos WHERE modo = 'entrega' AND status = 'concluido' AND dia BETWEEN $1 AND $2 ORDER BY criado_em, id", [de, ate]),
      todos('SELECT id, nome, ativo FROM entregadores ORDER BY nome'),
      todos(`SELECT entregador_id, inicio, fim, km FROM jornadas
        WHERE ((inicio AT TIME ZONE '${FUSO}') - interval '${CORTE_HORAS} hours')::date BETWEEN $1 AND $2`, [de, ate]),
      regraAtual()
    ]);
    const nomes = {};
    entregadores.forEach((e) => { nomes[e.id] = e.nome; });
    const entrega = dadosSite().entrega || {};
    return Object.assign({ de, ate, hoje: diaOperacional() }, calcula({ pedidos, nomes, jornadas, regra, faixas: entrega.faixas || [], bairros: entrega.bairros || [] }));
  }
  const dataOk = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') && !isNaN(Date.parse(v)) ? v : null);
  async function rota(req, res, url) {
    const p = url.pathname, m = req.method;
    if (p === '/api/acerto' && m === 'GET') {
      await exigeSessao(req);
      const de = dataOk(url.searchParams.get('de')) || diaOperacional(), ate = dataOk(url.searchParams.get('ate')) || de;
      if (ate < de || (Date.parse(ate) - Date.parse(de)) / 864e5 > 400) throw erro(400, 'período inválido (máximo de 400 dias)');
      return jsonZ(req, res, 200, await relatorio(de, ate));
    }
    if (p === '/api/acerto/regra' && (m === 'GET' || m === 'PUT')) {
      if (m === 'PUT') {
        await exigeAdmin(req);
        const b = await lerCorpo(req, 2048);
        if (b.modo !== undefined && !MODOS.includes(b.modo)) throw erro(400, 'forma de pagamento inválida');
        const r = regraValida(b, await regraAtual());
        if (r.modo === 'fixo' && !r.valorEntrega) throw erro(400, 'Informe o valor por entrega.');
        if (r.modo === 'km' && !r.valorKm) throw erro(400, 'Informe o valor por km.');
        await gravaConfig('acertoEntregadores', r);
      } else await exigeSessao(req);
      const r = await regraAtual();
      return json(res, 200, { regra: r, texto: descreveRegra(r) });
    }
    throw erro(404, 'rota não encontrada');
  }
  return { rota, relatorio };
};
Object.assign(module.exports, { calcula, regraValida, descreveRegra, taxaDaFaixa, REGRA_PADRAO });
