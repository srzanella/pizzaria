'use strict';
/*
 * Teste do cálculo do acerto dos entregadores (acerto.js → calcula), sem banco e sem servidor.
 *
 *   node testes/acerto-calculo.js
 *
 * Confere as três regras (taxa, fixo, km), o frete grátis (faixa ou nada), o km pela região quando o pedido não tem
 * km, a diária por dia trabalhado, entregador cadastrado e só digitado, entrega sem entregador, jornadas do GPS,
 * bairros e tempos, e a validação da regra que vem da tela.
 */
const path = require('path');
const A = require(path.join(__dirname, '..', 'acerto.js'));

let falhas = 0, passos = 0;
const ok = (cond, msg, extra) => { passos++; if (cond) console.log('  ✓ ' + msg); else { falhas++; console.log('  ✗ ' + msg + (extra !== undefined ? ' → ' + JSON.stringify(extra).slice(0, 400) : '')); } };
const perto = (a, b) => Math.abs(+a - +b) < 0.011;

const faixas = [{ ateKm: 3, taxa: 5 }, { ateKm: 10, taxa: 10 }, { ateKm: 20, taxa: 15 }];
const bairros = [{ nome: 'Jardim Paulista', km: 4 }];
const hora = (dia, hh, mm) => new Date(Date.parse(dia + 'T00:00:00-03:00') + (hh * 60 + mm) * 60000).toISOString();
let seq = 0;
function ped(o) {
  seq++;
  const criado = hora(o.dia, o.h || 19, 0);
  const hist = [{ status: 'novo', em: criado }];
  if (o.rua !== undefined) hist.push({ status: 'saiu', em: hora(o.dia, o.h || 19, 30) }, { status: 'concluido', em: hora(o.dia, o.h || 19, 30 + o.rua) });
  return { id: seq, codigo: 'P' + seq, dia: o.dia, criado_em: criado, total: o.total || 50, entregador_id: o.id == null ? null : o.id, demo: !!o.demo,
    dados: { km: o.km === undefined ? null : o.km, taxa: o.taxa === undefined ? 0 : o.taxa, entregador: o.nome || '', endereco: { bairro: o.bairro || 'Centro', cidade: 'Ribeirão Preto/SP' }, historico: hist } };
}
const pedidos = [
  ped({ dia: '2026-12-01', id: 1, km: 2.5, taxa: 5, bairro: 'Centro', rua: 12, total: 60 }),       // faixa 1, taxa cobrada 5
  ped({ dia: '2026-12-01', id: 1, km: 8, taxa: 0, bairro: 'Vila Tibério', rua: 20, total: 80 }),    // frete grátis, faixa 10
  ped({ dia: '2026-12-02', id: 1, km: null, taxa: 10, bairro: 'jardim paulista', rua: 18 }),         // sem km: região (4 km)
  ped({ dia: '2026-12-02', nome: 'Zé da Moto', km: 25, taxa: 15, bairro: 'Centro', rua: 30 }),       // além da última faixa
  ped({ dia: '2026-12-02', nome: '  zé  da moto ', km: 1, taxa: 5, bairro: 'Centro' }),             // mesmo nome, sem tempos
  ped({ dia: '2026-12-02', km: 3, taxa: 5, bairro: 'Centro' }),                                       // sem entregador
  ped({ dia: '2026-12-03', id: 2, km: null, taxa: 7, bairro: 'Sem Região' })                          // sem km nenhum
];
const nomes = { 1: 'Ana Souza', 2: 'Bruno', 3: 'Carla (só jornada)' };
const jornadas = [
  { entregador_id: 1, inicio: hora('2026-12-01', 18, 0), fim: hora('2026-12-01', 23, 0), km: 31.26 },
  { entregador_id: 1, inicio: hora('2026-12-02', 18, 0), fim: hora('2026-12-02', 22, 0), km: 20 },
  { entregador_id: 3, inicio: hora('2026-12-02', 18, 0), fim: hora('2026-12-02', 19, 0), km: 4 }
];
const base = { pedidos, nomes, jornadas, faixas, bairros };
const por = (r, nome) => r.entregadores.find((e) => e.nome === nome);

console.log('Regra padrão: repassa a taxa; frete grátis paga a faixa');
let r = A.calcula(Object.assign({}, base, { regra: null }));
const ana = por(r, 'Ana Souza'), ze = por(r, 'Zé da Moto'), bruno = por(r, 'Bruno'), carla = por(r, 'Carla (só jornada)');
ok(r.regra.modo === 'taxa' && r.regra.freteGratis === 'faixa', 'sem regra gravada usa a padrão', r.regra);
ok(ana && ana.entregas === 3 && perto(ana.porEntregas, 5 + 10 + 10), 'Ana: 3 entregas, R$ 25 (5 cobrada + 10 da faixa no frete grátis + 10 cobrada)', ana);
ok(ana.freteGratis === 1 && perto(ana.taxas, 15), 'Ana: 1 frete grátis, R$ 15 em taxas cobradas', ana);
ok(perto(ana.kmEstimado, (2.5 + 8 + 4) * 2) && ana.semKm === 0, 'Ana: km estimado ida e volta, com a região no pedido sem km (29 km)', ana.kmEstimado);
ok(perto(ana.kmGps, 51.3) && ana.jornadas === 2 && ana.horasJornada === 9, 'Ana: km GPS 51,3 em 2 jornadas, 9 h', ana);
ok(ana.entregasPorHora === 0.3 && ana.dias === 2, 'Ana: 2 dias, 0,3 entrega por hora de jornada', ana);
ok(ana.minutosRua === Math.round((12 + 20 + 18) / 3) && ana.kmMedio === 4.8, 'Ana: tempo médio na rua e km médio por entrega', ana);
ok(ana.bairros.length === 3 && ana.bairros.some((b) => b.nome === 'jardim paulista'), 'Ana: 3 bairros atendidos', ana.bairros);
ok(ze && ze.id === null && ze.entregas === 2 && perto(ze.porEntregas, 20), 'Zé (só digitado, nome com espaços e maiúsculas juntos): 2 entregas, R$ 20', ze);
ok(bruno && bruno.semKm === 1 && bruno.kmEstimado === 0 && perto(bruno.repasse, 7), 'Bruno: sem km nenhum fica fora do km e recebe a taxa', bruno);
ok(carla && carla.entregas === 0 && carla.kmGps === 4 && carla.repasse === 0, 'Carla: só jornada aparece com o km GPS e sem repasse', carla);
ok(r.alertas.semEntregador === 1 && perto(r.alertas.semEntregadorValor, 5), 'entrega sem entregador vai para o alerta e não soma', r.alertas);
ok(r.alertas.semKm === 1 && r.alertas.kmPorBairro === 1, 'alertas de km: 1 sem km, 1 pelo bairro', r.alertas);
ok(r.totais.entregas === 6 && r.totais.entregadores === 3 && perto(r.totais.repasse, 25 + 20 + 7), 'totais: 6 entregas, 3 entregadores, R$ 52', r.totais);
ok(r.entregadores[0].nome === 'Ana Souza', 'lista em ordem do maior repasse', r.entregadores.map((e) => e.nome));
const centro = r.bairros.find((b) => b.nome === 'Centro');
ok(centro && centro.entregas === 3 && centro.entregadores === 2 && centro.cidade === 'Ribeirão Preto', 'bairro Centro: 3 entregas, 2 entregadores, cidade sem a UF', centro);
ok(r.entregas.length === 7 && r.entregas.find((x) => !x.entregador).repasse === 0, 'lista de entregas inclui a sem entregador, com repasse zero', r.entregas.length);

console.log('Frete grátis não paga');
r = A.calcula(Object.assign({}, base, { regra: { modo: 'taxa', freteGratis: 'zero' } }));
ok(perto(por(r, 'Ana Souza').porEntregas, 15), 'Ana: R$ 15 (o frete grátis não paga)', por(r, 'Ana Souza'));

console.log('Valor fixo por entrega + diária');
r = A.calcula(Object.assign({}, base, { regra: { modo: 'fixo', valorEntrega: 6.5, diaria: 30 } }));
ok(perto(por(r, 'Ana Souza').porEntregas, 19.5) && perto(por(r, 'Ana Souza').diarias, 60) && perto(por(r, 'Ana Souza').repasse, 79.5), 'Ana: 3 × 6,50 + 2 diárias de 30 = R$ 79,50', por(r, 'Ana Souza'));
ok(perto(por(r, 'Carla (só jornada)').repasse, 0), 'sem entrega no dia não ganha diária', por(r, 'Carla (só jornada)'));
ok(r.regraTexto === 'R$ 6,50 por entrega + diária de R$ 30,00 por dia com entrega', 'a regra em uma frase', r.regraTexto);

console.log('Valor por km com mínimo');
r = A.calcula(Object.assign({}, base, { regra: { modo: 'km', valorKm: 0.8, minimo: 5 } }));
// Ana: 5 km → 4,00 → mínimo 5; 16 km → 12,80; 8 km → 6,40
ok(perto(por(r, 'Ana Souza').porEntregas, 5 + 12.8 + 6.4), 'Ana: mínimo 5 + 12,80 + 6,40 = R$ 24,20', por(r, 'Ana Souza'));
ok(perto(por(r, 'Bruno').porEntregas, 5), 'Bruno sem km recebe o mínimo', por(r, 'Bruno'));

console.log('Validação da regra');
const v = A.regraValida({ modo: 'xyz', valorEntrega: '7,25', valorKm: -3, minimo: 'abc', diaria: '1.234,50', freteGratis: 'talvez' });
ok(v.modo === 'taxa' && v.valorEntrega === 7.25 && v.valorKm === 0 && v.minimo === 0 && v.diaria === 1234.5 && v.freteGratis === 'faixa', 'modo inválido mantém o atual; "7,25" e "1.234,50" viram número; negativo e texto viram 0', v);
ok(A.regraValida({ valorEntrega: 99999 }).valorEntrega === 1000, 'valor absurdo fica no teto', A.regraValida({ valorEntrega: 99999 }));
ok(A.taxaDaFaixa(faixas, 3) === 5 && A.taxaDaFaixa(faixas, 3.1) === 10 && A.taxaDaFaixa(faixas, 50) === 15 && A.taxaDaFaixa(faixas, null) === null, 'taxa da faixa: limite incluso, além da última usa a maior');

console.log('Período vazio');
r = A.calcula({ pedidos: [], nomes: {}, jornadas: [], regra: null, faixas, bairros });
ok(r.totais.entregas === 0 && r.entregadores.length === 0 && r.totais.ticket === null && r.totais.kmGps === null, 'sem nada: zeros e nulos, sem erro', r.totais);

console.log('\n' + (falhas ? falhas + ' de ' + passos + ' verificações falharam.' : 'Tudo certo: ' + passos + ' verificações.'));
process.exit(falhas ? 1 : 0);
