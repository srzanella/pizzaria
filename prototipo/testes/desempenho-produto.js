// Mede o desempenho da página do produto num celular simulado, sem instalar nada: abre o Chrome sem janela pelo
// protocolo DevTools (WebSocket nativo do Node 22+), limita a rede e o processador e lê as métricas do próprio
// navegador (PerformanceObserver).
//
// uso: node testes/desempenho-produto.js [endereço] [perfil] [vezes]
//   endereço: padrão http://conheca.localhost:5180/ (o servidor tem de estar rodando)
//   perfil:   celular (padrão: 412×823, 4G lento e processador 4× mais lento, como o teste de celular do Lighthouse)
//             barato  (360×640, 4G lento e processador 6× mais lento: um Android de entrada)
//             pc      (1440×900, sem limite)
//   vezes:    quantas cargas medir (padrão 3; o resultado é a mediana)
//   SO_CARGA=1 pula a rolagem; DETALHE=1 lista os saltos de layout e as tarefas longas de cada carga;
//   SECAO=id rola só aquela seção (da entrada à saída da tela);
//   REDUZ=1 liga o "reduzir movimento" do aparelho;
//   CSS_EXTRA="..." põe um CSS na página antes de tudo (para comparar variações sem mexer no código);
//   BLOQUEIA=padrão,padrão bloqueia endereços (ex.: *fonts.gstatic.com*) para ver quanto pesam;
//   TRACO=1 grava o rastro do navegador na carga e mostra do que é feita cada tarefa longa (script, estilo, layout...)
//
// O que sai:
//   - carga: FCP, LCP, CLS, TBT (bloqueio da página depois do FCP), bytes e pedidos (separando os de fora);
//   - rolagem: a página inteira rolada de cima a baixo em ritmo de dedo; quadros acima de 50 ms (engasgos) e
//     tarefas longas no caminho, por seção (a rolagem é um gesto de toque do Chrome, como um dedo).
// A visita leva ?medir=0, para não entrar na medição da página.
// O tráfego do Chrome passa por um repasse SOCKS dentro deste script: alguns antivírus (o Kaspersky, por exemplo)
// abrem as páginas HTTP do Chrome, tiram a compressão e injetam um script, o que distorce a medida. Para medir sem o
// repasse: SEM_REPASSE=1.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), net = require('net');

const CHROMES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const CHROME = process.env.CHROME || CHROMES.find((c) => fs.existsSync(c));
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const pegaJSON = (url) => new Promise((ok, falha) => http.get(url, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { falha(e); } }); }).on('error', falha));

const [ENDERECO = 'http://conheca.localhost:5180/', PERFIL = 'celular', VEZES = '3'] = process.argv.slice(2);
// rede "4G lento" no modo de limitação do DevTools (os mesmos números que o Lighthouse aplica no celular)
const REDE_LENTA = { offline: false, latency: 562.5, downloadThroughput: (1474.56 * 1024) / 8, uploadThroughput: (675 * 1024) / 8, connectionType: 'cellular4g' };
const PERFIS = {
  celular: { w: 412, h: 823, dpr: 1.75, mobile: true, cpu: 4, rede: REDE_LENTA },
  barato: { w: 360, h: 640, dpr: 2, mobile: true, cpu: 6, rede: REDE_LENTA },
  pc: { w: 1440, h: 900, dpr: 1, mobile: false, cpu: 1, rede: null }
};
const P = PERFIS[PERFIL];
if (!P) { console.error('perfil desconhecido: ' + PERFIL + ' (use celular, barato ou pc)'); process.exit(1); }
if (!CHROME) { console.error('Chrome não encontrado (defina CHROME=caminho)'); process.exit(1); }

// posto em toda página antes dos scripts dela: guarda as métricas
const SONDA = `(() => {
  const M = window.__mede = { lcp: 0, lcpEl: '', cls: 0, longas: [], fcp: 0, saltos: [] };
  const nome = (el) => el && el.tagName ? el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/s+/).slice(0, 2).join('.') : '') : '?';
  const po = (tipo, fn) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type: tipo, buffered: true }); } catch (e) {} };
  po('paint', (e) => { if (e.name === 'first-contentful-paint') M.fcp = e.startTime; });
  po('largest-contentful-paint', (e) => { M.lcp = e.startTime; const el = e.element; M.lcpEl = el ? (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')) : ''; });
  po('layout-shift', (e) => { if (e.hadRecentInput) return; M.cls += e.value; M.saltos.push([Math.round(e.startTime), +e.value.toFixed(4), (e.sources || []).map((x) => nome(x.node) + ' ' + (x.previousRect ? Math.round(x.previousRect.y) + '→' + Math.round(x.currentRect.y) + ' h' + Math.round(x.previousRect.height) + '→' + Math.round(x.currentRect.height) : '')).slice(0, 3).join(' | ')]); });
  po('longtask', (e) => { const a = e.attribution && e.attribution[0]; M.longas.push([Math.round(e.startTime), Math.round(e.duration), a && a.containerType !== 'window' ? (a.containerType + ' ' + (a.containerSrc || a.containerName || '')).slice(0, 70) : 'página']); });
})();`;

// repasse SOCKS5 mínimo (sem autenticação, só CONNECT); *.localhost vai para 127.0.0.1
let REPASSE = 0;
function abreRepasse() {
  if (process.env.SEM_REPASSE) return Promise.resolve();
  const srv = net.createServer((c) => {
    c.on('error', () => c.destroy());
    c.once('data', () => {
      c.write(Buffer.from([5, 0]));
      c.once('data', (r) => {
        let host, i;
        if (r[3] === 1) { host = r.slice(4, 8).join('.'); i = 8; }
        else if (r[3] === 3) { const n = r[4]; host = r.slice(5, 5 + n).toString(); i = 5 + n; }
        else { host = r.slice(4, 20).toString('hex').match(/.{4}/g).join(':'); i = 20; }
        const porta = r.readUInt16BE(i);
        if (/(^|.)localhost$/.test(host)) host = '127.0.0.1';
        const s = net.connect(porta, host, () => { c.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0])); s.pipe(c); c.pipe(s); });
        s.on('error', () => c.destroy()); c.on('close', () => s.destroy());
      });
    });
  });
  srv.unref();
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => { REPASSE = srv.address().port; ok(); }));
}

class Nav {
  constructor() { this.porta = 9400 + Math.floor(Math.random() * 400); this.id = 0; this.pend = new Map(); this.ouvintes = []; this.perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-desemp-')); }
  async abre() {
    this.chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + this.porta, '--user-data-dir=' + this.perfil, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--mute-audio', '--window-size=' + P.w + ',' + P.h, ...(REPASSE ? ['--proxy-server=socks5://127.0.0.1:' + REPASSE, '--proxy-bypass-list=<-loopback>'] : []), 'about:blank'], { stdio: 'ignore' });
    let lista;
    for (let i = 0; i < 80; i++) { try { lista = await pegaJSON('http://127.0.0.1:' + this.porta + '/json/list'); if (lista.find((t) => t.type === 'page')) break; } catch (e) { /* subindo */ } await espera(250); }
    const pag = lista.find((t) => t.type === 'page');
    this.ws = new WebSocket(pag.webSocketDebuggerUrl);
    await new Promise((ok, falha) => { this.ws.onopen = ok; this.ws.onerror = falha; });
    this.ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pend.has(m.id)) { const { ok, falha } = this.pend.get(m.id); this.pend.delete(m.id); if (m.error) falha(new Error(m.error.message)); else ok(m.result); }
      else if (m.method) for (const f of this.ouvintes) f(m);
    };
    await this.cmd('Page.enable'); await this.cmd('Runtime.enable'); await this.cmd('Network.enable');
    await this.cmd('Page.addScriptToEvaluateOnNewDocument', { source: SONDA });
    if (process.env.CSS_EXTRA) await this.cmd('Page.addScriptToEvaluateOnNewDocument', { source: '(() => { const css = ' + JSON.stringify(process.env.CSS_EXTRA) + '; const mo = new MutationObserver(() => { if (!document.head) return; const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); mo.disconnect(); }); mo.observe(document, { childList: true, subtree: true }); })();' });
    await this.cmd('Emulation.setDeviceMetricsOverride', { width: P.w, height: P.h, deviceScaleFactor: P.dpr, mobile: P.mobile });
    await this.cmd('Emulation.setTouchEmulationEnabled', P.mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
    if (P.mobile) await this.cmd('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
    await this.cmd('Network.setCacheDisabled', { cacheDisabled: true });
    if (process.env.BLOQUEIA) await this.cmd('Network.setBlockedURLs', { urls: process.env.BLOQUEIA.split(',') });
    if (P.rede) await this.cmd('Network.emulateNetworkConditions', P.rede);
    await this.cmd('Emulation.setCPUThrottlingRate', { rate: P.cpu });
    if (process.env.REDUZ) await this.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  }
  cmd(method, params) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params: params || {} })); return new Promise((ok, falha) => this.pend.set(id, { ok, falha })); }
  async avalia(expr) {
    const r = await this.cmd('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('script na página: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
    return r.result.value;
  }
  async fecha() { try { this.ws.close(); } catch (e) { /* já fechado */ } try { this.chrome.kill(); } catch (e) { /* já fechado */ } await espera(600); try { fs.rmSync(this.perfil, { recursive: true, force: true }); } catch (e) { /* o Chrome ainda segura algum arquivo */ } }
}

// do que é feita cada tarefa longa da linha principal da página
function explicaRastro(ev) {
  const nomes = {}; ev.forEach((e) => { if (e.ph === 'M' && e.name === 'thread_name') nomes[e.pid + ':' + e.tid] = e.args.name; });
  const principal = Object.keys(nomes).filter((k) => nomes[k] === 'CrRendererMain');
  const nav0 = ev.find((e) => e.name === 'navigationStart' || e.name === 'TracingStartedInBrowser');
  const base = nav0 ? nav0.ts : 0;
  for (const k of principal) {
    const doFio = ev.filter((e) => e.pid + ':' + e.tid === k && e.ph === 'X');
    const tarefas = doFio.filter((e) => e.name === 'RunTask' && e.dur > 50000);
    if (!tarefas.length) continue;
    console.log('    rastro (fio ' + k + '):');
    for (const t of tarefas) {
      const dentro = doFio.filter((e) => e !== t && e.ts >= t.ts && e.ts + (e.dur || 0) <= t.ts + t.dur);
      const soma = {};
      const conta = (rot, d) => { soma[rot] = (soma[rot] || 0) + d; };
      // só os eventos "de topo" de cada tipo (sem contar o mesmo tempo duas vezes)
      const tipos = { ParseHTML: 'HTML', EvaluateScript: 'script', 'v8.compile': 'compilar', FunctionCall: 'função', TimerFire: 'timer', FireAnimationFrame: 'quadro', EventDispatch: 'evento', UpdateLayoutTree: 'estilo', Layout: 'layout', Paint: 'pintura', PrePaint: 'pré-pintura', Layerize: 'camadas', 'ResourceReceivedData': 'rede', HitTest: 'toque', 'IntersectionObserverController::computeIntersections': 'observador', ParseAuthorStyleSheet: 'css' };
      const vistos = [];
      for (const e of dentro) {
        const rot = tipos[e.name]; if (!rot) continue;
        if (['script', 'função', 'timer', 'quadro', 'evento'].includes(rot)) {
          const det = e.args && e.args.data ? (e.args.data.url ? e.args.data.url.replace(new RegExp("^https?://[^/]+"), "").slice(0, 30) + (e.args.data.lineNumber ? ':' + e.args.data.lineNumber : '') : '') + (e.args.data.functionName ? ' ' + e.args.data.functionName : '') + (e.args.data.type ? ' ' + e.args.data.type : '') : '';
          if (vistos.some((v) => v.ts <= e.ts && v.ts + v.dur >= e.ts + e.dur)) continue;
          vistos.push(e); conta(rot + (det ? ' (' + det.trim() + ')' : ''), e.dur);
        } else if (!dentro.some((p) => p !== e && p.name === e.name && p.ts <= e.ts && p.ts + p.dur >= e.ts + e.dur && p.dur > e.dur)) conta(rot, e.dur);
      }
      const top = Object.entries(soma).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([r, d]) => r + ' ' + Math.round(d / 1000)).join(' · ');
      console.log('      ' + Math.round((t.ts - base) / 1000) + ' ms  ' + Math.round(t.dur / 1000) + ' ms  ' + top);
      if (process.env.TRACO === '2') for (const e of dentro.filter((x) => x.name === 'Layout' && x.dur > 30000)) {
        const b = (e.args && e.args.beginData) || {}, st = b.stackTrace || (e.args && e.args.data && e.args.data.stackTrace);
        if (!st) { const fn = dentro.filter((x) => x.name === 'FunctionCall' && x.ts <= e.ts && x.ts + x.dur >= e.ts + e.dur).pop(); if (fn && fn.args && fn.args.data) b.fn = (fn.args.data.functionName || '(anônima)') + ' :' + fn.args.data.lineNumber + ':' + fn.args.data.columnNumber; }
        console.log('         layout ' + Math.round(e.dur / 1000) + ' ms · sujos ' + b.dirtyObjects + '/' + b.totalObjects + (b.partialLayout ? ' parcial' : '') + (st && st[0] ? ' · forçado por ' + (st[0].functionName || '?') + ' :' + st[0].lineNumber + ':' + st[0].columnNumber : b.fn ? ' · dentro de ' + b.fn : ''));
      }
    }
  }
}

const kb = (b) => (b / 1024).toFixed(0) + ' KB';
const mediana = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

async function umaCarga(nav) {
  const pedidos = new Map();
  const ouve = (m) => {
    if (m.method === 'Network.requestWillBeSent') pedidos.set(m.params.requestId, { url: m.params.request.url, tipo: m.params.type, bytes: 0 });
    else if (m.method === 'Network.loadingFinished') { const p = pedidos.get(m.params.requestId); if (p) p.bytes = m.params.encodedDataLength; }
  };
  nav.ouvintes.push(ouve);
  const u = new URL(ENDERECO); u.searchParams.set('medir', '0');
  const carregou = new Promise((ok) => { const f = (m) => { if (m.method === 'Page.loadEventFired') { nav.ouvintes = nav.ouvintes.filter((x) => x !== f); ok(); } }; nav.ouvintes.push(f); });
  let rastro = null;
  if (process.env.TRACO) {
    rastro = [];
    nav.ouvintes.push((m) => { if (m.method === 'Tracing.dataCollected') rastro.push(...m.params.value); });
    await nav.cmd('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8.execute', 'blink.user_timing', 'loading'] } });
  }
  const t0 = Date.now();
  await nav.cmd('Page.navigate', { url: u.toString() });
  await Promise.race([carregou, espera(60000)]);
  const tLoad = Date.now() - t0;
  await espera(7000); // os iframes do topo entram depois do load, quando o aparelho fica ocioso
  const m = await nav.avalia('JSON.parse(JSON.stringify(window.__mede))');
  if (rastro) {
    const fim = new Promise((ok) => nav.ouvintes.push((x) => { if (x.method === 'Tracing.tracingComplete') ok(); }));
    await nav.cmd('Tracing.end'); await fim;
    explicaRastro(rastro);
  }
  nav.ouvintes = nav.ouvintes.filter((x) => x !== ouve);
  const tbt = m.longas.filter(([ini]) => ini >= m.fcp).reduce((s, [, d]) => s + Math.max(0, d - 50), 0);
  const host = u.hostname;
  const lista = [...pedidos.values()];
  const deFora = lista.filter((p) => { try { const h = new URL(p.url).hostname; return h !== host && !h.endsWith('.localhost') && h !== 'localhost'; } catch (e) { return false; } });
  if (process.env.DETALHE) { console.log('    saltos:'); m.saltos.filter((x) => x[1] > 0.005).forEach((x) => console.log('      ' + x[0] + ' ms  ' + x[1] + '  ' + x[2])); console.log('    tarefas longas:'); m.longas.forEach((x) => console.log('      ' + x[0] + ' ms  ' + x[1] + ' ms  ' + x[2])); }
  return { fcp: m.fcp, lcp: m.lcp, lcpEl: m.lcpEl, cls: m.cls, tbt, load: tLoad, pedidos: lista.length, bytes: lista.reduce((s, p) => s + p.bytes, 0), foraPedidos: deFora.length, foraBytes: deFora.reduce((s, p) => s + p.bytes, 0), maiores: lista.sort((a, b) => b.bytes - a.bytes).slice(0, 8) };
}

// a rolagem é feita como a de um dedo (gesto de toque do próprio Chrome, ~540 px/s, sem embalo), e a página só
// mede: o intervalo entre quadros (acima de 50 ms é engasgo) e as tarefas longas, por seção
const PREPARA = `(async () => {
  const secs = [...document.querySelectorAll('main > section[id], body > section[id], section.sec[id], header[id], footer')].filter((s, i, a) => a.indexOf(s) === i);
  let atual = '?';
  const ioS = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) atual = e.target.id || e.target.tagName.toLowerCase(); }), { rootMargin: '-50% 0px -50% 0px' });
  secs.forEach((x) => ioS.observe(x));
  const so = window.__soSecao ? document.getElementById(window.__soSecao) : null;
  const ir = async (y) => { for (let i = 0; i < 6; i++) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 300)); } };
  if (so) await ir(Math.max(0, so.getBoundingClientRect().top + scrollY - innerHeight)); else await ir(0);
  await new Promise((r) => setTimeout(r, 1500));
  const M = window.__med = { quadros: [], porSec: {}, longas: [], ativo: true, t0: performance.now(), so, ioS };
  try { M.po = new PerformanceObserver((l) => l.getEntries().forEach((e) => M.longas.push([Math.round(e.duration), atual]))); M.po.observe({ type: 'longtask' }); } catch (e) {}
  let ult = 0;
  const passo = (t) => {
    if (!M.ativo) return;
    if (ult) { const d = t - ult; M.quadros.push(d); const q = M.porSec[atual] || (M.porSec[atual] = { n: 0, ruins: 0, max: 0 }); q.n++; if (d > 50) q.ruins++; if (d > q.max) q.max = d; }
    ult = t; requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
  return true;
})()`;
// quanto falta rolar (até a seção sair pelo alto, ou até o fim da página)
const FALTA = `(() => { const M = window.__med; return M.so ? Math.round(M.so.getBoundingClientRect().bottom) : Math.round(document.documentElement.scrollHeight - innerHeight - scrollY); })()`;
const TERMINA = `(() => {
  const M = window.__med; M.ativo = false; if (M.po) M.po.disconnect(); M.ioS.disconnect();
  const q = M.quadros, ord = q.slice().sort((a, b) => a - b);
  return { segundos: (performance.now() - M.t0) / 1000, quadros: q.length, ruins: q.filter((d) => d > 50).length, p95: ord[Math.floor(ord.length * 0.95)] || 0, max: ord[ord.length - 1] || 0, porSec: M.porSec, longas: M.longas };
})()`;
async function rola(nav) {
  await nav.avalia(PREPARA);
  const trecho = Math.round(P.h * 0.6);
  let antes = Infinity, parado = 0;
  for (let i = 0; i < 400; i++) {
    const falta = await nav.avalia(FALTA);
    if (process.env.DEPURA) console.log('  falta', falta);
    if (falta <= 2) break;
    if (falta >= antes - 1) { if (++parado >= 3) { console.log('  (a rolagem parou de andar; encerrando)'); break; } } else parado = 0;
    antes = falta;
    await Promise.race([nav.cmd('Input.synthesizeScrollGesture', { x: Math.round(P.w / 2), y: Math.round(P.h * 0.8), yDistance: -Math.min(trecho, falta + 4), speed: 540, gestureSourceType: process.env.GESTO || 'mouse', preventFling: true }), espera(20000)]);
  }
  return nav.avalia(TERMINA);
}

(async () => {
  await abreRepasse();
  console.log('Página: ' + ENDERECO + '  ·  perfil: ' + PERFIL + ' (' + P.w + '×' + P.h + ', processador ' + P.cpu + '×' + (P.rede ? ', 4G lento' : '') + ')');
  const cargas = [];
  for (let i = 0; i < +VEZES; i++) {
    const nav = new Nav();
    try { await nav.abre(); cargas.push(await umaCarga(nav)); } finally { await nav.fecha(); }
    const c = cargas[cargas.length - 1];
    console.log('  carga ' + (i + 1) + ': FCP ' + (c.fcp / 1000).toFixed(2) + ' s · LCP ' + (c.lcp / 1000).toFixed(2) + ' s (' + c.lcpEl + ') · CLS ' + c.cls.toFixed(3) + ' · TBT ' + Math.round(c.tbt) + ' ms · load ' + (c.load / 1000).toFixed(1) + ' s');
  }
  const m = (k) => mediana(cargas.map((c) => c[k]));
  console.log('\nMediana: FCP ' + (m('fcp') / 1000).toFixed(2) + ' s · LCP ' + (m('lcp') / 1000).toFixed(2) + ' s · CLS ' + m('cls').toFixed(3) + ' · TBT ' + Math.round(m('tbt')) + ' ms');
  const c0 = cargas[0];
  console.log('Primeiros 7 s depois do load: ' + c0.pedidos + ' pedidos, ' + kb(c0.bytes) + ' (de fora: ' + c0.foraPedidos + ' pedidos, ' + kb(c0.foraBytes) + ')');
  console.log('Maiores:');
  for (const p of c0.maiores) console.log('  ' + kb(p.bytes).padStart(7) + '  ' + p.tipo.padEnd(10) + ' ' + p.url.replace(/\?.*$/, (q) => (q.length > 40 ? q.slice(0, 40) + '…' : q)).slice(0, 110));

  // rolagem (SO_CARGA=1 pula)
  if (process.env.SO_CARGA) return;
  const nav = new Nav();
  try {
    await nav.abre();
    await umaCarga(nav);
    if (process.env.SECAO) await nav.avalia('window.__soSecao = ' + JSON.stringify(process.env.SECAO));
    let rastro = null;
    if (process.env.TRACO && process.env.SECAO) {
      rastro = [];
      nav.ouvintes.push((m) => { if (m.method === 'Tracing.dataCollected') rastro.push(...m.params.value); });
      await nav.cmd('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline'] } });
    }
    const r = await rola(nav);
    if (rastro) {
      const fim = new Promise((ok) => nav.ouvintes.push((x) => { if (x.method === 'Tracing.tracingComplete') ok(); }));
      await nav.cmd('Tracing.end'); await fim;
      // soma por tipo em todas as tarefas longas da rolagem
      const nomes = {}; rastro.forEach((e) => { if (e.ph === 'M' && e.name === 'thread_name') nomes[e.pid + ':' + e.tid] = e.args.name; });
      const fios = Object.keys(nomes).filter((k) => nomes[k] === 'CrRendererMain');
      const longasDe = (k) => rastro.filter((e) => e.pid + ':' + e.tid === k && e.name === 'RunTask' && e.dur > 50000).length;
      const fio = fios.sort((x, y) => longasDe(y) - longasDe(x))[0];
      const ev = rastro.filter((e) => e.pid + ':' + e.tid === fio && e.ph === 'X');
      const soma = {}; let n = 0, tot = 0;
      for (const t of ev.filter((e) => e.name === 'RunTask' && e.dur > 50000)) {
        n++; tot += t.dur;
        for (const e of ev) if (e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur && ['UpdateLayoutTree', 'Layout', 'Paint', 'PrePaint', 'Layerize', 'FunctionCall', 'FireAnimationFrame', 'EventDispatch', 'HitTest', 'ParseHTML', 'TimerFire', 'IntersectionObserverController::computeIntersections', 'Commit', 'RasterTask'].includes(e.name)) soma[e.name] = (soma[e.name] || 0) + e.dur;
      }
      const fns = {};
      for (const t of ev.filter((e) => e.name === 'RunTask' && e.dur > 50000)) for (const e of ev) if (e.name === 'FunctionCall' && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur && e.args && e.args.data) { const k = (e.args.data.functionName || '(anônima)') + ' ' + String(e.args.data.url || '').replace(new RegExp("^https?://[^/]+"), "").slice(0, 25) + ':' + e.args.data.lineNumber; fns[k] = (fns[k] || 0) + e.dur; }
      console.log('Funções nas tarefas longas: ' + Object.entries(fns).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, d]) => k + ' ' + Math.round(d / 1000)).join(' · '));
      if (process.env.TRACO === '2') {
        const est = ev.filter((e) => e.name === 'UpdateLayoutTree' && e.dur > 3000).map((e) => [Math.round(e.dur / 1000), e.args && e.args.elementCount]);
        const media = est.length ? Math.round(est.reduce((x, y) => x + (y[1] || 0), 0) / est.length) : 0;
        console.log('Estilo: ' + est.length + ' recálculos acima de 3 ms, média de ' + media + ' elementos; maiores: ' + est.sort((x, y) => y[0] - x[0]).slice(0, 6).map((x) => x[0] + ' ms/' + x[1]).join(', '));
        const pin = {}; ev.filter((e) => e.name === 'Paint' && e.args && e.args.data).forEach((e) => { const d = e.args.data; const k = (d.nodeName || d.nodeId || '?') + ' ' + (d.clip ? Math.round(d.clip[2] - d.clip[0]) + '×' + Math.round(d.clip[5] - d.clip[1]) : ''); pin[k] = (pin[k] || 0) + e.dur; });
        console.log('Pintura por nó: ' + Object.entries(pin).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, d]) => k + ' ' + Math.round(d / 1000)).join(' · '));
      }
      console.log('Rastro da rolagem: ' + n + ' tarefas longas, ' + Math.round(tot / 1000) + ' ms; por tipo (pode somar aninhado): ' + Object.entries(soma).sort((a, b) => b[1] - a[1]).map(([k, d]) => k + ' ' + Math.round(d / 1000)).join(' · '));
    }
    console.log('\nRolagem de cima a baixo: ' + r.segundos.toFixed(0) + ' s, ' + r.quadros + ' quadros; engasgos (quadro > 50 ms): ' + r.ruins + ' (' + ((r.ruins / r.quadros) * 100).toFixed(1) + '%) · p95 ' + Math.round(r.p95) + ' ms · pior ' + Math.round(r.max) + ' ms');
    for (const [s, q] of Object.entries(r.porSec)) console.log('  ' + s.padEnd(14) + ' ' + String(q.n).padStart(5) + ' quadros · ' + String(q.ruins).padStart(4) + ' engasgos · pior ' + Math.round(q.max) + ' ms');
    const porSecL = {};
    for (const [d, s] of r.longas) { const x = porSecL[s] || (porSecL[s] = { n: 0, soma: 0, max: 0 }); x.n++; x.soma += d; x.max = Math.max(x.max, d); }
    if (r.longas.length) { console.log('Tarefas longas na rolagem:'); for (const [s, x] of Object.entries(porSecL)) console.log('  ' + s.padEnd(14) + ' ' + x.n + ' tarefas, ' + Math.round(x.soma) + ' ms no total, pior ' + Math.round(x.max) + ' ms'); }
  } finally { await nav.fecha(); }
})().catch((e) => { console.error('erro:', e.message); process.exit(1); });
