/* Tamanhos da pizza e a regra do meio a meio: UMA conta para todos. O build.js põe este arquivo no site, na gestão e
   na página do garçom (window.PPPizza); o servidor (precos.js, loja.js, cardapio.js) usa o mesmo arquivo por require.
   Mudou a regra aqui, mudou em todo lugar, até no último centavo.

   Modelo (config do cardápio):
     tamanhos: [{ id, nome, desc, cm, fatias, maxSabores, ordem }]   (broto, media, grande, familia, gigante...)
     regraMeio: 'maior' (padrão: cobra o sabor mais caro) | 'media' (média dos sabores) | 'proporcional' (cada sabor
                pela fração da pizza: 1/2, 1/3, 1/4)
   No sabor: precos: { <id do tamanho>: valor }; vazio = não existe naquele tamanho. precoSalao: { <id>: valor }.
   Cardápio antigo (b = broto, g = grande; maxSabores e fatias por tamanho na config; precoSalao { b, g }) continua
   valendo sem migrar: a leitura cai nesses campos quando "precos" não tem o tamanho. */
(function (raiz) {
  'use strict';
  const LEGADO = { broto: 'b', grande: 'g' };
  const REGRAS = [
    { id: 'maior', nome: 'Preço do sabor mais caro', curto: 'cobra o mais caro', texto: 'o preço é o do sabor mais caro' },
    { id: 'media', nome: 'Média dos sabores', curto: 'média dos sabores', texto: 'o preço é a média dos sabores escolhidos' },
    { id: 'proporcional', nome: 'Proporcional (por fração)', curto: 'cada metade pelo seu preço', texto: 'cada sabor entra pela sua parte da pizza (metade, terço ou quarto do preço dele)' }
  ];
  // centímetros de referência quando a loja não informa (só para o desenho ficar maior ou menor)
  const CM = { broto: 25, pequena: 25, media: 30, grande: 35, familia: 40, gigante: 45 };
  const PADRAO = [{ id: 'broto', nome: 'Broto', desc: '25 cm · 4 fatias' }, { id: 'grande', nome: 'Grande', desc: '8 fatias' }];
  const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);
  const inteiro = (v, min, max, padrao) => { const n = Math.round(+v); return Number.isFinite(n) && n >= min && n <= max ? n : padrao; };

  // lista dos tamanhos da loja, completa e na ordem (lê também o formato antigo: maxSabores e fatias soltos na config)
  function tamanhos(D) {
    const c = (D && D.config) || {};
    const lista = Array.isArray(c.tamanhos) && c.tamanhos.length ? c.tamanhos : PADRAO;
    const ms = c.maxSabores || {}, ft = c.fatias || {};
    const r = lista.filter((t) => t && t.id).map((t, i) => ({
      id: String(t.id), nome: t.nome || String(t.id), desc: t.desc || '',
      cm: num(t.cm) || CM[t.id] || null,
      fatias: inteiro(t.fatias != null ? t.fatias : ft[t.id], 2, 16, t.id === 'broto' ? 4 : 8),
      maxSabores: inteiro(t.maxSabores != null ? t.maxSabores : ms[t.id], 1, 4, 1),
      ordem: Number.isFinite(+t.ordem) && t.ordem !== '' && t.ordem != null ? +t.ordem : i
    })).sort((a, b) => a.ordem - b.ordem);
    return r;
  }
  const tamanho = (D, id) => tamanhos(D).find((t) => t.id === id) || null;
  const maxSabores = (D, id) => (tamanho(D, id) || { maxSabores: 1 }).maxSabores;
  const maxGeral = (D) => Math.max(1, ...tamanhos(D).map((t) => t.maxSabores));
  const fatias = (D, id) => (tamanho(D, id) || { fatias: 8 }).fatias;
  // escala do desenho: o maior tamanho da loja é 1; o menor, 0,8 (broto e grande ficam como sempre foram)
  function escala(D, id) {
    const ts = tamanhos(D).filter((t) => t.cm);
    const t = ts.find((x) => x.id === id);
    if (!t) return id === 'broto' ? 0.8 : 1;
    const min = Math.min(...ts.map((x) => x.cm)), max = Math.max(...ts.map((x) => x.cm));
    return max > min ? Math.round((0.8 + 0.2 * (t.cm - min) / (max - min)) * 1000) / 1000 : 1;
  }

  // preço do sabor no tamanho (null = o sabor não existe nesse tamanho)
  function precoSabor(s, tam) {
    if (!s || !tam) return null;
    if (s.precos && typeof s.precos === 'object' && num(s.precos[tam]) != null) return num(s.precos[tam]);
    if (s.precos && typeof s.precos === 'object' && Object.prototype.hasOwnProperty.call(s.precos, tam)) return null; // vazio de propósito
    return LEGADO[tam] ? num(s[LEGADO[tam]]) : null;
  }
  // preço do sabor no salão (null = o mesmo do delivery)
  function precoSalao(s, tam) {
    const ps = s && s.precoSalao;
    if (!ps || typeof ps !== 'object') return null;
    if (num(ps[tam]) != null) return num(ps[tam]);
    return LEGADO[tam] ? num(ps[LEGADO[tam]]) : null;
  }
  // o sabor como o salão vê: preço do salão onde houver, nos tamanhos da loja (para a conta da mesa e do garçom)
  function saborNoSalao(s, D) {
    if (!s || s.precoSalao == null || s.precoSalao === '') return s;
    const n = Object.assign({}, s, { precos: {} });
    for (const t of tamanhos(D)) {
      const v = precoSalao(s, t.id);
      const p = v != null ? v : precoSabor(s, t.id);
      n.precos[t.id] = p;
      if (LEGADO[t.id]) n[LEGADO[t.id]] = p;
    }
    return n;
  }

  const regra = (D) => { const r = D && D.config && D.config.regraMeio; return REGRAS.some((x) => x.id === r) ? r : 'maior'; };
  const infoRegra = (D) => REGRAS.find((x) => x.id === regra(D));
  // valor dos sabores pela regra, em centavos inteiros (o mesmo arredondamento no celular e no servidor)
  function valorSabores(vals, r) {
    const c = (vals || []).map(num).filter((v) => v != null).map((v) => Math.round(v * 100));
    if (!c.length) return 0;
    let t;
    if (r === 'media') t = Math.round(c.reduce((a, b) => a + b, 0) / c.length);
    else if (r === 'proporcional') t = c.reduce((a, b) => a + Math.round(b / c.length), 0);
    else t = Math.max(...c);
    return t / 100;
  }
  // preço da pizza: p = { tamanho, sabores[], borda, massa }; bordaPreco e massaPreco vêm de quem chama
  function precoPizza(D, p, sabor, extras) {
    const vals = (p.sabores || []).map((id) => precoSabor(sabor(id), p.tamanho)).filter((v) => v != null);
    if (!vals.length) return 0;
    return Math.round((valorSabores(vals, regra(D)) + (extras || 0)) * 100) / 100;
  }

  // deixa o cardápio no formato novo (precos por tamanho, tamanhos completos) sem perder o antigo: b, g, maxSabores e
  // fatias continuam espelhados para quem ainda lê por eles. Idempotente; "precos" manda quando os dois existem.
  function normaliza(D) {
    if (!D || !D.config) return D;
    const ts = tamanhos(D);
    D.config.tamanhos = ts.map((t) => ({ id: t.id, nome: t.nome, desc: t.desc, cm: t.cm, fatias: t.fatias, maxSabores: t.maxSabores, ordem: t.ordem }));
    D.config.maxSabores = Object.fromEntries(ts.map((t) => [t.id, t.maxSabores]));
    D.config.fatias = Object.fromEntries(ts.map((t) => [t.id, t.fatias]));
    D.config.regraMeio = regra(D);
    for (const s of D.sabores || []) {
      if (!s) continue;
      const pr = {};
      for (const t of ts) pr[t.id] = precoSabor(s, t.id);
      s.precos = pr;
      for (const [id, k] of Object.entries(LEGADO)) { if (ts.some((t) => t.id === id)) s[k] = pr[id]; else delete s[k]; }
      if (s.precoSalao && typeof s.precoSalao === 'object') {
        const ps = {};
        for (const t of ts) { const v = precoSalao(s, t.id); if (v != null) ps[t.id] = v; }
        if (Object.keys(ps).length) s.precoSalao = ps; else delete s.precoSalao;
      }
    }
    return D;
  }

  const api = { REGRAS, tamanhos, tamanho, maxSabores, maxGeral, fatias, escala, precoSabor, precoSalao, saborNoSalao, regra, infoRegra, valorSabores, precoPizza, normaliza };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.PPPizza = api;
})(typeof window !== 'undefined' ? window : this);
