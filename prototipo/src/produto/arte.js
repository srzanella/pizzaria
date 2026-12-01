/* Arte desenhada da página do produto, carregada só quando a seção "O nosso diferencial" chega perto da tela: o desenho
   de verdade da pizza (src/desenho.js), do lanche em camadas (src/lanches/desenho-lanche.js) e, no mesmo arquivo, o
   pizzaiolo com o forno (src/pizzaiolo.js). O build-produto.js põe aqui os sabores e o cardápio de lanches modelo.
   Cada desenho fica no próprio escopo (os dois têm utilidades com o mesmo nome). */
  const D = /*@@dados-pizza@@*/;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const sabor = (id) => D.sabores.find((s) => s.id === id);
  const borda = (id) => D.bordas.find((b) => b.id === id) || D.bordas[0];
  const PIZZA = (function () {
    /*@@desenho@@*/
    return { desenharPizza };
  })();
  const DL = /*@@dados-lanche@@*/;
  const LANCHE = (function () {
    /*@@desenho-lanche@@*/
    return { camadasDoLanche, desenhaLanche };
  })();
  const ing = (id) => (DL.ingredientes || []).find((x) => x.id === id) || { nome: id };
  window.PPArte = {
    sabores: D.sabores.map((s) => ({ id: s.id, nome: s.curto || s.nome })),
    nomeSabor: (id) => { const s = sabor(id); return s ? s.curto || s.nome : ''; },
    pizza: (svg, cfg) => PIZZA.desenharPizza(svg, cfg),
    lanches: DL.lanches.map((l) => ({ id: l.id, nome: l.nome })),
    nomeLanche: (id) => (DL.lanches.find((l) => l.id === id) || {}).nome || '',
    extras: DL.extras.map((id) => (DL.adicionais || []).find((a) => a.id === id)).filter(Boolean).map((a) => ({ id: a.id, nome: a.nome })),
    tiraveis: (id) => ((DL.lanches.find((l) => l.id === id) || {}).ingredientes || []).filter((x) => x && x.tira).map((x) => ({ id: x.id, nome: ing(x.id).nome })),
    camadas: (id, opc) => LANCHE.camadasDoLanche(DL, DL.lanches.find((l) => l.id === id), opc),
    lanche: (svg, camadas, o) => LANCHE.desenhaLanche(svg, camadas, o)
  };
