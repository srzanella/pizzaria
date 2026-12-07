'use strict';
// Fontes (e bibliotecas) das LOJAS servidas pelo nosso servidor, em /_loja/<nome>.<hash>.<ext> (cache de 1 ano):
//   - Fraunces 800-900 e Plus Jakarta Sans 400-800, só o alfabeto latino (os mesmos arquivos da página do produto,
//     src/produto/fontes/, licença SIL OFL: ver LICENCAS.txt), com unicode-range e pré-carregadas;
//   - fontes de reserva (Georgia/Times e Arial/Roboto do aparelho) com size-adjust e alturas acertadas, para o texto
//     não mudar de largura nem de quebra quando a fonte chega (a troca era o maior salto de layout da loja);
//   - GSAP e ScrollTrigger: se os arquivos estiverem em src/vendor/ (gsap.min.js e ScrollTrigger.min.js, 3.12.5),
//     saem daqui com hash; sem eles, a página continua buscando no cdnjs, como antes.
// O build.js e o build-lanches.js trocam o marcador <!--build:fontes-loja--> do <head> pelo bloco abaixo e o
// <!--build:gsap--> (só a pizza) pelos <script> do GSAP. O servidor (loja.js) tira o pré-carregamento quando o
// template da loja tem fontes próprias.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const LATINO = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const CDN = ['https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js'];

// reserva = fonte do aparelho com a largura e as alturas da fonte da página. Ajuste = largura média da fonte ÷ a da
// reserva (medido no texto da loja: títulos em Fraunces 800-900 e o corpo em Jakarta); alturas (ascent/descent) da
// fonte, em % do tamanho, divididas pelo ajuste.
const SANS = ['Arial', 'ArialMT', 'Roboto', 'Roboto-Regular'], SANS_B = ['Arial Bold', 'Arial-BoldMT', 'Roboto Bold', 'Roboto-Bold'];
const SERIF_B = ['Georgia Bold', 'Georgia-Bold', 'Noto Serif Bold', 'NotoSerif-Bold'];
const SERIF_T = ['Times New Roman Bold', 'TimesNewRomanPS-BoldMT', 'Liberation Serif Bold', 'LiberationSerif-Bold'];
const reserva = (familia, peso, locais, ajuste, asc, desc) => '@font-face{font-family:"' + familia + '";src:' + locais.map((n) => 'local("' + n + '")').join(',') +
  ';font-weight:' + peso + ';size-adjust:' + ajuste + '%;ascent-override:' + ((asc / ajuste) * 100).toFixed(2) + '%;descent-override:' + ((desc / ajuste) * 100).toFixed(2) + '%;line-gap-override:0%}';
const RESERVAS = [
  ...[[400, SANS, 104.2], [500, SANS, 105.19], [600, SANS_B, 99.63], [700, SANS_B, 100.51], [800, SANS_B, 101.35]].map(([p, l, a]) => reserva('Jakarta Reserva', p, l, a, 104, 22)),
  // Fraunces 800-900: Georgia Bold (ou a Noto Serif do Android) fica ~4% mais larga; a Times, ~15% mais estreita
  reserva('Fraunces Reserva', '700 900', SERIF_B, 96.2, 98, 26),
  reserva('Fraunces Reserva Times', '700 900', SERIF_T, 115, 98, 26),
  // em corpo grande a Fraunces fica mais estreita (eixo de tamanho óptico): o título do topo no computador (72-96 px)
  // tem reservas próprias, senão a reserva quebra uma linha a mais e o topo encolhe quando a fonte chega
  reserva('Fraunces Reserva Media', '700 900', SERIF_B, 90.4, 98, 26),
  reserva('Fraunces Reserva Times Media', '700 900', SERIF_T, 109, 98, 26),
  reserva('Fraunces Reserva Grande', '700 900', SERIF_B, 82, 98, 26),
  reserva('Fraunces Reserva Times Grande', '700 900', SERIF_T, 99, 98, 26)
].join('');
// só com a Fraunces da loja (o bloco sai junto com o pré-carregamento quando o template traz fontes próprias)
const TITULO = (t) => 'html .hero h1{font-family:"Fraunces","Fraunces Reserva ' + t + '","Fraunces Reserva Times ' + t + '",Georgia,serif}';
const RESERVA_TITULO = '<style>@media (min-width:861px){' + TITULO('Media') + '}@media (min-width:1200px){' + TITULO('Grande') + '}</style>';

function prepara(src, dist) {
  const saida = dist && path.join(dist, 'loja');
  if (saida) { fs.rmSync(saida, { recursive: true, force: true }); fs.mkdirSync(saida, { recursive: true }); }
  const grava = (base, ext, buf) => {
    const nome = base + '.' + crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10) + '.' + ext;
    if (saida) fs.writeFileSync(path.join(saida, nome), buf);
    return '/_loja/' + nome;
  };
  const fonte = (arq) => grava(arq, 'woff2', fs.readFileSync(path.join(src, 'produto', 'fontes', arq + '.woff2')));
  const F = { fraunces: fonte('fraunces'), jakarta: fonte('jakarta') };
  const face = (familia, url, extra) => '@font-face{font-family:"' + familia + '";src:url(' + url + ') format("woff2");' + extra + 'font-display:swap;unicode-range:' + LATINO + '}';
  const fontes = '<!--fontes-loja-->' + [F.fraunces, F.jakarta].map((u) => '<link rel="preload" as="font" type="font/woff2" href="' + u + '" crossorigin>').join('') + RESERVA_TITULO + '<!--/fontes-loja-->' +
    '<style id="pp-fontes">' + face('Fraunces', F.fraunces, 'font-weight:800 900;') + face('Plus Jakarta Sans', F.jakarta, 'font-weight:400 800;') + RESERVAS + '</style>';
  const vendor = (f) => path.join(src, 'vendor', f);
  const local = fs.existsSync(vendor('gsap.min.js')) && fs.existsSync(vendor('ScrollTrigger.min.js'));
  const gsap = local ? [grava('gsap', 'js', fs.readFileSync(vendor('gsap.min.js'))), grava('scrolltrigger', 'js', fs.readFileSync(vendor('ScrollTrigger.min.js')))] : CDN;
  return {
    fontes,
    gsap,
    gsapLocal: local,
    preloadGsap: gsap.map((u) => '<link rel="preload" as="script" href="' + u + '">').join('\n'),
    scriptsGsap: gsap.map((u) => '<script src="' + u + '"></script>').join('\n')
  };
}

module.exports = { prepara, LATINO };
