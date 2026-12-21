# Agropecuária Vale das Araras · Gravura 08.5

**[Baixar a prévia interativa em ZIP](avaliacao/Vale-das-Araras-08.5-Gravura.zip)**

Versão para aprovação visual na branch `vale-das-araras/etapa-08.5-gravura`. A primeira rodada está em `46a5aae`. O commit `a3c8332` aplica a família refinada aos componentes da aplicação. Nenhuma alteração foi integrada à branch principal.

## Como avaliar

1. Extraia o ZIP e abra `Vale-das-Araras-08.5-Gravura.html` no Chrome. O arquivo inclui a aplicação de demonstração, imagens, fontes e estilos. Dispensa login e acesso à rede.
2. Em **Comparar ícones**, toque em um dos 13 módulos para ampliar o desenho instalado na 08.4, a proposta A original e o refinamento. Selecione 20, 24, 28 ou 32 px para ver a escala real nas linhas abaixo. Feche pelo X.
3. Alterne a **Aparência** no cabeçalho ou em **Configurações**. Confira o painel, o simulador e a agenda. Abra o menu e escolha **Financeiro** para observar as moedas e o broto. Módulos em planejamento conservam os avisos existentes.
4. Abra **Caderno de campo** no fim do menu. Toque em um animal para acessar as abas da ficha. Use **Painel** para retornar. Os seis animais locais formam uma amostra independente dos totais de demonstração do painel. Não insira informações reais.

A faixa de comparação existe apenas na prévia. O HTML monta os mesmos componentes `App` e `Workspace` da aplicação. As consultas da propriedade e da equipe usam amostras em memória. O caderno está em modo de leitura, com bloqueio de gravação e de sincronização. A política de conteúdo impede conexões e envio de formulários. Apenas a preferência de aparência pode ser salva pelo navegador. Ao voltar do caderno, a demonstração do painel é reiniciada.

## Capturas do Chromium

| Tela | Tema claro | Tema escuro |
| --- | --- | --- |
| Comparação | [13 módulos](avaliacao/comparacao-claro.png) | [13 módulos](avaliacao/comparacao-escuro.png) |
| Menu lateral | [Tablet](avaliacao/menu-claro.png) | [Tablet](avaliacao/menu-escuro.png) |
| Dashboard | [Tablet](avaliacao/painel-claro.png) | [Tablet](avaliacao/painel-escuro.png) |
| Dashboard | [Celular](avaliacao/painel-celular-claro.png) | [Celular](avaliacao/painel-celular-escuro.png) |
| Dashboard | [Computador](avaliacao/painel-desktop-claro.png) | [Computador](avaliacao/painel-desktop-escuro.png) |

[Ver a ficha com dados de demonstração](avaliacao/ficha.png)

## Implementação e verificação

Os SVGs ficam em `src/components/gravuras.tsx` e `src/components/FarmIcons.tsx`. O traço responde ao tamanho e herda a cor do controle por `currentColor`. Os detalhes de gravura aparecem a partir de 28 px. A família também inclui uma balança de pesagem e uma espiga para nutrição. As versões anteriores e o comparador ficam fora do build da PWA. O gerador rejeita a inclusão dos desenhos geométricos, do cofre ou da API operacional no HTML de revisão.

Para gerar o arquivo em `.npm-cache/gravura085/previa/index.html` e reproduzir as verificações, use a raiz do repositório com as dependências instaladas e Chromium disponível.

```sh
npm run build
node_modules/.bin/tsc -p galeria
node_modules/.bin/eslint galeria
node galeria/gerar.mjs --previa
VDA_SCREENSHOTS=1 node galeria/previa/verificar.mjs
```

- Passaram ESLint, TypeScript, 38 testes automatizados, build e `npm run test:visual`, incluindo instalação e recarga offline no Chromium.
- A verificação do HTML carregou os bytes em memória com a rede desligada. Testou 320, 390, 834 e 1440 px nos dois temas, os 13 trios nos quatro tamanhos, navegação, preferências, agenda, simulador, fichas e bloqueio de gravação. Nenhuma solicitação externa ou banco IndexedDB foi criado pela prévia. A abertura local no tablet físico depende do navegador e continua pendente.
- `npm run test:pwa` com API simulada passou pelas etapas de registro e reabertura offline, preservação das pendências e envio ao reconectar. Interrompeu na verificação de contraste do gráfico operacional entre Recria e Sem informação. A mesma falha ocorre no commit `46a5aae` em `tests/pwa.ts`, linha 229. O gráfico e os limites do teste foram preservados. Não houve homologação com servidor operacional.
