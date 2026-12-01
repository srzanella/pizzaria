'use strict';
/*
 * Templates do site (TEMAS.md): catálogo dos 20 templates, lista de seções com os campos editáveis, validação da
 * configuração que a equipe salva no portal e o que vai para a página (CSS do template, fontes e o bloco pp-site).
 * Lê dist/temas (gerado pelo build.js a partir de src/temas), relendo quando os arquivos mudam.
 *
 * Configuração do site de uma empresa (guardada no banco dela, tabela site_versoes, uma linha por publicação):
 *   { tema, ajustes: { corPrincipal, corDestaque }, secoes: [{ id, ligada, variante, textos: {...} }],
 *     seo: { titulo, descricao, imagem } }
 */
const fs = require('fs');
const path = require('path');

const COR = /^#[0-9a-f]{6}$/i;
const FOTO = (u) => typeof u === 'string' && (/^\/fotos\/[a-f0-9]{24}$/.test(u) || /^https:\/\/[^\s"'<>()]{1,500}$/.test(u));
const limpa = (v, max, linhas) => String(v == null ? '' : v).replace(linhas ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

module.exports = function criaTemas(dir) {
  const cache = new Map();
  function le(nome, json) {
    const f = path.join(dir, nome);
    let st;
    try { st = fs.statSync(f); } catch (e) { return null; }
    const c = cache.get(f);
    if (c && c.mtime === st.mtimeMs) return c.v;
    const t = fs.readFileSync(f, 'utf8');
    const v = json ? JSON.parse(t) : t;
    cache.set(f, { mtime: st.mtimeMs, v });
    return v;
  }
  const catalogo = () => le('catalogo.json', true) || { familias: [], temas: [] };
  const secoes = () => (le('secoes.json', true) || { secoes: [] }).secoes;
  const tema = (id) => catalogo().temas.find((t) => t.id === id) || catalogo().temas[0] || { id: 'forno-tradicional', fontes: '' };
  const secoesDo = (tipo) => secoes().filter((s) => s.tipos.includes(tipo));

  // fotos reais dos produtos: no detalhe (padrão, o cardápio segue desenhado), no cartão (com moldura) ou desligadas
  const MODOS_FOTO = ['detalhe', 'cartao', 'desligado'];

  // o que a página recebe: a configuração salva (ou nada) completada com as seções que faltam, na ordem salva
  function efetivo(salvo, tipo, marca) {
    const s = salvo || {};
    const t = tema(s.tema || 'forno-tradicional');
    const lista = secoesDo(tipo);
    const salvas = Array.isArray(s.secoes) ? s.secoes : [];
    const ordem = [];
    for (const x of salvas) { const def = lista.find((d) => d.id === x.id); if (def && !ordem.some((o) => o.def.id === x.id)) ordem.push({ def, x }); }
    for (const def of lista) if (!ordem.some((o) => o.def.id === def.id)) ordem.push({ def, x: null });
    // topo sempre primeiro e rodapé sempre por último
    ordem.sort((a, b) => (a.def.id === 'hero' ? -1 : b.def.id === 'hero' ? 1 : a.def.id === 'rodape' ? 1 : b.def.id === 'rodape' ? -1 : 0));
    const m = marca || {};
    // a cor que o cliente escolheu na gestão (antes dos templates) só vale no visual original; os templates têm as suas
    const ajustes = s.ajustes || (t.id === 'forno-tradicional' && (m.cor || m.corDestaque) ? { corPrincipal: m.cor || '', corDestaque: m.corDestaque || '' } : {});
    return {
      tema: t.id, tipo, ajustes: { corPrincipal: ajustes.corPrincipal || '', corDestaque: ajustes.corDestaque || '' },
      secoes: ordem.map(({ def, x }) => ({
        id: def.id, obrigatoria: !!def.obrigatoria,
        ligada: def.obrigatoria ? true : x ? x.ligada !== false : def.ligadaPadrao !== false,
        variante: x && x.variante ? x.variante : def.id === 'hero' ? t.hero || 'ilustracao' : '',
        textos: (x && x.textos) || {}
      })),
      fotos: MODOS_FOTO.includes(s.fotos) ? s.fotos : 'detalhe',
      seo: s.seo || {}
    };
  }

  // confere e limpa o que veio do portal (devolve a configuração limpa ou lança com a mensagem)
  function valida(d, tipo) {
    if (!d || typeof d !== 'object') throw new Error('configuração inválida');
    if (!catalogo().temas.some((t) => t.id === d.tema)) throw new Error('template desconhecido');
    const lista = secoesDo(tipo);
    const aj = d.ajustes || {};
    const out = { tema: d.tema, ajustes: {}, secoes: [], fotos: MODOS_FOTO.includes(d.fotos) ? d.fotos : 'detalhe', seo: {} };
    for (const k of ['corPrincipal', 'corDestaque']) if (aj[k]) { if (!COR.test(aj[k])) throw new Error('Cor inválida: use #RRGGBB'); out.ajustes[k] = aj[k]; }
    for (const x of Array.isArray(d.secoes) ? d.secoes : []) {
      const def = lista.find((s) => s.id === (x && x.id));
      if (!def || out.secoes.some((s) => s.id === def.id)) continue;
      const textos = {};
      for (const c of def.campos) {
        const v = x.textos ? x.textos[c.k] : undefined;
        if (v === undefined || v === null || v === '') continue;
        if (c.tipo === 'foto') { if (FOTO(v)) textos[c.k] = v; else throw new Error(def.nome + ': foto inválida'); }
        else if (c.tipo === 'fotos') textos[c.k] = (Array.isArray(v) ? v : []).filter(FOTO).slice(0, c.max || 8);
        else if (c.tipo === 'depoimentos') textos[c.k] = (Array.isArray(v) ? v : []).slice(0, c.max || 6).map((i) => ({ nome: limpa(i && i.nome, 60), texto: limpa(i && i.texto, 400, true) })).filter((i) => i.texto);
        else if (c.tipo === 'perguntas') textos[c.k] = (Array.isArray(v) ? v : []).slice(0, c.max || 12).map((i) => ({ p: limpa(i && i.p, 160), r: limpa(i && i.r, 800, true) })).filter((i) => i.p && i.r);
        else textos[c.k] = limpa(v, c.max || 400, c.tipo === 'longo');
      }
      const variante = def.variantes && def.variantes.some(([v]) => v === x.variante) ? x.variante : undefined;
      out.secoes.push(Object.assign({ id: def.id, ligada: def.obrigatoria ? true : x.ligada !== false, textos }, variante ? { variante } : {}));
    }
    const seo = d.seo || {};
    out.seo = { titulo: limpa(seo.titulo, 70), descricao: limpa(seo.descricao, 170) };
    if (seo.imagem) { if (!FOTO(seo.imagem)) throw new Error('Imagem de compartilhamento inválida'); out.seo.imagem = seo.imagem; }
    return out;
  }

  // textos que o app escreve sozinho (frase, selo, bordão, quem faz, perguntas extras): vão no pp-marca
  function paraMarca(ef) {
    const t = (id, k) => { const s = ef.secoes.find((x) => x.id === id); return s && s.ligada !== false ? s.textos[k] : undefined; };
    const faixa = ef.secoes.find((x) => x.id === 'faixa');
    const faqs = t('faq', 'perguntas');
    return { frase: t('hero', 'texto') || '', selo: t('hero', 'selo') || '', bordao: (faixa && faixa.textos.bordao) || '', historia: t('rodape', 'historia') || '', faq: Array.isArray(faqs) ? faqs : [] };
  }

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // CSS e fontes do template (vão no corpo da página, depois do estilo dela, para valer por cima)
  function estilo(temaId) {
    const t = tema(temaId);
    const css = (le('base.css') || '') + '\n' + (le(t.id + '.css') || '');
    // fontes do template sem bloquear a primeira pintura (o texto sai na fonte de reserva e troca quando chegam)
    const url = 'https://fonts.googleapis.com/css2?' + esc(t.fontes) + '&amp;display=swap';
    const fontes = t.fontes ? '<link rel="preload" as="style" href="' + url + '" onload="this.onload=null;this.rel=\'stylesheet\'"><noscript><link rel="stylesheet" href="' + url + '"></noscript>\n' : '';
    return fontes + '<style id="pp-tema">' + css.replace(/<\/style/gi, '<\\/style') + '</style>\n';
  }
  // título, descrição e imagem de compartilhamento (Google, WhatsApp, redes)
  function seo(html, ef, nome, origem) {
    const s = ef.seo || {};
    const titulo = s.titulo || nome;
    html = html.replace(/<title>[\s\S]*?<\/title>/, () => '<title>' + esc(titulo) + '</title>');
    const img = s.imagem ? (s.imagem.startsWith('/') ? origem + s.imagem : s.imagem) : '';
    const meta = (s.descricao ? '<meta name="description" content="' + esc(s.descricao) + '">' : '') +
      '<meta property="og:title" content="' + esc(titulo) + '">' + (s.descricao ? '<meta property="og:description" content="' + esc(s.descricao) + '">' : '') +
      (img ? '<meta property="og:image" content="' + esc(img) + '">' : '') + '<meta property="og:type" content="website">';
    return html.includes('</head>') ? html.replace('</head>', () => meta + '</head>') : html;
  }

  return { catalogo, secoes, secoesDo, tema, efetivo, valida, paraMarca, estilo, seo };
};
