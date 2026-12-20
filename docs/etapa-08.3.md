# AGROPECUÁRIA VALE DAS ARARAS

## Etapa 08.3 · Identidade institucional

A revisão parte de `6f949d3`. A [galeria da Etapa 08.2](etapa-08.2.md) continua disponível para comparação.

[![Painel com a matriz e o bezerro em tablet](capturas-08.3/dashboard-tablet.png)](capturas-08.3/dashboard-tablet.png)

| Área | Tablet | Celular |
| --- | --- | --- |
| Painel | [Ver](capturas-08.3/dashboard-tablet.png) | [Ver](capturas-08.3/dashboard-celular.png) |
| Menu lateral | [Ver](capturas-08.3/menu-tablet.png) | [Ver](capturas-08.3/menu-celular.png) |
| Percentuais, pendências e histórico | [Ver](capturas-08.3/agenda-tablet.png) | [Ver](capturas-08.3/agenda-celular.png) |
| Acesso ao caderno | [Ver](capturas-08.3/login-tablet.png) | [Ver](capturas-08.3/login-celular.png) |
| Rebanho | [Ver](capturas-08.3/rebanho-tablet.png) | [Ver](capturas-08.3/rebanho-celular.png) |
| Ficha do animal | [Ver](capturas-08.3/ficha-tablet.png) | [Ver](capturas-08.3/ficha-celular.png) |
| Cadastro coletivo | [Ver](capturas-08.3/cadastro-tablet.png) | [Ver](capturas-08.3/cadastro-celular.png) |
| Propriedade | [Ver](capturas-08.3/propriedade-tablet.png) | [Ver](capturas-08.3/propriedade-celular.png) |
| Indicadores | [Ver](capturas-08.3/indicadores-tablet.png) | [Ver](capturas-08.3/indicadores-celular.png) |

[Computador](capturas-08.3/dashboard-desktop.png) · [Paisagem](capturas-08.3/dashboard-paisagem.png) · [Todas as capturas](capturas-08.3)

## Decisões visuais

- A assinatura em duas linhas é compartilhada pelo painel, menu, acesso e caderno. O título da página, os textos alternativos, os títulos internos dos SVGs e o nome de instalação usam a denominação completa. O campo `short_name` da PWA conserva a forma compacta. O nome cadastrado de cada propriedade continua vindo dos dados e aparece separado da marca.
- A nova gravura monocromática de matriz e bezerro foi criada para o painel. O arquivo WebP é servido localmente. As curvas de relevo acompanham o painel e os cabeçalhos sem modificar o símbolo.
- As barras segmentadas mantêm os cálculos de cria, recria e engorda. O seletor dá ênfase à contagem ou à porcentagem e conserva a outra medida como referência. A agenda mantém a linha inteira acionável. O histórico distingue o tipo de operação do nome da tarefa.
- O menu mantém os grupos e rotas da versão anterior. A lista central pode rolar sem deslocar o acesso ao caderno. Em telas muito baixas, a rolagem abrange o menu inteiro.

## Verificação

O ESLint, o TypeScript, os 32 testes do Vitest e o build passaram. O Rollup descartou anotações de comentários do Zod durante o build. A suíte `npm run test:visual` verificou larguras de 320, 390, 834, 1024 e 1440 px, menu, áreas de toque, manifesto e instalação em janela independente. O menor contraste medido nos pares de texto sobre fundos sólidos foi de 6,14 para 1.

As capturas foram feitas no Chromium com dimensões emuladas. A prévia isolada usa a demonstração original do painel e uma simulação separada para o caderno. A verificação complementar percorreu as áreas operacionais e recarregou o painel sem rede. O teste com dados simulados não homologa o servidor real, a sincronização em produção ou a leitura sob sol em aparelho físico.

O servidor respondeu na porta 5173. A conexão ao endereço privado do HTTP Preview a partir do ambiente foi bloqueada pelo proxy antes de chegar ao aplicativo. O acesso em uma sessão autenticada no tablet segue sem confirmação. A demonstração local em HTML pode ser usada para avaliação sem depender do portal.
