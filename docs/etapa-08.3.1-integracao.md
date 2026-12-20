# Agropecuária Vale das Araras · Correção visual 08.3.1

A área do rebanho agora acompanha o fundo do painel. O degradê ultrapassa a grade dos indicadores e se dissipa no off-white ou no grafite. Uma divisória fina separa os lotes das tarefas. A área externa não tem moldura, sombra ou recorte nos cantos.

A gravura original em `public/matriz-e-cria.webp` continua intacta. No tema claro, um filtro SVG torna o preto de fundo transparente e preserva o contraste da gravura. No escuro, a composição usa o modo de mesclagem `screen`. Máscaras suavizam as extremidades da gravura e das linhas de relevo nos dois temas.

## Galeria

| Vista no Chromium | Tema claro | Tema escuro |
| --- | --- | --- |
| Transição em detalhe | [Claro](capturas-08.3.1-integracao/transicao-claro.png) | [Escuro](capturas-08.3.1-integracao/transicao-escuro.png) |
| Tablet · 834 × 1112 | [Claro](capturas-08.3.1-integracao/dashboard-tablet-claro.png) | [Escuro](capturas-08.3.1-integracao/dashboard-tablet-escuro.png) |
| Tablet horizontal · 1024 × 768 | [Claro](capturas-08.3.1-integracao/dashboard-paisagem-claro.png) | [Escuro](capturas-08.3.1-integracao/dashboard-paisagem-escuro.png) |
| Celular · 390 × 844 | [Claro](capturas-08.3.1-integracao/dashboard-celular-claro.png) | [Escuro](capturas-08.3.1-integracao/dashboard-celular-escuro.png) |
| Celular compacto · 320 × 640 | [Claro](capturas-08.3.1-integracao/dashboard-compacto-claro.png) | [Escuro](capturas-08.3.1-integracao/dashboard-compacto-escuro.png) |
| Computador · 1440 × 980 | [Claro](capturas-08.3.1-integracao/dashboard-desktop-claro.png) | [Escuro](capturas-08.3.1-integracao/dashboard-desktop-escuro.png) |

As capturas usam a demonstração local com uma tarefa marcada e o horário do navegador fixado ao meio-dia. Os valores iniciais e o [simulador da Etapa 08.3](etapa-08.3-painel.md) permanecem iguais.

## Validação

- `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` passaram. A suíte executou 38 testes em sete arquivos.
- `npm run test:visual` verifica se a imagem carrega, se as máscaras estão ativas e se a grade permanece transparente, sem recorte, borda, sombra ou cantos arredondados nas cinco dimensões e nos dois temas. Também exercita o simulador, a troca de aparência e a instalação da PWA. Use `VDA_SCREENSHOTS=1` para gerar as telas completas.
- Uma verificação adicional comparou as cores dos textos dos indicadores com os pixels do fundo renderizado, ocultando temporariamente os textos para isolar o degradê. Entre as larguras de 320, 390, 700, 834, 1024, 1440 e 1920 px, o menor contraste medido foi de 5,91 para 1.
- `npm run test:pwa` preservou um cadastro e uma pesagem na fila durante a simulação em outra aba e a recarga sem rede. A API simulada recebeu uma operação de cada tipo após a reconexão. O teste não usa dados operacionais reais.
