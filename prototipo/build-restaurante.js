'use strict';
// Monta o corpo da página do site de RESTAURANTE (lanchonete, marmitaria, prato do dia, açaí...). Reaproveita a página
// da hamburgueria (src/lanches/pagina.html: o mesmo CSS, os mesmos ids, o mesmo checkout) e troca:
//   - os textos que falam de lanche (lista TEXTOS abaixo: se a página da hamburgueria mudar um deles, o build avisa);
//   - no marcador @@dados-lanche@@: o CSS do restaurante (src/restaurante/restaurante.css), as ilustrações
//     (src/restaurante/ilustra.js) e a primeira pintura (src/restaurante/topo.js), sem o desenho do lanche;
//   - no fim: src/restaurante/restaurante.js no lugar do lanches.js (os outros scripts são os mesmos: pedidos, pagar,
//     mapa, extras, conta, mesa e loja-cliente; também o CSS da faixa do topo e da barra do celular e as fontes servidas por nós).
// O build.js chama montaRestaurante({ src, logos, dados }) e grava dist/restaurante.html.
// Uso direto, para testar: node build-restaurante.js <arquivo-de-saída.html>  (documento completo, com o modelo)
const fs = require('fs');
const path = require('path');

const MARCA_DADOS = '<!--@@dados-lanche@@-->';
const MARCA_TOPO = '<!--@@topo-lanche@@-->';
const jsonSeguro = (o) => (typeof o === 'string' ? JSON.stringify(JSON.parse(o)) : JSON.stringify(o || {})).replace(/</g, '\\u003c');
// [de, para]: cada "de" precisa existir na página da hamburgueria
const TEXTOS = [
  ['<title>Hamburgueria</title>', '<title>Restaurante</title>'],
  ['<span id="heroSeloT">Lanches montados na hora</span>', '<span id="heroSeloT">Comida feita na hora</span>'],
  ['<h1 id="h1">Lanche do seu jeito. <em>Na hora.</em></h1>', '<h1 id="h1">Comida boa, <em>do seu jeito.</em></h1>'],
  ['Tire o que não curte, capriche nos adicionais e veja o lanche montado antes de pedir. O pedido cai direto no nosso WhatsApp.', 'Escolha o tamanho, os acompanhamentos e os adicionais do seu jeito. O pedido cai direto no nosso WhatsApp.'],
  ['>Ver combos</a>', '>Ver destaques</a>'],
  ['aria-label="Personalizar este lanche"', 'aria-label="Escolher este item"'],
  ['<h2 id="h-combos">Lanche, porção e bebida. Preço fechado.</h2>', '<h2 id="h-combos">Os pedidos que mais saem.</h2>'],
  ['<p>Escolha o lanche do combo, ajuste do seu jeito e complete com o acompanhamento e a bebida.</p>', '<p>Combos de preço fechado e os destaques da casa. Toque para escolher as opções.</p>'],
  ['<h2 id="h-card">Escolha, personalize, peça.</h2>', '<h2 id="h-card">Escolha, ajuste, peça.</h2>'],
  ['<p>Toque no lanche para tirar ingredientes, pôr adicionais e escolher o ponto da carne.</p>', '<p>Toque no item para escolher o tamanho, os acompanhamentos e os adicionais.</p>'],
  ['<span class="sr">Buscar lanche ou ingrediente</span>', '<span class="sr">Buscar no cardápio</span>'],
  ['placeholder="Buscar lanche ou ingrediente"', 'placeholder="Buscar no cardápio"'],
  ['<h2 id="h-final">Bateu a fome? <em>Monta o seu.</em></h2>', '<h2 id="h-final">Bateu a fome? <em>Pede agora.</em></h2>'],
  ['Escolhe, ajusta, vê como fica e manda.', 'Escolhe, ajusta do seu jeito e manda.']
];
const TODOS = [['Escolher meu lanche <span', 'Ver o cardápio <span']]; // aparece mais de uma vez (topo e chamada final)

function montaRestaurante({ src, logos, dados } = {}) {
  const dir = src || path.join(__dirname, 'src');
  const ler = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  let pagina = ler('lanches/pagina.html');
  if (!pagina.includes(MARCA_DADOS) || !pagina.includes(MARCA_TOPO)) throw new Error('lanches/pagina.html: marcadores @@dados-lanche@@ e @@topo-lanche@@ são obrigatórios');
  if (!dados || dados.tipo !== 'restaurante') throw new Error('montaRestaurante: dados precisa ser um cardápio de restaurante (tipo "restaurante")');
  for (const [de, para] of TEXTOS) {
    if (!pagina.includes(de)) throw new Error('build-restaurante: a página da hamburgueria não tem mais "' + de + '" (ajuste a lista TEXTOS)');
    pagina = pagina.replace(de, () => para);
  }
  for (const [de, para] of TODOS) {
    if (!pagina.includes(de)) throw new Error('build-restaurante: a página da hamburgueria não tem mais "' + de + '"');
    pagina = pagina.split(de).join(para);
  }
  const blocoDados =
    '<style id="pp-restaurante-css">' + ler('restaurante/restaurante.css') + '</style>' +
    '<style id="pp-pedidos-css">' + ler('pedidos.css') + '</style>' +
    '<style id="pp-loja-css">' + ler('loja-cliente.css') + '</style>' + // faixa do topo e barra de baixo no celular
    '\n<script type="application/json" id="pp-logos">' + jsonSeguro(logos) + '</script>' +
    '\n<script type="application/json" id="pp-data">' + jsonSeguro(dados) + '</script>' +
    '\n<script>\n' + ler('efeitos.js') + '\n</script>' +
    '\n<script>\n' + ler('restaurante/ilustra.js') + '\n' + ler('restaurante/topo.js') + '\n</script>\n';
  const fontes = require('./fontes-loja.js').prepara(dir, null).fontes; // fontes servidas por nós (build.js grava os arquivos)
  return pagina.replace('<!--build:fontes-loja-->', () => fontes).replace(MARCA_DADOS, () => blocoDados).replace(MARCA_TOPO, () => '<script>window.PPLancheTopo && PPLancheTopo()</script>') +
    '\n<script>\n' + ler('site-tema.js') + '\n' + ler('fotos-produto.js').replace('PP_FOTOS_CSS', () => JSON.stringify(ler('fotos-produto.css'))) + '\n</script>' +
    '\n<script>\n' + ler('pedidos.js') + '\n</script>' +
    '\n<script>\n' + ler('pagar.js') + '\n</script>' + // pagar agora (Mercado Pago da loja) no acompanhamento
    '\n<script>\n' + ler('mapa-local.js') + '\n</script>' +
    '\n<script>\n' + ler('extras.js') + '\n</script>' + // pedido agendado, avaliações e fidelidade
    '\n<script>\n' + ler('conta.js') + '\n</script>' +
    '\n<script>\n' + ler('mesa.js') + '\n</script>' +
    '\n<script>\n' + ler('loja-cliente.js') + '\n</script>' + // faixa de informações do topo e barra de baixo no celular
    '\n<script>\n' + ler('restaurante/restaurante.js') + '\n</script>\n';
}

module.exports = montaRestaurante;

if (require.main === module) {
  const saida = process.argv[2];
  if (!saida) { console.log('Uso: node build-restaurante.js <arquivo-de-saída.html>'); process.exit(1); }
  const dados = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'restaurante', 'modelo.json'), 'utf8'));
  const corpo = montaRestaurante({ dados, logos: {} });
  fs.writeFileSync(saida, '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' +
    corpo + '</body></html>\n');
  console.log(saida + ' gerado: ' + (corpo.length / 1024).toFixed(0) + ' KB');
}
