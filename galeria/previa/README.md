# Agropecuária Vale das Araras · Escolha dos ícones 08.5

**[Baixar a prévia interativa em ZIP](avaliacao/Vale-das-Araras-08.5-Escolhas.zip)**

Avaliação na branch `vale-das-araras/etapa-08.5-escolha-icones`. A versão anterior está preservada em `ec69ad2`, na branch `vale-das-araras/etapa-08.5-gravura`. Nenhuma alternativa foi consolidada.

## Como avaliar

1. Extraia o ZIP e abra `Vale-das-Araras-08.5-Escolhas.html` no Chrome. O arquivo inclui a aplicação de demonstração, imagens, fontes e estilos. Dispensa login e acesso à rede.
2. Abra **Comparar ícones**. Escolha um Nelore frontal (R1–R3), um escudo veterinário (S1–S3) e uma composição de matriz e bezerro (P1–P3). Cada desenho aparece ampliado e na faixa preta a 28 px. Toque em **Ver no menu**. O X volta ao painel. A aba **Família** permite comparar a 08.4, a prévia anterior e a escolha atual em 20, 24, 28 e 32 px.
3. Alterne a **Aparência** no cabeçalho ou em **Configurações**. Confira o painel, o simulador e a agenda. Abra o menu e escolha **Financeiro** para observar as moedas e o broto. Módulos em planejamento conservam os avisos existentes.
4. Abra **Caderno de campo** no fim do menu. Toque em um animal para acessar as abas da ficha. Use **Painel** para retornar. Os seis animais locais formam uma amostra independente dos totais de demonstração do painel. Não insira informações reais.

Anote os três códigos da combinação preferida antes de fechar. A escolha acompanha a navegação e a troca de tema, mas é reiniciada em **R1 · S1 · P1** ao recarregar. As capturas em tema escuro exemplificam **R2 · S3 · P2**.

A faixa de comparação existe apenas na prévia. O HTML monta os mesmos componentes `App` e `Workspace` da aplicação. As consultas da propriedade e da equipe usam amostras em memória. O caderno está em modo de leitura, com bloqueio de gravação e de sincronização. A política de conteúdo impede conexões e envio de formulários. Apenas a preferência de aparência pode ser salva pelo navegador. Ao voltar do caderno, a demonstração do painel é reiniciada.

## Capturas do Chromium

| Tela | Tema claro | Tema escuro |
| --- | --- | --- |
| Nove alternativas | [Tablet](avaliacao/escolhas-834-claro.png) | [Tablet](avaliacao/escolhas-834-escuro.png) |
| Nove alternativas | [Celular](avaliacao/escolhas-390-claro.png) | [Celular](avaliacao/escolhas-390-escuro.png) |
| Menu em paisagem | [844 × 375](avaliacao/menu-paisagem-claro.png) | [844 × 375](avaliacao/menu-paisagem-escuro.png) |
| Menu lateral | [Celular](avaliacao/menu-celular-claro.png) | [Celular](avaliacao/menu-celular-escuro.png) |
| Comparação | [13 módulos](avaliacao/comparacao-claro.png) | [13 módulos](avaliacao/comparacao-escuro.png) |
| Menu lateral | [Tablet](avaliacao/menu-claro.png) | [Tablet](avaliacao/menu-escuro.png) |
| Dashboard | [Tablet](avaliacao/painel-claro.png) | [Tablet](avaliacao/painel-escuro.png) |
| Dashboard | [Celular](avaliacao/painel-celular-claro.png) | [Celular](avaliacao/painel-celular-escuro.png) |
| Dashboard | [Computador](avaliacao/painel-desktop-claro.png) | [Computador](avaliacao/painel-desktop-escuro.png) |

[Ver a ficha com dados de demonstração](avaliacao/ficha.png)

## Implementação e verificação

Os SVGs ficam em `src/components/gravuras.tsx` e `src/components/FarmIcons.tsx`. O traço responde ao tamanho e herda a cor do controle por `currentColor`. O menu usa 28 px. As hachuras de detalhe aparecem a partir de 32 px. Os nove estudos de `alternativas.tsx` são aplicados pelo contexto `Amostras` da prévia. A PWA comum conserva os três desenhos anteriores até a aprovação. Abaixo de 420 px de altura, só a lista interna rola, mantendo o atalho fora da rolagem. A família também inclui uma balança de pesagem e uma espiga para nutrição. As versões anteriores e o comparador ficam fora do build da PWA. O gerador rejeita a inclusão dos desenhos geométricos, do cofre ou da API operacional no HTML de revisão.

Para gerar o arquivo em `.npm-cache/gravura085/previa/index.html` e reproduzir as verificações, use a raiz do repositório com as dependências instaladas e Chromium disponível.

```sh
npm run build
node_modules/.bin/tsc -p galeria
node_modules/.bin/eslint galeria
node galeria/gerar.mjs --previa
VDA_SCREENSHOTS=1 node galeria/previa/verificar.mjs
```

- Passaram ESLint, TypeScript, 38 testes automatizados, build e `npm run test:visual`, incluindo instalação e recarga offline no Chromium.
- A verificação do HTML carregou os bytes em memória com a rede desligada. Testou as nove opções nos dois temas, os 13 trios nos quatro tamanhos, navegação, preferências, agenda, simulador, fichas e bloqueio de gravação. A posição do atalho e a legibilidade do menu foram verificadas em 320 × 640, 390 × 844, 834 × 1112, 1440 × 960, 568 × 320, 844 × 375, 932 × 430 e 1024 × 600. Uma verificação adicional no HTTP local percorreu as 27 combinações no menu, no indicador de rebanho e na agenda. Nenhuma solicitação externa ou banco IndexedDB foi criado pela prévia. A abertura local no tablet físico depende do navegador e continua pendente.
- Pendência da rodada anterior, sem nova execução nesta revisão iconográfica. `npm run test:pwa` com API simulada passou pelas etapas de registro e reabertura offline, preservação das pendências e envio ao reconectar. Interrompeu na verificação de contraste do gráfico operacional entre Recria e Sem informação. A mesma falha ocorre no commit `46a5aae` em `tests/pwa.ts`, linha 229. O gráfico e os limites do teste foram preservados. Não houve homologação com servidor operacional.
