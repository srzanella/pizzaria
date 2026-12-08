# Pendências (pós)

Itens combinados para depois. Cada um traz o que já foi levantado, para retomar sem refazer a pesquisa.

## Contas dos clientes e rastreamento dos entregadores (feito em 07/11/2026; falta para ir ao ar)

**Pronto:** login do cliente sem senha (celular ou email → código de 6 números por email; ou "Continuar com Google"),
"Minha conta" com pedidos anteriores, "Pedir de novo", endereços salvos no checkout, base de cadastros na gestão
(Clientes → "Base de cadastros do site", com planilha de quem aceita promoções). Entregadores: cadastro e pareamento
do celular na gestão (Entregadores), app Android (`dist/entregador.apk`, em `/motoboy/app.apk`) e versão web
(`/motoboy`), jornada, mapa ao vivo na gestão e no acompanhamento do cliente, "saí para entrega" e "entreguei" pelo app.

**Para ir ao ar, em ordem:**
1. **Servidor na internet com HTTPS** (domínio). O kit está pronto (08/11/2026): veja **SERVIDOR.md**. Do seu
   computador, `node servidor/servidor.js instalar root@IP` prepara o servidor e `publicar --dominio … --apk 1.1`
   põe no ar com https automático (Caddy), backup diário do banco, `SITE_URL` e `ENDERECO_REDE` com o domínio e a
   base do IBGE importada. Antes disso, fora do Wi-Fi da pizzaria o celular do entregador não alcança o servidor e o
   cliente não acompanha.
   **Antes de abrir para clientes:** conferir o WhatsApp que recebe os pedidos (`config.whatsapp` em `src/data.json`,
   hoje 17 99230-1855) e desligar o "Modo teste" (`config.modoTeste`: aceita pedidos fora do horário).
2. **Email de verdade** para o código de acesso: hoje vai para a caixa de teste (Mailpit, http://localhost:8025), que
   não entrega para ninguém. Configurar em **Gestão → Configurações → Email dos clientes** (Gmail com senha de app,
   Brevo ou o SMTP do domínio): a gestão confere servidor e senha antes de salvar e tem o botão de email de teste.
   Para ir ao ar, o ideal é um remetente do domínio da pizzaria com SPF e DKIM (não cai no spam); depois, tirar o
   serviço `correio` do compose. Guardar a `CHAVE_SEGREDOS` do `.env`: ela cifra a senha do email no banco.
3. **Google**: em **Gestão → Configurações → Login com Google** está o passo a passo (projeto no Google Cloud, tela
   de consentimento publicada, ID do cliente "Aplicativo da Web" com as origens que a tela mostra para copiar), o
   campo do ID, o botão para testar o login ali mesmo e "Salvar e ligar". O Google só aceita https ou localhost:
   hoje dá para testar em http://localhost:8090; para os clientes, depois do domínio, cadastrar a origem https dele.
   Pelo IP da rede (http://192.168.1.13:8090) o site esconde o botão, porque o Google recusaria.
4. **App do entregador** (um app para todas as empresas desde 28/11/2026; o endereço da empresa vem do QR Code do
   pareamento): gerar o APK (`node android/gerar-apk.js`),
   instalar nos celulares (o Android pede para permitir instalar desta fonte) e parear pela gestão.
   **Guardar** `android/assinatura/entregador.jks` e `ANDROID_ASSINATURA_SENHA` do `.env`: sem eles, versões novas do
   app não instalam por cima (teria de desinstalar em cada celular). iPhone: só a página `/motoboy` no navegador
   (rastreia com a tela ligada); um app de iPhone precisa de um Mac e da conta Apple Developer (US$ 99/ano).
   Celulares Xiaomi, Samsung e Motorola: deixar o app "sem restrição de bateria" (o app pede) e, em alguns,
   ligar o "início automático" à mão. Se o sistema fechar o app, a gestão mostra "sem sinal há X min" e basta abrir o
   app de novo (a jornada retoma). Testado só por dentro (APK verificado, fluxo testado com o app web): falta testar
   num Android de verdade.
   **Verificação de desenvolvedor do Android:** desde 30/09/2026, no Brasil, ela vale só para apps baixados de lojas
   (Play, Galaxy Store, Xiaomi etc.); um APK instalado direto, como este, ainda instala normalmente. Em 2027 passa a
   valer para todo app em celular Android certificado. Antes disso, registrar o pacote `app.entregador.delivery` (o antigo `br.com.pizzariapereira.entregador` foi aposentado)
   com a chave de assinatura no Android Developer Console (developer.android.com/developer-verification): a conta
   completa custa US$ 25 e pede documento (empresa: D-U-N-S, que pode levar até 28 dias); a de distribuição limitada é
   grátis e sem documento, mas só para até 20 aparelhos e uso pessoal. Sem registro, cada celular teria de ligar o
   "fluxo avançado" (modo desenvolvedor + 24 h de espera) ou instalar pelo cabo (ADB). Sem a chave
   `entregador.jks`, não dá para registrar o pacote.
   Navegador: o GPS só funciona em https; por http na rede local a página `/motoboy` avisa e só o app Android rastreia.
5. **LGPD**: publicar uma política de privacidade (a conta guarda nome, email, celular e endereços; o aceite de
   promoções fica registrado com data; o cliente exclui a conta em "Meus dados"). Para os entregadores, avisar por
   escrito que a localização é coletada só durante a jornada, para acompanhar as entregas, e guardada por 60 dias.
6. **Mapa**: usa os mapas do OpenStreetMap (uso leve, com atribuição). Com muito acesso, trocar por um provedor com
   chave (MapTiler, Stadia ou Carto).
7. **Endereço → ponto no mapa pelo número** (feito em 08/11/2026): o OpenStreetMap quase não tem numeração no Brasil
   (para "Av. Eduardo Andrea Matarazzo, 7555" devolvia um trecho qualquer da avenida). Agora o servidor procura
   primeiro na base oficial do IBGE (CNEFE, Censo 2022: 206 mil endereços de Ribeirão Preto, tabela `enderecos_ibge`;
   arquivo em `dados-ibge/3543402_RIBEIRAO_PRETO.zip`). Quando o número não está na base (casas depois de 2022, como
   o 7555 dessa avenida), o checkout mostra "Não achamos o número exato" e o cliente ajusta o pino no mapa; com
   conta, o ponto confirmado fica salvo para os próximos pedidos.
   **No servidor de produção**, rodar uma vez: `node importa-ibge.js dados-ibge/3543402_RIBEIRAO_PRETO.zip`
   (vale para todas as instâncias). Para entregar em outra cidade, baixar o .zip dela no IBGE
   (ftp.ibge.gov.br → Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/Municipio)
   e importar do mesmo jeito. Quando o IBGE publicar uma versão nova, importar de novo (substitui a cidade).
   Fonte: IBGE, Cadastro Nacional de Endereços para Fins Estatísticos.

**Decisão de segurança (para lembrar):** a conta mostra os pedidos feitos com ela e os feitos no mesmo aparelho, mas
não os antigos com o mesmo telefone (pedidos por WhatsApp ou balcão). O código vai para o email, então ele prova o
email e não o celular: ligar tudo pelo telefone deixaria qualquer pessoa que soubesse o número de alguém ver o
endereço e os pedidos dela. A equipe libera o histórico antigo no perfil do cliente (Clientes → cliente → "Conta no
site") depois de confirmar com ele. Se um dia houver confirmação do celular (WhatsApp/SMS), dá para ligar sozinho.

## Escala (o que já está pronto e o que falta)

**Pronto (migração para PostgreSQL, 06/11/2026):** o servidor pode rodar em várias instâncias atrás de um
balanceador. Sessões ficam no banco; mudanças num pedido usam trava de linha (`SELECT … FOR UPDATE`); os avisos ao
vivo passam pelo `LISTEN/NOTIFY` do Postgres, então o painel recebe pedidos que entraram por outra instância; o
esquema é criado com trava (`pg_advisory_lock`), então várias instâncias podem subir juntas. Testado com duas
instâncias no mesmo banco e 16 mudanças simultâneas no mesmo pedido.

**Feito para ir ao ar (08/11/2026):**
- **Cópia de segurança automática**: no servidor de produção, o serviço `backup` grava o banco todo dia às 4h e guarda
  14 dias; `node servidor/servidor.js copia` baixa a mais recente (SERVIDOR.md, seção 5). No Docker local continua
  manual: `docker exec pizzaria-pereira-banco sh -c "pg_dump -U pizzaria -Fc pizzaria > /tmp/pizzaria.dump"` e
  `docker cp pizzaria-pereira-banco:/tmp/pizzaria.dump pizzaria.dump` (evite o `>` do PowerShell em binários).
- **Limites por IP no banco** em todas as rotas (login da equipe, pedidos, acompanhamento, contas, entregadores). O IP
  vem do `X-Forwarded-For` só com `PROXY_CONFIAVEL` (quantos proxies seus há na frente; produção = 1, o Caddy). Antes,
  qualquer um mandava um IP inventado a cada tentativa e escapava do limite. Login: 12 senhas erradas por 15 min por
  IP (as certas não contam: a equipe divide o IP da pizzaria).
- **Preço conferido no servidor** (`precos.js`): o pedido do site é refeito com o cardápio publicado (mesma conta do
  site, promoções inclusive, com tolerância de 15 min no relógio do celular). Se o cliente pagaria menos, vale a conta
  do cardápio e a gestão mostra "⚠ valor corrigido"; outros problemas (item fora do cardápio, brinde sem promoção,
  distância menor que a linha reta) aparecem como "⚠ conferir". O local da pizzaria não pode mais ser trocado por um
  cliente: vem da base do IBGE pelo endereço do site (`config.endereco`).
- **Usuários da equipe no banco** (`equipe.js`, scrypt), fora da página pública: Gestão → Configurações → Equipe
  (senha provisória, "crie a sua senha" no primeiro acesso, tirar acesso, admin ou equipe) e "Minha senha" no menu.
  Esqueceu a senha: `node servidor/servidor.js senha <usuário>` (ou `node equipe.js senha <usuário>` no servidor).
- **HTTPS** com o Caddy na frente e `SITE_URL` definido (servidor/docker-compose.yml).

**Falta:**
1. ~~Cardápio editável direto no servidor~~ (feito em 28/11/2026): gestão → **Cardápio e site**. Cada publicação é uma
   versão no banco (`cardapio_versoes`, com quem e quando; dá para voltar), as fotos dos sabores ficam na tabela `fotos`
   e as outras instâncias recebem a versão nova pelo `LISTEN/NOTIFY`. O `src/data.json` vira só o cardápio inicial:
   depois da primeira publicação pela gestão, mudar o arquivo não muda mais o site. O `/#portal` do site agora leva
   para a gestão (o editor antigo só continua no protótipo do claude.ai).
2. **Tamanho do pool** (`PG_POOL`, 10 por instância): somar todas as instâncias abaixo do `max_connections` do banco
   (100 no Postgres padrão) ou usar PgBouncer.
3. Quando houver muitos meses de histórico: guardar o "primeiro pedido de cada cliente" numa coluna/tabela, em vez de
   calcular a cada análise (hoje um `DISTINCT ON` sobre todos os pedidos, indexado).
4. Remover o volume antigo do SQLite (`pizzaria-pereira_dados`, só com `pedidos.db.migrado-…`) quando não fizer
   mais falta, e tirar a montagem `dados:/app/dados` do `docker-compose.yml`.

## Aviso automático de status pelo WhatsApp (API oficial da Meta)

**Situação hoje:** quando a equipe muda o status de um pedido no painel, aparece o botão "Avisar <cliente>". Ele abre a conversa do cliente no WhatsApp com a mensagem pronta e o link de acompanhamento, e a equipe só toca em enviar. O cliente também acompanha tudo ao vivo pelo link `/#acompanhar/<token>`.

**Objetivo:** a mensagem sair sozinha, sem o toque da equipe, e o painel saber quando a mensagem do cliente chegou no WhatsApp.

**Construído em 06/12/2026 (Frente 4, `whatsapp.js`), testado só com a Graph API simulada.** Configuração por loja na
gestão (Configurações → Automação), e não por variável de ambiente: modo desligado / simulado / ligado, token, ID do
número, App Secret (cifrados no banco da loja), versão da API, etapas e nomes dos templates (com ou sem botão).
Envio nas etapas confirmado, saiu, pronto e cancelado, só para pedidos do site/WhatsApp, uma vez por pedido e etapa,
uma nova tentativa; falhando, o cartão volta a mostrar o botão manual. Rota curta `/p/<token>`; webhook
`/api/whatsapp/webhook` (verificação, `X-Hub-Signature-256`, statuses e messages → selo "WhatsApp ✓"). No quadro,
"<cliente> avisado ✓" no lugar do botão. `WHATSAPP_API_URL` troca a URL base (testes). Teste: `testes/automacao-api.js`.
**Para ligar de verdade, a loja precisa do que está na lista abaixo** (também aparece na própria tela da gestão): colar
o token, o ID do número e o App Secret, cadastrar o webhook com o token de verificação mostrado na tela, ter os 4
templates aprovados com os nomes da tela e trocar o modo para "Ligado". Conferir no primeiro pedido real (ainda não
testado contra a Meta).

### O que a pizzaria precisa providenciar

- Conta no Meta Business (Gerenciador de Negócios) e um app em developers.facebook.com com o produto WhatsApp.
- Número para a API. Há dois caminhos:
  - **Coexistência:** o mesmo número do app WhatsApp Business continua no celular e também passa a enviar pela API. Limitações citadas: 5 mensagens por segundo, alguns recursos do app ficam desligados (apagar para todos, mensagens temporárias, listas de transmissão viram só leitura) e não há verificação clássica da empresa. O número precisa estar em uso no app há algum tempo. Confirmar a elegibilidade no Brasil na documentação da Meta antes de decidir.
  - **Número novo, só para avisos:** mais simples, mas o cliente recebe os avisos de um número diferente do que ele usou para pedir.
- Token permanente de um usuário do sistema, com as permissões `whatsapp_business_messaging` e `whatsapp_business_management`.
- ID do número de telefone (phone number ID) e o App Secret do app.
- Site publicado em HTTPS com endereço público, por causa do webhook. Definir `SITE_URL` no `docker-compose.yml`.
- Templates aprovados na categoria Utilidade (sugestões abaixo).

### Custos e regras (página oficial de preços, consultada em 06/11/2026)

- Cobrança por mensagem desde 01/07/2025; o modelo por conversa acabou.
- **A partir de 01/10/2026, templates de Utilidade são cobrados mesmo dentro da janela de 24 h** aberta pela mensagem do cliente (antes eram grátis).
- Mensagens de serviço (texto livre dentro da janela de 24 h): 1.000 grátis por mês por número; a partir da 1.001ª são cobradas.
- Brasil: cobrança em reais disponível desde julho de 2026. Contas que não estiverem em BRL devem migrar até 30/06/2027, quando a Meta deixa de entregar as mensagens delas para clientes no Brasil.
- Valores por mensagem: conferir na tabela atual da Meta antes de orçar. As fontes não oficiais divergem.

### Como implementar (plano)

1. **Envio no `server.js`:** ao mudar o status para `preparo`, `saiu`, `pronto` ou `cancelado`, enviar um template com `POST https://graph.facebook.com/<versão>/<phone-number-id>/messages` e `Authorization: Bearer <token>`, idioma `pt_BR`. Configurar por variáveis de ambiente: token, ID do número, App Secret, token de verificação, versão da API, quais status avisam e um modo simulado (só registra no log).
   - Avisar só pedidos com canal `site` ou `whatsapp`, em que o próprio cliente iniciou a conversa (opt-in). Pedidos de telefone/balcão continuam com o botão manual.
   - Se falhar, tentar de novo uma vez. Continuando a falha, o painel mostra o botão manual de sempre.
2. **Rota curta** `/p/<token>`, que redireciona para `/#acompanhar/<token>`, para usar no botão de URL dinâmica do template.
3. **Webhook** `/api/whatsapp/webhook`:
   - `GET` de verificação: conferir `hub.verify_token` e responder com `hub.challenge`.
   - `POST`: validar o cabeçalho `X-Hub-Signature-256` (`sha256=` + HMAC-SHA256 do corpo bruto com o App Secret; comparar em tempo constante). Responder 200 rápido.
   - `messages`: a mensagem do pedido chega com o link `#acompanhar/<token>` (e o código `#XXXXX`). Ligar ao pedido, marcar "WhatsApp recebido" e avisar o painel ao vivo (selo "WhatsApp ✓" no cartão dos Novos). Confirmação automática fica opcional; por padrão a equipe confirma.
   - `statuses`: atualizar o estado de cada aviso enviado (enviado / entregue / lido / falhou).
4. **Painel:** indicador "aviso automático ligado/simulado/desligado"; no lugar do "Avisar <cliente>", mostrar "<cliente> avisada no WhatsApp ✓"; nos detalhes, a lista de avisos com o estado de entrega.
5. **Testes:** API do Graph simulada num servidor local (variável para trocar a URL base), webhook com assinatura válida e inválida, e o fluxo de ponta a ponta já existente.

### Templates sugeridos (categoria Utilidade, `pt_BR`)

| Nome | Texto | Botão |
|---|---|---|
| `pedido_confirmado` | Olá, {{1}}! Seu pedido {{2}} foi confirmado e já está sendo preparado. Previsão: {{3}}. | Acompanhar pedido → `https://<site>/p/{{1}}` |
| `pedido_saiu_entrega` | {{1}}, seu pedido {{2}} saiu para entrega! {{3}} | Acompanhar pedido → `https://<site>/p/{{1}}` |
| `pedido_pronto_retirada` | {{1}}, seu pedido {{2}} está pronto para retirada em {{3}}. | — |
| `pedido_cancelado` | {{1}}, seu pedido {{2}} foi cancelado. Motivo: {{3}}. Qualquer dúvida, responda esta mensagem. | — |

Variável vazia não é aceita pela Meta: mandar "em breve" quando não houver previsão, e "Já está a caminho." quando não houver entregador.

### Fontes

- [Preços da WhatsApp Business Platform (Meta)](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [Webhooks: verificação e assinatura (Meta)](https://developers.facebook.com/docs/graph-api/webhooks/getting-started)
- [Registro de números e coexistência (Meta)](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/registration/)
- [Envio de mensagens pela Cloud API](https://scriptagc.wasmer.app/https_developers_facebook_com/docs/whatsapp/cloud-api/guides/send-messages)
- Coexistência, visão de provedores: [360dialog](https://docs.360dialog.com/partner/waba-management/whatsapp-coexistence), [seven.io](https://help.seven.io/en/whatsapp/whatsapp-coexistence), [TalkAll](https://talkall.com.br/en/novidades/whatsapp-coexistence)

## Pagamento online e impressão automática (construídos em 06/12/2026, Frente 4)

**Pagamento online (`pagamentos.js`, `src/pagar.js`):** na conta Mercado Pago **da própria loja** (o Forni não
intermedia). Gestão → Configurações → Automação: Access Token e assinatura secreta do webhook (cifrados), Pix e/ou
cartão, prazo para pagar e o que fazer quando vence (segue como "pagar na entrega" ou cancela). No checkout aparece
"Pagar agora"; o pedido vai pelo WhatsApp como sempre e o acompanhamento mostra Pix (QR e copia-e-cola) ou cartão
(Checkout Pro, volta por `/p/<token>`). Webhook `/api/pagamentos/mp/webhook` no endereço da loja: confere o
`x-signature`, busca o pagamento na API com o token da loja, confere o valor; pago vira "Pago online" no quadro,
valor diferente e pagamento depois de cancelado viram alerta no cartão. Transações em `pagamentos_online`. O que é
comum com a cobrança do SaaS ficou em `mercadopago.js` (comportamento da cobrança igual).
**Falta / para ligar de verdade:** cada loja cria a aplicação no Mercado Pago, cola o Access Token de produção e a
assinatura secreta, cadastra o webhook mostrado na tela (evento Pagamentos) e confere o primeiro pagamento real (só
testado com a API simulada). Conferir com credencial real: o email do pagador do Pix (sem conta do cliente vai
`pedido-<código>@<domínio da loja>`) e o `expiration_date_to` da preferência. Devolução (estorno) é feita pelo
lojista no Mercado Pago; o sistema só registra.

**Impressão automática (`src/gestao/automacao.js`):** preferência deste computador; imprime a comanda quando o pedido
passa a "em preparo" (e, se marcado, quando chega), uma vez por pedido (ids guardados, trava entre abas), ignora
pedidos de mesa. Guia na tela e atalho `.bat` para abrir o Chrome com `--kiosk-printing` (imprime sem diálogo na
impressora padrão), com perfil próprio. Testar com a impressora de bobina de verdade.

## SaaS (construído em 28/11/2026; veja SAAS.md)

**Pronto:** várias empresas no mesmo sistema (um banco por empresa), portal gestor, marca por empresa, site e
editor de hamburgueria, planos e cobrança (baixa manual + Mercado Pago), grupos com painel, app do entregador único,
HTTPS sob demanda para domínios próprios, backup de todos os bancos, 20 templates de site com seções e textos
editáveis pela equipe no portal (veja TEMAS.md).

**Falta:**
1. **Nome e domínio do produto.** Até lá, a produção usa o domínio da Pereira como base (DNS de `admin`, `grupo` e
   `*` apontando para o servidor). Depois: `publicar --dominio-base … --produto "…"`.
2. **Mercado Pago de verdade:** colar o Access Token e a assinatura do webhook no portal e conferir o primeiro
   pagamento (só foi testado com uma API simulada).
3. **Email do SaaS** (faturas e avisos): configurar no portal → Cobrança (sem ele, os emails não saem).
4. **App do entregador** num Android de verdade (leitura do QR e envio da posição para a empresa certa). Os
   entregadores da Pereira reinstalam uma vez (pacote novo `app.entregador.delivery`).
5. **Hamburgueria:** promoções só por valor do pedido (combos fazem o papel das promoções por item); as análises
   reconhecem lanche e combo pelo nome (a linha de análise não traz os adicionais).
6. Autoatendimento (a empresa se cadastra sozinha) e nota fiscal das mensalidades.

## Salão e Rodízio (construídos em 03/12/2026; veja SALAO.md)

**Pronto:** módulos adicionais ligados pelo portal (teste de 30 dias pelo "Quero ativar" da gestão, faixas de mesas,
linhas na fatura), limites dos planos valendo de verdade, mesas com QR, tablet pelo navegador, página do garçom, conta
com taxa de serviço e impressão em bobina, rodízio com fila por sabor, relatório do salão e salão simulado na vitrine. Em 04/12: rodízio **passando nas mesas**
(sinal pode trazer / pausa / só doce, tablet destacado, "na minha mão" do garçom, tela do forno com rotação).

**Falta:**
1. **Preços dos adicionais** (Portal → Adicionais): começam em R$ 0.
2. **Aviso no celular do garçom com a tela apagada** (push, como o do acompanhamento; precisa de https).
3. **Integração com as maquininhas** (fase 2, pela operadora que os clientes mais usarem), pagar pela mesa no celular
   e dividir a conta item por item.
4. **Testar num tablet e numa maquininha de verdade**: tela cheia, tela sempre acesa (só em https), fixação de tela do
   Android e a impressão da conta pelo navegador da maquininha.
5. **Desfazer uma fornada** registrada por engano na tela do forno (hoje o toque registra e avisa os garçons na hora).

## Vídeos comerciais (feitos em 04/12/2026)

Dois vídeos 1920×1080 com a marca Forni, voz "cedar" da OpenAI (`gpt-4o-mini-tts`) e trilha autoral gerada por
código (bossa leve: violão, piano elétrico, baixo e percussão; o arpejo desenha o anel da logo e o sino cai no ponto):

- `dados/video/forni-apresentacao.mp4`: apresentação comercial do sistema todo (roteiro em `roteiro-forni.md`).
- `dados/video/forni-apresentacao-vertical.mp4`: a mesma apresentação em 1080×1920 para Reels e Status (título no
  alto, aparelho no meio, legenda acima da faixa de baixo que o Reels cobre; `monta-video.js forni --vertical`).
- `dados/video/forni-salao.mp4`: Módulos Salão e Rodízio, versão 2, com o rodízio passando nas mesas e a tela do forno
  (roteiro em `roteiro-salao.md`; a versão 1 ficou em `roteiro-salao-v1.md`).

Para refazer (tudo em `dados/video`, fora do Git; só lojas `teste-video-*`, nunca a Pereira):
`node voz.js <forni|salao> [blocos]` → `node cenas-<forni|salao>.js [cenas]` → `node monta-video.js <forni|salao>`
(`--previa` mostra as cartelas sem montar). Blocos, títulos e cartelas ficam em `videos.js`; a música em `musica.js`.

Em aberto: o slogan do encerramento ("O delivery é seu. O lucro também.") é provisório até o dono decidir.

**Anúncio do Instagram (feito em 05/12/2026):** `dados/video/forni-anuncio-9x16.mp4` (Reels e Stories) e
`forni-anuncio-4x5.mp4` (feed), 35 s, roteiro em `roteiro-anuncio.md`: gancho "Aquele aplicativo famoso fica com vinte
por cento de cada pedido?" (ajuste do mesmo dia: o app só nas entrelinhas, sem nome e sem logo parecida; na tela uma
pizza em 5 fatias e um ícone de app genérico, vermelho com uma sacola, que leva a fatia de 20%), o "sistema feio" (desenho nosso, sem marca, que racha e cai), a logo, os templates, o pedido no WhatsApp,
a gestão, o app do entregador (com a nota "nos planos Casa Cheia e Rede"), o mapa do cliente e o salão; fim com
"Teste grátis por 14 dias" e "Loja no ar em 2 dias", sem preço. Legenda grande palavra a palavra (o tempo de cada
palavra vem da transcrição da narração) e o texto dentro da área segura do Reels.
Para refazer: `node voz.js anuncio` → `node cenas-anuncio.js [temas|entrega]` → `node monta-anuncio.js [9x16|4x5]
[--previa]`. A cena "entrega" põe o plano Casa Cheia na loja de teste só enquanto grava e depois a devolve como estava.

**Série de anúncios (aprovada e produzida em 06/12/2026):** como a mesma pessoa vê vários anúncios em dias diferentes,
mais cinco, cada um com gancho próprio e o mesmo fim (roteiro e regras em `dados/video/roteiro-anuncios-serie.md`):
B. O pedido do cliente (36 s, o pedido da Marina pelo celular, do link ao "pedir de novo"), C. A noite do lojista (35 s,
o mesmo pedido na gestão: quadro, comanda, esgotado, entregador e fechamento), D1. Zero (14 s), D2. Salão (13 s) e
E. Começar é fácil (21 s, para quem já assistiu: cardápio de papel, contato no mesmo dia, loja no ar em 2 dias).
Cada um em 9:16 e 4:5: `dados/video/forni-anuncio-<cliente|lojista|zero|salao|facil>-<9x16|4x5>.mp4`.
Para refazer: `node voz.js anuncio-<nome>` → `node cenas-serie.js [cena]` → `node monta-anuncio.js <nome> [9x16|4x5]
[--previa|--palavras]`. Falta o dono decidir: a ordem de exibição no Gerenciador de Anúncios da Meta (sugestão no
roteiro), o slogan e se quer a versão para hamburgueria.

## Visual e movimento (fases 0 a 5, feitas em 29/11/2026; veja DESIGN.md)

**Pronto:** abertura rápida dos dois sites (desenho do topo na primeira pintura, logos fora da página), montador e
personalização animados, voo até a sacola, imagem para compartilhar, checkout em 3 passos, "pedir de novo",
acompanhamento com cenas, previsão, mapa e aviso no celular (Web Push), gestão com pedido chegando, modo TV, meta do
dia, resumo do fechamento, cardápio em cartões e primeiros passos, página do produto com vitrine e simulador.

**Falta:**
1. **Testar num celular de verdade** (Android e iPhone): tudo foi conferido em emulação. No iPhone o aviso no celular
   só funciona com o site instalado na tela inicial; o toque no aviso não foi testado num aparelho.
2. **Vitrine:** criar uma pizzaria e uma hamburgueria só para isso e escolher em Portal → Vitrine antes de divulgar a
   página do produto (`conheca.<base>`); o nome do produto ainda está em aberto.
3. **Celular lento:** o tempo de bloqueio no carregamento ainda é alto (o ScrollTrigger força um layout de ~0,9 s e o
   `pedidos.js` tem 76 KB). Medido em 29/11 (celular médio, 4G, HTTPS, mediana de 5): site da pizza com primeira
   pintura em 1,2 s e maior pintura em 1,4 s (antes: 1,75 s e 14,5 s); lanche 1,3 s; gestão 0,5 s.
