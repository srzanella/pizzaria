// Gera src/produto/og.jpg (1200×630): a imagem que aparece quando alguém compartilha a página do produto no
// WhatsApp e nas redes. A logo vem do kit da Forni (src/forni) e a pizza e o lanche são os mesmos desenhos da página,
// tirados dela já prontos (por isso o servidor precisa estar rodando).
// Uso: node testes/og-produto.js [endereço da página do produto]   (padrão: http://conheca.localhost:5180/)
// Precisa do Google Chrome instalado (CHROME=<caminho> se não estiver no lugar padrão do Windows).
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');

const URL_PRODUTO = process.argv[2] || 'http://conheca.localhost:5180/';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORTA = 9566;
const RAIZ = path.join(__dirname, '..');
const SAIDA = path.join(RAIZ, 'src', 'produto', 'og.jpg');
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const pegaJSON = (url) => new Promise((ok, falha) => http.get(url, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { falha(e); } }); }).on('error', falha));

// as mesmas fontes da página (src/produto/fontes), embutidas: não depende da internet
const fonte = (nome) => fs.readFileSync(path.join(RAIZ, 'src', 'produto', 'fontes', nome + '.woff2')).toString('base64');
function paginaOg(pizza, lanche, titulo) {
  const logo = fs.readFileSync(path.join(RAIZ, 'src', 'forni', 'forni-claro.svg'), 'utf8').replace(/\s(width|height)="[^"]*"/, '').replace('<svg ', '<svg class="logo" ');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<style>
@font-face{font-family:Outfit;src:url(data:font/woff2;base64,${fonte('outfit')}) format("woff2");font-weight:500 800;font-display:block}
@font-face{font-family:"Plus Jakarta Sans";src:url(data:font/woff2;base64,${fonte('jakarta')}) format("woff2");font-weight:400 800;font-display:block}
*{box-sizing:border-box}html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{position:relative;background:#FAF4EA;color:#211B19;font-family:"Plus Jakarta Sans",sans-serif}
.logo{position:absolute;left:72px;top:60px;height:56px;width:auto}
.esq{position:absolute;left:72px;top:160px;width:540px;display:grid;gap:28px;justify-items:start}
h1{margin:0;width:520px;text-wrap:balance;font:800 74px/.95 Outfit,sans-serif;letter-spacing:-.05em}
h1 .lin{display:block}
h1 em{display:inline-block;margin:.08em 0 0 -.06em;padding:.02em .16em .08em;border-radius:.16em;background:#C1121F;color:#FAF4EA;font:800 1em/1 Outfit,sans-serif;letter-spacing:-.05em;transform:rotate(-2.2deg);transform-origin:0 100%}
p{width:500px;margin:0;font:500 25px/1.4 "Plus Jakarta Sans",sans-serif;color:#5A4F47}
.chips{display:flex;gap:12px;margin-top:4px}
.chips span{display:inline-flex;align-items:center;gap:9px;height:46px;padding:0 20px;border-radius:999px;font:600 20px Outfit,sans-serif;letter-spacing:-.01em}
.chips .forte{background:#211B19;color:#FAF4EA}.chips .claro{background:#fff;box-shadow:inset 0 0 0 2px rgba(33,27,25,.12)}
.chips i{width:9px;height:9px;border-radius:50%;background:#C1121F}
.anel{position:absolute;left:668px;top:62px;width:506px;height:506px}
.pizza{position:absolute;left:761px;top:155px;width:320px;height:320px;overflow:visible;filter:drop-shadow(0 22px 26px rgba(60,35,10,.3))}
.lanche{position:absolute;left:640px;top:360px;width:200px;height:231px;overflow:visible;filter:drop-shadow(0 16px 18px rgba(60,35,10,.28))}
.ponto{position:absolute;left:986px;top:356px;width:122px;height:122px;border-radius:50%;background:#C1121F;color:#fff;display:grid;place-content:center;justify-items:center;text-align:center;box-shadow:0 20px 30px -14px rgba(150,12,22,.65)}
.ponto b{font:800 44px/1 Outfit,sans-serif;letter-spacing:-.05em}
.ponto span{margin-top:4px;font:800 11.5px/1.1 Outfit,sans-serif;letter-spacing:.1em;text-transform:uppercase}
</style></head><body>
${logo}
<div class="esq"><h1>${titulo}</h1>
<p>Delivery próprio para pizzarias, hamburguerias e restaurantes.</p>
<div class="chips"><span class="forte"><i></i>Sem comissão</span><span class="claro">Sem fidelidade</span></div></div>
<svg class="anel" viewBox="0 0 100 100"><circle cx="50" cy="50" r="39" fill="none" stroke="#F2DDB4" stroke-width="12"/></svg>
${pizza.replace('<svg ', '<svg class="pizza" ')}
${lanche.replace('<svg ', '<svg class="lanche" ')}
<div class="ponto"><b>0%</b><span>de comissão</span></div>
</body></html>`;
}

(async () => {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'forni-og-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORTA, '--user-data-dir=' + perfil, '--no-first-run', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    let lista;
    for (let i = 0; i < 60; i++) { try { lista = await pegaJSON('http://127.0.0.1:' + PORTA + '/json/list'); if (lista.find((t) => t.type === 'page')) break; } catch (e) { /* subindo */ } await espera(250); }
    ws = new WebSocket(lista.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((ok, falha) => { ws.onopen = ok; ws.onerror = falha; });
    let n = 0; const pend = new Map();
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.falha(new Error(m.error.message)) : p.ok(m.result); } };
    const cmd = (method, params) => { const id = ++n; ws.send(JSON.stringify({ id, method, params: params || {} })); return new Promise((ok, falha) => pend.set(id, { ok, falha })); };
    const avalia = async (expr) => { const r = await cmd('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result.value; };
    await cmd('Page.enable'); await cmd('Runtime.enable'); ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.method === 'Runtime.consoleAPICalled') console.log('[página]', m.params.args.map((a) => a.value).join(' ')); });
    await cmd('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    // com "reduzir movimento", a seção do desenho fica parada no estado final (a pizza e o lanche completos)
    await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

    // 1. os desenhos, tirados da página do produto (a seção "O nosso diferencial" desenha quando chega perto)
    await cmd('Page.navigate', { url: URL_PRODUTO });
    await espera(3000);
    await avalia("document.getElementById('desenho').scrollIntoView({ behavior: 'instant' })");
    let artes = null;
    for (let i = 0; i < 40 && !artes; i++) {
      await espera(500);
      const pronto = await avalia("(() => { const p = document.getElementById('pzSvg'), l = document.getElementById('lcSvg'); return !!(p && l && p.childElementCount && l.childElementCount); })()");
      if (pronto) { await espera(2500); artes = await avalia("({ pizza: document.getElementById('pzSvg').outerHTML, lanche: document.getElementById('lcSvg').outerHTML, titulo: document.getElementById('h1').innerHTML })"); }
    }
    if (!artes) throw new Error('os desenhos não apareceram na página do produto (o servidor está rodando em ' + URL_PRODUTO + '?)');
    // só a tag de fora perde id, classe e estilo da página (os ids de dentro servem aos degradês do desenho)
    const limpa = (s) => s.replace(/^<svg\b[^>]*>/, (tag) => tag.replace(/\s(id|class|role|aria-label|style)="[^"]*"/g, ''));

    // 2. a imagem: monta a página e fotografa em 1200×630
    await cmd('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
    await cmd('Page.navigate', { url: 'about:blank' });
    await espera(400);
    const arv = await cmd('Page.getFrameTree');
    await cmd('Page.setDocumentContent', { frameId: arv.frameTree.frame.id, html: paginaOg(limpa(artes.pizza), limpa(artes.lanche), artes.titulo) });
    // espera as fontes de verdade (a folha do Google chega depois do documento; antes disso o texto fica invisível)
    const fontes = await avalia(`(async () => {
      for (let i = 0; i < 60; i++) {
        if (document.styleSheets.length && [...document.styleSheets].every((s) => { try { return s.cssRules.length > 0; } catch (e) { return true; } })) break;
        await new Promise((ok) => setTimeout(ok, 200));
      }
      const pedidas = ['800 74px Outfit', '600 20px Outfit', '500 25px "Plus Jakarta Sans"'];
      const txt = 'Seu forno. Sua marca. Seu lucro. Delivery próprio';
      for (let i = 0; i < 75; i++) { // até 15 s: o Chrome sem janela às vezes demora a baixar
        pedidas.forEach((f) => document.fonts.load(f, txt).catch(() => {}));
        if (pedidas.every((f) => document.fonts.check(f, txt))) break;
        await new Promise((ok) => setTimeout(ok, 200));
      }
      await document.fonts.ready;
      await new Promise((ok) => setTimeout(ok, 500));
      return pedidas.every((f) => document.fonts.check(f, txt));
    })()`);
    if (!fontes) throw new Error('as fontes (Outfit e Plus Jakarta Sans) não carregaram');
    const foto = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
    fs.writeFileSync(SAIDA, Buffer.from(foto.data, 'base64'));
    console.log(path.relative(RAIZ, SAIDA) + ' gerada (' + Math.round(fs.statSync(SAIDA).size / 1024) + ' KB). Rode node build.js para publicar.');
  } finally {
    try { ws && ws.close(); } catch (e) { /* já fechou */ }
    chrome.kill();
    await espera(500);
    try { fs.rmSync(perfil, { recursive: true, force: true }); } catch (e) { /* o Chrome ainda segura algum arquivo */ }
  }
})().catch((e) => { console.error('Erro:', e.message); process.exit(1); });
