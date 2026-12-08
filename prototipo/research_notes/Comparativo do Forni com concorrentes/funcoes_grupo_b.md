# Funções de seis concorrentes (grupo B): Consumer + MenuDino, Saipos, Instadelivery, Mesaê, Delivery Direto e Zesto (99), no roteiro comum

Consulta feita em 06/12/2026. Preço ficou de fora, porque já está em `Preços dos concorrentes do Forni/` (b_delivery_proprio_outros.md e c_gestao_pdv.md). Só aparece aqui quando separa funções por plano ou quando surgiu um dado novo.

**Como as funções foram verificadas.** Usei páginas oficiais de funções e planos e as centrais de ajuda: Consumer (WordPress + GitBook de atualizações), Saipos (Intercom) e Delivery Direto (Movidesk). Também li o **código JavaScript público** dos sites que só existem como aplicação (Mesaê, Instadelivery, Zesto). Esse código é baixado por qualquer visitante e traz os textos de tela da loja, do painel e das áreas de garçom e entregador. Não criei conta nem fiz login em nenhum serviço.

**Ressalva sobre o código.** Função achada só no código conta como "existe no produto". Quando o texto não diz como funciona, a função fica como Parcial ou "indício". Os nomes dos arquivos JS da Mesaê (por exemplo `PlatformRoutes-C7r6qcIy.js`) mudam a cada nova versão do site, então os links podem quebrar.

**Legenda:**
- **Sim**: a função existe.
- **Parcial**: existe com limitação relevante.
- **Não**: a fonte diz que não tem.
- **NE**: não encontrado.
- **Anunciada**: só aparece em material de divulgação ou imprensa, sem prova de funcionamento.

Os planos aparecem entre parênteses.

---

## 1. Para cada concorrente e cada linha do roteiro: tem, em qual plano e com que limitação?

### Takeaway
- **Consumer, Saipos e Delivery Direto** cobrem quase o roteiro inteiro: robô de WhatsApp, pagamento online, KDS, entregador com rastreio e várias lojas. Consumer e Saipos também têm PDV, NFC-e, estoque e iFood. O que os separa do Forni é preço e complexidade, não lacuna de função.
- **Instadelivery** é um sistema completo e barato (grátis até R$ 2 mil/mês de faturamento), mas tem pouca prova pública de como funcionam pizza, entregador e mesas.
- **Mesaê** é o mais próximo do Forni e o mais enxuto do grupo:
  - Tem: cardápio com logo e banner, pedido no WhatsApp (Essencial), painel com fila da cozinha, mesas e garçom, e caixa (Pro).
  - Não tem: templates, domínio próprio, cupons, fidelidade, conta do cliente, QR na mesa, rodízio, várias lojas, nem rastreio ao vivo. A área do entregador está "em fase de testes".
- **Zesto** é uma camada de gestão com IA no WhatsApp, iFood/99Food e 99Entrega. A imprensa não descreve site próprio, salão nem entregador próprio. O site oficial cita "canal próprio com cardápio digital", pedido agendado, cupons e fidelidade, sem detalhar.

### Cited Findings

#### Fontes-base de cada concorrente (citadas nas tabelas)
- **Mesaê:**
  - [landing](https://mesae.app)
  - [código da loja do cliente](https://mesae.app/assets/Storefront-CNlwY1N8.js)
  - [código do painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)
  - [área do entregador](https://mesae.app/assets/CourierArea-HFsyEI8V.js)
  - [área do garçom](https://mesae.app/assets/WaiterArea-CP6os__o.js)
  - [equipe](https://mesae.app/assets/TeamPage-yXewhssS.js)
  - [loja de exemplo](https://demo.mesae.app)
- **Consumer:**
  - [home](https://consumer.com.br/)
  - [planos e tabela do MenuDino](https://loja.consumer.com.br/)
  - [notas de versão](https://atualizacoes.consumer.com.br/)
  - [central de ajuda](https://ajuda.programaconsumer.com.br/)
- **Saipos:**
  - [planos](https://saipos.com/planos-e-precos)
  - [central de ajuda](https://intercom.help/meajuda-saipos/pt-BR/)
  - páginas de solução em saipos.com/sistema/…
- **Instadelivery:**
  - [site e código](https://instadelivery.com.br/)
  - [App Store, app do lojista](https://apps.apple.com/br/app/id1530286341)
  - [BaresSP, 26/04/2023](https://www.baressp.com.br/fornecedores/fornecedores/instadelivery) (fonte de terceiro e antiga)
- **Delivery Direto (DD):**
  - [planos](https://site.deliverydireto.com.br/planos)
  - [home](https://site.deliverydireto.com.br/)
  - [vendas e marketing](https://site.deliverydireto.com.br/vendas-e-marketing)
  - [central de ajuda](https://deliverydireto.movidesk.com/kb)
  - [código do site, com as respostas do FAQ](https://site.deliverydireto.com.br/assets/index-y6kzW-DB.js)
- **Zesto:**
  - [Canaltech, 14/10/2026](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)
  - [Mobile Time, 14/10/2026](https://www.mobiletime.com.br/noticias/14/10/2026/99-lanca-zesto-gestao/)
  - [O Povo, 16/10/2026](https://mais.opovo.com.br/jornal/economia/2026/10/16/99-lanca-zesto-plataforma-de-gestao-para-restaurantes-com-dados-e-ia.html)
  - [Diario de Pernambuco, 16/10/2026](https://www.diariodepernambuco.com.br/tecnologia/2026/10/11726848-99-lanca-plataforma-de-ia-visando-pequenos-e-medios-empreendedores-do-ramo-alimenticio.html)
  - [Startups, conteúdo patrocinado pela Zesto, 24/09/2026](https://startups.com.br/branded-content/parte-do-ecossistema-99-zesto-busca-profissionalizar-a-gestao-dos-restaurantes-brasileiros/)
  - [site oficial](https://www.zesto.com.br/pt-BR/home) e [código do site](https://img0.didiglobal.com/static/soda_static/c/food-saas-cfe-homepage/app-20c9309b307714ab.js)

#### Bloco 1. Loja online

| Linha | Consumer + MenuDino | Saipos | Instadelivery | Mesaê | Delivery Direto | Zesto |
|---|---|---|---|---|---|---|
| Site com a marca da loja | **Sim.** O MenuDino é o site. No Essencial é o "Básico", limitado a 30 pedidos/mês. O "Completo" vem a partir do Profissional ([planos](https://loja.consumer.com.br/)). A versão grátis recebe pelo WhatsApp com limite de 30 pedidos integrados, 200 itens e 5 taxas de entrega ([ajuda](https://ajuda.programaconsumer.com.br/como-publicar-seu-cardapio-online-e-receber-pedidos-pela-internet/)). | **Sim.** "Site Delivery (Saipos)" entra na assinatura e o suporte implanta sem custo. Exige contratar o iFood Pago ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020698-site-delivery-na-saipos)). | **Sim.** "cardapio online que pode ser integrado no WhatsApp, Instagram e redes sociais" ([código](https://instadelivery.com.br/)). | **Sim, nos 2 planos.** "Loja online com a logo do restaurante"; o endereço é `seurestaurante.mesae.app` ([landing](https://mesae.app)). | **Sim (Profissional).** "Site de delivery e cardápio personalizado" ([planos](https://site.deliverydireto.com.br/planos)). | **Anunciada.** O site oficial fala em "canal próprio com cardápio digital" ([código do site](https://img0.didiglobal.com/static/soda_static/c/food-saas-cfe-homepage/app-20c9309b307714ab.js)). A imprensa não cita site nem cardápio ([Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)). |
| Modelos/temas e personalização | **Parcial.** "Novo Layout MenuDino" (29/05/2025), modo dark (22/10/2025), itens em destaque (01/12/2025) ([notas](https://atualizacoes.consumer.com.br/)). Não achei escolha de temas. | **Parcial.** Cor do site, foto de capa, logo, destaques visuais e banners ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020698-site-delivery-na-saipos)). Não achei temas. | **Parcial.** "customização completa de cardápio" ([BaresSP 2023](https://www.baressp.com.br/fornecedores/fornecedores/instadelivery)). Não achei temas. | **Parcial, só logo e banner.** Logo e até N imagens de banner que alternam a cada 6 s. O painel avisa: "Sua marca neste espaço. A Mesaê continua identificando a plataforma" e "A experiência continua Mesaê" ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)). Sem temas, cores ou fontes. | **Parcial.** "Criamos seu site com sua identidade visual". A rede pode copiar o estilo (logo, capa, cores) entre unidades ([home](https://site.deliverydireto.com.br/); [ajuda rede](https://deliverydireto.movidesk.com/kb/pt-br/category/rede-de-lojas)). Não achei temas. | NE |
| Domínio próprio | **Sim (MenuDino Completo)** ([tabela](https://loja.consumer.com.br/); [ajuda](https://ajuda.programaconsumer.com.br/como-usar-um-dominio-proprio-no-menudino/)). | NE | NE | **NE.** Só subdomínio `.mesae.app`. | **Sim.** R$ 9,90/mês no Profissional, incluso no VIP ([planos](https://site.deliverydireto.com.br/planos)). | NE |
| App próprio com a marca (PWA/Android/iOS) | **Sim, a partir do MenuDino Profissional.** Android e/ou iOS; o cliente paga a conta Google Play Developer ([ajuda Play](https://ajuda.programaconsumer.com.br/como-criar-uma-conta-empresarial-google-play-developer/); [ajuda push](https://ajuda.programaconsumer.com.br/como-realizar-o-envio-de-push-notification-no-consumer-e-menudino/)). | NE | **NE.** O app Android/iOS que existe é o gestor do lojista ([App Store](https://apps.apple.com/br/app/id1530286341)). | **Não.** "Abre no celular, sem instalar nada" ([landing](https://mesae.app)). | **Sim (VIP).** "App Android e iOS com sua marca" ([planos](https://site.deliverydireto.com.br/planos)). | NE |
| Cardápio com fotos | **Sim** ([ajuda](https://ajuda.programaconsumer.com.br/como-publicar-seu-cardapio-online-e-receber-pedidos-pela-internet/)) | **Sim** ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020698-site-delivery-na-saipos)) | **Sim** (campo de imagem no código) | **Sim.** "Catálogo, fotos e categorias"; dá para tirar a foto pela câmera ([landing](https://mesae.app); [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)). | **Sim** | NE |
| Pizza com vários sabores e regra de preço | **Sim.** Até N sabores por tamanho, com cobrança proporcional ("soma metade do preço de cada sabor") ou pelo sabor mais caro ([ajuda](https://ajuda.programaconsumer.com.br/como-cadastrar-pizzas-e-produtos-meio-a-meio-no-consumer/)). | **Sim.** Cadastro próprio de pizza, com preço que varia pelos sabores ou preço pré-definido, separado por tamanho ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020511-cadastro-de-pizzas-no-cardapio)). Não li a regra exata do meio a meio. | **Indício.** O código tem `is_pizza` e campos `flavor1`, `flavor2` e `flavor3`. Não há documentação pública da regra de preço ([código](https://instadelivery.com.br/)). | **Parcial.** Não há módulo de pizza. Os grupos de adicionais servem para "sabores ou tamanhos", com mínimo e máximo de escolhas e preço por opção ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)). Sem regra de meio a meio. | **Sim (Profissional, "Módulo para pizzarias").** Cada tamanho define pedaços, máximo de sabores e "tipo de cálculo"; o preço do sabor é definido por tamanho ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/article/238483/ativar-e-configurar-o-modulo-de-pizza-na-loja); [planos](https://site.deliverydireto.com.br/planos)). | NE |
| Bordas e tamanhos | **Sim.** "Produtos por tamanho". Borda entra como pergunta ou adicional (borda citada só de forma indireta) ([ajuda](https://ajuda.programaconsumer.com.br/como-cadastrar-pizzas-e-produtos-meio-a-meio-no-consumer/)). | **Sim.** Variação de tamanho e opcionais vinculados ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020511-cadastro-de-pizzas-no-cardapio)). | **Indício** (campos `size` no código) | **Parcial**, pelos grupos de adicionais. | **Sim.** Abas Tamanhos, Sabores e Adicionais ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/article/238483/ativar-e-configurar-o-modulo-de-pizza-na-loja)). | NE |
| Adicionais e complementos | **Sim.** Perguntas com quantidade mínima ([notas](https://atualizacoes.consumer.com.br/)). | **Sim** (opcionais) | **Sim** (`complements` no código) | **Sim.** Grupos com mínimo e máximo; o cliente lê "Escolha até X" ou "Escolha de X a Y" ([loja](https://mesae.app/assets/Storefront-CNlwY1N8.js)). | **Sim** (variações e opções de produto) ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/produtos)) | NE |
| Combos | **Sim** (combos no MenuDino, segundo as notas de versão) ([notas](https://atualizacoes.consumer.com.br/)) | **Sim** ("Cadastro de combos e promoções no cardápio") ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020510-cadastro-de-combos-e-promocoes-no-cardapio)) | NE | NE | **Parcial.** O FAQ da página de hamburgueria cita "burgers, combos e adicionais" ([código do site](https://site.deliverydireto.com.br/assets/index-y6kzW-DB.js)). | NE |
| Lanche personalizável | **Sim** (perguntas/wizard) | **Sim** (opcionais) | **Sim** (complementos) | **Sim** (grupos de adicionais; o exemplo é "ponto da carne") | **Sim** (variações) | NE |
| Horários e pausa | **Sim.** Horário de funcionamento; a "Fila de Atendimento" precisa estar ligada para receber pedidos ([ajuda](https://ajuda.programaconsumer.com.br/category/app-do-entregador-consumer/)). | **Sim** ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020698-site-delivery-na-saipos)) | **Sim.** Fecha a loja "até o fim do dia" ou até reabrir, opcionalmente junto com as lojas iFood vinculadas. Também pausa itens ([código](https://instadelivery.com.br/)). | **Sim.** Horários configuráveis. Com a loja fechada, o cliente ainda envia o pedido, que "só será visto quando a loja abrir". Liga e desliga pratos do dia; despublica a loja ([loja](https://mesae.app/assets/Storefront-CNlwY1N8.js); [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)). | **Sim.** Disponibilidade por horário e pausa manual da loja ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/configuracoes-avancadas)). | NE |
| Pedido mínimo | **Parcial.** Entrega grátis acima de um valor (17/12/2025) ([ajuda](https://ajuda.programaconsumer.com.br/como-configurar-entrega-gratis-a-partir-de-um-valor-minimo-no-menudino/)). Não achei pedido mínimo. | **Sim.** Valor mínimo do pedido e valor mínimo para frete grátis ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020703-configuracao-de-valores-minimos-para-pedidos-e-frete-gratis-no-site-delivery-saipos)). | **Sim** (configuração `minimum_order` no código) | NE | NE | NE |
| Taxa de entrega (bairro, raio, distância) | **Por região e bairro** (v15.0.0.1) ([nota](https://atualizacoes.consumer.com.br/pdv/anteriores/15.0.0/15.0.0.1-beta/nova-funcionalidade-para-definir-areas-de-entrega-por-regioes-e-bairros-no-menudino.md)). Taxa por km: NE. | **Bairro, recorte no mapa ou raio em km** ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020700-configuracoes-de-endereco-e-taxas-de-entrega-no-site-delivery-saipos); [raio](https://intercom.help/meajuda-saipos/pt-BR/articles/17020451-areas-de-entrega-por-recorte-ou-raio-km)) | **Bairro e km.** "Taxa de entrega variável por km"; "Taxa de entrega (bairros, KM)" ([código](https://instadelivery.com.br/)) | **Só taxa única ou por bairro.** O cliente escolhe o bairro numa lista e a taxa "entra sozinha no total" ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)). Sem raio ou km. | **Polígono desenhado, raio ou CEP**, com "preço dinâmico" e inativação programada ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/article/241957/configurando-as-areas-de-entrega-de-sua-loja)) | NE |
| Retirada no balcão | **Sim** | **Sim** ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020700-configuracoes-de-endereco-e-taxas-de-entrega-no-site-delivery-saipos)) | **Sim** ([App Store](https://apps.apple.com/br/app/id1530286341)) | **Sim** ("Entrega por bairro, retirada e troco") ([landing](https://mesae.app)) | **Sim** ([planos](https://site.deliverydireto.com.br/planos)) | NE |
| Pedido agendado | **Sim** ([ajuda](https://ajuda.programaconsumer.com.br/como-configurar-o-menudino-para-pedidos-e-entregas-agendadas/)) | **Sim**; cria a coluna "Agendamento" no kanban ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020694-agendamento-de-pedidos-no-site-delivery-saipos)) | **Sim**, até 30 dias; existe o modo "Só Agendamento" ([código](https://instadelivery.com.br/)) | NE | **Sim (Profissional)** ([planos](https://site.deliverydireto.com.br/planos)) | **Anunciada.** "Os clientes podem fazer pedidos agendados" ([site](https://www.zesto.com.br/pt-BR/home)) |
| Cupons | **Sim (MenuDino Completo)** ([tabela](https://loja.consumer.com.br/)) | **Sim**, inclusive cupom de frete grátis ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020703-configuracao-de-valores-minimos-para-pedidos-e-frete-gratis-no-site-delivery-saipos)) | **Sim.** Cupons e "links de desconto", com validade por horário ([código](https://instadelivery.com.br/); [App Store](https://apps.apple.com/br/app/id1530286341)) | NE | **Sim (Profissional)**, manual ou automático ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/descontos-beneficios)) | **Anunciada** (tema do FAQ do site) ([site](https://www.zesto.com.br/pt-BR/home)) |
| Fidelidade/cashback | **Sim (MenuDino Completo).** Campanhas de cashback; pontos e cashback aparecem nas fotos dos produtos (01/12/2025) ([tabela](https://loja.consumer.com.br/); [ajuda](https://ajuda.programaconsumer.com.br/como-criar-campanhas-de-cashback-para-fidelizar-seus-clientes-no-programa-consumer/)) | **Parcial.** O cashback vem da plataforma de cashback do iFood e exige pagamento online e campanha ativa no iFood ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020802-como-funciona-o-cashback-no-site-delivery)) | **Sim.** Fidelidade por pontos e cashback; ganha pontos quem avalia a loja no Google ([código](https://instadelivery.com.br/)) | NE | **Sim.** Fidelidade por pontos, "Indique um amigo" (VIP) e "Promoção turbinada" ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/descontos-beneficios); [planos](https://site.deliverydireto.com.br/planos)) | **Anunciada** ("recursos de fidelização") ([Startups](https://startups.com.br/branded-content/parte-do-ecossistema-99-zesto-busca-profissionalizar-a-gestao-dos-restaurantes-brasileiros/)) |
| Conta do cliente, histórico, repetir pedido | **Sim.** "Pedir de novo" (04/08/2025), histórico no MenuDino, aniversário e CPF no cadastro (12/11/2025) ([notas](https://atualizacoes.consumer.com.br/)) | **Parcial.** O cliente se identifica para o cashback ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020802-como-funciona-o-cashback-no-site-delivery)). Histórico e repetir pedido: NE. | **Parcial** ("Cadastro de clientes"; CPF obrigatório é opcional) ([código](https://instadelivery.com.br/)) | **Não encontrado.** O checkout pede nome e telefone; não há login de cliente no código da loja. | **Parcial.** Artigo "Configuração de conta de clientes" e CRM com histórico (VIP) ([ajuda](https://deliverydireto.movidesk.com/kb); [vendas](https://site.deliverydireto.com.br/vendas-e-marketing)) | NE |
| Acompanhamento do pedido ao vivo | **Sim.** Status automático e push; "você e seus clientes podem rastrear os entregadores em tempo real" ([home](https://consumer.com.br/); [ajuda push](https://ajuda.programaconsumer.com.br/como-realizar-o-envio-de-push-notification-no-consumer-e-menudino/)) | **Parcial.** Link com o mapa do entregador, mas só com Saipos Bot e Roteirização contratados ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020821-rastreamento-e-acompanhamento-de-entregas)) | **Parcial.** Status pelo WhatsApp ([BaresSP 2023](https://www.baressp.com.br/fornecedores/fornecedores/instadelivery)) | **Parcial.** Página de etapas pelo link ("Seu pedido está sendo preparado", "Saiu para entrega"…), sem mapa ([landing](https://mesae.app); [loja](https://mesae.app/assets/Storefront-CNlwY1N8.js)) | **Sim**, com "Entrega rastreável" para frota própria ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/article/423245/entrega-rastreavel)) | **Parcial.** Imagem do site mostra "link de rastreio da entrega" enviado no WhatsApp ([código do site](https://img0.didiglobal.com/static/soda_static/c/food-saas-cfe-homepage/app-20c9309b307714ab.js)) |
| Avaliações | **Parcial.** O MenuDino também funciona como vitrine por cidade, com notas das lojas ([menudino.com](https://www.menudino.com/)). O Disparador pede avaliação no Google ([planos](https://loja.consumer.com.br/)). | NE (só dicas para avaliação no iFood) | **Sim.** "Avaliações de clientes" e pedido de avaliação no Google ([código](https://instadelivery.com.br/)) | NE | **Parcial** (pesquisa NPS no Profissional) ([planos](https://site.deliverydireto.com.br/planos)) | NE |
| SEO/Google | **Sim (Completo).** "SEO avançado", Google Analytics e Facebook Pixel ([tabela](https://loja.consumer.com.br/)) | **Parcial** (pixel do Facebook) ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020684-como-configurar-pixel-de-conversao-do-facebook)) | **Parcial** (campos de pixel, Google Analytics e Google Ads no código) | **Parcial.** Prévia do link com nome e foto da loja ([landing](https://mesae.app)) | **Sim.** Tags, Pixel, GA, GTM, Google Ads, link automático no perfil de empresa do Google e catálogo Facebook/Instagram ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/canais-de-venda)) | NE |

#### Bloco 2. Pedido, pagamento e atendimento

| Linha | Consumer | Saipos | Instadelivery | Mesaê | Delivery Direto | Zesto |
|---|---|---|---|---|---|---|
| Pedido que chega no WhatsApp | **Sim (versão grátis).** "receba pedidos pelo WhatsApp"; nos planos pagos o pedido cai no PDV ([ajuda](https://ajuda.programaconsumer.com.br/como-publicar-seu-cardapio-online-e-receber-pedidos-pela-internet/)) | **Parcial.** O pedido vai ao sistema; o WhatsApp entra pelo Saipos Bot ([bot](https://saipos.com/sistema/saipos-bot)) | **Sim** ("Integração com o WhatsApp") ([App Store](https://apps.apple.com/br/app/id1530286341)) | **Sim (Essencial).** "No Essencial, chega pronto no seu WhatsApp". No Pro entra no painel e também pode ir pelo WhatsApp ([landing](https://mesae.app); [loja](https://mesae.app/assets/Storefront-CNlwY1N8.js)) | **Sim.** Link especial "Pedidos por WhatsApp Business" ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/pedidos)) | **Sim**, pela IA no WhatsApp ([Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)) |
| Robô/IA que atende no WhatsApp | **Sim.** Bot de menus "grátis até 30 pedidos/mês" e versão com ChatGPT, cuja API o lojista paga à OpenAI. O "Bot WhatsApp avançado" só vem no Completo ([home](https://consumer.com.br/); [ajuda](https://ajuda.programaconsumer.com.br/quanto-custa-para-utilizar-a-api-do-chatgpt/); [tabela](https://loja.consumer.com.br/)) | **Sim (pago à parte).** Saipos Bot com IA que entende texto e áudio, sem menu engessado ([bot](https://saipos.com/sistema/saipos-bot)) | **Parcial.** "Robô de atendimento" e rota de chatbot existem no painel, sem descrição pública ([código](https://instadelivery.com.br/)) | **Não** | **Sim.** API oficial do WhatsApp, R$ 99,90 no Profissional, incluso no VIP ([planos](https://site.deliverydireto.com.br/planos); [robô](https://site.deliverydireto.com.br/robo-whatsapp)) | **Sim (função central).** Mostra o cardápio, responde, registra pedidos e passa para humano ([Mobile Time](https://www.mobiletime.com.br/noticias/14/10/2026/99-lanca-zesto-gestao/)) |
| Aviso automático de status no WhatsApp | **Sim** (bot e push) ([home](https://consumer.com.br/); [push](https://ajuda.programaconsumer.com.br/como-realizar-o-envio-de-push-notification-no-consumer-e-menudino/)) | **Sim, só com o Saipos Bot.** As mensagens "não podem ser personalizadas" ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020715-mensagens-de-acompanhamento-do-status-do-pedido-enviadas-pelo-saipos-bot)) | **Sim** ("envio automático de atualização de status") ([BaresSP 2023](https://www.baressp.com.br/fornecedores/fornecedores/instadelivery)) | **Parcial, manual.** Mensagens prontas ("Recebemos seu pedido…", "saiu para entrega…") com botão "Enviar no WhatsApp" ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)) | **Sim com o robô** ([vendas](https://site.deliverydireto.com.br/vendas-e-marketing)). **Sem robô é manual**, por botão com modelo editável ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/article/240018/notificar-clientes-sobre-o-status-de-seus-pedidos-diretamente-pe)) | **Parcial** (link de rastreio no WhatsApp, segundo imagem do site) |
| Pagamento online (Pix automático, cartão) | **Sim (MenuDino Completo).** "Consumer Pay" com Pix automático desde a v16.3 (2026); o cartão pode ser bloqueado no 1º pedido ([tabela](https://loja.consumer.com.br/); [ajuda](https://ajuda.programaconsumer.com.br/como-ativar-o-consumer-pay-para-pix-automatico-no-consumer-pdv-e-no-menudino/)) | **Sim, obrigatório pelo iFood Pago.** Pix e crédito (sem débito), taxas do iFood Pago e taxa de conveniência paga pelo cliente ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020697-como-receber-pagamentos-online-em-seu-site-delivery-saipos-com-o-ifood-pago)) | **Sim, opcional.** "Pagamento online (opcional, taxa 2.99%)" via Asaas; Pix automático ([código](https://instadelivery.com.br/)) | **Não.** "Direto com você… por Pix, dinheiro ou cartão"; o painel só "marca como pago" ([landing](https://mesae.app)) | **Sim, nos 2 planos.** Vindi, crédito (parcelado) e Pix ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/pagamentos)) | **Anunciada.** "vai processar o pagamento", segundo diretor da 99 ([Diario de PE](https://www.diariodepernambuco.com.br/tecnologia/2026/10/11726848-99-lanca-plataforma-de-ia-visando-pequenos-e-medios-empreendedores-do-ramo-alimenticio.html)) |
| NFC-e | **Sim, em todos os planos pagos.** NFC-e, SAT, MFE e NF-e ilimitados ([planos](https://loja.consumer.com.br/)) | **Sim.** NFC-e A1 e XML enviado ao contador ([planos](https://saipos.com/planos-e-precos)) | **Parcial.** Por parceiro, com custo adicional de R$ 19,99 ([código](https://instadelivery.com.br/)) | NE | **Não direto.** Só pela integração com PDV (Saipos, Colibri, TOTVS Chef) ([planos](https://site.deliverydireto.com.br/planos)) | **Anunciada** ("Emissão de NFC-e"), só em conteúdo patrocinado ([Startups](https://startups.com.br/branded-content/parte-do-ecossistema-99-zesto-busca-profissionalizar-a-gestao-dos-restaurantes-brasileiros/)) |
| Integração com iFood e outros apps | **Sim.** iFood ("1º lugar", mais de 25 mil integrações), 99Food e Keeta ([home](https://consumer.com.br/)) | **Sim.** Super Integradora iFood, 99Food, Keeta, Rappi, Aiqfome e muitas outras ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020882-com-quais-plataformas-a-saipos-possui-integracao)) | **Sim** (iFood) ([código](https://instadelivery.com.br/); [BaresSP](https://www.baressp.com.br/fornecedores/fornecedores/instadelivery)) | **Não.** É um "canal direto"; "Continue nos apps se quiser" ([landing](https://mesae.app)) | **Não, para pedidos de marketplace.** Só a logística "Entrega fácil iFood" (R$ 49,90) e PDVs ([planos](https://site.deliverydireto.com.br/planos)) | **Sim.** iFood e 99Food; outros apps sem data ([Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)) |
| Impressão automática (térmica) | **Sim** (várias impressoras na produção) ([home](https://consumer.com.br/)) | **Sim** (impressão automática de pedidos importados) ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020476-como-configurar-a-impressao-automatica-dos-pedidos-importados)) | **Sim.** Automática e "segmentada por tipo de pedido e item" ([App Store](https://apps.apple.com/br/app/id1530286341); [BaresSP](https://www.baressp.com.br/fornecedores/fornecedores/instadelivery)) | **Parcial (Pro).** Comanda impressa pelo navegador em papel de 80 ou 58 mm ou A4, configurado por aparelho; "A comanda sai impressa na hora de preparar" ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)) | **Sim**, automática e com número de vias ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/configuracoes-avancadas)) | **Parcial** (FAQ "Como configurar a impressora") ([site](https://www.zesto.com.br/pt-BR/home)) |
| Tela da cozinha (KDS) / modo TV | **Sim.** "Monitor de Preparo", no pacote Consumer Mobile ([planos](https://loja.consumer.com.br/)) | **Sim.** KDS, já na versão "KDS 2.0" ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/18493232-kds-2-0)) | **Sim** ("KDS - Tela cozinha", rota do painel) ([código](https://instadelivery.com.br/)) | **Sim (Pro).** "Fila da cozinha" com tempos de atenção e atraso e sino ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)) | **Sim (Profissional)** ([planos](https://site.deliverydireto.com.br/planos)) | **NE** ("o pedido cai direto na cozinha") |

#### Bloco 3. Gestão

| Linha | Consumer | Saipos | Instadelivery | Mesaê | Delivery Direto | Zesto |
|---|---|---|---|---|---|---|
| Painel de pedidos ao vivo | **Sim.** PDV com fila de pedidos; funciona offline ([home](https://consumer.com.br/)) | **Sim** (kanban) ([franquias](https://saipos.com/segmentos/sistema-para-franquias)) | **Sim.** Gestor Web, Android e iOS, com alarme ([código](https://instadelivery.com.br/)) | **Sim (Pro).** Etapas novo, em preparo, pronto e em entrega; aviso do navegador quando o painel está em segundo plano ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)). **Essencial: não** (só histórico). | **Sim**, com notificação de novo pedido ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/pedidos)) | **Sim.** Painel único para salão, WhatsApp, Instagram e marketplaces ([Mobile Time](https://www.mobiletime.com.br/noticias/14/10/2026/99-lanca-zesto-gestao/)) |
| Relatórios | **Sim.** Curva ABC, ticket médio e "Connect", com relatórios online no celular ([home](https://consumer.com.br/); [planos](https://loja.consumer.com.br/)) | **Sim.** Mais de 20 tipos: cupons, itens, tempo no KDS, área de entrega, por garçom ([planos](https://saipos.com/planos-e-precos)) | **Sim.** Formas de pagamento, recorrência, visitantes, tempo de preparo e entrega, taxa por bairro ([código](https://instadelivery.com.br/)) | **Sim (Pro).** Faturamento, ticket médio, vendas por dia, por forma de pagamento e por canal, mais vendidos ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)) | **Sim.** Estatísticas (Profissional); mapa de calor e funil (VIP) ([planos](https://site.deliverydireto.com.br/planos)) | **Sim.** Relatórios mais o assistente "Zeca" ([Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)) |
| Cadastro de clientes/CRM | **Sim.** Unificação de clientes (10/09/2026) ([notas](https://atualizacoes.consumer.com.br/)) | **Sim.** Saipos CRM com RFV (campeões, leais, em risco, inativos) ([CRM](https://saipos.com/sistema/saipos-crm)) | **Sim** ("Cadastro de clientes") | **NE** (há item "Clientes" no código, sem descrição) | **Sim (VIP: CRM completo)** ([planos](https://site.deliverydireto.com.br/planos)) | **Parcial.** Agrupa clientes por hábito, mas os dados de iFood e 99Food não entram no cadastro ([Mobile Time](https://www.mobiletime.com.br/noticias/14/10/2026/99-lanca-zesto-gestao/); [Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)) |
| Campanhas e marketing | **Sim (Alta Performance).** "Disparador WhatsApp" para reativar sumidos, pedir avaliação no Google e recuperar quem não fechou o pedido. Também push no app próprio ([planos](https://loja.consumer.com.br/)) | **Sim.** Campanhas de WhatsApp do CRM: aniversário, reativação, boas-vindas ([CRM](https://saipos.com/sistema/saipos-crm)) | **Sim.** Disparos no WhatsApp, "Automação Instagram", exemplos de artes ([código](https://instadelivery.com.br/)) | **Parcial.** Gera o texto do "cardápio de hoje" para enviar no WhatsApp ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)). Sem disparo em massa. | **Sim (VIP).** Push, SMS, e-mail, WhatsApp para a base, recuperação de carrinho, agendamento de posts, gerador de artes ([vendas](https://site.deliverydireto.com.br/vendas-e-marketing); [planos](https://site.deliverydireto.com.br/planos)) | **Sim.** Zeca cria campanha de desconto para inativos; ofertas em grupos de WhatsApp ([Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/); [site](https://www.zesto.com.br/pt-BR/home)) |
| Estoque | **Sim**, com ficha técnica ([home](https://consumer.com.br/)) | **Sim.** Ficha técnica, alerta de mínimo, "Estoque com IA e Chatbot" ([planos](https://saipos.com/planos-e-precos)) | **Sim** (estoque de itens e complementos) ([código](https://instadelivery.com.br/)) | **Não** | **Sim, simples e em todos os planos.** Baixa automática por item ([ajuda, 16/01/2024](https://deliverydireto.movidesk.com/kb/pt-br/article/445810/gerenciador-de-estoque)) | NE |
| Financeiro/caixa | **Sim** (caixa, financeiro, fiado) ([home](https://consumer.com.br/)) | **Sim.** Contas, várias frentes de caixa, DRE, CMV ([planos](https://saipos.com/planos-e-precos)) | **Sim.** Controle de caixa, contas a pagar e receber, fornecedores ([código](https://instadelivery.com.br/)) | **Sim (Pro).** Fechamento de caixa por período, Pix, dinheiro e cartão separados ([landing](https://mesae.app)) | **Não** (integra com sistemas de caixa) | **Parcial** ("relatórios de receita") ([Startups](https://startups.com.br/branded-content/parte-do-ecossistema-99-zesto-busca-profissionalizar-a-gestao-dos-restaurantes-brasileiros/)) |
| PDV/balcão | **Sim** (Consumer PDV) | **Sim** | **Sim** ("PDV para lançamento de pedidos") ([código](https://instadelivery.com.br/)) | **Sim (Pro).** Lança pedidos de WhatsApp, telefone e balcão ([landing](https://mesae.app)) | **Parcial** (pedido manual no painel) ([ajuda](https://deliverydireto.movidesk.com/kb)) | **Parcial** (pedidos do salão no painel) |
| Perfis de equipe | **Sim** ([ajuda](https://ajuda.programaconsumer.com.br/para-que-serve-cada-permissao-de-usuario-do-consumer/)) | **Sim** ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020448-entendendo-as-permissoes-de-um-usuario-no-sistema)) | NE | **Sim, nos 2 planos.** "Equipe com acessos por módulo", ajustado módulo a módulo ([landing](https://mesae.app); [equipe](https://mesae.app/assets/TeamPage-yXewhssS.js)) | NE | NE |

#### Bloco 4. Entrega

| Linha | Consumer | Saipos | Instadelivery | Mesaê | Delivery Direto | Zesto |
|---|---|---|---|---|---|---|
| Gestão de entregadores | **Sim.** Vínculo automático do entregador ao pedido (v15.0.0.3) ([notas](https://atualizacoes.consumer.com.br/)) | **Sim.** Fila de entregadores, check-in ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020828-como-configurar-e-usar-a-fila-de-entregadores)) | **Sim** ("Cadastro de motoboys") ([App Store](https://apps.apple.com/br/app/id1530286341)) | **Parcial (Pro, em teste).** Entregador entra na equipe com a função "Entregador"; o painel tem "Passar a entrega" ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)) | **Sim.** R$ 19,90 no Profissional, incluso no VIP ([planos](https://site.deliverydireto.com.br/planos)) | NE (só logística da 99) |
| App do entregador | **Sim.** App Consumer Entregador (Android/iOS), mas exige MenuDino Profissional ou Completo e chave da API Google ([ajuda](https://ajuda.programaconsumer.com.br/como-funciona-o-app-do-entregador-do-programa-consumer/)) | **Sim.** Saipos Entregador, com rotas no app, rotas mescladas e histórico de 30 dias ([entregador](https://saipos.com/sistema/saipos-entregador)) | NE | **Parcial (web, "em fase de testes").** Mostra entregas, "Abrir localização do cliente" (link que a loja colou), "Avisar que cheguei" pelo WhatsApp, motivos de problema e "Entregues hoje" ([entregador](https://mesae.app/assets/CourierArea-HFsyEI8V.js)) | **Sim**, app de entregas para frota própria ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/article/423245/entrega-rastreavel)) | NE |
| Rastreio ao vivo (loja e cliente) | **Sim.** Mapa na loja; o cliente também rastreia ([ajuda](https://ajuda.programaconsumer.com.br/como-funciona-o-app-do-entregador-do-programa-consumer/); [home](https://consumer.com.br/)) | **Sim, com condições.** Loja atualiza a cada 2 min; o cliente recebe link (a cada 1 min) só com Bot e Roteirização, e não em pedidos do iFood ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020821-rastreamento-e-acompanhamento-de-entregas)) | NE | **Não encontrado** (sem GPS ao vivo no código) | **Sim**, para clientes em tempo real, só frota própria ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/article/423245/entrega-rastreavel)) | **Parcial** (link de rastreio da 99Entrega) |
| Roteirização | **Sim.** "Smart Delivery" agrupa por proximidade; roteirização local grátis ou Google Directions com custo ([ajuda](https://ajuda.programaconsumer.com.br/smart-delivery-rotas-otimizadas/)) | **Sim.** Plano grátis de 100 pedidos roteirizados/mês; depois 1.000, 2.000 ou ilimitado ([roteirização](https://saipos.com/sistema/roteirizacao-de-entregas)) | NE | Não | NE | NE |
| Acerto por entrega | NE | **Sim.** "acerto de motoboys e garçons"; método de repasse das taxas ([planos](https://saipos.com/planos-e-precos); [ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020833-como-configurar-o-metodo-de-repasse-das-taxas-aos-entregadores)) | **Parcial** (relatório "Taxas por motoboy") ([código](https://instadelivery.com.br/)) | NE (só contagem "Entregues hoje") | NE | NE |
| Logística terceirizada | **Sim.** iFood Sob Demanda, Logical, Pick n Go, Foody ([ajuda](https://ajuda.programaconsumer.com.br/category/26-servicos-logisticos/)) | **Sim.** Entrega Fácil iFood, Muve, Mottu, Foody, Pick n Go e outras ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020882-com-quais-plataformas-a-saipos-possui-integracao)) | **Sim.** 99entregas, Uber (até 5 km) e iFood Entrega ([código](https://instadelivery.com.br/)) | Não | **Sim.** Uber Direct e Entrega Fácil iFood, além de Mottu, Pick n Go, Foody e outras ([vendas](https://site.deliverydireto.com.br/vendas-e-marketing); [ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/modulos-e-integracoes)) | **Sim.** 99Entrega e outras empresas ([site](https://www.zesto.com.br/pt-BR/home)); Lalamove só em conteúdo patrocinado ([Startups](https://startups.com.br/branded-content/parte-do-ecossistema-99-zesto-busca-profissionalizar-a-gestao-dos-restaurantes-brasileiros/)) |

#### Bloco 5. Salão

| Linha | Consumer | Saipos | Instadelivery | Mesaê | Delivery Direto | Zesto |
|---|---|---|---|---|---|---|
| QR na mesa | **Sim (Consumer Mobile).** Pedido pelo QR com botões "Pedir" e "Fechar Conta" ([planos](https://loja.consumer.com.br/); [ajuda](https://ajuda.programaconsumer.com.br/como-instalar-e-configurar-o-cardapio-digital-na-mesa/)) | **Sim**, sem custo adicional. "Standard" só mostra o cardápio; "Premium" permite pedir sem garçom ([cardápio](https://saipos.com/cardapio-digital)) | **Sim.** O cliente vê a conta, chama o garçom e pede o fechamento ([código](https://instadelivery.com.br/); [BaresSP](https://www.baressp.com.br/fornecedores/fornecedores/instadelivery)) | **Não encontrado** (só o garçom lança) | **Sim.** Serviço de mesa com QR Codes ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/pedidos)) | NE |
| Tablet na mesa | **Parcial** (comanda em celular, tablet e maquininha, operada pelo garçom) ([home](https://consumer.com.br/)) | **Parcial**, por parceiros de tablet de mesa (ex.: VocêQPad) ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020882-com-quais-plataformas-a-saipos-possui-integracao)) | NE | NE | NE | NE |
| App/página do garçom | **Sim (Profissional).** Comanda Mobile e app em SmartPOS (Stone, Cielo, Mercado Pago, Getnet, PagSeguro, iFood) ([planos](https://loja.consumer.com.br/); [ajuda](https://ajuda.programaconsumer.com.br/como-utilizar-o-consumer-comanda-na-smartpos-do-mercado-pago/)) | **Sim.** App Garçom no celular, tablet ou SmartPOS, sem custo adicional ([comanda](https://saipos.com/sistema/comanda-digital)) | **Parcial** ("comanda digital", "Gestão de mesas") ([código](https://instadelivery.com.br/)) | **Sim (Pro).** "Área do garçom no celular, com acesso individual"; rodadas vão para a fila da cozinha ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js); [garçom](https://mesae.app/assets/WaiterArea-CP6os__o.js)) | NE | NE |
| Comanda e conta da mesa | **Sim.** Várias comandas por mesa (22/07/2026) ([notas](https://atualizacoes.consumer.com.br/)) | **Sim.** Mais de uma comanda por mesa ([comanda](https://saipos.com/sistema/comanda-digital)) | **Sim** ("Mesas/Comandas") | **Sim (Pro).** Mapa de mesas; "Conta da mesa somada sozinha"; histórico por mesa ([landing](https://mesae.app)) | NE | NE |
| Dividir conta | **Sim** ([ajuda](https://ajuda.programaconsumer.com.br/como-fazer-a-divisao-da-conta-entre-varios-clientes-na-mesa/)) | **Sim** ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020560-como-dividir-o-pagamento-de-uma-venda-de-salao)) | NE | **Sim (Pro).** "Dividir pagamento" entre várias formas ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)) | NE | NE |
| Taxa de serviço | **Parcial.** "Taxas e Descontos na Comanda Mobile" (04/11/2026) ([notas](https://atualizacoes.consumer.com.br/)) | **Sim**, com turnos, rateio e acerto com garçons ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020440-como-cadastrar-turnos-e-taxas-de-servico)) | **Parcial** (relatório "Taxa de serviços Garçons/Atendentes") | NE | NE | NE |
| Rodízio | NE | **Parcial** (só "Controle de estoque para buffets e rodízios") ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020621-controle-de-estoque-para-buffets-e-rodizios)) | NE | NE | NE | NE |
| Totem | **Sim (Alta Performance)**, com Pix incluso; cupons no totem desde 25/11/2026 ([planos](https://loja.consumer.com.br/); [notas](https://atualizacoes.consumer.com.br/)) | **Sim** (Totem Saipos) ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020516-totem-de-autoatendimento-saipos-o-que-e-beneficios-e-como-contratar)) | NE | Não | NE | NE |

#### Bloco 6. Redes

| Linha | Consumer | Saipos | Instadelivery | Mesaê | Delivery Direto | Zesto |
|---|---|---|---|---|---|---|
| Várias lojas, painel central, cardápio central, relatórios consolidados | **Parcial/NE.** "PDV em rede" quer dizer vários computadores na mesma loja ([planos](https://loja.consumer.com.br/)). Há página de segmento "Franquias e Redes" e depoimento "em todas as nossas lojas e franquias" ([home](https://consumer.com.br/)), mas não achei painel central documentado. | **Sim.** Dashboard multilojas com comparativo entre lojas ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020632-dashboard-acompanhamento-de-vendas-multilojas)). Atualiza preços na rede inteira ([franquias](https://saipos.com/segmentos/sistema-para-franquias)). Multi CNPJ numa conta só ([multi CNPJ](https://saipos.com/sistema/multi-cnpj)). | NE | **NE.** Uma conta por restaurante. O "operador da plataforma" é o back-office da própria Mesaê. | **Sim, pago à parte.** Painel multilojas por R$ 199,90/mês ([planos](https://site.deliverydireto.com.br/planos)). Copia categorias, estilo e produtos entre unidades, personaliza a página da rede e redireciona o cliente para a unidade com menos pedidos ([ajuda](https://deliverydireto.movidesk.com/kb/pt-br/category/rede-de-lojas)). | **Não é o foco.** "Redes maiores não são o alvo inicial" ([Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)) |

#### Bloco 7. Serviço

| Linha | Consumer | Saipos | Instadelivery | Mesaê | Delivery Direto | Zesto |
|---|---|---|---|---|---|---|
| Quem monta o cardápio e em quanto tempo | A equipe cadastra o cardápio como serviço contratado. Na oferta de Natal (anual, até 31/12) o cadastro vem grátis. Migração em 24–48 h e "operando em até 48h" ([planos](https://loja.consumer.com.br/); [home](https://consumer.com.br/)) | Site criado "pelos nossos colaboradores" ([site delivery](https://saipos.com/site-delivery)). O suporte implanta o site "imediatamente" ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020698-site-delivery-na-saipos)). Implantação do sistema em 4 dias úteis ([nota de preços c_gestao_pdv, fonte saipos.com/planos](https://www.saipos.com/planos)) | O próprio lojista se cadastra ("Ative agora seu plano gratuito") ([código](https://instadelivery.com.br/)) | "A equipe Mesaê cadastra o restaurante, a logo e o primeiro acesso. Você entra e ajusta o cardápio" ([landing](https://mesae.app)). Prazo não informado. | A equipe cria o site e o lojista cadastra os itens com acompanhamento ([home](https://site.deliverydireto.com.br/)). O robô fica pronto em "< 24h" ([robô](https://site.deliverydireto.com.br/robo-whatsapp)) | Acompanhamento até o primeiro pedido, online ou presencial ([Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)) |
| Canais e horário do suporte | Telefone, WhatsApp, e-mail, chat e acesso remoto. WhatsApp de segunda a sexta, 9h–21h, com plantão emergencial no fim de semana. A página fala em "domingo a domingo" ([home](https://consumer.com.br/)) | Chat e WhatsApp ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020698-site-delivery-na-saipos)); "Suporte 100% humanizado: conte conosco todos os dias" ([pizzaria](https://saipos.com/sistema/pizzaria)) | WhatsApp ([código](https://instadelivery.com.br/)) | Pelo WhatsApp comercial. Horário: NE ([landing](https://mesae.app)) | Segunda a sexta, 9h–21h; sábados, domingos e feriados, 11h–21h. Chat e e-mail no Profissional; WhatsApp e atendimento personalizado no VIP ([planos](https://site.deliverydireto.com.br/planos); [código do site](https://site.deliverydireto.com.br/assets/index-y6kzW-DB.js)) | Humano, 24 h, 7 dias; consultor dedicado pelo WhatsApp ([Startups](https://startups.com.br/branded-content/parte-do-ecossistema-99-zesto-busca-profissionalizar-a-gestao-dos-restaurantes-brasileiros/); [site](https://www.zesto.com.br/pt-BR/home)) |
| Treinamento | Grátis, ao vivo, em vídeo e "treinamentos diários" ([home](https://consumer.com.br/)) | NE | NE | NE ("implantação acompanhada") | "acompanhamento e treinamento do nosso time" ([código do site](https://site.deliverydireto.com.br/assets/index-y6kzW-DB.js)) | "Treinamento da equipe" ([site](https://www.zesto.com.br/pt-BR/home)) |
| Teste grátis | Plano grátis que não expira (até 200 pedidos/mês no PDV). "Teste por 7 dias a versão completa… ou garantia de devolução 100% em até 7 dias" ([home](https://consumer.com.br/)) | Não; só demonstração ([planos](https://saipos.com/planos-e-precos)) | Grátis enquanto faturar menos de R$ 2 mil/mês ([código](https://instadelivery.com.br/)) | Não mencionado; há loja de exemplo ([demo](https://demo.mesae.app)) | Não; demonstração com especialista ([planos](https://site.deliverydireto.com.br/planos)) | **Sim**, segundo o site ("Aproveite seu teste grátis"; "ganhe {{day_amount}} dias de teste grátis") ([código do site](https://img0.didiglobal.com/static/soda_static/c/food-saas-cfe-homepage/app-20c9309b307714ab.js)) |
| Contrato | Mensal "sem compromisso anual" ou anual ([planos](https://loja.consumer.com.br/)) | Mensal ou anual ([planos](https://saipos.com/planos-e-precos)) | Sem multa nem contrato longo ([BaresSP 2023](https://www.baressp.com.br/fornecedores/fornecedores/instadelivery)) | Mensal, semestral ou anual (os longos pagos à vista ou em até 12x). Trocar de plano exige falar com a equipe ([painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)) | NE | Mensal, semestral ou anual ([Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)) |

#### Porte declarado (contexto)
- **Consumer:** "30 mil restaurantes" e "+3 milhões de pedidos/mês" — [Consumer](https://consumer.com.br/)
- **Saipos:** os números da própria Saipos não batem. A página de planos diz "mais de 11 mil restaurantes" e "quase 500 mil pedidos por dia" ([planos](https://saipos.com/planos-e-precos)); as páginas de cardápio e comanda dizem "mais de 25 mil restaurantes" ([cardápio](https://saipos.com/cardapio-digital)).
- **Instadelivery:** o código traz "Mais de 5.000 negócios" e também "mais de 8 mil clientes em todo o Brasil" — [código](https://instadelivery.com.br/). Opera também em Portugal, com preços em euro no mesmo código.
- **Delivery Direto:** "Mais de 5.000 restaurantes"; empresa da LWSA, criada pelos fundadores do Guia Kekanto — [DD](https://site.deliverydireto.com.br/)
- **Zesto:** "mais de 1 mil restaurantes" em outubro, que o O Povo descreve como "formato de teste" ([Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/); [O Povo](https://mais.opovo.com.br/jornal/economia/2026/10/16/99-lanca-zesto-plataforma-de-gestao-para-restaurantes-com-dados-e-ia.html)). Em 06/12/2026 o site diz "2.500+ restaurantes usam a Zesto no dia a dia" ([código do site](https://img0.didiglobal.com/static/soda_static/c/food-saas-cfe-homepage/app-20c9309b307714ab.js)).

### Inferences (onde o Forni está)
- **Onde o Forni ganha do grupo:**
  - Templates (20) e personalização visual: ninguém do grupo oferece escolha de tema. Consumer, Saipos, DD e Mesaê só deixam trocar logo, capa, cor e banner, e a Mesaê ainda mantém a marca da plataforma visível.
  - App do entregador com mapa ao vivo num preço de entrada. No grupo isso só existe em plano médio ou alto: Consumer exige MenuDino Profissional ou Completo; Saipos cobra roteirização acima de 100 pedidos/mês; DD cobra R$ 19,90 ou exige o VIP. A Mesaê tem só uma área web em teste, sem GPS.
  - Painel de grupo: no grupo B só Saipos e DD têm (DD a R$ 199,90/mês à parte).
  - Rodízio: ninguém do grupo tem como módulo.
  - Tablet na mesa: só por parceiros (Saipos) ou na mão do garçom (Consumer).
- **Onde o Forni perde:**
  - Robô de WhatsApp (Consumer, Saipos, DD, Zesto e, sem detalhes, Instadelivery).
  - Pagamento online (todos, menos a Mesaê).
  - NFC-e (Consumer, Saipos e Instadelivery por parceiro).
  - Integração com iFood (Consumer, Saipos, Instadelivery, Zesto).
  - Estoque (todos, menos a Mesaê).
  - Cupons e fidelidade: todos têm, menos a Mesaê. Pela descrição dada, também não estão entre as funções do Forni.
- **Frente à Mesaê**, que tem a mesma proposta: o Forni cobre mais linhas do roteiro (templates, entregador com mapa, painel de grupo, QR/tablet na mesa, rodízio e, possivelmente, conta do cliente). A Mesaê tem financeiro/caixa com fechamento por período, divisão de pagamento na mesa e perfis por módulo, que convém conferir no Forni.
- **A ameaça de preço e de marca é o Zesto.** Embora ainda pouco documentado, pode empurrar o mercado para "IA no WhatsApp + logística + gestão" como pacote mínimo, com a força de distribuição da 99.

### Gaps
- **Mesaê:**
  - Não achei documentação pública, imprensa nem página de ajuda. Tudo vem da landing e do código do site.
  - O código não confirma pedido mínimo, cupons, agendamento, NFC-e nem conta do cliente.
  - O item "Clientes" do menu não tem descrição.
- **Instadelivery:**
  - O site atual só existe como aplicação.
  - Pizza com vários sabores, app do entregador, rastreio e robô aparecem só como indícios no código, sem documentação.
  - A fonte descritiva mais completa (BaresSP) é de 2023.
  - Não achei central de ajuda pública.
- **Consumer:** taxa de entrega por km e painel central de várias lojas não encontrados.
- **Saipos:**
  - Domínio próprio e app próprio da loja não encontrados.
  - A regra de preço do meio a meio (proporcional ou mais caro) não foi lida.
- **Delivery Direto:**
  - Não achei garçom, comanda nem divisão de conta. O salão parece limitado a pedido de mesa por QR.
  - Também não achei roteirização.
- **Zesto:**
  - Telas e site próprio não confirmados.
  - O domínio `zesto.menu` aparece no código do site como domínio oficial, mas redireciona para a home. Não confirmei se é o domínio dos cardápios das lojas.

---

## 2. Qual é a função-estrela de cada um e o que lançaram em 2025–2026?

### Takeaway
- **Consumer:** PDV completo e barato, com a melhor integração iFood e plano grátis. Em 2025–2026 reformou o MenuDino e lançou Pix automático próprio, totem, Smart Delivery integrado e SmartPOS.
- **Saipos:** gestão completa com mais de 50 integrações. Em 2025–2026 empurrou a camada de dados e IA: CRM, KDS 2.0, DRE/CMV e estoque com IA.
- **Delivery Direto:** robô de WhatsApp oficial com recuperador de pedidos, mais app próprio no VIP.
- **Instadelivery:** "grátis até R$ 2 mil/mês", com quase tudo liberado.
- **Mesaê:** simplicidade, com pedido pronto no WhatsApp e upgrade para painel, mesas e caixa.
- **Zesto:** IA no WhatsApp, assistente Zeca e 99Entrega. Lançado em 14/10/2026.

### Cited Findings

**Consumer**
- Função-estrela declarada: "1º Lugar no iFood"; "mais de 25 mil integrações"; "PDV, delivery, iFood, estoque e financeiro em uma única plataforma"; plano grátis "até 200 pedidos mensais e ela não expira" — [Consumer](https://consumer.com.br/); [planos](https://loja.consumer.com.br/)
- Lançamentos do MenuDino com data — [notas MenuDino](https://atualizacoes.consumer.com.br/):
  - Novo layout: 29/05/2025
  - "Pedir de novo": 04/08/2025
  - Modo dark e detecção automática da localização: 22/10/2025
  - Aniversário e CPF/CNPJ no cadastro: 12/11/2025
  - Itens em destaque e cashback/pontos nas fotos: 01/12/2025
  - Entrega grátis acima de um valor mínimo: 17/12/2025
- Lançamentos do PDV em 2026 — [notas PDV](https://atualizacoes.consumer.com.br/):
  - Consumer 16: 11/06/2026
  - Várias comandas por mesa e promoções no totem: 22/07/2026
  - Bloqueio de cartão no 1º pedido do MenuDino: 06/08/2026
  - Pix ConsumerPay e caixa pelo Consumer Mobile: 10/08/2026
  - Unificação de clientes: 10/09/2026
  - SmartDelivery integrado ao Mapa do Delivery, mais taxas e descontos na Comanda Mobile: 04/11/2026
  - Cupons e novo visual no totem: 25/11/2026
- Também em 2025–2026 — [Consumer](https://consumer.com.br/); [ajuda, API oficial](https://ajuda.programaconsumer.com.br/como-utilizar-api-oficial-do-whatsapp-meta-com-o-disparador-inteligente/); [ajuda, SmartPOS](https://ajuda.programaconsumer.com.br/como-utilizar-o-consumer-comanda-na-smartpos-do-mercado-pago/):
  - Disparador Inteligente ("Novidade!"), com API oficial da Meta (artigo de 09/03/2026)
  - Totem ("SUPER Novo!")
  - Consumer Cloud ("Seu restaurante inteiro no celular e na maquininha. Sem computador")
  - Comanda em SmartPOS: Mercado Pago, Getnet, Stone, PagSeguro e iFood (artigos de out–nov/2026)
  - Integrações com 99Food e Keeta

**Saipos**
- Função-estrela: "mais de 70 recursos" e "sistema que mais integra com outras plataformas" (mais de 50 em uma página, mais de 100 em outra); "Super Integradora iFood certificada" — [planos](https://saipos.com/planos-e-precos); [pizzaria](https://saipos.com/sistema/pizzaria)
- Recursos recentes, sem data de lançamento nas páginas:
  - "KDS 2.0" ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/18493232-kds-2-0))
  - "Novo DRE" ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17718133-novo-dre))
  - "Pedido pronto: sincronizar preparo e entrega" ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17357952-pedido-pronto-na-saipos-como-sincronizar-o-preparo-e-a-entrega))
  - Saipos CRM com RFV ([CRM](https://saipos.com/sistema/saipos-crm))
  - "Estoque com IA e Chatbot" e "CMV Real" ([menu de soluções](https://saipos.com/planos-e-precos))
  - Comparador de apps de delivery
  - Cashback no App Garçom ([ajuda](https://intercom.help/meajuda-saipos/pt-BR/articles/17020802-como-funciona-o-cashback-no-site-delivery))
  - Multi CNPJ ([multi CNPJ](https://saipos.com/sistema/multi-cnpj))
- A ajuda da Saipos mostra "Atualizado… 5 de novembro de 2026" em muitos artigos, o que parece migração em massa da base (para o Intercom), não data de lançamento — [exemplo](https://intercom.help/meajuda-saipos/pt-BR/articles/17020511-cadastro-de-pizzas-no-cardapio)

**Delivery Direto**
- Função-estrela: "Seu delivery 100% automatizado e livre de comissões". "Robô de WhatsApp oficial" pela API do WhatsApp Business, "sem risco de bloqueio", com "Recuperador de Pedidos" para carrinho abandonado — [home](https://site.deliverydireto.com.br/); [robô](https://site.deliverydireto.com.br/robo-whatsapp)
- Recursos com data na ajuda:
  - "Entrega rastreável" para frota própria (artigo criado em 26/09/2023, atualizado em 24/01/2024) — [ajuda](https://deliverydireto.movidesk.com/kb/pt-br/article/423245/entrega-rastreavel)
  - "Gerenciador de estoque" (16/01/2024) — [ajuda](https://deliverydireto.movidesk.com/kb/pt-br/article/445810/gerenciador-de-estoque)
  - Não achei lançamento datado de 2025–2026. O site de 2026 foi refeito em torno de automação e módulos com preço fixo.

**Instadelivery**
- Função-estrela: "Gratuito se faturar menos de R$2.000/mês" e "Sem taxa por pedido ou comissões" — [código](https://instadelivery.com.br/)
- Integrações de logística que aparecem no código: 99entregas, Uber (máximo de 5 km) e iFood Entrega — [código](https://instadelivery.com.br/)
- Última versão do app do lojista: 1.3.420, de "10 de nov." (o ano não aparece), com notas genéricas — [App Store](https://apps.apple.com/br/app/id1530286341)
- Não achei lançamentos datados de 2025–2026.

**Mesaê**
- Função-estrela: "Cardápio online com a sua marca e o pedido direto no seu WhatsApp", com mensalidade fixa e sem comissão. Upgrade para o Pro: "a cozinha, o salão e o caixa também" — [landing](https://mesae.app)
- Novidade visível: a "Área do entregador", marcada "Em fase de testes: funciona, e ainda estamos melhorando" — [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js); [entregador](https://mesae.app/assets/CourierArea-HFsyEI8V.js)

**Zesto**
- Lançado em 14/10/2026, no 99Tech Summit (Rio) — [Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)

### Inferences
- **Movimentos de 2025–2026 no grupo:**
  - Pix automático próprio (Consumer Pay) ou de parceiro (iFood Pago na Saipos, Asaas na Instadelivery).
  - IA aplicada a WhatsApp, estoque e dados (Saipos, Zesto, Consumer).
  - Logística sob demanda integrada (todos menos a Mesaê).
- O Consumer lança melhorias no MenuDino quase todo mês. O "pedir de novo" e a detecção de localização de 2025 são recursos de conta do cliente que o Forni também tem ou planeja, então nisso o Forni empata, não diferencia.

### Gaps
- Saipos e Delivery Direto não publicam notas de versão datadas com acesso aberto. O DD tem "Novidades da versão 2.18" na ajuda, sem data visível.
- Não achei lançamentos da Instadelivery em 2025–2026.

---

## 3. A Mesaê, o concorrente mais parecido com o Forni em preço e proposta, descrita em detalhe

### Takeaway
A Mesaê (mesae.app) é um SaaS novo e enxuto. Tem cardápio online com a logo da loja, sem temas, num subdomínio `.mesae.app`. No **Essencial**, o pedido chega pronto no WhatsApp. No **Pro**, o pedido entra num painel com fila da cozinha, há área do garçom no celular, mesas com conta e divisão de pagamento, caixa e relatórios simples. Não tem pagamento online, robô, cupons, fidelidade, conta do cliente, QR na mesa, rodízio nem várias lojas. A área do entregador é web, está em teste e não tem GPS. É o concorrente direto do Forni em preço (os valores estão em b_delivery_proprio_outros.md) e em discurso. Em função, o Forni cobre mais linhas.

### Cited Findings

**Posicionamento e planos**
- Meta-descrição: "Cardápio online com a sua marca e pedidos direto no seu WhatsApp ou painel, sem comissão por pedido. Fila da cozinha, mesas e caixa no plano Pro." — [Mesaê](https://mesae.app)
- O Essencial inclui:
  - "Catálogo, fotos e categorias"
  - "Loja online com a logo do restaurante"
  - "Entrega e retirada"
  - "Histórico dos atendimentos registrados"
  - "Equipe com acessos por módulo"
  - "Finalização pelo WhatsApp"
  - Fonte: [Mesaê](https://mesae.app)
- O Pro acrescenta:
  - "Pedidos recebidos pela plataforma"
  - "Lançamento de pedidos de WhatsApp, telefone e balcão"
  - "Fila de atendimento e comandas com histórico"
  - "Mesas e sessões independentes por ocupação"
  - "Financeiro com vendas, produtos e fechamento de caixa"
  - Fonte: [Mesaê](https://mesae.app)
- FAQ: "No Essencial o pedido chega pronto no seu WhatsApp. No Pro ele entra direto no painel, na fila da cozinha, com mesas, garçom, comanda e financeiro." — [Mesaê](https://mesae.app)
- Discurso contra os apps de entrega: "Preciso sair do iFood…? Não. A Mesaê é o seu canal direto." — [Mesaê](https://mesae.app)
- Ciclos e regras de cobrança — [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js):
  - Ciclos mensal, semestral e anual; "Semestral e anual são cobrados de uma vez, com Pix, boleto ou cartão em até 12x sem juros".
  - "Para mudar para o Pro, fale com a equipe Mesaê: seu cardápio, loja e link continuam os mesmos".
  - Para voltar ao Essencial é preciso encerrar pedidos e mesas abertas.

**Loja do cliente**
- Endereço e visual:
  - Cada restaurante tem um endereço do tipo `seurestaurante.mesae.app` — [Mesaê](https://mesae.app)
  - O painel recusa links que "lembram um banco, aplicativo ou serviço oficial" e nomes reservados — [código](https://mesae.app/assets/index-CNj0GJOx.js)
  - Visual: logo e banner com várias imagens que alternam a cada 6 segundos ("Limite de N imagens"). O texto do painel diz "Sua marca neste espaço. A Mesaê continua identificando a plataforma" — [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)
- Cardápio — [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js); [loja](https://mesae.app/assets/Storefront-CNlwY1N8.js):
  - Categorias com ícone.
  - Produto com foto (galeria ou câmera), preço, "Serve quantas pessoas", descrição e etiqueta "Destaque".
  - Grupos de adicionais com mínimo e máximo, para "acompanhamentos, ponto da carne, sabores ou tamanhos".
  - Sugestões de acompanhamento ("Que tal acompanhar?").
  - Liga e desliga os "pratos do dia".
- Checkout — [loja](https://mesae.app/assets/Storefront-CNlwY1N8.js):
  - Pede nome, telefone com DDD, entrega ou retirada, bairro e cidade, e forma de pagamento (Pix, dinheiro ou cartão na entrega/retirada, com troco).
  - "A taxa do seu bairro já entra no total do pedido".
  - Mostra "Aberto agora · fecha às…". Com a loja fechada, o pedido "só será visto quando a loja abrir".
- Entrega: "Taxa única" ou lista de bairros. "No plano Pro, o pedido entra no caixa com valor fechado, então só os bairros da lista aparecem." — [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)
- Pós-pedido — [loja](https://mesae.app/assets/Storefront-CNlwY1N8.js); [Mesaê](https://mesae.app):
  - No Essencial abre o WhatsApp da loja com a mensagem pronta.
  - No Pro: "Seu pedido já chegou ao painel da loja. Envie também pelo WhatsApp".
  - Página de acompanhamento com as etapas: "Seu pedido está sendo preparado", "Pronto! Pode vir buscar", "Saiu para entrega", "Pedido entregue".

**Painel (Pro)**
- Fila de pedidos:
  - "Etapas claras: novo, em preparo, pronto e em entrega".
  - "Sino de pedido novo em qualquer tela do painel" e notificação do navegador quando o painel está em segundo plano.
  - "Tempos de atenção e atraso" configuráveis.
  - "Comanda impressa para a cozinha, em 80 ou 58 mm" (ou A4), papel escolhido por aparelho.
  - Encerramento em massa de pedidos com mais de 12 h.
  - Fonte: [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)
- Atendimento ao cliente:
  - Mensagens prontas de status para enviar no WhatsApp com um clique ("Recebemos seu pedido…", "confirmado e já está em preparo", "pronto para retirada", "saiu para entrega"). O envio é manual, não automático.
  - Botão "Copiar dados da entrega… para o WhatsApp".
  - "Marcar como pago" ("Se o cliente já pagou (por exemplo, Pix no WhatsApp), marque como pago").
  - Motivos de cancelamento: "Produto acabou", "Fora da área de entrega", "Pedido duplicado".
  - Fonte: [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)
- Lançamento manual: "Registre aqui o pedido do balcão, do telefone ou do WhatsApp", com opção "Registrar e mandar para o preparo" — [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)
- Salão — [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js); [garçom](https://mesae.app/assets/WaiterArea-CP6os__o.js); [Mesaê](https://mesae.app):
  - "Mapa de mesas livres e em atendimento".
  - "Área do garçom no celular, com acesso individual". O garçom busca mesa e produto, adiciona observação e envia a rodada, que vai para a fila da cozinha. O rascunho fica salvo no aparelho.
  - "Conta da mesa somada sozinha", "Dividir pagamento" entre várias formas ("Valores conferem com o total") e histórico por mesa.
  - Não achei QR para o cliente pedir na mesa, tablet, taxa de serviço nem rodízio.
- Financeiro — [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js); [Mesaê](https://mesae.app):
  - "Vendido hoje", "Mesas abertas agora", "Faturamento, vendas e ticket médio por período", vendas "por forma de pagamento e por canal", "Produtos mais vendidos".
  - "Fechamento de caixa do dia, pronto para imprimir".
- Equipe: convite por e-mail; módulos liberados por pessoa ("Personalizado: ajuste feito módulo por módulo"), para garçom, cozinha e entregador — [equipe](https://mesae.app/assets/TeamPage-yXewhssS.js)
- Checklist inicial do dono: logo, primeiro produto com preço, WhatsApp, horários, publicar a loja — [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)

**Entregador (em teste)**
- Na loja:
  - "Passar a entrega", "Enviar para entrega", "Nenhum entregador cadastrado ainda. Cadastre… com a função Entregador".
  - O dono pode colar a localização do cliente (link do Google Maps ou Waze, ou coordenadas). Sem isso, "o entregador vê só o endereço escrito".
  - Marcação "Em fase de testes".
  - Fonte: [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)
- Na área do entregador:
  - "Para entregar", "Abrir localização do cliente", "Avisar que cheguei" (mensagem pronta: "Sou o entregador de… e estou no seu endereço").
  - "Já pago: não cobre nada", "Tive um problema" (cliente não atende, endereço não encontrado, recusa, pagamento, moto) e "Entregues hoje".
  - Aviso: "já funciona e ainda estamos melhorando".
  - Não há GPS ao vivo nem mapa para a loja ou o cliente.
  - Fonte: [entregador](https://mesae.app/assets/CourierArea-HFsyEI8V.js)

**Serviço**
- "A equipe Mesaê cadastra o restaurante, a logo e o primeiro acesso. Você entra e ajusta o cardápio do seu jeito"; "A implantação é acompanhada". O contato é pelo WhatsApp comercial — [Mesaê](https://mesae.app)
- O painel não tem cadastro aberto: "Se ainda não tem uma conta, fale com quem atende seu restaurante". O restaurante é criado pelo operador da plataforma, que entrega "e-mail e senha provisória" ou manda convite — [painel](https://mesae.app/assets/PlatformRoutes-C7r6qcIy.js)
- Não achei imprensa, avaliações nem página de ajuda da Mesaê. As buscas não retornaram nada — [busca do Tabnews/menulala como resultado mais próximo](https://www.tabnews.com.br/maisdennis/pitch-fizemos-um-cardapio-digital-em-que-o-pedido-chega-pronto-no-whatsapp-sem-taxa-por-pedido)

### Inferences
- A Mesaê parece ser de São Luís (MA): o WhatsApp comercial tem DDD 98 e o exemplo de cidade no painel é "Ex.: São Luís". Também parece muito nova: tem área em teste, nenhuma menção pública e cadastro fechado com implantação manual. É indício, não prova.
- Na prática, a Mesaê é "cardápio no WhatsApp" (Essencial) e "PDV leve de salão + delivery" (Pro).
- **O Forni ganha em:**
  - templates e personalização
  - entregador com mapa ao vivo (a Mesaê tem só um link de localização colado à mão)
  - painel de grupo
  - QR e tablet na mesa
  - rodízio
  - pizza com regra de meio a meio (a Mesaê só tem grupos de opções)
  - conta do cliente (se o Forni tiver)
- **A Mesaê ganha ou empata em:**
  - caixa com fechamento por período
  - divisão de pagamento na mesa
  - perfis de equipe por módulo
  - pedido do balcão e do telefone no mesmo painel
- **O discurso das duas é quase idêntico:** sem comissão, pedido completo no WhatsApp, "continue nos apps". A diferenciação do Forni precisa ser feita em função (mapa ao vivo, templates, rede, salão completo), não em discurso.

### Gaps
- Não achei limites de pedidos, de itens ou de usuários por plano.
- Não confirmei se a área do entregador e as mensagens de status existem no Essencial; o código sugere que são do Pro.
- Não sei quantos clientes a Mesaê tem, quem são os donos nem desde quando opera.
- A "Clientes" no menu do painel não tem conteúdo legível.

---

## 4. O que o Zesto entrega de fato e como a 99 o vende?

### Takeaway
- **Entrega de fato, segundo a imprensa do lançamento (14–16/10/2026):** IA no WhatsApp, painel único de pedidos multicanal (salão, WhatsApp, Instagram, iFood e 99Food), assistente de IA "Zeca" sobre os dados do restaurante, logística pela 99Entrega e outras, segmentação de clientes para campanhas e suporte humano 24/7.
- **Prometido ou só em material da Zesto:** NFC-e, Lalamove, processamento de pagamento, cardápio digital e canal próprio, pedido agendado, cupons e fidelidade.
- **Sem confirmação:** site com a marca da loja, mesas/garçom, estoque, entregador próprio e várias lojas.
- **Como a 99 vende:** "camada de gestão" do ecossistema 99 para pequenos e médios restaurantes sem sistema, sem comissão, "até 50% menos" que concorrentes, com onboarding até o primeiro pedido. No site, em 06/12/2026, há teste grátis e oferta de R$ 79 por 3 meses (em vez de R$ 199/mês).

### Cited Findings

**O que faz**
- "pedidos do salão, de canais próprios e de marketplaces em um painel"; o iFood e a 99Food já estão integrados; outros apps estão nos planos, mas "não foi apresentado um calendário" — [Canaltech, 14/10/2026](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)
- O atendimento automático no WhatsApp mostra o cardápio, responde dúvidas e registra pedidos; "um funcionário pode assumir o contato" — [Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/); [Mobile Time](https://www.mobiletime.com.br/noticias/14/10/2026/99-lanca-zesto-gestao/)
- O Zeca consulta o faturamento de um dia e cria campanhas de desconto para clientes inativos — [Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/). Também "analisa vendas e sugere cardápios aos consumidores"; "Zeca é uma Inteligência Artificial nativa ao Zesto" — [Diario de Pernambuco](https://www.diariodepernambuco.com.br/tecnologia/2026/10/11726848-99-lanca-plataforma-de-ia-visando-pequenos-e-medios-empreendedores-do-ramo-alimenticio.html)
- Limitação: os dados de quem compra pelo iFood ou pela 99Food "não passam automaticamente a integrar o cadastro próprio do restaurante" — [Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)
- "90 funcionalidades"; integra WhatsApp, direct do Instagram e salão; agrupa clientes por hábitos de consumo — [Mobile Time](https://www.mobiletime.com.br/noticias/14/10/2026/99-lanca-zesto-gestao/). O título do site fala em "+99 funções" — [código do site](https://img0.didiglobal.com/static/soda_static/c/food-saas-cfe-homepage/app-20c9309b307714ab.js)
- Logística: liga a operação à 99Entrega e prevê outras opções, sem detalhar — [Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/). O conteúdo patrocinado cita também Lalamove — [Startups, 24/09/2026](https://startups.com.br/branded-content/parte-do-ecossistema-99-zesto-busca-profissionalizar-a-gestao-dos-restaurantes-brasileiros/)
- Só no conteúdo patrocinado: "Emissão de NFC-e" integrada, "relatórios de receita", recursos de fidelização — [Startups](https://startups.com.br/branded-content/parte-do-ecossistema-99-zesto-busca-profissionalizar-a-gestao-dos-restaurantes-brasileiros/)
- Pagamento: segundo Rossini, a plataforma "vai processar o pagamento" (futuro) — [Diario de Pernambuco](https://www.diariodepernambuco.com.br/tecnologia/2026/10/11726848-99-lanca-plataforma-de-ia-visando-pequenos-e-medios-empreendedores-do-ramo-alimenticio.html)
- Textos do site oficial (06/12/2026) — [código do site](https://img0.didiglobal.com/static/soda_static/c/food-saas-cfe-homepage/app-20c9309b307714ab.js):
  - "canal próprio com cardápio digital, IA no WhatsApp e entregas com 99Entrega e parceiros. Zero comissão da Zesto nos pedidos do seu canal"
  - "Os clientes podem fazer pedidos agendados, permitindo que seu restaurante continue operando mesmo fora do horário de funcionamento"
  - "Envie ofertas regulares e atualizações de novos produtos em seus grupos"
  - Imagem descrita como "Entregador da 99 de moto, sacola Zesto e conversa no WhatsApp com pedido aceito e link de rastreio da entrega"
  - Temas do FAQ: cupons de desconto e fidelidade, impressora, acesso ao painel de longe, se é preciso CNPJ, se é preciso Wi-Fi
- O que a imprensa não cita: cardápio/site próprio, mesas, PDV, NFC-e, estoque, financeiro, entregadores próprios, Keeta, várias lojas, teste grátis — [Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)

**Como a 99 vende**
- Público: pequenos e médios restaurantes que recebem pelo salão, WhatsApp e apps e "ainda não têm sistemas desse tipo". "Redes maiores não são o alvo inicial" — [Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)
- Argumentos:
  - Sem comissão.
  - "até 50% menor" que concorrentes, sem dados comparativos.
  - IA e suporte para quem não tem equipe.
  - Fonte: [Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)
- Frases da 99: "Nosso objetivo não é olhar apenas para a entrega, mas para toda a jornada do restaurante" e "o restaurante não precisa de mais uma ferramenta isolada" — [O Povo](https://mais.opovo.com.br/jornal/economia/2026/10/16/99-lanca-zesto-plataforma-de-gestao-para-restaurantes-com-dados-e-ia.html)
- A Zesto é posicionada como "camada de gestão", não como canal de delivery concorrente — [Mobile Time](https://www.mobiletime.com.br/noticias/14/10/2026/99-lanca-zesto-gestao/). É "Powered by 99" e "aI-native" — [Startups](https://startups.com.br/branded-content/parte-do-ecossistema-99-zesto-busca-profissionalizar-a-gestao-dos-restaurantes-brasileiros/)
- O lançamento nacional inclui cidades onde a 99Food ainda não opera — [O Povo](https://mais.opovo.com.br/jornal/economia/2026/10/16/99-lanca-zesto-plataforma-de-gestao-para-restaurantes-com-dados-e-ia.html)
- Pesquisa da 99 com o Instituto Locomotiva (1.002 gestores, julho de 2026) — [Mobile Time](https://www.mobiletime.com.br/noticias/14/10/2026/99-lanca-zesto-gestao/); [Diario de Pernambuco](https://www.diariodepernambuco.com.br/tecnologia/2026/10/11726848-99-lanca-plataforma-de-ia-visando-pequenos-e-medios-empreendedores-do-ramo-alimenticio.html):
  - 78% demoram para responder pedidos no WhatsApp.
  - 91% têm algum problema de gestão de pedidos.
  - 12% têm sistema que integra canais.
- Venda e serviço:
  - Onboarding "até o primeiro pedido, online ou presencial"; suporte 24 h; mensal, semestral ou anual, mesmo preço para qualquer porte — [Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/)
  - No site (06/12/2026) — [código do site](https://img0.didiglobal.com/static/soda_static/c/food-saas-cfe-homepage/app-20c9309b307714ab.js):
    - formulário "um especialista te chama no WhatsApp"
    - "Suporte dedicado 24/7 com atendimento humano"
    - "Treinamento da equipe"
    - "Consultor dedicado para o seu restaurante"
    - "Aproveite seu teste grátis"
    - programa "Revenda do nosso SaaS para Restaurantes", aberto a empresas de tecnologia e fornecedores do setor
- **Dado novo de preço**, fora do escopo mas relevante porque as notas de preço dizem "não divulgado": o código do site traz "Oferta por tempo limitado imperdível: R$ 79 por 3 meses, em vez de R$ 199/mês. Ofertas especiais disponíveis também em planos anuais e plurianuais." — [código do site](https://img0.didiglobal.com/static/soda_static/c/food-saas-cfe-homepage/app-20c9309b307714ab.js). Não confirmei se a frase aparece na página publicada hoje nem a quem vale.
- Clientes: "mais de 1 mil" em outubro (descritos como "formato de teste" pelo O Povo) e "2.500+" no site em dezembro. Os números não batem, mas podem refletir crescimento — [Canaltech](https://canaltech.com.br/mercado/zesto-99-lanca-sistema-com-ia-para-pequenos-restaurantes-veja-como-funciona/); [O Povo](https://mais.opovo.com.br/jornal/economia/2026/10/16/99-lanca-zesto-plataforma-de-gestao-para-restaurantes-com-dados-e-ia.html); [código do site](https://img0.didiglobal.com/static/soda_static/c/food-saas-cfe-homepage/app-20c9309b307714ab.js)

### Inferences
- **O Zesto compete com o Forni no discurso** (sem comissão, WhatsApp, canal próprio), mas parte do oposto. O núcleo é IA no WhatsApp mais agregação de marketplaces e logística da 99. O site com a marca da loja, o salão e o entregador próprio, que são o forte do Forni, não estão confirmados.
- **O risco para o Forni é de preço e de distribuição:** R$ 79 nos primeiros meses e R$ 199 depois, a rede comercial e de revendas da 99, e a 99Entrega embutida. Contra um restaurante que quer "um sistema só com iFood + WhatsApp automático", o Forni perde. Contra quem quer marca própria, entregador próprio com mapa e salão, o Zesto ainda não mostrou oferta.
- **A combinação de 99Entrega + pagamento futuro + IA** sugere que a 99 quer capturar a logística e o pagamento dos canais próprios, onde está a receita dela, usando o SaaS como porta de entrada.

### Gaps
- Não consegui ler as telas nem as páginas de funções do site da Zesto (/features/...). O site carrega os textos de um serviço de tradução em tempo de execução, e o código baixado não contém o conteúdo dessas páginas.
- Não confirmei se o cardápio digital é um site com a marca da loja (possivelmente no domínio `zesto.menu`, que hoje redireciona para a home).
- A tabela oficial de preços e planos não foi encontrada; só a oferta promocional no código do site.
- NFC-e, Lalamove e processamento de pagamento aparecem só em conteúdo patrocinado ou como promessa.
