# Consumo local: módulos Salão e Rodízio

Plano elaborado com o dono em 03/12/2026, para construir depois do ok. Até aqui o produto atende 100% delivery; estes
dois módulos levam o mesmo sistema para dentro da loja. São **adicionais**: ligados por empresa no portal, cobrados à
parte do plano.

## Decisões do dono

| Assunto | Decisão |
|---|---|
| Canais | QR Code na mesa (celular do cliente) **e** tablet na mesa; os dois com o mesmo motor |
| Pedido da mesa | Vai **direto para a cozinha**, sem o garçom confirmar |
| Pagamento | Tudo no caixa: o garçom fecha a conta, imprime e leva à mesa; cobra na maquininha |
| Maquininha | Fase 1 funciona com qualquer uma (valor digitado). Integração com operadoras é fase posterior, pela que os clientes mais usarem |
| Nota fiscal | **Não emitimos.** As lojas emitem em outro sistema; a conta impressa diz "não é documento fiscal" |
| Cardápio | Um só, com ajustes do salão por item: "só delivery / só salão / os dois" e "preço no salão" opcional |
| Taxa de serviço | Entra automática na conta; o garçom tira se o cliente recusar (fica registrado quem tirou) |
| Tablet | A loja compra o próprio. Roda **pelo navegador** (sem app para instalar), com o guia de fixação de tela do Android |
| Rodízio | Módulo próprio, por cima do Salão |
| Cobrança | Adicionais: **Salão** por faixa de mesas e **Rodízio** com valor fixo por cima. Preços editáveis no portal |
| Quem ativa | O admin do portal liga e desliga. Na gestão, o lojista vê o módulo com **"Quero ativar"**: avisa o portal e já libera 30 dias de teste |
| Vídeo final | Comercial, para vender a lojistas, com **narração por voz sintética da OpenAI** (chave em `dados/video/openai.env`, fora do Git) |

## Padrões que sigo (não perguntados; diga se quiser outro)

**Mesa e conta**
- A mesa tem um QR fixo com um código aleatório (não dá para adivinhar a mesa vizinha trocando um número). A gestão
  imprime a folha de QR com a marca da loja (um por mesa, com o número grande) e pode gerar um código novo se um QR vazar.
- O primeiro pedido numa mesa livre **abre a conta sozinho**; no mapa ela pisca como "aberta pelo cliente" e na
  cozinha o pedido vem com o selo "1º pedido da mesa". Trote: o garçom cancela com um toque.
- Fora do horário de funcionamento o QR mostra o cardápio, sem botão de pedir.
- O cliente da mesa não precisa de conta nem de nome; pode pôr um apelido no pedido ("do João") para o garçom.
- Botões na mesa: **chamar garçom** e **pedir a conta**. Os dois aparecem no mapa e na página do garçom com som.
- Conta: várias rodadas, transferir de mesa, juntar mesas, pagar com várias formas e "dividir por N pessoas" (só o
  cálculo). Dividir item por item fica para a fase de pagar pelo celular.
- Cancelar item: o garçom cancela enquanto não foi para o forno; depois disso, só o admin, com motivo.
- Taxa de serviço: 10% padrão, percentual editável por loja, sobre todo o consumo (rodízio incluído).

**Cozinha, bar e garçom**
- Pedido de mesa entra na mesma fila (quadro e Modo TV) com o selo "Mesa 7". Etapas: novo → preparo → forno →
  pronto para servir → servido. Quando fica pronto, o garçom é avisado.
- Cada categoria do cardápio tem um **setor**: cozinha ou bar. Bebidas não vão para a cozinha: aparecem para o
  garçom/balcão.
- **Página do garçom** (`/garcom`), no celular ou na maquininha smart que tenha navegador: mapa de mesas, avisos,
  lançar pedido, abrir rodízio, fechar e imprimir conta. Entra com o login da equipe.
- **Perfil "garçom" na equipe** (hoje só existe admin/não admin): vê só a página do garçom; não mexe em cardápio,
  preços nem relatórios.
- Aviso no celular do garçom com a tela apagada usa o mesmo aviso do site (push), que exige https: funciona no
  servidor publicado; na rede local só com a página aberta.
- Conta impressa pela impressão do navegador em bobina de 58 ou 80 mm (térmica USB ou Bluetooth, ou a da maquininha
  quando o navegador dela imprime).

**Tablet**
- Página `/mesa` em tela cheia, pareada na gestão por QR (o tablet fica preso àquela mesa até ser despareado).
- Tela de descanso com fotos e promoções; volta ao início após 2 minutos sem toque; tela sempre acesa (só em https).
- Sair do modo mesa pede o PIN da loja. A gestão traz o passo a passo da "fixação de tela" do Android e a especificação
  mínima (Android 10+, 8 a 10 polegadas, carregador no suporte).

**Rodízio**
- O garçom abre o rodízio informando adultos e crianças; só então a mesa pede sabores.
- O cliente pede o sabor (QR ou tablet) e a fatia vai para a mesa. A cozinha vê os pedidos **agrupados**
  ("calabresa: mesas 3, 7 e 9 → 1 pizza"). Casa que serve com garçons circulando usa só a contagem e a cobrança.
- Preço por pessoa numa tabela por dia da semana e turno (almoço, jantar); crianças por faixa de idade.
- A loja escolhe quais itens do cardápio entram no rodízio (doces inclusive). Bebidas e sobremesas especiais são
  cobradas à parte, com preço normal.
- No máximo 2 sabores aguardando por mesa (editável). Sem taxa de sobra.
- Só para empresas do tipo pizzaria; a hamburgueria tem o Salão, sem rodízio.

**Relatórios**
- Vendas por canal ganham "Salão" e "Rodízio"; ticket médio por mesa e por pessoa, tempo médio de mesa, taxa de
  serviço por garçom, quantas vezes a taxa foi retirada, pessoas no rodízio, fatias por pessoa e sabores mais pedidos.
- O fechamento do dia mostra os totais por forma de pagamento, para lançar no sistema fiscal da loja.

## Ativação pelo portal: o que existe e o que falta

Analisei o sistema atual antes de fechar o plano. Hoje os recursos do plano (`appEntregador`, `maxEntregadores`)
**só aparecem na vitrine**: a loja não os confere (a única trava real é a do domínio próprio). A fatura é só o preço
do plano. A equipe só tem "admin ou não". Para o módulo ser de fato ligável e cobrável, entra na construção:

1. **Banco de controle**: tabela de adicionais (nome, descrição, faixas de mesas e preços, ativo) e a situação de cada
   empresa em cada adicional (pedido, em teste até, ativo, desligado; faixa contratada), tudo no registro de ações.
2. **Portal**: tela de adicionais (preços e faixas), e na empresa: ligar/desligar, escolher a faixa, dar ou estender
   teste. Uma fila de **pedidos de ativação** vindos da gestão, com aviso por email ao operador.
3. **Fatura mensal**: plano + adicionais ativos fora do teste, com a descrição separando cada parte. Adicional ligado
   no meio do mês começa a ser cobrado na fatura seguinte (sem proporcional). Grupo (plano Rede): por loja.
4. **Loja confere de verdade**: o servidor recusa as rotas do salão/rodízio quando o módulo está desligado (não é só
   esconder o menu), e respeita o limite de mesas da faixa ("sua faixa permite 15 mesas; peça para ampliar").
5. **Desligar** (ou fim do teste sem contratar): os dados ficam guardados; o QR passa a mostrar só o cardápio
   ("pedidos pela mesa indisponíveis, chame o garçom"); contas já abertas ainda podem ser fechadas.
6. **Empresa suspensa**: salão segue a regra atual (só leitura).
7. **Vitrine** (página do produto): seção dos módulos novos, e a **gestão de demonstração** simula mesas e rodízio.

## Vídeo de apresentação (no fim da construção)

- Comercial, 16:9 em 1080p, uns 2 a 3 minutos. Narração em português do Brasil gerada pela OpenAI (texto para voz),
  com legendas na tela para funcionar no mudo. Sem música (evita problema de licença; dá para pôr uma trilha que você
  escolher). Leva o nome do produto (Forni), sem mostrar domínio ainda não registrado.
- Roteiro: o problema (filas, garçom correndo, erro na comanda) → QR na mesa → pedido chegando na cozinha → garçom
  chamado no celular → rodízio com sabores agrupados → tablet na mesa → fechar conta com a taxa e imprimir → mapa de
  mesas e relatórios → ativação pelo portal (para o lojista: "peça e teste 30 dias") → encerramento.
- Gravado com as ferramentas de `dados/video` e empresas de teste (teste-video-*), nunca com dados da Pereira.
- O roteiro narrado vem para sua aprovação antes de gerar a voz.

## Ordem de construção

1. Base dos adicionais: banco de controle, portal, fatura, conferência na loja, "Quero ativar" na gestão.
2. Salão: mesas e QR, conta e rodadas, setores, página do garçom e perfil garçom, taxa de serviço, cardápio do salão,
   conta impressa, mapa de mesas, relatórios.
3. Rodízio.
4. Tablet (`/mesa`).
5. Vitrine, gestão de demonstração, testes automáticos e documentação (este arquivo, SAAS.md, PENDENTES.md).
6. Vídeo.

Depois (fora desta etapa): integração com maquininhas, pagar pela mesa no celular, dividir item por item.

## Como ficou (construído em 03/12/2026)

O que mudou em relação ao plano acima:

- **Tablet**: em `/tablet` (não `/mesa`), pareado por um **código de 6 números** gerado na gestão (Salão → Mesas →
  Parear tablet; vale 15 minutos). O tablet guarda um cookie e fica preso à mesa até ser despareado. Sair do modo mesa
  pede o PIN da loja (Salão → Ajustes).
- **Setor** (cozinha ou bar) fica **em cada item**, não na categoria: bebida vai para o bar sozinha; dá para mudar item
  por item no editor do cardápio ("Preparado no"). Uma rodada com comida e bebida vira dois pedidos.
- **Aviso no celular do garçom com a tela apagada (push)** não foi feito: o garçom recebe os chamados com a página
  aberta (som, vibração e a mesa piscando). Fica na lista de pendências.
- **Limites do plano valem de verdade** (pedido do dono durante a construção): entregadores (o N+1º não pareia, não
  começa jornada e não é cadastrado/reativado), app do entregador (sem ele: sem o APK, sem rastreio ao vivo — a
  posição nem é guardada — e a página /motoboy funciona sem GPS), domínio próprio (fora do plano, o domínio não
  responde e o site usa o endereço do sistema), painel do grupo (403 sem o recurso) e mesas da faixa do Salão.
  O plano que vale é o do grupo quando a empresa está num grupo com plano.

### Onde está cada parte

| Parte | Arquivo |
|---|---|
| Conta dos recursos de cada empresa (plano + adicionais) | `recursos.js` |
| Catálogo de adicionais, situação por empresa, pedido de ativação, fatura com linhas | `saas.js` (tabelas `adicionais`, `empresa_adicionais`; `faturas.itens`) |
| Mesas, contas, rodadas, rodízio, tablet, relatório (servidor) | `salao.js` (tabelas `mesas`, `contas_mesa`; `pedidos.mesa_conta_id`) |
| Cardápio do salão (canal, preço no salão), página da mesa, papel garçom | `loja.js`, `cardapio.js`, `equipe.js` |
| Site no modo mesa e tablet | `src/app.js`, `src/lanches/lanches.js` |
| Página do garçom | `src/garcom/` → `dist/garcom.html` |
| Gestão (Salão, cardápio, equipe, quadro, entregadores) | `src/gestao/` |
| Portal (Adicionais, recursos e limites da empresa) | `src/saas/portal.js` |
| Vitrine: seção na página do produto e salão simulado na gestão de demonstração | `src/produto/`, `vitrine.js` |

### Como usar

1. **Ligar para uma loja**: Portal → Adicionais (ou Portal → empresa → Recursos e limites) → dar teste, ativar,
   escolher a faixa de mesas, desligar. Ou o lojista toca em "Quero ativar" na gestão: ganha 30 dias de teste na hora
   (só na primeira vez) e o portal recebe o pedido (email para Portal → Cobrança → "Email que recebe os pedidos de
   ativação"). Desligar o Salão desliga o Rodízio. Fim do teste sem contratar: desliga sozinho (rotina de hora em hora).
2. **Cobrança**: o adicional ativo entra na fatura a partir do mês seguinte ao fim do teste (sem proporcional), numa
   linha própria. Preços e faixas em Portal → Adicionais (começam em R$ 0: defina antes de vender).
3. **Na loja**: Salão → Mesas (criar, imprimir a folha de QR, parear tablet), Ajustes (taxa de serviço, PIN do tablet),
   Rodízio (preços por dia e turno, crianças, sabores, máximo de fatias aguardando). Cardápio: "Onde aparece",
   "Preço no salão" e "Preparado no". Equipe: papel **Garçom** (entra direto em `/garcom`).
4. **Garçom**: `<site da loja>/garcom`, no celular ou na maquininha com navegador. Conta impressa pelo navegador em
   bobina de 58 ou 80 mm.
5. **Vitrine**: para a gestão de demonstração mostrar o salão, ligue o Salão (e o Rodízio, na pizzaria) nas empresas
   vitrine pelo portal; o simulador abre mesas, faz rodadas e fecha contas enquanto alguém olha. A mesa da vitrine
   não aceita pedido de verdade.

### Testes

- `node testes/salao-api.js [empresa]` — teste de ponta a ponta da API (servidor rodando): ativação pela gestão,
  garçom barrado na gestão, mesas e limite da faixa, pedido pelo QR com preço do servidor e bebida no bar, toque
  repetido, chamado, rodadas do garçom, rodízio (preço por idade, fila por sabor, limite de fatias), juntar mesas,
  taxa retirada, fechamento com troco, relatório, tablet (código, PIN) e módulo desligado. Use `teste` (pizzaria) e
  `hamburgueria-do-ze`; nunca a empresa de produção. Devolve os módulos da empresa como estavam.
- `node testes/prepara-salao.js [empresa]` — deixa uma loja de teste pronta para ver as telas (módulos em teste,
  8 mesas, sessões de admin e de garçom, PIN do tablet 1234).

## Rodízio "passando nas mesas" (aprovado em 04/12/2026)

Segundo modelo de rodízio, pedido pelo dono: os garçons andam pelo salão com a pizza na mão e oferecem o sabor; a
mesa aceita ou não. A loja escolhe em Salão → Rodízio: **pedido pela mesa** (o modelo que já existia), **passando nas
mesas** ou **os dois**. A cobrança não muda (preço por pessoa, crianças por idade, turno).

Decisões do dono:

- **O garçom não marca fatia** servida: com a pizza na mão, nenhum toque a mais.
- **A mesa pode pedir um sabor** pelo QR ou pelo tablet: entra na fila do forno (a mesma "Cozinha do rodízio") e, quando
  sai, o aviso diz para qual mesa levar. Continua valendo o máximo de sabores aguardando.
- **Sinal da mesa com três estados**, no lugar da plaquinha: **Pode trazer** (verde, o padrão ao abrir o rodízio),
  **Pausa** (vermelho) e **Só doce** (marrom). O cliente muda no QR ou no tablet; o garçom também muda pelo celular.
  O **tablet fica destacado de longe**: moldura grossa da cor do sinal em volta da tela e uma faixa com o nome do sinal,
  inclusive na tela de descanso. No celular do cliente (QR) dá para mudar o sinal do mesmo jeito, mas sem a moldura
  (o celular fica no bolso): quem vê é o garçom, no mapa.

Como funciona:

- **Forno** (gestão → Salão → Cozinha do rodízio): mostra os pedidos das mesas agrupados por sabor, o que está
  **passando agora** (o que saiu do forno nos últimos minutos) e a **sugestão do próximo sabor**: primeiro os pedidos
  das mesas; depois um doce, se houver mesa em "só doce" e nenhum doce passou há pouco; depois a **rotação** que o
  dono montou (pulando o que acabou de passar). Um toque em **Saiu do forno** em qualquer sabor avisa os garçons e
  deixa prontos os pedidos daquele sabor.
- **Garçom**: escolhe o sabor **na minha mão**; o mapa destaca as mesas que podem receber (verde; marrom só com
  doce), aponta as que pediram aquele sabor e apaga as que estão em pausa. Aviso na tela a cada fornada.
- **Gestão → Salão → Rodízio**: modelo, rotação dos sabores (ordem) e quais sabores contam como doce (padrão: a
  categoria "Doces").
- **Relatório**: pizzas assadas por sabor, pedidos das mesas e o tempo até sair, e quanto tempo as mesas ficaram em
  pausa e em "só doce".

### Como ficou (construído em 04/12/2026)

- **Servidor** (`salao.js`): `config.rodizio.modelo` (pedido | passando | ambos; padrão pedido, nada muda para quem
  já usa), `rotacao` e `doces`; o sinal fica em `contas_mesa.rodizio` (`sinal`, `sinais` com o histórico); tabela
  `rodizio_fornadas` (cada "Saiu do forno"). Rotas: `POST /api/mesa/:token/sinal`, `POST /api/salao/contas/:id/sinal`,
  `GET /api/salao/rodizio/forno` (fila, passando, sinais, sugestão) e `POST /api/salao/rodizio/fornada` (a antiga
  `/pronto` faz o mesmo). O aviso aos garçons vai pelo evento `salao` com `tipo: 'fornada'`.
- **Mesa e tablet** (`src/mesa.js`, `src/pedidos.css`): faixa do sinal no topo, três botões na folha do Rodízio,
  "Passando agora"; no tablet, moldura e faixa grandes na cor do sinal, também na tela de descanso.
- **Garçom** (`src/garcom/`): barra "Na minha mão" com busca (o que acabou de sair do forno primeiro), mapa com o
  sinal de cada mesa, destaque de quem pode receber e "PEDIU!" (vale também pelos 15 minutos depois da fornada),
  botões de sinal na conta e aviso grande a cada fornada com "Estou com ela".
- **Gestão** (`src/gestao/salao.js`, `gestao.html`): Rodízio → modelo, rotação (arrastar, subir, descer) e doces;
  Cozinha do rodízio → tela do forno (próximo sabor, pedidos das mesas, sinal das mesas, passando agora, outro sabor,
  tela cheia); mapa com o selo do sinal; relatório com pizzas assadas por sabor, tempo até sair e tempo em pausa /
  só doce.
- **Vitrine**: a pizzaria de demonstração usa "os dois"; as mesas mudam o sinal e o forno solta uma pizza por minuto.
- **Testes**: `testes/salao-api.js` ganhou a parte "7b" (modelo, sinal, forno, sugestão de doce, fornada, mapa,
  relatório): 71 verificações na pizzaria, 44 na hamburgueria.
- Fica para depois: desfazer uma fornada registrada por engano (hoje o toque em "Outro sabor" registra na hora).
