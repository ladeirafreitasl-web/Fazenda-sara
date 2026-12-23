# Agropecuária Vale das Araras · Silhuetas geométricas 08.5

**[Baixar a prévia e a galeria em ZIP](avaliacao/Vale-das-Araras-08.5-Silhuetas.zip)**

A branch `vale-das-araras/etapa-08.5-silhuetas` contém os desenhos do commit `d0bc17f`. A versão anterior está preservada em `80209d6`. A conferência com a imagem de referência e a aprovação visual estão pendentes. Nenhum desenho foi alterado na retomada.

## Como avaliar

Extraia o ZIP e abra um destes arquivos no Chrome. Os dois incluem a aplicação demonstrativa, imagens, fontes e estilos. Funcionam sem login ou conexão.

- **Vale-das-Araras-08.5-Previa.html** abre o dashboard. Use **Anterior** e **Nova** para trocar a família aplicada à interface. Em **Aparência**, alterne entre tema claro e escuro. Abra o menu, confira o Caderno de campo e toque em um animal para ver a ficha.
- **Vale-das-Araras-08.5-Galeria.html** abre a comparação de 13 módulos. Selecione uma linha ou use as setas para ampliar o par. A lista oferece 20, 24, 28 e 32 px. A amostra no fundo preto usa os 28 px do menu. O sol e a lua alternam o tema. **Ver no menu** aplica a proposta nova. A galeria também está disponível em **Comparar ícones** na prévia.

A coluna anterior mostra a combinação inicial R1, S1 e P1 da última rodada e os demais ícones da versão anterior. Os seis animais do caderno formam uma amostra independente dos totais de demonstração do painel. Não insira dados reais.

A faixa de comparação existe apenas na prévia. O HTML monta os mesmos componentes `App` e `Workspace` da aplicação. As consultas da propriedade e da equipe usam amostras em memória. O caderno está em modo de leitura, com bloqueio de gravação e de sincronização. A política de conteúdo impede conexões e envio de formulários. Apenas a preferência de aparência pode ser salva pelo navegador. Ao voltar do caderno, a demonstração do painel é reiniciada.

## Capturas do Chromium

| Tela | Tema claro | Tema escuro |
| --- | --- | --- |
| Galeria ampliada | [Tablet](avaliacao/galeria-834-claro.png) | [Tablet](avaliacao/galeria-834-escuro.png) |
| Galeria ampliada | [Celular](avaliacao/galeria-390-claro.png) | [Celular](avaliacao/galeria-390-escuro.png) |
| Menu em paisagem | [844 × 375](avaliacao/menu-paisagem-claro.png) | [844 × 375](avaliacao/menu-paisagem-escuro.png) |
| Menu lateral | [Celular](avaliacao/menu-celular-claro.png) | [Celular](avaliacao/menu-celular-escuro.png) |
| Comparação | [13 módulos](avaliacao/comparacao-claro.png) | [13 módulos](avaliacao/comparacao-escuro.png) |
| Menu lateral | [Tablet](avaliacao/menu-claro.png) | [Tablet](avaliacao/menu-escuro.png) |
| Dashboard | [Tablet](avaliacao/painel-claro.png) | [Tablet](avaliacao/painel-escuro.png) |
| Dashboard | [Celular](avaliacao/painel-celular-claro.png) | [Celular](avaliacao/painel-celular-escuro.png) |
| Dashboard | [Computador](avaliacao/painel-desktop-claro.png) | [Computador](avaliacao/painel-desktop-escuro.png) |

[Ver a ficha com dados de demonstração](avaliacao/ficha.png)

## Implementação e verificação

Os novos desenhos ficam em `src/components/silhuetas.tsx` e são exibidos por `src/components/FarmIcons.tsx`. A família anterior fica disponível no comparador por meio do contexto `Amostras`. O comparador, a demonstração do caderno e os desenhos anteriores ficam fora do build de produção.

Para gerar `index.html` e `galeria.html` em `.npm-cache/gravura085/previa/` e verificar a demonstração, use a raiz do repositório com as dependências instaladas e Chromium disponível.

```sh
npm run build
node_modules/.bin/tsc -p galeria
node_modules/.bin/eslint galeria
node galeria/gerar.mjs --previa
VDA_SCREENSHOTS=1 node galeria/previa/verificar.mjs
```

- Passaram ESLint, TypeScript, 38 testes automatizados, build e `npm run test:visual`, incluindo instalação e recarga offline no Chromium.
- A verificação do HTML carregou os bytes em memória com a rede desligada. Testou os 13 pares nos dois temas e nos quatro tamanhos, navegação, preferências, agenda, simulador, fichas e bloqueio de gravação. A posição do atalho e a legibilidade do menu foram verificadas em 320 × 640, 390 × 844, 834 × 1112, 1440 × 960, 568 × 320, 844 × 375, 932 × 430 e 1024 × 600. No servidor local, os dois HTMLs responderam HTTP 200. O Chromium confirmou a troca de tema e a abertura de Rebanho, Sanidade e Reprodução na galeria e do menu na aplicação. Nenhuma solicitação externa ou banco IndexedDB foi criado pela prévia. A abertura local no tablet físico depende do navegador e continua pendente.
- Pendência da rodada anterior, sem nova execução nesta revisão iconográfica. `npm run test:pwa` com API simulada passou pelas etapas de registro e reabertura offline, preservação das pendências e envio ao reconectar. Interrompeu na verificação de contraste do gráfico operacional entre Recria e Sem informação. A mesma falha ocorre no commit `46a5aae` em `tests/pwa.ts`, linha 229. O gráfico e os limites do teste foram preservados. Não houve homologação com servidor operacional.
