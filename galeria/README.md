# Agropecuária Vale das Araras · Iconografia de campo 08.5

**[Abrir a prévia e a galeria das silhuetas geométricas](previa/README.md)**

Esta página registra a primeira rodada de comparação do commit `46a5aae`. A versão 08.4 está preservada em `486e810`. A proposta A foi escolhida como base. A opção geométrica permanece somente no arquivo histórico desta rodada.

**[Baixar a galeria em ZIP](avaliacao/Vale-das-Araras-08.5-Iconografia.zip)**

Extraia o HTML e abra o arquivo no navegador. O arquivo inclui fontes, marca, gravura, componentes e os dados demonstrativos do dashboard. A política de conteúdo bloqueia conexões de rede. Os controles alteram apenas a sessão da galeria.

## O que comparar

- Em **Comparar**, selecione o tamanho de 20, 24, 28 ou 32 px. Toque em uma célula para inspecionar o ícone. As setas percorrem os 13 módulos. A ampliação mostra os estados normal, selecionado, pressionado e desabilitado.
- Em **Menu lateral**, alterne a família e toque nos módulos para mudar o destaque. A simulação permite avaliar os ícones sem abrir rotas operacionais.
- Em **Dashboard**, alterne a família enquanto usa a agenda e o simulador de distribuição. O painel mantém os tamanhos originais de cada posição.
- O controle de tema no cabeçalho muda a aparência da galeria inteira.

| Vista | Tema claro | Tema escuro |
| --- | --- | --- |
| Comparação no tablet | [13 módulos](avaliacao/comparar-tablet-claro.png) | [13 módulos](avaliacao/comparar-tablet-escuro.png) |
| Menu | [A · Gravura](avaliacao/menu-A-claro.png) | [B · Geométrica](avaliacao/menu-B-escuro.png) |
| Dashboard | [A · Gravura](avaliacao/painel-A-claro.png) | [B · Geométrica](avaliacao/painel-B-escuro.png) |

## Biblioteca para avaliação

`icones/index.tsx` exporta `IconeRural` com uma grade de 40 unidades e preenchimento ou traço em `currentColor`. A proposta A usa curvas, pontas afiladas e pequenas massas de tinta. Os traços secundários entram a partir de 28 px. A proposta B usa planos compactos com recortes transparentes. As duas funcionam sobre fundos sólidos ou ilustrados.

```tsx
<IconeRural modulo="rebanho" proposta="A" size={24} />
<IconeRural modulo="rebanho" proposta="B" size={24} />
```

Após a escolha, o componente poderá acompanhar rótulos nas fichas individuais, nos atalhos do caderno de campo e nas ações operacionais. Os SVG são decorativos e o nome acessível fica no controle que os contém. Preservar os símbolos de ações universais, como fechar, voltar, pesquisar e excluir.

`modelos.tsx` fornece os ícones originais da navegação para comparação. Durante a geração da galeria, `gerar.mjs` direciona somente os imports de ícones de `Dashboard.tsx` e `Agenda.tsx` para adaptadores locais. A simulação usa o tronco para lotes e manejo, o caderno para tarefas e a sacaria para suplementos. A marca, o gráfico, a gravura, os cálculos e os controles vêm da versão aprovada.

## Gerar e verificar localmente

Na raiz do repositório, com as dependências instaladas e o Chromium disponível, execute os comandos abaixo. O teste aceita o caminho do navegador pela variável `CHROMIUM_BIN`.

```sh
npm run build
node_modules/.bin/eslint galeria
node_modules/.bin/tsc -p galeria
node galeria/gerar.mjs
VDA_SCREENSHOTS=1 node galeria/verificar.mjs
```

O HTML fica em `.npm-cache/085/previa/index.html` e as capturas em `.npm-cache/085/capturas`. O teste entrega os bytes do HTML ao Chromium em memória, com a rede desligada. Ele verifica a comparação de 39 células, quatro tamanhos, dois temas, áreas de toque e larguras de 320 a 1366 px, além da troca de família no menu e no painel. A política do Chromium gerenciado bloqueou a abertura direta de arquivos locais. A validação de abertura no tablet físico continua pendente.
