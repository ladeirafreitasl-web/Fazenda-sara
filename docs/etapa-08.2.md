# Vale das Araras · Etapa 08.2

Revisão visual sobre `37a56ff`. A [Etapa 08.1](etapa-08.1.md) continua disponível como referência. A marca, as seis cores institucionais e os ícones de instalação foram preservados.

## Galeria

As imagens mostram a aplicação renderizada pelo Chromium. O painel usa a demonstração existente. As telas de campo usam um ambiente isolado com seis fichas sintéticas e respostas simuladas. Os dois conjuntos são independentes.

[![Painel com menu lateral na horizontal](capturas-08.2/dashboard-paisagem.png)](capturas-08.2/dashboard-paisagem.png)

| Tela | Tablet | Celular |
| --- | --- | --- |
| Painel | [834 px](capturas-08.2/dashboard-tablet.png) | [390 px](capturas-08.2/dashboard-celular.png) |
| Menu | [834 px](capturas-08.2/menu-tablet.png) | [390 px](capturas-08.2/menu-celular.png) |
| Acesso ao caderno | [834 px](capturas-08.2/login-tablet.png) | [390 px](capturas-08.2/login-celular.png) |
| Rebanho | [834 px](capturas-08.2/rebanho-tablet.png) | [390 px](capturas-08.2/rebanho-celular.png) |
| Ficha individual | [834 px](capturas-08.2/ficha-tablet.png) | [390 px](capturas-08.2/ficha-celular.png) |
| Cadastro coletivo | [834 px](capturas-08.2/cadastro-tablet.png) | [390 px](capturas-08.2/cadastro-celular.png) |
| Propriedade | [834 px](capturas-08.2/propriedade-tablet.png) | [390 px](capturas-08.2/propriedade-celular.png) |
| Indicadores confirmados | [834 px](capturas-08.2/indicadores-tablet.png) | [390 px](capturas-08.2/indicadores-celular.png) |

[Computador](capturas-08.2/dashboard-desktop.png) · [Celular compacto](capturas-08.2/dashboard-compacto.png) · [Diálogo de módulo](capturas-08.2/dialogo.png) · [Todas as capturas](capturas-08.2)

## Composição e manutenção

- **Painel.** A faixa verde reúne o total do rebanho, os lotes ativos e as tarefas pendentes. A gravura de matriz e cria é ilustrativa, gerada para esta composição e distribuída localmente em `public/matriz-e-cria.webp`. O símbolo vetorial permanece independente. As réguas mostram a fração de cada fase sobre o mesmo total. O seletor alterna entre cabeças e percentual.
- **Agenda.** A linha do tempo permite marcar a tarefa pela linha inteira. Conclusões aparecem no histórico da sessão. Os números, a ordem das operações e os filtros existentes foram mantidos.
- **Identidade.** `src/index.css` concentra cores, tipos, espaçamentos e padrões de régua e divisórias. `src/components/Identity.tsx` reúne a assinatura da marca e as curvas de relevo. O painel usa consultas de contêiner para acomodar o menu aberto ou recolhido. Source Serif 4 e DM Sans são servidas pelo próprio aplicativo.
- **Navegação.** O menu inclui acesso direto a `/campo`. Os diálogos preservam os módulos previstos. A ficha dispõe as seções ao lado dos dados em telas largas e acima deles em telas estreitas. A área de campo mantém as mensagens e os controles de acesso local, fila e conflitos.
- **Limites.** Não houve alterações de banco, servidor, autenticação, permissões, sincronização ou armazenamento local. O cliente normal continua exigindo configuração para usar o caderno. Nenhum simulador ou acesso de demonstração foi incorporado ao produto.

## Verificações

| Comando | Resultado |
| --- | --- |
| `npm run lint` e `npm run typecheck` | Aprovados |
| `npm test` | 32 testes aprovados em 6 arquivos |
| `npm run build` | Produção e pré-cache da PWA gerados. O Rollup descartou anotações em comentários da dependência Zod. |
| `VDA_SCREENSHOTS=1 npm run test:visual` | Painel de 320 a 1440 px, menus, diálogo, ícones e instalação em janela independente no Chromium |
| `npm run test:pwa` | Recarga offline, cadastro e pesagem, reconexão e envio com API simulada. Nenhuma resposta da API no cache. |

Na prévia privada, exercícios adicionais verificaram o atalho de campo, o acesso, as fichas, os filtros da agenda, a propriedade, o cadastro e as demais áreas disponíveis. A recarga do painel sem rede incluiu a gravura e o seletor de unidades. Os pares de texto avaliados sobre fundos sólidos atingiram pelo menos 6,14 para 1. Os controles verificados tinham área de toque de pelo menos 44 × 44 pixels CSS.

Os ensaios usaram larguras de tela e toque emulados. A validação em aparelhos físicos, sob sol e com a sessão autenticada da proprietária no portal, permanece pendente. A verificação de atualização com banco real e pendências da etapa anterior não foi repetida.
