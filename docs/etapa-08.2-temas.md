# Agropecuária Vale das Araras · Etapa 08.2

A branch `vale-das-araras/etapa-08.2-temas` parte de `37a56ff`, da Etapa 08.1. A composição editorial e a gravura de matriz e bezerro aproveitam o trabalho visual já disponível neste repositório em `c9b2dce`. A geometria do pinheiro permanece intacta.

## Como escolher a aparência

Abra **Configurações → Aparência** no menu ou use o atalho no cabeçalho. O mesmo controle está disponível na entrada e dentro do caderno de campo.

| Opção | Resultado |
| --- | --- |
| Tema claro (padrão) | Base off-white, cartões em branco quente, navegação em carvão e indicador do rebanho em verde-musgo. |
| Tema escuro | Fundo carvão, painéis em grafite, textos claros e tons de verde e caramelo ajustados para gráficos, controles e estados. |
| Automático | Acompanha as mudanças da preferência de cores do dispositivo enquanto a página está aberta. |

O navegador conserva somente a escolha de aparência em `vda.appearance`, no armazenamento local da origem. Ela funciona sem rede, vale para as abas da mesma origem e é independente de sessão, cofre e fila. Se a gravação estiver bloqueada, a interface avisa que a escolha será temporária. O modo claro continua sendo o padrão na primeira visita, mesmo em dispositivos com o modo escuro ligado.

## Painel e navegação

O semicírculo reúne cria, recria e engorda. O seletor destaca o número de cabeças ou o percentual, mantendo as duas medidas na legenda. A agenda usa o relógio local para sinalizar uma tarefa em aberto depois do minuto programado. **Só pendentes** inclui as atrasadas. Concluir ou reabrir uma tarefa atualiza o total e as atividades da sessão. A demonstração continua separada dos indicadores operacionais.

Os componentes de navegação compartilham ícones lineares e foco visível. Os tokens globais em `src/index.css` controlam cores, superfície, contraste e estados. Os estilos do painel e do caderno ajustam o gráfico, a linha do tempo, abas, tabelas, formulários e avisos de sincronização.

## Galeria

Capturas do Chromium com dados de demonstração. Para comparar os três estados da agenda, o teste manteve o relógio do navegador ao meio-dia e marcou a primeira tarefa como concluída.

| Tela | Claro | Escuro |
| --- | --- | --- |
| Tablet · 834 × 1112 | [Claro](capturas-08.2-temas/dashboard-tablet-claro.png) | [Escuro](capturas-08.2-temas/dashboard-tablet-escuro.png) |
| Tablet na horizontal · 1024 × 768 | [Claro](capturas-08.2-temas/dashboard-paisagem-claro.png) | [Escuro](capturas-08.2-temas/dashboard-paisagem-escuro.png) |
| Celular · 390 × 844 | [Claro](capturas-08.2-temas/dashboard-celular-claro.png) | [Escuro](capturas-08.2-temas/dashboard-celular-escuro.png) |
| Celular compacto · 320 × 640 | [Claro](capturas-08.2-temas/dashboard-compacto-claro.png) | [Escuro](capturas-08.2-temas/dashboard-compacto-escuro.png) |
| Computador · 1440 × 980 | [Claro](capturas-08.2-temas/dashboard-desktop-claro.png) | [Escuro](capturas-08.2-temas/dashboard-desktop-escuro.png) |
| Menu em tablet | [Claro](capturas-08.2-temas/menu-tablet-claro.png) | [Escuro](capturas-08.2-temas/menu-tablet-escuro.png) |
| Menu em celular | [Claro](capturas-08.2-temas/menu-celular-claro.png) | [Escuro](capturas-08.2-temas/menu-celular-escuro.png) |
| Configurações | [Claro](capturas-08.2-temas/aparencia-claro.png) | [Escuro](capturas-08.2-temas/aparencia-escuro.png) |
| Rebanho em tablet | [Claro](capturas-08.2-temas/rebanho-tablet-claro.png) | [Escuro](capturas-08.2-temas/rebanho-tablet-escuro.png) |
| Fila offline | [Claro](capturas-08.2-temas/pendencias-claro.png) | [Escuro](capturas-08.2-temas/pendencias-escuro.png) |

As [demais capturas do caderno](capturas-08.2-temas/) incluem login, propriedade, cadastro, ficha, lotes, pesagens, indicadores e equipe em tamanhos de celular e tablet. As telas operacionais foram exercitadas com uma API simulada isolada.

## Verificação

Na raiz do repositório, com as dependências instaladas, execute os comandos abaixo. Os testes de navegador usam Chromium em perfil descartável. Defina `CHROMIUM_BIN` se o executável estiver fora de `/usr/bin/chromium`.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:pwa
npm run test:visual
```

- As 34 verificações automatizadas em seis arquivos passaram. ESLint, TypeScript e build de produção concluíram sem erros.
- A verificação visual cobriu os cinco tamanhos do painel, alvos de toque selecionados de pelo menos 44 × 44 px, largura da página e pares de texto com fundo sólido. O menor contraste medido foi 5,88 para 1. O teste não mede legibilidade sob sol real.
- O navegador confirmou os três modos, mudança de preferência do dispositivo, atualização entre abas, persistência após fechar e reabrir o perfil e recarga sem rede. A PWA foi instalada e aberta em janela independente no Chromium.
- O teste da PWA registrou um animal e uma pesagem sem rede. As duas operações permaneceram na fila após a troca de aparência e a recarga offline. Na reconexão, a API simulada recebeu cada operação uma vez. O cache da PWA permaneceu sem respostas de API.

Use `VDA_SCREENSHOTS=1` com os testes de navegador para gravar as capturas do roteiro automatizado. Os resultados cobrem o cliente em ambiente controlado. A validação em aparelhos físicos e a homologação com o servidor real ficam separadas desta etapa visual.
