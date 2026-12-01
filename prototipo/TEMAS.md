# Templates e site editável

Plano de 28/11/2026, aprovado e construído no mesmo dia (veja "Como usar" no fim). Cada empresa do SaaS ganha uma identidade visual própria,
escolhida entre 20 templates prontos, com seções e textos editáveis. Quem mexe no visual é a nossa equipe, pelo portal.

## Decisões

| Assunto | Decisão |
|---|---|
| Liberdade | Curada: template + seções (ligar, desligar, reordenar, variantes) + textos. Sem construtor livre de arrastar |
| Quantidade | 20 templates: 5 famílias de layout × 4 estilos cada, todos revisados para pizza e para lanche |
| Quem altera o template | Só a equipe, no portal, com a permissão "Editar sites" dada por operador |
| O que fica com o cliente | Básico, na gestão: nome da loja, logos, WhatsApp, telefone, Instagram, endereço, horários e cardápio |
| Aprovação do cliente | Não há: a equipe só muda com pedido formalizado por email. Ao publicar, a equipe informa a referência do pedido (ex.: "email de 28/11 da Maria"), que fica no registro |
| Prévia | No portal: galeria com miniaturas reais (logo, nome e cardápio do cliente), prévia em tela cheia, celular e computador, navegável |
| Versões | Rascunho → Publicar, com histórico e "voltar para esta", igual ao cardápio |

## As 3 camadas

1. **Template** (família + estilo): fontes, paleta, cantos, sombras, texturas, variante de cada seção e a "voz" padrão
   dos textos. Trocar de template não perde conteúdo.
2. **Seções**: lista ordenável. Obrigatórias: topo, cardápio e pedido (montador de pizza ou de lanche), rodapé.
   Opcionais: promoções e combos, sobre a casa, galeria, depoimentos, área de entrega, perguntas frequentes,
   Instagram, chamada final, faixa de aviso (ex.: "fechado no feriado").
3. **Conteúdo**: textos de cada seção, fotos, título e descrição para o Google, imagem de compartilhamento
   (WhatsApp, redes).

## As 20 opções

| Família | Ideia | Estilos |
|---|---|---|
| **Forno** | artesanal e quente, ilustrações, papel e massa (o visual de hoje da Pereira) | Tradicional (o da Pereira), Lenha, Cantina, Rústico |
| **Urbano** | escuro, contrastante, tipografia grande, cara de rua | Neon, Grafite, Chapa, Mostarda |
| **Clássico** | italiano, serifas, muito respiro, elegante | Toscana, Napoli, Bistrô, Vinho |
| **Vitrine** | foto grande, pouco texto, o produto é o herói | Escura, Clara, Mosaico, Cinema |
| **Leve** | limpo, moderno, rápido, para delivery sem frescura | Fresco, Pastel, Minimal, Cítrico |

Todos funcionam com pizza e com lanche (o bloco do pedido muda pelo tipo de cozinha). A Pereira passa a ser o
"Forno · Tradicional" com os textos dela como conteúdo, sem mudança para quem acessa.

## Onde fica cada coisa

- **Portal → empresa → Aparência do site** (só quem tem "Editar sites"): galeria dos 20 templates com as miniaturas do
  cliente, seções (ligar, desligar, ordem, variante), textos de cada seção, fotos, ajuste fino de cor de destaque
  (para casar com o logo), Google e compartilhamento, prévia, publicar com a referência do pedido, histórico.
- **Gestão do cliente → Configurações → Marca e contato**: nome, logos, WhatsApp, telefone, Instagram, endereço.
  Saem dela: cores, frase, selo, bordão, história e perguntas (vão para a Aparência do site, com a equipe).

## Como fica por dentro

- O site da pizzaria e o da hamburgueria viram um só "montador de páginas": cada seção é um componente com variantes;
  o template é um conjunto de variáveis de estilo + a variante de cada seção.
- A configuração do site da empresa é um JSON versionado no banco dela (como o cardápio):
  `{ template, ajustes: { corDestaque }, secoes: [{ tipo, ligada, variante, textos, fotos }], seo: { titulo, descricao, imagem } }`.
- A prévia do portal usa um link temporário de uso interno que abre o site da empresa com o rascunho, sem publicar.
- O servidor monta a página já com o template e as seções (rápido no celular, bom para o Google).

## Ordem de construção (depois da aprovação)

1. Montador de páginas e seções compartilhadas; a Pereira reproduzida idêntica como "Forno · Tradicional".
2. As 5 famílias (uma por vez, as 4 variações de cada), revisadas com pizza e com lanche, celular e computador.
3. "Aparência do site" no portal: galeria, prévia, seções, textos, fotos, Google, publicar e histórico.
4. Permissão "Editar sites" para operadores e "Marca e contato" enxuta na gestão do cliente.
5. Teste completo no Docker: trocar templates numa pizzaria e numa hamburgueria de teste, publicar e voltar versões.

## Como usar (construído)

- **Quem edita:** operadores com "Edita sites" (portal → Operadores). No começo, só o `admin`.
- **Portal → Empresas → (empresa) → Aparência do site:** escolher o template (5 famílias × 4 estilos), ajuste fino
  das duas cores, seções (ligar, desligar, subir, descer, variante), textos de cada seção (`*assim*` destaca um
  trecho), fotos (topo "Foto grande", galeria, Google), prévia ao lado (computador ou celular) e **Publicar**
  com a referência do pedido do cliente (o email). Cada publicação vira uma versão; "Voltar" publica uma cópia.
- **Fotos reais dos produtos:** o cliente põe na gestão (cardápio, clicando na miniatura do item). A equipe escolhe
  no portal como aparecem: **só no detalhe** (padrão: o cardápio segue desenhado, o item ganha o selo "foto" e a foto
  abre no montador da pizza, na personalização do lanche ou numa janela), **no cartão** (no lugar do desenho, só a
  pedido do cliente) ou **não mostrar**. A foto sempre ganha a moldura da família do template: Forno = polaroide com
  fita, Urbano = duas cores com retícula, Clássico = filete duplo, Vitrine = limpa, Leve = redonda. O montador da
  pizza e o topo do site continuam sempre desenhados. Site sem aparência publicada (a Pereira) também usa "só no detalhe", com a moldura do Forno.
  Código: `src/fotos-produto.js`, `src/fotos-produto.css` (selo, janela, moldura do Forno) e o fim de `src/temas/base.css`
  (molduras das outras famílias).
  No desenvolvimento: `&fotos=detalhe|cartao|desligado` junto do `?tema=`.
- **Sem configuração publicada**, o site fica como foi gerado (Forno · Tradicional), e a Pereira continua idêntica.
- **Arquivos:** `src/temas/catalogo.json` (os 20, fontes e cores), `secoes.json` (seções, campos e padrões por
  tipo), `base.css` + `<id>.css` (o estilo), `src/site-tema.js` (aplica na página), `temas.js` (servidor: valida,
  completa e gera o CSS das cores). O `build.js` copia `src/temas` para `dist/temas`.
- **Para criar ou ajustar um template:** editar o CSS e ver com `TEMA_DEV=1` em `/?tema=<id>` (pizza) ou no
  endereço de uma hamburgueria (`&foto=<url>` testa o topo com foto). Sem `TEMA_DEV`, esse atalho não existe.

