# Módulo Marketing (feito em 08/12/2026)

Ferramentas para a loja vender mais com os clientes que já tem. Menu **Marketing** na gestão, só para
administradores (Fidelidade e Avaliações mudaram para este grupo e mantêm o acesso que tinham). Vale para todos os
planos por enquanto; plano e preço ficam para depois.

## As 10 ferramentas

| # | Ferramenta | Onde | O que faz |
|---|---|---|---|
| 1 | **Clientes 9box** | Marketing → Clientes 9box; Clientes (filtros e ficha) | Classifica cada cliente por **valor** (terços do quanto já gastou; "alto" pede 2 pedidos ou mais) e **recência** comparada ao ritmo dele (em dia ≤ 1,5× o intervalo dele, esfriando ≤ 3×, depois sumido; sem histórico usa a mediana da loja, de 7 a 45 dias). Cada quadro traz a ação, o cupom e a mensagem sugeridos. **Substituiu os segmentos antigos.** |
| 2 | **Campanhas** | Marketing → Campanhas | Escolhe o público (um quadro do 9box, aniversariantes, carrinhos ou todos), escreve a mensagem com `{nome} {sabor} {cupom} {desconto} {validade} {itens} {link} {loja}` e, se quiser, um **cupom pessoal** (um código por cliente, só vale para o WhatsApp dele). Cada cliente vira um envio: abre o WhatsApp com a mensagem pronta e marca como enviado. Resultado: quem voltou dentro da janela (padrão 14 dias), pedidos, faturamento, cupons usados e desconto dado. |
| 3 | **Venda adicional** | Marketing → Venda adicional; carrinho do site | Mostra quanto dos pedidos leva adicional e quanto isso rende. No site, o trilho "Combina com…" mostra primeiro os destaques escolhidos pela loja e depois os mais pedidos (90 dias), com o selo "mais pedido junto". |
| 4 | **Dias fracos** | Marketing → Dias fracos | 8 semanas: média por dia da semana (só dias abertos), o dia e a hora mais fracos, quanto entraria se chegassem a 80% da média e a ação sugerida. Precisa de 20 pedidos. |
| 5 | **Indique um amigo** | Marketing → Indique um amigo; "Minha conta" no site | Quem tem conta ganha link (`?ind=CODIGO`). O amigo novo (telefone que nunca pediu) faz o primeiro pedido; quando é **concluído**, os dois ganham crédito de fidelidade (valores na configuração). Precisa da Fidelidade ligada; sem ela a indicação fica pendente. Não vale para si mesmo; cancelado não premia. |
| 6 | **Avaliação no Google** | Marketing → Painel → Ajustes | Com o link do Google Meu Negócio preenchido, quem dá nota 5 no pedido vê o botão "Avaliar no Google". |
| 7 | **Aniversariantes** | Campanhas (público e lista); ficha do cliente; "Minha conta" | O aniversário (dia/mês, ano opcional) vem da conta do cliente ou da ficha na gestão. A lista dos próximos 7 dias vira público de campanha. |
| 8 | **Engenharia de cardápio** | Marketing → Engenharia de cardápio | Popularidade × margem dos últimos 90 dias (Kasavana-Smith): estrelas, burros de carga, enigmas e cães, com a ação de cada um. Custo em **% por categoria** e, se quiser, **R$ por item**. |
| 9 | **Meta do mês** | Marketing → Painel | Meta de faturamento: ritmo, quanto falta por dia aberto e a projeção do mês. |
| 10 | **Recuperar carrinho** | Marketing → Carrinhos; checkout do site | Quando o cliente digita o WhatsApp em "Seus dados" e não envia, o carrinho fica guardado por 24 h, e o site avisa. A gestão abre o lembrete pronto no WhatsApp. Se ele pedir depois do lembrete, conta como recuperado. |

## Índice de sucesso das campanhas (09/12/2026)

No detalhe de cada campanha (Marketing → Campanhas → a campanha), com a escolha do período depois do envio
(7, 14, 30, 60 dias ou a janela da campanha; até 90):

- **Índice de sucesso** = clientes que fizeram pelo menos um pedido (não cancelado) em até N dias depois de receber ÷
  clientes que receberam. Conta só os envios marcados como enviados; se nenhum foi marcado, usa todos a partir do
  dia em que a campanha foi criada (e avisa).
- **Sem a campanha** = o mesmo grupo, nos N dias **antes** do envio. **Ganho** = índice − sem a campanha, em pontos
  percentuais: é o que a campanha trouxe além do que esses clientes já comprariam. Em quem estava sumido, o "antes"
  fica perto de zero.
- **Tempo até voltar** (mediana), faturamento e, com cupom, quanto entrou por R$ 1 de desconto.
- Gráfico dia a dia: acumulado de quem comprou depois × os mesmos dias antes.
- Enquanto algum cliente ainda não completou os N dias, a tela mostra "ainda medindo" (o índice pode subir).

Na lista de campanhas: índice e ganho de cada uma (na janela dela) e o quadro **Qual público responde melhor**, que
soma as campanhas de cada público. API: `GET /api/marketing/campanhas/:id/sucesso?dias=N` (admin).

## Regras combinadas

- **Quem recebe campanha:** todos que já pediram, com "Responda SAIR" no fim da mensagem. Quem pede para sair fica
  registrado (botão no envio ou na ficha do cliente) e não entra mais em campanha. Conta do site que **desmarcou**
  "aceita promoções" também fica fora.
- **Cupom pessoal:** o site confere o código com o telefone e o servidor confere de novo no pedido. Se o desconto
  pedido pelo site for maior que o válido, vale o do servidor e o pedido mostra a divergência. O cupom é usado uma
  vez só, volta a valer se o pedido for cancelado e respeita o valor mínimo e a validade. Limites: até 90% ou R$ 1.000.
- Na ficha do cliente: aniversário, "não quer receber campanhas" e o botão **Dar um cupom**, que cria um cupom
  avulso e abre o WhatsApp com a mensagem.

## Arquivos

- `marketing.js`: servidor (tabelas `mk_*`, rotas `/api/marketing/*`, cupom no pedido, indicação, carrinhos).
- `loja.js`, `contas.js`: ligações (pedido, mudança de etapa, ficha do cliente, aniversário da conta).
- `src/gestao/marketing.js`: páginas da gestão; `src/gestao/base.js`: o 9box (`segmentaClientes`).
- `src/extras.js` mais os três sites (`src/app.js`, `src/lanches/lanches.js`, `src/restaurante/restaurante.js`):
  campo de cupom, aviso do carrinho, trilho de adicionais, link de indicação e botão do Google.
- Teste: `node testes/marketing-api.js` (servidor ligado; empresas de teste da Frente 3, nunca a Pereira).
  Em 09/12: 116/116 nas duas empresas (com o índice de sucesso); `testes/precos.js` seguiu 59/59.

## Falta / próximos passos

- **Envio automático pelo WhatsApp** (hoje cada mensagem é aberta e enviada à mão): depende da API oficial,
  veja a pendência em PENDENTES.md. Com ela vêm o lembrete do carrinho e o parabéns de aniversário automáticos.
- **"SAIR" automático:** hoje a loja marca quem respondeu SAIR; com a API, a resposta pode marcar sozinha.
- **Plano e preço** do módulo (decidir se fica em todos os planos).
- Testar com o movimento real de uma loja: os quadros do 9box e os dias fracos só ficam confiáveis com dezenas de
  clientes e semanas de pedidos.
