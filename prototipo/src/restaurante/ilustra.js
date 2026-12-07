/* Ilustrações do site de RESTAURANTE: o produto sem foto ganha um desenho simples, escolhido pelo campo "ilustra"
   do produto (cardapio-restaurante.js: ILUSTRAS) ou, sem ele, pelas palavras do nome e da categoria. Tudo em SVG
   pequeno (viewBox 0 0 120 120), sem imagem externa; as cores principais seguem a marca quando faz sentido.

   window.PPIlustra = { tipoDe(p, catNome), svg(tipo, cor), doProduto(p, D, cor) } */
(function () {
  'use strict';
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const sombra = '<ellipse cx="60" cy="104" rx="42" ry="7" fill="#3C220E" opacity=".13"/>';
  const prato = (miolo) => sombra + '<ellipse cx="60" cy="70" rx="50" ry="30" fill="#fff" stroke="#E6DCCB" stroke-width="2"/><ellipse cx="60" cy="68" rx="38" ry="21" fill="#F6F0E4"/>' + miolo;
  const arroz = '<ellipse cx="44" cy="64" rx="16" ry="10" fill="#FBF8F0" stroke="#E9E1CF" stroke-width="1.5"/><g fill="#E9E1CF"><circle cx="38" cy="62" r="1.3"/><circle cx="46" cy="60" r="1.3"/><circle cx="50" cy="66" r="1.3"/><circle cx="40" cy="68" r="1.3"/></g>';
  const feijao = '<ellipse cx="66" cy="58" rx="13" ry="8" fill="#5A2E1B"/><g fill="#7A4226"><circle cx="62" cy="57" r="2"/><circle cx="69" cy="56" r="2"/><circle cx="66" cy="61" r="2"/></g>';
  const salada = '<path d="M70 74c4-8 14-10 20-4-2 8-12 11-20 4z" fill="#5BAA3C"/><path d="M76 78c6-4 14-2 16 4-6 4-13 3-16-4z" fill="#7CC250"/><circle cx="84" cy="70" r="4" fill="#D63A2B"/>';
  const carne = '<path d="M40 76c2-7 14-10 24-7s12 9 8 12-16 4-24 2-9-3-8-7z" fill="#8B4A2B"/><path d="M46 75c6-3 14-3 20 0" stroke="#B36A43" stroke-width="2" fill="none" stroke-linecap="round"/>';
  const D = {
    prato: () => prato(arroz + feijao + carne + salada),
    marmita: () => sombra + '<rect x="18" y="40" width="84" height="54" rx="8" fill="#D9DEE3" stroke="#B8C0C8" stroke-width="2"/><rect x="24" y="46" width="72" height="42" rx="5" fill="#F4F1EA"/>' +
      '<path d="M24 66h72M60 46v20" stroke="#D9DEE3" stroke-width="2"/>' + arroz.replace(/cx="(\d+)" cy="(\d+)"/g, (m, x, y) => 'cx="' + (+x - 4) + '" cy="' + (+y - 8) + '"') +
      '<ellipse cx="78" cy="56" rx="13" ry="7" fill="#5A2E1B"/>' + '<path d="M32 80c2-6 12-8 20-6s10 7 7 9-13 3-20 2-8-2-7-5z" fill="#8B4A2B"/><path d="M66 80c4-6 14-7 22-3-2 6-14 8-22 3z" fill="#5BAA3C"/>' +
      '<path d="M16 38h88l-4-6H20z" fill="#C3CAD1"/>',
    acai: (cor) => sombra + '<path d="M28 44h64l-7 52a8 8 0 0 1-8 7H43a8 8 0 0 1-8-7z" fill="#fff" stroke="#E2D6E8" stroke-width="2"/><path d="M31 52h58l-5 40H36z" fill="#4B1F4F"/>' +
      '<ellipse cx="60" cy="44" rx="34" ry="9" fill="#5E2A63"/><path d="M38 40c4-10 14-12 22-6 8-6 18-4 22 6" fill="#6B3070"/><circle cx="48" cy="36" r="5" fill="#E9435A"/><circle cx="62" cy="32" r="4" fill="#F2D16B"/><circle cx="74" cy="37" r="5" fill="' + (cor || '#F2C14E') + '"/>' +
      '<path d="M52 40l4-6M68 40l-3-6" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M78 26l10-14" stroke="#F28C28" stroke-width="4" stroke-linecap="round"/>',
    salgado: () => sombra + '<path d="M36 92c-6-20 6-50 24-58 18 8 30 38 24 58z" fill="#D98A33"/><path d="M42 88c-3-15 6-38 18-46" stroke="#F0B061" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>' +
      '<path d="M54 36c2-6 10-6 12 0" stroke="#B86E23" stroke-width="3" fill="none" stroke-linecap="round"/><g fill="#B86E23" opacity=".6"><circle cx="52" cy="70" r="1.6"/><circle cx="66" cy="62" r="1.6"/><circle cx="62" cy="80" r="1.6"/><circle cx="72" cy="76" r="1.6"/></g>',
    pastel: () => sombra + '<path d="M14 80c0-22 20-40 46-40s46 18 46 40c-14 8-78 8-92 0z" fill="#E7B04C"/><path d="M14 80c14 8 78 8 92 0" stroke="#C98A2B" stroke-width="5" fill="none" stroke-dasharray="3 5" stroke-linecap="round"/>' +
      '<g fill="#F7D07E"><circle cx="42" cy="58" r="3"/><circle cx="60" cy="52" r="2.4"/><circle cx="78" cy="60" r="3"/><circle cx="54" cy="68" r="2"/><circle cx="70" cy="70" r="2.4"/></g>',
    suco: (cor) => sombra + '<path d="M36 30h48l-6 70a6 6 0 0 1-6 5H48a6 6 0 0 1-6-5z" fill="#fff" stroke="#E6E0D6" stroke-width="2"/><path d="M39 46h42l-4 50H43z" fill="' + (cor || '#F28C28') + '"/>' +
      '<path d="M43 52c10 3 22 3 34 0" stroke="#fff" stroke-width="2" opacity=".4" fill="none"/><path d="M66 30l8-20" stroke="#E2504C" stroke-width="4" stroke-linecap="round"/><circle cx="84" cy="34" r="10" fill="#F6C343"/><circle cx="84" cy="34" r="6" fill="#FAD97A"/>',
    refri: (cor) => sombra + '<rect x="40" y="22" width="40" height="80" rx="7" fill="' + (cor || '#C8102E') + '"/><rect x="42" y="18" width="36" height="8" rx="4" fill="#C9CDD2"/><rect x="42" y="98" width="36" height="7" rx="3.5" fill="#B5BAC0"/>' +
      '<path d="M40 50c13 6 27-6 40 0v14c-13-6-27 6-40 0z" fill="#fff" opacity=".85"/><path d="M48 30v62" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".3"/>',
    agua: () => sombra + '<path d="M50 10h20v12c0 5 10 9 10 18v56a8 8 0 0 1-8 8H48a8 8 0 0 1-8-8V40c0-9 10-13 10-18z" fill="#9CCFEF" opacity=".75"/><rect x="49" y="6" width="22" height="8" rx="3" fill="#2F7FC1"/>' +
      '<path d="M40 56h40v18H40z" fill="#fff" opacity=".9"/><path d="M50 30c-3 4-4 9-4 14" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"/>',
    porcao: () => sombra + '<path d="M14 76h92l-10 22H24z" fill="#B8532F"/><path d="M14 76h92" stroke="#8F3D21" stroke-width="3"/>' +
      '<g stroke-linecap="round" stroke-width="7"><path d="M30 74l-6-26M42 72l-2-32M54 72l3-30M66 72l6-28M78 74l9-24M90 76l8-18" stroke="#F2C14E"/></g><g stroke-linecap="round" stroke-width="2.2" stroke="#E0A62E"><path d="M30 74l-6-26M54 72l3-30M78 74l9-24"/></g>',
    sobremesa: () => sombra + '<ellipse cx="60" cy="88" rx="40" ry="12" fill="#fff" stroke="#E6DCCB" stroke-width="2"/><path d="M30 84V60c0-12 60-12 60 0v24c-10 8-50 8-60 0z" fill="#F2C36B"/>' +
      '<ellipse cx="60" cy="58" rx="30" ry="9" fill="#9C5A22"/><path d="M34 58c4 8 8 0 12 8s8-2 12 6 8-4 12 4 8-2 12-6" stroke="#9C5A22" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="60" cy="48" r="6" fill="#D63A2B"/>',
    salada: () => sombra + '<path d="M14 64h92c-2 22-22 36-46 36S16 86 14 64z" fill="#fff" stroke="#E6DCCB" stroke-width="2"/>' +
      '<path d="M22 64c4-14 16-20 26-14 6-12 22-12 28 0 10-6 22 0 24 14z" fill="#5BAA3C"/><path d="M30 64c4-8 12-10 18-6M64 64c4-8 12-10 18-4" stroke="#7CC250" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<circle cx="46" cy="58" r="6" fill="#D63A2B"/><circle cx="72" cy="56" r="5" fill="#D63A2B"/><ellipse cx="60" cy="60" rx="6" ry="4" fill="#F6E08A"/>',
    caldo: () => sombra + '<path d="M16 58h88c0 24-20 40-44 40S16 82 16 58z" fill="#B5532E"/><ellipse cx="60" cy="58" rx="44" ry="10" fill="#E0873D"/>' +
      '<g fill="#F6D27A"><circle cx="44" cy="58" r="3"/><circle cx="66" cy="56" r="2.6"/><circle cx="78" cy="60" r="2.4"/></g><path d="M46 44c-4-6 4-10 0-16M60 42c-4-6 4-10 0-16M74 44c-4-6 4-10 0-16" stroke="#CDBFAA" stroke-width="3" fill="none" stroke-linecap="round"/>',
    lanche: () => sombra + '<path d="M22 84h76a6 6 0 0 1-6 10H28a6 6 0 0 1-6-10z" fill="#D69440"/><rect x="18" y="68" width="84" height="14" rx="7" fill="#5E2E16"/><path d="M18 66h84l-8 10-8-6-9 8-9-7-10 8-9-8-10 7-8-6-7 6z" fill="#F4C430"/>' +
      '<path d="M16 62c6-5 10 4 16-1s10 4 16-1 10 4 16-1 10 4 16-1 10 4 16-1v6H16z" fill="#4FA83D"/><path d="M20 58c0-28 80-28 80 0z" fill="#E2A24C"/><g fill="#FBEBC7"><ellipse cx="44" cy="44" rx="3" ry="1.7"/><ellipse cx="60" cy="40" rx="3" ry="1.7"/><ellipse cx="74" cy="46" rx="3" ry="1.7"/></g>',
    cafe: () => sombra + '<path d="M28 50h56v30a20 20 0 0 1-20 20H48a20 20 0 0 1-20-20z" fill="#fff" stroke="#E6DCCB" stroke-width="2"/><path d="M84 58h6a10 10 0 0 1 0 20h-6" stroke="#E6DCCB" stroke-width="5" fill="none"/>' +
      '<ellipse cx="56" cy="52" rx="26" ry="5" fill="#6B3E26"/><path d="M46 40c-4-6 4-10 0-16M60 38c-4-6 4-10 0-16" stroke="#CDBFAA" stroke-width="3" fill="none" stroke-linecap="round"/>',
    combo: (cor) => sombra + '<path d="M18 92h84" stroke="#E6DCCB" stroke-width="3"/>' +
      '<g transform="translate(-14 10) scale(.8)">' + '<path d="M22 84h76a6 6 0 0 1-6 10H28a6 6 0 0 1-6-10z" fill="#D69440"/><rect x="18" y="68" width="84" height="14" rx="7" fill="#5E2E16"/><path d="M16 62c6-5 10 4 16-1s10 4 16-1 10 4 16-1 10 4 16-1 10 4 16-1v6H16z" fill="#4FA83D"/><path d="M20 58c0-28 80-28 80 0z" fill="#E2A24C"/></g>' +
      '<rect x="78" y="34" width="24" height="56" rx="5" fill="' + (cor || '#C8102E') + '"/><rect x="80" y="31" width="20" height="5" rx="2.5" fill="#C9CDD2"/><path d="M78 54c8 4 16-4 24 0v8c-8-4-16 4-24 0z" fill="#fff" opacity=".85"/>'
  };
  const PALAVRAS = [
    ['acai', /acai|cupua/], ['suco', /suco|vitamina|limonada|laranjada/], ['agua', /agua/], ['refri', /refri|coca|guarana|lata|cerveja|soda|cola/],
    ['cafe', /cafe|capuccino|cappuccino|cha\b/], ['pastel', /pastel/], ['salgado', /coxinha|salgad|esfiha|kibe|quibe|empada|risole|enroladinho|bolinha/],
    ['sobremesa', /pudim|doce|sobremesa|torta|bolo|brownie|mousse|sorvete|brigadeiro|petit/], ['caldo', /caldo|sopa/],
    ['porcao', /porcao|fritas|batata|mandioca|calabresa acebolada|isca|frango a passarinho/], ['lanche', /lanche|x-|burger|hamburg|sanduiche|misto|bauru|beirute/],
    ['marmita', /marmita|marmitex|quentinha/], ['salada', /salada|fit|bowl|poke/], ['combo', /combo/], ['prato', /prato|executivo|parmegiana|feijoada|bife|file|strogonoff|lasanha|peixe/]
  ];
  function tipoDe(p, catNome) {
    if (p && p.ilustra && D[p.ilustra]) return p.ilustra;
    const n = norm((p && p.nome) + ' ' + (catNome || ''));
    const achou = PALAVRAS.find(([, re]) => re.test(n));
    return achou ? achou[0] : 'prato';
  }
  const COR_BEBIDA = (n) => (/zero|diet/.test(n) ? '#1D1D1F' : /guarana/.test(n) ? '#1E7B34' : /uva/.test(n) ? '#6B2D5C' : /limao|limonada/.test(n) ? '#8BC34A' : /morango/.test(n) ? '#E2405A' : /maracuja|manga/.test(n) ? '#F2B233' : null);
  function svg(tipo, cor) { return '<svg viewBox="0 0 120 120" aria-hidden="true">' + (D[tipo] || D.prato)(cor) + '</svg>'; }
  function doProduto(p, dados, cor) {
    const cat = ((dados && dados.categorias) || []).find((c) => c && p && c.id === p.cat);
    const t = tipoDe(p, cat && cat.nome);
    return svg(t, ['suco', 'refri'].includes(t) ? COR_BEBIDA(norm(p && p.nome)) || cor : cor);
  }
  window.PPIlustra = { tipoDe, svg, doProduto, TIPOS: Object.keys(D) };
})();
