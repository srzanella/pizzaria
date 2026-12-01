// Página do produto (conheca.<domínio base>): monta dist/produto.html a partir de src/produto/ e as peças com hash no
// nome em dist/produto/ (a arte desenhada, carregada sob demanda, e a imagem de compartilhamento). O build.js chama no
// fim; o servidor (vitrine.js) põe na página o nome, a frase, o contato, os planos e as perguntas.
const fs = require('fs');
const path = require('path');

// sabores do cardápio modelo que mostram bem o desenho (nome curto para os botões)
const SABORES = [['calabresa-especial', 'Calabresa'], ['mussarela', 'Mussarela'], ['portuguesa', 'Portuguesa'], ['frango-requeijao', 'Frango'], ['quatro-queijos', '4 queijos'], ['pepperoni', 'Pepperoni'], ['rucula', 'Rúcula'], ['vegetariana', 'Vegetariana'], ['brigadeiro', 'Brigadeiro'], ['morango-ninho', 'Morango']];
const LANCHES = ['x-bacon', 'cheddar-melt', 'duplo-smash', 'crispy-chicken', 'x-tudo'];
const EXTRAS = ['ad-bacon', 'ad-cheddar', 'ad-ovo', 'ad-crispy', 'ad-jalapeno'];

module.exports = function buildProduto({ src, dist, ler, crypto }) {
  const dir = path.join(src, 'produto');
  if (!fs.existsSync(path.join(dir, 'produto.html'))) return;
  const saida = path.join(dist, 'produto');
  fs.rmSync(saida, { recursive: true, force: true });
  fs.mkdirSync(saida, { recursive: true });
  const hash = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
  const grava = (base, ext, buf) => { const nome = base + '.' + hash(buf) + '.' + ext; fs.writeFileSync(path.join(saida, nome), buf); return '/_produto/' + nome; };
  const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

  // a arte: desenho da pizza e do lanche (o mesmo código do site) e o pizzaiolo, num arquivo só, com hash
  const dados = JSON.parse(ler('data.json'));
  const sabores = SABORES.map(([id, curto]) => { const s = dados.sabores.find((x) => x.id === id); return s && Object.assign({ id: s.id, nome: s.nome, cat: s.cat, ing: s.ing, curto }, s.visual ? { visual: s.visual } : {}); }).filter(Boolean);
  const pizza = { config: { fatias: (dados.config || {}).fatias || { broto: 4, grande: 8 } }, sabores, bordas: dados.bordas || [] };
  const modeloLanche = JSON.parse(ler('lanches/modelo.json'));
  const lanche = {
    ingredientes: modeloLanche.ingredientes || [],
    lanches: LANCHES.map((id) => (modeloLanche.lanches || []).find((l) => l.id === id)).filter(Boolean),
    adicionais: modeloLanche.adicionais || [],
    extras: EXTRAS
  };
  const arte = '(function(){"use strict";\n' + ler('produto/arte.js')
    .replace('/*@@dados-pizza@@*/', () => json(pizza))
    .replace('/*@@dados-lanche@@*/', () => json(lanche))
    .replace('/*@@desenho@@*/', () => ler('desenho.js'))
    .replace('/*@@desenho-lanche@@*/', () => ler('lanches/desenho-lanche.js')) + '\n})();\n' + ler('pizzaiolo.js');
  const urlArte = grava('arte', 'js', Buffer.from(arte));

  // imagem de compartilhamento (WhatsApp, redes): src/produto/og.jpg, sem o nome do produto (que ainda vai mudar)
  if (fs.existsSync(path.join(dir, 'og.jpg'))) grava('og', 'jpg', fs.readFileSync(path.join(dir, 'og.jpg')));
  fs.copyFileSync(path.join(dir, 'faq.json'), path.join(saida, 'faq.json'));
  // o que o servidor põe no site das empresas vitrine e na gestão de demonstração (faixa, aviso, rolagem guiada)
  for (const f of ['vitrine-guarda.html', 'vitrine-faixa.html', 'demo-faixa.html']) fs.copyFileSync(path.join(dir, f), path.join(saida, f));

  // fontes do produto (com o itálico da Fraunces), sem travar a primeira pintura
  const fontesUrl = 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT@0,9..144,700..900,0..100;1,9..144,700..900,0..100&family=Plus+Jakarta+Sans:wght@400..800&display=swap';
  const fontes = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
    '<link rel="preload" as="style" href="' + fontesUrl + '"><link rel="stylesheet" href="' + fontesUrl + '" media="print" onload="this.media=\'all\'"><noscript><link rel="stylesheet" href="' + fontesUrl + '"></noscript>';
  const css = ler('produto/produto.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, ' ').replace(/\s*([{};,>])\s*/g, '$1').replace(/;}/g, '}');
  const js = ler('produto/produto.js').replace(/%%ARTE%%/g, urlArte);
  const html = ler('produto/produto.html')
    .replace('<!--build:fontes-->', () => fontes)
    .replace('/*build:css*/', () => css)
    .replace('/*build:efeitos*/', () => ler('efeitos.js'))
    .replace('/*build:js*/', () => js);
  fs.writeFileSync(path.join(dist, 'produto.html'), html);
  console.log('dist/produto.html gerado: ' + (html.length / 1024).toFixed(0) + ' KB · arte sob demanda: ' + (arte.length / 1024).toFixed(0) + ' KB');
};
