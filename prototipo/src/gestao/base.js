/* Gestão da Pizzaria Pereira — base: utilidades, API, estado, períodos e todos os cálculos das análises.
   (Este arquivo, graficos.js e paginas.js são juntados pelo build.js dentro de uma única função.) */
const D = JSON.parse(document.getElementById('pp-data').textContent);
const LOGOS = JSON.parse(document.getElementById('pp-logos').textContent);
// a empresa (SaaS): { id, slug, nome, tipo: 'pizzaria' | 'hamburgueria', produto, legado }, posta pelo servidor
const EMPRESA = (() => { try { return JSON.parse(document.getElementById('pp-empresa').textContent); } catch (e) { return { tipo: 'pizzaria', legado: true }; } })();
const ehLanches = () => EMPRESA.tipo === 'hamburgueria' || D.tipo === 'hamburgueria';
const ehRestaurante = () => EMPRESA.tipo === 'restaurante' || D.tipo === 'restaurante'; // restaurante: produtos com grupos de opções (cardapio-restaurante.js)
// A gestão tem o visual próprio, igual para todas as empresas: o servidor não manda o CSS do template do site para ela
// (loja.js, comCardapio com semTema). Se algum caminho ainda mandar, ele sai aqui, senão um template escuro deixava o
// topo ilegível e as gavetas claras sobre cartões escuros.
(() => { const t = document.getElementById('pp-tema'); if (!t) return; let f = t.previousElementSibling; while (f && (f.tagName === 'NOSCRIPT' || (f.tagName === 'LINK' && /fonts\.googleapis/.test(f.href)))) { const a = f.previousElementSibling; f.remove(); f = a; } t.remove(); })();
// modo TV aberto direto (a TV da cozinha abre já em #/tv): a tela fica escura desde o "Carregando", sem clarão
if (/^#\/tv(\/|$)/.test(location.hash)) document.documentElement.classList.add('tv-carregando');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 0) => (Number.isFinite(v) ? v : 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const brl = (v) => (Number.isFinite(v) ? v : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const brl0 = (v) => 'R$ ' + num(Math.round(v || 0));
const brlCurto = (v) => (Math.abs(v) >= 1e6 ? 'R$ ' + num(v / 1e6, 1) + ' mi' : Math.abs(v) >= 1e4 ? 'R$ ' + num(v / 1e3, 1) + ' mil' : brl0(v));
const pct = (v, d = 0) => num((v || 0) * 100, d) + '%';
const minTxt = (m) => (m == null || !Number.isFinite(m) ? '—' : m < 60 ? Math.round(m) + ' min' : Math.floor(m / 60) + 'h' + String(Math.round(m % 60)).padStart(2, '0'));
const DIAS_SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DIAS_C = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const somaDias = (dia, n) => { const d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const difDias = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
const dowDe = (dia) => new Date(dia + 'T12:00:00Z').getUTCDay();
const dataBR = (dia) => { if (!dia) return ''; const [a, m, d] = dia.split('-'); return d + '/' + m + '/' + a; };
const dataCurta = (dia) => { if (!dia) return ''; const [, m, d] = dia.split('-'); return +d + ' ' + MESES[+m - 1]; };
// horário de Brasília sem horário de verão (desde 2019): UTC−3 fixo
const horaSP = (iso) => (new Date(iso).getUTCHours() + 21) % 24;
const hhmm = (iso) => { const d = new Date(Date.parse(iso) - 3 * 3600e3); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
const minutosDesde = (iso) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
const tempoRel = (m) => (m < 1 ? 'agora' : m < 60 ? 'há ' + m + ' min' : 'há ' + Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'));
const diasRel = (n) => (n <= 0 ? 'hoje' : n === 1 ? 'ontem' : n < 30 ? 'há ' + n + ' dias' : n < 60 ? 'há 1 mês' : 'há ' + Math.floor(n / 30) + ' meses');
const primeiroNome = (n) => String(n || '').trim().split(/\s+/)[0] || 'Cliente';
const iniciais = (n) => String(n || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const NOME_STATUS = { novo: 'Novo', preparo: 'Em preparo', forno: ehRestaurante() ? 'Finalizando' : 'No forno', saiu: 'Saiu para entrega', pronto: 'Pronto p/ retirar', concluido: 'Concluído', cancelado: 'Cancelado' };
const NOME_PAG = { pix: 'Pix', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro', vale: 'Vale-refeição', outro: 'Outro' };
// mesa, tablet e garçom: pedidos do salão (módulo Salão, salao.js no servidor)
const NOME_CANAL = { site: 'Site', whatsapp: 'WhatsApp', telefone: 'Telefone', balcao: 'Balcão', mesa: 'QR da mesa', tablet: 'Tablet', garcom: 'Garçom' };
const ORDEM_CANAL = ['site', 'whatsapp', 'telefone', 'balcao'];
const ORDEM_PAG = ['pix', 'credito', 'debito', 'dinheiro'];
const SABOR = new Map((D.sabores || []).map((s) => [s.id, s]));
const nomeSabor = (id) => (SABOR.get(id) || { nome: id }).nome;
const BORDA = new Map((D.bordas || []).map((b) => [b.id, b]));

const pref = {
  get(k, d) { try { const v = localStorage.getItem('pp-gestao-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('pp-gestao-' + k, JSON.stringify(v)); } catch (e) { /* sem storage */ } }
};
async function api(met, url, corpo) {
  const r = await fetch(url, { method: met, credentials: 'same-origin', cache: 'no-store', headers: corpo ? { 'Content-Type': 'application/json' } : {}, body: corpo ? JSON.stringify(corpo) : undefined });
  let j = null;
  try { j = await r.json(); } catch (e) { /* sem corpo */ }
  if (!r.ok) { const e = new Error((j && j.erro) || 'Falha de conexão (' + r.status + ')'); e.status = r.status; e.dados = j; throw e; }
  return j;
}

/* ---------------- estado ---------------- */
const E = {
  usuario: null, hoje: null, demo: 0, metaDiaria: 0, lojaGeo: null,
  modulos: { salao: false, rodizio: false, limiteMesas: null }, // adicionais ligados pelo portal (vêm de /api/eu)
  rota: 'aovivo', param: '',
  periodo: pref.get('periodo', '30d'), custom: pref.get('custom', null),
  analise: new Map(),          // "de|ate" → resposta da API
  clientes: null,              // lista agregada
  vivo: new Map(), vivoCarregado: false, aoVivo: false, fonte: null, recentes: new Map(), naoVistos: 0, // recentes: id → quando chegou (ms)
  som: pref.get('som', true), notif: pref.get('notif', false)
};

/* ---------------- períodos ---------------- */
const PERIODOS = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7d', 'Últimos 7 dias'], ['30d', 'Últimos 30 dias'], ['90d', 'Últimos 90 dias'], ['mes', 'Este mês'], ['mesant', 'Mês passado'], ['custom', 'Personalizado']];
function intervalo(id) {
  const h = E.hoje;
  let de, ate, rot;
  if (id === 'hoje') { de = ate = h; rot = 'Hoje'; }
  else if (id === 'ontem') { de = ate = somaDias(h, -1); rot = 'Ontem'; }
  else if (id === '7d') { de = somaDias(h, -6); ate = h; rot = 'Últimos 7 dias'; }
  else if (id === '90d') { de = somaDias(h, -89); ate = h; rot = 'Últimos 90 dias'; }
  else if (id === 'mes') { de = h.slice(0, 8) + '01'; ate = h; rot = 'Este mês'; }
  else if (id === 'mesant') { const ini = somaDias(h.slice(0, 8) + '01', -1).slice(0, 8) + '01'; de = ini; ate = somaDias(h.slice(0, 8) + '01', -1); rot = 'Mês passado'; }
  else if (id === 'custom' && E.custom && E.custom.de && E.custom.ate) { de = E.custom.de; ate = E.custom.ate; rot = dataCurta(de) + ' a ' + dataCurta(ate); }
  else { de = somaDias(h, -29); ate = h; rot = 'Últimos 30 dias'; }
  if (ate > h) ate = h;
  if (de > ate) de = ate;
  const n = difDias(de, ate) + 1;
  const antAte = somaDias(de, -1), antDe = somaDias(de, -n);
  // comparação dia a dia: mesmo dia da semana, tantas semanas antes quantas cobrem o período
  const semanas = Math.max(1, Math.ceil(n / 7));
  const desde = [antDe, somaDias(de, -7 * semanas)].sort()[0];
  return { id, de, ate, n, rotulo: rot, ant: { de: antDe, ate: antAte }, semanas, desde };
}
async function carregaAnalise(per, forcar) {
  const chave = per.desde + '|' + per.ate;
  if (!forcar && E.analise.has(chave)) return E.analise.get(chave);
  const j = await api('GET', '/api/analise?de=' + per.desde + '&ate=' + per.ate);
  E.analise.set(chave, j);
  if (j.lojaGeo) E.lojaGeo = j.lojaGeo;
  E.metaDiaria = j.metaDiaria || 0;
  return j;
}
const invalidaAnalises = () => { for (const k of E.analise.keys()) if (k.endsWith('|' + E.hoje)) E.analise.delete(k); };

/* ---------------- cálculos ---------------- */
const tempoAte = (p, sts) => { const h = (p.h || []).find((x) => sts.includes(x[0])); return h ? h[1] : null; };
const media = (vs) => { const v = vs.filter((x) => x != null && Number.isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const mediana = (vs) => { const v = vs.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b); return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
const faixaDe = (km, faixas) => { if (km == null) return null; const f = faixas.find((x) => km <= x.ateKm); return f ? f.ateKm : 'fora'; };
function soma(mapa, chave, campos) { let g = mapa.get(chave); if (!g) { g = {}; mapa.set(chave, g); } for (const k in campos) g[k] = (g[k] || 0) + campos[k]; return g; }

// vendas e pedidos por dia em todo o intervalo carregado (para comparar com semanas anteriores)
function porDiaGeral(rows) { const m = new Map(); for (const p of rows) if (p.s !== 'cancelado') soma(m, p.d, { qtd: 1, valor: p.tot }); return m; }
const rotuloSemanas = (s) => 'Mesmo dia da semana, ' + s + ' semana' + (s > 1 ? 's' : '') + ' antes';
/** Tudo que as páginas de análise mostram, numa passada só. */
function calcula(rows, faixas) {
  faixas = (faixas || []).slice().sort((a, b) => a.ateKm - b.ateKm);
  const R = {
    total: rows.length, pedidos: 0, vendas: 0, cancelados: 0, descontos: 0, taxas: 0, entregas: 0, retiradas: 0,
    clientes: new Set(), novos: 0, porDia: new Map(), porHora: Array.from({ length: 24 }, () => ({ qtd: 0, valor: 0 })),
    heat: Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ qtd: 0, valor: 0 }))),
    porCanal: new Map(), porPag: new Map(), porModo: new Map(), porCidade: new Map(), porBairro: new Map(), porFaixa: new Map(),
    sabores: new Map(), pares: new Map(), tamanhos: new Map(), bordas: new Map(), bebidas: new Map(), meias: 0, pizzas: 0, comBorda: 0, comBebida: 0,
    lanches: new Map(), combos: new Map(), qtdLanches: 0, qtdCombos: 0, comCombo: 0, comAcomp: 0, // hamburgueria
    entregadores: new Map(), motivos: new Map(), tempos: { confirma: [], saida: [], entrega: [], rota: [], retirada: [] }, porHoraTempo: Array.from({ length: 24 }, () => []),
    porCliente: new Map()
  };
  const bebidaNomes = new Set((D.adicionais || []).concat(D.itens || []).filter((a) => a.tipo === 'bebida').map((a) => a.nome)); // pizzaria: adicionais; hamburgueria: itens
  // hamburgueria: a linha de análise só traz o nome do item; o cardápio diz se é lanche, combo ou bebida/acompanhamento
  // (nome que não está no cardápio de hoje, numa hamburgueria, é um lanche que mudou de nome)
  // restaurante: as sugestões (bebidas, sobremesas) contam como itens e os produtos das categorias de destaque como combos
  const REST = ehRestaurante(), catDestaque = new Set((D.categorias || []).filter((c) => c && c.destaque).map((c) => c.id));
  const LANCHES = ehLanches() || REST, nomesItem = new Set((REST ? (D.produtos || []).filter((x) => x.sugestao) : D.itens || []).map((x) => x.nome)), nomesCombo = new Set((REST ? (D.produtos || []).filter((x) => catDestaque.has(x.cat)) : D.combos || []).map((x) => x.nome));
  for (const p of rows) {
    if (p.s === 'cancelado') { R.cancelados++; soma(R.motivos, p.mo || 'sem motivo', { qtd: 1, valor: p.tot }); continue; }
    R.pedidos++; R.vendas += p.tot; R.descontos += p.des || 0; R.taxas += p.tx || 0;
    R.clientes.add(p.cl); if (p.nv) R.novos++;
    soma(R.porCliente, p.cl, { qtd: 1, valor: p.tot });
    soma(R.porDia, p.d, { qtd: 1, valor: p.tot });
    const hr = horaSP(p.t);
    R.porHora[hr].qtd++; R.porHora[hr].valor += p.tot;
    const dw = dowDe(p.d);
    R.heat[dw][hr].qtd++; R.heat[dw][hr].valor += p.tot;
    soma(R.porCanal, p.ca, { qtd: 1, valor: p.tot });
    soma(R.porPag, p.pg || 'outro', { qtd: 1, valor: p.tot });
    soma(R.porModo, p.m, { qtd: 1, valor: p.tot });
    if (p.m === 'entrega') {
      R.entregas++;
      soma(R.porCidade, p.ci || 'Sem cidade', { qtd: 1, valor: p.tot });
      const kb = (p.ba || 'Sem bairro') + '|' + (p.ci || '');
      const g = soma(R.porBairro, kb, { qtd: 1, valor: p.tot, km: p.km || 0, kmN: p.km != null ? 1 : 0 });
      if (p.g) { g.lat = (g.lat || 0) + p.g[0]; g.lng = (g.lng || 0) + p.g[1]; g.geoN = (g.geoN || 0) + 1; }
      const te = tempoAte(p, ['concluido']);
      if (te != null) { g.tempo = (g.tempo || 0) + te; g.tempoN = (g.tempoN || 0) + 1; }
      const fx = faixaDe(p.km, faixas);
      if (fx != null) { const gf = soma(R.porFaixa, fx, { qtd: 1, valor: p.tot, taxa: p.tx || 0 }); if (te != null) { gf.tempo = (gf.tempo || 0) + te; gf.tempoN = (gf.tempoN || 0) + 1; } }
    } else R.retiradas++;
    // itens
    let temBebida = false, temCombo = false, temAcomp = false;
    for (const it of p.it || []) {
      const [ehPizza, qtd, valor, tam, sabs, borda, nome] = it;
      if (ehPizza) {
        R.pizzas += qtd;
        soma(R.tamanhos, tam || 'grande', { qtd });
        const lista = sabs ? sabs.split('+') : [];
        if (lista.length > 1) { R.meias += qtd; const par = lista.map(nomeSabor).sort().join(' + '); soma(R.pares, par, { qtd }); }
        lista.forEach((s) => soma(R.sabores, nomeSabor(s), { qtd: qtd / lista.length, valor: valor / lista.length }));
        if (borda && borda !== 'sem') { R.comBorda += qtd; soma(R.bordas, (BORDA.get(borda) || { nome: borda }).nome, { qtd }); }
      } else if (LANCHES && nomesCombo.has(nome)) {
        R.qtdCombos += qtd; temCombo = true; soma(R.combos, nome, { qtd, valor });
      } else if (LANCHES && !nomesItem.has(nome)) {
        R.qtdLanches += qtd; soma(R.lanches, nome, { qtd, valor });
      } else {
        soma(R.bebidas, nome, { qtd, valor, bebida: bebidaNomes.has(nome) ? 1 : 0 });
        if (bebidaNomes.has(nome)) temBebida = true; else temAcomp = true;
      }
    }
    if (temBebida) R.comBebida++;
    if (temCombo) R.comCombo++;
    if (temAcomp) R.comAcomp++;
    // tempos
    if (p.s === 'concluido') {
      const conf = tempoAte(p, ['preparo']);
      if (conf != null && p.ca === 'site') R.tempos.confirma.push(conf);
      const sai = tempoAte(p, ['saiu', 'pronto']);
      if (sai != null) R.tempos.saida.push(sai);
      const fim = tempoAte(p, ['concluido']);
      if (p.m === 'entrega' && fim != null) {
        R.tempos.entrega.push(fim);
        R.porHoraTempo[hr].push(fim);
        const saiu = tempoAte(p, ['saiu']);
        if (saiu != null) R.tempos.rota.push(fim - saiu);
        if (p.en) soma(R.entregadores, p.en, { qtd: 1, valor: p.tot, km: p.km || 0, rota: saiu != null ? fim - saiu : 0, rotaN: saiu != null ? 1 : 0, total: fim });
      } else if (fim != null) R.tempos.retirada.push(fim);
    }
  }
  R.ticket = R.pedidos ? R.vendas / R.pedidos : 0;
  R.nClientes = R.clientes.size;
  R.voltaram = Math.max(0, R.nClientes - R.novos);
  R.taxaCancel = R.total ? R.cancelados / R.total : 0;
  R.tempoEntrega = media(R.tempos.entrega);
  R.tempoMediana = mediana(R.tempos.entrega);
  R.noPrazo = R.tempos.entrega.length ? R.tempos.entrega.filter((t) => t <= 60).length / R.tempos.entrega.length : null;
  return R;
}
const diasDoPeriodo = (de, ate) => { const l = []; for (let d = de; d <= ate; d = somaDias(d, 1)) l.push(d); return l; };
function aberto(dia) { const h = (D.horarios || []).find((x) => x.dia === dowDe(dia)); return !h || h.aberto !== false; }

/* ---------------- clientes: 9box (valor × recência) ----------------
   Valor: o gasto do cliente nos terços da base da loja (alto pede também 2 pedidos ou mais).
   Recência: há quantos dias ele não pede, comparado ao ritmo DELE (intervalo médio entre os pedidos; com um pedido só,
   o ritmo típico da loja), entre 7 e 60 dias: em dia até 1,5 ritmo, esfriando até 3, sumido depois disso.
   O segmento de cada cliente é o quadro ("alto-esfriando"...); o Marketing (marketing.js) diz o que fazer com cada um. */
function segmentaClientes(lista, hoje) {
  const comPedido = lista.filter((c) => c.pedidos > 0);
  for (const c of lista) {
    c.semPedir = c.ultimo ? difDias(c.ultimo, hoje) : null;
    c.desde = c.primeiro ? difDias(c.primeiro, hoje) : null;
    c.ticket = c.pedidos ? c.gasto / c.pedidos : 0;
    c.freq = c.pedidos > 1 && c.primeiro && c.ultimo ? difDias(c.primeiro, c.ultimo) / (c.pedidos - 1) : null;
  }
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const ritmoLoja = lim(mediana(comPedido.filter((c) => c.freq != null && c.freq > 0).map((c) => c.freq)) || 21, 7, 45);
  const gastos = comPedido.map((c) => c.gasto).sort((a, b) => a - b);
  const t1 = gastos.length ? gastos[Math.floor(gastos.length / 3)] : 0, t2 = gastos.length ? gastos[Math.floor(gastos.length * 2 / 3)] : 0;
  for (const c of lista) {
    const ciclo = lim(c.freq != null && c.freq > 0 ? c.freq : ritmoLoja, 7, 60);
    c.ciclo = ciclo;
    const rec = c.semPedir == null ? 'sumido' : c.semPedir <= ciclo * 1.5 ? 'emdia' : c.semPedir <= ciclo * 3 ? 'esfriando' : 'sumido';
    const valor = c.gasto >= t2 && c.pedidos >= 2 ? 'alto' : c.gasto >= t1 && (c.pedidos >= 2 || c.gasto > t1) ? 'medio' : 'baixo';
    c.box = valor + '-' + rec;
    c.segmento = c.pedidos ? c.box : 'cancelou';
    c.flags = { novo: c.desde != null && c.desde <= 30, semFone: !c.fone, conta: !!c.conta };
    c.flags[c.box] = !!c.pedidos;
  }
  return lista;
}
const SEGMENTOS = {
  'alto-emdia': ['Fãs da casa', 'Gastam muito e pedem no ritmo de sempre'],
  'alto-esfriando': ['Fã esfriando', 'Gastam muito, mas já passaram do ritmo deles'],
  'alto-sumido': ['Fã perdido', 'Gastavam muito e sumiram: bem mais que o triplo do ritmo deles'],
  'medio-emdia': ['Regulares', 'Gasto médio e pedem no ritmo de sempre'],
  'medio-esfriando': ['Regular esfriando', 'Gasto médio, já passaram do ritmo deles'],
  'medio-sumido': ['Regular sumido', 'Gasto médio e sumiram'],
  'baixo-emdia': ['Estreantes', 'Pediram pouco até agora e estão em dia (muitos são clientes novos)'],
  'baixo-esfriando': ['Estreante esfriando', 'Pediram pouco e não voltaram no tempo esperado'],
  'baixo-sumido': ['Ocasionais sumidos', 'Pediram pouco e sumiram'],
  cancelou: ['Só cancelou', 'Nenhum pedido concluído']
};
