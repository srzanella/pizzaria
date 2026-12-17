// Monta o protótipo num único index.html (logos embutidos, dados e script inline).
// Uso: node build.js            -> mantém a senha do admin já gerada (DIST_SAIDA=<pasta> gera noutra pasta)
//      node build.js --nova-senha -> gera nova senha para o usuário admin
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const src = path.join(__dirname, 'src');
const ler = (f) => fs.readFileSync(path.join(src, f), 'utf8');
const dataURI = (f) => { const opt = path.join(src, 'logos', 'opt-' + f); return 'data:image/webp;base64,' + fs.readFileSync(fs.existsSync(opt) ? opt : path.join(src, 'logos', f)).toString('base64'); };

const credFile = path.join(__dirname, 'CREDENCIAIS-PROTOTIPO.md');
let senha;
if (!process.argv.includes('--nova-senha') && fs.existsSync(credFile)) {
  const m = fs.readFileSync(credFile, 'utf8').match(/Senha: `([^`]+)`/);
  senha = m && m[1];
}
if (!senha) {
  senha = crypto.randomBytes(9).toString('base64').replace(/[+/=]/g, '').slice(0, 12);
  fs.writeFileSync(credFile, [
    '# Acesso ao portal do protótipo',
    '',
    'Portal: rodapé do site → "Área da equipe" (ou o link do artifact com `#portal` no final).',
    '',
    '- Usuário: `admin`',
    '- Senha: `' + senha + '`',
    '',
    'No servidor (Docker), esta é só a senha inicial do admin (ADMIN_SENHA_INICIAL do .env): troque na gestão,',
    'menu do seu nome → Minha senha. Não compartilhe este arquivo.',
    ''
  ].join('\n'));
}
const salt = crypto.randomBytes(12).toString('hex');
const hash = crypto.createHash('sha256').update(salt + senha).digest('hex');

// usuários do portal: só na versão de protótipo (artifact, login no navegador). No servidor eles ficam no banco
// (equipe.js) e a página pública não leva nenhum usuário nem hash de senha.
const dadosSrc = JSON.parse(ler('data.json'));
if (!Array.isArray(dadosSrc.usuarios) || !dadosSrc.usuarios.length) dadosSrc.usuarios = [{ id: 'u-admin', nome: 'Administrador', login: 'admin', admin: true, salt: '%%ADMIN_SALT%%', hash: '%%ADMIN_HASH%%' }];
const data = JSON.stringify(dadosSrc).replace('%%ADMIN_SALT%%', salt).replace('%%ADMIN_HASH%%', hash);
JSON.parse(data); // valida
const json = JSON.stringify(JSON.parse(data)).replace(/</g, '\\u003c');

const logos = JSON.stringify({ h: dataURI('logo-horizontal.webp'), v: dataURI('logo-vertical.webp'), selo: dataURI('logo-selo.webp') });
// Páginas do servidor: os logos NÃO vão embutidos (eram ~300 KB por página). Vão como arquivos leves (src/logos/web-*,
// no tamanho em que aparecem) em dist/marca, com o hash no nome: o servidor serve em /_marca/ com cache de 1 ano.
const arquivoMarca = (f) => {
  const buf = fs.readFileSync(path.join(src, 'logos', fs.existsSync(path.join(src, 'logos', 'web-' + f)) ? 'web-' + f : f));
  const nome = f.replace(/\.webp$/, '') + '.' + crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10) + '.webp';
  return { nome, buf };
};
const MARCA = ['logo-horizontal.webp', 'logo-vertical.webp', 'logo-selo.webp'].map(arquivoMarca);
const logosURL = JSON.stringify({ h: '/_marca/' + MARCA[0].nome, v: '/_marca/' + MARCA[1].nome, selo: '/_marca/' + MARCA[2].nome });
const blocoLogos = (l) => '<script type="application/json" id="pp-logos">' + l + '</script>';
// src/desenho.js (desenho da pizza) entra no escopo de quem usa: o site (app.js) e o editor do cardápio na gestão
const DESENHO = ler('desenho.js');
const comDesenho = (s, nome) => { if (!s.includes('/*@@desenho@@*/')) throw new Error(nome + ': marcador @@desenho@@ não encontrado'); return s.replace('/*@@desenho@@*/', () => DESENHO); };
const troca = (s) => s;
// marca Forni (o produto): src/forni/ → logo embutida pelos marcadores <!--forni:...--> e dist/forni/ (forni.js)
const FORNI = require('./forni.js').prepara(src);

// o CSS do acompanhamento e da conta (igual nos dois sites) e o do template (o servidor põe no marcador <!--pp-tema-->)
// ficam logo depois do CSS da página, antes do conteúdo: a primeira pintura já sai com o template
// fontes e GSAP das lojas servidos por nós, com hash no nome (fontes-loja.js; dist/loja → /_loja/ no servidor)
const LOJA = require('./fontes-loja.js').prepara(src, path.resolve(process.env.DIST_SAIDA || path.join(__dirname, 'dist')));
const marcaLoja = (s) => s.replace('<!--build:fontes-loja-->', () => LOJA.fontes).replace('<!--build:gsap-preload-->', () => LOJA.preloadGsap);
const html = FORNI.substitui(marcaLoja(troca(ler('page.html'))), 'page.html').replace('<!--pp-tema-->', () => '<style id="pp-pedidos-css">' + ler('pedidos.css') + '</style>\n<style id="pp-loja-css">' + ler('loja-cliente.css') + '</style>\n<!--pp-tema-->') +
  '\n' + LOJA.scriptsGsap +
  '\n<script type="application/json" id="pp-logos">' + logos + '</script>' +
  '\n<script type="application/json" id="pp-data">' + json + '</script>' +
  '\n<script>\n' + ler('tamanhos.js') + '\n</script>' + // tamanhos e regra do meio a meio (a mesma conta do servidor, precos.js)
  '\n<script>\n' + ler('efeitos.js') + '\n</script>' + // efeitos compartilhados (voo até a sacola, festa, imagem para compartilhar)
  '\n<script>\n' + ler('site-tema.js') + '\n' + ler('fotos-produto.js').replace('PP_FOTOS_CSS', () => JSON.stringify(ler('fotos-produto.css'))) + '\n</script>' + // aparência do site (template, seções e textos): antes do app
  '\n<script>\n' + troca(ler('pizzaiolo.js')) + '\n</script>' +
  '\n<script>\n' + troca(ler('pedidos.js')) + '\n</script>' +
  '\n<script>\n' + ler('pagar.js') + '\n</script>' + // pagar agora (Mercado Pago da loja) no acompanhamento
  '\n<script>\n' + troca(ler('mapa-local.js')) + '\n</script>' +
  '\n<script>\n' + troca(ler('extras.js')) + '\n</script>' + // pedido agendado, avaliações e fidelidade (antes da conta, que mostra o saldo)
  '\n<script>\n' + troca(ler('conta.js')) + '\n</script>' +
  '\n<script>\n' + ler('mesa.js') + '\n</script>' + // modo mesa (QR Code na mesa e tablet): só age nas páginas /m/<código> e /tablet
  '\n<script>\n' + ler('loja-cliente.js') + '\n</script>' + // faixa de informações do topo e barra de baixo no celular
  '\n<script>\n' + comDesenho(troca(ler('app.js')), 'app.js') + '\n</script>\n';

// DIST_SAIDA: gera as páginas noutra pasta (ex.: um servidor de teste com PAGINA=<pasta>/index.html), sem mexer no dist/
const SAIDA_PROPRIA = !!process.env.DIST_SAIDA;
if (!SAIDA_PROPRIA) {
  // o protótipo (artifact) não leva o selo e não tem o servidor: as fontes vão embutidas (sem o pré-carregamento)
  const fonteEmbutida = (u) => 'data:font/woff2;base64,' + fs.readFileSync(path.join(path.resolve(process.env.DIST_SAIDA || path.join(__dirname, 'dist')), 'loja', u.slice(7))).toString('base64');
  fs.writeFileSync(path.join(__dirname, 'index.html'), html.replace(/<a class="forni-selo"[\s\S]*?<\/a>/, '').replace(/<!--fontes-loja-->[\s\S]*?<!--\/fontes-loja-->/, '').replace(/url\((\/_loja\/[a-z0-9.-]+\.woff2)\)/g, (m, u) => 'url(' + fonteEmbutida(u) + ')'));
  console.log('index.html gerado:', (html.length / 1024).toFixed(0) + ' KB');
}

// Versão para servidor próprio (Docker): documento completo, com o mesmo reset que o artifact aplica, sem usuários.
const dist = path.resolve(process.env.DIST_SAIDA || path.join(__dirname, 'dist'));
fs.mkdirSync(dist, { recursive: true });
FORNI.grava(dist);
const dadosServidor = JSON.parse(data);
delete dadosServidor.usuarios;
const blocoDados = '<script type="application/json" id="pp-data">' + json + '</script>';
if (!html.includes(blocoDados)) throw new Error('bloco de dados não encontrado na página');
if (!html.includes(blocoLogos(logos))) throw new Error('bloco de logos não encontrado na página');
const htmlServidor = html.replace(blocoDados, () => '<script type="application/json" id="pp-data">' + JSON.stringify(dadosServidor).replace(/</g, '\\u003c') + '</script>')
  .replace(blocoLogos(logos), () => blocoLogos(logosURL));
// os logos leves, com o hash no nome (o servidor serve /_marca/<arquivo> com cache de 1 ano)
fs.rmSync(path.join(dist, 'marca'), { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'marca'), { recursive: true });
for (const a of MARCA) fs.writeFileSync(path.join(dist, 'marca', a.nome), a.buf);
fs.writeFileSync(path.join(dist, 'index.html'),
  '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
  '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' +
  htmlServidor + '</body></html>\n');
console.log('dist/index.html gerado');

// Gestão (/gestao no server.js): app próprio para a equipe. Leva o cardápio e a configuração, nunca os usuários.
const g = (f) => fs.readFileSync(path.join(src, 'gestao', f), 'utf8');
// editor do cardápio de HAMBURGUERIA (mesmo escopo da gestão; o desenho do lanche entra no marcador @@desenho-lanche@@)
const editorLanches = () => {
  if (!fs.existsSync(path.join(src, 'gestao', 'cardapio-lanches.js'))) return '';
  const e = g('cardapio-lanches.js');
  return e.includes('/*@@desenho-lanche@@*/') ? e.replace('/*@@desenho-lanche@@*/', () => ler('lanches/desenho-lanche.js')) : e;
};
// editor do cardápio de RESTAURANTE (mesmo escopo; leva as ilustrações e o cardápio modelo do botão "Começar pelo modelo")
const editorRestaurante = () => {
  if (!fs.existsSync(path.join(src, 'gestao', 'cardapio-restaurante.js'))) return '';
  return ler('restaurante/ilustra.js') + '\nconst MODELO_RESTAURANTE = ' + JSON.stringify(JSON.parse(ler('restaurante/modelo.json'))).replace(/</g, '\\u003c') + ';\n' + g('cardapio-restaurante.js');
};
const cssLanches = () => (fs.existsSync(path.join(src, 'gestao', 'cardapio-lanches.css')) ? '<style>' + g('cardapio-lanches.css') + '</style>' : '');
const dadosGestao = JSON.parse(data);
delete dadosGestao.usuarios;
const gestao = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
  '<style>[hidden]{display:none!important}img{max-width:100%}</style>' + cssLanches() + '</head><body>' + g('gestao.html') +
  '\n' + blocoLogos(logosURL) + '\n' + FORNI.blocos.json +
  '\n<script type="application/json" id="pp-data">' + JSON.stringify(dadosGestao).replace(/</g, '\\u003c') + '</script>' +
  '\n<script>\n' + ler('tamanhos.js') + '\n</script>' +
  '\n<script>\n' + ler('efeitos.js') + '\n</script>' +
  '\n<script>\n(function () {\n\'use strict\';\n' + ['base.js', 'graficos.js', 'paginas.js', 'entregadores.js', 'configuracoes.js', 'marca.js', 'salao.js', 'automacao.js', 'extras.js', 'acerto.js'].filter((f) => fs.existsSync(path.join(src, 'gestao', f))).map(g).join('\n') + '\n' + comDesenho(g('cardapio.js'), 'gestao/cardapio.js') + '\n' + editorLanches() + '\n' + editorRestaurante() + '\n' + g('analises.js') + '\n' + g('marketing.js') + '\n})();\n</script>\n</body></html>\n';
fs.writeFileSync(path.join(dist, 'gestao.html'), gestao);
console.log('dist/gestao.html gerado:', (gestao.length / 1024).toFixed(0) + ' KB');

// App do entregador (/motoboy no server.js; também é a tela do app Android): só o nome e o contato da pizzaria.
const mb = (f) => fs.readFileSync(path.join(src, 'motoboy', f), 'utf8');
const cfg = JSON.parse(data).config || {};
const motoboy = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0B3A1A">' +
  '<style>[hidden]{display:none!important}</style></head><body>' + mb('motoboy.html') +
  '\n<script type="application/json" id="pp-loja">' + JSON.stringify({ nome: cfg.nome || 'Pizzaria', whatsapp: cfg.whatsapp || '', endereco: cfg.endereco || '', logo: JSON.parse(logosURL).h }).replace(/</g, '\\u003c') + '</script>' +
  '\n<script>\n' + mb('motoboy.js') + '\n</script>\n</body></html>\n';
fs.writeFileSync(path.join(dist, 'motoboy.html'), motoboy);
console.log('dist/motoboy.html gerado:', (motoboy.length / 1024).toFixed(0) + ' KB');

// Modelos de cardápio para empresas novas do SaaS (o portal cria a empresa já com um deles publicado)
fs.mkdirSync(path.join(dist, 'modelos'), { recursive: true });
const modeloPizza = JSON.parse(data);
delete modeloPizza.usuarios;
modeloPizza.tipo = 'pizzaria';
modeloPizza.versao = 1;
modeloPizza.sabores.forEach((s) => { if (/pereira/i.test(s.nome)) s.nome = s.nome.replace(/Pereira/gi, 'da Casa'); });
Object.assign(modeloPizza.config, { nome: 'Sua Pizzaria', whatsapp: '11999999999', telefoneFixo: '', instagram: '', endereco: '', cepLoja: '', lojaLat: null, lojaLng: null, fundadora: '', ceo: '', modoTeste: true, statusManual: 'auto' });
// Página do garçom (/garcom, módulo Salão): celular ou maquininha de cartão com tela; mesmo CSS base da gestão
if (fs.existsSync(path.join(src, 'garcom', 'garcom.js'))) {
  const gc = (f) => (fs.existsSync(path.join(src, 'garcom', f)) ? fs.readFileSync(path.join(src, 'garcom', f), 'utf8') : '');
  const cssBase = (g('gestao.html').match(/<style>([\s\S]*?)<\/style>/) || ['', ''])[1];
  const garcom = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#0B3A1A"><title>Garçom</title>' +
    '<style>[hidden]{display:none!important}img{max-width:100%}' + cssBase + gc('garcom.css') + '</style></head><body>' + gc('garcom.html') +
    '\n' + blocoLogos(logosURL) +
    '\n<script>\n' + ler('tamanhos.js') + '\n</script>' +
    '\n<script>\n' + gc('garcom.js') + '\n</script>\n</body></html>\n';
  fs.writeFileSync(path.join(dist, 'garcom.html'), garcom);
  console.log('dist/garcom.html gerado:', (garcom.length / 1024).toFixed(0) + ' KB');
}

fs.writeFileSync(path.join(dist, 'modelos', 'pizzaria.json'), JSON.stringify(modeloPizza));
console.log('dist/modelos/pizzaria.json gerado');

// Portal gestor do SaaS (admin.DOMINIO) e painel dos grupos (grupo.DOMINIO): mesmo CSS da gestão + o próprio
const cssGestao = (g('gestao.html').match(/<style>([\s\S]*?)<\/style>/) || ['', ''])[1];
const fontes = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT@9..144,500..900,0..100&family=Plus+Jakarta+Sans:wght@400..800&display=swap">';
const paginaSaas = (titulo, js) => '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#FAF4EA"><title>' + titulo + ' · Forni</title>' + FORNI.blocos.icones + fontes +
  '<style>[hidden]{display:none!important}img{max-width:100%}' + cssGestao + ler('saas/saas.css') + '</style></head><body><div id="raiz"><p class="carregando">Carregando…</p></div>\n' + FORNI.blocos.json + '\n<script>\n' + ler('saas/' + js) + '\n</script>\n</body></html>\n';
fs.writeFileSync(path.join(dist, 'portal.html'), paginaSaas('Portal', 'portal.js'));
fs.writeFileSync(path.join(dist, 'grupo.html'), paginaSaas('Painel do grupo', 'grupo.js'));
console.log('dist/portal.html e dist/grupo.html gerados');

// Site de HAMBURGUERIA (dist/lanches.html) e o modelo de cardápio dela: o servidor usa para empresas do tipo
// hamburgueria (o cardápio publicado da empresa troca o pp-data, como na pizza)
if (fs.existsSync(path.join(src, 'lanches', 'modelo.json'))) {
  const modeloLanches = JSON.parse(ler('lanches/modelo.json'));
  const logosNeutros = { h: '', v: '', selo: '' }; // empresa sem logo: o servidor põe o logo provisório dela
  const corpoLanches = FORNI.substitui(require('./build-lanches.js')({ src, logos: logosNeutros, dados: modeloLanches }), 'lanches/pagina.html');
  fs.writeFileSync(path.join(dist, 'lanches.html'), '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' +
    corpoLanches + '</body></html>\n');
  const mh = JSON.parse(JSON.stringify(modeloLanches));
  mh.versao = 1;
  Object.assign(mh.config, { modoTeste: true, statusManual: 'auto' });
  fs.writeFileSync(path.join(dist, 'modelos', 'hamburgueria.json'), JSON.stringify(mh));
  console.log('dist/lanches.html gerado:', (corpoLanches.length / 1024).toFixed(0) + ' KB · dist/modelos/hamburgueria.json gerado');
}
// Site de RESTAURANTE (dist/restaurante.html, a página da hamburgueria com os produtos e grupos de opções) e o modelo
// de cardápio dele (build-restaurante.js)
if (fs.existsSync(path.join(src, 'restaurante', 'modelo.json'))) {
  const modeloRest = JSON.parse(ler('restaurante/modelo.json'));
  const corpoRest = FORNI.substitui(require('./build-restaurante.js')({ src, logos: { h: '', v: '', selo: '' }, dados: modeloRest }), 'lanches/pagina.html');
  fs.writeFileSync(path.join(dist, 'restaurante.html'), '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' +
    corpoRest + '</body></html>\n');
  const mr = JSON.parse(JSON.stringify(modeloRest));
  mr.versao = 1;
  Object.assign(mr.config, { modoTeste: true, statusManual: 'auto' });
  fs.writeFileSync(path.join(dist, 'modelos', 'restaurante.json'), JSON.stringify(mr));
  console.log('dist/restaurante.html gerado:', (corpoRest.length / 1024).toFixed(0) + ' KB · dist/modelos/restaurante.json gerado');
}

// Templates do site (TEMAS.md): o catálogo, a lista de seções e o CSS de cada template vão para dist/temas; o
// servidor põe na página só o CSS do template escolhido (mais o base.css das seções extras)
fs.mkdirSync(path.join(dist, 'temas'), { recursive: true });
for (const f of fs.readdirSync(path.join(src, 'temas'))) if (/\.(css|json)$/.test(f)) fs.copyFileSync(path.join(src, 'temas', f), path.join(dist, 'temas', f));
fs.copyFileSync(path.join(src, 'sw.js'), path.join(dist, 'sw.js')); // service worker do aviso no celular (o push.js serve em /sw.js)
const catTemas = JSON.parse(ler('temas/catalogo.json'));
const semCss = catTemas.temas.filter((t) => !fs.existsSync(path.join(src, 'temas', t.id + '.css'))).map((t) => t.id);
console.log('dist/temas: ' + catTemas.temas.length + ' templates' + (semCss.length ? ' (sem CSS ainda: ' + semCss.join(', ') + ')' : ''));

// Página do produto (o SaaS em si: vitrine dos templates e demonstração): build-produto.js monta dist/produto.html a
// partir de src/produto/ (o servidor mostra em conheca.<domínio base>)
if (fs.existsSync(path.join(__dirname, 'build-produto.js'))) require('./build-produto.js')({ src, dist, ler, fontes, crypto, forni: FORNI });
