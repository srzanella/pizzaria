/* Desenho do lanche em camadas (SVG, visto de lado): pão de cima, recheios na ordem do cardápio, pão de baixo.
   Compartilhado pelo site de hamburgueria (lanches.js) e pelo editor do cardápio na gestão (cardapio-lanches.js): o
   build insere este arquivo no lugar do marcador @@desenho-lanche@@, dentro do escopo de quem usa. Não depende de
   nada do escopo; tudo o que precisa vem nos parâmetros (D = cardápio da hamburgueria).

   Cada ingrediente do cardápio diz qual desenho usa (campo "desenho", uma das chaves de TIPOS_LANCHE) e, se quiser,
   a cor (queijo cheddar x prato, molho barbecue x maionese, pão brioche x australiano...). As formas são planas,
   com sombras e brilhos por cima (sem gradientes: vários SVG na mesma página não brigam por ids).

   API:
     TIPOS_LANCHE                         catálogo de desenhos (nome, altura, cor padrão, ordem natural na pilha)
     camadasDoLanche(D, lanche, opc)      lista de camadas de cima para baixo; opc = { tira:[id], adicionais:[{id,qtd}],
                                          ponto: 'mal'|'ponto'|'bem' } (ponto: a carne que aceita ponto ganha a faixa
                                          da cor do ponto, como no corte do hambúrguer)
     svgMiniLanche(camadas)               SVG completo (texto) para miniatura em <img> (blob)
     svgArteLanche(camadas, lado)         SVG completo com largura e altura (texto), para virar imagem (compartilhar)
     htmlPilhaLanche(camadas, alturaMax)  só o conteúdo do SVG (para viewBox "-130 -h/2 260 h")
     desenhaLanche(svg, camadas, o)       desenha num <svg> da página; com o.anima, as camadas novas caem, as que
                                          saem voam para o lado e as que ficam deslizam até o lugar novo
                                          (o.montar: monta de baixo para cima, uma camada por vez)
                                          o.vivo: personalização ao vivo (a camada tirada estoura num "pop" com
                                          migalhas, a que entra cai amassando e esticando, e a troca de cor, como o
                                          ponto da carne, é um esmaecer suave); o.mov = { dur, forca, curva } ajusta
                                          o ritmo ao estilo do template (PPEfeitos.mov()). Tudo opcional. */
  const NS_L = 'http://www.w3.org/2000/svg';
  const TIPOS_LANCHE = {
    pao: { nome: 'Pão', cor: '#DB8C3C', ordem: 0 },
    molho: { nome: 'Molho', alt: 5, enc: 1, cor: '#F3EBC9', ordem: 10 },
    alface: { nome: 'Alface', alt: 12, enc: 4, cor: '#6CBF4C', ordem: 15 },
    tomate: { nome: 'Tomate', alt: 10, enc: 2, cor: '#D63A2A', ordem: 20 },
    cebola: { nome: 'Cebola em anéis', alt: 6, enc: 1, cor: '#9C4E8C', ordem: 22 },
    picles: { nome: 'Picles', alt: 6, enc: 1, cor: '#7E9F3A', ordem: 24 },
    jalapeno: { nome: 'Pimenta (rodelas)', alt: 6, enc: 1, cor: '#3F8A2E', ordem: 24 },
    crispy: { nome: 'Cebola crispy', alt: 8, enc: 2, cor: '#D9A040', ordem: 26 },
    caramelizada: { nome: 'Cebola caramelizada', alt: 8, enc: 2, cor: '#A8611F', ordem: 28 },
    cogumelo: { nome: 'Cogumelos', alt: 8, enc: 2, cor: '#A47551', ordem: 30 },
    abacaxi: { nome: 'Abacaxi', alt: 9, enc: 2, cor: '#F2C230', ordem: 32 },
    ovo: { nome: 'Ovo', alt: 14, enc: 3, cor: '#FFFDF6', ordem: 38 },
    bacon: { nome: 'Bacon', alt: 10, enc: 2, cor: '#B4432E', ordem: 40 },
    presunto: { nome: 'Presunto / fatia fina', alt: 6, enc: 1, cor: '#E9A3A0', ordem: 42 },
    cremoso: { nome: 'Queijo cremoso', alt: 7, enc: 1, cor: '#FFF7E3', ordem: 45 },
    queijo: { nome: 'Queijo derretido', alt: 7, enc: 1, cor: '#F2A422', ordem: 50 },
    carne: { nome: 'Hambúrguer de carne', alt: 26, enc: 2, cor: '#6B3A22', ordem: 60 },
    frango: { nome: 'Frango empanado', alt: 26, enc: 2, cor: '#D9993F', ordem: 60 },
    veggie: { nome: 'Hambúrguer vegetal', alt: 24, enc: 2, cor: '#7A6F3A', ordem: 60 },
    costela: { nome: 'Carne desfiada', alt: 20, enc: 2, cor: '#7B3F22', ordem: 60 }
  };
  const ALT_TOPO = 62, ALT_BASE = 30;
  const PONTO_FAIXA = { mal: '#C2412F', ponto: '#DB7F6B' }; // as mesmas cores dos botões de ponto do site
  const f1 = (n) => Math.round(n * 10) / 10;
  function rngLanche(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function misturaCor(a, b, t) {
    const p = (c) => { c = String(c || '#888').replace('#', ''); if (c.length === 3) c = c.split('').map((x) => x + x).join(''); const n = parseInt(c.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const x = p(a), y = p(b);
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }
  const escuro = (c, t) => misturaCor(c, '#000000', t);
  const claro = (c, t) => misturaCor(c, '#ffffff', t);
  const corValida = (c) => (/^#[0-9A-Fa-f]{3}([0-9A-Fa-f]{3})?$/.test(String(c || '')) ? c : null);

  /* ---------------- formas (coordenadas locais: x de -110 a 110, y de 0 = topo da camada) ---------------- */
  // borda de cima/baixo irregular de um disco visto de lado (carne, frango)
  function disco(rng, w, alt, jit) {
    let d = 'M' + -w + ',' + f1(alt * 0.35) + ' Q' + (-w - 1) + ',1 ' + (-w + 8) + ',' + f1(1 + rng() * jit);
    for (let x = -w + 20; x < w - 8; x += 14) d += ' L' + x + ',' + f1(0.5 + rng() * jit);
    d += ' L' + (w - 8) + ',' + f1(1 + rng() * jit) + ' Q' + (w + 1) + ',1 ' + w + ',' + f1(alt * 0.35) + ' L' + w + ',' + f1(alt * 0.7) + ' Q' + (w + 1) + ',' + alt + ' ' + (w - 9) + ',' + f1(alt - rng() * jit * 0.6);
    for (let x = w - 22; x > -w + 8; x -= 14) d += ' L' + x + ',' + f1(alt - rng() * jit * 0.7);
    return d + ' L' + (-w + 9) + ',' + f1(alt - rng() * jit * 0.6) + ' Q' + (-w - 1) + ',' + alt + ' ' + -w + ',' + f1(alt * 0.7) + 'Z';
  }
  const pontos = (rng, n, x0, x1, y0, y1, r0, r1, cor, op) => Array.from({ length: n }, () => '<circle cx="' + f1(x0 + rng() * (x1 - x0)) + '" cy="' + f1(y0 + rng() * (y1 - y0)) + '" r="' + f1(r0 + rng() * (r1 - r0)) + '" fill="' + cor + '"' + (op ? ' opacity="' + op + '"' : '') + '/>').join('');
  // fatia que derrete: placa fina com pingos que escorrem por cima da camada de baixo
  function derretido(rng, cor, alt, n, fundo, redondo) {
    let h = '<path d="M-103,1 Q-103,0 -100,0 L100,0 Q103,0 103,1 L104,' + (alt - 1) + ' L-104,' + (alt - 1) + 'Z" fill="' + cor + '"/>';
    h += '<path d="M-103,0 L-113,' + (alt + 4) + ' Q-115,' + (alt + 10) + ' -109,' + (alt + 9) + ' L-99,' + (alt - 1) + 'Z" fill="' + cor + '"/><path d="M103,0 L113,' + (alt + 5) + ' Q115,' + (alt + 11) + ' 109,' + (alt + 10) + ' L99,' + (alt - 1) + 'Z" fill="' + cor + '"/>';
    const passo = 180 / n;
    for (let i = 0; i < n; i++) {
      const x = -86 + passo * i + rng() * passo * 0.6, d = fundo * (0.45 + rng() * 0.7), w = (redondo ? 6 : 5) + rng() * 5;
      h += '<path d="M' + f1(x - w) + ',' + (alt - 2) + ' C' + f1(x - w * 0.55) + ',' + (alt - 2) + ' ' + f1(x - w * (redondo ? 0.9 : 0.5)) + ',' + f1(alt + d) + ' ' + f1(x) + ',' + f1(alt + d) + ' C' + f1(x + w * (redondo ? 0.9 : 0.5)) + ',' + f1(alt + d) + ' ' + f1(x + w * 0.55) + ',' + (alt - 2) + ' ' + f1(x + w) + ',' + (alt - 2) + 'Z" fill="' + cor + '"/>';
      if (d > 7) h += '<ellipse cx="' + f1(x - 1.5) + '" cy="' + f1(alt + d - 3) + '" rx="1.4" ry="2" fill="#fff" opacity=".35"/>';
    }
    return h + '<path d="M-98,1.2 L98,1.2" stroke="' + claro(cor, 0.45) + '" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>';
  }
  function tira(rng, x0, x1, y0, esp, cor, faixa) {
    const ph = rng() * 6, cima = [], baixo = [];
    for (let x = x0; x <= x1; x += 8) { const y = y0 + 2.2 * Math.sin(x / 15 + ph); cima.push(f1(x) + ',' + f1(y)); baixo.unshift(f1(x) + ',' + f1(y + esp + Math.sin(x / 9 + ph) * 0.6)); }
    let h = '<path d="M' + cima.join(' L') + ' L' + baixo.join(' L') + 'Z" fill="' + cor + '"/>';
    if (faixa) h += '<path d="M' + cima.map((p) => { const [x, y] = p.split(','); return x + ',' + f1(+y + esp * 0.45); }).join(' L') + '" fill="none" stroke="' + faixa + '" stroke-width="1.5" stroke-linecap="round" opacity=".9"/>';
    return h + '<path d="M' + baixo.join(' L') + '" fill="none" stroke="' + escuro(cor, 0.3) + '" stroke-width="1" opacity=".7"/>';
  }
  const FORMAS = {
    'pao-topo': (c, rng) => {
      const cor = c.cor;
      let h = '<path d="M-104,55 C-106,24 -78,2 -36,-1 C-12,-3 12,-3 36,-1 C78,2 106,24 104,55 Q104,62 96,62 L-96,62 Q-104,62 -104,55Z" fill="' + cor + '"/>' +
        '<path d="M-104,48 Q0,60 104,48 L104,55 Q104,62 96,62 L-96,62 Q-104,62 -104,55Z" fill="' + escuro(cor, 0.16) + '"/>' +
        '<rect x="-97" y="57" width="194" height="5" rx="2.5" fill="' + claro(cor, 0.55) + '"/>' +
        '<ellipse cx="-40" cy="15" rx="27" ry="7" transform="rotate(-15 -40 15)" fill="#fff" opacity=".26"/><ellipse cx="-8" cy="6" rx="9" ry="3" fill="#fff" opacity=".2"/>';
      if (c.gergelim) for (let i = 0; i < 20; i++) {
        const x = -78 + rng() * 156, topo = 5 + Math.pow(Math.abs(x) / 82, 2) * 26, y = topo + 3 + rng() * 15;
        h += '<ellipse cx="' + f1(x) + '" cy="' + f1(y) + '" rx="3.4" ry="1.7" transform="rotate(' + Math.round(rng() * 80 - 40) + ' ' + f1(x) + ' ' + f1(y) + ')" fill="#FFF4D8" stroke="' + escuro(cor, 0.2) + '" stroke-width=".4"/>';
      }
      return h;
    },
    'pao-base': (c) => '<ellipse cx="0" cy="35" rx="120" ry="9" fill="#3C220E" opacity=".16"/>' +
      '<path d="M-100,3 Q-104,3 -103,9 L-98,22 Q-95,30 -86,30 L86,30 Q95,30 98,22 L103,9 Q104,3 100,3Z" fill="' + c.cor + '"/>' +
      '<path d="M-99,17 Q0,26 99,17 L98,22 Q95,30 86,30 L-86,30 Q-95,30 -98,22Z" fill="' + escuro(c.cor, 0.18) + '"/>' +
      '<path d="M-102,6 Q-102,0 -96,0 L96,0 Q102,0 102,6 L102,8 L-102,8Z" fill="' + claro(c.cor, 0.55) + '"/>',
    carne: (c, rng) => {
      // ponto da carne: bem passada fica mais escura; mal e ao ponto ganham a faixa rosada/vermelha do meio
      const cor = c.ponto === 'bem' ? escuro(c.cor, 0.2) : c.cor, faixa = PONTO_FAIXA[c.ponto];
      return '<path d="' + disco(rng, 106, 26, 2.6) + '" fill="' + cor + '"/>' +
        '<rect x="-103" y="17" width="206" height="9" rx="4.5" fill="' + escuro(cor, 0.3) + '" opacity=".55"/>' +
        (faixa ? '<rect x="-98" y="9" width="196" height="6" rx="3" fill="' + faixa + '" opacity=".92"/>' : '') +
        pontos(rng, 30, -98, 98, 5, 21, 0.9, 2.2, escuro(cor, 0.4), 0.7) + pontos(rng, 16, -96, 96, 4, 18, 0.7, 1.4, claro(cor, 0.3), 0.6) +
        '<path d="M-96,4 Q0,0 96,4" fill="none" stroke="' + claro(cor, 0.35) + '" stroke-width="2" stroke-linecap="round" opacity=".5"/>';
    },
    frango: (c, rng) => '<path d="' + disco(rng, 108, 26, 4) + '" fill="' + c.cor + '"/>' +
      '<rect x="-104" y="18" width="208" height="8" rx="4" fill="' + escuro(c.cor, 0.22) + '" opacity=".5"/>' +
      pontos(rng, 46, -100, 100, 3, 22, 1.1, 2.6, claro(c.cor, 0.3), 0.85) + pontos(rng, 26, -100, 100, 3, 22, 0.8, 1.8, escuro(c.cor, 0.28), 0.7),
    veggie: (c, rng) => '<path d="' + disco(rng, 104, 24, 2.2) + '" fill="' + c.cor + '"/>' +
      '<rect x="-101" y="16" width="202" height="8" rx="4" fill="' + escuro(c.cor, 0.28) + '" opacity=".5"/>' +
      pontos(rng, 22, -96, 96, 4, 19, 1, 2.2, '#5E9A3A', 0.85) + pontos(rng, 18, -96, 96, 4, 19, 0.8, 1.8, '#E7B55A', 0.7),
    costela: (c, rng) => {
      let h = '<path d="' + disco(rng, 104, 20, 3) + '" fill="' + escuro(c.cor, 0.15) + '"/>';
      for (let i = 0; i < 18; i++) {
        const x = -96 + rng() * 150, y = 3 + rng() * 14, l = 20 + rng() * 34;
        h += '<path d="M' + f1(x) + ',' + f1(y) + ' q' + f1(l / 2) + ',' + f1(rng() * 6 - 3) + ' ' + f1(l) + ',' + f1(rng() * 4 - 2) + '" fill="none" stroke="' + (i % 3 ? claro(c.cor, 0.18) : escuro(c.cor, 0.25)) + '" stroke-width="' + f1(2.4 + rng() * 1.4) + '" stroke-linecap="round"/>';
      }
      return h;
    },
    queijo: (c, rng) => derretido(rng, c.cor, 7, 6, 16, false),
    cremoso: (c, rng) => derretido(rng, c.cor, 7, 5, 11, true) + pontos(rng, 6, -90, 90, 1, 5, 1, 1.6, '#fff', 0.7),
    molho: (c, rng) => {
      let h = '<path d="M-98,1 Q-50,-1 0,1 Q50,-1 98,1 L97,4 L-97,4Z" fill="' + c.cor + '"/>';
      for (let i = 0; i < 7; i++) { const x = -84 + i * 28 + rng() * 10, d = 3 + rng() * 6, w = 3 + rng() * 2.5; h += '<path d="M' + f1(x - w) + ',3 C' + f1(x - w * 0.5) + ',3 ' + f1(x - w * 0.8) + ',' + f1(3 + d) + ' ' + f1(x) + ',' + f1(3 + d) + ' C' + f1(x + w * 0.8) + ',' + f1(3 + d) + ' ' + f1(x + w * 0.5) + ',3 ' + f1(x + w) + ',3Z" fill="' + c.cor + '"/>'; }
      return h + '<path d="M-80,1.4 L60,1.4" stroke="#fff" stroke-width="1" opacity=".35" stroke-linecap="round"/>';
    },
    bacon: (c, rng) => tira(rng, -108, 28, 1, 5.5, c.cor, '#F6D2BE') + tira(rng, -30, 108, 3.5, 5.5, c.cor, '#F6D2BE'),
    presunto: (c, rng) => tira(rng, -106, 106, 1, 4.5, c.cor, claro(c.cor, 0.45)),
    alface: (c, rng) => {
      const babado = (dy, cor) => {
        let d = 'M-114,' + (8 + dy);
        for (let x = -114; x < 114; x += 13) d += ' Q' + f1(x + 6.5) + ',' + f1(dy - 3 + rng() * 3) + ' ' + f1(x + 13) + ',' + f1(dy + 4 + rng() * 3);
        return '<path d="' + d + ' L112,' + (10 + dy) + ' Q0,' + (15 + dy) + ' -112,' + (10 + dy) + 'Z" fill="' + cor + '"/>';
      };
      let h = babado(0, escuro(c.cor, 0.2)) + babado(2, c.cor);
      for (let i = 0; i < 7; i++) { const x = -90 + i * 30 + rng() * 10; h += '<path d="M' + f1(x) + ',10 q4,-4 9,-5" fill="none" stroke="' + claro(c.cor, 0.35) + '" stroke-width="1.1" stroke-linecap="round"/>'; }
      return h;
    },
    tomate: (c, rng) => [-66, 66, 0].map((cx) => {
      let h = '<rect x="' + (cx - 38) + '" y="0" width="76" height="10" rx="5" fill="' + c.cor + '"/><rect x="' + (cx - 32) + '" y="2.2" width="64" height="5.6" rx="2.8" fill="' + claro(c.cor, 0.22) + '"/>';
      for (let i = 0; i < 4; i++) h += '<ellipse cx="' + f1(cx - 22 + i * 14 + rng() * 4) + '" cy="5" rx="2.2" ry="1.2" fill="#F6D27A"/>';
      return h;
    }).join(''),
    cebola: (c, rng) => Array.from({ length: 5 }, (_, i) => { const x = -102 + i * 40 + rng() * 8; return '<rect x="' + f1(x) + '" y="' + f1(rng()) + '" width="' + f1(36 + rng() * 8) + '" height="4.6" rx="2.3" fill="#F7EEF5" stroke="' + c.cor + '" stroke-width="1.6"/>'; }).join(''),
    picles: (c, rng) => Array.from({ length: 5 }, (_, i) => { const x = -80 + i * 40 + rng() * 6; return '<ellipse cx="' + f1(x) + '" cy="3.2" rx="15" ry="3" fill="' + c.cor + '" stroke="' + escuro(c.cor, 0.3) + '" stroke-width="1"/>' + pontos(rng, 3, x - 8, x + 8, 2.6, 3.8, 0.7, 0.9, claro(c.cor, 0.5)); }).join(''),
    jalapeno: (c, rng) => Array.from({ length: 7 }, (_, i) => { const x = -90 + i * 30 + rng() * 6; return '<ellipse cx="' + f1(x) + '" cy="3" rx="9" ry="3" fill="' + c.cor + '"/><ellipse cx="' + f1(x) + '" cy="3" rx="5.5" ry="1.7" fill="#CFE6A8"/>' + pontos(rng, 2, x - 3, x + 3, 2.6, 3.4, 0.6, 0.8, '#F4F1D0'); }).join(''),
    crispy: (c, rng) => pontos(rng, 34, -100, 100, 1.5, 7, 1.4, 2.7, c.cor, 0.95) + pontos(rng, 18, -96, 96, 1.5, 6.5, 1, 1.8, escuro(c.cor, 0.25), 0.9) +
      Array.from({ length: 10 }, () => { const x = -94 + rng() * 188, y = 2 + rng() * 4; return '<path d="M' + f1(x) + ',' + f1(y) + ' q3,-2.5 7,0" fill="none" stroke="' + claro(c.cor, 0.25) + '" stroke-width="1.8" stroke-linecap="round"/>'; }).join(''),
    caramelizada: (c, rng) => '<path d="M-98,3 Q0,1 98,3 L97,7 Q0,9 -97,7Z" fill="' + escuro(c.cor, 0.2) + '"/>' + Array.from({ length: 24 }, (_, i) => { const x = -98 + rng() * 186, y = 1.5 + rng() * 5; return '<path d="M' + f1(x) + ',' + f1(y) + ' q4,-3 8,0 t8,0" fill="none" stroke="' + (i % 2 ? c.cor : claro(c.cor, 0.28)) + '" stroke-width="2.5" stroke-linecap="round"/>'; }).join(''),
    cogumelo: (c, rng) => Array.from({ length: 7 }, (_, i) => { const x = -88 + i * 29 + rng() * 5; return '<path d="M' + f1(x - 13) + ',8 Q' + f1(x - 13) + ',0 ' + f1(x) + ',0 Q' + f1(x + 13) + ',0 ' + f1(x + 13) + ',8Z" fill="' + c.cor + '"/><path d="M' + f1(x - 7) + ',7 L' + f1(x - 4) + ',3 M' + f1(x) + ',7 L' + f1(x) + ',2.6 M' + f1(x + 7) + ',7 L' + f1(x + 4) + ',3" stroke="' + escuro(c.cor, 0.3) + '" stroke-width=".9"/>'; }).join(''),
    abacaxi: (c, rng) => '<rect x="-97" y="0" width="194" height="9" rx="3.5" fill="' + c.cor + '"/><path d="M-95,1.3 L95,1.3" stroke="' + claro(c.cor, 0.45) + '" stroke-width="1.4" stroke-linecap="round"/>' + pontos(rng, 14, -92, 92, 3, 7, 0.7, 1.3, escuro(c.cor, 0.3), 0.6),
    ovo: () => '<path d="M-90,12 C-99,5 -82,0 -62,2 C-42,3 -30,-1 0,0 C30,-1 46,3 66,2 C88,1 99,6 90,12 C70,16 -70,16 -90,12Z" fill="#FFFDF6" stroke="#EADFC6" stroke-width="1"/>' +
      '<path d="M-26,7 C-25,-11 25,-11 26,7Z" fill="#F5AE12"/><ellipse cx="-8" cy="-2" rx="6" ry="2.4" fill="#fff" opacity=".6"/>'
  };
  const infoTipo = (k) => (k === 'pao-topo' ? { alt: ALT_TOPO, enc: 3 } : k === 'pao-base' ? { alt: ALT_BASE, enc: 0 } : TIPOS_LANCHE[k] || TIPOS_LANCHE.molho);
  const ordemTipo = (k) => (TIPOS_LANCHE[k] || { ordem: 50 }).ordem;

  /** Camadas de cima para baixo: pão de cima, recheios (menos os tirados, mais os adicionais) e pão de baixo. */
  function camadasDoLanche(D, l, opc) {
    D = D || {}; l = l || {}; opc = opc || {};
    const ings = D.ingredientes || [];
    const ing = (id) => ings.find((x) => x.id === id);
    const tira = new Set(opc.tira || []);
    const lista = [];
    (l.ingredientes || []).forEach((x) => {
      const id = x && typeof x === 'object' ? x.id : x;
      const g = ing(id);
      if (!g || tira.has(id) || !TIPOS_LANCHE[g.desenho] || g.desenho === 'pao') return;
      lista.push(g);
    });
    // adicional pago com desenho: entra junto dos iguais (bacon extra ao lado do bacon) ou na ordem natural da pilha
    (opc.adicionais || []).forEach((a) => {
      const ad = (D.adicionais || []).find((x) => x.id === a.id);
      const g = ad && ing(ad.ing);
      if (!g || !TIPOS_LANCHE[g.desenho] || g.desenho === 'pao') return;
      for (let k = 0; k < Math.min(5, a.qtd || 1); k++) {
        let pos = -1;
        lista.forEach((x, i) => { if (x.desenho === g.desenho) pos = i + 1; });
        if (pos < 0) { pos = lista.findIndex((x) => ordemTipo(x.desenho) > ordemTipo(g.desenho)); if (pos < 0) pos = lista.length; }
        lista.splice(pos, 0, g);
      }
    });
    const pao = ing(l.pao) || ings.find((x) => x.desenho === 'pao') || {};
    const corPao = corValida(pao.cor) || TIPOS_LANCHE.pao.cor;
    const conta = {};
    const ponto = (PONTO_FAIXA[opc.ponto] || opc.ponto === 'bem') ? opc.ponto : '';
    const meio = lista.map((g) => {
      const n = conta[g.id] = (conta[g.id] || 0) + 1;
      const c = { chave: g.id + '#' + n, k: g.desenho, cor: corValida(g.cor) || TIPOS_LANCHE[g.desenho].cor, id: g.id };
      if (ponto && g.aceitaPonto && g.desenho === 'carne') c.ponto = ponto;
      return c;
    });
    return [{ chave: 'pao-topo', k: 'pao-topo', cor: corPao, gergelim: !!pao.gergelim, id: pao.id || '' }].concat(meio, [{ chave: 'pao-base', k: 'pao-base', cor: corPao, id: pao.id || '' }]);
  }
  function layoutLanche(camadas) {
    let y = 0;
    const itens = camadas.map((c, i) => { const t = infoTipo(c.k); const r = { c, y }; y += t.alt - (i < camadas.length - 1 ? t.enc : 0); return r; });
    return { itens, H: Math.max(y, 60) };
  }
  const assinatura = (c) => c.k + '|' + c.cor + '|' + (c.gergelim ? 1 : 0) + (c.ponto ? '|' + c.ponto : '');
  const htmlCamada = (c) => (FORMAS[c.k] || FORMAS.molho)(c, rngLanche(c.chave + c.k));
  // pilha centrada em (0,0); encolhe se passar da altura disponível
  function htmlPilhaLanche(camadas, alturaMax) {
    const L = layoutLanche(camadas), k = Math.min(1, (alturaMax || 230) / L.H);
    return '<g class="pilha" transform="translate(0 ' + f1(-L.H * k / 2 + 4) + ') scale(' + k.toFixed(3) + ')">' +
      L.itens.slice().reverse().map((it) => '<g transform="translate(0 ' + f1(it.y) + ')">' + htmlCamada(it.c) + '</g>').join('') + '</g>';
  }
  const svgMiniLanche = (camadas) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-130 -130 260 260">' + htmlPilhaLanche(camadas, 226) + '</svg>';
  const svgArteLanche = (camadas, lado) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-130 -130 260 260" width="' + (lado || 1000) + '" height="' + (lado || 1000) + '">' + htmlPilhaLanche(camadas, 226) + '</svg>';

  // "pop" da camada tirada: estica, estoura e solta migalhas da cor dela (personalização ao vivo)
  function popCamada(pilha, g, t0, fd, ff) {
    g.style.transformBox = 'fill-box'; g.style.transformOrigin = '50% 50%';
    const a = g.animate([
      { transform: t0 + ' scale(1,1)', opacity: 1 },
      { transform: t0 + ' scale(' + (1 + 0.08 * ff).toFixed(3) + ',' + (1 + 0.45 * ff).toFixed(3) + ')', opacity: 1, offset: 0.3 },
      { transform: t0 + ' scale(' + (1 + 0.14 * ff).toFixed(3) + ',.1)', opacity: 0 }
    ], { duration: Math.round(340 * fd), easing: 'cubic-bezier(.4,0,.7,.4)', fill: 'forwards' });
    a.onfinish = () => g.remove();
    const y = +((t0.match(/translate\(0px,\s*(-?[\d.]+)px\)/) || [])[1] || 0);
    const cor = String(g.getAttribute('data-sig') || '').split('|')[1] || '#C98B4A';
    const m = document.createElementNS(NS_L, 'g');
    m.setAttribute('class', 'saindo migalhas');
    m.setAttribute('aria-hidden', 'true');
    const rng = rngLanche(t0 + cor);
    for (let i = 0; i < 9; i++) {
      const c = document.createElementNS(NS_L, 'circle');
      const x = -80 + rng() * 160, r = 2.6 + rng() * 3.6;
      c.setAttribute('cx', f1(x)); c.setAttribute('cy', f1(y + 6)); c.setAttribute('r', f1(r)); c.setAttribute('fill', i % 3 ? cor : claro(cor, 0.35));
      m.appendChild(c);
      const dx = (x < 0 ? -1 : 1) * (18 + rng() * 44) * ff, dy = -(16 + rng() * 34) * ff;
      c.animate([{ transform: 'translate(0px,0px) scale(1)', opacity: 1 }, { transform: 'translate(' + f1(dx * 0.7) + 'px,' + f1(dy) + 'px) scale(.9)', opacity: 1, offset: 0.45 }, { transform: 'translate(' + f1(dx) + 'px,' + f1(dy + 46) + 'px) scale(.2)', opacity: 0 }], { duration: Math.round((460 + rng() * 160) * fd), easing: 'cubic-bezier(.2,.6,.5,1)', fill: 'forwards' });
    }
    pilha.appendChild(m);
    setTimeout(() => m.remove(), Math.round(700 * fd) + 60);
  }
  // camada que entra na pilha: cai, amassa no impacto e estica de volta (bacon extra, queijo, ingrediente devolvido)
  function caiAmassando(g, y, t, atraso, fd, ff) {
    g.style.transformBox = 'fill-box'; g.style.transformOrigin = '50% 100%';
    const sx = (v) => (1 + v * ff).toFixed(3);
    return g.animate([
      { transform: 'translate(0px,' + f1(y - 150) + 'px) scale(.94,1.14)', opacity: 0, easing: 'cubic-bezier(.55,0,1,.6)' },
      { transform: 'translate(0px,' + f1(y - 40) + 'px) scale(.96,1.1)', opacity: 1, offset: 0.45, easing: 'cubic-bezier(.3,0,.6,1)' },
      { transform: t + ' scale(' + sx(0.16) + ',' + sx(-0.34) + ')', offset: 0.64, easing: 'cubic-bezier(.3,.6,.4,1)' },
      { transform: t + ' scale(' + sx(-0.05) + ',' + sx(0.1) + ')', offset: 0.82, easing: 'ease-in-out' },
      { transform: t + ' scale(1,1)' }
    ], { duration: Math.round(640 * fd), delay: atraso, fill: 'backwards' });
  }
  const somaTransform = typeof KeyframeEffect !== 'undefined' && 'composite' in KeyframeEffect.prototype;

  function desenhaLanche(svg, camadas, o) {
    o = o || {};
    const vb = String(svg.getAttribute('viewBox') || '-130 -150 260 300').split(/[\s,]+/).map(Number);
    const L = layoutLanche(camadas), k = Math.min(1, (vb[3] - 36) / L.H);
    let pilha = svg.querySelector('.pilha');
    if (!pilha) { pilha = document.createElementNS(NS_L, 'g'); pilha.setAttribute('class', 'pilha'); svg.appendChild(pilha); }
    const anima = !!o.anima && typeof pilha.animate === 'function';
    const mv = o.mov || {}, fd = mv.dur || 1, ff = mv.forca || 1, vivo = !!o.vivo && !o.montar;
    const MOVE = { duration: Math.round(420 * fd), easing: mv.curva || 'cubic-bezier(.3,.9,.3,1)' };
    const tp = 'translate(0px,' + f1(-L.H * k / 2 + 4) + 'px) scale(' + k.toFixed(3) + ')';
    const tpAntes = pilha.style.transform;
    pilha.style.transform = tp;
    if (anima && tpAntes && tpAntes !== tp) pilha.animate([{ transform: tpAntes }, { transform: tp }], MOVE);
    const existentes = new Map();
    Array.from(pilha.children).forEach((g) => { if (!g.classList.contains('saindo')) existentes.set(g.getAttribute('data-c'), g); });
    const novas = new Set(L.itens.map((x) => x.c.chave));
    let lado = 1;
    existentes.forEach((g, ch) => {
      if (novas.has(ch)) return;
      existentes.delete(ch);
      if (!anima) { g.remove(); return; }
      g.classList.add('saindo');
      lado = -lado;
      const t0 = g.style.transform || 'translate(0px,0px)';
      if (vivo) { popCamada(pilha, g, t0, fd, ff); return; }
      const a = g.animate([{ transform: t0, opacity: 1 }, { transform: t0 + ' translate(' + lado * 170 + 'px,-34px) rotate(' + lado * 16 + 'deg)', opacity: 0 }], { duration: 380, easing: 'cubic-bezier(.5,0,.8,.5)', fill: 'forwards' });
      a.onfinish = () => g.remove();
    });
    let ant = null, nNovas = 0;
    const deBaixo = L.itens.slice().reverse();
    const pousos = []; // camadas novas (personalização ao vivo): as de baixo sentem o impacto
    deBaixo.forEach((it, iBaixo) => {
      const t = 'translate(0px,' + f1(it.y) + 'px)';
      const sig = assinatura(it.c);
      let g = existentes.get(it.c.chave);
      if (g) {
        if (g.getAttribute('data-sig') !== sig) {
          if (anima && vivo) {
            // troca de cor (ponto da carne, outro queijo): a camada nova aparece por cima e a velha some, suave
            const nova = document.createElementNS(NS_L, 'g');
            nova.setAttribute('class', 'cam');
            nova.setAttribute('data-c', it.c.chave);
            nova.setAttribute('data-sig', sig);
            nova.innerHTML = htmlCamada(it.c);
            nova.style.transform = g.style.transform;
            pilha.insertBefore(nova, g.nextSibling);
            g.classList.add('saindo');
            const velha = g;
            velha.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.round(520 * fd), easing: 'ease-in', fill: 'forwards' }).onfinish = () => velha.remove();
            nova.animate([{ opacity: 0 }, { opacity: 1 }], { duration: Math.round(420 * fd), easing: 'ease-out' });
            g = nova;
          } else { g.innerHTML = htmlCamada(it.c); g.setAttribute('data-sig', sig); if (anima) g.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 320 }); }
        }
        const antes = g.style.transform;
        if (antes !== t) { g.style.transform = t; if (anima && antes) g.animate([{ transform: antes }, { transform: t }], MOVE); }
      } else {
        g = document.createElementNS(NS_L, 'g');
        g.setAttribute('class', 'cam');
        g.setAttribute('data-c', it.c.chave);
        g.setAttribute('data-sig', sig);
        g.innerHTML = htmlCamada(it.c);
        g.style.transform = t;
        pilha.insertBefore(g, ant ? ant.nextSibling : pilha.firstChild);
        if (anima) {
          const atraso = o.montar ? nNovas * (o.passo || 120) : nNovas * 45;
          nNovas++;
          if (vivo) { caiAmassando(g, it.y, t, atraso, fd, ff); pousos.push({ i: iBaixo, quando: atraso + Math.round(640 * fd * 0.62) }); }
          else g.animate([{ transform: 'translate(0px,' + f1(it.y - 130) + 'px)', opacity: 0 }, { transform: t, opacity: 1 }], { duration: Math.round(540 * fd), delay: atraso, easing: mv.mola || 'cubic-bezier(.34,1.32,.55,1)', fill: 'backwards' });
        }
      }
      ant = g;
    });
    // impacto: no pouso, as camadas de baixo descem um tiquinho e voltam (só onde o navegador soma transformações)
    if (anima && vivo && pousos.length && somaTransform) {
      const camadasG = Array.from(pilha.children).filter((x) => !x.classList.contains('saindo'));
      pousos.forEach((p) => camadasG.slice(0, p.i).forEach((x, j) => {
        const desce = (4.5 * (j + 1) / p.i) * ff; // o pão de baixo quase não mexe; a camada logo abaixo afunda mais
        x.animate([{ transform: 'translate(0px,0px)' }, { transform: 'translate(0px,' + f1(desce) + 'px)', offset: 0.35 }, { transform: 'translate(0px,0px)' }], { duration: Math.round(300 * fd), delay: p.quando, easing: 'ease-out', composite: 'add' });
      }));
    }
  }
