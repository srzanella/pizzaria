'use strict';
// Abre uma página no Chrome sem janela, tira a foto da tela e roda passos em JavaScript na página (para conferir a
// loja no celular e no computador sem usar o navegador de ninguém). Mostra também os saltos de layout (CLS) com os
// elementos que pularam e os erros do console.
//
// uso: node testes/tela-loja.js <endereço> [perfil] [saída.png] [passos.js]
//   perfil: celular (375×812, toque; padrão) ou pc (1366×900)
//   passos.js: arquivo com uma lista JSON de passos [{ js: "...", espera: ms, foto: "arquivo.png", alto: true }]
//              "js" roda na página (pode devolver um valor, que sai no terminal; "arquivo": o mesmo, lido de um
//              arquivo, ex.: testes/acessibilidade-loja.js); "alto" fotografa a página até 3.200 px (ou até o número dado)
//   ESPERA=ms (padrão 2500) depois do load antes da primeira foto
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');

const CHROMES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const CHROME = process.env.CHROME || CHROMES.find((c) => fs.existsSync(c));
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const pegaJSON = (url) => new Promise((ok, falha) => http.get(url, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { falha(e); } }); }).on('error', falha));
const [ENDERECO, PERFIL = 'celular', FOTO = '', PASSOS = ''] = process.argv.slice(2);
if (!ENDERECO) { console.log('uso: node testes/tela-loja.js <endereço> [celular|pc] [saída.png] [passos.json]'); process.exit(1); }
const P = { celular: { w: 375, h: 812, dpr: 2, mobile: true }, pc: { w: 1366, h: 900, dpr: 1, mobile: false } }[PERFIL];
if (!P) { console.error('perfil: celular ou pc'); process.exit(1); }

const SONDA = `(() => {
  const M = window.__tela = { cls: 0, saltos: [] };
  const nome = (el) => el && el.tagName ? el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') : '?';
  const r = (x) => x ? Math.round(x.x) + ',' + Math.round(x.y) + ' ' + Math.round(x.width) + 'x' + Math.round(x.height) : '';
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (e.hadRecentInput) return; M.cls += e.value; M.saltos.push([Math.round(e.startTime), +e.value.toFixed(4), (e.sources || []).map((s) => nome(s.node) + ' ' + r(s.previousRect) + ' → ' + r(s.currentRect)).slice(0, 4)]); })).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
})();`;

(async () => {
  const porta = 9800 + Math.floor(Math.random() * 150);
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-tela-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + porta, '--user-data-dir=' + perfil, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--mute-audio', '--window-size=' + P.w + ',' + P.h, 'about:blank'], { stdio: 'ignore' });
  let lista;
  for (let i = 0; i < 80; i++) { try { lista = await pegaJSON('http://127.0.0.1:' + porta + '/json/list'); if (lista.find((t) => t.type === 'page')) break; } catch (e) { /* subindo */ } await espera(250); }
  const ws = new WebSocket(lista.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, falha) => { ws.onopen = ok; ws.onerror = falha; });
  let id = 0; const pend = new Map(); const ouvintes = [];
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const { ok, falha } = pend.get(m.id); pend.delete(m.id); if (m.error) falha(new Error(m.error.message)); else ok(m.result); } else if (m.method) ouvintes.forEach((f) => f(m)); };
  const cmd = (method, params) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params: params || {} })); return new Promise((ok, falha) => pend.set(i, { ok, falha })); };
  const avalia = async (expr) => { const r = await cmd('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text); return r.result.value; };
  const erros = [];
  ouvintes.push((m) => {
    if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') erros.push(m.params.args.map((a) => a.value || a.description || '').join(' '));
  });
  await cmd('Page.enable'); await cmd('Runtime.enable');
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: SONDA });
  await cmd('Emulation.setDeviceMetricsOverride', { width: P.w, height: P.h, deviceScaleFactor: P.dpr, mobile: P.mobile });
  await cmd('Emulation.setTouchEmulationEnabled', P.mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
  if (P.mobile) await cmd('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
  const carregou = new Promise((ok) => ouvintes.push((m) => { if (m.method === 'Page.loadEventFired') ok(); }));
  await cmd('Page.navigate', { url: ENDERECO });
  await Promise.race([carregou, espera(30000)]);
  await espera(+process.env.ESPERA || 2500);
  const foto = async (arq, alto) => {
    let clip;
    if (alto) { const h = await avalia('document.documentElement.scrollHeight'); clip = { x: 0, y: 0, width: P.w, height: Math.min(h, typeof alto === 'number' ? alto : 3200), scale: 1 }; }
    const r = await cmd('Page.captureScreenshot', Object.assign({ format: 'png' }, alto ? { clip, captureBeyondViewport: true } : {}));
    fs.writeFileSync(arq, Buffer.from(r.data, 'base64'));
    console.log('foto: ' + arq);
  };
  if (FOTO) await foto(FOTO);
  const passos = PASSOS ? JSON.parse(fs.readFileSync(PASSOS, 'utf8')) : [];
  for (const p of passos) {
    if (p.arquivo) p.js = fs.readFileSync(path.resolve(__dirname, '..', p.arquivo), 'utf8');
    if (p.js) { try { const v = await avalia(p.js); if (v !== undefined) console.log('→ ' + (typeof v === 'string' ? v : JSON.stringify(v))); } catch (e) { console.log('✗ ' + e.message.split('\n')[0]); } }
    if (p.espera) await espera(p.espera);
    if (p.foto) await foto(p.foto, p.alto);
  }
  const t = await avalia('window.__tela');
  console.log('CLS ' + t.cls.toFixed(3));
  t.saltos.filter((s) => s[1] > 0.001).forEach((s) => console.log('  ' + s[0] + ' ms ' + s[1] + '  ' + s[2].join(' | ')));
  if (erros.length) console.log('erros:\n  ' + erros.slice(0, 10).join('\n  '));
  try { ws.close(); } catch (e) { /* já fechado */ }
  chrome.kill();
  await espera(500);
  try { fs.rmSync(perfil, { recursive: true, force: true }); } catch (e) { /* o Chrome ainda segura algum arquivo */ }
  process.exit(0);
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });
