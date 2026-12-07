/* Gestão — gráficos em SVG/HTML feitos à mão (sem biblioteca): linha, colunas, mapa de calor, ranking, barra
   segmentada, mapa radial de bairros e cartões de número. Toda marca tem dica ao passar o mouse ou focar, e todo
   gráfico tem a vista em tabela. Cores: verde da marca para uma série; paleta categórica validada para partes. */
const COR = { v1: '#1F7A4C', v2: '#E07B24', v3: '#2F6FD0', v4: '#D4A017', v5: '#B8336A', cinza: '#B3AA9C', grade: '#ECE5D6' };
const CATEG = [COR.v1, COR.v2, COR.v3, COR.v4, COR.v5];
// rampa sequencial (um tom, claro → escuro) para o mapa de calor
const RAMPA = ['#EEF5F0', '#D2E8D9', '#ADD4B9', '#7FB993', '#539C6D', '#2E7D4F', '#175A31'];
const TEXTO_SOBRE = { [COR.v1]: '#fff', [COR.v2]: '#1E1B16', [COR.v3]: '#fff', [COR.v4]: '#1E1B16', [COR.v5]: '#fff' };

/* ---------- dica (tooltip) única, por delegação ---------- */
let dicaEl = null;
function ligaDicas(raiz) {
  dicaEl = document.createElement('div');
  dicaEl.className = 'dica'; dicaEl.setAttribute('role', 'tooltip'); dicaEl.hidden = true;
  document.body.appendChild(dicaEl);
  let atual = null;
  const mostra = (alvo, x, y) => {
    if (alvo !== atual) { dicaEl.innerHTML = alvo.getAttribute('data-dica'); atual = alvo; }
    dicaEl.hidden = false;
    const w = dicaEl.offsetWidth, h = dicaEl.offsetHeight;
    // centrada acima do ponteiro, com a setinha; perto das bordas, encosta do lado que cabe
    let left = x - w / 2, top = y - h - 14, embaixo = false;
    if (left < 8) left = 8;
    if (left + w > innerWidth - 8) left = innerWidth - 8 - w;
    if (top < 8) { top = y + 20; embaixo = true; }
    dicaEl.classList.toggle('embaixo', embaixo);
    dicaEl.style.setProperty('--seta', Math.max(12, Math.min(w - 12, x - left)).toFixed(0) + 'px');
    dicaEl.style.transform = 'translate(' + left.toFixed(0) + 'px,' + top.toFixed(0) + 'px)';
  };
  const esconde = () => { dicaEl.hidden = true; atual = null; };
  raiz.addEventListener('pointermove', (e) => {
    const a = e.target.closest('[data-dica]');
    if (!a) { esconde(); return; }
    mostra(a, e.clientX, e.clientY);
  });
  raiz.addEventListener('pointerleave', esconde);
  raiz.addEventListener('focusin', (e) => {
    const a = e.target.closest('[data-dica]');
    if (!a) { esconde(); return; }
    const r = a.getBoundingClientRect();
    mostra(a, r.left + r.width / 2, r.top);
  });
  raiz.addEventListener('focusout', esconde);
  document.addEventListener('scroll', () => { if (dicaEl) esconde(); }, true);
}
// texto da dica: escapa o conteúdo (nomes vêm dos pedidos) e de novo para caber no atributo. extra: { txt, tom: 'bom'|'ruim'|'' }
const dica = (forte, fraco, extra) => esc('<b>' + esc(forte) + '</b>' + (fraco ? '<span>' + esc(fraco) + '</span>' : '') + (extra && extra.txt ? '<em class="' + (extra.tom || '') + '">' + esc(extra.txt) + '</em>' : ''));
// comparação para a dica: "▲ 12% vs. a semana anterior"
function compDica(atual, ant, rotulo, melhorMaior = true) {
  if (ant == null || !Number.isFinite(ant) || !ant || atual == null) return null;
  const d = (atual - ant) / Math.abs(ant);
  if (Math.abs(d) < 0.005) return { txt: '= ' + rotulo, tom: '' };
  return { txt: (d > 0 ? '▲ ' : '▼ ') + num(Math.abs(d) * 100, Math.abs(d) < 0.1 ? 1 : 0) + '% ' + rotulo, tom: d > 0 === melhorMaior ? 'bom' : 'ruim' };
}

/* ---------- escala "redonda" para eixos ---------- */
function escalaEixo(max, passos = 4) {
  if (!(max > 0)) return { max: 1, passo: 1, ticks: [0, 1] };
  const bruto = max / passos;
  const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= bruto) || 10 * mag;
  const topo = Math.ceil(max / passo) * passo;
  const ticks = [];
  for (let v = 0; v <= topo + 1e-9; v += passo) ticks.push(Math.round(v * 1e6) / 1e6);
  return { max: topo, passo, ticks };
}

/* ---------- cartão de número ---------- */
function variacao(atual, ant, melhorMaior = true, rotulo = 'vs. período anterior') {
  if (ant == null || !Number.isFinite(ant) || atual == null) return '';
  if (!ant) return atual ? '<span class="delta neutro">novo ' + esc(rotulo) + '</span>' : '';
  const d = (atual - ant) / Math.abs(ant);
  if (Math.abs(d) < 0.005) return '<span class="delta neutro">= ' + esc(rotulo) + '</span>';
  const bom = d > 0 === melhorMaior;
  return '<span class="delta ' + (bom ? 'bom' : 'ruim') + '"><i aria-hidden="true">' + (d > 0 ? '▲' : '▼') + '</i>' + num(Math.abs(d) * 100, Math.abs(d) < 0.1 ? 1 : 0) + '% <small>' + esc(rotulo) + '</small></span>';
}
function sparkline(vals) {
  if (!vals || vals.length < 2) return '';
  const W = 120, H = 30, mx = Math.max(...vals, 1), mn = Math.min(...vals, 0);
  const x = (i) => (i / (vals.length - 1)) * (W - 6) + 3, y = (v) => H - 4 - ((v - mn) / (mx - mn || 1)) * (H - 8);
  const d = vals.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ');
  const u = vals.length - 1;
  return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><path class="spark-l" pathLength="1" d="' + d + '" fill="none" stroke="' + COR.cinza + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle class="spark-p" cx="' + x(u).toFixed(1) + '" cy="' + y(vals[u]).toFixed(1) + '" r="3.5" fill="' + COR.v1 + '" stroke="#fff" stroke-width="2"/></svg>';
}
// o.conta: [número, formato] faz o valor contar até o número quando a página aparece (formatos em FMT_CONTA)
const FMT_CONTA = { brl: (v) => brl(v), brl0: (v) => brl0(v), brlTile: (v) => brlTile(v), num: (v) => num(Math.round(v)), pct: (v) => pct(v), pct1: (v) => pct(v, 1) };
function tile(o) {
  return '<div class="tile' + (o.heroi ? ' heroi' : '') + '"><span class="tile-rot">' + esc(o.rotulo) + (o.ajuda ? ' <i class="ajuda" tabindex="0" data-dica="' + dica(o.rotulo, o.ajuda) + '">?</i>' : '') + '</span>' +
    '<b class="tile-val"' + (o.conta && Number.isFinite(o.conta[0]) ? ' data-conta="' + o.conta[0] + '" data-fmt="' + o.conta[1] + '"' : '') + '>' + o.valor + '</b>' + (o.delta || '') + (o.sub ? '<span class="tile-sub">' + o.sub + '</span>' : '') + (o.spark ? sparkline(o.spark) : '') + '</div>';
}
// números dos cartões contando a partir de zero (uma vez, quando a página é montada)
function contaTiles(raiz) {
  if (!window.PPEfeitos || PPEfeitos.reduz) return;
  $$('[data-conta]', raiz).forEach((el) => {
    const v = +el.dataset.conta, f = FMT_CONTA[el.dataset.fmt];
    if (!f || !Number.isFinite(v) || !v) return;
    PPEfeitos.conta(el, 0, v, { fmt: (x) => f(el.dataset.fmt === 'num' ? Math.round(x) : x), dur: 900 });
  });
}
// valores grandes nos cartões ficam compactos (R$ 54,4 mil), com o valor exato embaixo
const brlTile = (v) => (Math.abs(v) >= 1e4 ? brlCurto(v) : brl(v));
const exato = (v) => (Math.abs(v) >= 1e4 ? brl(v) + ' no total' : '');
function medidor(valor, meta) {
  const f = meta > 0 ? Math.min(1, valor / meta) : 0;
  return '<div class="medidor" role="meter" aria-valuemin="0" aria-valuemax="' + Math.round(meta) + '" aria-valuenow="' + Math.round(valor) + '" aria-label="Meta do dia"><i style="width:' + (f * 100).toFixed(1) + '%"></i></div>';
}

/* ---------- linha no tempo (este período × anterior) ---------- */
function grafLinha(pontos, o = {}) {
  const fmt = o.fmt || brl0, curto = o.curto || brlCurto;
  const W = 760, H = o.alt || 230, esq = 58, dir = 14, topo = 16, base = H - 30;
  const n = pontos.length;
  if (!n) return vazioMini('Sem dados no período.');
  const mx = Math.max(...pontos.map((p) => Math.max(p.y || 0, o.comparar ? p.y2 || 0 : 0)), 0);
  const ex = escalaEixo(mx);
  const X = (i) => esq + (n === 1 ? (W - esq - dir) / 2 : (i / (n - 1)) * (W - esq - dir));
  const Y = (v) => base - (v / ex.max) * (base - topo);
  let g = '';
  ex.ticks.forEach((t) => { g += '<line class="grade" x1="' + esq + '" x2="' + (W - dir) + '" y1="' + Y(t).toFixed(1) + '" y2="' + Y(t).toFixed(1) + '"/><text class="eixo" x="' + (esq - 8) + '" y="' + (Y(t) + 4).toFixed(1) + '" text-anchor="end">' + esc(curto(t)) + '</text>'; });
  const linha = (k) => pontos.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(p[k] || 0).toFixed(1)).join(' ');
  const area = linha('y') + ' L' + X(n - 1).toFixed(1) + ',' + base + ' L' + X(0).toFixed(1) + ',' + base + ' Z';
  const passoRot = Math.max(1, Math.ceil(n / (o.maxRotulos || 8)));
  const idx = [];
  for (let i = 0; i < n; i += passoRot) idx.push(i);
  if (n > 1) { if (n - 1 - idx[idx.length - 1] >= passoRot * 0.6) idx.push(n - 1); else idx[idx.length - 1] = n - 1; }
  const rotular = new Set(idx);
  let rx = '';
  pontos.forEach((p, i) => { if (rotular.has(i)) rx += '<text class="eixo" x="' + X(i).toFixed(1) + '" y="' + (base + 18) + '" text-anchor="' + (i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle') + '">' + esc(p.rot) + '</text>'; });
  const iMax = pontos.reduce((a, p, i) => ((p.y || 0) > (pontos[a].y || 0) ? i : a), 0);
  const larg = (W - esq - dir) / Math.max(1, n - (n === 1 ? 0 : 1));
  const total = pontos.reduce((s, p) => s + (p.y || 0), 0);
  const alvos = pontos.map((p, i) => {
    const extra = o.comparar ? compDica(p.y || 0, p.y2 || 0, 'vs. ' + (p.dica2 || 'antes'), o.melhorMaior !== false) : null;
    const fraco = (p.dica || p.rot) + (o.comparar ? ' · antes ' + fmt(p.y2 || 0) : !o.semParte && total > 0 && n > 1 ? ' · ' + pct((p.y || 0) / total, 1) + ' do período' : '');
    return '<g class="alvo-x" tabindex="0" data-dica="' + dica(fmt(p.y || 0), fraco, extra) + '"><rect x="' + (X(i) - larg / 2).toFixed(1) + '" y="' + topo + '" width="' + larg.toFixed(1) + '" height="' + (base - topo) + '"/><line class="cruz" x1="' + X(i).toFixed(1) + '" x2="' + X(i).toFixed(1) + '" y1="' + topo + '" y2="' + base + '"/>' +
      (o.comparar ? '<circle class="cruz" cx="' + X(i).toFixed(1) + '" cy="' + Y(p.y2 || 0).toFixed(1) + '" r="3.5" fill="#fff" stroke="' + COR.cinza + '" stroke-width="2"/>' : '') +
      '<circle class="cruz ponto" cx="' + X(i).toFixed(1) + '" cy="' + Y(p.y || 0).toFixed(1) + '" r="5" fill="' + COR.v1 + '" stroke="#fff" stroke-width="2"/></g>';
  }).join('');
  const leg = o.comparar ? '<div class="legenda"><span><i class="chave-linha" style="background:' + COR.v1 + '"></i>' + esc(o.nomeAtual || 'Este período') + '</span><span><i class="chave-linha tracejada"></i>' + esc(o.nomeAnterior || 'Período anterior') + '</span></div>' : '';
  // entrada: a linha se desenha (traço), a área e a comparação aparecem depois; "reduzir movimento" desliga tudo (CSS)
  return leg + '<svg class="graf graf-linha" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.titulo || 'Evolução no período') + '">' + g +
    '<line class="base" x1="' + esq + '" x2="' + (W - dir) + '" y1="' + base + '" y2="' + base + '"/>' +
    (o.comparar ? '<path class="linha-ant" d="' + linha('y2') + '" fill="none" stroke="' + COR.cinza + '" stroke-width="2" stroke-dasharray="5 4" stroke-linejoin="round"/>' : '') +
    '<path class="linha-area" d="' + area + '" fill="' + COR.v1 + '" fill-opacity=".1"/><path class="linha-atual" pathLength="1" d="' + linha('y') + '" fill="none" stroke="' + COR.v1 + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
    (n > 1 ? '<text class="valor surge" x="' + X(iMax).toFixed(1) + '" y="' + (Y(pontos[iMax].y || 0) - 10).toFixed(1) + '" text-anchor="middle">' + esc(curto(pontos[iMax].y || 0)) + '</text>' : '') +
    rx + alvos + '</svg>';
}

/* ---------- colunas ---------- */
function grafColunas(dados, o = {}) {
  const fmt = o.fmt || ((v) => num(v));
  const W = o.larg || 560, H = o.alt || 200, esq = 40, dir = 8, topo = 20, base = H - 26;
  if (!dados.length) return vazioMini('Sem dados.');
  const ex = escalaEixo(Math.max(...dados.map((d) => d.v), 0));
  const passoX = (W - esq - dir) / dados.length;
  const bw = Math.min(24, passoX * 0.62);
  const Y = (v) => base - (v / ex.max) * (base - topo);
  let g = '';
  ex.ticks.forEach((t) => { g += '<line class="grade" x1="' + esq + '" x2="' + (W - dir) + '" y1="' + Y(t).toFixed(1) + '" y2="' + Y(t).toFixed(1) + '"/><text class="eixo" x="' + (esq - 6) + '" y="' + (Y(t) + 4).toFixed(1) + '" text-anchor="end">' + esc(o.curto ? o.curto(t) : num(t)) + '</text>'; });
  const iMax = dados.reduce((a, d, i) => (d.v > dados[a].v ? i : a), 0);
  const passoRot = Math.max(1, Math.ceil(dados.length / (o.maxRotulos || 14)));
  const total = dados.reduce((s, d) => s + (d.v || 0), 0);
  const cols = dados.map((d, i) => {
    const cx = esq + (i + 0.5) * passoX, h = Math.max(0, (d.v / ex.max) * (base - topo)), x = cx - bw / 2, y = base - h, r = Math.min(4, h);
    // entrada: cada coluna cresce da base (transform), uma depois da outra
    const forma = h > 0 ? '<path class="col" style="--i:' + i + (d.cor ? ';fill:' + d.cor : '') + '" d="M' + x.toFixed(1) + ',' + base + ' V' + (y + r).toFixed(1) + ' Q' + x.toFixed(1) + ',' + y.toFixed(1) + ' ' + (x + r).toFixed(1) + ',' + y.toFixed(1) + ' H' + (x + bw - r).toFixed(1) + ' Q' + (x + bw).toFixed(1) + ',' + y.toFixed(1) + ' ' + (x + bw).toFixed(1) + ',' + (y + r).toFixed(1) + ' V' + base + ' Z"/>' : '';
    const rot = o.semDestaque || i !== iMax || !d.v ? '' : '<text class="valor surge" x="' + cx.toFixed(1) + '" y="' + (y - 6).toFixed(1) + '" text-anchor="middle">' + esc(fmt(d.v)) + '</text>';
    const parte = !o.semParte && total > 0 && d.v > 0 ? ' · ' + pct(d.v / total, 1) + ' do total' : '';
    return '<g class="alvo" tabindex="0" data-dica="' + dica(fmt(d.v), (d.dica || d.rot) + parte, i === iMax && d.v > 0 && dados.length > 2 && !o.semDestaque ? { txt: o.maiorTxt || 'o maior do gráfico', tom: o.maiorTom == null ? 'bom' : o.maiorTom } : null) + '"><rect x="' + (cx - passoX / 2).toFixed(1) + '" y="' + topo + '" width="' + passoX.toFixed(1) + '" height="' + (base - topo + 22) + '" fill="transparent"/>' + forma + rot +
      (i % passoRot === 0 ? '<text class="eixo" x="' + cx.toFixed(1) + '" y="' + (base + 17) + '" text-anchor="middle">' + esc(d.rot) + '</text>' : '') + '</g>';
  }).join('');
  return '<svg class="graf graf-col" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.titulo || '') + '">' + g + '<line class="base" x1="' + esq + '" x2="' + (W - dir) + '" y1="' + base + '" y2="' + base + '"/>' + cols + '</svg>';
}

/* ---------- mapa de calor (dia da semana × hora) ---------- */
function grafCalor(linhas, colunas, o = {}) {
  const mx = Math.max(1, ...linhas.flatMap((l) => l.celulas.map((c) => c.v)));
  const passo = (v) => (v <= 0 ? -1 : Math.min(RAMPA.length - 1, Math.floor((v / mx) * (RAMPA.length - 1) + 0.5)));
  let h = '<div class="calor" style="grid-template-columns:44px repeat(' + colunas.length + ',minmax(0,1fr))" role="table" aria-label="' + esc(o.titulo || 'Mapa de calor') + '"><span></span>' + colunas.map((c) => '<span class="calor-col" role="columnheader">' + esc(c) + '</span>').join('');
  linhas.forEach((l, li) => {
    h += '<span class="calor-lin" role="rowheader">' + esc(l.rot) + '</span>';
    l.celulas.forEach((c, ci) => {
      const s = passo(c.v);
      h += '<span class="calor-cel' + (s < 0 ? ' zero' : '') + (l.fechado ? ' fechado' : '') + '" role="cell" tabindex="0" style="--c:' + (ci + li) + (s >= 0 ? ';background:' + RAMPA[s] : '') + '" data-dica="' + dica(o.fmt ? o.fmt(c.v) : num(c.v), c.dica, l.fechado ? { txt: 'dia fechado no horário de hoje', tom: '' } : c.v === mx && c.v > 0 ? { txt: 'o pico da semana', tom: 'bom' } : null) + '"></span>';
    });
  });
  h += '</div><div class="calor-escala" aria-hidden="true"><span>menos</span>' + RAMPA.map((c) => '<i style="background:' + c + '"></i>').join('') + '<span>mais</span></div>';
  return h;
}

/* ---------- ranking (barras horizontais, uma cor, maior primeiro) ---------- */
function ranking(linhas, o = {}) {
  if (!linhas.length) return vazioMini(o.vazio || 'Sem dados no período.');
  const mx = Math.max(...linhas.map((l) => l.v), 1);
  return '<ol class="ranking' + (o.compacto ? ' compacto' : '') + (linhas.some((l) => l.arte) ? ' com-arte' : '') + '">' + linhas.map((l, i) =>
    '<li tabindex="0" style="--i:' + i + '"' + (l.dica ? ' data-dica="' + l.dica + '"' : '') + (l.acao ? ' data-acao="' + esc(l.acao) + '" data-valor="' + esc(l.valorAcao || '') + '" class="clicavel"' : '') + '>' + (l.arte ? '<span class="rk-arte">' + l.arte + '</span>' : '<span class="rk-pos">' + (i + 1) + '</span>') + '<span class="rk-nome">' + esc(l.nome) + (l.sub ? '<small>' + esc(l.sub) + '</small>' : '') + '</span>' +
    '<span class="rk-barra"><i style="width:' + Math.max(1.5, (l.v / mx) * 100).toFixed(1) + '%"></i></span><span class="rk-val">' + l.rotulo + '</span></li>').join('') + '</ol>';
}

/* ---------- partes de um todo: barra fina + linhas com os números ---------- */
function partes(lista, o = {}) {
  const tot = lista.reduce((s, p) => s + p.v, 0);
  if (!tot) return vazioMini('Sem dados no período.');
  const fmt = o.fmt || ((v) => num(v));
  return '<div class="seg" role="img" aria-label="' + esc(lista.map((p) => p.nome + ' ' + pct(p.v / tot)).join(', ')) + '">' + lista.filter((p) => p.v > 0).map((p) => '<i tabindex="0" style="flex-grow:' + p.v + ';background:' + p.cor + '" data-dica="' + dica(pct(p.v / tot), p.nome + ' · ' + fmt(p.v)) + '"></i>').join('') + '</div>' +
    '<ul class="seg-lista">' + lista.map((p) => '<li><i style="background:' + p.cor + '"></i><span>' + esc(p.nome) + '</span><b>' + pct(p.v / tot) + '</b><span class="seg-v">' + fmt(p.v) + (p.extra ? ' · ' + p.extra : '') + '</span></li>').join('') + '</ul>';
}

/* ---------- mapa radial: direção real a partir das coordenadas, distância pela rota (escala de raiz) ---------- */
function mapaBairros(bairros, faixas, o = {}) {
  const maxKm = Math.max(5, ...faixas.map((f) => f.ateKm), ...bairros.map((b) => b.km || 0));
  const R = 112, raio = (km) => R * Math.sqrt(Math.min(1, Math.max(0, km) / maxKm));
  const maxQ = Math.max(1, ...bairros.map((b) => b.qtd));
  let s = '<svg class="mapa-radial" viewBox="-130 -130 260 260" role="img" aria-label="Mapa de pedidos por bairro"><circle r="124" fill="#F6EEDD"/>';
  faixas.slice().sort((a, b) => b.ateKm - a.ateKm).forEach((f) => { s += '<circle r="' + raio(f.ateKm).toFixed(1) + '" fill="none" stroke="#D9CBB0" stroke-width="1" stroke-dasharray="3 3"/><text class="mapa-anel" x="0" y="' + (-raio(f.ateKm) + 9).toFixed(1) + '" text-anchor="middle">' + f.ateKm + ' km</text>'; });
  ['N', 'L', 'S', 'O'].forEach((c, i) => { const a = (i * Math.PI) / 2 - Math.PI / 2; s += '<text class="mapa-rosa" x="' + (Math.cos(a) * 121).toFixed(1) + '" y="' + (Math.sin(a) * 121 + 3).toFixed(1) + '" text-anchor="middle">' + c + '</text>'; });
  const comPos = bairros.filter((b) => b.ang != null).sort((a, b) => b.qtd - a.qtd);
  const pos = (b) => { const r = raio(b.km || 0); return { x: Math.cos(b.ang) * r, y: Math.sin(b.ang) * r, br: 2.5 + Math.sqrt(b.qtd / maxQ) * 13 }; };
  // rótulos sem encavalar: tenta acima, abaixo e dos lados; se não couber, o bairro fica só com a dica
  const ocup = [{ x: -10, y: -10, w: 20, h: 20 }], rotulos = [];
  comPos.slice(0, o.rotulos || 10).forEach((b) => {
    const { x, y, br } = pos(b), txt = b.nome.replace(/^Jardim /, 'Jd. '), w = txt.length * 3.55 + 4, h = 8;
    const cands = [[x - w / 2, y - br - 2 - h], [x - w / 2, y + br + 2], [x + br + 2, y - h / 2], [x - br - 2 - w, y - h / 2]];
    const livre = cands.find(([cx, cy]) => cx > -128 && cx + w < 128 && cy > -128 && cy + h < 128 && !ocup.some((q) => cx < q.x + q.w && cx + w > q.x && cy < q.y + q.h && cy + h > q.y));
    if (livre) { ocup.push({ x: livre[0], y: livre[1], w, h }); rotulos.push('<text class="mapa-rot" x="' + (livre[0] + w / 2).toFixed(1) + '" y="' + (livre[1] + h - 1.6).toFixed(1) + '" text-anchor="middle">' + esc(txt) + '</text>'); }
  });
  const totQ = bairros.reduce((s, b) => s + b.qtd, 0);
  const bolhas = comPos.slice().reverse().map((b, k) => {
    const { x, y, br } = pos(b);
    return '<g class="bolha" tabindex="0" data-dica="' + dica(b.qtd + ' pedido' + (b.qtd === 1 ? '' : 's'), b.nome + (b.cidade ? ' · ' + b.cidade : '') + ' · ' + brl0(b.valor) + ' · ' + num(b.km || 0, 1) + ' km', totQ ? { txt: pct(b.qtd / totQ, 1) + ' das entregas', tom: '' } : null) + '"><circle style="--i:' + (comPos.length - k) + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + br.toFixed(1) + '" fill="' + COR.v1 + '" fill-opacity=".5" stroke="#fff" stroke-width="1.5"/></g>';
  }).join('');
  s += bolhas + '<g class="mapa-rotulos" aria-hidden="true">' + rotulos.join('') + '</g><g class="mapa-loja"><circle r="7" fill="#C1121F" stroke="#fff" stroke-width="2.5"/><circle r="2.4" fill="#fff"/></g></svg>';
  return s;
}

/* ---------- tabela simples (vista acessível de qualquer gráfico) ---------- */
// cabeçalho: texto ou { t, n (número, à direita) }; { t: '' } é uma coluna sem título
const textoCab = (c) => (c && typeof c === 'object' ? c.t : c);
function tabela(cab, linhas, o = {}) {
  return '<div class="tab-wrap"><table class="tab' + (o.compacta ? ' compacta' : '') + (o.classe ? ' ' + o.classe : '') + '"><thead><tr>' + cab.map((c) => '<th' + (c.n ? ' class="n"' : '') + '>' + esc(textoCab(c)) + '</th>').join('') + '</tr></thead><tbody>' +
    linhas.map((l) => '<tr' + (l.attrs || '') + '>' + l.cel.map((v, i) => '<td' + (cab[i] && cab[i].n ? ' class="n"' : '') + '>' + v + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}
/* ---------- anel de progresso (meta do dia, primeiros passos) ----------
   O arco é um traço de SVG (pathLength 100). A animação de entrada vai do último valor mostrado até o novo; com
   "reduzir movimento" o anel já aparece no valor. */
const ANEIS = new Map(); // id → fração mostrada por último
function htmlAnel(id, f, o = {}) {
  const p = Math.max(0, Math.min(1, f || 0));
  const de = ANEIS.has(id) ? ANEIS.get(id) : 0;
  return '<div class="anel' + (f >= 1 ? ' cheio' : '') + (o.classe ? ' ' + o.classe : '') + '" id="' + id + '" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(Math.min(1, f || 0) * 100) + '" aria-label="' + esc(o.rotulo || '') + '">' +
    '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="anel-trilho" cx="50" cy="50" r="42"/><circle class="anel-arco" cx="50" cy="50" r="42" pathLength="100" stroke-dasharray="100 100" stroke-dashoffset="' + (100 - (REDUZ ? p : de) * 100).toFixed(2) + '"/></svg>' +
    '<div class="anel-txt"><b' + (o.txt == null ? ' data-pct="' + Math.round((f || 0) * 100) + '"' : '') + '>' + (o.txt != null ? o.txt : Math.round((REDUZ ? f || 0 : de) * 100) + '%') + '</b>' + (o.sub ? '<small>' + o.sub + '</small>' : '') + '</div></div>';
}
// depois de pôr o HTML na página: anima do valor anterior até o novo
function animaAnel(id, f) {
  const el = document.getElementById(id);
  if (!el) return;
  const p = Math.max(0, Math.min(1, f || 0));
  const de = ANEIS.has(id) ? ANEIS.get(id) : 0;
  ANEIS.set(id, p);
  const arco = el.querySelector('.anel-arco'), b = el.querySelector('.anel-txt b[data-pct]');
  if (REDUZ || Math.abs(de - p) < 0.002) { arco.setAttribute('stroke-dashoffset', (100 - p * 100).toFixed(2)); if (b) b.textContent = b.dataset.pct + '%'; return; }
  const dur = Math.round(700 + 700 * Math.min(1, Math.abs(p - de)));
  arco.setAttribute('stroke-dashoffset', (100 - p * 100).toFixed(2));
  try { arco.animate([{ strokeDashoffset: (100 - de * 100).toFixed(2) }, { strokeDashoffset: (100 - p * 100).toFixed(2) }], { duration: dur, easing: 'cubic-bezier(.2,.8,.2,1)' }); } catch (e) { /* sem animação */ }
  if (b && window.PPEfeitos) PPEfeitos.conta(b, Math.round(de * 100), +b.dataset.pct, { dur, fmt: (v) => Math.round(v) + '%' });
}

/* ---------- estados vazios ilustrados ----------
   Desenhos no estilo do produto (traço simples, papelão, molho, massa), com as cores das variáveis da página. Cada
   estado vazio diz o que aconteceu e oferece uma ação útil. */
const ARTES_VAZIO = {
  // caixa de pizza aberta, vazia (só as migalhas)
  caixa: '<ellipse class="vz-sombra" cx="80" cy="108" rx="60" ry="7"/><path class="vz-papelao-3" d="M30 64 44 19q1-4 5-4h62q4 0 5 4l14 45z"/><path class="vz-papelao" d="M37 61 49 23h62l12 38z"/><circle class="vz-tom" cx="80" cy="42" r="12"/><path class="vz-massa" d="M80 33.5 87.6 47h-15.2z"/><circle class="vz-tom" cx="79" cy="42.5" r="1.5"/><circle class="vz-tom" cx="81.6" cy="45" r="1.2"/>' +
    '<path class="vz-papelao-2" d="M18 66h124l-8 35q-1 3-4 3H30q-3 0-4-3z"/><path class="vz-papelao-3" d="M18 66h124l-2 8H20z"/><circle class="vz-borda" cx="58" cy="86" r="2.3"/><circle class="vz-tom" cx="96" cy="90" r="1.8"/><circle class="vz-borda" cx="106" cy="82" r="1.6"/><circle class="vz-borda" cx="74" cy="94" r="1.4"/>',
  // saco de papel da hamburgueria, dobrado e vazio
  saco: '<ellipse class="vz-sombra" cx="80" cy="108" rx="48" ry="7"/><path class="vz-papelao-2" d="M46 38h68l-6 66H52z"/><path class="vz-papelao-3" d="M46 38h68l-1 10H47z"/><path class="vz-traco" d="M64 38c0-17 32-17 32 0"/><circle class="vz-tom" cx="80" cy="74" r="14"/>' +
    '<path class="vz-massa" d="M71 72q9-11 18 0z"/><rect class="vz-carne" x="70.5" y="73.6" width="19" height="3.6" rx="1.8"/><path class="vz-massa" d="M71.5 78.6h17q0 4-4 4h-9q-4 0-4-4z"/>',
  // prato com a lupa
  lupa: '<ellipse class="vz-sombra" cx="80" cy="106" rx="58" ry="7"/><ellipse class="vz-prato" cx="72" cy="86" rx="52" ry="16"/><ellipse class="vz-creme" cx="72" cy="84" rx="35" ry="9"/><circle class="vz-borda" cx="60" cy="84" r="2"/><circle class="vz-tom" cx="84" cy="86" r="1.6"/>' +
    '<g class="vz-balanca"><path class="vz-cabo" d="M113 58 130 75"/><circle class="vz-vidro" cx="100" cy="45" r="19"/><path class="vz-brilho" d="M90 38q4-6 11-6"/></g>',
  // quadro com as colunas pontilhadas e a fatia
  grafico: '<ellipse class="vz-sombra" cx="80" cy="108" rx="58" ry="7"/><rect class="vz-prato" x="22" y="18" width="100" height="80" rx="10"/><path class="vz-traco-claro" d="M36 84h72"/><path class="vz-pontilhado" d="M46 82V60M62 82V48M78 82V66M94 82V40"/>' +
    '<g class="vz-flutua"><path class="vz-borda" d="M112 104 140 62q-17-11-36-4z"/><path class="vz-massa" d="M113 99 136 63q-14-8-29-3z"/><circle class="vz-tom" cx="121" cy="72" r="3.4"/><circle class="vz-tom" cx="114" cy="85" r="2.8"/><circle class="vz-tom" cx="127" cy="66" r="2.2"/></g>',
  // forno à lenha com as brasas baixas
  forno: '<ellipse class="vz-sombra" cx="80" cy="108" rx="62" ry="7"/><rect class="vz-tijolo-2" x="92" y="12" width="13" height="22" rx="2"/><path class="vz-tijolo" d="M22 102V72q0-44 58-44t58 44v30z"/><path class="vz-boca" d="M54 102V82q0-22 26-22t26 22v20z"/>' +
    '<circle class="vz-brasa" cx="70" cy="98" r="3.2"/><circle class="vz-brasa b2" cx="80" cy="99" r="3.6"/><circle class="vz-brasa b3" cx="90" cy="98" r="3"/><path class="vz-traco-claro" d="M34 66q4-14 18-22M128 66q-4-14-18-22"/>',
  // chapa da hamburgueria, desligada, com a espátula
  chapa: '<ellipse class="vz-sombra" cx="80" cy="108" rx="62" ry="7"/><rect class="vz-metal-2" x="38" y="92" width="8" height="14" rx="2"/><rect class="vz-metal-2" x="114" y="92" width="8" height="14" rx="2"/><path class="vz-metal" d="M28 66h104l-4 28H32z"/><rect class="vz-chapa" x="22" y="58" width="116" height="10" rx="4"/>' +
    '<circle class="vz-botao" cx="50" cy="80" r="4"/><circle class="vz-botao" cx="64" cy="80" r="4"/><path class="vz-vapor" d="M66 50q-5-7 0-13t0-13"/><path class="vz-vapor v2" d="M84 50q-5-7 0-13t0-13"/>' +
    '<g class="vz-balanca"><path class="vz-cabo" d="M112 44 128 22"/><rect class="vz-metal-2" x="96" y="40" width="22" height="15" rx="3" transform="rotate(-36 107 47)"/></g>',
  // moto de entrega parada
  moto: '<ellipse class="vz-sombra" cx="80" cy="108" rx="60" ry="6"/><circle class="vz-roda" cx="44" cy="92" r="13"/><circle class="vz-roda" cx="118" cy="92" r="13"/><circle class="vz-creme" cx="44" cy="92" r="4.5"/><circle class="vz-creme" cx="118" cy="92" r="4.5"/>' +
    '<path class="vz-moto" d="M40 80h40l10-20h14l8 28H58q-8 0-12-8z"/><path class="vz-traco" d="M104 60l-6-14h-9"/><rect class="vz-tom" x="34" y="48" width="32" height="28" rx="4"/><path class="vz-massa" d="M43 62h14"/>',
  // comanda com o visto
  feito: '<ellipse class="vz-sombra" cx="80" cy="108" rx="48" ry="7"/><path class="vz-prato" d="M50 14h60v86l-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5-6-5-6 5z"/><path class="vz-traco-claro" d="M62 34h36M62 46h28M62 58h33M62 70h22"/><circle class="vz-verde" cx="108" cy="88" r="16"/><path class="vz-visto" d="M100 88l6 6 10-12"/>',
  // duas pessoas e o coração
  clientes: '<ellipse class="vz-sombra" cx="80" cy="108" rx="56" ry="7"/><circle class="vz-pele" cx="60" cy="50" r="15"/><path class="vz-roupa" d="M30 104q2-34 30-34t30 34z"/><circle class="vz-pele-2" cx="104" cy="56" r="13"/><path class="vz-roupa-2" d="M80 104q2-28 24-28t24 28z"/>' +
    '<g class="vz-flutua"><path class="vz-tom" d="M118 22c-4-6-13-3-11 4 1 4 11 10 11 10s10-6 11-10c2-7-7-10-11-4z"/></g>',
  // cardápio aberto
  cardapio: '<ellipse class="vz-sombra" cx="80" cy="108" rx="60" ry="7"/><path class="vz-tom" d="M22 22q30-8 58 4v78q-28-12-58-4z"/><path class="vz-prato" d="M26 24q26-6 54 4v72q-28-10-54-4z"/><path class="vz-prato" d="M138 22q-30-8-58 4v78q28-12 58-4z"/>' +
    '<path class="vz-traco-claro" d="M36 44q16-3 34 2M36 56q16-3 34 2M36 68q12-2 24 1M92 44q16-5 34-2M92 56q16-5 34-2M92 68q12-4 24-2"/>'
};
// 'pedidos' e 'cozinha' mudam com o tipo de loja: caixa de pizza ou saco de lanche, forno ou chapa
const arteVazio = (k) => '<svg class="vz" viewBox="0 0 160 120" aria-hidden="true" focusable="false">' + (ARTES_VAZIO[k === 'pedidos' ? (ehLanches() || ehRestaurante() ? 'saco' : 'caixa') : k === 'cozinha' ? (ehLanches() ? 'chapa' : 'forno') : k] || ARTES_VAZIO.caixa) + '</svg>';
// o: { arte, titulo, texto (HTML), acoes (HTML), compacto, classe }
function vazio(o) {
  return '<div class="vazio-ilu' + (o.compacto ? ' compacto' : '') + (o.classe ? ' ' + o.classe : '') + '">' + arteVazio(o.arte) +
    '<div class="vazio-txt"><b class="vazio-tit">' + esc(o.titulo) + '</b>' + (o.texto ? '<p>' + o.texto + '</p>' : '') + (o.acoes ? '<div class="vazio-acoes">' + o.acoes + '</div>' : '') + '</div></div>';
}
// dentro de um cartão de gráfico: uma linha discreta com um ícone
const vazioMini = (txt) => '<p class="vazio vazio-mini"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16M7 15v-3M12 15V8M17 15v-5"/></svg>' + esc(txt) + '</p>';

// cartão com alternância gráfico/tabela
function cartao(titulo, corpo, o = {}) {
  return '<section class="card' + (o.classe ? ' ' + o.classe : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '><header class="card-topo"><div><h3>' + esc(titulo) + '</h3>' + (o.sub ? '<p>' + o.sub + '</p>' : '') + '</div>' +
    (o.tabela ? '<button type="button" class="link" data-alterna aria-pressed="false">ver em tabela</button>' : '') + (o.extra || '') + '</header>' +
    (o.tabela ? '<div class="vista-graf">' + corpo + '</div><div class="vista-tab" hidden>' + o.tabela + '</div>' : corpo) + '</section>';
}
