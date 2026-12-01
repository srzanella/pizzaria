/* Efeitos compartilhados pelo site da pizza (app.js), o site de lanche (lanches.js) e a gestão: o vocabulário de
   movimento do produto, igual nos três. Sem dependências (Web Animations API, canvas) e respeitando "reduzir
   movimento" do sistema (aí cada efeito vira, no máximo, um retorno discreto).

   window.PPEfeitos:
     reduz                         true se o sistema pede menos movimento
     mov()                         estilo de movimento da família do template ativo (html[data-tema]):
                                   { familia, curva, mola, dur, forca, gsap: { saida, mola, suave } }
     ms(base)                      duração ajustada ao estilo (base em ms)
     voa(origem, destino, arte, op)  a arte (HTML/SVG em texto, ou um elemento, que é clonado) voa em arco da origem até o
                                   destino (elementos ou retângulos), encolhendo; no fim o destino dá um pulinho e o
                                   celular vibra. Promise. op: { tamanho, escala, giro, dur }
     pulo(el, forca)               pulinho de confirmação (scale), sem estragar o transform do elemento
     vibra(padrao)                 vibração curta (celular), se o sistema deixa
     festa(alvo, op)               explosão de confete a partir do centro de um elemento ou de {x, y}. op: { cores, qtd }
     conta(el, de, ate, op)        número contando até o valor. op: { dur, fmt }
     story(op)                     imagem 1080×1920 para compartilhar (Promise<Blob PNG>). op: { arte (SVG em texto ou
                                   URL de imagem), titulo, subtitulo, linhas: [..], rodape, logo (URL), cores: { fundo,
                                   fundo2, destaque, texto, suave }, fonteTitulo, fonteTexto }
     compartilha(blob, op)         compartilhamento do sistema (celular) ou download. op: { arquivo, titulo, texto }
                                   Promise<'compartilhado' | 'baixado' | 'cancelado'> */
(function () {
  'use strict';
  if (window.PPEfeitos) return;
  const REDUZ = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- estilo de movimento por família de template ---------- */
  const ESTILOS = {
    // aconchegante: quique suave, ritmo de cozinha (é também o visual sem template, como a Pereira)
    forno: { curva: 'cubic-bezier(.2,.8,.2,1)', mola: 'cubic-bezier(.34,1.56,.64,1)', dur: 1, forca: 1, gsap: { saida: 'power3.out', mola: 'back.out(1.6)', suave: 'sine.inOut' } },
    // seco e rápido, com tranco
    urbano: { curva: 'cubic-bezier(.7,0,.3,1)', mola: 'cubic-bezier(.5,1.9,.4,1)', dur: 0.72, forca: 1.15, gsap: { saida: 'expo.out', mola: 'back.out(2.4)', suave: 'power2.inOut' } },
    // lento e elegante, quase sem quique
    classico: { curva: 'cubic-bezier(.25,.1,.25,1)', mola: 'cubic-bezier(.22,1.15,.36,1)', dur: 1.35, forca: 0.7, gsap: { saida: 'power2.out', mola: 'back.out(1.1)', suave: 'sine.inOut' } },
    // cinematográfico: entradas longas que desaceleram
    vitrine: { curva: 'cubic-bezier(.16,1,.3,1)', mola: 'cubic-bezier(.3,1.4,.5,1)', dur: 1.12, forca: 0.9, gsap: { saida: 'expo.out', mola: 'back.out(1.3)', suave: 'power1.inOut' } },
    // macio, molas leves
    leve: { curva: 'cubic-bezier(.22,1,.36,1)', mola: 'cubic-bezier(.3,1.6,.5,1)', dur: 0.95, forca: 0.85, gsap: { saida: 'power2.out', mola: 'elastic.out(1,.65)', suave: 'sine.inOut' } }
  };
  const familia = () => (document.documentElement.getAttribute('data-tema') || 'forno').split('-')[0];
  const mov = () => Object.assign({ familia: ESTILOS[familia()] ? familia() : 'forno' }, ESTILOS[familia()] || ESTILOS.forno);
  const ms = (base) => Math.round(base * mov().dur);

  const retangulo = (x) => {
    if (!x) return null;
    if (typeof x.getBoundingClientRect === 'function') { const r = x.getBoundingClientRect(); return r.width || r.height ? r : null; }
    if (typeof x.left === 'number') return x;
    return null;
  };
  const centro = (x) => { if (x && typeof x.x === 'number' && typeof x.y === 'number' && !x.getBoundingClientRect) return x; const r = retangulo(x); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; };
  const corVar = (nome, padrao) => (getComputedStyle(document.documentElement).getPropertyValue(nome) || '').trim() || padrao;

  /* ---------- vibração e pulinho ---------- */
  function vibra(padrao) {
    if (REDUZ || !navigator.vibrate) return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // o navegador só deixa depois de um toque
    try { navigator.vibrate(padrao || 12); } catch (e) { /* sem vibração */ }
  }
  function pulo(el, forca) {
    if (!el || !el.animate) return;
    const f = (forca || 1) * mov().forca;
    try {
      el.animate([{ scale: '1' }, { scale: String(1 + 0.16 * f) }, { scale: String(1 - 0.05 * f) }, { scale: '1' }], { duration: REDUZ ? 1 : ms(440), easing: 'ease-out' });
    } catch (e) { /* navegador sem "scale" individual */ }
  }

  /* ---------- voo até a sacola ---------- */
  function voa(origem, destino, arte, op) {
    op = op || {};
    const de = retangulo(origem), para = retangulo(destino);
    if (!de || !para) return Promise.resolve();
    if (REDUZ) { pulo(destino && destino.animate ? destino : null); return Promise.resolve(); }
    const tam = Math.round(op.tamanho || Math.max(48, Math.min(de.width, de.height, 150)));
    const el = document.createElement('div');
    el.className = 'pp-voo';
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;left:0;top:0;width:' + tam + 'px;height:' + tam + 'px;z-index:2147482000;pointer-events:none;will-change:transform,opacity;display:grid;place-items:center';
    if (typeof arte === 'string') el.innerHTML = arte;
    else if (arte && arte.cloneNode) { const c = arte.cloneNode(true); c.removeAttribute && c.removeAttribute('id'); el.appendChild(c); }
    const filho = el.firstElementChild;
    if (filho) { filho.style.width = '100%'; filho.style.height = '100%'; filho.style.display = 'block'; }
    document.body.appendChild(el);
    const x0 = de.left + de.width / 2 - tam / 2, y0 = de.top + de.height / 2 - tam / 2;
    const x1 = para.left + para.width / 2 - tam / 2, y1 = para.top + para.height / 2 - tam / 2;
    const cx = (x0 + x1) / 2 + (x1 - x0) * 0.1, cy = Math.min(y0, y1) - Math.max(110, Math.abs(x1 - x0) * 0.32);
    const escala = op.escala || 0.22, giro = (op.giro == null ? -220 : op.giro) * mov().forca;
    const n = 16, quadros = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
      const y = u * u * y0 + 2 * u * t * cy + t * t * y1;
      const s = 1 + (escala - 1) * (t * t);
      quadros.push({ transform: 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + (giro * t).toFixed(1) + 'deg) scale(' + s.toFixed(3) + ')', opacity: t > 0.92 ? String(1 - (t - 0.92) / 0.08) : '1', offset: t });
    }
    const a = el.animate(quadros, { duration: op.dur || ms(760), easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' });
    return a.finished.catch(() => {}).then(() => { el.remove(); if (destino && destino.animate) pulo(destino); vibra(14); });
  }

  /* ---------- festa (confete) ---------- */
  function festa(alvo, op) {
    op = op || {};
    const c = centro(alvo) || { x: innerWidth / 2, y: innerHeight / 3 };
    if (REDUZ) return;
    const cores = op.cores || [corVar('--tomate', corVar('--destaque', '#D7262F')), corVar('--verde', corVar('--principal', '#0F4D23')), corVar('--ouro', '#E8B04A'), '#ffffff'];
    const qtd = op.qtd || 34;
    const camada = document.createElement('div');
    camada.setAttribute('aria-hidden', 'true');
    camada.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147482500;overflow:hidden';
    document.body.appendChild(camada);
    const f = mov().forca;
    const anims = [];
    for (let i = 0; i < qtd; i++) {
      const p = document.createElement('i');
      const w = 6 + Math.random() * 7, h = Math.random() < 0.5 ? w : w * 0.45;
      p.style.cssText = 'position:absolute;left:' + c.x + 'px;top:' + c.y + 'px;width:' + w + 'px;height:' + h + 'px;border-radius:' + (Math.random() < 0.35 ? '50%' : '2px') + ';background:' + cores[i % cores.length] + ';box-shadow:0 0 0 .5px rgba(0,0,0,.08)';
      camada.appendChild(p);
      const ang = (Math.PI * 2 * i) / qtd + Math.random() * 0.5, vel = (140 + Math.random() * 180) * f;
      const dx = Math.cos(ang) * vel, dy = Math.sin(ang) * vel - 120 * f;
      const gir = (Math.random() * 720 - 360) * f;
      anims.push(p.animate([
        { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + (dx * 0.6).toFixed(0) + 'px), calc(-50% + ' + (dy * 0.6).toFixed(0) + 'px)) rotate(' + (gir * 0.6).toFixed(0) + 'deg)', opacity: 1, offset: 0.45 },
        { transform: 'translate(calc(-50% + ' + dx.toFixed(0) + 'px), calc(-50% + ' + (dy + 260).toFixed(0) + 'px)) rotate(' + gir.toFixed(0) + 'deg)', opacity: 0 }
      ], { duration: 1100 + Math.random() * 600, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' }).finished.catch(() => {}));
    }
    Promise.all(anims).then(() => camada.remove());
  }

  /* ---------- contagem ---------- */
  function conta(el, de, ate, op) {
    op = op || {};
    const fmt = op.fmt || ((v) => String(Math.round(v)));
    if (!el) return;
    if (REDUZ || de === ate) { el.textContent = fmt(ate); return; }
    const dur = op.dur || ms(700), t0 = performance.now();
    const passo = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(de + (ate - de) * e);
      if (k < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  /* ---------- imagem para compartilhar (story 1080×1920) ---------- */
  const carrega = (src) => new Promise((ok, falha) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = falha; i.src = src; });
  function quebra(ctx, texto, largura) {
    const palavras = String(texto || '').split(/\s+/).filter(Boolean), linhas = [];
    let l = '';
    for (const p of palavras) { const t = l ? l + ' ' + p : p; if (ctx.measureText(t).width > largura && l) { linhas.push(l); l = p; } else l = t; }
    if (l) linhas.push(l);
    return linhas;
  }
  async function story(op) {
    op = op || {};
    const W = 1080, H = 1920;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const k = op.cores || {};
    const fundo = k.fundo || corVar('--creme', '#FBF4E8'), fundo2 = k.fundo2 || corVar('--massa', '#F3E6CF');
    const destaque = k.destaque || corVar('--tomate', corVar('--destaque', '#C62828')), texto = k.texto || corVar('--texto', '#1E2A1F'), suave = k.suave || corVar('--texto-2', '#5F5A4F');
    const fTit = op.fonteTitulo || corVar('--f-display', 'Georgia, serif'), fTxt = op.fonteTexto || corVar('--f-corpo', 'system-ui, sans-serif');
    try { await Promise.all([document.fonts.load('800 96px ' + fTit), document.fonts.load('600 44px ' + fTxt)]); } catch (e) { /* segue com a fonte do sistema */ }
    // fundo: degradê + pontinhos
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, fundo); g.addColorStop(1, fundo2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.06; ctx.fillStyle = texto;
    for (let y = 30; y < H; y += 46) for (let x = (y / 46) % 2 ? 30 : 53; x < W; x += 46) { ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    // logo
    let y = 150;
    if (op.logo) { try { const lg = await carrega(op.logo); const lw = Math.min(420, lg.width * (150 / lg.height)), lh = lw * (lg.height / lg.width); ctx.drawImage(lg, (W - lw) / 2, y - 40, lw, lh); y += lh + 10; } catch (e) { /* sem logo */ } }
    // arte (o desenho do pedido) sobre um disco
    const cx = W / 2, cy = Math.max(y + 420, 760), r = 400;
    ctx.save(); ctx.fillStyle = destaque; ctx.globalAlpha = 0.12; ctx.beginPath(); ctx.arc(cx, cy, r + 40, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    if (op.arte) {
      try {
        const criou = /^\s*</.test(op.arte); // SVG em texto: a URL é nossa; uma URL recebida pertence a quem chamou
        const src = criou ? URL.createObjectURL(new Blob([op.arte.includes('xmlns=') ? op.arte : op.arte.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')], { type: 'image/svg+xml' })) : op.arte;
        try {
          const im = await carrega(src);
          const lado = r * 2, esc = Math.min(lado / im.width, lado / im.height);
          ctx.drawImage(im, cx - (im.width * esc) / 2, cy - (im.height * esc) / 2, im.width * esc, im.height * esc);
        } finally { if (criou) URL.revokeObjectURL(src); }
      } catch (e) { /* sem arte */ }
    }
    // textos
    let ty = cy + r + 120;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    if (op.titulo) {
      ctx.fillStyle = texto; ctx.font = '800 92px ' + fTit;
      for (const l of quebra(ctx, op.titulo, W - 160).slice(0, 3)) { ctx.fillText(l, cx, ty); ty += 104; }
    }
    if (op.subtitulo) { ctx.fillStyle = destaque; ctx.font = '700 50px ' + fTxt; for (const l of quebra(ctx, op.subtitulo, W - 180).slice(0, 2)) { ctx.fillText(l, cx, ty + 10); ty += 64; } }
    if (op.linhas && op.linhas.length) { ctx.fillStyle = suave; ctx.font = '500 40px ' + fTxt; ty += 20; for (const l of op.linhas.slice(0, 4)) { for (const q of quebra(ctx, l, W - 200).slice(0, 2)) { ctx.fillText(q, cx, ty); ty += 54; } } }
    if (op.rodape) { ctx.fillStyle = suave; ctx.font = '600 38px ' + fTxt; ctx.fillText(op.rodape, cx, H - 110); }
    return new Promise((ok, falha) => { try { cv.toBlob((b) => (b ? ok(b) : falha(new Error('imagem'))), 'image/png'); } catch (e) { falha(e); } });
  }
  async function compartilha(blob, op) {
    op = op || {};
    const nome = op.arquivo || 'pedido.png';
    try {
      const arq = new File([blob], nome, { type: blob.type || 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [arq] })) {
        await navigator.share({ files: [arq], title: op.titulo || '', text: op.texto || '' });
        return 'compartilhado';
      }
    } catch (e) { if (e && e.name === 'AbortError') return 'cancelado'; }
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'baixado';
  }

  window.PPEfeitos = { reduz: REDUZ, mov, ms, voa, pulo, vibra, festa, conta, story, compartilha };
})();
