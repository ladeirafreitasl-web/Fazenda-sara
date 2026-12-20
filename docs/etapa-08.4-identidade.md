# Agropecuária Vale das Araras · Identidade visual 08.4

Base visual [08.3.2](etapa-08.3.2-refinamento.md), commit `87aad7e`. A versão com pinheiro e anel da mesma cor está preservada em `30dbc92`. A versão imediatamente anterior ao acabamento está em `1e23a84`. A composição, a navegação, os dados e as operações de campo permanecem iguais.

## Marca e gravura

[Marca no tema claro](capturas-08.4-identidade/marca-claro.png) · [Marca no tema escuro](capturas-08.4-identidade/marca-escuro.png) · [Marca no menu](capturas-08.4-identidade/marca-menu.png)

- A copa e o tronco usam `#243B1D` sobre o off-white e `#395E30` no cabeçalho escuro, no menu e no login. Na variante escura, uma máscara mantém uma faixa fina da cor anterior (`#436F3A`) por dentro do contorno preto. Essa faixa mantém contraste de pelo menos 3 para 1 com o fundo. O anel preserva `#42593A` e `#566C46`, respectivamente. Os seis traçados, os contornos e os espaços transparentes foram conferidos contra a versão anterior.
- `npm run icons` produz a variante para fundo escuro, o favicon e os [ícones de instalação](../public/icon-512.png). Os dois SVGs institucionais preservam a transparência. Os ícones de instalação conservam a base off-white e as margens existentes.
- A opacidade da gravura subiu de 57% para 62% no claro e de 41% para 47% no escuro. A matriz de cor aumenta o contraste interno dos traços. A imagem original, as máscaras e o degradê da paisagem permanecem intactos.

## Rebanho por fase

| Fase | Tema claro | Tema escuro |
| --- | --- | --- |
| Cria · floresta | `#0C2818` | `#387649` |
| Recria · musgo | `#425F2C` | `#7D995E` |
| Engorda · sálvia | `#748E71` | `#B4CAB0` |

A fatia, o marcador da legenda e a barra de cada fase usam a mesma cor. O fundo das barras claras passou a `#EEECE3` para preservar o contraste da sálvia. Cada fase tem contraste mínimo de 3 para 1 com o cartão e o fundo da barra. Os separadores da rosca, os nomes e os percentuais complementam a distinção entre os verdes.

Para conferir as proporções na demonstração, alterne os temas em **Aparência**, abra **Simular distribuição**, altere Recria de 168 para 240 e use **Restaurar**. O total deve passar de 480 para 552 e voltar para 480.

O cartão reserva espaço para a fase e alinha os números à direita, com quebra entre a quantidade e a porcentagem quando necessário. Se faltar espaço para os botões de toque, o seletor e os controles do simulador passam a ocupar linhas inteiras. As barras mantêm a largura interna do cartão.

Na prévia HTML sem rede, foram verificadas as distribuições de 60/30/10, 10/60/30, 10/30/60, 0/25/75 e 0/0/100 por cento, além do rebanho vazio e da restauração. Veja os exemplos de [Cria com 60% no tema claro](capturas-08.4-identidade/fases-claro.png) e [Engorda com 60% no tema escuro](capturas-08.4-identidade/fases-escuro.png).

## Capturas da demonstração

| Vista | Claro | Escuro |
| --- | --- | --- |
| Tablet · 834 × 1112 | [Claro](capturas-08.4-identidade/dashboard-tablet-claro.png) | [Escuro](capturas-08.4-identidade/dashboard-tablet-escuro.png) |
| Tablet horizontal · 1024 × 768 | [Claro](capturas-08.4-identidade/dashboard-paisagem-claro.png) | [Escuro](capturas-08.4-identidade/dashboard-paisagem-escuro.png) |
| Celular · 390 × 844 | [Claro](capturas-08.4-identidade/dashboard-celular-claro.png) | [Escuro](capturas-08.4-identidade/dashboard-celular-escuro.png) |
| Celular compacto · 320 × 640 | [Claro](capturas-08.4-identidade/dashboard-compacto-claro.png) | [Escuro](capturas-08.4-identidade/dashboard-compacto-escuro.png) |
| Simulador · celular compacto com fonte a 125% | [Claro](capturas-08.4-identidade/ampliado-compacto-claro.png) | [Escuro](capturas-08.4-identidade/ampliado-compacto-escuro.png) |
| Simulador · tablet horizontal com fonte a 125% | [Claro](capturas-08.4-identidade/ampliado-paisagem-claro.png) | [Escuro](capturas-08.4-identidade/ampliado-paisagem-escuro.png) |
| Computador · 1440 × 980 | [Claro](capturas-08.4-identidade/dashboard-desktop-claro.png) | [Escuro](capturas-08.4-identidade/dashboard-desktop-escuro.png) |
| Menu do tablet | [Claro](capturas-08.4-identidade/menu-tablet-claro.png) | [Escuro](capturas-08.4-identidade/menu-tablet-escuro.png) |
| Menu do celular | [Claro](capturas-08.4-identidade/menu-celular-claro.png) | [Escuro](capturas-08.4-identidade/menu-celular-escuro.png) |
| Menu compacto | [Claro](capturas-08.4-identidade/menu-compacto-claro.png) | [Escuro](capturas-08.4-identidade/menu-compacto-escuro.png) |
| Login no celular | [Claro](capturas-08.4-identidade/login-celular-claro.png) | [Escuro](capturas-08.4-identidade/login-celular-escuro.png) |

O Chromium emulou as dimensões indicadas. As capturas de dashboard da tabela usam uma tarefa demonstrativa concluída e o relógio fixado ao meio-dia para mostrar os estados da agenda.

## Verificação

- `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` passaram. A suíte executou 38 testes.
- Na prévia HTML, o Chromium emulou 34 larguras entre 280 e 1920 px, com fonte raiz de 16 e 20 px, nos dois temas e em três modos (cabeças, percentual e simulador com seis dígitos). As 408 combinações mantiveram os controles dentro do cartão e a página sem rolagem horizontal. O teste em tablet físico continua pendente.
- `npm run test:visual` verificou o contraste da marca e do gráfico, as cores do pinheiro nos recursos gerados, a transparência dos SVGs, o simulador, os temas e a instalação da PWA. A variável `VDA_SCREENSHOTS=1` habilita as capturas do painel. O login foi conferido separadamente em `/campo`.

### Verificações anteriores da etapa 08.4

- Em sete larguras de 320 a 1920 px, a medição adicional do contraste dos textos dos indicadores sobre o fundo renderizado encontrou mínimos de 5,51 para 1 no tema claro e 9,82 para 1 no escuro.
- `npm run test:pwa` verificou recarga sem rede, preservação da fila de cadastro e pesagem e envio na reconexão com uma API simulada, em perfil isolado. A verificação em dispositivo físico continua pendente.
