'use strict';
/*
 * Módulos adicionais SALÃO e RODÍZIO (SALAO.md): consumo no local, ligados pelo portal (recursos.js).
 *
 *  - mesas: cada uma com um código aleatório no QR (/m/<código>) e, se quiser, um tablet pareado (/tablet).
 *  - conta da mesa (contas_mesa): fica aberta e recebe várias rodadas; cada rodada é um pedido (tabela pedidos, modo
 *    "mesa", mesa_conta_id) que vai direto para a cozinha. Bebidas (setor "bar") vão num pedido à parte, que não
 *    aparece na cozinha. O primeiro pedido numa mesa livre abre a conta sozinho (aberta pelo cliente, em destaque).
 *  - taxa de serviço: percentual da loja, automática; o garçom tira (fica registrado quem tirou e quando).
 *  - fechamento: o garçom fecha com uma ou mais formas de pagamento e imprime a conta (não é documento fiscal).
 *  - rodízio: o garçom abre com adultos e crianças (preço por pessoa por dia e turno; criança por faixa de idade);
 *    a mesa pede sabores (fatias, sem preço), no máximo N aguardando; a cozinha vê os sabores agrupados.
 *  - módulo desligado (ou fim do teste): os dados ficam; o QR só mostra o cardápio; contas abertas ainda fecham.
 *  - limite de mesas da faixa contratada: só as N primeiras mesas ativas recebem pedidos; não cadastra além.
 *
 * Preços: o cardápio do salão (loja.dadosSalao: itens "só delivery" fora, "preço no salão" por cima, sem promoções)
 * passa pela mesma conta do site (precos.js / precos-lanches.js); vale sempre a conta do servidor.
 */
const crypto = require('crypto');

const ESQUEMA = `
  CREATE TABLE IF NOT EXISTS mesas (
    id BIGSERIAL PRIMARY KEY,
    numero TEXT NOT NULL,
    area TEXT NOT NULL DEFAULT '',
    lugares INT NOT NULL DEFAULT 4,
    token TEXT NOT NULL UNIQUE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    ordem INT NOT NULL DEFAULT 0,
    tablet_hash TEXT UNIQUE,
    tablet_par_hash TEXT,
    tablet_par_expira TIMESTAMPTZ,
    tablet_em TIMESTAMPTZ,
    tablet_visto TIMESTAMPTZ,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS mesas_numero ON mesas (lower(numero)) WHERE ativo;
  CREATE TABLE IF NOT EXISTS contas_mesa (
    id BIGSERIAL PRIMARY KEY,
    mesa_id BIGINT NOT NULL REFERENCES mesas(id),
    situacao TEXT NOT NULL DEFAULT 'aberta',
    dia DATE NOT NULL,
    aberta_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    fechada_em TIMESTAMPTZ,
    aberta_por TEXT NOT NULL DEFAULT '',
    pelo_cliente BOOLEAN NOT NULL DEFAULT FALSE,
    garcom TEXT NOT NULL DEFAULT '',
    fechada_por TEXT NOT NULL DEFAULT '',
    pessoas INT,
    rodizio JSONB,
    taxa_pct NUMERIC(5,2) NOT NULL DEFAULT 10,
    sem_taxa BOOLEAN NOT NULL DEFAULT FALSE,
    sem_taxa_por TEXT NOT NULL DEFAULT '',
    sem_taxa_em TIMESTAMPTZ,
    desconto NUMERIC(12,2) NOT NULL DEFAULT 0,
    pagamentos JSONB NOT NULL DEFAULT '[]'::jsonb,
    subtotal NUMERIC(12,2),
    taxa NUMERIC(12,2),
    total NUMERIC(12,2),
    chamado TEXT,
    chamado_em TIMESTAMPTZ,
    impressa_em TIMESTAMPTZ,
    motivo TEXT NOT NULL DEFAULT '',
    demo BOOLEAN NOT NULL DEFAULT FALSE,
    historico JSONB NOT NULL DEFAULT '[]'::jsonb
  );
  CREATE UNIQUE INDEX IF NOT EXISTS contas_mesa_aberta ON contas_mesa (mesa_id) WHERE situacao = 'aberta';
  CREATE INDEX IF NOT EXISTS contas_mesa_dia ON contas_mesa (dia);
  ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS mesa_conta_id BIGINT REFERENCES contas_mesa(id);
  CREATE INDEX IF NOT EXISTS pedidos_mesa_conta ON pedidos (mesa_conta_id) WHERE mesa_conta_id IS NOT NULL;
  CREATE TABLE IF NOT EXISTS rodizio_fornadas (
    id BIGSERIAL PRIMARY KEY,
    dia DATE NOT NULL,
    sabor TEXT NOT NULL,
    nome TEXT NOT NULL DEFAULT '',
    doce BOOLEAN NOT NULL DEFAULT FALSE,
    pedidos INT NOT NULL DEFAULT 0,
    mesas TEXT NOT NULL DEFAULT '',
    por TEXT NOT NULL DEFAULT '',
    em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS rodizio_fornadas_dia ON rodizio_fornadas (dia);
`;
const CONFIG_PADRAO = {
  taxaPct: 10,
  pinTablet: '',
  rodizio: {
    maxPendentes: 2,
    corteAlmoco: '16:00',               // antes disso é almoço; depois, jantar
    precos: [{ dias: [0, 1, 2, 3, 4, 5, 6], turno: 'todos', valor: 0 }],
    criancas: [{ ate: 5, pct: 0 }, { ate: 10, pct: 50 }],
    sabores: [],                        // vazio = todos os sabores ativos do cardápio do salão
    modelo: 'pedido',                   // pedido (a mesa pede) | passando (garçons oferecem) | ambos
    rotacao: [],                        // ordem dos sabores que passam (vazio = os salgados do rodízio, na ordem do cardápio)
    doces: []                           // sabores que contam como doce (vazio = categoria "Doces")
  }
};
const MODELOS = ['pedido', 'passando', 'ambos'];
const SINAIS = ['sim', 'pausa', 'doce']; // sinal da mesa no rodízio passando: pode trazer, pausa, só doce
const PASSANDO_MIN = 15;                  // "passando agora" = saiu do forno nestes minutos
const PAGAMENTOS = ['pix', 'credito', 'debito', 'dinheiro', 'vale', 'outro'];
const NOMES_PAG = { pix: 'Pix', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro', vale: 'Vale-refeição', outro: 'Outro' };

module.exports = function criaSalao(ctx) {
  const { pool, um, todos, transacao, erro, json, jsonZ, lerCorpo, ipDe, txt, limite, exigeSessao, exigeAdmin, lerConfig, gravaConfig,
    diaOperacional, publicaEvento, publica, recursos, linhaParaPedido, dadosDoPedido, chaveCliente, validaPedido, dadosSalao, precosSalao } = ctx;
  const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
  const cent = (v) => Math.round((+v || 0) * 100) / 100;
  const novoToken = () => crypto.randomBytes(9).toString('base64url'); // 12 letras: não dá para adivinhar a mesa vizinha
  const avisaMesa = (mesaId, tipo) => publicaEvento({ k: 'salao', mesa: mesaId, tipo: tipo || 'mudou' });

  /* ---------------- configuração ---------------- */
  async function config() {
    const c = await lerConfig('salao', {});
    const r = Object.assign({}, CONFIG_PADRAO.rodizio, (c && c.rodizio) || {});
    return Object.assign({}, CONFIG_PADRAO, c || {}, { rodizio: r });
  }
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  function validaConfig(b, atual) {
    const n = JSON.parse(JSON.stringify(atual));
    if (b.taxaPct !== undefined) { const t = +b.taxaPct; if (!(t >= 0 && t <= 30)) throw erro(400, 'Taxa de serviço: de 0 a 30%.'); n.taxaPct = Math.round(t * 100) / 100; }
    if (b.pinTablet !== undefined) { const pin = String(b.pinTablet || '').replace(/\D/g, ''); if (pin && (pin.length < 4 || pin.length > 8)) throw erro(400, 'PIN do tablet: de 4 a 8 números.'); n.pinTablet = pin ? hash('pin:' + pin) : ''; }
    if (b.rodizio && typeof b.rodizio === 'object') {
      const r = b.rodizio, o = n.rodizio;
      if (r.maxPendentes !== undefined) o.maxPendentes = Math.max(1, Math.min(10, Math.round(+r.maxPendentes) || 2));
      if (r.corteAlmoco !== undefined) { if (!hhmm.test(r.corteAlmoco)) throw erro(400, 'Horário do fim do almoço inválido (use 16:00).'); o.corteAlmoco = r.corteAlmoco; }
      if (Array.isArray(r.precos)) {
        o.precos = r.precos.slice(0, 20).map((x) => ({
          dias: Array.from(new Set((Array.isArray(x.dias) ? x.dias : []).map(Number).filter((d) => d >= 0 && d <= 6))).sort(),
          turno: ['almoco', 'jantar', 'todos'].includes(x.turno) ? x.turno : 'todos',
          valor: cent(Math.max(0, Math.min(10000, +x.valor || 0)))
        })).filter((x) => x.dias.length);
        if (!o.precos.length) throw erro(400, 'Cadastre pelo menos um preço do rodízio.');
      }
      if (Array.isArray(r.criancas)) o.criancas = r.criancas.slice(0, 6).map((x) => ({ ate: Math.max(0, Math.min(17, Math.round(+x.ate) || 0)), pct: Math.max(0, Math.min(100, Math.round(+x.pct) || 0)) })).sort((a, z) => a.ate - z.ate);
      if (Array.isArray(r.sabores)) o.sabores = Array.from(new Set(r.sabores.map((s) => txt(s, 60)).filter(Boolean))).slice(0, 300);
      if (r.modelo !== undefined) { if (!MODELOS.includes(r.modelo)) throw erro(400, 'Modelo do rodízio inválido (pedido, passando ou ambos).'); o.modelo = r.modelo; }
      if (Array.isArray(r.rotacao)) o.rotacao = Array.from(new Set(r.rotacao.map((s) => txt(s, 60)).filter(Boolean))).slice(0, 300);
      if (Array.isArray(r.doces)) o.doces = Array.from(new Set(r.doces.map((s) => txt(s, 60)).filter(Boolean))).slice(0, 300);
    }
    return n;
  }
  const configPublica = (c) => Object.assign({}, c, { pinTablet: !!c.pinTablet });

  /* ---------------- regras de acesso ---------------- */
  const salaoLigado = () => !!(recursos().salao && recursos().salao.ligado);
  const rodizioLigado = () => salaoLigado() && !!(recursos().rodizio && recursos().rodizio.ligado);
  function exigeSalao() { if (!salaoLigado()) throw erro(403, 'O módulo Salão não está ativo nesta loja. Peça a ativação em Configurações → Assinatura e módulos.'); }
  function exigeRodizio() { exigeSalao(); if (!rodizioLigado()) throw erro(403, 'O módulo Rodízio não está ativo nesta loja.'); }
  const limiteMesas = () => (recursos().salao && recursos().salao.mesas) || null; // null = sem limite
  // dentro do limite = entre as N primeiras mesas ativas (por ordem e cadastro)
  async function dentroDoLimite(mesa) {
    const max = limiteMesas();
    if (!max) return true;
    const r = await um('SELECT COUNT(*)::int AS antes FROM mesas WHERE ativo AND (ordem, id) < ($1, $2)', [mesa.ordem, mesa.id]);
    return r.antes < max;
  }
  // loja aberta agora (horários publicados, "abrir/fechar agora" da gestão e modo teste)
  function abertaAgora() {
    const D = dadosSalao(), c = D.config || {};
    if (c.modoTeste) return true;
    if (c.statusManual === 'aberto') return true;
    if (c.statusManual === 'fechado') return false;
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), min = (+p.hour) * 60 + (+p.minute);
    const mins = (h) => { const [a, b] = String(h || '0:0').split(':').map(Number); return a * 60 + b; };
    const H = D.horarios || [];
    const hoje = H.find((h) => h.dia === dia), ontem = H.find((h) => h.dia === (dia + 6) % 7);
    if (hoje && hoje.aberto) { const a = mins(hoje.abre), f = mins(hoje.fecha); if (f > a ? min >= a && min < f : min >= a) return true; }
    if (ontem && ontem.aberto) { const a = mins(ontem.abre), f = mins(ontem.fecha); if (f <= a && min < f) return true; } // virou a madrugada
    return false;
  }

  /* ---------------- conta: totais e visão ---------------- */
  async function totaisConta(c, contaId) {
    const conta = (await c.query('SELECT * FROM contas_mesa WHERE id = $1', [contaId])).rows[0];
    const s = (await c.query("SELECT COALESCE(SUM(total), 0) AS sub FROM pedidos WHERE mesa_conta_id = $1 AND status <> 'cancelado'", [contaId])).rows[0];
    const subtotal = cent(s.sub);
    const taxa = conta.sem_taxa ? 0 : cent(subtotal * (+conta.taxa_pct || 0) / 100);
    const total = cent(Math.max(0, subtotal + taxa - (+conta.desconto || 0)));
    return { subtotal, taxa, total };
  }
  const resumoItem = (i) => ({ qtd: i.qtd, tipo: i.tipo, nome: i.nome, detalhe: i.detalhe || '', obs: i.obs || '', valor: i.valor, sabores: i.sabores });
  const visaoPedidoMesa = (p, interno) => Object.assign({
    id: p.id, codigo: p.codigo, status: p.status, criadoEm: p.criadoEm, setor: p.setor || 'cozinha', canal: p.canal, rodizio: !!p.rodizio, cobrancaRodizio: !!p.cobrancaRodizio,
    apelido: p.apelido || '', itens: (p.itens || []).map(resumoItem), total: p.total, motivo: p.status === 'cancelado' ? p.motivo || '' : ''
  }, interno ? { historico: p.historico || [], por: (p.historico || [])[0] ? p.historico[0].por : '', primeiro: !!(p.mesa && p.mesa.primeiro) } : {});
  async function visaoConta(conta, interno) {
    if (!conta) return null;
    const peds = (await todos('SELECT * FROM pedidos WHERE mesa_conta_id = $1 ORDER BY id', [conta.id])).map(linhaParaPedido);
    const t = conta.situacao === 'aberta' ? await totaisConta(pool, conta.id) : { subtotal: +conta.subtotal, taxa: +conta.taxa, total: +conta.total };
    const cfg = await config();
    const v = {
      id: conta.id, mesaId: conta.mesa_id, situacao: conta.situacao, abertaEm: conta.aberta_em, fechadaEm: conta.fechada_em, peloCliente: conta.pelo_cliente,
      pessoas: conta.pessoas, taxaPct: +conta.taxa_pct, semTaxa: conta.sem_taxa, desconto: +conta.desconto, subtotal: t.subtotal, taxa: t.taxa, total: t.total,
      chamado: conta.chamado, chamadoEm: conta.chamado_em,
      rodizio: conta.rodizio ? {
        adultos: conta.rodizio.adultos, criancas: conta.rodizio.criancas || [], valor: conta.rodizio.valor,
        maxPendentes: cfg.rodizio.maxPendentes, modelo: cfg.rodizio.modelo, sinal: conta.rodizio.sinal || 'sim', sinalEm: conta.rodizio.sinalEm || conta.rodizio.em || null,
        pendentes: peds.filter((p) => p.rodizio && ['novo', 'preparo', 'forno', 'pronto'].includes(p.status)).map((p) => ({ id: p.id, sabor: (p.itens[0] && p.itens[0].sabores && p.itens[0].sabores[0]) || '', nome: (p.itens[0] || {}).nome || '', status: p.status, em: p.criadoEm }))
      } : null,
      pedidos: peds.map((p) => visaoPedidoMesa(p, interno))
    };
    if (interno) Object.assign(v, { abertaPor: conta.aberta_por, garcom: conta.garcom, fechadaPor: conta.fechada_por, semTaxaPor: conta.sem_taxa_por, semTaxaEm: conta.sem_taxa_em, pagamentos: conta.pagamentos || [], impressaEm: conta.impressa_em, motivo: conta.motivo, historico: conta.historico || [] });
    return v;
  }
  const visaoMesa = (m) => ({ id: m.id, numero: m.numero, area: m.area, lugares: m.lugares, ordem: m.ordem, ativo: m.ativo, token: m.token, tablet: m.tablet_hash ? { desde: m.tablet_em, visto: m.tablet_visto } : null, pareandoTablet: !!(m.tablet_par_expira && Date.parse(m.tablet_par_expira) > Date.now()) });
  const marca = (conta, quem, oque, extra) => (conta.historico || []).concat(Object.assign({ em: new Date().toISOString(), por: quem, oque }, extra || {})).slice(-200);

  // abre a conta da mesa (ou devolve a aberta). c = conexão dentro de uma transação
  async function contaAberta(c, mesa, quem, peloCliente, pessoas) {
    let conta = (await c.query("SELECT * FROM contas_mesa WHERE mesa_id = $1 AND situacao = 'aberta' FOR UPDATE", [mesa.id])).rows[0];
    if (conta) return { conta, nova: false };
    const cfg = await config();
    const hist = [{ em: new Date().toISOString(), por: quem, oque: peloCliente ? 'aberta pelo cliente (QR ou tablet)' : 'aberta' }];
    conta = (await c.query(`INSERT INTO contas_mesa (mesa_id, dia, aberta_por, pelo_cliente, garcom, pessoas, taxa_pct, historico) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
      ON CONFLICT (mesa_id) WHERE situacao = 'aberta' DO NOTHING RETURNING *`, [mesa.id, diaOperacional(), quem, !!peloCliente, peloCliente ? '' : quem, pessoas || null, cfg.taxaPct, JSON.stringify(hist)])).rows[0];
    if (!conta) conta = (await c.query("SELECT * FROM contas_mesa WHERE mesa_id = $1 AND situacao = 'aberta' FOR UPDATE", [mesa.id])).rows[0]; // outra rodada abriu ao mesmo tempo
    return { conta, nova: true };
  }

  /* ---------------- rodadas: pedidos da mesa ---------------- */
  const setorDe = (i, D) => {
    if (i.tipo === 'pizza' || i.tipo === 'lanche' || i.tipo === 'combo' || i.tipo === 'rodizio') return 'cozinha';
    if (i.tipo === 'produto') { const p = (D.produtos || []).find((x) => x.id === i.produtoId); return p && p.setor === 'bar' ? 'bar' : 'cozinha'; } // restaurante
    const a = (D.adicionais || []).concat(D.itens || [], D.produtos || []).find((x) => x.id === i.itemId);
    return a && (a.setor === 'bar' || (a.setor !== 'cozinha' && a.tipo === 'bebida')) ? 'bar' : 'cozinha';
  };
  // b = pedido no formato do site (itens, obs, token, codigo, apelido); canal: mesa | tablet | garcom
  async function lancaRodada(mesa, b, quem, canal, contaIdDoGarcom) {
    if (!(await dentroDoLimite(mesa))) throw erro(403, 'Esta mesa passou do limite de mesas do plano da loja. Chame o garçom.');
    // validação do site (itens, tamanhos, textos) com modo "retirada" para a conta: sem taxa de entrega
    const apelido = txt(b.apelido, 40);
    const v = validaPedido(Object.assign({}, b, { modo: 'retirada', cliente: { nome: apelido || 'Mesa ' + mesa.numero, fone: '' }, pagamento: {} }), true);
    const c0 = precosSalao().confere(v, Date.now(), null);
    const fora = c0.motivos.filter((x) => /fora do cardápio|esgotad|que o lanche não aceita|acima do máximo|não sai do|que não faz parte|inválido em|faltou escolher|opções demais|tamanho inválido|grupo que|fora do dia/i.test(x));
    if (fora.length) throw erro(409, fora[0]);
    Object.assign(v, c0.oficial, { promocoes: [], desconto: 0, taxa: 0, freteGratis: false, cupom: '' });
    // separa cozinha e bar: cada setor vira um pedido (a bebida não aparece na cozinha)
    const D = dadosSalao();
    const grupos = { cozinha: [], bar: [] };
    v.itens.forEach((i) => grupos[setorDe(i, D)].push(i));
    const criados = [];
    const r = await transacao(async (c) => {
      let conta, nova;
      if (contaIdDoGarcom) {
        conta = (await c.query("SELECT * FROM contas_mesa WHERE id = $1 AND situacao = 'aberta' FOR UPDATE", [contaIdDoGarcom])).rows[0];
        if (!conta) throw erro(409, 'Esta conta já foi fechada.');
        nova = false;
      } else ({ conta, nova } = await contaAberta(c, mesa, canal === 'garcom' ? quem : 'cliente', canal !== 'garcom'));
      const primeiro = !(await c.query('SELECT 1 FROM pedidos WHERE mesa_conta_id = $1 AND NOT (dados ? \'cobrancaRodizio\') LIMIT 1', [conta.id])).rowCount;
      const agora = new Date().toISOString();
      for (const setor of ['cozinha', 'bar']) {
        const itens = grupos[setor];
        if (!itens.length) continue;
        const sub = cent(itens.reduce((t, i) => t + i.valor, 0));
        const token = (setor === 'bar' && grupos.cozinha.length ? v.token.slice(0, 30) + 'b' : v.token).slice(0, 40);
        const p = Object.assign({}, v, {
          token, codigo: v.codigo, modo: 'mesa', canal, itens, subtotal: sub, total: sub, endereco: null, km: null, geo: null, geoPrec: null,
          status: 'preparo', historico: [{ status: 'novo', em: agora, por: quem }, { status: 'preparo', em: agora, por: quem }],
          origem: '', pago: false, entregador: '', obsInterna: '', motivo: '', previsao: null, setor, apelido,
          mesa: { id: mesa.id, numero: mesa.numero, contaId: conta.id, primeiro: primeiro && !criados.length && conta.pelo_cliente }
        });
        const l = (await c.query(`INSERT INTO pedidos (token, codigo, dia, criado_em, atualizado_em, canal, status, modo, total, cliente_chave, dados, mesa_conta_id)
          VALUES ($1, $2, $3, $4, $4, $5, 'preparo', 'mesa', $6, $7, $8::jsonb, $9) ON CONFLICT (token) DO NOTHING RETURNING *`,
          [token, v.codigo, diaOperacional(), agora, canal, sub, 'mesa:' + mesa.id, dadosDoPedido(p), conta.id])).rows[0];
        if (l) criados.push(linhaParaPedido(l));
      }
      if (!criados.length) return { conta, repetido: true }; // o cliente tocou duas vezes: a rodada já entrou
      const quemReg = canal === 'garcom' ? quem : canal === 'tablet' ? 'tablet' : 'cliente';
      await c.query('UPDATE contas_mesa SET historico = $2::jsonb WHERE id = $1', [conta.id, JSON.stringify(marca(conta, quemReg, nova ? 'conta aberta com a 1ª rodada' : 'nova rodada', { pedidos: criados.map((x) => x.id) }))]);
      return { conta, nova };
    });
    for (const p of criados) publica(p.id, 'novo');
    avisaMesa(mesa.id, r.nova ? 'aberta' : 'rodada');
    return { conta: r.conta, pedidos: criados, nova: !!r.nova, repetido: !!r.repetido };
  }

  /* ---------------- rodízio ---------------- */
  function turnoAgora(cfg) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
    const [ch, cm] = String(cfg.rodizio.corteAlmoco || '16:00').split(':').map(Number);
    return { dia, turno: (+p.hour) * 60 + (+p.minute) < ch * 60 + cm && +p.hour >= 6 ? 'almoco' : 'jantar' };
  }
  function precoAdulto(cfg) {
    const { dia, turno } = turnoAgora(cfg);
    const l = cfg.rodizio.precos || [];
    const x = l.find((p) => p.dias.includes(dia) && p.turno === turno) || l.find((p) => p.dias.includes(dia) && p.turno === 'todos');
    return x ? { valor: x.valor, dia, turno } : null;
  }
  function cobrancaRodizio(cfg, adultos, idades) {
    const pa = precoAdulto(cfg);
    if (!pa || !(pa.valor > 0)) throw erro(409, 'Cadastre o preço do rodízio para hoje em Salão → Rodízio.');
    const linhas = [];
    if (adultos > 0) linhas.push({ qtd: adultos, tipo: 'item', nome: 'Rodízio adulto', detalhe: (pa.turno === 'almoco' ? 'almoço' : 'jantar'), obs: '', valor: cent(pa.valor * adultos), itemId: 'rodizio-adulto' });
    const porFaixa = new Map();
    for (const idade of idades) {
      const f = (cfg.rodizio.criancas || []).find((x) => idade <= x.ate);
      const pct = f ? f.pct : 100;
      const k = f ? f.ate : 'adulto';
      const at = porFaixa.get(k) || { qtd: 0, pct, ate: f ? f.ate : null };
      at.qtd++; porFaixa.set(k, at);
    }
    for (const x of porFaixa.values()) {
      if (x.ate == null) { linhas.push({ qtd: x.qtd, tipo: 'item', nome: 'Rodízio (idade de adulto)', detalhe: '', obs: '', valor: cent(pa.valor * x.qtd), itemId: 'rodizio-adulto' }); continue; }
      linhas.push({ qtd: x.qtd, tipo: 'item', nome: 'Rodízio criança até ' + x.ate + ' anos', detalhe: x.pct === 0 ? 'não paga' : x.pct + '% do adulto', obs: '', valor: cent(pa.valor * x.pct / 100 * x.qtd), itemId: 'rodizio-crianca-' + x.ate });
    }
    return { linhas, precoAdulto: pa.valor, turno: pa.turno, valor: cent(linhas.reduce((t, l) => t + l.valor, 0)) };
  }
  // sabores do rodízio: os escolhidos pela loja (ou todos os ativos), do cardápio do salão
  function saboresRodizio(cfg) {
    const D = dadosSalao();
    const todosS = (D.sabores || []).filter((s) => s.ativo !== false);
    const quer = new Set(cfg.rodizio.sabores || []);
    return (quer.size ? todosS.filter((s) => quer.has(s.id)) : todosS).map((s) => ({ id: s.id, nome: s.nome, cat: s.cat, ing: s.ing || '', esgotado: !!s.esgotado }));
  }
  // sabores que contam como doce: os escolhidos pela loja ou a categoria "Doces" do cardápio
  function docesRodizio(cfg) {
    const D = dadosSalao();
    if ((cfg.rodizio.doces || []).length) return new Set(cfg.rodizio.doces);
    const cats = new Set((D.categorias || []).filter((c) => /doce/i.test(c.id + ' ' + c.nome)).map((c) => c.id));
    return new Set((D.sabores || []).filter((s) => cats.has(s.cat) || /doce/i.test(s.cat || '')).map((s) => s.id));
  }
  const passaNasMesas = (cfg) => cfg.rodizio.modelo === 'passando' || cfg.rodizio.modelo === 'ambos';
  async function passandoAgora() {
    return (await todos("SELECT sabor, nome, doce, em, mesas FROM rodizio_fornadas WHERE em > now() - ($1 || ' minutes')::interval ORDER BY em DESC, id DESC LIMIT 12", [String(PASSANDO_MIN)]))
      .map((f) => ({ sabor: f.sabor, nome: f.nome, doce: f.doce, em: f.em, mesas: f.mesas }));
  }
  // sinal da mesa (pode trazer / pausa / só doce): fica na conta, com o histórico para o relatório
  async function mudaSinal(mesa, sinal, quem) {
    exigeRodizio();
    if (!SINAIS.includes(sinal)) throw erro(400, 'Sinal inválido (sim, pausa ou doce).');
    await transacao(async (c) => {
      const ct = (await c.query("SELECT * FROM contas_mesa WHERE mesa_id = $1 AND situacao = 'aberta' FOR UPDATE", [mesa.id])).rows[0];
      if (!ct || !ct.rodizio) throw erro(409, 'O rodízio desta mesa ainda não foi aberto. Chame o garçom.');
      const rod = Object.assign({}, ct.rodizio);
      if ((rod.sinal || 'sim') === sinal) return;
      const agora = new Date().toISOString();
      rod.sinal = sinal; rod.sinalEm = agora;
      rod.sinais = (rod.sinais || [{ s: 'sim', em: rod.em || ct.aberta_em, por: '' }]).concat({ s: sinal, em: agora, por: quem }).slice(-300);
      await c.query('UPDATE contas_mesa SET rodizio = $2::jsonb WHERE id = $1', [ct.id, JSON.stringify(rod)]);
    });
    avisaMesa(mesa.id, 'sinal');
  }
  // a pizza saiu do forno: registra a fornada, deixa prontos os pedidos daquele sabor e avisa os garçons
  async function saiuDoForno(saborId, s) {
    exigeRodizio();
    const cfg = await config();
    const sab = saboresRodizio(cfg).find((x) => x.id === saborId) || (dadosSalao().sabores || []).find((x) => x.id === saborId);
    if (!sab) throw erro(404, 'Esse sabor não está no rodízio.');
    const peds = await todos("SELECT id FROM pedidos WHERE modo = 'mesa' AND dados ? 'rodizio' AND status IN ('novo', 'preparo', 'forno') AND dados->'itens'->0->'sabores'->>0 = $1 AND criado_em > now() - interval '18 hours' ORDER BY id", [saborId]);
    const mesas = new Map();
    for (const x of peds) { const ped = await ctx.alteraPedido(x.id, { status: 'pronto' }, s); if (ped.mesa) mesas.set(ped.mesa.id, ped.mesa.numero); }
    const numeros = Array.from(new Set(mesas.values())).join(', ');
    const doce = docesRodizio(cfg).has(saborId);
    await pool.query('INSERT INTO rodizio_fornadas (dia, sabor, nome, doce, pedidos, mesas, por) VALUES ($1, $2, $3, $4, $5, $6, $7)', [diaOperacional(), saborId, sab.nome, doce, peds.length, numeros, s.nome]);
    for (const id of mesas.keys()) avisaMesa(id, 'pronto');
    publicaEvento({ k: 'salao', tipo: 'fornada', sabor: saborId, nome: sab.nome, doce, mesas: numeros });
    return { prontas: peds.length, mesas: numeros, nome: sab.nome, doce };
  }
  // tela do forno: pedidos das mesas, o que está passando, o sinal das mesas e a sugestão do próximo sabor
  async function forno() {
    const cfg = await config();
    const [fila, passando, contas] = await Promise.all([filaRodizio(), passandoAgora(),
      todos("SELECT c.rodizio, m.numero FROM contas_mesa c JOIN mesas m ON m.id = c.mesa_id WHERE c.situacao = 'aberta' AND c.rodizio IS NOT NULL ORDER BY m.ordem, m.id")]);
    const sabores = saboresRodizio(cfg), doces = docesRodizio(cfg);
    const nome = (id) => (sabores.find((x) => x.id === id) || {}).nome || id;
    const sinais = { sim: [], pausa: [], doce: [] };
    for (const c of contas) (sinais[(c.rodizio && c.rodizio.sinal) || 'sim'] || sinais.sim).push(c.numero);
    const recente = new Set(passando.map((f) => f.sabor));
    const sug = [];
    const poe = (id, motivo, extra) => { if (sug.length < 4 && !sug.find((x) => x.sabor === id)) sug.push(Object.assign({ sabor: id, nome: nome(id), doce: doces.has(id), motivo }, extra || {})); };
    for (const g of fila.filter((x) => x.aguardando > 0)) poe(g.sabor, 'pedido ' + (g.mesas.length > 1 ? 'das mesas ' : 'da mesa ') + g.mesas.join(', '), { pedido: true });
    if (passaNasMesas(cfg)) {
      const disp = sabores.filter((x) => !x.esgotado);
      const rot = (cfg.rodizio.rotacao || []).filter((id) => disp.find((x) => x.id === id));
      const salgados = rot.filter((id) => !doces.has(id)).length ? rot.filter((id) => !doces.has(id)) : disp.filter((x) => !doces.has(x.id)).map((x) => x.id);
      const docesL = rot.filter((id) => doces.has(id)).length ? rot.filter((id) => doces.has(id)) : disp.filter((x) => doces.has(x.id)).map((x) => x.id);
      const proximo = (lista) => { // o próximo da rotação depois do último que saiu, pulando o que acabou de passar
        if (!lista.length) return null;
        const ult = passando.find((f) => lista.includes(f.sabor));
        const i0 = ult ? lista.indexOf(ult.sabor) + 1 : 0;
        for (let k = 0; k < lista.length; k++) { const id = lista[(i0 + k) % lista.length]; if (!recente.has(id)) return id; }
        return lista[i0 % lista.length];
      };
      if (sinais.doce.length && !passando.some((f) => f.doce)) {
        const d = proximo(docesL);
        if (d) poe(d, (sinais.doce.length > 1 ? 'as mesas ' + sinais.doce.join(', ') + ' querem' : 'a mesa ' + sinais.doce[0] + ' quer') + ' só doce');
      }
      if (sinais.sim.length || !contas.length) for (let k = 0; k < 2; k++) { const id = proximo(salgados); if (!id) break; poe(id, 'próximo da rotação'); recente.add(id); }
    }
    return { modelo: cfg.rodizio.modelo, fila, passando, sinais, sugestao: sug, doces: Array.from(doces), passandoMin: PASSANDO_MIN };
  }
  async function abreRodizio(conta, adultos, idades, quem) {
    exigeRodizio();
    adultos = Math.max(0, Math.min(60, Math.round(+adultos) || 0));
    idades = (Array.isArray(idades) ? idades : []).slice(0, 30).map((x) => Math.max(0, Math.min(17, Math.round(+x) || 0)));
    if (!adultos && !idades.length) throw erro(400, 'Informe quantas pessoas vão no rodízio.');
    const cfg = await config();
    const cob = cobrancaRodizio(cfg, adultos, idades);
    const agora = new Date().toISOString();
    const r = await transacao(async (c) => {
      const ct = (await c.query("SELECT * FROM contas_mesa WHERE id = $1 AND situacao = 'aberta' FOR UPDATE", [conta.id])).rows[0];
      if (!ct) throw erro(409, 'Esta conta já foi fechada.');
      const mesa = (await c.query('SELECT * FROM mesas WHERE id = $1', [ct.mesa_id])).rows[0];
      const ant = ct.rodizio || {};
      const rod = { adultos, criancas: idades, valor: cob.valor, precoAdulto: cob.precoAdulto, turno: cob.turno, por: quem, em: ant.em || agora, mudouEm: agora,
        sinal: ant.sinal || 'sim', sinalEm: ant.sinalEm || agora, sinais: ant.sinais || [{ s: 'sim', em: agora, por: quem }] };
      // a cobrança do rodízio é um pedido da conta (entra nas vendas), que não vai para a cozinha
      const ex = (await c.query("SELECT * FROM pedidos WHERE mesa_conta_id = $1 AND dados ? 'cobrancaRodizio' AND status <> 'cancelado' FOR UPDATE", [ct.id])).rows[0];
      const dados = { itens: cob.linhas, subtotal: cob.valor, desconto: 0, taxa: 0, total: cob.valor, cliente: { nome: 'Mesa ' + mesa.numero, fone: '' }, endereco: null, pagamento: {}, promocoes: [], obs: '', cupom: '',
        historico: [{ status: 'concluido', em: agora, por: quem }], origem: '', pago: false, entregador: '', obsInterna: '', motivo: '', previsao: null, setor: 'nenhum', cobrancaRodizio: true,
        mesa: { id: mesa.id, numero: mesa.numero, contaId: ct.id } };
      if (ex) await c.query('UPDATE pedidos SET total = $2, dados = $3::jsonb, atualizado_em = now() WHERE id = $1', [ex.id, cob.valor, JSON.stringify(Object.assign({}, ex.dados, dados, { historico: (ex.dados.historico || []).concat({ status: 'concluido', em: agora, por: quem, nota: 'pessoas mudaram' }) }))]);
      else await c.query(`INSERT INTO pedidos (token, codigo, dia, criado_em, atualizado_em, canal, status, modo, total, cliente_chave, dados, mesa_conta_id) VALUES ($1, $2, $3, $4, $4, 'garcom', 'concluido', 'mesa', $5, $6, $7::jsonb, $8)`,
        ['rod' + crypto.randomBytes(12).toString('hex'), '#R' + String(ct.id).slice(-5), diaOperacional(), agora, cob.valor, 'mesa:' + mesa.id, JSON.stringify(dados), ct.id]);
      await c.query('UPDATE contas_mesa SET rodizio = $2::jsonb, pessoas = $3, historico = $4::jsonb WHERE id = $1', [ct.id, JSON.stringify(rod), adultos + idades.length, JSON.stringify(marca(ct, quem, ex ? 'rodízio: pessoas mudaram' : 'rodízio aberto', { adultos, criancas: idades.length, valor: cob.valor }))]);
      return mesa;
    });
    avisaMesa(r.id, 'rodizio');
  }
  async function pedeFatia(mesa, saborId, quem, canal) {
    exigeRodizio();
    if (!(await dentroDoLimite(mesa))) throw erro(403, 'Esta mesa passou do limite de mesas do plano da loja. Chame o garçom.');
    const cfg = await config();
    const s = saboresRodizio(cfg).find((x) => x.id === saborId);
    if (!s) throw erro(404, 'Esse sabor não está no rodízio.');
    if (s.esgotado) throw erro(409, s.nome + ' acabou por hoje. Escolha outro sabor.');
    const agora = new Date().toISOString();
    const r = await transacao(async (c) => {
      const conta = (await c.query("SELECT * FROM contas_mesa WHERE mesa_id = $1 AND situacao = 'aberta' FOR UPDATE", [mesa.id])).rows[0];
      if (!conta || !conta.rodizio) throw erro(409, 'O rodízio desta mesa ainda não foi aberto. Chame o garçom.');
      const pend = (await c.query("SELECT COUNT(*)::int AS n FROM pedidos WHERE mesa_conta_id = $1 AND dados ? 'rodizio' AND status IN ('novo', 'preparo', 'forno')", [conta.id])).rows[0].n;
      if (pend >= cfg.rodizio.maxPendentes) throw erro(409, 'Já tem ' + pend + ' sabor' + (pend > 1 ? 'es' : '') + ' a caminho. Assim que chegar, peça o próximo.');
      const p = { itens: [{ qtd: 1, tipo: 'rodizio', nome: 'Rodízio: ' + s.nome, detalhe: '', obs: '', valor: 0, sabores: [s.id] }], subtotal: 0, desconto: 0, taxa: 0, total: 0,
        cliente: { nome: 'Mesa ' + mesa.numero, fone: '' }, endereco: null, pagamento: {}, promocoes: [], obs: '', cupom: '',
        historico: [{ status: 'novo', em: agora, por: quem }, { status: 'preparo', em: agora, por: quem }], origem: '', pago: false, entregador: '', obsInterna: '', motivo: '', previsao: null,
        setor: 'cozinha', rodizio: true, mesa: { id: mesa.id, numero: mesa.numero, contaId: conta.id } };
      const l = (await c.query(`INSERT INTO pedidos (token, codigo, dia, criado_em, atualizado_em, canal, status, modo, total, cliente_chave, dados, mesa_conta_id) VALUES ($1, $2, $3, $4, $4, $5, 'preparo', 'mesa', 0, $6, $7::jsonb, $8) RETURNING *`,
        ['fat' + crypto.randomBytes(12).toString('hex'), '#F' + crypto.randomBytes(2).toString('hex').toUpperCase(), diaOperacional(), agora, canal, 'mesa:' + mesa.id, JSON.stringify(p), conta.id])).rows[0];
      return linhaParaPedido(l);
    });
    publica(r.id, 'novo');
    avisaMesa(mesa.id, 'fatia');
    return r;
  }
  // fila da cozinha: fatias aguardando, agrupadas por sabor ("calabresa: mesas 3, 7 e 9")
  async function filaRodizio() {
    const l = (await todos("SELECT * FROM pedidos WHERE modo = 'mesa' AND dados ? 'rodizio' AND status IN ('novo', 'preparo', 'forno', 'pronto') AND criado_em > now() - interval '18 hours' ORDER BY id")).map(linhaParaPedido);
    const D = dadosSalao();
    const porSabor = new Map();
    for (const p of l) {
      const id = (p.itens[0] && p.itens[0].sabores && p.itens[0].sabores[0]) || '?';
      const g = porSabor.get(id) || { sabor: id, nome: ((D.sabores || []).find((s) => s.id === id) || {}).nome || id, aguardando: 0, prontas: 0, mesas: [], prontasMesas: [], pedidos: [], desde: p.criadoEm };
      if (p.status === 'pronto') { g.prontas++; g.prontasMesas.push({ pedido: p.id, mesa: p.mesa && p.mesa.numero }); }
      else { g.aguardando++; g.mesas.push(p.mesa && p.mesa.numero); g.pedidos.push(p.id); }
      porSabor.set(id, g);
    }
    const fatias = (D.config && D.config.fatias && D.config.fatias.grande) || 8;
    return Array.from(porSabor.values()).map((g) => Object.assign(g, { pizzas: Math.ceil(g.aguardando / fatias), mesas: Array.from(new Set(g.mesas)) })).sort((a, b) => b.aguardando - a.aguardando || String(a.desde).localeCompare(String(b.desde)));
  }

  /* ---------------- fechamento ---------------- */
  async function fechaConta(contaId, b, s) {
    const pags = (Array.isArray(b.pagamentos) ? b.pagamentos : []).slice(0, 10).map((x) => ({ forma: PAGAMENTOS.includes(x.forma) ? x.forma : 'outro', valor: cent(Math.max(0, Math.min(100000, +x.valor || 0))) })).filter((x) => x.valor > 0);
    const desconto = b.desconto !== undefined ? cent(Math.max(0, Math.min(100000, +b.desconto || 0))) : null;
    if (desconto && !s.admin) throw erro(403, 'Só um administrador dá desconto na conta.');
    const r = await transacao(async (c) => {
      const conta = (await c.query("SELECT * FROM contas_mesa WHERE id = $1 AND situacao = 'aberta' FOR UPDATE", [contaId])).rows[0];
      if (!conta) throw erro(409, 'Esta conta já foi fechada.');
      if (desconto != null) await c.query('UPDATE contas_mesa SET desconto = $2 WHERE id = $1', [conta.id, desconto]);
      const abertos = (await c.query("SELECT COUNT(*)::int AS n FROM pedidos WHERE mesa_conta_id = $1 AND status IN ('novo', 'preparo', 'forno') AND NOT (dados ? 'rodizio') AND COALESCE(dados->>'setor', 'cozinha') <> 'bar'", [conta.id])).rows[0].n;
      if (abertos && !b.mesmoAssim) { const e = erro(409, abertos + (abertos > 1 ? ' pedidos desta mesa ainda estão' : ' pedido desta mesa ainda está') + ' na cozinha. Feche mesmo assim?'); e.extra = { pendentes: abertos }; throw e; }
      const t = await totaisConta(c, conta.id);
      const pago = cent(pags.reduce((x, p) => x + p.valor, 0));
      if (t.total > 0 && pago < t.total - 0.009) throw erro(400, 'Faltam ' + (t.total - pago).toFixed(2).replace('.', ',') + ' para fechar a conta (total ' + t.total.toFixed(2).replace('.', ',') + ').');
      const troco = cent(pago - t.total);
      await c.query(`UPDATE contas_mesa SET situacao = 'fechada', fechada_em = now(), fechada_por = $2, pagamentos = $3::jsonb, subtotal = $4, taxa = $5, total = $6, chamado = NULL, chamado_em = NULL, historico = $7::jsonb WHERE id = $1`,
        [conta.id, s.nome, JSON.stringify(pags.concat(troco > 0 ? [{ forma: 'troco', valor: -troco }] : [])), t.subtotal, t.taxa, t.total, JSON.stringify(marca(conta, s.nome, 'conta fechada', { total: t.total, pagamentos: pags }))]);
      // as rodadas da conta ficam pagas e servidas (a fatia que não chegou é cancelada)
      const forma = pags.length === 1 ? pags[0].forma : pags.length ? 'misto' : '';
      const ps = (await c.query('SELECT * FROM pedidos WHERE mesa_conta_id = $1 FOR UPDATE', [conta.id])).rows.map(linhaParaPedido);
      const agora = new Date().toISOString();
      for (const p of ps) {
        if (p.status === 'cancelado') continue;
        const fim = p.rodizio && p.status !== 'concluido' ? 'cancelado' : 'concluido';
        if (p.status !== fim) p.historico = (p.historico || []).concat({ status: fim, em: agora, por: s.nome, nota: 'conta fechada' });
        p.status = fim; p.pago = true; p.pagamento = { forma: forma === 'misto' ? '' : forma, trocoPara: null, semTroco: true }; p.atualizadoEm = agora;
        if (fim === 'cancelado') p.motivo = 'conta fechada antes de servir';
        await c.query('UPDATE pedidos SET status = $2, atualizado_em = $3, dados = $4::jsonb WHERE id = $1', [p.id, p.status, agora, dadosDoPedido(p)]);
      }
      return { conta, ids: ps.map((p) => p.id), total: t.total, troco };
    });
    for (const id of r.ids) publica(id, 'atualizado');
    avisaMesa(r.conta.mesa_id, 'fechada');
    return r;
  }

  /* ---------------- relatório do salão ---------------- */
  async function relatorio(de, ate) {
    const contas = await todos("SELECT c.*, m.numero FROM contas_mesa c JOIN mesas m ON m.id = c.mesa_id WHERE c.dia BETWEEN $1 AND $2 AND c.situacao = 'fechada' ORDER BY c.id", [de, ate]);
    const ids = contas.map((c) => c.id);
    const peds = ids.length ? (await todos("SELECT * FROM pedidos WHERE mesa_conta_id = ANY($1) AND status <> 'cancelado'", [ids])).map(linhaParaPedido) : [];
    const n = contas.length;
    const soma = (f) => cent(contas.reduce((t, c) => t + (+f(c) || 0), 0));
    const pessoas = contas.reduce((t, c) => t + (c.pessoas || 0), 0);
    const minutos = contas.filter((c) => c.fechada_em).map((c) => (Date.parse(c.fechada_em) - Date.parse(c.aberta_em)) / 60000);
    const porGarcom = new Map();
    for (const c of contas) { const g = c.garcom || c.fechada_por || '—'; const x = porGarcom.get(g) || { garcom: g, contas: 0, taxa: 0, vendas: 0 }; x.contas++; x.taxa = cent(x.taxa + (+c.taxa || 0)); x.vendas = cent(x.vendas + (+c.subtotal || 0)); porGarcom.set(g, x); }
    const formas = new Map();
    for (const c of contas) for (const p of c.pagamentos || []) formas.set(p.forma, cent((formas.get(p.forma) || 0) + p.valor));
    const comRodizio = contas.filter((c) => c.rodizio);
    const pessoasRodizio = comRodizio.reduce((t, c) => t + (c.rodizio.adultos || 0) + ((c.rodizio.criancas || []).length), 0);
    const fatias = peds.filter((p) => p.rodizio);
    const sab = new Map();
    for (const p of fatias) { const s = (p.itens[0] && p.itens[0].sabores && p.itens[0].sabores[0]) || '?'; sab.set(s, (sab.get(s) || 0) + 1); }
    const D = dadosSalao();
    const nomeSabor = (id) => ((D.sabores || []).find((s) => s.id === id) || {}).nome || id;
    // rodízio passando: fornadas, tempo até o pedido da mesa sair e tempo das mesas em pausa / só doce
    const forn = await todos('SELECT sabor, nome, doce, COUNT(*)::int AS n FROM rodizio_fornadas WHERE dia BETWEEN $1 AND $2 GROUP BY sabor, nome, doce ORDER BY n DESC', [de, ate]);
    const esperas = fatias.map((p) => { const h = (p.historico || []).find((x) => x.status === 'pronto'); return h ? (Date.parse(h.em) - Date.parse(p.criadoEm)) / 60000 : null; }).filter((x) => x != null && x >= 0);
    const sinal = { pausa: 0, doce: 0, mesasPausa: 0, mesasDoce: 0 };
    for (const c of comRodizio) {
      const l = c.rodizio.sinais || [];
      const fim = Date.parse(c.fechada_em || new Date().toISOString());
      const tem = { pausa: false, doce: false };
      for (let k = 0; k < l.length; k++) {
        const x = l[k];
        if (x.s !== 'pausa' && x.s !== 'doce') continue;
        const ate2 = k + 1 < l.length ? Date.parse(l[k + 1].em) : fim;
        sinal[x.s] += Math.max(0, (ate2 - Date.parse(x.em)) / 60000); tem[x.s] = true;
      }
      if (tem.pausa) sinal.mesasPausa++;
      if (tem.doce) sinal.mesasDoce++;
    }
    const itens = new Map();
    for (const p of peds.filter((x) => !x.rodizio && !x.cobrancaRodizio)) for (const i of p.itens || []) { const k = i.nome + (i.detalhe ? ' · ' + i.detalhe : ''); const x = itens.get(k) || { nome: k, qtd: 0, valor: 0 }; x.qtd += i.qtd; x.valor = cent(x.valor + i.valor); itens.set(k, x); }
    return {
      de, ate, contas: n, pessoas, vendas: soma((c) => c.subtotal), taxa: soma((c) => c.taxa), total: soma((c) => c.total), descontos: soma((c) => c.desconto),
      ticketMesa: n ? cent(soma((c) => c.subtotal) / n) : 0, ticketPessoa: pessoas ? cent(contas.filter((c) => c.pessoas).reduce((t, c) => t + +c.subtotal, 0) / pessoas) : null,
      minutosMedio: minutos.length ? Math.round(minutos.reduce((a, b) => a + b, 0) / minutos.length) : null,
      semTaxa: contas.filter((c) => c.sem_taxa).length, abertasPeloCliente: contas.filter((c) => c.pelo_cliente).length,
      porGarcom: Array.from(porGarcom.values()).sort((a, b) => b.taxa - a.taxa),
      formas: Array.from(formas.entries()).map(([forma, valor]) => ({ forma, nome: NOMES_PAG[forma] || forma, valor })).sort((a, b) => b.valor - a.valor),
      rodizio: { contas: comRodizio.length, pessoas: pessoasRodizio, fatias: fatias.length, fatiasPorPessoa: pessoasRodizio ? Math.round(fatias.length / pessoasRodizio * 10) / 10 : null, vendas: soma((c) => (c.rodizio ? c.rodizio.valor : 0)), sabores: Array.from(sab.entries()).map(([id, q]) => ({ id, nome: nomeSabor(id), fatias: q })).sort((a, b) => b.fatias - a.fatias).slice(0, 15),
        fornadas: forn.reduce((t, f) => t + f.n, 0), fornadasPorSabor: forn.slice(0, 20).map((f) => ({ id: f.sabor, nome: f.nome || nomeSabor(f.sabor), doce: f.doce, pizzas: f.n })),
        pedidosMesa: fatias.length, minutosAteSair: esperas.length ? Math.round(esperas.reduce((a, b) => a + b, 0) / esperas.length) : null,
        minutosPausa: Math.round(sinal.pausa), minutosSoDoce: Math.round(sinal.doce), mesasPausa: sinal.mesasPausa, mesasSoDoce: sinal.mesasDoce },
      maisPedidos: Array.from(itens.values()).sort((a, b) => b.qtd - a.qtd).slice(0, 15),
      porDia: Object.values(contas.reduce((o, c) => { const d = c.dia; o[d] = o[d] || { dia: d, contas: 0, vendas: 0, pessoas: 0 }; o[d].contas++; o[d].vendas = cent(o[d].vendas + +c.subtotal); o[d].pessoas += c.pessoas || 0; return o; }, {}))
    };
  }

  /* ---------------- tablet ---------------- */
  const COOKIE_TABLET = 'pp_tablet';
  const cookieTablet = (req) => { const m = String(req.headers.cookie || '').match(/(?:^|;\s*)pp_tablet=([A-Za-z0-9_-]{20,80})/); return m ? m[1] : null; };
  async function mesaDoTablet(req) {
    const t = cookieTablet(req);
    if (!t) return null;
    const m = await um('SELECT * FROM mesas WHERE tablet_hash = $1 AND ativo', [hash('tab:' + t)]);
    if (m && (!m.tablet_visto || Date.now() - Date.parse(m.tablet_visto) > 5 * 60e3)) pool.query('UPDATE mesas SET tablet_visto = now() WHERE id = $1', [m.id]).catch(() => {});
    return m;
  }

  /* ---------------- visão pública da mesa (QR e tablet) ---------------- */
  async function visaoPublicaMesa(mesa, tablet) {
    const lig = salaoLigado();
    const base = { mesa: { numero: mesa.numero, area: mesa.area }, tablet: !!tablet, aberta: abertaAgora() };
    if (!lig || !(await dentroDoLimite(mesa))) return Object.assign(base, { indisponivel: true, aviso: 'Os pedidos pela mesa estão indisponíveis agora. Chame o garçom.' });
    const conta = await um("SELECT * FROM contas_mesa WHERE mesa_id = $1 AND situacao = 'aberta'", [mesa.id]);
    const cfg = await config();
    const ch = conta ? null : await lerConfig('chamado-mesa-' + mesa.id, null); // chamado de mesa ainda sem conta
    return Object.assign(base, {
      chamado: conta ? conta.chamado || null : ch && Date.now() - Date.parse(ch.em) < 30 * 60e3 ? ch.tipo : null,
      conta: await visaoConta(conta, false), taxaPct: cfg.taxaPct,
      rodizio: rodizioLigado() ? { disponivel: true, sabores: saboresRodizio(cfg), maxPendentes: cfg.rodizio.maxPendentes, modelo: cfg.rodizio.modelo,
        doces: Array.from(docesRodizio(cfg)), passando: passaNasMesas(cfg) ? (await passandoAgora()).map((f) => ({ sabor: f.sabor, nome: f.nome, doce: f.doce, em: f.em })) : [] } : null
    });
  }
  const mesaPorToken = async (t) => (/^[A-Za-z0-9_-]{8,40}$/.test(t || '') ? um('SELECT * FROM mesas WHERE token = $1 AND ativo', [t]) : null);

  /* ---------------- rotas ---------------- */
  async function rota(req, res, url) {
    const p = url.pathname, m = req.method;
    let mt;

    /* ----- cliente na mesa (QR) e tablet: pelo código da mesa, sem login ----- */
    if ((mt = p.match(/^\/api\/mesa\/([A-Za-z0-9_-]{8,40})(\/pedidos|\/chamar|\/rodizio|\/sinal)?$/))) {
      const mesa = await mesaPorToken(mt[1]);
      if (!mesa) throw erro(404, 'Mesa não encontrada. Leia o QR Code da mesa de novo.');
      const tab = await mesaDoTablet(req);
      const tablet = !!(tab && tab.id === mesa.id);
      if (!mt[2] && m === 'GET') {
        if (!(await limite('mesa-ver:' + ipDe(req), 400, 600))) throw erro(429, 'devagar');
        return json(res, 200, await visaoPublicaMesa(mesa, tablet));
      }
      if (m !== 'POST') throw erro(405, 'use POST');
      exigeSalao();
      if (!(await limite('mesa-ped:' + ipDe(req) + ':' + mesa.id, 40, 600))) throw erro(429, 'Muitos pedidos seguidos. Chame o garçom.');
      if (mt[2] === '/chamar') {
        const b = await lerCorpo(req, 1024);
        const tipo = b.tipo === 'conta' ? 'conta' : 'garcom';
        const conta = await um("SELECT * FROM contas_mesa WHERE mesa_id = $1 AND situacao = 'aberta'", [mesa.id]);
        if (!conta && tipo === 'conta') throw erro(409, 'Esta mesa ainda não tem conta aberta.');
        if (conta) await pool.query('UPDATE contas_mesa SET chamado = $2, chamado_em = now(), historico = $3::jsonb WHERE id = $1', [conta.id, tipo, JSON.stringify(marca(conta, tablet ? 'tablet' : 'cliente', tipo === 'conta' ? 'pediu a conta' : 'chamou o garçom'))]);
        else await gravaConfig('chamado-mesa-' + mesa.id, { tipo, em: new Date().toISOString() }); // mesa sem conta chamando o garçom
        avisaMesa(mesa.id, tipo === 'conta' ? 'conta' : 'chamado');
        return json(res, 200, { ok: true });
      }
      if (mt[2] === '/sinal') {
        const b = await lerCorpo(req, 512);
        await mudaSinal(mesa, txt(b.sinal, 10), tablet ? 'tablet' : 'cliente');
        return json(res, 200, { ok: true, estado: await visaoPublicaMesa(mesa, tablet) });
      }
      if (!abertaAgora()) throw erro(409, 'A cozinha está fechada agora. Chame o garçom.');
      if (mt[2] === '/rodizio') {
        const b = await lerCorpo(req, 1024);
        const ped = await pedeFatia(mesa, txt(b.sabor, 60), tablet ? 'tablet' : 'cliente', tablet ? 'tablet' : 'mesa');
        return json(res, 201, { ok: true, pedido: visaoPedidoMesa(ped), estado: await visaoPublicaMesa(mesa, tablet) });
      }
      const b = await lerCorpo(req, 48 * 1024);
      const r = await lancaRodada(mesa, b, tablet ? 'tablet' : 'cliente', tablet ? 'tablet' : 'mesa');
      return json(res, r.repetido ? 200 : 201, { ok: true, codigo: (r.pedidos[0] || {}).codigo || b.codigo, estado: await visaoPublicaMesa(mesa, tablet) });
    }

    /* ----- tablet: pareamento (código de 6 números gerado na gestão) e PIN para sair do modo mesa ----- */
    if (p === '/api/tablet/eu' && m === 'GET') {
      const mesa = await mesaDoTablet(req);
      return json(res, 200, { mesa: mesa ? { numero: mesa.numero, token: mesa.token } : null, pin: !!(await config()).pinTablet });
    }
    if (p === '/api/tablet/parear' && m === 'POST') {
      if (!(await limite('tablet-par:' + ipDe(req), 10, 900))) throw erro(429, 'Muitas tentativas. Espere alguns minutos.');
      exigeSalao();
      const b = await lerCorpo(req, 1024);
      const cod = String(b.codigo || '').replace(/\D/g, '');
      if (cod.length !== 6) throw erro(400, 'Digite os 6 números do código.');
      const t = crypto.randomBytes(32).toString('base64url');
      const mesa = await um("UPDATE mesas SET tablet_hash = $2, tablet_par_hash = NULL, tablet_par_expira = NULL, tablet_em = now(), tablet_visto = now() WHERE tablet_par_hash = $1 AND tablet_par_expira > now() AND ativo RETURNING *", [hash('par:' + cod), hash('tab:' + t)]);
      if (!mesa) throw erro(400, 'Código errado ou vencido. Gere outro na gestão (Salão → Mesas).');
      avisaMesa(mesa.id, 'tablet');
      const seg = req.socket.encrypted || String(req.headers['x-forwarded-proto'] || '').startsWith('https');
      return json(res, 200, { mesa: { numero: mesa.numero, token: mesa.token } }, { 'Set-Cookie': COOKIE_TABLET + '=' + t + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + 400 * 86400 + (seg ? '; Secure' : '') });
    }
    if (p === '/api/tablet/pin' && m === 'POST') {
      if (!(await limite('tablet-pin:' + ipDe(req), 10, 900))) throw erro(429, 'Muitas tentativas. Espere alguns minutos.');
      const b = await lerCorpo(req, 512);
      const cfg = await config();
      if (!cfg.pinTablet) return json(res, 200, { ok: true });
      if (hash('pin:' + String(b.pin || '').replace(/\D/g, '')) !== cfg.pinTablet) throw erro(403, 'PIN errado.');
      return json(res, 200, { ok: true });
    }

    /* ----- equipe (garçom, caixa, admin) ----- */
    if (!p.startsWith('/api/salao')) throw erro(404, 'rota não encontrada');
    const s = await exigeSessao(req);
    const rec = recursos();
    if (p === '/api/salao' && m === 'GET') {
      // mapa de mesas: com o módulo desligado ainda abre, para fechar as contas que ficaram abertas
      const [mesas, contas, cfg] = await Promise.all([todos('SELECT * FROM mesas WHERE ativo ORDER BY ordem, id'), todos("SELECT * FROM contas_mesa WHERE situacao = 'aberta'"), config()]);
      const chamadosSemConta = await todos("SELECT chave, valor FROM config WHERE chave LIKE 'chamado-mesa-%'");
      const totais = contas.length ? await todos("SELECT mesa_conta_id AS id, COALESCE(SUM(total) FILTER (WHERE status <> 'cancelado'), 0) AS sub, COUNT(*) FILTER (WHERE status IN ('novo', 'preparo', 'forno')) AS cozinha, COUNT(*) FILTER (WHERE status = 'pronto') AS prontos FROM pedidos WHERE mesa_conta_id = ANY($1) GROUP BY mesa_conta_id", [contas.map((c) => c.id)]) : [];
      const fatiasPend = contas.length ? await todos("SELECT mesa_conta_id AS id, dados->'itens'->0->'sabores'->>0 AS sabor FROM pedidos WHERE mesa_conta_id = ANY($1) AND dados ? 'rodizio' AND status IN ('novo', 'preparo', 'forno')", [contas.map((c) => c.id)]) : [];
      const max = limiteMesas();
      const out = mesas.map((x, i) => {
        const c = contas.find((y) => y.mesa_id === x.id);
        const t = c && totais.find((y) => y.id === c.id);
        const sub = t ? cent(t.sub) : 0;
        const ch = chamadosSemConta.find((y) => y.chave === 'chamado-mesa-' + x.id);
        return Object.assign(visaoMesa(x), {
          foraDoLimite: !!(max && i >= max),
          chamadoSemConta: ch && Date.now() - Date.parse(ch.valor.em) < 30 * 60e3 ? ch.valor : null,
          conta: c ? { id: c.id, abertaEm: c.aberta_em, peloCliente: c.pelo_cliente, garcom: c.garcom, pessoas: c.pessoas, rodizio: !!c.rodizio, sinal: c.rodizio ? c.rodizio.sinal || 'sim' : null, fatias: fatiasPend.filter((y) => String(y.id) === String(c.id)).map((y) => y.sabor), chamado: c.chamado, chamadoEm: c.chamado_em, subtotal: sub, total: cent(Math.max(0, (c.sem_taxa ? sub : cent(sub * (1 + (+c.taxa_pct || 0) / 100))) - (+c.desconto || 0))), naCozinha: t ? +t.cozinha : 0, prontos: t ? +t.prontos : 0, semTaxa: c.sem_taxa, impressaEm: c.impressa_em } : null
        });
      });
      return jsonZ(req, res, 200, { ligado: salaoLigado(), rodizio: rodizioLigado(), limiteMesas: max, recursos: { salao: rec.salao, rodizio: rec.rodizio }, config: configPublica(cfg), mesas: out, eu: { nome: s.nome, admin: !!s.admin, papel: s.papel || (s.admin ? 'admin' : 'equipe') }, aberta: abertaAgora(), dia: diaOperacional(),
        loja: (() => { const c = dadosSalao().config || {}; return { nome: c.nome || '', endereco: c.endereco || '', telefone: c.telefoneFixo || c.whatsapp || '', tipo: require('./tipos.js').doCardapio(dadosSalao()) }; })() });
    }
    if (p === '/api/salao/cardapio' && m === 'GET') { // o cardápio do salão (para o garçom lançar e para conferir os preços)
      const cfg = await config();
      return jsonZ(req, res, 200, { dados: dadosSalao(), rodizio: rodizioLigado() ? { sabores: saboresRodizio(cfg) } : null });
    }
    if (p === '/api/salao/config' && (m === 'GET' || m === 'PUT')) {
      if (m === 'PUT') { await exigeAdmin(req); const b = await lerCorpo(req, 32 * 1024); await gravaConfig('salao', validaConfig(b, await config())); }
      const cfg = await config();
      return json(res, 200, { config: configPublica(cfg), precoAgora: precoAdulto(cfg), sabores: saboresRodizio(Object.assign({}, cfg, { rodizio: Object.assign({}, cfg.rodizio, { sabores: [] }) })) });
    }
    if (p === '/api/salao/relatorio' && m === 'GET') {
      const de = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('de') || '') ? url.searchParams.get('de') : diaOperacional();
      const ate = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('ate') || '') ? url.searchParams.get('ate') : de;
      if (ate < de || (Date.parse(ate) - Date.parse(de)) / 864e5 > 400) throw erro(400, 'período inválido');
      return jsonZ(req, res, 200, await relatorio(de, ate));
    }
    if (p === '/api/salao/rodizio/fila' && m === 'GET') return json(res, 200, { fila: rodizioLigado() || (await um("SELECT 1 FROM pedidos WHERE modo = 'mesa' AND dados ? 'rodizio' AND status IN ('preparo', 'forno', 'pronto') LIMIT 1")) ? await filaRodizio() : [] });
    if (p === '/api/salao/rodizio/forno' && m === 'GET') { exigeRodizio(); return json(res, 200, await forno()); }
    if ((p === '/api/salao/rodizio/pronto' || p === '/api/salao/rodizio/fornada') && m === 'POST') {
      // a cozinha tirou a pizza do forno: os pedidos daquele sabor ficam prontos e os garçons são avisados
      const b = await lerCorpo(req, 1024);
      return json(res, 200, await saiuDoForno(txt(b.sabor, 60), s));
    }
    // mesas: cadastro (admin), QR novo, tablet
    if (p === '/api/salao/mesas' && m === 'POST') {
      await exigeAdmin(req); exigeSalao();
      const b = await lerCorpo(req, 8192);
      const max = limiteMesas();
      const ativas = (await um('SELECT COUNT(*)::int AS n FROM mesas WHERE ativo')).n;
      const lista = [];
      if (b.quantidade) { // várias de uma vez: 1, 2, 3…
        const q = Math.max(1, Math.min(200, Math.round(+b.quantidade) || 1));
        let n = Math.max(1, Math.round(+b.inicio) || 1);
        const usados = new Set((await todos('SELECT lower(numero) AS n FROM mesas WHERE ativo')).map((x) => x.n));
        while (lista.length < q) { if (!usados.has(String(n))) lista.push({ numero: String(n), area: txt(b.area, 40), lugares: Math.max(1, Math.min(40, Math.round(+b.lugares) || 4)) }); n++; }
      } else {
        const numero = txt(b.numero, 12);
        if (!numero) throw erro(400, 'Informe o número ou o nome da mesa.');
        lista.push({ numero, area: txt(b.area, 40), lugares: Math.max(1, Math.min(40, Math.round(+b.lugares) || 4)) });
      }
      if (max && ativas + lista.length > max) throw erro(403, 'O plano da loja permite até ' + max + ' mesas (hoje ' + ativas + ' cadastradas). Peça para ampliar a faixa em Configurações → Assinatura e módulos.');
      const ord = (await um('SELECT COALESCE(MAX(ordem), 0)::int AS o FROM mesas')).o;
      const criadas = [];
      for (const [i, x] of lista.entries()) {
        try { criadas.push((await um('INSERT INTO mesas (numero, area, lugares, token, ordem) VALUES ($1, $2, $3, $4, $5) RETURNING *', [x.numero, x.area, x.lugares, novoToken(), ord + i + 1]))); }
        catch (e) { if (e.code === '23505') throw erro(409, 'Já existe a mesa ' + x.numero + '.'); throw e; }
      }
      avisaMesa(0, 'mesas');
      return json(res, 201, { mesas: criadas.map(visaoMesa) });
    }
    if ((mt = p.match(/^\/api\/salao\/mesas\/(\d+)(\/qr|\/tablet|\/chamado)?$/))) {
      const mesa = await um('SELECT * FROM mesas WHERE id = $1', [+mt[1]]);
      if (!mesa) throw erro(404, 'mesa não encontrada');
      if (mt[2] === '/chamado' && m === 'DELETE') { await pool.query('DELETE FROM config WHERE chave = $1', ['chamado-mesa-' + mesa.id]); avisaMesa(mesa.id, 'atendido'); return json(res, 200, { ok: true }); }
      await exigeAdmin(req);
      if (!mt[2] && m === 'PATCH') {
        const b = await lerCorpo(req, 4096);
        if (b.ativo === true && !mesa.ativo) {
          exigeSalao();
          const max = limiteMesas(), n = (await um('SELECT COUNT(*)::int AS n FROM mesas WHERE ativo')).n;
          if (max && n >= max) throw erro(403, 'O plano da loja permite até ' + max + ' mesas.');
        }
        if (b.ativo === false && (await um("SELECT 1 FROM contas_mesa WHERE mesa_id = $1 AND situacao = 'aberta'", [mesa.id]))) throw erro(409, 'Feche a conta desta mesa antes de tirá-la do salão.');
        try {
          const r = await um('UPDATE mesas SET numero = COALESCE($2, numero), area = COALESCE($3, area), lugares = COALESCE($4, lugares), ativo = COALESCE($5, ativo), ordem = COALESCE($6, ordem), tablet_hash = CASE WHEN $5 = false THEN NULL ELSE tablet_hash END WHERE id = $1 RETURNING *',
            [mesa.id, b.numero !== undefined ? txt(b.numero, 12) || null : null, b.area !== undefined ? txt(b.area, 40) : null, b.lugares !== undefined ? Math.max(1, Math.min(40, Math.round(+b.lugares) || 4)) : null, b.ativo !== undefined ? !!b.ativo : null, b.ordem !== undefined ? Math.round(+b.ordem) || 0 : null]);
          avisaMesa(mesa.id, 'mesas');
          return json(res, 200, { mesa: visaoMesa(r) });
        } catch (e) { if (e.code === '23505') throw erro(409, 'Já existe outra mesa com esse número.'); throw e; }
      }
      if (mt[2] === '/qr' && m === 'POST') { // QR vazou (foto na internet): código novo; o QR antigo para de funcionar
        const r = await um('UPDATE mesas SET token = $2 WHERE id = $1 RETURNING *', [mesa.id, novoToken()]);
        return json(res, 200, { mesa: visaoMesa(r) });
      }
      if (mt[2] === '/tablet' && m === 'POST') {
        exigeSalao();
        let cod, h;
        for (let i = 0; i < 20; i++) { cod = String(crypto.randomInt(0, 1000000)).padStart(6, '0'); h = hash('par:' + cod); if (!(await um('SELECT 1 FROM mesas WHERE tablet_par_hash = $1 AND tablet_par_expira > now()', [h]))) break; }
        const r = await um("UPDATE mesas SET tablet_par_hash = $2, tablet_par_expira = now() + interval '15 minutes' WHERE id = $1 RETURNING tablet_par_expira", [mesa.id, h]);
        return json(res, 200, { codigo: cod, expira: r.tablet_par_expira });
      }
      if (mt[2] === '/tablet' && m === 'DELETE') { await pool.query('UPDATE mesas SET tablet_hash = NULL, tablet_par_hash = NULL WHERE id = $1', [mesa.id]); avisaMesa(mesa.id, 'tablet'); return json(res, 200, { ok: true }); }
      throw erro(404, 'rota não encontrada');
    }
    // abrir a mesa (garçom), com pessoas e, se for o caso, o rodízio
    if ((mt = p.match(/^\/api\/salao\/mesas\/(\d+)\/abrir$/)) && m === 'POST') {
      exigeSalao();
      const mesa = await um('SELECT * FROM mesas WHERE id = $1 AND ativo', [+mt[1]]);
      if (!mesa) throw erro(404, 'mesa não encontrada');
      if (!(await dentroDoLimite(mesa))) throw erro(403, 'Esta mesa passou do limite de mesas do plano da loja.');
      const b = await lerCorpo(req, 4096);
      const pessoas = Math.max(0, Math.min(60, Math.round(+b.pessoas) || 0)) || null;
      const { conta, nova } = await transacao((c) => contaAberta(c, mesa, s.nome, false, pessoas));
      if (!nova && pessoas) await pool.query('UPDATE contas_mesa SET pessoas = $2 WHERE id = $1', [conta.id, pessoas]);
      if (!nova && !conta.garcom) await pool.query('UPDATE contas_mesa SET garcom = $2 WHERE id = $1', [conta.id, s.nome]);
      await pool.query('DELETE FROM config WHERE chave = $1', ['chamado-mesa-' + mesa.id]);
      if (b.rodizio) await abreRodizio(conta, b.rodizio.adultos, b.rodizio.criancas, s.nome);
      avisaMesa(mesa.id, 'aberta');
      return json(res, nova ? 201 : 200, { conta: await visaoConta(await um('SELECT * FROM contas_mesa WHERE id = $1', [conta.id]), true) });
    }
    if ((mt = p.match(/^\/api\/salao\/contas\/(\d+)(\/[a-z-]+)?$/))) {
      const conta = await um('SELECT * FROM contas_mesa WHERE id = $1', [+mt[1]]);
      if (!conta) throw erro(404, 'conta não encontrada');
      const acao = mt[2] || '';
      const mesa = await um('SELECT * FROM mesas WHERE id = $1', [conta.mesa_id]);
      const atualiza = async (sql, vals, oque, extra) => {
        await pool.query(sql, vals);
        if (oque) { const c2 = await um('SELECT historico FROM contas_mesa WHERE id = $1', [conta.id]); await pool.query('UPDATE contas_mesa SET historico = $2::jsonb WHERE id = $1', [conta.id, JSON.stringify(marca(c2, s.nome, oque, extra))]); }
        avisaMesa(conta.mesa_id, 'mudou');
      };
      const exigeAberta = () => { if (conta.situacao !== 'aberta') throw erro(409, 'Esta conta já foi fechada.'); };
      if (!acao && m === 'GET') return json(res, 200, { conta: await visaoConta(conta, true), mesa: visaoMesa(mesa) });
      if (acao === '/pedidos' && m === 'POST') { // o garçom lança a rodada (no celular ou na maquininha)
        exigeSalao(); exigeAberta();
        const b = await lerCorpo(req, 48 * 1024);
        const r = await lancaRodada(mesa, b, s.nome, 'garcom', conta.id);
        if (!conta.garcom) await pool.query('UPDATE contas_mesa SET garcom = $2 WHERE id = $1', [conta.id, s.nome]);
        return json(res, 201, { pedidos: r.pedidos.map((x) => visaoPedidoMesa(x, true)), conta: await visaoConta(await um('SELECT * FROM contas_mesa WHERE id = $1', [conta.id]), true) });
      }
      if (acao === '/rodizio' && m === 'POST') {
        exigeAberta();
        const b = await lerCorpo(req, 4096);
        await abreRodizio(conta, b.adultos, b.criancas, s.nome);
        return json(res, 200, { conta: await visaoConta(await um('SELECT * FROM contas_mesa WHERE id = $1', [conta.id]), true) });
      }
      if (acao === '/sinal' && m === 'POST') { exigeAberta(); const b = await lerCorpo(req, 512); await mudaSinal(mesa, txt(b.sinal, 10), s.nome); return json(res, 200, { conta: await visaoConta(await um('SELECT * FROM contas_mesa WHERE id = $1', [conta.id]), true) }); }
      if (acao === '/atender' && m === 'POST') { exigeAberta(); await atualiza('UPDATE contas_mesa SET chamado = NULL, chamado_em = NULL, garcom = CASE WHEN garcom = \'\' THEN $2 ELSE garcom END WHERE id = $1', [conta.id, s.nome], conta.chamado === 'conta' ? 'foi levar a conta' : 'atendeu o chamado'); return json(res, 200, { ok: true }); }
      if (acao === '/taxa' && m === 'POST') { // o cliente recusou a taxa de serviço (ou voltou atrás)
        exigeAberta();
        const b = await lerCorpo(req, 1024);
        const sem = !!b.semTaxa;
        await atualiza('UPDATE contas_mesa SET sem_taxa = $2, sem_taxa_por = $3, sem_taxa_em = CASE WHEN $2 THEN now() ELSE NULL END WHERE id = $1', [conta.id, sem, sem ? s.nome : ''], sem ? 'tirou a taxa de serviço' : 'voltou a taxa de serviço');
        return json(res, 200, { conta: await visaoConta(await um('SELECT * FROM contas_mesa WHERE id = $1', [conta.id]), true) });
      }
      if (acao === '/pessoas' && m === 'POST') { exigeAberta(); const b = await lerCorpo(req, 512); const n = Math.max(0, Math.min(60, Math.round(+b.pessoas) || 0)) || null; await atualiza('UPDATE contas_mesa SET pessoas = $2 WHERE id = $1', [conta.id, n], 'pessoas: ' + (n || '—')); return json(res, 200, { ok: true }); }
      if (acao === '/impressa' && m === 'POST') { await pool.query('UPDATE contas_mesa SET impressa_em = now() WHERE id = $1', [conta.id]); avisaMesa(conta.mesa_id, 'mudou'); return json(res, 200, { ok: true }); }
      if (acao === '/transferir' && m === 'POST') {
        exigeAberta();
        const b = await lerCorpo(req, 1024);
        const dest = await um('SELECT * FROM mesas WHERE id = $1 AND ativo', [+b.mesaId]);
        if (!dest) throw erro(404, 'Mesa de destino não encontrada.');
        if (await um("SELECT 1 FROM contas_mesa WHERE mesa_id = $1 AND situacao = 'aberta'", [dest.id])) throw erro(409, 'A mesa ' + dest.numero + ' está ocupada. Use "Juntar mesas".');
        await atualiza('UPDATE contas_mesa SET mesa_id = $2 WHERE id = $1', [conta.id, dest.id], 'mudou da mesa ' + mesa.numero + ' para a ' + dest.numero);
        await pool.query("UPDATE pedidos SET dados = jsonb_set(jsonb_set(dados, '{mesa,id}', to_jsonb($2::bigint)), '{mesa,numero}', to_jsonb($3::text)), cliente_chave = 'mesa:' || $2 WHERE mesa_conta_id = $1", [conta.id, dest.id, dest.numero]);
        avisaMesa(dest.id, 'aberta');
        return json(res, 200, { ok: true });
      }
      if (acao === '/juntar' && m === 'POST') { // a outra conta vem para esta (os pedidos mudam de conta)
        exigeAberta();
        const b = await lerCorpo(req, 1024);
        const outra = await um("SELECT * FROM contas_mesa WHERE id = $1 AND situacao = 'aberta'", [+b.contaId]);
        if (!outra || outra.id === conta.id) throw erro(404, 'Escolha a outra mesa ocupada.');
        const mo = await um('SELECT numero FROM mesas WHERE id = $1', [outra.mesa_id]);
        await transacao(async (c) => {
          await c.query("UPDATE pedidos SET mesa_conta_id = $2, dados = jsonb_set(jsonb_set(dados, '{mesa,contaId}', to_jsonb($2::bigint)), '{mesa,juntada}', to_jsonb($3::text)) WHERE mesa_conta_id = $1", [outra.id, conta.id, mo.numero]);
          await c.query("UPDATE contas_mesa SET situacao = 'cancelada', fechada_em = now(), fechada_por = $2, motivo = $3 WHERE id = $1", [outra.id, s.nome, 'juntada na mesa ' + mesa.numero]);
          // rodízio: soma as pessoas (o preço é refeito abaixo)
          await c.query('UPDATE contas_mesa SET pessoas = COALESCE(pessoas, 0) + COALESCE($2, 0) WHERE id = $1', [conta.id, outra.pessoas]);
        });
        await atualiza('SELECT 1', [], 'juntou a mesa ' + mo.numero);
        if (outra.rodizio) {
          const atual = await um('SELECT * FROM contas_mesa WHERE id = $1', [conta.id]);
          const rA = atual.rodizio || { adultos: 0, criancas: [] };
          await pool.query("UPDATE pedidos SET status = 'cancelado', dados = dados || '{\"motivo\": \"mesas juntadas\"}'::jsonb WHERE mesa_conta_id = $1 AND dados ? 'cobrancaRodizio' AND (dados->'mesa'->>'contaId')::bigint = $2", [conta.id, outra.id]);
          await abreRodizio(atual, (rA.adultos || 0) + (outra.rodizio.adultos || 0), (rA.criancas || []).concat(outra.rodizio.criancas || []), s.nome);
        }
        avisaMesa(outra.mesa_id, 'fechada');
        return json(res, 200, { ok: true });
      }
      if (acao === '/fechar' && m === 'POST') {
        const b = await lerCorpo(req, 4096);
        const r = await fechaConta(conta.id, b, s);
        return json(res, 200, { conta: await visaoConta(await um('SELECT * FROM contas_mesa WHERE id = $1', [conta.id]), true), troco: r.troco });
      }
      if (acao === '/cancelar' && m === 'POST') { // trote ou mesa que foi embora sem pedir nada
        await exigeAdmin(req); exigeAberta();
        const b = await lerCorpo(req, 1024);
        const motivo = txt(b.motivo, 200) || 'cancelada';
        const ids = (await todos("UPDATE pedidos SET status = 'cancelado', dados = jsonb_set(dados, '{motivo}', to_jsonb($2::text)) WHERE mesa_conta_id = $1 AND status <> 'cancelado' RETURNING id", [conta.id, motivo])).map((x) => x.id);
        await atualiza("UPDATE contas_mesa SET situacao = 'cancelada', fechada_em = now(), fechada_por = $2, motivo = $3, chamado = NULL WHERE id = $1", [conta.id, s.nome, motivo], 'conta cancelada: ' + motivo);
        for (const id of ids) publica(id, 'atualizado');
        return json(res, 200, { ok: true });
      }
      throw erro(404, 'rota não encontrada');
    }
    // status de um pedido da mesa pelo garçom: servir (pronto → servido) e cancelar antes de ir para o forno
    if ((mt = p.match(/^\/api\/salao\/pedidos\/(\d+)$/)) && m === 'POST') {
      const b = await lerCorpo(req, 2048);
      const para = b.status;
      if (!['pronto', 'concluido', 'cancelado', 'forno'].includes(para)) throw erro(400, 'status inválido');
      const ped = await ctx.alteraPedido(+mt[1], { status: para, motivo: txt(b.motivo, 200) }, s, (x) => {
        if (x.modo !== 'mesa') throw erro(404, 'Esse pedido não é de mesa.');
        if (para === 'cancelado' && !s.admin && !['novo', 'preparo'].includes(x.status)) throw erro(403, 'O pedido já foi para o forno: só um administrador cancela, com o motivo.');
        if (para === 'cancelado' && s.admin && !['novo', 'preparo'].includes(x.status) && !txt(b.motivo, 200)) throw erro(400, 'Informe o motivo do cancelamento.');
      });
      if (ped.mesa) avisaMesa(ped.mesa.id, 'mudou');
      return json(res, 200, { pedido: visaoPedidoMesa(ped, true) });
    }
    throw erro(404, 'rota não encontrada');
  }

  return { rota, ESQUEMA, mesaPorToken, mesaDoTablet, config, salaoLigado, rodizioLigado, relatorio, NOMES_PAG };
};
module.exports.ESQUEMA = ESQUEMA;
