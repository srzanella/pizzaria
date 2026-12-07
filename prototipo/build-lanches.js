'use strict';
// Monta o corpo da página do site de HAMBURGUERIA (o equivalente ao que o build.js monta para o index.html da pizza).
// Ordem pensada para a primeira pintura do celular:
//   1. src/lanches/pagina.html até o marcador @@dados-lanche@@ (título, fontes sem bloquear e o CSS da página);
//   2. no marcador: CSS do acompanhamento e da conta (pedidos.css), logos (pp-logos), cardápio (pp-data), efeitos
//      compartilhados (efeitos.js) e a primeira pintura (src/lanches/topo.js, com o desenho do lanche inserido no
//      marcador @@desenho-lanche@@). O servidor acrescenta o CSS do template, o pp-site, o pp-empresa e o pp-marca
//      logo antes do pp-data, ou seja, ainda depois do CSS da página (o template continua valendo por cima);
//   3. o resto do pagina.html, com PPLancheTopo() chamado no marcador @@topo-lanche@@ (logo depois do topo): o lanche,
//      a marca e os textos do topo saem prontos na primeira pintura;
//   4. no fim, os scripts: aparência do site (site-tema.js + fotos-produto.js), pedidos.js, mapa-local.js, conta.js, mesa.js e
//      lanches.js (que usa o desenho de window.PPDesenhoLanche, posto pelo topo.js: o desenho vai uma vez só).
// O build.js chama montaLanches({ src, logos, dados }) e grava dist/lanches.html (com o mesmo <head> do index.html).
//   src   = pasta src/ do protótipo (padrão: a deste arquivo)
//   logos = JSON (texto) ou objeto { h, v, selo } com os logos em data URI (vazio = o site mostra o nome em texto)
//   dados = cardápio da hamburgueria (src/lanches/modelo.json ou o publicado)
// Uso direto, para testar: node build-lanches.js <arquivo-de-saída.html>  (documento completo, com o modelo)
const fs = require('fs');
const path = require('path');

const MARCADOR = '/*@@desenho-lanche@@*/';
const MARCA_DADOS = '<!--@@dados-lanche@@-->';
const MARCA_TOPO = '<!--@@topo-lanche@@-->';
const DESENHO_DO_TOPO = 'const { TIPOS_LANCHE, camadasDoLanche, svgMiniLanche, svgArteLanche, htmlPilhaLanche, desenhaLanche } = window.PPDesenhoLanche;';
const jsonSeguro = (o) => (typeof o === 'string' ? JSON.stringify(JSON.parse(o)) : JSON.stringify(o || {})).replace(/</g, '\\u003c');

function montaLanches({ src, logos, dados } = {}) {
  const dir = src || path.join(__dirname, 'src');
  const ler = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const desenho = ler('lanches/desenho-lanche.js');
  const topo = ler('lanches/topo.js');
  const app = ler('lanches/lanches.js');
  const pagina = ler('lanches/pagina.html');
  if (!app.includes(MARCADOR)) throw new Error('lanches.js: marcador @@desenho-lanche@@ não encontrado');
  if (!topo.includes(MARCADOR)) throw new Error('topo.js: marcador @@desenho-lanche@@ não encontrado');
  if (!pagina.includes(MARCA_DADOS) || !pagina.includes(MARCA_TOPO)) throw new Error('pagina.html: marcadores @@dados-lanche@@ e @@topo-lanche@@ são obrigatórios');
  if (!dados || dados.tipo !== 'hamburgueria') throw new Error('montaLanches: dados precisa ser um cardápio de hamburgueria (tipo "hamburgueria")');
  const blocoDados =
    '<style id="pp-pedidos-css">' + ler('pedidos.css') + '</style>' + // acompanhamento e conta (igual nos dois sites)
    '<style id="pp-loja-css">' + ler('loja-cliente.css') + '</style>' + // faixa do topo e barra de baixo no celular
    '\n<script type="application/json" id="pp-logos">' + jsonSeguro(logos) + '</script>' +
    '\n<script type="application/json" id="pp-data">' + jsonSeguro(dados) + '</script>' +
    '\n<script>\n' + ler('efeitos.js') + '\n</script>' + // efeitos compartilhados (voo até a sacola, festa, imagem para compartilhar)
    '\n<script>\n' + topo.replace(MARCADOR, () => desenho) + '\n</script>\n';
  const fontes = require('./fontes-loja.js').prepara(dir, null).fontes; // fontes servidas por nós (build.js grava os arquivos)
  return pagina.replace('<!--build:fontes-loja-->', () => fontes).replace(MARCA_DADOS, () => blocoDados).replace(MARCA_TOPO, () => '<script>window.PPLancheTopo && PPLancheTopo()</script>') +
    '\n<script>\n' + ler('site-tema.js') + '\n' + ler('fotos-produto.js').replace('PP_FOTOS_CSS', () => JSON.stringify(ler('fotos-produto.css'))) + '\n</script>' + // aparência do site (template, seções e textos): antes do app
    '\n<script>\n' + ler('pedidos.js') + '\n</script>' +
    '\n<script>\n' + ler('pagar.js') + '\n</script>' + // pagar agora (Mercado Pago da loja) no acompanhamento
    '\n<script>\n' + ler('mapa-local.js') + '\n</script>' +
    '\n<script>\n' + ler('extras.js') + '\n</script>' + // pedido agendado, avaliações e fidelidade
    '\n<script>\n' + ler('conta.js') + '\n</script>' +
    '\n<script>\n' + ler('mesa.js') + '\n</script>' + // modo mesa (QR Code na mesa e tablet): só age nas páginas /m/<código> e /tablet
    '\n<script>\n' + ler('loja-cliente.js') + '\n</script>' + // faixa de informações do topo e barra de baixo no celular
    '\n<script>\n' + app.replace(MARCADOR, () => DESENHO_DO_TOPO) + '\n</script>\n';
}

module.exports = montaLanches;

if (require.main === module) {
  const saida = process.argv[2];
  if (!saida) { console.log('Uso: node build-lanches.js <arquivo-de-saída.html>'); process.exit(1); }
  const dados = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'lanches', 'modelo.json'), 'utf8'));
  const corpo = montaLanches({ dados, logos: {} });
  fs.writeFileSync(saida, '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' +
    corpo + '</body></html>\n');
  console.log(saida + ' gerado: ' + (corpo.length / 1024).toFixed(0) + ' KB');
}
