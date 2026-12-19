# Vale das Araras · Etapa 08.1

Reformulação visual a partir de [50da48b](https://github.com/ladeirafreitasl-web/Fazenda-sara/commit/50da48bdeff149901f55787d755e962e5924ac28) na branch `vale-das-araras/etapa-08.1-visual`. As rotas, os dados de demonstração e o [escopo operacional da Etapa 08](etapa-08.md) foram preservados. Custo adicional de R$ 0,00. Toda a execução ocorreu localmente.

## Galeria

As imagens são capturas do Chromium. O painel em `/` usa os exemplos da demonstração. As telas de `/campo` mostram uma sessão de teste em ambiente isolado, com registros temporários. O ícone foi aberto diretamente no navegador. A pasta [capturas-08.1](capturas-08.1/) reúne os arquivos no tamanho original.

| Painel em tablet | Painel em celular |
| --- | --- |
| ![Painel de demonstração em 834 px](capturas-08.1/dashboard-tablet.png) | ![Painel em 390 px](capturas-08.1/dashboard-celular.png) |

| Acesso individual | Menu lateral |
| --- | --- |
| ![Login](capturas-08.1/login.png) | ![Navegação em tablet](capturas-08.1/menu-tablet.png) |

| Rebanho | Ficha individual |
| --- | --- |
| ![Lista do rebanho de teste](capturas-08.1/rebanho-tablet.png) | ![Ficha em tablet](capturas-08.1/ficha-tablet.png) |

| Propriedade | Pesagem sem conexão |
| --- | --- |
| ![Cadastro da propriedade de teste](capturas-08.1/propriedade-tablet.png) | ![Pesagem e sete pendências locais](capturas-08.1/pesagem-offline.png) |

[<img src="capturas-08.1/icone.png" width="180" alt="Ícone da PWA em fundo off-white">](capturas-08.1/icone.png)

### Outros tamanhos e operações

- Painel em [computador](capturas-08.1/dashboard-desktop.png), [paisagem](capturas-08.1/dashboard-paisagem.png) e [320 px](capturas-08.1/dashboard-compacto.png).
- [Menu no celular](capturas-08.1/menu-celular.png), [menu compacto](capturas-08.1/menu-compacto.png), [diálogo](capturas-08.1/dialogo.png) e [login compacto](capturas-08.1/login-celular.png).
- Rebanho em [celular](capturas-08.1/rebanho-celular.png) e [computador](capturas-08.1/rebanho-desktop.png), [filtros](capturas-08.1/filtros.png), [ficha no celular](capturas-08.1/ficha-celular.png) e [histórico](capturas-08.1/historico-celular.png).
- [Cadastro individual](capturas-08.1/cadastro-individual.png), [coletivo](capturas-08.1/cadastro-coletivo.png), [saída](capturas-08.1/confirmar-saida.png), [lotes](capturas-08.1/lotes.png) e [movimentações](capturas-08.1/movimentacoes.png).
- [Equipe](capturas-08.1/equipe.png) e [indicadores operacionais](capturas-08.1/indicadores-tablet.png).

## Identidade e arquivos

- [Matriz SVG transparente para fundos claros](../public/marca.svg). Traçado manual sobre as proporções da referência rasterizada. Quatro segmentos, duas peças centrais e contorno preto fechado em cada peça. A [versão para fundos escuros](../public/marca-escura.svg) protege os espaços negativos com uma base clara. A avaliação de fidelidade é visual.
- `scripts/icons.mjs` deriva da mesma matriz o [favicon](../public/favicon.svg), a variante para superfícies escuras e os PNGs de 180, 192 e 512 px, incluindo o [ícone adaptável](../public/icon-maskable-512.png). Para reproduzir, execute `npm run icons`. O HTML e o manifesto em `vite.config.ts` definem o tema e os ícones. Os três recursos da paisagem e das gravuras anteriores saíram de `public/`.
- `src/index.css` e `src/components/ui/card.tsx` definem tokens e superfícies. Carvão `#121411` na navegação, musgo `#20391B` nas ações, off-white `#F4F0E7` no fundo e branco quente `#FFFDFA` nos cartões. Oliva `#657451` e caramelo `#AC8960` aparecem em gráficos e detalhes. A linha clara do item ativo diferencia o musgo do carvão, que sozinhos têm contraste de apenas 1,47 para 1.
- `src/main.tsx`, `src/App.tsx`, `src/components/Navigation.tsx` e `src/features/dashboard/{Dashboard.tsx,dashboard.css}` cobrem abertura, cabeçalho, navegação, diálogo, indicadores, agenda e gráfico.
- `src/features/field/` concentra as alterações de apresentação em `workspace.css`, `Field.tsx`, `Workspace.tsx`, `Farm.tsx`, `HerdList.tsx`, `AnimalProfile.tsx` e `Team.tsx`. A situação da fila usa ícone, texto e cor. Ações de saída e remoção têm destaque de risco. Formulários e abas compartilham os controles.
- `package.json`, `tests/appearance.ts`, `tests/visual.ts`, `tests/field-browser.ts` e `tests/pwa-update.ts` dão suporte à exportação e aos ensaios. O README aponta para esta galeria. Banco, políticas de acesso, autenticação, contratos da API, armazenamento e sincronização seguem a implementação anterior.

## Validação local

| Verificação | Resultado |
| --- | --- |
| ESLint e TypeScript | Sem erros |
| Vitest | 32 testes em seis arquivos passaram |
| Build de produção | Vite e PWA gerados. O Rollup ignorou duas anotações de comentários do Zod. |
| Chromium | Larguras de 320 a 1440 px, sem rolagem horizontal nas telas verificadas. Botões, seletores, campos e alvos de toque verificados com mínimo de 44 × 44 px. |
| Contraste | Mínimo de 6,14 para 1 entre os pares de texto ativo e fundo sólido medidos. A medição não cobre estados desabilitados ou uma auditoria completa de acessibilidade. |
| Instalação | Manifesto e dimensões dos PNGs conferidos. Instalação, abertura em janela independente e desinstalação no perfil temporário do Chromium local. |
| PostgreSQL nativo | Migrações existentes em cluster descartável, diretório, limites, sessão, concorrência e revogação passaram. |
| PWA com API simulada | Recarga sem rede, gravação, reenvio e ausência de respostas da API no cache público. |
| Integração real local | Supabase Auth, PostgREST, PostgreSQL e Chromium. Autenticação com segundo fator, bloqueio de cadastro público, isolamento, propriedade, equipe, lote, operações offline e reconexão passaram. |

### Atualização com pendências

O ensaio compilou o cliente de `50da48b` e a versão atual com a mesma chave pública temporária. No navegador, quatro cadastros, uma edição, uma movimentação e uma pesagem ficaram na fila durante a desconexão. A troca de versão manteve a origem e o perfil do navegador. O teste aguardou a instalação dos recursos, fechou a aba antiga e observou a ativação do novo service worker.

Sem rede, a marca atual carregou, o cofre abriu com a mesma frase e a fila manteve as sete pendências, o brinco atualizado e a pesagem de 310,250 kg. O cache público continha o ícone novo e estava livre das ilustrações anteriores e das respostas de `/api`. Após a reconexão, a fila ficou em dia. Depois da baixa de teste, o PostgreSQL confirmou quatro animais, um encerrado, uma pesagem, uma movimentação e seis registros históricos de ficha, sem duplicatas.

Para atualizar um aparelho, mantenha a mesma origem e o perfil do navegador. Após o download da atualização, feche todas as abas e janelas antigas do aplicativo e reabra. **Não limpe os dados do site** enquanto houver pendências. Na volta da rede, confira a fila com a mesma conta, propriedade e frase de cofre.

### Reprodução

Use Node.js 24, Chromium com suporte aos comandos PWA do DevTools e os [binários locais de teste da Etapa 08](etapa-08.md#validação-reproduzível). Os testes de integração exigem as variáveis `VDA_PG_BIN`, `VDA_AUTH_BIN` e `VDA_REST_BIN`. O ensaio de atualização exige o commit base disponível no Git e `tar`. A captura visual usa a porta local 4397.

```sh
npm run lint
npm run typecheck
npm test
npm run build
VDA_SCREENSHOTS=1 npm run test:visual
npm run test:postgres
npm run test:pwa
VDA_BROWSER=1 VDA_SCREENSHOTS=1 npm run test:live
VDA_BROWSER=1 VDA_UPDATE=1 npm run test:live
```

O ensaio de atualização não sobrescreve as capturas. As validações em Chromium usam janelas redimensionadas. Ainda é necessário avaliar aparelhos Android e iOS físicos, leitura sob sol, instalação pelo sistema operacional e uso prolongado em campo. Não houve publicação externa da aplicação.
