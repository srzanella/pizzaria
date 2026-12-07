# Forni: análise da landing e plano (04/12/2026)

Análise da página que vende o produto (`conheca.<domínio>`, código em `src/produto/`) depois da chegada da identidade
visual (kit "Forni | No ponto"). Objetivo pedido: impressionar quem abre, mostrar que o Forni não é um SaaS comum e
que o cuidado com design e movimento é parte do produto, **sem perder o foco em conversão**.

## Resumo

- A landing já tem o que quase nenhum concorrente tem: **o produto funcionando dentro da página**. São sites de
  verdade, 20 templates trocando, a pizza desenhada na hora e a gestão recebendo pedidos ao vivo. Isso fica.
- **Não tem marca.** No topo aparece "Delivery próprio" com o ícone antigo da fatia. Além disso, o visual (Fraunces,
  creme e verde) é o mesmo de um template de pizzaria, então quem abre vê um site de pizzaria e não uma empresa de
  software.
- **Converte pouco.** O único caminho é o WhatsApp, e o botão some quando o número não está configurado. Os planos
  estão "Sob consulta". A página não tem prova social nem mostra a conta da comissão, que é o argumento mais forte
  que temos.
- **O movimento hoje é educado:** tudo sobe e aparece do mesmo jeito. A proposta é um sistema de movimento que nasce
  da logo, o anel e o ponto, e em que cada efeito mostra uma parte do produto.
- O plano tem 6 fases. **As 6 estão feitas** (04/12). As 6 decisões foram respondidas (seção 7); falta escolher o
  slogan e testar num Android barato de verdade.

---

## 1. O que a identidade nova pede

**A logo:** um anel com um ponto tomate fora do centro. O anel é a boca do forno, um prato visto de cima ou um alvo;
o ponto é o "no ponto". O nome vem em letra geométrica pesada, e são só 4 cores. Isso transmite precisão,
simplicidade e confiança: um software que entende de forno, e não mais uma pizzaria.

**Princípio da página: o Forni é o forno, a loja é a pizza.** A plataforma (landing, portal, painel do grupo) fala a
língua Forni: geometria, quase preto, creme e um único acento tomate. Os sites das lojas continuam com as 20
personalidades. Esse contraste também vende os templates, porque as cores de cada loja saltam num palco sóbrio.

| Cor | Papel |
|---|---|
| Tomate `#C1121F` | O ponto: botão principal, destaque, o que a pessoa deve olhar |
| Quase preto `#211B19` | Texto e palcos escuros (as seções que mostram o produto) |
| Creme `#FAF4EA` | Fundo principal |
| Massa `#F2DDB4` | Superfícies quentes e destaque em fundo escuro (no lugar do ouro de hoje) |

O verde manjericão sai da marca, dos passos, dos preços e da caixa de contato, e o ouro também sai. O verde fica só
para o sinal "ao vivo" (a bolinha pulsando) e para o ícone do WhatsApp.

**Letras.** Comparei a letra da logo com Outfit, Poppins, Lexend, Urbanist, Sora e a Jakarta atual:

- **Títulos em Outfit 800.** A Poppins é a mais parecida com a logo, mas é a fonte mais usada em sites de SaaS
  brasileiros. A Outfit mantém a mesma geometria sem esse ar de genérico.
- **Uma palavra por título em Fraunces itálico tomate**, como tempero ("Seu delivery, *no ponto.*"). É a ponte entre
  o forno a lenha e a precisão do software que o briefing pedia.
- **Texto corrido em Plus Jakarta Sans**, como hoje.
- **Fontes servidas pelo nosso próprio servidor**, sem depender do Google, para carregar mais rápido.

O kit não traz ícone de app com fundo, imagem de compartilhamento nem regra de letras. Derivo esses três do símbolo e
das cores do kit.

---

## 2. Diagnóstico da landing atual

### O que fica (é raro e vende)

- Sites de verdade dentro de molduras de computador e celular, e os 20 templates com passeio automático.
- "Monte uma pizza: é o site de verdade", com a mensagem que a loja receberia.
- A pizza e o lanche desenhados, e o pizzaiolo levando a pizza ao forno.
- O quadro da gestão com pedidos chegando sozinhos e os números dos últimos 30 dias.
- Uma boa base técnica:
  - o movimento usa só transform e opacity;
  - a opção "reduzir movimento" é respeitada;
  - o título aparece antes de animar;
  - as seções só são montadas quando chegam perto da tela.

### Problemas, por ordem de impacto na venda

1. **Não tem marca.** O topo mostra "Delivery próprio" com a fatia antiga. A aba do navegador usa a fatia, e a imagem
   de compartilhamento não tem nome. Quem chega pelo link do WhatsApp não guarda o nome do produto.
2. **Parece um site de pizzaria.** As letras e as cores são as mesmas do template "Forno · Tradicional", então a
   plataforma se confunde com o que ela entrega.
3. **A conversão é frágil.**
   - O botão principal, "Ver funcionando ↓", só rola a página. O botão de venda fica em segundo plano.
   - Tudo depende do WhatsApp configurado no portal. Sem ele, a caixa final ("Bora colocar a sua loja no ar?") fica
     **sem nenhum botão**, e isso aconteceu aqui no ambiente local.
   - Os três planos estão "Sob consulta". Para o dono de uma pizzaria pequena, preço escondido parece preço caro.
   - Não há depoimento, número nem loja real.
   - "Sem comissão" é afirmado, mas nunca calculado. A conta da comissão é o que mais pesa no bolso desse público.
4. **No celular, que é onde o dono abre o link, a primeira tela é só texto.** O produto só aparece depois de rolar, e
   nenhum dos dois botões empilhados diz "testar grátis".
5. **O topo da versão de computador confunde.**
   - O celular tampa o título do site que aparece no computador.
   - Os dois aparelhos mostram lojas diferentes (pizzaria num, hamburgueria no outro), e a vista não sabe onde
     olhar.
6. **O ritmo é monótono.** São 10 seções com a mesma receita (sobretítulo, título centralizado com itálico vermelho,
   parágrafo e cartões) e o mesmo efeito (sobe 28 px e aparece). A página tem uns 13 mil px sem nenhum momento de
   virada.
7. **O Salão está desatualizado.** Mostra só o rodízio por pedido; o "passando nas mesas" e o tablet que se vê de
   longe ainda não aparecem.
8. **A página é pesada.** Ela carrega 6 sites inteiros em iframes, e em Android barato isso trava.

---

## 3. Conceito: "No ponto"

A logo vira o sistema de movimento:

- **O anel é a boca do forno.** Ele abre, como uma máscara circular, para revelar o produto.
- **O ponto é o guia.** Começa na logo, cai "no ponto" na abertura e vira o marcador de leitura da página.

**Regra: efeito que não mostra o produto sai.** O movimento só de marca aparece em 3 momentos (abertura, porta do
forno e fechamento). Todo o resto explica uma função do produto.

### Assinaturas da marca

1. **Abertura (até 1 s, sem bloquear nada).** O anel se desenha e o ponto cai com efeito de mola, assentando fora do
   centro. O título fica visível desde o primeiro quadro.
2. **A porta do forno.** Ao sair do topo, o anel cresce e vira uma janela circular que abre o palco escuro dos
   templates, como quem abre o forno. É usada no máximo 3 vezes na página.
3. **O timer.** No topo da página, a logo pequena marca a leitura: o anel se completa conforme a rolagem e o ponto dá
   a volta como o timer de um forno.
4. **Botões.** A seta do botão principal é o ponto; ao passar o mouse, ele entra no anel.

### Movimento que explica o produto

A rolagem conduz a história, mas nunca é sequestrada.

| Seção | O que acontece ao rolar | O que prova |
|---|---|---|
| Templates | O aparelho fica fixo e o site troca de template a cada trecho de rolagem; a luz do palco pega a cor do template | 20 caras, um sistema só |
| Desenho | O lanche se monta em camadas e os ingredientes caem na massa conforme a rolagem | O cardápio é desenhado de verdade |
| Gestão | "Um dia na loja": o relógio vai das 18h às 23h, os pedidos entram e mudam de coluna, os números sobem | Ao vivo e sem planilha |
| Entrega | A moto segue a rota no mapa e o celular do cliente avança de etapa no mesmo ritmo | Menos "cadê a minha pizza?" |
| Salão | O tablet da mesa muda entre Sim, Pausa e Só doce e acende de longe; o garçom vê a mudança no mapa | Rodízio passando nas mesas |
| Comissão | O valor da comissão sobe até o total e "cai" para a mensalidade | O dinheiro que volta para a loja |

### Regras técnicas

- **Animação ligada à rolagem** pelo próprio CSS (`animation-timeline` com `position: sticky`). Onde o navegador não
  suporta, usamos o observador de tela que o `efeitos.js` já tem. Nenhuma biblioteca pesada.
- **Nada de rolagem "suave" que toma o controle** (Lenis e parecidos): no Android barato dá enjoo e trava.
- **Só animamos transform, opacity e clip-path.** No celular, as seções fixas duram no máximo 1,5 tela.
- **Iframes vivos só na tela.** No celular, o topo começa com uma imagem leve e troca para o site de verdade quando o
  aparelho fica ocioso.
- **"Reduzir movimento"** deixa tudo parado no estado final, como hoje.
- **Metas:** nota de desempenho no celular de pelo menos 90 e conteúdo principal visível em menos de 2,5 s no 4G.
- **Tempos da marca:**
  - toques pequenos: 150 a 250 ms;
  - interface: 300 a 450 ms;
  - cenas: 600 a 900 ms.
- **Curvas:** saída suave nas cenas; a mola fica só para elementos pequenos.

---

## 4. Nova ordem da página (narrativa de venda)

1. **Topo.**
   - Logo Forni e menu curto: Produto, Salão, Preços e Dúvidas.
   - Botão "Testar grátis", com o WhatsApp como ícone ao lado.
2. **Primeira dobra.**
   - Promessa e nome do produto.
   - **Um celular só**, com a loja de verdade e a pizza se desenhando.
   - Botões "Testar 14 dias grátis" e "Montar uma pizza agora".
   - Uma linha de garantias: sem comissão, sem fidelidade, loja no ar em 2 dias.
   - No celular, o aparelho já aparece na primeira tela.
   - Proposta de texto:
     - título: o slogan novo (ver seção 7, item 5; "No ponto" ficou simples demais)
     - subtítulo: "Site com a sua marca, pedido pronto no WhatsApp, gestão ao vivo e entregador no mapa. Mensalidade
       fixa, zero comissão."
3. **A conta da comissão (seção nova).** "Quanto o aplicativo leva de você?" O dono informa quanto vende e a taxa
   que paga hoje, e a página mostra quanto vai embora por mês e por ano, ao lado da mensalidade. Sem citar nome de
   concorrente.
4. **A porta do forno abre** para os 20 templates: palco escuro, aparelho fixo e troca de template ao rolar.
5. **Experimente:** monte uma pizza. Fica como está, com o visual novo.
6. **O desenho:** pizza e lanche se montando com a rolagem.
7. **Gestão:** um dia na loja.
8. **Depois do pedido:** cliente e entregador no mesmo ritmo.
9. **Salão e Rodízio**, já com o rodízio passando nas mesas.
10. ~~Quem usa~~: **fora** (decisão 3). Sem depoimento nem número de cliente; não se inventa prova social.
11. **Preços.**
    - Valores visíveis (decisão 1). Os preços vão ser repensados: a página lê os planos do portal, então trocar o
      valor lá basta.
    - O plano recomendado em destaque.
    - O teste grátis em cada plano.
12. **Dúvidas.** As de hoje, mais as objeções que travam a venda:
    - Tem fidelidade?
    - Em quanto tempo a loja fica no ar? (resposta: contato no mesmo dia da contratação; com fotos, sabores e nomes
      dos pratos em mãos, a loja fica no ar em 2 dias)
    - Quem cadastra o cardápio?
    - Como é o suporte?
    - Já uso o aplicativo de delivery; posso usar os dois?
13. **Fechamento.**
    - O anel se fecha em volta do botão.
    - Um formulário curto (nome, loja, cidade, o que vende, WhatsApp) que, ao enviar, **vira uma mensagem pronta no
      WhatsApp comercial** (decisão 2), já com tudo preenchido. O número fica no portal (Vitrine); o padrão é o
      comercial informado em 04/12.
    - **Nunca fica sem botão.**
14. **Rodapé:** logo, links e contato.

**Também no plano:**

- **Barra fixa no celular.** Depois da primeira dobra, uma barra embaixo mostra "Testar grátis" e o WhatsApp.
- **Medição.** Contar os cliques nos botões, o uso da calculadora e do "monte uma pizza" e os formulários enviados.
  Os números ficam no próprio portal, sem cookies de terceiros. Sem isso não dá para saber se o bonito está vendendo.

---

## 5. Onde aplicar a marca (além da landing)

| Onde | O que muda |
|---|---|
| Página do produto | Logo, ícone da aba, imagem de compartilhamento com a logo, cores e letras |
| Nome do produto | O padrão "Delivery" vira "Forni" no servidor e no portal (hoje a página mostra "Delivery próprio") |
| Portal (admin.) e painel do grupo (grupo.) | Logo no login e no menu, ícone da aba, título da aba terminando em "· Forni" |
| Faixas de demonstração (sites vitrine e gestão de demonstração) | Símbolo e "Demonstração Forni" |
| Sites das lojas | Selo "Feito com Forni" no rodapé, **em todos os planos** (decisão 4) (assinatura em uma cor, 88 px, como pede o kit), com link para a landing; vira também um canal de aquisição |
| Gestão da loja | Assinatura pequena no login e no fim do menu; a marca da loja continua mandando |
| E-mails (fatura, atraso, código) | Logo em PNG no topo (e-mail não mostra SVG) |
| App do entregador (Android) | Ícone (símbolo sobre o creme), ícone de notificação (símbolo em uma cor) e nome. Exige gerar e assinar o APK de novo, **com a mesma chave** |
| Folha de QR das mesas e cupom da conta | Linha discreta "Feito com Forni" (opcional) |
| Vídeo do Salão | Refazer agora que a logo existe: voz cedar, música autoral e rodízio passando (ver PENDENTES.md) |

---

## 6. Fases

1. **Marca em todo lugar. Feita em 04/12.** Tudo da tabela acima, inclusive o selo nos sites das lojas. Ficaram de
   fora o APK (gerado quando for publicar, com a mesma chave) e a linha opcional na folha de QR e no cupom.
   - Código: `forni.js` prepara a marca no build (marcadores `<!--forni:nome-->` nas páginas, arquivos com hash em
     `dist/forni/`, servidos em `/_forni/`). O kit original está em `src/forni/`.
   - A imagem de compartilhamento sai de `node testes/og-produto.js` (com o servidor rodando).
   - Em produção: se o servidor tiver `PRODUTO_NOME=Delivery`, trocar para `Forni` (ou apagar a linha), e conferir
     o campo "Nome do produto" no portal, Vitrine.
2. **Base visual da landing. Feita em 04/12.**
   - Letras: títulos em Outfit, uma palavra em Fraunces itálico (tomate no claro, massa no escuro), texto em Jakarta.
   - Cores: verde e ouro saíram da página; ficaram só dentro das telas de exemplo (gestão, entregador, salão), que
     mostram o produto como a loja recebe, ainda com a letra das lojas (`--f-loja`).
   - Botão principal e dos planos: o ponto fica fora do anel e entra nele ao passar o mouse (no toque, já pronto).
   - Topo: timer de leitura na logo (o anel vira massa e o tomate vai cobrindo com a rolagem; o ponto dá a volta
     junto e, no fim da página, a logo está inteira de novo) e o menu marca com um ponto a seção na tela.
   - Rodapé novo: logo, frase, WhatsApp, colunas Produto e Contratar, e a logo gigante apagada com o ponto aceso.
   - As fontes passaram a sair do nosso servidor na fase 6. Ficou para a fase 3: refazer a imagem de
     compartilhamento com as letras novas e o slogan escolhido.
3. **Primeira dobra e assinaturas. Feita em 04/12.**
   - Topo: menu curto (Templates, Gestão, Salão, Preços, Dúvidas), botão "Testar grátis" e o WhatsApp só como ícone
     (some quando o portal não tem número).
   - Primeira dobra: título (a frase do portal), subtítulo novo, "Testar N dias grátis" (o N vem do portal) e
     "Montar uma pizza agora", e três garantias: zero comissão por pedido, loja no ar em 2 dias e a gente monta o
     cardápio. "Sem fidelidade" ficou de fora até ser confirmado.
   - Um celular só, com o site da pizzaria vitrine passeando, dentro do anel da marca (em massa), e o ponto virou o
     selo "0% de comissão". No celular, o aparelho já aparece na primeira tela.
   - Abertura: o anel se desenha a partir do ponto, o celular sobe de dentro e o ponto cai com mola (cerca de 1 s,
     o texto visível desde o primeiro quadro). Ao sair do topo, o anel cresce e o celular sobe mais devagar.
   - Porta do forno: o palco escuro dos templates chega por uma janela redonda que sobe da base da tela e abre até
     cobrir tudo, ligada à rolagem pelo CSS (sem isso, ou com "reduzir movimento", o palco só aparece).
   - Imagem de compartilhamento refeita: letras novas, o título lido da própria página, o anel e o selo.
   - Os botões "Testar grátis" ainda levam ao contato: o formulário que vira mensagem no WhatsApp é da fase 5.
4. **Seções em que a rolagem conta a história. Feita em 04/12.** Regra comum: só transform, opacity e clip-path;
   nada prende a rolagem (os palcos grudam com `position: sticky` dentro de um trilho alto e o progresso sai da
   posição do trilho, função `rolagem()` em `produto.js`); com "reduzir movimento", cada seção fica parada num
   estado que explica tudo sozinho.
   - **Templates:** no computador (largura a partir de 1000 px e altura a partir de 620 px), o palco gruda e a
     rolagem passa pelas 5 famílias de pizzaria (ou as da hamburgueria), uma parada por família, com a barra de cada
     família enchendo. O site da família seguinte já carrega por trás, então a troca não pisca. Clicar numa família
     rola até a parada dela. Abaixo disso (tablet em pé e celular), continua como antes: toque e passeio automático,
     com a faixa de famílias deslizando para o lado.
   - **Desenho:** a pizza se monta com a rolagem (queijo, depois os ingredientes caindo um a um, depois o fio) e o
     lanche empilha as camadas de baixo para cima. Ao tocar num sabor ou no forno, a rolagem solta e vale o toque.
   - **Gestão:** "uma noite na loja". A rolagem é o relógio, das 18h às 23h. Os pedidos são inventados no navegador
     (sempre os mesmos, cerca de 47 na noite, com pico às 20h15), andam de coluna e os números, as barras por meia
     hora e os sabores da noite sobem junto. A noite acaba antes do fim do trilho, então o fechamento do caixa
     (total, ticket médio, Pix, cartão e dinheiro) fica um trecho parado na tela. O quadro não usa mais
     `/api/produto/aovivo` (apagado na fase 6).
   - **Entrega:** o celular do cliente agora é desenhado em HTML (um iframe a menos na página) e anda junto com o do
     entregador: recebido, em preparo, no forno, a caminho (a moto anda no mapa dos dois) e entregue. No computador,
     uma linha do tempo no meio liga os dois.
   - **Salão:** o tablet da mesa, com moldura e faixa na cor do sinal, e o celular do garçom com o mapa das mesas. A
     rolagem passa por "pode trazer", "pausa" e "só doce", e os botões do tablet funcionam no toque.
   - Medidas para caber numa tela: no tablet e no celular, a gestão mostra 2 cartões por coluna (1 em telas baixas,
     como 360×640) e só os três números; a entrega põe os dois aparelhos lado a lado. Corrigido também um vazamento
     lateral do celular (o anel da primeira dobra crescendo ao sair).
   - Testado em 1440×900, 1024×768, 900×1100, 375×812 e 360×640: sem rolagem para o lado, sem cartão cortado e sem
     erro no console.
5. **Conversão. Feita em 04/12.**
   - **Calculadora da comissão** (seção "A conta da comissão", `#comissao`, logo depois das provas): o dono digita ou
     arrasta quanto vende por mês nos aplicativos e a taxa que paga. O quadro compara com a mensalidade do plano
     recomendado. Ao chegar na tela, a comissão conta de R$ 0 até o valor do mês, a diferença "cai" da barra do
     aplicativo até a barra do Forni e o total do ano aparece por último ("Ficaria na sua loja").
     - Quando a comissão sai mais barata que o plano, o quadro diz isso e mostra a partir de quanto por mês o site
       já se paga.
     - Sem preço cadastrado, mostra "mensalidade fixa" e quanto vai embora em um ano.
     - Se a pessoa mexe antes da animação, a animação para e vale o que ela digitou.
   - **Planos:** o do meio aparece escuro com a etiqueta "Recomendado"; cada plano mostra os dias de teste grátis e o
     botão "Testar o X". No Portal → Vitrine dá para escolher outro plano recomendado ou nenhum.
   - **Formulário que vira mensagem no WhatsApp** (seção de contato): nome, WhatsApp, loja, cidade, o que vende e
     plano. Se a pessoa usou a calculadora, a mensagem leva a conta dela. Ao enviar, o WhatsApp abre com o texto
     pronto. O número é o comercial do Portal → Vitrine; vazio, usa o (17) 99230-1855. Ao lado, os passos (mensagem,
     contato no dia, loja no ar em 2 dias, dias grátis).
     - Clicar em qualquer "Testar" ou num plano já leva ao formulário com o plano escolhido.
     - Fechamento: o anel da marca se fecha em volta do botão quando o formulário entra na tela.
   - **Portal → Interessados** (só administrador): cada envio fica guardado (tabela `interessados` no banco de
     controle), com a conta da calculadora e de onde a pessoa veio. A lista tem situação (novo, conversando, cliente,
     descartado), nota e um atalho para o WhatsApp da pessoa.
     - O mesmo WhatsApp em menos de um dia atualiza a linha em vez de criar outra.
     - O envio tem limite por endereço e um campo escondido contra robôs.
   - **Barra fixa no celular:** "Testar grátis" e WhatsApp no rodapé da tela. Some na primeira dobra, no contato e
     enquanto a pessoa digita.
   - **Dúvidas:** novas no topo: comissão, prazo de 2 dias, quem cadastra o cardápio, se dá para usar junto com o
     aplicativo.
   - Testado em 1440×900, 900×900 e 375×812: sem rolagem para o lado e sem erro no console. Envio, lista no portal
     (mudar situação, nota, apagar) e escolha do plano recomendado testados de ponta a ponta.
   - **Falta, depende de você:**
     - Preços: os planos estão com R$ 0 no portal, então a página mostra "Sob consulta" e a calculadora usa
       "mensalidade fixa". Basta pôr os preços em Portal → Planos.
     - As dúvidas "Tem fidelidade?" e "Como é o suporte?" não entraram, para não prometer o que não foi decidido.
     - O slogan.
6. **Medição, desempenho e teste em Android barato. Feita em 04/12.**
   - **Fontes servidas por nós:** Outfit, Plus Jakarta Sans, Fraunces itálico e a Fraunces das telas das lojas, só o
     alfabeto latino, ficam em `src/produto/fontes/` (licença SIL OFL, ver `LICENCAS.txt`) e saem com hash em
     `/_produto/`. A página não chama mais o Google. As três do topo são pré-carregadas (81 KB). Cada uma tem uma
     reserva do aparelho (Arial ou Roboto; Times, Georgia ou Noto Serif) acertada para ocupar o mesmo espaço: se a
     página aparecer antes da fonte, a troca não muda nenhuma linha. O salto de layout ao carregar (CLS) caiu de
     0,26–0,51 para 0.
   - **Rolagem no Android barato** (simulado: 360×640, processador 6 vezes mais lento, 4G lento):
     - tudo o que acompanha a rolagem (timer da logo, desenho, gestão, entrega, salão) lê e escreve numa fila só,
       uma vez por quadro. Antes, um lia enquanto outro escrevia, e o navegador refazia o layout várias vezes no
       mesmo quadro;
     - o timer da logo só escreve quando o arco anda meio pixel;
     - o desenho só mexe nas peças que mudaram;
     - a gestão remonta os cartões no máximo a cada 120 ms (o relógio continua andando a cada quadro);
     - o ponto "ao vivo" e o destaque do pedido novo animam só transform e opacity, e os cartões perderam o
       `will-change`;
     - no toque, os sites dentro das molduras só começam a carregar com a rolagem parada.
     - Resultado na página inteira: quadros engasgados de 20,5% para 10,7–16,1% e tempo em tarefas longas de
       ~17 s para ~9,5–13 s. Por seção: gestão de 4,1 s para 1,5–3,7 s e desenho de 2,6 s para 0,7–1,3 s. As faixas
       são de rodadas diferentes: esta máquina varia muito com o que mais está aberto (uma rodada com o navegador do
       painel ocupado deu 45%).
   - **Carga** (celular médio simulado, processador 4 vezes mais lento, 4G lento): o conteúdo principal (o título)
     aparece em ~1,8–2,5 s, no limite da meta de 2,5 s (a última mediana foi 2,52 s). O tempo bloqueado (TBT)
     ainda varia muito nesta máquina (0,6 a 2,3 s). Ele pesa porque a gestão e a entrega não podem pular o layout fora da tela: os palcos grudam
     (`position: sticky`). A nota do Lighthouse não foi tirada; o TBT alto deve segurar a nota abaixo de 90.
   - **Medição (Portal → Resultados, só administrador):** sem cookie e sem nada de quem visitou. Uma visita é uma
     aba aberta e conta uma vez cada coisa: abriu a página, celular ou computador, de onde veio (o `utm_source` do
     link ou o site que mandou para cá), as seções que passaram pelo meio da tela, as que a pessoa mexeu
     (calculadora, templates, monte uma pizza, desenho, entrega, salão, dúvidas), os botões que importam (testar,
     WhatsApp, planos, abrir em tela cheia, gestão por dentro) e o formulário (começou, deu erro, mandou).
     - A página manda os nomes com `sendBeacon` para `POST /api/produto/evento` (`vitrine.js`), que soma 1 no
       contador do dia (tabela `produto_eventos` no banco de controle, horário de Brasília). Só aceita nomes de uma
       lista, da própria página e com limite por endereço. O IP só passa por esse limite, como no formulário, e não
       fica na medição. Robôs e navegadores automatizados não contam.
     - A tela mostra o período (7, 30 ou 90 dias), os números principais com a comparação com o período anterior,
       as visitas por dia (com a tabela dia a dia), até onde as visitas chegaram, o que mexeram, os botões e de onde
       vieram.
     - **Para a equipe não inflar os números:** abrir uma vez em cada aparelho a página com `?medir=0` (e `?medir=1`
       para voltar a contar). O link está na própria tela.
   - `/api/produto/aovivo` e o código dele saíram do `vitrine.js`.
   - **Teste de desempenho:** `node testes/desempenho-produto.js [endereço] [celular|barato|pc] [vezes]`, com o
     servidor rodando. Abre um Chrome sem janela, mede a carga e rola a página com gestos de verdade. Opções:
     `SO_CARGA=1` (só a carga), `DETALHE=1` (cada salto de layout e cada tarefa longa), `TRACO=1` ou `2` (o que
     pesa em cada tarefa: layout, estilo, script), `SECAO=<id>` (rola só uma seção) e `REDUZ=1` (reduzir
     movimento). Nesta máquina o antivírus (Kaspersky) abre e altera o tráfego do navegador; o script passa por um
     desvio interno (`SEM_REPASSE=1` desliga).
   - Testado no navegador em 1280×800 e 375×812 (com toque): fontes, desenho montando e soltando no toque, forno,
     noite da gestão, ponto ao vivo, molduras no celular e a medição de ponta a ponta (página → banco → portal), sem
     erro no console. Os contadores do teste foram apagados.
   - **Falta:** abrir num Android barato de verdade (a simulação não substitui) e os itens da fase 5 que dependem
     de você (preços, fidelidade, suporte e o slogan).

Cada fase é testada no navegador, no computador e no celular, antes da próxima.

---

## 7. Decisões (respondidas em 04/12)

1. **Preços na página:** mostrar. Os valores vão ser repensados depois; a página lê os planos do portal.
2. **Botão principal:** formulário que vira uma mensagem pronta no WhatsApp comercial, com as informações
   preenchidas. O cadastro sozinho, com teste grátis automático, fica para depois.
3. **Prova social:** não entra.
4. **Selo "Feito com Forni":** em todos os planos. Feito.
5. **Slogan:** "No ponto" é simples demais; escolher um mais marcante. Candidatos:
   - **"O delivery é seu. O lucro também."** (recomendado: fala da comissão, que é a dor que vende, e serve para
     pizzaria e hamburgueria)
   - "O delivery mais bonito da cidade é o seu." (puxa o design, que é o diferencial que a página quer provar)
   - "Seu forno. Sua marca. Seu lucro."
   - "Quem tem forno, tem Forni." (brinca com o nome; bom para anúncio e adesivo)
   - "Chega de dividir a pizza com o aplicativo." (título de anúncio ou de seção, não slogan: só fala de pizza)
6. **Prazo:** contato no mesmo dia da contratação; com fotos, sabores e nomes dos pratos em mãos, **loja no ar em 2
   dias**.

## 8. Depois do comparativo (06/12)

Decisões do dono em `PLANO-MELHORIAS.md`; o que mudou na página:

- **Slogan escolhido: "Seu forno. Sua marca. Seu lucro."** (não colide com Brendi nem Mesaê). É a frase padrão
  (`FRASE_PADRAO` em `vitrine.js`), uma frase por linha, com o destaque numa etiqueta tomate em Outfit. A Fraunces
  itálica saiu da primeira dobra (e do pré-carregamento); continua só nos títulos de baixo.
- **Primeira dobra longe da receita da Mesaê:** no lugar dos checks, o contrato em números (2 dias, 0 de fidelidade,
  10h–23h); o celular ao vivo fica num palco escuro, o forno; "planos a partir de" com o preço do portal.
- **Preços publicados** (Casa 89,90; Casa Cheia 149,90; Rede 149,90 por loja; Salão 59,90/89,90/129,90; Rodízio
  49,90): valores iniciais em `saas.js` e `recursos.js`; a página lê planos e adicionais do portal.
- **Calculadora:** 12% padrão, atalhos sem nome de aplicativo (12%, 23%, 10,9%), ticket médio, cupons bancados,
  ponto de empate em pedidos e cenários de 10/20/30% com o ganho líquido do plano recomendado.
- **FAQ:** comissão, fidelidade, suporte (10h–23h todo dia), "tem app?", restaurante e dados dos clientes.
- **Termos de uso e Política de privacidade** em `/termos` e `/privacidade` (`src/produto/termos.html`,
  `privacidade.html`, casca `legal.html`), marcadas como minuta para revisão jurídica, com os campos [CNPJ],
  [endereço], [razão social], [cidade/UF], encarregado e hospedagem para o dono completar. Link "Privacidade" ao
  lado do selo no rodapé dos sites das lojas (`<!--forni:privacidade-->`).
- **Vitrine:** pizzaria no template Clássico · Napoli e hamburgueria no Urbano · Grafite, com logo próprio; a vitrine
  tira as etiquetas "exemplo" e os bairros de exemplo do cardápio modelo.
