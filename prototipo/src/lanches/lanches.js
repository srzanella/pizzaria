/* Site de HAMBURGUERIA: cardápio de lanches personalizáveis (tirar ingrediente, adicionais pagos, ponto da carne,
   observação), combos de preço fechado, bebidas e acompanhamentos avulsos, carrinho e checkout em gaveta (o mesmo
   fluxo do site da pizza: entrega com taxa por distância, pagamento, revisão e envio pelo WhatsApp + registro no
   servidor), acompanhamento do pedido e conta do cliente (pedidos.js, conta.js e mapa-local.js, os mesmos da pizza).

   O cardápio vem do <script id="pp-data"> (modelo em src/lanches/modelo.json, formato documentado em
   cardapio-lanches.js); os logos do pp-logos; nome, cores, frase, história e perguntas frequentes do pp-marca
   (opcional). O desenho do lanche (desenho-lanche.js) vem do topo.js (window.PPDesenhoLanche): o build-lanches.js
   troca o marcador @@desenho-lanche@@ daqui por essa referência.
   A conta do preço é a mesma de precos-lanches.js (servidor): mudou uma, mude a outra.

   Carregamento (29/11/2026): o topo.js já deixa o topo pronto na primeira pintura (lanche desenhado, marca, textos).
   Aqui, o init() faz só o que o topo precisa e liga os eventos; o resto (combos, cardápio, entrega, perguntas e
   rodapé) é montado depois da primeira pintura, em pedaços, e as miniaturas dos lanches são desenhadas quando chegam
   perto da tela. Movimento: Web Animations + animações de CSS ligadas à rolagem (sem biblioteca externa), no ritmo da
   família do template (PPEfeitos.mov()); "reduzir movimento" desliga tudo isso.
   Checkout em 3 passos (renderGaveta): Seu pedido (com sugestões opcionais), Entrega e pagamento, Confirmar.
   "Pedir de novo": o último pedido enviado fica neste aparelho (pp-lc-ultimo-<empresa>); o histórico da conta pode
   mandar itens pelo evento pp:pedir-de-novo ({ detail: { itens } }, no formato do pedido do servidor). */
(function () {
  'use strict';

  /* ================= dados, marca e utilidades ================= */
  const lerJSON = (id, padrao) => { const el = document.getElementById(id); try { return el ? JSON.parse(el.textContent) || padrao : padrao; } catch (e) { return padrao; } };
  let D = lerJSON('pp-data', {});
  const LOGOS = lerJSON('pp-logos', {});
  const MARCA = lerJSON('pp-marca', {});
  const EMPRESA = lerJSON('pp-empresa', {});
  const SLUG = String(EMPRESA.slug || 'loja');
  // modo mesa (src/mesa.js): página aberta pelo QR da mesa ou no tablet. O pedido vai direto para a cozinha, sem
  // entrega, pagamento nem WhatsApp. Fora dele (MESA = null) o site segue igual.
  const MESA = window.MesaPP && MesaPP.ativo ? MesaPP : null;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const FMT_BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const brl = (v) => FMT_BRL.format(v || 0);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const uid = () => Math.random().toString(36).slice(2, 9);
  const minusc = (s) => { s = String(s || ''); return s.length > 1 && s[1] === s[1].toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s; };
  const REDUZ = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const anima = !REDUZ && typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';
  const CELULAR = window.matchMedia('(max-width: 860px)');
  const FINO = window.matchMedia('(pointer: fine)').matches;
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  // vocabulário de movimento do produto (src/efeitos.js): voo até a sacola, pulinho, vibração, imagem para compartilhar
  const EF = window.PPEfeitos || null;
  const movAtual = () => (EF ? EF.mov() : { dur: 1, forca: 1, curva: 'cubic-bezier(.2,.8,.2,1)', mola: 'cubic-bezier(.34,1.56,.64,1)' });
  const msMov = (base) => Math.round(base * (movAtual().dur || 1));
  // depois da primeira pintura (o navegador pinta o topo antes) e quando der folga
  const depoisDaPintura = (fn) => requestAnimationFrame(() => setTimeout(fn, 0));
  const quandoDerFolga = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 900 }) : setTimeout(fn, 40));
  const nomeLoja = () => MARCA.nome || (D.config && D.config.nome) || 'Hamburgueria';
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pp-' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pp-' + k, JSON.stringify(v)); } catch (e) { /* sem storage */ } }
  };
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('on'), 2800);
  }
  const foneFmt = (n) => { const d = String(n || '').replace(/\D/g, ''); return d.length === 11 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7) : d.length === 10 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6) : d; };

  /* ================= desenho do lanche (src/lanches/desenho-lanche.js, inserido pelo build) ================= */
  /*@@desenho-lanche@@*/

  /* ================= consultas ao cardápio ================= */
  const lista = (k) => D[k] || [];
  const lanche = (id) => lista('lanches').find((x) => x.id === id);
  const adicional = (id) => lista('adicionais').find((x) => x.id === id);
  const combo = (id) => lista('combos').find((x) => x.id === id);
  const item = (id) => lista('itens').find((x) => x.id === id);
  const ingrediente = (id) => lista('ingredientes').find((x) => x.id === id);
  const ativo = (x) => !!x && x.ativo !== false;
  const disp = (x) => ativo(x) && !x.esgotado && x.preco != null;
  const comboDisp = (k) => disp(k) && (k.lanches || []).some((id) => disp(lanche(id))) && (k.acompanhamentos || []).some((id) => disp(item(id))) && (k.bebidas || []).some((id) => disp(item(id)));
  const adsDoLanche = (l) => lista('adicionais').filter((a) => ativo(a) && (!l || !Array.isArray(l.adicionais) || l.adicionais.includes(a.id)));
  const removiveis = (l) => { const vistos = new Set(); return ((l && l.ingredientes) || []).filter((x) => x && x.tira && ingrediente(x.id) && !vistos.has(x.id) && vistos.add(x.id)).map((x) => ingrediente(x.id)); };
  const nomeIng = (id) => (ingrediente(id) || { nome: id }).nome;
  // ponto da carne: o lanche tem (ou ganhou de adicional) uma carne que aceita ponto
  function pedePonto(l, tira, ads) {
    if (!l) return false;
    const t = new Set(tira || []);
    if ((l.ingredientes || []).some((x) => x && !t.has(x.id) && (ingrediente(x.id) || {}).aceitaPonto)) return true;
    return (ads || []).some((a) => a.qtd > 0 && (ingrediente((adicional(a.id) || {}).ing) || {}).aceitaPonto);
  }
  const PONTOS = [['mal', 'Mal passado', 'vermelho por dentro'], ['ponto', 'Ao ponto', 'rosado no meio'], ['bem', 'Bem passado', 'sem rosado']];
  const PONTO_TXT = { mal: 'mal passado', ponto: 'ao ponto', bem: 'bem passado' };

  /* ================= preço e descrição das linhas (mesma conta de precos-lanches.js) ================= */
  const somaAds = (ads) => (ads || []).reduce((s, a) => s + ((adicional(a.id) || {}).preco || 0) * (a.qtd || 0), 0);
  function precoLinha(l) {
    if (l.tipo === 'lanche') return ((lanche(l.lancheId) || {}).preco || 0) + somaAds(l.adicionais);
    if (l.tipo === 'combo') return ((combo(l.comboId) || {}).preco || 0) + somaAds(l.adicionais);
    return (item(l.itemId) || {}).preco || 0;
  }
  function descPersonal(l) {
    const p = [];
    (l.tira || []).forEach((id) => p.push('sem ' + minusc(nomeIng(id))));
    (l.adicionais || []).forEach((a) => { const ad = adicional(a.id); if (ad && a.qtd > 0) p.push('+ ' + minusc(ad.nome) + (a.qtd > 1 ? ' x' + a.qtd : '')); });
    if (l.ponto && PONTO_TXT[l.ponto]) p.push(PONTO_TXT[l.ponto]);
    return p.join(' · ');
  }
  function nomeLinha(l) {
    if (l.tipo === 'lanche') return (lanche(l.lancheId) || { nome: 'Lanche' }).nome;
    if (l.tipo === 'combo') return (combo(l.comboId) || { nome: 'Combo' }).nome;
    return (item(l.itemId) || { nome: 'Item' }).nome;
  }
  function detalheLinha(l) {
    if (l.tipo === 'lanche') return descPersonal(l);
    if (l.tipo === 'combo') {
      const dp = descPersonal(l);
      return [(lanche(l.lancheId) || { nome: '?' }).nome + (dp ? ' (' + dp + ')' : ''), (item(l.acompanhamentoId) || {}).nome, (item(l.bebidaId) || {}).nome].filter(Boolean).join(' · ');
    }
    return '';
  }
  const camadasLinha = (l) => camadasDoLanche(D, lanche(l.lancheId), { tira: l.tira, adicionais: l.adicionais, ponto: l.ponto });

  /* ================= imagens: lanche (desenho ou foto), bebidas e porções ================= */
  const CACHE_IMG = new Map();
  const chaveCamadas = (camadas) => camadas.map((c) => c.chave + c.k + c.cor + (c.gergelim ? 1 : 0) + (c.ponto || '')).join('|');
  function urlCamadas(camadas) {
    const k = chaveCamadas(camadas);
    if (!CACHE_IMG.has(k)) CACHE_IMG.set(k, URL.createObjectURL(new Blob([svgMiniLanche(camadas)], { type: 'image/svg+xml' })));
    return CACHE_IMG.get(k);
  }
  function imgCamadas(camadas, cls) { return '<img src="' + urlCamadas(camadas) + '" alt="" decoding="async"' + (cls ? ' class="' + cls + '"' : '') + '>'; }
  // miniatura sob demanda: o cartão nasce com o desenho de espera (silhueta em CSS) e o lanche é desenhado quando chega
  // perto da tela (desenhar todos de uma vez segurava o carregamento no celular)
  const ESPERA = new Map(), PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  let ioMini = null;
  function imgCamadasDepois(camadas, cls) {
    const k = chaveCamadas(camadas);
    if (CACHE_IMG.has(k) || !('IntersectionObserver' in window)) return imgCamadas(camadas, cls);
    ESPERA.set(k, camadas);
    return '<img src="' + PIXEL + '" alt="" decoding="async" data-mini="' + esc(k) + '" class="espera' + (cls ? ' ' + cls : '') + '">';
  }
  function poeMini(im) {
    const k = im.getAttribute('data-mini'), c = ESPERA.get(k);
    im.removeAttribute('data-mini');
    if (!c) return;
    im.src = urlCamadas(c);
    im.classList.remove('espera');
    if (anima) im.classList.add('chegou');
  }
  function observaMinis(raiz) {
    const ims = $$('img[data-mini]', raiz);
    if (!ims.length) return;
    if (!('IntersectionObserver' in window)) { ims.forEach(poeMini); return; }
    if (!ioMini) ioMini = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { ioMini.unobserve(e.target); poeMini(e.target); } }), { rootMargin: '360px 0px' });
    ims.forEach((im) => ioMini.observe(im));
  }
  const temFotoCartao = (f) => (window.PPFotos ? PPFotos.noCartao(f) : !!f);
  const imgFoto = (f, cls) => (window.PPFotos ? PPFotos.img(f, cls) : '<img src="' + esc(f) + '" alt="" loading="lazy" class="' + (cls || '') + '">');
  const seloFoto = (f) => (window.PPFotos ? PPFotos.selo(f) : '');
  const thumbLanche = (l, cls) => (l && temFotoCartao(l.foto) ? imgFoto(l.foto, 'foto' + (cls ? ' ' + cls : '')) : imgCamadasDepois(camadasDoLanche(D, l), cls));
  // pedidos.js e conta.js pedem uma miniatura (no site da pizza, a pizza do pedido): aqui, o primeiro lanche
  const miniSVG = () => '<svg viewBox="-130 -130 260 260" aria-hidden="true">' + htmlPilhaLanche(camadasDoLanche(D, lista('lanches')[0] || {}), 226) + '</svg>';
  // o desenho de um pedido (o primeiro lanche dele, do jeito que foi pedido), para a lista "Meus pedidos" da conta.
  // Vai no contexto do ContaPP.iniciar (o conta.js pode usar no lugar da pizza de exemplo)
  function desenhoPedido(p) {
    const i = ((p && p.itens) || []).find((x) => x && x.lancheId && lanche(x.lancheId));
    const l = i ? lanche(i.lancheId) : lista('lanches').find(disp) || lista('lanches')[0];
    return l ? '<svg viewBox="-130 -130 260 260" aria-hidden="true">' + htmlPilhaLanche(camadasDoLanche(D, l, i ? { tira: i.tira, adicionais: i.adicionais, ponto: i.ponto } : {}), 226) + '</svg>' : '';
  }
  const corDoNome = (n, pal) => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return pal[h % pal.length]; };
  function svgItem(it) {
    const n = norm(it.nome + ' ' + (it.grupo || ''));
    if (it.tipo === 'bebida') {
      const cor = /zero|sem acucar|diet/.test(n) ? '#1D1D1F' : /coca|cola/.test(n) ? '#C8102E' : /guarana/.test(n) ? '#1E7B34' : /agua/.test(n) ? '#4BA3D9' : /laranja|suco/.test(n) ? '#F28C28' : /uva/.test(n) ? '#6B2D5C' : corDoNome(n, ['#C8102E', '#1E7B34', '#F28C28', '#3D5AFE']);
      if (/shake|milk|sorvete/.test(n)) return '<svg viewBox="0 0 48 48"><path d="M14 16h20l-3 26H17z" fill="#F6E6D0" stroke="#C9A27E" stroke-width="1.5"/><path d="M15 22h18l-.6 5H15.6z" fill="#8B5A3C" opacity=".8"/><ellipse cx="24" cy="15" rx="12" ry="5" fill="#fff" stroke="#E6D3BA"/><circle cx="24" cy="9" r="3" fill="#C1272D"/><path d="M28 3l-3 12" stroke="#E9A23B" stroke-width="2.4" stroke-linecap="round"/></svg>';
      if (/lata|350/.test(n)) return '<svg viewBox="0 0 48 48"><rect x="13" y="8" width="22" height="34" rx="4" fill="' + cor + '"/><rect x="14" y="6" width="20" height="5" rx="2.5" fill="#C9CDD2"/><rect x="14" y="38" width="20" height="5" rx="2.5" fill="#B5BAC0"/><path d="M17 14v22" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".35"/><path d="M13 22c7 3 15-3 22 0v6c-7-3-15 3-22 0z" fill="#fff" opacity=".85"/></svg>';
      return '<svg viewBox="0 0 48 48"><path d="M20 4h8v6c0 3 5 5 5 10v20a4 4 0 0 1-4 4H19a4 4 0 0 1-4-4V20c0-5 5-7 5-10z" fill="' + cor + '" opacity="' + (/agua/.test(n) ? '.55' : '1') + '"/><rect x="19.5" y="2" width="9" height="4" rx="1.5" fill="#E0E3E7"/><path d="M15 24h18v8H15z" fill="#fff" opacity=".85"/><path d="M19 14c-1 2-1.5 4-1.5 7" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".4"/></svg>';
    }
    if (/onion|aneis|anel/.test(n)) return '<svg viewBox="0 0 48 48"><ellipse cx="24" cy="40" rx="18" ry="4" fill="#3C220E" opacity=".12"/>' + [[16, 30], [30, 30], [23, 19]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="9" fill="none" stroke="#D9A040" stroke-width="5"/><circle cx="' + x + '" cy="' + y + '" r="9" fill="none" stroke="#F0C46A" stroke-width="1.6" stroke-dasharray="2 4"/>').join('') + '</svg>';
    if (/nugget|frango|isca/.test(n)) return '<svg viewBox="0 0 48 48"><ellipse cx="24" cy="40" rx="18" ry="4" fill="#3C220E" opacity=".12"/>' + [[15, 30, 8], [31, 31, 9], [23, 19, 8]].map(([x, y, r]) => '<path d="M' + (x - r) + ' ' + y + 'q0-' + r + ' ' + r + '-' + r + 'q' + (r + 1) + ' 0 ' + r + ' ' + r + 'q-1 ' + (r - 1) + '-' + r + ' ' + (r - 1) + 'q-' + (r - 1) + ' 0-' + r + '-' + (r - 1) + 'z" fill="#D9993F"/>').join('') + '<g fill="#F0C46A">' + [[14, 27], [30, 29], [22, 17], [34, 33]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="1.3"/>').join('') + '</g></svg>';
    if (/brownie|doce|sobremesa|torta|bolo/.test(n)) return '<svg viewBox="0 0 48 48"><ellipse cx="24" cy="40" rx="18" ry="4" fill="#3C220E" opacity=".12"/><path d="M9 22l15-8 15 8v14l-15 6-15-6z" fill="#4A2A1A"/><path d="M9 22l15-8 15 8-15 7z" fill="#6B3E26"/><path d="M14 21c3 1 5-1 8 0s5-1 8 0 4 1 5 0" stroke="#2A160C" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
    return '<svg viewBox="0 0 48 48"><g stroke-linecap="round" stroke-width="3.4"><path d="M17 22l-3-15M22 21V5M27 21l2-15M32 23l5-13M20 22l-6-11M30 22l1-12" stroke="#F2C14E"/><path d="M17 22l-3-15M27 21l2-15M32 23l5-13" stroke="#E0A62E" stroke-width="1.2"/></g><path d="M11 20h26l-3 22H14z" fill="' + esc(MARCA.corDestaque || '#D9480F') + '"/><path d="M11 20h26l-.6 4H11.6z" fill="#000" opacity=".12"/><circle cx="24" cy="32" r="4.5" fill="#fff" opacity=".9"/></svg>';
  }
  const icoItem = (it) => (temFotoCartao(it.foto) ? imgFoto(it.foto) : svgItem(it));

  /* ================= horário (o mesmo cálculo do topo.js, que já pintou o selo do horário) ================= */
  const hm = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  const statusAgora = (now) => window.PPLancheTopo.status(D, now || new Date());
  // na mesa vale o que o servidor diz (horários, "abrir/fechar agora" e modo teste)
  const podePedir = () => (MESA ? !MESA.bloqueio() : statusAgora().aberto || (D.config && D.config.modoTeste));
  function renderStatus() {
    const st = statusAgora();
    const el = $('#status');
    el.classList.toggle('aberto', st.aberto);
    el.lastElementChild.textContent = st.texto;
    $('#avisoTeste').hidden = !(D.config.modoTeste && !st.aberto);
  }

  /* ================= marca e textos ================= */
  const corOk = (c) => /^#[0-9A-Fa-f]{3}([0-9A-Fa-f]{3})?$/.test(String(c || ''));
  // o topo.js já aplicou isto antes da primeira pintura; aqui fica igual (e vale de novo se o cardápio mudar)
  function aplicaMarca() {
    const r = document.documentElement.style;
    if (corOk(MARCA.cor)) r.setProperty('--principal', MARCA.cor);
    if (corOk(MARCA.corDestaque)) r.setProperty('--destaque', MARCA.corDestaque);
    const nome = nomeLoja();
    // o título do Google que a equipe pôs na aparência do site (pp-site) vale; sem ele, o nome da loja
    const seo = lerJSON('pp-site', {}).seo || {};
    if (!seo.titulo) document.title = nome + ' · Peça online';
    const logo = $('#marcaTopo img');
    if (logo) {
      if (LOGOS.h) { if (logo.getAttribute('src') !== LOGOS.h) logo.src = LOGOS.h; logo.alt = nome; $('#marcaNome').hidden = true; }
      else { logo.remove(); $('#marcaNome').hidden = false; }
    }
    $('#marcaNome').textContent = nome;
    $('#marcaTopo').setAttribute('aria-label', nome + ', início');
  }
  // textos do topo (os mesmos do topo.js; a frase do template é a de baixo do título, não o título)
  function renderTextosTopo() {
    const c = D.config || {};
    const nLanches = lista('lanches').filter(ativo).length, nCombos = lista('combos').filter(ativo).length;
    const sub = MARCA.frase ? MARCA.frase : (nLanches ? nLanches + ' lanches' + (nCombos ? ', ' + nCombos + ' combos' : '') + ' e porções. ' : '') + 'Tire o que não curte, capriche nos adicionais e veja o lanche montado antes de pedir. O pedido cai direto no nosso WhatsApp.';
    if ($('#heroSub').textContent !== sub) $('#heroSub').textContent = sub;
    if (MESA) MESA.ajustaTextos();
    $('#heroSeloT').textContent = MARCA.selo || nomeLoja();
    $('#metaTempo').textContent = 'Entrega ' + (c.tempoEntrega || '');
    $$('[data-so-combos]').forEach((a) => { a.hidden = !nCombos; });
    $('#combos').hidden = !nCombos;
  }
  function renderTextos() {
    const c = D.config || {};
    renderTextosTopo();
    // faixa: os lanches da casa, com o bordão do template entre eles (como no site da pizza)
    const nomes = lista('lanches').filter(ativo).map((l) => l.nome);
    const bordao = String(MARCA.bordao || '').trim();
    const seq = nomes.concat(nomes.length < 6 ? nomes : []).map((n, i) => '<span>' + esc(n) + '</span>' + (bordao && i % 4 === 3 ? '<span class="bordao">' + esc(bordao) + '</span>' : '')).join('');
    $('#marquee').innerHTML = seq + seq;
    // rodapé
    $('#rodEnd').textContent = c.endereco || '';
    $('#rodContato').innerHTML = [c.telefoneFixo ? 'Telefone: ' + esc(c.telefoneFixo) : '', 'WhatsApp: ' + esc(foneFmt(c.whatsapp)), c.instagram ? 'Instagram: <a href="https://www.instagram.com/' + encodeURIComponent(String(c.instagram).replace(/^@/, '')) + '/" target="_blank" rel="noopener">@' + esc(String(c.instagram).replace(/^@/, '')) + '</a>' : ''].filter(Boolean).join('<br>');
    $('#rodPedidos').innerHTML = (c.pedidoMinimo ? 'Pedido mínimo ' + brl(c.pedidoMinimo) + '<br>' : '') + 'Entrega em ' + esc(c.tempoEntrega || '') + '<br>Retirada em ' + esc(c.tempoRetirada || '');
    $('#rodCopy').textContent = '© ' + new Date().getFullYear() + ' ' + nomeLoja();
    const hoje = new Date().getDay();
    $('#rodHor').innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) => {
      const h = (D.horarios || []).find((x) => x.dia === d);
      return '<li class="' + (d === hoje ? 'hoje' : '') + '"><span>' + DIAS[d] + '</span><span>' + (h && h.aberto ? h.abre + ' às ' + h.fecha : 'Fechado') + '</span></li>';
    }).join('');
    $('#faqContato').innerHTML = 'Não achou? Chama no WhatsApp <b>' + esc(foneFmt(c.whatsapp)) + '</b>' + (c.telefoneFixo ? ' ou no telefone <b>' + esc(c.telefoneFixo) + '</b>' : '') + '.';
    // história (só com o texto da marca)
    const hist = String(MARCA.historia || '').trim();
    $('#historia').hidden = !hist;
    if (hist) {
      $('#h-historia').textContent = nomeLoja();
      $('#historiaTxt').textContent = hist;
      const selo = $('#historiaSelo');
      if (LOGOS.selo) selo.style.backgroundImage = 'url(' + LOGOS.selo + ')';
      else selo.innerHTML = miniSVG();
    }
  }

  /* ================= topo: o primeiro lanche já vem pronto (topo.js); os próximos se montam ================= */
  let heroLista = [], heroI = 0, heroTimer = null, heroVisivel = true;
  const heroLanches = () => window.PPLancheTopo.vitrine(D);
  function heroRotulo(l, animar) {
    const r = $('#heroRotulo');
    r.firstElementChild.textContent = l.nome;
    r.lastElementChild.textContent = brl(l.preco);
    $('#heroPalco').dataset.id = l.id;
    $('#heroPalco').setAttribute('aria-label', 'Personalizar ' + l.nome);
    if (animar && anima) r.animate([{ opacity: 0, translate: '0 10px', scale: '.9' }, { opacity: 1, translate: '0 0', scale: '1' }], { duration: msMov(420), easing: movAtual().mola });
  }
  // sem animação: deixa o topo como o topo.js desenhou (ou desenha, se ele não rodou)
  function heroFixo() {
    if (!heroLista.length) return;
    const l = heroLista[heroI % heroLista.length];
    desenhaLanche($('#heroSvg'), camadasDoLanche(D, l), {});
    heroRotulo(l, false);
  }
  // troca de lanche no topo: o atual sobe e some enquanto o próximo já começa a se montar de baixo para cima
  function heroTroca() {
    if (!heroLista.length) return;
    const l = heroLista[heroI % heroLista.length];
    const svg = $('#heroSvg'), velha = $('.pilha', svg);
    const monta = () => { desenhaLanche(svg, camadasDoLanche(D, l), { anima, montar: true, passo: msMov(95), mov: movAtual() }); heroRotulo(l, true); };
    if (!velha) { monta(); return; }
    if (!anima) { velha.remove(); monta(); return; }
    velha.setAttribute('class', 'pilha-velha'); // o desenho novo nasce numa pilha nova, por cima
    const t = velha.style.transform || '';
    velha.animate([{ opacity: 1, transform: t }, { opacity: 0, transform: t + ' translate(0px,-34px) scale(.9)' }], { duration: msMov(320), easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }).onfinish = () => velha.remove();
    setTimeout(monta, msMov(140));
  }
  function heroCiclo() {
    clearInterval(heroTimer);
    if (!anima || heroLista.length < 2) return;
    heroTimer = setInterval(() => { if (heroVisivel && !document.hidden && !document.documentElement.classList.contains('mont-aberto')) { heroI++; heroTroca(); } }, 4600);
  }
  function finalMostra() {
    const svg = $('#finalSvg');
    const l = lista('lanches').filter(disp).slice().sort((a, b) => (b.ingredientes || []).length - (a.ingredientes || []).length)[0];
    if (!svg || !l) return;
    const desenha = () => { svg.innerHTML = ''; desenhaLanche(svg, camadasDoLanche(D, l), { anima, montar: true, passo: msMov(90), mov: movAtual() }); };
    if (!anima || !('IntersectionObserver' in window)) { desenha(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); desenha(); } }, { threshold: 0.4 });
    io.observe(svg);
  }

  /* ================= combos e cardápio ================= */
  function renderCombos() {
    const ks = lista('combos').filter(ativo);
    $('#combosGrade').innerHTML = ks.map((k) => {
      const ok = comboDisp(k);
      const l = lanche((k.lanches || []).find((id) => disp(lanche(id))) || (k.lanches || [])[0]);
      const ac = item((k.acompanhamentos || []).find((id) => disp(item(id))) || (k.acompanhamentos || [])[0]);
      const be = item((k.bebidas || []).find((id) => disp(item(id))) || (k.bebidas || [])[0]);
      const arte = temFotoCartao(k.foto) ? imgFoto(k.foto, 'l foto foto-combo') : (l ? thumbLanche(l, 'l') : '') + (ac ? '<span class="ic">' + svgItem(ac) + '</span>' : '') + (be ? '<span class="ic">' + svgItem(be) + '</span>' : '');
      const [r, c] = brl(k.preco).replace('R$', '').trim().split(',');
      // no celular os combos são uma pista de deslizar: entram juntos com a seção (o cartão fora da tela não fica apagado)
      return '<button type="button" class="combo-card' + (CELULAR.matches ? '' : ' revela') + '" data-combo="' + esc(k.id) + '"' + (ok ? '' : ' disabled') + '><div class="combo-arte">' + arte + '</div>' +
        '<div class="combo-picote"></div><div><div class="nome">' + esc(k.nome) + (k.novo ? ' <span class="tag tag-novo">novo</span>' : '') + seloFoto(k.foto) + (ok ? '' : ' <span class="tag tag-esg">esgotado</span>') + '</div><p class="desc">' + esc(k.desc || '') + '</p></div>' +
        '<div class="pe"><span class="preco num"><small>R$</small>' + r + '<small>,' + c + '</small></span><span class="quero">' + (ok ? 'Quero este' : 'Hoje não') + ' <span aria-hidden="true">→</span></span></div></button>';
    }).join('');
    $('#combosPontos').innerHTML = ks.length > 1 ? ks.map(() => '<i></i>').join('') : '';
    observaMinis($('#combosGrade'));
    marcaPontoCombo();
  }
  // celular: os combos viram uma pista de deslizar; os pontinhos mostram em qual cartão você está
  function marcaPontoCombo() {
    const g = $('#combosGrade'), pts = $$('#combosPontos i');
    if (!pts.length || !CELULAR.matches) return;
    const cards = $$('.combo-card', g), w = g.getBoundingClientRect(), meio = w.left + Math.min(w.width, 360) / 2;
    let k = 0, melhor = Infinity;
    cards.forEach((c, i) => { const r = c.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - meio); if (d < melhor) { melhor = d; k = i; } });
    pts.forEach((p, i) => p.classList.toggle('on', i === k));
  }
  // computador: o cartão do combo inclina na direção do mouse
  function inclinaCombos() {
    if (!FINO || !anima) return;
    const g = $('#combosGrade');
    g.addEventListener('pointermove', (e) => {
      const c = e.target.closest('.combo-card');
      if (!c || c.disabled) return;
      const r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      c.style.rotate = (-py).toFixed(3) + ' ' + px.toFixed(3) + ' 0 ' + (Math.hypot(px, py) * 9 * movAtual().forca).toFixed(2) + 'deg';
    });
    g.addEventListener('pointerout', (e) => { const c = e.target.closest('.combo-card'); if (c && !c.contains(e.relatedTarget)) c.style.rotate = ''; });
  }
  const F = { cat: 'todos', busca: '' };
  function renderCats() {
    const cs = lista('categorias').filter((c) => lista('lanches').some((l) => ativo(l) && l.cat === c.id));
    const temAc = lista('itens').some((x) => ativo(x) && x.tipo === 'acompanhamento'), temBe = lista('itens').some((x) => ativo(x) && x.tipo === 'bebida');
    const ops = [['todos', 'Tudo']].concat(cs.map((c) => [c.id, c.nome]), temAc ? [['_acomp', 'Acompanhamentos']] : [], temBe ? [['_bebida', 'Bebidas']] : []);
    if (!ops.some(([id]) => id === F.cat)) F.cat = 'todos';
    const box = $('#cardCats');
    const ind = $('.cats-ind', box);
    const x0 = ind ? ind.style.getPropertyValue('--x') : '';
    box.innerHTML = ops.map(([id, n]) => '<button type="button" class="chip" data-cat="' + esc(id) + '" aria-pressed="' + (F.cat === id) + '">' + esc(n) + '</button>').join('') + '<span class="cats-ind" aria-hidden="true"></span>';
    const novo = $('.cats-ind', box);
    if (x0) { novo.style.setProperty('--x', x0); novo.style.width = ind.style.width; }
    requestAnimationFrame(() => moveIndicador(!!x0));
  }
  // o traço desliza até a categoria escolhida (só transform e largura de um elemento de 3 px)
  function moveIndicador(animar) {
    const box = $('#cardCats'), ind = $('.cats-ind', box), b = $('[aria-pressed="true"]', box);
    if (!ind || !b) return;
    const w = b.offsetWidth, x = b.offsetLeft; // lê antes de mudar (o traço guarda a posição de antes para deslizar)
    if (!w) return;
    if (!animar || !anima) ind.style.transition = 'none';
    ind.style.width = Math.round(w * 0.46) + 'px';
    ind.style.setProperty('--x', Math.round(x + w * 0.27) + 'px');
    if (!animar || !anima) { void getComputedStyle(ind).transform; ind.style.transition = ''; }
  }
  const textoBusca = (l) => norm(l.nome + ' ' + (l.desc || '') + ' ' + (l.ingredientes || []).map((x) => nomeIng(x.id)).join(' ') + ' ' + nomeIng(l.pao));
  function htmlAvulso(it) {
    const q = qtdItem(it.id), esg = it.esgotado;
    return '<div class="avulso' + (esg ? ' esg' : '') + '" data-avulso="' + esc(it.id) + '"><span class="ic">' + icoItem(it) + '</span><div><div class="n">' + esc(it.nome) + (esg ? ' <span class="tag tag-esg">esgotado</span>' : '') + (window.PPFotos && PPFotos.noDetalhe(it.foto) ? ' <button type="button" class="pp-selo-foto" data-pp-foto="' + esc(it.foto) + '" data-pp-nome="' + esc(it.nome) + '" data-pp-desc="' + esc(it.desc || '') + '" aria-label="Ver a foto de ' + esc(it.nome) + '"><svg class="pp-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/></svg><span>foto</span></button>' : '') + '</div>' + (it.desc ? '<div class="i">' + esc(it.desc) + '</div>' : '') + '<div class="p num">' + brl(it.preco) + '</div></div>' +
      (q ? '<span class="qtd-ctrl"><button type="button" data-item-menos="' + esc(it.id) + '" aria-label="Diminuir ' + esc(it.nome) + '">−</button><span class="num">' + q + '</span><button type="button" data-item-mais="' + esc(it.id) + '" aria-label="Mais um ' + esc(it.nome) + '">+</button></span>'
        : '<button type="button" class="mais-redondo" data-item-mais="' + esc(it.id) + '"' + (esg ? ' disabled' : '') + ' aria-label="Adicionar ' + esc(it.nome) + '">+</button>') + '</div>';
  }
  // dir: 1 = a categoria escolhida fica à direita da anterior (o cardápio entra pela direita), -1 = pela esquerda
  function renderCardapio(dir) {
    const q = norm(F.busca.trim());
    let h = '';
    lista('categorias').forEach((c) => {
      if (F.cat !== 'todos' && F.cat !== c.id) return;
      const ls = lista('lanches').filter((l) => ativo(l) && l.cat === c.id && (!q || textoBusca(l).includes(q)));
      if (!ls.length) return;
      h += '<h3 class="cat-titulo">' + esc(c.nome) + ' <small>' + ls.length + (ls.length === 1 ? ' lanche' : ' lanches') + '</small></h3>';
      h += ls.map((l) => '<button type="button" class="lanche" data-lanche="' + esc(l.id) + '"' + (disp(l) ? '' : ' disabled') + '><span class="thumb">' + thumbLanche(l) + '</span><span><span class="n">' + esc(l.nome) + (l.novo ? ' <span class="tag tag-novo">novo</span>' : '') + seloFoto(l.foto) + (l.esgotado ? ' <span class="tag tag-esg">esgotado</span>' : '') + '</span>' +
        '<span class="i">' + esc(l.desc || (l.ingredientes || []).map((x) => nomeIng(x.id)).join(', ')) + '</span><span class="ps"><b class="num">' + brl(l.preco) + '</b>' + (disp(l) ? '<span>Personalizar <span aria-hidden="true">→</span></span>' : '') + '</span></span></button>').join('');
    });
    [['acompanhamento', '_acomp', 'Acompanhamentos'], ['bebida', '_bebida', 'Bebidas']].forEach(([tipo, idCat, titulo]) => {
      if (F.cat !== 'todos' && F.cat !== idCat) return;
      const its = lista('itens').filter((x) => ativo(x) && x.tipo === tipo && (!q || norm(x.nome + ' ' + (x.grupo || '') + ' ' + (x.desc || '')).includes(q)));
      if (!its.length) return;
      h += '<h3 class="cat-titulo">' + titulo + ' <small>' + its.length + (its.length === 1 ? ' item' : ' itens') + '</small></h3>' + its.map(htmlAvulso).join('');
    });
    const g = $('#grade');
    // elementos novos com a classe já posta: a entrada pelo lado roda sozinha (sem forçar cálculo da página)
    g.classList.toggle('vai', !!(anima && dir > 0));
    g.classList.toggle('vem', !!(anima && dir < 0));
    g.innerHTML = h || '<p class="vazio-busca">Nada encontrado' + (q ? ' para "' + esc(F.busca) + '"' : '') + '.</p>';
    observaMinis(g);
  }
  function bindCardapio() {
    $('#cardCats').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]');
      if (!b || b.dataset.cat === F.cat) return;
      const bs = $$('[data-cat]', $('#cardCats')), de = bs.findIndex((x) => x.dataset.cat === F.cat), para = bs.indexOf(b);
      F.cat = b.dataset.cat; renderCats(); renderCardapio(para > de ? 1 : -1);
    });
    $('#cardBusca').addEventListener('input', (e) => { F.busca = e.target.value; renderCardapio(); });
    $('#grade').addEventListener('click', (e) => {
      const l = e.target.closest('[data-lanche]');
      if (l && !l.disabled) { abrirMont('lanche', l.dataset.lanche); return; }
      const mais = e.target.closest('[data-item-mais]'), menos = e.target.closest('[data-item-menos]');
      if (mais || menos) {
        const id = (mais || menos).dataset[mais ? 'itemMais' : 'itemMenos'];
        const caixa = (mais || menos).closest('[data-avulso]'), ic = caixa && $('.ic', caixa);
        const deIc = ic ? ic.getBoundingClientRect() : null;
        setQtdItem(id, qtdItem(id) + (mais ? 1 : -1));
        atualizaAvulso(id, mais ? 'mais' : 'menos');
        if (mais) { voaAteSacola(deIc, ic ? ic.innerHTML : ''); if (qtdItem(id) === 1) toast((item(id) || {}).nome + ' no pedido.'); }
      }
    });
    $('#combosGrade').addEventListener('click', (e) => { const b = e.target.closest('[data-combo]'); if (b && !b.disabled) abrirMont('combo', b.dataset.combo); });
    let pontoPedido = false;
    $('#combosGrade').addEventListener('scroll', () => { if (!pontoPedido) { pontoPedido = true; requestAnimationFrame(() => { pontoPedido = false; marcaPontoCombo(); }); } }, { passive: true });
    inclinaCombos();
    $('#heroPalco').addEventListener('click', () => { const id = $('#heroPalco').dataset.id; if (id && disp(lanche(id))) abrirMont('lanche', id); });
    $('#heroDenovo').addEventListener('click', (e) => repetirUltimo(e.currentTarget));
  }
  // troca só o item mexido (sem redesenhar o cardápio) e devolve o foco ao botão equivalente
  function atualizaAvulso(id, foco) {
    const it = item(id), velho = $('[data-avulso="' + id + '"]', $('#grade'));
    if (!it || !velho) { renderCardapio(); return; }
    const tmp = document.createElement('div');
    tmp.innerHTML = htmlAvulso(it);
    const novo = tmp.firstElementChild;
    velho.replaceWith(novo);
    const alvo = foco === 'menos' ? ($('[data-item-menos]', novo) || $('[data-item-mais]', novo)) : ($('.qtd-ctrl [data-item-mais]', novo) || $('[data-item-mais]', novo));
    if (alvo) alvo.focus({ preventScroll: true });
  }

  /* ================= personalizar lanche ou combo ================= */
  const M = { tipo: 'lanche', lancheId: '', comboId: '', tira: new Set(), ads: {}, ponto: 'ponto', obs: '', acompanhamentoId: '', bebidaId: '', qtd: 1, editando: null, erro: '', foco: null };
  const adsLista = () => Object.keys(M.ads).filter((id) => M.ads[id] > 0).map((id) => ({ id, qtd: M.ads[id] }));
  const montAberto = () => !$('#mont').hidden;
  function precoMont() {
    const base = M.tipo === 'combo' ? (combo(M.comboId) || {}).preco || 0 : (lanche(M.lancheId) || {}).preco || 0;
    return (base + somaAds(adsLista())) * M.qtd;
  }
  function trocaLancheMont(id) {
    const l = lanche(id);
    M.lancheId = id;
    // tirados e adicionais que não valem para o lanche novo saem
    const pode = new Set(removiveis(l).map((g) => g.id));
    M.tira = new Set([...M.tira].filter((x) => pode.has(x)));
    const aceitos = new Set(adsDoLanche(l).map((a) => a.id));
    Object.keys(M.ads).forEach((k) => { if (!aceitos.has(k)) delete M.ads[k]; });
  }
  function abrirMont(tipo, id, linha) {
    Object.assign(M, { tipo, lancheId: '', comboId: '', tira: new Set(), ads: {}, ponto: 'ponto', obs: '', acompanhamentoId: '', bebidaId: '', qtd: 1, editando: null, erro: '', precoVisto: null });
    if (tipo === 'combo') {
      const k = combo(id);
      if (!k) return;
      M.comboId = id;
      M.lancheId = (k.lanches || []).find((x) => disp(lanche(x))) || '';
      const ac = (k.acompanhamentos || []).filter((x) => disp(item(x))), be = (k.bebidas || []).filter((x) => disp(item(x)));
      if (ac.length === 1) M.acompanhamentoId = ac[0];
      if (be.length === 1) M.bebidaId = be[0];
    } else M.lancheId = id;
    if (linha) Object.assign(M, { lancheId: linha.lancheId, tira: new Set(linha.tira || []), ads: Object.fromEntries((linha.adicionais || []).map((a) => [a.id, a.qtd])), ponto: linha.ponto || 'ponto', obs: linha.obs || '', acompanhamentoId: linha.acompanhamentoId || '', bebidaId: linha.bebidaId || '', qtd: linha.qtd || 1, editando: linha.uid });
    const box = $('#mont'), veu = $('#montVeu');
    M.foco = document.activeElement;
    box.hidden = false; veu.hidden = false;
    document.documentElement.classList.add('mont-aberto');
    void box.offsetWidth;
    box.classList.add('on'); veu.classList.add('on');
    $('#montSvg').innerHTML = '';
    renderMont(true);
    $('#montCorpo').scrollTop = 0;
    setTimeout(() => $('#montFechar').focus(), 60);
  }
  function fecharMont() {
    if (!montAberto()) return;
    const box = $('#mont'), veu = $('#montVeu');
    box.classList.remove('on'); veu.classList.remove('on');
    document.documentElement.classList.remove('mont-aberto');
    setTimeout(() => { if (!box.classList.contains('on')) { box.hidden = true; veu.hidden = true; } }, anima ? 320 : 0);
    if (M.foco && M.foco.focus && M.foco.isConnected) M.foco.focus();
  }
  function htmlOpItem(id, campo, sel) {
    const it = item(id);
    if (!it || !ativo(it)) return '';
    const ok = disp(it);
    return '<button type="button" class="op" data-escolhe="' + campo + '" data-id="' + esc(id) + '" aria-pressed="' + (sel === id) + '"' + (ok ? '' : ' disabled') + '><span class="mini">' + icoItem(it) + '</span><span><span class="nome">' + esc(it.nome) + '</span>' + (ok ? (it.desc ? '<br><span class="sub">' + esc(it.desc) + '</span>' : '') : '<br><span class="sub">esgotado hoje</span>') + '</span><span class="bolinha" style="margin-left:auto"></span></button>';
  }
  const tituloSec = (t, obr, extra) => '<h3>' + t + (obr ? ' <small class="obr">obrigatório</small>' : extra ? ' <small>' + extra + '</small>' : '') + '</h3>';
  function htmlMontCorpo() {
    const l = lanche(M.lancheId), k = M.tipo === 'combo' ? combo(M.comboId) : null;
    let h = '';
    if (k) {
      h += '<div class="mt-cab"><p class="eyebrow">Combo</p><h2 id="montNome">' + esc(k.nome) + (k.novo ? ' <span class="tag tag-novo">novo</span>' : '') + '</h2><p>' + esc(k.desc || '') + '</p><span class="pb num">' + brl(k.preco) + ' <small style="color:var(--texto-2);font-weight:700;font-size:13px">preço fechado</small></span></div>';
      h += '<div class="mt-sec" data-sec="lanche">' + tituloSec('Escolha o lanche', true) + '<div class="opcoes">' + (k.lanches || []).map((id) => { const x = lanche(id); if (!x || !ativo(x)) return ''; const ok = disp(x); return '<button type="button" class="op" data-escolhe="lanche" data-id="' + esc(id) + '" aria-pressed="' + (M.lancheId === id) + '"' + (ok ? '' : ' disabled') + '>' + thumbLanche(x, 'mini') + '<span><span class="nome">' + esc(x.nome) + '</span><br><span class="sub">' + (ok ? esc(Array.from(new Set((x.ingredientes || []).map((y) => nomeIng(y.id)))).join(', ')) : 'esgotado hoje') + '</span></span><span class="bolinha" style="margin-left:auto"></span></button>'; }).join('') + '</div></div>';
    } else if (l) {
      h += '<div class="mt-cab"><h2 id="montNome">' + esc(l.nome) + (l.novo ? ' <span class="tag tag-novo">novo</span>' : '') + '</h2><p>' + esc(l.desc || '') + '</p><span class="pb num">' + brl(l.preco) + '</span></div>';
    }
    if (l) {
      const tiraveis = removiveis(l);
      const todos = [nomeIng(l.pao)].concat((l.ingredientes || []).map((x) => nomeIng(x.id))).filter(Boolean);
      h += '<div class="mt-sec" data-sec="tira">' + tituloSec(k ? 'Ajuste o ' + esc(l.nome) : 'Ingredientes', false, tiraveis.length ? 'toque para tirar' : '') +
        '<p style="font-size:13.5px;color:var(--texto-2)">Vai no lanche: ' + esc(Array.from(new Set(todos)).join(', ')) + '.</p>' +
        (tiraveis.length ? '<div class="tiras">' + tiraveis.map((g) => '<button type="button" class="tira" data-tira="' + esc(g.id) + '" aria-pressed="' + M.tira.has(g.id) + '"><i aria-hidden="true">' + (M.tira.has(g.id) ? '×' : '✓') + '</i><span>' + (M.tira.has(g.id) ? 'Sem ' + esc(minusc(g.nome)) : esc(g.nome)) + '</span></button>').join('') + '</div>' : '') + '</div>';
      const ads = adsDoLanche(l);
      if (ads.length) {
        h += '<div class="mt-sec" data-sec="ads">' + tituloSec('Adicionais', false, 'opcional') + '<div class="ads">' + ads.map((a) => {
          const q = M.ads[a.id] || 0, max = a.max || 1, esg = a.esgotado;
          return '<div class="ad' + (q ? ' tem' : '') + (esg ? ' esg' : '') + '"><span><span class="nome">' + esc(a.nome) + '</span><br><span class="sub num">+ ' + brl(a.preco) + (esg ? ' · esgotado' : max > 1 ? ' · até ' + max : '') + '</span></span>' +
            (q ? '<span class="qtd-ctrl"><button type="button" data-ad="' + esc(a.id) + '" data-d="-1" aria-label="Menos ' + esc(a.nome) + '">−</button><span class="num">' + q + '</span><button type="button" data-ad="' + esc(a.id) + '" data-d="1" aria-label="Mais ' + esc(a.nome) + '"' + (q >= max ? ' disabled' : '') + '>+</button></span>'
              : '<button type="button" class="ad-add" data-ad="' + esc(a.id) + '" data-d="1"' + (esg ? ' disabled' : '') + ' aria-label="Adicionar ' + esc(a.nome) + '">+ Adicionar</button>') + '</div>';
        }).join('') + '</div></div>';
      }
      if (pedePonto(l, [...M.tira], adsLista())) {
        h += '<div class="mt-sec" data-sec="ponto">' + tituloSec('Ponto da carne', true) + '<div class="opcoes tres fixa">' + PONTOS.map(([id, n, s]) => '<button type="button" class="op" data-ponto="' + id + '" aria-pressed="' + (M.ponto === id) + '"><span class="ponto-ico ponto-' + id + '" aria-hidden="true"></span><span class="nome">' + n + '</span><span class="sub">' + s + '</span></button>').join('') + '</div></div>';
      }
    }
    if (k) {
      h += '<div class="mt-sec" data-sec="acomp">' + tituloSec('Acompanhamento', true) + '<div class="opcoes">' + (k.acompanhamentos || []).map((id) => htmlOpItem(id, 'acompanhamentoId', M.acompanhamentoId)).join('') + '</div></div>';
      h += '<div class="mt-sec" data-sec="bebida">' + tituloSec('Bebida', true) + '<div class="opcoes">' + (k.bebidas || []).map((id) => htmlOpItem(id, 'bebidaId', M.bebidaId)).join('') + '</div></div>';
    }
    h += '<label class="mt-sec" data-sec="obs">' + tituloSec('Observação', false, 'opcional') + '<textarea id="montObs" maxlength="200" placeholder="Ex.: maionese à parte, cortar ao meio">' + esc(M.obs) + '</textarea></label>';
    return h;
  }
  function renderMont(abrindo) {
    const corpo = $('#montCorpo');
    const y = corpo.scrollTop;
    const ativoEl = document.activeElement && corpo.contains(document.activeElement) ? document.activeElement : null;
    const seletor = ativoEl ? ['data-tira', 'data-ad', 'data-ponto', 'data-escolhe'].map((a) => ativoEl.hasAttribute(a) ? '[' + a + '="' + ativoEl.getAttribute(a) + '"]' + (ativoEl.dataset.id ? '[data-id="' + ativoEl.dataset.id + '"]' : '') + (ativoEl.dataset.d ? '[data-d="' + ativoEl.dataset.d + '"]' : '') : '').find(Boolean) : null;
    corpo.innerHTML = htmlMontCorpo();
    corpo.scrollTop = y;
    if (seletor) { const n = $(seletor, corpo) || (ativoEl.dataset.ad ? $('[data-ad="' + ativoEl.dataset.ad + '"]', corpo) : null); if (n) n.focus({ preventScroll: true }); }
    observaMinis(corpo);
    const l = lanche(M.lancheId);
    // personalização ao vivo: o que sai estoura, o que entra cai amassando, o ponto da carne troca de cor suave
    if (l) desenhaLanche($('#montSvg'), camadasDoLanche(D, l, { tira: [...M.tira], adicionais: adsLista(), ponto: pedePonto(l, [...M.tira], adsLista()) ? M.ponto : '' }), { anima, montar: !!abrindo, passo: msMov(70), vivo: true, mov: movAtual() });
    const k = M.tipo === 'combo' ? combo(M.comboId) : null;
    $('#montExtras').innerHTML = k ? [item(M.acompanhamentoId), item(M.bebidaId)].map((it) => (it ? '<span>' + svgItem(it) + esc(it.nome) + '</span>' : '')).join('') : '';
    if (window.PPFotos && PPFotos.modo === 'detalhe') {
      let box = $('#montFotos');
      if (!box) { box = document.createElement('div'); box.id = 'montFotos'; box.className = 'pp-fotos-det'; $('#montExtras').after(box); }
      const fk = k && k.foto ? PPFotos.botao(k.foto, k.nome, k.desc || '') : '';
      box.innerHTML = fk + (l && l.foto ? PPFotos.botao(l.foto, l.nome, l.desc || '') : '');
      box.hidden = !box.innerHTML;
    }
    $('#montQtd').textContent = M.qtd;
    $('#montMenos').disabled = M.qtd <= 1;
    // o preço conta até o valor novo (adicional, quantidade)
    const p = precoMont(), pEl = $('#montPreco');
    if (!abrindo && EF && anima && M.precoVisto != null && M.precoVisto !== p) EF.conta(pEl, M.precoVisto, p, { fmt: brl, dur: msMov(420) });
    else pEl.textContent = brl(p);
    M.precoVisto = p;
    $('#montAddTxt').textContent = M.editando ? 'Atualizar pedido' : 'Adicionar';
  }
  function erroMont(sec, msg) {
    const s = $('[data-sec="' + sec + '"]', $('#montCorpo'));
    toast(msg);
    if (!s) return;
    s.classList.remove('erro'); void s.offsetWidth; s.classList.add('erro');
    s.scrollIntoView({ behavior: REDUZ ? 'auto' : 'smooth', block: 'center' });
  }
  function confirmaMont() {
    const l = lanche(M.lancheId), k = M.tipo === 'combo' ? combo(M.comboId) : null;
    if (!l || !disp(l)) return erroMont('lanche', 'Escolha um lanche disponível.');
    if (k && !disp(k)) return erroMont('lanche', 'Este combo esgotou.');
    if (k && !disp(item(M.acompanhamentoId))) return erroMont('acomp', 'Escolha o acompanhamento do combo.');
    if (k && !disp(item(M.bebidaId))) return erroMont('bebida', 'Escolha a bebida do combo.');
    const ads = adsLista().filter((a) => disp(adicional(a.id)));
    const linha = { tipo: k ? 'combo' : 'lanche', lancheId: l.id, tira: [...M.tira], adicionais: ads, ponto: pedePonto(l, [...M.tira], ads) ? M.ponto : '', obs: M.obs.trim(), qtd: M.qtd };
    if (k) Object.assign(linha, { comboId: k.id, acompanhamentoId: M.acompanhamentoId, bebidaId: M.bebidaId });
    const origem = $('#montSvg').getBoundingClientRect();
    if (!M.editando && soVer()) return;
    if (M.editando) {
      const i = CART.findIndex((x) => x.uid === M.editando);
      if (i >= 0) CART[i] = Object.assign({ uid: M.editando }, linha);
      salvaCarrinho(); renderFab();
      fecharMont();
      if ($('#gaveta').classList.contains('aberto')) renderGaveta();
      toast('Pedido atualizado.');
      return;
    }
    addCarrinho(linha);
    fecharMont();
    // o lanche montado (do jeito que ficou) voa até o botão do pedido, que dá um pulinho; o celular vibra
    voaAteSacola(origem, svgMiniLanche(camadasLinha(linha)));
    toast(nomeLinha(linha) + (M.qtd > 1 ? ' x' + M.qtd : '') + ' no pedido.');
  }
  // compartilhar: imagem de story com o desenho DESTE lanche, o nome, o logo da loja e o endereço do site
  async function compartilhaLanche(botao) {
    const l = lanche(M.lancheId);
    if (!l || !EF) return;
    const ads = adsLista(), tira = [...M.tira], ponto = pedePonto(l, tira, ads) ? M.ponto : '';
    const jeito = descPersonal({ tira, adicionais: ads, ponto });
    botao.setAttribute('aria-busy', 'true');
    try {
      const blob = await EF.story({
        arte: svgArteLanche(camadasDoLanche(D, l, { tira, adicionais: ads, ponto }), 1000),
        titulo: l.nome,
        subtitulo: jeito ? 'Do meu jeito' : 'Do jeito da casa',
        linhas: jeito ? [jeito] : (l.desc ? [l.desc] : []),
        rodape: location.host.replace(/^www\./, ''), // o nome da loja já vai no logo, no alto
        logo: LOGOS.h || ''
      });
      const r = await EF.compartilha(blob, { arquivo: 'meu-' + norm(l.nome).replace(/[^a-z0-9]+/g, '-') + '.png', titulo: l.nome + ' do meu jeito', texto: 'Montei o meu ' + l.nome + ' na ' + nomeLoja() + ': ' + location.origin });
      if (r === 'baixado') toast('Imagem salva. É só postar!');
      else if (r === 'compartilhado') toast('Valeu por compartilhar!');
    } catch (e) { toast('Não deu para gerar a imagem agora.'); }
    botao.removeAttribute('aria-busy');
  }
  function bindMont() {
    $('#montFechar').addEventListener('click', fecharMont);
    $('#montVeu').addEventListener('click', fecharMont);
    const comp = $('#montCompartilhar');
    if (EF && window.Blob && document.createElement('canvas').getContext) comp.addEventListener('click', () => compartilhaLanche(comp)); else comp.hidden = true;
    $('#montMais').addEventListener('click', () => { M.qtd = Math.min(20, M.qtd + 1); renderMont(); });
    $('#montMenos').addEventListener('click', () => { M.qtd = Math.max(1, M.qtd - 1); renderMont(); });
    $('#montAdd').addEventListener('click', confirmaMont);
    const corpo = $('#montCorpo');
    corpo.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      const d = t.dataset;
      if (d.tira) { if (M.tira.has(d.tira)) M.tira.delete(d.tira); else M.tira.add(d.tira); }
      else if (d.ad) { const a = adicional(d.ad); M.ads[d.ad] = Math.max(0, Math.min((a && a.max) || 1, (M.ads[d.ad] || 0) + +d.d)); }
      else if (d.ponto) M.ponto = d.ponto;
      else if (d.escolhe === 'lanche') {
        // outro lanche no combo: o palco monta o lanche novo do zero (de baixo para cima)
        if (d.id === M.lancheId) return;
        trocaLancheMont(d.id);
        $('#montSvg').innerHTML = ''; renderMont(true);
        return;
      }
      else if (d.escolhe) M[d.escolhe] = d.id;
      else return;
      renderMont();
    });
    corpo.addEventListener('input', (e) => { if (e.target.id === 'montObs') M.obs = e.target.value; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && montAberto() && $('#ajudaVeu').hidden) fecharMont(); });
  }

  /* ================= carrinho ================= */
  const linhaValida = (l) => (l.tipo === 'item' ? !!item(l.itemId) : l.tipo === 'combo' ? !!(combo(l.comboId) && lanche(l.lancheId)) : !!lanche(l.lancheId));
  // na mesa a sacola é outra (não mistura com o pedido de delivery deste aparelho) e muda o código do envio
  const CHAVE_CARRINHO = MESA ? 'lc-carrinho-mesa' : 'lc-carrinho';
  let CART = store.get(CHAVE_CARRINHO, []).filter((l) => l && ['lanche', 'combo', 'item'].includes(l.tipo) && linhaValida(l));
  const salvaCarrinho = () => { store.set(CHAVE_CARRINHO, CART); if (MESA) CK.envioMesa = null; };
  // pedidos pela mesa indisponíveis: o cardápio fica só para ver
  const soVer = () => { if (MESA && !MESA.podeAdicionar()) { toast(MESA.avisoSoVer()); return true; } return false; };
  const chaveLinha = (l) => JSON.stringify([l.tipo, l.lancheId, l.comboId, (l.tira || []).slice().sort(), (l.adicionais || []).slice().sort((a, b) => (a.id < b.id ? -1 : 1)), l.ponto, l.obs, l.acompanhamentoId, l.bebidaId, l.itemId]);
  function addCarrinho(l) {
    if (soVer()) return;
    const igual = CART.find((x) => chaveLinha(x) === chaveLinha(l));
    if (igual) igual.qtd = Math.min(50, igual.qtd + (l.qtd || 1));
    else CART.push(Object.assign({ uid: uid(), qtd: 1 }, l));
    salvaCarrinho(); renderFab();
  }
  const qtdItem = (id) => (CART.find((x) => x.tipo === 'item' && x.itemId === id) || { qtd: 0 }).qtd;
  function setQtdItem(id, q) {
    const ex = CART.find((x) => x.tipo === 'item' && x.itemId === id);
    if (q > (ex ? ex.qtd : 0) && soVer()) return;
    if (ex) { ex.qtd = q; if (q <= 0) CART = CART.filter((x) => x !== ex); }
    else if (q > 0) CART.push({ uid: uid(), tipo: 'item', itemId: id, qtd: q });
    salvaCarrinho(); renderFab();
  }
  const subtotal = () => CART.reduce((s, l) => s + precoLinha(l) * l.qtd, 0);
  const qtdTotal = () => CART.reduce((s, l) => s + l.qtd, 0);
  // voo até a sacola (PPEfeitos.voa: arco, giro, encolhe; no fim o botão do pedido dá um pulinho e o celular vibra).
  // O botão pode estar entrando na tela (primeiro item): o voo mira onde ele vai parar.
  function alvoSacola() {
    const fab = $('#fab'), r = fab.getBoundingClientRect();
    if (!r.width) return null;
    let dy = 0;
    try { dy = new DOMMatrixReadOnly(getComputedStyle(fab).transform).m42 || 0; } catch (e) { /* sem DOMMatrix: mira onde está */ }
    return { left: r.left, top: r.top - dy, width: r.width, height: r.height };
  }
  function voaAteSacola(de, arte) {
    const fab = $('#fab');
    const pulinho = () => { if (EF) { EF.pulo(fab); EF.pulo($('#fabQtd'), 1.5); } };
    const para = alvoSacola();
    if (!EF || !anima || !de || !de.width || !arte || !para) { pulinho(); if (EF) EF.vibra(12); return Promise.resolve(); }
    return EF.voa(de, para, arte).then(pulinho);
  }
  // linha que não dá mais para pedir (esgotou ou saiu do cardápio depois de entrar no carrinho)
  function indisponivel(l) {
    const ruim = (x) => (!x || x.ativo === false || x.preco == null ? 'saiu do cardápio' : x.esgotado ? 'esgotado hoje' : null);
    if (l.tipo === 'item') return ruim(item(l.itemId));
    const base = l.tipo === 'combo' ? ruim(combo(l.comboId)) || ruim(lanche(l.lancheId)) || ruim(item(l.acompanhamentoId)) || ruim(item(l.bebidaId)) : ruim(lanche(l.lancheId));
    if (base) return base;
    const a = (l.adicionais || []).map((x) => adicional(x.id)).find((x) => !x || x.ativo === false || x.esgotado);
    return a === undefined ? null : !a || a.ativo === false ? 'tem adicional que saiu do cardápio' : 'tem adicional esgotado (' + a.nome + ')';
  }
  function erroIndisponivel() {
    const ls = CART.filter(indisponivel);
    if (!ls.length) return null;
    return (ls.length === 1 ? nomeLinha(ls[0]) + ': ' + indisponivel(ls[0]) : ls.length + ' itens do seu pedido não estão mais disponíveis') + '. Ajuste ou remova para continuar.';
  }

  /* ================= promoções por valor (mesma conta de precos-lanches.js) =================
     Relógio da loja (Brasília) e dia de trabalho: até as 5h ainda é a noite anterior. */
  const FMT_LOJA = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' });
  const DIA_SEM = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const CORTE_MIN = 5 * 60;
  function agoraLoja(t = Date.now()) {
    const p = Object.fromEntries(FMT_LOJA.formatToParts(new Date(t - CORTE_MIN * 60e3)).map((x) => [x.type, x.value]));
    return { dia: DIA_SEM[p.weekday], min: (+p.hour) * 60 + (+p.minute) + CORTE_MIN, hoje: p.year + '-' + p.month + '-' + p.day };
  }
  const minPromo = (s) => { const m = hm(s); return m < CORTE_MIN ? m + 1440 : m; };
  function quandoOk(q, ctx, ignoraCanal) {
    const ag = agoraLoja();
    if (q.dias && q.dias.length && !q.dias.includes(ag.dia)) return false;
    if (q.horaIni && ag.min < minPromo(q.horaIni)) return false;
    if (q.horaFim && ag.min > minPromo(q.horaFim)) return false;
    if (q.dataIni && ag.hoje < q.dataIni) return false;
    if (q.dataFim && ag.hoje > q.dataFim) return false;
    if (!ignoraCanal && q.canal && q.canal !== 'todos' && ctx.modo !== q.canal) return false;
    if (q.cupom && norm(ctx.cupom).toUpperCase() !== norm(q.cupom).toUpperCase()) return false;
    return true;
  }
  function beneficio(p, ctx) {
    const r = p.recompensa || {};
    switch (r.tipo) {
      case 'desconto_pct': return Math.round(ctx.sub * r.valor) / 100;
      case 'desconto_valor': return Math.min(r.valor, ctx.sub);
      case 'frete_gratis': return ctx.modo === 'entrega' ? ctx.taxa || 0 : 0;
      case 'brinde': return (item(r.itemId) || { preco: 0 }).preco;
    }
    return 0;
  }
  const promosValor = () => lista('promocoes').filter((p) => p.ativa && p.condicao && p.condicao.tipo === 'valor');
  function rotuloRecompensa(p) {
    const r = p.recompensa || {};
    return r.tipo === 'frete_gratis' ? 'ganhar frete grátis' : r.tipo === 'brinde' ? 'ganhar ' + ((item(r.itemId) || {}).nome || 'um brinde') : r.tipo === 'desconto_pct' ? 'ganhar ' + r.valor + '% de desconto' : 'ganhar ' + brl(r.valor) + ' de desconto';
  }
  function calcularPromos(ctx) {
    const sub = subtotal();
    ctx = Object.assign({ sub }, ctx);
    const aplic = [], usadas = new Set();
    const elegiveis = promosValor().filter((p) => quandoOk(p.quando || {}, ctx));
    let naoAcum = null;
    for (let guarda = 0; guarda < 20; guarda++) {
      let melhor = null;
      elegiveis.forEach((p) => {
        const rg = p.regras || {};
        if (usadas.has(p.id) || sub < (p.condicao.valorMin || 0)) return;
        if (!rg.acumula && naoAcum) return;
        const ben = beneficio(p, ctx);
        if (ben <= 0) return;
        if (!melhor || ben > melhor.ben || (ben === melhor.ben && (rg.prioridade || 9) < ((melhor.p.regras || {}).prioridade || 9))) melhor = { p, ben };
      });
      if (!melhor) break;
      const r = melhor.p.recompensa;
      aplic.push({ id: melhor.p.id, nome: melhor.p.nome, tipo: r.tipo, valor: melhor.ben, brinde: r.tipo === 'brinde' ? r.itemId : null });
      usadas.add(melhor.p.id);
      if (!(melhor.p.regras || {}).acumula) naoAcum = melhor.p.id;
    }
    // dica: quanto falta para a próxima promoção (as de cupom só aparecem com o cupom digitado)
    let dica = null;
    promosValor().filter((p) => !usadas.has(p.id) && quandoOk(p.quando || {}, ctx, true)).forEach((p) => {
      if (!(p.regras || {}).acumula && naoAcum) return;
      const min = p.condicao.valorMin || 0, falta = min - sub;
      if (falta > 0 && falta <= min * 0.6) { const d = { pct: sub / min, texto: 'Faltam ' + brl(falta) + ' para ' + rotuloRecompensa(p) }; if (!dica || d.pct > dica.pct) dica = d; }
    });
    const desconto = aplic.filter((a) => !a.brinde && a.tipo !== 'frete_gratis').reduce((s, a) => s + a.valor, 0);
    return { aplic, dica, sub, desconto, freteGratis: aplic.some((a) => a.tipo === 'frete_gratis') };
  }
  function renderFab() {
    const q = qtdTotal();
    $('#fab').classList.toggle('visivel', q > 0);
    $('#fabQtd').textContent = q;
    const pr = calcularPromos({ modo: CK.modo, taxa: CK.taxa, cupom: CK.cupom });
    $('#fabVal').textContent = brl(pr.sub - pr.desconto);
  }

  /* ================= checkout em 3 passos: Seu pedido · Entrega e pagamento · Confirmar ================= */
  const CK = Object.assign({ passo: 0, modo: null, nome: '', fone: '', cep: '', rua: '', bairro: '', cidade: '', numero: '', compl: '', ref: '', km: null, taxa: null, geo: null, geoPrec: null, geoSalvo: false, lojaGeo: null, fora: false, viaBairro: false, bairroSel: '', calcErro: '', calculando: false, pag: null, trocoPara: '', semTroco: false, cupom: '', obsGeral: '', enviado: null, semNumero: false, endManual: false, buscandoCep: false, cepErro: '', aviso: '' }, store.get('cliente', {}), { passo: 0, enviado: null, calculando: false, buscandoCep: false, cepErro: '', aviso: '', totalVisto: null });
  if (!['entrega', 'retirada'].includes(CK.modo)) CK.modo = null;
  if (!['pix', 'credito', 'debito', 'dinheiro', 'online'].includes(CK.pag)) CK.pag = null;
  // na mesa: sem entrega nem pagamento (a conta é paga no caixa); só o apelido e a observação
  if (MESA) Object.assign(CK, { modo: 'retirada', pag: null, cupom: '', obsGeral: '', apelido: '', envioMesa: null });
  // o que este aparelho usou da última vez volta preenchido: nome, WhatsApp, endereço, entrega ou retirada e pagamento
  const salvaCliente = () => !MESA && store.set('cliente', { nome: CK.nome, fone: CK.fone, cep: CK.cep, rua: CK.rua, bairro: CK.bairro, cidade: CK.cidade, numero: CK.numero, compl: CK.compl, ref: CK.ref, semNumero: CK.semNumero, endManual: CK.endManual, modo: CK.modo, pag: CK.pag });
  const PASSOS = MESA ? ['pedido', 'confirmar'] : ['pedido', 'dados', 'confirmar'];
  const ULTIMO = PASSOS.length - 1;
  const NOME_CK = { pedido: 'Seu pedido', dados: 'Entrega e pagamento', confirmar: MESA ? 'Enviar para a cozinha' : 'Confirmar' };
  function totais() {
    const pr = calcularPromos({ modo: CK.modo, taxa: CK.taxa, cupom: CK.cupom });
    const taxa = CK.modo === 'entrega' && !pr.freteGratis ? CK.taxa || 0 : 0;
    const T = Object.assign(pr, { taxa, total: Math.max(0, pr.sub - pr.desconto) + taxa });
    return window.ExtrasPP && !BALCAO && !MESA ? ExtrasPP.totais(T) : T; // saldo de fidelidade (extras.js)
  }
  const gavetaAberta = () => $('#gaveta').classList.contains('aberto');
  function abrirGaveta(passo) {
    // pedido vazio: só abre se houver o que mostrar (o "pedir de novo" do último pedido)
    if (!CART.length && (BALCAO || !ultimoPedido())) { toast('Seu pedido está vazio. Escolha um lanche primeiro.'); return; }
    CK.passo = CART.length ? Math.min(ULTIMO, passo || 0) : 0; CK.enviado = null;
    atualizaCardapio();
    $('#gaveta').classList.add('aberto'); $('#veu').classList.add('aberto');
    $('#gaveta').setAttribute('aria-hidden', 'false');
    document.documentElement.style.overflow = 'hidden';
    document.documentElement.classList.add('gav-aberta');
    renderGaveta(0, true);
    if (CK.passo === 1 && !MESA) calculaSePrecisa();
    setTimeout(() => $('#gavFechar').focus(), 50);
  }
  function fecharGaveta() {
    $('#gaveta').classList.remove('aberto'); $('#veu').classList.remove('aberto');
    $('#gaveta').setAttribute('aria-hidden', 'true');
    document.documentElement.style.overflow = '';
    document.documentElement.classList.remove('gav-aberta');
    CK.enviado = null; CK.aviso = '';
    mostraDenovoTopo();
  }
  // o que falta para seguir; alvo = onde levar a pessoa (campo ou bloco)
  function problemaCK(p) {
    const P = (msg, alvo) => ({ msg, alvo });
    const tudo = p === 'tudo';
    if (p === 'pedido' || tudo) {
      const e = erroIndisponivel(); if (e) return P(e, '.linha-esg');
      if (!CART.length) return P('Seu pedido está vazio.');
      if (subtotal() < (D.config.pedidoMinimo || 0)) return P('O pedido mínimo é ' + brl(D.config.pedidoMinimo) + '. Que tal uma porção ou uma bebida?', '.sug');
    }
    if (MESA) { const b = tudo ? MESA.bloqueio() : null; return b ? P(b) : null; } // na mesa não há entrega nem pagamento
    if (p === 'dados' || tudo) {
      if (!CK.modo) return P('Escolha entrega ou retirada.', '.seg');
      if (!CK.nome.trim()) return P('Informe seu nome.', '#ckNome');
      if (!BALCAO && String(CK.fone).replace(/\D/g, '').length < 10) return P('Informe o WhatsApp com DDD.', '#ckFone');
      if (CK.modo === 'entrega') {
        if (CK.buscandoCep) return P('Só um instante: buscando o CEP.', '#ckCep');
        if (!CK.rua.trim() || !CK.bairro.trim()) return P(CK.endManual ? 'Preencha a rua e o bairro.' : 'Digite o CEP ou preencha o endereço à mão.', CK.endManual ? (CK.rua.trim() ? '#ckBairro' : '#ckRua') : '#ckCep');
        if (!CK.numero.trim() && !CK.semNumero) return P('Informe o número ou marque "Sem número".', '#ckNumero');
        if (CK.fora) return P('Esse endereço está fora da nossa área de entrega. Que tal retirar no balcão?', '.seg');
        if (CK.calculando) return P('Só um instante: calculando a taxa de entrega.');
        if (CK.taxa == null) return P(CK.viaBairro ? 'Escolha a região da entrega.' : 'Calcule a taxa de entrega para continuar.', CK.viaBairro ? '#ckBairroSel' : '[data-ck="calcular"]');
      }
      if (!CK.pag || (CK.pag === 'online' && !pagsCK().some((x) => x[0] === 'online'))) return P('Escolha a forma de pagamento.', '.pag-ops');
      if (CK.pag === 'dinheiro' && !CK.semTroco) {
        const v = parseFloat(String(CK.trocoPara).replace(',', '.'));
        if (!v) return P('Informe com quanto vai pagar, ou marque que não precisa de troco.', '#ckTroco');
        if (v < totais().total) return P('O valor em mãos precisa ser maior que o total (' + brl(totais().total) + ').', '#ckTroco');
      }
    }
    if (tudo && window.ExtrasPP) { const ex = ExtrasPP.erroConfirmar(podePedir()); if (ex !== undefined) return ex ? P(ex, '.ex-quando') : null; } // agendamento (extras.js)
    if (tudo && !podePedir()) return P('Estamos fechados agora. ' + statusAgora().texto + '.');
    return null;
  }
  function mostraProblema(pr) {
    const e = $('#ckErro');
    if (e) { e.textContent = pr.msg; if (anima) e.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 320 }); }
    const alvo = pr.alvo && $(pr.alvo, $('#gavCorpo'));
    if (!alvo) return;
    alvo.scrollIntoView({ block: 'center', behavior: REDUZ ? 'auto' : 'smooth' });
    const f = /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(alvo.tagName) ? alvo : $('input, select, button', alvo);
    if (f && !f.disabled) f.focus({ preventScroll: true });
  }
  function htmlStepper(nomes, atual, attr) {
    return '<div class="st-barras">' + nomes.map((n, i) => (i < atual ? '<button type="button" class="feito" data-' + attr + '="' + i + '" aria-label="Voltar para ' + esc(n) + '"></button>' : '<span class="' + (i === atual ? 'atual' : '') + '"></span>')).join('') + '</div>' +
      '<div class="st-info"><b>Passo ' + (atual + 1) + ' de ' + nomes.length + '</b><span class="st-nome">· ' + esc(nomes[atual]) + '</span>' + (nomes[atual + 1] ? '<span class="st-prox">Depois: ' + esc(nomes[atual + 1]) + '</span>' : '') + '</div>';
  }
  // foco e rolagem sobrevivem quando a mesma tela é redesenhada (escolher pagamento, pôr uma bebida...)
  function seletorFoco(raiz) {
    const a = document.activeElement;
    if (!a || !raiz.contains(a)) return null;
    if (a.id) return '#' + a.id;
    for (const k of ['data-modo-ck', 'data-pag', 'data-sug', 'data-sug-mais', 'data-sug-menos', 'data-mais', 'data-menos', 'data-editar', 'data-end-salvo', 'data-ck']) if (a.hasAttribute(k)) return '[' + k + '="' + CSS.escape(a.getAttribute(k)) + '"]';
    return null;
  }
  const ICO_ZAP = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9.1 7.9c.2-.4.4-.4.7-.4h.5c.2 0 .3 0 .5.4l.7 1.6c.1.2 0 .4-.1.5l-.4.6c-.1.1-.2.3 0 .5.4.8 1.4 1.7 2.2 2.1.2.1.4.1.5-.1l.6-.7c.2-.2.3-.2.5-.1l1.5.8c.2.1.3.2.3.4 0 .4-.2 1.2-.9 1.6-.6.3-1.5.5-3.3-.3-2-.9-3.3-3-3.6-3.4-.3-.5-.8-1.4-.8-2.2 0-.7.3-1 .6-1.3z" fill="currentColor"/></svg>';
  const ICO_DENOVO = '<svg class="denovo-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15m0 5v-5h5"/></svg>';
  const ICO_PRESENTE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-1.5-3-5-3.5-5-1.2C7 8 9.5 8 12 8zm0 0c1.5-3 5-3.5 5-1.2C17 8 14.5 8 12 8z"/></svg>';
  function renderGaveta(dir, abrindo) {
    const vazio = !CART.length && !CK.enviado;
    if (vazio) CK.passo = 0;
    if (CK.passo > ULTIMO) CK.passo = ULTIMO;
    const p = PASSOS[CK.passo];
    $('#gavPassos').innerHTML = CK.enviado || vazio ? '' : htmlStepper(PASSOS.map((x) => NOME_CK[x]), CK.passo, 'ckir');
    $('#gavTitulo').textContent = CK.enviado ? (MESA ? 'Pedido enviado' : 'Quase lá') : vazio ? 'Seu pedido' : NOME_CK[p];
    const corpo = $('#gavCorpo');
    const mesma = !dir && !abrindo;
    const y = corpo.scrollTop, focoSel = mesma ? seletorFoco(corpo) : null;
    const rolagens = mesma ? $$('.sug-linha', corpo).map((x) => x.scrollLeft) : [];
    const ind0 = mesma && $('.seg-ind', corpo) ? $('.seg-ind', corpo).getBoundingClientRect() : null;
    const T = totais();
    corpo.className = 'gav-corpo' + (anima && dir > 0 ? ' entra-dir' : anima && dir < 0 ? ' entra-esq' : '');
    corpo.innerHTML = CK.enviado ? htmlEnviado() : vazio ? htmlVazio() : p === 'pedido' ? htmlPedido(T) : p === 'dados' ? htmlDados(T) : htmlConfirmar(T);
    $$('.sug-linha', corpo).forEach((x, i) => { if (rolagens[i]) x.scrollLeft = rolagens[i]; });
    corpo.scrollTop = mesma ? y : 0;
    if (focoSel) { const n = $(focoSel, corpo); if (n) n.focus({ preventScroll: true }); }
    // a escolha entrega/retirada desliza do lugar de antes (a tela foi redesenhada)
    const ind1 = $('.seg-ind', corpo);
    if (ind0 && ind1 && anima) { const dx = ind0.left - ind1.getBoundingClientRect().left; if (Math.abs(dx) > 1) ind1.animate([{ translate: dx + 'px 0' }, { translate: '0 0' }], { duration: msMov(460), easing: movAtual().mola }); }
    let rod = '';
    if (CK.enviado && MESA) rod = '<div class="botoes"><button class="btn btn-ghost" type="button" data-ck="mesa-conta">Minha conta</button><button class="btn" type="button" data-ck="novo">Pedir mais</button></div>';
    else if (CK.enviado) rod = '<div class="botoes"><button class="btn btn-ghost" type="button" data-ck="novo">Já enviei · fazer outro pedido</button></div>';
    else if (vazio) rod = '<div class="botoes"><button class="btn" type="button" data-ck="cardapio">Ver o cardápio <span class="seta" aria-hidden="true">→</span></button></div>';
    else {
      const ultimo = CK.passo === ULTIMO, pr = ultimo ? problemaCK('tudo') : null;
      rod = '<div class="linha-total"><span>' + (T.desconto ? '<s style="color:var(--texto-2)">' + brl(T.sub + T.taxa) + '</s> ' : '') + 'Total' + (CK.modo === 'entrega' && CK.taxa == null ? ' sem entrega' : '') + '</span><b class="num" id="ckTotal">' + brl(T.total) + '</b></div><div class="erro-msg" id="ckErro" aria-live="polite"></div>';
      if (ultimo) rod += (MESA ? '<button class="btn btn-verde btn-zap" type="button" data-ck="mesa-enviar"' + (pr ? ' aria-disabled="true"' : '') + '>Enviar para a cozinha</button>' : BALCAO ? '<button class="btn btn-verde btn-zap" type="button" data-ck="lancar">Lançar no painel</button>' : '<a class="btn btn-verde btn-zap" id="btnZap" href="' + esc(linkZap(T)) + '" target="_blank" rel="noopener"' + (pr ? ' aria-disabled="true"' : '') + '>' + ICO_ZAP + 'Concluir no WhatsApp</a>') +
        '<button class="link-acao voltar-ck" type="button" data-ck="voltar">Voltar e mudar algo</button>';
      else rod += '<div class="botoes">' + (CK.passo > 0 ? '<button class="btn btn-ghost" type="button" data-ck="voltar">Voltar</button>' : '<button class="btn btn-ghost" type="button" data-ck="fechar">Pedir mais</button>') +
        '<button class="btn" type="button" data-ck="avancar">' + (CK.passo === 0 ? 'Continuar' : 'Revisar pedido') + ' <span class="seta" aria-hidden="true">→</span></button></div>';
      // fechado é mostrado com calma no corpo; outros problemas (item que esgotou agora) ficam aqui
      if (pr && (podePedir() || MESA || (window.ExtrasPP && ExtrasPP.podeAgendarFechado()))) setTimeout(() => { const e = $('#ckErro'); if (e) e.textContent = pr.msg; }, 0);
    }
    $('#gavRodape').innerHTML = rod;
    // o total conta até o valor novo (pôs uma bebida, a taxa chegou)
    const tEl = $('#ckTotal');
    if (tEl && mesma && EF && anima && CK.totalVisto != null && Math.abs(CK.totalVisto - T.total) > 0.004) EF.conta(tEl, CK.totalVisto, T.total, { fmt: brl, dur: msMov(450) });
    CK.totalVisto = vazio || CK.enviado ? null : T.total;
  }
  function imgLinha(l) {
    if (l.tipo === 'item') { const it = item(l.itemId); return '<span class="ic">' + (it ? icoItem(it) : '') + '</span>'; }
    const ln = lanche(l.lancheId);
    return ln && temFotoCartao(ln.foto) && !(l.tira || []).length && !(l.adicionais || []).length ? '<img src="' + esc(ln.foto) + '" alt="" style="object-fit:cover;border-radius:12px">' : imgCamadas(camadasLinha(l));
  }
  function htmlLinhaCarrinho(l) {
    const det = detalheLinha(l);
    return '<div class="linha-item" data-linha="' + l.uid + '">' + imgLinha(l) + '<div><div class="n">' + esc(nomeLinha(l)) + '</div>' + (det || l.obs ? '<div class="d">' + esc(det) + (l.obs ? (det ? '<br>' : '') + 'Obs.: ' + esc(l.obs) : '') + '</div>' : '') +
      (l.tipo !== 'item' ? '<button class="link-acao" type="button" data-editar="' + l.uid + '">Editar</button>' : '') + '</div>' +
      '<div class="dir"><span class="p num">' + brl(precoLinha(l) * l.qtd) + '</span><span class="qtd-ctrl"><button type="button" data-menos="' + l.uid + '" aria-label="' + (l.qtd > 1 ? 'Diminuir ' : 'Tirar ') + esc(nomeLinha(l)) + '">−</button><span class="num">' + l.qtd + '</span><button type="button" data-mais="' + l.uid + '" aria-label="Mais um ' + esc(nomeLinha(l)) + '">+</button></span></div></div>';
  }
  // passo 1: itens + sugestões opcionais (um toque para pôr, nada obrigatório)
  function htmlPedido(T) {
    let h = CK.aviso ? '<div class="aviso-calmo" role="status"><b>Seu pedido está de volta</b>' + esc(CK.aviso) + '</div>' : '';
    h += CART.map((l) => { const ind = indisponivel(l); return (ind ? '<div class="linha-esg" role="alert"><b>' + esc(nomeLinha(l)) + '</b>: ' + esc(ind) + '. Ajuste ou remova para continuar.</div>' : '') + htmlLinhaCarrinho(l); }).join('');
    T.aplic.forEach((a) => { h += '<div class="promo-aplicada">' + ICO_PRESENTE + esc(a.nome) + (a.brinde ? ' · ' + esc((item(a.brinde) || {}).nome) + ' grátis' : '') + '<b class="num">' + (a.tipo === 'frete_gratis' ? 'frete grátis' : a.brinde ? 'brinde' : '−' + brl(a.valor)) + '</b></div>'; });
    if (T.dica) h += '<div class="barra-promo"><p>' + esc(T.dica.texto) + '</p><div class="trilho"><div class="enche" style="width:' + Math.round(T.dica.pct * 100) + '%"></div></div></div>';
    h += '<button class="btn btn-ghost" type="button" data-ck="outro">+ Escolher mais um lanche</button>';
    h += htmlSugestoes();
    if (promosValor().some((p) => p.quando && p.quando.cupom) || (window.ExtrasPP && !BALCAO && ExtrasPP.aceitaCupom())) h += '<label class="campo-rot">Tem cupom?<input class="campo" id="ckCupom" value="' + esc(CK.cupom) + '" placeholder="Digite o código" autocomplete="off">' + (window.ExtrasPP ? ExtrasPP.notaCupom() : '') + '</label>';
    return h;
  }
  function htmlSugestoes() {
    let h = '';
    [['acompanhamento', 'Que tal uma porção?'], ['bebida', 'E pra beber?']].forEach(([tipo, tit]) => {
      const its0 = lista('itens').filter((a) => a.tipo === tipo && ativo(a) && a.preco != null);
      const its = window.ExtrasPP && !BALCAO ? ExtrasPP.ordena(its0) : its0; // destaques e mais pedidos primeiro (Marketing)
      if (!its.length) return;
      h += '<div class="sug" role="group" aria-label="' + tit + '"><div class="sug-cab"><b>' + tit + '</b><small>um toque e vai junto</small></div><div class="sug-linha">' + its.map(htmlSug).join('') + '</div></div>';
    });
    return h;
  }
  function htmlSug(a) {
    const q = qtdItem(a.id), esg = !disp(a);
    return '<div class="sug-card' + (q ? ' tem' : '') + (esg ? ' esg' : '') + (a._top ? ' ex-top-wrap' : '') + '">' + (a._top ? '<span class="ex-top">mais pedido junto</span>' : '') + '<button type="button" class="sug-face" data-sug="' + esc(a.id) + '"' + (esg ? ' disabled' : '') + ' aria-label="' + (esg ? esc(a.nome) + ', esgotado hoje' : (q ? 'Mais um ' : 'Pôr ') + esc(a.nome) + ' no pedido, ' + brl(a.preco)) + '">' +
      '<span class="ic" aria-hidden="true">' + icoItem(a) + '</span><span class="n">' + esc(a.nome) + '</span><span class="p num">' + (esg ? 'esgotado hoje' : brl(a.preco)) + '</span><span class="mais" aria-hidden="true">+</span></button>' +
      (q ? '<span class="qtd-ctrl"><button type="button" data-sug-menos="' + esc(a.id) + '" aria-label="Tirar um ' + esc(a.nome) + '">−</button><span class="num">' + q + '</span><button type="button" data-sug-mais="' + esc(a.id) + '" aria-label="Mais um ' + esc(a.nome) + '">+</button></span>' : '') + '</div>';
  }
  const PAGS = [
    ['pix', 'Pix', 'a chave vai no WhatsApp', '<path d="M12 2.8 21.2 12 12 21.2 2.8 12z"/><path d="M8.2 8.2 12 12l3.8-3.8M8.2 15.8 12 12l3.8 3.8"/>'],
    ['credito', 'Crédito', 'maquininha na entrega ou no balcão', '<rect x="3" y="6" width="18" height="13" rx="2.2"/><path d="M3 10.5h18M7 15h3.5"/>'],
    ['debito', 'Débito', 'maquininha na entrega ou no balcão', '<rect x="3" y="6" width="18" height="13" rx="2.2"/><path d="M3 10.5h18M14 15h3"/>'],
    ['dinheiro', 'Dinheiro', 'a gente leva o troco', '<rect x="2.5" y="6.5" width="19" height="11" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v.01M18 14.5v.01"/>']
  ];
  // "Pagar agora" (Pix ou cartão pelo site, na conta Mercado Pago da loja: pagar.js) quando a loja ligou
  const pagsCK = () => (window.PagarPP && PagarPP.ativo && !BALCAO && !MESA ? [PagarPP.forma().concat(PAGS[0][3])] : []).concat(PAGS);
  // passo 2: entrega ou retirada, quem recebe, endereço com a taxa e pagamento, numa tela só
  function htmlDados(T) {
    const c = D.config;
    let h = '<div class="ck-bloco"><div class="ck-tit">Como você quer receber?</div>' +
      '<div class="seg" role="radiogroup" aria-label="Entrega ou retirada" data-v="' + (CK.modo || '') + '"><span class="seg-ind" aria-hidden="true"></span>' +
      '<button type="button" role="radio" aria-checked="' + (CK.modo === 'entrega') + '" data-modo-ck="entrega">Entrega<small>' + esc(c.tempoEntrega || '') + '</small></button>' +
      '<button type="button" role="radio" aria-checked="' + (CK.modo === 'retirada') + '" data-modo-ck="retirada">Retirada<small>' + esc(c.tempoRetirada || '') + ' · sem taxa</small></button></div>' +
      '<div class="form-grid"><label class="campo-rot">Seu nome<input class="campo" id="ckNome" value="' + esc(CK.nome) + '" autocomplete="name"></label><label class="campo-rot">WhatsApp com DDD<input class="campo num" id="ckFone" value="' + esc(CK.fone) + '" inputmode="tel" autocomplete="tel" placeholder="(11) 9 0000-0000">' + (window.ExtrasPP && !BALCAO ? ExtrasPP.notaCarrinho() : '') + '</label></div>';
    if (!BALCAO && window.ContaPP && ContaPP.ativa && !contaAtual()) h += '<button type="button" class="entrar-dica" data-ck="entrar"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="flex:none"><circle cx="12" cy="8.2" r="3.8"/><path d="M4.5 20.2c1-4 4-6.2 7.5-6.2s6.5 2.2 7.5 6.2"/></svg><span>Já pediu antes? <b>Entre</b> e use seus endereços salvos</span></button>';
    if (CK.modo === 'retirada') h += '<div class="info-box"><b>Retire em:</b>' + esc(c.endereco || 'no endereço da loja (mandamos no WhatsApp)') + '<span>Pronto em ' + esc(c.tempoRetirada || '') + '.</span></div>';
    if (CK.modo === 'entrega') h += htmlEndereco();
    h += '</div><div class="ck-bloco"><div class="ck-tit">Pagamento <small>na entrega ou na retirada</small></div><div class="pag-ops" role="radiogroup" aria-label="Forma de pagamento">' +
      pagsCK().map(([id, n, s, ico]) => '<button type="button" class="op" role="radio" data-pag="' + id + '" aria-checked="' + (CK.pag === id) + '"><span class="pag-ico" aria-hidden="true"><svg viewBox="0 0 24 24">' + ico + '</svg></span><span class="nome">' + n + '</span><span class="sub">' + s + '</span><span class="bolinha"></span></button>').join('') + '</div>';
    if (CK.pag === 'dinheiro') {
      const v = parseFloat(String(CK.trocoPara).replace(',', '.'));
      h += '<div class="troco"><label class="campo-rot">Vou pagar com (R$)<input class="campo num" id="ckTroco" inputmode="decimal" value="' + esc(CK.trocoPara) + '" placeholder="Ex.: 100"' + (CK.semTroco ? ' disabled' : '') + '></label>' +
        (!CK.semTroco && v >= T.total && T.total > 0 ? '<div class="info-box okk">Levamos <b>' + brl(v - T.total) + '</b> de troco.</div>' : '') +
        '<label class="check-sn"><input type="checkbox" id="ckSemTroco"' + (CK.semTroco ? ' checked' : '') + '> Não preciso de troco</label></div>';
    }
    return h + '</div>';
  }
  function htmlEndereco() {
    let h = htmlEnderecosSalvos();
    h += '<div class="cep-linha"><label class="campo-rot">CEP da entrega<input class="campo num" id="ckCep" value="' + esc(CK.cep) + '" inputmode="numeric" maxlength="9" autocomplete="postal-code" placeholder="00000-000"></label>' + (CK.buscandoCep ? '<span class="cep-status" aria-live="polite">Buscando endereço…</span>' : '') + '</div>';
    if (CK.cepErro) h += '<div class="info-box alerta">' + esc(CK.cepErro) + '</div>';
    if (CK.endManual) h += '<div class="form-grid"><label class="campo-rot full">Rua<input class="campo" id="ckRua" value="' + esc(CK.rua) + '" autocomplete="address-line1"></label><label class="campo-rot full">Bairro<input class="campo" id="ckBairro" value="' + esc(CK.bairro) + '"></label></div><button class="link-acao" type="button" data-ck="porcep">Buscar pelo CEP</button>';
    else if (CK.rua) h += '<div class="end-achado"><div><b>' + esc(CK.rua) + '</b><span>' + esc([CK.bairro, CK.cidade].filter(Boolean).join(' · ')) + '</span></div><button class="link-acao" type="button" data-ck="manual">Corrigir</button></div>';
    else if (!CK.buscandoCep) h += '<button class="link-acao" type="button" data-ck="manual">Não sei o CEP · preencher o endereço à mão</button>';
    if (CK.rua || CK.endManual) {
      h += '<div class="num-linha"><label class="campo-rot">Número<input class="campo num" id="ckNumero" value="' + esc(CK.numero) + '" inputmode="numeric" autocomplete="off"' + (CK.semNumero ? ' disabled placeholder="s/n"' : '') + '></label><label class="check-sn"><input type="checkbox" id="ckSemNum"' + (CK.semNumero ? ' checked' : '') + '> Sem número</label></div>' +
        '<div class="form-grid"><label class="campo-rot full"><span>Complemento <small>(opcional)</small></span><input class="campo" id="ckCompl" value="' + esc(CK.compl) + '" placeholder="Apto, bloco, casa dos fundos…"></label><label class="campo-rot full"><span>Ponto de referência <small>(opcional)</small></span><input class="campo" id="ckRef" value="' + esc(CK.ref) + '"></label></div>';
    }
    if (CK.viaBairro) {
      const bs = bairrosEntrega();
      h += bs.length ? '<div class="info-box alerta">Não conseguimos medir a distância automaticamente. Escolha a região mais próxima:</div><label class="campo-rot">Região de entrega<select class="campo" id="ckBairroSel"><option value="">Escolha…</option>' + bs.map(([b, i]) => '<option value="' + i + '"' + (String(CK.bairroSel) === String(i) ? ' selected' : '') + '>' + esc(b.nome) + ' · ' + b.km + ' km</option>').join('') + '</select></label>'
        : '<div class="info-box alerta">Não conseguimos medir a distância até esse endereço agora. Tente de novo, escolha retirada ou fale com a gente no WhatsApp.</div><button class="btn btn-verde" type="button" data-ck="calcular">Tentar de novo</button>';
    } else if (CK.rua || CK.endManual) h += '<button class="btn btn-verde" type="button" data-ck="calcular"' + (CK.calculando ? ' disabled' : '') + '>' + (CK.calculando ? 'Calculando distância…' : CK.taxa != null ? 'Recalcular taxa' : 'Calcular taxa de entrega') + '</button>';
    if (CK.fora) h += '<div class="info-box alerta"><b>Fora da área de entrega</b>Entregamos até ' + maxKm() + ' km' + (CK.km != null ? '; seu endereço fica a ' + CK.km.toFixed(1).replace('.', ',') + ' km' : '') + '. Você pode escolher retirada.</div>';
    else if (CK.taxa != null) h += '<div class="info-box okk" role="status"><b>Entregamos aí!</b>' + (CK.km != null ? CK.km.toFixed(1).replace('.', ',') + ' km de rota · ' : '') + 'taxa ' + brl(CK.taxa) + '</div>';
    if (CK.geo && !CK.viaBairro && (CK.taxa != null || CK.fora) && window.LocalPP) h += htmlLocalMapa();
    if (CK.calcErro) h += '<div class="info-box alerta">' + esc(CK.calcErro) + '</div>';
    return h;
  }
  // regiões de entrega para quando a distância não dá para medir. As de exemplo do cardápio modelo ("Bairro exemplo A
  // (ajuste na gestão)") só aparecem com a loja em modo teste.
  const bairrosEntrega = () => ((D.entrega && D.entrega.bairros) || []).map((b, i) => [b, i]).filter(([b]) => b && (D.config.modoTeste || !/exemplo/i.test(b.nome || '')));
  const PINO_SVG = '<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M12 29S2 17.7 2 10a10 10 0 0 1 20 0c0 7.7-10 19-10 19z"/><circle cx="12" cy="10" r="3.6" fill="#fff"/></svg>';
  const geoBom = () => ['exato', 'interpolado', 'confirmado'].includes(CK.geoPrec);
  function htmlLocalMapa() {
    const bom = geoBom();
    const txt = CK.geoPrec === 'confirmado' ? 'Local confirmado por você no mapa' : bom ? (CK.geoSalvo ? 'Local do seu endereço salvo' : 'Achamos o seu número no mapa') : 'Não achamos o número exato no mapa';
    return '<div class="ck-local ' + (bom ? 'ok' : 'aprox') + '"><span class="ck-local-ico">' + PINO_SVG + '</span><span class="ck-local-txt"><b>' + txt + '</b>' + (bom ? '' : '<small>Confira o pino: ele ajuda o entregador a chegar e deixa a taxa certa.</small>') + '</span>' +
      '<button type="button" class="' + (bom ? 'link-acao' : 'btn btn-verde ck-local-btn') + '" data-ck="mapa">' + (bom ? 'Ver no mapa' : 'Ajustar no mapa') + '</button></div>';
  }
  async function ajustarNoMapa() {
    if (!window.LocalPP || !CK.geo) return;
    const r = await LocalPP.escolher({ inicio: CK.geo, loja: CK.lojaGeo, titulo: [CK.rua, CK.semNumero ? 's/n' : CK.numero].filter(Boolean).join(', '), sub: [CK.bairro, (CK.cidade || '').split('/')[0]].filter(Boolean).join(' · '), aproximado: !geoBom() });
    if (!r) return;
    const mudou = Math.abs(r.lat - CK.geo.lat) > 1e-5 || Math.abs(r.lng - CK.geo.lng) > 1e-5;
    CK.geo = { lat: r.lat, lng: r.lng }; CK.geoPrec = 'confirmado'; CK.geoSalvo = false;
    if (mudou) {
      CK.calculando = true; renderGaveta();
      try { const a = CK.lojaGeo || await coordLoja(); const km = await kmRota(a, CK.geo); const tx = taxaPara(km); Object.assign(CK, { km, taxa: tx, fora: tx == null, lojaGeo: a }); } catch (er) { /* fica a taxa de antes */ }
      CK.calculando = false;
    }
    salvaCliente(); renderGaveta();
    toast(mudou ? 'Local da entrega ajustado' + (CK.taxa != null ? ' · taxa ' + brl(CK.taxa) : '') : 'Local da entrega confirmado');
  }
  const NOME_PAG = { pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', dinheiro: 'Dinheiro', online: 'Pagar agora pelo site (Pix ou cartão), logo depois de enviar' };
  // passo 3: tudo numa olhada, observação e o que acontece depois (sem alarme: é só conferir e mandar)
  // mesa: o resumo da rodada, o apelido e a observação (o pedido vai direto para a cozinha)
  function htmlConfirmarMesa(T) {
    let h = '<div class="info-box conf-bloco"><div class="cab"><span>Itens</span><button class="link-acao" type="button" data-ckir="0">Alterar</button></div><div class="resumo-linhas">' + CART.map((l) => { const det = detalheLinha(l); return '<div><span>' + l.qtd + 'x ' + esc(nomeLinha(l)) + (det ? '<small>' + esc(det) + '</small>' : '') + (l.obs ? '<small>Obs.: ' + esc(l.obs) + '</small>' : '') + '</span><span class="num">' + brl(precoLinha(l) * l.qtd) + '</span></div>'; }).join('') + '</div></div>';
    h += '<div class="resumo-linhas"><div style="font-weight:800;font-size:18px"><span>Total deste pedido</span><span class="num">' + brl(T.total) + '</span></div></div>';
    return '<div class="conf">' + h + MESA.htmlEnvio({ apelido: CK.apelido, obs: CK.obsGeral }) + '</div>';
  }
  function htmlConfirmar(T) {
    if (MESA) return htmlConfirmarMesa(T);
    const c = D.config, aberto = podePedir() || !!(window.ExtrasPP && !BALCAO && ExtrasPP.podeAgendarFechado()); // fechado, mas dá para agendar
    const primeiro = String(CK.nome || '').trim().split(/\s+/)[0];
    let h = BALCAO ? '<div class="info-box"><b>Lançamento da equipe</b>Confira o resumo e toque em <b>Lançar no painel</b>: o pedido entra direto na cozinha.</div>'
      : '<div class="conf-ola"><span class="saco">' + SACO_SVG + '</span><div><b>Tudo certo' + (primeiro ? ', ' + esc(primeiro) : '') + '!</b><span>Confira e mande pelo WhatsApp: a gente confirma por lá.</span></div></div>';
    h += '<div class="info-box conf-bloco"><div class="cab"><span>Itens</span><button class="link-acao" type="button" data-ckir="0">Alterar</button></div><div class="resumo-linhas">' + CART.map((l) => { const det = detalheLinha(l); return '<div><span>' + l.qtd + 'x ' + esc(nomeLinha(l)) + (det ? '<small>' + esc(det) + '</small>' : '') + (l.obs ? '<small>Obs.: ' + esc(l.obs) + '</small>' : '') + '</span><span class="num">' + brl(precoLinha(l) * l.qtd) + '</span></div>'; }).join('') + '</div></div>';
    const end = CK.modo === 'entrega'
      ? esc([CK.rua + ', ' + (CK.semNumero ? 's/n' : CK.numero), CK.compl, CK.bairro].filter(Boolean).join(' · ')) + (CK.ref ? '<br><small style="color:var(--texto-2)">Ref.: ' + esc(CK.ref) + '</small>' : '')
      : 'Em ' + esc(c.endereco || 'nossa loja') + ' · pronto em ' + esc(c.tempoRetirada || '');
    h += '<div class="info-box conf-bloco"><div class="cab"><span>' + (CK.modo === 'entrega' ? 'Entrega · ' + esc(c.tempoEntrega || '') : 'Retirada') + '</span><button class="link-acao" type="button" data-ckir="1">Alterar</button></div><p>' + end + '<br>' + esc(CK.nome) + (CK.fone ? ' · ' + esc(CK.fone) : '') + '</p></div>';
    const v = parseFloat(String(CK.trocoPara).replace(',', '.'));
    h += '<div class="info-box conf-bloco"><div class="cab"><span>Pagamento</span><button class="link-acao" type="button" data-ckir="1">Alterar</button></div><p>' + esc(NOME_PAG[CK.pag] || '') + (CK.pag === 'dinheiro' ? (CK.semTroco ? ' · sem troco' : v ? ' · troco para ' + brl(v) + ' (levamos ' + brl(v - T.total) + ')' : '') : '') + '</p></div>';
    h += '<div class="resumo-linhas"><div><span>Subtotal</span><span class="num">' + brl(T.sub) + '</span></div>' + T.aplic.map((a) => '<div class="desc"><span>' + esc(a.nome) + '</span><span class="num">' + (a.brinde ? 'brinde' : a.tipo === 'frete_gratis' ? 'frete grátis' : '−' + brl(a.valor)) + '</span></div>').join('') + (CK.modo === 'entrega' ? '<div><span>Entrega</span><span class="num">' + (T.freteGratis ? 'grátis' : brl(T.taxa)) + '</span></div>' : '') + '<div style="font-weight:800;font-size:18px"><span>Total</span><span class="num">' + brl(T.total) + '</span></div></div>';
    if (window.ExtrasPP && !BALCAO) h += ExtrasPP.htmlCheckout(T); // quando (agora ou agendado) e saldo de fidelidade
    h += '<label class="campo-rot">Observação para a loja <small>(opcional)</small><textarea id="ckObsGeral" maxlength="300" placeholder="Ex.: interfone quebrado, chamar no portão">' + esc(CK.obsGeral) + '</textarea></label>';
    if (!aberto) h += '<div class="conf-fechado" role="status"><b>Estamos fechados agora</b>' + esc(statusAgora().texto) + '. Seu pedido fica guardado aqui: é só voltar quando abrirmos.</div>';
    else if (!BALCAO) h += '<ol class="conf-passos"><li><i>1</i><span>Toque em <b>Concluir no WhatsApp</b>: a conversa abre com o pedido escrito.</span></li><li><i>2</i><span>Toque em <b>enviar</b> por lá. A gente responde confirmando o pedido.</span></li>' + (window.PedidosPP && PedidosPP.servidor ? '<li><i>3</i><span>Acompanhe o preparo por aqui, ao vivo.</span></li>' : '') + '</ol>';
    return '<div class="conf">' + h + '</div>';
  }
  const SACO_SVG = '<svg viewBox="0 0 120 120" aria-hidden="true"><ellipse cx="60" cy="110" rx="40" ry="6" fill="#3C220E" opacity=".14"/><path d="M26 36h68l-6 70H32z" fill="#C9A57A"/><path d="M26 36h68l-1 10H27z" fill="#B48E62"/><path d="M44 36c0-14 32-14 32 0" fill="none" stroke="#8A6A45" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="72" r="16" fill="var(--destaque)"/><path d="M52 72l6 6 10-12" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const SACO_VAZIO_SVG = '<svg viewBox="0 0 120 120" aria-hidden="true"><ellipse cx="60" cy="110" rx="40" ry="6" fill="#3C220E" opacity=".12"/><path d="M26 36h68l-6 70H32z" fill="#D9BC95"/><path d="M26 36h68l-1 10H27z" fill="#C4A276"/><path d="M44 36c0-14 32-14 32 0" fill="none" stroke="#9C7C55" stroke-width="5" stroke-linecap="round"/><path d="M48 76q12 9 24 0" fill="none" stroke="#9C7C55" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="64" r="3.4" fill="#9C7C55"/><circle cx="70" cy="64" r="3.4" fill="#9C7C55"/></svg>';
  // pedido vazio: convite para o cardápio e, se houver, o último pedido para repetir com um toque
  function htmlVazio() {
    const u = ultimoPedido();
    return '<div class="vazio-pedido"><div class="saco">' + SACO_VAZIO_SVG + '</div><h3 style="font-size:22px">Seu pedido está vazio</h3><p>' + (u ? 'Repita o último com um toque (com o preço de hoje) ou escolha algo novo no cardápio.' : 'Escolha um lanche no cardápio.') + '</p></div>' + (u ? htmlDenovo(u) : '');
  }
  function htmlDenovo(u) {
    const i1 = u.itens.find((i) => i && i.lancheId && lanche(i.lancheId));
    const arte = i1 ? imgCamadas(camadasDoLanche(D, lanche(i1.lancheId), { tira: i1.tira, adicionais: i1.adicionais, ponto: i1.ponto })) : '<span></span>';
    const resumo = u.itens.filter(Boolean).map((i) => (i.qtd > 1 ? i.qtd + 'x ' : '') + (i.nome || '')).join(' · ');
    const dias = Math.floor((Date.now() - (u.em || 0)) / 864e5);
    return '<div class="denovo">' + arte + '<div class="t"><b>Seu último pedido</b><small>' + esc(resumo) + '</small><small>' + (dias <= 0 ? 'hoje' : dias === 1 ? 'ontem' : 'há ' + dias + ' dias') + '</small></div><button class="btn btn-verde" type="button" data-ck="denovo">' + ICO_DENOVO + 'Pedir de novo</button></div>';
  }
  function htmlEnviado() {
    const it = CK.enviado;
    if (MESA) return MESA.htmlEnviado(it.codigo);
    return '<div class="enviado"><div class="saco">' + SACO_SVG + '</div><h3 style="font-size:26px">Agora é só enviar no WhatsApp</h3>' +
      '<div class="enviado-info" role="status"><b>Pedido ' + esc(it.codigo) + ' pronto para enviar</b>Abrimos o WhatsApp com o pedido escrito. Toque em <b>enviar</b> por lá e a gente confirma rapidinho.</div>' +
      '<a class="btn btn-verde btn-lg" href="' + esc(linkZap(totais(), it.codigo, it.token)) + '" target="_blank" rel="noopener">Abrir o WhatsApp de novo</a>' +
      (it.token ? '<a class="btn ' + (CK.pag === 'online' ? 'btn-verde' : 'btn-ghost') + '" href="#acompanhar/' + esc(it.token) + '">' + (CK.pag === 'online' ? 'Pagar agora (Pix ou cartão)' : 'Acompanhar meu pedido') + '</a>' : '') +
      '<p style="font-size:14px;color:var(--texto-2)">Não abriu? Copie o pedido e mande para <b>' + esc(foneFmt(D.config.whatsapp)) + '</b>.</p><button class="btn btn-ghost" type="button" data-ck="copiar">Copiar pedido</button><textarea id="msgCopia" readonly hidden style="min-height:120px;font-size:12px">' + esc(it.msg) + '</textarea>' +
      (it.token && window.ContaPP && ContaPP.ativa ? (contaAtual() ? '<p class="conta-salvo">Pedido guardado na sua conta: da próxima vez, é só tocar em <b>Pedir de novo</b>.</p>' : '<button type="button" class="conta-convite" data-ck="entrar"><b>Guarde este pedido na sua conta</b><span>Da próxima vez é só tocar em "Pedir de novo". Sem senha: entre com o celular ou o Google.</span></button>') : '') +
      (LOGOS.v ? '<img class="logo-v" src="' + LOGOS.v + '" alt="' + esc(nomeLoja()) + '">' : '') + '</div>';
  }
  const maxKm = () => Math.max(0, ...((D.entrega && D.entrega.faixas) || []).map((f) => f.ateKm));
  function taxaPara(km) {
    const f = ((D.entrega && D.entrega.faixas) || []).slice().sort((a, b) => a.ateKm - b.ateKm).find((x) => km <= x.ateKm);
    return f ? f.taxa : null;
  }
  const codigoPedido = () => '#' + Date.now().toString(36).slice(-5).toUpperCase();
  const linkAcompanhamento = (token) => location.origin + location.pathname + '#acompanhar/' + token;
  // o pedido como o servidor guarda (o mesmo que vai escrito na mensagem do WhatsApp)
  function itemParaServidor(l) {
    const valor = Math.round(precoLinha(l) * l.qtd * 100) / 100;
    if (l.tipo === 'item') return { qtd: l.qtd, tipo: 'item', nome: nomeLinha(l), valor, itemId: l.itemId };
    const base = { qtd: l.qtd, tipo: l.tipo, nome: nomeLinha(l), detalhe: detalheLinha(l), obs: l.obs || '', valor, lancheId: l.lancheId, tira: (l.tira || []).slice(), adicionais: (l.adicionais || []).map((a) => ({ id: a.id, qtd: a.qtd })), ponto: l.ponto || '' };
    if (l.tipo === 'combo') Object.assign(base, { comboId: l.comboId, acompanhamentoId: l.acompanhamentoId, bebidaId: l.bebidaId });
    return base;
  }
  function pedidoParaServidor(T, codigo, token, canal) {
    const troco = parseFloat(String(CK.trocoPara).replace(',', '.'));
    return {
      token, codigo, canal: canal || 'site', modo: CK.modo,
      cliente: { nome: CK.nome.trim(), fone: CK.fone.trim() },
      endereco: CK.modo === 'entrega' ? { cep: CK.cep, rua: CK.rua, numero: CK.semNumero ? 's/n' : CK.numero, compl: CK.compl, bairro: CK.bairro, cidade: CK.cidade, ref: CK.ref } : null,
      km: CK.modo === 'entrega' ? CK.km : null,
      geo: CK.modo === 'entrega' && !CK.viaBairro && CK.geo ? { lat: CK.geo.lat, lng: CK.geo.lng } : null,
      geoPrec: CK.modo === 'entrega' && !CK.viaBairro && CK.geo ? CK.geoPrec || 'aproximado' : null,
      lojaGeo: CK.lojaGeo ? { lat: CK.lojaGeo.lat, lng: CK.lojaGeo.lng } : null,
      itens: CART.map(itemParaServidor),
      promocoes: (T.aplic || []).map((a) => ({ nome: a.nome, valor: a.valor || 0, brinde: a.brinde ? (item(a.brinde) || {}).nome || '' : '', tipo: a.tipo || '' })),
      subtotal: Math.round(T.sub * 100) / 100, desconto: Math.round((T.desconto || 0) * 100) / 100, taxa: CK.modo === 'entrega' ? T.taxa : 0, freteGratis: !!T.freteGratis, total: Math.round(T.total * 100) / 100,
      pagamento: { forma: CK.pag, trocoPara: CK.pag === 'dinheiro' && !CK.semTroco && troco ? troco : null, semTroco: !!CK.semTroco },
      obs: CK.obsGeral.trim(), cupom: CK.cupom || ''
    };
  }
  function mensagem(T, codigo, token) {
    const L = [];
    L.push('🍔 *NOVO PEDIDO — via site*');
    L.push('_' + nomeLoja() + ' · mensagem gerada pelo sistema de pedidos_');
    L.push('Pedido ' + (codigo || '(gerado ao enviar)') + ' · ' + (CK.modo === 'retirada' ? 'Retirada' : 'Entrega' + (CK.km != null ? ' · ' + CK.km.toFixed(1).replace('.', ',') + ' km' : '')));
    if (window.ExtrasPP) ExtrasPP.linhaAgenda(L);
    L.push('');
    L.push('*Itens*');
    CART.forEach((l) => {
      L.push(l.qtd + 'x ' + nomeLinha(l) + ' — ' + brl(precoLinha(l) * l.qtd));
      const det = detalheLinha(l);
      if (det) L.push('   ' + det);
      if (l.obs) L.push('   Obs.: ' + l.obs);
    });
    if (T.aplic.length) {
      L.push('');
      L.push('*Promoções*');
      T.aplic.forEach((a) => L.push(a.nome + ': ' + (a.brinde ? (item(a.brinde) || {}).nome + ' grátis' : a.tipo === 'frete_gratis' ? 'frete grátis' : '−' + brl(a.valor))));
    }
    L.push('');
    L.push('Subtotal: ' + brl(T.sub));
    if (T.desconto) L.push('Desconto: −' + brl(T.desconto));
    if (CK.modo === 'entrega') L.push('Entrega: ' + (T.freteGratis ? 'grátis' : brl(T.taxa)));
    L.push('*Total: ' + brl(T.total) + '*');
    L.push('');
    const pagN = { pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', dinheiro: 'Dinheiro', online: 'Pago pelo site (Pix ou cartão, pelo link do acompanhamento)' }[CK.pag] || '';
    let pag = '*Pagamento:* ' + pagN;
    if (CK.pag === 'dinheiro') { const v = parseFloat(String(CK.trocoPara).replace(',', '.')); pag += CK.semTroco ? ' — sem troco' : v ? ' — troco para ' + brl(v) + ' (levar ' + brl(v - T.total) + ')' : ''; }
    L.push(pag);
    L.push('*Cliente:* ' + CK.nome + ' · ' + CK.fone);
    if (CK.modo === 'entrega') L.push('*Endereço:* ' + [CK.rua + ', ' + (CK.semNumero ? 's/n' : CK.numero), CK.compl, CK.bairro, CK.cidade].filter(Boolean).join(' - ') + (CK.cep ? ' · CEP ' + CK.cep : '') + (CK.ref ? ' · Ref.: ' + CK.ref : ''));
    else L.push('*Retirada no balcão*');
    if (CK.obsGeral.trim()) L.push('*Obs. do pedido:* ' + CK.obsGeral.trim());
    if (token) { L.push(''); L.push('📍 Acompanhe o pedido: ' + linkAcompanhamento(token)); }
    return L.join('\n');
  }
  const linkZap = (T, codigo, token) => 'https://wa.me/55' + String(D.config.whatsapp).replace(/\D/g, '') + '?text=' + encodeURIComponent(mensagem(T, codigo, token));

  // ajuda: antes do WhatsApp, um aviso leve convidando a seguir pelo site
  const fecharAjuda = () => { $('#ajudaVeu').hidden = true; };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-ajuda]');
    if (a) {
      e.preventDefault();
      $('#ajudaIr').href = 'https://wa.me/55' + String(D.config.whatsapp).replace(/\D/g, '') + '?text=' + encodeURIComponent('Olá! Tive um problema ao fazer o pedido pelo site e preciso de ajuda.');
      $('#ajudaVeu').hidden = false;
      setTimeout(() => $('#ajudaFicar').focus(), 30);
    } else if (e.target.id === 'ajudaVeu' || e.target.id === 'ajudaFicar') fecharAjuda();
    else if (e.target.closest('#ajudaIr')) setTimeout(fecharAjuda, 50);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#ajudaVeu').hidden) { fecharAjuda(); e.stopImmediatePropagation(); } }, true);

  /* --- distância: base do IBGE no servidor, ViaCEP + OpenStreetMap (Nominatim) + OSRM (os mesmos do site da pizza) --- */
  async function getJSON(url) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    try {
      const r = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  async function buscaCEP(cep) {
    const c = String(cep).replace(/\D/g, '');
    if (c.length !== 8) throw new Error('cep');
    const j = await getJSON('https://viacep.com.br/ws/' + c + '/json/');
    if (j.erro) throw new Error('cep-inexistente');
    return j;
  }
  let ultimaBuscaGeo = 0;
  async function nominatim(params) {
    const falta = 1000 - (Date.now() - ultimaBuscaGeo);
    if (falta > 0) await new Promise((r) => setTimeout(r, falta));
    ultimaBuscaGeo = Date.now();
    const j = await getJSON('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&' + params);
    return j.length ? { lat: +j[0].lat, lng: +j[0].lon } : null;
  }
  async function geoServidor(e) {
    if (!e.rua || !e.numero) return null;
    try {
      const j = await getJSON('/api/geo/endereco?' + new URLSearchParams({ rua: e.rua, numero: e.numero, cep: e.cep || '', cidade: e.cidade || '' }));
      return j && j.achou ? { lat: +j.lat, lng: +j.lng, precisao: j.precisao } : null;
    } catch (er) { return null; }
  }
  function partesEndereco(txt) {
    const m = String(txt || '').match(/^\s*([^,]+?)\s*,\s*(\d+\w?)?\s*(?:-\s*([^,]+?))?\s*,\s*([^,]+?)(?:\s*[-/]\s*([A-Za-z]{2}))?\s*$/);
    return m ? { rua: m[1], numero: m[2] || '', bairro: m[3] || '', cidade: m[4], uf: m[5] || '' } : { livre: String(txt || '') };
  }
  const cidadeLoja = () => partesEndereco(D.config.endereco).cidade || '';
  async function geocodificaEndereco(e, perto) {
    const doServidor = await geoServidor(e);
    if (doServidor) return doServidor;
    const q = encodeURIComponent, cidade = e.cidade || cidadeLoja();
    const caixa = perto ? '&bounded=1&viewbox=' + [perto.lng - 0.35, perto.lat + 0.35, perto.lng + 0.35, perto.lat - 0.35].map((v) => v.toFixed(4)).join(',') : '';
    const tentativas = [];
    if (e.rua) {
      if (e.numero) tentativas.push('street=' + q(e.numero + ' ' + e.rua) + '&city=' + q(cidade));
      tentativas.push('street=' + q(e.rua) + '&city=' + q(cidade));
      tentativas.push('q=' + q(e.rua + ', ' + cidade));
    }
    if (e.bairro) tentativas.push('q=' + q(e.bairro + ', ' + cidade));
    if (e.cep) tentativas.push('postalcode=' + q(e.cep));
    if (e.livre) tentativas.push('q=' + q(e.livre));
    for (const t of tentativas) { const r = await nominatim(t + caixa); if (r) return Object.assign(r, { precisao: 'aproximado' }); }
    throw new Error('geo');
  }
  let lojaCoord = null;
  async function coordLoja() {
    if (D.config.lojaLat && D.config.lojaLng) return { lat: +D.config.lojaLat, lng: +D.config.lojaLng };
    if (!lojaCoord) lojaCoord = await geocodificaEndereco(partesEndereco(D.config.endereco));
    return lojaCoord;
  }
  let ultimaRota = null;
  async function kmRota(a, b) {
    try {
      const j = await getJSON('https://router.project-osrm.org/route/v1/driving/' + a.lng + ',' + a.lat + ';' + b.lng + ',' + b.lat + '?overview=false');
      if (j.routes && j.routes[0]) return j.routes[0].distance / 1000;
    } catch (e) { /* cai para linha reta */ }
    const R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h)) * 1.3;
  }
  async function distanciaKm(endereco) {
    const a = await coordLoja();
    const b = await geocodificaEndereco(endereco, a);
    ultimaRota = { loja: a, destino: b };
    return kmRota(a, b);
  }
  const podeCalcular = () => CK.modo === 'entrega' && !CK.viaBairro && !CK.calculando && CK.rua.trim() && CK.bairro.trim() && (CK.numero.trim() || CK.semNumero);
  async function buscarEnderecoCep() {
    CK.buscandoCep = true; CK.cepErro = ''; renderGaveta();
    try {
      const j = await buscaCEP(CK.cep);
      CK.cidade = j.localidade + '/' + j.uf;
      if (j.logradouro) { CK.rua = j.logradouro; CK.bairro = j.bairro || ''; CK.endManual = false; }
      else { CK.rua = ''; CK.bairro = j.bairro || ''; CK.endManual = true; CK.cepErro = 'Esse CEP é geral da cidade. Preencha a rua e o bairro.'; }
    } catch (e) {
      CK.rua = ''; CK.bairro = ''; CK.endManual = true;
      CK.cepErro = e.message === 'cep-inexistente' ? 'Não encontramos esse CEP. Preencha a rua e o bairro abaixo.' : 'Não deu para buscar o CEP agora. Preencha a rua e o bairro abaixo.';
    }
    CK.buscandoCep = false; CK.taxa = null; CK.km = null; CK.fora = false; salvaCliente(); renderGaveta();
    const alvo = CK.endManual && !CK.rua ? '#ckRua' : '#ckNumero';
    if ($(alvo)) { $(alvo).focus(); $(alvo).scrollIntoView({ block: 'center', behavior: REDUZ ? 'auto' : 'smooth' }); }
  }
  async function calcularEntrega() {
    CK.calcErro = ''; CK.calculando = true; renderGaveta();
    try {
      if (CK.cep && !CK.rua) { const j = await buscaCEP(CK.cep); CK.rua = j.logradouro || CK.rua; CK.bairro = j.bairro || CK.bairro; CK.cidade = j.localidade + '/' + j.uf; }
      if (!CK.rua || (!CK.numero && !CK.semNumero)) throw new Error('faltam');
      const km = await distanciaKm({ rua: CK.rua, numero: CK.numero && !CK.semNumero ? CK.numero.trim() : '', bairro: CK.bairro, cidade: CK.cidade ? CK.cidade.split('/')[0] : cidadeLoja(), cep: CK.cep });
      CK.km = km; const tx = taxaPara(km); CK.taxa = tx; CK.fora = tx == null; CK.viaBairro = false;
      CK.geo = ultimaRota && ultimaRota.destino; CK.geoPrec = CK.geo ? CK.geo.precisao || 'aproximado' : null; CK.geoSalvo = false; CK.lojaGeo = ultimaRota && ultimaRota.loja;
    } catch (e) {
      if (e.message === 'faltam') CK.calcErro = 'Preencha a rua e o número (ou marque "Sem número") para calcular.';
      else if (e.message === 'cep-inexistente' || e.message === 'cep') CK.calcErro = 'CEP não encontrado. Confira os números ou preencha a rua.';
      else { CK.viaBairro = true; CK.km = null; CK.taxa = null; CK.fora = false; }
    }
    CK.calculando = false; salvaCliente(); renderGaveta();
    if (CK.geo && !geoBom()) { const b = $('.ck-local.aprox'); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', behavior: REDUZ ? 'auto' : 'smooth' }); }
  }

  /* ---------- conta do cliente (conta.js): endereços salvos e "pedir de novo" ---------- */
  const contaAtual = () => (window.ContaPP && !BALCAO ? ContaPP.conta : null);
  const mesmoEndereco = (e) => norm(e.rua) === norm(CK.rua) && norm(e.numero === 's/n' ? '' : e.numero) === norm(CK.semNumero ? '' : CK.numero) && norm(e.compl) === norm(CK.compl);
  const ICO_END = {
    Casa: '<path d="M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z"/>',
    Trabalho: '<rect x="3.5" y="8" width="17" height="11.5" rx="2"/><path d="M9 8V6.2A1.7 1.7 0 0 1 10.7 4.5h2.6A1.7 1.7 0 0 1 15 6.2V8M3.5 13h17"/>',
    outro: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'
  };
  function htmlEnderecosSalvos() {
    const c = contaAtual();
    if (!c || !(c.enderecos || []).length) return '';
    return '<div class="end-salvos"><span class="grupo-titulo">Seus endereços</span><div class="end-salvos-lista">' + c.enderecos.map((e, i) => '<button type="button" class="end-salvo" data-end-salvo="' + i + '" aria-pressed="' + mesmoEndereco(e) + '"><i aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICO_END[e.apelido] || ICO_END.outro) + '</svg></i><span><b>' + esc(e.apelido || [e.rua, e.numero].filter(Boolean).join(', ')) + '</b><small>' + esc(e.apelido ? [e.rua, e.numero].filter(Boolean).join(', ') + ' · ' + e.bairro : [e.compl, e.bairro].filter(Boolean).join(' · ')) + '</small></span></button>').join('') + '</div></div>';
  }
  async function usarEnderecoSalvo(e) {
    Object.assign(CK, { cep: e.cep || '', rua: e.rua || '', numero: e.numero && e.numero !== 's/n' ? e.numero : '', semNumero: e.numero === 's/n', compl: e.compl || '', bairro: e.bairro || '', cidade: e.cidade || '', ref: e.ref || '', endManual: !e.cep, cepErro: '', calcErro: '', viaBairro: false, taxa: null, km: null, fora: false, geo: null, geoPrec: null, geoSalvo: false });
    salvaCliente();
    if (!e.geo || !e.geoPrec) { if (podeCalcular()) calcularEntrega(); else if (gavetaAberta()) renderGaveta(); return; }
    CK.calculando = true; if (gavetaAberta()) renderGaveta();
    try {
      const a = await coordLoja();
      const km = await kmRota(a, e.geo);
      const tx = taxaPara(km);
      Object.assign(CK, { km, taxa: tx, fora: tx == null, geo: { lat: e.geo.lat, lng: e.geo.lng }, geoPrec: e.geoPrec, geoSalvo: true, lojaGeo: a });
    } catch (er) { CK.calculando = false; calcularEntrega(); return; }
    CK.calculando = false; salvaCliente(); if (gavetaAberta()) renderGaveta();
  }
  // quem entra na conta já tem nome e WhatsApp preenchidos (o que a pessoa digitou neste aparelho vale mais)
  function contaEntrou(c, silencioso) {
    if (!c || BALCAO) return;
    if (!CK.nome.trim() && c.nome) CK.nome = c.nome;
    if (String(CK.fone).replace(/\D/g, '').length < 10 && c.fone) CK.fone = c.fone;
    salvaCliente();
    if (gavetaAberta() && (!CK.enviado || !silencioso)) renderGaveta();
  }
  // a taxa de um endereço que veio preenchido (aparelho ou conta) é calculada sozinha ao chegar no passo 2; sem
  // endereço neste aparelho, quem está na conta já recebe o endereço salvo (Casa primeiro)
  function calculaSePrecisa() {
    if (CK.modo !== 'entrega' || CK.calculando || CK.buscandoCep) return;
    const c = contaAtual();
    if (!CK.rua.trim() && !CK.endManual && c && (c.enderecos || []).length) { usarEnderecoSalvo(c.enderecos.find((e) => e.apelido === 'Casa') || c.enderecos[0]); return; }
    if (CK.taxa == null && !CK.fora && !CK.viaBairro && podeCalcular()) calcularEntrega();
  }

  /* ---------- "pedir de novo": o último pedido deste aparelho e o histórico da conta ---------- */
  const CHAVE_ULTIMO = 'lc-ultimo-' + SLUG; // localStorage pp-lc-ultimo-<empresa> (o topo.js lê a mesma chave)
  const ultimoPedido = () => { if (MESA) return null; const u = store.get(CHAVE_ULTIMO, null); return u && Array.isArray(u.itens) && u.itens.length ? u : null; };
  // guardado ao enviar: os itens no mesmo formato que vão para o servidor
  function guardaUltimo(codigo, T) {
    if (BALCAO || !CART.length) return;
    store.set(CHAVE_ULTIMO, { em: Date.now(), codigo, itens: CART.map(itemParaServidor), total: Math.round(T.total * 100) / 100 });
  }
  function mostraDenovoTopo() {
    const b = $('#heroDenovo');
    if (b && CART.length) b.hidden = true;
  }
  let ultimaRepeticao = { sig: '', em: 0, r: null };
  // refaz o carrinho com os itens de um pedido anterior (preços e disponibilidade de hoje). O mesmo pedido chegando
  // duas vezes seguidas (botão da conta + evento pp:pedir-de-novo) entra uma vez só.
  function pedirDeNovo(ped) {
    ped = ped || {};
    const sig = JSON.stringify(ped.itens || []);
    if (ultimaRepeticao.r && sig === ultimaRepeticao.sig && Date.now() - ultimaRepeticao.em < 2500) return ultimaRepeticao.r;
    const faltou = [];
    let n = 0;
    const limpaAds = (l, ads) => { const ok = new Set(adsDoLanche(l).filter(disp).map((a) => a.id)); return (ads || []).filter((a) => a && ok.has(a.id) && a.qtd > 0).map((a) => ({ id: a.id, qtd: Math.min(a.qtd, (adicional(a.id) || {}).max || 1) })); };
    const limpaTira = (l, tira) => { const ok = new Set(removiveis(l).map((g) => g.id)); return (tira || []).filter((id) => ok.has(id)); };
    (ped.itens || []).forEach((i) => {
      if (!i) return;
      const qtd = Math.max(1, Math.min(50, +i.qtd || 1));
      if (i.tipo === 'lanche' || i.tipo === 'combo') {
        const l = lanche(i.lancheId), k = i.tipo === 'combo' ? combo(i.comboId) : null;
        const okCombo = !k || (comboDisp(k) && (k.lanches || []).includes(i.lancheId) && (k.acompanhamentos || []).includes(i.acompanhamentoId) && disp(item(i.acompanhamentoId)) && (k.bebidas || []).includes(i.bebidaId) && disp(item(i.bebidaId)));
        if (!disp(l) || (i.tipo === 'combo' && (!k || !okCombo))) { faltou.push(i.nome || 'lanche'); return; }
        const tira = limpaTira(l, i.tira), ads = limpaAds(l, i.adicionais);
        const linha = { tipo: i.tipo, lancheId: l.id, tira, adicionais: ads, ponto: pedePonto(l, tira, ads) ? (PONTO_TXT[i.ponto] ? i.ponto : 'ponto') : '', obs: i.obs || '', qtd };
        if (k) Object.assign(linha, { comboId: k.id, acompanhamentoId: i.acompanhamentoId, bebidaId: i.bebidaId });
        addCarrinho(linha);
        n += qtd;
      } else {
        const a = (i.itemId && item(i.itemId)) || lista('itens').find((x) => norm(x.nome) === norm(i.nome));
        if (!disp(a)) { faltou.push(i.nome || 'item'); return; }
        setQtdItem(a.id, qtdItem(a.id) + qtd);
        n += qtd;
      }
    });
    if (n) {
      if (ped.modo === 'entrega' || ped.modo === 'retirada') CK.modo = ped.modo;
      if (['pix', 'credito', 'debito', 'dinheiro'].includes(ped.pagamento && ped.pagamento.forma)) CK.pag = ped.pagamento.forma;
      if (CK.pag === 'dinheiro') { CK.trocoPara = ''; CK.semTroco = false; }
      if (CK.modo === 'entrega' && ped.endereco && ped.endereco.rua) {
        const e = Object.assign({}, ped.endereco, { geo: ped.geo, geoPrec: ped.geoPrec });
        if (!mesmoEndereco(e) || CK.taxa == null) usarEnderecoSalvo(e);
      }
      salvaCliente();
      renderCardapio();
    }
    CK.aviso = n && faltou.length ? 'Fora do cardápio hoje: ' + faltou.join(', ') + '. O resto entrou com o preço de hoje.' : '';
    const r = { n, faltou, codigo: ped.codigo || '' };
    ultimaRepeticao = { sig, em: Date.now(), r };
    mostraDenovoTopo();
    return r;
  }
  function abrirPedidoRepetido(r) {
    if (!r || !r.n) { toast('Os itens desse pedido não estão disponíveis agora.'); return; }
    if (gavetaAberta()) { CK.passo = 0; CK.enviado = null; renderGaveta(-1); } else abrirGaveta(0);
    toast(r.faltou.length ? 'Pedido de volta, menos: ' + r.faltou.join(', ') + '.' : 'Pedido de volta no carrinho, com o preço de hoje. Confira e finalize!');
  }
  // o último pedido deste aparelho, com um toque (topo da página ou gaveta vazia): o desenho voa até a sacola
  function repetirUltimo(origem) {
    const u = ultimoPedido();
    if (!u) return;
    const r = pedirDeNovo({ itens: u.itens, codigo: u.codigo });
    if (!r.n) { toast('Os itens do seu último pedido não estão disponíveis agora.'); return; }
    if (gavetaAberta()) { abrirPedidoRepetido(r); return; }
    const im = origem && $('img', origem);
    const de = im ? im.getBoundingClientRect() : null;
    voaAteSacola(de, im ? '<img src="' + im.src + '" alt="" style="width:100%;height:100%;object-fit:contain">' : '').then(() => abrirPedidoRepetido(r));
  }
  // o histórico da conta manda os itens por evento ({ detail: { itens } }, no formato do pedido do servidor)
  window.addEventListener('pp:pedir-de-novo', (e) => {
    const d = (e && e.detail) || {};
    if (!Array.isArray(d.itens) || !d.itens.length || BALCAO) return;
    abrirPedidoRepetido(pedirDeNovo(d));
  }, true);

  /* ---------- modo balcão: a equipe monta no site o pedido que chegou por telefone ou na conversa ---------- */
  let BALCAO = null;
  function iniciaBalcao() {
    BALCAO = { em: Date.now() };
    let pre = null;
    try { pre = JSON.parse(sessionStorage.getItem('pp-balcao-cliente') || 'null'); sessionStorage.removeItem('pp-balcao-cliente'); } catch (e) { pre = null; }
    Object.assign(CK, { nome: '', fone: '', cep: '', rua: '', bairro: '', cidade: '', numero: '', compl: '', ref: '', km: null, taxa: null, geo: null, geoPrec: null, geoSalvo: false, fora: false, viaBairro: false, bairroSel: '', calcErro: '', semNumero: false, endManual: false, modo: null, pag: null, trocoPara: '', semTroco: false, obsGeral: '', cupom: '', passo: 0, enviado: null, aviso: '' });
    $('#balcaoFaixa').hidden = false;
    document.documentElement.classList.add('balcao');
    const hd = $('#heroDenovo'); if (hd) hd.hidden = true;
    if (pre) {
      const e = pre.endereco || {};
      Object.assign(CK, { nome: pre.nome || '', fone: pre.fone || '', cep: e.cep || '', rua: e.rua || '', numero: e.numero && e.numero !== 's/n' ? e.numero : '', semNumero: e.numero === 's/n', bairro: e.bairro || '', cidade: e.cidade || '', compl: e.compl || '', ref: e.ref || '', endManual: !!(e.rua && !e.cep) });
    }
    if (CART.length) abrirGaveta(0); else $('#cardapio').scrollIntoView();
    toast(pre ? 'Pedido para ' + (pre.nome || 'o cliente') + ': monte e toque em "Lançar no painel".' : 'Monte o pedido do cliente. No fim, toque em "Lançar no painel".');
  }
  function saiBalcao(voltarAoPainel) {
    BALCAO = null;
    $('#balcaoFaixa').hidden = true;
    document.documentElement.classList.remove('balcao');
    if (gavetaAberta()) renderGaveta();
    if (voltarAoPainel) location.href = '/gestao#/aovivo';
  }
  async function lancaBalcao(botao) {
    const pr = problemaCK('tudo');
    if (pr) { mostraProblema(pr); return; }
    botao.disabled = true;
    try {
      const p = await PedidosPP.lancar(pedidoParaServidor(totais(), codigoPedido(), PedidosPP.token(), $('#balcaoCanal').value));
      CART = []; salvaCarrinho(); renderFab();
      Object.assign(CK, { obsGeral: '', pag: null, trocoPara: '', semTroco: false, cupom: '', passo: 0 });
      fecharGaveta();
      toast('Pedido ' + p.codigo + ' lançado. Voltando para a gestão…');
      setTimeout(() => saiBalcao(true), 700);
    } catch (e) {
      botao.disabled = false;
      $('#ckErro').textContent = e.status === 401 ? 'Sua sessão expirou: entre de novo na gestão.' : 'Não deu para lançar: ' + e.message;
    }
  }

  /* ---------- modo mesa: a rodada vai direto para a cozinha (POST /api/mesa/<t>/pedidos, no formato do delivery) ---------- */
  async function enviaMesa(botao) {
    const pr = problemaCK('pedido') || problemaCK('tudo');
    if (pr) { mostraProblema(pr); return; }
    const T = totais();
    // o mesmo código e token até dar certo: dois toques (ou a internet que caiu no meio) não lançam duas vezes
    if (!CK.envioMesa) CK.envioMesa = { token: MESA.novoToken(), codigo: codigoPedido() };
    const p = pedidoParaServidor(T, CK.envioMesa.codigo, CK.envioMesa.token, 'mesa');
    botao.disabled = true;
    botao.textContent = 'Enviando…';
    try {
      const r = await MESA.enviar({ token: p.token, codigo: p.codigo, itens: p.itens, obs: p.obs, apelido: String(CK.apelido || '').trim(), subtotal: p.subtotal, total: p.total });
      CART = []; salvaCarrinho(); renderFab(); renderCardapio();
      CK.obsGeral = '';
      CK.enviado = { mesa: true, codigo: r.codigo || p.codigo };
      renderGaveta(1);
      if (EF) EF.festa($('#gavCorpo .mesa-ok-grande') || $('#gavCorpo'), { qtd: 26 });
    } catch (e) {
      botao.disabled = false;
      botao.textContent = 'Enviar para a cozinha';
      const box = $('#ckErro');
      if (box) box.textContent = e.message;
      if (e.status === 409 || e.status === 403) MESA.atualizar();
    }
  }
  // tablet parado (2 min sem toque): sacola vazia e tudo fechado para o próximo cliente
  function esvaziaMesa() {
    CART = []; salvaCarrinho(); renderFab(); renderCardapio();
    Object.assign(CK, { enviado: null, obsGeral: '', apelido: '', passo: 0, envioMesa: null, aviso: '' });
    if (montAberto()) fecharMont();
    if (gavetaAberta()) fecharGaveta();
    window.scrollTo(0, 0);
  }

  function bindGaveta() {
    $('#fab').addEventListener('click', () => abrirGaveta(0));
    $('#veu').addEventListener('click', fecharGaveta);
    $('#gavFechar').addEventListener('click', fecharGaveta);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && gavetaAberta() && !montAberto() && $('#ajudaVeu').hidden) fecharGaveta(); });
    const g = $('#gaveta');
    // sugestão posta ou tirada: a tela se redesenha no mesmo lugar e o cartão dá um pulinho
    const mexeSugestao = (id, d) => {
      const antes = qtdItem(id);
      setQtdItem(id, Math.max(0, antes + d));
      renderGaveta(); renderCardapio();
      const face = $('[data-sug="' + CSS.escape(id) + '"]', g);
      if (d > 0 && face && EF) { EF.pulo($('.ic', face) || face, 1.2); EF.vibra(10); }
      if (d > 0 && antes === 0) toast((item(id) || {}).nome + ' no pedido.');
    };
    g.addEventListener('click', (e) => {
      const t = e.target.closest('button, a');
      if (!t) return;
      const d = t.dataset;
      if (t.id === 'btnZap') {
        const pr = problemaCK('tudo');
        if (pr) { e.preventDefault(); mostraProblema(pr); return; }
        const T = totais();
        const codigo = codigoPedido();
        const token = window.PedidosPP && PedidosPP.servidor ? PedidosPP.token() : null;
        t.href = linkZap(T, codigo, token);
        CK.enviado = { codigo, token, msg: mensagem(T, codigo, token) };
        guardaUltimo(codigo, T);
        if (token) { PedidosPP.registrar(pedidoParaServidor(T, codigo, token)); if (window.ContaPP) setTimeout(() => ContaPP.pedidoFeito(), 1200); }
        setTimeout(() => { renderGaveta(); if (EF) EF.festa($('#gavCorpo .saco') || t, { qtd: 28 }); }, 60);
        return;
      }
      if (d.ck === 'lancar') { lancaBalcao(t); return; }
      if (d.ck === 'mesa-enviar') { enviaMesa(t); return; }
      if (d.ck === 'mesa-conta') { MESA.abrirConta(); return; }
      if (d.endSalvo !== undefined) { const c = contaAtual(); const e2 = c && c.enderecos[+d.endSalvo]; if (e2) usarEnderecoSalvo(e2); return; }
      if (d.ck === 'entrar') { if (window.ContaPP) ContaPP.entrar(); return; }
      if (d.ckir !== undefined) { if (+d.ckir < CK.passo) { CK.passo = +d.ckir; renderGaveta(-1); } return; }
      if (d.sug) { mexeSugestao(d.sug, 1); return; }
      if (d.sugMais || d.sugMenos) { mexeSugestao(d.sugMais || d.sugMenos, d.sugMais ? 1 : -1); return; }
      if (d.ck === 'fechar') fecharGaveta();
      else if (d.ck === 'voltar') { CK.passo = Math.max(0, CK.passo - 1); renderGaveta(-1); }
      else if (d.ck === 'avancar') {
        const pr = problemaCK(PASSOS[CK.passo]);
        if (pr) { mostraProblema(pr); return; }
        CK.aviso = '';
        CK.passo++; renderGaveta(1);
        if (CK.passo === 1 && !MESA) calculaSePrecisa();
      } else if (d.ck === 'outro' || d.ck === 'cardapio') { fecharGaveta(); $('#cardapio').scrollIntoView({ behavior: REDUZ ? 'auto' : 'smooth' }); }
      else if (d.ck === 'denovo') repetirUltimo(t.closest('.denovo'));
      else if (d.ck === 'calcular') calcularEntrega();
      else if (d.ck === 'mapa') ajustarNoMapa();
      else if (d.ck === 'manual') { CK.endManual = true; CK.cepErro = ''; renderGaveta(); if ($('#ckRua')) $('#ckRua').focus(); }
      else if (d.ck === 'porcep') { Object.assign(CK, { endManual: false, rua: '', bairro: '', cepErro: '', taxa: null, km: null, fora: false }); salvaCliente(); renderGaveta(); if ($('#ckCep')) $('#ckCep').focus(); }
      else if (d.ck === 'copiar') {
        const ta = $('#msgCopia');
        const manual = () => { ta.hidden = false; ta.select(); toast('Selecione o texto e copie.'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(() => toast('Mensagem copiada.'), manual); else manual();
      } else if (d.ck === 'novo') {
        CART = []; salvaCarrinho(); renderFab(); renderCardapio();
        Object.assign(CK, { enviado: null, obsGeral: '', trocoPara: '', semTroco: false, cupom: '', aviso: '' });
        fecharGaveta();
        $('#cardapio').scrollIntoView({ behavior: REDUZ ? 'auto' : 'smooth' });
      } else if (d.editar) {
        const l = CART.find((x) => x.uid === d.editar);
        if (l) abrirMont(l.tipo, l.tipo === 'combo' ? l.comboId : l.lancheId, l);
      } else if (d.mais || d.menos) {
        const l = CART.find((x) => x.uid === (d.mais || d.menos));
        if (!l) return;
        const sai = d.menos && l.qtd <= 1;
        const muda = () => {
          l.qtd += d.mais ? 1 : -1;
          if (l.qtd <= 0) CART = CART.filter((x) => x !== l);
          salvaCarrinho(); renderFab(); renderCardapio(); renderGaveta();
          if (!CART.length) toast('Pedido vazio.');
        };
        // a linha que sai encolhe e some antes da lista se ajeitar
        const el = t.closest('.linha-item');
        if (sai && el && anima) el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(40px) scale(.96)' }], { duration: msMov(220), easing: 'ease-in', fill: 'forwards' }).onfinish = muda;
        else muda();
      } else if (d.modoCk) {
        CK.modo = d.modoCk; salvaCliente(); renderGaveta(); renderFab();
        if (CK.modo === 'entrega') calculaSePrecisa();
      } else if (d.pag) {
        CK.pag = d.pag; salvaCliente(); renderGaveta();
        const b = $('[data-pag="' + d.pag + '"] .bolinha', g); if (b && EF) EF.pulo(b, 1.6);
        if (d.pag === 'dinheiro' && $('#ckTroco')) setTimeout(() => $('#ckTroco').focus({ preventScroll: false }), 30);
      }
    });
    const campos = { ckNome: 'nome', ckFone: 'fone', ckCep: 'cep', ckNumero: 'numero', ckRua: 'rua', ckBairro: 'bairro', ckCompl: 'compl', ckRef: 'ref', ckTroco: 'trocoPara', ckObsGeral: 'obsGeral', ckCupom: 'cupom', ckApelido: 'apelido' };
    g.addEventListener('input', (e) => {
      const k = campos[e.target.id];
      if (!k) return;
      let v = e.target.value;
      if (k === 'cep') { v = v.replace(/\D/g, '').slice(0, 8); if (v.length > 5) v = v.slice(0, 5) + '-' + v.slice(5); e.target.value = v; }
      CK[k] = v;
      if (['cep', 'numero', 'rua', 'bairro'].includes(k) && !CK.viaBairro) Object.assign(CK, { taxa: null, km: null, fora: false, geo: null, geoPrec: null, geoSalvo: false });
      if (k === 'cep') { CK.cepErro = ''; if (v.length === 9 && CK.modo === 'entrega') buscarEnderecoCep(); }
      salvaCliente();
      if (k === 'cupom') renderFab();
      const er = $('#ckErro'); if (er && er.textContent) er.textContent = '';
    });
    g.addEventListener('change', (e) => {
      if (e.target.id === 'ckBairroSel') {
        const b = (D.entrega.bairros || [])[+e.target.value];
        CK.bairroSel = e.target.value;
        if (b) { CK.km = b.km; const tx = taxaPara(b.km); CK.taxa = tx; CK.fora = tx == null; if (!CK.bairro) CK.bairro = b.nome; } else { CK.taxa = null; CK.km = null; }
        renderGaveta();
      } else if (e.target.id === 'ckSemTroco') { CK.semTroco = e.target.checked; renderGaveta(); }
      else if (e.target.id === 'ckTroco' || e.target.id === 'ckCupom') renderGaveta();
      else if (e.target.id === 'ckSemNum') {
        CK.semNumero = e.target.checked; if (CK.semNumero) CK.numero = '';
        CK.taxa = null; CK.km = null; CK.fora = false; salvaCliente();
        if (podeCalcular()) calcularEntrega(); else renderGaveta();
      } else if (e.target.id === 'ckNumero' && podeCalcular()) calcularEntrega();
    });
  }

  /* ================= entrega (faixas, alvo e consulta) e perguntas frequentes ================= */
  const CORES_FAIXA = ['var(--principal)', 'var(--mostarda)', 'var(--destaque)', '#6E5F50', '#2E7D4F'];
  function renderEntregaSec() {
    const fx = ((D.entrega && D.entrega.faixas) || []).slice().sort((a, b) => a.ateKm - b.ateKm);
    const mx = maxKm() || 1;
    $('#entregaKm').textContent = String(mx).replace('.', ',');
    let ant = 0;
    $('#faixasLista').innerHTML = fx.map((f, i) => { const t = '<div class="faixa-linha" data-faixa="' + i + '"><i style="background:' + CORES_FAIXA[i % 5] + '"></i><span>' + (ant ? 'de ' + String(ant).replace('.', ',') + ' a ' : 'até ') + String(f.ateKm).replace('.', ',') + ' km</span><b class="num">' + brl(f.taxa) + '</b></div>'; ant = f.ateKm; return t; }).join('') +
      '<div class="faixa-linha"><i style="background:#cbbfa8"></i><span>acima de ' + String(mx).replace('.', ',') + ' km</span><b style="color:var(--texto-2);font-size:15px">só retirada</b></div>';
    let s = '';
    fx.slice().reverse().forEach((f, j) => {
      const i = fx.length - 1 - j, r = 22 + (f.ateKm / mx) * 92;
      s += '<circle class="anel" data-anel="' + i + '" r="' + r.toFixed(1) + '" fill="' + CORES_FAIXA[i % 5] + '" fill-opacity="' + (0.1 + 0.06 * (fx.length - i)) + '" stroke="' + CORES_FAIXA[i % 5] + '" stroke-width="1.5" stroke-dasharray="4 5"/>';
      s += '<text x="' + (r * 0.72).toFixed(1) + '" y="' + (-r * 0.72 + 4).toFixed(1) + '" font-size="10" font-weight="800" fill="var(--texto-2)" font-family="Plus Jakarta Sans,sans-serif">' + String(f.ateKm).replace('.', ',') + ' km</text>';
    });
    s += '<g id="alvoPino"></g><circle r="20" fill="#fff" stroke="var(--principal)" stroke-width="2"/><g transform="scale(.135)">' + htmlPilhaLanche(camadasDoLanche(D, heroLista[0] || lista('lanches')[0] || {}), 230) + '</g>';
    $('#alvoSvg').innerHTML = s;
  }
  function alvoMarca(km, tx) {
    $$('.faixa-linha').forEach((x) => x.classList.remove('marcada'));
    const fx = ((D.entrega && D.entrega.faixas) || []).slice().sort((a, b) => a.ateKm - b.ateKm);
    const i = tx == null ? -1 : fx.findIndex((f) => km <= f.ateKm);
    if (i >= 0) { const l = $('[data-faixa="' + i + '"]'); if (l) l.classList.add('marcada'); }
    const r = 22 + Math.min(1.12, km / (maxKm() || 1)) * 92, ang = -0.7;
    $('#alvoPino').innerHTML = '<g transform="translate(' + (Math.cos(ang) * r).toFixed(1) + ' ' + (Math.sin(ang) * r).toFixed(1) + ')"><path d="M0 0c-5-7-9-11-9-16a9 9 0 0 1 18 0c0 5-4 9-9 16z" fill="var(--destaque)" stroke="#fff" stroke-width="2"/><circle cy="-16" r="3.4" fill="#fff"/></g>';
    if (anima) $('#alvoPino').animate([{ transform: 'translateY(-30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  }
  async function consultaRapida(ev) {
    ev.preventDefault();
    const out = $('#cResultado');
    out.className = 'resultado'; out.textContent = 'Consultando…';
    try {
      const j = await buscaCEP($('#cCep').value);
      const num = $('#cNum').value.trim();
      if (!j.logradouro && !j.bairro) { out.className = 'resultado erro'; out.textContent = 'Esse CEP é geral de ' + j.localidade + '. No pedido, informe a rua para calcular a taxa.'; return; }
      const km = await distanciaKm({ rua: j.logradouro, numero: num, bairro: j.bairro, cidade: j.localidade, cep: j.cep });
      const tx = taxaPara(km);
      CK.geo = ultimaRota && ultimaRota.destino; CK.geoPrec = CK.geo ? CK.geo.precisao || 'aproximado' : null; CK.geoSalvo = false; CK.lojaGeo = ultimaRota && ultimaRota.loja;
      out.className = 'resultado ' + (tx == null ? 'erro' : 'ok');
      out.textContent = (j.logradouro || j.bairro || j.localidade) + ': ' + km.toFixed(1).replace('.', ',') + ' km · ' + (tx == null ? 'fora da área de entrega (retirada disponível)' : 'taxa ' + brl(tx));
      alvoMarca(km, tx);
      Object.assign(CK, { cep: $('#cCep').value, rua: j.logradouro || '', bairro: j.bairro || '', cidade: j.localidade + '/' + j.uf, numero: num || CK.numero, endManual: !j.logradouro, km, taxa: tx, fora: tx == null });
      salvaCliente();
    } catch (e) {
      out.className = 'resultado erro';
      out.textContent = (e.message === 'cep' || e.message === 'cep-inexistente') ? 'CEP não encontrado. Confira os 8 números.' : 'Não deu para calcular agora. No pedido você escolhe a região e vê a taxa.';
    }
  }
  function renderFAQ() {
    const c = D.config;
    let itens = Array.isArray(MARCA.faq) ? MARCA.faq.filter((x) => x && x.p && x.r).map((x) => [x.p, x.r]) : [];
    if (!itens.length) {
      const fx = ((D.entrega && D.entrega.faixas) || []).slice().sort((a, b) => a.ateKm - b.ateKm);
      let ant = 0;
      const faixasTxt = fx.map((f) => { const t = (ant ? 'de ' + ant + ' a ' : 'até ') + f.ateKm + ' km: ' + brl(f.taxa); ant = f.ateKm; return t; }).join('; ');
      const dias = (D.horarios || []).filter((h) => h.aberto).map((h) => DIAS[h.dia].toLowerCase() + ' das ' + h.abre + ' às ' + h.fecha).join(', ');
      itens = [
        ['Dá para tirar ingrediente ou pôr adicional?', 'Dá. Toque no lanche: você tira o que não quer, escolhe os adicionais (cobrados à parte), o ponto da carne quando o lanche tiver hambúrguer bovino e ainda deixa uma observação. O desenho mostra como o lanche vai ficar.'],
        ['Como funcionam os combos?', 'O combo tem preço fechado: você escolhe o lanche, o acompanhamento e a bebida das opções do combo. Dá para personalizar o lanche do combo do mesmo jeito; só os adicionais são cobrados à parte.'],
        ['Quanto custa a entrega?', fx.length ? 'A taxa depende da distância de rota até a loja: ' + faixasTxt + '. Acima de ' + maxKm() + ' km, só retirada. Retirada não tem taxa.' : 'Consulte no fechamento do pedido.'],
        ['Quais formas de pagamento vocês aceitam?', 'Pix, cartão de crédito ou débito (maquininha na entrega ou no balcão) e dinheiro. Se for dinheiro, informe com quanto vai pagar para levarmos o troco certo.'],
        ['Tem pedido mínimo?', c.pedidoMinimo ? 'Sim, ' + brl(c.pedidoMinimo) + ' em produtos, sem contar a entrega.' : 'Não.'],
        ['Qual o horário de funcionamento?', dias ? 'Atendemos ' + dias + '. Fora desse horário o site não envia pedidos.' : 'Consulte pelo WhatsApp.'],
        ['Como sei que o pedido foi recebido?', 'Ao finalizar, o nosso WhatsApp abre com a mensagem pronta. É só enviar: a gente responde confirmando o pedido e o tempo de entrega.']
      ];
    }
    $('#acc').innerHTML = itens.map(([q, a], i) => '<div class="acc-item"><button type="button" aria-expanded="false" aria-controls="acc' + i + '" id="accb' + i + '">' + esc(q) + '<span class="mais" aria-hidden="true"></span></button><div class="acc-corpo" id="acc' + i + '" role="region" aria-labelledby="accb' + i + '"><div><p>' + esc(a) + '</p></div></div></div>').join('');
  }
  function bindFAQ() {
    $('#acc').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const it = b.parentElement, abrir = !it.classList.contains('aberto');
      $$('.acc-item', $('#acc')).forEach((x) => { x.classList.remove('aberto'); x.firstElementChild.setAttribute('aria-expanded', 'false'); });
      if (abrir) { it.classList.add('aberto'); b.setAttribute('aria-expanded', 'true'); }
    });
  }

  /* ================= efeitos gerais (rolagem, entradas das seções, entrega e perguntas) ================= */
  function efeitos() {
    const topo = $('#topo'), prog = $('#progresso');
    // a barra de progresso usa a animação ligada à rolagem do CSS quando o navegador tem; senão, o JS
    const barraCSS = anima && !!(window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()'));
    let pedido = false;
    const onScroll = () => {
      if (pedido) return;
      pedido = true;
      requestAnimationFrame(() => {
        pedido = false;
        topo.classList.toggle('solido', window.scrollY > 24);
        if (!barraCSS) { const h = document.documentElement; prog.style.transform = 'scaleX(' + (h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)).toFixed(4) + ')'; }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((es) => { heroVisivel = es[es.length - 1].isIntersecting; }).observe($('#heroPalco'));
      // celular: o botão de ajuda do WhatsApp só aparece quando os botões do topo saem da tela (antes ele os cobria)
      const ctas = $('.hero .ctas');
      if (ctas) new IntersectionObserver((es) => document.documentElement.classList.toggle('no-topo', es[es.length - 1].isIntersecting)).observe(ctas);
      revela();
      entradaEntrega();
      entradaPerguntas();
    } else $$('.revela').forEach((x) => x.classList.add('visto'));
    // :active (a pressão com mola) também no iPhone: o Safari só aplica com um ouvinte de toque
    document.addEventListener('touchstart', () => {}, { passive: true });
    window.addEventListener('resize', () => requestAnimationFrame(() => { moveIndicador(false); marcaPontoCombo(); }), { passive: true });
  }
  let ioRevela = null;
  function revela() {
    if (!('IntersectionObserver' in window) || REDUZ) { $$('.revela').forEach((x) => x.classList.add('visto')); return; }
    if (!ioRevela) ioRevela = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const x = e.target;
      ioRevela.unobserve(x);
      x.classList.add('visto');
      // depois de entrar, o elemento volta às transições dele (o passar do mouse nos cartões fica rápido de novo)
      setTimeout(() => { x.classList.remove('revela', 'visto'); x.style.transitionDelay = ''; }, msMov(900) + 400);
    }), { threshold: 0.12 });
    $$('.revela:not(.visto)').forEach((x, i) => { x.style.transitionDelay = (i % 4) * 70 + 'ms'; ioRevela.observe(x); });
  }
  // quando o alvo da entrega aparece: os anéis abrem do centro para fora e as faixas de preço entram em sequência
  function entradaEntrega() {
    const svg = $('#alvoSvg');
    if (!anima || !svg) return;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const m = movAtual(), aneis = $$('.anel', svg);
      aneis.forEach((a, i) => { a.style.transformBox = 'fill-box'; a.style.transformOrigin = '50% 50%'; a.animate([{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: msMov(900), delay: (aneis.length - 1 - i) * 140, easing: m.mola, fill: 'backwards' }); });
      $$('text', svg).forEach((t, i) => t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 650 + i * 90, fill: 'backwards' }));
      $$('.faixa-linha').forEach((f, i) => f.animate([{ opacity: 0, transform: 'translateX(-24px)' }, { opacity: 1, transform: 'none' }], { duration: msMov(500), delay: 150 + i * 80, easing: m.curva, fill: 'backwards' }));
    }, { threshold: 0.3 });
    io.observe(svg);
  }
  function entradaPerguntas() {
    const acc = $('#acc');
    if (!anima || !acc) return;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      $$('.acc-item', acc).forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], { duration: msMov(520), delay: i * 60, easing: movAtual().curva, fill: 'backwards' }));
    }, { threshold: 0.15 });
    io.observe(acc);
  }

  /* ================= cardápio novo publicado enquanto a página está aberta ================= */
  let buscandoCardapio = null;
  function atualizaCardapio() {
    if (!(window.PedidosPP && PedidosPP.servidor) || buscandoCardapio) return buscandoCardapio;
    // na mesa o cardápio é o do salão (preços do salão, sem promoções): vem da própria página da mesa
    buscandoCardapio = (MESA ? MESA.cardapioNovo(D.versao) : fetch('/api/cardapio/versao', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null))
      .then((v) => (v && v.versao !== D.versao ? fetch('/api/cardapio/publico', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)) : null)))
      .then((j) => {
        if (!j || !j.dados || j.dados.versao === D.versao || j.dados.tipo !== 'hamburgueria') return;
        const antes = CART.filter(indisponivel).length;
        D = j.dados;
        D.config = D.config || {}; D.entrega = D.entrega || { faixas: [], bairros: [] };
        CART = CART.filter(linhaValida);
        rerenderSite();
        if (gavetaAberta() && !CK.enviado) renderGaveta();
        const depois = CART.filter(indisponivel).length;
        if (depois > antes) toast(depois === 1 ? 'Um item do seu pedido acabou de esgotar.' : depois + ' itens do seu pedido acabaram de esgotar.');
      })
      .catch(() => {})
      .finally(() => { buscandoCardapio = null; });
    return buscandoCardapio;
  }
  function rerenderSite() {
    CACHE_IMG.forEach((u) => URL.revokeObjectURL(u)); CACHE_IMG.clear(); ESPERA.clear();
    heroLista = heroLanches(); heroI = 0;
    renderStatus(); renderTextos(); renderCombos(); renderCats(); renderCardapio(); renderEntregaSec(); renderFAQ(); renderFab(); heroFixo(); revela();
  }

  /* ================= inicialização ================= */
  function init() {
    D.config = D.config || {}; D.entrega = D.entrega || { faixas: [], bairros: [] };
    // 1) já na primeira pintura (o topo.js desenhou o topo; aqui só confere) e os eventos, que são leves
    aplicaMarca();
    renderStatus(); setInterval(renderStatus, 60000);
    renderTextosTopo();
    heroLista = heroLanches();
    heroFixo(); heroCiclo();
    renderFab();
    bindCardapio(); bindMont(); bindGaveta(); bindFAQ();
    $('#consulta').addEventListener('submit', consultaRapida);
    $('#cCep').addEventListener('input', (e) => { let v = e.target.value.replace(/\D/g, '').slice(0, 8); if (v.length > 5) v = v.slice(0, 5) + '-' + v.slice(5); e.target.value = v; });
    // 2) depois da primeira pintura, em tarefas curtas: combos; cardápio; faixa, entrega, perguntas, rodapé e efeitos
    depoisDaPintura(() => {
      renderCombos();
      setTimeout(() => {
        renderCats(); renderCardapio(); $$('#grade > .lanche, #grade > .avulso').forEach((x) => x.classList.add('revela'));
        setTimeout(() => {
          renderTextos(); renderEntregaSec(); renderFAQ(); finalMostra(); efeitos();
        }, 0);
      }, 0);
    });
    setInterval(() => { if (!document.hidden) atualizaCardapio(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) atualizaCardapio(); });
    if (MESA) {
      // mesa: sem acompanhamento, conta do cliente nem balcão; a barra da mesa e as folhas ficam com o mesa.js.
      // A gaveta só se redesenha quando muda o que pode ou não ser enviado (não atrapalha quem está digitando).
      let bloqueioVisto = '';
      const aoMudar = () => {
        renderFab();
        const b = String(MESA.bloqueio()) + MESA.podeAdicionar();
        if (b === bloqueioVisto) return;
        bloqueioVisto = b;
        if (gavetaAberta() && !CK.enviado) renderGaveta();
      };
      MESA.iniciar({ toast, LOGOS, nomeLoja, rodizio: false, esvaziar: esvaziaMesa, aoMudar });
    } else if (window.PedidosPP) {
      PedidosPP.iniciar({ D: () => D, LOGOS, miniSVG, desenhoPedido, anima, toast });
      if (window.ExtrasPP) ExtrasPP.iniciar({ D: () => D, render: () => { if (gavetaAberta() && !CK.enviado) renderGaveta(); }, podePedir, get balcao() { return !!BALCAO; }, mesa: false, toast,
        ck: () => CK, carrinho: () => ({ itens: CART.map((l) => ({ qtd: l.qtd, nome: nomeLinha(l) })), total: totais().total }) }); // agendado, avaliações e fidelidade (extras.js)
      const balcaoHash = async () => {
        if (location.hash !== '#balcao') return;
        history.replaceState(null, '', location.pathname + location.search);
        if (!(await PedidosPP.pronto)) return;
        if (!(await PedidosPP.sessao())) { location.href = '/gestao'; return; }
        iniciaBalcao();
      };
      balcaoHash();
      window.addEventListener('hashchange', balcaoHash);
      const acompanhaHash = () => { const m = location.hash.match(/^#acompanhar\/([A-Za-z0-9]{16,40})$/); if (m) PedidosPP.acompanhar(m[1]); else PedidosPP.fecharAcompanhamento(); };
      PedidosPP.pronto.then(acompanhaHash);
      window.addEventListener('hashchange', acompanhaHash);
      $('#balcaoSair').addEventListener('click', () => saiBalcao(true));
      if (window.ContaPP) ContaPP.iniciar({ D: () => D, LOGOS, miniSVG, desenhoPedido, anima, toast, temSabor: () => false, pedirDeNovo, abrirPedido: abrirPedidoRepetido, abrirMontador: () => $('#cardapio').scrollIntoView({ behavior: REDUZ ? 'auto' : 'smooth' }), aoEntrar: contaEntrou, aoSair: () => { if (gavetaAberta()) renderGaveta(); } });
    }
  }
  init();
})();
