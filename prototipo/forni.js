'use strict';
/*
 * Marca Forni (o produto). O kit da identidade fica em src/forni/ (ver LEIA-ME.txt: logo horizontal, símbolo e
 * favicon; cores Tomate #C1121F, Massa #F2DDB4, Creme #FAF4EA e Quase preto #211B19).
 *
 * No build: prepara(src) lê o kit e monta os blocos que as páginas recebem pelos marcadores <!--forni:nome-->
 * (a logo em SVG embutido, os ícones da aba, o selo "Feito com Forni"); grava(dist) copia os arquivos para
 * dist/forni/ com o hash do conteúdo no nome e um manifesto.json.
 * No servidor: servidor(dist) serve /_forni/<arquivo> (cache de 1 ano) e url('favicon.svg') dá o endereço com hash.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TIPOS = { svg: 'image/svg+xml', png: 'image/png', ico: 'image/x-icon' };
const PUBLICO = /\.(svg|png|ico)$/;
const NOME_COM_HASH = /^[a-z0-9-]+\.[a-f0-9]{10}\.(svg|png|ico)$/;

// SVG do kit pronto para ir dentro da página: sem tamanho fixo, com classe; sem rótulo, fica escondido dos leitores de
// tela (decorativo); com cor: true, o que é quase preto ou creme passa a seguir a cor do texto (versões em uma cor)
function embutido(txt, { classe = '', rotulo = '', cor = false } = {}) {
  let s = String(txt).replace(/<\?xml[^>]*>\s*/, '').replace(/<title>[^<]*<\/title>/, '').replace(/\s+/g, ' ').trim();
  s = s.replace(/<svg\b([^>]*)>/, (m0, a) => '<svg' + a.replace(/\s(width|height|role)="[^"]*"/g, '') + '>');
  if (cor) s = s.replace(/(fill|stroke)="#(?:211B19|FAF4EA)"/gi, '$1="currentColor"');
  const extra = (classe ? ' class="' + classe + '"' : '') + (rotulo ? ' role="img" aria-label="' + rotulo + '"' : ' aria-hidden="true" focusable="false"');
  return s.replace('<svg', '<svg' + extra);
}

function prepara(src) {
  const dir = path.join(src, 'forni');
  const ler = (f) => fs.readFileSync(path.join(dir, f));
  const arquivos = fs.readdirSync(dir).filter((f) => PUBLICO.test(f)).map((f) => {
    const buf = ler(f);
    return { original: f, nome: f.replace(/\.(\w+)$/, '.' + crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10) + '.$1'), buf };
  });
  const manifesto = Object.fromEntries(arquivos.map((a) => [a.original, a.nome]));
  const url = (f) => { if (!manifesto[f]) throw new Error('forni: arquivo ' + f + ' não está em src/forni'); return '/_forni/' + manifesto[f]; };
  const svg = (f, o) => embutido(ler(f + '.svg').toString('utf8'), o);
  const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
  const logos = {
    claro: svg('forni-claro', { classe: 'forni-logo', rotulo: 'Forni' }),
    escuro: svg('forni-escuro', { classe: 'forni-logo', rotulo: 'Forni' }),
    mono: svg('forni-mono-escuro', { classe: 'forni-logo', rotulo: 'Forni', cor: true }),
    simbolo: svg('simbolo-claro', { classe: 'forni-simbolo' }),
    simboloEscuro: svg('simbolo-escuro', { classe: 'forni-simbolo' }),
    simboloMono: svg('simbolo-mono-escuro', { classe: 'forni-simbolo', cor: true })
  };
  const blocos = {
    // ícones da aba (o .ico tem 16, 32 e 48 px; o SVG fica nítido em qualquer tela) e a cor da barra do navegador
    icones: '<link rel="icon" href="' + url('favicon.ico') + '" sizes="48x48"><link rel="icon" href="' + url('favicon.svg') + '" type="image/svg+xml">',
    'logo-claro': svg('forni-claro', { classe: 'forni-logo' }),
    'logo-escuro': svg('forni-escuro', { classe: 'forni-logo' }),
    'simbolo-escuro': svg('simbolo-escuro', { classe: 'forni-simbolo' }),
    'simbolo-mono': svg('simbolo-mono-escuro', { classe: 'forni-simbolo', cor: true }),
    // rodapé do site das lojas: discreto, na cor do texto do rodapé (serve nos 20 templates). O servidor troca
    // %%FORNI_URL%% pelo endereço da página do produto (loja.js)
    selo: '<a class="forni-selo" href="%%FORNI_URL%%" target="_blank" rel="noopener"><span>Feito com</span>' + logos.mono + '</a>',
    // ao lado do selo: a Política de privacidade do Forni (o servidor troca %%FORNI_PRIV%%, loja.js)
    privacidade: '<a class="forni-selo forni-priv" href="%%FORNI_PRIV%%" target="_blank" rel="noopener">Privacidade</a>',
    // para as páginas montadas por script (portal, painel do grupo, gestão): as logos num bloco JSON
    json: '<script type="application/json" id="forni-marca">' + json(logos) + '</script>'
  };
  function substitui(txt, nome) {
    return String(txt).replace(/<!--forni:([a-z-]+)-->/g, (m0, k) => {
      if (!(k in blocos)) throw new Error((nome || 'página') + ': marcador <!--forni:' + k + '--> desconhecido');
      return blocos[k];
    });
  }
  function grava(dist) {
    const saida = path.join(dist, 'forni');
    fs.rmSync(saida, { recursive: true, force: true });
    fs.mkdirSync(saida, { recursive: true });
    for (const a of arquivos) fs.writeFileSync(path.join(saida, a.nome), a.buf);
    fs.writeFileSync(path.join(saida, 'manifesto.json'), JSON.stringify(manifesto, null, 1) + '\n');
  }
  return { url, logos, blocos, substitui, grava, arquivo: (f) => ler(f) };
}

function servidor(dist) {
  const dir = path.join(dist, 'forni');
  let manifesto = {}, versao = -1;
  const cache = new Map();
  function atual() {
    try {
      const st = fs.statSync(path.join(dir, 'manifesto.json'));
      if (st.mtimeMs !== versao) { manifesto = JSON.parse(fs.readFileSync(path.join(dir, 'manifesto.json'), 'utf8')); versao = st.mtimeMs; cache.clear(); }
    } catch (e) { /* sem build ainda: sem arquivos */ }
    return manifesto;
  }
  // endereço com hash de um arquivo do kit (ex.: 'forni-escuro.png'); vazio se o build ainda não gerou
  const url = (f) => { const n = atual()[f]; return n ? '/_forni/' + n : ''; };
  // devolve false quando o nome não é de um arquivo da marca (quem chamou responde 404)
  function envia(req, res, nome) {
    const mt = String(nome).match(NOME_COM_HASH);
    if (!mt) return false;
    atual();
    let buf = cache.get(nome);
    if (!buf) {
      try { buf = fs.readFileSync(path.join(dir, nome)); } catch (e) { return false; }
      cache.set(nome, buf);
    }
    res.writeHead(200, { 'Content-Type': TIPOS[mt[1]], 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*' });
    res.end(req.method === 'HEAD' ? undefined : buf);
    return true;
  }
  return { url, envia };
}

module.exports = { prepara, servidor, embutido };
