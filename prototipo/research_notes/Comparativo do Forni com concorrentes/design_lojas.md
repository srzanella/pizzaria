# Design e experiência de compra das lojas online: Forni contra 8 concorrentes (celular, 06/12/2026)

## Em quais itens o Forni está acima, igual ou abaixo da média dos concorrentes?

### Takeaway
Na mesma régua (1 a 5), o Forni fica acima da média dos concorrentes em 6 dos 10 itens: qualidade visual, layout, montagem da pizza (a maior folga), checkout, acessibilidade e ausência de marca do sistema. Provavelmente fica acima também em desempenho (ressalva abaixo). Fica perto da média na navegação do cardápio e na personalização vista nas lojas de teste (as quatro usam o mesmo template). Fica abaixo em confiança: no celular o selo "Aberto · fecha 23h00" existe mas está escondido, e não há avaliações, CNPJ nem taxa e tempo no topo. Em desempenho deve ficar acima: as lojas pesam de 4 a 15 vezes menos que as dos concorrentes (280 a 374 KB contra 0,9 a 4,4 MB). Mas a medição foi local e não se compara diretamente com sites na internet, e as lojas ainda puxam Google Fonts e GSAP de fora, com salto de layout (CLS 0,29) na pizzaria.

### Cited Findings

#### Como foi feito (vale para todo o arquivo)
- Data: domingo, 06/12/2026, entre 19h30 e 21h (horário de Brasília), com as lojas abertas. Celular emulado em 375×812, com toque, user agent de Android e idioma pt-BR. Nenhum pedido foi enviado, nenhuma conta criada e nenhum dado pessoal digitado: cada fluxo parou na primeira tela que pede nome, telefone ou endereço.
- O navegador embutido foi usado na busca das lojas, na leitura de textos e nas medições com `performance.getEntriesByType('navigation')`. O painel estava oculto e era dividido com outros pesquisadores. Em painel oculto a página não pinta: as capturas falhavam ("the Browser pane is not displayed, so the page is not compositing frames") e não havia FCP nem LCP. Por isso as capturas, os fluxos de compra e a auditoria do DOM foram feitos num Chrome sem janela, com a mesma emulação de celular, controlado por scripts no scratchpad (`perf/olha.js` e `perf/driver.js`). O desempenho foi medido com o script do próprio projeto, `testes/desempenho-produto.js`, no perfil "celular" (412×823, 4G lento e processador 4 vezes mais lento, como o teste de celular do Lighthouse), 3 cargas por loja, só a carga (`SO_CARGA=1`).
- A auditoria automática de acessibilidade é aproximada. Ela mede o contraste contra o fundo sólido mais próximo e ignora imagens de fundo, conta alvos de toque menores que 24 e que 44 px, controles sem nome acessível, imagens sem `alt`, o menor tamanho de fonte e se o `meta viewport` bloqueia o zoom. Tudo isso só no primeiro carregamento da página inicial.

#### Lojas avaliadas (URL)
- **Forni** (lojas de teste locais, todas com o template "forno-tradicional"): [teste](http://teste.localhost:8090), [hamburgueria-do-ze](http://hamburgueria-do-ze.localhost:8090), [teste-video-salao / "Forno da Vila"](http://teste-video-salao.localhost:8090), [teste-video-ativa / "Burger da Esquina"](http://teste-video-ativa.localhost:8090). O template foi conferido no HTML servido (`"tema":"forno-tradicional"` nas quatro). — [teste](http://teste.localhost:8090)
- **Anota AI**: [Pizzaria Romanelle (Barueri)](https://pedido.anota.ai/loja/pizzaria-romanelle-1) (fluxo completo) e [Pizzaria Doro (São Paulo)](https://pedido.anota.ai/loja/pizzariadoro).
- **Goomer**: [Art Pizzas (São Paulo)](https://art-pizzas.goomer.app/menu) (fluxo completo) e [Primma Pizza (Ribeirão Preto)](https://primma-pizza.goomer.app/).
- **Cardápio Web**: [Moriá Pizzaria (Feira de Santana)](https://app.cardapioweb.com/moria_pizzaria) (fluxo completo) e [La Vera Pizzaria (Salvador)](https://app.cardapioweb.com/lavera_pizzaria). A loja [Casarão](https://app.cardapioweb.com/casarao_pizzaria1) deu erro de JavaScript no carregamento e foi trocada.
- **OlaClick**: [Pizzaria Dom Ribeiro (Barueri)](https://pizzaria-dom-ribeiro.ola.click/products) (fluxo completo) e [Pub Pizzaria (São Paulo)](https://pubpizzaria.ola.click/). A raiz da Pub é uma página de links; o cardápio fica em [/products](https://pubpizzaria.ola.click/products).
- **Brendi**: [Archangello Pizzaria (São Paulo)](https://pedido.brendi.com.br/archangellopizzaria) (fluxo completo) e [Pizzaria Brasil (Guarulhos)](https://menu.brendi.com.br/pizzaria-brasil-jardim-brasil/).
- **Instadelivery**: [Cecilia Pizzaria (Ribeirão Preto)](https://instadelivery.com.br/ceciliapizzaria) (fluxo completo) e [Pizzaria Pelatti (Ribeirão Preto)](https://instadelivery.com.br/pizzariapelatti), que estava "Fechado temp." na hora.
- **Consumer/MenuDino**: [Taglinie Pizzaria (Ribeirão Preto)](https://tagliniepizzaria.menudino.com/) (fluxo completo) e [Na'Pizza Napoletani (São Paulo)](https://napizza.menudino.com/).
- **Mesaê**: só a [loja de demonstração oficial](https://demo.mesae.app/), linkada no [site da Mesaê](https://mesae.app). É um restaurante genérico, sem pizza, e a busca não achou nenhuma loja real (buscas por `site:mesae.app` e `"mesae.app"` no DuckDuckGo).

#### Notas por item (1 a 5; Mesaê sem nota no item 5)

| Item | Forni | Anota AI | Goomer | Cardápio Web | OlaClick | Brendi | Instadelivery | MenuDino | Mesaê (demo) | Média dos concorrentes | Forni |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1. Primeira impressão | 5 | 3 | 2 | 3 | 3 | 4 | 2 | 3 | 4 | 3,0 | acima |
| 2. Personalização da marca | 3 vista (5 possível) | 3 | 2 | 3 | 3 | 3 | 3 | 2 | 3 | 2,75 | igual (potencial acima) |
| 3. Layout no celular | 4 | 4 | 3 | 3 | 3 | 4 | 2 | 3 | 4 | 3,25 | acima |
| 4. Navegação no cardápio | 4 | 3 | 3 | 4 | 4 | 5 | 3 | 3 | 4 | 3,6 | igual/ligeiramente acima |
| 5. Produto (pizza) | 5 | 4 | 2 | 4 | 3 | 4 | 2 | 4 | — | 3,3 | acima |
| 6. Carrinho e checkout | 4 | 3 | 4 | 3 | 3 | 4 | 2 | 3 | 4 | 3,25 | acima |
| 7. Confiança | 2 | 4 | 3 | 5 | 4 | 4 | 4 | 4 | 3 | 3,9 | **abaixo** |
| 8. Desempenho | 4* (local, não comparável) | 2 | 1 | 1 | 2 | 3 | 1 | 1 | 3 | 1,75 | provavelmente acima (*) |
| 9. Acessibilidade básica | 4 | 2 | 2 | 3 | 2 | 3 | 1 | 2 | 3 | 2,25 | acima |
| 10. Presença do sistema (5 = nenhuma) | 5 | 4 | 2 | 4 | 3 | 3 | 4 | 3 | 3 | 3,25 | acima |

#### 1. Primeira impressão e qualidade visual
- Forni (5): o topo é editorial e parece o site da própria loja. Título grande em serifa (Fraunces), ilustração da pizza meio a meio desenhada pelo sistema ("Costela Premium + Cupim · meio a meio"), dois botões de 56 px ("Montar minha pizza", "Ver combos do dia") e nenhuma marca do sistema. Ressalva: as lojas de teste usam a inicial no lugar do logo ("T", "H", "FV", "BE") e ilustrações no lugar de fotos. — [teste](http://teste.localhost:8090); [hamburgueria-do-ze](http://hamburgueria-do-ze.localhost:8090)
- Anota AI (3): faixa colorida com o logo redondo, nome, "Aberto até 23h50 · Sem pedido mínimo" e o cardápio logo abaixo. O layout é igual em toda loja, com fonte do sistema (Baloo Bhai 2) e pizzas em clip-art genérico, no lugar de foto. — [Romanelle](https://pedido.anota.ai/loja/pizzaria-romanelle-1); [Doro](https://pedido.anota.ai/loja/pizzariadoro)
- Goomer (2): a primeira tela é um portão de login ("Faça login e peça com mais agilidade", "Continuar com Google", "Continuar com e-mail"). O cardápio fica num botão secundário, e o rodapé diz "Uma experiência goomer". Dentro do cardápio, uma barra marrom com a palavra "goomer" fica no topo. — [Primma](https://primma-pizza.goomer.app/); [Art Pizzas](https://art-pizzas.goomer.app/menu)
- Cardápio Web (3): foto de capa e logo bem resolvidos, mas a Moriá abre com um modal de "Promoções" por cima de tudo e tem cartazes da loja ("AVISO IMPORTANTE") no meio do cardápio. — [Moriá](https://app.cardapioweb.com/moria_pizzaria); [La Vera](https://app.cardapioweb.com/lavera_pizzaria)
- OlaClick (3): a Dom Ribeiro tem capa, logo e lista limpa. A raiz da Pub Pizzaria é uma página de links em preto e azul ("Menu", "Whatsapp", "Instagram") com "Crie seu menu digital com OlaClick" no rodapé. — [Dom Ribeiro](https://pizzaria-dom-ribeiro.ola.click/products); [Pub](https://pubpizzaria.ola.click/)
- Brendi (4): a capa da Archangello ("BENVENUTO · Pizzaria clássica italiana"), um banner grande de produto e cartões com foto fazem as imagens da loja dominarem a tela, mesmo com a fonte e o verde do sistema. — [Archangello](https://pedido.brendi.com.br/archangellopizzaria)
- Instadelivery (2): capa e logo, mas visual de Bootstrap antigo: caixa de boas-vindas em itálico, botões pequenos e um "Login" escuro solto. — [Cecilia](https://instadelivery.com.br/ceciliapizzaria); [Pelatti](https://instadelivery.com.br/pizzariapelatti)
- MenuDino (3): limpo e atual (Poppins, chips com ícones), mas genérico e sem capa. — [Taglinie](https://tagliniepizzaria.menudino.com/); [Na'Pizza](https://napizza.menudino.com/)
- Mesaê (4, só demonstração): bem acabado, com serifa DM Serif Display no título, carrossel de destaque e cartões de Entrega e Retirada. Logo e textos são de exemplo. — [demo](https://demo.mesae.app/)

#### 2. Personalização da marca
- Forni: as quatro lojas de teste usam o template "forno-tradicional" e saem quase iguais. Mudam o nome, a inicial e o tom de destaque (vermelho nas pizzarias, laranja nas hamburguerias); o resto é o mesmo topo, as mesmas ilustrações e as mesmas fontes. — [teste](http://teste.localhost:8090); [teste-video-salao](http://teste-video-salao.localhost:8090)
- Forni (capacidade, não vista nas lojas): o catálogo tem 20 templates em 5 famílias (forno, urbano, clássico, vitrine e leve), cada um com fontes e cores próprias (ex.: Neon "Preto, magenta e ciano" com Bebas Neue; Bistrô "Preto, creme e dourado" com DM Serif Display). Há ajuste fino de cor principal e de destaque por cima do template, seções que ligam e desligam (aviso, sobre, galeria, depoimentos, Instagram), dois logos e fotos dos produtos. Pela tela de Marca, o cliente só troca nome e logos; template, cores e textos ficam com a equipe do Forni. — `src/temas/catalogo.json`, `src/site-tema.js`, `src/gestao/marca.js` em [repositório local](http://teste.localhost:8090)
- Concorrentes: em todos, a personalização vai até logo, capa e uma cor de destaque. A estrutura, as fontes e os componentes são iguais em todas as lojas do mesmo sistema. Romanelle e Doro só diferem na cor da faixa (vermelho e laranja). Dom Ribeiro e Pub só diferem no verde e no azul dos botões. Cecilia e Pelatti, no verde e no marrom. Taglinie e Na'Pizza, no vermelho e no azul. — [Romanelle](https://pedido.anota.ai/loja/pizzaria-romanelle-1); [Doro](https://pedido.anota.ai/loja/pizzariadoro); [Dom Ribeiro](https://pizzaria-dom-ribeiro.ola.click/products); [Pub](https://pubpizzaria.ola.click/products); [Cecilia](https://instadelivery.com.br/ceciliapizzaria); [Pelatti](https://instadelivery.com.br/pizzariapelatti); [Taglinie](https://tagliniepizzaria.menudino.com/); [Na'Pizza](https://napizza.menudino.com/)
- As fontes do sistema aparecem iguais em todas as lojas de cada um: Anota usa Baloo Bhai 2; Goomer, Manrope; Cardápio Web, Rubik; OlaClick e MenuDino, Poppins; Brendi, Montserrat; Instadelivery, Lato; Mesaê, DM Sans e DM Serif Display. — auditoria do DOM nas URLs acima

#### 3. Layout no celular
- Forni (4): cabeçalho fixo de 64 px ("Montar minha pizza" sempre à mão), busca e categorias fixas dentro do cardápio, barra "Ver pedido · R$" e botão flutuante do WhatsApp. Problemas: o cardápio só começa por volta de 2.800 px (pizzaria) ou 2.100 px (hamburgueria), depois do topo, faixa animada e combos; a página da pizzaria tem 21.466 px de altura (86 sabores); o botão flutuante do WhatsApp cobre parte dos preços dos cartões; o layout pula ao carregar (CLS 0,11 a 0,29 na pizzaria). — [teste](http://teste.localhost:8090)
- Anota AI (4): cabeçalho compacto, categorias fixas, barra de navegação embaixo (Início, Pedidos, Carrinho) e cardápio na primeira tela. — [Romanelle](https://pedido.anota.ai/loja/pizzaria-romanelle-1)
- Brendi (4): ao rolar, a busca e as categorias ficam fixas no topo, e uma barra "Tirar dúvidas no WhatsApp" fica fixa embaixo. — [Archangello](https://pedido.brendi.com.br/archangellopizzaria)
- Mesaê (4): cabeçalho e categorias fixos e barra embaixo (Início, Cardápio, Sacola, Ajuda). — [demo](https://demo.mesae.app/)
- Instadelivery (2): 45 dos 60 alvos de toque da página inicial têm menos de 24 px, e os botões de mais e menos dos sabores são pequenos. — [Cecilia](https://instadelivery.com.br/ceciliapizzaria)
- MenuDino (3): as categorias abrem fechadas (sanfona), o que pede um toque a mais, e há muito texto de 9,5 a 11 px. — [Taglinie](https://tagliniepizzaria.menudino.com/)

#### 4. Navegação no cardápio
- Forni (4): chips de categoria com contagem ("Copa 2026 · 3 sabores"), busca "Buscar sabor ou ingrediente", cartão de cada sabor com ingredientes e preço por tamanho (Broto R$ 25,00 / Grande R$ 40,00), e selo "NOVO". As lojas de teste usam ilustrações no lugar de fotos. — [teste](http://teste.localhost:8090)
- Brendi (5): busca, chips, "Mais Pedidos" com foto, "Sugestões do Chef", selos (Novidade, Vegetariano, Recomendado, ESGOTADO) e descrições ricas. — [Archangello](https://pedido.brendi.com.br/archangellopizzaria)
- Anota AI (3): a pizza aparece como tamanho ("Brotinho · Pizza com até 2 sabores e 4 fatias", "Grande", "Big"). Os sabores só aparecem dentro do produto, então não se navega por sabor no cardápio. — [Romanelle](https://pedido.anota.ai/loja/pizzaria-romanelle-1)
- Goomer (3): muitos itens sem foto. A Primma vende meia pizza como item avulso ("1/2 calabresa grande"), contornando o montador. — [Primma](https://primma-pizza.goomer.app/menu)

#### 5. Produto: montar pizza meio a meio
Toques contados do cardápio até a primeira tela que pede dados (sem borda, sem adicional e sem observação):

| Sistema | Modelo do montador | Toques até os dados | Regra de preço mostrada |
|---|---|---|---|
| Forni | assistente em 4 passos (tamanho, sabores, borda, observação) com pizza ilustrada que muda a cada escolha | 8 a partir do cartão do sabor (o tamanho Grande já vem marcado), 11 a partir de "Montar minha pizza" | "Meio a meio cobra o mais caro" |
| Anota AI | tamanho primeiro, depois lista de sabores com caixa de seleção, busca e "Sabores mais pedidos"; rola sozinho para a borda | 6 | não; contador "2 / 1 a 2" |
| Goomer | grupos genéricos de opções: bordas e adicionais primeiro, depois "Pizza Grande 1/2 a 1/2 · Escolha 2 opções" sem descrição | 5 | soma das metades (+R$ 48,45 + R$ 38,95) |
| Cardápio Web | lista com descrição, busca, selos e contador fixo "2/3 ✓"; oferece refrigerante, massa e borda dentro da pizza | 6 | "O valor final será a média dos preços" |
| OlaClick | borda primeiro, depois sabores com +; os outros ficam cinza quando chega ao máximo | 6 | soma das opções |
| Brendi | primeiro "1 sabor / 2 sabores" com desenhos, depois sabores com foto e busca; rola sozinho para a próxima pergunta | 7 | "Preço com base no maior valor" |
| Instadelivery | assistente com "Avançar" no topo: borda, sabores (botões pequenos) e resumo | 9 (inclui fechar a oferta "Clientes também compraram") | resumo por item |
| MenuDino | sabor primeiro (cada sabor é um produto), tamanho em círculos P e G, "Adicionar sabor" para a segunda metade, complementos por metade | 9 (inclui abrir a categoria) | "Será cobrado pelo sabor de maior valor" |

- Forni (5): escolha explícita entre "Inteira" e "Meio a meio", busca e chips dentro do passo de sabores, pizza ilustrada dividida no topo ("Calabresa + Frango · Grande · meio a meio"), botão "Ajuda" do WhatsApp em todos os passos, preço da pizza sempre embaixo ("ESTA PIZZA R$ 55,00") e, no fim, "Pizza no pedido!" com "Finalizar pedido", "+ Montar outra pizza" e "Compartilhar minha pizza". Na hamburgueria: tirar ingredientes por toque, adicionais com limite ("+ R$ 6,00 · até 3") e ponto da carne obrigatório. — [teste](http://teste.localhost:8090); [hamburgueria-do-ze](http://hamburgueria-do-ze.localhost:8090)
- Forni, atrito: depois de "Adicionar", uma animação de tela cheia ("Separada pro forno!") leva cerca de 3 s; dá para pular com um toque. A borda de teste aparece com o selo "PREÇO EXEMPLO" para o cliente (dado de teste). — [teste](http://teste.localhost:8090)
- Concorrentes: [Anota AI](https://pedido.anota.ai/product/64513c8f044b83002796ecf1/0/pizzaria-romanelle-1?categoryType=pizza); [Goomer](https://art-pizzas.goomer.app/detail/9682072); [Cardápio Web](https://app.cardapioweb.com/moria_pizzaria?id=1327663#produto); [OlaClick](https://pizzaria-dom-ribeiro.ola.click/pizzas-2-sabor/meio-a-meio); [Brendi](https://pedido.brendi.com.br/archangellopizzaria/pizza/monte-sua-pizza-salgada/grande/2); [Instadelivery](https://instadelivery.com.br/ceciliapizzaria); [MenuDino](https://tagliniepizzaria.menudino.com/)

#### 6. Carrinho e checkout
- Forni (4): gaveta em 3 passos com barra de progresso ("Passo 1 de 3 · Seu pedido", "Depois: Entrega e pagamento"). Tem oferta "Combina com…" (acompanhamentos e bebidas) e, no passo 2, Entrega (40 a 60 min) ou Retirada (20 a 30 min, sem taxa), nome, WhatsApp com DDD, CEP (ou "Não sei o CEP · preencher à mão"), pagamento (Pix com chave pelo WhatsApp, crédito, débito ou dinheiro com troco), "Revisar pedido" e, por fim, confirmação pelo WhatsApp. A taxa só aparece depois do CEP ("Total sem entrega"). Entrar é opcional ("Já pediu antes? Entre e use seus endereços salvos"). — [teste](http://teste.localhost:8090)
- Goomer (4): uma página só com Entrega ou Retirada, nome, celular, forma de pagamento (com Google Pay em destaque) e "Fazer pedido", mas com convite para entrar ou se cadastrar no meio. — [Art Pizzas](https://art-pizzas.goomer.app/order)
- Brendi (4): checkout em 4 etapas com pontinhos de progresso; sacola com Cashback e Cupom, "Taxa de entrega (a ser calculado)" e "Continuar para Endereço", depois Entrega ou Retirada e endereço. — [Archangello](https://pedido.brendi.com.br/archangellopizzaria/checkout)
- Mesaê (4): "Etapa 1 de 3" (Receber, Dados e Pagamento); mostra "Entrega em 3 bairros · a partir de R$ 5,00" e finaliza pelo WhatsApp. — [demo](https://demo.mesae.app/)
- Anota AI (3): depois da sacola vem uma tela só de identificação ("Seu número de WhatsApp", "Seu nome e sobrenome", selo "Ambiente seguro"). — [Romanelle](https://pedido.anota.ai/identification)
- Cardápio Web (3): sacola com "Peça também", "Taxa de entrega A definir" e cupom; em seguida, um modal pede o telefone. — [Moriá](https://app.cardapioweb.com/moria_pizzaria/sacola)
- OlaClick (3): sacola com "Complemente seu pedido" e o tipo de serviço (No local, Retirada, Delivery); depois, nome e telefone com +55. — [Dom Ribeiro](https://pizzaria-dom-ribeiro.ola.click/cart)
- Instadelivery (2): oferta "Clientes também compraram" em modal e um formulário longo numa página só: tipo de pedido, forma de pagamento, nome, WhatsApp, aniversário (opcional), endereço, número, bairro, complemento, "Calcular taxa de entrega" e "ENVIAR PEDIDO". — [Cecilia](https://instadelivery.com.br/ceciliapizzaria/order)
- MenuDino (3): sacola com "Duplicar" e cupom; depois, identificação (nome e WhatsApp) com "Entrar ou criar conta" opcional. — [Taglinie](https://tagliniepizzaria.menudino.com/carrinho)

#### 7. Confiança
- Forni (2): o selo de situação existe no código ("Aberto · fecha 23h00", `#status`), mas no celular está com `display: none`, então o cliente não vê se a loja está aberta. O topo mostra "Entrega 40 a 60 min · Entrega e retirada · Pix, cartão ou dinheiro". Taxa por distância, pedido mínimo e horário só aparecem nas perguntas frequentes e no rodapé, no fim de uma página de mais de 21 mil px. Não há avaliações nem CNPJ. — [teste](http://teste.localhost:8090); `src/app.js` (renderStatus)
- Cardápio Web (5): "4,7 (149 avaliações)" e "Aberto até às 23h00" no topo da La Vera, CNPJ e endereço no rodapé da Moriá, e programa de pontos explicado. — [La Vera](https://app.cardapioweb.com/lavera_pizzaria); [Moriá](https://app.cardapioweb.com/moria_pizzaria)
- MenuDino (4): chips no topo com faixa de taxa, tempo e mínimo ("R$ 5,90-29,90 · 35-60min · Mín. R$ 39,90") e "Aberto". — [Taglinie](https://tagliniepizzaria.menudino.com/)
- Instadelivery (4): "Aberto! 17:00 - 23:59" e nota 4.9 (Cecilia) ou 5.0 (Pelatti). — [Cecilia](https://instadelivery.com.br/ceciliapizzaria); [Pelatti](https://instadelivery.com.br/pizzariapelatti)
- Brendi (4): "Aberto até 23:00", entrega em 15 a 35 min, "Sem pedido mínimo" e 5% de cashback. — [Archangello](https://pedido.brendi.com.br/archangellopizzaria)
- Anota AI (4): "Aberto até 23h50 · Sem pedido mínimo". Em "Mais informações", aparecem horário, formas de pagamento (Pix online, dinheiro, 14 bandeiras de cartão e vale) e endereço. — [Romanelle](https://pedido.anota.ai/loja/pizzaria-romanelle-1)

#### 8. Desempenho
Medição própria com `testes/desempenho-produto.js`, perfil "celular" (4G lento simulado: 562 ms de latência e ~1,5 Mbit/s; processador 4 vezes mais lento; sem cache), 3 cargas por loja, mediana. Peso e pedidos contam os primeiros 7 s depois do load. A máquina estava ocupada por outros processos (montagem de vídeo, outras medições), então o TBT varia muito entre cargas; leia as ordens de grandeza.

| Loja | FCP (mediana) | LCP (mediana) | CLS | TBT | Pedidos | Peso | De outros domínios |
|---|---|---|---|---|---|---|---|
| Forni · [teste](http://teste.localhost:8090) (local*) | 2,18 s | 2,36 s (texto do topo) | 0,286 | 2.970 ms | 20 | 374 KB | 15 pedidos, 188 KB (Google Fonts e GSAP no cdnjs) |
| Forni · [hamburgueria-do-ze](http://hamburgueria-do-ze.localhost:8090) (local*) | 2,77 s | 2,77 s | 0,004 | 1.124 ms | 11 | 280 KB | 6 pedidos, 146 KB |
| [Anota AI · Romanelle](https://pedido.anota.ai/loja/pizzaria-romanelle-1) | 9,50 s | 9,50 s (imagem) | 0,000 | 4.198 ms | 113 | 1.640 KB | 77, 1.200 KB |
| [Goomer · Art Pizzas /menu](https://art-pizzas.goomer.app/menu) | 18,31 s | 19,04 s | 0,103 | 2.448 ms | 110 | 2.421 KB | 105, 2.405 KB |
| [Cardápio Web · Moriá](https://app.cardapioweb.com/moria_pizzaria) | 15,96 s | 15,96 s (capa) | 0,199 | 938 ms | 69 | 1.935 KB | 60, 1.454 KB |
| [OlaClick · Dom Ribeiro](https://pizzaria-dom-ribeiro.ola.click/products) | 2,73 s | 6,58 s (imagem) | 0,029 | 6.991 ms | 90 | 2.165 KB | 55, 1.135 KB |
| [Brendi · Archangello](https://pedido.brendi.com.br/archangellopizzaria) | 4,98 s | 5,89 s (imagem) | 0,002 | 3.332 ms | 107 | 1.619 KB | 99, 1.583 KB |
| [Instadelivery · Cecilia](https://instadelivery.com.br/ceciliapizzaria) | 12,90 s | 13,97 s | 0,000 (uma carga 0,235) | 5.713 ms | 131 | 4.440 KB | 85, 3.926 KB |
| [MenuDino · Taglinie](https://tagliniepizzaria.menudino.com/) | 9,44 s | 18,58 s (foto destaque) | 0,189 (uma carga 0,682) | 2.522 ms | 95 | 3.096 KB | 37, 2.484 KB |
| [Mesaê · demo](https://demo.mesae.app/) | 4,36 s | 7,28 s (foto do carrossel) | 0,001 | 0 ms | 22 | 868 KB | 1, 0 KB |

- (*) As lojas do Forni rodam em `*.localhost:8090` nesta máquina. A latência e a banda simuladas valem para elas também, mas não há DNS, TLS, distância de servidor nem CDN, o que dá ao Forni cerca de 1 a 2 s de vantagem artificial no FCP e no LCP. O peso (280 a 374 KB contra 0,9 a 4,4 MB) e o número de pedidos (11 a 20 contra 22 a 131) se comparam melhor que os tempos. — medição própria nas URLs da tabela
- Referência do Forni "na internet": o [LANDING.md](C:/Projetos/pizzaria/prototipo/LANDING.md) não traz medição de loja nem de servidor público. Ele traz a página do produto (landing), medida com o mesmo script e o mesmo perfil, também no servidor local: conteúdo principal em ~1,8 a 2,5 s (última mediana 2,52 s), CLS 0 depois das fontes servidas pelo próprio servidor e TBT entre 0,6 e 2,3 s; a nota do Lighthouse não foi tirada. — [LANDING.md, fase 6](C:/Projetos/pizzaria/prototipo/LANDING.md)
- As lojas do Forni ainda não têm o que a landing ganhou na fase 6: carregam Fraunces e Plus Jakarta Sans do Google Fonts (118 KB só da Fraunces), GSAP e ScrollTrigger do cdnjs (42 KB) e referenciam Leaflet no cdnjs. O HTML da pizzaria tem 673 KB sem compressão (~185 KB comprimido, 16 scripts embutidos), e o layout pula ao carregar (CLS 0,29 na pizzaria, acima do limite de 0,1). A landing chegou a CLS 0 servindo as fontes do próprio servidor com fontes reserva de mesma métrica. — [teste](http://teste.localhost:8090); [LANDING.md](C:/Projetos/pizzaria/prototipo/LANDING.md)
- Navegador embutido (painel oculto, então sem FCP; com cache do perfil, só como conferência): Forni teste TTFB 9 ms, DOMContentLoaded 246 ms, 7 pedidos; Anota Romanelle TTFB 230 ms, load 4,45 s, 84 pedidos; Goomer Primma TTFB 854 ms, load 7,5 s; Cardápio Web Moriá TTFB 74 ms, load 4,2 s; OlaClick TTFB 631 ms, load 1,9 s; Brendi TTFB 438 ms, load 1,2 s, 101 pedidos; Instadelivery TTFB 221 ms, load 4,2 s, 123 pedidos; MenuDino TTFB 158 ms, load 4,2 s; Mesaê TTFB 462 ms, load 0,6 s, 18 pedidos. — medição com `javascript_tool` nas URLs acima
- Os mais rápidos entre os concorrentes são Brendi (LCP 5,9 s) e OlaClick (FCP 2,7 s, mas TBT de ~7 s). O Mesaê demo é leve (868 KB, TBT 0). Goomer, Cardápio Web, Instadelivery e MenuDino passam de 13 s até o conteúdo principal no 4G lento, puxados por fotos grandes e muitos pedidos de terceiros. — tabela acima

#### 9. Acessibilidade básica (auditoria automática da página inicial)
- Bloqueiam o zoom no `meta viewport` (`user-scalable=no` ou `maximum-scale=1`): Anota AI, Goomer, OlaClick, Instadelivery e MenuDino. Não bloqueiam: Forni, Cardápio Web, Brendi e Mesaê. — [Anota](https://pedido.anota.ai/loja/pizzaria-romanelle-1); [Goomer](https://primma-pizza.goomer.app/); [OlaClick](https://pizzaria-dom-ribeiro.ola.click/products); [Instadelivery](https://instadelivery.com.br/ceciliapizzaria); [MenuDino](https://tagliniepizzaria.menudino.com/)
- Forni (4): `lang="pt-BR"`, nenhuma imagem sem `alt`, nenhuma falha de contraste na pizzaria, menor fonte de 11 px (20 textos abaixo de 12 px em 604) e 14 de 118 alvos menores que 44 px. Na hamburgueria, 39 a 60 textos ficam com contraste de 4,3:1 (abaixo de 4,5:1) nos botões e preços laranja, e 9 botões não têm nome acessível. — [teste](http://teste.localhost:8090); [hamburgueria-do-ze](http://hamburgueria-do-ze.localhost:8090)
- Instadelivery (1): 79 de 201 textos abaixo do contraste mínimo e 45 de 60 alvos menores que 24 px. — [Cecilia](https://instadelivery.com.br/ceciliapizzaria)
- OlaClick (2): 22 links e botões sem nome acessível e 58 de 101 alvos menores que 44 px. — [Dom Ribeiro](https://pizzaria-dom-ribeiro.ola.click/products)
- MenuDino (2): fontes de 9,5 px; 37 de 89 textos abaixo de 12 px. — [Taglinie](https://tagliniepizzaria.menudino.com/)
- Brendi (3): 37 textos de 10 px. — [Archangello](https://pedido.brendi.com.br/archangellopizzaria)
- Goomer (2): o selo "Aberta" tem contraste de 2,0:1. — [Primma](https://primma-pizza.goomer.app/)
- Anota AI (2): "Aberto até 23h50" tem contraste de 3,1:1. — [Romanelle](https://pedido.anota.ai/loja/pizzaria-romanelle-1)

#### 10. Presença do sistema
- Nenhuma loja, de nenhum sistema, mostrou banner pedindo para baixar aplicativo; a busca por "Baixe", "App Store", "Google Play" e "aplicativo" no texto da página inicial não achou nada. — auditoria do DOM nas URLs acima
- Forni (5): nem o nome do sistema nem selo; o título é o nome da loja. — [teste](http://teste.localhost:8090)
- Goomer (2): portão de login com "Uma experiência goomer", barra "goomer" no topo do cardápio, login com Google e, na Primma, a descrição da loja fazendo propaganda ("Experimente fazer um pedido pelo Goomer go"). — [Primma](https://primma-pizza.goomer.app/)
- Brendi (3): título "… | Brendi", rodapé "© 2026 Brendi", "Fazer login" e "Aproveite benefícios" do programa da plataforma. — [Archangello](https://pedido.brendi.com.br/archangellopizzaria)
- OlaClick (3): "Crie seu menu digital com OlaClick" no rodapé. — [Pub](https://pubpizzaria.ola.click/)
- MenuDino (3): "© Plataforma MenuDino - Cardápio digital sem taxas." no rodapé, mais as abas Cupons e Conta da plataforma. — [Taglinie](https://tagliniepizzaria.menudino.com/)
- Cardápio Web (4): só "Plataforma fornecida por Cardápio Web" no rodapé. — [Moriá](https://app.cardapioweb.com/moria_pizzaria)
- Anota AI (4): só no título da aba ("Pizzaria Romanelle - Anota AI"). — [Romanelle](https://pedido.anota.ai/loja/pizzaria-romanelle-1)
- Instadelivery (4): nada visível além do endereço instadelivery.com.br/loja. — [Cecilia](https://instadelivery.com.br/ceciliapizzaria)
- Mesaê (3, demonstração): "DESENVOLVIDO POR Mesaê v1.7.0" e a barra "Voltar para a Mesaê". — [demo](https://demo.mesae.app/)

### Inferences
- O ponto forte do Forni é o que vem depois do primeiro toque: montador ilustrado, regra de preço clara, gaveta em passos e checkout com CEP. Nisso ele supera todos os oito. O ponto fraco é o que o cliente vê antes de rolar: situação da loja escondida, taxa e mínimo enterrados no rodapé e cardápio começando a uns 2.800 px. Os concorrentes resolvem tudo isso na primeira tela.
- A personalização do Forni pode ser a maior diferença do grupo (20 templates com tipografia própria, contra no máximo logo, capa e uma cor nos outros), mas as lojas de teste não mostram isso. Para o comparativo valer, convém ter lojas de demonstração em templates de famílias diferentes.
- Um cliente que já conhece a loja e quer pedir rápido encontra no Forni mais toques que em Goomer, Anota, Cardápio Web e OlaClick (8 a 11 contra 5 ou 6). O excesso está nos passos de borda e observação, que pedem "Continuar" mesmo quando opcionais, na animação depois de adicionar e no topo de vitrine.

### Gaps
- Mesaê: não foi achada nenhuma loja real; a avaliação vem só da demonstração, que não tem pizza.
- Nenhum checkout foi até o fim (regra da tarefa). Não deu para comparar as telas de endereço e pagamento de Anota AI, Cardápio Web, OlaClick e MenuDino, que pedem telefone antes, nem saber se a taxa aparece antes de enviar.
- A personalização do Forni foi avaliada pelo código, não pela tela: a pré-visualização de templates (`/?tema=`) só funciona com `TEMA_DEV=1` e o servidor local não estava assim.
- A auditoria automática de contraste ignora textos sobre imagem (ex.: categorias da Doro sobre foto) e pode errar nesses casos.

## Que padrões de design se repetem nos concorrentes (o "mínimo esperado") e quem tem a melhor experiência em cada item?

### Takeaway
O mínimo esperado em 2026 é: cardápio já na primeira tela; cabeçalho com logo, nome, "Aberto até HH" e algum dado de entrega; categorias fixas com busca; destaque de "mais pedidos"; produto em folha com botão fixo "Adicionar · R$"; barra fixa "Ver sacola" com total; oferta no carrinho; e identificação só por nome e WhatsApp, sem conta. O Forni cumpre quase tudo, mas falha nos dois primeiros pontos. Os melhores por item: Forni (1, 5, 9, 10), Brendi (4), Goomer e Mesaê (6, pela página única e pelas 3 etapas), Cardápio Web (7) e Anota AI, Brendi e Mesaê (3).

### Cited Findings
- Cardápio na primeira tela: em todos os concorrentes que abrem direto no cardápio, o primeiro produto aparece sem rolar (Anota, Cardápio Web depois de fechar o modal, OlaClick, Brendi, Instadelivery, MenuDino, Mesaê). As exceções são o portão de login do Goomer e a página de links da Pub (OlaClick). — [Anota](https://pedido.anota.ai/loja/pizzaria-romanelle-1); [OlaClick](https://pizzaria-dom-ribeiro.ola.click/products); [Brendi](https://pedido.brendi.com.br/archangellopizzaria); [Goomer](https://primma-pizza.goomer.app/)
- "Aberto/Aberto até" visível no topo: 8 de 8 concorrentes. O Mesaê mostra "Atendimento: Todos os dias, das 11h às 22h". O Forni esconde o selo no celular. — [Anota](https://pedido.anota.ai/loja/pizzaria-romanelle-1); [Goomer](https://art-pizzas.goomer.app/menu); [Cardápio Web](https://app.cardapioweb.com/lavera_pizzaria); [OlaClick](https://pizzaria-dom-ribeiro.ola.click/products); [Brendi](https://pedido.brendi.com.br/archangellopizzaria); [Instadelivery](https://instadelivery.com.br/ceciliapizzaria); [MenuDino](https://tagliniepizzaria.menudino.com/); [Mesaê](https://demo.mesae.app/)
- Tempo, taxa ou mínimo no topo: OlaClick ("Entrega 30 - 50min"), Brendi ("Entrega 15 - 35min · Sem pedido mínimo"), MenuDino (faixa de taxa, tempo e mínimo), Goomer ("Ver tempo e taxa de entrega · Pedido mínimo: R$ 40,00"), Cardápio Web ("Calcular taxa e tempo de entrega") e Anota ("Sem pedido mínimo"). — mesmas URLs acima
- Destaque de "mais pedidos" no topo: Anota ("Os mais pedidos"), Cardápio Web ("Destaques"), Brendi ("Mais Pedidos"), Instadelivery ("Mais Pedidos") e MenuDino ("NOVIDADES", "AS MAIS VENDIDAS"). — [Anota](https://pedido.anota.ai/loja/pizzaria-romanelle-1); [Brendi](https://pedido.brendi.com.br/archangellopizzaria); [Instadelivery](https://instadelivery.com.br/ceciliapizzaria); [MenuDino](https://tagliniepizzaria.menudino.com/)
- Barra de navegação embaixo (Início, Pedidos, Carrinho ou Perfil): Anota, Goomer, Cardápio Web, MenuDino e Mesaê (5 de 8). O Forni não tem. — mesmas URLs
- Botão fixo embaixo com o preço corrente no produto ("Adicionar R$ X", "Avançar R$ 41,00", "Escolha sabor R$ 0,00"): 8 de 8. — URLs da seção 5
- Contador de obrigatório no grupo de sabores ("0 / 2 Obrigatório", "2/3 ✓", "Selecionado 2 / 1 a 2"): Anota, Cardápio Web, Brendi e Instadelivery. — URLs da seção 5
- Oferta no carrinho: Cardápio Web ("Peça também"), OlaClick ("Complemente seu pedido"), Instadelivery ("Clientes também compraram", em modal) e Forni ("Combina com…"). — URLs da seção 6
- Identificação sem conta (só nome e WhatsApp ou telefone): 8 de 8 permitem, e conta é opcional. Mas o Goomer abre a loja convidando para entrar com Google ou e-mail. — URLs da seção 6
- Fidelidade, cashback ou cupom à vista: Cardápio Web (pontos: "A cada R$ 1,00 em compras você ganha 1 ponto"; "Você tem 1 cupom!"), Brendi ("5% de Cashback"), Pelatti/Instadelivery (programa de fidelidade em texto) e MenuDino (aba "Cupons"). — [La Vera](https://app.cardapioweb.com/lavera_pizzaria); [Brendi](https://pedido.brendi.com.br/archangellopizzaria); [Pelatti](https://instadelivery.com.br/pizzariapelatti); [MenuDino](https://tagliniepizzaria.menudino.com/)
- Melhor por item:
  - 1 (visual): Forni; entre os concorrentes, Brendi e Mesaê (demonstração).
  - 2 (personalização vista): empate em 3 entre os que permitem capa (Anota, Cardápio Web, OlaClick, Brendi, Instadelivery).
  - 3 (layout): Anota, Brendi e Mesaê.
  - 4 (navegação): Brendi.
  - 5 (pizza): Forni; entre os concorrentes, Brendi, Cardápio Web, MenuDino e Anota.
  - 6 (checkout): Goomer (5 toques, uma página) e Mesaê (3 etapas, taxa à vista).
  - 7 (confiança): Cardápio Web (nota com quantidade de avaliações, CNPJ).
  - 8 (desempenho): entre os concorrentes, Brendi (LCP 5,9 s) e Mesaê demo (868 KB, TBT 0); o Forni medido localmente fica à frente em peso.
  - 9 (acessibilidade): Forni.
  - 10 (sem marca do sistema): Forni; depois Anota, Cardápio Web e Instadelivery.
  
  — notas da tabela do item anterior

### Inferences
- O que o Forni tem a mais (montador ilustrado, passos com progresso, CEP, compartilhar pizza, nenhum selo do sistema) não substitui o básico da primeira tela. Para quem chega pelo link do Instagram ou do WhatsApp, a primeira tela do Forni vende o conceito ("Monte do seu jeito") mas não responde "está aberto?", "quanto é a entrega?" nem "o que tem?". Os concorrentes respondem as três sem rolar.
- O padrão que mais se repete nos concorrentes e que o Forni não tem é a barra de navegação embaixo com "Pedidos". Ela dá ao cliente um lugar fixo para acompanhar o pedido e pedir de novo.

### Gaps
- Não deu para medir a conversão nem o comportamento real dos clientes; o "mínimo esperado" aqui é o que se repete nas telas, não o que vende mais.

## Quais detalhes concretos dos melhores valem copiar ou superar?

### Takeaway
Para o Forni, valem mais as correções da primeira tela e do caminho rápido: mostrar "Aberto até" e os chips de taxa, tempo e mínimo no topo do celular; levar o cardápio (ou um atalho fixo para ele) para a primeira dobra; pular passos opcionais e a animação; mostrar avaliações se houver. No montador, vale pegar três ideias dos concorrentes: "mais pedidos" no topo da lista de sabores (Anota), complementos por metade (MenuDino) e avanço automático quando o grupo obrigatório se completa (Anota, Brendi). E vale levar às lojas o que a landing já faz em desempenho.

### Cited Findings
- **Situação da loja no topo, no celular.** Todos os concorrentes mostram ("Aberto até 23h50", "Aberto até às 23h00", "Aberto! 17:00 - 23:59"). O Forni já calcula o texto ("Aberto · fecha 23h00", "Fechado · abre amanhã 18h00"), mas esconde no celular. — [Anota](https://pedido.anota.ai/loja/pizzaria-romanelle-1); [Instadelivery](https://instadelivery.com.br/ceciliapizzaria); `src/app.js` em [teste](http://teste.localhost:8090)
- **Chips de taxa, tempo e mínimo**, como o MenuDino faz: "R$ 5,90-29,90 · 35-60min · Mín. R$ 39,90". O Forni já tem os dados (taxa por faixa de distância e "pedido mínimo R$ 10,00" nas perguntas frequentes). — [MenuDino](https://tagliniepizzaria.menudino.com/); [teste](http://teste.localhost:8090)
- **Nota com quantidade de avaliações**, como na La Vera: "4,7 (149 avaliações)". — [Cardápio Web](https://app.cardapioweb.com/lavera_pizzaria)
- **Cardápio na primeira dobra.** Anota, OlaClick, Brendi e MenuDino mostram o primeiro produto sem rolar. O Forni começa a lista em ~2.800 px. Opções: topo mais baixo para quem volta ou chips de categoria visíveis desde o topo. — [Anota](https://pedido.anota.ai/loja/pizzaria-romanelle-1); [Brendi](https://pedido.brendi.com.br/archangellopizzaria); [teste](http://teste.localhost:8090)
- **"Sabores mais pedidos" dentro do montador**, como a Anota faz: um carrossel no topo da lista de sabores com os campeões e botão de mais. — [Anota](https://pedido.anota.ai/product/64513c8f044b83002796ecf1/0/pizzaria-romanelle-1?categoryType=pizza)
- **Avanço automático.** Anota e Brendi rolam sozinhos para a próxima pergunta (borda, recheio) quando o grupo de sabores se completa. No Forni, cada passo pede "Continuar", inclusive borda e observação, que são opcionais. — [Brendi](https://pedido.brendi.com.br/archangellopizzaria/pizza/monte-sua-pizza-salgada/grande/2)
- **Complementos por metade**, como o MenuDino faz: "1/2 Pizza A moda do Chef · Complementos para sabor [+]". A Brendi pede para escrever na observação "em qual metade vai o adicional". — [MenuDino](https://tagliniepizzaria.menudino.com/); [Brendi](https://pedido.brendi.com.br/archangellopizzaria/pizza/monte-sua-pizza-salgada/grande/2)
- **Contador fixo do grupo obrigatório**, como o Cardápio Web faz: o cabeçalho do grupo fica preso no topo ao rolar a lista, com "2/3 ✓". Ajuda em listas longas (o Forni tem 86 sabores). — [Cardápio Web](https://app.cardapioweb.com/moria_pizzaria?id=1327663#produto)
- **Escolha do número de sabores com desenho**, como a Brendi faz: círculo inteiro ou dividido. O Forni já tem "Inteira / Meio a meio" em cartões; o desenho da pizza dividida deixaria mais claro. — [Brendi](https://pedido.brendi.com.br/archangellopizzaria)
- **Checkout curto**, como o Goomer faz (uma página: Entrega ou Retirada, nome, celular, pagamento e "Fazer pedido"), ou contado em etapas, como o Mesaê ("Etapa 1 de 3", taxa "a partir de R$ 5,00" antes dos dados). O Forni já tem as etapas; falta a taxa estimada antes do CEP. — [Goomer](https://art-pizzas.goomer.app/order); [Mesaê](https://demo.mesae.app/)
- **Erros a não copiar:** portão de login antes do cardápio (Goomer); modal de promoção ao abrir (Cardápio Web); zoom bloqueado (5 de 8); alvos menores que 24 px (Instadelivery); pizza vendida como "1/2 sabor" avulso (Primma/Goomer); banners de aviso da loja no meio do cardápio (Moriá). — URLs das seções anteriores
- **O que o Forni já faz melhor e deve manter:** pizza ilustrada que muda a cada escolha; regra "cobra o mais caro" à vista; "Compartilhar minha pizza"; CEP que preenche o endereço; sem selo do sistema; zoom liberado. — [teste](http://teste.localhost:8090)
- **Desempenho:** levar às lojas o que a landing já faz: fontes servidas pelo próprio servidor (fim dos 118 KB da Fraunces no Google), fontes reserva de mesma métrica para zerar o CLS de 0,29 da pizzaria, GSAP servido localmente ou carregado depois. Assim o Forni preserva a vantagem de peso (280 a 374 KB contra 1,6 MB da Brendi, a mais rápida dos concorrentes). — [teste](http://teste.localhost:8090); [LANDING.md](C:/Projetos/pizzaria/prototipo/LANDING.md); [Brendi](https://pedido.brendi.com.br/archangellopizzaria)

### Inferences
- A combinação mais forte para o Forni seria juntar a primeira tela dos concorrentes (situação, taxa, tempo, nota e cardápio sem rolar) com o montador que só ele tem. Do jeito que está, o visual de vitrine favorece quem chega pela primeira vez e atrasa quem já é cliente.
- Copiar a barra de navegação embaixo com "Pedidos" e "Pedir de novo" (5 de 8 concorrentes têm) casa com o "Pedir de novo deste aparelho" que já existe no código do Forni (`src/app.js`, comentário "Pedir de novo").

### Gaps
- Não foi testado se o Forni mostra a taxa estimada antes do CEP em outra configuração de loja, nem como ficam os templates das famílias "vitrine" (com foto) e "urbano" no celular.
