# Visual e movimento (fases 0 a 5, feitas em 29/11/2026)

O produto é vendido pelo visual: o cardápio desenhado é a identidade, e o movimento mostra que o sistema está vivo.
Este arquivo resume as regras para manter esse nível em qualquer mudança nova.

## Regras de sempre

1. **A primeira pintura já mostra a marca.** O topo dos dois sites sai pronto do HTML: a pizza e o lanche vêm
   desenhados, o título e os botões não dependem de script. O resto monta depois, em pedaços curtos, e o que fica
   abaixo da dobra só é desenhado quando chega perto da tela.
2. **Só `transform` e `opacity` animam.** Exceções pequenas e conhecidas: o anel da previsão do acompanhamento, o
   anel da meta do dia e o traço das linhas dos gráficos da gestão (todos em áreas pequenas).
3. **"Reduzir movimento" vale em tudo.** Com ele ligado nada se move; tudo aparece já pronto. `PPEfeitos.reduz` diz se
   está ligado.
4. **O template manda nas cores.** Use só as variáveis dos templates (`--verde`, `--tomate`, `--creme`, `--texto`,
   `--f-display`, `--f-corpo`...). Teste num template claro e num escuro (ex.: Tradicional e Neon).
5. **Sem emoji na interface.** Ícones desenhados (SVG). A mensagem do WhatsApp pode ter emoji.
6. **Erro com calma.** Nada de caixa vermelha num estado normal; o erro leva a pessoa até o campo certo.

## Biblioteca comum: `src/efeitos.js` (`window.PPEfeitos`)

Vai nos dois sites e na gestão. Use antes de escrever animação nova.

| Função | Para quê |
|---|---|
| `mov()` | ritmo da família do template (curva, mola, duração, força) |
| `voa(origem, destino, arte)` | voo em arco até a sacola, com pulinho e vibração no fim |
| `pulo(el)`, `vibra()` | pulinho de confirmação; vibração curta (só depois de um toque) |
| `festa(el)` | confete (pedido entregue, meta batida) |
| `conta(el, de, ate)` | número contando até o valor novo |
| `story(op)`, `compartilha()` | imagem 1080×1920 para compartilhar (pizza montada, lanche, resumo do dia) |

Cada família de template tem um ritmo próprio (forno: macio; urbano: rápido e seco; clássico: lento; vitrine: limpo;
leve: com mola). O site passa esse ritmo para o CSS; animação nova deve usá-lo em vez de números fixos.

## Momentos de assinatura

- **Montador da pizza:** ingredientes caem com quique; ao trocar de sabor os antigos se espalham; o cortador divide o
  meio a meio; a borda recheada infla; a pizza voa até "Pedido".
- **Lanche:** o ingrediente tirado estoura, o adicional cai na pilha, o ponto da carne muda a cor do corte, o preço
  conta até o novo valor.
- **Checkout em 3 passos:** Seu pedido (com "Combina com...", nada obrigatório) → Entrega e pagamento numa tela só (já
  preenchida com o que o aparelho usou da última vez) → Confirmar. "Pedir de novo" no topo e na sacola vazia.
- **Acompanhamento:** uma cena por etapa, previsão contando os minutos, mapa com a moto deslizando, festa na entrega,
  aviso no celular (Web Push, `push.js`).
- **Gestão:** pedido novo cai no quadro com sino e título piscando; modo TV (`#/tv`); meta do dia; resumo do
  fechamento para compartilhar; cardápio em cartões com prévia; estados vazios desenhados; primeiros passos.
- **Página do produto** (`conheca.<base>`): os dois sites ao vivo, os 20 templates trocando, gestão de demonstração.

## Como medir antes de entregar

Chrome sem janela, tela de celular (390×844), CPU 4× mais lenta, rede 4G (60 ms, 9 Mbps), sem cache, mediana de 3
rodadas. Metas no celular: primeira pintura abaixo de 1,8 s, LCP abaixo de 2,5 s, e o desenho do topo junto com a
primeira pintura. Nesta máquina o antivírus segura cerca de 1 s de cada página HTTP: compare sempre antes e depois no
mesmo ambiente.
