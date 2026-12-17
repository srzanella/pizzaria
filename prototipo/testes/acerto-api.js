'use strict';
/*
 * Teste de ponta a ponta do acerto dos entregadores (acerto.js), contra o servidor rodando (node server.js), na
 * empresa de teste teste-f3-pizza (testes/prepara-f3.js). Nunca roda na Pereira.
 *
 *   node testes/acerto-api.js            (servidor ligado: PORT do ambiente ou 5180)
 *
 * Grava entregas concluídas num período isolado (março de 2020), com um entregador cadastrado (e uma jornada do app)
 * e um só digitado, e confere: login exigido; repasse pela regra padrão (taxa, frete grátis pela faixa); km
 * estimado e GPS; bairros; troca da regra só pelo administrador, com validação; e o cálculo com a regra nova.
 * No fim apaga o que criou e devolve a regra como estava.
 */
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const RAIZ = path.join(__dirname, '..');
try { for (const l of fs.readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); } } catch (e) { /* sem .env */ }
const { Client } = require(path.join(RAIZ, 'node_modules', 'pg'));
const { prepara } = require('./prepara-f3.js');
const PORTA = +process.env.PORT || 5180;
const BASE = process.env.DATABASE_URL || 'postgres://pizzaria:' + encodeURIComponent(process.env.POSTGRES_PASSWORD || '') + '@127.0.0.1:5433/pizzaria';
const comBanco = (u, b) => u.replace(/\/[^/?]*(\?|$)/, '/' + b + '$1');
const SLUG = 'teste-f3-pizza';
const DE = '2020-03-02', ATE = '2020-03-03';

let falhas = 0, passos = 0;
const ok = (cond, msg, extra) => { passos++; if (cond) console.log('  ✓ ' + msg); else { falhas++; console.log('  ✗ ' + msg + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 400) : '')); } };
const perto = (a, b) => Math.abs(+a - +b) < 0.011;

function req(metodo, caminho, corpo, cookie) {
  return new Promise((resolve, reject) => {
    const dados = corpo === undefined ? null : Buffer.from(JSON.stringify(corpo));
    const host = SLUG + '.localhost:' + PORTA;
    const r = http.request({ host: '127.0.0.1', port: PORTA, path: caminho, method: metodo, headers: Object.assign({ Host: host, Origin: 'http://' + host }, dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {}, cookie ? { Cookie: cookie } : {}) }, (res) => {
      const partes = [];
      res.on('data', (d) => partes.push(d));
      res.on('end', () => { const t = Buffer.concat(partes).toString(); let j = null; try { j = JSON.parse(t); } catch (e) { /* html */ } resolve({ status: res.statusCode, json: j }); });
    });
    r.on('error', reject);
    if (dados) r.write(dados);
    r.end();
  });
}
const quando = (dia, hh, mm) => new Date(Date.parse(dia + 'T00:00:00-03:00') + (hh * 60 + mm) * 60000).toISOString();

(async () => {
  const [emp] = (await prepara()).filter((x) => x.empresa === SLUG);
  if (!emp) throw new Error('empresa de teste ' + SLUG + ' não preparada');
  const ADMIN = emp.cookieAdmin;
  const ctl = new Client({ connectionString: comBanco(BASE, 'saas') });
  await ctl.connect();
  const info = (await ctl.query('SELECT banco, banco_url FROM empresas WHERE slug = $1', [SLUG])).rows[0];
  await ctl.end();
  const db = new Client({ connectionString: info.banco_url || comBanco(BASE, info.banco) });
  await db.connect();
  const regraAntes = (await db.query("SELECT valor FROM config WHERE chave = 'acertoEntregadores'")).rows[0];
  const tokEquipe = crypto.randomBytes(24).toString('base64url');
  const marca = 'acerto-teste-' + crypto.randomBytes(4).toString('hex');
  let entId = null;
  try {
    await db.query("DELETE FROM config WHERE chave = 'acertoEntregadores'");
    await db.query("INSERT INTO sessoes (token, usuario, nome, admin, expira) VALUES ($1, 'teste-equipe', 'Equipe (teste)', false, now() + interval '1 hour')", [tokEquipe]);
    const EQUIPE = 'pp_sess=' + tokEquipe;
    // faixas da loja, para conferir o frete grátis pela faixa
    const faixas = (await req('GET', '/api/analise?de=' + DE + '&ate=' + DE, undefined, ADMIN)).json.faixas;
    const faixa = (km) => { const f = faixas.slice().sort((a, b) => a.ateKm - b.ateKm); return (f.find((x) => km <= x.ateKm) || f[f.length - 1]).taxa; };

    console.log('Entregador e entregas de teste');
    const e = await req('POST', '/api/entregadores', { nome: 'Teste Acerto ' + marca.slice(-4) }, ADMIN);
    ok(e.status === 201, 'entregador cadastrado', e);
    entId = e.json.id;
    const ped = async (o) => {
      const criado = quando(o.dia, 19, o.min || 0);
      const dados = { cliente: { nome: 'Cliente ' + marca, fone: '' }, endereco: { bairro: o.bairro, cidade: 'Franca/SP', rua: 'Rua Teste', numero: '1' }, km: o.km, taxa: o.taxa, freteGratis: o.taxa === 0, entregador: o.nome || '', itens: [],
        historico: [{ status: 'novo', em: criado }, { status: 'saiu', em: quando(o.dia, 19, (o.min || 0) + 20) }, { status: 'concluido', em: quando(o.dia, 19, (o.min || 0) + 20 + o.rua) }] };
      await db.query("INSERT INTO pedidos (token, codigo, dia, criado_em, atualizado_em, canal, status, modo, total, cliente_chave, dados, demo, entregador_id) VALUES ($1, $2, $3, $4, $4, 'site', $5, 'entrega', $6, $7, $8::jsonb, false, $9)",
        [marca + '-' + crypto.randomBytes(6).toString('hex'), 'T' + Math.floor(Math.random() * 9000 + 1000), o.dia, criado, o.status || 'concluido', o.total, 'nome:' + marca, JSON.stringify(dados), o.ent ? entId : null]);
    };
    await ped({ dia: DE, ent: true, km: 2, taxa: 5, bairro: 'Centro', rua: 10, total: 60 });
    await ped({ dia: DE, ent: true, km: 7, taxa: 0, bairro: 'Vila Real', rua: 20, total: 90, min: 30 });
    await ped({ dia: ATE, ent: true, km: 4, taxa: 8, bairro: 'Centro', rua: 15, total: 50 });
    await ped({ dia: ATE, nome: 'Moto Digitado ' + marca.slice(-4), km: 3, taxa: 6, bairro: 'Centro', rua: 12, total: 40 });
    await ped({ dia: ATE, km: 3, taxa: 6, bairro: 'Centro', rua: 12, total: 40 });                       // sem entregador
    await ped({ dia: ATE, ent: true, km: 9, taxa: 9, bairro: 'Centro', rua: 12, total: 40, status: 'cancelado' }); // não entra
    await db.query("INSERT INTO jornadas (entregador_id, inicio, fim, km, pontos) VALUES ($1, $2, $3, 18.4, 100)", [entId, quando(DE, 18, 0), quando(DE, 23, 0)]);

    console.log('Acesso');
    ok((await req('GET', '/api/acerto?de=' + DE + '&ate=' + ATE)).status === 401, 'sem login: 401');
    ok((await req('GET', '/api/acerto?de=' + ATE + '&ate=' + DE, undefined, ADMIN)).status === 400, 'período invertido: 400');

    console.log('Regra padrão (repassa a taxa; frete grátis paga a faixa)');
    let r = await req('GET', '/api/acerto?de=' + DE + '&ate=' + ATE, undefined, EQUIPE);
    ok(r.status === 200, 'a equipe vê o relatório', r.status);
    let a = r.json.entregadores.find((x) => x.id === entId), d = r.json.entregadores.find((x) => x.id === null && /Moto Digitado/.test(x.nome));
    ok(a && a.entregas === 3 && a.dias === 2, 'cadastrado: 3 entregas em 2 dias (o cancelado fica fora)', a);
    ok(a && perto(a.repasse, 5 + faixa(7) + 8), 'cadastrado: 5 + taxa da faixa no frete grátis (' + faixa(7) + ') + 8', a && a.repasse);
    ok(a && perto(a.kmEstimado, (2 + 7 + 4) * 2) && perto(a.kmGps, 18.4) && a.horasJornada === 5, 'cadastrado: 26 km estimados, 18,4 km de GPS em 5 h', a);
    ok(a && a.minutosRua === 15 && a.freteGratis === 1 && perto(a.taxas, 13), 'cadastrado: 15 min na rua em média, 1 frete grátis, R$ 13 cobrados', a);
    ok(d && d.entregas === 1 && perto(d.repasse, 6), 'só digitado: 1 entrega, R$ 6', d);
    ok(r.json.alertas.semEntregador >= 1, 'entrega sem entregador no alerta', r.json.alertas);
    ok(r.json.bairros.some((b) => b.nome === 'Centro' && b.entregas >= 3 && b.cidade === 'Franca'), 'bairro Centro com a cidade', r.json.bairros);
    ok(/taxa de entrega cobrada/.test(r.json.regraTexto), 'a regra em texto', r.json.regraTexto);

    console.log('Troca da regra');
    ok((await req('PUT', '/api/acerto/regra', { modo: 'fixo', valorEntrega: 7 }, EQUIPE)).status === 403, 'equipe não muda a regra: 403');
    ok((await req('PUT', '/api/acerto/regra', { modo: 'fixo', valorEntrega: '' }, ADMIN)).status === 400, 'fixo sem valor: 400');
    ok((await req('PUT', '/api/acerto/regra', { modo: 'bobagem' }, ADMIN)).status === 400, 'forma inválida: 400');
    const pr = await req('PUT', '/api/acerto/regra', { modo: 'fixo', valorEntrega: '6,50', diaria: '20' }, ADMIN);
    ok(pr.status === 200 && pr.json.regra.valorEntrega === 6.5 && pr.json.regra.diaria === 20, 'administrador grava R$ 6,50 por entrega + diária de R$ 20', pr.json);
    r = await req('GET', '/api/acerto?de=' + DE + '&ate=' + ATE, undefined, ADMIN);
    a = r.json.entregadores.find((x) => x.id === entId);
    ok(a && perto(a.porEntregas, 19.5) && perto(a.diarias, 40) && perto(a.repasse, 59.5), 'cadastrado: 3 × 6,50 + 2 diárias = R$ 59,50', a);
    await req('PUT', '/api/acerto/regra', { modo: 'km', valorKm: 1, minimo: 5, diaria: 0 }, ADMIN);
    r = await req('GET', '/api/acerto?de=' + DE + '&ate=' + ATE, undefined, ADMIN);
    a = r.json.entregadores.find((x) => x.id === entId);
    ok(a && perto(a.repasse, 5 + 14 + 8), 'por km com mínimo: 5 (4 km) + 14 + 8 = R$ 27', a && a.repasse);
    ok((await req('GET', '/api/acerto/regra', undefined, EQUIPE)).json.regra.modo === 'km', 'a equipe lê a regra');

    console.log('Página da gestão');
    const g = await new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port: PORTA, path: '/gestao', headers: { Host: SLUG + '.localhost:' + PORTA, Cookie: ADMIN } }, (res) => { let t = ''; res.on('data', (x) => { t += x; }); res.on('end', () => resolve(t)); }).on('error', reject));
    ok(/PAGINAS\.acerto/.test(g) && /Acerto dos entregadores/.test(g), 'a gestão traz a página do acerto');
  } finally {
    await db.query('DELETE FROM pedidos WHERE token LIKE $1', [marca + '-%']).catch(() => {});
    if (entId) await db.query('DELETE FROM entregadores WHERE id = $1', [entId]).catch(() => {}); // jornadas saem junto (cascade)
    await db.query('DELETE FROM sessoes WHERE token = $1', [tokEquipe]).catch(() => {});
    if (regraAntes) await db.query("INSERT INTO config (chave, valor) VALUES ('acertoEntregadores', $1::jsonb) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor", [JSON.stringify(regraAntes.valor)]).catch(() => {});
    else await db.query("DELETE FROM config WHERE chave = 'acertoEntregadores'").catch(() => {});
    await db.end();
  }
  console.log('\n' + (falhas ? falhas + ' de ' + passos + ' verificações falharam.' : 'Tudo certo: ' + passos + ' verificações.'));
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
