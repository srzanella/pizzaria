/* Desenho da pizza em SVG (ingredientes, base, borda, fatias). Compartilhado pelo site (app.js) e pelo editor do
   cardápio na gestão: o build.js insere este arquivo no lugar do marcador @@desenho@@, dentro do escopo de quem usa.
   Precisa, no escopo: D (cardápio com .config), sabor(id), borda(id) e norm(texto). */
  const NS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function rngDe(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Catálogo de ingredientes desenháveis. "re" liga o ingrediente ao texto do cardápio (modo automático);
  // a chave é o que o portal grava na receita visual do sabor. z = camada (menor fica embaixo).
  const ING = {
    calabresa: { nome: 'Calabresa', re: /calabresa/, f: 'calabresa', n: 14, z: 2 },
    pepperoni: { nome: 'Pepperoni', re: /pepperoni/, f: 'calabresa', n: 18, cor: '#A8231B', r: 7, z: 2 },
    apresuntado: { nome: 'Apresuntado / presunto', re: /apresuntado|presunto/, f: 'presunto', n: 10, z: 1 },
    peru: { nome: 'Peito de peru', re: /peito de peru/, f: 'presunto', n: 10, cor: '#F2BFAE', z: 1 },
    lombo: { nome: 'Lombo', re: /lombo/, f: 'lombo', n: 9, z: 1 },
    bacon: { nome: 'Bacon em tiras', re: /bacon(?! em cubo)/, f: 'bacon', n: 10, z: 3 },
    baconCubo: { nome: 'Bacon em cubos', re: /bacon em cubo/, f: 'baconCubo', n: 20, z: 3 },
    frango: { nome: 'Frango desfiado', re: /frango/, f: 'desfiado', n: 15, cor: '#E8C690', z: 2 },
    costela: { nome: 'Costela / carne seca', re: /costela|carne seca/, f: 'desfiado', n: 15, cor: '#7E4426', z: 2 },
    cupim: { nome: 'Cupim', re: /cupim/, f: 'desfiado', n: 15, cor: '#6A3820', z: 2 },
    strogonofe: { nome: 'Strogonofe', re: /strogonofe|estrogonofe/, f: 'strogonofe', n: 12, z: 2 },
    atum: { nome: 'Atum', re: /atum/, f: 'lasca', n: 14, cor: '#CDB49C', z: 2 },
    tomate: { nome: 'Tomate em rodelas', re: /tomate(?! cereja)/, f: 'tomate', n: 7, z: 4 },
    tomateCereja: { nome: 'Tomate cereja', re: /tomate cereja/, f: 'tomateCereja', n: 10, z: 5 },
    vinagrete: { nome: 'Vinagrete', re: /vinagrete/, f: 'picado', n: 52, z: 5 },
    azeitona: { nome: 'Azeitona', re: /azeitona/, f: 'azeitona', n: 10, z: 6 },
    cebola: { nome: 'Cebola', re: /cebola(?!da)/, f: 'cebola', n: 7, z: 3 },
    milho: { nome: 'Milho', re: /milho/, f: 'milho', n: 54, z: 5 },
    ervilha: { nome: 'Ervilha', re: /ervilha/, f: 'bola', n: 34, cor: '#6DA544', r: 2.8, z: 5 },
    palmito: { nome: 'Palmito', re: /palmito/, f: 'palmito', n: 8, z: 3 },
    ovo: { nome: 'Ovo', re: /\bovo\b/, f: 'ovo', n: 6, z: 4 },
    brocolis: { nome: 'Brócolis', re: /brocolis/, f: 'brocolis', n: 10, z: 4 },
    couve: { nome: 'Couve', re: /couve/, f: 'tira', n: 30, cor: '#2F6B2A', z: 5 },
    alhoPoro: { nome: 'Alho-poró', re: /alho-poro|alho poro/, f: 'anelFino', n: 16, cor: '#B9D58A', z: 5 },
    rucula: { nome: 'Rúcula', re: /rucula/, f: 'rucula', n: 12, z: 8 },
    cheiroVerde: { nome: 'Cheiro-verde', re: /cheiro-verde|cebolinha/, f: 'flocos', n: 60, cor: '#3F8A2E', z: 8 },
    champignon: { nome: 'Champignon', re: /champignon/, f: 'cogumelo', n: 9, z: 4 },
    biquinho: { nome: 'Pimenta biquinho', re: /pimenta biquinho/, f: 'biquinho', n: 11, z: 6 },
    pimenta: { nome: 'Pimenta calabresa', re: /pimenta(?! biquinho)/, f: 'flocos', n: 30, cor: '#B3121A', z: 8 },
    coalho: { nome: 'Queijo coalho', re: /queijo coalho/, f: 'coalho', n: 10, z: 5 },
    parmesao: { nome: 'Parmesão', re: /parmesao/, f: 'ralado', n: 50, cor: '#F4E6B8', z: 7 },
    gorgonzola: { nome: 'Gorgonzola', re: /gorgonzola/, f: 'gorgonzola', n: 11, z: 5 },
    doritos: { nome: 'Doritos', re: /doritos/, f: 'doritos', n: 11, z: 6 },
    batataPalha: { nome: 'Batata palha', re: /batata palha/, f: 'ralado', n: 64, cor: '#F2C14E', z: 7 },
    alhoFrito: { nome: 'Alho frito', re: /alho frito/, f: 'alhoFrito', n: 26, z: 8 },
    catupiry: { nome: 'Catupiry (bolotas)', re: /catupiry/, f: 'bolota', n: 9, cor: '#FFFBEF', z: 7 },
    creamCheese: { nome: 'Cream cheese (bolotas)', re: /cream chees/, f: 'bolota', n: 12, cor: '#FFFFFA', r: 5, z: 7 },
    requeijao: { nome: 'Requeijão (espiral)', re: /requeijao/, f: 'espiral', cor: '#FFF7E4', z: 7 },
    cheddar: { nome: 'Cheddar (espiral)', re: /cheddar/, f: 'espiral', cor: '#E8892B', z: 7 },
    barbecue: { nome: 'Barbecue (fio)', re: /barbecue/, f: 'fio', cor: '#5A1F0E', z: 7 },
    oregano: { nome: 'Orégano', re: /oregano/, f: 'flocos', n: 55, cor: '#4F6B2A', z: 9 },
    morango: { nome: 'Morango', re: /morango/, f: 'morango', n: 18, z: 5 },
    banana: { nome: 'Banana', re: /banana/, f: 'banana', n: 16, z: 3 },
    abacaxi: { nome: 'Abacaxi', re: /abacaxi/, f: 'abacaxi', n: 20, z: 4 },
    uva: { nome: 'Uva verde', re: /\buva/, f: 'uva', n: 22, z: 4 },
    cereja: { nome: 'Cereja', re: /(?<!tomate )cereja/, f: 'cereja', n: 11, z: 6 },
    kitkat: { nome: 'Kit Kat', re: /kit kat/, f: 'kitkat', n: 11, z: 6 },
    cookies: { nome: 'Cookies', re: /cookie/, f: 'cookie', n: 11, z: 6 },
    kinder: { nome: 'Kinder Bueno', re: /kinder/, f: 'kinder', n: 11, z: 6 },
    tortuguita: { nome: 'Tortuguita', re: /tortuguita/, f: 'tortuguita', n: 12, z: 6 },
    goiabada: { nome: 'Goiabada', re: /goiabada/, f: 'goiabada', n: 16, z: 4 },
    coco: { nome: 'Coco ralado', re: /coco/, f: 'ralado', n: 70, cor: '#FFFFFF', len: 4, z: 8 },
    granulado: { nome: 'Granulado', re: /granulado/, f: 'granulado', n: 90, z: 8 },
    raspas: { nome: 'Raspas de chocolate', re: /raspas/, f: 'raspa', n: 22, z: 8 },
    canela: { nome: 'Canela em pó', re: /canela/, f: 'flocos', n: 70, cor: '#8B5A2B', z: 8 },
    chocoFio: { nome: 'Fio de chocolate', re: /chocolate(?! branco)/, se: (a) => a.base !== 'choco', f: 'fio', cor: '#4A2416', z: 7 },
    brancoFio: { nome: 'Fio de chocolate branco', re: /chocolate branco/, se: (a) => a.base !== 'branco', f: 'fio', cor: '#FFF6E6', z: 7 },
    leiteCond: { nome: 'Leite condensado (fio)', re: /leite condensado/, f: 'fio', cor: '#FFF1D2', z: 7 },
    coberturaMorango: { nome: 'Cobertura de morango (fio)', re: /cobertura de morango/, f: 'fio', cor: '#D2354C', z: 7 },
    ninhoPo: { nome: 'Leite Ninho em pó', re: /ninho/, se: (a) => a.base !== 'ninho', f: 'flocos', n: 70, cor: '#FFFFFF', z: 8 }
  };
  const BASES = [['molho', 'Molho de tomate'], ['queijo', 'Sem molho (massa clara)'], ['choco', 'Creme de chocolate'], ['branco', 'Chocolate branco'], ['ninho', 'Creme de Ninho'], ['pistache', 'Creme de pistache'], ['creme', 'Creme de leite']];
  const COR_BASE = { molho: '#C23A1E', queijo: '#E8C07A', choco: '#4A2416', branco: '#F6EAD2', ninho: '#F7EEDB', pistache: '#AFC57E', creme: '#F1E1C0' };

  function analiseAuto(s) {
    const t = norm(s.nome + ' ' + (s.ing || ''));
    const doce = s.cat === 'doces' || (/chocolate|ninho|creme de leite|pistache/.test(t) && !/molho/.test(t));
    // sem ingredientes cadastrados, desenha ao menos uma mussarela
    let base = 'molho', queijo = /mussarela|queijo/.test(t) || !(s.ing || '').trim();
    if (doce) {
      queijo = /mussarela/.test(t);
      if (/pistache/.test(t)) base = 'pistache';
      else if (/ninho/.test(t)) base = 'ninho';
      else if (queijo) base = 'queijo';
      else if (/chocolate(?! branco)|brigadeiro|prestigio|kit kat|kinder|tortuguita|cookies/.test(t)) base = 'choco';
      else if (/chocolate branco/.test(t)) base = 'branco';
      else base = 'creme';
    }
    const a = { base, queijo, itens: [] };
    const q = /mais recheio/.test(t) ? 1.35 : 1;
    Object.keys(ING).forEach((k) => { const g = ING[k]; if (g.re.test(t) && (!g.se || g.se(a))) a.itens.push({ k, q }); });
    return a;
  }
  const CACHE_ANALISE = {};
  function analisar(s) {
    if (!s) return null;
    const v = s.visual;
    const chave = s.id + '|' + s.ing + '|' + s.nome + '|' + (v ? JSON.stringify(v) : '');
    if (CACHE_ANALISE[chave]) return CACHE_ANALISE[chave];
    const a = v ? { base: COR_BASE[v.base] ? v.base : 'molho', queijo: !!v.queijo, itens: (v.itens || []).filter((i) => ING[i.k]) } : analiseAuto(s);
    a.tops = a.itens.map((i) => Object.assign({ q: +i.q || 1 }, ING[i.k])).sort((x, y) => x.z - y.z);
    return (CACHE_ANALISE[chave] = a);
  }

  const f1 = (v) => (Math.round(v * 10) / 10).toString();
  // curva suave (Catmull-Rom) passando pelos pontos
  function suave(p, fechado) {
    const n = p.length, g = (i) => (fechado ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
    let d = 'M' + f1(p[0][0]) + ',' + f1(p[0][1]);
    for (let i = 0; i < (fechado ? n : n - 1); i++) {
      const p0 = g(i - 1), a = g(i), b = g(i + 1), p3 = g(i + 2);
      d += ' C' + f1(a[0] + (b[0] - p0[0]) / 6) + ',' + f1(a[1] + (b[1] - p0[1]) / 6) + ' ' + f1(b[0] - (p3[0] - a[0]) / 6) + ',' + f1(b[1] - (p3[1] - a[1]) / 6) + ' ' + f1(b[0]) + ',' + f1(b[1]);
    }
    return d + (fechado ? 'Z' : '');
  }
  // ondulação orgânica de um contorno: soma de senos com fase sorteada
  function ondas(rng, n) { const f = []; for (let k = 2; k < 2 + n; k++) f.push([k, rng() * 6.283, (0.6 + rng() * 0.8) / k]); return f; }
  const ondaEm = (f, th) => f.reduce((s, [k, ph, a]) => s + Math.sin(k * th + ph) * a, 0);
  // contorno irregular de raio R; lado -1/1 desenha só a metade (fechando pela linha do meio)
  function blobPath(R, amp, f, lado) {
    const pts = [], N = 44;
    if (!lado) for (let i = 0; i < N; i++) { const th = (i / N) * 6.283, r = R + amp * ondaEm(f, th); pts.push([Math.cos(th) * r, Math.sin(th) * r]); }
    else {
      const a0 = lado < 0 ? Math.PI / 2 : -Math.PI / 2;
      for (let i = 0; i <= N / 2; i++) { const th = a0 + (i / (N / 2)) * Math.PI, r = R + amp * ondaEm(f, th); pts.push([Math.cos(th) * r, Math.sin(th) * r]); }
      pts[0][0] = 0; pts[pts.length - 1][0] = 0;
    }
    return suave(pts, !lado) + (lado ? 'Z' : '');
  }
  function formaIrregular(rng, r, n, var_) {
    const pts = [];
    for (let i = 0; i < n; i++) { const th = (i / n) * 6.283, rr = r * (1 - var_ / 2 + rng() * var_); pts.push([Math.cos(th) * rr, Math.sin(th) * rr]); }
    return suave(pts, true);
  }

  function pontosNaMetade(n, rng, lado, rMax) {
    // lado: -1 esquerda, 1 direita, 0 inteira
    const pts = [];
    const off = rng();
    for (let i = 0; i < n; i++) {
      const r = rMax * Math.sqrt((i + 0.5) / n) * (0.92 + rng() * 0.08);
      let th;
      if (lado === 0) th = i * 2.39996 + off * 6.28;
      else { const fr = ((i * 0.61803 + off) % 1); th = (lado < 0 ? Math.PI / 2 : -Math.PI / 2) + fr * Math.PI; }
      let x = Math.cos(th) * r + (rng() - 0.5) * 6, y = Math.sin(th) * r + (rng() - 0.5) * 6;
      if (lado < 0 && x > -5) x = -5 - rng() * 4;
      if (lado > 0 && x < 5) x = 5 + rng() * 4;
      pts.push([x, y]);
    }
    return pts;
  }

  const TOPS_LEVES = new Set(['cebola', 'tira', 'anelFino', 'rucula', 'flocos', 'ralado', 'granulado', 'raspa', 'folha']);
  const pesoMovimento = (spec) => TOPS_LEVES.has(spec.f) ? 'leve' : 'pesado';

  function desenharTop(g, spec, rng, mini) {
    const c = spec.cor;
    switch (spec.f) {
      case 'calabresa': {
        const r = spec.r || 8.4;
        sv('ellipse', { rx: r, ry: r * 0.93, fill: c || '#B8402F', stroke: 'rgba(70,12,5,.55)', 'stroke-width': 1.3 }, g);
        sv('ellipse', { cx: -r * 0.2, cy: -r * 0.22, rx: r * 0.55, ry: r * 0.42, fill: 'rgba(255,200,170,.16)' }, g);
        if (!mini) {
          for (let k = 0; k < 6; k++) { const a = rng() * 6.28, d = rng() * r * 0.66; sv('circle', { cx: f1(Math.cos(a) * d), cy: f1(Math.sin(a) * d), r: f1(0.6 + rng() * 0.9), fill: '#F4D2C2', opacity: 0.85 }, g); }
          sv('path', { d: 'M' + f1(-r * 0.75) + ',' + f1(r * 0.42) + ' Q0,' + f1(r * 1.15) + ' ' + f1(r * 0.75) + ',' + f1(r * 0.42), fill: 'none', stroke: 'rgba(60,8,4,.4)', 'stroke-width': 1.5 }, g);
        }
        break;
      }
      case 'presunto':
        sv('path', { d: formaIrregular(rng, 9.5, 7, 0.45), fill: c || '#EFA394', stroke: 'rgba(130,45,35,.35)', 'stroke-width': 1 }, g);
        sv('path', { d: 'M-6,-1 C-2,3 3,2 7,-2', fill: 'none', stroke: 'rgba(255,255,255,.5)', 'stroke-width': 1.3 }, g);
        if (!mini) sv('path', { d: 'M-5,3 C-1,6 3,5 6,3', fill: 'none', stroke: 'rgba(150,55,40,.25)', 'stroke-width': 1.1 }, g);
        break;
      case 'lombo':
        sv('path', { d: formaIrregular(rng, 8.4, 8, 0.18), fill: '#E3A08A', stroke: '#F6DCCB', 'stroke-width': 1.8 }, g);
        sv('ellipse', { cx: -1.5, cy: -1.5, rx: 4.5, ry: 3.4, fill: 'rgba(255,225,210,.35)' }, g);
        break;
      case 'bacon':
        sv('path', { d: 'M-10,-2.8 Q-5,-5.6 0,-2.8 T10,-2.8 L10,2.8 Q5,0 0,2.8 T-10,2.8Z', fill: '#A63C28', stroke: 'rgba(70,15,5,.35)', 'stroke-width': 0.8 }, g);
        sv('path', { d: 'M-9.5,0 Q-5,-2.6 0,0 T9.5,0', fill: 'none', stroke: '#F3D0BA', 'stroke-width': 1.7 }, g);
        break;
      case 'baconCubo':
        sv('rect', { x: -2.6, y: -2.4, width: 5.2, height: 4.8, rx: 1.2, fill: '#A84430', stroke: 'rgba(70,15,5,.3)', 'stroke-width': 0.6 }, g);
        sv('rect', { x: -2.2, y: -2, width: 4.4, height: 1.5, rx: 0.7, fill: '#F0C9B0' }, g);
        break;
      case 'desfiado':
        for (let k = 0; k < (mini ? 3 : 5); k++) {
          const x = (rng() - 0.5) * 9, y = (rng() - 0.5) * 7, a = rng() * 6.28, L = 4 + rng() * 3;
          const d = 'M' + f1(x - Math.cos(a) * L) + ',' + f1(y - Math.sin(a) * L) + ' Q' + f1(x + (rng() - 0.5) * 4) + ',' + f1(y + (rng() - 0.5) * 4) + ' ' + f1(x + Math.cos(a) * L) + ',' + f1(y + Math.sin(a) * L);
          sv('path', { d, fill: 'none', stroke: 'rgba(60,30,10,.28)', 'stroke-width': 3, 'stroke-linecap': 'round' }, g);
          sv('path', { d, fill: 'none', stroke: c, 'stroke-width': 2.1, 'stroke-linecap': 'round' }, g);
        }
        break;
      case 'strogonofe':
        sv('path', { d: formaIrregular(rng, 8, 7, 0.4), fill: '#E2B78A' }, g);
        for (let k = 0; k < 3; k++) sv('rect', { x: f1((rng() - 0.5) * 8 - 2), y: f1((rng() - 0.5) * 6 - 1.6), width: 4.4, height: 3.2, rx: 1.2, fill: '#A9652F', transform: 'rotate(' + Math.round(rng() * 90) + ')' }, g);
        break;
      case 'lasca':
        for (let k = 0; k < 3; k++) sv('path', { d: formaIrregular(rng, 3, 5, 0.6), fill: c, stroke: 'rgba(120,90,70,.35)', 'stroke-width': 0.6, transform: 'translate(' + f1((rng() - 0.5) * 8) + ' ' + f1((rng() - 0.5) * 6) + ')' }, g);
        break;
      case 'tomate': {
        const r = spec.r || 9;
        sv('circle', { r, fill: '#C9221C' }, g);
        sv('circle', { r: r * 0.86, fill: '#E04634' }, g);
        for (let k = 0; k < 4; k++) {
          const a = k * 1.571 + 0.5;
          sv('ellipse', { cx: f1(Math.cos(a) * r * 0.45), cy: f1(Math.sin(a) * r * 0.45), rx: f1(r * 0.28), ry: f1(r * 0.2), fill: '#F07A5E', transform: 'rotate(' + Math.round(a * 57.3) + ' ' + f1(Math.cos(a) * r * 0.45) + ' ' + f1(Math.sin(a) * r * 0.45) + ')' }, g);
          if (!mini) sv('circle', { cx: f1(Math.cos(a) * r * 0.48), cy: f1(Math.sin(a) * r * 0.48), r: 0.9, fill: '#F7D58A' }, g);
        }
        sv('circle', { r: r * 0.16, fill: '#F3A189' }, g);
        break;
      }
      case 'tomateCereja':
        sv('circle', { r: 5.6, fill: '#C91F1A' }, g);
        sv('circle', { r: 4.3, fill: '#E9533F' }, g);
        sv('path', { d: 'M-3,0 L3,0 M0,-3 L0,3', stroke: '#F48A6E', 'stroke-width': 1.2 }, g);
        if (!mini) sv('ellipse', { cx: -2, cy: -2.4, rx: 1.4, ry: 0.8, fill: 'rgba(255,255,255,.5)' }, g);
        break;
      case 'picado': {
        const cores = ['#D23A2A', '#E85A3C', '#F2EEE2', '#4E8F35', '#D23A2A'];
        sv('rect', { x: -1.4, y: -1.2, width: 2.8, height: 2.4, rx: 0.6, fill: cores[Math.floor(rng() * cores.length)] }, g);
        break;
      }
      case 'cebola':
        sv('circle', { r: 6.8, fill: 'rgba(245,232,245,.28)', stroke: '#F3E7F4', 'stroke-width': 1.7, 'stroke-dasharray': '26 18' }, g);
        sv('circle', { r: 4.4, fill: 'none', stroke: '#E6CFEA', 'stroke-width': 1.3, 'stroke-dasharray': '14 12' }, g);
        break;
      case 'milho':
        sv('rect', { x: -1.7, y: -2.1, width: 3.4, height: 4.2, rx: 1.5, fill: '#F6C51C', stroke: 'rgba(190,130,0,.45)', 'stroke-width': 0.5 }, g);
        if (!mini) sv('ellipse', { cx: -0.5, cy: -0.8, rx: 0.7, ry: 1, fill: 'rgba(255,250,210,.6)' }, g);
        break;
      case 'bola':
        sv('circle', { r: spec.r || 5, fill: c }, g);
        sv('circle', { cx: f1(-(spec.r || 5) * 0.3), cy: f1(-(spec.r || 5) * 0.3), r: f1((spec.r || 5) * 0.32), fill: 'rgba(255,255,255,.45)' }, g);
        break;
      case 'palmito':
        sv('circle', { r: 5.6, fill: '#F6EED8', stroke: '#DCCB9C', 'stroke-width': 1.2 }, g);
        sv('circle', { r: 3.2, fill: 'none', stroke: '#E8DBB4', 'stroke-width': 1 }, g);
        sv('circle', { r: 1, fill: '#E2D2A2' }, g);
        break;
      case 'ovo':
        sv('ellipse', { rx: 7, ry: 6, fill: '#FFFDF6', stroke: '#E6DEC8', 'stroke-width': 0.8 }, g);
        sv('circle', { cx: 0.6, r: 3.4, fill: '#F2B21B' }, g);
        sv('circle', { cx: 0.2, cy: -0.4, r: 2, fill: '#F8CF52' }, g);
        break;
      case 'brocolis':
        sv('path', { d: 'M-1.2,6 L-0.8,0 L0.8,0 L1.2,6Z', fill: '#9CC46A' }, g);
        [[-3, -1, 3], [3, -1, 3], [0, -4, 3.4], [-1.5, 1, 2.6], [1.8, 1, 2.6]].forEach(([x, y, r]) => sv('circle', { cx: x, cy: y, r, fill: rng() > 0.5 ? '#3C7A2A' : '#2F6B22' }, g));
        if (!mini) for (let k = 0; k < 5; k++) sv('circle', { cx: f1((rng() - 0.5) * 7), cy: f1(-1 - rng() * 4), r: 0.7, fill: '#5E9C3C' }, g);
        break;
      case 'tira':
        sv('path', { d: 'M-4,0 Q0,' + f1((rng() - 0.5) * 4) + ' 4,0', fill: 'none', stroke: c, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, g);
        break;
      case 'anelFino':
        sv('circle', { r: 3.2, fill: 'rgba(230,245,210,.35)', stroke: c, 'stroke-width': 1.2 }, g);
        sv('circle', { r: 1.6, fill: 'none', stroke: '#DDEBC4', 'stroke-width': 0.8 }, g);
        break;
      case 'rucula':
        sv('path', { d: 'M-9,0 C-7,-4 -4,-1 -2,-4 C0,-1 3,-4 5,-2 C7,-1 9,0 9,0 C6,3 3,2 1,3.6 C-2,2 -5,4 -9,0Z', fill: '#4C8B33' }, g);
        sv('path', { d: 'M-8,0 L8,0', stroke: '#7DB35A', 'stroke-width': 0.8 }, g);
        break;
      case 'flocos':
        sv('rect', { x: -0.8, y: -0.5, width: f1(1.2 + rng() * 1.2), height: 1, rx: 0.4, fill: c }, g);
        break;
      case 'cogumelo':
        sv('path', { d: 'M-6.5,0 C-6.5,-6.5 6.5,-6.5 6.5,0 L2.3,0 L2.3,5 C2.3,6.2 -2.3,6.2 -2.3,5 L-2.3,0Z', fill: '#EADDC4', stroke: '#B59B73', 'stroke-width': 1 }, g);
        if (!mini) sv('path', { d: 'M-5,-1 C-4,-4.5 4,-4.5 5,-1', fill: 'none', stroke: 'rgba(160,130,90,.5)', 'stroke-width': 0.8 }, g);
        break;
      case 'biquinho':
        sv('path', { d: 'M0,-4.5 C3.4,-3.6 3.6,1.8 0,5.5 C-3.6,1.8 -3.4,-3.6 0,-4.5Z', fill: '#D7261E' }, g);
        sv('path', { d: 'M0,-4.5 L0.6,-6.5', stroke: '#4E8F35', 'stroke-width': 1.3, 'stroke-linecap': 'round' }, g);
        if (!mini) sv('ellipse', { cx: -1.2, cy: -1, rx: 0.7, ry: 1.6, fill: 'rgba(255,255,255,.45)' }, g);
        break;
      case 'coalho':
        sv('rect', { x: -4, y: -3.4, width: 8, height: 6.8, rx: 1.4, fill: '#F5E3B3', stroke: 'rgba(160,120,50,.35)', 'stroke-width': 0.7 }, g);
        sv('path', { d: 'M-3,-1.6 L3,-1.6 M-3,1.4 L3,1.4', stroke: '#9A5F23', 'stroke-width': 1.1, opacity: 0.75 }, g);
        break;
      case 'ralado':
        sv('rect', { x: f1(-(spec.len || 5) / 2), y: -0.6, width: spec.len || 5, height: 1.2, rx: 0.6, fill: c }, g);
        break;
      case 'gorgonzola':
        sv('path', { d: formaIrregular(rng, 4, 6, 0.5), fill: '#F3ECD8' }, g);
        for (let k = 0; k < 3; k++) sv('circle', { cx: f1((rng() - 0.5) * 4), cy: f1((rng() - 0.5) * 4), r: 0.8, fill: '#5C7F86' }, g);
        break;
      case 'doritos':
        sv('path', { d: 'M0,-6.5 Q4,-1 6,5 Q0,3.6 -6,5 Q-4,-1 0,-6.5Z', fill: '#F28C28', stroke: 'rgba(130,55,0,.35)', 'stroke-width': 0.7 }, g);
        if (!mini) for (let k = 0; k < 4; k++) sv('circle', { cx: f1((rng() - 0.5) * 6), cy: f1(rng() * 5 - 1.5), r: 0.6, fill: '#C4421A' }, g);
        break;
      case 'alhoFrito':
        sv('ellipse', { rx: 2.2, ry: 1.4, fill: '#E2B05A', stroke: '#B07A2A', 'stroke-width': 0.5 }, g);
        break;
      case 'bolota': {
        const r = spec.r || 7;
        sv('path', { d: formaIrregular(rng, r, 7, 0.22), fill: c, stroke: 'rgba(150,120,80,.25)', 'stroke-width': 0.8 }, g);
        sv('path', { d: 'M' + f1(-r * 0.5) + ',' + f1(r * 0.1) + ' Q0,' + f1(-r * 0.45) + ' ' + f1(r * 0.5) + ',' + f1(r * 0.05), fill: 'none', stroke: 'rgba(170,140,100,.25)', 'stroke-width': 1 }, g);
        sv('ellipse', { cx: f1(-r * 0.3), cy: f1(-r * 0.35), rx: f1(r * 0.3), ry: f1(r * 0.18), fill: 'rgba(255,255,255,.9)' }, g);
        break;
      }
      case 'morango':
        sv('path', { d: 'M0,-6 C5,-7 8,-1 0,7 C-8,-1 -5,-7 0,-6Z', fill: '#D3202A' }, g);
        sv('path', { d: 'M0,-3.6 C3,-4.2 4.8,-0.6 0,4.4 C-4.8,-0.6 -3,-4.2 0,-3.6Z', fill: '#F4A0A4' }, g);
        sv('path', { d: 'M0,-3 L0,3', stroke: '#FBD3D3', 'stroke-width': 1 }, g);
        sv('path', { d: 'M-3.2,-6.2 L0,-4.4 L3.2,-6.2', fill: 'none', stroke: '#3F7D2C', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, g);
        break;
      case 'banana':
        sv('circle', { r: 5.6, fill: '#F6E7A4', stroke: '#E2C66A', 'stroke-width': 1 }, g);
        for (let k = 0; k < 3; k++) { const a = k * 2.09; sv('circle', { cx: f1(Math.cos(a) * 1.4), cy: f1(Math.sin(a) * 1.4), r: 0.6, fill: '#B8964A' }, g); }
        break;
      case 'abacaxi':
        sv('rect', { x: -3.5, y: -3.5, width: 7, height: 7, rx: 1.2, fill: '#F7CF3D', stroke: '#D9A91C', 'stroke-width': 0.7 }, g);
        if (!mini) sv('path', { d: 'M-2.5,-1 L2.5,-1 M-2.5,1.4 L2.5,1.4', stroke: 'rgba(200,140,10,.5)', 'stroke-width': 0.6 }, g);
        break;
      case 'uva':
        sv('ellipse', { rx: 4.3, ry: 4.9, fill: '#A5C85A', stroke: '#7FA03A', 'stroke-width': 0.7 }, g);
        sv('ellipse', { cx: -1.4, cy: -1.8, rx: 1.2, ry: 1.6, fill: 'rgba(255,255,255,.45)' }, g);
        break;
      case 'cereja':
        sv('path', { d: 'M0,-3 Q2,-8 5,-9', fill: 'none', stroke: '#4E6B2A', 'stroke-width': 1, 'stroke-linecap': 'round' }, g);
        sv('circle', { r: 4.6, fill: '#B5121E' }, g);
        sv('circle', { cx: -1.5, cy: -1.5, r: 1.3, fill: 'rgba(255,255,255,.5)' }, g);
        break;
      case 'kitkat':
        sv('rect', { x: -6.5, y: -3.2, width: 13, height: 6.4, rx: 1.2, fill: '#8A4A25' }, g);
        sv('path', { d: 'M-6,0 L6,0', stroke: '#5E2F14', 'stroke-width': 1 }, g);
        sv('rect', { x: -6.5, y: 2.2, width: 13, height: 1, fill: '#E2B97A' }, g);
        break;
      case 'cookie':
        sv('path', { d: formaIrregular(rng, 6, 9, 0.18), fill: '#C98E4E', stroke: '#9E6A33', 'stroke-width': 0.7 }, g);
        for (let k = 0; k < 4; k++) sv('circle', { cx: f1((rng() - 0.5) * 7), cy: f1((rng() - 0.5) * 7), r: 1.1, fill: '#3E1E0D' }, g);
        break;
      case 'kinder':
        sv('rect', { x: -6.5, y: -3, width: 13, height: 6, rx: 2.4, fill: '#6B3A1F' }, g);
        sv('path', { d: 'M-5.5,0 Q-2.75,-2 0,0 T5.5,0', fill: 'none', stroke: '#F4ECDB', 'stroke-width': 1.6 }, g);
        break;
      case 'tortuguita':
        sv('ellipse', { rx: 6, ry: 5, fill: '#5A2E17' }, g);
        sv('ellipse', { cx: -1.4, cy: -1.4, rx: 3, ry: 2, fill: 'rgba(255,220,180,.18)' }, g);
        [[-5.5, -3], [5.5, -3], [-5.5, 3], [5.5, 3]].forEach(([x, y]) => sv('circle', { cx: x, cy: y, r: 1.4, fill: '#4A2412' }, g));
        break;
      case 'goiabada':
        sv('path', { d: formaIrregular(rng, 6, 6, 0.3), fill: '#A51E2A', stroke: '#7E1520', 'stroke-width': 0.8 }, g);
        sv('ellipse', { cx: -2, cy: -2, rx: 2, ry: 1, fill: 'rgba(255,255,255,.35)' }, g);
        break;
      case 'granulado':
        sv('rect', { x: -1.3, y: -0.6, width: 2.6, height: 1.2, rx: 0.6, fill: rng() > 0.5 ? '#7A4A2A' : '#24100A' }, g);
        break;
      case 'raspa':
        sv('path', { d: 'M-3,0 A3,2 0 1 1 1.5,2', fill: 'none', stroke: '#3E1E0D', 'stroke-width': 1.8, 'stroke-linecap': 'round' }, g);
        break;
      case 'gota':
        sv('path', { d: 'M0,-5 C3,-1 3,3 0,4.5 C-3,3 -3,-1 0,-5Z', fill: c }, g);
        break;
      case 'folha': {
        const r = spec.r || 6;
        sv('ellipse', { rx: r, ry: r * 0.5, fill: c }, g);
        break;
      }
      case 'azeitona':
        sv('ellipse', { rx: 4.6, ry: 4, fill: '#2A231F' }, g);
        sv('ellipse', { rx: 1.5, ry: 1.2, fill: '#5A4A3E' }, g);
        if (!mini) sv('ellipse', { cx: -2.2, cy: -1.8, rx: 1.2, ry: 0.7, fill: 'rgba(255,255,255,.35)' }, g);
        break;
    }
  }

  // fio escorrido em zigue-zague solto (barbecue, chocolate, leite condensado)
  function fioPath(lado, rng, rMax) {
    const xs = lado < 0 ? [-rMax + 6, -6] : lado > 0 ? [6, rMax - 6] : [-rMax + 6, rMax - 6];
    const pts = [];
    let y = -rMax + 14, i = 0;
    while (y < rMax - 8) {
      const lim = Math.sqrt(Math.max(0, rMax * rMax - y * y)) - 4;
      const x0 = Math.max(xs[0], -lim), x1 = Math.min(xs[1], lim);
      if (x1 - x0 > 8) {
        if (pts.length) pts.push([(x0 + x1) / 2 + (rng() - 0.5) * 24, y - 5 + (rng() - 0.5) * 6]);
        pts.push([(i % 2 ? x1 : x0) + (rng() - 0.5) * 8, y + (rng() - 0.5) * 7]);
      }
      y += 11 * (0.8 + rng() * 0.5); i++;
    }
    return pts.length > 1 ? suave(pts, false) : '';
  }
  // espiral de cremoso (requeijão, cheddar), cortada na metade quando meio a meio
  function espiralPath(lado, rng, rMax) {
    let d = '', dentro = false;
    const ph = rng() * 6.28, voltas = 3.4, passo = 0.09, fim = voltas * 6.283;
    for (let th = 0; th <= fim; th += passo) {
      const r = 6 + (rMax - 6) * (th / fim) + Math.sin(th * 3 + ph) * 2.2 + Math.sin(th * 7 + ph * 2) * 1.1;
      const x = Math.cos(th + ph) * r, y = Math.sin(th + ph) * r;
      const ok = !lado || (lado < 0 ? x < -3 : x > 3);
      if (ok) { d += (dentro ? ' L' : ' M') + f1(x) + ',' + f1(y); dentro = true; } else dentro = false;
    }
    return d.trim();
  }

  const TAM = 1.3; // escala das peças: pizza real é bem coberta
  let uidSvg = 0;
  // cfg: { sabores:[id|null, id|null], tamanho, borda }
  function desenharPizza(svg, cfg, opts = {}) {
    const mini = !!opts.mini;
    const id = 'pz' + (++uidSvg);
    svg.innerHTML = '';
    const escala = PPPizza.escala(D, cfg.tamanho); // src/tamanhos.js: maior tamanho da loja = 1, menor = 0,8
    const rP = rngDe('massa' + (cfg.sabores || []).join('+'));
    const fC = ondas(rP, 6);
    if (!mini) {
      const defs = sv('defs', {}, svg);
      const cr = sv('radialGradient', { id: id + 'c', cx: '46%', cy: '42%', r: '62%' }, defs);
      sv('stop', { offset: '0.8', 'stop-color': '#F2C985' }, cr);
      sv('stop', { offset: '0.9', 'stop-color': '#DDA059' }, cr);
      sv('stop', { offset: '1', 'stop-color': '#A86A2E' }, cr);
      const qj = sv('radialGradient', { id: id + 'q', cx: '42%', cy: '38%', r: '72%' }, defs);
      sv('stop', { offset: '0', 'stop-color': '#FCE7A6' }, qj);
      sv('stop', { offset: '0.7', 'stop-color': '#F3CD6C' }, qj);
      sv('stop', { offset: '1', 'stop-color': '#E2A946' }, qj);
      const mo = sv('radialGradient', { id: id + 'm', cx: '45%', cy: '40%', r: '70%' }, defs);
      sv('stop', { offset: '0.7', 'stop-color': '#C93F20' }, mo);
      sv('stop', { offset: '1', 'stop-color': '#A42C14' }, mo);
      const dr = sv('radialGradient', { id: id + 'd' }, defs);
      sv('stop', { offset: '0', 'stop-color': '#A9581C', 'stop-opacity': '0.6' }, dr);
      sv('stop', { offset: '0.55', 'stop-color': '#C77A2C', 'stop-opacity': '0.28' }, dr);
      sv('stop', { offset: '1', 'stop-color': '#E2A946', 'stop-opacity': '0' }, dr);
      // textura do queijo: manchas de ruído tingidas de dourado sobre a cor lisa
      const tx = sv('filter', { id: id + 't', x: '-5%', y: '-5%', width: '110%', height: '110%' }, defs);
      sv('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.055', numOctaves: '2', seed: String(Math.floor(rP() * 90)), result: 'n' }, tx);
      sv('feColorMatrix', { in: 'n', type: 'matrix', values: '0 0 0 0 0.74  0 0 0 0 0.45  0 0 0 0 0.12  1.6 0 0 0 -0.72', result: 'm' }, tx);
      sv('feComposite', { in: 'm', in2: 'SourceGraphic', operator: 'in', result: 'c' }, tx);
      const fm = sv('feMerge', {}, tx); sv('feMergeNode', { in: 'SourceGraphic' }, fm); sv('feMergeNode', { in: 'c' }, fm);
      const sh = sv('filter', { id: id + 's', x: '-10%', y: '-10%', width: '120%', height: '120%' }, defs);
      sv('feDropShadow', { dx: '0.5', dy: '1.3', stdDeviation: '0.8', 'flood-color': '#3A1A05', 'flood-opacity': '0.38' }, sh);
      const contato = sv('filter', { id: id + 'o', x: '-12%', y: '-12%', width: '124%', height: '124%' }, defs);
      sv('feGaussianBlur', { stdDeviation: '2.2' }, contato);
      const cpL = sv('clipPath', { id: id + 'L' }, defs); sv('rect', { x: -120, y: -120, width: 120, height: 240 }, cpL);
      const cpR = sv('clipPath', { id: id + 'R' }, defs); sv('rect', { x: 0, y: -120, width: 120, height: 240 }, cpR);
    }
    const corpo = sv('g', { class: 'corpo-pizza' }, svg);
    const raiz = sv('g', { class: 'raiz', transform: 'scale(' + escala + ')' }, corpo);
    if (!mini) sv('path', { class: 'sombra-contato', d: blobPath(98, 2.2, fC, 0), fill: '#3A1A05', opacity: 0.2, filter: 'url(#' + id + 'o)', transform: 'translate(0 3.5)' }, raiz);
    const cheia = sv('g', { class: 'massa' }, raiz);
    sv('path', { d: blobPath(99, 2.2, fC, 0), fill: mini ? '#D89D55' : 'url(#' + id + 'c)', stroke: '#9C6229', 'stroke-width': 1.1 }, cheia);
    if (!mini) sv('path', { class: 'luz-borda-massa', d: blobPath(96.8, 1.8, fC, 0), fill: 'none', stroke: 'rgba(255,239,199,.5)', 'stroke-width': 1.1, transform: 'translate(-0.7 -0.9)' }, cheia);
    if (!mini) {
      // bolhas e pontos tostados da borda de massa
      for (let k = 0; k < 9; k++) {
        const a = rP() * 6.283, r = 94 + rP() * 2.6 + 2.2 * ondaEm(fC, a);
        const x = f1(Math.cos(a) * r), y = f1(Math.sin(a) * r), rot = Math.round(a * 57.3 + 90);
        sv('ellipse', { cx: x, cy: y, rx: f1(3 + rP() * 3), ry: f1(1.8 + rP() * 1.3), fill: '#F6D79E', stroke: 'rgba(140,80,30,.35)', 'stroke-width': 0.7, transform: 'rotate(' + rot + ' ' + x + ' ' + y + ')' }, cheia);
        sv('circle', { cx: x, cy: y, r: f1(0.8 + rP()), fill: '#5A3214', opacity: f1(0.3 + rP() * 0.4) }, cheia);
      }
      for (let k = 0; k < 18; k++) {
        const a = rP() * 6.283, r = 90.5 + rP() * 7.5;
        const x = f1(Math.cos(a) * r), y = f1(Math.sin(a) * r);
        sv('ellipse', { cx: x, cy: y, rx: f1(1.2 + rP() * 2.4), ry: f1(0.7 + rP() * 1), fill: '#5E3213', opacity: f1(0.2 + rP() * 0.4), transform: 'rotate(' + Math.round(a * 57.3 + 90) + ' ' + x + ' ' + y + ')' }, cheia);
      }
    }
    const b = borda(cfg.borda);
    const gb = sv('g', { class: 'borda' }, raiz);
    if (b && b.cor) {
      sv('path', { class: 'borda-cor', d: blobPath(94, 1.6, fC, 0), fill: 'none', stroke: b.cor, 'stroke-width': 7 }, gb);
      sv('path', { class: 'borda-brilho', d: blobPath(94, 1.6, fC, 0), fill: 'none', stroke: 'rgba(255,255,255,.45)', 'stroke-width': 2, 'stroke-dasharray': '3 9' }, gb);
    }
    const sabs = (cfg.sabores || []).filter(Boolean);
    const meio = (cfg.sabores || []).length > 1;
    const metades = meio ? [0, 1] : [0];
    metades.forEach((mi) => {
      const s = sabor((cfg.sabores || [])[mi]);
      const lado = meio ? (mi === 0 ? -1 : 1) : 0;
      const attrs = { class: 'metade m' + mi };
      if (meio && !mini) attrs['clip-path'] = 'url(#' + id + (mi === 0 ? 'L' : 'R') + ')';
      const gm = sv('g', attrs, raiz);
      const an = analisar(s);
      const baseG = sv('g', { class: 'base' }, gm);
      if (!s) {
        sv('path', { d: blobPath(88, 1.6, fC, lado), fill: '#EBCB93' }, baseG);
        sv('path', { d: blobPath(88, 1.6, fC, lado), fill: 'none', stroke: 'rgba(156,98,41,.35)', 'stroke-width': 1.5, 'stroke-dasharray': '4 6' }, baseG);
        return;
      }
      const rs = rngDe(s.id + 'v');
      const fS = ondas(rs, 6), fQ = ondas(rs, 7);
      const corBase = !mini && an.base === 'molho' ? 'url(#' + id + 'm)' : COR_BASE[an.base];
      sv('path', { d: blobPath(88, 1.8, fS, lado), fill: corBase }, baseG);
      if (!mini) {
        sv('path', { d: blobPath(88.5, 1.8, fS, 0), fill: 'none', stroke: 'rgba(110,55,15,.3)', 'stroke-width': 2.4 }, baseG);
        const rb = rngDe(s.id + 'b');
        const pb = (n, rm) => pontosNaMetade(n, rb, lado, rm);
        if (an.base === 'molho' && !an.queijo) pb(14, 80).forEach(([x, y]) => sv('ellipse', { cx: f1(x), cy: f1(y), rx: f1(2 + rb() * 4), ry: f1(1.4 + rb() * 2), fill: 'rgba(140,25,10,.25)' }, baseG));
        if (an.base === 'choco' || an.base === 'branco') for (let k = 0; k < 4; k++) { const r = 20 + k * 15; sv('path', { d: 'M' + f1(-r * 0.8) + ',' + f1(-r * 0.3) + ' Q0,' + f1(-r * 1.05) + ' ' + f1(r * 0.75) + ',' + f1(-r * 0.4), fill: 'none', stroke: an.base === 'choco' ? 'rgba(255,255,255,.1)' : 'rgba(190,150,90,.2)', 'stroke-width': 3, 'stroke-linecap': 'round', transform: 'rotate(' + Math.round(rb() * 360) + ')' }, baseG); }
        if (an.base === 'ninho') pb(70, 82).forEach(([x, y]) => sv('circle', { cx: f1(x), cy: f1(y), r: f1(0.6 + rb() * 0.6), fill: '#FFFFFF', opacity: 0.85 }, baseG));
        if (an.base === 'pistache') pb(26, 80).forEach(([x, y]) => sv('path', { d: formaIrregular(rb, 1.6, 5, 0.6), fill: rb() > 0.3 ? '#7FA046' : '#C9B37A', transform: 'translate(' + f1(x) + ' ' + f1(y) + ')' }, baseG));
      }
      if (an.queijo) {
        const qg = sv('g', mini ? { class: 'queijo' } : { class: 'queijo', filter: 'url(#' + id + 't)' }, gm);
        sv('path', { d: blobPath(83, 4.5, fQ, lado), fill: mini ? '#F2CF72' : 'url(#' + id + 'q)' }, qg);
        const r2 = rngDe(s.id + 'q');
        if (!mini) {
          pontosNaMetade(13, r2, lado, 74).forEach(([x, y]) => sv('ellipse', { cx: f1(x), cy: f1(y), rx: f1(4 + r2() * 7), ry: f1(3 + r2() * 5), fill: 'url(#' + id + 'd)' }, qg));
          pontosNaMetade(6, r2, lado, 70).forEach(([x, y]) => sv('ellipse', { cx: f1(x), cy: f1(y), rx: f1(2 + r2() * 2.5), ry: f1(0.8 + r2()), fill: 'rgba(255,255,240,.35)' }, qg));
        } else pontosNaMetade(6, r2, lado, 70).forEach(([x, y]) => sv('circle', { cx: f1(x), cy: f1(y), r: f1(3 + r2() * 4), fill: 'rgba(205,130,35,.28)' }, qg));
      }
      const tg = sv('g', mini ? { class: 'tops' } : { class: 'tops', filter: 'url(#' + id + 's)' }, gm);
      const rng = rngDe(s.id + (meio ? 'm' + mi : ''));
      an.tops.forEach((spec) => {
        if (spec.f === 'fio' || spec.f === 'espiral') {
          const d = spec.f === 'fio' ? fioPath(lado, rng, 78) : espiralPath(lado, rng, 74);
          if (!d) return;
          const giro = !lado && spec.f === 'fio' ? 'rotate(' + Math.round(rng() * 180) + ') ' : '';
          const larg = (spec.f === 'fio' ? 3 : 5) * (mini ? 1.3 : 1);
          sv('path', { class: 'fio', d, fill: 'none', stroke: spec.cor, 'stroke-width': larg, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: giro }, tg);
          if (!mini) sv('path', { class: 'fio', d, fill: 'none', stroke: 'rgba(255,255,255,.45)', 'stroke-width': larg * 0.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: giro + 'translate(-0.6 -0.8)' }, tg);
          return;
        }
        let n = (spec.n || 8) * spec.q;
        if (meio) n /= 2;
        if (mini) n *= 0.6;
        n = Math.max(1, Math.round(n));
        const pts = pontosNaMetade(n, rng, lado, 74);
        pts.forEach(([x, y]) => {
          const peso = pesoMovimento(spec);
          const giro = Math.round(rng() * 360), esc = (TAM * (0.85 + rng() * 0.3)).toFixed(2);
          const outer = sv('g', { class: 'peca', 'data-peso': peso, 'data-k': spec.nome, 'data-f': spec.f, 'data-x': f1(x), 'data-y': f1(y), 'data-r': giro, 'data-s': esc, transform: 'translate(' + f1(x) + ' ' + f1(y) + ') rotate(' + giro + ') scale(' + esc + ')' }, tg);
          if (!mini) {
            const sr = spec.r || (peso === 'leve' ? 4 : 5.5);
            // sombra sempre para baixo e à direita (mesma luz para todas), desfazendo o giro da peça
            const ca = Math.cos(-giro * Math.PI / 180), sa = Math.sin(-giro * Math.PI / 180);
            sv('ellipse', { class: 'top-sombra', 'data-peso': peso, cx: f1((1.1 * ca - 2.6 * sa) / esc), cy: f1((1.1 * sa + 2.6 * ca) / esc), rx: f1(sr * 0.82), ry: f1(Math.max(1.4, sr * 0.36)), fill: '#351707', opacity: peso === 'leve' ? 0.1 : 0.16 }, outer);
            if (peso === 'pesado') sv('circle', { class: 'impacto', r: 3.2, fill: 'none', stroke: 'rgba(126,73,18,.3)', 'stroke-width': 1.1, opacity: 0 }, outer);
          }
          const inner = sv('g', { class: 'top', 'data-peso': peso }, outer);
          desenharTop(inner, spec, rng, mini);
          // queijo derretendo por cima de parte das peças que ficam por baixo dele
          if (!mini && an.queijo && spec.z <= 2 && rng() < 0.5) {
            const a = rng() * 6.283;
            sv('path', { d: formaIrregular(rng, 2.6 + rng() * 1.6, 6, 0.4), fill: '#F5D27A', transform: 'translate(' + f1(Math.cos(a) * 6) + ' ' + f1(Math.sin(a) * 6) + ')' }, inner);
          }
        });
      });
    });
    const fat = sv('g', { class: 'fatias' }, raiz);
    const nF = PPPizza.fatias(D, cfg.tamanho);
    if (sabs.length) {
      for (let k = 0; k < nF; k++) {
        const a = (k / nF) * Math.PI * 2 + (meio ? Math.PI / 2 : 0);
        sv('line', { x1: 0, y1: 0, x2: f1(Math.cos(a) * 90), y2: f1(Math.sin(a) * 90), stroke: 'rgba(90,45,10,.24)', 'stroke-width': 1.1 }, fat);
      }
    }
    if (meio) sv('line', { class: 'linha-meio', x1: 0, y1: -89, x2: 0, y2: 89, stroke: 'rgba(120,70,20,.55)', 'stroke-width': 1.6 }, raiz);
  }
