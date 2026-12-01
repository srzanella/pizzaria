/* Gestão — marca da empresa (Configurações → Marca e site: nome, logos, cores e textos do site) e o aviso da
   assinatura no topo (fatura em atraso, site suspenso), vindo do SaaS em /api/assinatura. */
ABAS_CFG.splice(2, 0, ['marca', 'Marca e contato', 'Marca']);
ICO_CFG.marca = '<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.4 6.8 19.2l1-5.9L3.5 9.2l5.9-.8z"/>';
ICO_CFG.loja = ICO_CFG.loja || ICO_CFG.geral;
if (EMPRESA.tipo === 'hamburgueria') { const l = ABAS_CFG.find(([id]) => id === 'loja'); if (l) { l[1] = 'Loja e pedidos'; l[2] = 'Loja'; } }

/* ---------------- Marca e contato ---------------- */
// o cliente cuida do básico (nome e logos; WhatsApp, telefone e Instagram ficam em "Loja e pedidos"); o visual do site
// (template, cores, seções e textos) é feito pela nossa equipe, no portal, a pedido do cliente por email
async function cfgMarca(abas) {
  const v = await api('GET', '/api/ajustes/marca');
  const m = Object.assign({}, v.marca);
  const c = $('#conteudo');
  const logoBox = (k, rot, dica) => '<div class="mc-logo"><div class="mc-logo-img" id="mcPrev-' + k + '"></div><div><b>' + rot + '</b><p class="nota">' + dica + '</p><div class="linha-form"><label class="btn sm">Enviar imagem<input type="file" accept="image/*" data-logo="' + k + '" hidden></label><button type="button" class="btn sm perigo" data-tira-logo="' + k + '"' + (m[k] ? '' : ' hidden') + '>Tirar</button></div></div></div>';
  c.innerHTML = abas + '<form id="fMarca" class="ajustes" novalidate>' +
    '<section class="card"><h3>Nome da loja</h3><p class="nota">Como a loja aparece no site, nos emails e no WhatsApp. Muda na hora.</p>' +
    '<label class="fld"><span>Nome</span><input class="campo" name="nome" maxlength="80" value="' + esc(m.nome || '') + '" placeholder="' + esc(v.nomeCardapio || EMPRESA.nome || '') + '"></label>' +
    '<p class="nota">WhatsApp, telefone, Instagram e modo teste ficam em <a class="link forte" href="#/configuracoes/loja">' + esc((ABAS_CFG.find(([id]) => id === 'loja') || [, 'Loja e pedidos'])[1]) + '</a>.</p></section>' +
    '<section class="card"><h3>Logos</h3>' + logoBox('logoH', 'Horizontal (topo do site)', 'Com o nome escrito, fundo transparente. PNG ou WebP.') + logoBox('logoQ', 'Quadrado ou redondo (selo)', 'Só o símbolo. Vai no rodapé, no app do entregador e no login.') + '</section>' +
    '<section class="card mc-visual"><h3>Visual do site</h3><p class="nota">O template, as cores, as seções e os textos do site são feitos pela nossa equipe. Quer mudar algo? Mande um email para o suporte dizendo o que deseja.</p></section>' +
    '<div class="linha-form mc-acoes"><button class="btn prim" type="submit">Salvar</button><a class="btn" href="/" target="_blank" rel="noopener">Ver o site ↗</a><span class="nota" id="mcRes"></span></div></form>';
  const f = $('#fMarca');
  const estado = { logoH: m.logoH || '', logoQ: m.logoQ || '' };
  const desenhaLogos = () => ['logoH', 'logoQ'].forEach((k) => {
    const src = estado[k] || (k === 'logoH' ? (v.logos && v.logos.h) || LOGOS.h : (v.logos && v.logos.v) || LOGOS.v);
    $('#mcPrev-' + k).innerHTML = '<img src="' + esc(src) + '" alt="">' + (estado[k] ? '' : '<span class="st">' + (v.legado ? 'logo atual' : 'provisório') + '</span>');
    $('[data-tira-logo="' + k + '"]').hidden = !estado[k];
  });
  desenhaLogos();
  f.addEventListener('click', (e) => { const t = e.target.closest('[data-tira-logo]'); if (t) { estado[t.dataset.tiraLogo] = ''; desenhaLogos(); } });
  f.addEventListener('change', async (e) => {
    const t = e.target; if (!t.dataset.logo || !t.files[0]) return;
    try { toast('Enviando o logo…'); const r = await api('POST', '/api/cardapio/fotos', await reduzFoto(t.files[0])); estado[t.dataset.logo] = r.url; desenhaLogos(); toast('Logo pronto. Salve para valer.'); }
    catch (er) { toast(er.message); }
    t.value = '';
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const bt = f.querySelector('button[type=submit]'); bt.disabled = true;
    try { await api('PATCH', '/api/ajustes/marca', { nome: f.nome.value, logoH: estado.logoH, logoQ: estado.logoQ }); $('#mcRes').textContent = 'Salvo. O site já mostra a marca nova.'; toast('Marca salva.'); }
    catch (er) { $('#mcRes').textContent = er.message; }
    bt.disabled = false;
  });
}

/* ---------------- aviso da assinatura (topo da gestão) ---------------- */
async function mostraAssinatura() {
  let a;
  try { a = await api('GET', '/api/assinatura'); } catch (e) { return; }
  const f = $('#faixaConta');
  if (!f || !a || !a.aviso) return;
  const fat = a.faturas.find((x) => x.diasAtraso > 0) || a.faturas[0];
  const pagar = fat && fat.link ? '<a class="btn sm prim" href="' + esc(fat.link) + '" target="_blank" rel="noopener">Pagar agora</a>' : '';
  let txt;
  if (a.aviso === 'suspensa' && a.motivo === 'pagamento') txt = '<b>Site suspenso por falta de pagamento.</b> Os clientes veem "temporariamente indisponível" e a gestão está só para leitura.' + (fat ? ' Fatura de ' + brl(fat.valor) + ', vencida em ' + dataBR(fat.vencimento) + '.' : '') + ' Assim que o pagamento for confirmado, tudo volta sozinho.';
  else if (a.aviso === 'suspensa') txt = '<b>Site suspenso pelo suporte</b>' + (a.motivo ? ': ' + esc(a.motivo) : '') + '. A gestão está só para leitura.';
  else txt = '<b>Fatura em atraso:</b> ' + brl(fat.valor) + ', vencida em ' + dataBR(fat.vencimento) + '.' + (a.suspendeEm ? ' Pague até ' + dataBR(a.suspendeEm) + ' para o site não ser suspenso.' : '');
  f.className = 'faixa-conta ' + (a.aviso === 'suspensa' ? 'grave' : '');
  f.innerHTML = '<span>' + txt + '</span>' + pagar;
  f.hidden = false;
}
