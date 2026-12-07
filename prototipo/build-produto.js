// Página do produto (conheca.<domínio base>): monta dist/produto.html a partir de src/produto/ e as peças com hash no
// nome em dist/produto/ (a arte desenhada, carregada sob demanda, e a imagem de compartilhamento). O build.js chama no
// fim; o servidor (vitrine.js) põe na página o nome, a frase, o contato, os planos e as perguntas.
const fs = require('fs');
const path = require('path');

// sabores do cardápio modelo que mostram bem o desenho (nome curto para os botões)
const SABORES = [['calabresa-especial', 'Calabresa'], ['mussarela', 'Mussarela'], ['portuguesa', 'Portuguesa'], ['frango-requeijao', 'Frango'], ['quatro-queijos', '4 queijos'], ['pepperoni', 'Pepperoni'], ['rucula', 'Rúcula'], ['vegetariana', 'Vegetariana'], ['brigadeiro', 'Brigadeiro'], ['morango-ninho', 'Morango']];
const LANCHES = ['x-bacon', 'cheddar-melt', 'duplo-smash', 'crispy-chicken', 'x-tudo'];
const EXTRAS = ['ad-bacon', 'ad-cheddar', 'ad-ovo', 'ad-crispy', 'ad-jalapeno'];

module.exports = function buildProduto({ src, dist, ler, crypto, forni }) {
  const marca = (txt, nome) => (forni ? forni.substitui(txt, nome) : txt); // logo e ícones da Forni (forni.js)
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
  const arte = ler('tamanhos.js') + '\n(function(){"use strict";\n' + ler('produto/arte.js') // tamanhos.js: escala e fatias do desenho
    .replace('/*@@dados-pizza@@*/', () => json(pizza))
    .replace('/*@@dados-lanche@@*/', () => json(lanche))
    .replace('/*@@desenho@@*/', () => ler('desenho.js'))
    .replace('/*@@desenho-lanche@@*/', () => ler('lanches/desenho-lanche.js')) + '\n})();\n' + ler('pizzaiolo.js');
  const urlArte = grava('arte', 'js', Buffer.from(arte));

  // imagem de compartilhamento (WhatsApp, redes): src/produto/og.jpg, com a logo da Forni (gerada por testes/og-produto.js)
  if (fs.existsSync(path.join(dir, 'og.jpg'))) grava('og', 'jpg', fs.readFileSync(path.join(dir, 'og.jpg')));
  fs.copyFileSync(path.join(dir, 'faq.json'), path.join(saida, 'faq.json'));
  // o que o servidor põe no site das empresas vitrine e na gestão de demonstração (faixa, aviso, rolagem guiada)
  for (const f of ['vitrine-guarda.html', 'vitrine-faixa.html', 'demo-faixa.html']) fs.writeFileSync(path.join(saida, f), marca(fs.readFileSync(path.join(dir, f), 'utf8'), 'produto/' + f));

  // fontes do produto, servidas daqui (src/produto/fontes/, só o alfabeto latino, licença SIL OFL: ver LICENCAS.txt):
  // Outfit (títulos), Plus Jakarta Sans (texto), Fraunces itálico (a palavra de tempero, já com SOFT 100 e opsz 144) e
  // Fraunces 800-900 (a letra das telas das lojas, mais abaixo). As três do topo são pré-carregadas, para chegarem
  // junto com a página e o título não trocar de letra (nem de quebra de linha) depois de aparecer.
  const LATINO = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
  const fonte = (arq) => grava(arq, 'woff2', fs.readFileSync(path.join(dir, 'fontes', arq + '.woff2')));
  const F = { outfit: fonte('outfit'), jakarta: fonte('jakarta'), italico: fonte('fraunces-italico'), fraunces: fonte('fraunces') };
  const face = (familia, url, extra) => '@font-face{font-family:"' + familia + '";src:url(' + url + ') format("woff2");' + extra + 'font-display:swap;unicode-range:' + LATINO + '}';
  // fontes de reserva: as do aparelho (Arial ou Roboto, Times ou Georgia/Noto Serif) com largura e alturas acertadas
  // para ocupar o mesmo espaço da fonte da página. Se a página aparecer antes da fonte chegar, a troca não muda a
  // quebra das linhas nem empurra nada. Ajuste = largura média da fonte ÷ a da reserva, medido no texto da própria
  // página; alturas (ascent/descent) da fonte, em % do tamanho, divididas pelo ajuste.
  const SANS = ['Arial', 'ArialMT', 'Roboto', 'Roboto-Regular'], SANS_B = ['Arial Bold', 'Arial-BoldMT', 'Roboto Bold', 'Roboto-Bold'];
  const reserva = (familia, peso, estilo, locais, ajuste, asc, desc) => '@font-face{font-family:"' + familia + '";src:' + locais.map((n) => 'local("' + n + '")').join(',') +
    ';font-weight:' + peso + ';font-style:' + estilo + ';size-adjust:' + ajuste + '%;ascent-override:' + ((asc / ajuste) * 100).toFixed(2) + '%;descent-override:' + ((desc / ajuste) * 100).toFixed(2) + '%;line-gap-override:0%}';
  const reservas = [
    ...[[500, SANS, 98.71], [600, SANS_B, 93.97], [700, SANS_B, 95.32], [800, SANS_B, 96.15]].map(([p, l, a]) => reserva('Outfit Reserva', p, 'normal', l, a, 100, 26)),
    ...[[400, SANS, 104.2], [500, SANS, 105.19], [600, SANS_B, 99.63], [700, SANS_B, 100.51], [800, SANS_B, 101.35]].map(([p, l, a]) => reserva('Jakarta Reserva', p, 'normal', l, a, 104, 22)),
    reserva('Fraunces Reserva', 800, 'italic', ['Times New Roman Bold Italic', 'TimesNewRomanPS-BoldItalicMT'], 100.44, 98, 26),
    reserva('Fraunces Reserva Larga', 800, 'italic', ['Georgia Bold Italic', 'Georgia-BoldItalic', 'Noto Serif Bold Italic', 'NotoSerif-BoldItalic'], 80.05, 98, 26)
  ].join('');
  // o itálico saiu do título da primeira dobra (só aparece nos títulos de baixo): não precisa mais chegar junto
  const fontes = [F.outfit, F.jakarta].map((u) => '<link rel="preload" as="font" type="font/woff2" href="' + u + '" crossorigin>').join('') +
    '<style>' + face('Outfit', F.outfit, 'font-weight:500 800;') + face('Plus Jakarta Sans', F.jakarta, 'font-weight:400 800;') +
    face('Fraunces', F.italico, 'font-style:italic;font-weight:800;') + face('Fraunces', F.fraunces, 'font-style:normal;font-weight:800 900;') + reservas + '</style>';
  const css = ler('produto/produto.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, ' ').replace(/\s*([{};,>])\s*/g, '$1').replace(/;}/g, '}');
  const js = ler('produto/produto.js').replace(/%%ARTE%%/g, urlArte);
  const html = marca(ler('produto/produto.html'), 'produto/produto.html')
    .replace('<!--build:fontes-->', () => fontes)
    .replace('/*build:css*/', () => css)
    .replace('/*build:efeitos*/', () => ler('efeitos.js'))
    .replace('/*build:js*/', () => js);
  fs.writeFileSync(path.join(dist, 'produto.html'), html);

  // Termos de uso e Política de privacidade (conheca.<base>/termos e /privacidade): o conteúdo de cada uma na casca
  // legal.html, com as mesmas fontes (só a Outfit e a Jakarta). O servidor (vitrine.js) põe o WhatsApp, o endereço e o ano.
  const fontesLegal = '<link rel="preload" as="font" type="font/woff2" href="' + F.outfit + '" crossorigin><style>' + face('Outfit', F.outfit, 'font-weight:500 800;') + face('Plus Jakarta Sans', F.jakarta, 'font-weight:400 800;') + reservas + '</style>';
  for (const nome of ['termos', 'privacidade']) {
    const arq = path.join(dir, nome + '.html');
    if (!fs.existsSync(arq)) continue;
    const txt = fs.readFileSync(arq, 'utf8');
    const meta = (k) => ((txt.match(new RegExp('<!--' + k + ':([^>]*?)-->')) || [])[1] || '').trim();
    const pagina = marca(ler('produto/legal.html'), 'produto/legal.html')
      .replace('<!--build:fontes-->', () => fontesLegal)
      .replace(/<!--legal:titulo-->/g, () => meta('titulo'))
      .replace(/<!--legal:descricao-->/g, () => meta('descricao'))
      .replace(/<!--legal:arquivo-->/g, nome)
      .replace(/<!--legal:atual-([a-z]+)-->/g, (m0, k) => (k === nome ? ' aria-current="page"' : ''))
      .replace('<!--legal:conteudo-->', () => txt.replace(/<!--(titulo|descricao):[^>]*-->\s*/g, ''));
    fs.writeFileSync(path.join(saida, nome + '.html'), pagina);
  }
  console.log('dist/produto.html gerado: ' + (html.length / 1024).toFixed(0) + ' KB · arte sob demanda: ' + (arte.length / 1024).toFixed(0) + ' KB');
};
