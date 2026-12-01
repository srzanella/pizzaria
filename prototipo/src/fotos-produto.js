/* Fotos reais dos produtos (sabores, lanches, combos, bebidas e acompanhamentos) sem perder o desenho.
   O modo vem da aparência do site (pp-site.fotos), escolhido pela equipe no portal:
     - "detalhe" (padrão): o cardápio continua desenhado; quem tem foto ganha o selo "foto" e a foto abre no detalhe
       (no montador da pizza, na personalização do lanche) ou numa janela, com a moldura do template;
     - "cartao": a foto vai no cartão do cardápio, com a moldura do template;
     - "desligado": as fotos não aparecem no site.
   Sem pp-site (site sem aparência publicada, como a Pereira), vale o padrão "detalhe", com a moldura do Forno.
   Usado pelo app.js (pizza) e pelo lanches.js (hamburgueria). O estilo vem de src/fotos-produto.css (o build.js o põe
   no lugar da constante do CSS, abaixo). */
(function () {
  'use strict';
  let modo = 'detalhe';
  try { const b = document.getElementById('pp-site'); if (b) { const s = JSON.parse(b.textContent); if (['detalhe', 'cartao', 'desligado'].includes(s.fotos)) modo = s.fotos; } } catch (e) { /* fica no padrão */ }
  // estilo no começo do <head>: o CSS da página e o do template, que vêm depois, podem refinar
  const st = document.createElement('style'); st.id = 'pp-fotos-css'; st.textContent = PP_FOTOS_CSS;
  document.head.insertBefore(st, document.head.firstChild);
  document.documentElement.setAttribute('data-fotos', modo);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ICO = '<svg class="pp-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

  // a foto vai no cartão? (só no modo "cartao", com moldura)
  const noCartao = (foto) => !!foto && modo === 'cartao';
  // a foto aparece no detalhe e no selo?
  const noDetalhe = (foto) => !!foto && modo === 'detalhe';
  // imagem do cartão: a classe "foto-produto" recebe a moldura do template
  const img = (foto, cls) => '<img src="' + esc(foto) + '" alt="" loading="lazy" class="foto-produto' + (cls ? ' ' + cls : '') + '">';
  // selo dentro de um cartão que já é botão: só visual (o detalhe tem o botão de verdade, acessível)
  const selo = (foto) => (noDetalhe(foto) ? '<span class="pp-selo-foto" data-pp-foto="' + esc(foto) + '" title="Ver a foto">' + ICO + '<span>foto</span></span>' : '');
  // botão "Ver foto" (fora de outro botão: detalhe, itens avulsos)
  const botao = (foto, nome, desc) => (noDetalhe(foto) ? '<button type="button" class="pp-ver-foto" data-pp-foto="' + esc(foto) + '" data-pp-nome="' + esc(nome || '') + '" data-pp-desc="' + esc(desc || '') + '">' + ICO + '<span>Ver foto' + (nome ? ' · ' + esc(nome) : '') + '</span></button>' : '');

  let aberta = null;
  function abre(foto, nome, desc) {
    fecha();
    const veu = document.createElement('div');
    veu.className = 'pp-foto-veu';
    veu.innerHTML = '<div class="pp-foto-box" role="dialog" aria-modal="true" aria-label="' + esc(nome ? 'Foto: ' + nome : 'Foto do produto') + '">' +
      '<button type="button" class="pp-foto-fechar" aria-label="Fechar">×</button>' +
      '<figure class="foto-moldura"><img src="' + esc(foto) + '" alt="' + esc(nome || '') + '"></figure>' +
      (nome || desc ? '<div class="pp-foto-txt">' + (nome ? '<b>' + esc(nome) + '</b>' : '') + (desc ? '<p>' + esc(desc) + '</p>' : '') + '</div>' : '') +
      '<p class="pp-foto-nota">Foto real do produto. O desenho mostra como o seu pedido vai ficar.</p></div>';
    document.body.appendChild(veu);
    const volta = document.activeElement;
    aberta = { veu, volta };
    veu.addEventListener('click', (e) => { if (e.target === veu || e.target.closest('.pp-foto-fechar')) fecha(); });
    veu.querySelector('.pp-foto-fechar').focus();
  }
  function fecha() {
    if (!aberta) return;
    const { veu, volta } = aberta;
    aberta = null;
    veu.remove();
    if (volta && volta.focus) volta.focus();
  }
  // Esc fecha a foto antes de qualquer outra janela (captura)
  document.addEventListener('keydown', (e) => { if (aberta && e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); fecha(); } }, true);
  // clique no selo ou no botão (captura: o cartão em volta não abre)
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-pp-foto]');
    if (!t) return;
    e.stopPropagation(); e.preventDefault();
    const cartao = t.closest('[data-item],[data-lanche],[data-combo],[data-sab]');
    const nome = t.dataset.ppNome || (cartao && cartao.querySelector('.n') ? cartao.querySelector('.n').firstChild.textContent.trim() : '');
    const desc = t.dataset.ppDesc || (cartao && cartao.querySelector('.i, .desc') ? cartao.querySelector('.i, .desc').textContent.trim() : '');
    abre(t.dataset.ppFoto, nome, desc);
  }, true);

  window.PPFotos = { modo, noCartao, noDetalhe, img, selo, botao, abre, fecha };
})();
