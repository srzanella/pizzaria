# SaaS: várias empresas no mesmo sistema

Plano fechado em 28/11/2026, para construir numa única etapa depois do ok. A Pizzaria Pereira deixa de ser a única:
vira a empresa nº 1 de um produto que atende pizzarias e hamburguerias.

## Decisões do dono

| Assunto | Decisão |
|---|---|
| Nome e domínio do produto | Ainda em aberto: configuráveis (`PRODUTO_NOME`, `DOMINIO_BASE`), trocados sem mexer no código |
| Endereço de cada empresa | Subdomínio automático (`pereira.DOMINIO_BASE`) + domínio próprio opcional |
| Banco de dados | Um banco por empresa no mesmo PostgreSQL (`CREATE DATABASE`), conexão guardada por empresa |
| Servidor | Um só sistema atende todas e descobre a empresa pelo endereço (Host) |
| Cobrança | Faturas mensais com baixa manual + Mercado Pago (Pix e boleto, baixa automática pelo webhook), ligado quando a chave da API for colocada no portal |
| Planos | Casa, Casa Cheia e Rede já criados; preço, recursos e limites editáveis no portal |
| Atraso | Email no vencimento, aviso na gestão após 3 dias, suspensão automática após 10 dias; prazos editáveis |
| Grupos | Uma fatura para o grupo (preço por loja do plano Rede) e painel do grupo com todas as lojas, abrindo a gestão de cada uma sem novo login |
| Hamburguerias | Entram com site próprio: lanches da casa personalizáveis (tirar ingrediente, adicionais pagos, ponto da carne, observação) e combos com preço fechado |
| Visual do lanche | Desenho em camadas a partir dos ingredientes (como a pizza), foto opcional |
| Marca da empresa | Logo (horizontal e quadrado), cor principal e de destaque, frase do topo, história e perguntas frequentes, editados na gestão |
| App do entregador | Um app para todas as empresas; o QR Code do pareamento leva o endereço da empresa |
| Operadores do portal | Papéis admin (tudo) e suporte (ver e "entrar como" na gestão de uma empresa), tudo registrado |
| Produção | Migração automática no primeiro `publicar`: cria o banco de controle e cadastra a Pereira apontando para o banco atual, sem mover dados; o endereço atual dela vira o domínio próprio |

## Padrões que sigo (não perguntados)

- **Teste local**: empresas em `NOME.localhost:8090` e o portal em `admin.localhost:8090` (o navegador já entende
  `*.localhost`). A Pereira continua também em `localhost:8090`.
- **Primeiro operador**: criado na primeira subida com senha aleatória gravada em `DADOS/senha-inicial-operador.txt`;
  esqueceu a senha: `node saas.js senha <login>` (igual à equipe).
- **Empresa suspensa**: o site mostra "temporariamente indisponível" com o WhatsApp da loja; a gestão abre só para
  leitura, com o aviso da fatura e o link de pagamento.
- **Faturas**: geradas todo mês no dia de vencimento de cada empresa (padrão dia 10); empresa nova ganha 14 dias de
  teste grátis (editável). Email do SaaS configurado no portal (no Docker local, a caixa de teste Mailpit).
- **Domínio próprio**: o portal mostra o registro de DNS a criar e confere; o Caddy só emite HTTPS para domínios
  cadastrados (rota de permissão no sistema).
- **Painel do grupo**: em `grupo.DOMINIO_BASE`, com login próprio do dono do grupo.
- **App do entregador**: pacote novo e neutro, `app.entregador.delivery` (não depende do nome do produto, que ainda vai
  mudar; o pacote é permanente por causa da verificação do Android). Os entregadores da Pereira reinstalam uma vez.
  Só dá para testar de verdade num Android; testo o fluxo pelo app web.
- **Cardápios modelo**: pizzaria (o da Pereira, sem preços próprios dela) e hamburgueria (lanches, adicionais, combos).
- **Base do IBGE**: passa para o banco de controle, compartilhada por todas as empresas.
- **Mercado Pago**: testado com o Mercado Pago simulado (como fiz com o WhatsApp), não com a conta real.

## Como fica

```
 cliente ──► pereira.DOMINIO  ou  pizzariapereira.com.br ─┐
 equipe  ──► .../gestao                                    ├─► sistema (Node) ── empresa pelo Host ──► banco da empresa
 grupo   ──► grupo.DOMINIO ───────────────────────────────┤        │
 você    ──► admin.DOMINIO ───────────────────────────────┘        └─► banco de controle (empresas, planos, grupos, faturas)
```

- **Banco de controle**: empresas, domínios, planos, grupos e seus usuários, faturas e pagamentos, operadores e
  registro de ações, base do IBGE.
- **Banco de cada empresa**: pedidos, clientes, contas, equipe, entregadores, cardápio, fotos, marca.
- **Avisos ao vivo**: um único `LISTEN` no banco de controle, com a empresa no aviso.
- **Conexões**: pool pequeno por empresa, aberto na primeira visita e fechado quando fica ocioso.

## Ordem de construção (uma etapa só, nesta ordem)

1. Base multiempresa: banco de controle, empresa pelo Host, pool por empresa, avisos com a empresa, Pereira nº 1.
2. Portal gestor: operadores e papéis, empresas (criar com banco, admin e cardápio modelo; suspender; domínio
   próprio; entrar como), registro de ações.
3. Marca por empresa: logo, cores e textos na gestão; página sem nada fixo da Pereira.
4. Site de hamburgueria: modelo de cardápio, lanches personalizáveis, combos, desenho em camadas, conferência de preço
   no servidor.
5. Planos e cobrança: planos, faturas, baixa manual, Mercado Pago (Pix e boleto, webhook), avisos e suspensão.
6. Grupos: cadastro, fatura do grupo, painel consolidado com acesso às lojas.
7. App do entregador único com pareamento pelo QR Code.
8. Migração de produção no `publicar`, Caddy com HTTPS sob demanda, documentação (SERVIDOR.md, PENDENTES.md).

## Como usar (construído em 28/11/2026)

### Endereços

| O quê | Local (Docker) | Produção |
|---|---|---|
| Portal gestor | http://admin.localhost:8090 | https://admin.DOMINIO_BASE |
| Painel dos grupos | http://grupo.localhost:8090 | https://grupo.DOMINIO_BASE |
| Site de uma empresa | http://<empresa>.localhost:8090 | https://<empresa>.DOMINIO_BASE ou o domínio próprio |
| Gestão de uma empresa | .../gestao no endereço dela | idem |
| Pereira (empresa nº 1) | http://localhost:8090 (e pereira.localhost:8090) | o domínio de sempre |

Enquanto o produto não tem nome nem domínio, a produção usa o domínio da Pereira como base (`DOMINIO_BASE` vazio =
`DOMINIO`): portal em `admin.pizzariapereira.com.br`, empresas em `<empresa>.pizzariapereira.com.br`. Para isso o DNS
precisa dos registros A de `admin`, `grupo` e `*` (curinga). Quando houver nome:
`node servidor/servidor.js publicar --dominio-base produto.com.br --produto "Nome"`.

### Primeiro acesso ao portal

- Local: usuário `admin`, senha em `dados/senha-inicial-operador.txt` (ou `OPERADOR_SENHA_INICIAL` no `.env`).
- Produção: seção "Portal gestor" do `CREDENCIAIS-SERVIDOR.md`. No primeiro acesso o portal pede uma senha nova.
- Esqueceu: `node saas.js senha admin` (local) ou `node servidor/servidor.js operador admin` (produção).

### Criar uma empresa

Portal → Empresas → **Nova empresa**: nome, endereço (vira o subdomínio), tipo de cozinha, plano, grupo, responsável,
email das faturas, WhatsApp, endereço da loja e cor. Em 1 ou 2 segundos o sistema cria o banco `emp_<endereço>`, as
tabelas, o primeiro administrador (senha provisória mostrada **uma vez**), o cardápio modelo (modo teste ligado) e a
marca. Passe ao responsável o endereço da gestão, o usuário e a senha; ele ajusta o cardápio (Cardápio e site), a marca
(Configurações → Marca e site) e desliga o modo teste (Configurações → Pizzaria/Loja e pedidos).

### Cobrança

- **Planos** (Portal → Planos): defina os preços de Casa, Casa Cheia e Rede. Preço R$ 0 = sem fatura.
- **Faturas**: saem sozinhas no começo do mês (a rotina roda de hora em hora), com vencimento no dia de cada empresa;
  empresa nova tem teste grátis (14 dias, editável). Grupo: uma fatura (Rede: preço × lojas).
- **Atraso**: email no vencimento; aviso no topo da gestão da empresa a partir do 3º dia; suspensão automática no 10º
  (site "temporariamente indisponível", gestão só leitura). Pagou → volta sozinha. Prazos em Portal → Cobrança.
- **Mercado Pago**: Portal → Cobrança → cole o Access Token e a assinatura secreta do webhook (a URL do webhook
  aparece lá). Cada fatura ganha link de pagamento (Pix, boleto, cartão) e a baixa é automática. Sem ele: baixa manual.
- **Email do SaaS** (faturas): Portal → Cobrança → Email.
- **Recursos dos planos valem de verdade** (03/12/2026): limite de entregadores, app do entregador (APK e rastreio ao
  vivo), domínio próprio e painel do grupo. Numa empresa de grupo vale o plano do grupo. Empresa sem plano fica com o
  mínimo (3 entregadores, sem app, sem domínio, sem painel). O portal mostra uso × limite no detalhe da empresa.
- **Módulos adicionais** (Salão e Rodízio; veja SALAO.md): Portal → Adicionais. Preço fixo ou por faixa de mesas;
  entram na fatura numa linha própria a partir do mês seguinte ao fim do teste.

### Suporte e grupos

- **Entrar na gestão** (Portal → empresa): abre a gestão da empresa logado como "Suporte · <seu nome>", por um link
  de uso único (2 minutos). Fica no registro.
- **Grupos** (Portal → Grupos): junte as lojas, escolha o plano (Rede), crie o acesso do dono (senha provisória
  mostrada uma vez). O dono entra em `grupo.DOMINIO_BASE`, vê vendas, pedidos e ticket de todas as lojas e abre a
  gestão de qualquer uma.

### Domínio próprio de uma empresa

Portal → empresa → Domínios → adicionar. O cliente aponta o DNS (CNAME do `www` para `<empresa>.DOMINIO_BASE` e o
domínio sem www para o IP do servidor). O Caddy emite o HTTPS sozinho na primeira visita (só para domínios
cadastrados). "Conferir DNS" mostra se já aponta.

### Página do produto e vitrine (construído em 29/11/2026)

- **Endereço:** `conheca.DOMINIO_BASE` (local: http://conheca.localhost:8090). Nome do produto: o do portal (Portal →
  Vitrine), senão `PRODUTO_NOME`, senão o texto neutro "Delivery próprio". Planos vêm da tabela do portal (preço 0 =
  "Sob consulta"). O Caddy já libera esse endereço.
- **Vitrine** (Portal → Vitrine, só administradores): escolha uma pizzaria e uma hamburgueria **criadas só para isso**
  (sem plano pago e sem pedido de verdade; o portal recusa a empresa nº 1 e empresa com pedido real). Elas viram:
  o site ao vivo dentro da página do produto (com a faixa "Demonstração"), a gestão só para olhar em
  `<vitrine>/_demo` (sessão de 2 h; toda escrita responde 403) e o acompanhamento de um pedido simulado.
- **Pedidos nas vitrines ficam desligados**: no lugar do WhatsApp aparece a mensagem que a loja receberia (quem testa
  digita nome e telefone, e a gestão de demonstração é aberta a qualquer pessoa). A equipe, pelo "Entrar na gestão",
  lança pedido normalmente.
- **Simulador**: enquanto alguém olha, chega um pedido de demonstração a cada ~45 s e anda pelas etapas (até 8 ao
  mesmo tempo, 1.200 por dia). Uma vez por dia apaga os simulados antigos e refaz o histórico de 90 dias. Liga e
  desliga em Portal → Vitrine.

### Bancos e cópias

- Controle: banco `saas`. Empresas: `emp_<endereço>`. Pereira: o banco de sempre (`pizzaria`).
- O backup diário grava um arquivo por banco (SERVIDOR.md, seção 5).
- Mover uma empresa grande para outro servidor de PostgreSQL: restaurar o banco dela lá e preencher a conexão dela
  (`banco_url` na tabela `empresas` do controle; PATCH `bancoUrl` no portal pela API).

### Limitações conhecidas

- Testes locais pelo IP da rede (ex.: 192.168.1.13:8090) só enxergam a empresa padrão (Pereira): o celular do
  entregador de outra empresa precisa do endereço com o nome (produção) para parear.
- Mercado Pago testado com uma API simulada; com a conta real, conferir o primeiro pagamento.
- App do entregador gerado e assinado, mas testado só pelo fluxo web (não há celular Android aqui).
- Aviso no celular (Web Push) do acompanhamento: testado com o Chrome e o serviço do Google; no iPhone só funciona com
  o site instalado na tela inicial (fora disso vale o aviso com a página aberta). O toque no aviso não foi testado num
  aparelho de verdade. Trocar `CHAVE_SEGREDOS` gera chaves novas: os avisos dos pedidos em andamento param.
