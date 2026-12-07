# Plano de melhorias pós-comparativo (06/12/2026)

Origem: `reports/Comparativo do Forni com concorrentes.md`. O Forni lidera na vitrine e perde na automação; este plano
fecha o que dá para construir e testar na máquina de desenvolvimento, numa tomada só. Produção (forni.com.br) recebe
depois, pelo fluxo normal de publicação.

## Decisões do dono (06/12)

| Assunto | Decisão |
|---|---|
| Escopo | Tudo que dá para testar aqui. Fora: robô de IA, NFC-e, iFood, estoque, e o que depende de acesso à produção |
| Preços | Publicar a proposta: Casa R$ 89,90 · Casa Cheia R$ 149,90 · Rede R$ 149,90/loja · Salão R$ 59,90 / 89,90 / 129,90 (até 15 / 40 / sem limite) · Rodízio R$ 49,90 |
| Contrato e suporte | Mensal sem fidelidade nem multa; cancela pelo painel ou WhatsApp, sem cobrança depois. Suporte humano pelo WhatsApp todos os dias, 10h–23h |
| Tipos de loja | Criar o tipo genérico **restaurante** (lanchonete, marmita, prato do dia, porções) |
| Slogan | **Seu forno. Sua marca. Seu lucro.** |

## Frentes (em paralelo, cada uma no seu branch; depois integradas)

1. **Loja: primeira tela, montador e desempenho** — "Aberto · fecha 23h" visível no celular; chips de taxa, tempo e
   mínimo no topo; atalho fixo para o cardápio/categorias; topo mais baixo; barra inferior com Pedidos e Pedir de novo;
   montador sem "Continuar" nos opcionais, avanço automático ao completar os sabores, animação curta, "sabores mais
   pedidos" e contador 2/2; fontes e GSAP servidos por nós e CLS perto de 0; contraste do laranja e botões com nome;
   sem "PREÇO EXEMPLO" para o cliente final; manifesto de PWA (instalar na tela inicial).
2. **Pizza: tamanhos e regra de preço** — N tamanhos por loja (broto, média, grande, família, gigante…), preço por
   tamanho em cada sabor (migração de `b`/`g`), regra do meio a meio configurável (maior, média, proporcional), igual no
   site, no servidor (`precos.js`), no garçom, no salão e na gestão.
3. **Pedido: agendado, avaliações e fidelidade** — pedido agendado (data e hora dentro do horário, quadro separa
   "Agendados"); avaliação de 1 a 5 com comentário depois de concluído, nota média e contagem na loja, moderação na
   gestão; fidelidade por cashback ou cartão de selos configurável, saldo na conta do cliente, desconto validado no
   servidor.
4. **Automação: pagamento online, aviso de status e impressão** — Mercado Pago na conta do próprio lojista (Pix e
   cartão, webhook, pedido marcado como pago); aviso automático de status pela API oficial do WhatsApp em modo
   simulado, pronto para ligar com as credenciais da loja (plano em PENDENTES.md); impressão automática da comanda ao
   confirmar o pedido, só no computador marcado, com guia do Chrome em modo quiosque para imprimir sem diálogo.
5. **Tipo restaurante** — novo tipo de empresa com produtos e grupos de opções genéricos (mín./máx., preço por opção),
   conferência de preço no servidor, cardápio modelo, site, editor na gestão, portal e vitrine.
6. **Landing, contrato e preços** — slogan novo; preços nos planos e na calculadora (ponto de empate, cenários de
   migração, taxa 12% / 23% / 10,9%, cupons); FAQ com suporte, fidelidade e "tem app?"; páginas de Termos de uso e
   Política de privacidade (com o contrato decidido, marcadas para revisão jurídica) e links no rodapé da landing e
   das lojas; promessa "pizzarias, hamburguerias e restaurantes"; primeira dobra afastada da receita da Mesaê;
   valores iniciais dos planos e adicionais no código (`saas.js`, `recursos.js`) e no portal local; vitrine com lojas
   em templates de famílias diferentes; rebuild do Docker local (8090).

## Regras para todas as frentes

- Nunca mexer na Pizzaria Pereira (empresa nº 1). Testar em empresas de teste próprias (prefixo `teste-`).
- Cada frente roda o servidor na sua porta (`PORT`) e não commita segredos (`.env`, `producao.env`, credenciais).
- Testes novos em `testes/`, no estilo dos existentes (scripts Node contra o servidor ligado).
- Mudanças pequenas e localizadas nos arquivos compartilhados (`loja.js`, `src/app.js`, `src/lanches/lanches.js`,
  `src/gestao/paginas.js`) para a integração não brigar.

## Integração e verificação

Juntar as seis frentes num branch só, resolver conflitos, `node build.js`, rodar todos os testes (`testes/*.js`,
`node push.js --teste`), conferir no navegador: lojas (pizzaria, hamburgueria, restaurante) no celular, montador,
checkout com agendamento e pagamento simulado, avaliação, fidelidade, gestão (agendados, impressão, avisos), landing
com preços e páginas legais. Depois, abrir PR para a `main`.

## Depende do dono (fora desta tomada)

- Pôr os preços no portal de produção (admin.forni.com.br → Planos e Adicionais) e publicar a versão nova.
- Conta Meta Business e templates para ligar o aviso automático de verdade; Access Token do Mercado Pago de cada loja.
- Revisão jurídica dos Termos e da Política de privacidade (CNPJ e endereço da empresa).
