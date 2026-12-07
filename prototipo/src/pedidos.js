/* Pedidos — lado do cliente: registra o pedido no servidor (junto com o WhatsApp), a página "acompanhe seu pedido"
   e a pílula do pedido em andamento. O painel da equipe é o app de gestão (/gestao, src/gestao/).
   Tudo depende do servidor (server.js); sem ele (artifact, hospedagem estática), nada disto aparece.

   O acompanhamento é um espetáculo pequeno, mas que nunca atrapalha: cada etapa tem a sua cena (cozinha, forno ou
   chapa, caixa fechando, moto andando, mapa ao vivo do entregador e a festa no fim), a linha do tempo enche com mola,
   o anel da previsão conta o tempo que falta e, se a pessoa quiser, o celular avisa cada etapa mesmo com o navegador
   fechado (Web Push: src/sw.js + push.js no servidor). Com "reduzir movimento", tudo vira estático. */
(function () {
  'use strict';
  // empresa do SaaS: na hamburgueria os textos falam de lanche e da lanchonete (pp-empresa, posto pelo servidor)
  const LANCHE = (() => { try { return /^(hamburgueria|restaurante)$/.test(JSON.parse(document.getElementById('pp-empresa').textContent).tipo); } catch (e) { return false; } })();
  const REST = (() => { try { return JSON.parse(document.getElementById('pp-empresa').textContent).tipo === 'restaurante'; } catch (e) { return false; } })(); // restaurante: o visual da hamburgueria, com os textos da cozinha
  const LOJA_TXT = REST ? 'loja' : LANCHE ? 'lanchonete' : 'pizzaria';
  let C = null; // contexto do app.js / lanches.js (dados do site, formatadores, animação)
  let servidor = false;
  const pronto = fetch('/api/status', { headers: { Accept: 'application/json' }, cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (servidor = !!(j && j.ok)))
    .catch(() => (servidor = false));

  /* ---------------- utilidades ---------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const hhmm = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const EF = () => window.PPEfeitos || null;
  const anima = () => !!(C && C.anima) && !(EF() && EF().reduz);
  const MOV = { curva: 'cubic-bezier(.2,.8,.2,1)', mola: 'cubic-bezier(.34,1.56,.64,1)', dur: 1, forca: 1, familia: 'forno' };
  const mov = () => (EF() ? EF().mov() : MOV);
  const ms = (b) => Math.round(b * (mov().dur || 1));
  const FINAL = (s) => s === 'concluido' || s === 'cancelado';
  const CELULAR = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const cfg = () => (C && C.D && C.D().config) || {};
  let uidN = 0;
  const uid = () => 'ac' + (++uidN);
  async function api(met, url, corpo, extra) {
    const r = await fetch(url, Object.assign({ method: met, credentials: 'same-origin', cache: 'no-store', headers: corpo ? { 'Content-Type': 'application/json' } : {}, body: corpo ? JSON.stringify(corpo) : undefined }, extra || {}));
    let j = null;
    try { j = await r.json(); } catch (e) { /* sem corpo */ }
    if (!r.ok) { const e = new Error((j && j.erro) || 'Falha de conexão (' + r.status + ')'); e.status = r.status; throw e; }
    return j;
  }
  function tokenAleatorio(n = 22) {
    const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const r = new Uint8Array(n);
    crypto.getRandomValues(r);
    return Array.from(r, (x) => a[x % a.length]).join('');
  }
  const lerLista = (k) => { try { const l = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const gravaLista = (k, l) => { try { localStorage.setItem(k, JSON.stringify(l)); } catch (e) { /* sem storage */ } };
  // os itens de um pedido feito neste aparelho, exatamente como o site mandou (ou null)
  function itensDoAparelho(token) { const x = lerLista('pp-pedidos').find((p) => p && p.token === token); return x && Array.isArray(x.itens) ? x.itens : null; }

  const NOME_STATUS = { novo: 'Recebido', preparo: 'Em preparo', forno: REST ? 'Finalizando' : LANCHE ? 'Na chapa' : 'No forno', saiu: 'Saiu para entrega', pronto: 'Pronto para retirar', concluido: 'Concluído', cancelado: 'Cancelado' };
  // a frase curta da pílula: "Pedido #X em preparo"
  const fraseCurta = (v) => ({ novo: 'recebido', preparo: 'em preparo', forno: REST ? 'finalizando' : LANCHE ? 'na chapa' : 'no forno', saiu: 'a caminho', pronto: 'pronto para retirar', concluido: v.modo === 'retirada' ? 'retirado' : 'entregue', cancelado: 'cancelado' })[v.status] || '';
  const tituloOriginal = document.title;

  /* ---------------- ícones ---------------- */
  const ICO = {
    sino: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.7 2H4.3z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/></svg>',
    sinoOk: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.7 2H4.3z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/><path d="M9.2 11.2l2 2 3.8-3.8"/></svg>',
    partilha: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="M8.3 10.8l7.4-4M8.3 13.2l7.4 4"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };

  /* ======================= tempo real: uma conexão por pedido (acompanhamento e pílula dividem) ======================= */
  const FONTES = new Map();
  function avisaOuvintes(x, nome, dado) { x.ouvintes.forEach((o) => { try { if (o[nome]) o[nome](dado); } catch (e) { console.error(e); } }); }
  function recebePedido(x, v) {
    x.ultimo = v;
    avisaOuvintes(x, 'pedido', v);
    if (FINAL(v.status)) { x.fim = true; fechaFonte(x); }
  }
  function abreFonte(x) {
    if (x.fim || x.es) return;
    const poll = () => {
      clearInterval(x.poll);
      x.poll = setInterval(() => api('GET', '/api/acompanhar/' + x.token).then((v) => { if (v.moto) avisaOuvintes(x, 'moto', v.moto); recebePedido(x, v); }).catch(() => {}), 20000);
    };
    try {
      const f = new EventSource('/api/acompanhar/' + x.token + '/eventos');
      x.es = f;
      f.addEventListener('pedido', (e) => { try { recebePedido(x, JSON.parse(e.data)); } catch (er) { /* aviso estragado */ } });
      f.addEventListener('moto', (e) => { try { avisaOuvintes(x, 'moto', JSON.parse(e.data)); } catch (er) { /* aviso estragado */ } });
      f.onerror = () => { if (f.readyState === 2) { x.es = null; poll(); } }; // fechou de vez (limite, servidor fora): consulta a cada 20 s
    } catch (e) { poll(); }
  }
  function fechaFonte(x) {
    if (x.es) { x.es.close(); x.es = null; }
    clearInterval(x.poll);
    if (!x.ouvintes.size || x.fim) FONTES.delete(x.token);
  }
  // ouve(token, { pedido(v), moto(p) }) → desliga()
  function ouve(token, o) {
    let x = FONTES.get(token);
    if (!x) { x = { token, ouvintes: new Set(), es: null, poll: 0, fim: false, ultimo: null }; FONTES.set(token, x); }
    x.ouvintes.add(o);
    abreFonte(x);
    return () => { x.ouvintes.delete(o); if (!x.ouvintes.size) fechaFonte(x); };
  }

  /* ======================= previsão (anel com contagem regressiva) ======================= */
  // "40 a 60 min", "1h a 1h30", "1 a 2 horas", "45 min" → [mínimo, máximo] em minutos
  function faixaMin(txt) {
    const s = String(txt || '').toLowerCase();
    const soHoras = /\d\s*h|hora/.test(s) && !/min/.test(s);
    const out = [];
    s.replace(/(\d+(?:[.,]\d+)?)\s*(?:(h|horas?)\s*(\d{1,2})?)?/g, (m0, n, h, mm) => {
      let v = parseFloat(n.replace(',', '.'));
      if (h) v = v * 60 + (mm ? +mm : 0); else if (soHoras) v *= 60;
      if (v > 0 && v <= 600) out.push(v);
      return m0;
    });
    return out.length ? [Math.min.apply(null, out), Math.max.apply(null, out)] : null;
  }
  // em que ponto do preparo cada etapa começa (o resto do tempo de preparo vem depois)
  const INICIO_ETAPA = { novo: 0, preparo: 0.15, forno: 0.6 };
  function previsao(v) {
    if (FINAL(v.status) || v.status === 'pronto') return { fim: v.status !== 'cancelado' };
    const c = cfg();
    const ret = faixaMin(c.tempoRetirada) || (LANCHE ? [15, 25] : [20, 30]);
    const ent = faixaMin(c.tempoEntrega) || (LANCHE ? [35, 50] : [40, 60]);
    const media = (f) => (f[0] + f[1]) / 2;
    const prep = media(ret), total = Math.max(media(ent), prep + 8), viagem = Math.max(8, total - prep);
    const quando = (st) => { const h = (v.historico || []).filter((x) => x.status === st).pop(); return h ? Date.parse(h.em) : NaN; };
    const agora = Date.now();
    const t0 = Date.parse(v.criadoEm) || quando('novo') || agora;
    const entrega = v.modo === 'entrega';
    // ainda sem confirmação: o relógio só começa quando a loja confirma
    if (v.status === 'novo') return { espera: true, faixa: entrega ? ent : ret };
    let alvo, fonte = 'casa';
    if (v.status === 'saiu') {
      alvo = (quando('saiu') || agora) + viagem * 60e3;
      if (A.etaMapa && agora - A.etaMapa.em < 3 * 60e3) { alvo = A.etaMapa.em + A.etaMapa.min * 60e3; fonte = 'mapa'; }
    } else {
      const ts = quando(v.status) || t0;
      alvo = ts + prep * (1 - (INICIO_ETAPA[v.status] || 0)) * 60e3 + (entrega ? viagem * 60e3 : 0);
    }
    const prev = Date.parse(v.previsao);
    if (prev && fonte !== 'mapa') { alvo = prev; fonte = 'equipe'; } // a equipe deu uma previsão na gestão
    if (fonte !== 'mapa') alvo = Math.max(alvo, t0 + 5 * 60e3); // o GPS manda: "chegando" é chegando
    return { t0, alvo, fonte, entrega };
  }
  // número contando (como o PPEfeitos.conta, com a mesma curva), mas que uma atualização mais nova interrompe
  function contaNum(el, de, ate) {
    const id = (el._conta = (el._conta || 0) + 1);
    if (de == null || de === ate || !anima()) { el.textContent = String(ate); return; }
    const dur = ms(700), t0 = performance.now();
    const passo = (t) => {
      if (el._conta !== id) return;
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = String(Math.round(de + (ate - de) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }
  function desenhaPrevisao(v, animar) {
    const box = $('#acomp .ac-prev');
    if (!box) return;
    const p = previsao(v);
    if (v.status === 'cancelado') { box.hidden = true; return; }
    box.hidden = false;
    const num = $('.ac-anel-num', box), vai = $('.ac-anel-vai', box), tit = $('.ac-prev-tit', box), sub = $('.ac-prev-sub', box);
    const entrega = v.modo === 'entrega';
    let fr = 0, n = null, centro = '', t = '', s = '';
    if (p.fim) {
      fr = 1; centro = ICO.check;
      const h = (v.historico || []).filter((x) => x.status === v.status).pop();
      const em = h ? Date.parse(h.em) : NaN, t0 = Date.parse(v.criadoEm);
      t = (v.status === 'pronto' ? 'Pronto' : entrega ? 'Entregue' : 'Retirado') + (em ? ' às ' + hhmm(em) : '!');
      const hp = (v.historico || []).filter((x) => x.status === 'pronto').pop(), tp = hp ? Date.parse(hp.em) : NaN;
      s = v.status === 'pronto' ? 'Pode vir buscar quando quiser.'
        : entrega && em && t0 && em > t0 ? 'Do pedido até a sua porta: ' + Math.max(1, Math.round((em - t0) / 60e3)) + ' min.'
          : !entrega && tp && t0 && tp > t0 ? 'Ficou pronto em ' + Math.max(1, Math.round((tp - t0) / 60e3)) + ' min.' : 'Valeu pela preferência!';
    } else if (p.espera) {
      fr = 0.04;
      const fx = Math.round(p.faixa[0]) + (p.faixa[1] !== p.faixa[0] ? '–' + Math.round(p.faixa[1]) : '');
      centro = '<b class="ac-anel-faixa">' + fx + '</b><small>min</small>';
      t = (entrega ? 'Chega em ' : 'Fica pronto em ') + fx.replace('–', ' a ') + ' min';
      s = 'contando da confirmação da ' + LOJA_TXT;
    } else {
      const agora = Date.now();
      const falta = (p.alvo - agora) / 60e3;
      fr = Math.max(0.04, Math.min(1, (agora - p.t0) / (p.alvo - p.t0)));
      if (falta >= 1.5) {
        n = Math.ceil(falta);
        t = (entrega ? 'Chega em uns ' : 'Fica pronto em uns ') + n + ' min';
        s = 'por volta de ' + hhmm(p.alvo) + (p.fonte === 'mapa' ? ' · pelo GPS do entregador' : p.fonte === 'equipe' ? ' · previsão da ' + LOJA_TXT : '');
      } else { // nunca negativo: atrasou, "está quase"
        fr = 1; centro = '<i class="ac-anel-quase"></i>';
        t = 'Está quase!';
        s = entrega ? (v.status === 'saiu' ? 'O entregador já está chegando.' : 'Já já sai para entrega.') : 'Já já fica pronto.';
      }
    }
    box.classList.toggle('quase', fr === 1 && !p.fim && !p.espera);
    box.classList.toggle('feito', !!p.fim);
    vai.style.strokeDashoffset = String(Math.round((1 - fr) * 1000) / 10);
    const antes = num.dataset.n ? +num.dataset.n : null;
    if (n != null) {
      if (!num.dataset.n || !$('b', num)) num.innerHTML = '<b></b><small>min</small>';
      num.dataset.n = String(n);
      contaNum($('b', num), animar ? antes : null, n);
    } else if (num.dataset.n !== '' || num.innerHTML !== centro) { num.dataset.n = ''; num.innerHTML = centro; }
    if (tit.textContent !== t) {
      tit.textContent = t;
      if (animar && anima()) tit.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: ms(360), easing: mov().curva });
    }
    sub.textContent = s;
  }

  /* ======================= ACOMPANHAMENTO DO CLIENTE ======================= */
  const A = { token: null, desliga: null, ultimo: null, cena: null, aviso: false, ligando: false, foco: null, relogio: 0, enche: null, etaMapa: null, moto: null, loja: null, semMapa: false };
  const PASSOS = {
    entrega: [['novo', 'Recebido'], ['preparo', 'Em preparo'], ['forno', REST ? 'Finalizando' : LANCHE ? 'Na chapa' : 'No forno'], ['saiu', 'Saiu para entrega'], ['concluido', 'Entregue']],
    retirada: [['novo', 'Recebido'], ['preparo', 'Em preparo'], ['forno', REST ? 'Finalizando' : LANCHE ? 'Na chapa' : 'No forno'], ['pronto', 'Pronto para retirar'], ['concluido', 'Retirado']]
  };
  function textosStatus(v) {
    const loja = cfg();
    return ({
      novo: ['Recebemos seu pedido!', 'Assim que a ' + LOJA_TXT + ' confirmar sua mensagem no WhatsApp, ele vai para a cozinha.'],
      preparo: ['Seu pedido está sendo preparado', REST ? 'A equipe já está preparando o seu pedido.' : LANCHE ? 'A equipe já está montando seu lanche.' : 'A equipe já está abrindo a massa e montando sua pizza.'],
      forno: [REST ? 'Seu pedido está quase pronto!' : LANCHE ? 'Seu lanche está na chapa!' : 'Sua pizza está no forno!', REST ? 'Últimos detalhes antes de sair.' : LANCHE ? 'Chiando na chapa. Mais um pouquinho e fica pronto.' : 'Mais um pouquinho e fica pronta.'],
      saiu: ['Saiu para entrega!', v.entregador ? v.entregador + ' está a caminho.' : 'Já está a caminho.'],
      pronto: ['Pronto para retirar!', 'Pode vir buscar no balcão' + (loja.endereco ? ': ' + loja.endereco : '') + '.'],
      concluido: [v.modo === 'retirada' ? 'Retirado! Bom apetite!' : 'Chegou! Bom apetite!', 'Obrigado pela preferência' + (v.nome ? ', ' + v.nome : '') + '. Volte sempre!'],
      cancelado: ['Pedido cancelado', (v.motivo ? 'Motivo: ' + v.motivo + '. ' : '') + 'Qualquer dúvida, fale com a gente no WhatsApp.']
    })[v.status] || ['Seu pedido', ''];
  }

  /* ---------------- desenhos do pedido ---------------- */
  const PIZZA_PADRAO = '<svg viewBox="-104 -104 208 208" aria-hidden="true"><circle r="100" fill="#E3A85A"/><circle r="84" fill="#C93F20"/><circle r="76" fill="#F1C766" opacity=".9"/><circle cx="-30" cy="-22" r="12" fill="#A8231B"/><circle cx="28" cy="-12" r="11" fill="#A8231B"/><circle cx="-6" cy="34" r="12" fill="#A8231B"/><circle cx="36" cy="30" r="5" fill="#3F8A2E"/><circle cx="-38" cy="18" r="5" fill="#3F8A2E"/></svg>';
  // lanche desenhado em camadas (vista de lado), centrado em 0,0, com ~120 de largura
  const BURGER = '<g class="ac-burger"><path d="M-54 22h108a7 7 0 0 1-7 12H-47a7 7 0 0 1-7-12z" fill="#D69440"/><rect x="-58" y="5" width="116" height="18" rx="9" fill="#5E2E16"/><path d="M-56 4h112l-9 13-9-8-11 12-10-11-12 12-11-11-11 11-11-12-10 11-11-12-7 8z" fill="#F4C430"/>' +
    '<path d="M-60 -2c8-7 14 5 22-1s14 6 22-1 14 6 22-1 14 6 22-1 13 5 22-1v8H-60z" fill="#4FA83D"/><rect x="-44" y="-9" width="36" height="8" rx="4" fill="#D63A2B"/><rect x="6" y="-9" width="36" height="8" rx="4" fill="#D63A2B"/>' +
    '<path d="M-56 -8C-56 -46 56 -46 56 -8z" fill="#E2A24C"/><path d="M-44 -24c10-14 30-18 46-16" stroke="#F1C27A" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>' +
    '<g fill="#FBEBC7"><ellipse cx="-24" cy="-28" rx="3" ry="1.7"/><ellipse cx="-6" cy="-34" rx="3" ry="1.7"/><ellipse cx="14" cy="-30" rx="3" ry="1.7"/><ellipse cx="30" cy="-22" rx="3" ry="1.7"/><ellipse cx="2" cy="-20" rx="3" ry="1.7"/></g></g>';
  function desenhoPedido(v) {
    let s = '';
    try {
      if (LANCHE) {
        // o lanche como foi pedido, se o site der o desenho (lanches.js: desenhoPedido); os itens completos estão neste
        // aparelho quando o pedido foi feito nele (o acompanhamento público não manda os detalhes do lanche)
        const locais = A.token ? itensDoAparelho(A.token) : null;
        s = C.desenhoPedido ? C.desenhoPedido(Object.assign({}, v, { itens: locais || v.itens || [] })) : C.miniSVG ? C.miniSVG() : '';
      } else {
        const pz = (v.itens || []).find((i) => i.tipo === 'pizza' && i.sabores && i.sabores.length);
        s = pz && C.miniSVG ? C.miniSVG({ sabores: pz.sabores, tamanho: pz.tamanho || 'grande', borda: pz.borda || 'sem' }) : '';
      }
    } catch (e) { s = ''; } // sabor que saiu do cardápio
    if (!/^\s*<svg/.test(s)) s = LANCHE ? '<svg viewBox="-80 -60 160 120" aria-hidden="true">' + BURGER + '</svg>' : PIZZA_PADRAO;
    return s;
  }
  // um <svg> dentro do outro: troca a tag de abertura pela posição e tamanho dentro da cena (o tamanho vai também no
  // style, porque a página tem ".ac-cena svg{width:100%}", que ganharia dos atributos)
  function aninha(svg, x, y, w, h, extra) {
    return String(svg).replace(/^\s*<svg\b[^>]*?(viewBox="[^"]*")[^>]*>/, (m, vb) => '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" style="width:' + w + 'px;height:' + h + 'px" ' + vb + ' ' + (extra || '') + '>');
  }
  const inicialLoja = () => esc(((cfg().nome || (C && C.D && C.D().config && C.D().config.nome) || 'P').trim()[0] || 'P').toUpperCase());

  /* ---------------- cenas ---------------- */
  function cenaZap() {
    const comida = LANCHE ? '<g transform="translate(159 66) scale(.27)">' + BURGER + '</g>'
      : '<g transform="translate(159 66)"><circle r="15" fill="#E3A85A" stroke="#B9783A" stroke-width="1.6"/><circle r="11.5" fill="#C93F20"/><circle cx="-4" cy="-4" r="2.4" fill="#F1C766"/><circle cx="5" cy="-1.5" r="2.2" fill="#F1C766"/><circle cx="-1" cy="5.5" r="2.4" fill="#F1C766"/></g>';
    return '<svg viewBox="0 0 300 170" class="ac-svg ac-zap">' +
      '<g class="ac-ondas" fill="none" stroke-width="2.5"><circle cx="150" cy="88" r="62"/><circle cx="150" cy="88" r="62"/></g>' +
      '<g class="ac-zap-cel"><rect x="104" y="10" width="92" height="154" rx="16" fill="#1E1B16"/><rect x="111" y="22" width="78" height="130" rx="8" fill="#FBF4E6"/>' +
      '<rect x="111" y="22" width="78" height="15" rx="7" fill="#1F6F4A"/><circle cx="121" cy="29.5" r="4" fill="#FBF4E6"/><rect x="129" y="27" width="28" height="5" rx="2.5" fill="#FBF4E6" opacity=".8"/>' +
      '<g class="ac-zap-msg"><rect x="132" y="44" width="52" height="46" rx="10" fill="#DCF8C6"/>' + comida +
      '<g fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M166 84l2.4 2.4 4.6-4.8M170.4 84l2.4 2.4 4.6-4.8" stroke="#9AA59B"/><path class="ac-zap-lido" d="M166 84l2.4 2.4 4.6-4.8M170.4 84l2.4 2.4 4.6-4.8" stroke="#34B7F1"/></g></g>' +
      '<g class="ac-bolha"><rect x="117" y="100" width="44" height="24" rx="12" fill="#fff" stroke="#E5DCCB"/><circle class="ac-d1" cx="129" cy="112" r="3.2" fill="#1F6F4A"/><circle class="ac-d2" cx="139" cy="112" r="3.2" fill="#1F6F4A"/><circle class="ac-d3" cx="149" cy="112" r="3.2" fill="#1F6F4A"/></g>' +
      '</g></svg>';
  }
  // lanche: as camadas caem uma por uma em cima do pão (em loop)
  function cenaMontagem() {
    const cam = [
      '<rect x="-58" y="5" width="116" height="18" rx="9" fill="#5E2E16"/><path d="M-50 9h100" stroke="#7B4123" stroke-width="2.5" stroke-linecap="round"/>',
      '<path d="M-56 4h112l-9 13-9-8-11 12-10-11-12 12-11-11-11 11-11-12-10 11-11-12-7 8z" fill="#F4C430"/>',
      '<path d="M-60 -2c8-7 14 5 22-1s14 6 22-1 14 6 22-1 14 6 22-1 13 5 22-1v8H-60z" fill="#4FA83D"/>',
      '<rect x="-44" y="-9" width="36" height="8" rx="4" fill="#D63A2B"/><rect x="6" y="-9" width="36" height="8" rx="4" fill="#D63A2B"/><circle cx="-26" cy="-5" r="1.6" fill="#F7A99C"/><circle cx="24" cy="-5" r="1.6" fill="#F7A99C"/>',
      '<path d="M-56 -8C-56 -46 56 -46 56 -8z" fill="#E2A24C"/><path d="M-44 -24c10-14 30-18 46-16" stroke="#F1C27A" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/><g fill="#FBEBC7"><ellipse cx="-24" cy="-28" rx="3" ry="1.7"/><ellipse cx="-6" cy="-34" rx="3" ry="1.7"/><ellipse cx="14" cy="-30" rx="3" ry="1.7"/><ellipse cx="30" cy="-22" rx="3" ry="1.7"/><ellipse cx="2" cy="-20" rx="3" ry="1.7"/></g>'
    ];
    return '<svg viewBox="0 0 320 180" class="ac-svg ac-montagem">' +
      '<ellipse cx="160" cy="164" rx="104" ry="7" fill="#2B1A0E" opacity=".12"/><rect x="58" y="148" width="204" height="14" rx="7" fill="#C9955B"/><rect x="58" y="148" width="204" height="5" rx="2.5" fill="#DDB07A"/>' +
      '<g transform="translate(160 103) scale(1.35)"><path d="M-54 22h108a7 7 0 0 1-7 12H-47a7 7 0 0 1-7-12z" fill="#D69440"/>' +
      cam.map((c, i) => '<g class="ac-cam k' + (i + 1) + '"><g>' + c + '</g></g>').join('') + '</g>' +
      '<g class="ac-brilhos" fill="#F1C766"><path d="M64 60l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path d="M254 48l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4z"/><path d="M246 104l2 4.6 4.6 2-4.6 2-2 4.6-2-4.6-4.6-2 4.6-2z"/></g></svg>';
  }
  // pizza no forno: domo de tijolo, boca com fogo tremulando, brasas, a pizza do pedido assando e fumaça na chaminé
  function cenaForno(v) {
    const id = uid();
    const pizza = aninha(desenhoPedido(v), 114, 130, 92, 22, 'preserveAspectRatio="none" class="ac-forno-pizza"');
    return '<svg viewBox="0 0 320 180" class="ac-svg ac-forno">' +
      '<defs><radialGradient id="' + id + 'b" cx="50%" cy="78%" r="62%"><stop offset="0" stop-color="#FFC266" stop-opacity=".95"/><stop offset=".5" stop-color="#F2711C" stop-opacity=".5"/><stop offset="1" stop-color="#2A140B" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + id + 'c" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FFE7A0"/><stop offset=".4" stop-color="#FFA330"/><stop offset="1" stop-color="#E2462B"/></linearGradient>' +
      '<clipPath id="' + id + 'k"><path d="M108 154V114a52 44 0 0 1 104 0v40z"/></clipPath></defs>' +
      '<ellipse class="ac-sombra" cx="160" cy="166" rx="126" ry="8"/><g transform="translate(16 20) scale(.9)">' +
      '<g class="ac-fumaca" fill="#B9B1A6"><circle cx="209" cy="10" r="7"/><circle cx="209" cy="10" r="7"/><circle cx="209" cy="10" r="7"/></g>' +
      '<rect x="198" y="12" width="22" height="42" fill="#8E3B22"/><rect x="194" y="7" width="30" height="8" rx="2" fill="#6E2B18"/>' +
      '<path d="M52 156C52 78 100 38 160 38s108 40 108 118z" fill="#C8643B"/>' +
      '<path d="M66 126C72 84 108 56 160 54c52 2 88 30 94 72" fill="none" stroke="#A9512F" stroke-width="2.5" stroke-dasharray="16 7" opacity=".55"/>' +
      '<path d="M84 96c14-24 42-38 76-40" fill="none" stroke="#E08A5C" stroke-width="5" stroke-linecap="round" opacity=".55"/>' +
      '<path d="M100 156v-42a60 52 0 0 1 120 0v42" fill="none" stroke="#E8B48A" stroke-width="10"/>' +
      '<path d="M100 156v-42a60 52 0 0 1 120 0v42" fill="none" stroke="#C98D63" stroke-width="10" stroke-dasharray="3 13" opacity=".8"/>' +
      '<path d="M108 154V114a52 44 0 0 1 104 0v40z" fill="#2A140B"/>' +
      '<g clip-path="url(#' + id + 'k)"><ellipse class="ac-brilho" cx="160" cy="146" rx="66" ry="42" fill="url(#' + id + 'b)"/>' +
      '<g class="ac-chamas" fill="url(#' + id + 'c)"><path class="ac-chama c1" d="M122 144c-8-14 2-22-2-38 14 8 20 22 14 38z"/><path class="ac-chama c2" d="M138 144c-8-20 6-30 2-50 18 12 20 32 12 50z"/><path class="ac-chama c3" d="M156 144c-6-18 6-26 4-46 16 12 18 30 10 46z"/><path class="ac-chama c4" d="M172 144c-6-14 4-22 4-36 12 10 16 24 8 36z"/><path class="ac-chama c5" d="M188 144c-4-10 4-16 4-26 8 8 10 18 4 26z"/></g>' +
      '<g class="ac-chamas-nucleo" fill="#FFF4C8" opacity=".9"><path class="ac-chama c2" d="M142 144c-3-10 4-16 2-26 8 7 9 17 5 26z"/><path class="ac-chama c4" d="M174 144c-3-8 2-12 2-20 6 6 7 13 3 20z"/></g>' +
      '<g class="ac-brasas" fill="#FFB347"><circle cx="126" cy="147" r="2.2"/><circle cx="146" cy="149" r="1.8"/><circle cx="174" cy="148" r="2"/><circle cx="196" cy="147" r="1.6"/></g>' +
      '<ellipse cx="160" cy="146" rx="44" ry="6" fill="#1A0C06" opacity=".55"/>' + pizza + '</g>' +
      '<rect x="44" y="152" width="232" height="12" rx="3" fill="#8E3B22"/><rect x="44" y="152" width="232" height="3" rx="1.5" fill="#B5583A"/>' +
      '<g transform="translate(276 140)"><rect x="-14" y="6" width="34" height="9" rx="4.5" fill="#7A5230"/><rect x="-10" y="-3" width="30" height="9" rx="4.5" fill="#8E6238"/><circle cx="-14" cy="10.5" r="4.5" fill="#C9955B"/><circle cx="-10" cy="1.5" r="4.5" fill="#D9A66C"/></g></g></svg>';
  }
  // lanche na chapa: chapa de ferro, carnes chiando (uma com queijo derretendo), vapor e a chama azul embaixo
  function cenaChapa() {
    const gotas = [[96, 112], [132, 110], [118, 104], [186, 110], [224, 112], [206, 104], [150, 114], [238, 108]];
    return '<svg viewBox="0 0 320 180" class="ac-svg ac-chapa">' +
      '<ellipse class="ac-sombra" cx="160" cy="170" rx="132" ry="7"/>' +
      '<g class="ac-vapor-chapa" fill="none" stroke="#B9B1A6" stroke-width="3.5" stroke-linecap="round"><path class="v1" d="M112 96c-8-10 8-16 0-28s8-18 2-28"/><path class="v2" d="M200 96c-8-10 8-16 0-28s8-18 2-28"/><path class="v3" d="M156 98c-6-8 6-14 0-24s6-14 2-22"/></g>' +
      '<path d="M58 108h204l24 24H34z" fill="#4B4845"/><path d="M58 108h204" stroke="#7D7770" stroke-width="2.5"/><path d="M80 116h160" stroke="#5E5A56" stroke-width="2" stroke-linecap="round"/>' +
      '<g class="ac-carne"><ellipse cx="116" cy="122" rx="33" ry="9.5" fill="#3E1E0E"/><ellipse cx="116" cy="118.5" rx="33" ry="9" fill="#7B3E1E"/><path d="M98 116l6 6M110 114l6 7M122 114l6 7" stroke="#4A2412" stroke-width="2.2" stroke-linecap="round"/></g>' +
      '<g class="ac-carne"><ellipse cx="204" cy="122" rx="33" ry="9.5" fill="#3E1E0E"/><ellipse cx="204" cy="118.5" rx="33" ry="9" fill="#7B3E1E"/><path class="ac-queijo" d="M180 113l22-6 26 4-3 9-4 7-3-6-5 8-4-6-6 7-4-7-6 5-3-6-7 3z" fill="#F4C430"/></g>' +
      '<g class="ac-gotas" fill="#FFF3C4">' + gotas.map(([x, y], i) => '<circle class="g' + (i + 1) + '" cx="' + x + '" cy="' + y + '" r="' + (1.4 + (i % 3) * 0.4) + '"/>').join('') + '</g>' +
      '<rect x="34" y="132" width="252" height="15" fill="#2C2A28"/><circle cx="66" cy="139.5" r="4" fill="#8F8A84"/><circle cx="254" cy="139.5" r="4" fill="#8F8A84"/>' +
      '<rect x="48" y="147" width="10" height="18" fill="#2C2A28"/><rect x="262" y="147" width="10" height="18" fill="#2C2A28"/>' +
      '<g class="ac-gas">' + [86, 110, 134, 158, 182, 206, 230].map((x, i) => '<path class="ac-gas-chama q' + (i % 3) + '" d="M' + x + ' 160c-5-5-3-10 0-15 3 5 5 10 0 15z" fill="#4C8DFF"/>').join('') + '</g>' +
      '<g transform="translate(276 104) rotate(-24)"><rect x="-4" y="-34" width="8" height="30" rx="4" fill="#3A2A1E"/><rect x="-11" y="-6" width="22" height="16" rx="3" fill="#B8BDC3"/></g></svg>';
  }
  // pizza pronta: a caixa fecha com a pizza dentro e ganha o selo "pronto"
  function cenaCaixa(v) {
    const pizza = aninha(desenhoPedido(v), 104, 104, 112, 32, 'preserveAspectRatio="none"');
    return '<svg viewBox="0 0 320 180" class="ac-svg ac-caixa-cena">' +
      '<ellipse class="ac-sombra" cx="160" cy="162" rx="104" ry="8"/>' +
      '<g class="ac-vapor-caixa" fill="none" stroke="#B9B1A6" stroke-width="3.5" stroke-linecap="round"><path class="v1" d="M128 96c-6-8 6-14 0-22s6-12 2-20"/><path class="v2" d="M160 92c-6-8 6-14 0-22s6-12 2-20"/><path class="v3" d="M192 96c-6-8 6-14 0-22s6-12 2-20"/></g>' +
      '<path class="ac-tampa-dentro" d="M96 104h128l10-66H86z" fill="#F1DDAE" stroke="#B9783A" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M96 104h128l20 36H76z" fill="#E9D2A4" stroke="#B9783A" stroke-width="2.5" stroke-linejoin="round"/>' + pizza +
      '<path d="M76 140h168v16H76z" fill="#D9B47E" stroke="#B9783A" stroke-width="2.5" stroke-linejoin="round"/><path d="M146 146h28" stroke="#B9783A" stroke-width="3" stroke-linecap="round"/>' +
      '<g class="ac-tampa-fora"><path d="M96 104h128l20 36H76z" fill="#E2C48E" stroke="#B9783A" stroke-width="2.5" stroke-linejoin="round"/><path d="M76 140h168v6H76z" fill="#D2AE77" stroke="#B9783A" stroke-width="2"/>' +
      '<ellipse class="ac-marca" cx="160" cy="122" rx="20" ry="11"/><text x="160" y="127" text-anchor="middle" font-size="14" font-weight="800" class="ac-marca-txt">' + inicialLoja() + '</text></g>' +
      '<g class="ac-selo" transform="translate(222 112)"><g><rect x="-34" y="-12" width="68" height="24" rx="12"/><text y="5" text-anchor="middle" font-size="12" font-weight="800" letter-spacing="1">PRONTO</text></g></g></svg>';
  }
  // lanche pronto: o lanche cai na sacola, a aba dobra e o selo fecha
  function cenaSacola(v) {
    const lanche = aninha(desenhoPedido(v), 116, 18, 88, 70, 'class="ac-sacola-lanche"');
    return '<svg viewBox="0 0 320 180" class="ac-svg ac-sacola">' +
      '<ellipse class="ac-sombra" cx="160" cy="164" rx="86" ry="7"/>' +
      '<path class="ac-aba-dentro" d="M104 40h112l4 30H100z" fill="#C8A574" stroke="#9E7A47" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M104 70h112v8H104z" fill="#B48E5B"/>' +
      '<g class="ac-cai">' + lanche + '</g>' +
      '<path d="M100 70h120l8 88H92z" fill="#D9B98C" stroke="#9E7A47" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M112 92c0 14 10 24 24 24" fill="none" stroke="#C3A06F" stroke-width="2" opacity=".7"/><ellipse class="ac-marca" cx="160" cy="118" rx="17" ry="17"/><text x="160" y="124" text-anchor="middle" font-size="16" font-weight="800" class="ac-marca-txt">' + inicialLoja() + '</text>' +
      '<path class="ac-aba-fora" d="M100 70h120l-4 22H104z" fill="#C8A574" stroke="#9E7A47" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<g class="ac-selo" transform="translate(160 86)"><g><rect x="-34" y="-12" width="68" height="24" rx="12"/><text y="5" text-anchor="middle" font-size="12" font-weight="800" letter-spacing="1">PRONTO</text></g></g></svg>';
  }
  const MOTO_CAIXA = () => LANCHE
    ? '<rect x="-10" y="-7" width="7.4" height="6.4" rx="1.2" fill="#FBF4E6" stroke="#C8952E" stroke-width=".8"/><path d="M-8.8 -3.6a2.5 1.7 0 0 1 5 0z" fill="#E2A24C"/><rect x="-8.9" y="-3.4" width="5.2" height=".9" fill="#5E2E16"/><path d="M-8.9 -2.4h5.2" stroke="#D69440" stroke-width=".8"/>'
    : '<rect x="-10" y="-7" width="7.4" height="6.4" rx="1.2" fill="#FBF4E6" stroke="#C8952E" stroke-width=".8"/><path d="M-8.6,-5.2 L-4.4,-4.6 L-6.7,-2 Z" fill="#E9A23B"/>';
  const RODA = (x) => '<g class="ac-roda"><circle cx="' + x + '" cy="5" r="2.8" fill="#2A201B"/><circle cx="' + x + '" cy="5" r="1.9" fill="none" stroke="#6F655C" stroke-width=".35"/><path d="M' + (x - 1.8) + ' 5h3.6M' + x + ' 3.2v3.6M' + (x - 1.3) + ' 3.7l2.6 2.6M' + (x - 1.3) + ' 6.3l2.6-2.6" stroke="#B9B1A6" stroke-width=".35"/><circle cx="' + x + '" cy="5" r=".7" fill="#B9B1A6"/></g>';
  // a moto andando: cidade em duas camadas (paralaxe), faixa da rua, rodas girando, linhas de velocidade e fumacinha
  function cenaMoto() {
    const id = uid();
    const casas = (k) => '<g transform="translate(' + k * 320 + ' 0)"><rect x="18" y="58" width="44" height="54" rx="4" fill="#E9D2A4"/><path d="M14 62 L40 40 L66 62Z" fill="#C1121F" opacity=".75"/><rect x="34" y="84" width="12" height="28" fill="#B9783A"/><circle cx="104" cy="88" r="18" fill="#2E7D4F" opacity=".8"/><rect x="101" y="96" width="6" height="18" fill="#7A5230"/><rect x="146" y="46" width="58" height="66" rx="4" fill="#EAD7B2"/><rect x="156" y="58" width="12" height="12" fill="#FBF4E6"/><rect x="180" y="58" width="12" height="12" fill="#FBF4E6"/><rect x="156" y="80" width="12" height="12" fill="#FBF4E6"/><rect x="180" y="80" width="12" height="12" fill="#FBF4E6"/><circle cx="246" cy="92" r="14" fill="#2E7D4F" opacity=".7"/><rect x="243" y="98" width="6" height="16" fill="#7A5230"/><rect x="272" y="66" width="40" height="46" rx="4" fill="#E9D2A4"/><path d="M268 70 L292 52 L316 70Z" fill="#0F4D23" opacity=".7"/></g>';
    const predios = (k) => '<g transform="translate(' + k * 320 + ' 0)"><rect x="6" y="40" width="34" height="72"/><rect x="44" y="22" width="26" height="90"/><rect x="92" y="48" width="40" height="64"/><rect x="150" y="30" width="30" height="82"/><rect x="188" y="52" width="44" height="60"/><rect x="246" y="26" width="28" height="86"/><rect x="282" y="44" width="34" height="68"/></g>';
    return '<svg viewBox="0 0 320 170" class="ac-svg ac-moto"><defs><clipPath id="' + id + '"><rect x="0" y="0" width="320" height="170" rx="18"/></clipPath></defs><g clip-path="url(#' + id + ')">' +
      '<rect class="ac-ceu" width="320" height="170"/><circle class="ac-sol" cx="262" cy="36" r="16"/>' +
      '<g class="ac-longe">' + predios(0) + predios(1) + '</g>' +
      '<g class="ac-perto">' + casas(0) + casas(1) + '</g>' +
      '<rect y="110" width="320" height="4" fill="#CFC3AE"/><rect y="114" width="320" height="56" fill="#5B514A"/><line class="ac-faixa" x1="0" x2="640" y1="144" y2="144" stroke="#FBF4E6" stroke-width="4" stroke-dasharray="22 18"/>' +
      '<g class="ac-vento" stroke="#FBF4E6" stroke-width="3" stroke-linecap="round"><line x1="92" x2="116" y1="112" y2="112"/><line x1="80" x2="110" y1="124" y2="124"/><line x1="96" x2="114" y1="136" y2="136"/></g>' +
      '<g class="ac-escape" fill="#D8D0C4"><circle cx="118" cy="138" r="3"/><circle cx="118" cy="138" r="3"/></g>' +
      '<g transform="translate(150 120) scale(3.4)"><g class="ac-moto-corpo"><ellipse cy="7.6" rx="9" ry="1.6" fill="#2B1A0E" opacity=".25"/>' + RODA(-5.5) + RODA(6) +
      '<path d="M-7.5,4 C-7.5,1 -4.5,0 -1.5,0 L4,0 L6.8,-3.4 L8.3,-2.6 L6,2 L4.6,4.2 Z" fill="#C1121F"/>' + MOTO_CAIXA() +
      '<path d="M-1.4,-0.6 C-1.4,-5 0.8,-7.6 2.8,-7.6 C4.4,-7.6 5,-6 4.6,-4.4 L3.6,-0.6 Z" fill="#0F4D23"/><path d="M4,-5.2 L7.2,-3.2" stroke="#0F4D23" stroke-width="1.5" stroke-linecap="round"/><circle cx="3.2" cy="-9.6" r="2.7" fill="#C1121F"/><path d="M4.4,-10.6 A2.7,2.7 0 0 1 5.9,-9.4" stroke="#FFFDF7" stroke-width=".8" fill="none"/></g></g>' +
      '</g></svg>';
  }
  // fim: o pedido servido, o selo de "chegou" e brilhos (a festa de confete sai do PPEfeitos)
  function cenaFim(v) {
    const arte = desenhoPedido(v);
    return '<div class="ac-fim">' +
      '<svg viewBox="0 0 320 180" class="ac-svg ac-fim-fundo" aria-hidden="true"><ellipse class="ac-sombra" cx="160" cy="164" rx="84" ry="8"/>' +
      (LANCHE ? '' : '<ellipse cx="160" cy="150" rx="82" ry="16" fill="#C9955B"/><ellipse cx="160" cy="146" rx="82" ry="16" fill="#DDB07A"/>') +
      '<g class="ac-brilhos" fill="#F1C766"><path d="M62 54l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path d="M258 42l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4z"/><path d="M250 112l2 4.6 4.6 2-4.6 2-2 4.6-2-4.6-4.6-2 4.6-2z"/><path d="M74 118l2 4.6 4.6 2-4.6 2-2 4.6-2-4.6-4.6-2 4.6-2z"/></g></svg>' +
      '<div class="ac-fim-arte' + (LANCHE ? ' ac-arte-lanche' : '') + '">' + arte + '</div>' +
      '<span class="ac-fim-selo" aria-hidden="true">' + ICO.check + '</span></div>';
  }
  function cenaCancelado() {
    return '<svg viewBox="0 0 300 170" class="ac-svg ac-cancel"><path d="M70 92 L230 92 L218 150 L82 150 Z" fill="#E5E1DA" stroke="#9C948A" stroke-width="3" stroke-linejoin="round"/><rect x="66" y="80" width="168" height="16" rx="4" fill="#EEEAE4" stroke="#9C948A" stroke-width="3"/><path d="M132 106 L168 138 M168 106 L132 138" stroke="#9C948A" stroke-width="6" stroke-linecap="round"/></svg>';
  }
  function tipoCena(v) {
    switch (v.status) {
      case 'novo': return 'zap';
      case 'preparo': return LANCHE ? 'montagem' : window.PizzaioloCena && window.gsap ? 'cozinha' : 'forno';
      case 'forno': return LANCHE ? 'chapa' : 'forno';
      case 'saiu': return v.rastreio && A.moto && !A.semMapa ? 'mapa' : 'moto';
      case 'pronto': return 'caixa';
      case 'concluido': return 'fim';
      case 'cancelado': return 'cancelado';
      default: return 'zap';
    }
  }
  const CENAS = {
    zap: cenaZap,
    cozinha: () => '<svg viewBox="168 6 300 226" class="ac-svg ac-cozinha"></svg>',
    montagem: cenaMontagem,
    forno: cenaForno,
    chapa: cenaChapa,
    caixa: (v) => (LANCHE ? cenaSacola(v) : cenaCaixa(v)),
    moto: cenaMoto,
    mapa: () => '<div class="ac-mapa" id="acMapa" role="img" aria-label="Mapa com a posição do entregador e o seu endereço"></div><div class="ac-eta" id="acEta"></div><button type="button" class="ac-centra" id="acCentra" data-ac="centrar" hidden>Centralizar</button>',
    fim: cenaFim,
    cancelado: cenaCancelado
  };
  // troca de cena: a anterior sai (zoom quando entra no forno/chapa, deslizando nas outras) e a nova entra com mola
  function sai(q, tipo) {
    q.classList.add('sai');
    q.setAttribute('aria-hidden', 'true');
    let foi = false;
    const fim = () => { if (foi) return; foi = true; if (q._parar) { try { q._parar(); } catch (e) { /* já parado */ } } q.remove(); };
    if (!anima()) { fim(); return; }
    setTimeout(fim, 1400); // aba em segundo plano: não deixa quadros velhos acumulando
    const zoom = tipo === 'forno' || tipo === 'chapa';
    q.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: zoom ? 'scale(1.4)' : 'translateX(-28px) scale(.97)' }], { duration: ms(zoom ? 460 : 320), easing: 'cubic-bezier(.55,0,.75,.2)', fill: 'forwards' }).finished.then(fim, fim);
  }
  function entra(q, tipo, primeira) {
    if (!anima()) return;
    const zoom = tipo === 'forno' || tipo === 'chapa';
    const de = primeira ? 'scale(.94)' : zoom ? 'scale(.8)' : 'translateX(30px) scale(.97)';
    q.animate([{ opacity: 0, transform: de }, { opacity: 1, transform: 'none' }], { duration: ms(primeira ? 520 : 640), delay: primeira ? 0 : ms(zoom ? 200 : 150), easing: mov().mola, fill: 'backwards' });
  }
  function montaCena(v, aoVivo) {
    const tipo = tipoCena(v);
    const box = $('#acomp .ac-cena');
    if (!box) return;
    if (A.cena === tipo) {
      if (tipo === 'mapa' && MP.destino && v.destino) { const d = MP.destino.getLatLng(); if (d.lat !== v.destino.lat || d.lng !== v.destino.lng) MP.destino.setLatLng([v.destino.lat, v.destino.lng]); }
      const sinal = $('.ac-sinal', box);
      if (sinal) sinal.hidden = !v.rastreio;
      return;
    }
    const primeira = !A.cena;
    A.cena = tipo;
    box.className = 'ac-cena cena-' + tipo + (anima() ? ' viva' : '');
    const velhos = $$('.ac-quadro', box).filter((x) => !x.classList.contains('sai'));
    const q = document.createElement('div');
    q.className = 'ac-quadro q-' + tipo;
    if (tipo !== 'mapa') q.setAttribute('aria-hidden', 'true');
    q.innerHTML = CENAS[tipo](v) + (tipo === 'moto' ? '<span class="ac-sinal"' + (v.rastreio ? '' : ' hidden') + '><i aria-hidden="true"></i>Conectando ao GPS do entregador…</span>' : '');
    box.appendChild(q);
    velhos.forEach((x) => sai(x, tipo));
    entra(q, tipo, primeira);
    if (tipo === 'cozinha' && window.PizzaioloCena) {
      try {
        const f = window.PizzaioloCena.criarForninho($('svg', q), { animar: anima() });
        if (f.iniciar) f.iniciar();
        if (anima()) setTimeout(() => { if (f.ativo) f.reagir('oi'); }, 700);
        q._parar = () => f.parar();
      } catch (e) { /* sem a cena dos pizzaiolos */ }
    }
    if (tipo === 'mapa') { q._parar = paraMapa; iniciaMapa(v, q); }
    if (tipo === 'fim') festaFim(v, q, aoVivo);
  }
  function festaFim(v, q, aoVivo) {
    let ja = false;
    const chave = 'pp-festa-' + A.token;
    try { ja = sessionStorage.getItem(chave) === '1'; } catch (e) { ja = false; }
    const ultima = (v.historico || []).slice(-1)[0];
    const recente = ultima && Date.now() - Date.parse(ultima.em) < 10 * 60e3;
    if (ja || !(aoVivo || recente)) return;
    try { sessionStorage.setItem(chave, '1'); } catch (e) { /* sem storage */ }
    setTimeout(() => {
      if (!document.contains(q) || !EF()) return;
      EF().festa($('.ac-fim-arte', q) || q, { qtd: 46 });
      EF().vibra([60, 40, 60, 40, 160]);
    }, ms(420));
  }

  /* ---------------- mapa ao vivo do entregador (Leaflet + OpenStreetMap, carregados só quando o pedido sai) ---------------- */
  const MP = { mapa: null, moto: null, destino: null, rastro: null, brilho: null, reta: null, pos: null, raf: 0, ultimaT: 0, angulo: null, seguindo: true, auto: false, perto: false };
  let leafletP = null;
  function carregaLeaflet() {
    if (window.L && window.L.map) return Promise.resolve(window.L);
    if (!leafletP) leafletP = new Promise((ok, falha) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
      const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
      s.onload = () => ok(window.L); s.onerror = () => { leafletP = null; falha(new Error('mapa')); };
      document.head.appendChild(s);
    });
    return leafletP;
  }
  const rad = (g) => (g * Math.PI) / 180;
  function metros(a, b) { const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2; return 2 * 6371000 * Math.asin(Math.sqrt(h)); }
  function rumoEntre(a, b) { const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat)); const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng)); return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; }
  const MOTO_MINI = () => '<svg viewBox="-12 -13 24 22" aria-hidden="true"><g><circle cx="-5.5" cy="5" r="2.8" fill="#2A201B"/><circle cx="-5.5" cy="5" r="1.1" fill="#B9B1A6"/><circle cx="6" cy="5" r="2.8" fill="#2A201B"/><circle cx="6" cy="5" r="1.1" fill="#B9B1A6"/>' +
    '<path d="M-7.5,4 C-7.5,1 -4.5,0 -1.5,0 L4,0 L6.8,-3.4 L8.3,-2.6 L6,2 L4.6,4.2 Z" fill="#C1121F"/>' + MOTO_CAIXA() +
    '<path d="M-1.4,-0.6 C-1.4,-5 0.8,-7.6 2.8,-7.6 C4.4,-7.6 5,-6 4.6,-4.4 L3.6,-0.6 Z" fill="#0F4D23"/><path d="M4,-5.2 L7.2,-3.2" stroke="#0F4D23" stroke-width="1.5" stroke-linecap="round"/><circle cx="3.2" cy="-9.6" r="2.7" fill="#C1121F"/></g></svg>';
  function paraMapa() {
    cancelAnimationFrame(MP.raf);
    if (MP.mapa) { try { MP.mapa.remove(); } catch (e) { /* já removido */ } }
    Object.assign(MP, { mapa: null, moto: null, destino: null, rastro: null, brilho: null, reta: null, pos: null, raf: 0, ultimaT: 0, angulo: null, seguindo: true, auto: false, perto: false });
  }
  function girar(rumo) {
    if (rumo == null || !Number.isFinite(+rumo) || !MP.moto) return;
    const el = MP.moto.getElement();
    if (!el) return;
    // caminho mais curto: de 350° para 10° gira 20°, não 340°
    MP.angulo = MP.angulo == null ? +rumo : MP.angulo + ((((+rumo - MP.angulo) % 360) + 540) % 360) - 180;
    const seta = el.querySelector('.mp-seta');
    if (seta) seta.style.transform = 'rotate(' + MP.angulo + 'deg)';
    el.classList.toggle('oeste', ((MP.angulo % 360) + 360) % 360 > 180);
  }
  function enquadra(animado) {
    if (!MP.mapa || !MP.pos) return;
    const L = window.L;
    const pts = [[MP.pos.lat, MP.pos.lng]];
    if (MP.destino) { const d = MP.destino.getLatLng(); pts.push([d.lat, d.lng]); }
    MP.auto = true;
    const op = { paddingTopLeft: [40, 64], paddingBottomRight: [40, 34], maxZoom: 16 };
    if (pts.length === 1) MP.mapa.setView(pts[0], 16, { animate: !!animado });
    else if (animado && anima()) MP.mapa.flyToBounds(L.latLngBounds(pts), Object.assign({ duration: 1.1 }, op));
    else MP.mapa.fitBounds(L.latLngBounds(pts), op);
  }
  // chip de distância e tempo (e a previsão do anel passa a usar o GPS)
  function infoEntrega(p) {
    const box = $('#acEta');
    if (!box || !MP.pos) return;
    const dest = MP.destino && MP.destino.getLatLng();
    const velho = p && p.t && Date.now() - p.t > 90e3;
    const sinal = velho ? ' · sinal de ' + Math.round((Date.now() - p.t) / 60000) + ' min atrás' : '';
    if (!dest) { box.innerHTML = '<b>A caminho</b><span>' + (velho ? 'último sinal há ' + Math.round((Date.now() - p.t) / 60000) + ' min' : 'posição ao vivo') + '</span>'; return; }
    // a distância é do sinal mais novo (a moto no mapa ainda está deslizando até ele)
    const aqui = p && Number.isFinite(+p.lat) && Number.isFinite(+p.lng) ? { lat: +p.lat, lng: +p.lng } : MP.pos;
    const d = metros(aqui, dest);
    const vel = p && p.vel > 2 ? Math.max(4, Math.min(16, p.vel)) : 6.9; // ~25 km/h na cidade
    const min = Math.max(1, Math.round((d * 1.3) / vel / 60));
    const perto = d < 180;
    A.etaMapa = { min: perto ? 1 : min, em: Date.now() };
    box.classList.toggle('perto', perto);
    box.innerHTML = perto ? '<b>Chegando!</b><span>na sua rua</span>' : '<b>' + min + ' min</b><span>' + (d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d / 10) * 10 + ' m') + sinal + '</span>';
    if (A.ultimo) desenhaPrevisao(A.ultimo, false);
    if (perto && !MP.perto) {
      MP.perto = true;
      if (EF()) EF().vibra([200, 80, 200]);
      if (A.aviso === 'pagina' && document.hidden) notificaPagina('O entregador está chegando!', 'Pedido ' + (A.ultimo ? A.ultimo.codigo : ''));
    }
  }
  function iniciaMapa(v, q) {
    const el = $('.ac-mapa', q);
    if (!el || !A.moto) return;
    carregaLeaflet().then((L) => {
      if (!document.contains(el) || A.cena !== 'mapa' || !A.moto) return;
      paraMapa();
      const m = L.map(el, { zoomControl: false, scrollWheelZoom: false, zoomSnap: 0.25, attributionControl: true, keyboard: false });
      m.attributionControl.setPrefix('');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
      MP.mapa = m;
      const poeLoja = () => L.marker([A.loja.lat, A.loja.lng], { icon: L.divIcon({ className: 'mp-loja', html: '<span>' + inicialLoja() + '</span>', iconSize: [30, 30], iconAnchor: [15, 15] }), interactive: false, keyboard: false }).addTo(m);
      if (A.loja) poeLoja();
      else { // o pedido saiu com a página aberta: o local da loja vem junto da posição, na consulta
        const t = A.token;
        api('GET', '/api/acompanhar/' + t).then((x) => { if (x.loja && A.token === t && MP.mapa === m) { A.loja = x.loja; poeLoja(); } }).catch(() => {});
      }
      if (v.destino) MP.destino = L.marker([v.destino.lat, v.destino.lng], { icon: L.divIcon({ className: 'mp-casa', html: '<i class="mp-casa-pulso"></i><svg viewBox="0 0 40 48" aria-hidden="true"><path class="mp-casa-gota" d="M20 47C20 47 3 29 3 17A17 17 0 0 1 37 17C37 29 20 47 20 47Z"/><path d="M12 19 20 12l8 7v8h-5v-5h-6v5h-5z" fill="#fff"/></svg>', iconSize: [40, 48], iconAnchor: [20, 46] }), interactive: false, keyboard: false }).addTo(m);
      // rastro: um traço largo e suave por baixo e o tracejado por cima, nas cores do template. Em canvas: o CSS da
      // página (".ac-cena svg{width:100%}") deformaria o SVG do Leaflet, e o canvas redesenha mais leve a cada quadro
      const tinta = (nome, padrao) => (getComputedStyle(document.documentElement).getPropertyValue(nome) || '').trim() || padrao;
      const verde = tinta('--verde', '#0F4D23'), tomate = tinta('--tomate', '#C1121F');
      const tela = L.canvas({ padding: 0.4 });
      MP.brilho = L.polyline([], { renderer: tela, color: verde, weight: 10, opacity: 0.2, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(m);
      MP.rastro = L.polyline([], { renderer: tela, color: verde, weight: 4, opacity: 0.95, lineCap: 'round', lineJoin: 'round', dashArray: '1 9', interactive: false }).addTo(m);
      MP.reta = L.polyline([], { renderer: tela, color: tomate, weight: 2.5, opacity: 0.5, dashArray: '6 8', interactive: false }).addTo(m);
      MP.pos = { lat: A.moto.lat, lng: A.moto.lng };
      MP.moto = L.marker([MP.pos.lat, MP.pos.lng], { icon: L.divIcon({ className: 'mp-moto', html: '<i class="mp-pulso"></i><span class="mp-seta"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 1 41 13H23Z"/></svg></span><span class="mp-bolha">' + MOTO_MINI() + '</span>', iconSize: [64, 64], iconAnchor: [32, 32] }), zIndexOffset: 1000, interactive: false, keyboard: false }).addTo(m);
      MP.rastro.addLatLng(MP.pos); MP.brilho.addLatLng(MP.pos);
      if (MP.destino) MP.reta.setLatLngs([MP.pos, MP.destino.getLatLng()]);
      enquadra(false);
      m.on('moveend', () => { MP.auto = false; });
      m.on('dragstart', () => { MP.seguindo = false; const b = $('#acCentra'); if (b) b.hidden = false; });
      if (A.moto.rumo != null) girar(A.moto.rumo);
      infoEntrega(A.moto);
    }).catch(() => { A.semMapa = true; A.cena = null; if (A.ultimo) montaCena(A.ultimo); });
  }
  // a moto desliza no tempo entre um sinal e outro (anda sem parar em vez de pular) e aponta para onde vai
  function moveMoto(p) {
    if (!MP.mapa || !MP.moto) return;
    const de = MP.pos || { lat: p.lat, lng: p.lng }, para = { lat: p.lat, lng: p.lng };
    const agora = performance.now();
    const dur = Math.max(700, Math.min(5200, MP.ultimaT ? (agora - MP.ultimaT) * 0.95 : 1200));
    MP.ultimaT = agora;
    const d = metros(de, para);
    if (p.rumo != null && (p.vel == null || p.vel > 1.2)) girar(p.rumo); else if (d > 6) girar(rumoEntre(de, para));
    cancelAnimationFrame(MP.raf);
    const poe = (q) => {
      MP.pos = q; MP.moto.setLatLng(q);
      if (MP.destino) MP.reta.setLatLngs([q, MP.destino.getLatLng()]);
      const l = MP.rastro.getLatLngs(); // o rastro acompanha a moto, sem esperar o próximo sinal
      if (l.length > 1) { l[l.length - 1] = L_(q); MP.rastro.setLatLngs(l); MP.brilho.setLatLngs(l); }
    };
    MP.rastro.addLatLng(de); MP.brilho.addLatLng(de); // ponto que se move com a moto
    if (MP.rastro.getLatLngs().length > 600) { const l = MP.rastro.getLatLngs().slice(-400); MP.rastro.setLatLngs(l); MP.brilho.setLatLngs(l); }
    if (!anima() || d < 0.5) poe(para);
    else {
      const t0 = performance.now();
      const passo = (t) => {
        const k = Math.min(1, (t - t0) / dur);
        poe({ lat: de.lat + (para.lat - de.lat) * k, lng: de.lng + (para.lng - de.lng) * k });
        if (k < 1) MP.raf = requestAnimationFrame(passo);
      };
      MP.raf = requestAnimationFrame(passo);
    }
    infoEntrega(p);
    if (MP.seguindo && !MP.auto) { const b = MP.mapa.getBounds().pad(-0.12); if (!b.contains([para.lat, para.lng])) enquadra(true); }
  }
  const L_ = (q) => (window.L ? window.L.latLng(q.lat, q.lng) : q);
  function recebeMoto(p) {
    A.moto = p;
    const v = A.ultimo;
    if (!v || v.status !== 'saiu' || !v.rastreio) return;
    if (A.cena !== 'mapa' && !A.semMapa) montaCena(v, true);
    else moveMoto(p);
  }

  /* ---------------- linha do tempo: enche com mola ---------------- */
  // mola de verdade (CSS linear()) quando o navegador entende; senão a curva com quique da família do template
  let curvaMola = null;
  function mola() {
    const f = mov().forca || 1;
    if (curvaMola && curvaMola.f === f) return curvaMola.v;
    let v = mov().mola;
    try {
      if (window.CSS && CSS.supports && CSS.supports('animation-timing-function', 'linear(0, 1)')) {
        const z = Math.max(0.3, Math.min(0.8, 0.46 / f)), w = 13, wd = w * Math.sqrt(1 - z * z), pts = [];
        for (let i = 0; i <= 40; i++) { const t = (i / 40) * 1.1; pts.push((1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t))).toFixed(3)); }
        pts[pts.length - 1] = '1';
        v = 'linear(' + pts.join(', ') + ')';
      }
    } catch (e) { /* fica a curva */ }
    curvaMola = { f, v };
    return v;
  }
  function montaPassos(modo) {
    const box = $('#acomp .ac-passos-box');
    if (!box || box.dataset.modo === modo) return;
    box.dataset.modo = modo;
    const passos = PASSOS[modo] || PASSOS.entrega;
    box.innerHTML = '<div class="ac-trilho" aria-hidden="true"><i class="ac-trilho-enche"></i></div>' +
      '<ol class="ac-passos ac-mola">' + passos.map(([s, n]) => '<li data-st="' + s + '"><i aria-hidden="true"></i><span>' + esc(n) + '</span><time></time></li>').join('') + '</ol>' +
      '<ol class="ac-passos ac-sonda" aria-hidden="true"><li></li><li></li><li class="feito"></li></ol>';
    A.enche = null;
    // as cores e a espessura da linha vêm do template (o que ele dá para os trechos da linha do tempo)
    const sonda = $('.ac-sonda', box).children;
    try {
      const base = getComputedStyle(sonda[1], '::before'), cheio = getComputedStyle(sonda[2], '::before');
      const ok = (c) => c && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(c);
      if (ok(base.backgroundColor)) box.style.setProperty('--ac-trilho-cor', base.backgroundColor);
      if (ok(cheio.backgroundColor)) box.style.setProperty('--ac-enche-cor', cheio.backgroundColor);
      const h = parseFloat(base.height);
      if (h > 0 && h < 12) box.style.setProperty('--ac-trilho-h', h + 'px');
    } catch (e) { /* fica o padrão */ }
  }
  // posição pelo layout (offset*), não pela tela: a janela pode estar no meio da animação de entrada (escala)
  function posEm(el, ate) { let x = 0, y = 0; while (el && el !== ate) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; } return el === ate ? { x, y } : null; }
  function posicionaTrilho() {
    const box = $('#acomp .ac-passos-box'), tr = box && $('.ac-trilho', box);
    if (!tr) return;
    const pts = $$('.ac-mola > li > i', box);
    if (pts.length < 2 || !pts[0].offsetWidth) return;
    const a = posEm(pts[0], box), b = posEm(pts[pts.length - 1], box);
    if (!a || !b) return;
    const w = pts[0].offsetWidth / 2, h = pts[0].offsetHeight / 2;
    tr.style.left = (a.x + w) + 'px';
    tr.style.width = (b.x - a.x) + 'px';
    tr.style.top = (a.y + h) + 'px';
  }
  function atualizaPassos(v, animar) {
    montaPassos(v.modo === 'retirada' ? 'retirada' : 'entrega');
    const box = $('#acomp .ac-passos-box');
    const lis = $$('.ac-mola > li', box);
    const idx = v.status === 'cancelado' ? -1 : lis.findIndex((li) => li.dataset.st === v.status);
    $('.ac-mola', box).classList.toggle('cancelado', v.status === 'cancelado');
    const novos = [];
    lis.forEach((li, i) => {
      const estado = idx < 0 ? '' : i < idx || (i === idx && v.status === 'concluido') ? 'feito' : i === idx ? 'agora' : '';
      const era = li.className;
      li.className = estado;
      if (i === idx) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      const h = (v.historico || []).filter((x) => x.status === li.dataset.st).pop();
      $('time', li).textContent = h && estado ? hhmm(h.em) : '';
      li.setAttribute('aria-label', $('span', li).textContent + (estado === 'feito' ? ': feito' : estado === 'agora' ? ': agora' : '') + (h && estado ? ', às ' + hhmm(h.em) : ''));
      if (estado && !era) novos.push(li);
    });
    posicionaTrilho();
    const para = idx <= 0 ? 0 : idx / (lis.length - 1);
    const f = $('.ac-trilho-enche', box);
    const de = A.enche == null ? 0 : A.enche;
    A.enche = para;
    f.getAnimations().forEach((a) => a.cancel());
    f.style.transform = 'scaleX(' + para + ')';
    if (!animar || !anima()) return;
    const dur = ms(1200);
    if (Math.abs(para - de) > 0.001) f.animate([{ transform: 'scaleX(' + de + ')' }, { transform: 'scaleX(' + para + ')' }], { duration: dur, easing: mola() });
    // cada bolinha alcançada dá um pulinho quando a linha chega nela
    novos.forEach((li) => {
      const i = lis.indexOf(li), pos = lis.length > 1 ? i / (lis.length - 1) : 0;
      const atraso = para > de ? Math.max(0, (pos - de) / (para - de)) * dur * 0.42 : 0;
      $('i', li).animate([{ transform: 'scale(.55)' }, { transform: 'scale(1.3)', offset: 0.45 }, { transform: 'scale(1)' }], { duration: ms(560), delay: atraso, easing: 'ease-out' });
    });
  }

  /* ---------------- aviso no celular (Web Push) e aviso com a página aberta ---------------- */
  const AVISOS = 'pp-avisos';
  const suportaPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
  const suportaAviso = () => 'Notification' in window && window.isSecureContext;
  function chaveBytes(b64) {
    const s = atob(String(b64).replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(String(b64).length / 4) * 4, '='));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  }
  function mesmaChave(buf, bytes) {
    if (!buf) return true;
    const a = new Uint8Array(buf);
    return a.length === bytes.length && a.every((x, i) => x === bytes[i]);
  }
  async function ligaAvisos(token) {
    // a permissão precisa sair do toque da pessoa: é o primeiro passo
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') return perm === 'denied' ? 'bloqueado' : 'cancelou';
    if (!suportaPush()) return 'pagina';
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await Promise.race([navigator.serviceWorker.ready, new Promise((ok, falha) => setTimeout(() => falha(new Error('sw')), 10000))]);
      const k = chaveBytes((await api('GET', '/api/push/chave')).chave);
      let sub = await reg.pushManager.getSubscription();
      if (sub && sub.options && !mesmaChave(sub.options.applicationServerKey, k)) { await sub.unsubscribe().catch(() => {}); sub = null; }
      // o primeiro registro no serviço de push do navegador pode demorar: com prazo, o botão nunca fica preso
      if (!sub) sub = await Promise.race([reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }), new Promise((ok, falha) => setTimeout(() => falha(new Error('o serviço de push demorou')), 20000))]);
      await api('POST', '/api/push/inscrever', { token, inscricao: sub.toJSON() });
      gravaLista(AVISOS, lerLista(AVISOS).filter((t) => t !== token).concat(token).slice(-30));
      return 'push';
    } catch (e) {
      // navegador sem serviço de push (ou bloqueado): avisa enquanto a página estiver aberta
      console.warn('Aviso no celular indisponível:', e && e.message);
      return 'pagina';
    }
  }
  async function desligaAvisos(token) {
    gravaLista(AVISOS, lerLista(AVISOS).filter((t) => t !== token));
    try {
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/') : null;
      const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
      if (sub) await api('POST', '/api/push/sair', { token, endpoint: sub.endpoint });
    } catch (e) { /* sem conexão: o servidor apaga quando o pedido terminar */ }
  }
  function notificaPagina(titulo, corpo) {
    const op = { body: corpo, tag: 'acomp-' + A.token, lang: 'pt-BR' };
    // no Android só vale pelo service worker; no computador, direto
    const direto = () => { try { new Notification(titulo, op); } catch (e) { /* sem suporte */ } };
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration('/').then((r) => (r ? r.showNotification(titulo, op) : direto())).catch(direto);
    else direto();
  }
  function desenhaAvisar() {
    const b = $('#acomp .ac-avisar');
    if (!b) return;
    const v = A.ultimo;
    b.hidden = !v || FINAL(v.status) || !suportaAviso();
    if (b.hidden) return;
    const negado = Notification.permission === 'denied';
    const ligado = A.aviso;
    const aqui = CELULAR() ? 'neste celular' : 'neste aparelho';
    b.disabled = negado || A.ligando;
    b.setAttribute('aria-pressed', String(!!ligado));
    b.classList.toggle('ligado', !!ligado);
    const txt = A.ligando ? 'Ligando os avisos…' : negado ? 'Avisos bloqueados no navegador'
      : ligado === 'push' ? 'Avisos ligados ' + aqui : ligado === 'pagina' ? 'Avisos ligados enquanto a página estiver aberta'
        : CELULAR() ? 'Avisar no meu celular' : 'Avisar neste computador';
    b.innerHTML = (ligado ? ICO.sinoOk : ICO.sino) + '<span>' + txt + '</span>';
    b.title = ligado ? 'Toque para desligar os avisos deste pedido' : negado ? 'Libere as notificações deste site nas configurações do navegador' : 'Avisamos cada etapa do pedido, mesmo com o navegador fechado';
  }
  async function alternaAvisos() {
    const token = A.token;
    if (!token || A.ligando) return;
    if (A.aviso) {
      const era = A.aviso;
      A.aviso = false; desenhaAvisar();
      if (era === 'push') await desligaAvisos(token);
      if (C) C.toast('Avisos desligados para este pedido.');
      return;
    }
    A.ligando = true; desenhaAvisar();
    let r = 'pagina';
    try { r = await ligaAvisos(token); } catch (e) { r = 'pagina'; }
    A.ligando = false;
    if (A.token !== token) return;
    if (r === 'push' || r === 'pagina') {
      A.aviso = r;
      if (C) C.toast(r === 'push' ? 'Pronto! Avisamos cada etapa, mesmo com o navegador fechado.' : 'Pronto! Avisamos enquanto esta página estiver aberta.');
      const b = $('#acomp .ac-avisar');
      if (b && EF()) EF().pulo(b, 0.6);
    } else if (r === 'bloqueado' && C) C.toast('As notificações estão bloqueadas. Libere nas configurações do navegador.');
    desenhaAvisar();
  }
  // toque no aviso com o site aberto: o service worker pede para abrir o acompanhamento
  if ('serviceWorker' in navigator) {
    try {
      navigator.serviceWorker.addEventListener('message', (e) => {
        const d = e.data || {};
        if (d.pp !== 'acompanhar' || !d.url) return;
        try { const u = new URL(d.url, location.href); if (u.origin === location.origin && /^#acompanhar\/[A-Za-z0-9]{16,40}$/.test(u.hash) && location.hash !== u.hash) location.hash = u.hash; } catch (er) { /* link estranho */ }
      });
      if (navigator.serviceWorker.startMessages) navigator.serviceWorker.startMessages();
    } catch (e) { /* sem service worker */ }
  }

  /* ---------------- compartilhar o link do acompanhamento ---------------- */
  async function compartilhar() {
    const v = A.ultimo;
    if (!A.token) return;
    const url = location.origin + location.pathname + '#acompanhar/' + A.token;
    const loja = cfg().nome || '';
    const dados = { title: 'Pedido ' + (v ? v.codigo : '') + (loja ? ' · ' + loja : ''), text: 'Acompanhe meu pedido' + (loja ? ' da ' + loja : '') + ' ao vivo:', url };
    if (navigator.share && CELULAR()) {
      try { await navigator.share(dados); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch (e) {
      const t = document.createElement('textarea'); t.value = url; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0;left:-999px';
      document.body.appendChild(t); t.select();
      try { ok = document.execCommand('copy'); } catch (er) { ok = false; }
      t.remove();
    }
    if (C) C.toast(ok ? 'Link do acompanhamento copiado. É só colar e mandar.' : 'Não deu para copiar. O link é o endereço desta página.');
    const b = $('#acomp .ac-partilha');
    if (ok && b && EF()) EF().pulo(b, 0.6);
  }

  /* ---------------- a tela ---------------- */
  function mostraAcomp(v) {
    const box = $('#acomp');
    if (!box || box.hidden) return;
    const antes = A.ultimo;
    const mudou = !!(antes && antes.status !== v.status);
    const [tit, sub] = textosStatus(v);
    const loja = cfg();
    A.ultimo = v;
    $('.ac-cod', box).textContent = 'Pedido ' + v.codigo;
    const h = $('.ac-tit', box);
    if (h.textContent !== tit) {
      h.textContent = tit;
      if (mudou && anima()) h.animate([{ transform: 'translateY(12px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: ms(480), easing: mov().mola });
    }
    $('.ac-sub', box).textContent = sub;
    const n = (v.itens || []).reduce((s, i) => s + i.qtd, 0);
    const it = $('.ac-itens', box);
    const aberto = it.open;
    it.hidden = false;
    it.innerHTML = '<summary><span>' + n + ' ite' + (n === 1 ? 'm' : 'ns') + '</span><b>' + brl(v.total) + '</b></summary><ul>' + (v.itens || []).map((i) => '<li><b>' + i.qtd + 'x ' + esc(i.nome) + '</b>' + (i.detalhe ? ' <span>' + esc(i.detalhe) + '</span>' : '') + '</li>').join('') + '</ul>';
    it.open = aberto;
    $('.ac-falar', box).href = 'https://wa.me/55' + String(loja.whatsapp || '').replace(/\D/g, '') + '?text=' + encodeURIComponent('Olá! Sobre o meu pedido ' + v.codigo + ':');
    // saiu com entregador do app: a posição dele chega logo atrás do aviso; espera um instante para ir direto ao mapa
    clearTimeout(A.adia);
    if (mudou && v.status === 'saiu' && v.rastreio && !A.moto && !A.semMapa) A.adia = setTimeout(() => { if (A.ultimo === v) montaCena(v, mudou); }, 450);
    else montaCena(v, mudou);
    atualizaPassos(v, mudou || !antes);
    desenhaPrevisao(v, mudou);
    desenhaAvisar();
    if (window.PagarPP) PagarPP.desenha(box, v, A.token); // Pix ou cartão na conta da loja (pagar.js)
    document.title = tit + ' · Pedido ' + v.codigo;
    if (mudou) {
      const anuncio = $('.ac-anuncio', box);
      if (anuncio) anuncio.textContent = 'Pedido ' + v.codigo + ': ' + tit + ' ' + sub;
      if (EF()) EF().vibra(v.status === 'concluido' ? [60, 40, 60, 40, 160] : [120, 60, 120]);
      if (A.aviso === 'pagina' && document.hidden) notificaPagina(tit, 'Pedido ' + v.codigo + (loja.nome ? ' · ' + loja.nome : ''));
    }
    const pil = $('#ppPilula');
    if (pil && pil.dataset.token === A.token) desenhaPilula(pil, v);
    if (window.ExtrasPP) ExtrasPP.noAcompanhamento(box, A.token, v); // horário agendado e avaliação do pedido concluído
  }
  async function acompanhar(token) {
    await pronto;
    if (!servidor || !/^[A-Za-z0-9]{16,40}$/.test(token)) return false;
    const box = $('#acomp');
    if (!box) return false;
    if (A.token === token && !box.hidden) return true;
    paraTudo();
    Object.assign(A, { token, ultimo: null, cena: null, moto: null, loja: null, semMapa: false, enche: null, etaMapa: null, ligando: false });
    A.aviso = lerLista(AVISOS).includes(token) ? 'push' : false;
    if (!$('#acomp').contains(document.activeElement)) A.foco = document.activeElement;
    const loja = cfg();
    const logo = C.LOGOS && C.LOGOS.h ? '<img src="' + esc(C.LOGOS.h) + '" alt="' + esc(loja.nome || 'Loja') + '">' : '<b class="ac-nome-loja">' + esc(loja.nome || '') + '</b>';
    box.innerHTML = '<div class="ac-caixa" role="document"><header class="ac-topo">' + logo + '<button type="button" class="ac-fechar" data-ac="fechar" aria-label="Fechar e voltar ao site">×</button></header>' +
      '<div class="ac-cod-linha"><p class="ac-cod">Pedido</p><button type="button" class="ac-partilha" data-ac="compartilhar">' + ICO.partilha + '<span>Compartilhar</span></button></div>' +
      '<h2 class="ac-tit" id="acompTit">Buscando seu pedido…</h2><p class="ac-sub"></p>' +
      '<div class="ac-cena"></div>' +
      '<div class="ac-prev" hidden><div class="ac-anel" aria-hidden="true"><svg viewBox="0 0 48 48"><circle class="ac-anel-fundo" cx="24" cy="24" r="20"/><circle class="ac-anel-vai" cx="24" cy="24" r="20" pathLength="100"/></svg><span class="ac-anel-num"></span></div><div class="ac-prev-txt"><b class="ac-prev-tit"></b><span class="ac-prev-sub"></span></div></div>' +
      '<div class="ac-pagar" hidden></div>' + // pagar agora (pagar.js), só no pedido pago pelo site
      '<div class="ac-passos-box"></div>' +
      '<details class="ac-itens" hidden></details>' +
      '<div class="ac-botoes"><a class="btn btn-verde ac-falar" href="#" target="_blank" rel="noopener">Falar com a ' + LOJA_TXT + '</a><button type="button" class="btn btn-ghost ac-avisar" data-ac="avisar" aria-pressed="false" hidden></button></div>' +
      '<p class="ac-anuncio" role="status" aria-live="polite" aria-atomic="true"></p></div>';
    box.getAnimations().forEach((a) => a.cancel()); // a saída de um acompanhamento anterior
    box.hidden = false;
    document.documentElement.classList.add('acomp-aberto');
    if (anima()) {
      box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
      $('.ac-caixa', box).animate([{ transform: 'translateY(28px) scale(.98)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: ms(520), easing: mov().mola });
    }
    setTimeout(() => { const f = $('.ac-fechar', box); if (f && A.token === token) f.focus({ preventScroll: true }); }, 60);
    try {
      const v = await api('GET', '/api/acompanhar/' + token);
      if (A.token !== token) return true;
      A.moto = v.moto || null;
      A.loja = v.loja || (loja.lojaLat ? { lat: +loja.lojaLat, lng: +loja.lojaLng } : null);
      mostraAcomp(v);
      if (!FINAL(v.status)) A.desliga = ouve(token, { pedido: (x) => { if (A.token === token) mostraAcomp(x); }, moto: (p) => { if (A.token === token) recebeMoto(p); } });
      clearInterval(A.relogio);
      A.relogio = setInterval(() => { if (A.ultimo && !document.hidden) desenhaPrevisao(A.ultimo, false); }, 15000);
      // avisos ligados antes (outra visita): confere se a inscrição ainda existe neste navegador
      if (A.aviso === 'push' && suportaPush()) navigator.serviceWorker.getRegistration('/').then((r) => (r ? r.pushManager.getSubscription() : null)).then((s) => { if (!s && A.token === token) { A.aviso = false; desenhaAvisar(); } }).catch(() => {});
    } catch (e) {
      $('.ac-tit', box).textContent = e.status === 404 ? 'Não encontramos esse pedido' : 'Não deu para carregar agora';
      $('.ac-sub', box).textContent = e.status === 404 ? 'Confira o link que veio no WhatsApp.' : 'Tente de novo em alguns instantes.';
      const pa = $('.ac-partilha', box); if (pa) pa.hidden = true;
    }
    return true;
  }
  function paraTudo() {
    if (A.desliga) { A.desliga(); A.desliga = null; }
    clearInterval(A.relogio);
    clearTimeout(A.adia);
    $$('#acomp .ac-quadro').forEach((q) => { if (q._parar) { try { q._parar(); } catch (e) { /* já parado */ } } });
    paraMapa();
  }
  function fecharAcompanhamento() {
    const box = $('#acomp');
    if (!box || box.hidden || !A.token) return;
    paraTudo();
    A.token = null; A.cena = null; A.moto = null; A.ultimo = null;
    let fechou = false;
    const fim = () => {
      if (A.token || fechou) return; // abriu outro pedido durante a saída (ou já fechou)
      fechou = true;
      box.getAnimations().forEach((a) => a.cancel());
      box.hidden = true; box.innerHTML = '';
      document.documentElement.classList.remove('acomp-aberto');
      if (A.foco && A.foco.focus && document.contains(A.foco)) { try { A.foco.focus({ preventScroll: true }); } catch (e) { /* saiu da tela */ } }
    };
    document.title = tituloOriginal;
    if (/^#acompanhar\//.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    const cx = $('.ac-caixa', box);
    if (anima() && cx) {
      box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
      cx.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(18px) scale(.98)', opacity: 0 }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).finished.then(fim, fim);
      setTimeout(fim, 450); // aba em segundo plano: a animação pode não terminar, a janela fecha mesmo assim
    } else fim();
    pilula();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#acomp [data-ac]');
    if (!b) { if (e.target.id === 'acomp') fecharAcompanhamento(); return; }
    const a = b.dataset.ac;
    if (a === 'fechar') fecharAcompanhamento();
    else if (a === 'centrar') { MP.seguindo = true; b.hidden = true; enquadra(true); }
    else if (a === 'avisar') alternaAvisos();
    else if (a === 'compartilhar') compartilhar();
  });
  document.addEventListener('keydown', (e) => {
    const box = $('#acomp');
    if (!A.token || !box || box.hidden) return;
    if (e.key === 'Escape') { fecharAcompanhamento(); return; }
    if (e.key !== 'Tab') return;
    // o foco fica dentro da janela do acompanhamento
    const f = $$('button:not([disabled]), a[href], summary, [tabindex]:not([tabindex="-1"])', box).filter((x) => x.offsetParent !== null && !x.closest('[hidden]'));
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });
  window.addEventListener('resize', () => { if (A.token) posicionaTrilho(); });

  /* ======================= pílula "seu pedido", viva, para quem volta ao site ======================= */
  const P = { token: null, desliga: null };
  async function pilula() {
    await pronto;
    let ult = null;
    try { ult = JSON.parse(localStorage.getItem('pp-ultimoPedido') || 'null'); } catch (e) { ult = null; }
    const velha = !ult || Date.now() - ult.em > 10 * 3600e3;
    let el = $('#ppPilula');
    const tira = () => { if (P.desliga) { P.desliga(); P.desliga = null; } P.token = null; if (el) el.remove(); };
    if (!servidor || velha || !/^[A-Za-z0-9]{16,40}$/.test(String(ult.token || ''))) { tira(); return; }
    let v;
    try { v = await api('GET', '/api/acompanhar/' + ult.token); } catch (e) { tira(); return; }
    const ultima = (v.historico || []).slice(-1)[0];
    if (FINAL(v.status) && (!ultima || Date.now() - Date.parse(ultima.em) > 90 * 60e3)) { tira(); return; }
    el = $('#ppPilula');
    if (!el) {
      el = document.createElement('button');
      el.type = 'button'; el.id = 'ppPilula'; el.className = 'pp-pilula';
      el.addEventListener('click', () => { location.hash = '#acompanhar/' + el.dataset.token; });
      document.body.appendChild(el);
      if (anima()) el.animate([{ transform: 'translateY(30px) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: ms(560), delay: 800, fill: 'backwards', easing: mov().mola });
    }
    el.dataset.token = ult.token;
    desenhaPilula(el, v);
    // ao vivo: a mesma conexão do acompanhamento, se ele estiver aberto
    if (P.token !== ult.token) {
      if (P.desliga) P.desliga();
      P.token = ult.token; P.desliga = null;
      if (!FINAL(v.status)) P.desliga = ouve(ult.token, { pedido: (x) => { const p = $('#ppPilula'); if (p && p.dataset.token === ult.token) desenhaPilula(p, x); } });
    }
  }
  function desenhaPilula(el, v) {
    const passos = PASSOS[v.modo === 'retirada' ? 'retirada' : 'entrega'];
    const idx = passos.findIndex(([s]) => s === v.status);
    const fr = v.status === 'cancelado' ? 0 : Math.max(0.12, idx < 0 ? 0 : (idx + 1) / passos.length);
    const mudou = el.dataset.st && el.dataset.st !== v.status;
    if (!el.firstChild || !$('.pp-pilula-anel', el)) {
      el.innerHTML = '<span class="pp-pilula-anel" aria-hidden="true"><svg viewBox="0 0 32 32"><circle class="pp-pa-fundo" cx="16" cy="16" r="13"/><circle class="pp-pa-vai" cx="16" cy="16" r="13" pathLength="100"/></svg><i class="pp-pilula-ponto"></i></span><span class="pp-pilula-txt"></span><span class="pp-pilula-seta" aria-hidden="true">→</span>';
    }
    el.dataset.st = v.status;
    el.classList.toggle('viva', !FINAL(v.status) && anima());
    el.classList.toggle('fim', FINAL(v.status));
    $('.pp-pilula-ponto', el).className = 'pp-pilula-ponto st-' + esc(v.status);
    $('.pp-pa-vai', el).style.strokeDashoffset = String(Math.round((1 - fr) * 1000) / 10);
    const txt = $('.pp-pilula-txt', el);
    txt.innerHTML = '<b>Pedido ' + esc(v.codigo) + '</b> ' + esc(fraseCurta(v));
    el.setAttribute('aria-label', 'Acompanhar o pedido ' + v.codigo + ': ' + (NOME_STATUS[v.status] || v.status));
    if (mudou && anima()) {
      txt.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: ms(380), easing: mov().curva });
      if (EF()) EF().pulo(el, 0.7);
    }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && C && !P.desliga) pilula(); });

  /* ======================= API para o app.js e o lanches.js ======================= */
  window.PedidosPP = {
    pronto,
    get servidor() { return servidor; },
    iniciar(ctx) { C = ctx; pilula(); },
    token: tokenAleatorio,
    registrar(dados) {
      if (window.ExtrasPP) Object.assign(dados, ExtrasPP.camposPedido(dados)); // horário agendado e saldo de fidelidade
      const corpo = JSON.stringify(dados);
      const envia = () => fetch('/api/pedidos', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: corpo });
      envia().then((r) => { if (r.status >= 500) throw new Error('servidor'); }).catch(() => setTimeout(() => envia().catch(() => {}), 4000));
      try {
        localStorage.setItem('pp-ultimoPedido', JSON.stringify({ token: dados.token, codigo: dados.codigo, em: Date.now() }));
        // todos os pedidos feitos neste aparelho: entram na conta quando o cliente entrar; os itens, como o site mandou,
        // servem ao "pedir de novo" (conta.js)
        const l = lerLista('pp-pedidos').filter((x) => x && x.token !== dados.token).slice(-39);
        l.push({ token: dados.token, em: Date.now(), itens: Array.isArray(dados.itens) ? dados.itens.slice(0, 60) : undefined });
        gravaLista('pp-pedidos', l);
      } catch (e) { /* sem storage */ }
      setTimeout(pilula, 1500);
    },
    itensDoAparelho, // os itens de um pedido feito neste aparelho, como o site mandou (conta.js: "pedir de novo")
    lancar: (dados) => api('POST', '/api/pedidos', dados),
    entrar: (login, senha) => api('POST', '/api/login', { login, senha }),
    async sessao() { try { const j = await api('GET', '/api/eu'); return j && j.usuario ? j : null; } catch (e) { return null; } },
    async sair() { try { await api('POST', '/api/logout', {}); } catch (e) { /* já saiu */ } },
    acompanhar, fecharAcompanhamento
  };
})();
