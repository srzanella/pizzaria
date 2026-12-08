# Inventário do Forni: o que o produto tem de verdade hoje (06/12/2026)

Método: li os documentos do projeto (SAAS.md, SALAO.md, LANDING.md, DESIGN.md, TEMAS.md, PENDENTES.md, HOMOLOGACAO.md, SERVIDOR.md) e conferi cada item no código (validadores do cardápio, rotas do servidor, telas da gestão, garçom, mesa, portal). Nas lojas de teste locais só fiz leituras (GET da página e da landing); nenhum pedido criado e nenhuma configuração alterada. A Pizzaria Pereira não foi tocada. As fontes são arquivos locais: os links `file:///` apontam para `C:/Projetos/pizzaria/prototipo`.

Legenda: **Sim** = construído e conferido no código. **Parcial** = existe uma parte, ou existe com limite importante. **Não** = não há nada no código.

## 1. Para cada linha do roteiro, o Forni tem, tem em parte ou não tem?

### Takeaway
O Forni é forte em loja online desenhada (20 templates, montador de pizza e lanche), pedido que termina no WhatsApp com gestão ao vivo, entregador com mapa ao vivo, Salão/Rodízio e painel de grupo. As lacunas estão em quatro grupos. Pagamento: não há pagamento online, NFC-e nem integração com iFood. Automação: não há robô, aviso automático no WhatsApp nem impressão automática. Retaguarda: não há estoque, caixa completo nem PDV dedicado. Recursos de cliente: não há fidelidade, avaliações, pedido agendado nem app/PWA com a marca da loja.

### Cited Findings

#### 1. Loja online
- **Site com a marca da loja: Sim.** Cada empresa ganha um subdomínio automático (`<empresa>.DOMINIO_BASE`). A loja edita na gestão (Configurações → Marca e contato) nome, logos (horizontal e quadrado), WhatsApp, telefone, Instagram e endereço. O rodapé leva o selo "Feito com Forni" em todos os planos, com link para a landing. — [SAAS.md](file:///C:/Projetos/pizzaria/prototipo/SAAS.md); [TEMAS.md](file:///C:/Projetos/pizzaria/prototipo/TEMAS.md); [loja.js:737 e forni.js:57 (selo)](file:///C:/Projetos/pizzaria/prototipo/loja.js)
- **Modelos/temas e personalização: Sim, de forma curada.**
  - São 20 templates (5 famílias × 4 estilos) em `src/temas/catalogo.json`: forno, urbano, clássico, vitrine e leve.
  - Há 15 tipos de seção em `secoes.json`. Topo, cardápio e rodapé são obrigatórios em todos os sites, e o montador de pizza também é obrigatório na pizzaria. As opcionais são faixa de aviso, faixa de sabores, promoções/combos, entrega, sobre, galeria, depoimentos, Instagram, perguntas frequentes e chamada final.
  - O topo tem duas variantes: "Desenho animado" ou "Foto grande".
  - Dá para ajustar a cor principal e a de destaque, os textos de cada seção, as fotos (topo, galeria, Google), o SEO e a imagem de compartilhamento.
  - Quem muda o template é só a equipe Forni, pelo portal, com a permissão "Editar sites" e a referência do pedido do cliente por email. O lojista mexe só no básico. Não há construtor livre de arrastar.
  - Cada publicação vira uma versão (rascunho → publicar → voltar).
  - — [TEMAS.md](file:///C:/Projetos/pizzaria/prototipo/TEMAS.md); [src/temas/catalogo.json](file:///C:/Projetos/pizzaria/prototipo/src/temas/catalogo.json); [src/temas/secoes.json](file:///C:/Projetos/pizzaria/prototipo/src/temas/secoes.json); [temas.js](file:///C:/Projetos/pizzaria/prototipo/temas.js)
- **Domínio próprio: Sim, nos planos Casa Cheia e Rede.**
  - O portal mostra o DNS a criar e confere se já aponta. O Caddy emite o HTTPS sob demanda, só para domínios cadastrados.
  - Fora do plano o domínio não responde (`if (rec.dominioProprio)` em saas.js:330).
  - — [SAAS.md, "Domínio próprio"](file:///C:/Projetos/pizzaria/prototipo/SAAS.md); [saas.js:330](file:///C:/Projetos/pizzaria/prototipo/saas.js)
- **App próprio com a marca da loja (PWA, Android, iOS): Não.**
  - O site da loja não declara manifest de PWA (nenhum `rel="manifest"` em loja.js, page.html, build.js nem na página servida de `teste.localhost`). O único service worker é o do Web Push.
  - O único app Android é o do entregador, um só para todas as empresas (pacote neutro `app.entregador.delivery`).
  - O FAQ da landing diz que o cliente não precisa baixar app.
  - — [push.js](file:///C:/Projetos/pizzaria/prototipo/push.js); [android/gerar-apk.js](file:///C:/Projetos/pizzaria/prototipo/android/gerar-apk.js); [src/produto/faq.json](file:///C:/Projetos/pizzaria/prototipo/src/produto/faq.json)
- **Cardápio com fotos: Sim, mas o padrão é o desenho.**
  - O lojista envia uma foto por item na gestão (WebP/JPEG/PNG até 700 KB, tabela `fotos`).
  - A equipe escolhe no portal como a foto aparece: "só no detalhe" (padrão; o cartão continua desenhado), "no cartão" ou "não mostrar". A moldura muda com a família do template.
  - — [TEMAS.md, "Fotos reais dos produtos"](file:///C:/Projetos/pizzaria/prototipo/TEMAS.md); [cardapio.js (MAX_FOTO, tabela fotos)](file:///C:/Projetos/pizzaria/prototipo/cardapio.js)
- **Pizza com vários sabores: Sim, com regra de preço fixa.**
  - Aceita de 1 a 4 sabores por pizza, configurável por tamanho (`maxSabores`, conferido em `confereModelo`).
  - O preço é sempre o do **sabor mais caro** mais borda e massa (`precoPizza` = `Math.max(...)`). Não há opção de média nem de proporcional.
  - O servidor refaz a conta de cada pedido.
  - — [cardapio.js:84](file:///C:/Projetos/pizzaria/prototipo/cardapio.js); [precos.js:50-54](file:///C:/Projetos/pizzaria/prototipo/precos.js)
- **Bordas e tamanhos: Parcial.**
  - Bordas com preço e cor, com a opção "sem borda" obrigatória. Massas com preço.
  - **Só existem dois tamanhos, broto e grande.** O validador exige `maxSabores` e `fatias` só para `broto` e `grande`, e cada sabor tem só os preços `b` e `g`. Não há médio, família nem gigante.
  - — [cardapio.js:81-105](file:///C:/Projetos/pizzaria/prototipo/cardapio.js); [src/data.json (tamanhos: Broto 25 cm, Grande 8 fatias)](file:///C:/Projetos/pizzaria/prototipo/src/data.json)
- **Adicionais e complementos: Sim na hamburgueria, Parcial na pizzaria.**
  - Hamburgueria: adicionais pagos por lanche, de 1 até `max` unidades, com filtro de quais lanches aceitam cada um.
  - Pizzaria: só acompanhamentos e bebidas avulsos (`tipo` acompanhamento|bebida). Não há "ingrediente extra" na pizza.
  - — [cardapio-lanches.js (cabeçalho do modelo)](file:///C:/Projetos/pizzaria/prototipo/cardapio-lanches.js); [cardapio.js:112](file:///C:/Projetos/pizzaria/prototipo/cardapio.js)
- **Combos: Sim.** Na hamburgueria, o combo tem preço fechado: o cliente escolhe lanche, acompanhamento e bebida das listas, e os adicionais são cobrados à parte. Na pizzaria, o combo é feito por promoção com condição de itens (`preco_fixo`, ex.: "Pizza + Refri"). — [cardapio-lanches.js](file:///C:/Projetos/pizzaria/prototipo/cardapio-lanches.js); [cardapio.js:124-145](file:///C:/Projetos/pizzaria/prototipo/cardapio.js); [HOMOLOGACAO.md](file:///C:/Projetos/pizzaria/prototipo/HOMOLOGACAO.md)
- **Lanche personalizável: Sim.** O cliente tira ingrediente (`tira`), escolhe o ponto da carne (`aceitaPonto`: mal passada, ao ponto, bem passada), põe adicionais pagos e escreve observação. O lanche é desenhado em camadas, com 20 tipos de camada. — [cardapio-lanches.js](file:///C:/Projetos/pizzaria/prototipo/cardapio-lanches.js); [DESIGN.md](file:///C:/Projetos/pizzaria/prototipo/DESIGN.md)
- **Horários e pausa: Sim.**
  - Horário dos 7 dias com `abre`/`fecha`: **um intervalo por dia** (o validador não prevê dois turnos).
  - "Situação agora" (`statusManual`: auto, aberto ou fechado) faz a pausa.
  - O "Modo teste" aceita pedidos fora do horário.
  - Até as 5h ainda conta como a noite anterior.
  - — [cardapio.js:80 e 114-117](file:///C:/Projetos/pizzaria/prototipo/cardapio.js); [precos.js (CORTE_MIN)](file:///C:/Projetos/pizzaria/prototipo/precos.js)
- **Pedido mínimo: Sim** (`config.pedidoMinimo`). — [cardapio.js:78](file:///C:/Projetos/pizzaria/prototipo/cardapio.js)
- **Taxa de entrega: Sim por distância, Parcial por bairro.**
  - A taxa sai de faixas "até X km" (`entrega.faixas`), aplicadas à **distância de rota de carro** calculada pelo OSRM público (`router.project-osrm.org`).
  - O endereço vira ponto no mapa pela base do IBGE (CNEFE), com o Nominatim como reserva. Quando o número não é achado, o cliente ajusta o pino no mapa.
  - "Por bairro" existe só como "Regiões de reserva" (nome do bairro com km atribuído), usadas quando não dá para calcular. Não há tabela de preço por bairro.
  - O servidor confere se a distância informada não é menor que a linha reta.
  - — [src/app.js:2088-2175 (kmRota)](file:///C:/Projetos/pizzaria/prototipo/src/app.js); [precos.js:153 (taxaPara)](file:///C:/Projetos/pizzaria/prototipo/precos.js); [cardapio.js:119-122](file:///C:/Projetos/pizzaria/prototipo/cardapio.js); [PENDENTES.md, item 7](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Retirada no balcão: Sim** (modo `retirada`, sem taxa, com `tempoRetirada`). — [src/app.js](file:///C:/Projetos/pizzaria/prototipo/src/app.js); [HOMOLOGACAO.md](file:///C:/Projetos/pizzaria/prototipo/HOMOLOGACAO.md)
- **Pedido agendado: Não.** O pedido não tem data nem hora de entrega, e a busca por "agend" não acha nada no fluxo do pedido (loja.js, app.js, lanches.js, gestão). — [loja.js (esquema `pedidos`, STATUS)](file:///C:/Projetos/pizzaria/prototipo/loja.js)
- **Cupons: Sim.**
  - A promoção pode exigir um código (`quando.cupom`). O campo "Tem cupom?" só aparece no checkout quando há promoção ativa com cupom, e o servidor confere o código.
  - Recompensas possíveis: preço fixo, desconto em %, desconto em R$, brinde, frete grátis e borda grátis. Dá para limitar por dia da semana, horário, datas e canal (entrega ou retirada).
  - Na hamburgueria, as promoções são só por valor do pedido.
  - Não achei limite de usos por cliente.
  - — [cardapio.js:124-145](file:///C:/Projetos/pizzaria/prototipo/cardapio.js); [precos.js:94](file:///C:/Projetos/pizzaria/prototipo/precos.js); [src/app.js:1800](file:///C:/Projetos/pizzaria/prototipo/src/app.js); [PENDENTES.md, SaaS falta 5](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Fidelidade/cashback: Não.** "fidelidade" só aparece como peso no gerador de pedidos de demonstração (`demo.js:129`). "cashback" não aparece em lugar nenhum. — [demo.js](file:///C:/Projetos/pizzaria/prototipo/demo.js)
- **Conta do cliente, histórico e repetir pedido: Sim.**
  - Login sem senha: código de 6 números por email, ou "Continuar com Google".
  - "Minha conta" mostra os pedidos anteriores e tem "Pedir de novo", endereços salvos e exclusão da conta.
  - A gestão mostra a base de cadastros e a planilha de quem aceita promoções.
  - — [contas.js (rotas /api/conta/*)](file:///C:/Projetos/pizzaria/prototipo/contas.js); [PENDENTES.md](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Acompanhamento ao vivo: Sim.**
  - O link `/#acompanhar/<token>` mostra uma cena por etapa e a previsão em minutos.
  - O mapa com a moto aparece só nos planos com app do entregador.
  - Há aviso no celular por Web Push (VAPID por empresa, uma mensagem por etapa).
  - — [push.js](file:///C:/Projetos/pizzaria/prototipo/push.js); [DESIGN.md](file:///C:/Projetos/pizzaria/prototipo/DESIGN.md); [entregadores.js (cabeçalho)](file:///C:/Projetos/pizzaria/prototipo/entregadores.js)
- **Avaliações: Não.** Não há nota nem avaliação de pedido; a busca por "avalia" não acha nada. Existe só a seção opcional "Depoimentos", com textos que a equipe escreve, desligada por padrão. — [src/temas/secoes.json](file:///C:/Projetos/pizzaria/prototipo/src/temas/secoes.json)
- **SEO/Google: Parcial.**
  - Por loja há título, meta description, `og:title`, `og:description` e `og:image` (`temas.js` → `seo()`), e o servidor monta a página com o template.
  - Não há sitemap, robots.txt, dados estruturados (schema.org) nem integração com o Perfil da Empresa no Google.
  - Na página servida de `teste.localhost`, só `og:title` e `og:type` aparecem, porque ela não tem aparência publicada.
  - — [temas.js:115-122](file:///C:/Projetos/pizzaria/prototipo/temas.js); [loja.js:743-748](file:///C:/Projetos/pizzaria/prototipo/loja.js)

#### 2. Pedido, pagamento e atendimento
- **Pedido que chega no WhatsApp: Sim.**
  - "Concluir no WhatsApp" abre `wa.me/55<número>` com a mensagem completa (itens, endereço, pagamento, troco) e o link de acompanhamento. O cliente ainda precisa tocar em enviar.
  - Ao mesmo tempo, o pedido é gravado na gestão com o preço conferido no servidor.
  - — [src/app.js:2085](file:///C:/Projetos/pizzaria/prototipo/src/app.js); [src/lanches/lanches.js:1147](file:///C:/Projetos/pizzaria/prototipo/src/lanches/lanches.js); [src/produto/faq.json](file:///C:/Projetos/pizzaria/prototipo/src/produto/faq.json)
- **Robô/IA que atende no WhatsApp: Não.** "openai" só aparece nas ferramentas de vídeo (`dados/video/voz.js`, `monta-anuncio.js`). O relatório de preços do próprio projeto registra a falta do robô como a principal lacuna. — [reports/Preços dos concorrentes do Forni.md](file:///C:/Projetos/pizzaria/prototipo/reports/Pre%C3%A7os%20dos%20concorrentes%20do%20Forni.md)
- **Aviso automático de status no WhatsApp: Não; existe só a versão manual.** O painel tem o botão "Avisar <cliente>", que abre a conversa com a mensagem pronta (`linkZapCliente`). O envio automático pela API oficial da Meta está planejado, com templates, webhook e custos levantados, mas não foi construído. O aviso automático que existe é o Web Push no navegador. — [src/gestao/paginas.js:351](file:///C:/Projetos/pizzaria/prototipo/src/gestao/paginas.js); [PENDENTES.md, "Aviso automático de status pelo WhatsApp"](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Pagamento online (Pix automático, cartão): Não.**
  - As formas de pagamento são Pix ("A chave vai no WhatsApp"), crédito e débito na maquininha, e dinheiro com troco (`PAGAMENTOS` em loja.js:36).
  - O Mercado Pago existe só para cobrar as mensalidades do SaaS (`/checkout/preferences` em saas.js).
  - Na mesa, pagar pelo celular e integrar maquininhas é "fase 2".
  - — [src/app.js:1892](file:///C:/Projetos/pizzaria/prototipo/src/app.js); [loja.js:36](file:///C:/Projetos/pizzaria/prototipo/loja.js); [saas.js:613-626](file:///C:/Projetos/pizzaria/prototipo/saas.js); [PENDENTES.md, Salão falta 3](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **NFC-e: Não, por decisão do dono.** A conta impressa diz "não é documento fiscal", e o fechamento do dia separa os totais por forma de pagamento para lançar no sistema fiscal da loja. — [SALAO.md, "Decisões do dono"](file:///C:/Projetos/pizzaria/prototipo/SALAO.md); [src/produto/faq.json](file:///C:/Projetos/pizzaria/prototipo/src/produto/faq.json)
- **Integração com iFood e outros apps: Não.** "ifood", "rappi" e "aiqfome" não aparecem no código. O FAQ propõe usar o app e o site em paralelo. — [src/produto/faq.json](file:///C:/Projetos/pizzaria/prototipo/src/produto/faq.json)
- **Impressão automática em térmica: Não; existe só a impressão manual.**
  - A comanda sai pelo botão "Comanda", com `window.print()` do navegador (`imprimir`/`htmlComanda`).
  - A conta do salão sai pela impressão do navegador em bobina de 58 ou 80 mm.
  - Não há impressão automática ao chegar o pedido, nem agente local ou ESC/POS.
  - — [src/gestao/paginas.js:50-57, 135, 377](file:///C:/Projetos/pizzaria/prototipo/src/gestao/paginas.js); [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)
- **Tela da cozinha (KDS) / modo TV: Sim.**
  - `#/tv` mostra colunas por etapa, minutos desde o pedido, tela cheia, selo "Mesa 7" e "1º pedido da mesa".
  - Cada item tem um setor (cozinha ou bar), e a bebida vai ao bar sozinha.
  - O Rodízio tem uma tela do forno própria.
  - A tela de TV só mostra; a etapa avança no quadro da gestão.
  - — [src/gestao/paginas.js:667-690](file:///C:/Projetos/pizzaria/prototipo/src/gestao/paginas.js); [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)

#### 3. Gestão
- **Painel de pedidos ao vivo: Sim.**
  - O quadro "Ao vivo" tem as etapas novo → preparo → forno → saiu ou pronto → concluído, mais cancelado (`STATUS` em loja.js:35).
  - O pedido novo chega com sino e com o título da aba piscando, e há meta do dia.
  - Os avisos funcionam com várias instâncias (LISTEN/NOTIFY).
  - — [loja.js:35](file:///C:/Projetos/pizzaria/prototipo/loja.js); [src/gestao/paginas.js:220-227, 471](file:///C:/Projetos/pizzaria/prototipo/src/gestao/paginas.js)
- **Relatórios: Sim.**
  - Páginas: Visão geral, Vendas, Regiões, Produtos, Operação (entregadores, tempos, km) e Fechamento do dia.
  - O fechamento traz forma de pagamento, troco, comparação com o mesmo dia da semana anterior até a mesma hora, CSV, impressão e imagem para compartilhar.
  - O Salão e o Rodízio têm relatório próprio.
  - — [src/gestao/analises.js (PAGINAS.visao/vendas/regioes/produtos/operacao/fechamento)](file:///C:/Projetos/pizzaria/prototipo/src/gestao/analises.js); [salao.js:545](file:///C:/Projetos/pizzaria/prototipo/salao.js)
- **Cadastro de clientes/CRM: Sim.**
  - Segmentos: VIP, frequentes, novos, em risco (31 a 60 dias sem pedir), inativos, com conta no site e sem telefone.
  - Indicadores: valor por cliente e recorrência.
  - Ferramentas: busca, ordenação, CSV, planilha de quem aceita promoções e botão "Conversar" no WhatsApp.
  - — [src/gestao/paginas.js:773-841](file:///C:/Projetos/pizzaria/prototipo/src/gestao/paginas.js)
- **Campanhas e marketing: Parcial.** Há o motor de promoções e cupons, a imagem de 1080×1920 para compartilhar (pizza montada, resumo do dia) e o CSV de quem aceita promoções. Não há envio em massa (WhatsApp, SMS ou email) nem automação de campanha. — [DESIGN.md (story/compartilha)](file:///C:/Projetos/pizzaria/prototipo/DESIGN.md); [src/gestao/paginas.js](file:///C:/Projetos/pizzaria/prototipo/src/gestao/paginas.js)
- **Estoque: Não.** Só dá para marcar o item como "esgotado" ou inativo, e o pedido feito com a página antiga mostra aviso. "estoque" não aparece no código. — [precos.js:66-75 (esgotadoNaLinha)](file:///C:/Projetos/pizzaria/prototipo/precos.js)
- **Financeiro/caixa: Parcial.** Há o fechamento do dia por forma de pagamento, a marcação "pagamento recebido" e o troco. Não há abertura e fechamento de caixa com sangria ou suprimento, contas a pagar ou receber, nem DRE. — [src/gestao/analises.js:258-308](file:///C:/Projetos/pizzaria/prototipo/src/gestao/analises.js)
- **PDV/balcão: Parcial.** "+ Novo pedido" abre o próprio site em modo balcão (`/#balcao`) para lançar pedidos de balcão e telefone (canais `site`, `balcao`, `telefone` e `whatsapp`). Não há PDV dedicado (gaveta, TEF, leitor). — [src/gestao/paginas.js:84](file:///C:/Projetos/pizzaria/prototipo/src/gestao/paginas.js); [loja.js:37](file:///C:/Projetos/pizzaria/prototipo/loja.js)
- **Perfis de equipe: Sim, três.**
  - admin, equipe (gestão inteira) e garçom (só a página do garçom). Não há permissões finas.
  - As senhas usam scrypt, e o usuário cria a própria senha no primeiro acesso.
  - No portal, os operadores são admin, suporte e "Editar sites".
  - — [equipe.js:35-36, 90](file:///C:/Projetos/pizzaria/prototipo/equipe.js); [SAAS.md](file:///C:/Projetos/pizzaria/prototipo/SAAS.md)

#### 4. Entrega
- **Gestão de entregadores: Sim.**
  - Cadastro e pareamento do celular por QR ou código de 6 números (válido por 15 minutos).
  - A gestão mostra jornada, entregas e km rodados no dia.
  - O número de entregadores ativos tem limite por plano.
  - — [entregadores.js:1-40](file:///C:/Projetos/pizzaria/prototipo/entregadores.js); [src/gestao/entregadores.js:200-227](file:///C:/Projetos/pizzaria/prototipo/src/gestao/entregadores.js)
- **App do entregador: Sim, nos planos Casa Cheia e Rede.**
  - App Android em Java (`MainActivity.java`, `RastreioService.java`), um só para todas as empresas, distribuído como APK direto (`/motoboy/app.apk`), fora da Play Store.
  - No iPhone e no plano Casa, há a página web `/motoboy`. No plano Casa ela funciona sem GPS.
  - — [android/app/src/app/entregador/delivery/](file:///C:/Projetos/pizzaria/prototipo/android/app/src/app/entregador/delivery/); [SALAO.md, "Limites do plano valem de verdade"](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)
- **Rastreio ao vivo para a loja e para o cliente: Sim, nos planos Casa Cheia e Rede.**
  - A posição é enviada em lotes durante a jornada e guardada por 60 dias.
  - O cliente vê a moto só enquanto o pedido dele está "saiu para entrega" com aquele entregador.
  - A gestão mostra "sem sinal há X min".
  - Sem o recurso no plano, a posição nem é guardada.
  - — [entregadores.js (cabeçalho, SEM_APP)](file:///C:/Projetos/pizzaria/prototipo/entregadores.js); [PENDENTES.md](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Roteirização: Não.** Não há otimização de rota nem agrupamento de entregas. — [entregadores.js](file:///C:/Projetos/pizzaria/prototipo/entregadores.js)
- **Acerto por entrega: Parcial.** O relatório Operação mostra, por entregador, entregas, km médio, tempo na rua, tempo até entregar e valor, e o CSV do fechamento tem a coluna "entregador". Não há valor por entrega ou por km configurável, nem cálculo do pagamento do entregador. — [src/gestao/analises.js:219-229, 307](file:///C:/Projetos/pizzaria/prototipo/src/gestao/analises.js)
- **Logística terceirizada: Não.** Não há integração com nenhuma empresa de entregas. — busca no código sem resultado

#### 5. Salão (adicional Salão; o Rodízio vai por cima)
- **QR na mesa: Sim.**
  - Cada mesa tem um QR fixo com código aleatório, a folha de QR sai com a marca da loja e o código pode ser trocado se vazar.
  - O primeiro pedido abre a conta, e o pedido vai direto para a cozinha.
  - Fora do horário, o QR mostra só o cardápio.
  - — [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md); [salao.js](file:///C:/Projetos/pizzaria/prototipo/salao.js)
- **Tablet na mesa: Sim.**
  - Roda em `/tablet` pelo navegador, pareado por código de 6 números, com PIN para sair.
  - Volta à tela de descanso após 2 minutos sem toque e tem tela cheia.
  - A tela sempre acesa só funciona em HTTPS.
  - — [src/mesa.js:13-42](file:///C:/Projetos/pizzaria/prototipo/src/mesa.js); [SALAO.md, "Como ficou"](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)
- **Página do garçom: Sim.**
  - `/garcom` roda no celular ou na maquininha com navegador: mapa de mesas, chamados com som e vibração, lançar pedido, abrir rodízio, fechar e imprimir a conta.
  - Não há aviso com a tela apagada.
  - — [src/garcom/garcom.js](file:///C:/Projetos/pizzaria/prototipo/src/garcom/garcom.js); [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)
- **Comanda e conta da mesa: Sim.** A conta aceita várias rodadas, transferir de mesa, juntar mesas, várias formas de pagamento e troco. O garçom cancela item até ele ir ao forno; depois disso, só o admin, com motivo. — [salao.js:813-824](file:///C:/Projetos/pizzaria/prototipo/salao.js); [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)
- **Dividir conta: Parcial.** Só "dividir por N pessoas" (o campo "Pessoas — para dividir a conta"). Dividir item por item fica para a fase de pagar pelo celular. — [src/garcom/garcom.js:794](file:///C:/Projetos/pizzaria/prototipo/src/garcom/garcom.js); [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)
- **Taxa de serviço: Sim.** O padrão é 10%, editável de 0 a 30%, e entra automática. O garçom pode tirar, e o sistema registra quem tirou e quando. — [salao.js:9, 121, 804-808](file:///C:/Projetos/pizzaria/prototipo/salao.js)
- **Rodízio: Sim, só para pizzaria.**
  - Preço por pessoa por dia da semana e turno, com crianças por faixa de idade.
  - A mesa pede sabores, e a fila do forno agrupa os pedidos por sabor. Há um máximo de sabores aguardando por mesa.
  - O modelo "passando nas mesas" tem sinal de 3 estados (Pode trazer, Pausa, Só doce), tablet destacado de longe, botão "na minha mão" para o garçom e tela do forno com sugestão do próximo sabor e rotação.
  - — [SALAO.md, "Rodízio passando nas mesas"](file:///C:/Projetos/pizzaria/prototipo/SALAO.md); [recursos.js (tipos: ['pizzaria'])](file:///C:/Projetos/pizzaria/prototipo/recursos.js)
- **Totem: Não.** Não há modo de autoatendimento no balcão; o tablet fica preso a uma mesa. — [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)

#### 6. Redes
- **Várias lojas: Sim.** O portal tem Grupos, e cada loja tem banco, site e gestão próprios. — [SAAS.md](file:///C:/Projetos/pizzaria/prototipo/SAAS.md)
- **Painel central: Sim, só no plano Rede.** Fica em `grupo.DOMINIO`, com login próprio do dono. Mostra vendas, pedidos, ticket médio, pedidos em andamento e cancelados, no total e por loja, e abre a gestão de qualquer loja sem novo login. Sem o recurso no plano, a rota responde 403. — [src/saas/grupo.js:1-83](file:///C:/Projetos/pizzaria/prototipo/src/saas/grupo.js); [saas.js:1213-1215](file:///C:/Projetos/pizzaria/prototipo/saas.js)
- **Cardápio central: Não.** Cada loja tem o próprio cardápio, e o saas.js não tem rota de cópia nem de cardápio do grupo. — [saas.js](file:///C:/Projetos/pizzaria/prototipo/saas.js)
- **Relatórios consolidados: Parcial.** O painel do grupo só tem os totais e a tabela por loja. Não há relatórios consolidados de produtos, clientes ou entregadores. — [src/saas/grupo.js:76-83](file:///C:/Projetos/pizzaria/prototipo/src/saas/grupo.js)
- **Fatura única do grupo: Sim** (preço por loja × número de lojas). — [SAAS.md, "Cobrança"](file:///C:/Projetos/pizzaria/prototipo/SAAS.md)

#### 7. Serviço
- **Quem monta o cardápio e em quanto tempo: a equipe Forni, em 2 dias.**
  - O FAQ diz "Quem cadastra o cardápio? A gente." O lojista manda o cardápio como tiver (foto, planilha ou link do app).
  - Prazo: contato no mesmo dia da contratação e loja no ar em 2 dias, com fotos, sabores e nomes em mãos.
  - No portal, a empresa nasce em 1 a 2 segundos com o cardápio modelo.
  - Não existe cadastro sozinho (autoatendimento).
  - — [src/produto/faq.json](file:///C:/Projetos/pizzaria/prototipo/src/produto/faq.json); [LANDING.md, decisão 6](file:///C:/Projetos/pizzaria/prototipo/LANDING.md); [SAAS.md](file:///C:/Projetos/pizzaria/prototipo/SAAS.md); [PENDENTES.md, SaaS falta 6](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Suporte: só a ferramenta, sem política.** O papel "suporte" do portal tem o "Entrar na gestão" (link de uso único, 2 minutos, registrado). Canais, horários e SLA não foram decididos: a dúvida "Como é o suporte?" ficou fora do FAQ. — [SAAS.md](file:///C:/Projetos/pizzaria/prototipo/SAAS.md); [LANDING.md, fase 5](file:///C:/Projetos/pizzaria/prototipo/LANDING.md)
- **Teste grátis: Sim.** São 14 dias (editável) para empresa nova; a landing local lê `"teste":14`. Salão e Rodízio têm 30 dias pelo "Quero ativar". — [saas.js:214 (COBRANCA_PADRAO)](file:///C:/Projetos/pizzaria/prototipo/saas.js); [recursos.js (testeDias: 30)](file:///C:/Projetos/pizzaria/prototipo/recursos.js)
- **Contrato: não definido.**
  - "Sem fidelidade" ficou fora da landing até ser confirmado.
  - Não há termos de uso, contrato nem política de privacidade no código (busca em produto.html, app.js, page.html e portal). A política LGPD está pendente.
  - A cobrança é só mensal, com vencimento padrão no dia 10.
  - — [LANDING.md, fase 3 e fase 5](file:///C:/Projetos/pizzaria/prototipo/LANDING.md); [PENDENTES.md, item 5 (LGPD)](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md); [saas.js:214](file:///C:/Projetos/pizzaria/prototipo/saas.js)

#### Tipos de cozinha atendidos (relevante para "lanchonetes e restaurantes")
- **Só existem dois tipos: pizzaria e hamburgueria.**
  - O portal oferece só "Pizzaria" e "Hamburgueria" (`tipo === 'hamburgueria' ? … : 'pizzaria'`).
  - Na hamburgueria, os itens avulsos são só `bebida` ou `acompanhamento`.
  - Não há modelo para restaurante ou lanchonete (prato do dia, marmita, grupos de opções genéricos).
  - — [saas.js:447, 910](file:///C:/Projetos/pizzaria/prototipo/saas.js); [src/saas/portal.js:192](file:///C:/Projetos/pizzaria/prototipo/src/saas/portal.js); [cardapio-lanches.js](file:///C:/Projetos/pizzaria/prototipo/cardapio-lanches.js)

### Inferences
- A frase de posicionamento "para pizzarias, hamburguerias, lanchonetes e restaurantes" ainda não tem base no código. Hoje, uma lanchonete ou um restaurante teria de caber no modelo de hamburgueria, que só aceita lanche, combo, bebida e acompanhamento.
- Só ter broto e grande, e cobrar sempre pelo sabor mais caro, pode travar pizzarias que vendem média, família ou gigante, ou que cobram pela média dos sabores. Vale conferir com os concorrentes se isso é comum.
- O "pedido no WhatsApp" do Forni é o modelo `wa.me`: o cliente envia a mensagem. A gestão não sabe se a mensagem foi enviada; a HOMOLOGACAO prevê conferir pedidos "não veio".
- No balanço, o Forni cobre bem a frente da loja (site, pedido, entrega, salão) e pouco a retaguarda (fiscal, estoque, caixa, integrações).

### Gaps
- Não deu para confirmar, sem mexer em dados, se o Web Push funciona no iPhone sem manifest de PWA. O SAAS.md diz que o aviso só funciona com o site instalado na tela inicial, e o iOS costuma exigir um manifest para isso; não testei.
- Não achei limite de usos de cupom por cliente nem por quantidade. Pela leitura do validador, parece não existir, mas não rodei um teste.
- Não abri as telas no navegador; a conferência foi por código e por GET das páginas. Os detalhes visuais (por exemplo, como o selo aparece em cada template) seguem o que os documentos dizem.

## 2. O que está construído mas ainda não funciona de verdade em produção?

### Takeaway
O SaaS Forni ainda não está no ar. Não há domínio do produto registrado, e nesta máquina não há sinal de servidor de produção instalado. Por isso, tudo o que depende de HTTPS e endereço público (rastreio fora do Wi-Fi, login com Google, Web Push, tela sempre acesa do tablet, domínio próprio, webhook do Mercado Pago) só foi testado localmente ou em emulação. Os preços dos planos e adicionais estão em R$ 0. O app do entregador nunca rodou num Android de verdade.

### Cited Findings
- **Servidor e domínio.** PENDENTES põe como passo 1 para ir ao ar o "Servidor na internet com HTTPS (domínio)". O kit está pronto (`node servidor/servidor.js instalar` e `publicar`, Caddy, backup diário), mas falta o nome e domínio do produto. Até lá, a produção usaria o domínio da Pereira como base. A pasta `servidor/` desta máquina não tem o `producao.env` que o kit gera (só verifiquei se o arquivo existe; não li nada). — [PENDENTES.md, "Para ir ao ar" e "SaaS falta 1"](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md); [SERVIDOR.md](file:///C:/Projetos/pizzaria/prototipo/SERVIDOR.md); [SAAS.md](file:///C:/Projetos/pizzaria/prototipo/SAAS.md)
- **O que depende de HTTPS e servidor público.**
  - O celular do entregador não alcança o servidor fora do Wi-Fi da pizzaria, e o cliente não acompanha a entrega.
  - O GPS do navegador (`/motoboy`) só funciona em HTTPS.
  - O Google só aceita HTTPS ou localhost.
  - A tela sempre acesa do tablet só funciona em HTTPS, e o push do garçom precisaria de HTTPS (e nem foi feito).
  - O webhook da API do WhatsApp exige HTTPS.
  - O HTTPS do domínio próprio sai pelo Caddy.
  - — [PENDENTES.md](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md); [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)
- **Email.** O código de acesso do cliente vai hoje para a caixa de teste (Mailpit), que não entrega para ninguém. O email do SaaS (faturas e avisos) também precisa ser configurado; sem ele, os emails não saem. — [PENDENTES.md, item 2 e "SaaS falta 3"](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **App do entregador.**
  - Foi gerado e assinado, mas testado só pelo fluxo web; não há celular Android disponível.
  - Falta testar a leitura do QR, o envio da posição para a empresa certa e o comportamento com restrição de bateria (Xiaomi, Samsung, Motorola).
  - Em 2027, a verificação de desenvolvedor do Android passa a valer também para APK instalado direto. Vai ser preciso registrar o pacote (conta de US$ 25 com documento; empresa precisa de D-U-N-S, que pode levar até 28 dias).
  - No iPhone, só a página web; um app de iPhone exige Mac e Apple Developer (US$ 99 por ano).
  - — [PENDENTES.md, item 4](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md); [SAAS.md, "Limitações conhecidas"](file:///C:/Projetos/pizzaria/prototipo/SAAS.md)
- **Mercado Pago (cobrança das mensalidades).** Foi testado só com uma API simulada; falta colar o token real e conferir o primeiro pagamento. — [PENDENTES.md, "SaaS falta 2"](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Preços.** Planos e adicionais começam em R$ 0. A landing local mostra "Sob consulta" três vezes, e o JSON embutido traz `preco:0` nos três planos. Existe uma proposta de preços no relatório do projeto (Casa R$ 89,90, Casa Cheia R$ 149,90, Rede R$ 149,90 por loja), ainda sem decisão. — [landing local conheca.localhost:8090 (GET)](http://conheca.localhost:8090); [LANDING.md, fase 5](file:///C:/Projetos/pizzaria/prototipo/LANDING.md); [reports/Preços dos concorrentes do Forni.md](file:///C:/Projetos/pizzaria/prototipo/reports/Pre%C3%A7os%20dos%20concorrentes%20do%20Forni.md)
- **Aviso automático pelo WhatsApp.** Não foi construído. Depende de conta Meta Business, número, templates aprovados e HTTPS. Desde 01/10/2026, os templates de Utilidade são cobrados mesmo dentro da janela de 24 h. — [PENDENTES.md](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Celular, tablet e maquininha de verdade.** Tudo foi conferido em emulação. No iPhone, o aviso só funciona com o site instalado na tela inicial, e o toque no aviso não foi testado num aparelho. Faltam ainda o teste num tablet e numa maquininha (tela cheia, tela sempre acesa, fixação de tela, impressão pelo navegador da maquininha) e o teste da landing num Android barato. — [PENDENTES.md, "Visual falta 1" e "Salão falta 4"](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md); [LANDING.md, fase 6](file:///C:/Projetos/pizzaria/prototipo/LANDING.md)
- **Endereços fora de Ribeirão Preto.** A base do IBGE (CNEFE), que acha o número da casa no mapa, foi importada só para Ribeirão Preto (206 mil endereços). Cada cidade nova precisa de importação. — [PENDENTES.md, item 7](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Mapas.** O site usa os mapas do OpenStreetMap em uso leve; com muito acesso, será preciso um provedor com chave. A distância usa o servidor público do OSRM, e o endereço, o Nominatim público. — [PENDENTES.md, item 6](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md); [src/app.js:2088-2163](file:///C:/Projetos/pizzaria/prototipo/src/app.js)
- **LGPD.** Falta publicar a política de privacidade e o aviso por escrito aos entregadores sobre a localização. — [PENDENTES.md, item 5](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Vitrine.** É preciso criar uma pizzaria e uma hamburgueria só para demonstração e escolhê-las no portal antes de divulgar a landing. — [PENDENTES.md, "Visual falta 2"](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)

### Inferences
- Para um lançamento em dezembro de 2026, o caminho crítico é: domínio, servidor, email real, testes num Android de verdade e preços. Sem os três primeiros, os diferenciais de rastreio e de push não funcionam para o cliente final.
- A dependência dos servidores públicos do OSRM e do Nominatim pode virar gargalo ou ser bloqueada com escala, porque são serviços de demonstração com política de uso leve. Isto é uma inferência; os documentos só falam dos mapas (tiles), não do OSRM.
- Atender outras cidades exige importar o CNEFE de cada uma. Isso precisa entrar na implantação de cada cliente fora de Ribeirão Preto.

### Gaps
- Não confirmei se a Pizzaria Pereira já recebe pedidos reais pela internet, nem se existe uma VPS em outra máquina. A memória fala em "VPS para homologação", mas aqui não há sinal de instalação.
- Não há medição de desempenho nem testes de uso feitos num aparelho real.

## 3. Quais são os diferenciais do Forni?

### Takeaway
No código, os candidatos mais fortes a diferencial são estes: app do entregador com mapa ao vivo para loja e cliente, já no plano intermediário; rodízio "passando nas mesas" com sinal na mesa e tela do forno; painel de grupo com fatura única; 20 templates com cardápio desenhado e animado; montagem do cardápio pela equipe com loja no ar em 2 dias; e preço conferido no servidor. Se o mercado não tem esses itens ou cobra à parte, isso precisa ser conferido nas notas dos concorrentes.

### Cited Findings
- **Entregador com mapa ao vivo** está incluído no Casa Cheia ("Tudo do Casa, app do entregador com mapa ao vivo e domínio próprio"). O cliente acompanha a moto no link do pedido, e o Web Push avisa cada etapa. — [saas.js:211](file:///C:/Projetos/pizzaria/prototipo/saas.js); [entregadores.js](file:///C:/Projetos/pizzaria/prototipo/entregadores.js); [push.js](file:///C:/Projetos/pizzaria/prototipo/push.js)
- **Rodízio "passando nas mesas".** O sinal da mesa tem três estados, e o tablet fica com moldura da cor do sinal, visível de longe. O garçom marca o sabor que está "na minha mão" e o mapa destaca quem pode receber. A tela do forno sugere o próximo sabor (primeiro os pedidos das mesas, depois doce, depois a rotação). O relatório traz pizzas por sabor e tempo em pausa. — [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)
- **Salão sem app para instalar.** QR por mesa com código aleatório, tablet e garçom rodam pelo navegador, incluindo a maquininha smart. O pedido da mesa vai direto à cozinha, com setor cozinha ou bar. — [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)
- **Painel de grupo e fatura única** (plano Rede). A gestão de cada loja abre sem novo login. — [SAAS.md](file:///C:/Projetos/pizzaria/prototipo/SAAS.md); [src/saas/grupo.js](file:///C:/Projetos/pizzaria/prototipo/src/saas/grupo.js)
- **Visual.**
  - 20 templates com ritmo de animação próprio por família.
  - Montador de pizza desenhado: ingredientes caem, o cortador divide o meio a meio, a borda infla.
  - Lanche desenhado em camadas a partir dos ingredientes.
  - Imagem de 1080×1920 para compartilhar.
  - Checkout em 3 passos já preenchido.
  - — [DESIGN.md](file:///C:/Projetos/pizzaria/prototipo/DESIGN.md); [TEMAS.md](file:///C:/Projetos/pizzaria/prototipo/TEMAS.md)
- **Montagem do cardápio pela equipe e loja no ar em 2 dias.** — [src/produto/faq.json](file:///C:/Projetos/pizzaria/prototipo/src/produto/faq.json); [LANDING.md](file:///C:/Projetos/pizzaria/prototipo/LANDING.md)
- **Preço conferido no servidor.** O pedido do site é refeito com o cardápio publicado. Se o cliente pagaria menos, vale a conta do servidor, e a gestão mostra "valor corrigido" ou "conferir". — [precos.js (cabeçalho)](file:///C:/Projetos/pizzaria/prototipo/precos.js); [PENDENTES.md](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Endereço pelo número com a base oficial do IBGE** (CNEFE, Censo 2022), e o ponto confirmado fica salvo na conta. — [PENDENTES.md, item 7](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **CRM com segmentos** (VIP, em risco, inativos) em todos os planos. — [src/gestao/paginas.js:773-790](file:///C:/Projetos/pizzaria/prototipo/src/gestao/paginas.js)
- **Arquitetura.**
  - Um banco por empresa (isolamento).
  - Várias instâncias com LISTEN/NOTIFY, sessões no banco e trava de linha.
  - Backup diário de todos os bancos.
  - Limites por IP.
  - — [PENDENTES.md, "Escala"](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md); [SAAS.md](file:///C:/Projetos/pizzaria/prototipo/SAAS.md)
- **Landing com o produto funcionando dentro.** Sites ao vivo, gestão de demonstração com simulador de pedidos, calculadora da comissão e formulário que vira mensagem no WhatsApp. — [LANDING.md](file:///C:/Projetos/pizzaria/prototipo/LANDING.md)
- **Sem comissão por pedido**, só mensalidade (FAQ). — [src/produto/faq.json](file:///C:/Projetos/pizzaria/prototipo/src/produto/faq.json)

### Inferences
- O argumento de venda mais coerente com o código é "loja bonita, com a sua marca, entregador no mapa e sem comissão". O argumento "tudo em um" não se sustenta: faltam fiscal, pagamento online, robô, impressão automática e integração com iFood.
- O rodízio "passando nas mesas" e o tablet que se vê de longe parecem nicho, mas são concretos e demonstráveis em vídeo; o projeto já tem um vídeo do Salão v2.

### Gaps
- Esta nota não compara com os concorrentes. Saber se cada item é raro ou cobrado à parte depende das notas dos outros pesquisadores.

## 4. Que limites de plano existem hoje, e o que muda entre Casa, Casa Cheia, Rede e os adicionais?

### Takeaway
Os planos diferem em só quatro recursos que o código confere de verdade: app do entregador com rastreio, domínio próprio, número máximo de entregadores (3, 20 e 50) e painel do grupo. Todo o resto vale em todos os planos: site, 20 templates, gestão, CRM, relatórios, promoções, contas de cliente, Web Push e Modo TV. Salão (por faixa de mesas) e Rodízio (fixo, só pizzaria, exige o Salão) são cobrados à parte. Hoje, todos os preços estão em R$ 0.

### Cited Findings
- **Planos iniciais** (`PLANOS_INICIAIS`, todos com `preco: 0` e editáveis no portal):
  - **Casa**: "Site de pedidos, gestão e entregadores pela página". Sem app do entregador, sem domínio próprio, até 3 entregadores.
  - **Casa Cheia**: "Tudo do Casa, app do entregador com mapa ao vivo e domínio próprio". Até 20 entregadores.
  - **Rede**: "Tudo do Casa Cheia, painel do grupo e uma fatura só (preço por loja)". Até 50 entregadores, `grupo: true`, `por_loja: true`.
  - — [saas.js:210-212](file:///C:/Projetos/pizzaria/prototipo/saas.js)
- **Recursos conferidos de verdade.** O `recursos.js` só calcula `appEntregador`, `dominioProprio`, `grupo`, `maxEntregadores` e os adicionais `salao` e `rodizio`. Empresa sem plano fica com o mínimo (3 entregadores, sem app, sem domínio, sem painel). Numa empresa de grupo, vale o plano do grupo. — [recursos.js](file:///C:/Projetos/pizzaria/prototipo/recursos.js)
- **Como cada limite é aplicado.**
  - O entregador além do limite não pareia, não começa jornada e não pode ser cadastrado nem reativado.
  - Sem o app no plano, não há APK, a posição nem é guardada e `/motoboy` funciona sem GPS.
  - O domínio próprio fora do plano não responde.
  - O painel do grupo responde 403 sem o recurso.
  - — [entregadores.js:20-35](file:///C:/Projetos/pizzaria/prototipo/entregadores.js); [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md); [saas.js:1213-1215](file:///C:/Projetos/pizzaria/prototipo/saas.js)
- **Adicionais.**
  - **Salão**: pizzaria e hamburgueria, teste de 30 dias. Faixas de até 15 mesas, até 40 mesas e sem limite, todas a R$ 0.
  - **Rodízio**: `requer: 'salao'`, só pizzaria, teste de 30 dias, preço fixo de R$ 0.
  - Desligar o Salão desliga o Rodízio.
  - O servidor recusa as rotas do módulo desligado e respeita o limite de mesas da faixa.
  - — [recursos.js (ADICIONAIS_INICIAIS)](file:///C:/Projetos/pizzaria/prototipo/recursos.js); [SALAO.md](file:///C:/Projetos/pizzaria/prototipo/SALAO.md)
- **Cobrança.**
  - Fatura mensal no dia de vencimento da empresa (padrão dia 10), com 14 dias de teste para empresa nova.
  - Em atraso: aviso na gestão a partir do 3º dia e suspensão automática no 10º. A empresa suspensa fica com o site "temporariamente indisponível" e a gestão só para leitura.
  - O adicional entra na fatura numa linha própria a partir do mês seguinte ao fim do teste, sem proporcional.
  - O grupo recebe uma fatura (preço × lojas).
  - O Mercado Pago gera link com Pix, boleto e cartão, com baixa automática pelo webhook.
  - — [saas.js:214 (COBRANCA_PADRAO)](file:///C:/Projetos/pizzaria/prototipo/saas.js); [SAAS.md, "Cobrança"](file:///C:/Projetos/pizzaria/prototipo/SAAS.md)
- **O que vale em todos os planos.**
  - O selo "Feito com Forni" (decisão 4).
  - Os 20 templates: o código não restringe template por plano (nenhuma chave de template em `recursos.js`).
  - — [LANDING.md, decisão 4](file:///C:/Projetos/pizzaria/prototipo/LANDING.md); [recursos.js](file:///C:/Projetos/pizzaria/prototipo/recursos.js)
- **O que o portal ainda não suporta.** O portal só emite fatura mensal: não há plano anual nem preço de fundador. Não há nota fiscal das mensalidades nem autoatendimento. — [PENDENTES.md, "SaaS falta 6"](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)

### Inferences
- A diferença entre Casa e Casa Cheia está toda na entrega (app, rastreio, mais entregadores) e no domínio próprio. Para uma loja só de retirada ou com poucos entregadores, o Casa já entrega quase todo o produto.
- Como templates, CRM e relatórios estão em todos os planos, sobra pouca alavanca para o plano mais caro além da entrega. Isso facilita a venda, mas pode limitar a receita por cliente.

### Gaps
- Não há limites de pedidos, de lojas por grupo, de usuários da equipe nem de produtos. Pelo código, parecem não existir, mas não há decisão escrita sobre isso.

## 5. Design e tecnologia: templates, desempenho, acessibilidade e celular

### Tecnologia em uma linha
Node.js sem framework e PostgreSQL com um banco por empresa, rodando em Docker atrás do Caddy. A frente é em JavaScript puro com GSAP, e o app do entregador é Android em Java.

### Takeaway
São 20 templates que mudam de verdade: fontes, cores, topo, moldura das fotos e ritmo da animação. Há metas de desempenho escritas e medidas em emulação: o site da pizza chega à maior pintura em 1,4 s, e a landing fica no limite da meta de 2,5 s. O "reduzir movimento" é respeitado em todo lado. A nota do Lighthouse não foi tirada, e nada foi medido num celular real.

### Cited Findings
- **Templates.**
  - 5 famílias × 4 estilos:
    - Forno: Tradicional, Lenha, Cantina, Rústico.
    - Urbano: Neon, Grafite, Chapa, Mostarda.
    - Clássico: Toscana, Napoli, Bistrô, Vinho.
    - Vitrine: Escura, Clara, Mosaico, Cinema.
    - Leve: Fresco, Pastel, Minimal, Cítrico.
  - O catálogo usa 15 fontes de título diferentes (de Fraunces e Bebas Neue a Playfair e Inter) e 6 de texto, e 7 dos 20 templates são escuros. O topo pode ser ilustração ou foto.
  - Cada família tem uma moldura de foto (Forno = polaroide com fita, Urbano = retícula, Clássico = filete duplo, Vitrine = limpa, Leve = redonda) e um ritmo de movimento (forno macio, urbano rápido e seco, clássico lento, vitrine limpo, leve com mola).
  - Todos servem para pizza e para lanche.
  - — [src/temas/catalogo.json](file:///C:/Projetos/pizzaria/prototipo/src/temas/catalogo.json); [TEMAS.md](file:///C:/Projetos/pizzaria/prototipo/TEMAS.md); [DESIGN.md](file:///C:/Projetos/pizzaria/prototipo/DESIGN.md)
- **Metas de desempenho.** No celular, a primeira pintura deve ficar abaixo de 1,8 s e o LCP abaixo de 2,5 s, medidos com Chrome sem janela, 390×844, processador 4× mais lento e 4G. — [DESIGN.md, "Como medir"](file:///C:/Projetos/pizzaria/prototipo/DESIGN.md)
- **Medições dos sites das lojas (29/11, celular médio, 4G, HTTPS, mediana de 5).**
  - Site da pizza: primeira pintura em 1,2 s e maior pintura em 1,4 s (antes: 1,75 s e 14,5 s).
  - Lanche: 1,3 s. Gestão: 0,5 s.
  - O tempo bloqueado ainda é alto: o ScrollTrigger força um layout de cerca de 0,9 s, e o `pedidos.js` tem 76 KB.
  - — [PENDENTES.md, "Visual falta 3"](file:///C:/Projetos/pizzaria/prototipo/PENDENTES.md)
- **Medições da landing (04/12).**
  - Meta: nota de desempenho ≥ 90 e LCP < 2,5 s.
  - LCP medido entre 1,8 e 2,5 s; a última mediana foi 2,52 s.
  - CLS caiu de 0,26–0,51 para 0.
  - TBT entre 0,6 e 2,3 s.
  - Quadros engasgados no Android barato simulado caíram de 20,5% para 10,7–16,1%.
  - A nota do Lighthouse não foi tirada, e "o TBT alto deve segurar a nota abaixo de 90".
  - As fontes da landing saem do próprio servidor (81 KB pré-carregados).
  - — [LANDING.md, fase 6](file:///C:/Projetos/pizzaria/prototipo/LANDING.md)
- **Peso da página da loja.** A página servida de `teste.localhost` tem cerca de 673 KB de HTML, com tudo embutido. Ela ainda carrega o GSAP do cdnjs e as fontes do Google Fonts, ao contrário da landing, que serve as próprias fontes. — GET de http://teste.localhost:8090 (leitura do HTML)
- **Acessibilidade.**
  - "Reduzir movimento" vale em tudo (`PPEfeitos.reduz`).
  - A interface não usa emoji: os ícones são SVG.
  - O erro leva a pessoa até o campo certo.
  - Contagem de atributos `aria-*`: app.js 112, lanches.js 64, gestão 44, garçom 35, mesa.js 21.
  - O `src/mesa.js` não tem verificação própria de reduzir movimento (0 ocorrências).
  - Não achei auditoria WCAG nem testes de leitor de tela.
  - — [DESIGN.md, "Regras de sempre"](file:///C:/Projetos/pizzaria/prototipo/DESIGN.md); contagem por grep nos arquivos de `src/`
- **Celular.**
  - As telas foram testadas em emulação: 1440×900, 1024×768, 900×1100, 375×812 e 360×640, sem rolagem lateral nem erro no console.
  - O checkout foi pensado para o celular: 3 passos, já preenchido com o que o aparelho usou da última vez.
  - Falta o teste em aparelho real.
  - — [LANDING.md, fases 4 a 6](file:///C:/Projetos/pizzaria/prototipo/LANDING.md); [DESIGN.md](file:///C:/Projetos/pizzaria/prototipo/DESIGN.md)
- **Testes automáticos.**
  - `testes/salao-api.js`: 71 verificações na pizzaria e 44 na hamburgueria.
  - Teste `t_precos`, que compara a conta do site com a do servidor em carrinhos sorteados.
  - `testes/desempenho-produto.js`, para medir a landing.
  - — [SALAO.md, "Testes"](file:///C:/Projetos/pizzaria/prototipo/SALAO.md); [precos.js (cabeçalho)](file:///C:/Projetos/pizzaria/prototipo/precos.js); [LANDING.md](file:///C:/Projetos/pizzaria/prototipo/LANDING.md)

### Inferences
- A promessa "rápido no Android barato" se sustenta na emulação para o site da pizza, que tem LCP de 1,4 s. A landing está no limite. Os sites das lojas ainda dependem de CDNs de terceiros (GSAP e Google Fonts) e têm HTML grande, o que pode pesar em rede ruim.
- O cuidado com movimento e com "reduzir movimento" é acima da média para o setor, mas a acessibilidade formal (contraste por template, navegação por teclado, leitor de tela) não está documentada nem medida.

### Gaps
- Não há nota do Lighthouse, medição de campo (dados reais de usuários) nem teste em aparelho físico.
- Não há verificação de contraste dos 20 templates nem auditoria WCAG.
